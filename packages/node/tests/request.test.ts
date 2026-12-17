import { describe, it, expect, vi, beforeEach } from 'vitest';
import { request } from '../src/http/request';
import { setSdkOverrides } from '../src/settings';

global.fetch = vi.fn();

describe('request', () => {
  const token = 'test-token';

  beforeEach(() => {
    vi.resetAllMocks();
    setSdkOverrides({});
  });

  it('constructs a proper GET request', async () => {
    const mockResponse = { status: 'ok', data: { message: 'hello' } };

    (fetch as any).mockResolvedValueOnce({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => mockResponse,
      headers: {
        get: () => 'application/json',
      },
    });

    const req = request({ token });
    const result = await req('/test', { query: { a: 1, b: 'x' } });

    expect(result).toEqual(mockResponse.data);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/test?a=1&b=x'),
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Authorization: 'Bearer test-token',
          'Content-Type': 'application/json',
        }),
      })
    );
  });

  it('uses runtimeOverrides for baseUrl and headers', async () => {
    const mockResponse = { status: 'ok', data: { from: 'mock' } };

    (fetch as any).mockResolvedValueOnce({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => mockResponse,
      headers: {
        get: () => 'application/json',
      },
    });

    setSdkOverrides({
      baseUrl: 'http://localhost:9999',
      headers: {
        Prefer: 'code=200, example=test-case',
      },
    });

    const req = request({ token: null });

    await req('/mocked-endpoint');

    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:9999/mocked-endpoint',
      expect.objectContaining({
        headers: expect.objectContaining({
          Prefer: 'code=200, example=test-case',
          'Content-Type': 'application/json',
        }),
      })
    );
  });

  it('sends FormData untouched and lets fetch set the multipart Content-Type', async () => {
    (fetch as any).mockResolvedValueOnce({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ({ status: 'ok', data: { url: 'u' } }),
      headers: { get: () => 'application/json' },
    });

    const form = new FormData();
    form.append('file', new Blob(['hi']), 'hi.txt');

    const req = request({ token });
    const result = await req('/media/upload/docs', { method: 'POST', data: form });

    expect(result).toEqual({ url: 'u' });
    const init = (fetch as any).mock.calls[0][1];
    expect(init.body).toBe(form);
    expect(Object.keys(init.headers).map((h: string) => h.toLowerCase())).not.toContain('content-type');
    expect(init.headers.Authorization).toBe('Bearer test-token');
  });

  it('throws CohostError carrying the API error code, details and body', async () => {
    const body = { status: 'error', code: 'NOT_A_SERIES', error: { message: 'Event is not a series', details: { eventId: 'e1' } } };
    (fetch as any).mockResolvedValueOnce({
      ok: false,
      status: 400,
      statusText: 'Bad Request',
      json: async () => body,
      headers: { get: () => 'application/json' },
    });

    const err = await request({ token })('/events/e1/stats').catch((e) => e);
    expect(err.name).toBe('CohostError');
    expect(err.statusCode).toBe(400);
    expect(err.errorCode).toBe('NOT_A_SERIES');
    expect(err.details).toEqual({ eventId: 'e1' });
    expect(err.body).toEqual(body);
    expect(err.message).toBe(JSON.stringify(body));
  });

  it('falls back to the HTTP status text when the error body has no code', async () => {
    (fetch as any).mockResolvedValueOnce({
      ok: false,
      status: 502,
      statusText: 'Bad Gateway',
      text: async () => 'upstream down',
      headers: { get: () => 'text/plain' },
    });

    const err = await request({ token })('/x').catch((e) => e);
    expect(err.errorCode).toBe('Bad Gateway');
    expect(err.message).toBe('upstream down');
    expect(err.body).toBe('upstream down');
  });
});
