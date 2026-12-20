# Review, feat/persistent-demo-workspace, 2026-12-20

**Reviewed by** GPT-6 (reported author DeepSeek 4.1 Flash)

**Scope** 38 files against main at `5a97f06`, including untracked changes and the [previous review](2026-12-20-feat-persistent-demo-workspace.md).

**Verdict** Blocked

## Summary

The stale form defect is resolved. The hosted home page now gates demo links on a marker response and the server hides the standard demo routes. Alternate paths can still serve the demo interface, and session storage remains unbounded.

## Blockers

### 🔴 Hosted route checks use a different path from static delivery, `apps/api/src/site/presentation/serve-site.ts:73`

**Problem** The hidden prefix check runs before normalization. For example, a path with two leading slashes before the demo directory fails the prefix comparison. Express static delivery then normalizes repeated separators when resolving the directory index (`send` 1.2.1, lines 427 and 441).

**Why it matters** The hosted process still contains the shared export and can display demo entry despite AC-5. The demo API remains absent.

**Suggested fix** You can exclude these directories from the hosted export or check a canonical path consistent with static delivery. A regression test could start the hosted process with valid local settings and verify the home page, directory indexes, repeated separators and demo API responses.

## Major

### 🟠 Session storage has no capacity limit, `apps/api/src/demo/infrastructure/session-store.ts:22`

**Problem** Each entry without a previous cookie retains another token for eight hours. Both creation and reads scan the entire map.

**Why it matters** Repeated entries increase memory use and slow every workspace request in the shared Node process. Expiry alone leaves the earlier finding open.

**Suggested fix** You can cap the map, evict expired or oldest entries first and test capacity, rotation and expiry with a controlled clock.

## Minor

### 🟡 Profile update contract differs from the spec, `packages/shared/src/index.ts:33`

**Problem** The controller now requires `profileId` and can return 409. [Spec 0005](../specs/0005-persistent-demo-workspace.md) still describes a body containing only `displayName`.

**Why it matters** A caller following the documented example receives 400 on every save.

**Suggested fix** You can document the required comparison field and 409 recovery, preserving the session as the sole source of ownership.

### 🟡 Conflict feedback lacks an announcement, `apps/web/app/workspace/page.tsx:264`

**Problem** The conflict notice uses the warning tone. The shared notice sets an alert role only for errors. The form disables its controls without moving focus to the recovery action.

**Why it matters** A screen reader user may miss the failed save and the reload option.

**Suggested fix** You can announce the error in a live region or focus the recovery notice. A browser test could check announcement and keyboard recovery after a workspace switch.

### 🟡 Session marker omits the required cache directive, `apps/api/src/demo/presentation/demo-session.controller.ts:48`

**Problem** The new GET marker returns 204 without the session route's required `Cache-Control: no-store`.

**Why it matters** Other clients can reuse a stale availability result. The current browser request already disables caching.

**Suggested fix** You can apply the same response header as POST and DELETE and assert it in the HTTP test.

## Strengths

* Both HTTP and service tests cover the stale form conflict and check saved state.
* Sample creation commits the account, codes and synthetic history together. SQLite reopen tests compare stored records across sessions.

## Test coverage

This was a source review. I did not rerun verification or tests. The [recorded local run](../specs/0005-persistent-demo-workspace/test-results.md) reports 7 demo tests and 40 combined tests passing. [Packaged verification](../specs/0005-persistent-demo-workspace/verify.md) covers recreation and browser layouts. Hosted startup rejection does not exercise page delivery with valid settings. Hosted integration remains pending.
