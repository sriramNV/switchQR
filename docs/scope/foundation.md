# Foundations

[SwitchQR scope](index.md) · One working local app and one saved record.

## Foundation

### 1. Stack and architecture · done

<a id="stack-and-architecture"></a>

Keep the architecture you selected in the brief. One application process serves the exported site, account operations, redirects and health checks on one origin. (basis: Brief §§6 and 8. The remaining decision is how to package and configure the two modes)

**Done when:** A clean workspace builds and boots locally without cloud keys. The first packaged build serves the homepage and `/health` on one port. Shared contracts keep private settings on the server.

**Spec** [0001. Stack and architecture](../specs/0001-stack-and-architecture.md)

**Code** [web](../../apps/web), [API](../../apps/api), [shared contracts](../../packages/shared) and [image recipe](../../Dockerfile). [Verification steps](../specs/0001-stack-and-architecture/verify.md).

- [x] Decide the stack (spec): `/architect stack and architecture`
- [x] Scaffold from the decision: `/develop stack and architecture`
  - [x] Boot the local package and verify that one origin serves the homepage, health and route errors (AC-1, AC-2).
  - [x] Check browser and server boundaries, validated settings and the retained volume (AC-3, AC-4).
- [x] Verify it: `/check verify stack and architecture`
- [x] Test it: `/test stack and architecture`
- [x] Review it (fresh model): `/check review stack and architecture`
- [x] Document it: `/document stack and architecture`

### 2. Coding standards and tooling · done

<a id="coding-standards-and-tooling"></a>

Capture conventions from the runnable project so every change can be checked the same way. (basis: Brief §10. Capture conventions after the scaffold exists)

**Done when:** The root project guide reflects the actual workspace. Commands for development, formatting, lint, type checks, tests, site export and server compilation work from the root.

#### Feature 2 phase checklist

**Architecture · skipped.** The [original phase history](../workflow/2.json) starts with `/audit`. The team skipped `/architect` before development. [Spec 0002](../specs/0002-coding-standards-and-tooling.md) was accepted retrospectively and defines AC-1 through AC-3.

- [x] **Audit · done** (`/audit`, AC-1)
  - [x] Matched the [root guide](../../AGENTS.md) and the web, API and shared guides to their manifests, scripts, output paths and strict TypeScript settings.
  - [x] Confirmed the Node.js `24.24.0` and pnpm `10.32.1` pins. All five configuration tests available at audit time passed.
- [x] **Development** (`/develop`, AC-2 and AC-3)
  - [x] Added [root commands](../../package.json) for local development, [ESLint](../../eslint.config.mjs), [Prettier](../../.prettierrc.json), strict type checks and independent web and API builds.
  - [x] Configured [CI](../../.github/workflows/lifecycle.yml) to install frozen dependencies and Chromium on pushes and pull requests.
