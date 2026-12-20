# Verify the data model

[Feature 3](../../scope/foundation.md#data-model) · [Spec 0003](../0003-data-model.md#requirements) · [Storage interface](../../../apps/api/src/db/application/contracts.ts)

## Verification after review fixes on 20 December 2026

**PASS for local storage.** All 20 local steps across AC-1 through AC-8 passed on `feat/data-model` at `78dffcafdbd57447b258dcb5fca9fe588e0c0e2d`. All twelve operations, eight application tables and both migration histories ran. The three cases from the [review of c6a22f5](../../reviews/2026-12-20-feat-data-model.md) passed. Independent review of the fixes remains open.

Windows ran Node.js `24.24.0`, pnpm `10.32.1`, SQLite `3.54.1` and local PostgreSQL `17.12` in disposable Docker containers. The probes simulated identity, application time, logo authorization and paid events. PostgreSQL used separate logins for migrations, application access and plan simulation. **Configured Supabase remains pending** until an authorized test project is available. Browser and HTTP journeys belong to later features.

### Commands and observations

| Root command | Result |
|---|---|
| `pnpm install --frozen-lockfile`, `pnpm run build:api`, `pnpm run db:generate` | All exited 0 using the pinned local pnpm. The install needed normal store access after a sandbox link error. pnpm skipped esbuild install scripts. Both API targets compiled. Drizzle found eight tables and no schema changes. |
| `pnpm run db:migrate:demo .switchqr/verify-0003-78dffca/demo.sqlite` twice | Both exited 0. After each run, `SELECT version FROM schema_migrations` returned only `0001` and `SELECT count(*) FROM accounts` returned 0. The adapter reported 1 for both foreign keys and recursive triggers. |
| `node .switchqr/verify-0003-78dffca/cluster.mjs` ran `pnpm run db:migrate:hosted` twice against loopback | Both commands exited 0. Each query of `switchqr_migrations.schema_migrations` returned `0000`, `0001`, `0002` with zero accounts. Two further empty databases initialized concurrently on that cluster and reran with the same ledger. The container was removed. |
| `node .switchqr/verify-0003-78dffca/<probe>.mjs <engine>` | Local scratch probes `identity`, `rights`, `boundary`, `debug-contract` and `recovery` exited 0 for `sqlite` and `pg`. The cluster ran the PostgreSQL probes and `principal`. The first SQLite interruption used a gap in migration numbers and stopped before SQL execution. The corrected `restore.mjs sqlite` probe used `0002` and confirmed rollback after the first statement. |

| Criterion | Observed on both engines unless specified |
|---|---|
| AC-1 | SQLite pragmas and PostgreSQL catalogs showed eight empty tables, nine restrictive foreign keys and indexes `owner_page`, `membership`, `review_queue` and `account_activity`. Reopening preserved the profile, active Free subscription, owner, name, ID, slug, address, creation time, target and version 1 design with foreground `#14231F` and no logo. |
| AC-2 | One collision succeeded on attempt two. Three gave `STORAGE_UNAVAILABLE`. Eight attempts to remove, replace or alter identity failed. Replay after edit, quota and restart returned the original address with one creation row. Changed input conflicted. Upgrade allowed the refused draft. |
| AC-3 | Concurrent reports shared one pending receipt without changing delivery. Reusing its ID with a different issued or unissued slug gave `CONFLICT`. A fresh unknown slug and malformed input gave `INVALID_INPUT`. Foreign reads and edits failed, invalid references consumed no quota, and folder retries and normalized duplicates behaved as specified. Four ordered pages returned 100 distinct owned codes with correct totals and permissions. Static input failed. Schema and diagnostics showed no visitor data, drafts or private destination leaks. |
| AC-4 | The original slug resolved to B at version 2 with the design and first scan intact. History recorded creation and change with the expected owner and time. Stale, unchanged and six invalid edits preserved B and both entries after reopening. An interrupted history insert returned `STORAGE_UNAVAILABLE` and rolled back. |
| AC-5 | A and B across restart added two scans. Four lookups added none. Concurrent and delayed writes produced daily totals of 11 and 12, lifetime 23 and latest time 18 ms after UTC midnight. Gaps were zero. Both 7 and 90 day limits held. `COUNT_FAILED` preserved the active target. Lookup failure returned `STORAGE_UNAVAILABLE` without a target. |
| AC-6 | Races at limits 3 and 100 gave one winner and one `QUOTA_REACHED`. Identical requests shared one issuance. A save 1 ms before expiry succeeded, a waiting writer received `EDIT_DENIED` at expiry and one transition cleared cancellation. Missing subscriptions blocked writes while forwarding continued. PostgreSQL initialized Free, denied paid inserts, activation, extension and provider changes with `42501`, and refused early expiry with `P0001`. |
| AC-7 | Five links resolved with zero editable while pending. Invalid selections wrote no slots or events. One competing set won. Retry and restart preserved three sorted slots and three access records. Three edits succeeded and two failed. Downloads and designs survived. Resume rejected replacement data and respected restrictions. Release preserved pause. Upgrade restored editing and folders. A prior term selection conflicted. |
| AC-8 | Both engines rejected eight invalid writes, interrupted migrations, changed checksums and unknown version `9999`. No partial table or ledger advance remained. Original histories ran again. The restored SQLite copy matched every field in eight tables, including 239 codes, three restrictions, nine slots and 26 scans. `PRAGMA foreign_key_check` returned no rows. PostgreSQL denied ledger access, schema creation, deletion and truncation. The hosted build exposed no simulator. |

**Separate automated evidence.** `pnpm run test` passed 33 checks including 24 data model tests. `pnpm run test:postgres` passed 22. The [PostgreSQL suite](../../../tests/data-model/postgres.test.mjs) also confirmed concurrent first setup, rejection of an incompatible role without a ledger and preservation of an issued address across [migration 0002](../../../supabase/migrations/0002_subscription_access.sql) and a rerun. Both suites exited 0 with no failures or skips.

## Debug checks after review on 20 December 2026

The [review](../../reviews/2026-12-20-feat-data-model.md) covered `c6a22f5` on `feat/data-model`. With the new assertions against that build, `node --test --test-name-pattern="reports return|second empty|initialize Free" tests/data-model/sqlite.test.mjs tests/data-model/postgres.test.mjs` failed four times. The table grant let the application activate Pro. Creating the same cluster role in a second database aborted setup. Both stores rejected an unissued slug before comparing the saved receipt and returned `INVALID_INPUT`.

| Affected checks | Evidence from the fix based on `c6a22f5` |
| --- | --- |
| AC-3 [report retries](../../../tests/data-model/identity.mjs) | Concurrent identical reports left one pending receipt. Reusing the ID with a different issued or unissued slug returned `CONFLICT`. An unknown slug on a new receipt and a malformed slug still returned `INVALID_INPUT`. |
| AC-1, AC-6 and AC-7 [subscription rights](../../../tests/data-model/rights.mjs) | The application initialized Free and expired elapsed Pro under the account lock. PostgreSQL refused early expiry and direct paid inserts, activation, extension and provider changes. A separate test login simulated paid events. Selection and restart checks passed. |
| AC-8 [PostgreSQL setup and recovery](../../../tests/data-model/postgres.test.mjs) | Two independent databases initialized concurrently and both reran. An incompatible role aborted setup without leaving a ledger. A populated baseline retained its original link through migration `0002` and a rerun. The original migration files and checksums are unchanged. |

Windows, Node.js `24.24.0`, pnpm `10.32.1`, SQLite `3.54.1` and disposable Docker PostgreSQL `17.12`. After the fix, `pnpm run test` passed 33 tests and `pnpm run test:postgres` passed 22. The first permission assertion compared the full driver error to a partial object. Checking the SQLSTATE instead confirmed permission denial (`42501`). Both final suites had zero failures or skips. `pnpm run lint`, `pnpm run format:check`, `pnpm run typecheck` and `pnpm run db:generate` passed. Drizzle found no further schema changes.

Repeat the affected checks above and independent review on the fixed revision. The hosted API and [migration 0002](../../../supabase/migrations/0002_subscription_access.sql) must be used together for expiry. PostgreSQL checks its own clock before accepting expiry. Identities, plan events and application time were simulated. Configured Supabase remains pending. Browser and packaged application checks were outside this debug run.

## Automated regression tests on 20 December 2026

**PASS for local storage.** The [regression suite](../../../tests/data-model/) exercised AC-1 through AC-8 on `feat/data-model` against application revision `fd3c0b668db9b555e5509cf7b2df7e6b649358b7`. All 43 data model tests passed on Windows with Node.js `24.24.0` and pnpm `10.32.1`. No application or migration files changed.

| Root command | Local evidence |
| --- | --- |
| `pnpm install --frozen-lockfile`, `pnpm run build:api`, `pnpm run db:generate` | The install passed with normal store access. pnpm skipped esbuild install scripts. Both API targets compiled. Drizzle found eight tables and no schema changes. |
| `pnpm run test` | 33 passed, including 5 [domain tests](../../../tests/data-model/rules.test.mjs), 19 [SQLite tests](../../../tests/data-model/sqlite.test.mjs) on SQLite 3.54.1 and 9 existing configuration and tooling tests. |
| `pnpm run test:packaged` | The included `pnpm run test:postgres` passed all 19 [local PostgreSQL tests](../../../tests/data-model/postgres.test.mjs) in a disposable Docker container using `public.ecr.aws/supabase/postgres:17.12.0.006`. All 27 existing package checks also passed. |
| `pnpm run lint`, `pnpm run format:check`, `pnpm run typecheck`, `pnpm run build` | All passed. |
| `pnpm run test:export` | All 8 passed on rerun with normal local store access. The sandbox had blocked three pnpm store links and one launcher check had timed out on the first run. |

The final local runs passed 87 tests in total with no failures or skips. This includes the 43 data model tests and 44 existing checks.

Both engines ran 17 shared scenarios with independent databases. [Identity tests](../../../tests/data-model/identity.mjs) covered persistence, collisions, retries, isolation and privacy. [Edit and scan tests](../../../tests/data-model/scans.mjs) preserved the committed destination after a failed history insert, counted exactly two visits across restart and separated count failure from lookup failure. [Rights tests](../../../tests/data-model/rights.mjs) confirmed one winner for the final Free and Pro slots, expiry under lock and three persistent choices among five active links. Invalid drafts and foreign selections returned `INVALID_INPUT` without consuming a key or saving slots.

Both engines rejected interrupted migrations, changed checksums and unknown versions. Restoring a closed SQLite backup reproduced all eight tables and passed the foreign key check. The PostgreSQL application login lacked ledger access, schema creation, deletion and truncation rights.

**Simulated inputs.** Tests supplied identities, clock values, plan events and logo authorization. **Hosted checks remain pending.** No configured Supabase project was used. The storage suite calls internal interfaces. The original QR file, HTTP redirects and packaged downgrade journey belong to later features.

## Verification rerun on 20 December 2026

**PASS for local storage** on `feat/data-model` at `592628c957399b3b7d3e7b205410bbfda97b1775`. All eight criteria and 20 local steps passed. The AC-3 and AC-7 failures recorded below at `1780f98` are resolved. No missing operations, tables or unapplied migrations were observed. The feature remains in progress.

### Environment and commands for the rerun

Windows, Node.js `24.24.0`, pnpm `10.32.1`, SQLite `3.54.1` and PostgreSQL `17.12` in an isolated local container. Both stores started empty. Identity, plan events, the clock and logo authorization were simulated. The probes exercised the compiled storage interfaces with real transactions. HTTP and browser checks belong to later features. Configured Supabase remains pending because this run used local databases only.

| Command from the repository root | Result |
|---|---|
| `pnpm install --frozen-lockfile`, `pnpm run build:api`, `pnpm run db:generate` | All exited 0. pnpm ignored esbuild install scripts. Both targets compiled. Drizzle reported eight tables and no changes. |
| `pnpm run db:migrate:demo .switchqr/verify-0003.sqlite` twice | Both exited 0. After each run, `SELECT version FROM schema_migrations` returned only `0001` and `SELECT count(*) FROM accounts` returned 0. Foreign keys and recursive triggers were enabled. |
| `pnpm run db:migrate:hosted` twice with the temporary local migration login | Both exited 0. Each query of `switchqr_migrations.schema_migrations` returned `0000` and `0001`. Accounts stayed empty. The separate application login lacked ledger access, schema creation, code deletion and truncation privileges. The hosted adapter exposed no plan simulator. |
| `node .switchqr/verify-0003-1780f98/<probe>.mjs <engine>` | Ran the existing local scratch probes `identity`, `rights`, `boundary`, `debug-contract` and `recovery` in that order for `sqlite` and `pg`. All ten exited 0. The directory name identifies the original probes. Both runs loaded the new build. |

### Rerun observations

| Criterion | Evidence from both engines unless specified |
|---|---|
| AC-1 | Eight empty tables, nine restrictive foreign keys and all four named indexes were present. Reopening preserved the verified profile, active Free subscription, owner, ID, address, name, creation time and target. Design version 1 retained `#14231F` and no logo. |
| AC-2 | One collision succeeded on the second attempt. Three returned `STORAGE_UNAVAILABLE`. Eight identity mutations or replacement attempts failed. Replay after edit, reopen and full quota returned the original issuance and one creation row. Changed input conflicted. A refused key succeeded after upgrade. |
| AC-3 | Missing and foreign folders, unauthorized logos and Free premium references returned `INVALID_INPUT` during creation. Usage stayed zero and the corrected confirmation succeeded. Foreign detail, edit and counts returned `NOT_FOUND`. No foreign rows appeared. Folder retries, normalized duplicates and report retries behaved as specified. One pending report left delivery unchanged. Static creation failed. No private markers appeared in diagnostics. Four pages returned 100 unique codes in order with correct totals despite 98 tied times. |
| AC-4 | The same slug resolved to A then B. Versions 1 and 2 recorded creation and change with the correct actor and time. The design and first count survived. Stale, unchanged and six invalid inputs preserved B and its history. A forced history failure returned `STORAGE_UNAVAILABLE` and the committed pair survived reopen. |
| AC-5 | Two increments across restart produced exactly two scans. Four additional lookups added none. Concurrent and delayed writes gave 11 and 12 on adjacent UTC days, lifetime 23 and latest time 18 ms after midnight. Gaps were zero. Both 7 and 90 day windows rejected earlier dates. A failed count preserved the active target. Failed lookup supplied no target. |
| AC-6 | At both 3 and 100 codes, competing confirmations produced one success and one `QUOTA_REACHED`. Identical confirmations shared one issuance. A save 1 ms before expiry succeeded. A waiting writer released at expiry received `EDIT_DENIED`. One transition cleared cancellation. A missing subscription blocked creation and plan changes with `CONFLICT`, denied edits and left forwarding active. |
| AC-7 | All five links resolved while zero were editable. Wrong counts, duplicates, missing and foreign IDs returned `INVALID_INPUT` with no slots or selection events. One competing set won. Three sorted slots and three access records survived retry and restart. Three edits succeeded and two were denied. Designs and downloads remained available. A paused code could be selected. Resume preserved the target, rejected replacements and respected restrictions. Upgrade restored editing and folders. The previous term's selection conflicted. |
| AC-8 | Both stores rejected eight invalid writes. Interrupted migrations, changed checksums and injected version `9999` left no partial objects or new ledger entries. Both original histories ran successfully afterward. A closed SQLite backup matched every field across eight tables, including 239 codes, three restrictions, nine assigned slots and 26 scans. `PRAGMA foreign_key_check` returned no rows. |

## Original verification on 20 December 2026

**FAIL** on `feat/data-model` at `1780f988b8e41f7d7c275be08db5d71114a3d3e9`. Both local engines rejected the unauthorized operations below. The returned errors fall outside the [documented operation contracts](../0003-data-model.md#internal-api-and-transactions). No foreign records were returned, no refused key was consumed and no partial selection was saved. The checklist and scope gate remain open.

| Affected operation | Reproduction on each engine | Observed | Documented failures |
|---|---|---|---|
| AC-3, `createCode` | Create two Pro accounts and a folder for the second. Submit a Website confirmation as the first with that folder. Repeat with an unauthorized logo key. | Foreign folder returned `NOT_FOUND`. Unauthorized logo returned `EDIT_DENIED`. A Free owner submitting a folder also received `EDIT_DENIED`. Retrying the refused key without the folder succeeded. | `INVALID_INPUT`, `QUOTA_REACHED`, `CONFLICT` |
| AC-7, `selectFree` | Expire Pro with five codes. Supply the effective subscription version, two owned IDs and one ID from a second account. | `NOT_FOUND` twice on each engine. The account remained pending with zero slots. | `INVALID_INPUT`, `EDIT_DENIED`, `CONFLICT` |

### Environment and commands

Windows, Node.js `24.24.0`, pnpm `10.32.1`, SQLite `3.54.1` and PostgreSQL `17.12` in a disposable loopback container. After an interrupted setup, Docker Desktop was restarted and PostgreSQL was recreated. The SQLite file still held only migration `0001` and zero accounts. Both stores had eight empty application tables before the first issuance.

| Root command or observation | Result |
|---|---|
| `pnpm install --frozen-lockfile`, `pnpm run build:api` | Exit 0. pnpm skipped esbuild install scripts. Both API targets compiled. |
| `pnpm run db:generate` | Exit 0. Drizzle reported eight tables and no changes. |
| `pnpm run db:migrate:demo .switchqr/verify-0003.sqlite` twice | Both runs exited 0. One ledger entry, `0001`. Both `PRAGMA foreign_keys` and `PRAGMA recursive_triggers` returned 1 on the adapter connection. |
| `pnpm run db:migrate:hosted` twice with a disposable local migration login | Both exited 0. Both queries of `switchqr_migrations.schema_migrations` returned `0000` and `0001`. Each startup query counted zero accounts. |
| `node .switchqr/verify-0003-1780f98/<probe>.mjs <engine>` | Temporary probes `identity`, `rights`, `recovery` and `boundary` ran with `sqlite` and `pg`. Each exited 0 and printed observations, including the mismatches above. These probes exercised the compiled storage interfaces. They are local scratch files outside the regression suite. |

The PostgreSQL application used a separate login in `switchqr_runtime`. Synthetic identities, clock changes, logo authorization and plan events were simulated. The local simulator used `DemoStore` with each database. The hosted adapter had no `applyPlan` method or demo module. Configured Supabase verification remains pending because no authorized hosted test project was used. HTTP, browser and deployment checks belong to later features.

### Runtime evidence

Results matched on SQLite and local PostgreSQL unless specified. All twelve internal operations ran. No missing tables or unapplied migrations were observed.

| Criterion | Observations |
|---|---|
| AC-1 passed | Live column counts in spec order were 7, 7, 4, 18, 5, 4, 6 and 7. Two identities and a named Website code survived reopening. Profile, active Free subscription version 1, owner, ID, slug, configured address, creation time, destination and design matched. The default was version 1, `#14231F`, no logo. |
| AC-2 passed | A collision succeeded on attempt two. Three collisions gave `STORAGE_UNAVAILABLE`. Eight delete, replacement or identity changes failed per engine. After edit, reopen and full quota, replay returned the same issuance with one creation row. Changed input conflicted. An upgrade allowed the refused fourth draft. |
| AC-3 failed on the error contract | Private detail, save and counts returned `NOT_FOUND` and the other list was empty. Folder retries succeeded, normalized duplicates conflicted and separate owners could reuse the name. One repeated report stayed pending, changed input conflicted and delivery stayed active. Four pages of 25 contained 100 distinct IDs, including 98 tied times. Owner, ordering, hostname, rights and totals matched. Static creation failed. No visitor or draft columns, history URLs or private diagnostic values appeared. |
| AC-4 passed | A became B at version 2 with the same address, design and earlier scan. History contained only versions 1 and 2 with the expected actor and time. Stale, unchanged, credentialed, malformed, control character and normalized loop cases preserved the committed pair after reopening. Forced history failure gave `STORAGE_UNAVAILABLE` and rolled back. |
| AC-5 passed | First two active resolutions across restart added two scans. Four lookups alone added none. Concurrent and late writes produced 11 and 12 in adjacent UTC days, lifetime 23 and latest time 18 ms after midnight. Empty history returned zero and null. Gaps were zero. Both 7 and 90 day windows rejected earlier dates. Interrupting counts gave `COUNT_FAILED` without affecting resolution. Interrupting lookup gave `STORAGE_UNAVAILABLE` without a target. |
| AC-6 passed | At 3 and 100 retained codes, including paused and restricted rows, separate connections competing for the final slot gave one success and one `QUOTA_REACHED`. Matching confirmations shared one creation row. A save 1 ms before scheduled expiry succeeded. A waiting writer released at expiry received `EDIT_DENIED`. Expiry committed once and cleared cancellation. Removing a disposable subscription blocked edits and issuance but preserved active delivery. |
| AC-7 failed on the error contract | Five active resolutions and zero edits while pending. Wrong counts and duplicates gave `INVALID_INPUT`. Competing choices yielded one success and one conflict. Sorted slots 1 to 3, three access entries and the identical retry survived restart. Three edits succeeded and two were denied. Downloads, folders and logos were retained. A paused code could be chosen. Resume rejected replacement data and restrictions. Release preserved pause. Upgrade restored editing and folders. An earlier term's version conflicted after the next expiry. |
| AC-8 passed locally | SQLite table and foreign key pragmas and PostgreSQL catalogs showed nine restrictive foreign keys and the four named indexes. Both rejected eight invalid writes covering versions, slots, design, content type, folder ownership, history changes and UTC day mismatch. PostgreSQL privilege queries denied ledger access, schema creation, deletion and truncation. Both migrations rejected an interrupted statement, changed checksum and injected version `9999` without partial objects or new ledger rows. Original histories ran again. A closed SQLite backup restored all eight tables field for field, including 12 accounts, 228 codes, 3 restricted rows, 3 slots and 26 scans. `PRAGMA foreign_key_check` returned no rows. |

Repeat the failure cases above and the affected ownership, retry and selection checks after correction.

## Focused debug checks on 20 December 2026

The shared folder and logo checks returned edit errors during creation. The selection path used the same missing record error as an individual code lookup. The fix distinguishes invalid input to a new confirmation or selection from denied edits to existing records. A missing or inconsistent subscription now gives `CONFLICT` on creation and simulated plan changes. Delivery stays independent.

On Windows with Node.js `24.24.0` and pnpm `10.32.1`, the scratch probe `node .switchqr/verify-0003-1780f98/debug-contract.mjs <engine>` exited 1 on `1780f98` and 0 after rebuilding with `pnpm run build:api`. Both `sqlite` and `pg` used disposable local databases. Plan changes, the clock and logo authorization were simulated. The existing nine configuration and tooling tests passed with `pnpm run test`.

| Regression to cover | Observed after the fix on both engines |
|---|---|
| AC-3 creation and editing | Missing or foreign folders, unauthorized logos and Free premium references gave `INVALID_INPUT` during creation. Usage remained zero. The same key worked with authorized references. Editing retained `NOT_FOUND` for foreign records and `EDIT_DENIED` for unauthorized logos. |
| AC-7 selection | Missing, foreign and duplicate IDs gave `INVALID_INPUT`. No slots or selection events were written. A valid retry survived restart. Changed sets and stale versions gave `CONFLICT` and an ineligible account received `EDIT_DENIED`. |
| AC-2 and AC-6 retries and rights | Replay at quota returned the original issuance. A new draft returned `QUOTA_REACHED`. Removing the subscription blocked creation and simulated plan changes with `CONFLICT`. The saved link still resolved. |

The companion `rights.mjs` probe also confirmed one winner for the last Free and Pro slots, five active resolutions after expiry and exactly three editable codes after selection and restart. Repeat AC-3 and AC-7 with the AC-2, AC-6 and AC-8 compatibility checks during the next verification. The earlier failed gate remains open. Configured hosted checks remain pending.

## Verification procedure

Use disposable stores and synthetic inputs. Record the revision, Node and pnpm versions, database engine, commands and observations for each run. Keep SQLite, local PostgreSQL, simulated plan changes and configured hosted results separate. Do not record private field values.

Run `pnpm install --frozen-lockfile` and `pnpm run build:api` from the root. Import `openDemo` from `apps/api/dist/demo/db/demo.js` with a fresh file, a fixed public origin and a controllable millisecond clock. For PostgreSQL use `openHosted` from `apps/api/dist/hosted/db/hosted.js` with an HTTPS origin and a restricted server login. A local harness can construct `DemoStore` with `postgresDatabase` for simulated plan events. The hosted build must omit the simulator.

## AC-1. Persistence

- [x] Run `pnpm run db:migrate:demo .switchqr/verify-0003.sqlite` on a new file. Check the eight empty application tables, foreign keys and migration ledger. Repeat without adding data.
- [x] Open two verified identities and save a named Website code. Close all connections, reopen and compare the profile, Free subscription, owner, creation time, ID, slug, destination and version 1 design. Expect the configured origin plus `/r/` and the slug, default foreground `#14231F` and no logo.

## AC-2. Permanent identity

- [x] Replay a confirmation after editing, reaching quota and reopening. Expect one address and one creation record. Change the original input and expect `CONFLICT`. Retry a refused draft after increasing capacity.
- [x] Override the slug generator in a local harness. Force one collision, then three. Expect a new address in the first case and `STORAGE_UNAVAILABLE` in the second. Check that the original mapping survives delete, replacement and identity update attempts.

## AC-3. Isolation and privacy

- [x] Attempt detail, list, save, count, selection, folder and logo access as another owner. Confirm no private rows cross accounts. Check that normalized folder names are unique per owner and that identical folder retries succeed.
- [x] Submit a report twice, then change its fields with the same UUID. Expect one pending report, a conflict and unchanged delivery. Check the schema and diagnostic callback for Static input, draft data, visitor information, private markers and full URLs.
- [x] Page through more than 25 owned rows with tied update times. Check ordering, distinct IDs, action flags, hostnames and grouped totals.

## AC-4. Atomic edits

- [x] Save B over A. Confirm the same slug resolves to B, the version advances once and one history row records the owner, time and resulting version without a URL. Compare the design and old counts.
- [x] Try stale, unchanged, credentialed, malformed, control character and normalized redirect loop inputs. Force a history insert failure. Reopen and compare the committed destination, version and history after each attempt.

## AC-5. Count integrity

- [x] Resolve A, increment once, save B, reopen, resolve B and increment once. Expect exactly two additional requests. Resolve without incrementing for HEAD and non scan actions. HTTP behavior belongs to the redirect feature.
- [x] Race increments on both sides of UTC midnight and submit older times last. Compare daily counts, range sum, lifetime sum and latest instant. Check missing days, empty history and inclusive 7 and 90 day windows. Expect `RANGE_DENIED` beyond them.
- [x] Interrupt counting after resolution and expect `COUNT_FAILED` with the prior active result intact. Interrupt lookup separately and expect `STORAGE_UNAVAILABLE` without a target.

## AC-6. Quotas

- [x] Confirm defaults of 3 and 100. From two connections race different confirmations for the last Free and Pro slots. Expect one success and one `QUOTA_REACHED`. Include paused and restricted codes. Repeat with one confirmation and expect one issuance.
- [x] Schedule cancellation and compare writes just before and at the paid boundary. Hold the account lock across expiry. Check that the waiting writer uses the later time, that expiry commits once and that missing entitlements block edits without affecting resolution.

## AC-7. Downgrade

- [x] Expire Pro with five active codes. Confirm five resolutions and zero edits while pending. Reject wrong counts, duplicate IDs and foreign IDs. Race two valid sets and expect exactly one committed choice of three in sorted order.
- [x] Retry the winning set, reopen and compare slots and access history. Check retained logos and folders, download rights and independent pause and restriction flags. Reject a replacement destination during resume. Clearing a restriction must preserve a pause.
- [x] Upgrade, check editing and folder access, then expire again. Reject the first period's delayed selection using its stale subscription version.

## AC-8. Compatibility and recovery

- [x] Run `pnpm run db:generate` and expect no schema changes. With `DATABASE_URL` scoped to an isolated local PostgreSQL migration login, run `pnpm run db:migrate:hosted` twice. Compare constraints, indexes and outcomes above. Check that `switchqr_runtime` lacks migration, schema creation and deletion privileges.
- [x] On copies of both histories, interrupt a migration after its first statement, then try a changed checksum and an unknown version. Expect no partial objects or ledger advance. Restore the original files and rerun.
- [x] Close all SQLite connections, restore a consistent backup into another file and compare account and code counts, owner and slug mappings, designs, flags, slots, history and daily totals. Keep the public origin and referenced objects unchanged.
- [ ] Configured hosted checks remain pending until an authorized test project is available. Keep local PostgreSQL results separate.
