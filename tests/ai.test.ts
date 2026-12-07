import { describe, expect, it, vi } from 'vitest';
import { assistantSchema, scoreSchema, type Context } from '../src/lib/ai/contracts';
import { mockProvider } from '../src/lib/ai/mock';
import { openAiProvider } from '../src/lib/ai/openai';
import { provider } from '../src/lib/ai/provider';

const context: Context = {
  stage: 'qualified', source: 'Referral', estimatedValue: '1000', contractExpiresOn: '2026-12-30',
  hasCostEstimate: true, contactAllowed: true, notes: ['Confirm procurement owner.'], today: '2026-12-07',
};
const settings = { OPENAI_API_KEY: 'offline-test-key', OPENAI_MODEL: 'offline-test-model', AI_MAX_RETRIES: '0' };
const result = { subject: null, body: 'Confirm the purchasing decision date.', followUpDate: null };
const payload = (value: unknown) => ({
  id: 'resp_offline', status: 'completed', output: [{ id: 'msg_1', type: 'message', role: 'assistant',
    status: 'completed', content: [{ type: 'output_text', annotations: [], text: JSON.stringify(value) }] }],
  usage: { input_tokens: 90, output_tokens: 20, total_tokens: 110 },
});

describe('AI provider contracts', () => {
  it('uses deterministic simulated scoring and honors missing contact permission', async () => {
    expect(provider({}).id).toBe('mock');
    const first = await mockProvider.score(context);
    expect(await mockProvider.score(context)).toEqual(first);
    expect(scoreSchema.parse(first.data).score).toBe(100);
    expect((await mockProvider.score({ ...context, contactAllowed: false })).data.followUpDate).toBeNull();
  });

  it('rejects invalid provider configuration without fallback', () => {
    expect(() => provider({ AI_PROVIDER: 'openai' })).toThrow(/requires a valid key/);
    expect(() => provider({ ...settings, AI_PROVIDER: 'openai', AI_MAX_RETRIES: '3' })).toThrow(/retry/);
    expect(() => provider({ AI_PROVIDER: 'unexpected' })).toThrow(/AI_PROVIDER/);
  });

  it('validates bounded structured outputs against unexpected keys and invalid dates', () => {
    expect(assistantSchema.safeParse({ ...result, followUpDate: '2026-02-31' }).success).toBe(false);
    expect(assistantSchema.safeParse({ ...result, unexpected: true }).success).toBe(false);
    expect(scoreSchema.safeParse({ score: 101 }).success).toBe(false);
  });

  it('uses Responses structured output and tracks usage with a mocked HTTP response', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (request, init) => {
      expect(String(request)).toBe('https://api.openai.com/v1/responses');
      const body = JSON.parse(String(init?.body));
      expect(body.store).toBe(false);
      expect(body.model).toBe('offline-test-model');
      expect(body.text.format.strict).toBe(true);
      expect(body.text.format.type).toBe('json_schema');
      expect(body.max_output_tokens).toBe(1200);
      expect(body.tools).toBeUndefined();
      return Response.json(payload(result));
    });
    const output = await openAiProvider(settings, fetch).assist(context, 'actions');
    expect(output).toEqual({ data: result, usage: { input: 90, output: 20 } });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('maps rate limits and invalid responses to safe application errors', async () => {
    const limited = vi.fn<typeof globalThis.fetch>(async () => Response.json({
      error: { message: 'Sensitive upstream details' },
    }, { status: 429 }));
    await expect(openAiProvider(settings, limited).assist(context, 'actions')).rejects.toMatchObject({
      kind: 'rate_limit', message: 'OpenAI is rate-limited. Try again later.',
    });
    expect(limited).toHaveBeenCalledTimes(1);
    const invalid = vi.fn<typeof globalThis.fetch>(async () => Response.json(payload({ body: 'Incomplete' })));
    await expect(openAiProvider(settings, invalid).assist(context, 'actions')).rejects.toMatchObject({ kind: 'invalid_response' });
  });

  it('maps an SDK request timeout without making a network call', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_request, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('Mock timeout', 'AbortError')), { once: true });
    }));
    const ai = openAiProvider({ ...settings, AI_REQUEST_TIMEOUT_MS: '1000' }, fetch);
    await expect(ai.assist(context, 'actions')).rejects.toMatchObject({ kind: 'timeout' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('allows one retry on a transient API failure when configured', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({ error: { message: 'Temporary' } }, { status: 503, headers: { 'Retry-After': '0.01' } }))
      .mockResolvedValueOnce(Response.json(payload(result)));
    await expect(openAiProvider({ ...settings, AI_MAX_RETRIES: '1' }, fetch).assist(context, 'actions')).resolves.toMatchObject({ data: result });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
