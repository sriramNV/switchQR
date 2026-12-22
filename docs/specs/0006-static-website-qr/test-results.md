# Static website QR regression results

## Review fixes on 2026-12-21

**Passed.** `pnpm run test:export` reported 46 passes with no failures or skips, including 24 [Static QR checks](../../../tests/static-qr/static-qr.test.mjs). Three new checks cover a joined Unicode sequence at 360, 768 and 1440 px, enlarged preview recovery from Blob URL creation and image decoding failures, and a pending export that resolves after the generator unmounts. That last check failed before the fix: the late export triggered one download. `pnpm run lint`, `pnpm run format:check` and `pnpm run typecheck` also passed.

The run used the working tree on `feat/static-website-qr` at `477c43ae00f81252cac7052243b48e367df84be6` plus uncommitted changes. Git blob IDs were `df831b8` for the generator, `e828974` for the encoder, `fbc3964` for the stylesheet and `68f80f6` for the browser tests. Browser checks ran on Windows with Node.js 24.24.0, pnpm 10.32.1, Playwright 1.58.2, Chromium 145.0.7632.6 and jsQR 1.4.0. The workspace and packaged suites from the earlier run below were not rerun.

## Earlier local run on 2026-12-21

**Passed.** The final suites reported 129 passes with no failures or skips. The total counts the 15 Static QR checks once, within the export suite.

[Scope item 6](../../scope/printing.md#static-website-qr) covers [AC-1 through AC-5](../0006-static-website-qr.md#requirements). The [manual observations](verify.md) are separate.

The run used the working tree on `feat/static-website-qr` at `477c43ae00f81252cac7052243b48e367df84be6`. Git blob IDs were `905550a` for the encoder, `329e1f9` for the generator and `b48f97c` for the [browser tests](../../../tests/static-qr/static-qr.test.mjs).

Windows ran Node.js 24.24.0, pnpm 10.32.1, Playwright 1.58.2, Chromium 145.0.7632.6 and jsQR 1.4.0. The sandbox could not resolve pnpm from the registry. The host ran the pinned version.

| Command | Result |
| --- | --- |
| `pnpm install --frozen-lockfile` | Passed. Dependencies were current. pnpm reported ignored esbuild scripts. |
| `pnpm run lint`, `pnpm run format:check`, `pnpm run typecheck`, `pnpm run build` | Passed |
| `pnpm run test` | 42 passed |
| `node --test tests/static-qr/static-qr.test.mjs` | 15 passed after the two test corrections below |
| `pnpm run test:export` | 37 passed on the final run, including all 15 Static QR checks |
| `pnpm run test:packaged` | 23 local PostgreSQL tests and 27 package tests passed with Docker Engine 29.9.2 and Compose 5.6.1 |

## Browser coverage

Chromium used the exported homepage on loopback without an API or database.

* **AC-1** covers the default mode, explanations, retained input and disabled download in Editable mode. A delayed Static preview stays hidden with both an absent demo marker and a simulated 204 response.
* **AC-2 and AC-3** cover invalid addresses, capacity recovery and the four module margin. jsQR decoded a screenshot of the preview, all three PNG sizes and SVG to the same trimmed address, preserving case, Unicode, escaping, query and fragment. The dense Unicode file decoded at its original 512 px.
* **AC-4** covers offline generation and downloads, network requests, console, location, cookies, web storage, IndexedDB and Cache Storage. Simulated export delays exercise changes to the address, mode, format and size.
* **AC-5** covers keyboard access, linked errors, focus, both themes and overflow at 360, 768 and 1440 px. Simulated failures exercise live alerts, retry, temporary URL cleanup and a failed PNG conversion that finishes during a newer download.

## Initial failures and corrections

The first `pnpm run test:export` passed 35 of 37 tests. Both failures came from new assertions. Chromium reported local `blob:` image reads as requests. The offline check now rejects every other protocol. jsQR missed the version 1 symbol at 512 px but decoded the same PNG at 384 px. The decoder can now sample at 384 px while the tests still measure dimensions and margins on the original pixels. Application code was unchanged.

Docker Desktop was started for the local package run. The hosted image check ran locally. Hosted service integration remains pending.
