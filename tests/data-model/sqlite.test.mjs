import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, test } from 'node:test';
import { openDemo } from '../../apps/api/dist/demo/db/demo.js';
import { migrateSQLite, openSQLite } from '../../apps/api/dist/demo/db/infrastructure/sqlite.js';
import { contract, migrationFailures, temporaryDirectory } from './contract.mjs';
import { active, draft, identity, midnight, origin, pro, tables } from './fixtures.mjs';

describe('SQLite', () => {
  contract(t => {
    const file = join(temporaryDirectory(t), 'demo.sqlite');
    const database = () => openSQLite(file);
    return { postgres: false, database, admin: database, open: options => openDemo(options, file) };
  });

  test('AC-1 AC-8 the demo command is repeatable and failed migrations leave no partial state', async t => {
    const root = temporaryDirectory(t);
    const file = join(root, 'data', 'demo.sqlite');
    const command = path =>
      spawnSync(process.execPath, ['apps/api/dist/demo/db/migrate.demo.js', path], {
        encoding: 'utf8',
      });
    for (let i = 0; i < 2; i++) {
      const result = command(file);
      assert.equal(result.status, 0, result.stderr);
      assert.match(result.stdout, /SQLite migrations applied/);
    }
    const bad = command(root);
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /SQLite migration failed/);
    assert.ok(!bad.stderr.includes(root));
    const db = new DatabaseSync(file);
    try {
      const dir = join(root, 'steps');
      cpSync('apps/api/src/db/migrations/sqlite', dir, { recursive: true });
      const migrate = status => {
        if (status) assert.throws(() => migrateSQLite(db, dir));
        else migrateSQLite(db, dir);
      };
      assert.equal(db.prepare('SELECT count(*) n FROM accounts').get().n, 0);
      await migrationFailures(dir, migrate, sql => db.prepare(sql).all());
    } finally {
      db.close();
    }
  });

  test('AC-8 a closed backup restores all eight tables and keeps the original addresses', async t => {
    const dir = temporaryDirectory(t);
    const file = join(dir, 'original.sqlite');
    const backup = join(dir, 'backup.sqlite');
    const restored = join(dir, 'restored.sqlite');
    let now = midnight;
    const options = { publicOrigin: origin, now: () => now };
    const store = openDemo(options, file);
    const { id } = await store.openAccount(identity());
    const codes = [];
    try {
      await store.applyPlan(id, 1, pro(now + 1));
      const folder = await store.createFolder(id, crypto.randomUUID(), 'Café');
      for (let i = 0; i < 5; i++)
        codes.push(
          await store.createCode(id, draft({ folderId: folder.id, foreground: '#153463' })),
        );
      await store.recordReport({ id: crypto.randomUUID(), category: 'other', slug: codes[0].slug });
      await store.incrementDay(codes[0].id, now);
      await store.setRestriction(codes[4].id, 1, true, 'support');
      now++;
      await store.selectFree(
        id,
        3,
        codes.slice(0, 3).map(c => c.id),
      );
    } finally {
      await store.close();
    }
    copyFileSync(file, backup);
    copyFileSync(backup, restored);
    const copy = openDemo(options, restored);
    try {
      for (const [i, code] of codes.entries()) {
        assert.deepEqual(await copy.resolve(code.slug), i === 4 ? { active: false } : active(code));
        assert.equal((await copy.getOwned(id, code.id)).code.address, code.address);
      }
      assert.equal((await copy.readCounts(id, codes[0].id)).lifetime, 1n);
      assert.equal((await copy.listOwned(id)).selection, 'locked');
    } finally {
      await copy.close();
    }
    function snapshot(path) {
      const db = new DatabaseSync(path, { readOnly: true });
      try {
        assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
        return tables.map(table => db.prepare('SELECT * FROM ' + table + ' ORDER BY rowid').all());
      } finally {
        db.close();
      }
    }
    assert.deepEqual(snapshot(restored), snapshot(file));
  });
});
