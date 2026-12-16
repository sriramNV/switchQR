# Local handover and hosted preparation

[SwitchQR scope](index.md) · Package both modes and record which checks actually ran.

## Handover

### 24. Hosted build preparation · planned · needs a decision

Prepare a separate hosted build with the same account, creation, ownership, quota, redirect and count behavior. Keep live billing disabled. (basis: Brief §§6, 8 and 9. Building the hosted target is part of local delivery)

**Done when:** One hosted service is declared with `/health`. The hosted image rejects missing settings or local storage and excludes demo identities and plan controls. Versioned migrations, rollback steps, hosted data, sign in and file storage boundaries are documented with untested paths marked pending.

- [ ] Design it (spec): `/architect hosted build preparation`

### 25. Reproducible local demo · planned

Give another person a clean way to run the packaged app and repeat both week one tests. Separate the empty workspace, sample data, second owner and expired Pro examples. (basis: Brief §§8 to 10. Repeat both checkpoints on the packaged build)

**Done when:** `docker compose up --build` starts one local app with no cloud account. Direct editor and analytics links survive refresh and invalid IDs offer recovery. Missing assets, API routes and pages return distinct errors. The handover records actual checks, gaps, setup, reset, restart and device testing instructions.

- [ ] Build it: `/develop reproducible local demo`
