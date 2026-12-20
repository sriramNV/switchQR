# Review, feat/persistent-demo-workspace, 2026-12-20

**Reviewed by**: GPT, inline at the owner's request. Development used another harness; its model was not specified.

**Scope**: 30 changed files against main at `5a97f06b6484c2cf13566b697e7a105b33bfa289`, including untracked files and excluding this report.

**Verdict**: Blocked

## Summary

The demo uses persistent SQLite storage and separates the sample fixtures from the personal account. Two issues remain around workspace identity across tabs and the hosted site exposing demo screens.

## Blockers

### A stale tab can overwrite the other workspace profile

`apps/api/src/demo/presentation/workspace.controller.ts:61`

**Problem**. The profile update uses the current cookie without checking which profile the form displayed. Switching workspaces in another tab replaces the shared cookie. Saving the old form then updates the newly selected workspace.

**Why it matters**. This violates AC-3 and can overwrite the other saved name without warning.

**Suggested fix**. Include the expected profile identity or a session generation in the update contract and reject a mismatch with a conflict response. Keep ownership derived from the cookie. Have the UI reload or prompt for a fresh workspace selection on conflict.

**Evidence**. On the compiled demo, entering personal, entering sample with the same cookie jar, then patching the old personal form returned 200 with the sample profile and changed its name.

### Hosted output exposes the demo entry interface

`apps/web/app/page.tsx:20`

**Problem**. The hosted process serves the same static export as the demo. Its home page links to demo entry, and `/demo/` and `/workspace/` both return 200 with demo content.

**Why it matters**. AC-5 requires the hosted target to exclude demo entry. The demo API correctly returns 404, but the hosted UI still advertises working demo actions.

**Suggested fix**. Separate the hosted export or enforce a hosted site route policy and remove demo links from hosted pages. Test the hosted home page and direct demo URLs as well as API routes.

**Evidence**. Running the compiled hosted entry point with valid configuration returned 200 for `/`, `/demo/` and `/workspace/`, with demo content in each response.

## Strengths

- Sample initialization is transactional and preserves existing records.
- Profile updates use server resolved ownership and validate names in the domain.

## Test coverage

The existing tests cover service isolation, validation and session expiry. Add regression coverage for stale forms across workspace switches and hosted page exposure. Browser checks previously passed at 360, 768 and 1440 px. Container recreation remains unverified because Docker access was denied.

## Current model follow up review

**Reviewed by**: Current GPT model inline, at the owner's request. Author model reported as DeepSeek 4.1 Flash. No separate reviewer was used.

**Scope**: Feature branch and working tree against main at `5a97f06`, including untracked source and tests.

**Verdict**: Blocked

The two previous blockers remain in the current source and were reproduced against the compiled targets. Local tests and container recreation now pass, but neither covers these failures.

### Blocker 1: Stale forms can change the other workspace

**Location** `apps/api/src/demo/presentation/workspace.controller.ts:65`

The update uses the current session cookie without checking which profile the form displayed. Switching workspaces in another tab replaces the cookie. A subsequent save from the old tab changes the newly selected profile. A request with the sample cookie and the stale form name returned 200 and saved that name.

Include the displayed profile identity or a session generation in the update contract and reject mismatches. Continue deriving ownership from the session. Prompt the user to reload after a conflict and test the two tab sequence.

### Blocker 2: Hosted pages expose demo entry

**Location `apps/web/app/page.tsx:21`

The hosted target serves the shared export. Requests to `/`, `/demo/` and `/workspace/` returned 200 with demo links or content. The hosted workspace API returned 404. The hosted interface still advertises unavailable demo actions and exposes demo pages.

Provide a hosted export without demo pages and links, or enforce a hosted site policy for these routes and home content. Test direct page requests and the hosted home page.

### Major: Session storage grows without a bound

**Location `apps/api/src/demo/infrastructure/session-store.ts:24`

Repeated entry without a previous cookie creates a new token each time. Entries remain for up to eight hours, and each creation scans the map to prune it. Repeated requests can exhaust memory and increase event loop work. Bound session storage and apply an appropriate entry limit, with tests for eviction and expiry.

## Strengths

Transactional fixture initialization and server resolved ownership keep stored sample records separate. Name validation and cookie attributes are covered by local tests.

## Test coverage

Six demo tests and 39 local tests passed. The isolated Compose recreation preserved the saved profile. Add regression tests for both blockers and session limits. Hosted service integration remains pending.
