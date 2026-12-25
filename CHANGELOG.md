# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

**Static website QR.** You can now download a working QR code from the homepage without signing in. The generator replaces the design system placeholder and works offline once the page loads. Choose a 512, 1024 (default) or 2048 px PNG, or a scalable SVG. The printed address is fixed. Editable remains a preview with downloads disabled. [Spec 0006](docs/specs/0006-static-website-qr.md)

**Static QR validation and rollback.** All five criteria passed in local Chromium verification on 21 December 2026, including the first preview offline and recovery from simulated render and export failures. Automated counts and browser coverage live in the [regression results](docs/specs/0006-static-website-qr/test-results.md); the [verification record](docs/specs/0006-static-website-qr/verify.md) identifies its revisions and environment. Local package checks covered homepage assets and navigation, while download checks ran against the standalone export. Hosted service and physical scanner checks remain open. Restoring the previous web build removes generation without affecting printed codes or stored data. [Operating instructions](README.md#static-website-qr)

**Static QR keyboard scrolling.** The enlarged preview now lets keyboard users focus and scroll the QR content in short windows while keeping Close visible. Local Chromium checks passed all 25 Static QR tests against the rebuilt export, including keyboard scrolling at 768 × 600 and 1440 × 650. The full workspace and packaged suites were not rerun for this fix. No storage or API changes were needed.

**Persistent demo workspace.** Local visitors can enter a Free personal workspace, save a display name and return after container recreation using the same data volume. A separate sample workspace contains three example codes with synthetic scan history and a paused code. Sessions end on restart. The hosted target excludes demo entry and profile routes. [Spec 0005](docs/specs/0005-persistent-demo-workspace.md)

**Demo workspace validation and rollback.** Nine demo regression tests passed locally, including hosted route protection and session rotation. The export test environment uses isolated in-memory storage. Local lint, formatting, type checks, tests, build, export and packaged gates passed. Hosted service integration remains pending. To roll back, stop the app and use a compatible image with the same data volume. Preserve the public origin and back up the database before changing versions. [Test results](docs/specs/0005-persistent-demo-workspace/test-results.md) · [Review](docs/reviews/2026-12-20-persistent-demo-workspace-export-followup.md) · [Operating instructions](README.md#demo-workspace)

**Design system.** The local homepage shows the generator layout and a labeled QR placeholder. The `/design-system/` gallery demonstrates shared controls, feedback and dialogs in light and dark themes. QR encoding and downloads remain pending. [Spec 0004](docs/specs/0004-design-system.md) · [Verification](docs/specs/0004-design-system/verify.md)

**Design system validation.** The recorded local checks cover keyboard use, contrast, reduced motion and layouts at 360, 768 and 1440 px. The owner approved the design system and deferred the remaining issue where Shift+Tab can escape a dialog containing an unselected radio group. [Review](docs/reviews/2026-12-20-feat-design-system.md)

**Design system rollback.** Restore the previous web build and matching export and packaged tests together. This change has no storage migration or redirect changes.

**Data model validation.** All 24 domain and SQLite tests and 23 local PostgreSQL tests passed after the final fixes. Independent review approved the storage changes. Configured Supabase verification remains pending. [Spec 0003](docs/specs/0003-data-model.md) · [Review](docs/reviews/2026-12-20-feat-data-model.md#final-review-of-hosted-expiry-and-cursor-bounds-on-20-december-2026)

**Data model rollback.** Keep the database and issued addresses intact. Roll back only to a build compatible with the applied migration history. If restoration is necessary, stop writes and reconcile all changes since the backup before reopening. [Recovery instructions](README.md#data-storage)

**Validation.** A clean local Docker build passed all four foundation criteria on Node `24.24.0` and pnpm `10.32.1`. The local build and 41 regression tests passed, including Docker and Edge checks for routing, keyboard navigation, volume retention, and clean shutdown. The export checks confirmed that the browser build excludes a synthetic private setting. The test worker skipped fixtures that write to Git. The coordinator then ran all 20 workflow and runtime tests, including those fixtures, and all passed. Hosted image startup was checked locally. Hosted integration remains pending. [Verification steps](docs/specs/0001-stack-and-architecture/verify.md) · [Independent review](docs/reviews/2026-12-17-feat-workflow-automation-923ed077-2.md)

**Rollback.** You can stop the demo with `docker compose stop app` from the same Compose project and keep its named volume. To roll back the source, use the prior revision `923ed07`, which predates the application scaffold. This milestone has no database migration to reverse.

**Coding standards and tooling validation.** Local gates passed on Windows with Node `24.24.0` and pnpm `10.32.1`, including lint, formatting, strict type checks, the workspace build, and configuration, export and Docker packaged tests. Clean workspaces used frozen offline installs and the checkout drive’s pnpm store to pass type checks and build the web and API outputs from scratch, with Windows TEMP on a different drive. Chromium reached `/health` by keyboard from the homepage. GitHub Actions, hosted service checks and the live Windows worker startup probe remain unverified. [Verification steps](docs/specs/coding-standards-and-tooling/verify.md) · [Independent review](docs/reviews/2026-12-18-feat-workflow-automation-11b1a7c6-2.md)

**Coding standards and tooling rollback.** You can use a clean checkout of `11b1a7c` and reinstall its locked dependencies with `pnpm install --frozen-lockfile`. To restart the prior demo, you can run `docker compose up --build` from that checkout with the existing Compose project name so it reuses the named volume. You can verify the rollback by opening the homepage and checking that `/health` returns HTTP 200 with `{"status":"ok"}`. This milestone has no database migration to reverse.

### Added

- Storage contracts preserve editable code identities, destination history, plan rights and daily UTC scan totals across restarts. SQLite supports the local demo and PostgreSQL supports the hosted storage adapter. [Data model scope](docs/scope/foundation.md#data-model)

- `pnpm dev` builds the workspace and serves the exported homepage and `/health` together at `127.0.0.1:3000` by default. You can restart it to pick up edits. [Coding standards and tooling scope](docs/scope/foundation.md#coding-standards-and-tooling)
- `pnpm run build:web` exports the site to `apps/web/out`, and `pnpm run build:api` compiles both the demo and hosted entry points. Each command builds the shared package it needs.
- `pnpm lint`, `pnpm format:check` and `pnpm typecheck` run ESLint, Prettier and strict TypeScript checks from the root. `pnpm format` applies Prettier formatting. The type check prepares shared declarations and Next.js route types on a fresh install.
- Run the foundation locally without cloud credentials using `docker compose up --build`. One NestJS process serves the exported Next.js homepage, its assets, and `/health` at `127.0.0.1:3000` by default. Compose retains `/app/data` in a named volume between container recreations. [Stack and architecture](docs/specs/0001-stack-and-architecture.md)
- Missing pages, including URLs ending in `.html`, return the exported recovery page with HTTP 404. Missing assets return a plain 404, unknown API routes return JSON `NOT_FOUND`, and unknown short links return 404 with `Cache-Control: no-store`.
- Each image validates its startup settings and reports invalid settings by name. The default hosted image excludes the demo entry point, rejects demo mode, and requires hosted configuration before listening. Billing is disabled.

### Changed

- Lifecycle CI reads the exact Node version from `.node-version` and installs Playwright Chromium and its system dependencies after the frozen pnpm install. Browser checks run on pushes and pull requests.
- The root, web, API and shared package guides document workspace commands, build outputs and package boundaries.
**Editable draft and demo entry.** The feature carries one eligible address through explicit `/login/` or `/signup/` demo entry and a one-time, session-checked return, with strict versioned draft records, marker rechecks on focus/pageshow, draft discard cleanup, and hosted hiding of the entry routes. Review verdict: Approve. [Spec 0007](docs/specs/0007-editable-draft-demo-entry.md) [Review](docs/reviews/2026-12-25-main-3.md)# Changelog
