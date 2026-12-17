import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SessionsAPI } from '../src/api/sessions';
import { RequestFn } from '../src/http/request';

describe('SessionsAPI', () => {
  const mockRequest = vi.fn() as unknown as RequestFn & ReturnType<typeof vi.fn>;
  const settings = { debug: false };
  let api: SessionsAPI;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequest.mockResolvedValue({ id: 'cs_1' });
    api = new SessionsAPI(mockRequest, settings);
  });

  it('start POSTs /cart/sessions with channel context', async () => {
    const input = {
      contextId: 'evt_1',
      captureMode: 'auth_only' as const,
      sessionContext: { channelId: 'ch_1', channelListingId: 'l1', ipAddresses: ['1.2.3.4'] },
    };
    expect(await api.start(input)).toEqual({ id: 'cs_1' });
    expect(mockRequest).toHaveBeenCalledWith('/cart/sessions', { method: 'POST', data: input });
  });

  it('get GETs /cart/sessions/:id', async () => {
    await api.get('cs_1');
    expect(mockRequest).toHaveBeenCalledWith('/cart/sessions/cs_1');
  });

  it('update PATCHes /cart/sessions/:id', async () => {
    await api.update('cs_1', { customer: { email: 'a@b.co' } });
    expect(mockRequest).toHaveBeenCalledWith('/cart/sessions/cs_1', {
      method: 'PATCH',
      data: { customer: { email: 'a@b.co' } },
    });
  });

  it('cancel DELETEs /cart/sessions/:id', async () => {
    await api.cancel('cs_1');
    expect(mockRequest).toHaveBeenCalledWith('/cart/sessions/cs_1', { method: 'DELETE' });
  });

  it('updateItem POSTs /cart/sessions/:id/item', async () => {
    const props = { itemId: 'i1', quantity: 2, options: { seat: 'A1' } };
    await api.updateItem('cs_1', props);
    expect(mockRequest).toHaveBeenCalledWith('/cart/sessions/cs_1/item', { method: 'POST', data: props });
  });

  it('deleteItem sends quantity 0 through updateItem', async () => {
    await api.deleteItem('cs_1', 'i1');
    expect(mockRequest).toHaveBeenCalledWith('/cart/sessions/cs_1/item', {
      method: 'POST',
      data: { itemId: 'i1', quantity: 0 },
    });
  });

  it('preValidate POSTs /payment/pre-validate', async () => {
    await api.preValidate('cs_1', { zip: '10001' });
    expect(mockRequest).toHaveBeenCalledWith('/cart/sessions/cs_1/payment/pre-validate', {
      method: 'POST',
      data: { zip: '10001' },
    });
  });

  it('getPaymentIntent POSTs /payment/payment-intent', async () => {
    await api.getPaymentIntent('cs_1');
    expect(mockRequest).toHaveBeenCalledWith('/cart/sessions/cs_1/payment/payment-intent', { method: 'POST' });
  });

  it('processPayment POSTs /payment/process', async () => {
    const data = { opaqueData: { dataDescriptor: 'd', dataValue: 'v' }, zip: '10001' };
    await api.processPayment('cs_1', data);
    expect(mockRequest).toHaveBeenCalledWith('/cart/sessions/cs_1/payment/process', { method: 'POST', data });
  });

  it('placeOrder POSTs /place-order with the inline transaction', async () => {
    const input = { transaction: { provider: 'authnet' as const, transId: 't1' } };
    await api.placeOrder('cs_1', input);
    expect(mockRequest).toHaveBeenCalledWith('/cart/sessions/cs_1/place-order', { method: 'POST', data: input });
  });

  it('placeOrder defaults to an empty body', async () => {
    await api.placeOrder('cs_1');
    expect(mockRequest).toHaveBeenCalledWith('/cart/sessions/cs_1/place-order', { method: 'POST', data: {} });
  });

  it('joinTableCommitment POSTs /join-table', async () => {
    await api.joinTableCommitment('cs_1', 'tc1');
    expect(mockRequest).toHaveBeenCalledWith('/cart/sessions/cs_1/join-table', {
      method: 'POST',
      data: { tableCommitmentId: 'tc1' },
    });
  });

  it('applyCoupon POSTs /coupons', async () => {
    await api.applyCoupon('cs_1', 'SAVE10');
    expect(mockRequest).toHaveBeenCalledWith('/cart/sessions/cs_1/coupons', { method: 'POST', data: { code: 'SAVE10' } });
  });

  it('deleteCoupon DELETEs /coupons/:couponId', async () => {
    await api.deleteCoupon('cs_1', 'cp1');
    expect(mockRequest).toHaveBeenCalledWith('/cart/sessions/cs_1/coupons/cp1', { method: 'DELETE' });
  });

  it('getOrderContext GETs /cart/order-context/:contextId', async () => {
    await api.getOrderContext('evt_1');
    expect(mockRequest).toHaveBeenCalledWith('/cart/order-context/evt_1', undefined);
  });

  it('getOrderContext sends the mode query', async () => {
    await api.getOrderContext('evt_1', 'full');
    expect(mockRequest).toHaveBeenCalledWith('/cart/order-context/evt_1', { query: { mode: 'full' } });
  });
});
