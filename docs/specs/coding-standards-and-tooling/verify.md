# Verify coding standards and tooling

These checks cover the [scope item](../../scope/foundation.md#coding-standards-and-tooling), the [build brief](../../SwitchQR-build-brief.md#required-handover) and the [local gate policy](../../lifecycle.md#checks-and-recovery). Run them from the repository root.

## AC-1. Workspace instructions and repeatable install

- [ ] Compare the root guide and the web, API and shared guides with their manifests. Confirm the same workspace names, development and build commands, output paths and TypeScript settings.
- [ ] Check `node --version` and `pnpm --version` against the pins. Run `pnpm install --frozen-lockfile` in a clean checkout. Expect one unchanged lockfile and a successful install.

## AC-2. Development, formatting, lint and type checks

- [ ] Run `pnpm dev`. Open `http://localhost:3000/` and `/health`. Expect the exported homepage and JSON `{"status":"ok"}` from NestJS. Stop the process. To pick up edits, run the command again.
- [ ] Run `pnpm lint`, `pnpm format:check` and `pnpm typecheck`. Expect zero lint warnings, a clean format check, and strict checks of the shared package and both apps. On a fresh install, the type check first builds the shared declarations and generates Next.js route types.
- [ ] In a temporary checkout, add an unformatted TypeScript file in an app and confirm `pnpm format:check` fails. Run `pnpm format` and check again. Add an explicit `any` and confirm lint rejects it. Change it to an incompatible typed assignment and confirm the compiler rejects it.

## AC-3. Tests, site export, server compilation and CI

- [ ] Run `pnpm run build:web` and check for `apps/web/out/index.html`. Run `pnpm run build:api` and check for `apps/api/dist/demo/main.demo.js` and `apps/api/dist/hosted/main.hosted.js`.
- [ ] Run the lifecycle CI checks in a reviewed checkout with Docker and Playwright Chromium available. Expect `node workflow.mjs check` to recognize the review receipt and `node workflow.mjs gates` to run the coordinator tests, lint, formatting, types, configuration tests, workspace build, export checks and packaged tests.
- [ ] Inspect [lifecycle CI](../../../.github/workflows/lifecycle.yml). Confirm it runs on pushes and pull requests, uses `.node-version` and the pinned pnpm from `package.json`, and installs from the frozen lockfile and provisions Playwright Chromium before running the gates.

## Development evidence

Working tree based on `11b1a7c`, using Windows, Node `24.24.0` and pnpm `10.32.1`. The new development packages were pinned from the public npm registry. Their metadata identifies MIT licenses and compatible Node, ESLint and TypeScript ranges.

- **Local.** A clean workspace copy installed with `pnpm install --frozen-lockfile` and retained the same lockfile hash. The lint, format and strict type checks passed. A probe confirmed that unformatted code, explicit `any` and an incompatible assignment fail their respective checks. `pnpm dev` built the app and returned HTTP 200 for the homepage and `/health`. The independent web and API builds produced the expected files. The configuration, export and lifecycle runtime suites passed 5, 2 and 5 tests respectively.
- **Docker.** `pnpm run test:packaged` passed all 27 tests with Docker Engine `29.9.2`, Compose `5.6.1` and Playwright Chromium. It covered the demo and hosted image targets locally.
- **Pending.** The full coordinator suite uses Git writes in temporary repositories and was left to the lifecycle gates. GitHub Actions and hosted service checks remain pending. The prior Windows worker startup issue was outside this stage.
