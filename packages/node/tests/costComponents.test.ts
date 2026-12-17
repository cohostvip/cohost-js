import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CostComponentsAPI } from '../src/api/costComponents';
import { RequestFn } from '../src/http/request';

describe('CostComponentsAPI', () => {
  const mockRequest: RequestFn = vi.fn();
  let api: CostComponentsAPI;

  const component = {
    name: 'Service fee',
    currency: 'USD',
    base: 'item',
    bucket: 'fee' as const,
    recipient: 'platform',
    payer: 'attendee' as const,
    ops: [{ op: '*' as const, value: 0.05 }],
    rules: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    api = new CostComponentsAPI(mockRequest, {});
  });

  it('GETs /cost-components for list()', async () => {
    (mockRequest as any).mockResolvedValue([{ id: 'cc1' }]);

    expect(await api.list()).toEqual([{ id: 'cc1' }]);
    expect(mockRequest).toHaveBeenCalledWith('/cost-components');
  });

  it('passes enabled=false (not dropped) as a query option for list()', async () => {
    (mockRequest as any).mockResolvedValue([]);

    await api.list({ enabled: false });

    expect(mockRequest).toHaveBeenCalledWith('/cost-components', { query: { enabled: false } });
  });

  it('GETs /cost-components/:id for get()', async () => {
    (mockRequest as any).mockResolvedValue({ id: 'cc1' });

    expect(await api.get('cc1')).toEqual({ id: 'cc1' });
    expect(mockRequest).toHaveBeenCalledWith('/cost-components/cc1');
  });

  it('POSTs /cost-components with a wrapped body for create()', async () => {
    (mockRequest as any).mockResolvedValue({ id: 'cc2', ...component });

    const result = await api.create(component);

    expect(mockRequest).toHaveBeenCalledWith('/cost-components', {
      method: 'POST',
      data: { costComponent: component },
    });
    expect(result.id).toBe('cc2');
  });

  it('PATCHes /cost-components/:id with a wrapped body for update()', async () => {
    (mockRequest as any).mockResolvedValue({ id: 'cc1', enabled: false });

    await api.update('cc1', { enabled: false });

    expect(mockRequest).toHaveBeenCalledWith('/cost-components/cc1', {
      method: 'PATCH',
      data: { costComponent: { enabled: false } },
    });
  });

  it('DELETEs /cost-components/:id for delete()', async () => {
    (mockRequest as any).mockResolvedValue({});

    await expect(api.delete('cc1')).resolves.toBeUndefined();
    expect(mockRequest).toHaveBeenCalledWith('/cost-components/cc1', { method: 'DELETE' });
  });
});
