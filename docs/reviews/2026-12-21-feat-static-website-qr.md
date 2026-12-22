# Review, feat/static-website-qr, 2026-12-21

**Reviewed by**: Nemotron 3.5 Super VL Free (opencode)\
**Scope**: 21 files, feat/static-website-qr vs main (working tree, incl. six untracked files); pnpm-lock.yaml diff inspected separately\
**Verdict**: Approve

## Summary

Item 6 adds browser-only Static website QR previews and downloads to the exported homepage (spec 0006, AC-1 through AC-5). The address and selections stay in component memory, the same SVG with white margin feeds preview and both export formats, pending exports are discarded on input/mode/format/size changes, and no address reaches the server, logs, storage, or diagnostics. An independent jsQR/jsdom browser suite decodes downloads and checks margins, quiet zones, focus, themes, offline behavior, delayed exports, and renderer/export failures. All four findings from the earlier review (startup input loss, focus loss after failure, dense-preview readability, oversized-input blocking) are fixed and covered by tests.

## Strengths

- One SVG wrapper supplies both the preview and the PNG/SVG downloads; tests independently decode the downloaded bytes and verify the four-module white margin.
- The export revision token guards both success and failure paths and discards stale renders/downloads; tests cover late PNG failure during a newer download and changes to address, mode, format, and size.
- Address privacy is enforced in tests: no destination marker appears in request URLs, console, location, storage, cookies, IndexedDB, or caches, and reload clears the field.

## Test coverage

TEST_SIGNAL = configured. All new and changed logic is covered:
- Startup input/mode/format/size survival (`tests/static-qr/static-qr.test.mjs` hydration test).
- Input validation, capacity errors, and recovery (invalid-values table, 4096/1048576-char paths, dense Unicode 300× `菜单`).
- Editable clears Static and blocks download; demo marker gates only its link; stale delayed render ignored in both marker states.
- PNG at 512/1024/2048 and SVG decode to the same validated address (case, Unicode, query, fragment); quiet-zone and geometry checks.
- Offline generation/download with zero further HTTP requests; payload-free across requests, console, and storage.
- Delayed exports discarded on address/mode/format/size change; late PNG failure cannot interrupt the next download.
- Keyboard focus, linked errors, both themes, no horizontal overflow at 360/768/1440 px, reduced motion, retry on renderer failure, download failure focus restoration.

No findings remain: no blockers, no majors, no minors. Earlier-review findings are resolved:
- Startup input loss fixed by the mount effect that reads existing DOM values (§5:102-116), tested.
- Focus loss fixed by `restoreDownloadFocus`/`restoreRetryFocus` refs and effects (§5:118-125, 182-191), tested by keyboard download-retry and repeated-renderer-failure tests.
- Dense preview addressed by the enlarge dialog (§5:424-463), tested at device pixel ratio 1.
- Oversized-input blocking fixed by the early length short-circuit in `exceedsQrCapacity` (§6:85-87), tested under 750 ms.

## Independent review of generator 69216d5

**Date** 2026-12-21\
**Reviewed by** GPT-6.3 Astra. Project records attribute the initial implementation to DeepSeek 4.1 Flash. Later fixes have no separate attribution.\
**Scope** 22 files on `feat/static-website-qr` against `main`, including this report. I inspected the lockfile diff separately.\
**Verdict** Approve with nits. Five minor findings.

### Summary

