# SwitchQR · MVP build brief

**Architecture decision** — Build Next.js and NestJS in one pnpm workspace. Ship one Docker image to one Render web service. NestJS is the only running application process. It serves the exported Next.js site, the API and every editable QR redirect on one domain. Supabase provides hosted PostgreSQL, Auth and Storage.

## Instructions for the coding agent

Build the first runnable web application skeleton for **SwitchQR**, a self-service QR code generator and management service. Use this document as the product brief and implementation contract. Start with an empty project if necessary. If an application already exists, inspect it and preserve compatible conventions. Implement the app, run the checks, and provide local startup instructions.

The first deliverable must demonstrate the complete product loop. A visitor makes a real QR code, downloads it, opens its link, changes where it leads, and sees the original code work with the new destination. A landing page or a dashboard with decorative controls is insufficient.

Use the decisions below as defaults. Keep pricing, quotas, retention periods, public origins and feature flags configurable. Do not purchase a domain, deploy publicly, create external accounts, or collect real payments as part of the skeleton.

## 1. Product and audience

**Tagline** — Print once. Change anytime.

**One-sentence pitch** — Create a QR code for free, choose whether its destination should be editable, and keep printed materials useful when the link changes.

The primary customer is someone responsible for QR codes already in circulation. A restaurant changes its menu, a manufacturer revises a manual, an event organizer replaces a registration page with a schedule, or a print shop manages codes for multiple clients. Occasional visitors can generate static codes without registration.

The main design question is what happens after printing. Customers should always understand what a scan opens, whether they can change it, and what happens if they stop paying.

### Reference customer journey

Anita manages a café. She enters a menu URL, chooses **Editable**, names the code **Table menu**, creates a free account, and downloads an SVG for the printer. A month later, she publishes a new menu. She opens **Table menu → Edit destination**, checks the new address and saves. Scanning the original printed code opens the new menu. Her earlier scan history remains attached to the same code.

## 2. Product rules

| Capability | Static | Editable |
|---|---|---|
| Encoded value | The final URL or data itself | A stable SwitchQR redirect URL |
| Account | None required | Required to create and manage |
| Generation | In the browser | The server assigns a stable link, then the browser renders the QR |
| After printing | A change requires a new print | Owner can edit the destination within plan limits |
| Analytics | Unavailable | Counts requests to the redirect link |
| Cancellation | Independent of SwitchQR | Existing eligible links continue forwarding |

Use **Editable** throughout the interface. Explain once that this is also called a dynamic QR code. Never label a static download editable or imply it can be converted after printing. Changing colour or adding a logo affects future downloads only.

### Proposed subscription rules

| Feature | Free | Pro, USD 9/month |
|---|---|---|
| Static generation | Unlimited | Unlimited |
| Editable codes | 3 | 100 |
| PNG and SVG | Included | Included |
| Foreground colour | Included | Included |
| Custom logo | No | Yes |
| Analytics | Last 7 days and lifetime total | Last 90 days, individual date range and daily CSV export |
| Organizing codes | Search and sort | Search, sort and folders |

These limits are proposed launch defaults. Do not advertise unlimited hosted redirects, guaranteed uptime or a lifetime service guarantee.

- At the limit, explain the quota before creation and keep the draft intact. Never interrupt existing redirects because of billing or scan volume.
- A scheduled cancellation keeps Pro through the paid period. After expiry, all existing active links keep their last saved destinations. If the owner has more than three, let them choose three to manage for free. Until they choose, preserve all links and show a selection banner. A support restriction or intentional owner pause takes precedence.
- Additional codes become read-only. Owners can still view, download the existing design, and pause a link. Upgrading restores editing and folders. Do not let users rotate free slots to edit an unlimited number of codes. Store the selection on the account.
- Count all retained editable codes, including paused codes, against creation limits. Leave destructive deletion and account closure out of the demo. Never recycle issued short codes.
- Keep the last successfully saved design downloadable after downgrade. Restrict new premium edits. Never retroactively remove a logo from an existing design.

## 3. Pages and navigation

