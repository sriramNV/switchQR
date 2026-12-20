# Review, feat/data-model, 2026-12-20

**Changes requested**

GPT 6.2 Astra reviewed work by GPT 6.3 Astra on `feat/data-model` at `c6a22f52690c2320fc73f1b7ff8057dd161e9e91` against `main` at `86aa0b4873509ce27102fe26eecb4914acb0bfb2`. The 38 changed files include 34 reviewed files, one lockfile and three generated migration metadata files.

## Summary

The data model preserves issued addresses across edits and keeps forwarding independent of scan accounting. Two PostgreSQL issues affect who can grant paid rights and how operators can initialize a second database on the same cluster. A smaller issue affects the error returned for a reused report receipt. [Scope item 3](../scope/foundation.md#data-model) · [Storage decision and criteria](../specs/0003-data-model.md)

## Major

### 🟠 Limit subscription writes by the hosted runtime, `supabase/migrations/0001_guards.sql:25`

**Problem.** The hosted runtime role has table-wide insert and update permissions on subscriptions. It can set the plan, paid period and provider reference. The PostgreSQL contract fixture constructs its plan simulator with the same application login, demonstrating that the login can activate Pro. The hosted privilege test checks schema access, deletion and truncation only.

**Why it matters.** The decision reserves hosted paid grants for a future verified billing adapter. A mistaken write by another server component can grant paid rights without any billing event. Omitting the simulator from the hosted build protects the method boundary while leaving its database capability available.

**Suggested fix.** Give the runtime narrowly defined operations to create a default Free subscription and normalize elapsed Pro under the account lock. Keep grants of paid terms with a separately authorized principal. Run the local PostgreSQL simulator with its own test principal and assert the runtime can initialize and expire subscriptions and cannot activate or extend Pro.

### 🟠 Allow baseline initialization in a second database, `supabase/migrations/0001_guards.sql:20`

**Problem.** PostgreSQL roles belong to the cluster. Each database has its own migration ledger. The first migration of a second empty database on that cluster reaches the unconditional `CREATE ROLE switchqr_runtime` and rolls back when the role already exists. The contract suite creates the role once and clones a migrated template for subsequent databases.

**Why it matters.** An operator cannot initialize an isolated replacement or rehearsal database on the existing cluster using the documented migration command. Dropping the shared role would affect the first installation.

**Suggested fix.** Provision and validate the intended group role once per cluster, then grant database-local privileges in each migration. If role provisioning stays in the runner, verify the existing role's attributes and handle concurrent initialization. Test two independently initialized empty databases on one local cluster, then rerun each migration.

## Minor

### 🟡 Return the receipt conflict for a changed report slug, `apps/api/src/db/infrastructure/store.ts:394`

**Problem.** The operation checks that the supplied slug exists before comparing an existing report UUID with its saved fields. For a previously accepted UUID and a different, well-formed but unissued slug, the lookup returns `INVALID_INPUT`. Spec 0003 requires `CONFLICT` when a reused UUID has different fields.

**Why it matters.** Callers get different retry instructions for the same kind of receipt mismatch depending on whether the new slug exists. An in-memory SQLite call through `recordReport` confirmed this outcome.

**Suggested fix.** After validating the field formats, compare an existing receipt with the submitted fields before resolving the slug for a new receipt. Preserve atomic handling of concurrent submissions. Cover both a changed issued slug and a changed unissued slug in the shared contract.

## Strengths

- Owner-scoped composite foreign keys and permanent-identity triggers protect folder ownership, history and issued slugs. The tests verify those constraints with real storage.
- Account locking precedes entitlement decisions. The shared tests exercise competing writes at both plan limits and a writer that waits through expiry.

## Test coverage

The recorded suite passed 43 data model tests, including 17 shared scenarios on each engine. Those scenarios cover rollback after history failure, persistence after reopening, selection races and counting across UTC midnight. This review used source inspection and a separate in-memory SQLite check for the receipt mismatch. No full suite was rerun during review. Configured hosted verification remains pending. [Recorded test evidence](../specs/0003-data-model/verify.md#automated-regression-tests-on-20-december-2026)

Keep existing databases on their reviewed migration history while correcting the grants and provisioning procedure. For a populated installation, preserve issued addresses and reconcile writes before any restore. [Migration and recovery procedure](../specs/0003-data-model.md#migration-and-recovery)

## Follow up review of 78dffca on 20 December 2026

**Verdict. Changes requested.** GPT 6.2 Astra reviewed the 40 tracked files differing from `main` at `86aa0b4`, including the working tree evidence updates, and read the earlier report. The application revision is `78dffcafdbd57447b258dcb5fca9fe588e0c0e2d`. The earlier report identifies GPT 6.3 Astra as the author.

### Earlier findings

- **Hosted subscription grants resolved.** Migration `0002` removes general subscription writes from the runtime group. It grants insertion of the account ID with Free defaults and execution of a function that can expire an elapsed Pro term. The PostgreSQL tests use a separate simulator login and check denied paid inserts, activation, extension and provider changes.
- **Second database initialization resolved.** The migration runner handles an existing or concurrently created runtime group and validates its attributes and memberships before commit. The PostgreSQL suite initializes two empty databases concurrently, reruns both, and verifies that an incompatible role leaves no ledger.
- **Report receipt conflict resolved.** The store compares the saved receipt after attempting insertion for an issued slug. The shared test checks a reused UUID with a different issued or unissued slug, and a fresh UUID with an unissued slug.

### Major

#### 🟠 Use one clock for hosted subscription expiry, `supabase/migrations/0002_subscription_access.sql:13`

**Problem.** After locking the account, the application samples its own clock at `apps/api/src/db/infrastructure/accounts.ts:92`. PostgreSQL independently compares the term with `clock_timestamp()`. When the application clock reaches the end first, an owner read reports Free rights. A write during that interval calls the expiry function, which raises an exception. The store returns `STORAGE_UNAVAILABLE` and rolls back.

**Why it matters.** A permitted action such as pausing a printed code can fail at renewal time on a healthy database. The two adapters give different results for the same decision instant. The PostgreSQL boundary test uses a term in 2020, which guarantees that the database has already passed the simulated deadline.

**Suggested fix.** Use a trusted PostgreSQL clock sampled after the account lock for hosted entitlement decisions, with the same clock source for read projections and the guarded expiry. Keep the database protection against early expiry. Cover clocks on opposite sides of the deadline and check that a permitted pause succeeds with the expected term version and audit history.

### Minor

#### 🟡 Validate the cursor timestamp before binding it, `apps/api/src/db/infrastructure/store.ts:138`

**Problem.** A safe integer can exceed the JavaScript Date range. For example, `Number.MAX_SAFE_INTEGER` passes the cursor check and creates an invalid Date. The hosted adapter calls `toISOString()` on it and reports a storage failure.

**Why it matters.** Malformed pagination input can make a healthy database appear unavailable to the caller and in diagnostics.

**Suggested fix.** Check that the timestamp produces a finite Date before querying. Include this boundary in the shared pagination tests and expect `INVALID_INPUT`.

### Strengths and test coverage

The shared contract covers quota contention, ownership, preservation of issued addresses, independent scan accounting and recovery. The migration upgrade test preserves a populated baseline and reopens an original address after the privilege change.

The verification record reports 24 domain and SQLite data model tests and 22 local PostgreSQL tests passing. This review used source inspection. No suite was rerun. Configured Supabase verification remains pending. [Verification at the reviewed revision](../specs/0003-data-model/verify.md#verification-after-review-fixes-on-20-december-2026)

## Review of the working tree clock and cursor fixes on 20 December 2026

**Verdict. Changes requested.** GPT 6.2 Astra reviewed the branch and nine working tree changes above `78dffca` against `main` at `86aa0b4`. The full comparison covers 40 tracked files. GPT 6 Luna authored the latest fixes. The reviewed store blob is `4f06ecb` and the PostgreSQL test blob is `171acca`.

### Earlier findings

The subscription grants, initialization of a second database and report receipt conflicts remain resolved. The default hosted path now samples PostgreSQL time after taking the account lock. The shared pagination check now rejects `Number.MAX_SAFE_INTEGER` with `INVALID_INPUT`. Two cases still affect the same contracts.

### Major

#### 🟠 An explicit application clock still changes hosted rights, `apps/api/src/db/infrastructure/store.ts:45`

**Problem.** The supported `openHosted` options accept a clock. Passing `now: Date.now` disables the PostgreSQL clock for every entitlement decision. If the application is ahead at expiry, a read projects Free and a permitted pause reaches the database expiry guard early. The store returns `STORAGE_UNAVAILABLE` and rolls the pause back.

**Why it matters.** Two callers using the same system clock can get different rights and write outcomes depending on whether they explicitly passed it to the factory. The new regression covers the default factory. The shared PostgreSQL tests pass an explicit clock and use terms already elapsed on the database clock for their expiry cases.

**Suggested fix.** Make the hosted factory consistently use PostgreSQL for entitlement decisions. Keep synthetic time in a separate test adapter or fixture. Exercise the public factory with an explicit skewed clock and confirm that both the plan read and pause agree with the database.

### Minor

#### 🟡 A finite cursor date can still exceed PostgreSQL's timestamp range, `apps/api/src/db/infrastructure/store.ts:140`

**Problem.** A cursor time of `-8640000000000000` passes both checks and produces the JavaScript ISO timestamp `-271821-04-20T00:00:00.000Z`. SQLite can compare that integer, but PostgreSQL cannot represent that timestamp. Its date conversion fails during pagination and the store reports `STORAGE_UNAVAILABLE`.

**Why it matters.** The input is outside the storage contract on one engine. It should yield the same caller error on both engines and keep database failure diagnostics accurate.

**Suggested fix.** Define the supported cursor date range for both adapters and reject values outside it before binding. Cover the negative extreme as well as the positive invalid Date case in the shared tests.

### Strengths and evidence

The new hosted test skews the application clock while leaving PostgreSQL time unchanged. The shared pagination test still checks ordering and totals after a rejected cursor. The restricted expiry function, transaction boundaries and migration history are preserved.

This review used source inspection and a local JavaScript check of the negative cursor timestamp. The recorded 46 passing local data model tests cover committed revision `78dffca`. This review did not rerun either database suite or exercise a configured Supabase project. [Recorded local verification](../specs/0003-data-model/verify.md#verification-after-review-fixes-on-20-december-2026)

## Final review of hosted expiry and cursor bounds on 20 December 2026

**Verdict. Approve.** GPT 6.2 Astra reviewed the full `feat/data-model` working tree against `main` at `86aa0b4`, including all 40 changed tracked files and the earlier review history. GPT 6 Luna authored the latest fixes above `78dffca`. The reviewed account and store blobs are `c7a6691` and `5471493`. Both outstanding findings are resolved. No new findings.

### Resolution of earlier findings

- **Hosted expiry.** Every session created by `openHosted` supplies the PostgreSQL clock for entitlement reads and writes. Account writes sample it after obtaining the account lock. An explicit `Options.now` cannot override that choice. The regression checks the default and explicit clock paths with the application one day ahead, then pauses the code through the explicit path. Only the shared test fixture substitutes a synthetic entitlement clock. [Hosted adapter](../../apps/api/src/db/hosted.ts) · [Account rights](../../apps/api/src/db/infrastructure/accounts.ts) · [PostgreSQL regression](../../tests/data-model/postgres.test.mjs)
- **Cursor bounds.** Both adapters validate integer cursor times against the same inclusive UTC range from year 1 through year 9999 before binding the date. The shared regression rejects both previously reported extremes, accepts both endpoints and continues normal pagination. [Storage implementation](../../apps/api/src/db/infrastructure/store.ts) · [Shared pagination tests](../../tests/data-model/rights.mjs)
- The earlier fixes for subscription grants, concurrent initialization of a second database and conflicts on reused report IDs remain in place with regression coverage.

### Evidence and limits

The debug run reported 24 passing domain and SQLite tests and 23 passing local PostgreSQL tests on the latest fixes. This review inspected source and test assertions without independently rerunning the suites. The verification record covers AC-1 through AC-8 on committed revision `78dffca`. Configured Supabase verification remains pending. [Local verification at the committed revision](../specs/0003-data-model/verify.md#verification-after-review-fixes-on-20-december-2026)
