import { z } from 'zod';

export const assistantTasks = {
  summarize: 'Summarize customer notes', opportunity: 'Analyze sales opportunity',
  objections: 'Identify customer objections', actions: 'Recommend next actions',
  email: 'Generate a follow-up email', call: 'Generate a call preparation brief',
  message: 'Generate a personalized sales message', schedule: 'Suggest a follow-up schedule',
} as const;

export const taskId = z.enum(['summarize', 'opportunity', 'objections', 'actions', 'email', 'call', 'message', 'schedule']);
export type Task = z.infer<typeof taskId>;
export const scoreSchema = z.strictObject({
  score: z.number().int().min(0).max(100),
  priority: z.enum(['low', 'medium', 'high', 'hot']),
  summary: z.string().min(1).max(700),
  positiveSignals: z.array(z.string().max(200)).max(8),
  missingInformation: z.array(z.string().max(200)).max(8),
  potentialObjections: z.array(z.string().max(200)).max(8),
  nextAction: z.string().min(1).max(400),
  followUpDate: z.iso.date().nullable(),
});
export const assistantSchema = z.strictObject({
  subject: z.string().max(160).nullable(),
  body: z.string().min(1).max(2400),
  followUpDate: z.iso.date().nullable(),
});
export const questionSchema = z.string().trim().min(1).max(500);
export type ChatTurn = { role: 'user' | 'assistant'; body: string };
export type Score = z.infer<typeof scoreSchema>;
export type Draft = z.infer<typeof assistantSchema>;
export type Context = {
  stage: string; source: string; estimatedValue: string; contractExpiresOn: string | null;
  hasCostEstimate: boolean; contactAllowed: boolean; notes: string[]; today: string;
};

export type Result<T> = { data: T; usage?: { input: number; output: number } };
export interface AiProvider {
  id: 'mock' | 'openai';
  score(context: Context): Promise<Result<Score>>;
  assist(context: Context, task: Task): Promise<Result<Draft>>;
  ask(context: Context, question: string, previous: ChatTurn[]): Promise<Result<Draft>>;
}

export class AiError extends Error {
  constructor(public readonly kind: 'configuration' | 'rate_limit' | 'invalid_response' | 'timeout' | 'unavailable', message: string) {
    super(message);
  }
}
