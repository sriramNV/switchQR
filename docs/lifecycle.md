# SwitchQR automated development

The [engineering guide](../workflow-guide.md) defines the nine skills and who owns each file. This policy records your standing decisions for SwitchQR. It applies to every workspace and agent, including fresh sessions. [AGENTS.md](../AGENTS.md) contains the shared engineering rules.

## Run locally

From the repository root you can use **`node workflow.mjs run`** to process all active items in [scope order](scope/index.md). It resumes an interrupted run first. It uses your signed in Codex CLI and consumes model usage for each stage. No scheduling, publishing or remote credentials are required for the runner itself.

| Intent | Command |
| --- | --- |
| Check the CLI, sign in, skills and repository without starting agents | `node workflow.mjs doctor` |
| See the next item, remaining steps or a blocker without starting agents | `node workflow.mjs status` |
| Complete one item with all checks | `node workflow.mjs next` |
| Select an approved item explicitly | `node workflow.mjs next 6` |
| Add and deliver one requirement | `node workflow.mjs add "Describe the new feature"` |
| Fix a reproducible problem | `node workflow.mjs fix "Describe what failed"` |
| Resume at the saved stage | `node workflow.mjs resume` |
| Resolve a pending exception once | `node workflow.mjs resume --answer "Keep the original policy"` |
| Validate scope and receipts without agents | `node workflow.mjs check` |
| Run local software checks once the scaffold exists | `node workflow.mjs gates` |

The runner uses Node 24, Git, [Codex CLI](https://developers.openai.com/codex/noninteractive/) and the nine skills under `.agents/skills` in the project or your home directory. The application uses pnpm and Docker as defined in the [brief](SwitchQR-build-brief.md). Start with a clean working tree. Run one writer per checkout. The runner creates a local `feat/` branch when outside one and groups a batch on that branch with a commit per completed item. A new run on an existing feature branch continues that branch.

## Standing decisions for all agents

* Treat the user’s latest request as the limit of the work. For implementation, finish the full cycle automatically. For a named inspection or planning request, stay within it. A request for the next item does not authorize the full queue. Optional work requires explicit selection. Deferred and dropped items stay out.
* For a routine question use the current request, confirmed project decisions, the feature spec, brief, scope and nearby conventions. For an unfilled detail prefer a maintained, compatible, reversible pattern with minimal dependencies. Record the choice, reason and tradeoff where the owning skill expects them. A list of several defensible implementations is an engineering choice you can settle.
* Apply the choices here as answers to repeated skill prompts. Keep Skateboard, GA, strict TypeScript, Clean Architecture and the existing Git settings. Use the brief’s architecture, demo fixtures, design direction, pricing, limits and privacy rules. Use the existing test stack or default to Vitest and Playwright. Keep verification steps with the feature. Choose local changelog output. Reuse the existing design system and follow brief §5 when establishing it. No placeholder customer claims.
* Preserve curated prose. Update matching specs for compatible clarifications and supersede a changed decision with a linked replacement. Let `architect` resolve ordinary design gaps before building. Never invent an owner authorization for an Assumed spec. Keep any existing assumption visible. Do not install extra agent skills or connect external services automatically.
* Ask once for a material exception that the records cannot settle. Examples include changing who can edit a printed link, retaining visitor information, changing charges, breaking a contract, accepting a failed gate or taking an irreversible action. Explain the consequence, recommend a default and group related questions. Continue independent work where possible. A missing prerequisite is a blocker, not a product decision.
* Respect sandbox and account permissions. Keep local work local. Push, pull request creation, deployment, real payments, new accounts and destructive operations require their own authorization. Never treat an answer about the product as permission to publish. Do not send private project content to new providers.

## Automatic handoffs

| Stage | Evidence before advancing |
| --- | --- |
| Scope | Prefer work in progress, then the first planned item. A new requirement goes through `scope` and must create exactly one row. |
| Architecture | Follow the decision tag or first open command. `architect` records a numbered spec, AC identifiers and a build plan. Keep the existing brief as the contract. |
| Scaffold and audit | Item 1 builds the smallest working package. Item 2 runs `audit` on real manifests and then `develop` installs tooling. New workspaces inherit these rules. |
| Development | `develop` implements the change and records verification steps. Include new files in the diff. The runner owns Git operations. |
| Verification | `check verify` exercises actual behavior and gives observed results by criterion. A successful build alone is insufficient. |
| Tests and local checks | `test` writes and runs durable cases. The runner separately executes the root checks below. |
| Independent review | `check review` runs in a fresh read only session on a different model. The runner saves ranked findings under `docs/reviews/`. Reviewers never fix their own findings. |
| Documentation and sync | `document changelog` updates the local changelog. `sync` reconciles the scope and context, keeping the guide’s ownership rules. Record closure only after every required check passes. The verified milestone is then committed locally. |
| Debug | A bug starts with `debug`. A failed verification, test, local check or actionable review routes to a focused root cause fix, then repeats verification through sync. Stop after two unsuccessful repair cycles to avoid unbounded retries. |

Each worker reads its installed skill and applicable mode files. Return only the structured response requested by the runner. Use `pass` with actual evidence, `fix` for defects, `blocked` for unavailable prerequisites and `decision` for a material exception. Do not run the coordinator recursively. The independent defaults are `gpt-6.2-sol` for implementation and `gpt-6.3-astra` for review. Before starting a new run you can select two distinct available model IDs with `SWITCHQR_AUTHOR` and `SWITCHQR_REVIEWER`.

## Checks and recovery

The first scaffold supplies root `test` and `build` scripts plus a pinned package manager and lockfile. From tooling onward the required root scripts are `lint`, `format:check`, `typecheck`, `test`, `build` and `test:packaged`. Keep these scripts independent from the coordinator. Include the original file, downgrade and isolation checks as those flows land. Hosted checks stay pending until the configured environment is available. Local evidence cannot satisfy a hosted claim.

The ignored `.switchqr/run.json` records the branch, starting revision, remaining steps, decisions and evidence after each handoff. The lock prevents two coordinators sharing a checkout. Resume rechecks the working tree. If unrelated work appeared or a process was killed during edits, preserve the edits, compare them with the checkpoint and restore the expected state before retrying. Never reset someone else’s files. If a local dependency or permission is temporarily missing, resolve that prerequisite and resume.

On Windows, the runner prefers Codex's MXC sandbox for each worker invocation without changing saved settings. Managed requirements and the stage's sandbox mode still apply. Before starting workers, including on resume, it runs a real restricted command with the managed workspace profile. It retries a transient startup probe once and saves a blocker if startup still fails. It never retries an editing stage blindly or removes permission boundaries. Workers route permission requests through automatic review so a noninteractive CLI does not reject them solely because no human prompt is available. `doctor` runs the same startup probe without starting a model. Regression checks are `node --test scripts/lifecycle/runtime.test.mjs scripts/lifecycle/workflow.test.mjs`.

A completed item has a receipt in `docs/workflow/` with the ordered results, timestamps, models, review path and source fingerprint. Keep descriptions and evidence free of personal data, secrets and private URLs. The fingerprint covers source, tests and configuration, excluding project documentation and receipts. It detects stale evidence. It cannot establish whether an agent reported observations truthfully. CI checks the records and reruns deterministic tests without launching agents. A remote must be configured separately to require the CI result for merging.
