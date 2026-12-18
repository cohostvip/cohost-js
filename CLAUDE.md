# Cohost JS SDK

## Package Version Policy

**CRITICAL: All packages must have the same version number.**

The packages in this monorepo have dependencies on each other:
- `@cohostvip/cohost-react` depends on `@cohostvip/cohost-node`, `@cohostvip/cohost-auth` and `@cohostvip/payment-element`
- `@cohostvip/cohost-node` depends on `@cohostvip/cohost-types`
- `@cohostvip/payment-element` has no internal dependencies (framework-agnostic, zero-dep)

To prevent version drift and simplify debugging, **all packages are published together with the same version**:
- `packages/types` - TypeScript type definitions
- `packages/auth` - Authentication client
- `packages/node` - Node.js API client
- `packages/payment-element` - Vanilla (framework-agnostic) payment-element embedder; shared core behind the React `<CohostPaymentFrame>`
- `packages/react` - React hooks and components

### Before Publishing

1. **Check current versions:**
   ```bash
   for pkg in types auth node payment-element react; do echo "$pkg: $(cat packages/$pkg/package.json | grep '"version"' | head -1)"; done
   ```

2. **Sync all versions to the same number:**
   ```bash
   # Replace X.Y.Z with the new version
   VERSION="X.Y.Z"
   for pkg in types auth node payment-element react; do
     cd packages/$pkg && npm version $VERSION --no-git-tag-version && cd ../..
   done
   ```

3. **Inter-package dependencies** use `workspace:^`; `pnpm publish` rewrites them to `^X.Y.Z`
   automatically. Don't hand-edit them.

4. **Publish through CI (the normal path).** Merge the version bump to `main`, then create a GitHub
   release tagged `vX.Y.Z` on that commit. `.github/workflows/publish.yml` builds, runs the tests and
   publishes types → auth → node → payment-element → react via **npm Trusted Publishing (OIDC)** —
   no npm token, and every tarball gets a provenance attestation. Versions already on npm are
   skipped, so re-running a failed run is safe. Each package lists `cohostvip/cohost-js` /
   `publish.yml` (no environment) as its trusted publisher on npmjs.com; a new package needs that
   added before its first CI publish.

5. **Manual fallback (only if CI is unavailable)** — needs an npm token with publish rights, and
   publishes without provenance:
   ```bash
   pnpm -r build
   for d in types auth node payment-element react; do
     (cd packages/$d && pnpm publish --access public --no-git-checks) || break
   done
   ```

### Testing

- Unit tests: `pnpm -r test`, or one package with `pnpm --filter <pkg> exec vitest run`
  (node, react, auth, payment-element; fetch is mocked).
- Live suites (opt-in, skipped unless the env vars are set):
  - `packages/node/tests/live/api.live.test.ts` — reads need `COHOST_LIVE_URL` (e.g.
    `https://api.cohost.vip/v1`) and `COHOST_LIVE_TOKEN`; `COHOST_LIVE_WRITE=1` adds create/delete
    lifecycles.
  - `packages/react/tests/live/checkout.live.test.tsx` — needs all three (`COHOST_LIVE_WRITE=1`
    included); it always writes.
  - Run from the package dir: `COHOST_LIVE_URL=... COHOST_LIVE_TOKEN=... COHOST_LIVE_WRITE=1 npx vitest run tests/live`.
  - Writes create and delete records in the token's company. Use a test company. A failed cleanup
    fails the suite.
- Publish order is always **types → auth → node → payment-element → react** (published
  dependencies first: node needs types; react needs node, auth and payment-element).

### Automated Publishing

Creating a GitHub release runs `.github/workflows/publish.yml`, which publishes all packages in
order with npm Trusted Publishing (see step 4 above). The repo has no `NPM_TOKEN` secret and needs
none.

## Type Generation

Types in `packages/types` are generated from Zod schemas in the main `packages/types` directory:

1. Source schemas: `/packages/types/src/schemas/`
2. Generation script: `/packages/types/scripts/extract-types.ts`
3. Generated output: `/packages/types/out/docs/types.d.ts`

To regenerate types:
```bash
cd /path/to/guestwho/packages/types
npx tsx scripts/extract-types.ts
```

Then copy to OSS package:
```bash
# Copy generated types to oss/cohost-js/packages/types/src/index.ts
# Add pagination and cart session types manually (not in generated output)
```
