# @cohostvip/cohost-node

> Official Node.js / TypeScript SDK for the Cohost API.

[![npm version](https://img.shields.io/npm/v/@cohostvip/cohost-node.svg)](https://www.npmjs.com/package/@cohostvip/cohost-node)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue.svg)](https://www.typescriptlang.org/)

- Typed client for every public resource group: events (and their instances, series, tables,
  purchase groups, cost components, channels), orders (and refund requests), cart sessions,
  transactions, coupons, organizers, users, webhooks, search, media uploads, pricing, cost
  components and saved reports.
- Unwraps the API envelope for you and throws a `CohostError` carrying the API error code.
- ESM (`import`) and CommonJS (`require`) builds. Uses the global `fetch`, so it runs on Node 18+
  and in browsers.
- Re-exports every type from `@cohostvip/cohost-types`.

Current version: **1.0.12**. See the [changelog](../../CHANGELOG.md) and
[Migrating from 0.3.x](#migrating-from-03x).

---

## Contents

- [Installation](#installation)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [Conventions](#conventions) (money, context ids, envelope, pagination)
- [API reference](#api-reference)
  - [Events](#events--clientevents) and sub-resources
  - [Orders](#orders--clientorders) and refund requests
  - [Cart sessions](#cart-sessions--clientcart)
  - [Transactions](#transactions--clienttransactions), [Coupons](#coupons--clientcoupons),
    [Organizers](#organizers--clientorganizers), [Users](#users--clientusers),
    [Webhooks](#webhooks--clientwebhooks), [Search](#search--clientsearch),
    [Media](#media--clientmedia), [Pricing](#pricing--clientpricing),
    [Cost components](#cost-components--clientcostcomponents), [Reports](#reports--clientreports)
  - [Forms](#forms--clientforms), and [answering them](#answer-forms-from-your-own-page)
  - [Generic requests](#generic-requests)
- [Error handling](#error-handling)
- [Known server issues](#known-server-issues)
- [Migrating from 0.3.x](#migrating-from-03x)
- [Testing](#testing)

---

## Installation

```bash
npm install @cohostvip/cohost-node
# or
pnpm add @cohostvip/cohost-node
```

Requires Node.js 18 or later (global `fetch`, `FormData`, `Blob`).

---

## Quick start

```ts
import { createCohostClient } from '@cohostvip/cohost-node';

const client = createCohostClient({ token: process.env.COHOST_API_TOKEN });

// Create a draft event
const { id: eventId } = await client.events.create({
  name: 'Summer Concert',
  start: '2027-07-15T23:00:00.000Z',
  end: '2027-07-16T03:00:00.000Z',
  tz: 'America/New_York',
  status: 'draft',
});

// Add a ticket. Money is 'CUR,minor-units'; priceCategory is required;
// set minimumQuantity/maximumQuantity so checkout works (see Known server issues).
const { ids } = await client.events.createTickets(eventId, {
  refId: 'ga',
  name: 'General Admission',
  priceCategory: 'paid',
  costs: { cost: 'USD,5000' },   // $50.00
  capacity: 100,
  minimumQuantity: 1,
  maximumQuantity: 10,
  status: 'live',
});
const ticketId = ids.ga;          // ids maps each refId to the new ticket id

// Start a cart for the event. Cart context ids are `evt_<eventId>`.
const cart = await client.cart.start({ contextId: `evt_${eventId}` });

// Cart items are keyed by the cart item's `id`, not the offering id.
const item = cart.items.find((i) => i.offeringId === ticketId)!;
await client.cart.updateItem(cart.id, { itemId: item.id, quantity: 2 });
```

---

## Configuration

```ts
import { CohostClient, createCohostClient } from '@cohostvip/cohost-node';

const client = new CohostClient({
  token: 'your-api-token',
  settings: {
    apiUrl: 'https://api.cohost.vip/v1', // optional
    debug: true,                         // log every request/response (token is masked)
  },
});
```

| Setting | Resolution order |
|---|---|
| Token | `options.token` → `COHOST_API_TOKEN` → `NEXT_PUBLIC_COHOST_API_TOKEN`. Sent as `Authorization: Bearer <token>`; no header when none is found. |
| API URL | `settings.apiUrl` → `COHOST_API_URL` → `NEXT_PUBLIC_COHOST_API_URL` → `https://api.cohost.vip/v1`. The env vars are read when the module is first imported. |
| Debug | `settings.debug` (default `false`). |

`client.apiUrl` holds the resolved base URL.

### Per-request overrides

`requestWithOverrides` returns a new client that uses another token, base URL, or extra headers:

```ts
const channelClient = client.requestWithOverrides({
  token: 'another-token',
  headers: { 'x-cohost-channel-id': 'groov' },
});
await channelClient.events.fetch('evt_123');
```

---

## Conventions

- **Money** is a string `'<CURRENCY>,<minor units>'`, e.g. `'USD,5000'` = $50.00
  (ticket `costs`, cart and order totals, price-adjustment amounts, channel `expectedTotal`).
  Exceptions are noted per method (coupon `amountOff`, balance line `amount` and refund amounts are
  plain numbers).
- **Cart / order context ids** are the event id with an `evt_` prefix: `evt_<eventId>`. Coupons use
  the same form in `contextIds`.
- **Envelope.** The API answers `{ status: 'ok', data }`; the SDK returns `data`. When the body also
  has `pagination` you get `{ results, pagination }`. Any other 2xx body is returned as-is.
- **Pagination.** List methods typed `PaginatedRequest<T>` take filters plus
  `pagination: { page, size, continuation? }`; both are flattened into the query string. They resolve
  to `PaginatedResponse<T>` = `{ results: T[], pagination: { page, size, total, continuation? } }`.
  A few routes page with `limit`/`offset` instead (`events.instances.list`, `organizers.listPartners`,
  `search.query`); their notes say so.

```ts
const { results, pagination } = await client.orders.list({
  status: ['placed', 'refunded'],
  pagination: { page: 1, size: 50 },
});
```

---

## API reference

Routes are relative to the API URL (e.g. `https://api.cohost.vip/v1`). `:id` path segments accept the
resource id; event routes also accept a slug, and order and ticket routes accept a URN where noted.

### Events — `client.events`

| Method | Route | Notes |
|---|---|---|
| `list(filters?)` | `GET /events` | `PaginatedRequest<EventListQuery>`: `status` (comma list), `organizerId`, `tags`, `near` (`lat,lng`) + `minDistance`/`maxDistance`/`unit`, `activeAt`, `orderBy`, `order`, `mode` (`profile`/`edit`), `managedBy`, `salesChannelId`, `format`, `expand`. Returns `PaginatedResponse<EventProfile>`. |
| `fetch(id, query?)` | `GET /events/:id` | `query`: `mode` (`profile`/`preview`/`edit`; `edit` needs an owner token), `includeInstances`, `listingId`, `format`. |
| `create(event, context?, options?)` | `POST /events` | Body `{ event, context }`. Upserts by `event.urn`. `options.meta: true` adds `meta: { action, changed }`. Returns `{ id }`. Create a series with `isSeries: true`. |
| `update(id, event, context?)` | `PATCH /events/:id` | Body `{ event, context }`. Returns `{ id }`. |
| `propagate(id, event)` | `PATCH /events/:id?propagate=true` | Push series-parent fields to every instance that still inherits them. Returns `{ updated, skipped, errors }`. |
| `delete(id, options?)` | `DELETE /events/:id` | A series parent with instances needs `{ cascade: true }` (delete instances) or `{ orphan: true }` (detach them). Delete an event's tables first (see Known server issues). |
| `clone(id, input)` | `POST /events/:id/clone` | `{ start, end, config? }` (`includeTickets`, `includePricing`, `includeCostComponents`, ...). Returns `{ id }`. |
| `tickets(id, query?)` | `GET /events/:id/tickets` | Only `live` tickets unless `query.status` says otherwise (a status, a list, or `all`). |
| `ticket(eventId, ticketId, query?)` | `GET /events/:id/tickets/:ticketId` | `ticketId` may be a URN. |
| `createTickets(eventId, tickets, context?, options?)` | `POST /events/:id/tickets` | One `TicketInput` or an array (body `{ ticket }` / `{ tickets }`). Upserts by `urn`. Returns `{ ids, tickets?, meta? }`; `ids` maps each `refId` to the ticket id. |
| `updateTicket(eventId, ticketId, ticket, context?)` | `PATCH /events/:id/tickets/:ticketId` | Only sent fields change; `capacity` and `costs` accept `null` to clear. Returns the `Ticket`. |
| `deleteTicket(eventId, ticketId)` | `DELETE /events/:id/tickets/:ticketId` | Rejected when tickets were sold or it is part of a package. |
| `reorderTickets(eventId, tickets)` | `PATCH /events/:id/tickets/reorder` | `[{ id, sorting }]`. |
| `instanceTickets(seriesId, instanceId)` | `GET /events/:id/tickets/instances/:instanceId/tickets` | Tickets of one series instance. |
| `ticketCurrentPrice(eventId, ticketId)` | `GET /events/:id/tickets/:ticketId/current-price` | `{ price, model, offset }`; `price` is `null` without dynamic pricing. |
| `ticketPricing(eventId, ticketId)` | `GET /events/:id/tickets/:ticketId/pricing` | Dynamic pricing config + state, or `null`. |
| `setTicketPricing(eventId, ticketId, pricing)` | `POST /events/:id/tickets/:ticketId/pricing` | `{ sourceUrn }` (template) or `{ model, config }`. |
| `clearTicketPricing(eventId, ticketId)` | `DELETE /events/:id/tickets/:ticketId/pricing` | Returns `{ success }`. |
| `bumpTicketPrice(eventId, ticketId, amount, note?)` | `POST /events/:id/tickets/:ticketId/bump` | Manually set the price offset. |
| `attendees(id, filters?)` | `GET /events/:id/attendees` | Auth required. `orderId` filter; without `pagination.size` every attendee comes back. |
| `attendee(id, attendeeId)` | `GET /events/:id/attendees/:attendeeId` | |
| `addAttendees(id, attendees, options?)` | `POST /events/:id/attendees` | One or many (upsert by `urn`). `options`: `allowOverwrite`, `generateBarcodeIfMissing`. |
| `removeAttendee(id, attendeeId)` | `DELETE /events/:id/attendees/:attendeeId` | Deletes the attendee and its barcodes. Returns `{ deleted, barcodes }`. |
| `removeAttendees(id, selector)` | `DELETE /events/:id/attendees` | Body `{ ids?, orderId?, offeringId? }` (send at least one). |
| `inviteAttendee(id, attendeeId)` | `POST /events/:id/attendees/:attendeeId/invite` | Sends the invitation message. |
| `blocks(id)` | `GET /events/:id/blocks` | Returns the `ContentBlock[]` (unwrapped from `{ blocks }`). |
| `setLocation(id, placeId)` | `POST /events/:id/set-location` | From a Google Place id. Returns `{ location }`. |
| `locations(placeId)` | `GET /events/locations?placeId=` | Resolve a Google Place id to a `Location`. |
| `barcodes(id, format?)` | `GET /events/:id/barcodes` | `csv` (default) or `json`; returns `{ data, filename, contentType }`. |
| `export(id, format?)` | `GET /events/:id/export` | Series only. `Event[]` (default / `json`) or CSV text (`csv`). |
| `stats(id)` | `GET /events/:id/stats` | Series only. `SeriesStatistics`. |
| `analyticsComparison(id)` | `GET /events/:id/analytics/comparison` | Series only. `InstanceComparison[]`. |
| `analyticsTrends(id, query?)` | `GET /events/:id/analytics/trends` | Series only. `metric` (`revenue`/`attendance`), `period` (`weekly`/`monthly`). |
| `analyticsHealth(id)` | `GET /events/:id/analytics/health` | Series only. Currently returns the API's service health body (see Known server issues). |
| `search(filters?)` | `GET /events/search` | **Deprecated.** Not a real route (it resolves as event id `search`). Use `list()`. |

"Series only" methods throw `CohostError` with `errorCode: 'NOT_A_SERIES'` for any other event.

`TicketInput` is `Partial<Ticket>` with a partial `costs` (e.g. `{ cost: 'USD,5000' }`; the server fills
the rest). `priceCategory` (`'paid' | 'free' | 'donation' | 'other'`) is required by the server.

#### `client.events.instances` — series instances

| Method | Route | Notes |
|---|---|---|
| `list(seriesId, query?)` | `GET /events/:seriesId/instances` | `limit` (default 20), `offset`, `status`. Returns `{ results, pagination }`. |
| `get(seriesId, instanceId)` | `GET /events/:seriesId/instances/:instanceId` | Inherited fields filled from the parent. |
| `create(seriesId, instance)` | `POST /events/:seriesId/instances` | `start` and `end` required; other fields override the parent. Returns `{ id }`. |
| `update(seriesId, instanceId, updates)` | `PATCH /events/:seriesId/instances/:instanceId` | Sent fields become overrides. Returns `{ updated }`. |
| `delete(seriesId, instanceId)` | `DELETE /events/:seriesId/instances/:instanceId` | Returns `{ deleted }`. |
| `resolved(seriesId, instanceId)` | `GET /events/:seriesId/instances/:instanceId/resolved` | `{ event, meta: { explicitOverrides, inheritedFields } }`. |
| `revert(seriesId, instanceId, fields)` | `POST /events/:seriesId/instances/:instanceId/revert` | Restore the parent's values for `fields`. |
| `bulk(seriesId, instances)` | `POST /events/:seriesId/instances/bulk` | Returns `{ created, ids }`. |

#### `client.events.series` — series parents

There is no `series.create`: `POST /events/series` expects a complete internal record. Create the
series with `client.events.create({ ...event, isSeries: true })`.

| Method | Route | Notes |
|---|---|---|
| `update(seriesId, series)` | `PATCH /events/series/:seriesId` | Body `{ series }`; merges metadata (e.g. recurrence patterns). |
| `instances(seriesId)` | `GET /events/series/:seriesId/instances` | Unpaginated `{ instances, count }`. |
| `createInstances(seriesId, input)` | `POST /events/series/:seriesId/instances` | `{ instances }` or `{ pattern }`, never both. Returns `{ ids, count }`. |

#### `client.events.tables`

| Method | Route | Notes |
|---|---|---|
| `list(eventId)` | `GET /events/:id/tables` | `TableDefinition[]`. |
| `get(eventId, tableId)` | `GET /events/:id/tables/:tableId` | `null` when missing. |
| `create(eventId, table)` | `POST /events/:id/tables` | Body `{ table }`; upserts by `table.id`. |
| `update(eventId, tableId, table)` | `PATCH /events/:id/tables/:tableId` | Takes the **full** `TableDefinition`: the server validates the whole table. `get()` it, change fields, send it back. |
| `delete(eventId, tableId)` | `DELETE /events/:id/tables/:tableId` | 204. |

`allowedGroupings` / `availableGroupings` are `string[]` of seat splits, e.g. `["10", "5-5"]`;
`availableGroupSizes` is `number[]`.

#### `client.events.purchaseGroups`

| Method | Route | Notes |
|---|---|---|
| `list(eventId)` | `GET /events/:id/purchase-groups` | |
| `get(eventId, groupId)` | `GET /events/:id/purchase-groups/:pgid` | |
| `update(eventId, groupId, updates)` | `PATCH /events/:id/purchase-groups/:pgid` | Partial update. |
| `delete(eventId, groupId)` | `DELETE /events/:id/purchase-groups/:pgid` | Returns `{ deleted }`. |
| `merge(eventId, targetGroupId, input)` | `POST /events/:id/purchase-groups/:pgid/merge` | `{ sourceGroupId, combinedSize, note }`; the source is deleted. Returns the target id. |
| `split(eventId, groupId, input)` | `POST /events/:id/purchase-groups/:pgid/split` | `{ groups: [{ size, orderIds }], note }` (2+ groups). Returns all group ids. |
| `moveOrder(eventId, groupId, orderId, input)` | `POST /events/:id/purchase-groups/:pgid/orders/:orderId/move` | `{ toGroupId, note? }`. |

#### `client.events.costComponents` — event fees and taxes

| Method | Route | Notes |
|---|---|---|
| `list(eventId)` | `GET /events/:id/cost-components` | |
| `get(eventId, costComponentId)` | `GET /events/:id/cost-components/:cid` | |
| `create(eventId, costComponent)` | `POST /events/:id/cost-components` | Body `{ costComponent }`. |
| `update(eventId, costComponentId, costComponent)` | `PATCH /events/:id/cost-components/:cid` | 404 when not on the event. |
| `delete(eventId, costComponentId)` | `DELETE /events/:id/cost-components/:cid` | **Detaches only.** The component stays in the company; delete it with `client.costComponents.delete(id)`. |
| `attach(eventId, costComponentId)` | `POST /events/:id/cost-components/:cid/attach` | Attach an existing company component (idempotent). |

Op units: a `*` op value is a decimal rate (`0.08875` = 8.875%), a `+` op value is cents.

#### `client.events.channels` — sales-channel publication

| Method | Route | Notes |
|---|---|---|
| `list(eventId)` | `GET /events/:id/channels` | `{ channelIds }`. |
| `listings(eventId)` | `GET /events/:id/channels/listings` | `{ listings: [{ channelId, listingId, slug, name? }] }`. |
| `add(eventId, channelId)` | `PUT /events/:id/channels/:channelId` | Company-owned channels. |
| `remove(eventId, channelId)` | `DELETE /events/:id/channels/:channelId` | Removes every listing on that channel. |
| `customization(eventId, channelId, listingId?)` | `GET /events/:id/channels/:channelId/customization` | Omit `listingId` for the first listing. |
| `saveCustomization(eventId, channelId, customization, listingId?)` | `PUT /events/:id/channels/:channelId/customization` | Replaces it. |
| `addListing(eventId, channelId, customization?)` | `POST /events/:id/channels/:channelId/listings` | Channels that allow multiple listings. |
| `removeListing(eventId, channelId, listingId)` | `DELETE /events/:id/channels/:channelId/listings/:listingId` | Extra listings only. |

### Orders — `client.orders`

| Method | Route | Notes |
|---|---|---|
| `list(filters?)` | `GET /orders` | `PaginatedRequest<OrderListFilters>` (below). Returns `PaginatedResponse<Partial<Order>>`. |
| `fetch(id, uid?, options?)` | `GET /orders/:id` | Returns `OrderDetails` = `{ order, organizer, transaction, transactions, attendees?, notes?, provenance? }`. `options.mode: 'full'` adds `attendees` (first 100); `options.expand: ['notes', 'provenance']`. `uid` is deprecated and ignored. `id` may be a URN. |
| `create(input, options?)` | `POST /orders` | `{ order, context?, source?, attendees? }`; `order.contextId` and `order.items` are required. Updates instead when `context.urn` matches. Returns `{ order, meta? }`. |
| `update(id, input)` | `PATCH /orders/:id` | Partial order; `companyId`, `organizerId`, `customer.uid` are ignored. Resolves to `null`. |
| `action(id, input, context?)` | `POST /orders/:id/actions` | `{ action, data }`: `add_note`, `change_tickets`, `issue_refund`, `transfer_event`, `add_comp`, `transfer` (legacy), `void`. |
| `attendees(id, uid?)` | `GET /orders/:id/attendees` | First 100. `uid` deprecated. |
| `listAttendees(filters?)` | `GET /orders/attendees` | Across all orders: `search`, `status`, `eventId`/`eventIds`, `excludeEventIds`, `orderBy`, `order` + pagination. |
| `audit(id)` | `GET /orders/:id/audit` | `OrderAuditEntry[]`. |
| `transactions(id)` | `GET /orders/:id/transactions` | Payment transactions of the order. |
| `getBalance(id)` | `GET /orders/:id/balance` | `{ balance, history, gap, cart, settles }`. |
| `createBalance(id, input?)` | `POST /orders/:id/balance` | `{ excludeComponentIds?, items?, note? }` (`items[].amount` in minor units). Returns `{ balance, cartSessionId, created }`. |
| `deleteBalance(id)` | `DELETE /orders/:id/balance` | Cancels the pending balance. |
| `transfer(id, input)` | `POST /orders/:id/transfers` | Linked replacement order, optionally on another event. **Needs an interactive owner/admin login**; API tokens get 403. Idempotent on `requestId`. |
| `transferLegacy(id, input)` | `POST /orders/:id/transfer` | **Deprecated** whole-order transfer; use `transfer()`. |
| `createChannelOrder(input)` | `POST /orders/channel` | Report a sale made on a channel. **Needs a channel key with write access.** |
| `listCarts(filters?)` | `GET /orders/carts` | Cart sessions across the company: `search`, `status`, `orderBy`, `order` + pagination. |
| `promoteCart(cartId, input)` | `POST /orders/carts/:id/promote` | Turn an abandoned/manual cart into an order. `note` required. Returns `{ order }`. |
| `sendConfirmation(id)` | `POST /orders/:id/send-confirmation` | Queues the confirmation email. Returns `{ queued }`. |

`OrderListFilters`:

| Filter | Notes |
|---|---|
| `status` | One status or an array (sent comma-separated). |
| `createdFrom` / `createdTo` | ISO 8601; from is inclusive, to is exclusive. |
| `linked` | `include` (default), `exclude`, or `only` (fees-only settlement orders). |
| `offeringId` | One ticket id or an array. |
| `contextId` | e.g. `evt_abc`. |
| `search` | Free text. |
| `orderBy` / `order` | `created` / `total` / `orderNumber`, `asc` / `desc`. |
| `startDate` / `endDate` | **Deprecated.** The server never read them; the SDK sends them as `createdFrom` / `createdTo` unless those are set. |

```ts
const { order, transactions } = await client.orders.fetch('ord_123', undefined, { mode: 'full' });

const recent = await client.orders.list({
  contextId: `evt_${eventId}`,
  createdFrom: '2026-12-01T00:00:00Z',
  linked: 'exclude',
  orderBy: 'created',
  order: 'desc',
  pagination: { page: 1, size: 20 },
});
```

#### `client.orders.refundRequests`

| Method | Route | Notes |
|---|---|---|
| `list(orderId)` | `GET /orders/:id/refund-requests` | |
| `get(orderId, requestId)` | `GET /orders/:id/refund-requests/:reqId` | |
| `create(orderId, input)` | `POST /orders/:id/refund-requests` | `{ reason, lineItems: [{ offeringId, offeringName, quantity }] }`. |
| `update(orderId, requestId, input)` | `PATCH /orders/:id/refund-requests/:reqId` | `reason`, `lineItems`. |
| `approve(orderId, requestId, input)` | `POST /orders/:id/refund-requests/:reqId/approve` | Refunds through the gateway. 400 when the total exceeds the order total. |
| `reject(orderId, requestId, input)` | `POST /orders/:id/refund-requests/:reqId/reject` | `{ rejectionReason, customerNotification? }`. |
| `recordOffline(orderId, requestId, input)` | `POST /orders/:id/refund-requests/:reqId/record-offline` | Refund paid outside the gateway (`offlineMethod`, `offlineReason`). |
| `addNote(orderId, requestId, input)` | `POST /orders/:id/refund-requests/:reqId/notes` | `{ content, authorName }`. |

Refund `refundAmount` values are minor currency units (numbers).

### Cart sessions — `client.cart`

| Method | Route | Notes |
|---|---|---|
| `start(input)` | `POST /cart/sessions` | `{ contextId: 'evt_<eventId>', captureMode?, sessionContext? }`. Returns the `CartSession`; its `items` hold every offering of the event (mostly at quantity 0). |
| `get(id)` | `GET /cart/sessions/:id` | |
| `update(id, input)` | `PATCH /cart/sessions/:id` | `customer`, `items`, `customerAnswers`, `forwarded`. |
| `cancel(id)` | `DELETE /cart/sessions/:id` | Soft delete; a later `get` fails with `CHECKOUT_SESSION_NOT_FOUND`. |
| `updateItem(sessionId, { itemId, quantity, options? })` | `POST /cart/sessions/:id/item` | `itemId` is the cart item's `id` (not the offering id). |
| `deleteItem(sessionId, itemId)` | (wrapper) | `updateItem` with `quantity: 0`. |
| `applyCoupon(id, code)` | `POST /cart/sessions/:id/coupons` | Unknown code: `CohostError` with `errorCode: 'CHECKOUT_COUPON_NOT_FOUND'`. |
| `deleteCoupon(id, couponId)` | `DELETE /cart/sessions/:id/coupons/:couponId` | `couponId` is the applied coupon's id from `cart.coupons`. |
| `joinTableCommitment(id, tableCommitmentId)` | `POST /cart/sessions/:id/join-table` | |
| `preValidate(sessionId, data)` | `POST /cart/sessions/:id/payment/pre-validate` | |
| `getPaymentIntent(sessionId)` | `POST /cart/sessions/:id/payment/payment-intent` | Provider credentials; for Auth.Net also a ready-made `paymentRequest`. |
| `processPayment(sessionId, data)` | `POST /cart/sessions/:id/payment/process` | |
| `placeOrder(sessionId, input?)` | `POST /cart/sessions/:id/place-order` | `{ transaction? }`. Returns `{ result, redirUri, id, uid, accessToken? }`. |
| `getOrderContext(contextId, mode?)` | `GET /cart/order-context/:contextId` | Event, offerings and cost components (`slim`/`full`). Company token required. |

#### Place an order after an Auth.Net Accept Hosted iframe payment

Pass the iframe success callback to `placeOrder`. The server re-fetches the transaction from
Authorize.Net and checks status, amount and currency before it creates the order; on failure it
answers 422 and the cart stays open.

```ts
import type { AuthNetIframeResponse } from '@cohostvip/cohost-node';

const result = await client.cart.placeOrder(cartId, {
  transaction: {
    provider: 'authnet',
    transId: iframeResponse.transactionData.transId,
    iframeResponse, // optional; stored for forensics, never trusted
  },
});
// result.redirUri = '/oc/<uid>/<orderId>'
```

See also [`docs/authnet-payment-request.md`](../../docs/authnet-payment-request.md) and
[`docs/authnet-iframe-checkout.md`](../../docs/authnet-iframe-checkout.md).

### Transactions — `client.transactions`

| Method | Route | Notes |
|---|---|---|
| `list(filters?)` | `GET /transactions` | `context`, `customerName`, `amountMin`, `amountMax`, `status` (one or an array), `startDate`, `endDate` + pagination. The gateway `raw` payload is never returned. |

### Coupons — `client.coupons`

| Method | Route | Notes |
|---|---|---|
| `list(filters?)` | `GET /coupons` | `{ eventId? }`. Without `eventId` global coupons are included. There is no `GET /coupons/:id`. |
| `create(coupon)` | `POST /coupons` | 400 on validation errors, 409 when the code is taken. |
| `update(id, coupon)` | `PATCH /coupons/:id` | **Send the whole coupon**: the server validates the full record, it is not a partial merge. |
| `delete(id)` | `DELETE /coupons/:id` | |

`Coupon` fields: `type` (`'access' | 'coded' | 'public' | 'hold'`), `code`, `description`,
`amountOff` (plain number), `percentOff` (0-100), `limit` (0 = unlimited), `quantitySold` (read-only),
`offeringIds` (empty = every offering in the context), `contextIds` (`evt_<eventId>`; at least one on
create), `constraints` (`{ start?, end? }`), `status`. `CouponInput` requires `code`, `description`,
`offeringIds` and `contextIds`; `companyId` comes from the token.

```ts
const coupon = await client.coupons.create({
  code: 'SUMMER25',
  description: 'Summer sale',
  type: 'coded',
  percentOff: 25,
  limit: 100,
  offeringIds: [],                 // every ticket of the event
  contextIds: [`evt_${eventId}`],
});

// update = full coupon
await client.coupons.update(coupon.id, { ...coupon, percentOff: 30 });
```

### Organizers — `client.organizers`

| Method | Route | Notes |
|---|---|---|
| `list()` | `GET /organizers` | Your company's organizers (`[]` when the token has no company). |
| `listPartners(options?)` | `GET /organizers?scope=partners` | Organizers of companies listed on your channels. `limit` (1-100), `offset`. Returns `{ organizers, total }` (public view). |
| `get(id)` | `GET /organizers/:id` | `{ organizer, relation: 'own' \| 'partner' }`, or `{ organizer: null }` when not visible. |
| `fetch(id)` | `GET /organizers/:id` | Returns just the organizer; can be `null` at runtime. Prefer `get()`. |
| `create(organizer, context?)` | `POST /organizers` | Body `{ organizer, context? }`; `name` required, `companyId` from the token. |
| `update(id, organizer)` | `PATCH /organizers/:id` | Body `{ organizer }`. |
| `delete(id)` | `DELETE /organizers/:id` | |

### Users — `client.users`

| Method | Route | Notes |
|---|---|---|
| `me()` | `GET /me` | `MeProfile` (profile + `roles` in the active company), or `null` for a company API token with no user profile. With a channel-scoped token you get the channel profile. |
| `fetch(id, { channelId })` | `GET /users/:id` | Sends `x-cohost-channel-id`. Private/unlisted profiles are visible to their owner only. |
| `list(options)` | `GET /users` | **Deprecated.** No such route (404). |

### Webhooks — `client.webhooks`

| Method | Route | Notes |
|---|---|---|
| `list()` | `GET /webhooks` | |
| `get(id)` | `GET /webhooks/:id` | |
| `create(input)` | `POST /webhooks` | `{ name, url, events, scope?, metadata?, aggregate? }`. The response includes the signing `secret`. |
| `update(id, input)` | `PATCH /webhooks/:id` | Only `name`, `url`, `events`, `status`, `scope`, `metadata`, `aggregate` (`null` stops aggregating). |
| `delete(id)` | `DELETE /webhooks/:id` | Returns the deleted webhook. |

Event types include `order.*` (`created`, `updated`, `placed`, `changed`, `refunded`, `balance-due`, ...),
`offering.*`, `event.*`, `attendee.*`, `payment.*`, `refund.processed`, `cartSession.abandoned` and
`channelEvent.*`; see `WebhookEventType`.

### Search — `client.search`

| Method | Route | Notes |
|---|---|---|
| `query({ q, types?, limit?, offset? })` | `GET /search` | Company-scoped full text. `types` defaults to `event`, `order`, `offering` (`cart_session` is opt-in). `limit` 1-100. Returns `{ results, total, countsByEntityType, limit, offset }`. Highlights use U+0002/U+0003 as match delimiters (plain text; escape before rendering). |

### Media — `client.media`

| Method | Route | Notes |
|---|---|---|
| `upload(file, options?)` | 3 calls | **Helper.** `initUpload` → `PUT` the bytes to the signed session URI (no bearer token) → `completeUpload`. Takes a `File`/`Blob`, `ArrayBuffer` or typed array. Returns `{ url, bucket, path, uploadType }`. |
| `uploadTypes()` | `GET /media/upload-types` | Types and size limits. |
| `uploadFromUrl(input)` | `POST /media/upload-url` | Fetch a public http(s) URL and store it. |
| `initUpload(input)` | `POST /media/upload/init` | Returns `{ sessionUri, bucket, path, ... }`. |
| `initMultipleUploads(input)` | `POST /media/upload/init-multiple` | Up to 20 files; check each session's `error`. |
| `completeUpload(input)` | `POST /media/upload/complete` | Returns `{ url }` (CDN). |
| `uploadDirect(uploadType, file, options?)` | `POST /media/upload/:uploadType` | `multipart/form-data` through the API (10-20 MB cap). |
| `uploadDirectMultiple(uploadType, files, options?)` | `POST /media/upload-multiple/:uploadType` | Up to 20 files, multipart. |
| `createFileRecord(record)` | `POST /media` | Save a media-file metadata record. |

Upload types: `docs`, `assets`, `user-content` (default), `flyers`. `upload()` uses `options.path`, or
the `File` name; for other inputs `path` is required (else `CohostError` `MISSING_PATH`). The
`/media*` routes are not in the published OpenAPI document but accept a regular bearer token.

```ts
const { url } = await client.media.upload(file, { uploadType: 'flyers', path: 'summer/flyer.png' });
```

### Pricing — `client.pricing`

Price adjustments (coupons, promotions, calculated fees, dynamic prices):

| Method | Route | Notes |
|---|---|---|
| `listAdjustments(filters?)` | `GET /pricing/adjustments` | `type`, `category`, `application`, `status`, `targetUrn`, `eventId`, `offeringId`. |
| `getAdjustment(id)` | `GET /pricing/adjustments/:id` | |
| `createAdjustment(input)` | `POST /pricing/adjustments` | Amounts in `effect` are money strings (`'USD,1000'`). |
| `updateAdjustment(id, input)` | `PATCH /pricing/adjustments/:id` | |
| `deleteAdjustment(id)` | `DELETE /pricing/adjustments/:id` | See Known server issues (can reappear). |
| `evaluateAdjustments({ offering, cartContext })` | `POST /pricing/adjustments/evaluate` | Which adjustments apply. |
| `effectiveFees(eventId)` | `GET /pricing/adjustments/effective-fees?eventId=` | The fee resolver checkout uses. |
| `listFormulas()` | `GET /pricing/adjustments/formulas` | `{ formulas }` for `effect.kind: 'formula'`. |
| `recordRedemption(id, body?)` | `POST /pricing/adjustments/:id/redemptions` | `{ customerId? }`; 409 at the limit. |

Integration pricing configs (not in the published OpenAPI document):

| Method | Route | Notes |
|---|---|---|
| `searchConfigs(filters)` | `POST /pricing/search` | `urn` or `urns`, optional `role`. |
| `getConfig(id)` | `GET /pricing/:id` | |
| `createConfig(input)` | `POST /pricing` | Upsert. |
| `updateConfig(id, input)` | `PATCH /pricing/:id` | Merged over the stored config, then validated as a whole. |
| `batchUpsertConfigs(items)` | `PUT /pricing/batch` | Body `{ items }`. |
| `deleteConfig(id)` | `DELETE /pricing/:id` | |

### Cost components — `client.costComponents`

Company-level fees, taxes and delivery charges (attach them to events with
`client.events.costComponents.attach`).

| Method | Route | Notes |
|---|---|---|
| `list(filters?)` | `GET /cost-components` | `{ enabled? }`. |
| `get(id)` | `GET /cost-components/:id` | |
| `create(costComponent)` | `POST /cost-components` | Body `{ costComponent }`. |
| `update(id, costComponent)` | `PATCH /cost-components/:id` | Body `{ costComponent }`. |
| `delete(id)` | `DELETE /cost-components/:id` | Removes it from the company. See Known server issues (can reappear). |

### Reports — `client.reports`

Saved report configurations (the API stores them; there is no "run report" endpoint).

| Method | Route | Notes |
|---|---|---|
| `list(filters?)` | `GET /reports` | `{ type? }`. |
| `get(id)` | `GET /reports/:id` | |
| `create(input)` | `POST /reports` | `{ name, type, filters, description? }`. |
| `update(id, input)` | `PATCH /reports/:id` | `type` is immutable. |
| `delete(id)` | `DELETE /reports/:id` | Returns `{ id }`. |

### Forms — `client.forms`

Waivers, verification and questionnaires: write them, ask for them, and read what came back. New in 1.1.0.

| Method | Route | Notes |
|---|---|---|
| `list(filters?)` | `GET /forms` | `{ q?, archived?, cursor? }`. Returns `{ forms, nextCursor }`. |
| `get(id)` | `GET /forms/:id` | The published content, or the draft when it was never published. |
| `create(input)` | `POST /forms` | A draft. `form` is a JSON Schema, `ui` a JSON Forms layout. `issues` lists what stops it from being published. |
| `update(id, input)` | `PATCH /forms/:id` | `name`, `archived`, `allowMultipleSubmissions`. |
| `getDraft(id)` / `saveDraft(id, content)` | `GET` / `PUT /forms/:id/draft` | |
| `publish(id, { requireResubmission? })` | `POST /forms/:id/publish` | The next version. |
| `getVersion(id, version)` | `GET /forms/:id/versions/:version` | |
| `send(id, { target, expiresAt? })` | `POST /forms/:id/send` | Asks one order, attendee or person and returns their personal `link`. Cohost emails nobody. |
| `ask(id, targets)` | `POST /forms/:id/ask` | Asks up to 100. Returns `{ asked, failed }`; one bad target does not stop the others. |
| `requirements(filters)` | `GET /forms/requirements` | Who owes what. Needs `target` or `formId`. |
| `exempt(id, { subject, reason })` / `removeExemption(id, exemptionId)` | `PUT` / `DELETE /forms/:id/exemptions` | |
| `attachments.create(formId, input)` | `POST /forms/:id/attachments` | Where the form is asked, and what waits for it (`holdCheckIn`, `holdTickets`, `review`). |
| `attachments.list({ formId })` or `({ target, under? })` | `GET /forms/attachments` | |
| `attachments.update(id, input)` / `attachments.delete(id)` | `PATCH` / `DELETE /forms/attachments/:id` | |
| `links.create({ subject, formId?, expiresAt? })` | `POST /forms/links` | `url` and `token` are returned only now. |
| `links.list(subject)` / `links.revoke(id)` | `GET /forms/links`, `DELETE /forms/links/:id` | |
| `submissions.list(filters?)` / `submissions.get(id)` | `GET /forms/submissions[/:id]` | `get` adds the answers, signing record, certificate and files. |
| `submissions.review(id, { decision, note? })` | `POST /forms/submissions/:id/review` | `accept` or `request_changes` (needs a `note`). |
| `submissions.downloadFile(id, fileId)` | `GET /forms/submissions/:id/files/:fileId` | Returns a `Blob`. |
| `submissions.deleteFiles(id, reason)` | `DELETE /forms/submissions/:id/files` | |

```ts
// Every attendee signs the waiver before check-in.
await client.forms.attachments.create(formId, { target: 'evt_123', ask: 'attendee', holdCheckIn: true });

// Who has not signed yet?
let cursor: string | undefined;
do {
  const page = await client.forms.requirements({ target: 'evt_123', status: 'missing', cursor });
  for (const { subject } of page.requirements) {
    const link = await client.forms.links.create({ subject, formId });
    await sendReminder(subject, link.url); // your own email or text message
  }
  cursor = page.nextCursor ?? undefined;
} while (cursor);
```

#### Answer forms from your own page

`createFormRespondent({ token })` acts for the person who answers. The token is theirs: the `cfl_...` token of a
personal link, their own sign-in, or their checkout token. API tokens are refused, so keep yours on the server.

| Method | Route | Notes |
|---|---|---|
| `list(subject?)` | `GET /forms/respond` | Only a form that can be answered now has its questions: test with `isOpenForm(form)`. |
| `uploadFile({ formId, subject, field, kind? }, file)` | `POST /forms/respond/files` | The `fileId` is the answer to that field. |
| `submit({ requestId, formId, version, subject, answers, ... })` | `POST /forms/respond/submissions` | The same `requestId` returns the first result again. |

```ts
import { createFormRespondent, formIssues, isOpenForm } from '@cohostvip/cohost-node';

const respondent = createFormRespondent({ token: link.token });
const [form] = (await respondent.list()).filter(isOpenForm);

try {
  await respondent.submit({ requestId, formId: form.formId, version: form.version, subject: form.subject, answers });
} catch (error) {
  showIssues(formIssues(error)); // [{ path: '/fullName', message: '...' }]
}
```

Cohost does not certify answers sent from your own page. When you need the certificate as evidence, open the
link's `url` or embed it with [`<CohostForm>`](../react/README.md#forms).

### Generic requests

For routes the typed groups do not cover:

```ts
const profile = await client.request<MyType>('/some/path', {
  method: 'POST',               // GET (default) | POST | PUT | PATCH | DELETE
  data: { any: 'body' },        // JSON, or a FormData instance (sent as multipart)
  query: { a: 1, tags: ['x', 'y'] },  // arrays become repeated keys
  headers: { 'x-cohost-channel-id': 'groov' },
});

const page = await client.paginatedRequest<MyType>('/some/list', {
  pagination: { page: 1, size: 20 },
});
// page.results, page.pagination.total
```

Both use the same token, base URL, envelope unwrapping and error handling as the typed methods.

---

## Error handling

Every non-2xx response throws a `CohostError`:

| Field | Value |
|---|---|
| `errorCode` | The API's error code when the body has one (`NOT_A_SERIES`, `CHECKOUT_COUPON_NOT_FOUND`, `CHECKOUT_SESSION_NOT_FOUND`, ...); otherwise the HTTP status text, else `API_ERROR`. |
| `statusCode` | HTTP status. |
| `details` | `error.details` from the API error body, when present (e.g. `{ eventId }` for `NOT_A_SERIES`). |
| `body` | The parsed error response body (object or text). |
| `message` | The response body as text (JSON-stringified for JSON bodies), or the status text. |

```ts
import { CohostError } from '@cohostvip/cohost-node';

try {
  await client.cart.applyCoupon(cartId, code);
} catch (err) {
  if (err instanceof CohostError && err.errorCode === 'CHECKOUT_COUPON_NOT_FOUND') {
    showError('That code is not valid');
  } else {
    throw err;
  }
}
```

---

## Known server issues

Behavior of the API as of 2026-12-17 that the SDK cannot change:

- `GET /events/:id/analytics/health` is answered by the API's generic `/health` probe, so
  `events.analyticsHealth()` returns the service health body for now.
- Deleting an event that still has tables returns 500. Delete its tables first
  (`events.tables.list` + `events.tables.delete`).
- A ticket created without `minimumQuantity` / `maximumQuantity` makes `cart.start` fail with
  `CHECKOUT_INVALID_CONTEXT_ID`. Always set both.
- Cost components and price adjustments deleted within about 15 seconds of being created or updated
  can reappear (async storage mirror). Check again after ~20s and delete again if needed.
- `orders.transfer()` (`POST /orders/:id/transfers`) needs an interactive owner/admin login; API
  tokens get 403. `orders.createChannelOrder()` (`POST /orders/channel`) needs a channel key with
  write access.

---

## Migrating from 0.3.x

1.0.12 follows 0.3.26. Most changes add methods; the ones below change types or behavior.

**Types and return values**

- `orders.fetch(id)` is typed as `OrderDetails` (`{ order, organizer, transaction, transactions, attendees?, notes?, provenance? }`).
  The API always returned this envelope; the old `Order` typing was wrong. Read `result.order`. The
  `uid` argument is deprecated (the server ignores it); a third `options` argument adds `mode` /
  `expand`.
- `orders.sendConfirmation()` returns `{ queued: boolean }` (was typed `{ response }`).
- `users.me()` returns `MeProfile | null` (profile + `roles`); `null` for a company API token with no
  user profile.
- `events.createTickets()` takes `TicketInput` (partial `costs` allowed) and returns
  `{ ids, tickets?, meta? }`.
- `Coupon` now has the server's fields: `type` (`access`/`coded`/`public`/`hold`), `amountOff`,
  `percentOff`, `limit`, `quantitySold`, `offeringIds`, `contextIds` (`evt_` prefix), `constraints`,
  `status`. The old `discountType`, `discountValue`, `maxUses`, `usedCount`, `expiresAt`, `eventId`,
  `updated` are deprecated (the API never had them). `CouponInput` requires `code`, `description`,
  `offeringIds`, `contextIds`, and `coupons.update()` must send the whole coupon.
- `events.tables.update()` takes the full `TableDefinition`; `allowedGroupings` /
  `availableGroupings` are `string[]` such as `["10", "5-5"]`.
- `@cohostvip/cohost-types` was regenerated from the current server schemas. New fields include
  `urn` / `urnMetadata` (orders, events, tickets, attendees), order `origin`, `attribution`,
  `externalSource`, `paymentMethod`, ticket `transferable`, `proxies` / `proxyOf`, event
  `contentBlocks`, `costComponentIds` and typed series `meta`. Ticket `salesStart` / `salesEnd` are now
  optional and `Order.companyId` is now required, so code that builds these objects by hand may need
  adjusting. `Order` now includes `id` and `created` (the API always returned them; the generated
  type lacked them).

**Packaging**

- `require('@cohostvip/cohost-node')` works: the `exports` map now has a `require` condition
  (`./dist/index.js`) and `main` is `dist/index.js`. In 0.3.x the exports map was ESM-only, so
  CommonJS `require` failed in Node.

**Behavior**

- `CohostError.errorCode` is the API error code when the body has one (it was always the HTTP status
  text). New `details` and `body` fields. `message` is unchanged. If you compared `errorCode` with
  strings like `'Not Found'`, compare `statusCode` instead.
- `OrderListFilters` gained `createdFrom`, `createdTo`, `linked`, `offeringId`, `contextId`, `search`,
  `orderBy`, `order`; `status` accepts an array. `startDate` / `endDate` are deprecated and sent as
  `createdFrom` / `createdTo` (the server never read them, so 0.3.x date filters had no effect).
- `FormData` bodies are sent as multipart (the JSON `Content-Type` is dropped), which media uploads
  need.
- `events.costComponents.delete()` only detaches the component from the event; delete it from the
  company with `client.costComponents.delete()`.

**Deprecated**

- `events.search()`: `GET /events/search` is not a route (it resolves as event id `search`). Use
  `events.list()` with filters.
- `users.list()`: no such route.
- `orders.fetch` / `orders.attendees` `uid` argument; `orders.transferLegacy()`;
  `OrderListFilters.startDate` / `endDate`; the old `Coupon` fields.

**New in 1.0.12**

- Client groups: `transactions`, `webhooks`, `search`, `media`, `pricing`, `costComponents`, `reports`.
- Event sub-resources: `events.instances`, `events.series`, `events.tables`, `events.purchaseGroups`,
  `events.costComponents`, `events.channels`; plus event clone/propagate/delete, attendees CRUD,
  ticket reads/reorder/pricing, barcodes, locations, and series stats/analytics/export.
- Orders: `create`, `update`, `action`, `audit`, `transactions`, balances, `transfer`,
  `createChannelOrder`, `listAttendees`, `listCarts`, `promoteCart`, and `orders.refundRequests`.
- Cart: `getOrderContext`; `start()` accepts `sessionContext.channelId` / `channelListingId`.
- Organizers: `get()` (with `relation`) and `listPartners()`.
- The package root now exports every API class and its types, `CohostError` and `RequestFn`.

**Series.** Create a series with `events.create({ ...event, isSeries: true })`; there is no
`series.create`. `events.stats`, `analyticsComparison`, `analyticsTrends` and `export` work on series
only (`NOT_A_SERIES` otherwise).

---

## Testing

```bash
pnpm --filter @cohostvip/cohost-node exec vitest run           # unit tests (235), mocked fetch
```

The live suite in `tests/live/api.live.test.ts` runs the real client against a running API. It is
skipped unless its env vars are set:

| Variable | Purpose |
|---|---|
| `COHOST_LIVE_URL` | API base URL, e.g. `https://api.cohost.vip/v1`. |
| `COHOST_LIVE_TOKEN` | API token. |
| `COHOST_LIVE_WRITE=1` | Also run the write lifecycles. |

```bash
cd packages/node
COHOST_LIVE_URL=https://api.cohost.vip/v1 COHOST_LIVE_TOKEN=... npx vitest run tests/live
COHOST_LIVE_URL=... COHOST_LIVE_TOKEN=... COHOST_LIVE_WRITE=1 npx vitest run tests/live
```

Read checks never change data. With `COHOST_LIVE_WRITE=1`, each lifecycle (events, tickets, clone,
tables, coupons, webhooks, cost components, price adjustments, cart sessions, series, reports)
creates its own records in the token's company and deletes them again; a failed cleanup fails the
suite. **Point writes at a test company.** Cost-component and price-adjustment cleanup waits ~20s per
record because of the async mirror. On 2026-12-17 the suite passed 28/28 against production.

---

## License

MIT © [Cohost](https://cohost.vip)

- [npm package](https://www.npmjs.com/package/@cohostvip/cohost-node)
- [GitHub repository](https://github.com/cohostvip/cohost-js)
- [API documentation](https://docs.cohost.vip)
