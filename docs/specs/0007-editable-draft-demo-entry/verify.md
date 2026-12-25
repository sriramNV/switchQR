# Editable draft and demo entry verification

## Rerun on 2026-12-22 from 15:38 IST

**PASS for AC-1 through AC-6.** The previous isolation and confirmation focus failures did not reproduce. All specified pages and endpoints were exercised. No migration is required. This verdict covers local demo and simulated hosted behavior, not a live hosted deployment.

### Current evidence

Revision `ab76da7ec8ada64529f7d2a8876a8b9641e003af` plus the existing uncommitted changes. Generator blob: `693a00f60c1e6afd45b9b0fb3be6b27ac8bc7a3a`. Windows, Node.js 24.24.0, pnpm 10.32.1, installed Playwright 1.58.2 and Chromium. Commands ran from the repository root. Host execution was needed for pnpm and browser access. The first independent browser probe timed out reaching the sandbox server; its repeat against the host server passed.

* `pnpm run build`: exit 0, all eight exported pages built.
* `pnpm test`: exit 0, 42 passed, including real HTTP demo boundaries and simulated hosted route exclusion.
* `pnpm run test:export`: exit 0, 71 passed. This starts the export and drives Chromium. Feature failure responses and workspace state are simulated in this suite.
* `pnpm run test:packaged`: exit 0, 23 local PostgreSQL checks and 28 Docker package checks passed. The packaged draft journey uses the real application and verifies that confirmation creates no code.

### Acceptance criteria

- [x] AC-1: Export browser checks exercised invalid input, explicit draft actions, ordinary navigation and browser privacy. Typing and mode changes did not opt into transfer.
- [x] AC-2: Both real login and signup journeys on `http://127.0.0.1:31727` required explicit personal entry. Export checks covered pending actions, duplicates and cancellation. Ordinary demo and hosted boundaries passed the HTTP suite.
- [x] AC-3: Both independent real entry journeys restored `https://example.com/菜单?private=probe#today` exactly and completed confirmation. Export checks covered correction, late return results, refresh and blocked downloads. The packaged journey checked no code creation.
- [x] AC-4: Export browser checks exercised the original deadline, pending marker expiry, late responses, invalid records, cancellation and history restoration.
- [x] AC-5: Independent probes held a real Personal workspace response, switched the server session to Sample, dispatched focus and then released the older response. Initial return, review, confirmation and switching to Static all left the field empty and showed no confirmation success. Simulated 503 during both real entry journeys also kept the field hidden. Export checks covered denied storage, retry, 401, malformed workspace responses and Static without an API. The compiled hosted router rejected demo routes in the HTTP suite.
- [x] AC-6: Export checks passed keyboard journeys in both themes at 360, 768 and 1440 px. Independent probes at 360 px, dark theme and reduced motion confirmed that a simulated confirmation 503 focuses Try again, and Enter completes the action after recovery. The recovery screenshot was visually inspected; the focus ring, empty destination summary and disabled download were visible.

Independent probe commands were `node .switchqr/verify7-693a/probe.mjs` and `node .switchqr/verify7-693a/isolation.mjs`, both exit 0. The disposable server used `node scripts/dev.mjs`, port 31727 and `.switchqr/verify7-693a-host.sqlite`. It logged readiness. Screenshots and probe source remain in ignored scratch directory `.switchqr/verify7-693a/`: `Login.png`, `Signup.png`, `recoveryLogin.png`, `recoverySignup.png`, `return.png`, `review.png`, `confirm.png` and `static.png`. The session switch used the real demo POST through the shared browser context; response delivery and focus events were controlled by Playwright. The AC-4 expiry, AC-5 held-response and AC-6 focus scenarios are now also covered by the committed Playwright browser tests in `tests/editable-draft/editable-draft-browser.test.mjs`.

Live hosted services and screen reader audio were not checked. No fresh code review, new regression tests, commit or release was performed in this phase. Earlier failed evidence is retained below as history.



## Rerun on 2026-12-22 from 15:10 IST

