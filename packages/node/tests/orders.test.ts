import { describe, it, expect, vi, beforeEach } from 'vitest';
import { OrdersAPI } from '../src/api/orders';
import { OrderRefundRequestsAPI } from '../src/api/orderRefundRequests';
import { RequestFn } from '../src/http/request';

describe('OrdersAPI', () => {
  const mockRequest = vi.fn() as unknown as RequestFn & ReturnType<typeof vi.fn>;
  const settings = { debug: false };
  let api: OrdersAPI;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequest.mockResolvedValue({ ok: true });
    api = new OrdersAPI(mockRequest, settings);
  });

  describe('fetch', () => {
    it('calls /orders/:id with uid in the path', async () => {
      const mockOrder = { order: { id: 'order-1' } };
      mockRequest.mockResolvedValue(mockOrder);
      const result = await api.fetch('order-1', 'user-xyz');
      expect(mockRequest).toHaveBeenCalledWith('/orders/order-1?uid=user-xyz');
      expect(result).toEqual(mockOrder);
    });

    it('calls /orders/:id without a query', async () => {
      await api.fetch('order-1');
      expect(mockRequest).toHaveBeenCalledWith('/orders/order-1');
    });

    it('sends mode and expand as query', async () => {
      await api.fetch('order-1', undefined, { mode: 'full', expand: ['notes', 'provenance'] });
      expect(mockRequest).toHaveBeenCalledWith('/orders/order-1', {
        query: { mode: 'full', expand: 'notes,provenance' },
      });
    });
  });

  describe('attendees / listAttendees', () => {
    it('attendees(id) calls /orders/:id/attendees', async () => {
      await api.attendees('o1');
      expect(mockRequest).toHaveBeenCalledWith('/orders/o1/attendees');
    });

    it('attendees(id, uid) keeps the uid query', async () => {
      await api.attendees('o1', 'u1');
      expect(mockRequest).toHaveBeenCalledWith('/orders/o1/attendees?uid=u1');
    });

    it('listAttendees() calls /orders/attendees', async () => {
      await api.listAttendees();
      expect(mockRequest).toHaveBeenCalledWith('/orders/attendees', {});
    });

    it('listAttendees joins list filters with commas', async () => {
      await api.listAttendees({
        search: 'jane',
        status: ['attending', 'checkedIn'],
        eventIds: ['evt_1', 'evt_2'],
        excludeEventIds: 'evt_3',
        eventId: 'evt_9',
        orderBy: 'name',
        order: 'asc',
        pagination: { page: 2, size: 50 },
      });
      expect(mockRequest).toHaveBeenCalledWith('/orders/attendees', {
        query: {
          search: 'jane',
          status: 'attending,checkedIn',
          eventIds: 'evt_1,evt_2',
          excludeEventIds: 'evt_3',
          eventId: 'evt_9',
          orderBy: 'name',
          order: 'asc',
        },
        pagination: { page: 2, size: 50 },
      });
    });
  });

  describe('list', () => {
    it('calls /orders with no options when there are no filters', async () => {
      await api.list();
      expect(mockRequest).toHaveBeenCalledWith('/orders', {});
    });

    it('sends the new filters', async () => {
      await api.list({
        search: 'smith',
        status: ['placed', 'refunded'],
        contextId: 'evt_1',
        offeringId: ['t1', 't2'],
        linked: 'exclude',
        createdFrom: '2026-01-01T00:00:00Z',
        createdTo: '2026-02-01T00:00:00Z',
        orderBy: 'total',
        order: 'desc',
        pagination: { page: 3, size: 10 },
      });
      expect(mockRequest).toHaveBeenCalledWith('/orders', {
        query: {
          search: 'smith',
          status: 'placed,refunded',
          contextId: 'evt_1',
          offeringId: 't1,t2',
          linked: 'exclude',
          createdFrom: '2026-01-01T00:00:00Z',
          createdTo: '2026-02-01T00:00:00Z',
          orderBy: 'total',
          order: 'desc',
        },
        pagination: { page: 3, size: 10 },
      });
    });

    it('maps deprecated startDate/endDate to createdFrom/createdTo', async () => {
      await api.list({ status: 'placed', startDate: '2026-01-01', endDate: '2026-02-01' });
      expect(mockRequest).toHaveBeenCalledWith('/orders', {
        query: { status: 'placed', createdFrom: '2026-01-01', createdTo: '2026-02-01' },
        pagination: undefined,
      });
    });

    it('prefers createdFrom/createdTo over the deprecated keys', async () => {
      await api.list({ startDate: 'old', endDate: 'old', createdFrom: 'new-from', createdTo: 'new-to' });
      expect(mockRequest).toHaveBeenCalledWith('/orders', {
        query: { createdFrom: 'new-from', createdTo: 'new-to' },
        pagination: undefined,
      });
    });

    it('returns the paginated envelope untouched', async () => {
      const page = { results: [{ id: 'a' }], pagination: { page: 1, size: 20, total: 1 } };
      mockRequest.mockResolvedValue(page);
      expect(await api.list()).toEqual(page);
    });
  });

  describe('create / update', () => {
    const input = {
      order: { contextId: 'evt_1', items: [{ offeringId: 't1', quantity: 2 }] },
      attendees: [{ orderItemId: 'i1' }],
    } as any;

    it('POSTs /orders', async () => {
      await api.create(input);
      expect(mockRequest).toHaveBeenCalledWith('/orders', { method: 'POST', data: input });
    });

    it('sends the meta query when asked', async () => {
      await api.create(input, { meta: true });
      expect(mockRequest).toHaveBeenCalledWith('/orders', { method: 'POST', data: input, query: { meta: true } });
    });

    it('PATCHes /orders/:id', async () => {
      await api.update('o1', { status: 'voided' });
      expect(mockRequest).toHaveBeenCalledWith('/orders/o1', { method: 'PATCH', data: { status: 'voided' } });
    });
  });

  describe('action', () => {
    it('POSTs /orders/:id/actions with action and data', async () => {
      await api.action('o1', { action: 'void', data: { reason: 'dup' } });
      expect(mockRequest).toHaveBeenCalledWith('/orders/o1/actions', {
        method: 'POST',
        data: { action: 'void', data: { reason: 'dup' } },
      });
    });

    it('includes the optional context', async () => {
      await api.action('o1', { action: 'add_note', data: { note: 'hi' } }, { organizerId: 'org_1' });
      expect(mockRequest).toHaveBeenCalledWith('/orders/o1/actions', {
        method: 'POST',
        data: { action: 'add_note', data: { note: 'hi' }, context: { organizerId: 'org_1' } },
      });
    });
  });

  describe('audit / transactions', () => {
    it('GETs /orders/:id/audit', async () => {
      await api.audit('o1');
      expect(mockRequest).toHaveBeenCalledWith('/orders/o1/audit');
    });

    it('GETs /orders/:id/transactions', async () => {
      await api.transactions('o1');
      expect(mockRequest).toHaveBeenCalledWith('/orders/o1/transactions');
    });
  });

  describe('balance', () => {
    it('getBalance GETs /orders/:id/balance', async () => {
      await api.getBalance('o1');
      expect(mockRequest).toHaveBeenCalledWith('/orders/o1/balance');
    });

    it('createBalance POSTs the input', async () => {
      const input = { note: 'fees', items: [{ name: 'Fee', bucket: 'fee' as const, amount: 500 }] };
      await api.createBalance('o1', input);
      expect(mockRequest).toHaveBeenCalledWith('/orders/o1/balance', { method: 'POST', data: input });
    });

    it('createBalance defaults to an empty body', async () => {
      await api.createBalance('o1');
      expect(mockRequest).toHaveBeenCalledWith('/orders/o1/balance', { method: 'POST', data: {} });
    });

    it('deleteBalance DELETEs /orders/:id/balance', async () => {
      await api.deleteBalance('o1');
      expect(mockRequest).toHaveBeenCalledWith('/orders/o1/balance', { method: 'DELETE' });
    });
  });

  describe('transfer', () => {
    it('POSTs the linked-replacement contract to /orders/:id/transfers', async () => {
      const input = {
        requestId: '11111111-1111-4111-8111-111111111111',
        targetContextId: 'evt_2',
        reason: 'moved',
        allowOversell: true,
        transfers: [{ toOfferingId: 'tk_2', attendeeIds: ['a1', 'a2'] }],
      };
      const result = { action: 'transfer', orderId: 'ord_new', orderNumber: '1', replayed: false };
      mockRequest.mockResolvedValue(result);
      expect(await api.transfer('o1', input)).toEqual(result);
      expect(mockRequest).toHaveBeenCalledWith('/orders/o1/transfers', { method: 'POST', data: input });
    });

    it('transferLegacy POSTs /orders/:id/transfer', async () => {
      const input = { contextId: 'evt_2', offeringIds: { a: 'b' } };
      await api.transferLegacy('o1', input);
      expect(mockRequest).toHaveBeenCalledWith('/orders/o1/transfer', { method: 'POST', data: input });
    });
  });

  describe('channel orders and carts', () => {
    it('createChannelOrder POSTs /orders/channel', async () => {
      const input = {
        eventId: 'evt_1',
        items: [{ ticketId: 't1', quantity: 1 }],
        customer: { firstName: 'A', lastName: 'B', email: 'a@b.co' },
      };
      await api.createChannelOrder(input);
      expect(mockRequest).toHaveBeenCalledWith('/orders/channel', { method: 'POST', data: input });
    });

    it('listCarts() calls /orders/carts', async () => {
      await api.listCarts();
      expect(mockRequest).toHaveBeenCalledWith('/orders/carts', {});
    });

    it('listCarts sends filters and pagination', async () => {
      await api.listCarts({ status: ['started', 'abandoned'], orderBy: 'cartValue', order: 'desc', pagination: { page: 1, size: 5 } });
      expect(mockRequest).toHaveBeenCalledWith('/orders/carts', {
        query: { status: 'started,abandoned', orderBy: 'cartValue', order: 'desc' },
        pagination: { page: 1, size: 5 },
      });
    });

    it('promoteCart POSTs /orders/carts/:id/promote', async () => {
      await api.promoteCart('cart_1', { note: 'paid offline', transactionId: 'tx1' });
      expect(mockRequest).toHaveBeenCalledWith('/orders/carts/cart_1/promote', {
        method: 'POST',
        data: { note: 'paid offline', transactionId: 'tx1' },
      });
    });
  });

  it('sendConfirmation POSTs /orders/:id/send-confirmation', async () => {
    mockRequest.mockResolvedValue({ queued: true });
    expect(await api.sendConfirmation('o1')).toEqual({ queued: true });
    expect(mockRequest).toHaveBeenCalledWith('/orders/o1/send-confirmation', { method: 'POST' });
  });

  it('exposes refundRequests as a sub-resource', () => {
    expect(api.refundRequests).toBeInstanceOf(OrderRefundRequestsAPI);
  });
});
