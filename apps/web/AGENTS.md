# Web

Next.js App Router exports this workspace to `apps/web/out` with `output: 'export'` and `trailingSlash: true`. NestJS serves the export and owns runtime routes. Browser code can import public exports from `@switchqr/shared`.

From the repository root, `pnpm run build` builds the site and its dependencies. `pnpm run test:export` checks the dependency and private configuration boundaries. See [spec 0001](../../docs/specs/0001-stack-and-architecture.md#package-boundaries).

To build just the web workspace and its dependencies, run `pnpm --filter '@switchqr/web...' run build` from the root. The `app/` directory owns page routes, the root layout and global CSS in `app/styles.css`. Use relative paths for requests to NestJS so the export works on the serving origin.

Keep page rendering compatible with the static export. For runtime data, make requests from the browser to NestJS. Keep private settings in the API and use the root export test to check the browser boundary.

Use `DemoEntryLink` to show demo navigation only when the demo session marker responds. Workspace requests use the same origin and the server manages session ownership.

_Drafted by /sync from the introducing change, worth a quick human pass._
