/**
 * Live API suite: runs the real client and transport against a running Cohost API.
 *
 * Skipped unless COHOST_LIVE_URL and COHOST_LIVE_TOKEN are set:
 *
 *   COHOST_LIVE_URL=https://api.cohost.vip/v1 COHOST_LIVE_TOKEN=... npx vitest run tests/live
 *
 * Read checks never change data. Write lifecycles run only with COHOST_LIVE_WRITE=1; each one
 * creates its own records in the token's company and deletes them again. Point writes at a
 * test company only.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CohostClient } from '../../src/client';
import { CohostError } from '../../src/error/CohostError';

const url = process.env.COHOST_LIVE_URL;
const token = process.env.COHOST_LIVE_TOKEN;
const writes = process.env.COHOST_LIVE_WRITE === '1';
const live = !!(url && token);

const client = new CohostClient({ token, settings: { apiUrl: url } });
const page = { pagination: { page: 1, size: 5 } };

/** First result of a list, or undefined. */
const first = <T>(list: { results: T[] } | T[]): T | undefined =>
  Array.isArray(list) ? list[0] : list.results[0];

const expectPaginated = (res: any) => {
  expect(Array.isArray(res.results)).toBe(true);
  expect(res.pagination).toBeTruthy();
};

/**
 * Delete a price adjustment / cost component and make it stick. Known server issue (Dec 2026): both
 * are still mirrored Firestore → Postgres by an async trigger, so a record deleted within seconds of
 * its creation is re-inserted 5-15s later. Re-delete until it stays gone.
 */
const deleteSettled = async (label: string, del: () => Promise<unknown>, get: () => Promise<unknown>) => {
  for (let attempt = 0; attempt < 4; attempt++) {
    await del().catch((e) => {
      if (!(e instanceof CohostError && e.statusCode === 404)) throw e;
    });
    await new Promise((r) => setTimeout(r, 20000));
    const back = await get().catch(() => null);
    if (!back) return;
    console.warn(`[live] ${label} came back after delete (async mirror); deleting again`);
  }
  throw new Error(`${label} keeps coming back after delete`);
};
const deleteCostComponentSettled = (id: string) =>
  deleteSettled(`cost component ${id}`, () => client.costComponents.delete(id), () => client.costComponents.get(id));
const deleteAdjustmentSettled = (id: string) =>
  deleteSettled(`price adjustment ${id}`, () => client.pricing.deleteAdjustment(id), () => client.pricing.getAdjustment(id));

