# SwitchQR

The foundation serves an exported Next.js homepage and a NestJS health check on one port. [The scope](docs/scope/index.md) tracks delivery of the QR generator and saved links.

## Local package

With Docker and Compose installed, run `docker compose up --build` from the repository root. Open http://localhost:3000 for the homepage or http://localhost:3000/health for readiness. Compose uses the demo image and binds the published port to loopback. It keeps the app data directory in a named volume.

For a local build outside Docker, use Node `24.24.0` and pnpm `10.32.1` as pinned in the repository. Run `pnpm install --frozen-lockfile` and `pnpm test`. These PowerShell commands build the web export in `apps/web/out` and start NestJS against it.

```powershell
$env:NEXT_TELEMETRY_DISABLED = '1'
pnpm build
$env:PUBLIC_DIR = 'apps/web/out'
node apps/api/dist/demo/main.demo.js
```

## Configuration

| Setting | Behavior |
| --- | --- |
| `PORT` | Server listener, defaults to 3000. |
| `PUBLIC_ORIGIN` | Stable redirect origin. Demo defaults to `http://localhost:3000`. Hosted requires HTTPS. |
| `DEMO_BIND_ADDRESS` and `DEMO_PUBLISHED_PORT` | Local Compose host binding. Defaults to `127.0.0.1:3000`. If testing from another device, set the bind address and public origin to values reachable from that device. |
| `PUBLIC_DIR` | Export folder. The image sets it to `/app/public`. |
| `APP_MODE` | Optional assertion that must match the selected entry point, `demo` or `hosted`. |
| `SUPABASE_URL`, `DATABASE_URL`, `SUPABASE_STORAGE_BUCKET` | Required by the hosted entry point before it listens. Hosted adapters and live integration checks have their own scope entries. |
| `BILLING_ENABLED` | Defaults to false. The foundation rejects other values. |

See the [foundation verification steps](docs/specs/0001-stack-and-architecture/verify.md) for commands and current evidence.