- [x] **Verification** (`/check verify`) passed all eight [local checks](../specs/coding-standards-and-tooling/verify.md#final-feature-2-evidence).
  - [x] A clean frozen install preserved the single lockfile (AC-1).
  - [x] `pnpm dev` served `/` and `/health` on loopback with HTTP 200. The checks rejected unformatted code, explicit `any` and an incompatible assignment (AC-2).
  - [x] Starting without build outputs, `pnpm run build:web` generated the homepage and `pnpm run build:api` compiled both demo and hosted entry points (AC-3).
- [x] **Regression tests** (`/test`) covered [configuration and tooling](../../tests/config.test.mjs) and [clean builds and export](../../tests/foundation/export.test.mjs). The local checks also passed the [Docker and Chromium suite](../../tests/foundation/package.test.mjs).
- [x] **Repairs and repeat checks** (`/debug`) addressed the [first review](../reviews/2026-12-18-feat-workflow-automation-11b1a7c6-0.md) and a Windows failure found during verification.
  - [x] Restricted the development listener to `127.0.0.1` and made the build tests start without stale output.
  - [x] Moved clean build fixtures to the checkout drive so offline installs could use the pnpm store. Repeated verification, tests and local checks successfully.
- [x] **Independent review** (`/check review`) confirmed both original findings were resolved. The [final review](../reviews/2026-12-18-feat-workflow-automation-11b1a7c6-2.md) found no further issues.
- [x] **Documentation** (`/document`) recorded the commands, local results and rollback procedure in the [changelog](../../CHANGELOG.md#unreleased).
- [x] **Scope sync** (`/sync`) marked Feature 2 done in [`bf1497f`](https://github.com/sriramNV/switchQR/commit/bf1497fa616b458a9f6749f34499234c7c2d51bc). The follow-up linked the accepted spec and completed the [verification checklist](../specs/coding-standards-and-tooling/verify.md).
- [x] **GitHub Actions** passed on `main` at `5ec451b` after the Ubuntu 24.04 runner fix. [Run 50453598534](https://github.com/sriramNV/switchQR/actions/runs/50453598534) passed 9 configuration, 8 export and 27 packaged tests with zero skips.

Hosted services still require [beta verification](delivery.md). The packaged checks exercised both images locally.

### 3. Data model · done

<a id="data-model"></a>

Keep the public short name (slug) separate from the internal record ID. Give each editable code one owner and a permanent identity. (basis: Brief §§2, 6 and 7. Identity and ownership underpin every later change)

**Done when:** Ownership, unique slugs, saved designs, changes, plan rights, selected slots and daily UTC totals survive restart. Slugs are never reused. Static content stays outside storage.

**Spec** [0003. Data model](../specs/0003-data-model.md) · [Acceptance criteria](../specs/0003-data-model.md#requirements) · [Build plan](../specs/0003-data-model.md#build-plan)

**Code** [Storage contracts and adapters](../../apps/api/src/db/) · [SQLite migration](../../apps/api/src/db/migrations/sqlite/) · [PostgreSQL migrations](../../supabase/migrations/) · [Verification checklist](../specs/0003-data-model/verify.md)

Feature 3 proves the storage rules with real test databases. Feature 5 connects the demo workspace. The [original file](printing.md) and [downgrade](plans.md) journeys supply the later browser and packaged evidence.

- [x] Design it (spec): `/architect data model`
- [x] Build it: `/develop data model`
  - [x] Reopen a saved code with the same owner, design and public address. Prevent duplicate issuance and slug reuse (AC-1, AC-2).
  - [x] Protect private records and preserve the committed destination, change history and daily totals through failures (AC-3, AC-4, AC-5).
  - [x] Enforce quotas and saved editing choices without interrupting active links (AC-6, AC-7).
  - [x] Compare both storage contracts and prove migration recovery on a local copy (AC-8).
- [x] Verify it: `/check verify data model` · [All eight criteria passed locally on 78dffca](../specs/0003-data-model/verify.md#verification-after-review-fixes-on-20-december-2026)
- [x] Test it: `/test data model` · [47 local regression tests passed after the final fixes](../reviews/2026-12-20-feat-data-model.md#final-review-of-hosted-expiry-and-cursor-bounds-on-20-december-2026) · [Test suite](../../tests/data-model/)
- [x] Review it (fresh model): `/check review data model` · [Changes requested on c6a22f5](../reviews/2026-12-20-feat-data-model.md) · [Changes requested on 78dffca](../reviews/2026-12-20-feat-data-model.md#follow-up-review-of-78dffca-on-20-december-2026) · [Changes requested on working tree fixes](../reviews/2026-12-20-feat-data-model.md#review-of-the-working-tree-clock-and-cursor-fixes-on-20-december-2026) · [Final approval](../reviews/2026-12-20-feat-data-model.md#final-review-of-hosted-expiry-and-cursor-bounds-on-20-december-2026)
- [x] Document it: `/document data model` · [Changelog](../../CHANGELOG.md) · [Operating instructions](../../README.md#data-storage)
- [x] Reconcile scope and evidence: `/sync`

<a id="design-system"></a>

### 4. Design system · done

Use English and aim for WCAG 2.2 AA. Put the real QR preview and the next action first. Keep the visual direction in §5. (basis: Your accessibility choice, brief §5 and WCAG 2.2. The target is distinct from a completed audit)

**Done when:** The shared controls support keyboard use, visible focus, contrast, reduced motion, clear errors and 44 px touch targets. Forms and previews work at 360, 768 and 1440 px.

**Spec** [0004. Design system](../specs/0004-design-system.md) · [Design direction](../../design.md) · [Acceptance criteria](../specs/0004-design-system.md#requirements) · [Verification checklist](../specs/0004-design-system/verify.md)

**Code** [Tokens and styles](../../apps/web/app/styles.css) · [Shared controls](../../apps/web/components/ui/) · [Generator shell](../../apps/web/app/page.tsx) · [Design system page](../../apps/web/app/design-system/page.tsx) · [Browser checks](../../tests/design-system/design-system.test.mjs)

- [x] Design it (spec): `/architect design system`
- [x] Build it: `/develop design system`
  - [x] Define semantic tokens and theme styles and demonstrate the generator layout with a neutral preview (AC-1, AC-2, AC-6).
  - [x] Add reusable controls, feedback and dialog behavior using native semantics (AC-3, AC-4).
  - [x] Check keyboard use, contrast, reduced motion and viewports with browser checks (AC-1 through AC-6).

## Skeleton

### 5. Persistent demo workspace · done

**Spec** [Persistent demo workspace](../specs/0005-persistent-demo-workspace.md)

Prove the packaged app can load a real account before adding QR creation. (basis: Brief §§6, 8 and 9. This first round trip uses the foundation decisions)

**Done when:** A fresh local start shows an empty Free workspace. The separate sample workspace labels synthetic history and includes a paused code. A saved display name survives container recreation with the same volume. Health checks leave data unchanged and unknown routes give the correct errors.

- [x] Build it: `/develop persistent demo workspace`
- [x] Verify it: `/check verify persistent demo workspace` ([evidence](../specs/0005-persistent-demo-workspace/verify.md))
- [x] Test it: `/test persistent demo workspace` ([regression results](../specs/0005-persistent-demo-workspace/test-results.md))
- [x] Review it (current model): `/check review persistent demo workspace` ([blocked findings](../reviews/2026-12-20-feat-persistent-demo-workspace.md#current-model-follow-up-review))
- [x] Document it: `/document` ([changelog](../../CHANGELOG.md#unreleased) and [operating instructions](../../README.md#demo-workspace))
