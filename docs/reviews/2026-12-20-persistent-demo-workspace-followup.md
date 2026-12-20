# Review, feat/persistent-demo-workspace, 2026-12-20

**Reviewed by** GPT-6 (original author reported as DeepSeek 4.1 Flash)

**Scope** 39 files against main at `5a97f06`, including untracked changes and both previous reviews.

**Verdict** Changes requested

## Summary

The [previous review](2026-12-20-persistent-demo-workspace-review.md) found five issues. Session storage is now bounded, the availability marker sends `no-store`, and conflict feedback has an alert and a focused reload button. The hosted path fix works for the Linux package but still leaves a Windows path mismatch. The documented profile contract remains stale.

## Major

### 🟠 Windows treats a doubled leading separator and an index filename as a network path, `apps/api/src/site/presentation/serve-site.ts:73`

**Problem** The hidden route check normalizes the absolute request path. On Windows, Node preserves the two leading separators in `//demo/index.html` because it interprets the two components as a network share. The resulting prefix fails the comparison with `/demo`. Express static delivery uses `send` 1.2.1, which normalizes relative to the export root and resolves the ordinary demo index instead.

**Why it matters** AC-5 can still fail when running the hosted entry point on Windows. The new tests exercise repeated separators and explicit indexes separately. The packaged Linux path does not have this Windows behavior. I confirmed the differing path results with Node's Windows path functions, without running the hosted server.

**Suggested fix** You can collapse repeated leading separators before filesystem normalization or omit demo directories from hosted output. A Windows regression test could combine repeated leading separators with explicit indexes for both directories and expect 404.

## Minor

### 🟡 The profile request still omits a required field in the spec, `docs/specs/0005-persistent-demo-workspace.md:40`

**Problem** The documented PATCH body includes only `displayName`. The controller also requires `profileId` and returns 409 for a stale form.

**Why it matters** A caller following the spec receives 400 even for a valid name.

**Suggested fix** You can document the comparison field, session ownership and conflict recovery.

### 🟡 Rotation can evict an unrelated session, `apps/api/src/demo/presentation/demo-session.controller.ts:65`

**Problem** At capacity, creation evicts the oldest token before the controller revokes the caller's previous token. If a newer session switches workspaces, two valid tokens disappear and one replaces them.

**Why it matters** Another visitor can lose their session even though rotation needs no extra slot.

**Suggested fix** You can replace the previous token within the store before enforcing capacity. A test with two active sessions could rotate the newer one and check that the older one remains valid.

## Strengths

* The session cap and expiry tests now cover both full and partially expired stores.
* Stale profile writes still fail before storage. The recovery action now receives focus and the alert announces the conflict.

## Test coverage

The [recorded local run](../specs/0005-persistent-demo-workspace/test-results.md) reports 42 passing tests including 9 demo tests. The hosted test uses temporary HTML and synthetic settings. It does not check the actual exported home page after hydration. Browser and Docker evidence predates the latest changes. Hosted integration remains pending. This review did not rerun the suites.
