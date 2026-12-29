# @cohostvip/cohost-react

React bindings for the [Cohost API](https://cohost.vip), built on
[`@cohostvip/cohost-node`](https://www.npmjs.com/package/@cohostvip/cohost-node),
[`@cohostvip/payment-element`](https://www.npmjs.com/package/@cohostvip/payment-element) and
[`@cohostvip/cohost-auth`](https://www.npmjs.com/package/@cohostvip/cohost-auth).

Current version: **1.1.0** (all `@cohostvip/*` packages share one version; install matching
versions). See the [changelog](../../CHANGELOG.md).

---

## Installation

```bash
pnpm add @cohostvip/cohost-react
# or
npm install @cohostvip/cohost-react
```

Peer dependencies: `react` and `react-dom` 18 or 19.

The package is ESM (`"type": "module"`) with explicit `.js` import paths, so it loads in Node's
native ESM loader (SSR, vitest, jest in ESM mode) as well as in bundlers. `require()` works on Node
20.19+ / 22.12+ (require of ESM). Per-file `'use client'` directives are preserved in the build.

### Changes in 1.0.12 (from 0.3.26)

- `updateItem` / `incrementItem` / `decrementItem` take the cart item's `id` (the parameter was
  misnamed `offeringId` in the 0.3.x types; the provider always looked items up by `id`).
- `<CohostPaymentFrame>` ignores a re-entrant `submit()` while a payment is in flight.
- Native Node ESM loading works: 0.3.x failed with `ERR_MODULE_NOT_FOUND` outside bundlers because its
  compiled imports had no file extensions. The tarball no longer ships compiled test files.
- Built on `@cohostvip/cohost-node` 1.0.12; see its [migration notes](../node/README.md#migrating-from-03x)
  (for example `client.orders.fetch()` now types the `{ order, ... }` envelope).

---

## Exports

| Export | Kind | Purpose |
|---|---|---|
| `CohostProvider`, `CohostProviderProps` | provider | Creates (or receives) the `CohostClient`. |
| `useCohostClient()` / `useCohost()` | hook | `{ client, apiUrl, debug }`. `useCohost` is an alias. |
| `CohostEventProvider`, `useCohostEvent()` | provider + hook | Load an event (and optionally its tickets). |
| `CohostStartCheckoutProvider` | provider | Starts a cart session for a context (see below). |
| `useCohostStartCheckout` | hook | `{ contextId, getCartSessionId }` from the nearest start-checkout provider. |
| `CohostStartCheckoutContext` | context | The raw context behind `useCohostStartCheckout`. |
| `CohostCheckoutProvider`, `CohostCheckoutContext`, `useCohostCheckout()` | provider + hook | Drive a cart session: items, coupons, customer, payment, order. |
| `CohostPaymentFrame` (+ `CohostPaymentFrameProps`, `CohostPaymentFrameHandle`, `CohostPaymentFrameTheme`) | component | The Cohost-hosted card field in an iframe. |
| `CohostForm` (+ `CohostFormProps`, `CohostFormSubmitted`) | component | A Cohost form on your page, certified by Cohost. |
| `useCohostForms()` (+ `UseCohostFormsOptions`, `UseCohostFormsResult`) | hook | Load and answer forms on a page you design. |
| `PaymentElementProvider`, `usePaymentElement()` | provider + hook | Tokenize card fields you render yourself. |
| `PAY_MESSAGE_TYPE`, `isPayUpMessage`, `isPayDownMessage` and the `PaymentProvider`, `PaymentFieldState`, `PaymentUpMessage`, `PaymentDownMessage` types | protocol | The `cohost-pay` postMessage protocol (re-exported from `@cohostvip/payment-element`). |
| `CreditCardInformation` | type | Input of `tokenizeCard`. |
| `formatCurrency` | util | Format a `'USD,5000'` money string. |
| `AuthProvider`, `useAuth`, `useUser`, `useAuthClient`, `useTokenAuth`, `AuthGuard` (+ their prop/option types) | auth | Bindings for `@cohostvip/cohost-auth` (OTP sign-in, token sign-in, route guard). |

Request/response types (`CartSession`, `PlaceOrderInput`, `AuthNetIframeResponse`, ...) are exported by
`@cohostvip/cohost-node`, not by this package.

---

## `CohostProvider`

```tsx
import { CohostProvider } from '@cohostvip/cohost-react';

export function App() {
  return (
    <CohostProvider token="your-api-token" settings={{ apiUrl: 'https://api.cohost.vip/v1', debug: false }}>
      <MyComponent />
    </CohostProvider>
  );
}
```

| Prop | Notes |
|---|---|
| `token` | API token. Required unless you pass `client`. |
| `client` | An existing `CohostClient` to use instead of creating one. |
| `settings` | `CohostClientSettings`: `apiUrl` (override the API URL), `debug` (log requests; also turns on provider error logging). |

```tsx
import { useCohostClient } from '@cohostvip/cohost-react';

function MyComponent() {
  const { client } = useCohostClient();
  useEffect(() => {
    client.events.list().then(({ results }) => console.log(results));
  }, [client]);
  return null;
}
```

`client` is the full `@cohostvip/cohost-node` client; see its
[README](../node/README.md) for every method.

---

## `CohostEventProvider`

```tsx
<CohostEventProvider eventId="evt_123" loadTickets>
  <EventPage />
</CohostEventProvider>
```

Props: `eventId` and/or `event` (a preloaded `EventProfile` skips the fetch), `loadTickets`
(default `false`). `useCohostEvent()` returns `{ state, event, tickets }`, where `state` is
`'initial' | 'loading' | 'loading-tickets' | 'ready'` and `tickets` is `null` unless `loadTickets`.

---

## `CohostStartCheckoutProvider`

```tsx
<CohostStartCheckoutProvider contextId={`evt_${eventId}`} captureMode="capture">
  ...
</CohostStartCheckoutProvider>
```

Props: `contextId` (`evt_<eventId>`), optional `captureMode` (`'capture' | 'auth_only'`). It provides
`getCartSessionId()`, which starts a cart with `client.cart.start()`, forwarding the page's
`utm_*` / `ctm_*` query params as tracking and the rest as `forward`. Read it with
`useCohostStartCheckout()` (new in 1.0.12):

```tsx
const { getCartSessionId } = useCohostStartCheckout();
const onBuy = async () => router.push(`/checkout/${await getCartSessionId()}`);
```

---

## `CohostCheckoutProvider`

```tsx
import { CohostCheckoutProvider, useCohostCheckout } from '@cohostvip/cohost-react';

export function CheckoutPage({ cartSessionId }: { cartSessionId: string }) {
  return (
    <CohostCheckoutProvider cartSessionId={cartSessionId}>
      <Tickets />
    </CohostCheckoutProvider>
  );
}

function Tickets() {
  const { status, cartSession, incrementItem, decrementItem } = useCohostCheckout();
  if (status !== 'ready' || !cartSession) return null;

  return cartSession.items.map((item) => (
    <div key={item.id}>
      {item.offering.name}: {item.quantity}
      {/* pass the cart item's id, not item.offeringId */}
      <button onClick={() => decrementItem(item.id)}>-</button>
      <button onClick={() => incrementItem(item.id)}>+</button>
    </div>
  ));
}
```

`useCohostCheckout()` returns:

| Field | Notes |
|---|---|
| `cartSessionId`, `cartSession` | `cartSession` is `null` until loaded (and after a load error). |
| `status`, `error` | `'loading' \| 'ready' \| 'error'`; `error` holds the load error (e.g. 404 session not found). Gate payment UI on `ready`. |
| `updateItem(itemId, quantity, options?)` | Set a quantity. **`itemId` is the cart item's `id`**, not its `offeringId`. |
| `incrementItem(itemId, options?)` | +1, respecting the offering's minimum (first add jumps to `minimumQuantity`) and maximum. |
| `decrementItem(itemId)` | -1; drops to 0 from the offering's minimum. |
| `applyCoupon(code)`, `removeCoupon(id)` | Throw on failure (e.g. `CohostError` with `errorCode: 'CHECKOUT_COUPON_NOT_FOUND'`). `id` is the applied coupon's id from `cartSession.coupons`. |
| `setCustomer(customer)`, `setBillingAddress(address)`, `updateCartSession(data)` | Merge into the cart's customer / session. |
| `joinGroup(groupId)` | Join a table commitment; resolves `{ itemId, error? }`. |
| `processPayment(data)` | `client.cart.processPayment` for this cart. |
| `placeOrder(input?)` | Place the order; `input` is `PlaceOrderInput` (`{ transaction? }`). |
| `submitAuthnetIframeTransaction(iframeResponse)` | Place the order from an Auth.Net Accept Hosted success payload (below). |

`updateItem`, `incrementItem`, `decrementItem`, `updateCartSession`, `setCustomer`, `placeOrder` and
`processPayment` catch API errors and log them (when `settings.debug` is on) instead of throwing;
`placeOrder` then resolves `undefined`.

### Taking a card payment

- **`<CohostPaymentFrame>`** _(recommended)_: the card field is hosted by Cohost in an iframe; render
  your own Pay button. See the [Payment Frame guide](./docs/payment-frame.md).
- **`PaymentElementProvider` / `usePaymentElement()`**: render the card fields yourself and tokenize.
  See the [Payment Element guide](./docs/payment-element.md).
- **Auth.Net Accept Hosted iframe (low level)**: wire Authorize.Net's iframe yourself (below).

### `<CohostPaymentFrame>`

Place it inside a `CohostCheckoutProvider`; it reads the cart from context and embeds
`${origin}/pay/elements?cart=...` once the cart is `ready`.

```tsx
import { useRef, useState } from 'react';
import { CohostPaymentFrame, type CohostPaymentFrameHandle } from '@cohostvip/cohost-react';

function Pay() {
  const ref = useRef<CohostPaymentFrameHandle>(null);
  const [complete, setComplete] = useState(false);
  const [processing, setProcessing] = useState(false);

  return (
    <>
      <CohostPaymentFrame
        ref={ref}
        onChange={(s) => setComplete(s.complete)}
        onProcessing={() => setProcessing(true)}
        onSuccess={(r) => router.push(r.order?.redirUri ?? '/thanks')}
        onError={() => setProcessing(false)}
        onFree={() => {/* $0 cart: no field is shown, place the order yourself */}}
      />
      <button disabled={!complete || processing} onClick={() => ref.current?.submit()}>Pay</button>
    </>
  );
}
```

| Prop | Notes |
|---|---|
| `baseUrl` | Payment origin. Cascades: prop → `COHOST_PAYMENT_URL` / `NEXT_PUBLIC_COHOST_PAYMENT_URL` → `https://cohost.vip`. |
| `theme` | Explicit `accent` / `bg` / `text` / `font` / `radius` overrides. |
| `autoStyle` | Default `true`: match the enveloping element's colors, font and radius. |
| `redirectOnSuccess` | Navigate here after a successful payment. |
| `height` | Fallback height (default 72) before the field reports its own. |
| `className`, `style` | Applied to the iframe. |
| `onReady`, `onChange(state)`, `onProcessing`, `onSuccess(result)`, `onError(e)`, `onUnavailable(e)`, `onFree` | Lifecycle callbacks. `onUnavailable` also fires with `session_not_found` when the cart fails to load (nothing is rendered). |

Handle: `submit()` asks the hosted field to tokenize and charge. **Fixed in 1.0.12:** `submit()`
ignores a second call while a payment is in flight (until `onSuccess` or `onError`), so a double
click no longer fires two charge attempts (Authorize.Net rejected the duplicate with a hard error).
Still disable your Pay button while processing so the shopper gets feedback.

### Auth.Net Accept Hosted iframe

Hand the iframe's success payload to `submitAuthnetIframeTransaction`. It reads `transactionData.transId`
and calls `place-order` with `{ transaction: { provider: 'authnet', transId, iframeResponse } }`. The
server fetches the transaction from Authorize.Net and checks status, amount and currency before
creating the order.

```tsx
import type { AuthNetIframeResponse } from '@cohostvip/cohost-node';
import { useCohostCheckout } from '@cohostvip/cohost-react';

function PayWithIframe({ hostedPaymentPageUrl }: { hostedPaymentPageUrl: string }) {
  const { submitAuthnetIframeTransaction } = useCohostCheckout();

  React.useEffect(() => {
    (window as any).AuthorizeNetIFrame = {
      onReceiveCommunication: async (queryStr: string) => {
        const params = Object.fromEntries(new URLSearchParams(queryStr));
        if (params.action === 'transactResponse' && params.response) {
          const iframeResponse: AuthNetIframeResponse = JSON.parse(params.response);
          const result = await submitAuthnetIframeTransaction(iframeResponse);
          if (result?.redirUri) window.location.assign(result.redirUri);
        }
      },
    };
  }, [submitAuthnetIframeTransaction]);

  return <iframe src={hostedPaymentPageUrl} />;
}
```

`submitAuthnetIframeTransaction` throws when the payload has no `transId`; a failed verification
resolves `undefined` (the cart stays open for a retry). For a free cart call `placeOrder()` with no
arguments. More detail: [`docs/authnet-iframe-checkout.md`](../../docs/authnet-iframe-checkout.md) and
[`docs/authnet-payment-request.md`](../../docs/authnet-payment-request.md).

---

## Forms

New in 1.1.0. Neither needs a `CohostProvider`. The token belongs to the person who answers: create a personal link on
your server with `client.forms.send(...)` or `client.forms.links.create(...)` and pass only its `token` to the page.
Never pass your API token.

### `<CohostForm>`

Embeds Cohost's own form page. Files, signatures and signing videos go straight to Cohost, and what is completed here
gets a certificate. Your page never sees the answers.

```tsx
import { CohostForm } from '@cohostvip/cohost-react';

<CohostForm token={linkToken} onSubmitted={({ status }) => setDone(status === 'complete')} />
```

| Prop | Notes |
|---|---|
| `token` | The `cfl_...` token. Nothing is shown until there is one. |
| `onSubmitted({ formId, submissionId, status })` | One form was sent. `status` is `in_review` when the form waits for review. Confirm on your server before you act on it. |
| `locale` | Such as `es`. |
| `title` | For screen readers. Default `Form`. |
| `className`, `style` | Applied to the iframe. Its height follows the form. |
| `baseUrl` | Only for development. Default `https://cohost.vip`. |

The page's Content Security Policy must allow `https://cohost.vip` in `frame-src`.

### `useCohostForms`

Everything for a page you design yourself. Cohost accepts these answers but does not certify them.

```tsx
import { formIssues, isOpenForm } from '@cohostvip/cohost-node';
import { useCohostForms } from '@cohostvip/cohost-react';

function Waiver({ token }: { token: string }) {
  const { status, forms, upload, submit } = useCohostForms({ token });
  const [issues, setIssues] = useState<{ path: string; message: string }[]>([]);
  const form = forms.find(isOpenForm);

  if (status === 'loading') return <p>Loading</p>;
  if (status === 'error') return <p>This link no longer works.</p>;
  if (!form) return <p>All done.</p>;

  const send = async (fullName: string, signature: Blob) => {
    const { fileId } = await upload(form, 'signature', signature);
    await submit(form, { fullName, signature: fileId }).catch((error) => setIssues(formIssues(error)));
  };
  return <YourFields form={form} issues={issues} onSend={send} />;
}
```

`form.form` is the JSON Schema of the questions and `form.ui` their JSON Forms layout. Trying the same answers again after
a lost connection does not send them twice.

---

## Testing

```bash
pnpm --filter @cohostvip/cohost-react exec vitest run      # unit tests (33)
```

`tests/live/checkout.live.test.tsx` renders the real providers against a running API. It runs only
when `COHOST_LIVE_URL`, `COHOST_LIVE_TOKEN` **and** `COHOST_LIVE_WRITE=1` are set, because it creates a
draft event, a ticket and a coupon in the token's company, drives checkout through the hooks, and
deletes everything again. Use a test company.

```bash
cd packages/react
COHOST_LIVE_URL=https://api.cohost.vip/v1 COHOST_LIVE_TOKEN=... COHOST_LIVE_WRITE=1 npx vitest run tests/live
```

On 2026-12-17 it passed 4/4 against production.

---

## Requirements

- React 18 or 19
- Next.js 14 or 15. Every provider, hook and `CohostPaymentFrame` is marked `'use client'`, so they
  can be rendered directly from App Router server components.

## Support

Reach out at [cohost.vip](https://cohost.vip) or open an issue.
