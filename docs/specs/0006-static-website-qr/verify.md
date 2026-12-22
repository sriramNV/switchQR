# Static website QR verification

## Rerun on 2026-12-21 at 14:55 IST

**PASS.** All five [criteria](../0006-static-website-qr.md#requirements) and all homepage controls for [item 6](../../scope/printing.md#static-website-qr) passed locally. The previous AC-5 failure is resolved. After a second preview failure, **Try again** retained its 3 px focus outline. Enter alone started the third attempt and restored the preview.

Windows, Node.js 24.24.0, pnpm 10.32.1, Playwright 1.58.2, Chromium 145.0.7632.6 and jsQR 1.4.0. Branch `feat/static-website-qr`, revision `477c43ae00f81252cac7052243b48e367df84be6` with uncommitted changes. Git blob IDs were `69216d5` for the generator, `6ba1668` for the encoder, `90ed8dd` for the stylesheet and `3e529d8` for the [browser checks](../../../tests/static-qr/static-qr.test.mjs).

Both commands exited 0 without skips. `pnpm run test:export` rebuilt the web export and passed 41 checks, including 19 Static QR checks. `pnpm run test:packaged` passed 23 local PostgreSQL checks and 27 package checks with Docker Engine 29.9.2 and Compose 5.6.1. The package checks covered the homepage, assets and navigation.

Separate `node --input-type=module -` sessions served `apps/web/out` at `http://127.0.0.1:<port>/` without an API or database. The first desktop retry probe timed out during navigation on port 62357 before exercising the form. Repeating with a 20 second timeout succeeded on port 53286. The homepage returned 200 in the completed probes. The unavailable demo marker produced the expected 404. Evidence names refer to local scratch files in `static-qr-69216d5/`.

- [x] **AC-1.** Static was selected with both explanations visible. With nine scripts delayed, the address and selected size or mode and format survived startup. Switching to Editable removed the preview and disabled download even after a delayed render finished. Returning retained the address. A simulated 204 marker exposed the demo link without the address. See ports 51382 and 58690, `startup.log`, `empty.png`, `hydrated204.png` and `late404.png`.
- [x] **AC-2.** Clearing restored the neutral state. Invalid prefixes, missing authority, unsupported schemes, credentials, whitespace, a control character and a backslash produced linked errors and blocked download. Paths of 4096 and 1048576 letters produced capacity errors. Shortening restored a decodable PNG. The SVG placed the 21 unit symbol at (4,4) inside a 29 unit square. The smallest symbol had 70 white pixels per side at 512 px. See ports 62359 and 58690, `validation.log`, `capacity.png` and `offline.log`.
- [x] **AC-3.** The preview, default 1024 px PNG, 512 and 2048 px PNGs and SVG decoded to the trimmed address including case, Unicode, query and fragment. jsQR read the 1024 px PNG and SVG at 512 px and the 2048 px PNG at 768 px. Both 512 px downloads decoded at full size, including the dense Unicode example. See port 58690, `offline.log`, `first.png` and `vector.png`.
- [x] **AC-4.** Going offline before first input allowed five downloads with zero further HTTP requests. Traffic and console output contained no address marker. Location stayed unchanged. Storage and cookies were empty. Reload cleared the address. With scripts disabled, Enter sent nothing. Delayed exports after address, mode, format and size changes produced no extra download, error or retained object URL. See ports 58690, 63663 and 53289, `offline.log`, `keyboard.log` and `recovery.log`.
- [x] **AC-5.** Two simulated Blob read failures at 360 px and two serialization failures at 1440 px preserved keyboard retry. After success the retry button disappeared and Tab reached **Enlarge preview**, then **Download QR**. At 768 px, moving focus to PNG size during a delayed retry kept it there when the failure arrived. A failed PNG conversion restored download focus and keyboard retry produced the correct file. Both themes kept black modules on white with no horizontal overflow and zero transition duration under reduced motion at all three widths. See ports 63663, 53286, 59953, 53289 and 62359, `retry-after.png`, `retryDesktop.log`, `focus-moved.png`, `download-error.png` and `validation.log`.

The dense preview limitation remains. At 360 px and device pixel ratio 1, jsQR could not read the 272 px enlarged screenshot. It read the preview at ratios 2 and 3 and at 768 and 1440 px at ratio 1. The dialog fit at all widths. The spec requires decoding the downloaded dense PNG, which passed. See ports 58690 and 58189, `large360.png` and `mobile.log`. Physical scanner and hosted checks remain unverified. The [independent review](../../reviews/2026-12-21-feat-static-website-qr.md) remains unchanged.

## Rerun on 2026-12-21 at 14:44 IST

**FAIL.** Four of five [criteria](../0006-static-website-qr.md#requirements) passed for [item 6](../../scope/printing.md#static-website-qr). All homepage controls were present. AC-5 failed when a second preview attempt also failed. The earlier result below applies to a different working tree.

### Reproduce the keyboard failure

1. Serve the export on loopback without an API. In Chromium, simulate two consecutive preview failures by rejecting the first two calls to `Blob.prototype.text` after 200 ms. Allow the third call to succeed.
2. Enter a valid address. From the field, press Tab through format and size to **Try again**. The button has a 3 px focus outline.
3. Press Enter and wait for **Preview failed** to return. The address and retry button remain visible. Focus moves to `document.body` with no outline. Pressing Enter again leaves the attempt count at two. The expected result is visible focus on **Try again** so Enter can retry.
4. Press Tab once, then Enter. The third attempt succeeds with the original address.

The 360 px run on port 57516 captured `retry-before.png`, `retry-after.png` and `keyboard.log`. Two consecutive XML serialization failures at 1440 px on port 58216 also lost focus (`failure-again.png`, `retry.log`). The separate **Download QR** retry restored focus correctly.

### Local evidence

Windows, Node.js 24.24.0, pnpm 10.32.1, Playwright 1.58.2, Chromium 145.0.7632.6 and jsQR 1.4.0. Branch `feat/static-website-qr`, revision `477c43ae00f81252cac7052243b48e367df84be6` with uncommitted changes. Git blob IDs were `6ba1668` for the encoder, `b3e14c8` for the generator, `90ed8dd` for the stylesheet and `1ffa183` for the [browser checks](../../../tests/static-qr/static-qr.test.mjs).

The sandbox could not resolve pnpm from the registry or use Docker Desktop. The host ran both commands with the pinned pnpm. Both exited 0 with no skips.

* `pnpm run test:export` rebuilt the export and passed 40 checks, including 18 Static QR checks. The suite covers a successful preview retry and a failed keyboard download. It did not catch the repeated preview failure.
* `pnpm run test:packaged` passed 23 local PostgreSQL and 27 package checks with Docker Engine 29.9.2 and Compose 5.6.1. The package checks covered homepage assets and navigation. Download evidence came from the separate browser sessions below.

Independent `node --input-type=module -` sessions served `apps/web/out` without an API or database. Each homepage request to `http://127.0.0.1:<port>/` returned 200. The only browser console error observed was the expected 404 for `GET /api/demo/session` when the marker was absent. Logs and screenshots are local scratch files in `static-qr/`.

| Criterion | Result | Browser observations |
| --- | --- | --- |
| AC-1 | Pass | Static opened by default with both explanations. With nine scripts held, the typed address and 2048 px selection survived startup. Editable and SVG also survived startup. Switching to Editable removed the QR, blocked download and ignored a late render. Returning restored the address. Only demo navigation changed with a simulated 204 marker. See port 62920, `startup.log`, `hydrated404.png`, `hydrated204.png` and `late404.png`. |
| AC-2 | Pass | Clearing restored the neutral state. Malformed prefixes, an empty authority, unsupported schemes, a backslash, a control character, spaces and credentials produced linked errors and disabled download. Paths of 4096 and 1048576 letters showed capacity feedback in 15 and 323 ms respectively. Shortening recovered. The 29 unit wrapper placed the 21 unit square at (4,4). The smallest symbol had 70 white pixels on each edge at 512 px. See ports 52443 and 53843, `validation.log`, `space.png`, `capacity.png` and `offline.log`. |
| AC-3 | Pass | The preview and all four exports decoded to the trimmed string with mixed case, Unicode, query and fragment intact. PNG defaulted to 1024 px. The 512 px PNG decoded at full size, the 1024 px PNG and SVG at 512 px and the 2048 px PNG at 768 px. The dense 300 repetition PNG decoded at 512 px with 70 white pixels on each side. See port 53843, `first.png`, `vector.png` and `offline.log`. |
| AC-4 | Pass | Going offline before the first input allowed five downloads with zero additional HTTP requests. The marker was absent from traffic and console output. Location stayed unchanged, storage and cookies stayed empty and reload cleared the field. With scripts disabled, Enter sent nothing. Delayed PNG conversions after address, mode, format and size changes left no extra download, alert or object URL. See ports 53843, 57516 and 64365, `offline.log`, `keyboard.log` and `recovery.log`. |
| AC-5 | Fail | The repeated preview failure above lost visible focus. A forced PNG failure restored the 3 px outline and Enter downloaded the correct file. Both themes kept black modules on white with no horizontal overflow and zero transition duration under reduced motion at 360, 768 and 1440 px. See ports 64365 and 52443, `download-error.png`, `recovery.log`, `dark360.png` and `validation.log`. |

### Dense preview limitation

At device pixel ratio 1, the enlarged dense preview decoded at 768 and 1440 px. On a 360 px viewport, the dialog fit without overflow but jsQR could not decode its 272 px screenshot. At the same viewport width, simulated pixel ratios 2 and 3 decoded correctly. This result concerns the displayed preview. The downloaded 512 px file decoded exactly. See ports 53843 and 55787, `large360.png`, `offline.log` and `mobile.log`. Physical scanner and hosted checks remain unverified. This run did not change the [review verdict](../../reviews/2026-12-21-feat-static-website-qr.md).

## Rerun on 2026-12-21 at 11:47 IST

**PASS.** All five [criteria](../0006-static-website-qr.md#requirements) and all homepage controls for [item 6](../../scope/printing.md#static-website-qr) passed locally. The previous AC-5 failure is resolved. Chromium generated the first preview offline with zero new requests. No retry or reload was needed.

Windows, Node 24.24.0, pnpm 10.32.1, Playwright 1.58.2, Chromium 145.0.7632.6 and jsQR 1.4.0. Branch `feat/static-website-qr`, revision `477c43ae00f81252cac7052243b48e367df84be6` with uncommitted changes. Git blob IDs for the encoder, generator and browser checks were `905550a`, `329e1f9` and `84ef82d` respectively.

`pnpm run test:export` exited 0 with 34 passes and no skips, including 12 [Static QR checks](../../../tests/static-qr/static-qr.test.mjs). It rebuilt the export with `pnpm run build:web`. Separate Playwright sessions using `node --input-type=module -` served `apps/web/out` on loopback without an API or database. Each homepage GET returned 200. Evidence names below refer to local scratch files in `rerun/`.

- [x] **AC-1.** On `http://127.0.0.1:50132/`, Static was selected with both explanations visible. Switching to Editable cleared the image, showed the illustrative placeholder and disabled download. The field survived switching back. With the demo marker absent (404) and simulated (204), a delayed render never replaced the placeholder. Only demo navigation changed. See `ui.log`, `switched-404.png` and `after-render-204.png`.
- [x] **AC-2.** Clearing restored the neutral state. Malformed prefixes, unsupported schemes, backslashes, spaces, credentials and a 4096 character path produced linked errors and blocked download. Shortening restored the preview. The mixed case sample had over six clear modules per side in the preview and exports. See `validation.png`, `capacity.png` and `offline.log`.
- [x] **AC-3.** On `http://127.0.0.1:58720/`, the preview, all three PNG sizes and SVG decoded to the trimmed address including Unicode, query and fragment. PNG defaulted to 1024 px. jsQR read the 1024 px PNG and SVG at 512 px and the 2048 px PNG at 768 px. Both 512 px files decoded at their original size, including the dense sample with 300 repetitions and 70 white pixels per edge. See `first-offline.png`, `vector.png` and `offline.log`.
- [x] **AC-4.** Disconnecting before the first input worked with both marker responses, including when further script loads were blocked. All five offline downloads succeeded. No address appeared in traffic, console or location. Storage, cookies, IndexedDB and caches were empty. Reload cleared the field. Delayed exports after address, mode, size and format changes produced no extra download, error or retained object URL. See `offline.log` and `recovery.log`.
- [x] **AC-5.** On `http://127.0.0.1:61031/`, forced serialization and PNG conversion failures retained the input and recovered on retry while offline. Keyboard navigation showed 3 px focus outlines. At 360, 768 and 1440 px, both themes had black modules on white with no horizontal overflow. Reduced motion passed in the export suite. See `renderer-ok.png`, `export-retry.png`, `ui.log` for layout and `recovery.log` for the separate paper and module color readings.

The only console error was the expected 404 for the unavailable demo marker. Docker packaging remains unchecked because the Docker Desktop Linux engine pipe was unavailable. Hosted checks remain pending.

## Earlier run on 2026-12-21

**FAIL on 2026-12-21.** Four of five [criteria](../0006-static-website-qr.md#requirements) passed. All [item 6](../../scope/printing.md#static-website-qr) controls were present on `/`. AC-5 failed when the browser could not load the renderer on the first attempt.

### Reproduce the failed retry on the earlier build

1. Open the exported homepage in a fresh browser context. Wait for the page to load before entering an address.
2. Take the browser offline and enter a valid address. The first request for the QR script fails with `net::ERR_INTERNET_DISCONNECTED`. The page shows **Preview failed** and retains the input.
3. Restore connectivity. Confirm that a separate GET for the script returns 200. Activate **Try again** twice. Expect a fresh preview and an enabled download.
4. Both attempts left the preview empty and download disabled. The browser made no second script request. Editing the address also failed. Reloading cleared the field. Entering the same address after reload succeeded.

Playwright reproduced this on `http://127.0.0.1:51738/` with a simulated 204 demo marker. Aborting only the first renderer request on `http://127.0.0.1:49978/` with the marker absent gave the same result. Local evidence includes `retry.log`, `restored-2.png`, `recovery.log` and `chunk-retry2.png`.

### Local run

Windows, Node 24.24.0, pnpm 10.32.1, Playwright 1.58.2, Chromium 145.0.7632.6 and jsQR 1.4.0. Branch `feat/static-website-qr`, revision `477c43ae00f81252cac7052243b48e367df84be6` plus uncommitted feature changes. No checklist existed at the start, so the run used spec 0006 directly.

`pnpm run test:export` exited 0 with 33 passes, including all 11 [Static QR browser checks](../../../tests/static-qr/static-qr.test.mjs), and no skips. It ran `pnpm run build:web`. The initial sandboxed pnpm version lookup failed. The host resolved the pinned version. Separate `node --input-type=module -` sessions served `apps/web/out` on loopback and drove Chromium without an API or database. The expected 404 for `GET /api/demo/session` produced a browser resource error.

| Criterion | Result | Observations |
| --- | --- | --- |
| AC-1 | Pass | On port 57287, Static was selected and both descriptions were visible. Editable cleared the QR, showed the illustrative placeholder and disabled download. Returning restored the address. Simulating 204 exposed demo links with no address attached. See `ui.log` and `switched.png`. |
| AC-2 | Pass | Clearing the field restored the empty state. Invalid addresses and the 4096 character path produced linked errors and blocked download. Shortening recovered. The SVG placed the 21 unit symbol at (4,4) inside a 29 unit square. The version 1 raster had 70 white pixels per edge at 512 px, within the existing one pixel tolerance. See `invalid.png`, `capacity.png` and `originals.log`. |
| AC-3 | Pass | The preview and downloads preserved case, Unicode, query and fragment after trimming. PNG defaulted to 1024 px. The 512, 1024 and 2048 px squares and SVG decoded exactly. The dense 300 repetition sample decoded at 512 px with 70 white pixels per edge. For the shorter mixed case sample jsQR needed a 512 px reading of the 1024 px PNG and SVG and a 768 px reading of the 2048 px PNG. The files were unchanged. See `originals.log` and `vector.png`. |
| AC-4 | Pass | On port 65280 all four downloads worked offline after the renderer loaded. No external traffic or destination marker in requests or logs. Location stayed unchanged. Cookies, local and session storage, IndexedDB and cache storage were empty. Delayed render and export simulations on port 63245 produced no stale image, download or error after changes. No object URLs remained. See `originals.log` and `delays.log`. |
| AC-5 | Fail | The first script failure above prevented recovery. Separate simulated serialization and PNG conversion failures recovered with the input intact. Keyboard focus was visible with a 3 px outline. Light and dark previews remained black on white with no horizontal overflow at 360, 768 or 1440 px. Reduced motion passed. See `ui.log`, `renderer-ok.png` and `export-retry.png`. |

Screenshots and logs are local scratch evidence. Docker packaging was not exercised because the Docker Desktop Linux engine pipe was unavailable. Hosted checks remain pending. Neither environment was used for the Static browser results.
