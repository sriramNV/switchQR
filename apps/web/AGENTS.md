# Web

Next.js App Router exports this workspace to `apps/web/out` with `output: 'export'` and `trailingSlash: true`. NestJS serves the export and owns runtime routes. Browser code can import public exports from `@switchqr/shared`.

From the repository root, `pnpm run build` builds the site and its dependencies. `pnpm run test:export` checks the dependency and private configuration boundaries. See [spec 0001](../../docs/specs/0001-stack-and-architecture.md#package-boundaries).

_Drafted by /sync from the introducing change, worth a quick human pass._
