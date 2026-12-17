import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventsAPI } from '../src/api/events';
import { EventChannelsAPI } from '../src/api/eventChannels';
import { EventCostComponentsAPI } from '../src/api/eventCostComponents';
import { EventInstancesAPI, EventSeriesAPI } from '../src/api/eventInstances';
import { EventPurchaseGroupsAPI } from '../src/api/eventPurchaseGroups';
import { EventTablesAPI } from '../src/api/eventTables';
import { RequestFn } from '../src/http/request';

describe('EventsAPI', () => {
  const mockRequest: RequestFn = vi.fn();
  const settings = { debug: false };
  let api: EventsAPI;

  beforeEach(() => {
    vi.clearAllMocks();
    (mockRequest as any).mockResolvedValue({ ok: true });
    api = new EventsAPI(mockRequest, settings);
  });

  it('exposes the sub-resource groups', () => {
    expect(api.instances).toBeInstanceOf(EventInstancesAPI);
    expect(api.series).toBeInstanceOf(EventSeriesAPI);
    expect(api.tables).toBeInstanceOf(EventTablesAPI);
    expect(api.purchaseGroups).toBeInstanceOf(EventPurchaseGroupsAPI);
    expect(api.costComponents).toBeInstanceOf(EventCostComponentsAPI);
    expect(api.channels).toBeInstanceOf(EventChannelsAPI);
  });

  it('shares the request function with sub-resources', async () => {
    await api.tables.list('e1');
    expect(mockRequest).toHaveBeenCalledWith('/events/e1/tables');
  });

  describe('existing methods', () => {
    it('calls /events/:id for fetch()', async () => {
      const mockEvent = { id: 'event-1', name: 'Test Event' };
      (mockRequest as any).mockResolvedValue(mockEvent);

      const result = await api.fetch('event-1');

      expect(mockRequest).toHaveBeenCalledWith('/events/event-1');
      expect(result).toEqual(mockEvent);
    });

    it('fetch() forwards optional query', async () => {
      await api.fetch('event-1', { mode: 'preview', includeInstances: true, listingId: 'primary', format: 'friendly' });
      expect(mockRequest).toHaveBeenCalledWith('/events/event-1', {
        query: { mode: 'preview', includeInstances: true, listingId: 'primary', format: 'friendly' },
      });
    });

    it('calls /events/:id/tickets for tickets()', async () => {
      const mockTickets = [{ id: 't1' }, { id: 't2' }];
      (mockRequest as any).mockResolvedValue(mockTickets);

      const result = await api.tickets('event-2');

      expect(mockRequest).toHaveBeenCalledWith('/events/event-2/tickets');
      expect(result).toEqual(mockTickets);
    });

    it('tickets() forwards status/format/listingId', async () => {
      await api.tickets('event-2', { status: ['live', 'sold_out'], format: 'friendly', listingId: 'l1' });
      expect(mockRequest).toHaveBeenCalledWith('/events/event-2/tickets', {
        query: { status: ['live', 'sold_out'], format: 'friendly', listingId: 'l1' },
      });
    });

    it('list() without filters', async () => {
      await api.list();
      expect(mockRequest).toHaveBeenCalledWith('/events', {});
    });

    it('list() splits pagination from the query', async () => {
      await api.list({ status: 'live,started', tags: ['a', 'b'], near: '1,2', pagination: { page: 2, size: 10 } });
      expect(mockRequest).toHaveBeenCalledWith('/events', {
        query: { status: 'live,started', tags: ['a', 'b'], near: '1,2' },
        pagination: { page: 2, size: 10 },
      });
    });

    it('attendees() without filters', async () => {
      await api.attendees('e1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/attendees', {});
    });

    it('attendees() sends orderId in the query and pagination separately', async () => {
      await api.attendees('e1', { orderId: 'o1', pagination: { page: 1, size: 50 } });
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/attendees', {
        query: { orderId: 'o1' },
        pagination: { page: 1, size: 50 },
      });
    });

    it('blocks() unwraps { blocks }', async () => {
      (mockRequest as any).mockResolvedValue({ blocks: [{ id: 'b1' }] });
      const blocks = await api.blocks('e1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/blocks');
      expect(blocks).toEqual([{ id: 'b1' }]);
    });

    it('search() still hits /events/search (deprecated)', async () => {
      await api.search({ status: 'live', pagination: { page: 1, size: 5 } });
      expect(mockRequest).toHaveBeenCalledWith('/events/search', {
        query: { status: 'live' },
        pagination: { page: 1, size: 5 },
      });
    });

    it('create() posts { event, context } without query by default', async () => {
      await api.create({ name: 'X' } as any, { refId: 'r' });
      expect(mockRequest).toHaveBeenCalledWith('/events', {
        method: 'POST',
        data: { event: { name: 'X' }, context: { refId: 'r' } },
      });
    });

    it('create() adds ?meta=true when requested', async () => {
      await api.create({ name: 'X' } as any, undefined, { meta: true });
      expect(mockRequest).toHaveBeenCalledWith('/events', {
        method: 'POST',
        data: { event: { name: 'X' }, context: undefined },
        query: { meta: true },
      });
    });

    it('update() patches { event, context }', async () => {
      await api.update('e1', { name: 'Y' }, { uid: 'u' });
      expect(mockRequest).toHaveBeenCalledWith('/events/e1', {
        method: 'PATCH',
        data: { event: { name: 'Y' }, context: { uid: 'u' } },
      });
    });

    it('createTickets() wraps a single ticket as { ticket }', async () => {
      await api.createTickets('e1', { name: 'GA' }, { refId: 'r' });
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/tickets', {
        method: 'POST',
        data: { ticket: { name: 'GA' }, context: { refId: 'r' } },
      });
    });

    it('createTickets() sends an array as { tickets } with ?meta', async () => {
      await api.createTickets('e1', [{ name: 'A' }, { name: 'B' }], undefined, { meta: true });
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/tickets', {
        method: 'POST',
        data: { tickets: [{ name: 'A' }, { name: 'B' }], context: undefined },
        query: { meta: true },
      });
    });

    it('updateTicket() patches { ticket, context }', async () => {
      await api.updateTicket('e1', 't1', { capacity: null }, { refId: 'r' });
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/tickets/t1', {
        method: 'PATCH',
        data: { ticket: { capacity: null }, context: { refId: 'r' } },
      });
    });

    it('deleteTicket() sends DELETE', async () => {
      await api.deleteTicket('e1', 't1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/tickets/t1', { method: 'DELETE' });
    });
  });

  describe('event operations', () => {
    it('propagate() patches with ?propagate=true', async () => {
      await api.propagate('s1', { name: 'N' });
      expect(mockRequest).toHaveBeenCalledWith('/events/s1', {
        method: 'PATCH',
        data: { event: { name: 'N' } },
        query: { propagate: true },
      });
    });

    it('delete() without options has no query', async () => {
      await api.delete('e1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1', { method: 'DELETE' });
    });

    it('delete() cascade', async () => {
      await api.delete('e1', { cascade: true });
      expect(mockRequest).toHaveBeenCalledWith('/events/e1', { method: 'DELETE', query: { cascade: true } });
    });

    it('delete() orphan', async () => {
      await api.delete('e1', { orphan: true });
      expect(mockRequest).toHaveBeenCalledWith('/events/e1', { method: 'DELETE', query: { orphan: true } });
    });

    it('clone() posts start/end/config', async () => {
      const input = { start: '2027-01-01T00:00:00Z', end: '2027-01-01T03:00:00Z', config: { includeTickets: true } };
      (mockRequest as any).mockResolvedValue({ id: 'new' });
      const res = await api.clone('e1', input);
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/clone', { method: 'POST', data: input });
      expect(res).toEqual({ id: 'new' });
    });

    it('export() defaults to json with no query', async () => {
      await api.export('s1');
      expect(mockRequest).toHaveBeenCalledWith('/events/s1/export', undefined);
    });

    it('export() csv passes format and returns the text', async () => {
      (mockRequest as any).mockResolvedValue('a,b');
      const csv = await api.export('s1', 'csv');
      expect(mockRequest).toHaveBeenCalledWith('/events/s1/export', { query: { format: 'csv' } });
      expect(csv).toBe('a,b');
    });

    it('setLocation() posts the placeId', async () => {
      await api.setLocation('e1', 'place1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/set-location', {
        method: 'POST',
        data: { placeId: 'place1' },
      });
    });

    it('locations() queries by placeId', async () => {
      await api.locations('place1');
      expect(mockRequest).toHaveBeenCalledWith('/events/locations', { query: { placeId: 'place1' } });
    });

    it('barcodes() defaults to no query', async () => {
      await api.barcodes('e1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/barcodes', undefined);
    });

    it('barcodes() passes the format', async () => {
      await api.barcodes('e1', 'json');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/barcodes', { query: { format: 'json' } });
    });
  });

  describe('stats and analytics', () => {
    it('stats()', async () => {
      await api.stats('s1');
      expect(mockRequest).toHaveBeenCalledWith('/events/s1/stats');
    });

    it('analyticsComparison()', async () => {
      await api.analyticsComparison('s1');
      expect(mockRequest).toHaveBeenCalledWith('/events/s1/analytics/comparison');
    });

    it('analyticsTrends() without and with query', async () => {
      await api.analyticsTrends('s1');
      expect(mockRequest).toHaveBeenLastCalledWith('/events/s1/analytics/trends');
      await api.analyticsTrends('s1', { metric: 'attendance', period: 'monthly' });
      expect(mockRequest).toHaveBeenLastCalledWith('/events/s1/analytics/trends', {
        query: { metric: 'attendance', period: 'monthly' },
      });
    });

    it('analyticsHealth()', async () => {
      await api.analyticsHealth('s1');
      expect(mockRequest).toHaveBeenCalledWith('/events/s1/analytics/health');
    });
  });

  describe('attendees', () => {
    it('attendee()', async () => {
      await api.attendee('e1', 'a1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/attendees/a1');
    });

    it('addAttendees() wraps one attendee as { attendee }', async () => {
      await api.addAttendees('e1', { profile: { first: 'A' } } as any, { allowOverwrite: true });
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/attendees', {
        method: 'POST',
        data: { attendee: { profile: { first: 'A' } }, options: { allowOverwrite: true } },
      });
    });

    it('addAttendees() sends an array as { attendees }', async () => {
      await api.addAttendees('e1', [{ id: 'x' } as any]);
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/attendees', {
        method: 'POST',
        data: { attendees: [{ id: 'x' }], options: undefined },
      });
    });

    it('removeAttendee()', async () => {
      await api.removeAttendee('e1', 'a1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/attendees/a1', { method: 'DELETE' });
    });

    it('removeAttendees() sends the selector as the DELETE body', async () => {
      await api.removeAttendees('e1', { ids: ['a1', 'a2'] });
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/attendees', {
        method: 'DELETE',
        data: { ids: ['a1', 'a2'] },
      });
    });

    it('inviteAttendee()', async () => {
      await api.inviteAttendee('e1', 'a1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/attendees/a1/invite', { method: 'POST' });
    });
  });

  describe('tickets and pricing', () => {
    it('ticket() without and with query', async () => {
      await api.ticket('e1', 't1');
      expect(mockRequest).toHaveBeenLastCalledWith('/events/e1/tickets/t1');
      await api.ticket('e1', 't1', { format: 'friendly', listingId: 'l1' });
      expect(mockRequest).toHaveBeenLastCalledWith('/events/e1/tickets/t1', {
        query: { format: 'friendly', listingId: 'l1' },
      });
    });

    it('reorderTickets()', async () => {
      await api.reorderTickets('e1', [{ id: 't1', sorting: 1 }, { id: 't2', sorting: 0 }]);
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/tickets/reorder', {
        method: 'PATCH',
        data: { tickets: [{ id: 't1', sorting: 1 }, { id: 't2', sorting: 0 }] },
      });
    });

    it('instanceTickets()', async () => {
      await api.instanceTickets('s1', 'i1');
      expect(mockRequest).toHaveBeenCalledWith('/events/s1/tickets/instances/i1/tickets');
    });

    it('ticketCurrentPrice()', async () => {
      await api.ticketCurrentPrice('e1', 't1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/tickets/t1/current-price');
    });

    it('ticketPricing()', async () => {
      await api.ticketPricing('e1', 't1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/tickets/t1/pricing');
    });

    it('setTicketPricing() from a template', async () => {
      await api.setTicketPricing('e1', 't1', { sourceUrn: 'urn:x' });
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/tickets/t1/pricing', {
        method: 'POST',
        data: { sourceUrn: 'urn:x' },
      });
    });

    it('setTicketPricing() inline', async () => {
      await api.setTicketPricing('e1', 't1', { model: 'TIME', config: { steps: [] } });
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/tickets/t1/pricing', {
        method: 'POST',
        data: { model: 'TIME', config: { steps: [] } },
      });
    });

    it('clearTicketPricing()', async () => {
      await api.clearTicketPricing('e1', 't1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/tickets/t1/pricing', { method: 'DELETE' });
    });

    it('bumpTicketPrice()', async () => {
      await api.bumpTicketPrice('e1', 't1', 500, 'late surge');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/tickets/t1/bump', {
        method: 'POST',
        data: { amount: 500, note: 'late surge' },
      });
    });
  });
});
