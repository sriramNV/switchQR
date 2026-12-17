# Verify stack and architecture

These checks cover [spec 0001](../0001-stack-and-architecture.md).

## AC-1 · Frozen install and one server

- [x] With Node `24.24.0` and pnpm `10.32.1`, run `pnpm install --frozen-lockfile`, `pnpm test` and `pnpm build` using the workspace lockfile.
- [x] From a clean copy with no cloud settings, run `docker compose up --build -d`. Run `docker compose ps` and `docker compose top app`. Expect one running service, one Node process and published address `127.0.0.1:3000`.
- [x] Run `docker compose exec -T app node -p process.version` and `docker compose exec -T app node -p process.getuid()`. Expect `v24.24.0` and a nonzero user ID.

## AC-2 · Requests on the same port

- [x] Open `http://127.0.0.1:3000/`. Expect the SwitchQR homepage and HTTP 200. Fetch a stylesheet referenced in the HTML. Expect HTTP 200, CSS and immutable caching for files under `/_next/static/`. Expect the homepage to require revalidation.
- [x] Request `/health` twice. Expect HTTP 200 with `{"status":"ok"}` both times.
- [x] Request `/missing-page` and `/missing-page/?tab=1`. Expect HTTP 404 and the exported **Page not found** heading.
- [x] Request `/_next/static`, `/_next/static/`, `/_next/static/missing.css` and `/missing.css`. Expect HTTP 404 without the exported page. Request `/api` and `/api/missing` and expect HTTP 404 with JSON code `NOT_FOUND`. Send GET and HEAD to `/r` and `/r/missing` and expect HTTP 404 and `Cache-Control: no-store`.
- [x] At 360, 768 and 1440 px in light and dark modes, check for overflow and verify that the wordmark, service health link and homepage recovery link show a visible focus indicator in keyboard navigation.

## AC-3 · Browser export boundary

- [x] List package dependencies with `pnpm --filter @switchqr/web list --depth Infinity` and `pnpm --filter @switchqr/shared list --depth Infinity`. Neither graph should contain `@switchqr/api`. Review the web and shared imports for relative paths into the API.
- [x] Set `DATABASE_URL` to the synthetic value `private-build-sentinel-item-0001` and build. In PowerShell you can use `$env:DATABASE_URL = 'private-build-sentinel-item-0001'` before `pnpm build`. Run `rg -a -l --fixed-strings private-build-sentinel-item-0001 apps/web/out`. Expect no matches and exit status 1. Restore the shell environment after the check.

## AC-4 · Startup validation and retained storage

- [x] Run `pnpm test`. Expect the demo defaults, origin normalization, invalid settings and hosted mode checks to pass.
- [x] Run `docker compose run --no-deps -e PORT=private-port-sentinel app` and `docker compose run --no-deps -e PUBLIC_ORIGIN=private-origin-sentinel app`. Each command should exit 1 before listening, naming the relevant setting without printing the supplied value.
- [x] In a disposable Compose project, run `docker compose exec -T app node -e "require('node:fs').writeFileSync('/app/data/foundation-marker','retained',{flag:'wx'})"`. Recreate the service in the same project with `docker compose up -d --force-recreate --wait app`. Run `docker compose exec -T app node -e "console.log(require('node:fs').readFileSync('/app/data/foundation-marker','utf8'))"`. Expect `retained`. Repeat the health request on the recreated container.

## Evidence from development

The scaffold was checked locally from a working tree based on `923ed07`, using Windows PowerShell, Node `24.24.0`, pnpm `10.32.1`, and Docker Compose `5.6.1` with a Linux engine.

* **AC-1**. The frozen install, three configuration tests and workspace build passed. A Compose build from clean source inputs started one application container with one Node process and a nonzero user ID on `127.0.0.1:3000`.
* **AC-2**. The homepage and seven referenced assets returned HTTP 200. The stylesheet was served as CSS and the hashed assets had immutable caching. Both health requests returned the expected JSON. Missing pages, assets, API routes and redirect routes returned the expected 404 responses. Edge verified visible keyboard focus and no horizontal overflow at all three widths in light and dark modes.
* **AC-3**. The web build consumed the shared public export. Neither dependency graph nor the web and shared imports included the API. The synthetic database value was absent from the export.
* **AC-4**. Both invalid settings caused startup to exit with status 1 and named only the failing setting. The package used the default local origin. A marker in `/app/data` survived recreation, and the HTTP checks passed again afterward.

The default hosted image also built locally. Its artifact excluded the demo entry point and data directory. It rejected missing hosted settings and `APP_MODE=demo`. Hosted integration checks remain pending.

The mounted asset handler needed a path string with an explicit exclusion from the HTML fallback. pnpm now prepares the API runtime dependencies offline from the frozen workspace lockfile. pnpm skipped build scripts for NestJS and Sharp during installation. The static export and runtime checks passed with those scripts skipped.
