import 'server-only';
import { and, desc, eq } from 'drizzle-orm';
import { aiAnalyses, aiConversations, aiMessages, leadActivities, leadNotes, leads, messageDrafts } from '@/db/schema';
import { database } from '@/db/server';
import type { Actor } from '@/lib/access';
import { consumeLimit } from '@/lib/auth';
import { leadWhere } from '@/lib/leads';
import { AiError, assistantSchema, scoreSchema, type ChatTurn, type Task } from './contracts';
import { provider } from './provider';

async function inputFor(actor: Actor, id: string) {
  const db = database();
  const [lead] = await db.select({
    stage: leads.stage, source: leads.source, estimatedValue: leads.estimatedValue,
    contractExpiresOn: leads.contractExpiresOn, monthlyEnergyCost: leads.monthlyEnergyCost,
    contactAllowed: leads.contactAllowed,
  }).from(leads).where(leadWhere(actor, id));
  if (!lead) throw new AiError('unavailable', 'This lead is unavailable.');
  if (!await consumeLimit(`ai:user:${actor.id}`, 15, 60) ||
    !await consumeLimit('ai:organization', 60, 60) ||
    !await consumeLimit(`ai:lead:${id}`, 6, 60)) throw new AiError('rate_limit', 'Too many AI requests. Try again shortly.');
  const notes = await db.select({ body: leadNotes.body }).from(leadNotes)
    .innerJoin(leads, eq(leads.id, leadNotes.leadId)).where(leadWhere(actor, id))
    .orderBy(desc(leadNotes.createdAt)).limit(5);
  const { monthlyEnergyCost, ...business } = lead;
  return {
    ...business, source: business.source.slice(0, 80),
    hasCostEstimate: monthlyEnergyCost !== null, today: new Date().toISOString().slice(0, 10),
    notes: notes.map(({ body }) => redact(body.slice(0, 360))),
  };
}

export async function scoreLead(actor: Actor, id: string) {
  const context = await inputFor(actor, id);
  const ai = provider();
  const result = await ai.score(context);
  const data = scoreSchema.parse(result.data);
  const analysis = await database().transaction(async tx => {
    const [lead] = await tx.select({ id: leads.id }).from(leads).where(leadWhere(actor, id)).for('update');
    if (!lead) throw new AiError('unavailable', 'This lead is unavailable.');
    const [saved] = await tx.insert(aiAnalyses).values({
      leadId: id, requestedBy: actor.id, provider: ai.id, score: data.score, priority: data.priority,
      result: data, inputTokens: result.usage?.input, outputTokens: result.usage?.output,
    }).returning();
    await tx.insert(leadActivities).values({ leadId: id, actorId: actor.id, kind: 'AI analysis saved', details: { provider: ai.id } });
    return saved;
  });
  return { data, provider: ai.id, time: analysis.createdAt.toISOString() };
}

export async function assistLead(actor: Actor, id: string, task: Task, save: boolean) {
  const context = await inputFor(actor, id);
  const ai = provider();
  const output = await ai.assist(context, task);
  const draft = assistantSchema.parse(output.data);
  await database().transaction(async tx => {
    const [lead] = await tx.select({ id: leads.id, contactAllowed: leads.contactAllowed })
      .from(leads).where(leadWhere(actor, id)).for('update');
    if (!lead) throw new AiError('unavailable', 'This lead is unavailable.');
    if (save) await tx.insert(messageDrafts).values({
      leadId: id, authorId: actor.id, provider: ai.id, subject: draft.subject, body: draft.body,
    });
    await tx.insert(leadActivities).values({
      leadId: id, actorId: actor.id, kind: save ? 'AI draft saved' : 'AI assistance generated',
      details: { provider: ai.id, task, inputTokens: output.usage?.input, outputTokens: output.usage?.output },
    });
  });
  return { draft, provider: ai.id, saved: save, contactAllowed: context.contactAllowed };
}

export async function latestScore(actor: Actor, id: string) {
  const [row] = await database().select({ analysis: aiAnalyses }).from(aiAnalyses)
    .innerJoin(leads, eq(leads.id, aiAnalyses.leadId)).where(leadWhere(actor, id))
    .orderBy(desc(aiAnalyses.createdAt)).limit(1);
  if (!row) return null;
  const result = scoreSchema.safeParse(row.analysis.result);
  return result.success ? { data: result.data, provider: row.analysis.provider, time: row.analysis.createdAt.toISOString() } : null;
}

export async function visibleDrafts(actor: Actor, id: string) {
  return database().select({ draft: messageDrafts }).from(messageDrafts)
    .innerJoin(leads, eq(leads.id, messageDrafts.leadId))
    .where(and(leadWhere(actor, id), actor.role === 'administrator' ? undefined : eq(messageDrafts.authorId, actor.id)))
    .orderBy(desc(messageDrafts.createdAt)).limit(10);
}

function redact(text: string) {
  return text.replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[email removed]')
    .replace(/(?:\+?\d[\d ()-]{6,}\d)/g, '[number removed]');
}

export async function chatHistory(actor: Actor, id: string) {
  return database().select({ message: aiMessages }).from(aiMessages)
    .innerJoin(aiConversations, eq(aiConversations.id, aiMessages.conversationId))
    .innerJoin(leads, eq(leads.id, aiConversations.leadId))
    .where(and(leadWhere(actor, id), eq(aiConversations.ownerId, actor.id)))
    .orderBy(desc(aiMessages.createdAt), desc(aiMessages.id)).limit(20);
}

export async function answerLeadQuestion(actor: Actor, id: string, question: string) {
  const ai = provider();
  const context = await inputFor(actor, id);
  const recent = await chatHistory(actor, id);
  const previous: ChatTurn[] = recent.slice(0, 4).reverse().map(({ message }) => ({
    role: message.role, body: redact(message.body.slice(0, 240)),
  }));
  const result = await ai.ask(context, redact(question), previous);
  const answer = assistantSchema.parse(result.data);
  await database().transaction(async tx => {
    const [lead] = await tx.select({ id: leads.id }).from(leads).where(leadWhere(actor, id)).for('update');
    if (!lead) throw new AiError('unavailable', 'This lead is unavailable.');
    let [conversation] = await tx.select({ id: aiConversations.id }).from(aiConversations)
      .where(and(eq(aiConversations.leadId, id), eq(aiConversations.ownerId, actor.id))).limit(1);
    if (!conversation) [conversation] = await tx.insert(aiConversations)
      .values({ leadId: id, ownerId: actor.id }).returning({ id: aiConversations.id });
    const now = new Date();
    await tx.insert(aiMessages).values([
      { conversationId: conversation.id, role: 'user', body: question, createdAt: now },
      { conversationId: conversation.id, role: 'assistant', body: answer.body, provider: ai.id,
        inputTokens: result.usage?.input, outputTokens: result.usage?.output, createdAt: new Date(+now + 1) },
    ]);
  });
}
