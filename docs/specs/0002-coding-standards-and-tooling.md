# 0002. Coding standards and tooling

**Date**: 2026-12-18
**Status**: Accepted

## Summary

SwitchQR checks all three workspaces from the repository root with one pinned toolchain and one lockfile. Local development serves the exported website and health endpoint on loopback. The same root checks run in lifecycle CI.

## Context

[Foundation item 2](../scope/foundation.md#coding-standards-and-tooling) captured conventions from the runnable scaffold and supplied the development commands required by the [build brief](../SwitchQR-build-brief.md#required-handover). This retrospective records the implementation and evidence behind its existing closure at `bf1497f` on the foundation in [spec 0001](0001-stack-and-architecture.md).

## Requirements

* **AC-1**. The root and workspace guides match the manifests, commands, output paths and strict TypeScript configuration. The pinned Node and pnpm versions install from the single frozen lockfile in a clean workspace without modifying it.
* **AC-2**. From the root, `pnpm dev` builds and serves the homepage and `/health` on loopback by default. Root lint, formatting and type checks pass on the workspace and reject explicit `any`, unformatted code and incompatible assignments respectively.
* **AC-3**. Standalone web and API builds produce the static homepage and both server entry points from absent outputs. CI provisions the pinned toolchain, frozen dependencies and Chromium on pushes and pull requests. It runs the root scripts for lint, formatting, types, configuration tests, workspace build, export and packaged checks. The owner initiates each lifecycle phase separately.

## Decision

Use the root [pnpm scripts](../../package.json), [ESLint rules](../../eslint.config.mjs), [Prettier settings](../../.prettierrc.json) and [strict TypeScript base](../../tsconfig.base.json). Keep the dev listener on loopback in the [development launcher](../../scripts/dev.mjs). Keep the two container entry points listening on all interfaces within the container. Run standalone build fixtures with fresh outputs and use a pnpm store on the checkout drive on Windows. The [lifecycle workflow](../../.github/workflows/lifecycle.yml) invokes the local gates.

## Options considered

Options considered were not documented at decision time.

## Build plan as implemented

1. Audit the scaffold and align the root, web, API and shared guides with the pinned workspace (AC-1).
2. Add the development launcher, lint, format and strict type scripts, and verify their success and failure cases (AC-2).
3. Add independent build fixtures with absent outputs and run the root checks in lifecycle CI (AC-3).

## Rationale

Root commands give developers and CI the same checks. Fresh build fixtures demonstrate that the standalone commands actually generate their outputs. Keeping the Windows fixtures on the checkout drive gives offline installs access to the existing pnpm store.

## Consequences

The local gate run needs Docker and Playwright Chromium. The development launcher rebuilds on each invocation and requires restarting to pick up edits. CI configuration can be inspected locally, and actual GitHub Actions and hosted service results require their respective environments.

## Evidence

See the [verification checklist](coding-standards-and-tooling/verify.md), [Feature 2 receipt](../workflow/2.json), [review findings](../reviews/2026-12-18-feat-workflow-automation-11b1a7c6-0.md) and [final independent review](../reviews/2026-12-18-feat-workflow-automation-11b1a7c6-2.md).
