# SwitchQR

SwitchQR lets you create a Static website QR code in your browser without an account. The local demo serves the exported Next.js site and NestJS API on one port. [The scope](docs/scope/index.md) tracks saved links and other planned features.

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

## Static website QR

1. Open the [local homepage](http://localhost:3000/) and leave **Static** selected. Enter the full website address, including `https://` or `http://`.
2. Check **Destination** under the preview. The default PNG is 1024 × 1024 px. You can also choose 512 or 2048 px per side, or select **SVG** for a scalable image. Select **Download QR** to save `switchqr.png` or `switchqr.svg`.
3. Keep the white border intact. Scan the downloaded file and a sample at the intended print size. Check that the correct page opens. If the address changes, you need a new code and a new print.

The browser removes surrounding whitespace and keeps the rest of the address, including Unicode, query parameters and fragments. Anyone who scans the code can read the full address. Leave out private links and access tokens.

SwitchQR checks the format in browser memory. It never sends the address to the server or visits the destination. Once the page loads, you can generate and download codes offline. Reloading clears the field.

**Editable** shows an illustrative preview and disables download. Switching back to **Static** restores the preview for a valid address. Opening the demo workspace does not transfer the address.

To inspect an enlarged code with the keyboard, select **Enlarge preview**, then press Tab to focus the preview content. Use the arrow keys or Page Down to scroll when the image exceeds the window height. Press Escape to close the preview and return to the trigger.

### Troubleshooting and verification

For an invalid address, check the prefix and hostname. Remove any embedded credentials, spaces or backslashes. If the address is too long to encode, shorten it.

If the preview fails, select **Try again**. If the download fails, select **Download QR** again. Both actions keep your input. Changing the address, mode, format or size cancels a pending download.

To check the browser workflow locally, run `pnpm run test:export` from the repository root with Playwright Chromium installed. The [Static QR checks](tests/static-qr/static-qr.test.mjs) serve the web export without an API or database and decode downloaded files independently. See the [verification record](docs/specs/0006-static-website-qr/verify.md) for results. The optional `GET /api/demo/session` request controls demo links only. A 404 for that request on a static file server leaves the generator usable.

### Rollback

The release owner can restore the previous compatible web build with all its matching assets. For Compose, use the [demo rollback instructions](#demo-workspace). Confirm that the earlier homepage shows a placeholder with download disabled and that a previously downloaded Static code still scans to its original address. This feature adds no API endpoint, configuration setting or database migration.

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

With the local app running, open `/` for the [Static website QR generator](#static-website-qr) or `/design-system/` for the shared control gallery.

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
