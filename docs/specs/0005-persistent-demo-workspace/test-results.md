# Persistent demo workspace regression results

## Local run on 2026-12-20

### Merge gate run

On Windows with Node.js `24.24.0` and pnpm `10.32.1`, the working tree on base revision `5a97f06` passed `pnpm run lint`, `pnpm run format:check`, `pnpm run typecheck`, `pnpm run test` (42 tests), and `pnpm run build`. `pnpm run test:export` passed 22 tests. `pnpm run test:packaged` passed 23 local PostgreSQL tests and 27 packaged tests, including browser navigation and container recreation. The commands ran outside the sandbox after the pnpm launcher stalled inside it.

The export probes used isolated in-memory SQLite. Hosted service integration remains pending in a configured environment. No public deployment was performed.

### Canonical path and rotation follow up

Both API targets compiled. `node --test tests/demo/workspace.test.mjs` passed all 9 tests on Windows. Hosted route checks include repeated leading separators with explicit index files and encoded directory names. Session rotation preserves the other visitor at capacity. ESLint and Prettier passed for the test file. Browser and Docker checks were not rerun.

### Follow up after review

Compiled both API targets with TypeScript. The combined Node test command passed 42 tests, including 9 demo tests. Hosted route checks cover repeated separators and directory indexes. Session tests cover capacity eviction and expiry. The demo marker returns `no-store`. ESLint and Prettier passed for the demo test file.

The hosted test starts the local hosted process with synthetic configuration and temporary static files. Browser, Docker and external service checks were not rerun in this pass.

### Regression rerun

Compiled the demo API with TypeScript, then ran `node --test tests/demo/workspace.test.mjs` and the combined configuration, data model and demo test files. All 7 demo tests and all 40 combined tests passed on Windows with Node.js 24.24.0, on base revision `5a97f06` with working changes. ESLint and Prettier passed for the demo test file.

The demo tests also reject malformed cookies and foreign mutation origins, check private response caching, and exercise the 80 and 81 Unicode code point name boundaries. The pnpm launcher stalled, so the installed TypeScript and Node test commands were run directly.

The session limit and hosted route regression checks above supersede the earlier findings. Browser and packaged observations remain separate from this local rerun.

Windows, Node.js 24.24.0, base revision `5a97f06` with uncommitted feature changes.

* `node --test tests/demo/workspace.test.mjs` passed 6 tests. Coverage includes SQLite reopen, fixture isolation, name validation, session expiry and revocation, HTTP origin and cookie checks, and route errors.
* `node --test tests/config.test.mjs tests/data-model/rules.test.mjs tests/data-model/sqlite.test.mjs tests/demo/workspace.test.mjs` passed 39 tests.
* ESLint and Prettier checks passed for the changed test file.

## Packaged run

An isolated Docker Compose project built successfully using cached layers. A fresh personal workspace returned Free with no codes. After saving a name and recreating the container with its volume retained, reentry returned the saved name. Sample entry returned a paused code. The isolated project, volume and image tag were removed afterward.

## Remaining evidence

Browser viewport and hosted target exclusion observations remain in [verification](verify.md). Hosted service integration remains pending until a configured environment is available.
