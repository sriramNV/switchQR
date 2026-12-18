# Coding standards and tooling

gpt-6.3-astra · base 11b1a7c623182ba059b6791ff72738410d2629fc

Changes requested for item 2. One major defect and one minor test gap. Reviewed 24 tracked changes and 5 untracked files against HEAD 11b1a7c.

Major · scripts/dev.mjs:2 and apps/api/src/bootstrap.ts:42. The new development launcher binds every IPv4 interface. A read only probe intercepted listen() and confirmed 0.0.0.0:3000. Brief §6 requires loopback by default. Bind local development to 127.0.0.1, preserve container binding and test both cases.

Minor · tests/foundation/export.test.mjs:72,93–101. The full workspace build creates outputs before standalone build assertions. Those assertions passed against existing artifacts without running either standalone command. Test each command with isolated, initially absent outputs so a successful no-op cannot pass.

Strengths include pinned tooling, strict compiler checks, negative lint and formatting tests, and Chromium provisioning in CI.

Independent checks passed all 9 configuration tests and git diff --check HEAD. Build, Docker, browser and hosted checks were not rerun during this read only review. No files changed.
