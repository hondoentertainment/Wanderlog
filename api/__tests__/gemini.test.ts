import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../gemini';

const ask = (body: unknown, headers: Record<string, string> = {}) =>
  handler(new Request('https://wanderlog.test/api/gemini', {
    method: 'POST',
    headers: { host: 'wanderlog.test', origin: 'https://wanderlog.test', 'x-forwarded-for': crypto.randomUUID(), ...headers },
    body: JSON.stringify(body),
  }));

beforeEach(() => {
  vi.stubEnv('GEMINI_API_KEY', 'test-key');
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the AI endpoint', () => {
  it('turns away other sites', async () => {
    expect((await ask({ message: 'Hi' }, { origin: 'https://elsewhere.test' })).status).toBe(403);
  });

  it('refuses empty and oversized requests', async () => {
    expect((await ask({})).status).toBe(400);
    expect((await ask({ message: 'x'.repeat(30_001) })).status).toBe(413);
  });

  it('does not pass on what went wrong inside', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('secret detail test-key')));
    const response = await ask({ message: 'Hi' });
    expect(response.status).toBeGreaterThanOrEqual(500);
    expect(await response.text()).not.toMatch(/secret detail|test-key/);
  });
});
