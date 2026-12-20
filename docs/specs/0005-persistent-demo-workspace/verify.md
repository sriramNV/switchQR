# Persistent demo workspace verification

## Run on 2026-12-20

Local Windows, Node 24.24.0, Docker Engine 29.9.2, installed Edge through Playwright. Branch `feat/persistent-demo-workspace`, base revision `5a97f06`, with uncommitted feature changes. Demo image manifest `sha256:6c57f4d8801eab444bb350c68a576bf032dbfa924e72a8f1879b62c8876cbcb2`.

## Packaged observations

Built and started with `docker compose -p switchqr-verify-20261220 up --build -d --wait app`, using port 4318 and matching `PUBLIC_ORIGIN`. Recreated with `docker compose -p switchqr-verify-20261220 up -d --no-build --force-recreate --wait app`.

- [x] AC-1: Fresh personal session returned Free and zero codes. PATCH saved `Verify Owner`. Container ID changed on recreation. Reentry returned the saved name and an empty list.
- [x] AC-2: Sample returned a paused code. Repeated entry preserved code IDs. Personal remained empty. Edge displayed synthetic scan labels.
- [x] AC-3: Invalid PATCH returned 400 and preserved the name. Workspace without a cookie returned 401. Edge showed validation and save feedback.
- [x] AC-4: `/health` returned 200 and `{"status":"ok"}`. Read only SQLite queries hashed all table rows before and after five health requests and matched. Unknown API returned JSON 404, unknown page returned the exported 404, and unknown redirect returned 404 with `no-store`.
- [x] AC-5: Edge keyboard entry and personal and sample views worked at 360, 768 and 1440 px with no horizontal overflow or page errors. `docker build --target hosted` succeeded. A container filesystem check found no demo server or data directory. Running the hosted image with `APP_MODE=demo` rejected startup with `Invalid configuration: APP_MODE`.

The first HTTP run hit `ECONNRESET` immediately after recreation. A new connection confirmed the saved state. The follow up HTTP run used `Connection: close` and passed. Hosted service integration remains pending without configured services. The isolated Compose project, volume and image tags were removed after verification.

The direct host `pnpm run build` attempt stalled on package manager resolution and was stopped. The Docker build used cached successful build layers. Browser checks used installed Edge because the Playwright Chromium executable was missing.
