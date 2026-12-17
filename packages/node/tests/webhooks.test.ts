import { describe, it, expect, vi, beforeEach } from 'vitest';
import { WebhooksAPI } from '../src/api/webhooks';
import { RequestFn } from '../src/http/request';

describe('WebhooksAPI', () => {
  const mockRequest: RequestFn = vi.fn();
  const settings = { debug: false };
  let api: WebhooksAPI;

  beforeEach(() => {
    vi.clearAllMocks();
    api = new WebhooksAPI(mockRequest, settings);
  });

  it('GETs /webhooks for list()', async () => {
    const hooks = [{ id: 'wh1' }];
    (mockRequest as any).mockResolvedValue(hooks);

    expect(await api.list()).toEqual(hooks);
    expect(mockRequest).toHaveBeenCalledWith('/webhooks');
  });

  it('GETs /webhooks/:id for get()', async () => {
    (mockRequest as any).mockResolvedValue({ id: 'wh1' });

    expect(await api.get('wh1')).toEqual({ id: 'wh1' });
    expect(mockRequest).toHaveBeenCalledWith('/webhooks/wh1');
  });

  it('POSTs /webhooks with the body for create()', async () => {
    const body = {
      name: 'Orders',
      url: 'https://example.com/hook',
      events: ['order.placed' as const],
      aggregate: { by: 'event' as const, windowSeconds: 30 },
    };
    (mockRequest as any).mockResolvedValue({ id: 'wh2', secret: 's' });

    const result = await api.create(body);

    expect(mockRequest).toHaveBeenCalledWith('/webhooks', { method: 'POST', data: body });
    expect(result).toEqual({ id: 'wh2', secret: 's' });
  });

  it('PATCHes /webhooks/:id with the body for update()', async () => {
    const body = { status: 'inactive' as const, aggregate: null };
    (mockRequest as any).mockResolvedValue({ id: 'wh1', status: 'inactive' });

    const result = await api.update('wh1', body);

    expect(mockRequest).toHaveBeenCalledWith('/webhooks/wh1', { method: 'PATCH', data: body });
    expect(result).toEqual({ id: 'wh1', status: 'inactive' });
  });

  it('DELETEs /webhooks/:id and returns the deleted webhook for delete()', async () => {
    (mockRequest as any).mockResolvedValue({ id: 'wh1' });

    const result = await api.delete('wh1');

    expect(mockRequest).toHaveBeenCalledWith('/webhooks/wh1', { method: 'DELETE' });
    expect(result).toEqual({ id: 'wh1' });
  });
});