describe.skipIf(!live)('live: reads', () => {
  let eventId: string;
  let ticketId: string | undefined;
  let orderId: string | undefined;

  beforeAll(async () => {
    const events = await client.events.list({ pagination: { page: 1, size: 20 } });
    expectPaginated(events);
    expect(events.results.length).toBeGreaterThan(0);
    // Prefer an event that has tickets, so ticket reads get exercised.
    for (const e of events.results) {
      const tickets = await client.events.tickets(e.id, { status: 'all' } as any);
      if (tickets.length) {
        eventId = e.id;
        ticketId = tickets[0].id;
        break;
      }
    }
    eventId ??= events.results[0].id;
    const orders = await client.orders.list(page);
    orderId = (first(orders) as { id?: string } | undefined)?.id;
  });

  it('users.me (null for a token with no user profile)', async () => {
    const me = await client.users.me();
    expect(me === null || typeof me === 'object').toBe(true);
  });

  it('events: fetch, tickets, attendees, blocks', async () => {
    const event = await client.events.fetch(eventId);
    expect(event.id).toBe(eventId);
    expect(Array.isArray(await client.events.tickets(eventId))).toBe(true);
    expectPaginated(await client.events.attendees(eventId, page));
    expect(Array.isArray(await client.events.blocks(eventId))).toBe(true);
  });

  it('events: list filters (organizerId, status)', async () => {
    const event = await client.events.fetch(eventId);
    const res = await client.events.list({ ...page, organizerId: (event as any).organizerId });
    expectPaginated(res);
  });

  it('events: stats, analytics, barcodes, export', async () => {
    // Stats and analytics are series-only; a single event answers 400 NOT_A_SERIES.
    for (const call of [
      () => client.events.stats(eventId),
      () => client.events.analyticsTrends(eventId),
      () => client.events.analyticsComparison(eventId),
    ]) {
      const res = await call().catch((e) => e);
      if (res instanceof CohostError) {
        expect(res.errorCode).toBe('NOT_A_SERIES');
        expect(res.statusCode).toBe(400);
      } else {
        expect(res).toBeTruthy();
      }
    }
    const barcodes = await client.events.barcodes(eventId);
    expect(typeof barcodes.data).toBe('string');
    const exported = await client.events.export(eventId, 'json').catch((e) => e);
    if (exported instanceof CohostError) expect(exported.errorCode).toBe('NOT_A_SERIES');
    else expect(Array.isArray(exported)).toBe(true);
  });

  it('events: sub-resources', async () => {
    expect(await client.events.instances.list(eventId)).toBeTruthy();
    expect(await client.events.tables.list(eventId)).toBeTruthy();
    expect(await client.events.purchaseGroups.list(eventId)).toBeTruthy();
    expect(await client.events.costComponents.list(eventId)).toBeTruthy();
    expect(await client.events.channels.list(eventId)).toBeTruthy();
    expect(await client.events.channels.listings(eventId)).toBeTruthy();
  });

  it('events: ticket reads', async () => {
    if (!ticketId) return;
    const ticket = await client.events.ticket(eventId, ticketId);
    expect(ticket.id).toBe(ticketId);
    expect(await client.events.ticketPricing(eventId, ticketId)).toBeDefined();
    expect(await client.events.ticketCurrentPrice(eventId, ticketId)).toBeTruthy();
  });

  it('orders: list filters', async () => {
    expectPaginated(await client.orders.list({ ...page, status: ['placed', 'refunded'], orderBy: 'created', order: 'desc' }));
    expectPaginated(await client.orders.list({ ...page, createdFrom: '2020-01-01T00:00:00Z', linked: 'exclude' }));
  });

  it('orders: fetch returns the order envelope', async () => {
    if (!orderId) return;
    const details = await client.orders.fetch(orderId);
    expect(details.order.id).toBe(orderId);
    expect(Array.isArray(await client.orders.attendees(orderId))).toBe(true);
    expect(await client.orders.audit(orderId)).toBeTruthy();
    expect(await client.orders.transactions(orderId)).toBeTruthy();
    expect(await client.orders.refundRequests.list(orderId)).toBeTruthy();
  });

  it('orders: balance read answers or 404s cleanly', async () => {
    if (!orderId) return;
    try {
      expect(await client.orders.getBalance(orderId)).toBeDefined();
    } catch (e) {
      expect(e).toBeInstanceOf(CohostError);
      expect((e as CohostError).statusCode).toBe(404);
    }
  });

  it('orders: attendees across orders, carts', async () => {
    expectPaginated(await client.orders.listAttendees({ ...page, contextId: eventId } as any));
    expect(await client.orders.listCarts(page as any)).toBeTruthy();
  });

  it('transactions.list', async () => {
    expectPaginated(await client.transactions.list(page as any));
  });

  it('coupons, webhooks, cost components, reports', async () => {
    expect(Array.isArray(await client.coupons.list())).toBe(true);
    expect(await client.webhooks.list()).toBeTruthy();
    expect(Array.isArray(await client.costComponents.list())).toBe(true);
    expect(await client.reports.list()).toBeTruthy();
  });

  it('pricing reads', async () => {
    expect(await client.pricing.listAdjustments()).toBeTruthy();
    expect(await client.pricing.listFormulas()).toBeTruthy();
    expect(await client.pricing.effectiveFees({ eventId } as any)).toBeTruthy();
  });

  it('organizers', async () => {
    const organizers = await client.organizers.list();
    expect(Array.isArray(organizers)).toBe(true);
    if (organizers[0]) expect((await client.organizers.fetch(organizers[0].id))?.id).toBe(organizers[0].id);
  });

  it('search.query', async () => {
    expect(await client.search.query({ q: 'party', limit: 3 })).toBeTruthy();
  });

  it('media.uploadTypes', async () => {
    expect(await client.media.uploadTypes()).toBeTruthy();
  });

  it('errors surface as CohostError with the HTTP status', async () => {
    const err = await client.events.fetch('sdk-live-missing-event').catch((e) => e);
    expect(err).toBeInstanceOf(CohostError);
    expect([403, 404]).toContain(err.statusCode);
  });
});

