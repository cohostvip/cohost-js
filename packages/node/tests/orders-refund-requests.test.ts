import { describe, it, expect, vi, beforeEach } from 'vitest';
import { OrderRefundRequestsAPI } from '../src/api/orderRefundRequests';
import { OrdersAPI } from '../src/api/orders';
import { RequestFn } from '../src/http/request';

describe('OrderRefundRequestsAPI', () => {
  const mockRequest = vi.fn() as unknown as RequestFn & ReturnType<typeof vi.fn>;
  const settings = { debug: false };
  let api: OrderRefundRequestsAPI;
  const lineItems = [{ offeringId: 't1', offeringName: 'GA', quantity: 1, refundAmount: 1000 }];

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequest.mockResolvedValue({ id: 'rr1' });
    api = new OrderRefundRequestsAPI(mockRequest, settings);
  });

  it('list GETs /orders/:id/refund-requests', async () => {
    await api.list('o1');
    expect(mockRequest).toHaveBeenCalledWith('/orders/o1/refund-requests');
  });

  it('get GETs /orders/:id/refund-requests/:reqId', async () => {
    expect(await api.get('o1', 'rr1')).toEqual({ id: 'rr1' });
    expect(mockRequest).toHaveBeenCalledWith('/orders/o1/refund-requests/rr1');
  });

  it('create POSTs the reason and lineItems', async () => {
    const input = { reason: 'sick', lineItems: [{ offeringId: 't1', offeringName: 'GA', quantity: 1 }] };
    await api.create('o1', input);
    expect(mockRequest).toHaveBeenCalledWith('/orders/o1/refund-requests', { method: 'POST', data: input });
  });

  it('update PATCHes the request', async () => {
    await api.update('o1', 'rr1', { reason: 'new' });
    expect(mockRequest).toHaveBeenCalledWith('/orders/o1/refund-requests/rr1', {
      method: 'PATCH',
      data: { reason: 'new' },
    });
  });

  it('approve POSTs /approve', async () => {
    const input = { lineItems, customerNotification: { enabled: true, message: 'ok' } };
    await api.approve('o1', 'rr1', input);
    expect(mockRequest).toHaveBeenCalledWith('/orders/o1/refund-requests/rr1/approve', { method: 'POST', data: input });
  });

  it('reject POSTs /reject', async () => {
    const input = { rejectionReason: 'late' };
    await api.reject('o1', 'rr1', input);
    expect(mockRequest).toHaveBeenCalledWith('/orders/o1/refund-requests/rr1/reject', { method: 'POST', data: input });
  });

  it('recordOffline POSTs /record-offline', async () => {
    const input = { lineItems, offlineMethod: 'cash', offlineReason: 'at door', offlineReference: 'r-1' };
    await api.recordOffline('o1', 'rr1', input);
    expect(mockRequest).toHaveBeenCalledWith('/orders/o1/refund-requests/rr1/record-offline', {
      method: 'POST',
      data: input,
    });
  });

  it('addNote POSTs /notes', async () => {
    const input = { content: 'called', authorName: 'Sam' };
    await api.addNote('o1', 'rr1', input);
    expect(mockRequest).toHaveBeenCalledWith('/orders/o1/refund-requests/rr1/notes', { method: 'POST', data: input });
  });

  it('is reachable through OrdersAPI.refundRequests', async () => {
    await new OrdersAPI(mockRequest, settings).refundRequests.list('o9');
    expect(mockRequest).toHaveBeenCalledWith('/orders/o9/refund-requests');
  });
});
