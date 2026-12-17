import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ReportsAPI } from '../src/api/reports';
import { RequestFn } from '../src/http/request';

describe('ReportsAPI', () => {
  const mockRequest: RequestFn = vi.fn();
  let api: ReportsAPI;

  beforeEach(() => {
    vi.clearAllMocks();
    api = new ReportsAPI(mockRequest, {});
  });

  it('GETs /reports for list()', async () => {
    (mockRequest as any).mockResolvedValue([{ id: 'r1' }]);

    expect(await api.list()).toEqual([{ id: 'r1' }]);
    expect(mockRequest).toHaveBeenCalledWith('/reports');
  });

  it('passes the type filter as a query option for list()', async () => {
    (mockRequest as any).mockResolvedValue([]);

    await api.list({ type: 'attendees' });

    expect(mockRequest).toHaveBeenCalledWith('/reports', { query: { type: 'attendees' } });
  });

  it('GETs /reports/:id for get()', async () => {
    (mockRequest as any).mockResolvedValue({ id: 'r1' });

    expect(await api.get('r1')).toEqual({ id: 'r1' });
    expect(mockRequest).toHaveBeenCalledWith('/reports/r1');
  });

  it('POSTs /reports for create()', async () => {
    const body = { name: 'Weekly', type: 'sales-trends', filters: { period: 'weekly' } };
    (mockRequest as any).mockResolvedValue({ id: 'r2', ...body });

    const result = await api.create(body);

    expect(mockRequest).toHaveBeenCalledWith('/reports', { method: 'POST', data: body });
    expect(result.id).toBe('r2');
  });

  it('PATCHes /reports/:id for update()', async () => {
    (mockRequest as any).mockResolvedValue({ id: 'r1', name: 'New' });

    await api.update('r1', { name: 'New' });

    expect(mockRequest).toHaveBeenCalledWith('/reports/r1', { method: 'PATCH', data: { name: 'New' } });
  });

  it('DELETEs /reports/:id and returns { id } for delete()', async () => {
    (mockRequest as any).mockResolvedValue({ id: 'r1' });

    expect(await api.delete('r1')).toEqual({ id: 'r1' });
    expect(mockRequest).toHaveBeenCalledWith('/reports/r1', { method: 'DELETE' });
  });
});
