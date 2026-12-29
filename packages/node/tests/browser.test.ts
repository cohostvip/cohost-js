import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('in a browser page, where there is no environment', () => {
  it('loads and creates a client', async () => {
    vi.resetModules();
    // The test runner needs `process` itself, so only its `env` goes away.
    vi.stubGlobal('process', Object.create(process, { env: { value: undefined } }));
    const { CohostClient } = await import('../src/client');
    expect(new CohostClient({}).apiUrl).toBe('https://api.cohost.vip/v1');
  });
});

describe('with environment variables', () => {
  it('reads the API address', async () => {
    vi.resetModules();
    vi.stubEnv('COHOST_API_URL', 'https://api.example.com/v1');
    const { CohostClient } = await import('../src/client');
    expect(new CohostClient({}).apiUrl).toBe('https://api.example.com/v1');
  });
});
