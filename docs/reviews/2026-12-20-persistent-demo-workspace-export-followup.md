# Review, feat/persistent-demo-workspace, 2026-12-20

**Reviewed by** GPT-6 in a fresh agent. Original author reported as DeepSeek 4.1 Flash; follow-up author model was not independently verified.

**Scope** Branch and working tree against main at `5a97f06`, including untracked source, tests, spec 0005 and previous review records. Test signal: configured.

**Verdict** Approve

## Summary

The export database finding in the [previous review](2026-12-20-persistent-demo-workspace-final-review.md) is resolved in source. `demoEnvironment()` now specifies `DEMO_DATABASE_FILE: ':memory:'`, and both the direct demo bind probe and the development probes use that helper. No new blocker, major or minor finding was identified.

## Previous findings

- Export probes no longer require or share `/app/data/switchqr.sqlite`; each subprocess receives independent in-memory storage.
- Hosted static exclusion canonicalizes repeated separators and directory indexes. Its regression test passes on Windows.
- Session storage is bounded, and rotation revokes its previous token before capacity enforcement. Capacity and expiry regressions pass.
- Stale profile updates compare the displayed profile with session ownership before storage. The contract documents the required comparison field and 409 recovery.
- Session availability returns `no-store`; the conflict UI announces the failure and focuses its reload control.

## Strengths

- The export correction centralizes host-side demo settings and preserves the existing assertions.
- Sample initialization remains transactional and repeatable; stored profiles survive SQLite reopening without mixing workspace records.

## Test coverage

On Windows with Node.js `24.24.0`, `node --test tests/demo/workspace.test.mjs` passed all nine tests. These execute the existing compiled API targets; this review did not rebuild them. `git diff --check main` passed, with line-ending warnings only.

The full `pnpm run test:export` suite was not rerun during this review. The coordinating agent reports that an earlier attempt stalled in the pnpm launcher. Source inspection closes the reported default-database defect, but does not establish a passing full export gate. Browser and Docker observations remain the separately recorded evidence; hosted service integration remains pending. This verdict assesses the source and does not waive required merge checks.

Scope: `Review it` is already ticked in the persistent demo workspace scope row. Previous reports were preserved. No code or test files were changed.