**FAIL.** Four of six [criteria](../0007-editable-draft-demo-entry.md#requirements) passed for [item 7](../../scope/printing.md#editable-draft-and-demo-entry). AC-5 failed on workspace changes and AC-6 failed on confirmation recovery. All specified pages and endpoints were present. No migration was required. The earlier failures below no longer reproduced under their original conditions.

### AC-5. A workspace switch can expose the personal address

Use two tabs in the same Chromium context. In the first, open `/`, choose Editable, enter a test address, choose Log in and enter Personal. In the second, use `/demo/` to enter Sample. The second tab reaches `/workspace/`. A separate `GET /api/workspace` returns 200 with `workspace: sample`. Playwright simulated the focus event on the first tab and controlled response timing. The workspace bodies came from the running demo.

1. **Switch to Static while checking.** Hold the Sample response to the focus check. The field is empty and read only. Select Static. The full personal address appears immediately, a Static QR renders and Download QR becomes available. Releasing the Sample response leaves all three in place. See `staticHeld.png`, `staticBeforeRelease.png` and `staticAfter.png`. With no mode change the same check clears the address correctly. See `normalresolved.png`.
2. **Switch accounts while a Personal response is in flight.** Hold the real Personal 200 with Playwright after the server responds but before the browser receives it. Enter Sample, refocus the first tab, then release the older response. During initial return or a review recheck, the address and Personal prompt appear. During confirmation, the page reports success. The current workspace still reads Sample in all three cases. See `returnAfter.png`, `reviewAfter.png` and `confirmAfter.png`.
3. **Fail the focus check.** With Sample active, simulate 503 on the first tab's workspace read. The error offers retry and discard but exposes the address in both the field and preview. See `503resolved.png`.

These failures expose the address locally. No destination request, Editable download or new code was observed. The [generator](../../../apps/web/components/static-qr-generator.tsx) should keep a hidden address private until a current Personal check succeeds.

### AC-6. Confirmation failure loses keyboard focus

At 360 px in dark mode, Tab to **Confirm destination** and press Enter. Simulate 503 on `GET /api/workspace`. The alert appears, but focus moves from the button with a 3 px outline to the body with no outline. Tab reaches **Try again** and Enter completes confirmation after a real 200. See `preConfirm.png`, `confirmError.png`, `confirmTab.png` and `confirmRetry.png`.

### Other results

* **AC-1 passed.** Empty, malformed, credentialed and unsupported addresses stayed in the field with linked errors. Typing, mode changes and ordinary demo navigation left no draft. Both entry actions stored only `destination`, `stage` and `startedAt`. A 4540 character address survived signup. See `light360invalid.png` and `long.png`.
* **AC-2 passed.** `GET /login/` and `GET /signup/` returned 200. Both showed Demo only, shared Personal Free terms, explicit entry and Cancel without an address or password field. Reload preserved the timestamp. Only entry sent `POST /api/demo/session` with `{"workspace":"personal"}` and received 200. Ordinary Personal and Sample choices each opened their own workspace. See `dark360entry.png`, `light360entry.png`, `personal.png` and `sample.png`.
* **AC-3 passed.** In a stable Personal session both routes restored the exact trimmed Unicode address, query, fragment, host with port, badges, timer and illustrative preview. A delayed 200 no longer overwrote a correction. Editing updated the host. Double confirmation left download disabled. Refresh opened empty Static mode. See `new.png`, `late.png`, `dark360review.png`, `light768correct.png` and `double.png`.
* **AC-4 passed.** With the browser clock controlled, a reloaded login still held the record at 899999 ms and removed it at 900000 ms even with the marker pending. Review expired at the same boundary. A late POST, cancellation, discard, leaving for the design system, history navigation and seven invalid records restored nothing. An unrelated key survived. See `expiry.png`, `entryEnd.png`, `reviewEnd.png`, `pendingCancelEnd.png`, `discard.png`, `back.png`, `historyEnd.png` and `corrupt.png`.
* **AC-5 recovery.** After simulated removal denial, retry fetched the workspace again and kept the field empty for Sample and for 401 after `docker restart switchqr-verify7-edf55d6-app-1`. Explicit login retained the original deadline and restored review. Invalid origin and workspace posts returned 403 `FORBIDDEN` and 400 `INVALID_INPUT`. Simulated 403, 503 and loss of a real 200 required manual retry. See `retrysample.png`, `retryrestart.png`, `reauthorized.png`, `failure403.png` and `failure0.png`.
* **AC-6 layout.** Keyboard signup in light mode and login in dark mode worked at 360, 768 and 1440 px with reduced motion, no horizontal overflow, 44 px entry buttons and 3 px focus outlines. Entry failure retained button focus, discard focused the field and pending entry exposed status text. See `dark360503.png`, `discard.png`, `entryHeld.png` and `light1440done.png`. Screen reader audio was not tested.

### Runtime evidence

Windows, Node.js 24.24.0, pnpm 10.32.1, Playwright 1.58.2, Chromium 145.0.7632.6, Docker Engine 29.9.2 and Compose 5.6.1. Local `main` at `ab76da7ec8ada64529f7d2a8876a8b9641e003af` with uncommitted work. Git blobs were `edf55d6` for the generator, `774b6ea` for entry, `8e82b05` for storage, `a49e786` for bootstrap and `f6cf2cd` for the export browser checks. Host tools supplied pnpm, Docker and Chromium after sandbox access failed.

* `docker compose -p switchqr-verify7-edf55d6 up --build -d --wait app` exited 0 with a fresh volume and published port 31717 on loopback. `PUBLIC_ORIGIN=http://127.0.0.1:31717`. `GET /health` returned 200 with status ok. Logs showed readiness on start and both restarts. Playwright ran via `node --input-type=module -`. Screenshot names refer to local scratch files in `.switchqr/verify7-edf55d6/`.
* `SELECT count(*), count(free_slot), (SELECT sum(request_count) FROM daily_scans) FROM editable_codes` returned 0, 0 and NULL before and after the six keyboard journeys. Once Sample populated its fixtures the totals stayed at 3, 0 and 69. `docker compose -p switchqr-verify7-edf55d6 down --volumes --rmi local` removed the disposable resources.
* **Local hosted simulation.** The compiled hosted router served the export on loopback port 31718 with dummy settings. The home page returned 200 without demo actions. Login and signup with and without trailing slashes and direct index files returned 404, as did the chooser, workspace, both demo API reads and sitemap. Static downloaded a 38881 byte PNG. See `hosted.png` and `staticHosted.png`. No live hosted environment was used.

### Existing suites

* `pnpm run build` exited 0. The first `pnpm run test` exited 1 with 40 of 42 passing. Both [HTTP checks](../../../tests/demo/workspace.test.mjs) reported `Demo server did not start`. The repeat exited 0 with all 42 passing.
* The first `pnpm run test:export` exited 1 with 67 of 68 passing. The binding probe timed out at 10 seconds. A standalone `node --test --test-name-pattern="development binds to loopback" tests/foundation/export.test.mjs` exited 1 because the build hook requires pnpm. Repeating the full command through pnpm exited 0 with all 68 passing, including the binding probe and [draft checks](../../../tests/static-qr/static-qr.test.mjs).
* `pnpm run test:packaged` exited 0 with 23 local PostgreSQL checks and 28 [package checks](../../../tests/foundation/package.test.mjs) passing. The two failures above came from separate browser probes.

## Original run on 2026-12-22

**FAIL on 2026-12-22, 14:19 to 14:27 IST.** [Item 7](../../scope/printing.md#editable-draft-and-demo-entry) met AC-1 and AC-2. AC-3 through AC-6 failed in the running app. All [specified surfaces](../0007-editable-draft-demo-entry.md#requirements) were present. No migration was required.

## Reproduced failures

### AC-5. Recovery opens a private draft in the wrong session

1. On `/`, choose Editable, enter a valid test address, choose Log in and enter the personal demo. Simulate a browser storage failure by making `Storage.prototype.removeItem` throw on the return page. The personal workspace read succeeds, but the field stays empty and the record remains at `returning`. See `denied.png`.
2. Enter Sample from `/demo/` in another tab sharing the cookie. Restore storage access and choose **Try again** on the first tab.
3. The full address, host, Personal workspace badge and confirmation prompt appear without a new workspace read. An independent `GET /api/workspace` returns 200 with `workspace: sample`. See `retry-sample.png`.
4. Repeat with `docker restart switchqr-verify7-ab76da7-app-1` instead of switching accounts. The workspace returns 401. Retry still reveals the address. Confirmation checks the session, receives 401 and clears it. See `retry-401.png` and `confirm-401.png`.

The [storage retry](../../../apps/web/components/static-qr-generator.tsx#L721) needs a current personal session before revealing the draft. No address left the browser in these checks.

During an ordinary review, switch to Sample and delay the workspace request triggered by focus. The prompt disappears but the field still shows the full address until the response arrives. The sample response then clears it. In a separate run, editing during that wait restored the prompt and the subsequent 401 left it visible. See `pending.png`, `changed.png` and `changed-during-check.png`. Chromium needed a simulated focus event for the tab recheck.

### AC-3. A delayed return overwrites a correction

Hold `GET /api/workspace` on the initial return to `/`. Type a different valid address while **Checking your editable draft** is visible. Release the personal 200 response. The original destination replaces the new input and receives the confirmation prompt. The [return handler](../../../apps/web/components/static-qr-generator.tsx#L468) should ignore the late response after newer input. See `newer.png` and `late-return.png`.

### AC-4. Entry reload can keep the record past its deadline

Reload `/login/` with a valid draft and hold `GET /api/demo/session` in Playwright. Advance the browser clock relative to the original `startedAt`. The key remained in session storage at 900000 and 960000 ms while the page was active. Releasing the 204 removed it and showed expiry. The address was never restored. The [entry timer](../../../apps/web/components/demo-entry-view.tsx#L182) needs to run while the marker is pending. See `slow-marker.png`.

### AC-6. Keyboard focus disappears on recovery

At 360 px in dark mode, Tab to **Enter demo workspace** on `/login/` and press Enter. Simulate a 503 on the POST. The alert appears, but focus moves from the button with a 3 px outline to the body with no outline. Tab reaches Cancel. Shift+Tab returns to entry. Discarding a review by keyboard also leaves focus on the body until Tab. See `keyboard-503.png`.

## Other observations

* **AC-1 met.** The [export checks](../../../tests/static-qr/static-qr.test.mjs) covered invalid, empty, credentialed and unsupported input, ordinary navigation and storage privacy. Typing and mode changes wrote no draft. The packaged flow focused the invalid field with a linked alert. Explicit entry wrote only `destination`, `startedAt` and `stage`. An address extended by 4500 characters also survived entry. See `light360invalid.png`.
* **AC-2 met.** Both `/login/` and `/signup/` returned 200 with Demo only, personal Free terms, explicit entry and Cancel. Neither displayed the address or any input. Reload preserved the start time without submitting. Only Enter sent `POST /api/demo/session` with `{"workspace":"personal"}` and received 200. Ordinary entry reached `/workspace/` independently for each workspace. See `login.png`, `signup.png`, `personal.png` and `sample.png`.
* **AC-3.** Both returns restored the exact trimmed Unicode address with query and fragment, host with port, badges, countdown and illustrative preview. Correction updated the host. Double clicking confirmation left download disabled and refresh opened empty Static mode. No destination request or Editable download occurred. See `loginreview.png`, `signupreview.png` and `signupconfirmed.png`.
* **AC-4.** With a responsive marker, entry was available at 899999 ms and the key disappeared at 900000 ms. Cancel, discard and leaving for `/design-system/` preserved an unrelated key. Back showed no draft. Static retained only the visible field. Seven malformed or mismatched records were removed. Export checks also covered delayed entry, review expiry and Back and Forward after completion. See `expired.png`, `back.png`, `discarded.png` and `invalid-stage.png`.
* **AC-5.** Real invalid origin and workspace requests returned 403 `FORBIDDEN` and 400 `INVALID_INPUT`. Simulated 403, 503 and a dropped response after a real 200 kept the deadline and required manual retry. Ordinary 401 recovery hid the field until explicit login, preserving the deadline. See `entry-error0.png` through `entry-error2.png` and `401.png`.
* **AC-6.** Keyboard entry, correction and confirmation worked at 360, 768 and 1440 px with reduced motion, light signup and dark login. Each had zero horizontal overflow, 44 px entry buttons, zero transition duration and 3 px outlines on errors, entry, review and completion. See `light360enter.png` and `dark1440review.png` and the matching widths. The export checks covered token contrast and pending status. Screen reader audio was not tested.

## Environment and commands

Windows, Node.js 24.24.0, pnpm 10.32.1, Playwright 1.58.2, Chromium 145.0.7632.6, Docker Engine 29.9.2 and Compose 5.6.1. Local `main` at `ab76da7ec8ada64529f7d2a8876a8b9641e003af` with uncommitted work. Git blobs were `2c16b7d` for the generator, `457b150` for entry, `8e82b05` for draft storage and `a49e786` for the server bootstrap. The host provided pnpm, Chromium and Docker after sandbox access failed.

* `docker compose -p switchqr-verify7-ab76da7 up --build -d --wait app` exited 0 with a fresh volume, loopback binding, published port 31707 and `PUBLIC_ORIGIN=http://127.0.0.1:31707`. `GET /health` returned 200 with status ok. The server logged readiness on start and restart. Playwright probes ran via `node --input-type=module -`. Screenshots are local scratch files in `.switchqr/verify7-2c16b7d/`.
* Before and after both confirmation paths, SQLite returned zero codes, zero slots and no scans for `SELECT count(*), count(free_slot), (SELECT sum(request_count) FROM daily_scans) FROM editable_codes`. Personal usage was zero. Entering Sample populated three fixtures with 69 scans, matching the final database totals. `docker compose -p switchqr-verify7-ab76da7 down --volumes --rmi local` removed the temporary resources.
* The compiled hosted router ran locally with the real export and dummy settings on port 31708. The homepage returned 200 without demo actions. Login and signup with and without trailing slashes and direct index files returned 404, as did the chooser, workspace, both APIs and sitemap. Static downloaded a 39105 byte PNG. See `hosted.png` and `hosted-static.png`. No live hosted environment was tested.
* `pnpm run test` passed 42 checks including [local routing](../../../tests/demo/workspace.test.mjs). `pnpm run test:export` passed 62 checks. `pnpm run test:packaged` passed local PostgreSQL and 28 [package checks](../../../tests/foundation/package.test.mjs). All three commands exited 0. The simulated failures above were separate browser probes.