| Route | What the customer can do |
|---|---|
| `/` | Generate a QR code immediately, compare modes, read a brief FAQ |
| `/qr-code-generator` | NestJS redirects this fixed alias to the homepage to avoid a duplicate generic page |
| `/dynamic-qr-code-generator` | Start in Editable mode with an example of changing a printed link |
| `/whatsapp-qr-code-generator` | Open the WhatsApp form |
| `/wifi-qr-code-generator` | Open the local-only Wi-Fi form |
| `/vcard-qr-code-generator` | Open the contact form |
| `/email-qr-code-generator` | Open the email form |
| `/instagram-qr-code-generator` | Open the social profile form with Instagram selected |
| `/qr-code-with-logo` | Preview a logo design with an explicit Pro label |
| `/pricing` | Compare Free and Pro, understand cancellation, select a plan |
| `/login`, `/signup` | Enter an account and return to the previous task |
| `/dashboard` | Manage codes, review scan counts, search, sort and create |
| `/dashboard/new` | Reuse the generator with Editable selected |
| `/dashboard/code?id=123` | Open the static editor, fetch code 123, edit its destination, download, pause or resume |
| `/dashboard/analytics?id=123` | Open the static analytics screen and fetch daily counts for code 123 |
| `/dashboard/billing` | See current plan, quota, renewal or cancellation status |
| `/dashboard/settings` | Manage display name and view account email |
| `/r/:slug` | NestJS resolves a short link without requiring a login, for example `/r/abc123` |
| `/health` | NestJS returns a small health response for monitoring |
| `/report` | Report a suspicious SwitchQR link |
| `/privacy`, `/terms` | Show clearly identified draft content pending review |

Each public generator page should share the same functional component. Give it a relevant title, short instructions, a useful example and genuinely distinct FAQs. Keep the tool visible before long-form content. Do not publish thin duplicates. Private screens, demo data and redirect routes must stay out of the public sitemap.

The identifier `123` is illustrative. Use the actual internal code ID in dashboard links. Each dashboard page has one HTML entry point shared by all accounts. Read the query parameter in a client component under a Suspense boundary, validate it, then load the record from NestJS. Show a recovery link to **My QR codes** when the ID is missing or invalid. Never embed account data in the static build.

## 4. Screen specifications

### Homepage and generator

Use a compact navigation bar with the SwitchQR wordmark, **QR tools**, **Pricing**, **Log in**, and **My codes** for authenticated users. Lead with **Create your QR code** and a short explanation. Place the generator directly below it. Avoid a large promotional hero or signup overlay.

On desktop, use a wide input panel and a narrower live preview panel. On mobile, stack the form, preview and download controls. Keep the selected mode and any upgrade requirement visible near the main action.

1. **Choose content.** Show Website, WhatsApp, Wi-Fi, Email and Contact first. Place Phone, Text and Social under **More**. Use labels with icons.
2. **Enter details.** Validate near the relevant field. Never discard values when correcting an error. Do not auto-open destinations.
3. **Choose the mode.** Default to Static on the homepage. Explain both modes in ordinary language. Show **Free account required** beside Editable. For unsupported types, explain why only Static is available.
4. **Customize.** Start with square modules, a dark foreground, a white background and a four-module clear margin. Offer a small palette, hex input and reset. Warn about unreadable colour choices and prevent download when the design fails the selected readability checks.
5. **Preview and export.** Show the current QR, type, mode, destination summary and format. Default to PNG at 1024 px. Offer 512, 1024 and 2048 px plus scalable SVG. Include **Test before printing**. Empty input shows a neutral placeholder.

Static primary action is **Download QR**. Editable primary action is **Create editable QR**, followed by **Download PNG** and **Download SVG** after successful creation. Before a stable link exists, clearly mark the editable preview as illustrative and block its download. Never issue new short links on every keystroke, preview or download.

### Content formats

| Type | Fields | Mode |
|---|---|---|
| Website | Destination URL | Both |
| WhatsApp | Number with country code, optional prefilled message | Both, using a web link |
| Social | Supported service and profile URL | Both, using a web link |
| Wi-Fi | Network name, security type, password when applicable, hidden network toggle | Static only |
| Email | Recipient, optional subject and body | Static only |
| Phone | International phone number | Static only |
| Text | Plain text with capacity feedback | Static only |
| Contact | Name, organization, phone, email and website | Static vCard only |

Use established payload formats and proper escaping, including Unicode. Handle QR capacity errors without crashing. Keep Wi-Fi, contact and other static payloads in memory on the device. Do not send these values to a server, logs, analytics, query strings or persistent storage. Explain that anyone who scans a Wi-Fi code can obtain the encoded network details.

