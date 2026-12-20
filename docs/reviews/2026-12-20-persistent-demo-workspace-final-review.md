# Review, feat/persistent-demo-workspace, 2026-12-20

**Reviewed by** GPT-6 in a fresh agent. The recorded original author is DeepSeek 4.1 Flash. The author model of the follow-up changes was not independently verified.

**Scope** 40 changed files against main at `5a97f06`, including the untracked implementation, tests, and existing review records. This was a source review.

**Verdict** Changes requested

## Summary

The [follow-up review](2026-12-20-persistent-demo-workspace-followup.md) findings are resolved in the reviewed source. Hosted static delivery folds redundant separators, session rotation frees its old slot before applying the capacity limit, and the profile contract documents `profileId` and 409 recovery. The export suite still starts the demo without configuring writable storage.

## Major

### Export checks require a writable container-only data path, `tests/foundation/export.test.mjs:111`

**Problem** The bind probe starts the compiled demo entry point directly on the host. Its environment omits `DEMO_DATABASE_FILE`, so [demo setup](../../apps/api/src/demo/demo.setup.ts) creates and opens `/app/data/switchqr.sqlite` before the probe's intercepted listen call. The running-server probe also inherits the container default through `demoEnvironment`. The [Ubuntu CI job](../../.github/workflows/lifecycle.yml) runs the export suite outside Docker.

**Why it matters** The check fails before testing its assertions on a clean host that cannot create `/app/data`. On a host where the path is writable, the checks share persistent state and leave a database behind.

**Suggested fix** Set `DEMO_DATABASE_FILE` to `:memory:` or a per-test temporary file in the host-side test environment. Rerun `pnpm run test:export` with the pinned runtime.

## Strengths

- The hosted HTTP regression combines repeated leading separators and explicit index files for both protected page directories. The session capacity regression verifies that rotation preserves a second live session.
- Profile ownership is derived from the session. The stale form regression checks that the request fails without changing either profile. The recovery control receives focus on conflict.

## Test coverage

The [recorded local run](../specs/0005-persistent-demo-workspace/test-results.md) reports nine demo tests passing after the canonical path and rotation fixes. The tests exercise temporary hosted HTML with synthetic settings. The [browser and packaged observations](../specs/0005-persistent-demo-workspace/verify.md) predate the final fixes. Hosted service integration remains pending. This review ran `git diff --check main` and did not rerun application suites.