describe.skipIf(!live || !writes)('live: write lifecycles', () => {
  const stamp = `sdk-live-${Date.now()}`;
  // Undo steps run in reverse order; a failed undo fails the suite so leftovers are never silent.
  const cleanup: Array<[string, () => Promise<unknown>]> = [];
  const undo = (label: string, fn: () => Promise<unknown>) => cleanup.push([label, fn]);
  let eventId: string;
  let ticketId: string;
  let couponCode: string;

  beforeAll(async () => {
    const organizers = await client.organizers.list();
    const start = new Date(Date.now() + 30 * 864e5).toISOString();
    const end = new Date(Date.now() + 30 * 864e5 + 4 * 36e5).toISOString();
    const created = await client.events.create({
      name: `${stamp} event`,
      start,
      end,
      tz: 'America/New_York',
      status: 'draft',
      ...(organizers[0] ? { organizerId: organizers[0].id } : {}),
    } as any);
    eventId = created.id;
    expect(eventId).toBeTruthy();
    undo(`event ${eventId}`, () => client.events.delete(eventId));
  });

  afterAll(async () => {
    const failed: string[] = [];
    for (const [label, fn] of cleanup.reverse()) {
      await fn().catch((e) => failed.push(`${label}: ${e?.statusCode} ${e?.message}`));
    }
    expect(failed, 'cleanup left records behind').toEqual([]);
  });

  it('events: update + fetch', async () => {
    await client.events.update(eventId, { summary: `${stamp} summary` } as any);
    const event = await client.events.fetch(eventId, { mode: 'edit' } as any);
    expect(event.id).toBe(eventId);
  });

  it('tickets: create, get, update, reorder, delete', async () => {
    const res = await client.events.createTickets(eventId, [
      { refId: 'a', name: `${stamp} GA`, priceCategory: 'paid', costs: { cost: 'USD,1000' }, capacity: 10, status: 'live', minimumQuantity: 1, maximumQuantity: 4 },
      { refId: 'b', name: `${stamp} RSVP`, priceCategory: 'free', capacity: 5, status: 'live', minimumQuantity: 1, maximumQuantity: 4 },
    ]);
    const ids = Object.values(res.ids);
    expect(ids).toHaveLength(2);
    ticketId = res.ids.a;
    const ticket = await client.events.ticket(eventId, ticketId);
    expect(ticket.id).toBe(ticketId);
    expect(ticket.name).toBe(`${stamp} GA`);
    await client.events.updateTicket(eventId, ticketId, { capacity: 20 });
    expect((await client.events.ticket(eventId, ticketId)).capacity).toBe(20);
    await client.events.reorderTickets(eventId, [
      { id: res.ids.b, sorting: 0 },
      { id: res.ids.a, sorting: 1 },
    ]);
    await client.events.deleteTicket(eventId, res.ids.b);
    const live = await client.events.tickets(eventId);
    expect(live.map((t) => t.id)).toContain(res.ids.a);
    expect(live.map((t) => t.id)).not.toContain(res.ids.b);
  });

  it('events: clone + delete the clone', async () => {
    const start = new Date(Date.now() + 60 * 864e5).toISOString();
    const end = new Date(Date.now() + 60 * 864e5 + 4 * 36e5).toISOString();
    const clone = await client.events.clone(eventId, { start, end, config: { includeTickets: true } });
    const cloneId = (clone as any).id ?? (clone as any).event?.id;
    expect(cloneId).toBeTruthy();
    expect(cloneId).not.toBe(eventId);
    undo(`clone ${cloneId}`, () => client.events.delete(cloneId));
    expect((await client.events.fetch(cloneId)).id).toBe(cloneId);
  });

  it('tables: create, get, update, delete', async () => {
    const tableId = `${stamp}-t1`;
    await client.events.tables.create(eventId, {
      id: tableId,
      section: 'Main',
      label: 'T1',
      capacity: 6,
      active: true,
      allowedGroupings: ['6', '3-3'],
      availableGroupings: ['6', '3-3'],
      availableGroupSizes: [6],
      confirmedCommittedSeats: 0,
      softCommittedSeats: 0,
    });
    // Tables must go before their event: the API 500s deleting an event that still has tables.
    undo(`table ${tableId}`, () => client.events.tables.delete(eventId, tableId));
    const table = await client.events.tables.get(eventId, tableId);
    expect(table?.id).toBe(tableId);
    await client.events.tables.update(eventId, tableId, { ...table!, label: 'T1b' });
    expect((await client.events.tables.get(eventId, tableId))?.label).toBe('T1b');
    await client.events.tables.delete(eventId, tableId);
    expect(await client.events.tables.get(eventId, tableId).catch(() => null)).toBeFalsy();
  });

  it('coupons: create, update, delete', async () => {
    const input = {
      code: stamp.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-12),
      description: `${stamp} coupon`,
      type: 'coded' as const,
      percentOff: 10,
      offeringIds: [ticketId],
      contextIds: [`evt_${eventId}`],
    };
    couponCode = input.code;
    const coupon = await client.coupons.create(input);
    expect(coupon.id).toBeTruthy();
    undo(`coupon ${coupon.id}`, () => client.coupons.delete(coupon.id));
    const updated = await client.coupons.update(coupon.id, { ...input, percentOff: 15 });
    expect(updated.percentOff).toBe(15);
    expect((await client.coupons.list()).some((c) => c.id === coupon.id)).toBe(true);
  });

  it('webhooks: create, get, update, delete', async () => {
    const hook = await client.webhooks.create({
      name: `${stamp} hook`,
      url: 'https://example.com/cohost-sdk-live',
      events: ['order.created'],
      status: 'inactive',
    } as any);
    const hookId = (hook as any).id;
    expect(hookId).toBeTruthy();
    undo(`webhook ${hookId}`, () => client.webhooks.delete(hookId));
    expect(((await client.webhooks.get(hookId)) as any).id).toBe(hookId);
    const updated = await client.webhooks.update(hookId, { name: `${stamp} hook 2` });
    expect((updated as any).name ?? `${stamp} hook 2`).toBe(`${stamp} hook 2`);
  });

  it('cost components: global create/delete + event attach', async () => {
    const component = await client.costComponents.create({
      name: `${stamp} fee`,
      currency: 'USD',
      base: 'item',
      bucket: 'fee',
      recipient: 'organizer',
      payer: 'attendee',
      ops: [{ op: '+', value: 100 }],
      rules: [],
      enabled: false,
    } as any);
    expect(component.id).toBeTruthy();
    undo(`cost component ${component.id}`, () => deleteCostComponentSettled(component.id));
    expect((await client.costComponents.get(component.id)).id).toBe(component.id);
    const eventComponent = await client.events.costComponents.create(eventId, {
      name: `${stamp} event fee`,
      currency: 'USD',
      base: 'item',
      bucket: 'fee',
      recipient: 'organizer',
      payer: 'attendee',
      ops: [{ op: '+', value: 50 }],
      rules: [],
      enabled: false,
    } as any);
    const ecId = (eventComponent as any).id;
    expect(ecId).toBeTruthy();
    // Event delete only detaches; the component stays in the company until deleted globally.
    undo(`event cost component ${ecId}`, () => deleteCostComponentSettled(ecId));
    expect((await client.events.costComponents.list(eventId)).some((c: any) => c.id === ecId)).toBe(true);
    await client.events.costComponents.delete(eventId, ecId);
    expect((await client.events.costComponents.list(eventId)).some((c: any) => c.id === ecId)).toBe(false);
  });

  it('pricing adjustments: create, get, update, delete', async () => {
    const adjustment = await client.pricing.createAdjustment({
      name: `${stamp} promo`,
      type: 'promotion',
      category: 'discount',
      origin: 'company',
      application: 'at-checkout',
      stacking: 'stack',
      effectBase: 'subtotal',
      targets: [{ urn: `cohost:event/${eventId}`, eventId }],
      exclusions: [],
      conditions: {},
      effect: { kind: 'percentage_off', percent: 5 },
      priority: 0,
      status: 'inactive',
    });
    expect(adjustment.id).toBeTruthy();
    undo(`price adjustment ${adjustment.id}`, () => deleteAdjustmentSettled(adjustment.id));
    expect((await client.pricing.getAdjustment(adjustment.id)).id).toBe(adjustment.id);
    const updated = await client.pricing.updateAdjustment(adjustment.id, { name: `${stamp} promo 2` });
    expect(updated.name).toBe(`${stamp} promo 2`);
  });

  it('cart session: start, get, set quantity, coupons, cancel', async () => {
    const session = await client.cart.start({ contextId: `evt_${eventId}` });
    expect(session.id).toBeTruthy();
    expect(session.contextId).toBe(`evt_${eventId}`);
    const item = session.items.find((i) => i.offeringId === ticketId);
    expect(item).toBeTruthy();
    const updated = await client.cart.updateItem(session.id, { itemId: item!.id, quantity: 2 });
    expect(updated.items.find((i) => i.id === item!.id)?.quantity).toBe(2);
    expect((await client.cart.get(session.id)).id).toBe(session.id);

    const bad = await client.cart.applyCoupon(session.id, 'NO-SUCH-SDK-COUPON').catch((e) => e);
    expect(bad).toBeInstanceOf(CohostError);
    expect(bad.errorCode).toBe('CHECKOUT_COUPON_NOT_FOUND');

    const withCoupon = await client.cart.applyCoupon(session.id, couponCode);
    expect(withCoupon.coupons?.length).toBe(1);
    const couponId = (withCoupon.coupons![0] as any).id;
    const withoutCoupon = await client.cart.deleteCoupon(session.id, couponId);
    expect(withoutCoupon.coupons?.length ?? 0).toBe(0);

    await client.cart.cancel(session.id);
    const gone = await client.cart.get(session.id).catch((e) => e);
    expect(gone.errorCode).toBe('CHECKOUT_SESSION_NOT_FOUND');
  });

  it('series: create via isSeries, instances, analytics, export, cascade delete', async () => {
    const d = (days: number, hours = 0) => new Date(Date.now() + days * 864e5 + hours * 36e5).toISOString();
    const series = await client.events.create({ name: `${stamp} series`, start: d(30), end: d(30, 3), tz: 'America/New_York', status: 'draft', isSeries: true } as any);
    const seriesId = series.id;
    undo(`series ${seriesId}`, () => client.events.delete(seriesId, { cascade: true }));

    const instance = await client.events.instances.create(seriesId, { start: d(37), end: d(37, 3) });
    expect(instance.id).toBeTruthy();
    expectPaginated(await client.events.instances.list(seriesId));
    expect((await client.events.instances.get(seriesId, instance.id)).id).toBe(instance.id);
    expect((await client.events.instances.update(seriesId, instance.id, { name: `${stamp} instance` })).updated).toBe(true);
    const resolved = await client.events.instances.resolved(seriesId, instance.id);
    expect(resolved.event).toBeTruthy();
    expect((await client.events.instances.revert(seriesId, instance.id, ['name'])).success).toBe(true);
    const bulk = await client.events.instances.bulk(seriesId, [
      { start: d(44), end: d(44, 3) },
      { start: d(51), end: d(51, 3) },
    ]);
    expect(bulk.created).toBe(2);
    expect((await client.events.series.instances(seriesId)).count).toBe(3);
    expect((await client.events.series.update(seriesId, { instanceCount: 3 })).updated).toBe(true);

    const stats = await client.events.stats(seriesId);
    expect(stats).toHaveProperty('totalInstances');
    expect(Array.isArray(await client.events.analyticsTrends(seriesId))).toBe(true);
    expect(await client.events.analyticsComparison(seriesId)).toBeTruthy();
    expect(Array.isArray(await client.events.export(seriesId, 'json'))).toBe(true);
    expect(await client.events.export(seriesId, 'csv')).toMatch(/^Date,Name,Status/);

    expect((await client.events.instances.delete(seriesId, instance.id)).deleted).toBe(true);
  });

  it('reports: create, get, update, delete', async () => {
    const report = await client.reports.create({ name: `${stamp} report`, type: 'attendees', filters: { eventId } });
    expect(report.id).toBeTruthy();
    undo(`report ${report.id}`, () => client.reports.delete(report.id));
    expect((await client.reports.get(report.id)).id).toBe(report.id);
    const updated = await client.reports.update(report.id, { name: `${stamp} report 2` });
    expect(updated.name).toBe(`${stamp} report 2`);
  });
});
