import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { A, B, active, draft, identity, midnight, origin, pro, tables } from './fixtures.mjs';

export function identityTests(scenario) {
  scenario(
    'AC-1 AC-3 AC-8 migrations start empty and exclude visitor and Static data',
    async ({ query, postgres, store }) => {
      const columns = await query(
        postgres
          ? "SELECT table_name AS t,column_name AS c FROM information_schema.columns WHERE table_schema='switchqr'"
          : "SELECT m.name t,p.name c FROM sqlite_master m JOIN pragma_table_info(m.name) p WHERE m.type='table' AND m.name!='schema_migrations'",
      );
      assert.deepEqual([...new Set(columns.map(r => r.t))].sort(), [...tables].sort());
      for (const table of tables) {
        assert.deepEqual(await query('SELECT 1 FROM ' + table), []);
      }
      for (const { t, c } of columns) {
        assert.doesNotMatch(c, /^ip$|ip_address|visitor|agent|referr|draft|static|password|token/);
        if (t.endsWith('changes')) assert.doesNotMatch(c, /url|destination/);
      }
      const refs = await query(
        postgres
          ? "SELECT conname FROM pg_constraint WHERE connamespace='switchqr'::regnamespace AND contype='f' AND confdeltype='r'"
          : "SELECT m.name,f.id FROM sqlite_master m JOIN pragma_foreign_key_list(m.name) f WHERE m.type='table' AND f.on_delete='RESTRICT' GROUP BY m.name,f.id",
      );
      assert.equal(refs.length, 9);
      const indexes = await query(
        postgres
          ? "SELECT indexname AS name FROM pg_indexes WHERE schemaname='switchqr'"
          : "SELECT name FROM sqlite_master WHERE type='index'",
      );
      for (const name of ['owner_page', 'membership', 'review_queue', 'account_activity'])
        assert.ok(
          indexes.some(i => i.name === name),
          name,
        );
      if (postgres) assert.equal('applyPlan' in store, false);
      else {
        assert.equal((await query('PRAGMA foreign_keys'))[0].foreign_keys, 1);
        assert.equal((await query('PRAGMA recursive_triggers'))[0].recursive_triggers, 1);
      }
    },
  );

  scenario(
    'AC-1 reopening preserves both profiles and the saved design at its permanent address',
    async f => {
      const users = [identity(), identity()];
      const profiles = await Promise.all(users.map(user => f.store.openAccount(user)));
      const owner = profiles[0].id;
      assert.notEqual(owner, profiles[1].id);
      const issued = await f.store.createCode(owner, draft());
      assert.match(issued.slug, /^[a-f0-9]{32}$/);
      assert.equal(issued.address, origin + '/r/' + issued.slug);
      const saved = await f.store.getOwned(owner, issued.id);
      assert.partialDeepStrictEqual(saved, {
        usage: 1,
        limit: 3,
        plan: 'free',
        subscriptionVersion: 1,
        selection: 'none',
        canCreate: true,
        code: {
          ...issued,
          ownerId: owner,
          name: 'Table menu',
          contentType: 'website',
          destination: A,
          version: 1,
          designVersion: 1,
          foreground: '#14231F',
          logoKey: null,
          createdAt: midnight,
          updatedAt: midnight,
        },
      });
      f.clock.now++;
      await f.restart();
      for (const [i, user] of users.entries()) {
        assert.deepEqual(await f.store.openAccount(user), {
          ...user,
          id: profiles[i].id,
          createdAt: midnight,
        });
      }
      assert.deepEqual(await f.store.getOwned(owner, issued.id), saved);
      assert.deepEqual(await f.store.resolve(issued.slug), active(issued));
    },
  );

  scenario(
    'AC-2 a lost confirmation can be replayed after an edit, full quota and restart',
    async f => {
      const owner = await f.account();
      const input = draft();
      const issued = await f.store.createCode(owner, input);
      await f.store.saveCode(owner, issued.id, 1, { destination: B });
      await f.issue(owner, 2);
      const refused = draft();
      await assert.rejects(f.store.createCode(owner, refused), { code: 'QUOTA_REACHED' });
      await f.restart();
      assert.deepEqual(
        await f.store.createCode(owner, { ...input, name: 'Table menu', foreground: '#14231f' }),
        issued,
      );
      await assert.rejects(f.store.createCode(owner, { ...input, destination: B }), {
        code: 'CONFLICT',
      });
      assert.deepEqual(await f.store.resolve(issued.slug), active(issued, B));
      assert.equal(
        (
          await f.query(
            "SELECT 1 FROM destination_changes WHERE code_id=? AND change_type='created'",
            issued.id,
          )
        ).length,
        1,
      );
      await f.sim.applyPlan(owner, 1, pro(midnight + 1));
      await f.store.createCode(owner, refused);
      assert.equal((await f.store.listOwned(owner)).usage, 4);
    },
  );

  scenario(
    'AC-2 collisions retry at most three times and never replace a mapping',
    async ({ store, peer, account }, t) => {
      const owner = await account();
      const issued = await store.createCode(owner, draft());
      const next = issued.slug === 'a'.repeat(32) ? 'b'.repeat(32) : 'a'.repeat(32);
      const slug = t.mock.method(peer, 'slug', () => issued.slug);
      slug.mock.mockImplementationOnce(() => next, 1);
      assert.equal((await peer.createCode(owner, draft())).slug, next);
      assert.equal(slug.mock.callCount(), 2);
      await assert.rejects(peer.createCode(owner, draft()), { code: 'STORAGE_UNAVAILABLE' });
      assert.equal(slug.mock.callCount(), 5);
      assert.deepEqual(await store.resolve(issued.slug), active(issued));
      await assert.rejects(store.resolve(next.toUpperCase()), { code: 'NOT_FOUND' });
      assert.equal((await store.listOwned(owner)).usage, 2);
    },
  );

  scenario(
    'AC-2 AC-8 storage rejects changes to identity, ownership, history and invalid values',
    async ({ store, query, postgres, account }) => {
      const owner = await account();
      const other = await account(true);
      const { id: folder } = await store.createFolder(other, randomUUID(), 'Menus');
      const code = await store.createCode(owner, draft());
      await store.incrementDay(code.id, midnight);
      const before = await store.getOwned(owner, code.id);
      const invalid = [
        ['DELETE FROM editable_codes'],
        ['UPDATE editable_codes SET owner_id=?', other],
        ['UPDATE editable_codes SET id=?', randomUUID()],
        ['UPDATE editable_codes SET create_key=?', randomUUID()],
        ['UPDATE editable_codes SET created_at=?', new Date(midnight - 1)],
        ['UPDATE editable_codes SET slug=?', 'a'.repeat(32)],
        ['UPDATE editable_codes SET create_fingerprint=?', 'f'.repeat(64)],
        ['UPDATE editable_codes SET folder_id=?', folder],
        ['UPDATE editable_codes SET free_slot=0'],
        ['UPDATE editable_codes SET version=0'],
        ["UPDATE editable_codes SET content_type='static'"],
        ["UPDATE editable_codes SET foreground='#abc'"],
        ['UPDATE editable_codes SET design_version=0'],
        ['UPDATE subscriptions SET version=0'],
        ["UPDATE daily_scans SET utc_day='2026-12-19'"],
        ['UPDATE daily_scans SET request_count=0'],
        ['DELETE FROM destination_changes'],
        ['UPDATE destination_changes SET code_version=2'],
        ['DELETE FROM access_changes'],
        [
          postgres
            ? 'INSERT INTO editable_codes SELECT * FROM editable_codes'
            : 'INSERT OR REPLACE INTO editable_codes SELECT * FROM editable_codes',
        ],
      ];
      for (const [sql, ...params] of invalid) {
        await assert.rejects(
          query(sql, ...params),
          error =>
            postgres
              ? /^(23\d{3}|P0001)$/.test(error.cause?.code ?? error.code)
              : error.code === 'ERR_SQLITE_ERROR' && (error.errcode & 255) === 19,
          sql,
        );
      }
      assert.deepEqual(await store.getOwned(owner, code.id), before);
      assert.deepEqual(await store.resolve(code.slug), active(code));
    },
  );

  scenario(
    'AC-3 foreign and missing references reject drafts without consuming the key',
    async ({ store, sim, account, diagnostics }) => {
      const owner = await account();
      const other = await account(true);
      const folderId = randomUUID();
      await store.createFolder(other, folderId, 'Café');
      const input = draft();
      await assert.rejects(store.openAccount({}), { code: 'UNAUTHENTICATED' });
      await assert.rejects(store.listOwned(randomUUID()), { code: 'UNAUTHENTICATED' });
      await assert.rejects(store.createFolder(owner, randomUUID(), 'Café'), {
        code: 'EDIT_DENIED',
      });
      for (const fields of [
        { contentType: 'static' },
        { folderId },
        { logoKey: owner + '/logo.png' },
        { visitor: 'private' },
      ]) {
        await assert.rejects(store.createCode(owner, { ...input, ...fields }), {
          code: 'INVALID_INPUT',
        });
      }
      await sim.applyPlan(owner, 1, pro(midnight + 1));
      for (const fields of [
        { folderId },
        { folderId: randomUUID() },
        { logoKey: other + '/logo.png' },
      ]) {
        await assert.rejects(store.createCode(owner, { ...input, ...fields }), {
          code: 'INVALID_INPUT',
        });
      }
      assert.equal((await store.listOwned(owner)).usage, 0);
      const folder = await store.createFolder(owner, randomUUID(), ' Café ');
      assert.deepEqual(await store.createFolder(owner, folder.id, 'Café'), folder);
      await assert.rejects(store.createFolder(owner, folder.id, 'Changed'), { code: 'CONFLICT' });
      await assert.rejects(store.createFolder(owner, randomUUID(), ' CAFE\u0301 '), {
        code: 'CONFLICT',
      });
      const { id } = await store.createCode(owner, {
        ...input,
        folderId: folder.id,
        logoKey: owner + '/logo.png',
      });
      await store.incrementDay(id, midnight);
      const before = await store.getOwned(owner, id);
      await assert.rejects(store.saveCode(owner, id, 1, { folderId }), { code: 'NOT_FOUND' });
      await assert.rejects(store.saveCode(owner, id, 1, { logoKey: other + '/logo.png' }), {
        code: 'EDIT_DENIED',
      });
      await assert.rejects(store.getOwned(other, id), { code: 'NOT_FOUND' });
      await assert.rejects(store.saveCode(other, id, 1, { destination: B }), { code: 'NOT_FOUND' });
      await assert.rejects(store.readCounts(other, id), { code: 'NOT_FOUND' });
      assert.deepEqual((await store.listOwned(other)).codes, []);
      assert.deepEqual(await store.getOwned(owner, id), before);
      assert.ok(diagnostics.length > 0);
      for (const [operation, code, duration, ...extra] of diagnostics) {
        assert.match(
          operation,
          /^(openAccount|listOwned|createCode|saveCode|getOwned|readCounts|createFolder)$/,
        );
        assert.match(code, /^(UNAUTHENTICATED|INVALID_INPUT|CONFLICT|EDIT_DENIED|NOT_FOUND)$/);
        assert.ok(Number.isFinite(duration) && duration >= 0);
        assert.deepEqual(extra, []);
      }
    },
  );

  scenario(
    'AC-3 reports return a receipt once and leave delivery alone',
    async ({ store, peer, account, issue, query }) => {
      const [code, other] = await issue(await account(), 2);
      const report = { id: randomUUID(), slug: code.slug, category: 'spam', description: 'Sample' };
      const receipts = await Promise.all([store.recordReport(report), peer.recordReport(report)]);
      assert.deepEqual(receipts, [{ id: report.id }, { id: report.id }]);
      const missing = '0'.repeat(32);
      for (const change of [{ category: 'other' }, { slug: other.slug }, { slug: missing }]) {
        await assert.rejects(store.recordReport({ ...report, ...change }), { code: 'CONFLICT' });
      }
      await assert.rejects(store.recordReport({ ...report, id: randomUUID(), slug: missing }), {
        code: 'INVALID_INPUT',
      });
      await assert.rejects(store.recordReport({ ...report, slug: 'bad' }), {
        code: 'INVALID_INPUT',
      });
      assert.deepEqual(
        (await query('SELECT review_state FROM abuse_reports')).map(r => r.review_state),
        ['pending'],
      );
      assert.deepEqual(await store.resolve(code.slug), active(code));
    },
  );
}
