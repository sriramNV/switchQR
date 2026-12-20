# 0005. Persistent demo workspace

**Date**: 2026-12-20

**Status**: Accepted

## Summary

Let a local visitor enter a persistent Free workspace or inspect a separate sample workspace. A saved display name survives container recreation. Sample history is explicitly synthetic.

## Context

[Foundation item 5](../scope/foundation.md#persistent-demo-workspace) builds on [the storage decision](0003-data-model.md) and [the single process architecture](0001-stack-and-architecture.md). Storage exists, but the server does not yet connect it to a demo workspace. The [brief](../SwitchQR-build-brief.md) keeps demo identity local and excludes real authentication and billing.

## Requirements

* **AC-1**. Start with a new volume, enter the demo workspace without credentials and see Free with no codes. Save a valid display name, recreate the container with the same volume and enter again. The saved name remains.
* **AC-2**. Enter the separate sample workspace and see a clear synthetic history label and at least one paused code. Its records never appear in the Free workspace. Restarting or entering repeatedly does not duplicate or overwrite records.
* **AC-3**. Reject invalid names and requests without a demo session. Show a useful error and preserve the last saved name on failure. Switching workspaces cannot change the other profile.
* **AC-4**. Health requests leave application records unchanged. Unknown API routes return JSON 404, unknown pages return the exported 404, and unknown redirect routes return 404 with no caching.
* **AC-5**. The hosted target cannot expose demo entry, fixtures or profile mutation through demo identity. Browser controls work by keyboard and at 360, 768 and 1440 px.

## Decision

Reuse the NestJS process, static Next.js export and SQLite repository. Introduce a demo-only identity adapter and a small workspace application service. Keep the existing account tables and migration history. No cloud services, passwords or billing are needed.

## Design

### Identity and persistence

Use two fixed server defined subjects, `demo:personal` and `demo:sample`, with synthetic email addresses and initial names. Resolve each through the account repository; the database generated ID remains stable across restarts. Create the personal account on first entry. Add a demo initialization transaction that creates the sample account, subscription, codes and daily counts together only when the sample subject is absent. Seed only the sample account. Preserve user edits on subsequent entry. Use the initialization time as the reference for synthetic history and label counts as synthetic in the UI.

Use an opaque random session token in an HttpOnly, SameSite=Strict cookie, backed by an in process map. Set Path=/ and Secure when the public origin uses HTTPS. Expire sessions after eight hours and prune expired entries. Rotate on entry and remove on exit. Sessions expire on restart; reentry restores the stored account. Restrict this adapter to the demo entry point and loopback Compose binding by default. It is a shared local demonstration, and anyone with access can enter either workspace. Do not accept an owner ID from the browser. Require same-origin mutation requests and validate Origin against the configured public origin.

Add an owner scoped profile update operation to the storage contract. Trim and normalize names to NFC, reject control characters and empty names, and limit names to 80 Unicode code points. Update only `display_name`; preserve subject, email and subscription. Apply the same validation in the domain boundary and return the persisted profile. No schema migration is required.

### HTTP and browser

* `POST /api/demo/session` accepts `{ workspace: 'personal' | 'sample' }`, resolves the fixed identity and returns the profile and workspace kind. Set the session cookie. Reject invalid input with 400 and storage failure with 503.
* `GET /api/workspace` returns the session profile, workspace kind, entitlement state and first page of owned codes. Return 401 without a valid session and 503 on storage failure. Set `Cache-Control: no-store` on session and workspace responses.
* `PATCH /api/workspace/profile` accepts `{ profileId: string, displayName: string }` and returns the saved profile. `profileId` is the profile the form displayed; it must match the session account or the request returns 409 `CONFLICT` and the client reloads the workspace. Resolve ownership from the session. Return 400 for invalid input, 401 for missing session, 409 for a stale form and 503 for storage failure.
* `DELETE /api/demo/session` invalidates the token and clears the cookie. Return 204 even if already signed out.

Provide an entry page with an explicit demo badge and separate personal and sample actions. A statically exported workspace page loads data from the API after entry. Show name editing, plan, empty or populated code list, and sample pause status. Display loading, signed out, save success and retryable error states. Keep focus visible and announce save errors. QR creation, redirects for issued codes and plan simulation belong to later scope items.

### Failure and privacy

Initialize storage during demo startup and close it on shutdown. Fail startup on migration failure without printing paths or credentials. Keep health independent of storage queries. Handle fixture retries without duplicating counts by committing the new sample account and all fixture records atomically. The account's existence marks completion. Keep session tokens, email, names and destinations out of diagnostics. Use stable error codes and no-store responses for private data.

## Build plan

1. [x] Connect demo SQLite lifecycle and session identity to a minimal workspace read. Verify a fresh database and reentry (AC-1, AC-5).
2. [x] Add profile update and browser entry and workspace controls. Verify persistence and failure states (AC-1, AC-3, AC-5).
3. [x] Add isolated, repeatable sample fixtures and synthetic labels. Verify paused state and restart safety (AC-2).
4. [x] Exercise packaged recreation, route errors, health without writes and hosted exclusion. Record commands and results (AC-1 through AC-5).

## Consequences

In memory sessions require reentry after restart and do not support multiple server replicas. Demo accounts are shared locally and carry no production identity guarantees. Keep the hosted build separate and never publish the demo target.

## Follow-up

Verify the packaged volume with container recreation. Keep hosted integration checks pending until a configured test environment exists.

## Rationale

Fixed demo identities reuse the existing ownership model without external accounts. Separate fixtures keep the first experience empty. A server managed session keeps browser requests from choosing arbitrary account IDs. A persisted session store would add complexity for a single process local demo.
