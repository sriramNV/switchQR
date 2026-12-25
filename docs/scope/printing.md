# Print once and change the destination

[SwitchQR scope](index.md) · The first usable release ends with the original file test.

## First release

<a id="static-website-qr"></a>

### 6. Static website QR · done

Let a guest enter a URL on `/`, compare Static and Editable, and download a working code without signing in. Explain why a printed Static code cannot change. (basis: Brief §§2, 4 and 9. A real download is the shortest path to a useful result)

**Done when:** Static is the default. PNG at 512, 1024 or 2048 px and SVG decode to the entered URL without an API or database. PNG defaults to 1024 px. The preview preserves a four module clear margin and handles missing or invalid input. Switching to Editable clears the Static preview and blocks download. Both mode descriptions remain visible without demo access.

- [x] Design it (spec): [0006 Static website QR](../specs/0006-static-website-qr.md)
- [x] Build it: [Generator](../../apps/web/components/static-qr-generator.tsx) · [Encoder](../../apps/web/lib/qr-encoder.ts)
  - [x] Validate the address, handle mode changes and generate a local 1024 px PNG (AC-1 through AC-4).
  - [x] Add SVG and PNG sizes, discard stale exports and recover from errors (AC-2 through AC-5).
  - [x] Update homepage checks and cover file decoding, privacy and accessibility (AC-1 through AC-5).
- [x] Verify it: [Static website QR verification](../specs/0006-static-website-qr/verify.md)
- [x] Test it: [Browser checks](../../tests/static-qr/static-qr.test.mjs) · [Regression results](../specs/0006-static-website-qr/test-results.md)
- [x] Review it with a fresh model: [Approved](../reviews/2026-12-22-feat-static-website-qr.md#independent-followup-generator-5b9c389)
- [x] Document it: [Changelog](../../CHANGELOG.md#unreleased) · [Operating instructions](../../README.md#static-website-qr)
- [x] Reconcile scope and evidence: [Web guide](../../apps/web/AGENTS.md) · [Project guide](../../AGENTS.md)

<a id="editable-draft-and-demo-entry"></a>

### 7. Editable draft and demo entry · in progress

Keep an eligible website draft through login or signup. Make demo entry explicit and ask for confirmation on return. (basis: Brief §4)

**Done when:** The visitor sees the restored draft and a clear demo badge without a password prompt. Preview downloads stay blocked until creation. Completion, abandonment and expiry clear the draft.

- [x] Design it (spec): [0007 Editable draft and demo entry](../specs/0007-editable-draft-demo-entry.md) · [Acceptance criteria](../specs/0007-editable-draft-demo-entry.md#requirements) · [Build plan](../specs/0007-editable-draft-demo-entry.md#build-plan)
- [x] Build it: `/develop editable draft and demo entry`
  - [x] Carry one eligible address through explicit demo entry and return for confirmation (AC-1 through AC-3).
  - [x] Handle expiry, abandonment, failed requests, session changes and hosted exclusion (AC-4, AC-5).
  - [x] Cover both paths, Static privacy and accessible layouts in browser and packaged checks (AC-1 through AC-6).
- [x] Verify it: [Editable draft and demo entry verification](../specs/0007-editable-draft-demo-entry/verify.md)
- [x] Test it: [Unit and browser checks](../../tests/editable-draft/editable-draft.test.mjs)
- [x] Review it with a fresh model: `/check review editable draft and demo entry` · [findings](../reviews/2026-12-25-main-3.md)
- [x] Document it: /document editable draft and demo entry
- [x] Reconcile scope and evidence: /sync

### 8. Create an editable code · planned · needs a decision

Let Anita name her code **Table menu** and save it once. The QR encodes a stable address under the configured origin, separate from the destination. (basis: Brief §§2, 4, 6 and 7. Concurrent creation and slot allocation share one limit)

**Done when:** One confirmation issues one `/r/:slug` even on retry. Only valid HTTP or HTTPS targets are saved. Unsafe or looping targets are rejected without fetching them. Three retained Free codes fill the quota even when paused. A fourth draft survives refusal. PNG and SVG encode the same link and carry a demo warning in the export flow.

- [ ] Design it (spec): `/architect create an editable code`

### 9. Public redirects and recorded scans · planned · needs a decision

Open the saved destination directly for signed out visitors. Keep forwarding independent of billing and of failures to record a scan. (basis: Brief §7 and RFC 9110 and 9111. The counting rule comes from the brief)

**Done when:** Active links return `302` with `Cache-Control: no-store`. Each active GET increments the daily UTC total once, including concurrent requests. HEAD, previews, downloads and health checks add none. A count failure leaves forwarding intact and reports the error without sensitive data. Unknown links return 404 and storage outages return a temporary error.

- [ ] Design it (spec): `/architect public redirects and recorded scans`

### 10. Find a saved code · planned · needs a decision

Give the owner a small My QR codes list with a create action and a way back to the editor after restarting. (basis: Brief §§3, 4 and 9. A small owner list makes the first release reusable)

**Done when:** The empty state leads to creation. The list shows only the current account’s editable codes, their status, usage and totals. A second demo account cannot open or change them.

- [ ] Design it (spec): `/architect find a saved code`

### 11. Change a printed destination · planned · needs a decision

Show the permanent address beside the current and proposed destinations. A failed save leaves the last working destination in place. (basis: Your week one success measure and brief §§4, 7 and 9. This is the first release test)

**Done when:** Decode the first download once. A visitor who is signed out reaches A. Save B, recreate the app with its data and open the same decoded URL again. It reaches B, the count rises by exactly two across both visits and the original file stays untouched.

- [ ] Design it (spec): `/architect change a printed destination`
