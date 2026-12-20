# SwitchQR

The foundation serves an exported Next.js homepage and a NestJS health check on one port. [The scope](docs/scope/index.md) tracks delivery of the QR generator and saved links.

## Local package

With Docker and Compose installed, run `docker compose up --build` from the repository root. Open http://localhost:3000 for the homepage or http://localhost:3000/health for readiness. Compose uses the demo image and binds the published port to loopback. It keeps the app data directory in a named volume.

For a local build outside Docker, use Node `24.24.0` and pnpm `10.32.1` as pinned in the repository. Run `pnpm install --frozen-lockfile` and `pnpm test`. These PowerShell commands build the web export in `apps/web/out` and start NestJS against it.

```powershell
$env:NEXT_TELEMETRY_DISABLED = '1'
pnpm build
$env:PUBLIC_DIR = 'apps/web/out'
$env:DEMO_DATABASE_FILE = '.switchqr/demo.sqlite'
node apps/api/dist/demo/main.demo.js
```

## Configuration

| Setting | Behavior |
| --- | --- |
| `PORT` | Server listener, defaults to 3000. |
| `PUBLIC_ORIGIN` | Stable redirect origin. Demo defaults to `http://localhost:3000`. Hosted requires HTTPS. |
| `DEMO_BIND_ADDRESS` and `DEMO_PUBLISHED_PORT` | Local Compose host binding. Defaults to `127.0.0.1:3000`. If testing from another device, set the bind address and public origin to values reachable from that device. |
| `PUBLIC_DIR` | Export folder. The image sets it to `/app/public`. |
| `DEMO_DATABASE_FILE` | Demo SQLite file. The image uses `/app/data/switchqr.sqlite`; `pnpm dev` uses `.switchqr/demo.sqlite`. |
| `APP_MODE` | Optional assertion that must match the selected entry point, `demo` or `hosted`. |
| `SUPABASE_URL`, `DATABASE_URL`, `SUPABASE_STORAGE_BUCKET` | Required by the hosted entry point before it listens. Hosted adapters and live integration checks have their own scope entries. |
| `BILLING_ENABLED` | Defaults to false. The foundation rejects other values. |

See the [foundation verification steps](docs/specs/0001-stack-and-architecture/verify.md) for commands and current evidence.

## Design system

With the local app running, open `/` for the generator layout or `/design-system/` for the shared control gallery. The homepage shows a placeholder and disables download until QR encoding is available. Static input stays in the browser.

Use `pnpm run test:export` to check the static export and design system in Playwright Chromium. The browser checks build the web export first. See the [verification record](docs/specs/0004-design-system/verify.md) for coverage and pending checks. The [review](docs/reviews/2026-12-20-feat-design-system.md) records the owner's decision to defer a focus wrapping issue when a dialog contains an unselected radio group.

## Demo workspace

Open http://localhost:3000/demo/ to enter the demo. No account or password is needed. Choose the personal workspace for an empty Free workspace, or the sample workspace to inspect three example codes with synthetic scan history and one paused code. The sample workspace is seeded once and keeps its records on later entries. A saved display name survives container recreation that keeps the data volume. Demo sessions are in memory, so a restart asks you to enter again; the stored profile and codes remain.

The demo cookie is HttpOnly and SameSite=Strict, and profile changes require the configured origin. Anyone with access to the local server can enter either workspace. The hosted target does not register the demo routes.

To check persistence, enter the personal workspace, save a display name, and restart the Compose app with `docker compose up -d --force-recreate app`. Enter again and confirm the saved name. Switch to the sample workspace to check its paused code and synthetic scan labels. Restarting clears sessions, so you must enter again.

To roll back, stop the app with `docker compose stop app` and run a compatible previous image with the same Compose project and data volume. Keep the volume and public origin intact. Back up the SQLite database before changing versions. If you restore a backup, stop writes and reconcile changes made since the backup before reopening. Do not use `docker compose down --volumes` if you need the stored workspace.

Run `pnpm test` for the workspace regression checks and `pnpm run test:export` for the export checks. The export probes use isolated in-memory databases. The [test results](docs/specs/0005-persistent-demo-workspace/test-results.md) and [verification record](docs/specs/0005-persistent-demo-workspace/verify.md) distinguish local checks from packaged observations. The local export and packaged gates passed. Hosted service integration remains pending.

## Data storage

The demo stores SQLite data at `/app/data/switchqr.sqlite` in the Compose volume. Static codes stay on the device. The storage layer preserves issued addresses, change history, editing choices and daily UTC totals. The workspace and browser journeys are separate features.

From the repository root, run `pnpm run db:migrate:demo` to apply local migrations. Pass a local file path as an additional argument to use a different database. Run `pnpm run test` for the SQLite and domain checks. Run `pnpm run test:postgres` for the PostgreSQL checks using disposable Docker containers.

Hosted migrations require an explicitly configured private `DATABASE_URL` with migration privileges. Run `pnpm run db:migrate:hosted` as a separate release step. Hosted startup does not apply migrations. Grant the `switchqr_runtime` group to the application login separately and keep migration credentials out of the application. Configured Supabase verification remains pending.

Before upgrading populated storage, take a consistent backup and restore it into an isolated copy. Compare code addresses, owners, designs, restrictions, selections and daily totals. Preserve the public origin and logo objects. If a migration fails, check the recorded version and checksum before retrying. Roll back to a compatible build while retaining the database. If a restore is necessary, stop writes and reconcile every issuance and change since the backup before reopening. Keep issuance blocked while any slug is unaccounted for. [Storage decision and recovery](docs/specs/0003-data-model.md#migration-and-recovery)
