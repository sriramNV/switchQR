# API

The demo and hosted targets use separate entry points in `src/main.demo.ts` and `src/main.hosted.ts`. Each validates startup configuration before listening. NestJS owns `/health`, `/api` and `/r`. The site handler serves the static export from `PUBLIC_DIR`.

From the repository root, `pnpm --filter @switchqr/api run build` compiles both targets after the shared package is built. `pnpm test` checks configuration and `pnpm run test:packaged` checks the running images. See [spec 0001](../../docs/specs/0001-stack-and-architecture.md#request-routing).

_Drafted by /sync from the introducing change, worth a quick human pass._
