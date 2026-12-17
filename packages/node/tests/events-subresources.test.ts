import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventsAPI } from '../src/api/events';
import { RequestFn } from '../src/http/request';

describe('EventsAPI sub-resources', () => {
  const mockRequest: RequestFn = vi.fn();
  let events: EventsAPI;

  beforeEach(() => {
    vi.clearAllMocks();
    (mockRequest as any).mockResolvedValue({ ok: true });
    events = new EventsAPI(mockRequest, { debug: false });
  });

  describe('instances', () => {
    it('list() without query', async () => {
      await events.instances.list('s1');
      expect(mockRequest).toHaveBeenCalledWith('/events/s1/instances');
    });

    it('list() with limit/offset/status returns the paginated result untouched', async () => {
      const page = { results: [{ id: 'i1' }], pagination: { total: 1, size: 5, page: 2 } };
      (mockRequest as any).mockResolvedValue(page);
      const res = await events.instances.list('s1', { limit: 5, offset: 5, status: 'live' });
      expect(mockRequest).toHaveBeenCalledWith('/events/s1/instances', {
        query: { limit: 5, offset: 5, status: 'live' },
      });
      expect(res).toEqual(page);
    });

    it('get()', async () => {
      await events.instances.get('s1', 'i1');
      expect(mockRequest).toHaveBeenCalledWith('/events/s1/instances/i1');
    });

    it('create() posts the instance as the body', async () => {
      const body = { start: '2027-01-01T19:00:00Z', end: '2027-01-01T22:00:00Z', name: 'Fri' };
      await events.instances.create('s1', body);
      expect(mockRequest).toHaveBeenCalledWith('/events/s1/instances', { method: 'POST', data: body });
    });

    it('update() patches the updates as the body', async () => {
      await events.instances.update('s1', 'i1', { name: 'New' });
      expect(mockRequest).toHaveBeenCalledWith('/events/s1/instances/i1', {
        method: 'PATCH',
        data: { name: 'New' },
      });
    });

    it('delete()', async () => {
      await events.instances.delete('s1', 'i1');
      expect(mockRequest).toHaveBeenCalledWith('/events/s1/instances/i1', { method: 'DELETE' });
    });

    it('resolved()', async () => {
      await events.instances.resolved('s1', 'i1');
      expect(mockRequest).toHaveBeenCalledWith('/events/s1/instances/i1/resolved');
    });

    it('revert() posts the field list', async () => {
      await events.instances.revert('s1', 'i1', ['name', 'description']);
      expect(mockRequest).toHaveBeenCalledWith('/events/s1/instances/i1/revert', {
        method: 'POST',
        data: { fields: ['name', 'description'] },
      });
    });

    it('bulk() posts { instances }', async () => {
      const instances = [{ start: 'a', end: 'b' }, { start: 'c', end: 'd' }];
      await events.instances.bulk('s1', instances);
      expect(mockRequest).toHaveBeenCalledWith('/events/s1/instances/bulk', {
        method: 'POST',
        data: { instances },
      });
    });
  });

  describe('series', () => {
    it('update() patches { series }', async () => {
      await events.series.update('s1', { recurrencePatterns: [] });
      expect(mockRequest).toHaveBeenCalledWith('/events/series/s1', {
        method: 'PATCH',
        data: { series: { recurrencePatterns: [] } },
      });
    });

    it('instances()', async () => {
      await events.series.instances('s1');
      expect(mockRequest).toHaveBeenCalledWith('/events/series/s1/instances');
    });

    it('createInstances() with a pattern', async () => {
      await events.series.createInstances('s1', { pattern: { frequency: 'weekly' } });
      expect(mockRequest).toHaveBeenCalledWith('/events/series/s1/instances', {
        method: 'POST',
        data: { pattern: { frequency: 'weekly' } },
      });
    });

    it('createInstances() with explicit instances', async () => {
      await events.series.createInstances('s1', { instances: [{ start: 'a', end: 'b' }] });
      expect(mockRequest).toHaveBeenCalledWith('/events/series/s1/instances', {
        method: 'POST',
        data: { instances: [{ start: 'a', end: 'b' }] },
      });
    });
  });

  describe('tables', () => {
    const table: any = { id: 't1', section: 'A', capacity: 8 };

    it('list()', async () => {
      await events.tables.list('e1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/tables');
    });

    it('get()', async () => {
      await events.tables.get('e1', 't1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/tables/t1');
    });

    it('create() wraps { table }', async () => {
      await events.tables.create('e1', table);
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/tables', { method: 'POST', data: { table } });
    });

    it('update() patches { table }', async () => {
      await events.tables.update('e1', 't1', { capacity: 10 });
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/tables/t1', {
        method: 'PATCH',
        data: { table: { capacity: 10 } },
      });
    });

    it('delete()', async () => {
      await events.tables.delete('e1', 't1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/tables/t1', { method: 'DELETE' });
    });
  });

  describe('purchaseGroups', () => {
    it('list()', async () => {
      await events.purchaseGroups.list('e1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/purchase-groups');
    });

    it('get()', async () => {
      await events.purchaseGroups.get('e1', 'pg1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/purchase-groups/pg1');
    });

    it('update() sends the updates as the body', async () => {
      await events.purchaseGroups.update('e1', 'pg1', { description: 'VIP' });
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/purchase-groups/pg1', {
        method: 'PATCH',
        data: { description: 'VIP' },
      });
    });

    it('delete()', async () => {
      await events.purchaseGroups.delete('e1', 'pg1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/purchase-groups/pg1', { method: 'DELETE' });
    });

    it('merge() targets the path group', async () => {
      const input = { sourceGroupId: 'pg2', combinedSize: 10, note: 'merge' };
      await events.purchaseGroups.merge('e1', 'pg1', input);
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/purchase-groups/pg1/merge', {
        method: 'POST',
        data: input,
      });
    });

    it('split()', async () => {
      const input = { groups: [{ size: 4, orderIds: ['o1'] }, { size: 4, orderIds: ['o2'] }], note: 'split' };
      await events.purchaseGroups.split('e1', 'pg1', input);
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/purchase-groups/pg1/split', {
        method: 'POST',
        data: input,
      });
    });

    it('moveOrder()', async () => {
      await events.purchaseGroups.moveOrder('e1', 'pg1', 'o1', { toGroupId: 'pg2', note: 'n' });
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/purchase-groups/pg1/orders/o1/move', {
        method: 'POST',
        data: { toGroupId: 'pg2', note: 'n' },
      });
    });
  });

  describe('costComponents', () => {
    const cc: any = { name: 'Service fee', bucket: 'fee' };

    it('list()', async () => {
      await events.costComponents.list('e1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/cost-components');
    });

    it('get()', async () => {
      await events.costComponents.get('e1', 'c1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/cost-components/c1');
    });

    it('create() wraps { costComponent }', async () => {
      await events.costComponents.create('e1', cc);
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/cost-components', {
        method: 'POST',
        data: { costComponent: cc },
      });
    });

    it('update() patches { costComponent }', async () => {
      await events.costComponents.update('e1', 'c1', { enabled: false });
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/cost-components/c1', {
        method: 'PATCH',
        data: { costComponent: { enabled: false } },
      });
    });

    it('delete()', async () => {
      await events.costComponents.delete('e1', 'c1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/cost-components/c1', { method: 'DELETE' });
    });

    it('attach()', async () => {
      await events.costComponents.attach('e1', 'c1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/cost-components/c1/attach', { method: 'POST' });
    });
  });

  describe('channels', () => {
    it('list()', async () => {
      await events.channels.list('e1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/channels');
    });

    it('listings()', async () => {
      await events.channels.listings('e1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/channels/listings');
    });

    it('add()', async () => {
      await events.channels.add('e1', 'ch1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/channels/ch1', { method: 'PUT' });
    });

    it('remove()', async () => {
      await events.channels.remove('e1', 'ch1');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/channels/ch1', { method: 'DELETE' });
    });

    it('customization() without and with listingId', async () => {
      await events.channels.customization('e1', 'ch1');
      expect(mockRequest).toHaveBeenLastCalledWith('/events/e1/channels/ch1/customization');
      await events.channels.customization('e1', 'ch1', 'l2');
      expect(mockRequest).toHaveBeenLastCalledWith('/events/e1/channels/ch1/customization', {
        query: { listingId: 'l2' },
      });
    });

    it('saveCustomization() wraps { customization }', async () => {
      await events.channels.saveCustomization('e1', 'ch1', { name: 'VIP' });
      expect(mockRequest).toHaveBeenLastCalledWith('/events/e1/channels/ch1/customization', {
        method: 'PUT',
        data: { customization: { name: 'VIP' } },
      });
      await events.channels.saveCustomization('e1', 'ch1', { name: 'VIP' }, 'l2');
      expect(mockRequest).toHaveBeenLastCalledWith('/events/e1/channels/ch1/customization', {
        method: 'PUT',
        data: { customization: { name: 'VIP' } },
        query: { listingId: 'l2' },
      });
    });

    it('addListing()', async () => {
      await events.channels.addListing('e1', 'ch1', { name: 'VIP' });
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/channels/ch1/listings', {
        method: 'POST',
        data: { customization: { name: 'VIP' } },
      });
    });

    it('removeListing()', async () => {
      await events.channels.removeListing('e1', 'ch1', 'l2');
      expect(mockRequest).toHaveBeenCalledWith('/events/e1/channels/ch1/listings/l2', { method: 'DELETE' });
    });
  });
});
