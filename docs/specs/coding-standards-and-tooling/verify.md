# Verify coding standards and tooling

These checks cover [spec 0002](../0002-coding-standards-and-tooling.md), the [scope item](../../scope/foundation.md#coding-standards-and-tooling), the [build brief](../../SwitchQR-build-brief.md#required-handover) and the [local gate policy](../../lifecycle.md#checks-and-recovery). Run them from the repository root.

## AC-1. Workspace instructions and repeatable install

- [x] Compare the root guide and the web, API and shared guides with their manifests. Confirm the same workspace names, development and build commands, output paths and TypeScript settings.
- [x] Check `node --version` and `pnpm --version` against the pins. Run `pnpm install --frozen-lockfile` in a clean checkout. Expect one unchanged lockfile and a successful install.

## AC-2. Development, formatting, lint and type checks

- [x] Run `pnpm dev`. Open `http://localhost:3000/` and `/health`. Expect the exported homepage and JSON `{"status":"ok"}` from NestJS. Stop the process. To pick up edits, run the command again.
- [x] Run `pnpm lint`, `pnpm format:check` and `pnpm typecheck`. Expect zero lint warnings, a clean format check, and strict checks of the shared package and both apps. On a fresh install, the type check first builds the shared declarations and generates Next.js route types.
- [x] In a temporary checkout, add an unformatted TypeScript file in an app and confirm `pnpm format:check` fails. Run `pnpm format` and check again. Add an explicit `any` and confirm lint rejects it. Change it to an incompatible typed assignment and confirm the compiler rejects it.

## AC-3. Tests, site export, server compilation and CI

- [x] Run `pnpm run build:web` and check for `apps/web/out/index.html`. Run `pnpm run build:api` and check for `apps/api/dist/demo/main.demo.js` and `apps/api/dist/hosted/main.hosted.js`.
- [x] Run the [workspace checks](../../lifecycle.md#checks-and-recovery) with Docker and Playwright Chromium available. Confirm lint, formatting, types, configuration tests, workspace build, export and packaged checks pass.
- [x] Inspect [lifecycle CI](../../../.github/workflows/lifecycle.yml). Confirm it runs on pushes and pull requests, uses `.node-version` and the pinned pnpm from `package.json`, and installs from the frozen lockfile and provisions Playwright Chromium before running the gates.

## Final Feature 2 evidence

The original [receipt](../../workflow/2.json) and [final review](../../reviews/2026-12-18-feat-workflow-automation-11b1a7c6-2.md) describe the reviewed Windows workspace based on `11b1a7c`. The closure baseline is `bf1497f`.

- **AC-1.** The final verification matched the guides with the workspace files. Node `24.24.0` and pnpm `10.32.1` installed 237 packages in a clean copy with `pnpm install --frozen-lockfile --offline` and preserved the single lockfile hash.
- **AC-2.** The final verification exercised `pnpm dev` on loopback and observed HTTP 200 for the homepage and `/health`, with the expected health body. Lint, format and type checks passed. Scratch probes observed the expected formatting failure and successful repair, ESLint rejection of explicit `any` and compiler error `TS2322`.
- **AC-3.** The standalone web and API fixtures generated the required outputs from an empty build state. The final test stage passed eight export tests, and the final coordinator gate stage passed all required local commands, including the packaged suite. The local Docker run covered both image targets. Inspection confirmed the CI triggers, runtime pins, frozen install and Chromium setup. After closure, the parent ran `node workflow.mjs check` from clean `bf1497f` and it accepted all 28 scope rows. That historical check verified the receipt but allowed this missing spec and unchecked checklist.

## Earlier development evidence

Working tree based on `11b1a7c`, using Windows, Node `24.24.0` and pnpm `10.32.1`. The new development packages were pinned from the public npm registry. Their metadata identifies MIT licenses and compatible Node, ESLint and TypeScript ranges.

- **Local.** A clean workspace copy installed with `pnpm install --frozen-lockfile` and retained the same lockfile hash. The lint, format and strict type checks passed. A probe confirmed that unformatted code, explicit `any` and an incompatible assignment fail their respective checks. `pnpm dev` built the app and returned HTTP 200 for the homepage and `/health`. The independent web and API builds produced the expected files. The configuration, export and lifecycle runtime suites passed 5, 2 and 5 tests respectively.
- **Docker.** `pnpm run test:packaged` passed all 27 tests with Docker Engine `29.9.2`, Compose `5.6.1` and Playwright Chromium. It covered the demo and hosted image targets locally.
- **Earlier blockers.** Several verification attempts could not validate the unfinished review receipt or run the packaged suite under worker permissions. One attempt reproduced an offline install failure when Windows TEMP and the pnpm store were on different drives. The fixture location was repaired before the final local gates. The receipt preserves those results.

## Follow-up on 2026-12-18

During the closure repair, the parent ran `codex.exe --enable prefer_mxc sandbox --include-managed-config --permission-profile :workspace -- cmd.exe /d /c echo SWITCHQR_RUNTIME_OK`. The live Windows worker startup probe exited 0 and printed `SWITCHQR_RUNTIME_OK`.

## GitHub Actions

- [x] Confirm that the push to `main` passes the workspace and packaged checks on GitHub Actions.

On 19 December 2026, [run 50453466005](https://github.com/sriramNV/switchQR/actions/runs/50453466005) stopped during Chromium installation on Ubuntu 26.04. [Commit `5ec451b`](https://github.com/sriramNV/switchQR/commit/5ec451be8e1217868b3ba84d94b6469a03179fca) pinned Ubuntu 24.04 and added a regression check for the runner image.

[Run 50453598534](https://github.com/sriramNV/switchQR/actions/runs/50453598534) then passed installation, lint, formatting, type checks and the workspace build. The [job log](https://github.com/sriramNV/switchQR/actions/runs/50453598534/job/155677095695) records 9 configuration tests, 8 export tests and 27 packaged tests. All 44 passed with zero skips.

## Pending

- [ ] Verify hosted services against the configured beta environment.
