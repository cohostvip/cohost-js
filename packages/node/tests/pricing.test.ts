import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PricingAPI } from '../src/api/pricing';
import { RequestFn } from '../src/http/request';

describe('PricingAPI', () => {
  const mockRequest: RequestFn = vi.fn();
  let api: PricingAPI;

  beforeEach(() => {
    vi.clearAllMocks();
    api = new PricingAPI(mockRequest, {});
  });

  describe('adjustments', () => {
    it('GETs /pricing/adjustments for listAdjustments()', async () => {
      (mockRequest as any).mockResolvedValue([{ id: 'pa1' }]);

      expect(await api.listAdjustments()).toEqual([{ id: 'pa1' }]);
      expect(mockRequest).toHaveBeenCalledWith('/pricing/adjustments');
    });

    it('passes filters as query for listAdjustments()', async () => {
      (mockRequest as any).mockResolvedValue([]);

      await api.listAdjustments({ type: 'coupon', eventId: 'evt1', status: 'active' });

      expect(mockRequest).toHaveBeenCalledWith('/pricing/adjustments', {
        query: { type: 'coupon', eventId: 'evt1', status: 'active' },
      });
    });

    it('GETs /pricing/adjustments/:id for getAdjustment()', async () => {
      (mockRequest as any).mockResolvedValue({ id: 'pa1' });

      expect(await api.getAdjustment('pa1')).toEqual({ id: 'pa1' });
      expect(mockRequest).toHaveBeenCalledWith('/pricing/adjustments/pa1');
    });

    it('POSTs /pricing/adjustments for createAdjustment()', async () => {
      const input = {
        name: '10% off',
        type: 'promotion' as const,
        category: 'promo',
        origin: 'company' as const,
        application: 'at-checkout' as const,
        targets: [{ urn: 'urn:1:c:cohost-falcon:event/e1', eventId: 'e1' }],
        effect: { kind: 'percentage_off' as const, percent: 10 },
      };
      (mockRequest as any).mockResolvedValue({ id: 'pa2', ...input });

      const result = await api.createAdjustment(input);

      expect(mockRequest).toHaveBeenCalledWith('/pricing/adjustments', { method: 'POST', data: input });
      expect(result.id).toBe('pa2');
    });

    it('PATCHes /pricing/adjustments/:id for updateAdjustment()', async () => {
      (mockRequest as any).mockResolvedValue({ id: 'pa1', status: 'inactive' });

      await api.updateAdjustment('pa1', { status: 'inactive' });

      expect(mockRequest).toHaveBeenCalledWith('/pricing/adjustments/pa1', {
        method: 'PATCH',
        data: { status: 'inactive' },
      });
    });

    it('DELETEs /pricing/adjustments/:id for deleteAdjustment()', async () => {
      (mockRequest as any).mockResolvedValue({});

      await expect(api.deleteAdjustment('pa1')).resolves.toBeUndefined();
      expect(mockRequest).toHaveBeenCalledWith('/pricing/adjustments/pa1', { method: 'DELETE' });
    });

    it('POSTs /pricing/adjustments/evaluate for evaluateAdjustments()', async () => {
      const input = {
        offering: { id: 'off1', price: { amount: 1000, currency: 'USD' } },
        cartContext: { quantity: 2, codes: ['SAVE'] },
      };
      const result = { effectivePrice: { amount: 900, currency: 'USD' } };
      (mockRequest as any).mockResolvedValue(result);

      expect(await api.evaluateAdjustments(input)).toEqual(result);
      expect(mockRequest).toHaveBeenCalledWith('/pricing/adjustments/evaluate', { method: 'POST', data: input });
    });

    it('GETs /pricing/adjustments/effective-fees?eventId for effectiveFees()', async () => {
      (mockRequest as any).mockResolvedValue({ appliedIds: [], fees: [] });

      await api.effectiveFees('evt1');

      expect(mockRequest).toHaveBeenCalledWith('/pricing/adjustments/effective-fees', { query: { eventId: 'evt1' } });
    });

    it('GETs /pricing/adjustments/formulas for listFormulas()', async () => {
      (mockRequest as any).mockResolvedValue({ formulas: ['a'] });

      expect(await api.listFormulas()).toEqual({ formulas: ['a'] });
      expect(mockRequest).toHaveBeenCalledWith('/pricing/adjustments/formulas');
    });

    it('POSTs /pricing/adjustments/:id/redemptions for recordRedemption()', async () => {
      (mockRequest as any).mockResolvedValue({ id: 'pa1', redemptionCount: 1 });

      await api.recordRedemption('pa1', { customerId: 'cus1' });

      expect(mockRequest).toHaveBeenCalledWith('/pricing/adjustments/pa1/redemptions', {
        method: 'POST',
        data: { customerId: 'cus1' },
      });
    });

    it('sends an empty body when recordRedemption() has no customer', async () => {
      (mockRequest as any).mockResolvedValue({ id: 'pa1' });

      await api.recordRedemption('pa1');

      expect(mockRequest).toHaveBeenCalledWith('/pricing/adjustments/pa1/redemptions', { method: 'POST', data: {} });
    });
  });

  describe('pricing configs', () => {
    const config = { urn: 'urn:1:c:svc:/events/e1', ops: [{ op: '*' as const, value: 1.1 }], trigger: 'price-change' as const };

    it('POSTs /pricing/search for searchConfigs()', async () => {
      (mockRequest as any).mockResolvedValue([{ id: 'pc1' }]);

      expect(await api.searchConfigs({ urns: ['u1'], role: 'markup' })).toEqual([{ id: 'pc1' }]);
      expect(mockRequest).toHaveBeenCalledWith('/pricing/search', {
        method: 'POST',
        data: { urns: ['u1'], role: 'markup' },
      });
    });

    it('GETs /pricing/:id for getConfig()', async () => {
      (mockRequest as any).mockResolvedValue({ id: 'pc1' });

      expect(await api.getConfig('pc1')).toEqual({ id: 'pc1' });
      expect(mockRequest).toHaveBeenCalledWith('/pricing/pc1');
    });

    it('POSTs /pricing for createConfig()', async () => {
      (mockRequest as any).mockResolvedValue({ id: 'pc2', ...config });

      await api.createConfig(config);

      expect(mockRequest).toHaveBeenCalledWith('/pricing', { method: 'POST', data: config });
    });

    it('PATCHes /pricing/:id for updateConfig()', async () => {
      (mockRequest as any).mockResolvedValue({ id: 'pc1', enabled: false });

      await api.updateConfig('pc1', { enabled: false });

      expect(mockRequest).toHaveBeenCalledWith('/pricing/pc1', { method: 'PATCH', data: { enabled: false } });
    });

    it('PUTs /pricing/batch with { items } for batchUpsertConfigs()', async () => {
      (mockRequest as any).mockResolvedValue([{ id: 'pc1' }]);

      expect(await api.batchUpsertConfigs([config])).toEqual([{ id: 'pc1' }]);
      expect(mockRequest).toHaveBeenCalledWith('/pricing/batch', { method: 'PUT', data: { items: [config] } });
    });

    it('DELETEs /pricing/:id for deleteConfig()', async () => {
      (mockRequest as any).mockResolvedValue(null);

      await expect(api.deleteConfig('pc1')).resolves.toBeUndefined();
      expect(mockRequest).toHaveBeenCalledWith('/pricing/pc1', { method: 'DELETE' });
    });
  });
});
