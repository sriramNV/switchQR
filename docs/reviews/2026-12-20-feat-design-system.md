# Review, feat/design-system, 2026-12-20

**Reviewed by** GPT-6 (Codex). The owner identified DeepSeek 4.1 Flash as the original author. The model used for subsequent repairs was unspecified.

**Scope** 28 files on `feat/design-system` against `main` at `c585a69be3c2843a35086e6c088497b11aa02cbe` (12 modified and 16 untracked, excluding this report)

**Verdict** Approve with nits

**Owner decision** The owner approved the design system and deferred the remaining unselected radio focus issue for now. The finding remains open for future work.

## Summary

The generator shell and gallery demonstrate the shared controls and clearly label the QR placeholder. The checked radio group now keeps keyboard focus inside the gallery dialog, including after an arrow key changes the selection. One [AC-4](../specs/0004-design-system.md#requirements) edge case remains when a group has no selection.

## Minor

### 🟡 Shift+Tab can leave the dialog when no radio is selected, `apps/web/components/ui/dialog.tsx:36`

**Problem.** With no selection, [the fallback](../../apps/web/components/ui/dialog.tsx#L36) treats only the first radio as a tab stop. Chromium can enter the group in reverse on the last radio. The [wrap check](../../apps/web/components/ui/dialog.tsx#L98) then misses the group boundary.

I opened the gallery dialog and replaced its enabled fieldset in the temporary browser page with a copy of the gallery’s unselected “Code type with error” fieldset. From “Keep active”, Shift+Tab focused unchecked “Editable”. The next Shift+Tab moved focus to `BODY`. The dialog remained open and no longer contained the active element. I reproduced this at 360, 768 and 1440 px with a viewport height of 1200 px. The same sequence failed when the unselected fieldset and a preceding button with `tabindex="-1"` were present before opening.

**Why it matters.** [RadioGroup](../../apps/web/components/ui/radio-group.tsx) allows callers to omit the default selection. A user who must choose an option can lose keyboard focus before making that choice. The shipped dialog starts with “Editable” selected and passed the same keyboard sequence.

**Suggested fix.** When the first tab stop represents an unselected group, recognize whichever member received focus on reverse entry as the group boundary. Preserve the checked member behavior. Extend the [dialog test](../../tests/design-system/design-system.test.mjs#L422) to introduce the unselected group after opening, check both wrap directions before selection and repeat after selecting with an arrow key.

## Strengths

* The [browser regression](../../tests/design-system/design-system.test.mjs#L475) checks the focused option and its fieldset after individual keystrokes. This catches focus landing on the wrong radio even if focus stays inside the dialog.
* The generator avoids implicit form submission. The [browser suite](../../tests/design-system/design-system.test.mjs) exercises Enter with JavaScript enabled and disabled.

## Test coverage

I reviewed the working tree and untracked files against [spec 0004](../specs/0004-design-system.md). For independent checks I ran `node --input-type=module` with Playwright 1.58.2 and headless Chromium 145.0.7632.6 on Windows with Node.js 24.24.0. Playwright served the existing export from `apps/web/out` by intercepting requests. The additional control combinations changed only the temporary page.

At 360, 768 and 1440 px, the checked group wrapped in both directions. ArrowLeft changed the selection to “Static” and the wrap followed it. The disabled fieldset and individually added buttons with `visibility: hidden`, `inert` or `tabindex="-1"` were skipped. Escape restored the trigger and the enclosing form recorded zero submissions. A fresh dialog with the unselected fieldset alone also passed when Chromium initially focused its first radio. The two combinations described above exposed the missing regression.

I did not rebuild or rerun the full suites. The [verification record](../specs/0004-design-system/verify.md) reports 14 design system checks within 22 export checks, plus 23 PostgreSQL and 27 packaged checks. Workspace rendering and encoded QR behavior remain pending for later features.

---

## Historical review before the checked radio repair

The following review describes an earlier working tree. Its checked radio, hidden, inert and negative tabindex cases now pass.

**Reviewed by** GPT-6 (Codex), author on DeepSeek 4.1 Flash  
**Scope** 25 files on `feat/design-system` against `main` at `c585a69be3c2843a35086e6c088497b11aa02cbe` (9 modified and 16 untracked, excluding this report)  
**Verdict** Approve with nits

## Summary

The generator shell and component gallery resolve all seven findings from the two earlier reviews. In the shipped gallery, keyboard focus now wraps past the disabled radio group in both directions. One AC-4 issue remains when the shared dialog starts with an enabled radio group or a control outside the normal tab order.

## Minor

### 🟡 Focus can escape a dialog containing an enabled radio group, `apps/web/components/ui/dialog.tsx:56`

**Problem.** [The Tab handler](../../apps/web/components/ui/dialog.tsx#L56) treats every visible enabled radio as a separate tab stop. In a temporary browser page I replaced the disabled fieldset with the gallery’s enabled “Code type” fieldset, which has “Editable” checked. From “Keep active”, Shift+Tab reached “Editable”. A second Shift+Tab moved focus to `BODY` while the dialog stayed open. Tab from “Pause code” focused the unchecked “Static” radio. I also reproduced the reverse escape with a leading button set to `tabindex="-1"`, `inert` or `visibility: hidden`.

**Why it matters.** The first element in the selector results can differ from the first keyboard stop. Keyboard users can lose focus while the modal is open, contrary to [AC-4](../specs/0004-design-system.md#requirements). This affects reuse of the shared dialog. The current gallery keeps its fieldset disabled.

**Suggested fix.** Derive the wrap boundaries from the current keyboard tab order. Respect the checked member of each radio group and exclude inert, hidden and negative-tabindex controls. Keep the disabled-fieldset regression and test wrapping both ways with an enabled group, including after arrow-key selection changes.

## Strengths

* The generator keeps the Static destination local even when JavaScript is disabled.
* The [dialog regression](../../tests/design-system/design-system.test.mjs#L414) checks the exact focused action in both directions with real fieldset-disabled controls.

## Test coverage

I reviewed the branch diff, untracked files and [spec 0004](../specs/0004-design-system.md). I used Node.js 24.24.0 and Playwright 1.58.2 with headless Chromium 145.0.7632.6 on Windows. Playwright intercepted requests and served the existing local export from disk. Only the additional composition checks described in the finding changed the temporary DOM.

| Prior finding | Independent check on the current tree |
| --- | --- |
| Disabled fieldset and dialog focus | At 360, 768 and 1440 px, two Tabs and two reverse Tabs cycled between the two enabled actions. Escape, cancel and confirm each restored the trigger. |
| Static destination submission | With JavaScript on and off, filling the field and pressing Enter produced zero requests. The input and page address stayed unchanged. |
| Packaged headings | Both [heading patterns](../../tests/foundation/package.test.mjs#L33) matched their exported HTML and rejected the same content with level-two headings. These patterns cover all five assertions. |
| Choice states | Both locked radios matched `:disabled`. Clicking “Editable” left “Static” selected. Both invalid choice controls referenced their hint and error text. |
| Dialog submission | A submit listener recorded zero submissions across all three close paths at each width. |
| Gallery title | Chromium reported “Design system \| SwitchQR” at all three widths. |
| Stale evidence | [Scope](../scope/foundation.md#4-design-system--in-progress) links the [verification record](../specs/0004-design-system/verify.md#local-evidence-after-review-repairs). The suite defines 14 cases, including the expanded dialog check. |

The verification record reports 22 export checks including the 14 design system cases, 23 PostgreSQL checks and 27 packaged checks. I did not rebuild or rerun those suites. Workspace rendering and encoded QR behavior remain [pending for later features](../specs/0004-design-system/verify.md#remaining-evidence).

---

## Historical review before the disabled fieldset repair

The next review describes the earlier working tree. Its disabled-fieldset finding is resolved.

**Reviewed by** GPT-6 (Codex), author on DeepSeek 4.1 Flash  
**Scope** 25 files on `feat/design-system` against `main` at `c585a69be3c2843a35086e6c088497b11aa02cbe` (9 modified and 16 untracked, excluding this report)  
**Verdict** Approve with nits

## Fresh review of the design system repairs

The current working tree resolves all six findings from the [initial review](#initial-review). The generator keeps the Static destination local, and the gallery demonstrates the repaired control states. One keyboard issue remains when a dialog contains a disabled radio group.

### Minor

#### 🟡 Disabled radio groups can break dialog focus containment, `apps/web/components/ui/dialog.tsx:58`

**Problem.** The focus list includes `input:not([disabled])`. A radio inside the disabled fieldset from `apps/web/components/ui/radio-group.tsx:39` matches that selector even though it cannot receive focus. I opened the gallery dialog in Edge and placed a copy of the gallery’s disabled fieldset at the start of the dialog body in the temporary page. The radio matched both the selector and `:disabled` and had a visible rectangle.

**Why it matters.** From “Pause code”, Tab kept focus on the same button because the handler tried to focus the disabled radio. From “Keep active”, Shift+Tab moved focus to `BODY`, outside the dialog. This breaks [AC-4](../specs/0004-design-system.md#requirements) when these shared controls appear together. The current gallery dialog contains only a notice and its actions, so the example works as shipped.

**Suggested fix.** Exclude controls matching `:disabled` before choosing the first and last tab stops. Extend the [dialog check](../../tests/design-system/design-system.test.mjs#L383) with a disabled RadioGroup before the actions. Check that Tab wraps from confirm to cancel and Shift+Tab wraps from cancel to confirm.

### Resolution of earlier findings

| Earlier finding | Evidence from the current tree |
| --- | --- |
| Blocker, Static destination submission | [The generator](../../apps/web/app/page.tsx#L27) now groups controls in a div. With JavaScript enabled and disabled, Enter preserved the synthetic address and page URL and caused zero requests. The [regression check](../../tests/design-system/design-system.test.mjs#L439) covers both modes. |
| Major, packaged headings | [The heading helper](../../tests/foundation/package.test.mjs#L33) accepts attributes while matching the exact level and text. I checked the two patterns used at all five sites against the existing homepage and recovery HTML. Both matched and rejected the same headings changed to level two. |
| Major, choice states | [RadioGroup](../../apps/web/components/ui/radio-group.tsx#L37) disables its fieldset. Clicking the disabled Editable label left Static checked. Both invalid choice controls referenced the hint and error. The [choice test](../../tests/design-system/design-system.test.mjs#L325) also checks disabled focus and hover behavior. |
| Minor, unintended dialog submissions | All three [dialog buttons](../../apps/web/components/ui/dialog.tsx#L81) use `type="button"`. Opening, cancelling and confirming produced zero form submissions. |
| Minor, gallery title | [Route metadata](../../apps/web/app/design-system/layout.tsx#L4) produced “Design system \| SwitchQR” in Edge. The [browser check](../../tests/design-system/design-system.test.mjs#L238) asserts it. |
| Minor, stale evidence | [Scope](../scope/foundation.md#4-design-system--in-progress) links the [verification record](../specs/0004-design-system/verify.md#local-evidence-after-review-repairs), which distinguishes the original 10 checks from the 14 after repairs. |

### Strengths

* Removing the form protects the destination even before JavaScript runs.
* The regression checks exercise actual browser behavior for disabled choices and unintended form submission.

### Test coverage and limits

I reviewed the diff, untracked files and test assertions. I used Node.js 24.24.0 and Playwright with headless Edge 159.0.4402.55 on Windows, serving the existing export from disk by intercepting requests. In the unchanged gallery at 360 px, focus wrapped in both directions and returned to the trigger after Escape, cancel and confirm. Only the additional composition check above changed the temporary page. No repository code changed.

The [recorded local results](../specs/0004-design-system/verify.md#local-evidence-after-review-repairs) report 14 design system checks within 22 export checks, plus 23 PostgreSQL and 27 packaged checks. I did not rebuild or rerun those suites. The [remaining evidence](../specs/0004-design-system/verify.md#remaining-evidence) for workspace rendering and encoded QR behavior belongs to later features.

---

## Initial review

The following findings describe the earlier working tree before repairs.

**Reviewed by** GPT-6 (Codex), author on DeepSeek 4.1 Flash  
**Scope** 24 files, `feat/design-system` vs `main` at `c585a69be3c2843a35086e6c088497b11aa02cbe`, including 9 modified and 15 untracked files  
**Verdict** Blocked

## Summary

[Feature 4](../scope/foundation.md#4-design-system--in-progress) adds shared controls, a generator shell and a component gallery under [spec 0004](../specs/0004-design-system.md#requirements). The preview clearly explains why download is disabled. Pressing Enter can still send the entire Static destination to the server. The new heading markup also breaks the packaged checks, and some field states lack regression coverage.

## Blockers

### 🔴 Enter submits the Static destination, `apps/web/app/page.tsx:27`

**Problem.** The form contains one URL field and no submit button. The disabled Download QR button sits outside it. With Static selected, I entered a synthetic address with a query parameter and pressed Enter. Offline Edge attempted a GET navigation to the current page with the entire input in `destination`, along with `code-type=static` and `format`. Playwright intercepted and aborted the request with JavaScript both enabled and disabled.

**Why it matters.** A normal browser would send the private address to the server and put it in the address bar and potentially browser history. This violates the [brief’s rule for Static payloads](../SwitchQR-build-brief.md#content-formats) even before QR generation exists.

**Suggested fix.** A simple container or fieldset can group these controls without enabling submission. Keep the exported HTML safe before hydration. Add a regression check on `/` that presses Enter after filling a valid Static address, then checks for no navigation, no payload in requests or the page URL, and no loss of input, with and without JavaScript.

## Major

### 🟠 Five packaged heading assertions fail against the export, `tests/foundation/package.test.mjs:113`

**Problem.** Lines 113, 149, 177, 187 and 202 require a literal opening `<h1>`. The homepage and recovery page now use `<h1 class="page__title">`. I evaluated the five existing patterns against the corresponding local `apps/web/out/index.html` and `404.html` files with Node. All five returned false.

**Why it matters.** Four test cases in the required packaged suite will fail on this markup. The first failure also skips the asset and cache checks later in that test.

**Suggested fix.** Keep the expected heading level and exact text while allowing attributes on the opening tag. Reuse the check across the homepage and error responses, then rerun `pnpm run test:packaged`.

### 🟠 Radio controls lack a disabled state and field errors go untested, `apps/web/components/ui/radio-group.tsx:12`

**Problem.** The radio group exposes no disabled prop for its fieldset or options. Its labels always show an interactive pointer and hover treatment. The AC-3 test at `tests/design-system/design-system.test.mjs:231` exercises invalid and disabled text inputs but never exercises the separate error branches in RadioGroup and Select, including the association of hints and errors.

**Why it matters.** A consumer cannot disable this control through its public interface as AC-3 requires. A broken error association on either choice control would pass the current checks.

**Suggested fix.** Support native fieldset disabling and give disabled labels a distinct appearance. Exercise disabled choices and errors on the gallery page. Check keyboard and pointer behavior and verify that the accessible description includes both hint and error when supplied.

## Minor

### 🟡 Dialog actions can submit an enclosing form, `apps/web/components/ui/dialog.tsx:81`

**Problem.** The trigger and both actions at lines 107 and 110 omit `type`. The shared Button passes that omission to the native button. The example places the dialog outside a form, which hides the default submit behavior.

**Why it matters.** Reusing the component inside a form can submit that form when opening the dialog or choosing Cancel.

**Suggested fix.** Give all three dialog controls `type="button"` and check that opening, cancelling and confirming inside a form leave its submit count unchanged.

### 🟡 The gallery has no descriptive page title, `apps/web/app/design-system/page.tsx:11`

**Problem.** The gallery inherits the root title. The local homepage, gallery and recovery HTML all use `<title>SwitchQR</title>`.

**Why it matters.** People using browser tabs, history or a screen reader cannot identify the gallery by its title.

**Suggested fix.** Set a route title such as “Design system | SwitchQR” and assert it in the browser check.

### 🟡 The verification record covers an earlier test count, `docs/specs/0004-design-system/verify.md:9`

**Problem.** The record reports 10 passing checks. The current suite defines 11 cases, including six width and theme combinations and the keyboard changes test at `tests/design-system/design-system.test.mjs:302`. The [scope entry](../scope/foundation.md#4-design-system--in-progress) also omits the checklist link.

**Why it matters.** The existing record cannot establish a pass for the current suite.

**Suggested fix.** Preserve the earlier observation and link the checklist from scope. Record the revision, command and actual results of a fresh run separately after repairs.

## Strengths

* The placeholder, caption, disabled control and linked explanation agree on what the generator can do.
* The viewport checks compare actual column positions and dimensions in both themes. The dialog check verifies focus restoration after Escape and cancellation.

## Test coverage

I reviewed the [browser checks](../../tests/design-system/design-system.test.mjs), [packaged suite](../../tests/foundation/package.test.mjs) and [recorded evidence](../specs/0004-design-system/verify.md). This review used the existing local export on Windows with Playwright and headless Edge offline, plus the Node pattern checks above. I did not rebuild, run Docker or rerun the full suites. Workspace rendering and encoded QR behavior remain pending under their later features.

## Recovery

If the shell needs to be withdrawn, restore the web export and matching test changes together from the reviewed base. The change introduces no database migration or redirect changes.
