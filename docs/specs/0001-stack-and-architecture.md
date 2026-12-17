# 0001. Stack and architecture

**Date**: 2026-12-16
**Status**: Accepted

## Summary

One application process serves the website, account API and printed QR links on one web address. The local package starts without cloud credentials. The hosted package uses the same application rules with hosted identity and storage, and the build excludes demo access.

## Context

[Foundation item 1](../scope/foundation.md#stack-and-architecture) needs a clean local build that serves a homepage and health check on one port. The [build brief](../SwitchQR-build-brief.md) defines the product and stack. Sections 6 and 8 leave the packaging and configuration details to this decision. The workspace has lifecycle tooling and will get its first application manifests in this item.

The demo should run on a developer machine without a cloud account. Later, a beta operator must be able to rebuild the image while keeping saved codes and their public addresses valid. A browser simply needs one origin for pages and API calls, and a signed out scanner must be able to open a printed link directly.

## Requirements

* **AC-1**. From a clean checkout with Docker and Compose, `docker compose up --build` builds from the pinned runtime, pinned package manager and one frozen workspace lockfile. With no cloud keys, it starts one application container with one Node server process and publishes `127.0.0.1:3000` by default.
* **AC-2**. On that port, `GET /` returns the exported homepage and its referenced assets load. `GET /health` returns `200` and JSON `{ "status": "ok" }` without accessing application records. An unknown page returns the exported 404 with status `404`, an absent asset returns `404`, and an unmatched `/api/*` request returns JSON with status `404` and code `NOT_FOUND`. Requests under `/r` stay with NestJS and return `404` until a corresponding redirect exists.
* **AC-3**. The web build can consume the shared contracts through the package's public exports. A synthetic private value injected as `DATABASE_URL` during a local web build is absent from exported HTML and browser assets. The web and shared dependency graphs have no path into API code or server adapters.
* **AC-4**. The demo server refuses an invalid port or origin at startup without printing the supplied value. Its defaults give the demo a stable `PUBLIC_ORIGIN` of `http://localhost:3000` and a named volume mounted at `/app/data`. Compose recreation retains a test marker in that volume. Item 5 supplies the saved profile restart test.

## Options considered

| Option | Benefit | Tradeoff |
|---|---|---|
| 1. Export Next.js and serve it from NestJS. Use one pnpm workspace and image recipe with explicit demo and hosted targets, SQLite locally and Supabase for the beta. | The demo has no cloud dependency and the deployed application has one public listener. | Two persistence engines require the same repository behavior checks. Static export limits pages to build time rendering and browser data loading. |
| 2. Run Next.js and NestJS separately behind one router. Use PostgreSQL locally and through Supabase in the beta. | Request time rendering is available and the two environments use the same database engine. | The demo needs more processes and database setup. Routing and packaging become more involved before the first usable QR journey. |

## Decision

Choose option 1. Build a modular monolith (one application organized by feature) with NestJS as its only runtime server. Compose explicitly selects the `demo` target. The final and default `hosted` target uses a separate entry point and dependency set. A runtime flag cannot turn one target into the other.

## Rationale

The printed URL depends on one stable routing contract. Giving NestJS responsibility for that route and the static export keeps the local package close to the beta's request path. Separate build targets make demo access a build boundary. SQLite keeps the local package self contained. Shared use cases and repository behavior tests address the cost of supporting two database engines.

## Proposed stack

| Layer | Choice | Reason |
|---|---|---|
| Runtime and workspace | Node 24, strict TypeScript and pnpm workspaces | Use a single Node line for the runner and the app, with one lockfile and explicit dependencies. |
| Website | Next.js App Router, React, Tailwind CSS and shadcn/ui | Export public pages at build time and share the controls with the browser driven dashboard. |
| QR and charts | `qr-code-styling` and Recharts | Render and export QR images on the device, and show daily counts in the browser when analytics lands. |
| Server | NestJS, Express and `@nestjs/serve-static` | Keep route ownership and static file serving in one service. |
| Data | SQLite in a Compose volume and Drizzle with Supabase PostgreSQL for hosted data | Support a demo with no cloud account and retain hosted records through a container replacement. |
| Identity and files | Fictional identities in the demo build, Supabase Auth and Storage in the hosted build | Reuse the hosted provider and keep the application responsible for authorizing account operations. |
| Plans | Local simulator and a Razorpay adapter boundary | Exercise entitlement changes locally while live checkout stays disabled. |
| Packaging | One multi stage Dockerfile, Compose for the demo, one Render Docker web service for beta preparation | Exercise the release layout locally with one listener and few moving parts. |
| Checks and operations | Vitest, Playwright, packaged HTTP checks and structured server logs | Check use cases in isolation, exercise browser journeys and identify redirect, storage and count failures separately. |

### Package boundaries

* `apps/web` exports to `apps/web/out` with `output: 'export'` and `trailingSlash: true`. It loads the QR renderer on the client and calls `/api` with relative URLs. Dashboard editor and analytics pages use static entry points. A client component inside Suspense reads and validates `id` and fetches the signed in user's record. The dashboard export contains only the page shell. Runtime API handlers and callbacks belong to NestJS.
* `packages/shared` exports plain request and response types, validation schemas and plan definitions. It has no dependency on either application and reads no runtime environment. `apps/web` and `apps/api` depend on the shared public exports. Browser validation explains input errors. NestJS validates every request and makes entitlement decisions.
* `apps/api` groups domains, use cases and adapters by feature. Domain code imports no frameworks or external clients. Application use cases depend on domain logic and define the ports (interfaces for identity, storage and other services). Infrastructure implements the ports. Presentation maps HTTP to plain inputs and outputs. Only the entry point for each target selects its adapters. Derive the owner from the authenticated identity for every private operation.

### Request routing

| Request | Owner and outcome |
|---|---|
| `GET /health` | NestJS gives the constant JSON readiness response after configuration validation and startup. The endpoint stays independent of database availability and recorded scans. |
| `/api` and its descendants | NestJS controllers and JSON error responses own this space, including unknown routes. |
| `/r` and its descendants | NestJS owns the redirect namespace. When item 9 adds resolution, active GET and HEAD return `302` and `Cache-Control: no-store` from the saved destination. Only an eligible GET attempts a count. A count failure still forwards. |
| `/qr-code-generator` | NestJS owns the homepage alias when that public route ships. |
| Pages and assets | Serve export files from `/app/public`. Match declared pages in both slash forms with the query string intact. Serve the real exported 404 for unknown pages and return a direct 404 for missing assets. Use immutable caching for hashed assets and revalidation for HTML. |

Reserve the API, redirect and health routes before static lookup. The packaged server has no generic fallback to the homepage. A frontend dev server may proxy reserved routes locally. Packaged checks exercise the one port layout.

### Build and runtime configuration

| Setting or artifact | Source and owner |
|---|---|
| Node and pnpm | Item 1 picks compatible stable package versions against Node 24, records exact Node and pnpm versions in workspace pins, matches the Node version in Docker, and commits one `pnpm-lock.yaml`. The image installs with `--frozen-lockfile`. |
| Runtime image | Shared code builds before its consumers. Copy the export to `/app/public`, compiled NestJS, production dependencies and required shared artifacts into the selected target. Start the compiled Node entry point directly as a nonroot user and bind inside the container to `0.0.0.0:$PORT`. The demo target prepares `/app/data` for writes by that user on a fresh volume. |
| Demo network and storage | `PORT` defaults to `3000` in the container. Compose publishes port `3000` to loopback. NestJS validates `PUBLIC_ORIGIN` as an absolute HTTP or HTTPS origin without credentials, path other than `/`, query or fragment. The demo defaults to `http://localhost:3000`. A device test can set a reachable development origin and explicitly change the binding. The Compose named volume `demo-data` mounts at `/app/data` and owns the demo database at `/app/data/switchqr.sqlite`. |
| Permanent link | NestJS builds the URL from the configured `PUBLIC_ORIGIN` and the stored immutable slug under `/r/`. Request headers and browser location do not decide the printed address. Hosted origin requires HTTPS. Keep the same origin and slug records across redeploys. |
| Hosted browser settings | Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the hosted provider go into the static browser build. Changing either requires a new export. Demo controls belong only to the demo export. |
| Hosted server settings | `PORT`, `PUBLIC_ORIGIN`, `SUPABASE_URL`, `DATABASE_URL`, `SUPABASE_STORAGE_BUCKET` and any privileged storage credential belong to the server environment. Validate required settings before listening, including a PostgreSQL connection URL. If supplied, `APP_MODE` must match the image target. The hosted entry point rejects `APP_MODE=demo` and omits SQLite, demo fixtures and the demo identity adapter. `BILLING_ENABLED` defaults to off. The server excludes secrets, personal data and full URLs from diagnostics. |

Item 3 owns the schema and migration design. Introduce versioned SQLite migrations when local persistence first needs tables. Keep one hosted SQL migration history under `supabase/migrations/`, generated from the Drizzle schema and applied explicitly before a release that needs it. Before a hosted migration, check the backup and restore path. Roll back to the last compatible image and preserve the original redirect origin. Item 24 owns the hosted build and recovery checks.

## Build plan

Use Skateboard. First make the packaged homepage reachable on a clean machine, then prove the boundaries the first QR journey will rely on.

1. Create the pinned pnpm workspace with `apps/web`, `apps/api` and `packages/shared`. Export a minimal homepage, serve it and `/health` from NestJS, and boot the demo target from a clean local Compose build. Provide root `build` and `test` scripts. Covers **AC-1** and the homepage and health portion of **AC-2**.
2. Add route ownership and error handling for the exported site and reserved NestJS paths. Exercise the homepage, a referenced asset, `/health`, unknown pages, missing assets and unknown API and redirect paths over the published port. Covers **AC-2**.
3. Use a browser safe shared contract in the web build, validate the demo configuration at startup and mount the named volume. Check import boundaries and inspect the export from a local web build with a synthetic private setting. Try invalid configuration, record the default origin and prove the volume survives recreation with a test marker. Covers **AC-3** and **AC-4**.

## Consequences

* The first image is the reference for later integration checks. Item 5 adds real local persistence. Items 6 through 11 use it to reach the original file checkpoint.
* The two database adapters need common checks for ownership, quotas, duplicate creation and committed redirect state as those operations land. Demo data and the hosted database each have their own lifecycle.
* The beta shares capacity between website and redirect traffic. The operator owns the stable domain and recovery of slug records. Cold start, hosted sign in, account isolation, logo retrieval and the original file across redeploy remain pending until there is a configured beta environment.
