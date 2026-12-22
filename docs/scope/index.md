# SwitchQR scope

**Print once. Change anytime.** Anita prints a café menu QR once. She can change the menu address later while keeping the same printed code and scan history. Guests who need a fixed code can download one without an account.

**Build approach:** Skateboard (prove the smallest usable website QR journey first, then expand it).

**Workflow:** GA applies to every feature. You start each [phase](../lifecycle.md#manual-phases) separately. Each feature needs a numbered spec before `/develop`. Follow development with `/check verify`, `/test`, a fresh `/check review`, `/document` and `/sync`. The first delivery is a local prototype.

## What counts as success this week

| Checkpoint | Evidence |
|---|---|
| One file, two menus | Download Table menu once and decode it once. Open that address signed out and reach A. Save B, recreate the local app with its data, then open the exact same address and reach B. Those two visits add exactly two recorded scans. |
| Five links, three editing slots | Expire Pro with five active codes. All five keep forwarding before and after the owner picks three to edit. Restart and confirm the choices still hold. Pause a read only code and resume it at its saved destination. A support restriction still blocks forwarding. |

Both tests define week one success. The complete prototype also includes the other checks in section 9 of the brief. Any missing results stay visible in the handover. (basis: your success and resume decisions, brief §§9 and 10)

## Suggested week

| Target | Outcome |
|---|---|
| Day 1 | Boot the packaged app and save one demo profile change. |
| Days 2 and 3 | Finish the website journey and prove the first checkpoint. |
| Days 4 and 5 | Prove the downgrade checkpoint, then extend the dashboard and daily reports. |
| Day 6 | Complete the remaining forms, public pages and hosted build preparation. |
| Day 7 | Repeat both checkpoints from a clean build. Record results and unfinished work. |

The dates are targets. Reserve time for GA checks throughout the week. If time runs short, move specialist pages, extra design controls and Pro reporting to the next pass first. Protect persistence and both checkpoints. (basis: your GA choice and brief §10)

## Plan by area

* [Foundations](foundation.md) · 5 done (items 1 to 5). One working local app and one saved record.
* [Print once and change the destination](printing.md) · 1 done, 5 planned (items 6 to 11). The first usable release ends with the original file test.
* [Keep links working after downgrade](plans.md) · 4 planned (items 12 to 15). The second checkpoint protects printed codes when a plan changes.
* [Owner tools and public pages](workspace.md) · 8 planned (items 16 to 23). Add everyday management, other formats and reporting.
* [Local handover and hosted preparation](delivery.md) · 2 planned (items 24 to 25). Package both modes and record which checks actually ran.
* [Optional additions](extras.md) · 3 planned (items 26 to 28). These are the first cuts if review or testing needs more time.

## At a glance

**Feature 3 · done.** The [data model](foundation.md#data-model) implements [spec 0003](../specs/0003-data-model.md). [All eight criteria passed locally](../specs/0003-data-model/verify.md#verification-after-review-fixes-on-20-december-2026) on SQLite and PostgreSQL. [Final review approved the fixes](../reviews/2026-12-20-feat-data-model.md#final-review-of-hosted-expiry-and-cursor-bounds-on-20-december-2026) after 47 local data model tests passed. Configured hosted checks remain open.

**Feature 2 · done.** The [phase checklist](foundation.md#feature-2-phase-checklist) covers the completed `/audit`, development, verification, tests, repairs, review, documentation and sync. The team skipped `/architect` and accepted [spec 0002](../specs/0002-coding-standards-and-tooling.md) retrospectively. [All 44 CI tests passed](../specs/coding-standards-and-tooling/verify.md#github-actions) on `main`. Hosted beta verification remains pending.

| # | Feature | Phase | Status |
|---|---|---|---|
| 1 | Stack and architecture | Foundation | done |
| 2 | [Coding standards and tooling](foundation.md#coding-standards-and-tooling) | Foundation | done |
| 3 | [Data model](foundation.md#data-model) | Foundation | done |
| 4 | [Design system](foundation.md#design-system) | Foundation | done |
  | 5 | [Persistent demo workspace](foundation.md#persistent-demo-workspace) | Skeleton | done |
| 6 | [Static website QR](printing.md#static-website-qr) | First release | done |
| 7 | Editable draft and demo entry | First release | planned |
| 8 | Create an editable code | First release | planned |
| 9 | Public redirects and recorded scans | First release | planned |
| 10 | Find a saved code | First release | planned |
| 11 | Change a printed destination | First release | planned |
| 12 | Pause and resume | Plan changes | planned |
| 13 | Demo billing and quotas | Plan changes | planned |
| 14 | Choose three after expiry | Plan changes | planned |
| 15 | Pricing and cancellation | Plan changes | planned |
| 16 | Dashboard search and actions | Owner tools | planned |
| 17 | Account settings | Owner tools | planned |
| 18 | Daily scan history | Owner tools | planned |
| 19 | Private Static formats | Owner tools | planned |
| 20 | Messaging and social links | Owner tools | planned |
| 21 | Pro folders | Owner tools | planned |
| 22 | Link reports | Owner tools | planned |
| 23 | Public pages and draft policies | Owner tools | planned |
| 24 | Hosted build preparation | Handover | planned |
| 25 | Reproducible local demo | Handover | planned |
| 26 | Colour and logo controls | If time allows | planned |
| 27 | Specialist generator pages | If time allows | planned |
| 28 | Pro date ranges and CSV | If time allows | planned |

## Release boundaries

**Local demo.** The brief’s architecture and handover checklist still apply. The demo runs without external accounts or real payments. Local editable exports carry a warning against distribution. A phone cannot reach the computer through its own localhost address. A configured development origin supports device testing. (basis: brief §§6 to 10)

**Hosted beta checks are pending.** A configured test project is needed to verify real sign in, account isolation, logo retrieval, cold start behavior and the original download across a redeploy. The beta remains unsuitable for permanent print distribution. A local pass provides no hosted results. (basis: brief §§8 and 9)

**Before commercial printing.** The operator needs control and renewal of the printed domain, dependable hosting and storage, a tested restore of the link records, monitoring, support and human review of reports. Launch preparation includes operating limits, policy review, pricing review and verified billing events covering duplicates, delays, cancellation, failed renewal and reinstatement. Domain purchase, public deployment, account creation with external services and collecting money are outside this pass. (basis: brief §§2 and 8)

## Deferred

Eight later capabilities remain outside the prototype. (basis: brief §10)

* Bulk CSV creation
* Scheduled destinations
* Branded domains
* Multiple users per workspace
* File hosting as a QR destination
* Public developer APIs
* Geographical routing
* Advanced analytics beyond the planned daily reports

Destructive deletion and account closure also stay outside the demo. (basis: brief §2)

## Legend

* The first unchecked box is the suggested next step. **Needs a decision** means a feature still needs a design choice captured by `/architect`. The architecture in the brief remains the starting point. If a feature lacks a numbered spec, use `/architect` before `/develop`, even for an established pattern. Standards start with `/audit` after the scaffold runs.
* **Planned** means work has yet to start. **In progress** covers design and implementation. **Done** records completion. **Existing** covers earlier work. **Dropped** retains the history of removed scope.
* Design adds the spec link, milestones and checks to the feature. The code location follows during development. Detailed tasks stay in the spec. GA applies throughout, including the optional features if taken up.

## References

**Project sources.** The [SwitchQR build brief](../SwitchQR-build-brief.md) defines product rules, routes, architecture, acceptance checks and the handover. Your planning choices set the two checkpoints, resume rights, English, the accessibility target, Skateboard sequencing and GA workflow.

**Practices and standards.** The plan puts a runnable foundation before features. Reusing the original file tests the customer promise. Testing the packaged app after restart checks persistence independently of a browser session. The following links were checked against the published standards.

* [RFC 9110 §15.4.3, 302 Found](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.4.3) describes a temporary destination.
* [RFC 9110 §9.3.2, HEAD](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.3.2) describes a response without a body. SwitchQR separately excludes HEAD from recorded scans.
* [RFC 9111 §5.2.2.5, no-store](https://www.rfc-editor.org/rfc/rfc9111.html#section-5.2.2.5) describes the instruction to caches against storing and reusing the response.
* [WCAG 2.2, conformance level](https://www.w3.org/TR/WCAG22/#cc1) defines the A and AA criteria covered by the design target.
* [Sitemaps XML protocol](https://www.sitemaps.org/protocol.html) defines the format. The brief determines which SwitchQR pages to include.