[Scope item 6](../scope/printing.md#static-website-qr) delivers the local Static website generator described in [spec 0006](../specs/0006-static-website-qr.md). I found no blocking issue with encoding, download cancellation or address privacy. The enlarged preview diverges from the shared dialog’s keyboard behavior. The preview also duplicates SVG identifiers and can display an unbounded destination summary.

### Minor

#### 🟡 Tab leaves the enlarged preview for a browser focus stop, `apps/web/components/static-qr-generator.tsx:436`

**Problem.** Open **Enlarge preview** with Enter. Focus starts on **Close**. At 360, 768 and 1440 px, Tab and Shift+Tab each left the dialog open with `document.hasFocus()` false and `document.activeElement` set to the body. In a separate check the next press in the same direction returned to **Close**. The shared gallery dialog wrapped internally in both directions.

**Why it matters.** The extra stop breaks the focus loop required by [design system AC-4](../specs/0004-design-system.md#requirements). The background controls remained inaccessible and Escape restored the trigger. This observation alone does not establish a WCAG failure.

**Suggested fix.** Reuse the shared dialog’s focus handling or keep both Tab directions on the sole action. Extend `tests/static-qr/static-qr.test.mjs:672` to check wrapping, closing by button and returning to the trigger.

#### 🟡 Large inputs expand the page in Editable mode, `apps/web/components/static-qr-generator.tsx:311`

**Problem.** Enter the existing capacity test’s address with a path of 1,048,576 letters at 360 px, then select Editable. The summary changes from a short capacity message to the entire 1,048,596 character address. I measured a document height of 818,048 px, up from 2,542 px.

**Why it matters.** The disabled download explanation and footer become difficult to reach by scrolling. The input remains editable.

**Suggested fix.** Bound the visible summary for oversized values in both modes. Preserve the original field value and the complete destination for encodable addresses. Exercise the mode switch in the large input test.

#### 🟡 Both preview copies define the same SVG identifier, `apps/web/components/static-qr-generator.tsx:449`

**Problem.** The generator inserts the same SVG at lines 421 and 449 even when the dialog is closed. The first ready preview produced two elements with ID `clip-path-dot-color-0`.

**Why it matters.** Both clip path references can resolve to the first definition. The images currently match, so this produced no observed decoding error. For the maximum byte payload the two copies also put over 30,000 rectangles in the generator.

**Suggested fix.** Isolate the enlarged image’s SVG references or move a single rendered image between views. Check for unique IDs and decode the enlarged view after changing the address.

#### 🟡 The preview repeats the mode under Type, `apps/web/components/static-qr-generator.tsx:330`

**Problem.** Type reports “Static QR code” or “Editable preview”. The [brief’s content formats](../SwitchQR-build-brief.md#content-formats) define Website as the type. The next row already reports the mode.

**Why it matters.** Visitors reviewing the print details cannot confirm the content type from its labeled row.

**Suggested fix.** Show Website in both modes. Keep the illustrative warning in the existing badge and update the metadata assertions in `tests/static-qr/static-qr.test.mjs:324` and `:1140`.

#### 🟡 The handover cites different revisions, `CHANGELOG.md:11`

**Problem.** The changelog cites 34 export checks and 12 Static checks. The [regression results](../specs/0006-static-website-qr/test-results.md) refer to an earlier generator with 37 and 15. The [latest verification](../specs/0006-static-website-qr/verify.md) records 41 and 19. The review label at `docs/scope/printing.md:22` also describes an earlier verdict.

**Why it matters.** A maintainer cannot tell which evidence applies to this generator from the release summary alone.

**Suggested fix.** Link the current verdict and verification in the handover. Preserve earlier results under their own revisions and distinguish package navigation checks from download checks against the standalone export.

### Strengths

* The same SVG feeds the preview and both file formats. Independent decoding checks actual downloads, including mixed case, Unicode, queries and fragments.
* The export token guards late success and failure. A regression check delays a failed PNG until a newer export has started.

### Test coverage and evidence

I reviewed `git diff 477c43ae00f81252cac7052243b48e367df84be6` and the files listed by `git ls-files --others --exclude-standard`. The working tree contained generator `69216d5`, encoder `6ba1668`, stylesheet `90ed8dd` and browser checks `3e529d8`. I read the earlier review after assessing the implementation.

**Independent local checks.** On Windows with Node.js 24.24.0, Playwright 1.58.2 and Chromium 145.0.7632.6, I used `node --input-type=module -` and routed browser requests to the existing `apps/web/out` files. No API or database ran. The keyboard, SVG and large input observations above came from these probes. I also tested lowercase and uppercase addresses padded to 2,331 bytes and 3,391 alphanumeric characters respectively. jsQR decoded both downloaded 512 px PNGs exactly when sampled at 768 px. One extra character in each case produced the capacity message and removed the preview.

**Recorded checks.** I did not rerun the full suites. The 14:55 IST verification records 41 export checks including 19 Static checks, plus 23 PostgreSQL and 27 package checks. The browser suite covers delayed rendering, export cancellation, offline startup and retry. The demo marker and forced failures use simulations. The recorded dense preview at 360 px and pixel ratio 1 remained unreadable to jsQR, while the downloaded dense sample passed. Physical scanners and configured hosted services remain unverified.

### Risks and rollback

The release owner should keep the small screen preview limitation visible. The printed address is fixed, so users should test a downloaded file at the intended print size. To roll back, restore the previous compatible web build with its matching assets and confirm an existing Static download still decodes. No database or API rollback is required. See the [operating instructions](../../README.md#rollback).


## Independent review of generator 0ecb8b1

**Date** 2026-12-21\
**Reviewer** GPT-6.2 Astra. Project records attribute the original implementation to DeepSeek 4.1 Flash. Later fixes have no recorded author model.\
**Scope** 23 files on `feat/static-website-qr` against `main`, including untracked files and this report, plus the lockfile inspected separately. The merge base was `477c43a`.\
**Verdict** Approve with nits. Two minor findings, one carried forward and one new. No blockers, majors or nits.

### Summary

All four earlier implementation findings are resolved. Six focused Chromium checks passed, including independent decoding of all three PNG sizes and SVG. The release summary still cites historical evidence, and the new summary for oversized Editable addresses can split a Unicode character. [Scope item 6](../scope/printing.md#static-website-qr) · [Requirements](../specs/0006-static-website-qr.md#requirements)

### Minor findings

#### 🟡 Outstanding handover mismatch, `CHANGELOG.md:11`

The changelog reports 34 export checks including 12 Static checks. The separate regression record reports 37 and 15 against generator `329e1f9`. The later verification reports 41 and 19 against `69216d5`, including separate package checks of navigation and assets. The scope link at `docs/scope/printing.md:22` correctly identifies the preceding five finding review. Neither the release summary nor the linked verification identifies a full suite run for the current generator. Readers cannot tell which release checks cover this revision. Link the applicable review and revision in the handover, label the historical results, and distinguish packaged navigation from standalone download coverage. [Regression results](../specs/0006-static-website-qr/test-results.md) · [Verification](../specs/0006-static-website-qr/verify.md)

#### 🟡 New Unicode display error in shortened Editable destinations, `apps/web/components/static-qr-generator.tsx:351`

An oversized path with emoji can end the displayed prefix halfway through a character. In Chromium I entered `https://example.org/a` followed by 620 red apple emoji and selected Editable. The summary ended its prefix with an isolated UTF-16 high surrogate and reported 1,261 characters. The address contains 641 Unicode code points. The field retains the full address. Shorten the prefix on a character boundary and omit the character count or compute it accurately. Extend the oversized summary regression with this case.

### Status of the five earlier findings

| Earlier finding | Current status and evidence |
| --- | --- |
| Tab leaves the enlarged dialog | Resolved. The enlarged dialog uses the shared focus handler at `apps/web/components/static-qr-generator.tsx:478`. Three forward and reverse Tab cycles stayed inside, Escape returned focus to the trigger, and the separate Close button check also restored focus. |
| Oversized Editable summary expands the page | Resolved. At 360 px the regression kept the summary below 200 characters and the page below 6,000 px with a 1,048,576 letter path. The full input survived both mode changes. The separate Unicode issue above affects the displayed prefix. |
| Duplicate preview SVG identifiers | Resolved. The enlarged view uses a Blob image at `apps/web/components/static-qr-generator.tsx:488`. Both addresses in the regression decoded from both views, IDs remained unique and the number of live SVG Blob URLs returned to zero after each close. |
| Type repeats Mode | Resolved. Both modes report Website under Type at `apps/web/components/static-qr-generator.tsx:366`. The selected mode appears in its own row. |
| Handover cites different revisions | Outstanding. Counted once above. |

### Strengths and coverage

The encoder uses one SVG for both file formats, so the browser can compare the visible payload against independently decoded downloads. The enlarged preview regression exercises reopening after an address change, decoding the second image and releasing both temporary URLs.

I compared the working tree and untracked files against the merge base. The reviewed blobs were generator `0ecb8b1`, encoder `e828974`, stylesheet `1ca0c9c` and Static browser suite `e43ae34`. On Windows with Node.js 24.24.0, Playwright 1.58.2 and Chromium 145.0.7632.6, I selected six existing checks by name with `node --test-name-pattern` and `--input-type=module -`. I omitted the rebuild hook in memory and used the later local export served on loopback without an API or database. All six passed. They covered input validation, both modes and the demo marker, dense preview keyboard handling and decoding, oversized summaries, SVG isolation and cleanup, and decoded PNG and SVG downloads. A separate browser probe reproduced the Unicode finding. The full suites and packaged environment were outside this review run.

### Risks and rollback

The previous verification records a dense preview that jsQR could not read at 360 px and device pixel ratio 1. Physical scanner and hosted results remain unknown. The release owner can restore the previous compatible web build and its matching assets, then scan a previously downloaded Static code to confirm its original destination. This feature requires no storage migration. [Rollback instructions](../../README.md#rollback)

## Independent review of generator 66f5712

**Date** 2026-12-21\
**Reviewed by** GPT-6.3 Astra. Project records attribute the initial implementation to DeepSeek 4.1 Flash. Later fixes have no recorded author model.\
**Scope** 23 files on `feat/static-website-qr` against `main`, including untracked files and this report. I inspected the lockfile diff separately.\
**Verdict** Approve with nits. Three minor findings, two new and one outstanding.

### Summary

[Scope item 6](../scope/printing.md#static-website-qr) passed five focused browser checks, including independent decoding of the downloads. The previous Unicode split and incorrect count are resolved. I found a separate layout edge case and two failure paths in the enlarged preview. The release summary still needs to identify which checks apply to which revision.

### Minor findings

#### 🟡 A single long Unicode sequence can widen the page, `apps/web/app/styles.css:899`

**Problem.** Chromium could not wrap a single extended grapheme inside the destination summary. I entered `https://example.org/a` followed by 80 repetitions of the pair U+1F468 and U+200D, then U+1F469. With this 585 byte address, the page measured 850, 1288 and 1656 px at viewport widths of 360, 768 and 1440 px in both modes. Static download remained enabled. With 500 repetitions, the Editable summary at `apps/web/components/static-qr-generator.tsx:91` retained the entire sequence within its 80 grapheme limit. The page measured 4533 px at 360 px. These tests used ordinary browser behavior with deliberately unusual input.

**Why it matters.** [AC-5](../specs/0006-static-website-qr.md#requirements) requires no horizontal page overflow. The issue affects the displayed summary. The input and encoded payload can remain intact.

**Suggested fix.** Contain unbreakable text within the destination cell while keeping the full value accessible. For oversized summaries, stop before a grapheme that would exceed a separate length budget. Extend the layout test at `tests/static-qr/static-qr.test.mjs:1215` with a long joined sequence in both modes.

#### 🟡 Enlarged preview failures have no local recovery message, `apps/web/components/static-qr-generator.tsx:207`

**Problem.** After a normal preview appeared, I replaced `URL.createObjectURL` with a function that throws and selected **Enlarge preview**. Chromium reported the exception and the page replaced the generator with “This page couldn’t load”, **Reload** and **Back**. The address field was gone. In a second simulation I revoked the next Blob URL just before returning it. The image at line 502 finished with a natural width of zero. The dialog offered **Close** without a failure message. Closing preserved the input and enabled download. Reopening the dialog loaded the image.

**Why it matters.** Both failures were simulated. Normal enlargement succeeded. These rare errors affect the optional enlarged view, where users lack the retry guidance provided for ordinary rendering and download failures under AC-5.

**Suggested fix.** Handle URL creation and image loading failures inside the dialog. Retain the ready preview, display a retry action and release temporary URLs. Extend the successful open and cleanup test at `tests/static-qr/static-qr.test.mjs:736` to cover both simulations.

#### 🟡 The handover still leaves verification scope unclear, `CHANGELOG.md:11`

**Problem.** The release summary gives 34 export checks including 12 Static checks and marks packaging pending. Those figures match the 11:47 IST run for `329e1f9`. The [14:55 verification](../specs/0006-static-website-qr/verify.md) records 41 export checks including 19 Static checks for `69216d5`, plus local package coverage of assets and navigation. The [regression record](../specs/0006-static-website-qr/test-results.md) identifies its own run and revision.

**Why it matters.** The historical records are valid for their stated revisions. The release summary does not identify the run or distinguish package navigation from decoding files against the standalone export. Readers cannot infer full coverage of `66f5712` from those results.

**Suggested fix.** Label the cited run with its revision and link the relevant evidence. State which package checks ran and which download and hosted checks remain open for the release candidate.

### Follow up on generator 0ecb8b1

* **Unicode truncation and count resolved.** Lines 85 through 97 now use grapheme boundaries and omit the count. The regression at `tests/static-qr/static-qr.test.mjs:716` passed with 620 apple emoji. The full input survived and the displayed prefix ended with 59 complete apples. Separate probes preserved combining marks and joined family emoji at the boundary.
* **Handover outstanding.** Counted once above. The link at `docs/scope/printing.md:22` accurately identifies the preceding review.

### Strengths

* One SVG supplies both formats. jsQR independently decoded all three PNG sizes and SVG to the original trimmed Unicode address.
* The generator checks that an export is current before both success and failure. The suite exercises an old conversion failing while a new download is pending.

### Test coverage and evidence

I compared `git diff 477c43ae00f81252cac7052243b48e367df84be6` and `git ls-files --others --exclude-standard` against the working tree. Reviewed blobs were generator `66f5712`, encoder `e828974`, stylesheet `1ca0c9c` and Static tests `de79b70`.

On Windows with Node.js 24.24.0, Playwright 1.58.2 and Chromium 145.0.7632.6, I selected five existing tests with `node --test-name-pattern` and `--input-type=module -`, omitting only the rebuild call in memory. All five passed against the existing local export. They covered offline generation, PNG and SVG decoding, oversized input, enlarged preview isolation and cleanup, and keyboard use, themes and layout. Separate Playwright probes routed requests to the existing export without an API or database. The full suites, Docker, physical scanners and hosted services were outside this review.

### Risks and rollback

The generator initializes `Intl.Segmenter` at module load. Removing that API before startup in a compatibility simulation prevented the generator from loading. The tested Chromium provides it. The earlier verification also records limited readability of the dense preview at 360 px and device pixel ratio 1. The release owner can [restore the previous compatible web build](../../README.md#rollback) with matching assets and check an existing Static download against its original address. No data migration or API rollback is needed.

## Independent review of generator df831b8

**Date** 2026-12-21\
**Reviewed by** GPT-6.2 Astra. Project records credit DeepSeek 4.1 Flash with the original implementation. The authors of later repairs are unrecorded.\
**Verdict** Approve with nits. One minor coverage gap. All three findings from the preceding review are resolved.

### Scope

I reviewed [scope item 6](../scope/printing.md#static-website-qr) against [AC-1 through AC-5](../specs/0006-static-website-qr.md#requirements). The comparison included the working tree on `feat/static-website-qr` against `main` at merge base `477c43ae00f81252cac7052243b48e367df84be6`. The 24 paths comprised 17 tracked changes and seven untracked files, including this report and the lockfile.

The scope included both agent guides, the README, changelog, scope index and printing entry, spec 0006, verification and regression records, both package manifests, the lockfile, homepage, stylesheet, generator, encoder, dialog, QR preview and radio controls, and the design system, foundation export, foundation package and Static QR tests. The reviewed Git blobs were `df831b8` for the generator, `e828974` for the encoder, `fbc3964` for the stylesheet and `636f299` for the Static browser tests.

### Minor finding

#### 🟡 Pending exports on component removal lack a regression test, `tests/static-qr/static-qr.test.mjs:1134`

**Problem.** The spec calls for an outstanding export to be discarded when the generator unmounts. The delayed export test covers changes to the address, mode, format and size. All four leave the generator mounted. The generator implements a separate cleanup for removal, so deleting that cleanup would leave these checks green.

**Why it matters.** A PNG conversion can finish after its initiating component disappears. The cleanup guards the final browser download against that case. I found no observed stale download in the current build.

**Suggested fix.** In a mounted component test, hold a PNG conversion, unmount the generator while its document remains alive, then release the conversion. Assert that it never triggers a download and that it releases the temporary image URL. A full page reload would also discard the JavaScript environment and would miss this regression.

### Prior findings

* **Joined Unicode sequences.** The destination cell contains a long unbreakable sequence at all three required widths. Shortened summaries have both a grapheme limit and a UTF-16 length limit. The input and decoded download retain the full address.
* **Enlarged preview recovery.** The dialog handles both Blob URL creation and image load failures. Keyboard retry restores a readable image. Closing the dialog releases its URL and returns focus to the trigger. The original preview and download remain available.
* **Handover accuracy.** The changelog now links the records that identify each tested revision. It distinguishes package coverage of the homepage, assets and navigation from download decoding against the standalone export. Earlier fixes to dialog focus, duplicate SVG identifiers, type and mode labels, and oversized summaries remain covered.

### Strengths and evidence

One SVG supplies the ready preview and both downloads. In a separate local Chromium probe against the existing export, jsQR decoded two 512 px PNGs to their complete input strings. They used QR version 40 at the exact byte mode limit of 2331 ASCII bytes and alphanumeric limit of 3391 characters. Adding one ASCII character to either address produced the capacity message.

During this review the parent reran all 23 Static QR browser checks on Windows with Node.js 24.24.0, Playwright 1.58.2 and host Chromium. All 23 passed in 41.93 seconds with zero skips. Both the suite and the independent capacity probe served the existing export on loopback. The suite ran through `node --input-type=module -` with only the rebuild call omitted in memory. No API or database was required. Failures used to check retry and stale results were simulated.

The [regression record](../specs/0006-static-website-qr/test-results.md) separately records 45 passing export checks and passing lint, formatting and type checks for these four blobs. The [manual verification and package results](../specs/0006-static-website-qr/verify.md) identify their earlier revisions. This review did not rerun the full workspace or package suites.

### Risks and rollback

The earlier verification records limited readability of the dense preview at 360 px and device pixel ratio 1. Browser compatibility beyond the tested Chromium, including availability of `Intl.Segmenter`, remains unverified in this review. Physical scanner and hosted service checks remain open. The release owner can restore the previous web build with its matching assets and scan a previously issued Static file against its original destination. The rollback requires no storage changes. [Rollback instructions](../../README.md#rollback)
