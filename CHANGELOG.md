# Changelog

All `@cohostvip/*` packages in this repo except `ticketing-ui` (0.3.23, versioned separately) are
released together with one version number.

## 1.1.0 — 2026-12-29

### Added

**cohost-node**

- `client.forms`: forms, drafts, publishing, `send`, `ask`, `requirements` and exemptions, with `attachments`, `links` and
  `submissions` (including `submissions.downloadFile`, which returns a `Blob`).
- `createFormRespondent({ token })` to answer forms from your own page, with `isOpenForm` and `formIssues`.
- `client.request` sends a `Blob`, `ArrayBuffer` or typed array as the raw body, and returns a `Blob` with
  `responseType: 'blob'`.
- `orders.list` filters `totalMin` and `totalMax`, both inclusive: a number such as `1000` for 1,000.00, or a currency and
  cents such as `'USD,100000'`.
- `events.list` filters `startFrom`, `startTo` and `formId`.

**cohost-react**

- `<CohostForm>`: a Cohost form embedded on your page, certified by Cohost.
- `useCohostForms()`: load, upload and submit for a page you design yourself.

### Fixed

- **cohost-node, cohost-react**: loading in a browser page whose bundler does not define `process` (Vite, esbuild, plain
  scripts) failed with `process is not defined`.

## 1.0.13 — 2026-12-18

Release pipeline only — no API or runtime changes from 1.0.12.

- Packages are now published from GitHub Actions through npm Trusted Publishing (OIDC) instead of
  an npm token, and carry npm provenance attestations linking each tarball to the commit and
  workflow run that built it.

## 1.0.12 — 2026-12-17

