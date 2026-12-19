# 0003. Data model

**Date**: 2026-12-19
**Status**: In Progress

## Summary

Anita can change her café menu without replacing the printed QR or losing its scan history. Each Editable code keeps one owner and one permanent public address. A plan change affects what Anita can edit. Active links keep forwarding after Pro expires.

## Context

[Foundation item 3](../scope/foundation.md#data-model) supplies the storage rules for the [original file](../scope/printing.md) and [downgrade](../scope/plans.md) checkpoints. A retry after a lost response could otherwise use the last Free slot twice. A plan change racing a save could leave the dashboard and the printed link pointing at different menus.

The [brief](../SwitchQR-build-brief.md#data-model) defines the minimum records. [Spec 0001](0001-stack-and-architecture.md#build-and-runtime-configuration) fixes the two storage environments and the public origin. The [API workspace](../../apps/api/package.json) has separate entry points and no database schema or Drizzle dependency yet. The local package must work without hosted credentials.

## Requirements

As an owner, I want to reopen my saved design and change the destination of the original QR. As a visitor, I want the current menu even if counting fails. As an operator, I want to recover the records without giving a printed address to someone else.

The checks below exercise storage through the API's internal interfaces. Browser, HTTP and deployment evidence belongs to the features that use them. An internal test can supply an authenticated owner, a clock and synthetic plan changes without enabling sign in or billing.

* **AC-1. Persistence.** Apply the initial migration to an empty SQLite file. Save two accounts and a named Editable website code. Close all connections, reopen the same file and apply pending migrations again. The owner, profile, subscription, code ID, slug, destination, design and creation time match. Initialization adds no sample records.
* **AC-2. Permanent identity.** One confirmed request yields one address even after a lost response, edit or restart. Reusing its key with changed input fails. Force a slug collision and verify the original mapping is untouched. Attempts to delete, reassign or rename an issued slug fail.
* **AC-3. Isolation and privacy.** A second account cannot read or change the first account's codes, designs, folders, selection, history or totals. Duplicate folder names fail within one account. A report leaves delivery unchanged. Static payloads, visitor profiles and full destinations in change records or diagnostics are absent.
* **AC-4. Atomic edits.** Saving B replaces A and appends one change under the same code ID. A stale version, invalid destination or failed history insert leaves the committed pair intact. A new lookup after commit sees B. Earlier counts and the saved design survive.
* **AC-5. Count integrity.** Two eligible resolutions, one at A and one at B across a restart, add exactly two scans. Concurrent increments and out of order writes retain the correct UTC buckets, lifetime sum and latest instant. A failed increment leaves the resolved destination available. A failed lookup supplies no destination.
* **AC-6. Quotas.** With one place left, two different concurrent creates yield one success at both Free and Pro limits. Retained paused and restricted codes count. A scheduled cancellation preserves Pro until the paid period ends. Expiry racing a write applies the rights at the serialized decision time.
* **AC-7. Downgrade.** Five active codes still resolve after expiry. Before selection none can be edited. Exactly three distinct owned choices commit together and survive restart. A different choice cannot replace them during that Free period. Read only codes retain downloads, pause and resume at the saved destination only. Support restrictions prevail. Upgrade restores editing and folder access.
* **AC-8. Compatibility and recovery.** The SQLite migration and generated PostgreSQL migration implement the same constraints and transaction outcomes. A failed migration cannot advance the recorded version. A restored local copy preserves issued addresses, ownership, restrictions, selections and totals. Record hosted checks separately as pending until run.

## Options considered

| Approach | Benefit | Cost |
|---|---|---|
| One document per account | One read restores a small workspace. | Each scan competes with owner edits. Global slug uniqueness and lookups need a separate index. |
| Related tables with current values and a small change history | One indexed lookup serves a scan. Transactions protect edits, quotas and selection. | Both databases need migrations and the same behavior checks. |
| Rebuild state from a complete event history | Past account states can be reconstructed. | Forwarding needs a current copy or replay. Retaining every destination increases privacy and recovery costs. |

## Decision

Use related tables with current values and a small change history. The code row owns the permanent slug, current destination and saved design. The account owns the choice of editing slots. The database protects identity and relationships. The API domain decides permissions inside a transaction.

**Implementation skills**: `database-design` (`~/.agents/skills/database-design/`) for keys, indexes and migration checks.

## Rationale

A visitor needs one committed destination. Looking it up by slug without joining billing or counting tables keeps both failures out of that lookup. A unique slug on a permanent row is sufficient while deletion is excluded. A separate reservation table becomes necessary before any future purge can remove that row.

Saving a confirmation key on the code lets a retry find it even at full quota. Comparing with the current destination would misclassify a retry after an edit. A fingerprint of the initial input handles that case without keeping a second copy of the URL. Daily totals cost one row per active day and avoid keeping individual visits. Summing them avoids a second counter that can drift.

## Feature design

### Data model

Each row below names its primary key (PK), foreign keys (FK, references to other rows) and required fields. Only fields marked `?` may be null. IDs are server generated UUIDs unless they come from a parent, identity provider or confirmation. A timestamp is a UTC instant with millisecond precision. SQLite stores canonical UUID text, integer epoch milliseconds and booleans constrained to 0 or 1. PostgreSQL uses `uuid`, `timestamptz(3)` and `boolean`. A day is `YYYY-MM-DD` in SQLite and `date` in PostgreSQL. Both use integers for versions and slots, 64 bit integers for counts and text for other values.

| Table | Keys and relationships | Fields and constraints |
|---|---|---|
| `accounts` | PK `id`. Unique `auth_user_id` for one verified subject per account. | `email`, `display_name`, `created_at`, `selection_state` (`none`, `pending`, `locked`), `selection_limit?` null for none and required positive for pending or locked choices. |
| `subscriptions` | PK and FK `account_id` to accounts. Create one with each account. Unique nonnull `provider_ref?`. | `plan` (`free`, `pro`), `status` (`active`, `expired`), `paid_through?`, `cancel_at_end` boolean, `version`. Free starts active with no end or cancellation. Pro requires an end. Only active Pro can be scheduled to cancel. |
| `folders` | PK `id`, FK `owner_id` to accounts. Many per owner. Unique `(owner_id, id)` and `(owner_id, name_key)`. | `name`, `name_key` from trimmed name, Unicode NFC normalization and locale independent lowercase in the API. Use exact comparison in both stores. |
| `editable_codes` | PK `id`, FK `owner_id` to accounts. Unique `slug`, `(owner_id, id)`, `(owner_id, create_key)` and `(owner_id, free_slot)` for assigned slots. FK `(owner_id, folder_id?)` to folders. | `create_key` UUID, `create_fingerprint`, `name`, `content_type` (`website`, `whatsapp`, `social`), `destination`, `design_version`, `foreground`, `logo_key?`, `paused` and `restricted` booleans, positive `free_slot?`, `version`, `created_at`, `updated_at`. |
| `destination_changes` | PK `(code_id, code_version)`. FK `(actor_id, code_id)` to `editable_codes(owner_id, id)`. One owner can make many changes. | `changed_at`, `change_type` (`created` or `destination_changed`). Append only. No old or new URL. |
| `daily_scans` | PK `(code_id, utc_day)`, FK `code_id` to codes. Zero or more days per code. | Positive `request_count`, `last_request_at` within that UTC day. An absent day contributes zero. |
| `abuse_reports` | PK `id` from the submission UUID. FK `slug` to an issued code. Many reports per slug. | `category` (`phishing`, `malware`, `spam`, `other`), `description?`, `submitted_at`, `review_state` (`pending`, `dismissed`, `upheld`). Starts pending. |
| `access_changes` | PK `id`, FK `account_id` to accounts. Optional FK `(account_id, code_id?)` to owned code. | `occurred_at`, `actor_kind` (`owner`, `system`, `support`), `actor_ref` (trusted subject or service name), `action` (`plan_changed`, `selection_locked`, `paused`, `resumed`, `restricted`, `released`). |

### Keys and invariants

* Enforce nonnull fields, allowed values, positive numbers, uniqueness and restrictive foreign keys in both migrations. Enable and verify SQLite foreign keys on every connection. Use database guards against deleting a code or changing its ID, owner, slug, creation key, fingerprint or creation time. Disallow replacement writes and cascading deletes. A reset may clear demo activity only while preserving issued reservations. No purge or ownership transfer ships here.
* Generate 16 random bytes on the server, encode as 32 lowercase hexadecimal characters and compare slugs exactly. Generate the internal ID independently. Reject any destination that fails the server's absolute HTTP or HTTPS validation, contains credentials or unsafe control characters, or loops back into SwitchQR redirects. Compare parsed origins and normalized paths. Never fetch the target. Only Website is enabled initially. Later web formats store the final validated link once.
* Start code and subscription versions at 1. Each effective change increments its version once. Set both code times on creation and advance `updated_at` on changes. Scans never change that version. Insert the creation history row with version 1. Later history uses the resulting code version, so gaps are valid.
* Design version 1 means square modules, white background, four clear modules and an uppercase six digit hex foreground with `#`, default `#14231F`. A null logo means none. Keep only an immutable owner scoped object key for a saved logo. Authorize that reference before saving or serving it. A failed upload leaves the previous design intact. Preserve old render rules and referenced objects on downgrade. Export size and format are per download.
* Unique keys cover slug lookup, retry, quota and folder names. Add `editable_codes(owner_id, updated_at, id)` for stable owner pages and `(owner_id, folder_id)` for folder membership. Index reports by `(review_state, submitted_at, id)` and access changes by `(account_id, occurred_at, id)`. Read daily ranges by their primary key. Group counts for the requested owner in one query.

### State transitions

**Account rights.** Derive the effective plan on every protected read and write using the server clock. Pro applies only while active and strictly before `paid_through`. Cancellation leaves that instant unchanged. At expiry the effective plan is Free immediately. Reads derive the selection state below even if expiry has yet to be written. The next committed account write marks elapsed Pro expired, clears cancellation, saves that state and records the transition once. No timer is required.

| Event | Selection state and permission |
|---|---|
| New Free account or Free within quota | `none`, no slots assigned. All retained codes are editable. Creation requires usage below the limit. |
| Pro starts or renews | All retained codes are editable and folders become available. A genuine upgrade clears prior slots and sets `none` in the same transaction. A repeated event has no further effect. |
| Pro ends above Free quota | `pending` with the applicable Free limit saved. All codes keep their delivery state. Suspend content, name, design and folder changes until selection. |
| Owner confirms a selection | Require exactly the saved limit of distinct owned IDs, including any chosen paused codes. Assign slots 1 through the limit in sorted ID order and set `locked` atomically. Only those codes allow Free edits. An identical set is a successful retry. Reject a different set. |
| Free account stays over quota | Keep the choice across refresh, restart, pause, restriction and repeated expiry. Selecting a code never grants Pro features. A later genuine Pro period permits a fresh choice on its next expiry. |

Use validated server plan settings with Free 3 and Pro 100 by default. Count every retained code. A change to the Free limit for existing selections needs an explicit migration of the saved limits and choices. Never silently rotate them. Deny new edits or creation if entitlement data is missing or inconsistent. Delivery remains independent.

**Delivery.** A new code starts with both flags false. Support alone can set or clear `restricted`. An owner can pause even while restricted. Resume rejects a restriction and accepts no replacement destination or other edits. Clearing a restriction preserves any pause. Check restriction first, then pause, then return the saved target. Reports only enter a review queue. Only a human review can close a report, with any restriction a separate authorized action.

### Internal API and transactions

The application defines these storage operations with plain data. Infrastructure implements them in `apps/api`. No new public endpoint, client package, billing integration or screen belongs to this feature. The later controllers in [brief §6](../SwitchQR-build-brief.md#application-operations) own HTTP validation and rate limits.

| Operation and caller | Required inputs | Result and expected failures |
|---|---|---|
| `openAccount`, trusted identity adapter | Verified subject, email and initial display name | Existing profile or new Free account with subscription. Missing identity gives `UNAUTHENTICATED`. |
| `getOwned`, `listOwned`, signed in owner | Account context, code UUID for detail or optional page cursor for list | Owned fields, usage, allowed actions and totals. Page by descending update time then ID, 25 rows and next cursor. Missing or foreign ID gives `NOT_FOUND`. |
| `createCode`, owner | Confirmation UUID, name, type, destination, optional design and folder ID | ID and permanent address, or `INVALID_INPUT`, `QUOTA_REACHED`, `CONFLICT`. |
| `saveCode`, owner | ID, expected version, explicit allowed fields or a single pause or resume command | Saved version, or `NOT_FOUND`, `EDIT_DENIED`, `INVALID_INPUT`, `CONFLICT`. |
| `applyPlan`, trusted simulator in demo only | Account ID, expected subscription version and target subscription fields | Effective plan and selection state, or `INVALID_INPUT`, `CONFLICT`. Hosted clients have no such grant. |
| `selectFree`, owner | Expected subscription version and list of code IDs | Locked choices, or `INVALID_INPUT`, `EDIT_DENIED`, `CONFLICT`. |
| `resolve`, public redirect handler | Exact slug | Internal active result with ID and destination, unavailable, `NOT_FOUND` or `STORAGE_UNAVAILABLE`. |
| `incrementDay`, redirect handler only | Resolved ID and instant for one active GET | Committed increment or `COUNT_FAILED`. |
| `readCounts`, owner | Code ID and inclusive UTC dates | Daily series, range sum, lifetime and last instant, or `NOT_FOUND`, `RANGE_DENIED`. |
| `createFolder`, Pro owner | Folder UUID for retries and validated name | Owned folder or `EDIT_DENIED`, `CONFLICT`. |
| `recordReport`, public report handler | Submission UUID, issued slug, category and optional description | Receipt or `INVALID_INPUT`, `CONFLICT`. No owner data. |
| `setRestriction`, trusted support | Code ID, expected version, desired boolean and support subject | Saved state or `NOT_FOUND`, `CONFLICT`. |

**Serialize account changes.** Use a short SQLite write transaction (`BEGIN IMMEDIATE`) or lock the PostgreSQL account row before reading its subscription and codes. Always acquire the account first, then affected codes in ID order. Sample time after locking. Check ownership, current rights, usage and versions under this lock. Commit the mutation and required history together. Roll back all changes on failure. Never hold locks across a network request. Return `STORAGE_UNAVAILABLE` on exhausted lock waits or storage failure. Retry a whole transaction only after confirmed rollback.

**Confirm once.** The caller keeps one UUID per confirmed attempt through retries. Validate the original request. Compute a SHA256 fingerprint over the UTF8 JSON encoding of `[1, trimmedName, contentType, serializedUrl, designVersion, foreground, logoKey, folderId]` with resolved defaults, explicit nulls and no extra whitespace. Under the lock, check the owner and key before enforcing quota or charging another slot. Matching input returns the existing ID and slug without rewriting current fields. Different input gives `CONFLICT`. For a new request, check rights and quota, then insert. On a slug collision roll back and retry with a fresh candidate, at most three attempts total. Exhaustion gives `STORAGE_UNAVAILABLE`. A refused draft consumes no key.

**Bind choices to the Free period.** Read subscription and usage together. Return the effective subscription version, including the one increment due for an elapsed active Pro term. Compare the supplied version after normalizing expiry under lock. Reject stale selections from an earlier term, repeated IDs, wrong counts or foreign codes before assigning any slot. The selection itself leaves the subscription version unchanged, so identical retries still work.

**Other writes.** A stale code or subscription version gives `CONFLICT` and requires a fresh read. A current version with unchanged values adds no history. A repeated report or folder UUID with the same original fields returns the existing receipt or folder. Different fields conflict. Append an access change for each actual transition. Record each selected code under the same lock. A failure to append required history aborts the change.

**Count separately.** Resolve from committed data on every request. The redirect handler returns `302` and `Cache-Control: no-store` for active GET and HEAD. Only an active GET submits one independent increment. Insert a new day with count 1 or atomically add 1 and retain the later timestamp on conflict. Never retry an uncertain commit. Report count failure separately and keep the active result. A missing slug maps to 404, paused or restricted to unavailable, and failed storage lookup to a temporary service error without a fallback.

### Value sourcing

| Value | Source |
|---|---|
| Owner, actor and account fields | Verified demo subject or hosted Auth subject maps to `accounts.auth_user_id`. Email comes from that identity. Initial display name comes from the fixture or validated profile. The server supplies actor and time. |
| Subscription | Initial Free values come from account creation. A trusted demo fixture supplies the simulated status, paid period and cancellation flag. Provider reference stays null in demo. A future verified billing adapter alone supplies hosted provider values. |
| Permanent URL and design | Validated `PUBLIC_ORIGIN` plus `/r/` and the stored slug. Render from the saved design version, foreground and authorized logo. Request headers never supply the origin. |
| Editing rights and usage | Subscription, server instant, configured limits, count of owned rows, selection state and slot. Free cannot assign folders or change premium settings. Existing folder and logo references stay intact. |
| Destination and availability | The single matching code row supplies both flags and current destination. Owner summaries derive the hostname from that destination. |
| Day, totals and last scan | Bucket by UTC resolution instant. Sum daily rows for lifetime, filter for the requested range and take the maximum last instant across history. No history gives 0 and null. Include today in the last 7 Free or 90 Pro UTC days by default. Fill missing days with zero and reject requests outside the allowed window. |
| Report and change history | Validated submission fields, trusted clock and resulting mutation version or access action. The caller cannot supply review state or history. |

### Security and retention

Derive account scope on the server for every private read, join and write, including counts and later exports. Use parameters for values. Restrict hosted tables to server access outside browser exposed schemas. Keep migration privileges separate from application access. The public resolver returns only a redirect or neutral failure to visitors. No demo identity or plan controls enter the hosted build.

Store no Static input, draft, visitor IP, user agent, referrer, raw scan event, password, payment details or token. Treat email, editable targets, fingerprints, object references and report text as private. Diagnostics carry operation, stable error code and duration only. Track lookup and count failures independently. Preserve code rows, changes and daily aggregates for the prototype. Plan windows govern visibility. Before any pruning, preserve lifetime totals and last activity, and agree retention for personal data and reports with the operator.

### Migration and recovery

Keep the demo at `/app/data/switchqr.sqlite` on `demo-data`. Use ordered local SQL under `apps/api/src/db/migrations/sqlite/`. Generate the hosted SQL from the API Drizzle schema into the single `supabase/migrations/` history. Keep `DATABASE_URL` private to the hosted server and migration process. No new credentials are needed for local work.

The proposed root commands are `pnpm run db:migrate:demo` for the local file and `pnpm run db:migrate:hosted` for an explicit hosted release step. Record each migration version and checksum with its successful transaction. Stop on an unexpected version or changed checksum. Migrations never seed, reset or downgrade. The demo may apply pending migrations on first open. Feature 5 supplies fixtures separately on first initialization or explicit local reset. Hosted startup never migrates.

Before upgrading populated storage, the operator takes a consistent backup and restores it into an isolated copy. Compare account and code counts, slug mappings, designs, slot assignments, flags and daily sums. Preserve the origin and logo objects. Prefer additive changes and roll back to a compatible image. After a failed migration, check the last committed version before retrying. If a restore is essential, stop writes and reconcile every issuance and change since the backup before reopening. Keep issuance blocked if any slug is unaccounted for.

### Critical test scenarios

| Fixture | Evidence to collect |
|---|---|
| Empty file, two owners and a reopened file | Compare saved fields, deny foreign reads and folder assignments, inspect diagnostics for synthetic private markers (AC-1, AC-3). |
| Lost response, forced collision, two writers at the limit | Replay after editing and filling quota. Check keys, usage and history. Try mutating and deleting a slug directly (AC-2, AC-6). |
| Table menu at A then B | Fail a history write, retry the save, reopen and resolve the same slug. Race increments across UTC midnight. Inject count and lookup failures separately. HEAD, local preview, download, health, unknown, paused and restricted paths submit no increment (AC-4, AC-5). |
| Five active Pro codes and a controlled clock | Check immediately before and at expiry. Race conflicting choices. Reopen, pause and resume an unselected code, try to override a restriction, then upgrade. After a later expiry reject a delayed selection from the first term (AC-6, AC-7). |
| Disposable database copy | Interrupt migration, rerun it, compare restored records and repeat the contract against PostgreSQL. Identify simulated, local and configured hosted results separately (AC-8). |

## Build plan

1. [x] Define the plain account and code interfaces and one baseline SQLite migration. Save one owned Website code, close the file and recover its address and design. Covers **AC-1**, **AC-2**.
2. [x] Add owner scoped reads and guarded edits with history. Exercise the same slug at A and B with independent daily increments and failure injection. Covers **AC-3**, **AC-4**, **AC-5**.
3. [x] Serialize creation, retry, expiry and selection. Exercise limits, competing writes and independent pause and restriction flags across reopen. Covers **AC-2**, **AC-6**, **AC-7**.
4. [x] Map the same constraints into Drizzle, generate the hosted baseline and expose explicit migration commands. Compare adapter contracts, test local recovery and record unavailable hosted evidence. Covers **AC-1** through **AC-8**.

## Consequences

The operator maintains two migration histories and tests the same rules twice. Account writes can briefly wait for one another. Scan writes stay outside those transactions. Retaining daily rows makes lifetime reads grow with active days. Access history is required for rights and delivery changes.

## Follow-up

* [ ] Feature 5 owns demo identities, fixture initialization, profile UI and the packaged volume test. Features 8 through 14 own the user journeys, HTTP behavior and original file checks.
* [ ] Feature 24 owns hosted integration and release recovery evidence. Hosted Auth, isolation, Storage, redeploy and cold start checks remain pending. Live billing stays off.
* [ ] The API guide can reference the `database-design` skill for schema and migration conventions when its context is next updated.
