import { AiError } from './contracts';
import { mockProvider } from './mock';
import { openAiProvider } from './openai';

export function provider(env: Record<string, string | undefined> = process.env) {
  switch (env.AI_PROVIDER ?? 'mock') {
    case 'mock': return mockProvider;
    case 'openai': return openAiProvider(env);
    default: throw new AiError('configuration', 'AI_PROVIDER must be mock or openai.');
  }
}
