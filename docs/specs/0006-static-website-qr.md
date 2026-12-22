# 0006. Static website QR

**Date**: 2026-12-21

**Status**: Accepted

## Summary

Guests can enter a website address and download a working QR without an account. The browser generates the image locally. A printed Static code always contains the original address.

## Context

[Scope item 6](../scope/printing.md#static-website-qr) starts the first usable journey. The homepage currently shows foundation controls and a placeholder. [The brief](../SwitchQR-build-brief.md) defines the generator behavior, and [the design system](0004-design-system.md) defines its visual rules.

## Requirements

* **AC-1**. A signed out visitor opens `/` with Static selected. Both mode descriptions remain visible even when demo entry is unavailable. Static explains that the printed address is fixed. Editable shows **Free account required** and explains that the destination can change after printing. Selecting Editable immediately clears the Static image and disables download.
* **AC-2**. In Static mode, a valid HTTP or HTTPS address that fits the QR produces a dark on white preview with at least four modules of clear space on every side. Empty input shows a neutral placeholder. Invalid input, unsupported schemes and capacity errors show a linked message and prevent download.
* **AC-3**. PNG defaults to 1024 × 1024 pixels and offers 512 and 2048. SVG is scalable. Every exported image decodes to the same validated address shown in the preview. The action reads **Download QR** and the page advises **Test before printing**.
* **AC-4**. Static generation and download work with the API and database unavailable. The entered address stays in browser memory and never appears in requests, logs, analytics, URL parameters or persistent storage. Changing the address, mode, format or size invalidates pending exports.
* **AC-5**. Keyboard users can reach all controls and see focus and errors. At 360, 768 and 1440 px the page has no horizontal overflow. Light and dark themes preserve QR contrast. A renderer or export failure shows a retry message without losing the input.

## Decision

Generate entirely in a client component on the exported homepage using the planned `qr-code-styling` library. Keep the renderer behind a small browser adapter so tests can verify payloads and export behavior. No server endpoint or database migration is needed.

## Feature design

### Input and state

Use a controlled URL field and local component state. Trim surrounding whitespace, then require a literal `http://` or `https://` prefix (case insensitive) and a nonempty authority. Reject internal whitespace, control characters and backslashes before parsing with the browser URL parser. Require a hostname and reject credentials. Retain the validated trimmed string exactly as the encoded value, including Unicode, query and fragment. Do not fetch the destination. Treat parser failures and renderer capacity failures as separate errors. Do not silently add a scheme.

Represent the Static preview as empty, invalid, rendering, ready or failed. Each address or mode change starts a new revision. Clear the previous image immediately and ignore all results and errors from earlier revisions. Keep the field value in memory when switching modes. On return to Static, validate the current value and render it again if valid.

Enable export only in Static mode for the current ready revision. Invalidate pending exports when the input, mode, format or size changes, or the component unmounts. Recheck the export revision immediately before triggering the download and before displaying an error. Keep format and size in local state, with PNG and 1024 selected initially. SVG ignores the raster size control.

### Rendering and download

Use square modules, black on white, automatic QR version and error correction M. Use the public `getRawData('svg')` API with zero renderer margin. Parse the generated SVG and place it in a white SVG wrapper with a square viewBox of `0 0 29 29`, positioning the inner QR at `(4,4)` with width and height 21. Preserve the inner SVG coordinate system when setting its viewport. QR symbols have at least 21 modules per side, so this conservative padding preserves at least four modules without accessing private renderer fields. Use the same wrapper for preview and export.

Export SVG from the wrapper. For PNG, load the wrapped SVG from a temporary object URL into a browser image and draw it on a white canvas at the selected exact dimensions, then obtain a PNG Blob with `toBlob`. Check output type and reject null or failed output. Download using a temporary object URL and fixed filename `switchqr.png` or `switchqr.svg`. Revoke object URLs after use, including on failure. Retain the input and offer retry on current failures.

### Page and boundaries

Use the existing wordmark, navigation, panels and form controls. Lead with **Create your QR code**, mode choice and website field. Place the preview beside the form on wide screens and after it on narrow screens, followed by the download action. Show type, mode, destination summary, format and **Test before printing**. Use visible labels, associated errors and a live status for render failures. Keep the clear margin in both themes. Update `QRPreview` to distinguish the neutral placeholder from a real Static code.

In Editable mode, show a placeholder labeled **Illustrative preview**. Explain that download requires a saved Editable code. Keep both mode descriptions independent of the demo marker. Use `DemoEntryLink` to control only the demo link. Never pass the Static address to demo entry. Items 7 and 8 own draft transfer and creation.

Keep all payload handling in the browser. No server contracts, new storage, credentials, analytics or configuration are introduced. Avoid putting the address in filenames or diagnostic messages. Browser input validation is for encoding and does not assert that a destination is safe or available.

### Value sourcing

| Value | Source |
|---|---|
| Encoded payload and destination summary | Trimmed field value after URL validation |
| Preview status and export eligibility | Selected mode, current revision, validation result and renderer completion |
| Demo entry visibility | `DemoEntryLink` shows the link only after `GET /api/demo/session` returns `204` |
| Format and dimensions | Local selection, initially PNG and 1024 px; SVG uses scalable coordinates |
| Quiet zone | Fixed SVG wrapper based on the minimum QR symbol width of 21 modules |
| Download bytes and filename | Current renderer output and fixed format specific filename |
| Error message | Validation, capacity or export failure category, without the address |

### Critical test scenarios

| Criteria | Evidence |
|---|---|
| AC-1, AC-2 | Open signed out, enter a valid URL, clear it, then try malformed prefixes, backslashes, whitespace, credentials and unsupported schemes |
| AC-1, AC-4 | With the demo marker unavailable, switch to Editable from a ready Static preview and again during a delayed render. Check both explanations, the illustrative placeholder, disabled download and absent demo link. Complete the old render and confirm it cannot replace the placeholder. Return to Static and check a fresh preview of the retained address. Repeat with a `204` marker and confirm only the demo link changes. |
| AC-2, AC-3 | Decode PNG at each size and SVG independently, compare payload and inspect the quiet zone |
| AC-2, AC-3 | Build a dense URL from `https://example.org/`, 300 repetitions of `菜单` and the suffix `?lang=中文#今日`. Download the 512 × 512 PNG, check its dimensions and quiet zone, and independently decode the file. Compare the full decoded text with the original string, including the query and fragment. |
| AC-2, AC-5 | Enter `https://example.org/` followed by 4096 lowercase `a` characters. Check the capacity message and blocked download. Shorten the path and confirm the preview and download recover without reloading. |
| AC-4 | Serve the static export without an API or database. Inspect requests, console, location and storage while editing and downloading. Allow payload free demo marker requests and same origin assets. Delay a render or Blob until after input, mode, format or size changes and verify no stale download or error |
| AC-5 | Check keyboard focus, linked errors, both themes and three viewport sizes. Force renderer and export failures and retry. |

## Build plan

1. Build the path from website input to a local 1024 px PNG. Include validation, mode descriptions, preview clearing and protection against stale renders and downloads. Cover AC-1, AC-2, AC-3 and AC-4.
2. Add SVG and PNG size selection, invalidate pending exports on selection changes and handle capacity, rendering and download failures. Cover AC-2, AC-3, AC-4 and AC-5.
3. Exercise real downloads with an independent QR decoder, compare decoded values and dimensions, and check keyboard, themes and responsive layouts. Check network traffic and storage for payload leakage without an API. Update homepage and preview expectations in `tests/foundation/export.test.mjs`, `tests/foundation/package.test.mjs` and `tests/design-system/design-system.test.mjs` as needed. Cover AC-1 through AC-5.

## Consequences

The guest needs no service availability once the page and renderer are loaded. Browser rendering and download behavior require real browser checks. Static codes cannot be managed or edited after printing. Custom colors, logos, other payload types and Editable creation remain separate scope items.

## Options considered

The planned `qr-code-styling` supports browser PNG and SVG exports and leaves room for later styling. A plain QR encoder could reduce the initial bundle but would require a separate export layer and later styling work. Server generation would add a network dependency and expose the destination to the service.

## Rationale

Local generation satisfies the privacy boundary and keeps the first usable journey independent of account storage. Load the renderer on the client when needed to keep browser-only code out of the static build. Verify the pinned dependency and its license during implementation.

## References

* [QR Code Styling documentation](https://github.com/kozakdenys/qr-code-styling#readme) describes browser export methods.
* [Architecture decision](0001-stack-and-architecture.md) defines the static export boundary.
