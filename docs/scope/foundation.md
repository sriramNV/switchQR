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

**Spec** [0002. Coding standards and tooling](../specs/0002-coding-standards-and-tooling.md) is accepted. It records the decision retrospectively because the original work started with `/audit` and skipped `/architect`.

**Code** [Root scripts](../../package.json), [ESLint](../../eslint.config.mjs), [Prettier](../../.prettierrc.json) and [SwitchQR checks](../../.github/workflows/lifecycle.yml).

**Evidence** All eight [local checks](../specs/coding-standards-and-tooling/verify.md) passed. The [independent review](../reviews/2026-12-18-feat-workflow-automation-11b1a7c6-2.md) confirmed both original findings were resolved. On 19 December 2026, [GitHub Actions](https://github.com/sriramNV/switchQR/actions/runs/50453598534) passed all 44 tests on `main` at `5ec451b`.

- [x] Capture conventions and tooling: `/audit`
- [x] Build it: `/develop coding standards and tooling`
- [x] Verify it: `/check verify coding standards and tooling`
- [x] Test it: `/test coding standards and tooling`
- [x] Review it (fresh model): `/check review coding standards and tooling`
- [x] Document it: `/document coding standards and tooling`

### 3. Data model · planned · needs a decision

Keep the public short name (slug) separate from the internal record ID. Give each editable code one owner and a permanent identity. (basis: Brief §§2, 6 and 7. Identity and ownership underpin every later change)

**Done when:** Ownership, unique slugs, saved designs, changes, plan rights, selected slots and daily UTC totals survive restart. Slugs are never reused. Static content stays outside storage.

- [ ] Design it (spec): `/architect data model`

### 4. Design system · planned · needs a decision

Use English and aim for WCAG 2.2 AA. Put the real QR preview and the next action first. Keep the visual direction in §5. (basis: Your accessibility choice, brief §5 and WCAG 2.2. The target is distinct from a completed audit)

**Done when:** The shared controls support keyboard use, visible focus, contrast, reduced motion, clear errors and 44 px touch targets. Forms and previews work at 360, 768 and 1440 px.

- [ ] Design it (spec): `/architect design system`

## Skeleton

### 5. Persistent demo workspace · planned

Prove the packaged app can load a real account before adding QR creation. (basis: Brief §§6, 8 and 9. This first round trip uses the foundation decisions)

**Done when:** A fresh local start shows an empty Free workspace. The separate sample workspace labels synthetic history and includes a paused code. A saved display name survives container recreation with the same volume. Health checks leave data unchanged and unknown routes give the correct errors.

- [ ] Build it: `/develop persistent demo workspace`
