'use server';

import { revalidatePath } from 'next/cache';
import { requireActor } from '@/lib/auth';
import { AiError, questionSchema, taskId } from '@/lib/ai/contracts';
import { answerLeadQuestion, assistLead, scoreLead } from '@/lib/ai/service';
import { leadId } from '@/lib/leads';

type AnalysisState = { error?: string; result?: Awaited<ReturnType<typeof scoreLead>> };
type AssistantState = { error?: string; result?: Awaited<ReturnType<typeof assistLead>> };

function message(error: unknown) {
  const code = error instanceof AiError ? error.kind : 'unexpected';
  console.warn('AI request failed', { code });
  return error instanceof AiError ? error.message : 'The AI request failed. Try again shortly.';
}

export async function analyze(id: string, previous: AnalysisState): Promise<AnalysisState> {
  const actor = await requireActor();
  if (!leadId.safeParse(id).success) return { error: 'Select a valid lead.' };
  try {
    const result = await scoreLead(actor, id);
    revalidatePath('/', 'layout');
    return { result };
  } catch (error) {
    return { result: previous.result, error: message(error) };
  }
}

export async function generate(id: string, _: AssistantState, form: FormData): Promise<AssistantState> {
  const actor = await requireActor();
  const task = taskId.safeParse(form.get('task'));
  if (!leadId.safeParse(id).success || !task.success) return { error: 'Select a valid lead and task.' };
  try {
    const result = await assistLead(actor, id, task.data, form.get('save') === 'on');
    revalidatePath('/', 'layout');
    return { result };
  } catch (error) {
    return { error: message(error) };
  }
}

export async function ask(id: string, _: string, form: FormData) {
  const actor = await requireActor();
  const question = questionSchema.safeParse(form.get('question'));
  if (!leadId.safeParse(id).success || !question.success) return 'Enter a question up to 500 characters.';
  try {
    await answerLeadQuestion(actor, id, question.data);
    revalidatePath('/assistant');
    return '';
  } catch (error) {
    return message(error);
  }
}
