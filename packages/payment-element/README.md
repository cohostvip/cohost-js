# @cohostvip/payment-element

[![npm version](https://img.shields.io/npm/v/@cohostvip/payment-element.svg)](https://www.npmjs.com/package/@cohostvip/payment-element)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

Framework-agnostic embedder for the **Cohost hosted payment element**. It drops an `<iframe>` to
`https://cohost.vip/pay/elements?cart=…` into your page, wires the `cohost-pay` postMessage
protocol, auto-resizes to the field, and hands you a `submit()` you call from your own Pay button.

The card field lives on **cohost's** origin — tokenization and the charge happen server-side there.
**Card data never touches your DOM**, and cohost places the order. You never see a token or a
place-order URL.

This is the zero-dependency core shared by the React [`<CohostPaymentFrame>`](../react). Use this
package directly for **plain HTML, Webflow, or any non-React site**; use `@cohostvip/cohost-react`
if you're in React.

Two entry points:

- **`mountPaymentElement`** — just the **card field**, to embed inside your *own* cart UI. This is
  the supported path.
- **`mountCheckout`** — the **whole hosted cart** in one iframe. **Not usable yet as of 1.0.12**; see
  [below](#embed-the-whole-cart--mountcheckout-not-usable-yet).

Version **1.0.12** (same version as every `@cohostvip/*` package). Since 0.3.26 the package also
builds without `@types/node` installed. See the [changelog](../../CHANGELOG.md).

## Install

```sh
npm i @cohostvip/payment-element
```

```ts
import { mountPaymentElement } from '@cohostvip/payment-element';

const pay = mountPaymentElement('#card', {
  cartId: 'cart_123',                       // from the cohost commerce API / SDK
  onChange: (s) => { payBtn.disabled = !s.complete; },
  onSuccess: ({ reference }) => { location.href = `/thanks?ref=${reference}`; },
  onError: ({ message }) => showError(message),
});

payBtn.addEventListener('click', () => pay.submit());
// later: pay.destroy();
```

## Embed the whole cart — `mountCheckout` (not usable yet)

**As of 1.0.12, `mountCheckout` does not work against Cohost.** The host side ships, but the hosted
page it embeds is not ready for it:

- `https://cohost.vip/checkout/...` is served with `X-Frame-Options: DENY`, so browsers refuse to
  render it inside an iframe.
- The hosted checkout page does not emit the `cohost-checkout` messages (`ready` / `resize` /
  `order-complete` / `error` / `close`) that `mountCheckout` listens for, so `onComplete` would
  never fire even if framing were allowed.

Use **`mountPaymentElement`** (or the React [`<CohostPaymentFrame>`](../react)) with your own cart
UI instead. The API is kept so integrations can switch over once the hosted page supports it:

```ts
import { mountCheckout } from '@cohostvip/payment-element';

// Not functional yet (see above).
const checkout = mountCheckout('#checkout', {
  url: event.checkoutUrl,        // or cartId: 'cart_123' → https://cohost.vip/checkout/cart_123
  onComplete: ({ orderId, reference }) => { /* ... */ },
});
checkout.destroy();
```

## The `cohost-pay` protocol

`mountPaymentElement` and `<CohostPaymentFrame>` speak the `cohost-pay` postMessage protocol with
the hosted element at `${origin}/pay/elements?cart=<cartId>`. It was checked against the hosted
page and matches it.

| Direction | Message | Payload |
|---|---|---|
| element → host | `ready` | `provider` |
| element → host | `change` | `provider`, `complete`, `valid`, `empty`, `brand` |
| element → host | `resize` | `height` (px) |
| element → host | `processing` | `provider` |
| element → host | `success` | `provider`, `reference`, `raw` (the order result) |
| element → host | `error` | `message`, `code?`, `provider?`, `raw?` |
| element → host | `unavailable` | `code`, `message` (cart missing or invalid) |
| host → element | `submit` (command) | — |

Messages are `{ type: 'cohost-pay', event }` up and `{ type: 'cohost-pay', command: 'submit' }` down;
only messages from the payment origin are handled. `onSuccess` receives
`{ provider, reference, result?, order?, raw }` (the order result fields are flattened up from `raw`;
`order.redirUri` is the confirmation path).

## Plain HTML / Webflow (no bundler)

Load the IIFE build from a CDN; it exposes the global `CohostPaymentElement`:

```html
<div id="card"></div>
<button id="pay" disabled>Pay</button>

<script src="https://unpkg.com/@cohostvip/payment-element"></script>
<script>
  const payBtn = document.getElementById('pay');
  const pay = CohostPaymentElement.mountPaymentElement('#card', {
    cartId: 'cart_123',
    onChange: (s) => { payBtn.disabled = !s.complete; },
    onSuccess: ({ reference }) => { location.href = '/thanks?ref=' + reference; },
  });
  payBtn.addEventListener('click', () => pay.submit());
</script>
```

## Options

| Option | Default | Notes |
|---|---|---|
| `cartId` | — | **Required.** The cohost cart-session id to pay for. |
| `baseUrl` | `https://cohost.vip` | Payment origin. Use `https://dev.cohost.vip` for local dev (or set `COHOST_PAYMENT_URL`). |
| `autoStyle` | `true` | Read the enveloping element + a sample form input and theme the field to match. |
| `theme` | — | Explicit overrides (`accent`, `bg`, `text`, `font`, `radius`, …). Wins over auto-detected keys. |
| `detectFrom` | `target` | Element to sample styling from under `autoStyle`. |
| `height` | `72` | Fallback px height before the field reports its own. |
| `free` | `false` | Pass `true` when the cart total is `0`. No field is rendered; `onFree` fires — place the order directly. |
| `redirectOnSuccess` | — | Navigate here after a successful charge. |

### Callbacks

`onReady`, `onChange(state)`, `onProcessing`, `onSuccess({ provider, reference, raw })`,
`onError({ message, code, … })`, `onUnavailable({ code, message })`, `onFree()`.

## Handle

```ts
interface PaymentElementHandle {
  submit(): void;   // tokenize + charge the entered card
  destroy(): void;  // remove the iframe + detach the listener
  readonly iframe: HTMLIFrameElement | null;
}
```

`submit()` here posts the command every time it is called. Disable your Pay button from
`onProcessing` until `onSuccess` / `onError`, or a double click sends two charge attempts. (The
React `<CohostPaymentFrame>` ignores a re-entrant `submit()` since 1.0.12; the vanilla handle does
not.)

## License

MIT
