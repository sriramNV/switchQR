# Verify the data model

[Feature 3](../../scope/foundation.md#data-model) · [Spec 0003](../0003-data-model.md#requirements) · [Storage interface](../../../apps/api/src/db/application/contracts.ts)

Use disposable stores and synthetic inputs. Record the revision, Node and pnpm versions, database engine, commands and observations for each run. Keep SQLite, local PostgreSQL, simulated plan changes and configured hosted results separate. Do not record private field values.

Run `pnpm install --frozen-lockfile` and `pnpm run build:api` from the root. Import `openDemo` from `apps/api/dist/demo/db/demo.js` with a fresh file, a fixed public origin and a controllable millisecond clock. For PostgreSQL use `openHosted` from `apps/api/dist/hosted/db/hosted.js` with an HTTPS origin and a restricted server login. A local harness can construct `DemoStore` with `postgresDatabase` for simulated plan events. The hosted build must omit the simulator.

## AC-1. Persistence

- [ ] Run `pnpm run db:migrate:demo .switchqr/verify-0003.sqlite` on a new file. Check the eight empty application tables, foreign keys and migration ledger. Repeat without adding data.
- [ ] Open two verified identities and save a named Website code. Close all connections, reopen and compare the profile, Free subscription, owner, creation time, ID, slug, destination and version 1 design. Expect the configured origin plus `/r/` and the slug, default foreground `#14231F` and no logo.

## AC-2. Permanent identity

- [ ] Replay a confirmation after editing, reaching quota and reopening. Expect one address and one creation record. Change the original input and expect `CONFLICT`. Retry a refused draft after increasing capacity.
- [ ] Override the slug generator in a local harness. Force one collision, then three. Expect a new address in the first case and `STORAGE_UNAVAILABLE` in the second. Check that the original mapping survives delete, replacement and identity update attempts.

## AC-3. Isolation and privacy

- [ ] Attempt detail, list, save, count, selection, folder and logo access as another owner. Confirm no private rows cross accounts. Check that normalized folder names are unique per owner and that identical folder retries succeed.
- [ ] Submit a report twice, then change its fields with the same UUID. Expect one pending report, a conflict and unchanged delivery. Check the schema and diagnostic callback for Static input, draft data, visitor information, private markers and full URLs.
- [ ] Page through more than 25 owned rows with tied update times. Check ordering, distinct IDs, action flags, hostnames and grouped totals.

## AC-4. Atomic edits

- [ ] Save B over A. Confirm the same slug resolves to B, the version advances once and one history row records the owner, time and resulting version without a URL. Compare the design and old counts.
- [ ] Try stale, unchanged, credentialed, malformed, control character and normalized redirect loop inputs. Force a history insert failure. Reopen and compare the committed destination, version and history after each attempt.

## AC-5. Count integrity

- [ ] Resolve A, increment once, save B, reopen, resolve B and increment once. Expect exactly two additional requests. Resolve without incrementing for HEAD and non scan actions. HTTP behavior belongs to the redirect feature.
- [ ] Race increments on both sides of UTC midnight and submit older times last. Compare daily counts, range sum, lifetime sum and latest instant. Check missing days, empty history and inclusive 7 and 90 day windows. Expect `RANGE_DENIED` beyond them.
- [ ] Interrupt counting after resolution and expect `COUNT_FAILED` with the prior active result intact. Interrupt lookup separately and expect `STORAGE_UNAVAILABLE` without a target.

## AC-6. Quotas

- [ ] Confirm defaults of 3 and 100. From two connections race different confirmations for the last Free and Pro slots. Expect one success and one `QUOTA_REACHED`. Include paused and restricted codes. Repeat with one confirmation and expect one issuance.
- [ ] Schedule cancellation and compare writes just before and at the paid boundary. Hold the account lock across expiry. Check that the waiting writer uses the later time, that expiry commits once and that missing entitlements block edits without affecting resolution.

## AC-7. Downgrade

- [ ] Expire Pro with five active codes. Confirm five resolutions and zero edits while pending. Reject wrong counts, duplicate IDs and foreign IDs. Race two valid sets and expect exactly one committed choice of three in sorted order.
- [ ] Retry the winning set, reopen and compare slots and access history. Check retained logos and folders, download rights and independent pause and restriction flags. Reject a replacement destination during resume. Clearing a restriction must preserve a pause.
- [ ] Upgrade, check editing and folder access, then expire again. Reject the first period's delayed selection using its stale subscription version.

## AC-8. Compatibility and recovery

- [ ] Run `pnpm run db:generate` and expect no schema changes. With `DATABASE_URL` scoped to an isolated local PostgreSQL migration login, run `pnpm run db:migrate:hosted` twice. Compare constraints, indexes and outcomes above. Check that `switchqr_runtime` lacks migration, schema creation and deletion privileges.
- [ ] On copies of both histories, interrupt a migration after its first statement, then try a changed checksum and an unknown version. Expect no partial objects or ledger advance. Restore the original files and rerun.
- [ ] Close all SQLite connections, restore a consistent backup into another file and compare account and code counts, owner and slug mappings, designs, flags, slots, history and daily totals. Keep the public origin and referenced objects unchanged.
- [ ] Configured hosted checks remain pending until an authorized test project is available. Keep local PostgreSQL results separate.