### Sign-up and first use

Allow a logged-out visitor to prepare an editable website draft before requesting sign-up. Preserve the eligible draft temporarily across the auth transition, then clear it on completion, abandonment or expiry. Return to the generator with the draft visible and ask for confirmation before creating the link. Avoid duplicate creation on refresh or double click.

In local demo mode, show **Enter demo workspace** with a clear demo badge. Do not ask for real passwords, simulate a successful OAuth connection, or present the demo as production authentication.

### Dashboard

Header with **My QR codes**, editable quota and **Create QR**. Use three concise metrics for codes, total recorded scans and scans today. Below them, show a searchable list with QR thumbnail, name, status, destination hostname, scans, last activity and actions. Use compact rows on desktop and stacked rows on phones. Include **Edit link**, **Analytics**, **Download** and a secondary action menu.

Show a useful empty state with **Create your first editable QR**. Provide separate states for loading, no search results, quota reached, read-only after downgrade, paused and provider error. Static codes stay off the dashboard because they were never saved.

### Code details and editing

Display the QR image, copyable permanent link, editable destination, status and download options. Visually distinguish the permanent link from the changing destination. Show the previous and proposed URLs together before saving. Confirm success with **Destination updated. Your printed QR still works.** Preserve the previous value if a save fails.

Pause requires confirmation explaining that existing printed codes will stop forwarding. Resume restores the same short link. Management restrictions and redirect status are separate. A read-only code can remain active.

### Analytics

Show total requests for the selected period, a daily chart, an accessible table and the last recorded scan time. Include zero-count days and a helpful empty state. Label the metric **Recorded scans** with a note that opening the short link directly, repeated visits and automated previews can affect counts. Do not represent them as unique people or verified physical scans. Use UTC consistently for the first version and label it.

### Pricing and billing

Show Free and Pro side by side with monthly prices, core limits and a plain-language cancellation FAQ. In demo mode, provide a clearly labeled plan simulator for Free, Pro and expired Pro. No real checkout or collection of payment details. For live mode, leave unavailable actions explicitly disabled until provider setup is complete.

## 5. Visual direction

Make the generator feel like a print utility. The QR preview should be the most recognizable element on screen. Use a custom wordmark with a small QR corner motif and a clean, restrained layout. The app should feel consistent across marketing pages and the signed-in workspace.

| Design element | Starting direction |
|---|---|
| Background and paper | Warm off-white #F7F8F6, white preview surface |
| Text and accents | Ink #14231F, muted #50635C, teal #006B55, pale mint #E2F5EC |
| Typography | Geist or a comparable sans serif, monospace for short links and counts |
| Layout | 1120 px maximum content width, 8 px spacing scale, 12 px corner radius |
| Controls | One primary action per step, visible focus styles, 44 px touch targets |
| Feedback | Inline field errors, concise save confirmations, status labels with text and icons |

Keep the QR itself dark on white regardless of the surrounding theme. Avoid gradients behind modules, simulated QR images, fake user counts, invented reviews, excessive animation and decorative dashboards. Ensure keyboard navigation, labeled inputs, adequate contrast, reduced-motion support and accessible dialog focus. Test at 360, 768 and 1440 px.

### Suggested homepage composition

~~~text
SwitchQR                       QR tools     Pricing     Log in

Create your QR code
Choose a fixed code or one you can update after printing.

Website   WhatsApp   Wi-Fi   Email   Contact   More