Previous npm release: 0.3.26 (2026-06-19). Packages: `@cohostvip/cohost-types`,
`@cohostvip/cohost-auth`, `@cohostvip/cohost-node`, `@cohostvip/payment-element`,
`@cohostvip/cohost-react`. Upgrade notes: [Migrating from 0.3.x](./packages/node/README.md#migrating-from-03x).

### Added

**cohost-node**

- New client groups: `client.transactions`, `client.webhooks`, `client.search`, `client.media`,
  `client.pricing`, `client.costComponents`, `client.reports`.
- Event sub-resources: `events.instances` (list/get/create/update/delete/resolved/revert/bulk),
  `events.series` (update/instances/createInstances), `events.tables` (list/get/create/update/delete),
  `events.purchaseGroups` (list/get/update/delete/merge/split/moveOrder), `events.costComponents`
  (list/get/create/update/delete/attach), `events.channels` (list/listings/add/remove/customization/
  saveCustomization/addListing/removeListing).
- Events: `propagate`, `delete` (with `cascade` / `orphan`), `clone`, `setLocation`, `locations`,
  `barcodes`, `export`, `stats`, `analyticsComparison`, `analyticsTrends`, `analyticsHealth`,
  `attendee`, `addAttendees`, `removeAttendee`, `removeAttendees`, `inviteAttendee`, `ticket`,
  `reorderTickets`, `instanceTickets`, `ticketCurrentPrice`, `ticketPricing`, `setTicketPricing`,
  `clearTicketPricing`, `bumpTicketPrice`. `fetch` and `tickets` accept a query (`mode`,
  `includeInstances`, `listingId`, `status`, `format`); `create` / `createTickets` accept
  `{ meta: true }`.
- Orders: `create`, `update`, `action` (add_note, change_tickets, issue_refund, transfer_event,
  add_comp, transfer, void), `audit`, `transactions`, `getBalance` / `createBalance` /
  `deleteBalance`, `transfer` (linked replacement orders), `transferLegacy`, `createChannelOrder`,
  `listAttendees`, `listCarts`, `promoteCart`; `fetch` options `mode` and `expand`.
- `orders.refundRequests`: list/get/create/update/approve/reject/recordOffline/addNote.
- Cart: `getOrderContext(contextId, mode?)`; `start()` accepts `sessionContext.channelId`,
  `channelListingId`, `ipAddresses`.
- Organizers: `get(id)` returning `{ organizer, relation }`, and `listPartners()`.
- `client.media.upload(file, options)` helper: init, PUT to the signed URL, complete, in one call
  (Node 18+ and browsers).
- `OrderListFilters`: `createdFrom`, `createdTo`, `linked` (`include` / `exclude` / `only`),
  `offeringId`, `contextId`, `search`, `orderBy`, `order`; `status` accepts an array or a comma list.
- `CohostError.details` (the API's `error.details`) and `CohostError.body` (the parsed error body).
- The package root exports every API class and its request/response types, `CohostError` and
  `RequestFn`.
- Opt-in live suite `packages/node/tests/live/api.live.test.ts` (`COHOST_LIVE_URL`,
  `COHOST_LIVE_TOKEN`, `COHOST_LIVE_WRITE=1`).

**cohost-react**

- `useCohostStartCheckout()` hook and the `CohostStartCheckoutContext` export (the hook file was empty before).
- `'use client'` on every provider/context module, so they render directly from Next.js App Router server components.
- Opt-in live suite `packages/react/tests/live/checkout.live.test.tsx`.

**cohost-types**

- Regenerated from the current server schemas. New fields include `urn` / `urnMetadata` (orders,
  events, tickets, offerings, attendees), order `origin`, `attribution`, `externalSource`,
  `paymentMethod` and cost breakdowns, ticket `transferable`, `proxies` / `proxyOf`, event
  `contentBlocks`, `costComponentIds` and a typed series `meta` (recurrence patterns, instance count).

### Changed

- **cohost-node:** `orders.fetch()` is typed as `OrderDetails`
  (`{ order, organizer, transaction, transactions, attendees?, notes?, provenance? }`). The API always
  returned this envelope; the old `Order` type was wrong.
- **cohost-node:** `CohostError.errorCode` is the API error code when the error body has one (e.g.
  `NOT_A_SERIES`, `CHECKOUT_COUPON_NOT_FOUND`); it used to be the HTTP status text, which is still the
  fallback. `message` is unchanged.
- **cohost-node:** `orders.sendConfirmation()` returns `{ queued: boolean }`.
- **cohost-node:** `users.me()` returns `MeProfile | null` (profile plus `roles` in the active
  company; `null` for a company API token with no user profile).
- **cohost-node:** `events.createTickets()` takes `TicketInput` (partial `costs`, e.g.
  `{ cost: 'USD,5000' }`) and returns `{ ids, tickets?, meta? }`.
- **cohost-node:** `Coupon` matches the server record: `type` (`access` / `coded` / `public` / `hold`),
  `amountOff`, `percentOff`, `limit`, `quantitySold`, `offeringIds`, `contextIds` (`evt_<eventId>`),
  `constraints`, `status`. `CouponInput` requires `code`, `description`, `offeringIds` and
  `contextIds` because `coupons.update()` validates the whole coupon.
- **cohost-node:** `events.tables.update()` takes the full `TableDefinition`; `allowedGroupings` /
  `availableGroupings` are `string[]` such as `["10", "5-5"]`.
- **cohost-node:** `orders.list()` sends `status` and `offeringId` arrays comma-separated, and maps
  the deprecated `startDate` / `endDate` to `createdFrom` / `createdTo`.
- **cohost-node:** `FormData` request bodies are sent as `multipart/form-data` (the JSON
  `Content-Type` header is dropped) so media uploads work; this also applies to `client.request()`.
- **cohost-node:** `events.costComponents.delete()` is documented as detach-only: the component
  stays in the company; delete it with `client.costComponents.delete()`.
- **cohost-node:** a series is created with `events.create({ ...event, isSeries: true })`; there is
  no `series.create` (`POST /events/series` expects an internal record).
- **cohost-types:** ticket `salesStart` / `salesEnd` are optional; `Order.companyId` is required.
- **cohost-react:** `updateItem`, `incrementItem` and `decrementItem` are typed and documented as
  taking the cart item's `id` (the 0.3.x parameter name `offeringId` was misleading; behavior is
  unchanged).
- All packages: version 1.0.12.

### Fixed

- **cohost-react:** `<CohostPaymentFrame>` ignores a re-entrant `submit()` while a payment is in
  flight (cleared on `onSuccess` / `onError`). A double click used to fire two tokenize-and-charge
  attempts, and Authorize.Net rejected the second as a duplicate transaction with a hard error.
  (Landed in Oct 2026 as 4d8a693 but was never published; first released in 1.0.12.)
- **cohost-react:** the package is `"type": "module"` with explicit `.js` extensions in its compiled
  imports, so it loads in Node's native ESM loader (SSR, vitest, jest in ESM mode); 0.3.x failed with
  `ERR_MODULE_NOT_FOUND` outside bundlers. `require()` works on Node 20.19+ / 22.12+ (require of ESM).
  Per-file `'use client'` directives are preserved. The tarball no longer ships compiled test files.
- **cohost-node:** the `exports` map has a `require` condition (`./dist/index.js`) and `main` is
  `dist/index.js`, so `require('@cohostvip/cohost-node')` works in Node; the 0.3.x exports map was
  ESM-only.
- **cohost-types:** `Order` includes `id: string` and `created: string`. The API always returned them;
  the generated schema type lacked them.
- **cohost-node:** `OrderListFilters` date filters now take effect: the server never read
  `startDate` / `endDate`, so 0.3.x date filters were silently ignored.
- **payment-element:** builds without `@types/node` installed.

### Deprecated

- `events.search()` — `GET /events/search` is not a route (it resolves as event id `search`). Use
  `events.list()`.
- `users.list()` — `GET /users` does not exist (404).
- The `uid` argument of `orders.fetch()` and `orders.attendees()` (ignored by the server).
- `orders.transferLegacy()` (`POST /orders/:id/transfer`) — use `orders.transfer()`.
- `OrderListFilters.startDate` / `endDate` — use `createdFrom` / `createdTo`.
- `Coupon.discountType`, `discountValue`, `maxUses`, `usedCount`, `expiresAt`, `eventId`, `updated`
  (never part of the API).
- `PlaceOrderInput.skipPaymentValidationToken` (ignored by the server).

### Known server issues

API behavior as of 2026-12-17. Documented in the SDK, not fixed by it:

- `GET /events/:id/analytics/health` is answered by the API's generic `/health` probe, so
  `events.analyticsHealth()` returns the service health body.
- `DELETE /events/:id` returns 500 while the event still has tables. Delete the tables first.
- A ticket created without `minimumQuantity` / `maximumQuantity` makes `cart.start` fail with
  `CHECKOUT_INVALID_CONTEXT_ID`.
- Cost components and price adjustments deleted within ~15s of being created or updated can reappear
  (async Firestore → Postgres mirror). Check again and delete again.
- `POST /orders/:id/transfers` requires an interactive owner/admin login (API tokens get 403);
  `POST /orders/channel` requires a channel key with write access.
- payment-element `mountCheckout`: `https://cohost.vip/checkout/...` is served with
  `X-Frame-Options: DENY` and the hosted checkout page does not emit `cohost-checkout` messages, so
  it cannot be used yet. Use `mountPaymentElement` / `<CohostPaymentFrame>`. The `cohost-pay`
  protocol (`ready` / `change` / `resize` / `processing` / `success` / `error` / `unavailable` +
  `submit`) was verified identical to the hosted payment element.

### Verification

- Unit tests: cohost-node 235, cohost-react 23, cohost-auth 33, payment-element 25.
- Live against production on 2026-12-17: cohost-node 28/28 (read checks plus create/delete
  lifecycles in a test company), cohost-react 4/4.
- Packaging checked in a clean consumer project: CommonJS and ESM loading of all five packages,
  TypeScript type-check under `moduleResolution` `bundler` and `nodenext`, a React SSR render, and a
  live read through the packed client.
