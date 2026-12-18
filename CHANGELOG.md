# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

**Validation.** A clean local Docker build passed all four foundation criteria on Node `24.24.0` and pnpm `10.32.1`. The local build and 41 regression tests passed, including Docker and Edge checks for routing, keyboard navigation, volume retention, and clean shutdown. The export checks confirmed that the browser build excludes a synthetic private setting. The test worker skipped fixtures that write to Git. The coordinator then ran all 20 workflow and runtime tests, including those fixtures, and all passed. Hosted image startup was checked locally. Hosted integration remains pending. [Verification steps](docs/specs/0001-stack-and-architecture/verify.md) · [Independent review](docs/reviews/2026-12-17-feat-workflow-automation-923ed077-2.md)

**Rollback.** You can stop the demo with `docker compose stop app` from the same Compose project and keep its named volume. To roll back the source, use the prior revision `923ed07`, which predates the application scaffold. This milestone has no database migration to reverse.

**Coding standards and tooling validation.** Local gates passed on Windows with Node `24.24.0` and pnpm `10.32.1`, including lint, formatting, strict type checks, the workspace build, and configuration, export and Docker packaged tests. Clean workspaces used frozen offline installs and the checkout drive’s pnpm store to pass type checks and build the web and API outputs from scratch, with Windows TEMP on a different drive. Chromium reached `/health` by keyboard from the homepage. GitHub Actions, hosted service checks and the live Windows worker startup probe remain unverified. [Verification steps](docs/specs/coding-standards-and-tooling/verify.md) · [Independent review](docs/reviews/2026-12-18-feat-workflow-automation-11b1a7c6-2.md)

**Coding standards and tooling rollback.** You can use a clean checkout of `11b1a7c` and reinstall its locked dependencies with `pnpm install --frozen-lockfile`. To restart the prior demo, you can run `docker compose up --build` from that checkout with the existing Compose project name so it reuses the named volume. You can verify the rollback by opening the homepage and checking that `/health` returns HTTP 200 with `{"status":"ok"}`. This milestone has no database migration to reverse.

### Added

- `pnpm dev` builds the workspace and serves the exported homepage and `/health` together at `127.0.0.1:3000` by default. You can restart it to pick up edits. [Coding standards and tooling scope](docs/scope/foundation.md#coding-standards-and-tooling)
- `pnpm run build:web` exports the site to `apps/web/out`, and `pnpm run build:api` compiles both the demo and hosted entry points. Each command builds the shared package it needs.
- `pnpm lint`, `pnpm format:check` and `pnpm typecheck` run ESLint, Prettier and strict TypeScript checks from the root. `pnpm format` applies Prettier formatting. The type check prepares shared declarations and Next.js route types on a fresh install.
- Run the foundation locally without cloud credentials using `docker compose up --build`. One NestJS process serves the exported Next.js homepage, its assets, and `/health` at `127.0.0.1:3000` by default. Compose retains `/app/data` in a named volume between container recreations. [Stack and architecture](docs/specs/0001-stack-and-architecture.md)
- Missing pages, including URLs ending in `.html`, return the exported recovery page with HTTP 404. Missing assets return a plain 404, unknown API routes return JSON `NOT_FOUND`, and unknown short links return 404 with `Cache-Control: no-store`.
- Each image validates its startup settings and reports invalid settings by name. The default hosted image excludes the demo entry point, rejects demo mode, and requires hosted configuration before listening. Billing is disabled.

### Changed

- Lifecycle CI reads the exact Node version from `.node-version` and installs Playwright Chromium and its system dependencies after the frozen pnpm install. Browser checks run on pushes and pull requests.
- The root, web, API and shared package guides document workspace commands, build outputs and package boundaries.
- The Windows workflow checks that its restricted sandbox can start before launching or resuming a milestone. It retries a transient startup failure once and records a blocker if the check still fails.
- Both workflow check sequences require `pnpm run test:export` to verify the browser export boundary.

### Fixed

- Batch runs resume the remaining milestones after a failed startup check, including from checkpoints created before the batch limit was saved.