Website address                         Live preview
[ https://example.com/menu       ]       ┌───────────────────┐
                                         │                   │
Choose how it works                      │  Actual QR image  │
(•) Static     ( ) Editable              │                   │
                                         └───────────────────┘
Foreground    [●]   Reset                PNG  ▾    1024 px  ▾
Add logo      Pro                        [ Download QR       ]
                                         Test before printing.

What changes after printing?     |     Frequently asked questions
~~~

## 6. Technical architecture

### Runtime and ownership

~~~text
Browser or QR scanner
        │ HTTPS on one public origin
        ▼
Render web service · one Docker container
  └── NestJS · one Node.js process on 0.0.0.0:$PORT
       ├── /health              Service health
       ├── /r/:slug             Short link lookup and HTTP redirect
       ├── /api/*               Account, QR, analytics and billing operations
       └── Page and asset URLs  Exported Next.js HTML, CSS and JavaScript
                 │
        External services
        ├── Supabase PostgreSQL, Auth and Storage
        └── Razorpay subscriptions when enabled
~~~

| Component | Implementation |
|---|---|
| Frontend | Next.js App Router, React, TypeScript, Tailwind CSS and shadcn/ui |
| QR and charts | qr-code-styling for browser-side rendering and export, Recharts for analytics |
| Backend | NestJS with the Express adapter and @nestjs/serve-static |
| Hosted persistence | Drizzle ORM with Supabase PostgreSQL. Store editable logo files in Supabase Storage and keep object references in PostgreSQL |
| Identity | Supabase Auth for hosted accounts. NestJS verifies the signed-in user and enforces ownership and plan rules |
| Payments | Razorpay subscriptions behind a provider interface. Simulate plans locally until checkout is configured |
| Packaging | pnpm workspaces, one lockfile, one multi-stage Dockerfile, one Render web service |

Use mutually compatible stable versions and pin the package manager and Node version. Keep browser-safe request types, validation schemas and plan definitions in the shared package. NestJS makes the final entitlement decisions. Keep database access, private configuration and billing logic in the API.

### Frontend build and request routing

1. Configure Next.js with `output: 'export'` and `trailingSlash: true`. Run `next build` to produce `apps/web/out`. Use static image assets or an export-compatible image configuration. Load browser-dependent QR code libraries only on the client.
2. Prerender the public pages at build time. Dashboard pages load account information in the browser through relative `/api/...` requests. Keep runtime APIs, redirects, authentication callbacks requiring a server, and billing webhooks in NestJS. Exclude Next.js server actions, request-time rendering, runtime route handlers and middleware from this design.
3. Serve the exported files from a fixed directory in the runtime image. Use NestJS controllers for the fixed homepage alias, `/api`, `/r` and `/health`. Reserve those prefixes before static lookup. Ensure both slash forms of page URLs resolve to the relevant exported HTML file and preserve query parameters. Test refreshes on nested pages.
4. Serve the real exported 404 page with HTTP 404 for unknown public pages. Unmatched API requests must return an API error. Missing assets and unknown short links must never fall through to the homepage. Cache immutable hashed assets separately from HTML. Editable redirect responses must never be cached.
5. Use a single origin for the site, API and redirect links. Do not run `next start`, a second HTTP server, a process manager or Nginx in the deployed container. A separate frontend dev server is fine for local hot reload with a development proxy to NestJS. The packaged app is the reference for integration tests.

### Two operating modes

1. **Local demo.** A clean checkout runs without external service keys. Use SQLite behind a repository interface. Keep demo data in a local named volume when running through Docker Compose. A demo build target can enable the fictional identity and plan simulator explicitly. Bind the local published port to loopback by default. Never use the demo target on Render.
2. **Hosted beta.** Use the Supabase PostgreSQL repository with Drizzle migrations, Supabase Auth and Supabase Storage. The hosted image must refuse to start with demo identity, local SQLite or missing required hosted configuration. Live billing stays disabled until configured. The initial skeleton must include the hosted adapter boundaries, schema, migrations and configuration instructions. Clearly identify any integrations that have not been connected or tested.

Both repositories must support the same creation, quota, ownership, redirect and analytics operations. The dashboard and redirect handler must read the same committed data. The static generator must never require a signed-in session. Document which flows can run locally and which require a configured hosted project.

### Suggested project layout

~~~text
switchqr/
  apps/
    web/
      app/
        (public)/        Generator pages, pricing, report form and policies
        (auth)/          Login and signup
        dashboard/       Static list, new, code, analytics, settings and billing pages
      components/        Generator, dashboard and shared UI
      lib/               Browser QR rendering, API client and auth client
      next.config.ts
      package.json
    api/
      src/
        main.ts          Port binding and app startup
        app.module.ts    Register controllers and static file serving
        auth/            Identity and session validation
        accounts/        Profile, entitlements and free selection
        qr/              Codes, folders and designs
        redirects/       Stable link resolution and scan counts
        analytics/       Daily reports and CSV export
        billing/         Razorpay adapter and local simulator boundary
        health/          Health controller
        reports/         Abuse reports
        db/              Drizzle schema, repositories and local demo adapter
      package.json
  packages/shared/       Browser-safe types, schemas and plan definitions
  supabase/migrations/   Versioned SQL for hosted tables and constraints
  tests/                 Unit, browser and packaged-container tests
  Dockerfile
  .dockerignore
  docker-compose.yml     Local demo only
  render.yaml            One Docker web service
  .env.example
  package.json
  pnpm-workspace.yaml
  pnpm-lock.yaml
  README.md
~~~

### Data model

| Entity | Minimum fields and constraints |
|---|---|
| Accounts | id, auth user reference, email, display name, created timestamp, free selection state |
| Subscriptions | account id, plan, status, provider reference, paid-through date, cancellation flag |
| Editable codes | id, owner id, unique immutable slug, name, content type, destination, design settings, folder id, delivery status, free slot if selected, creation and update times |
| Folders | id, owner id, name, unique name per owner |
| Daily scans | code id, UTC date, request count, last request time, unique code/date pair |
| Destination changes | code id, changed time, actor id, change type. Avoid logging full destination URLs in diagnostics |
| Abuse reports | id, referenced slug, category, optional description, submitted time, review state |

For lifetime totals, sum daily aggregates or maintain a consistent all-time counter. If daily rows are later pruned, preserve totals before pruning. Store no scan-level personal profiles. An editable code's public slug is distinct from its internal ID. Store only what the service needs to recreate editable downloads. Keep static content out of these tables.

### Application operations

| Method and path | Expected result |
|---|---|
| GET /api/codes | Current owner's codes, search and sort, usage and quota |
| POST /api/codes | Validate, check plan limit, allocate a unique slug, save once and return permanent URL |
| GET /api/codes/:id | Owned record and currently available actions |
| PATCH /api/codes/:id | Update allowed fields, including destination, name, style, folder or paused state |
| GET /api/codes/:id/analytics | Return totals and daily series within the plan's allowed dates |
| GET /api/codes/:id/analytics.csv | Pro daily export matching the selected date range |
| POST /api/account/free-selection | Confirm the three codes retained for editing after a downgrade |
| GET, POST /api/folders | List or create folders for the current owner |
| GET, PATCH /api/account | Show account information or change display name |
| POST /api/reports | Record an abuse report and show acknowledgement |
| GET /api/billing | Current plan, renewal or cancellation status and usage |
| POST /api/billing/checkout | Begin a Razorpay subscription only when live checkout is enabled |
| POST /api/billing/webhook | Apply verified provider events once when billing is configured |
| GET /health | Return HTTP 200 when NestJS is ready, without recording a scan or exposing configuration |
| GET, HEAD /r/:slug | Resolve an editable QR link. Only an eligible GET increments the recorded count |

Implement these operations in NestJS controllers and services. Scope every account read and write to the authenticated owner. Return meaningful field errors and distinguish signed-out, unavailable, quota, conflict and temporary failure states. Handle concurrent creation and duplicate submissions without exceeding quotas. Demo billing controls must have no production equivalent that lets clients grant themselves a paid plan.

## 7. The permanent redirect contract

The short link is the product's most important asset. Once encoded, its domain, path and slug must remain resolvable as long as the service supports it.

- Derive the permanent URL from a configured, stable redirect origin. Never hard-code an unowned domain. Keep printed links independent from a dashboard redesign or hosting migration.
- Resolve active links with a temporary HTTP 302 redirect and `Cache-Control: no-store`. Do not use permanent redirects or cache old destinations. Forward directly without a login, advertisement, consent wall or loading page.
- Use a saved, validated web destination. Accept absolute HTTP or HTTPS destinations, prefer HTTPS and reject invalid, unsafe or looping targets. Do not fetch customer destinations to generate previews. Show the destination host to the owner before saving.
- Count successful active GET resolutions. HEAD requests may return the same destination without changing analytics. Record daily counts atomically. If recording a count fails, preserve the redirect and report the operational error without sensitive data.
- For unknown codes, show a concise 404 page. For paused or restricted codes, show a neutral unavailable page and a report option. For storage outages, return a temporary service error. Never forward to an arbitrary fallback.
- Keep links working on plan cancellation. Deliberate owner pauses, abuse restrictions and service outages are distinct states. No customer should ever inherit someone else's old slug.
- If a local link uses localhost, explain that another device cannot use that address. Provide a documented configurable development origin for cross-device testing. Mark local editable exports **Demo only — do not print for distribution**.

## 8. Docker packaging, Render deployment and launch safeguards

### Build one container

| Stage | Output |
|---|---|
| Dependencies | Install the workspace with the pinned pnpm version and frozen lockfile. Include all workspace manifests in the dependency cache key |
| Build | Compile the shared package, export Next.js into `apps/web/out`, compile NestJS and prepare its runtime dependencies |
| Runtime base | Copy the exported site to `/app/public`, the compiled API, its production dependencies and required shared artifacts. Configure static serving to use that exact directory |
| Local demo target | Add the local adapter and demo fixtures. Select this target explicitly in Docker Compose and mount only the local demo data directory |
| Hosted target, default | Omit demo entry points and fixtures. Run the compiled NestJS entry point directly as a non-root user. Bind to `0.0.0.0` on the port specified by `PORT` |

Use a direct Node start command matching the actual compiled path. Keep source-only dependencies, local databases, environment files, logs, credentials and development caches out of the hosted image. Test the image from a clean checkout so it cannot depend on untracked files.

### Configuration and migration contract

| Setting | Where it belongs |
|---|---|
| `PORT` | Render supplies the server port. Use a documented local default such as 3000 |
| `PUBLIC_ORIGIN` | NestJS runtime setting for the stable public HTTPS origin. Build every editable link from this plus `/r/:slug` |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public hosted Auth client configuration supplied at frontend build time. A different value requires a new static build |
| `SUPABASE_URL`, `DATABASE_URL`, `SUPABASE_STORAGE_BUCKET` | Hosted API runtime configuration. Supply any privileged storage credential only to the server at runtime |
| `BILLING_ENABLED` | Default off. Require Razorpay provider settings and webhook configuration before enabling |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_PLAN_ID` | Billing adapter runtime settings supplied through the hosting environment |

Commit example variable names and safe local defaults only. Keep the hosted schema in one versioned SQL migration history generated from the Drizzle schema. Provide an explicit migration command to run before the first hosted start and before later releases requiring schema changes. Document how to validate a migration and recover from a failed release. Keep seed and reset commands restricted to local demo storage.

### Render beta plan

- Prepare a [Render Docker](https://render.com/docs/docker) Blueprint with one web service, repository root as build context, the root Dockerfile, Free instance type for beta and `/health` as its health check. Use the image start command and a single [public HTTP port](https://render.com/docs/web-services). Supabase remains external. No separate static site, worker, managed cron job or Render database is required.
- The target is a low-cost beta within included allowances. Render's [Free limits](https://render.com/docs/free) include 750 instance hours per workspace each month. Continuous operation in a 31-day month consumes 744 hours for one instance. Other services share the allowance. Bandwidth and build usage also matter.
- A free service can sleep after 15 minutes without inbound traffic. A wake-up can take about a minute and affect both the website and redirects. An optional external monitor may request `/health` every 10 minutes. Treat it as monitoring only. It cannot guarantee availability or establish that the database is reachable. Keep the monitor independent of real QR codes.
- Treat the container filesystem as disposable. Persist links, user data and analytics in Supabase PostgreSQL and editable logo files in Supabase Storage. Check [Supabase plan limits](https://supabase.com/pricing), including inactivity pauses. A successful health response alone does not verify Supabase availability.
- Prior to commercial printing, choose a domain the operator controls, provision an always-on service and database appropriate for the uptime commitment, and repeat the original-file test after a redeploy. Clearly label beta links as unsuitable for permanent print distribution. Never change a printed link's origin during a hosting move.

### Launch safeguards

Before public launch, connect and test live authentication, ownership isolation, provider billing events, persistent storage, recoverable backups, monitoring and a support inbox. Billing changes should take effect from confirmed provider events with duplicate processing prevented. Verify cancellation, failed renewals, reinstatement and delayed events in a test environment.

Include a public reporting route and a human review process for harmful links. Enable operational limits on account creation, link creation and reports. Keep personal data, payment data and full payloads out of diagnostic logs. Set limits on logo upload size and supported image types. Use PNG or JPEG logos, preserve the QR's clear margin and test that exported designs decode.

Document how the owner will maintain the redirect domain, renew it, restore the slug table, respond to complaints and recover from downtime. A subscription-free redirect still incurs hosting and support costs. Review the proposed pricing against those costs before publication.

## 9. Demo data and acceptance criteria

Start new demo users in an empty free workspace so their first draft can be saved immediately. Offer a separate populated workspace containing **Table menu**, **Packaging guide** and **Conference schedule**. Use harmless example destinations, one paused code and clearly labeled synthetic scan history. Provide an expired-Pro fixture with five codes for downgrade tests. Seed only on explicit reset or first initialization. Never reset user edits on refresh.

The skeleton is complete when the following can be demonstrated.

- [ ] A guest generates a static website QR, downloads PNG and SVG and decodes them to the original URL. The static flow works without a database or account.
- [ ] Wi-Fi and vCard data stay on the device. Special characters, multiline content and Unicode are handled correctly.
- [ ] A visitor starts an editable draft, enters demo mode, confirms creation and downloads a real QR image. The slug remains unchanged after refreshing or restarting the local app.
- [ ] **Printed-code test.** Decode the original downloaded file. Open its URL from a separate signed-out session and observe a redirect to destination A. Change A to B. Open the exact same decoded URL again and observe B. The test must never regenerate the image.
- [ ] The two active GET requests increase the recorded count by two. Preview rendering, downloading, HEAD requests and paused visits do not increase it.
- [ ] Pausing, resuming, unknown links, invalid destinations, storage errors and a failed analytics write have predictable outcomes.
- [ ] A free account can create three editable codes. A fourth attempt explains the limit and preserves the draft. Demo Pro permits additional creation.
- [ ] On simulated downgrade from five codes, all previously active codes keep working. Three selected codes can be edited. The rest stay read-only.
- [ ] Customer records are scoped by owner, including analytics and exports. Include a second account fixture for automated isolation tests.
- [ ] Every visible control works or is clearly disabled with a reason. No fictitious payment, email delivery or live analytics claims.
- [ ] The generator, dashboard, editor, analytics and pricing views are usable on mobile and desktop. Key actions are keyboard accessible.
- [ ] A clean local Docker Compose build starts a single application container without cloud accounts. The homepage, static assets, QR generator, API, health check and redirects work on the same port. The packaged app has one Node.js server process.
- [ ] Paste the editor and analytics URLs directly into a new tab and refresh. The selected code loads correctly. Missing IDs show a recovery action. Unknown pages, missing assets and invalid API routes return the appropriate 404 responses.
- [ ] Recreate the local demo container with its volume preserved. The original QR still opens destination B and the recorded counts remain available. Repeated health checks leave scan totals unchanged.
- [ ] Build the hosted image and verify that it rejects missing required settings and cannot expose demo users or plan controls. Check that the Render configuration declares one Docker web service with the correct health path.

**Hosted beta gate.** With a configured Supabase test project, verify sign-in, account isolation, logo retrieval and the original printed-code test across a redeploy. Check a cold start separately. Record these results as pending if the task is limited to local work. Never mark a hosted check as passed from local demo results.

## 10. Delivery plan and scope

| Day | Priority |
|---|---|
| 1 | Scaffold pnpm workspace, shared contracts, a static Next.js page, NestJS server, health check and first Docker build |
| 2 | Static generator, content forms, PNG and SVG downloads, local demo identity and persistence |
| 3 | Editable generation, NestJS redirect, scan counting and original-file regression test |
| 4 | Dashboard, query-based editor, pause/resume and daily reports with Recharts |
| 5 | Plans, quotas, downgrade flow, billing simulator, Drizzle schema and Supabase integration boundaries |
| 6 | Tool pages, mobile and error states, Docker targets, Compose configuration and Render Blueprint |
| 7 | Clean image build, browser tests, restart checks, export decoding, configuration review and handover |

This is a one-week target for a working prototype. If time is limited, protect the complete website QR journey, persistence, editability and downgrade tests first. Defer secondary tool pages, extra design controls and advanced analytics before sacrificing the printed-code test. Report anything unfinished.

**Later releases** may add bulk CSV creation, scheduled destinations, branded domains, multiple users, file hosting, developer APIs, geographical routing and advanced analytics. Leave these out of the initial build.

### Required handover

Deliver the pnpm workspace, lockfile, Dockerfile, .dockerignore, docker-compose.yml, render.yaml, migrations, .env.example and README. Support `docker compose up --build` for the local demo. Provide root scripts for development, linting, type checks, automated tests, static export and API compilation. Document local initialization and reset, the printed-code test, plan simulation, hosted configuration, migrations and rollback. Run the available checks and list actual results, untested steps, simulated features and remaining launch dependencies.
