# Cohost JS SDK

Official JavaScript/TypeScript SDK for the Cohost platform.

## Packages

| Package | Version | Description |
|---------|---------|-------------|
| [@cohostvip/cohost-types](./packages/types) | 1.1.0 | TypeScript type definitions generated from the API schemas |
| [@cohostvip/cohost-auth](./packages/auth) | 1.1.0 | Authentication client (OTP and token sign-in, auth state) |
| [@cohostvip/cohost-node](./packages/node) | 1.1.0 | API client for Node.js 18+ and browsers |
| [@cohostvip/payment-element](./packages/payment-element) | 1.1.0 | Framework-agnostic embedder for the Cohost-hosted payment field (powers the React `<CohostPaymentFrame>`) |
| [@cohostvip/cohost-react](./packages/react) | 1.1.0 | React providers, hooks, `<CohostPaymentFrame>` and `<CohostForm>` |
| [@cohostvip/ticketing-ui](./packages/ticketing-ui) | 0.3.23 | Ticketing UI components. Versioned separately; not part of the shared release. |

types, auth, node, payment-element and react are released together with the same version. Install
matching versions.

## Installation

```bash
# API client (includes the types)
npm install @cohostvip/cohost-node

# React bindings (pulls in cohost-node, cohost-auth and payment-element)
npm install @cohostvip/cohost-react

# Payment field for plain HTML / Webflow / non-React sites
npm install @cohostvip/payment-element

# Auth client only
npm install @cohostvip/cohost-auth

# Types only
npm install @cohostvip/cohost-types
```

## Changelog

See [CHANGELOG.md](./CHANGELOG.md). Upgrading from 0.3.x: read
[Migrating from 0.3.x](./packages/node/README.md#migrating-from-03x).

## Development

This is a pnpm monorepo:

```bash
pnpm install
pnpm build
pnpm test
```

Live API test suites are described in [packages/node/README.md](./packages/node/README.md#testing).

## License

MIT
