# Review, feat/static-website-qr, 2026-12-22

**Reviewed by** GPT-6.3 Astra. Project records credit DeepSeek 4.1 Flash with the original implementation. Later fixes have no recorded author model.

**Scope** 23 files on `feat/static-website-qr` against `main`, plus the lockfile diff. The comparison includes seven untracked files.

**Verdict** Changes requested. One major finding and one minor finding.

## Summary

[Scope item 6](../scope/printing.md#static-website-qr) adds local Static QR generation and PNG and SVG downloads to the exported homepage. The enlarged preview can hide its only focused control in short browser windows, which breaks [AC-5](../specs/0006-static-website-qr.md#requirements). The new unmount test exercises the correct navigation scenario, but its assertions can finish while the conversion is still pending. The delayed conversion I observed completed without a stale download.

## Major

### 🟠 The enlarged QR pushes keyboard focus out of view, `apps/web/components/static-qr-generator.tsx:246`

**Problem.** In Chromium at 768 × 600, enter a valid address, focus **Enlarge preview**, press Enter and wait for the image. **Close** has focus at vertical coordinates 663–707 px. The dialog ends at 584 px. At 1440 × 650 the button occupies the same coordinates and the dialog ends at 634 px. Both Tab and Shift+Tab keep focus on the invisible button with the dialog still scrolled to the top. At 1440 × 900 the button is visible.

The dialog focuses **Close** at lines 300–306 before the image container at line 554 takes up space. The ready effect checks whether the dialog contains the active element. That condition still holds after the image pushes the button below the visible area.

**Why it matters.** Keyboard users lose the visible focus indicator and the only action in the dialog during normal use. Page Down revealed the button and Escape closed the dialog in both short windows. Neither direction of Tab revealed the action. The current browser check at 768 × 1000 tests focus containment and misses this AC-5 failure.

**Suggested fix.** Keep the focused action visible as the image loads. For example, place **Close** in a persistent header above the scrolling image. Add a short viewport check that waits for the image and verifies the focused control and its outline remain within the visible dialog on open and after both Tab directions. Keep the existing Escape and focus restoration checks.

## Minor

### 🟡 The cancellation check can pass before PNG conversion finishes, `tests/static-qr/static-qr.test.mjs:1364`

**Problem.** The [previous review](2026-12-21-feat-static-website-qr.md#independent-review-of-generator-df831b8) identified missing unmount coverage. The new test removes the generator while keeping the document alive. However, `finishPng(true)` starts the native asynchronous `toBlob` call and returns immediately. The test then waits 250 ms. I delayed delivery of the native callback by 600 ms in memory. The original assertions passed with the callback still pending and one live SVG object URL. After delivery, the temporary URL count fell to zero and the download count remained zero.

**Why it matters.** A slow conversion can outlive the observation window. A regression that starts a download after conversion could pass this check. The current generator correctly discarded the delayed result in this probe.

**Suggested fix.** Resolve a promise when the held callback delivers a successful PNG. Wait for the export to release the temporary SVG URL and check for any download link activation as well as browser downloads. Use the same completion signal for the similar fixed wait in the address, mode, format and size checks.

## Strengths

- The generator uses one white SVG wrapper for preview and both file types. Browser checks independently decode actual downloads and measure the clear margin.
- The export revision protects both completion and failure. Coverage includes an older failure arriving during a newer conversion.

## Test coverage

I reviewed `git diff 477c43ae00f81252cac7052243b48e367df84be6` and the paths from `git ls-files --others --exclude-standard`. The reviewed Git blobs were generator `df831b8`, encoder `e828974`, stylesheet `fbc3964` and Static browser suite `68f80f6`. The prior fixes for dialog focus wrapping, enlarged image recovery, SVG identifier isolation, bounded Unicode summaries, type labels and handover evidence remain in place. Focus visibility during image loading is a separate issue.

**Independent local observations.** I used `node --input-type=module -` on Windows with Node.js 24.24.0, Playwright 1.58.2 and Chromium 145.0.7632.6. The focus probe routed requests to the existing web export. The timing probe used the unmount check and its loopback server with the build call omitted and callback instrumentation applied in memory. Only the timing probe simulated a delay. Neither probe needed the API or database.

**Recorded results.** The [regression record](../specs/0006-static-website-qr/test-results.md) identifies these four blobs and reports 46 passing export checks including 24 Static checks, plus passing lint, formatting and type checks. The [verification record](../specs/0006-static-website-qr/verify.md) identifies the earlier generator used for manual and packaged checks. I did not rebuild or rerun the full suites.

## Risks and rollback

The earlier verification records limited dense preview readability at 360 px and device pixel ratio 1. Physical scanners and configured hosted services remain unverified. The release owner can [restore the previous compatible web build](../../README.md#rollback) with its matching assets and scan an existing Static file to confirm its original destination. No storage or API rollback is required.

## Independent review of generator 923b32e

**Date** 2026-12-22\
**Reviewed by** GPT-6.2 Astra. Project records credit DeepSeek 4.1 Flash with the original implementation. The authors of later fixes are unrecorded.\
**Verdict** Changes requested. One major accessibility finding.

### Summary

The enlarged preview now keeps **Close** visible, and the cancellation tests wait for PNG conversion to finish. Both preceding findings are resolved. The new scrolling body introduces a separate keyboard issue. In a short window, it clips part of the QR pattern and keyboard users cannot scroll to it.

### Major

#### 🟠 Keyboard users cannot inspect the entire enlarged QR in a short window, `apps/web/components/static-qr-generator.tsx:563`

**Problem.** At 768 × 600 in Chromium, open a valid preview with Enter and wait for the image to decode. The image is 512 px square inside a 458 px tall scrolling body. Its lowest black modules extend 23 px below the visible edge. Tab and Shift+Tab keep focus on **Close** in the header. Page Down, Arrow Down and End all leave the body's scroll position at zero. A mouse wheel scrolls the body by 94 px and reveals the missing modules.

**Why it matters.** A keyboard user cannot reach the same QR details that a mouse user can inspect. Even with a mouse the body cannot show the whole 512 px image and its white border at once at this size. At 1440 × 650 the 508 px body clips white padding on open. All black modules are visible there. This affects the enlarged view under AC-5. [Requirements](../specs/0006-static-website-qr.md#requirements)

**Suggested fix.** Size the complete QR and its white border to fit beneath the header in a short viewport. If the design keeps a scrollable enlarged image, make its body a labeled keyboard focus stop with visible focus and allow scrolling with the keyboard. Update the short window regression at `tests/static-qr/static-qr.test.mjs:1515` to check image access after decoding. Its current assertion requires both Tab directions to keep focus on **Close**, which prevents the test from accepting a keyboard accessible scrolling body.

### Strengths

- One white SVG supplies the preview and both export formats. The browser tests independently decode actual files and measure the quiet zone.
- The generator checks its export revision before completing a download or reporting a failure. Tests now observe download link activation after the held conversion completes.

### Scope and test evidence

I reviewed [scope item 6](../scope/printing.md#static-website-qr) on `feat/static-website-qr` against `main` at merge base `477c43ae00f81252cac7052243b48e367df84be6`, including the working tree. The comparison contained 24 files plus the lockfile, including eight untracked paths. Current Git blobs are `923b32e` for the generator, `e828974` for the encoder, `eafd0c0` for the stylesheet and `762ce81` for the Static browser suite.

**Independent local observation.** On Windows with Node.js 24.24.0, Playwright 1.58.2 and Chromium 145.0.7632.6, I routed browser requests to the existing export on disk. After decoding the enlarged image, I sampled its black pixel rows and compared them with the visible body before and after keyboard and wheel input. This probe used no API or database.

**Current suite.** The parent ran all 25 Static QR browser checks against the existing export using `node --input-type=module -`, omitting only the build call in memory. All 25 passed in 34.47 seconds with zero skips. The parent also held delivery of the native PNG callback for 600 ms in the unmount check. One SVG object URL was live before navigation. The nonempty PNG arrived before the final assertions, which observed zero live SVG URLs, download link activations or downloads. This delay was simulated.

**Other evidence.** The [regression results](../specs/0006-static-website-qr/test-results.md) and [manual verification](../specs/0006-static-website-qr/verify.md) identify the earlier revisions used for the full suites, build and package checks. This review used the existing local export. Physical scanners and hosted services remain unverified. The release owner can restore the previous web build with its matching assets and scan an existing Static file. [Rollback instructions](../../README.md#rollback)

## Independent followup, generator 5b9c389

**Date** 2026-12-22

**Reviewed by** GPT (latest fixes by DeepSeek)

**Scope** 24 files including the lockfile, `feat/static-website-qr` against `main` at `477c43ae00f81252cac7052243b48e367df84be6`, including untracked files.

**Verdict** Approve

### Summary

The enlarged preview now exposes its scrolling region as a labeled keyboard focus stop with a visible outline. The short window test checks access to the region and scrolling while retaining focus on Close in the header when appropriate. The prior accessibility finding is addressed in the code.

### Strengths

* The preview and downloads share the same SVG and the export token prevents stale downloads.
* Browser checks independently decode downloaded files and cover delayed exports, hydration and keyboard scrolling.

### Test coverage

Reviewed the source and browser assertions for AC-1 through AC-5. The current generator blob is `5b9c389`, encoder `e828974`, stylesheet `b0ef1f8` and Static browser suite `990683f`. `git diff --check` passed. This review did not independently run the browser suite or rebuild the export. Previous execution results remain in the linked regression record and earlier reviews. Physical scanners and hosted services remain unverified.
