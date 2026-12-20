import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { B, active, day, draft, midnight, pro } from './fixtures.mjs';

// These terms must also have elapsed on PostgreSQL's independent clock.
const past = Date.UTC(2020, 0, 1);

async function winner(attempts, code) {
  const results = await Promise.allSettled(attempts);
  const successes = results.filter(r => r.status === 'fulfilled');
  assert.equal(successes.length, 1);
  assert.deepEqual(
    results.filter(r => r.status === 'rejected').map(r => r.reason.code),
    [code],
  );
  return successes[0].value;
}

export function rightsTests(scenario) {
  for (const limit of [3, 100]) {
    scenario(
      `AC-2 AC-6 only one confirmation can fill slot ${limit} including paused and restricted codes`,
      async ({ store, peer, query, account, issue }) => {
        const owner = await account(limit === 100);
        const input = draft();
        const first = await Promise.all([
          store.createCode(owner, input),
          peer.createCode(owner, input),
        ]);
        assert.deepEqual(first[0], first[1]);
        assert.equal((await query('SELECT 1 FROM destination_changes')).length, 1);
        const [second] = await issue(owner, limit - 2);
        await store.saveCode(owner, first[0].id, 1, { command: 'pause' });
        await store.setRestriction(second.id, 1, true, 'support');
        const state = await store.listOwned(owner);
        assert.partialDeepStrictEqual(state, { limit, usage: limit - 1, canCreate: true });
        await winner(
          [store.createCode(owner, draft()), peer.createCode(owner, draft())],
          'QUOTA_REACHED',
        );
        assert.partialDeepStrictEqual(await store.listOwned(owner), {
          usage: limit,
          canCreate: false,
        });
        assert.equal((await query('SELECT 1 FROM destination_changes')).length, limit);
      },
    );
  }

  scenario(
    'AC-3 tied update times paginate without leaking codes or losing totals',
    async ({ store, account, issue, clock }) => {
      const owner = await account(true);
      await issue(await account(), 1);
      const codes = await issue(owner, 27);
      const first = codes.pop();
      clock.now++;
      await store.saveCode(owner, first.id, 1, { name: 'Newest' });
      await store.incrementDay(first.id, clock.now);
      const page = await store.listOwned(owner);
      await assert.rejects(
        store.listOwned(owner, { id: first.id, updatedAt: Number.MAX_SAFE_INTEGER }),
        {
          code: 'INVALID_INPUT',
        },
      );
      await assert.rejects(store.listOwned(owner, { id: first.id, updatedAt: -8640000000000000 }), {
        code: 'INVALID_INPUT',
      });
      for (const updatedAt of [
        Date.parse('0001-01-01T00:00:00.000Z'),
        Date.parse('9999-12-31T23:59:59.999Z'),
      ]) {
        await store.listOwned(owner, { id: first.id, updatedAt });
      }
      assert.equal(page.codes.length, 25);
      assert.ok(page.next);
      const end = await store.listOwned(owner, page.next);
      assert.equal(end.next, null);
      const all = [...page.codes, ...end.codes];
      assert.deepEqual(
        all.map(c => c.id),
        [
          first.id,
          ...codes
            .map(c => c.id)
            .sort()
            .reverse(),
        ],
      );
      for (const c of all) {
        assert.equal(c.ownerId, owner);
        assert.equal(c.hostname, 'menu.example.test');
        assert.ok(c.actions.edit && c.actions.folders);
        assert.equal(c.lifetime, c.id === first.id ? 1n : 0n);
      }
    },
  );

  scenario(
    'AC-6 a writer waiting through scheduled expiry uses the time after locking',
    async ({ account, issue, store, peer, sim, admin, clock, query, postgres }) => {
      clock.now = past;
      const owner = await account();
      const end = clock.now + day;
      await sim.applyPlan(owner, 1, { ...pro(end), cancelAtEnd: false });
      await sim.applyPlan(owner, 2, pro(end));
      const [code] = await issue(owner, 4);
      clock.now = end - 1;
      const version = await store.saveCode(owner, code.id, 1, { name: 'Before expiry' });
      assert.equal((await store.listOwned(owner)).plan, 'pro');
      let pending;
      await admin.transaction(true, async tx => {
        await tx.query('SELECT id FROM accounts WHERE id=?' + tx.lock, owner);
        pending = assert.rejects(peer.saveCode(owner, code.id, version, { name: 'Late' }), {
          code: 'EDIT_DENIED',
        });
        if (postgres) {
          // Observe real contention before advancing time. SQLite queues writes by file.
          const deadline = performance.now() + 2000;
          while (
            !(
              await tx.query(
                "SELECT 1 FROM pg_locks WHERE NOT granted AND locktype='transactionid' AND transactionid=pg_current_xact_id()::xid",
              )
            ).length
          ) {
            assert.ok(performance.now() < deadline, 'Writer did not wait for the account lock');
          }
        }
        clock.now = end;
      });
      await pending;
      const saved = await store.getOwned(owner, code.id);
      assert.partialDeepStrictEqual(saved, {
        plan: 'free',
        subscriptionVersion: 4,
        selection: 'pending',
        code: { name: 'Before expiry', version },
      });
      const paused = await store.saveCode(owner, code.id, version, { command: 'pause' });
      await store.saveCode(owner, code.id, paused, { command: 'resume' });
      assert.equal(
        (
          await query(
            "SELECT 1 FROM subscriptions WHERE status='expired' AND NOT cancel_at_end AND version=4",
          )
        ).length,
        1,
      );
      assert.equal(
        (await query("SELECT 1 FROM access_changes WHERE action='plan_changed'")).length,
        3,
      );
    },
  );

  scenario(
    'AC-6 missing subscription denies writes without breaking the printed link',
    async ({ account, store, sim, query }) => {
      const owner = await account();
      const code = await store.createCode(owner, draft());
      await query('DELETE FROM subscriptions WHERE account_id=?', owner);
      await assert.rejects(store.createCode(owner, draft()), { code: 'CONFLICT' });
      await assert.rejects(sim.applyPlan(owner, 1, pro(midnight + day)), { code: 'CONFLICT' });
      await assert.rejects(store.saveCode(owner, code.id, 1, { destination: B }), {
        code: 'EDIT_DENIED',
      });
      assert.deepEqual(await store.resolve(code.slug), active(code));
    },
  );

  scenario('AC-3 AC-7 exactly one valid selection survives a race and restart', async f => {
    f.clock.now = past;
    const owner = await f.account(true);
    const folderId = randomUUID();
    const logoKey = owner + '/logo.png';
    await f.store.createFolder(owner, folderId, 'Menus');
    const ids = (await f.issue(owner, 5, { folderId, logoKey })).map(c => c.id);
    const [foreign] = await f.issue(await f.account(), 1);
    await assert.rejects(f.store.selectFree(owner, 2, ids.slice(0, 3)), { code: 'EDIT_DENIED' });
    f.clock.now += day;
    const pending = await f.store.listOwned(owner);
    assert.partialDeepStrictEqual(pending, {
      selection: 'pending',
      subscriptionVersion: 3,
      usage: 5,
    });
    for (const c of pending.codes) {
      assert.deepEqual(await f.store.resolve(c.slug), active(c));
      assert.equal(c.actions.edit, false);
      await assert.rejects(f.store.saveCode(owner, c.id, c.version, { name: 'Denied' }), {
        code: 'EDIT_DENIED',
      });
    }
    const audit = () =>
      f.query(
        "SELECT code_id FROM access_changes WHERE action='selection_locked' ORDER BY code_id",
      );
    const pair = ids.slice(0, 2);
    for (const bad of [pair, [...pair, ids[0]], [...pair, foreign.id], [...pair, randomUUID()]]) {
      await assert.rejects(f.store.selectFree(owner, 3, bad), { code: 'INVALID_INPUT' });
    }
    assert.deepEqual(await audit(), []);
    assert.deepEqual(await f.query('SELECT 1 FROM editable_codes WHERE free_slot IS NOT NULL'), []);
    const choices = [ids.slice(0, 3), ids.slice(1, 4)];
    const selected = await winner(
      [f.store.selectFree(owner, 3, choices[0]), f.peer.selectFree(owner, 3, choices[1])],
      'CONFLICT',
    );
    assert.ok(choices.some(set => set.toSorted().join() === selected.join()));
    await f.restart();
    assert.deepEqual(await f.store.selectFree(owner, 3, selected.toReversed()), selected);
    await assert.rejects(f.store.selectFree(owner, 3, ids.slice(2)), { code: 'CONFLICT' });
    assert.deepEqual(
      (await audit()).map(row => row.code_id),
      selected,
    );
    const locked = await f.store.listOwned(owner);
    assert.equal(locked.selection, 'locked');
    assert.equal(locked.codes.length, 5);
    for (const c of locked.codes) {
      const slot = selected.indexOf(c.id) + 1;
      assert.equal(c.freeSlot, slot || null);
      assert.equal(c.actions.edit, slot > 0);
      assert.ok(c.actions.download && !c.actions.logo && !c.actions.folders);
      assert.equal(c.folderId, folderId);
      assert.equal(c.logoKey, logoKey);
      assert.deepEqual(await f.store.resolve(c.slug), active(c));
      const edit = f.store.saveCode(owner, c.id, c.version, { name: 'Renamed' });
      if (slot) assert.equal(await edit, c.version + 1);
      else await assert.rejects(edit, { code: 'EDIT_DENIED' });
    }
    await f.sim.applyPlan(owner, 3, pro(f.clock.now + day));
    assert.ok(
      (await f.store.listOwned(owner)).codes.every(
        c => c.actions.edit && c.actions.folders && c.freeSlot === null,
      ),
    );
    await f.store.createFolder(owner, randomUUID(), 'Reopened');
    f.clock.now += day;
    await assert.rejects(f.store.selectFree(owner, 3, selected), { code: 'CONFLICT' });
    assert.deepEqual(await f.store.selectFree(owner, 5, ids.slice(2)), ids.slice(2).sort());
  });

  scenario(
    'AC-7 a read only code resumes only at its saved destination and restrictions prevail',
    async ({ account, store, issue, clock }) => {
      clock.now = past;
      const owner = await account(true);
      const codes = await issue(owner, 5);
      await store.saveCode(owner, codes[0].id, 1, { command: 'pause' });
      clock.now += day;
      await store.selectFree(
        owner,
        3,
        codes.slice(0, 3).map(c => c.id),
      );
      const paused = (await store.getOwned(owner, codes[0].id)).code;
      assert.ok(paused.paused && paused.actions.edit);
      const code = codes[4];
      const { id, slug } = code;
      let version = await store.saveCode(owner, id, 1, { command: 'pause' });
      assert.deepEqual(await store.resolve(slug), { active: false });
      await assert.rejects(
        store.saveCode(owner, id, version, { command: 'resume', destination: B }),
        { code: 'INVALID_INPUT' },
      );
      version = await store.saveCode(owner, id, version, { command: 'resume' });
      assert.deepEqual(await store.resolve(slug), active(code));
      version = await store.setRestriction(id, version, true, 'support');
      assert.deepEqual(await store.resolve(slug), { active: false });
      await assert.rejects(store.saveCode(owner, id, version, { command: 'resume' }), {
        code: 'EDIT_DENIED',
      });
      version = await store.saveCode(owner, id, version, { command: 'pause' });
      version = await store.setRestriction(id, version, false, 'support');
      assert.deepEqual(await store.resolve(slug), { active: false });
      await store.saveCode(owner, id, version, { command: 'resume' });
      assert.deepEqual(await store.resolve(slug), active(code));
      assert.equal((await store.readCounts(owner, id)).lifetime, 0n);
    },
  );
}
