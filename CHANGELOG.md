# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

**Validation.** A clean local Docker build passed all four foundation criteria on Node `24.24.0` and pnpm `10.32.1`. The local build and 41 regression tests passed, including Docker and Edge checks for routing, keyboard navigation, volume retention, and clean shutdown. The export checks confirmed that the browser build excludes a synthetic private setting. The test worker skipped fixtures that write to Git. The coordinator then ran all 20 workflow and runtime tests, including those fixtures, and all passed. Hosted image startup was checked locally. Hosted integration remains pending. [Verification steps](docs/specs/0001-stack-and-architecture/verify.md) · [Independent review](docs/reviews/2026-12-17-feat-workflow-automation-923ed077-2.md)

**Rollback.** You can stop the demo with `docker compose stop app` from the same Compose project and keep its named volume. To roll back the source, use the prior revision `923ed07`, which predates the application scaffold. This milestone has no database migration to reverse.

### Added

- Run the foundation locally without cloud credentials using `docker compose up --build`. One NestJS process serves the exported Next.js homepage, its assets, and `/health` at `127.0.0.1:3000` by default. Compose retains `/app/data` in a named volume between container recreations. [Stack and architecture](docs/specs/0001-stack-and-architecture.md)
- Missing pages, including URLs ending in `.html`, return the exported recovery page with HTTP 404. Missing assets return a plain 404, unknown API routes return JSON `NOT_FOUND`, and unknown short links return 404 with `Cache-Control: no-store`.
- Each image validates its startup settings and reports invalid settings by name. The default hosted image excludes the demo entry point, rejects demo mode, and requires hosted configuration before listening. Billing is disabled.

### Changed

- The Windows workflow checks that its restricted sandbox can start before launching or resuming a milestone. It retries a transient startup failure once and records a blocker if the check still fails.
- Both workflow check sequences require `pnpm run test:export` to verify the browser export boundary.

### Fixed

- Batch runs resume the remaining milestones after a failed startup check, including from checkpoints created before the batch limit was saved.
