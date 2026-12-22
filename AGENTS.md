# SwitchQR

## Manual workflow
Read [the project policy](docs/lifecycle.md) and [the engineering guide](workflow-guide.md) before lifecycle work. The owner initiates each phase. Work only on the requested phase, report its evidence and stop. Never start another phase or backlog item automatically.

Within the requested phase, apply the defaults in the policy instead of repeating skill questionnaires. Ask only about material exceptions or actions that lack authorization. Respect explicit limits such as a request for review only.

## Stack
The [architecture decision](docs/specs/0001-stack-and-architecture.md#proposed-stack) defines the stack. The scaffold pins Node.js `24.24.0`, pnpm `10.32.1` and strict TypeScript `5.9.3`. Next.js `16.2.6` App Router and React `19.2.6` build the static site. NestJS `11.1.16` with Express `5.2.1` and `@nestjs/serve-static` `5.0.4` serves it from one Node process. Docker and Compose package the demo. Playwright `1.58.2` drives browser checks.

The [brief](docs/SwitchQR-build-brief.md) §6 defines the intended stack. The API now uses Node SQLite, Drizzle ORM `0.45.4` and postgres `3.4.11` for storage. The web app uses `qr-code-styling` `1.9.2` for Static codes. Supabase integration, Render, Tailwind CSS, shadcn/ui, Recharts, Vitest and the Razorpay adapter remain planned. Confirm installed versions against workspace manifests.

## Build approach
Skateboard (prove the smallest usable website QR journey first, then expand it).

## Specs
Start with the [scope](docs/scope/index.md) and the feature’s acceptance criteria. Record design decisions under `docs/specs/NNNN-title.md`. Link the scope item, decision, change, tests and release evidence so a reviewer can trace each outcome.

## Rules
* Group code and tests by feature. In Clean Architecture, dependencies point inward. Plain `domain` entities own business rules and import no external code.
* Keep `application` use cases thin. They call domain logic and define interfaces for storage and services. Keep frameworks, database clients and network calls outside both inner layers.
* `infrastructure` implements those interfaces. `presentation` owns views and controllers. Exchange plain data at boundaries and keep entities private.
* Use strict TypeScript, `unknown` with narrowing instead of unchecked `any`, and exhaustive state handling. Prefer named exports except where the framework requires defaults. Use PascalCase for types and components, camelCase for functions and variables.
* Document public contracts, ownership, errors and compatibility. Validate inputs at boundaries and settings at startup. Map failures to stable error codes and useful messages. Keep secrets, personal data and full URLs out of diagnostics.
* Generate Static codes in device memory only. The server enforces ownership and plan rights for Editable codes. Preserve issued URLs, separate edit rights from forwarding and never reuse a slug. Active links use `302` and `Cache-Control: no-store` even if counting fails.
* Use English and target WCAG 2.2 AA. Check keyboard use, labels, contrast, focus, reduced motion and layouts at 360, 768 and 1440 px.
* Follow [design.md](design.md) for UI direction. Token values live in `apps/web/app/styles.css`.

## Development lifecycle
The project uses GA for every feature. A failed or skipped check stays visible until resolved. These practices draw on the [ISO 12207 overview](https://www.iso.org/standard/90219.html), [NIST SSDF 1.1](https://csrc.nist.gov/pubs/sp/800/218/final) and [OWASP SAMM](https://devguide.owasp.org/en/11-security-gap-analysis/01-guides/01-samm/).

1. Define the user outcome, failure cases and test evidence. Before changing data or external contracts, record affected owners, privacy risks, compatibility, migration and recovery. Resolve open design choices with `/architect`.
2. Build a focused change with `/develop`. Review dependency sources, licenses and updates, pin the runtime and package manager, and keep one lockfile. Use versioned migrations. Exclude secrets, local data and generated output from commits.
3. Run `/check verify` against the working app and `/test` against the criteria. Record commands, revision, environment, results and reasons for skipped checks. Keep local, simulated and hosted evidence separate.
4. Request a fresh `/check review`. Resolve findings and repeat affected checks. Use `/document` to update behavior, API contracts, release notes and operating instructions. Record any remaining risks and their owners.
5. For release, identify the reviewed revision, image digest and migration version. Check backups, recovery and rollback before rollout. After an authorized release, verify the original QR and roll back on regression. Keep the prototype local. Domain purchase, external accounts, public deployment and payments are outside its scope.
6. Monitor redirect availability, latency, storage and count failures separately. Assign incident ownership, restore service, document causes and add regression tests. Review dependencies and domain renewal regularly. Plan continuity for printed links before retiring a service.

## Tooling
Run the root tooling scripts in `package.json`.
* Before each commit, run ESLint, Prettier and strict type checks. CI runs on pushes and pull requests using a clean install with a frozen lockfile. Require the same checks, tests, build and critical packaged tests before merge.
* Unit test domain and application logic without external services. Exercise adapters with real test storage. Cover account isolation, duplicate creation, quotas and failure handling in integration tests. Run browser tests for user journeys.
* In the packaged app, decode one original file once. Open it signed out at A, edit to B, restart with retained data and reopen the same URL. Assert B and exactly two additional scans. Check that HEAD, previews and downloads add none.
* Expire Pro with five active codes. Verify all five forward, only the selected three allow edits after restart, and read only codes resume only at the saved destination unless restricted.
* Follow [the handover checks](docs/scope/delivery.md) and brief §9. Hosted builds reject demo access. Keep live billing off. Leave hosted checks pending until verified in a configured test environment.

## Commands
The pnpm workspace uses one root lockfile and shares strict TypeScript settings through [`tsconfig.base.json`](tsconfig.base.json). Run commands from the repository root. The recursive build compiles `@switchqr/shared` before its consumers and refreshes their injected copies after the shared build.

Use the pinned Node.js and pnpm versions with `pnpm install --frozen-lockfile`. The scaffold tests use Node's built in test runner. [CI](.github/workflows/lifecycle.yml) runs the workspace checks after a frozen install and Playwright Chromium setup.

Run `pnpm run build` to build the workspace, `pnpm test` for configuration, storage and demo checks, `pnpm run test:export` for export boundaries, design system and Static QR browser checks, and `pnpm run test:packaged` for Docker and browser checks.

`pnpm dev` builds the workspace and serves the local demo on `127.0.0.1:3000` by default. Run `pnpm run build:web` for the static export and `pnpm run build:api` to compile both API targets. Run `pnpm lint`, `pnpm format:check` and `pnpm typecheck` before committing. Use `pnpm format` to apply Prettier.

From the repository root, `docker compose up --build` starts the demo on `127.0.0.1:3000`. See the [local package instructions](README.md#local-package) and [foundation verification steps](docs/specs/0001-stack-and-architecture/verify.md).

## Git
- integration: on
- branch prefix: feat/
- commit: per-milestone

Use Conventional Commits on short lived feature branches. Get approval for the initial commit and each pull request. Include the scope item, test evidence, risks and rollback in each review.

The owner gives standing approval to merge all completed feature work into `main` and push to `origin/main` once `/document` has run, and to merge and push all eligible changes during every `/sync`. Include the documentation, evidence and sync changes. Follow the [merge checks](docs/lifecycle.md#merge-and-push). Other pushes still require approval.

## Agent skills
Revisit the NestJS, Drizzle and pnpm skills after confirming versions in the scaffold.
MCP servers: Supabase (recommended for read only beta testing), Razorpay (recommended for the later billing phase). Neither is connected.

Declined: Agent Skill and MCP discovery for qr-code-styling, jsdom and jsQR.

## Context files
<!-- Nested AGENTS.md files are listed here as they are created -->
- [Web](apps/web/AGENTS.md) covers the static export.
- [API](apps/api/AGENTS.md) covers server entry points, configuration and routing.
- [Shared contracts](packages/shared/AGENTS.md) covers the public package boundary.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
