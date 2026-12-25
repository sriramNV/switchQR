# 0007. Editable draft and demo entry

**Date**: 2026-12-22

**Status**: Accepted

## Summary

You can take a website address through demo login or signup and review it back in the generator. The browser keeps one draft in the same tab for up to 15 minutes. Entering the demo never creates a link or unlocks a download.

## Context

[Print journey item 7](../scope/printing.md#editable-draft-and-demo-entry) connects the [Static generator](0006-static-website-qr.md) to the [local workspace](0005-persistent-demo-workspace.md). Today the generator keeps the address in memory when you change modes. The ordinary demo links open a workspace chooser and leave the generator behind.

The [brief, sections 3 and 4](../SwitchQR-build-brief.md) calls for a return to the previous task and a separate confirmation. An address can contain private query values. The visitor needs to know when it will leave the form, which workspace they will enter and whether anything has been saved.

## Requirements

As a guest, I want to review the address I entered after choosing a demo account so I can catch a mistake before it becomes a printed link.

* **AC-1. Eligible input.** Only an explicit login or signup action in Editable Website mode can carry a valid address. Invalid input stays visible with a linked error. Typing, switching modes and ordinary demo navigation never store or send the field.
* **AC-2. Explicit entry.** Both routes show **Demo only** and require **Enter demo workspace** to enter the personal Free workspace. There are no password fields, simulated provider logins or automatic session changes. Ordinary personal and sample entry still work independently.
* **AC-3. Review.** Return to `/` in Editable mode with the exact trimmed address, its host, the demo badge and a separate confirmation prompt. The visitor can correct or discard it. The preview stays illustrative. Entry, confirmation, repeated clicks and refresh issue no code, download or scan.
* **AC-4. Lifetime.** Complete the transfer once. Cancellation, abandonment, invalid data and expiry clear the draft. Reloading the entry screen preserves an eligible draft without extending its lifetime. History navigation cannot revive a discarded or completed transfer.
* **AC-5. Recovery and isolation.** Storage or service failure gives a recovery action. An absent session or a different workspace cannot unlock review. Hosted delivery exposes no demo entry. Static generation still works without an API.
* **AC-6. Access.** The entire flow works by keyboard with visible focus, announced errors and status, reduced motion and no horizontal overflow in both themes at 360, 768 and 1440 px.

## Options considered

| Choice | Benefit | Cost |
|---|---|---|
| Keep the form mounted during entry | No browser storage | A full page load or refresh loses the address |
| Use `sessionStorage` for the transfer | Survives navigation and refresh in the original tab | Scripts on the same origin can read it and cleanup needs a deadline |
| Keep a temporary server record | Can resume on another device | Sends a private address before confirmation and needs anonymous ownership and deletion rules |

## Decision

Use one temporary browser record for the journey from `/` through `/login/` or `/signup/` and back to `/`. Both exported pages share one demo entry view. Reuse the existing demo session and workspace operations. Keep the ordinary `/demo/` chooser and its `/workspace/` destination unchanged.

## Rationale

One tab is enough to finish a local demo. A fixed 15 minute window allows a short interruption without tying the draft to the eight hour demo session. Consuming the record on return limits how long a full address is available to other pages. The personal workspace starts empty and leaves the sample records alone.

## Feature design

### Start and entry

In [the generator](../../apps/web/components/static-qr-generator.tsx), reuse the availability check from [DemoEntryLink](../../apps/web/components/demo-entry-link.tsx). Only a `204` enables demo actions. Keep both mode explanations and the disabled Editable download visible without it. A plain visit starts in Static. Switching to Editable keeps the current field in memory and invalidates any pending Static render or export.

Show **Demo only**, **Sign up** and **Log in** beside the Editable action. Explain before either action that continuing keeps this website address in this tab for up to 15 minutes and that private links should be avoided. Only these buttons opt the displayed value into an Editable draft. Reuse [validateAddress](../../apps/web/lib/qr-encoder.ts) on submission and restoration. Require an absolute HTTP or HTTPS address with a host and no credentials. Preserve Unicode, query and fragment. Static QR capacity does not limit the destination. Never fetch it.

Write the draft before navigating in the same tab. Use fixed paths and replace the current history entry on departure and return. Ignore any supplied return URL. Both entry pages identify the personal workspace, explain that local records are shared and that entering replaces the current demo session, and offer **Enter demo workspace** and **Cancel**. No destination appears on these screens. Without a matching draft, offer a fresh start at `/` and the ordinary chooser where available. Never submit on page load.

### Data and lifetime

The web app owns one optional `sessionStorage` key, `switchqr.editable.website.v1`. All fields below are required. The key fixes Website and Editable. There is no owner, token, name, design, image, confirmation or database relationship in this record.

| Field | Type and source |
|---|---|
| `destination` | String from the validated, trimmed field |
| `startedAt` | Integer epoch milliseconds from `Date.now()` at the original action |
| `stage` | `login` or `signup` from the button, then `returning` only after successful personal entry |

Parse as unknown. Reject malformed JSON, extra or missing fields, unexpected types, invalid addresses, wrong stages and future timestamps. Use one web setting for the lifetime, initially 900000 ms. Require age strictly less than that value on every read and before acting on an asynchronous result. No retry or reload resets the clock.

| Event | Transition |
|---|---|
| Valid start | Write one fresh record for the selected route. Keep the field and stay on the generator if the write fails. |
| Matching entry page | Keep the record through reload and retry. On explicit entry, accept only a successful personal response, update the stage and return home. |
| Home with `returning` | Check demo availability and the current workspace before displaying anything private. For a personal session, remove the record and restore it once into the generator in memory. |
| Review | Keep edits only in memory until confirmation, discard or the original deadline. Refresh starts fresh. A change cancels any pending confirmation. |
| Cancel, discard, leave the flow, sign out or switch workspace | Remove only this key and clear review state. Discard returns to an empty generator. Switching to Static ends the transfer but retains the visible field in memory per spec 0006. |
| Invalid, missing or expired transfer | Never restore it. Remove any unusable record, explain the loss on an attempted return or entry, and offer a fresh start. An ordinary visit without a record needs no alert. |

Check the route and stage at startup and on history restoration. Clear leftovers on unrelated SwitchQR pages. Schedule expiry while active and recheck on focus and `pageshow` before revealing a restored view. Clear sensitive review state on page exit. A closed or suspended tab cannot run cleanup reliably. When execution resumes, reject stale data before rendering it. Never use a URL, cookie, server, analytics, logs or `localStorage` as a fallback.

### Session and review

Use [the existing client](../../apps/web/lib/demo-api.ts) and [shared contracts](../../packages/shared/src/index.ts) with same origin credentials and no caching. Validate the response fields used for decisions. The marker indicates availability only.

| Request | Input and authority | Result and recovery |
|---|---|---|
| `GET /api/demo/session` | Public, no body | `204` enables demo UI. A missing marker hides entry. A temporary failure allows retry without exposing the draft. |
| `POST /api/demo/session` | Explicit button, checked Origin, only `{ "workspace": "personal" }` | `200` with personal workspace and profile rotates the server cookie. Reject invalid input or origin (400 or 403). On 503 or network loss keep the unexpired draft for manual retry. |
| `GET /api/workspace` | Server session cookie, no owner parameter | `200` supplies workspace kind and profile. On 401 offer explicit reentry before expiry. On sample or malformed success discard the transfer. On temporary failure retry the read. |

On 401 during return, keep the unexpired record hidden. Only **Log in again** changes its stage to `login` and opens `/login/`. Once the record has been consumed, session loss or a workspace change ends review and clears the field. Hide review during a session recheck. A temporary failure offers **Try again** or **Discard draft**. A marker retry must bypass the cached availability result.

Disable duplicate submissions while pending. Announce progress and allow cancellation. Ignore late results after cancellation, expiry, navigation or newer input. A lost response may have changed the session. Never infer success or repeat a POST automatically. If storage becomes inaccessible, stop restoration, explain how to restart and retry removal when accessible.

On return, ask **Use this destination for your editable QR?** Offer **Confirm destination** and **Discard draft**. Recheck the current personal session before confirmation and after a tab change. Confirmation completes review locally. Clear the draft and show **Destination confirmed. No QR code has been created.** Keep **Illustrative preview**, disable download and omit enlargement. No creation request, key, slug or quota reservation belongs here.

### Value sourcing

| Display or action | Source |
|---|---|
| **Demo only** and **Personal workspace** on review | Successful marker and current `GET /api/workspace` with `workspace === 'personal'` |
| Editable field and destination host | Restored `destination`, then current input. Show `new URL(value).host` as text only for a valid value. |
| Time remaining | Original `startedAt` plus the configured lifetime minus current browser time |
| Format and size on return | Generator defaults of PNG and 1024 px. Export stays disabled without a saved code. |
| Confirmation and errors | Current button action, validation result, storage failure or request status. Use fixed messages without raw response details. |

Follow [design.md](../../design.md). Reuse the field, badge, notice, button and panel components. Focus the review heading on return and the first invalid field on correction. Announce progress and failures without repeating the URL. Use wrapping text, 44 px controls and the existing mobile form, preview and action order.

### Boundaries and recovery

Add the two demo routes to the hosted [hidden paths](../../apps/api/src/bootstrap.ts) alongside `/demo` and `/workspace`, including direct index requests. Keep private content out of exported HTML and the sitemap. A browser record grants no rights. The server remains responsible for identity and eventual creation checks. No new API, package, environment variable, database change or migration is required.

### Critical test scenarios

| Criteria | Planned evidence |
|---|---|
| AC-1, AC-2 | Check empty, malformed, credentialed and unsupported addresses. Inspect storage and requests during typing, mode changes and ordinary demo entry. Exercise both entry routes and verify the POST body contains only the workspace. |
| AC-2, AC-3 | In the packaged demo, carry a Unicode URL with query and fragment through both routes. Check the exact field, host and badge. Correct, confirm twice and reload. Compare codes, usage and scan totals before and after. Observe no QR file or destination request. |
| AC-3, AC-4 | Control the browser clock just before and at 15 minutes. Reload during entry, delay a response beyond expiry, cancel, discard, switch modes and use Back and Forward. Check removal and that other storage keys survive. |
| AC-4, AC-5 | Inject corrupt records and denied storage. Exercise 401, 403, 503, lost responses, a server restart and a sample switch in another tab. Verify safe retry or restart, no automatic submission and no stale review. |
| AC-1, AC-5, AC-6 | Check the export without an API, hosted route rejection including direct index files and ordinary demo navigation. Repeat with keyboard, reduced motion, both themes and all three widths. |

## Build plan

1. [x] Connect one valid Editable website through signup, explicit personal entry and return to local review. Include the deadline, one time consumption, marker and hosted exclusion from the start (AC-1, AC-2, AC-3, AC-4, AC-5).
2. [x] Share the entry view with login. Complete cancellation, correction, retry, session changes, expiry and history handling. Apply focus and status behavior (AC-1 through AC-6).
3. [x] Extend the export, demo and packaged checks for both paths, privacy, clock boundaries and accessibility. Keep the existing Static and workspace regressions in the root test commands (AC-1 through AC-6).

## Consequences

The address stays on the device. Browser storage restrictions can prevent transfer, and refreshing after review loses the unsaved field. A duplicated tab may inherit a copy. The deadline and session checks apply to each copy. The web maintainer can roll back by removing the draft actions and routes and clearing the versioned key. Existing personal and sample records need no repair.

## Follow-up

Item 8 owns naming, safe destination checks, quota handling, creation and exports. Its **Create editable QR** action will replace the local confirmation and require a fresh explicit choice. Preserve unsaved input on refusal and clear it on successful creation. Hosted authentication remains pending under item 24.
