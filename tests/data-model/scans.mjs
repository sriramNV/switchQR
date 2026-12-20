import assert from 'node:assert/strict';
import { A, B, active, draft, midnight, origin, pro } from './fixtures.mjs';

export function scanTests(scenario) {
  scenario('AC-4 AC-5 one visit at A and one at B add two scans across a restart', async f => {
    const owner = await f.account();
    const code = await f.store.createCode(owner, draft({ foreground: '#334abc' }));
    const { id, slug } = code;
    assert.deepEqual(await f.store.resolve(slug), active(code));
    await f.store.incrementDay(id, midnight);
    f.clock.now++;
    assert.equal(await f.store.saveCode(owner, id, 1, { destination: B }), 2);
    assert.deepEqual(await f.peer.resolve(slug), active(code, B));
    const saved = await f.store.getOwned(owner, id);
    assert.partialDeepStrictEqual(saved.code, {
      ...code,
      foreground: '#334ABC',
      version: 2,
      lifetime: 1n,
      destination: B,
    });
    await assert.rejects(f.store.saveCode(owner, id, 1, { destination: A }), { code: 'CONFLICT' });
    assert.equal(await f.store.saveCode(owner, id, 2, { destination: B }), 2);
    for (const destination of [
      'ftp://example.test',
      'https://user:pass@menu.example.test',
      A + '\n',
      origin + '/a/../R/test',
      origin + '/%72%2ftest',
      '/relative',
    ]) {
      await assert.rejects(f.store.saveCode(owner, id, 2, { destination }), {
        code: 'INVALID_INPUT',
      });
    }
    await f.query(
      f.postgres
        ? 'CREATE TRIGGER fail_history BEFORE INSERT ON destination_changes FOR EACH ROW EXECUTE FUNCTION switchqr.reject_change()'
        : "CREATE TRIGGER fail_history BEFORE INSERT ON destination_changes BEGIN SELECT RAISE(ABORT,'History failure'); END",
    );
    await assert.rejects(f.store.saveCode(owner, id, 2, { destination: A }), {
      code: 'STORAGE_UNAVAILABLE',
    });
    await f.restart();
    assert.deepEqual(await f.store.getOwned(owner, id), saved);
    const history = await f.query('SELECT * FROM destination_changes ORDER BY code_version');
    assert.deepEqual(
      history.map(row => ({ ...row, changed_at: new Date(row.changed_at).getTime() })),
      [
        {
          code_id: id,
          actor_id: owner,
          code_version: 1,
          change_type: 'created',
          changed_at: midnight,
        },
        {
          code_id: id,
          actor_id: owner,
          code_version: 2,
          change_type: 'destination_changed',
          changed_at: midnight + 1,
        },
      ],
    );
    assert.deepEqual(await f.store.resolve(slug), active(code, B));
    await f.store.incrementDay(id, f.clock.now);
    for (let i = 0; i < 4; i++) assert.deepEqual(await f.store.resolve(slug), active(code, B));
    assert.deepEqual(await f.store.readCounts(owner, id, '2026-12-20'), {
      lifetime: 2n,
      lastRequestAt: midnight + 1,
      sum: 2n,
      daily: [{ day: '2026-12-20', count: 2n }],
    });
  });

  scenario(
    'AC-5 competing and late scans preserve UTC days, lifetime and latest time',
    async ({ store, peer, sim, account, clock }) => {
      clock.now = midnight - 100;
      const owner = await account();
      const { id } = await store.createCode(owner, draft());
      const empty = await store.readCounts(owner, id);
      assert.equal(empty.sum, 0n);
      assert.equal(empty.lastRequestAt, null);
      clock.now = midnight + 50;
      const writes = Array.from({ length: 20 }, (_, i) =>
        (i % 2 ? store : peer).incrementDay(id, midnight + i - 10),
      );
      await Promise.all(writes);
      await peer.incrementDay(id, midnight + 1);
      await store.incrementDay(id, midnight - 30);
      assert.deepEqual(await store.readCounts(owner, id, '2026-12-18'), {
        lifetime: 22n,
        lastRequestAt: midnight + 9,
        sum: 22n,
        daily: [
          { day: '2026-12-18', count: 0n },
          { day: '2026-12-19', count: 11n },
          { day: '2026-12-20', count: 11n },
        ],
      });
      assert.partialDeepStrictEqual(await store.readCounts(owner, id, '2026-12-19', '2026-12-19'), {
        sum: 11n,
        lifetime: 22n,
      });
      assert.equal((await store.readCounts(owner, id)).daily.length, 7);
      await assert.rejects(store.readCounts(owner, id, '2026-12-13'), { code: 'RANGE_DENIED' });
      await sim.applyPlan(owner, 1, pro(clock.now + 1));
      assert.equal((await store.readCounts(owner, id)).daily.length, 90);
      await assert.rejects(store.readCounts(owner, id, '2026-09-21'), { code: 'RANGE_DENIED' });
    },
  );

  scenario(
    'AC-5 a failed count preserves the target and a failed lookup supplies none',
    async ({ store, account, query, diagnostics }) => {
      const code = await store.createCode(await account(), draft());
      const result = await store.resolve(code.slug);
      await query('ALTER TABLE daily_scans RENAME TO unavailable_scans');
      await assert.rejects(store.incrementDay(code.id, midnight), { code: 'COUNT_FAILED' });
      assert.deepEqual(result, active(code));
      assert.deepEqual(await store.resolve(code.slug), result);
      await query('ALTER TABLE editable_codes RENAME TO unavailable_codes');
      await assert.rejects(
        store.resolve(code.slug),
        error =>
          error.code === 'STORAGE_UNAVAILABLE' &&
          error.message === 'STORAGE_UNAVAILABLE' &&
          !('destination' in error),
      );
      assert.deepEqual(
        diagnostics.map(args => args.slice(0, 2)),
        [
          ['incrementDay', 'COUNT_FAILED'],
          ['resolve', 'STORAGE_UNAVAILABLE'],
        ],
      );
    },
  );
}
