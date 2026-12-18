# API

The demo and hosted targets use separate entry points in `src/main.demo.ts` and `src/main.hosted.ts`. Each validates startup configuration before listening. NestJS owns `/health`, `/api` and `/r`. The site handler serves the static export from `PUBLIC_DIR`.

From the repository root, `pnpm --filter @switchqr/api run build` compiles both targets after the shared package is built. `pnpm test` checks configuration and `pnpm run test:packaged` checks the running images. See [spec 0001](../../docs/specs/0001-stack-and-architecture.md#request-routing).

Run `pnpm --filter '@switchqr/api...' run build` to compile the API and its dependencies from the root. The target TypeScript configs compile from their respective entry points into `dist/demo` and `dist/hosted`. Use `.js` extensions for relative imports in this Node ESM workspace. See the [local package instructions](../../README.md#local-package) for starting the compiled demo with the web export.

Keep the `.ts` imports within `src/config/` so the root configuration tests can run directly against the source with Node. The API compiler rewrites those imports to `.js` in the emitted files.

_Drafted by /sync from the introducing change, worth a quick human pass._
