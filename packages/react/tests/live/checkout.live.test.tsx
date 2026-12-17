/**
 * Live React suite: renders the real providers against a running Cohost API.
 *
 * Skipped unless COHOST_LIVE_URL, COHOST_LIVE_TOKEN and COHOST_LIVE_WRITE=1 are set. It creates a
 * draft event, a ticket and a coupon in the token's company, drives checkout through the hooks,
 * and deletes everything again. Point it at a test company only.
 *
 *   COHOST_LIVE_URL=... COHOST_LIVE_TOKEN=... COHOST_LIVE_WRITE=1 npx vitest run tests/live
 */
import * as React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CohostClient } from '@cohostvip/cohost-node';
import { CohostProvider } from '../../src/context/CohostContext';
import { CohostCheckoutProvider, useCohostCheckout } from '../../src/context/CohostCheckoutContext';
import { CohostEventProvider, useCohostEvent } from '../../src/context/CohostEventContext';
import { CohostStartCheckoutProvider } from '../../src/provider/CohostStartCheckoutProvider';
import { useCohostStartCheckout } from '../../src/hooks/useCohostStartCheckout';

const url = process.env.COHOST_LIVE_URL;
const token = process.env.COHOST_LIVE_TOKEN;
const live = !!(url && token && process.env.COHOST_LIVE_WRITE === '1');

describe.skipIf(!live)('live: React checkout against the API', () => {
  const client = new CohostClient({ token, settings: { apiUrl: url } });
  const stamp = `sdk-live-react-${Date.now()}`;
  const couponCode = `RX${Date.now()}`.slice(-12);
  const undo: Array<[string, () => Promise<unknown>]> = [];
  let eventId: string;
  let ticketId: string;
  let cartSessionId: string;

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <CohostProvider client={client}>{children}</CohostProvider>
  );

  beforeAll(async () => {
    const day = (n: number, h = 0) => new Date(Date.now() + n * 864e5 + h * 36e5).toISOString();
    eventId = (await client.events.create({ name: `${stamp} event`, start: day(30), end: day(30, 3), tz: 'America/New_York', status: 'draft' } as any)).id;
    undo.push([`event ${eventId}`, () => client.events.delete(eventId)]);
    const tickets = await client.events.createTickets(eventId, {
      refId: 'ga',
      name: `${stamp} GA`,
      priceCategory: 'paid',
      costs: { cost: 'USD,2500' },
      capacity: 10,
      minimumQuantity: 1,
      maximumQuantity: 4,
      status: 'live',
    });
    ticketId = tickets.ids.ga;
    const coupon = await client.coupons.create({
      code: couponCode,
      description: `${stamp} coupon`,
      type: 'coded',
      percentOff: 10,
      offeringIds: [ticketId],
      contextIds: [`evt_${eventId}`],
    });
    undo.push([`coupon ${coupon.id}`, () => client.coupons.delete(coupon.id)]);
  });

  afterAll(async () => {
    const failed: string[] = [];
    for (const [label, fn] of undo.reverse()) {
      await fn().catch((e: any) => failed.push(`${label}: ${e?.statusCode} ${e?.message}`));
    }
    expect(failed, 'cleanup left records behind').toEqual([]);
  });

  it('CohostEventProvider loads the event and its tickets', async () => {
    const { result } = renderHook(() => useCohostEvent(), {
      wrapper: ({ children }) => wrapper({ children: <CohostEventProvider eventId={eventId} loadTickets>{children}</CohostEventProvider> }),
    });
    await waitFor(() => expect(result.current.state).toBe('ready'), { timeout: 20000 });
    expect(result.current.event?.id).toBe(eventId);
    expect(result.current.tickets?.map((t) => t.id)).toContain(ticketId);
  });

  it('CohostStartCheckoutProvider starts a cart session', async () => {
    const { result } = renderHook(() => useCohostStartCheckout(), {
      wrapper: ({ children }) => wrapper({ children: <CohostStartCheckoutProvider contextId={`evt_${eventId}`}>{children}</CohostStartCheckoutProvider> }),
    });
    const id = await result.current.getCartSessionId();
    expect(id).toBeTruthy();
    cartSessionId = id!;
    undo.push([`cart ${cartSessionId}`, () => client.cart.cancel(cartSessionId)]);
  });

  it('CohostCheckoutProvider loads the cart and drives items, coupons and customer', async () => {
    const { result } = renderHook(() => useCohostCheckout(), {
      wrapper: ({ children }) => wrapper({ children: <CohostCheckoutProvider cartSessionId={cartSessionId}>{children}</CohostCheckoutProvider> }),
    });
    await waitFor(() => expect(result.current.status).toBe('ready'), { timeout: 20000 });
    const item = result.current.cartSession!.items.find((i) => i.offeringId === ticketId)!;
    expect(item).toBeTruthy();

    await act(() => result.current.updateItem(item.id, 2));
    await waitFor(() => expect(result.current.cartSession!.items.find((i) => i.id === item.id)?.quantity).toBe(2));

    await act(() => result.current.incrementItem(item.id));
    await waitFor(() => expect(result.current.cartSession!.items.find((i) => i.id === item.id)?.quantity).toBe(3));

    await act(() => result.current.decrementItem(item.id));
    await waitFor(() => expect(result.current.cartSession!.items.find((i) => i.id === item.id)?.quantity).toBe(2));

    await act(() => result.current.applyCoupon(couponCode));
    await waitFor(() => expect(result.current.cartSession!.coupons?.length).toBe(1));
    const couponId = (result.current.cartSession!.coupons![0] as any).id;
    await act(() => result.current.removeCoupon(couponId));
    await waitFor(() => expect(result.current.cartSession!.coupons?.length ?? 0).toBe(0));

    await act(() => result.current.setCustomer({ email: 'sdk-live-test@example.com', first: 'SDK', last: 'Live' } as any));
    await waitFor(() => expect((result.current.cartSession as any).customer?.email).toBe('sdk-live-test@example.com'));
  });

  it('CohostCheckoutProvider reports a missing cart as an error', async () => {
    const { result } = renderHook(() => useCohostCheckout(), {
      wrapper: ({ children }) => wrapper({ children: <CohostCheckoutProvider cartSessionId="sdk-live-missing-cart">{children}</CohostCheckoutProvider> }),
    });
    await waitFor(() => expect(result.current.status).toBe('error'), { timeout: 20000 });
    expect(result.current.error).toBeTruthy();
  });
});
