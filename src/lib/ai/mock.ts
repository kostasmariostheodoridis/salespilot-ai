import { assistantSchema, scoreSchema, type AiProvider, type Context, type Task } from './contracts';

function nextDate(today: string, days: number) {
  return new Date(Date.parse(today) + days * 86_400_000).toISOString().slice(0, 10);
}

function analysis(context: Context) {
  const renewalDays = context.contractExpiresOn ? (Date.parse(context.contractExpiresOn) - Date.parse(context.today)) / 86_400_000 : Infinity;
  const nearRenewal = renewalDays >= 0 && renewalDays <= 45;
  const advanced = ['qualified', 'proposal_sent', 'negotiation'].includes(context.stage);
  const closed = ['won', 'lost'].includes(context.stage);
  const score = closed ? 0 : 20 + Number(nearRenewal) * 25 + Number(advanced) * 25 +
    Number(context.hasCostEstimate) * 10 + Number(context.contactAllowed) * 10 + Number(context.notes.length > 0) * 10;
  const nextAction = closed ? 'Review the recorded outcome.' : context.contactAllowed
    ? 'Confirm renewal timing and identify the purchasing decision-maker.'
    : 'Review contact permission before any outreach.';
  return scoreSchema.parse({
    score, priority: score >= 85 ? 'hot' : score >= 65 ? 'high' : score >= 40 ? 'medium' : 'low',
    summary: closed ? 'This opportunity is closed.' : `The lead is at the ${context.stage.replaceAll('_', ' ')} stage. ${nearRenewal ? 'The recorded contract renews within 45 days.' : 'Confirm the renewal window.'}`,
    positiveSignals: [nearRenewal && 'Renewal within 45 days', advanced && 'Advanced sales stage', context.hasCostEstimate && 'Cost estimate recorded'].filter(Boolean),
    missingInformation: [...(context.contractExpiresOn ? [] : ['Contract expiry']), 'Decision process'],
    potentialObjections: ['Incumbent renewal terms and switching effort'],
    nextAction,
    followUpDate: context.contactAllowed && !closed ? nextDate(context.today, nearRenewal ? 2 : 5) : null,
  });
}

function assist(context: Context, task: Task) {
  const score = analysis(context);
  const permission = context.contactAllowed ? '' : 'Contact permission is missing. Keep this as an internal draft.\n\n';
  const bodies: Record<Task, string> = {
    summarize: context.notes.length ? context.notes.map(note => `• ${note.split(/(?<=[.!?])\s/)[0]?.slice(0, 230)}`).join('\n') : 'No notes are available.',
    opportunity: `${score.summary}\nCommercial priority: ${score.score}/100. ${score.nextAction}`,
    objections: 'Ask whether the incumbent renewal, switching process, or decision timing could prevent a review. Treat these as questions to confirm.',
    actions: score.nextAction,
    email: permission + 'Hello,\n\nWould a short conversation about your renewal timeline and purchasing process be useful? I can prepare the discussion around your priorities once we confirm the relevant details.\n\nBest regards,',
    call: `Call objective: confirm renewal timing and decision process.\nAsk who reviews terms, what criteria matter, and when they need a decision.\n${score.nextAction}`,
    message: permission + 'Hello, would you be open to a short conversation about your upcoming renewal and the criteria your team will use to review options?',
    schedule: score.followUpDate ? `Review this opportunity on ${score.followUpDate}. ${score.nextAction}` : score.nextAction,
  };
  return assistantSchema.parse({
    subject: task === 'email' ? 'Contract renewal discussion' : null,
    body: bodies[task], followUpDate: task === 'schedule' ? score.followUpDate : null,
  });
}

export const mockProvider: AiProvider = {
  id: 'mock',
  async score(context) { return { data: analysis(context) }; },
  async assist(context, task) { return { data: assist(context, task) }; },
  async ask(context, question) {
    const query = question.toLowerCase();
    const task = /objection|concern|risk/.test(query) ? 'objections'
      : /follow.?up|schedule|when/.test(query) ? 'schedule'
      : /note|summari/.test(query) ? 'summarize'
      : /priority|opportunit|score/.test(query) ? 'opportunity'
      : /next|action|step/.test(query) ? 'actions' : undefined;
    return { data: task ? assist(context, task) : {
      subject: null, body: 'Ask about the selected lead’s notes, priority, objections, next action, or follow-up timing.', followUpDate: null,
    } };
  },
};
