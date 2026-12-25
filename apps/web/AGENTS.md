# Web

Next.js App Router exports this workspace to `apps/web/out` with `output: 'export'` and `trailingSlash: true`. NestJS serves the export and owns runtime routes. Browser code can import public exports from `@switchqr/shared`.

From the repository root, `pnpm run build` builds the site and its dependencies. `pnpm run test:export` checks the dependency and private configuration boundaries. See [spec 0001](../../docs/specs/0001-stack-and-architecture.md#package-boundaries).

To build just the web workspace and its dependencies, run `pnpm --filter '@switchqr/web...' run build` from the root. The `app/` directory owns page routes, the root layout and global CSS in `app/styles.css`. Use relative paths for requests to NestJS so the export works on the serving origin.

Keep page rendering compatible with the static export. For runtime data, make requests from the browser to NestJS. Keep private settings in the API and use the root export test to check the browser boundary.

Use `DemoEntryLink` to show demo navigation only when the demo session marker responds. Workspace requests use the same origin and the server manages session ownership. The generator shows demo entry, `/login/` and `/signup/` only when the marker responds; the shared [entry view](components/demo-entry-view.tsx) owns explicit personal entry. Hosted delivery hides both routes.

Keep the Static address in [generator](components/static-qr-generator.tsx) memory. Never send it to demo entry, storage or diagnostics. Only an explicit Sign up or Log in action in Editable mode writes the versioned `sessionStorage` draft in [editable draft](lib/editable-draft.ts). Consume it once on return and clear leftovers with [draft cleanup](components/draft-cleanup.tsx). Load the [encoder](lib/qr-encoder.ts) with the page so the first preview and download work offline. Use the same SVG with its white margin for preview and both export formats. Discard pending exports when the address, mode, format or size changes.

Keep the enlarged QR dialog close action visible. Give its scrollable content a labeled keyboard focus stop and a visible focus outline.

The root `pnpm run test:export` command runs the [Static QR browser checks](../../tests/static-qr/static-qr.test.mjs) against the export without an API. They use jsQR to decode the preview and downloads and jsdom to inspect SVG geometry. See [spec 0006](../../docs/specs/0006-static-website-qr.md).

_Drafted by /sync from the introducing change, worth a quick human pass._
