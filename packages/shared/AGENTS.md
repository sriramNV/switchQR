# Shared contracts

`src/index.ts` defines the public exports of `@switchqr/shared`. Both apps use this package. Keep its contracts safe for browsers and independent of application code and runtime configuration. See [spec 0001](../../docs/specs/0001-stack-and-architecture.md#package-boundaries).

Run `pnpm --filter @switchqr/shared run build` from the root to compile the package. Its manifest exposes `dist/index.js` and `dist/index.d.ts`. Import through `@switchqr/shared` so both apps use that public boundary.

The homepage and API use the same `healthPath` export. `HealthResponse` defines the readiness response shape. Edit the source contract in `src/index.ts` and regenerate the build output when the contract changes.

_Drafted by /sync from the introducing change, worth a quick human pass._
