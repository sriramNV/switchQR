# Design system verification

## Merge checks on 20 December 2026

On Windows with Node.js 24.24.0 and pnpm 10.32.1, the uncommitted `feat/design-system` tree based on `c585a69` passed `pnpm run lint`, `pnpm run format:check`, `pnpm run typecheck`, `pnpm run test`, `pnpm run build`, `pnpm run test:export` and `pnpm run test:packaged`. The local runs passed 33 unit and SQLite checks, 22 export checks, 23 PostgreSQL checks and 27 packaged checks.

The owner approved the feature and deferred the unselected radio focus issue recorded in the [review](../../reviews/2026-12-20-feat-design-system.md). Workspace rendering and encoded QR behavior remain pending for their respective features.

## Earlier local evidence

Revision `c585a69` with the earlier uncommitted design system changes. Windows, Node.js 24.24.0, Next.js 16.2.6, Playwright 1.58.2 with installed Microsoft Edge.

`node node_modules/next/dist/bin/next build` from `apps/web` passed. Static export includes `/` and `/design-system/`.

`node tests/design-system/design-system.test.mjs` with `SWITCHQR_BROWSER_EXECUTABLE` pointing to installed Edge passed all 10 checks. The test built the export first. Browser checks covered both themes, contrast, layout at 360, 768 and 1440 px, placeholder preview, disabled download, labels, errors, target sizes, keyboard focus, dialog focus restoration and reduced motion.

## Local evidence after review repairs

Revision `c585a69` with uncommitted design system changes on 20 December 2026. Windows, Node.js 24.24.0, Next.js 16.2.6, Playwright 1.58.2 with Chromium.

`node --test tests/design-system/design-system.test.mjs` built the static export with `pnpm run build:web` and passed all 14 checks. The checks covered both themes, contrast, layout at 360, 768 and 1440 px, placeholder preview, disabled download, control labels, hints and errors, disabled choices, target sizes, keyboard focus, field and choice keyboard behavior, Enter keeping the Static destination local with JavaScript on and off, dialog focus restoration, dialog focus wrapping past a disabled RadioGroup and following the checked member of an enabled RadioGroup after arrow selection, skipping inert, hidden and negative tabindex controls, dialog controls staying inside an enclosing form, the gallery title and reduced motion.

`pnpm run test:export` passed all 22 checks. `pnpm run test:packaged` passed all 23 PostgreSQL checks and all 27 packaged checks, including the homepage and recovery heading assertions.

## Remaining evidence

AC-1 workspace rendering and AC-2 and AC-6 actual encoded QR behavior remain unverified. The current slice provides a generator shell and placeholder. The spec assigns QR encoding and account operations to later features. Verify these parts when those surfaces exist. The browser checks confirm placeholder styling, not an encoded QR quiet zone or unchanged encoded data.

## Owner reported manual checks

The owner reports all seven manual checks passed on `/` and `/design-system/`. These covered both themes, layouts at 360, 768 and 1440 px, visible keyboard focus, dialog focus containment and Escape with focus restoration, reduced motion, and the labeled placeholder with download disabled. Browser and OS versions were not reported. This attestation covers the current shell only.
