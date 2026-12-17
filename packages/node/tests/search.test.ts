import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SearchAPI } from '../src/api/search';
import { RequestFn } from '../src/http/request';

describe('SearchAPI', () => {
  const mockRequest: RequestFn = vi.fn();
  let api: SearchAPI;

  beforeEach(() => {
    vi.clearAllMocks();
    api = new SearchAPI(mockRequest, {});
  });

  it('GETs /search with q only and returns the response object', async () => {
    const payload = { results: [], total: 0, countsByEntityType: {}, limit: 20, offset: 0 };
    (mockRequest as any).mockResolvedValue(payload);

    const result = await api.query({ q: 'summer' });

    expect(mockRequest).toHaveBeenCalledWith('/search', {
      query: { q: 'summer', types: undefined, limit: undefined, offset: undefined },
    });
    expect(result).toEqual(payload);
  });

  it('sends types comma-separated (never repeated) with paging', async () => {
    (mockRequest as any).mockResolvedValue({ results: [] });

    await api.query({ q: 'fest', types: ['event', 'cart_session'], limit: 5, offset: 10 });

    expect(mockRequest).toHaveBeenCalledWith('/search', {
      query: { q: 'fest', types: 'event,cart_session', limit: 5, offset: 10 },
    });
  });

  it('omits an empty types list', async () => {
    (mockRequest as any).mockResolvedValue({ results: [] });

    await api.query({ q: 'x', types: [] });

    expect((mockRequest as any).mock.calls[0][1].query.types).toBeUndefined();
  });
});
