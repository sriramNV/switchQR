import assert from 'node:assert/strict';
import { day, draft, identity, midnight, origin, pro } from './fixtures.mjs';
import {
  appendFileSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DemoStore } from '../../apps/api/dist/demo/db/demo.js';
import { identityTests } from './identity.mjs';
import { rightsTests } from './rights.mjs';
import { scanTests } from './scans.mjs';

export function temporaryDirectory(t) {
  const dir = mkdtempSync(join(tmpdir(), 'switchqr-db-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
  return dir;
}

export async function migrationFailures(dir, migrate, query, prefix = '') {
  const files = readdirSync(dir)
    .filter(f => f.endsWith('.sql'))
    .sort();
  const versions = files.map(f => f.slice(0, 4));
  const ledger = prefix + 'schema_migrations';
  const rows = () => query('SELECT version, checksum FROM ' + ledger + ' ORDER BY version');
  const initial = await rows();
  assert.deepEqual(
    initial.map(row => row.version),
    versions,
  );
  const next = String(Number(versions.at(-1)) + 1).padStart(4, '0');
  const broken = join(dir, next + '_interrupted.sql');
  writeFileSync(broken, 'CREATE TABLE partial_write(id int); INSERT INTO absent_table VALUES(1);');
  migrate(1);
  assert.deepEqual(await rows(), initial);
  const partial = await query(
    prefix
      ? "SELECT 1 FROM information_schema.tables WHERE table_name='partial_write'"
      : "SELECT 1 FROM sqlite_master WHERE name='partial_write'",
  );
  assert.deepEqual(partial, []);
  unlinkSync(broken);
  const first = join(dir, files[0]);
  const original = readFileSync(first);
  appendFileSync(first, '\n-- altered');
  migrate(1);
  assert.deepEqual(await rows(), initial);
  writeFileSync(first, original);
  await query(`INSERT INTO ${ledger} VALUES('9999','unknown')`);
  migrate(1);
  assert.deepEqual(
    (await rows()).map(row => row.version),
    [...versions, '9999'],
  );
  await query(`DELETE FROM ${ledger} WHERE version='9999'`);
  migrate(0);
  assert.deepEqual(await rows(), initial);
}

// Each test gets a new database. Only plan simulation uses DemoStore on PostgreSQL.
export function contract(create) {
  function scenario(title, run) {
    test(title, async t => {
      const source = create(t);
      const diagnostics = [];
      const clock = { now: midnight };
      const options = {
        publicOrigin: origin,
        now: () => clock.now,
        diagnostic: (...args) => diagnostics.push(args),
        authorizeLogo: (owner, key) => key === owner + '/logo.png',
      };
      const f = {
        clock,
        diagnostics,
        postgres: source.postgres,
        query: (sql, ...args) => f.admin.transaction(true, tx => tx.query(sql, ...args)),
        async account(paid = false) {
          const { id } = await f.store.openAccount(identity());
          if (paid) await f.sim.applyPlan(id, 1, pro(clock.now + day));
          return id;
        },
        async issue(owner, n, fields) {
          const codes = [];
          for (let i = 0; i < n; i++) codes.push(await f.store.createCode(owner, draft(fields)));
          return codes;
        },
        async close() {
          await Promise.all([f.store.close(), f.peer.close(), f.sim.close(), f.admin.close()]);
        },
        async restart() {
          await f.close();
          connect();
        },
      };
      function connect() {
        f.store = source.open(options);
        f.peer = source.open(options);
        f.sim = new DemoStore(source.database(), options);
        f.admin = source.admin();
      }
      connect();
      try {
        await run(f, t);
      } finally {
        await f.close();
      }
    });
  }
  identityTests(scenario);
  scanTests(scenario);
  rightsTests(scenario);
}
