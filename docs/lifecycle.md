# SwitchQR development lifecycle

The owner starts each phase explicitly. Follow [AGENTS.md](../AGENTS.md) and the [engineering guide](../workflow-guide.md) for that phase. Report the outcome, changes, evidence and open work, then stop. CI runs application checks on pushes and pull requests. It does not start agents or advance the scope.

## Standing decisions for all agents

* Treat the user’s latest request as the limit of the work. For a named inspection or planning request, stay within it. A request for the next item does not authorize the full queue. Optional work requires explicit selection. Deferred and dropped items stay out.
* For a routine question use the current request, confirmed project decisions, the feature spec, brief, scope and nearby conventions. For an unfilled detail prefer a maintained, compatible, reversible pattern with minimal dependencies. Record the choice, reason and tradeoff where the owning skill expects them. A list of several defensible implementations is an engineering choice you can settle.
* Apply the choices here as answers to repeated skill prompts. Keep Skateboard, GA, strict TypeScript, Clean Architecture and the existing Git settings. Use the brief’s architecture, demo fixtures, design direction, pricing, limits and privacy rules. Use the existing test stack or default to Vitest and Playwright. Keep verification steps with the feature. Choose local changelog output. Reuse the existing design system and follow brief §5 when establishing it. No placeholder customer claims.
* Preserve curated prose. Update matching specs for compatible clarifications and supersede a changed decision with a linked replacement. Let `architect` resolve ordinary design gaps before building. Never invent an owner authorization for an Assumed spec. Keep any existing assumption visible. Do not install extra agent skills or connect external services automatically.
* Ask once for a material exception that the records cannot settle. Examples include changing who can edit a printed link, retaining visitor information, changing charges, breaking a contract, accepting a failed gate or taking an irreversible action. Explain the consequence, recommend a default and group related questions. Continue independent work where possible. A missing prerequisite is a blocker, not a product decision.
* Respect sandbox and account permissions. Keep local work local except for the [authorized merges and pushes](#merge-and-push). Other pushes, pull request creation, deployment, real payments, new accounts and destructive operations require their own authorization. Never treat an answer about the product as permission to publish. Do not send private project content to new providers.

## Manual phases

Use the [scope](scope/index.md) and the feature's acceptance criteria to identify the work. Each row describes a separate request.

| Phase | What to record |
| --- | --- |
| `/scope` | Record the intended outcome and failure cases. Keep the index and feature heading consistent. |
| `/audit` | Compare the workspace guides with actual manifests and conventions. |
| `/architect` | Give every feature a numbered spec in `docs/specs/` before implementation. Link it to its scope entry in both directions. Define numbered acceptance criteria and a build plan. Only this phase can ratify an Assumed decision. |
| `/develop` | Implement the approved requirements. Link a `verify.md` checklist from scope and group the steps by acceptance criterion. Start new checks unchecked. Preserve the approved requirements. |
| `/check verify` | Exercise the affected commands or running app. Record the revision, environment, commands and observations. Mark a step complete only when its evidence supports it. Leave failures and skips visible with reasons. |
| `/test` | Add regression coverage for the criteria and run the affected suites. Record results separately from manual observations. |
| `/check review` | Use a fresh reviewer on a different model. Keep the review read only and save findings under `docs/reviews/`. |
| `/debug` | Reproduce the defect, isolate its cause and confirm the focused fix. Identify which checks need repeating. |
| `/document` | Update the local changelog and operating instructions with behavior, validation, risks and rollback. |
| `/sync` | Compare scope, guides, linked spec, checklist, tests and independent review. Flag missing evidence. Mark the feature done only when required checks pass and findings are resolved. Keep any Assumed status visible. |

Retain the original records under `docs/workflow/` as historical evidence. For new work, keep verification results beside the spec and link the corresponding tests and review. A change to a requirement or test step needs fresh evidence.

## Merge and push

Once a feature is complete and `/document` has run, merge all its work into `main` and push to `origin/main`. During every `/sync`, also merge and push all eligible changes, including the sync updates themselves. The owner authorizes both actions without another prompt. If everything is already on `origin/main`, report that it is current.

Before merging, confirm the required checks below pass and review findings are resolved. Include code, tests, documentation and evidence together. Keep unrelated work, secrets, local data and generated build output out of the commits. If checks fail, conflicts arise or branch protection blocks the merge, report the blocker. Never force push. Confirm the remote revision after pushing. This permission does not start another phase or authorize deployment.

## Checks and recovery

Use the pinned Node.js and pnpm versions from the root manifest. Install with `pnpm install --frozen-lockfile`. The browser checks require Playwright Chromium and the packaged suite needs Docker with Compose. Run these commands at the repository root to reproduce [CI](../.github/workflows/lifecycle.yml).

```sh
pnpm run lint
pnpm run format:check
pnpm run typecheck
pnpm run test
pnpm run build
pnpm run test:export
pnpm run test:packaged
```

Keep local, simulated and hosted evidence separate. Hosted checks stay pending until a configured environment is available. When returning to interrupted work, check the working tree and the latest recorded evidence. Preserve unrelated edits and wait for the owner to select the next phase.
