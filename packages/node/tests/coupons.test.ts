import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CouponsAPI } from '../src/api/coupons';
import { RequestFn } from '../src/http/request';

describe('CouponsAPI', () => {
  const mockRequest: RequestFn = vi.fn();
  const settings = { debug: false };
  let api: CouponsAPI;

  const input = {
    code: 'SUMMER2025',
    description: 'Summer sale',
    percentOff: 20,
    offeringIds: [],
    contextIds: ['evt_abc123'],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    api = new CouponsAPI(mockRequest, settings);
  });

  it('GETs /coupons for list() without filters', async () => {
    const coupons = [{ id: 'c1', code: 'A' }];
    (mockRequest as any).mockResolvedValue(coupons);

    const result = await api.list();

    expect(mockRequest).toHaveBeenCalledWith('/coupons');
    expect(result).toEqual(coupons);
  });

  it('passes eventId as a query option for list()', async () => {
    (mockRequest as any).mockResolvedValue([]);

    await api.list({ eventId: 'evt_abc123' });

    expect(mockRequest).toHaveBeenCalledWith('/coupons', { query: { eventId: 'evt_abc123' } });
  });

  it('POSTs /coupons with the coupon body for create()', async () => {
    const created = { id: 'c2', ...input };
    (mockRequest as any).mockResolvedValue(created);

    const result = await api.create(input);

    expect(mockRequest).toHaveBeenCalledWith('/coupons', { method: 'POST', data: input });
    expect(result).toEqual(created);
  });

  it('PATCHes /coupons/:id with the coupon body for update()', async () => {
    const updated = { id: 'c2', ...input, percentOff: 25 };
    (mockRequest as any).mockResolvedValue(updated);

    const result = await api.update('c2', { ...input, percentOff: 25 });

    expect(mockRequest).toHaveBeenCalledWith('/coupons/c2', {
      method: 'PATCH',
      data: { ...input, percentOff: 25 },
    });
    expect(result).toEqual(updated);
  });

  it('DELETEs /coupons/:id for delete()', async () => {
    (mockRequest as any).mockResolvedValue({});

    await api.delete('c2');

    expect(mockRequest).toHaveBeenCalledWith('/coupons/c2', { method: 'DELETE' });
  });
});
