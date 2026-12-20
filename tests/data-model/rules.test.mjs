import assert from 'node:assert/strict';
import test from 'node:test';
import {
  days,
  destination,
  entitlement,
  mayEdit,
  validateTerm,
} from '../../apps/api/dist/demo/db/domain/rules.js';
import { midnight, origin, pro } from './fixtures.mjs';

const limits = { free: 3, pro: 100 };
const free = { plan: 'free', status: 'active', paidThrough: null, cancelAtEnd: false };
const saved = { state: 'none', limit: null, usage: 5, slots: 0, highest: null };

test('AC-4 normalized redirect paths are rejected only on the SwitchQR origin', () => {
  assert.equal(
    destination(' HTTP://EXAMPLE.test:80/r/menu ', origin),
    'http://example.test/r/menu',
  );
  assert.equal(destination(origin + '/recipes', origin), origin + '/recipes');
  for (const value of [
    'https://QR.example.test:443//R/menu',
    origin + '/x/%2e%2e/r',
    origin + '/%72%5cmenu',
    origin + '/r/%ZZ',
    'https://@example.test',
    'https://example.test\\menu',
  ]) {
    assert.throws(() => destination(value, origin), { code: 'INVALID_INPUT' });
  }
});

test('AC-5 UTC ranges include leap day and reject impossible, future and reversed dates', () => {
  const now = Date.UTC(2024, 2, 1);
  assert.deepEqual(days(now, 'free', '2024-02-28'), ['2024-02-28', '2024-02-29', '2024-03-01']);
  for (const [from, to] of [
    ['2024-02-30'],
    ['2024-03-01', '2024-03-02'],
    ['2024-03-01', '2024-02-29'],
    ['yesterday'],
  ]) {
    assert.throws(() => days(now, 'free', from, to), { code: 'RANGE_DENIED' });
  }
});

test('AC-6 invalid or elapsed terms cannot start active Pro rights', () => {
  for (const invalid of [
    pro(midnight),
    pro(null),
    pro(Infinity),
    { ...free, cancelAtEnd: true },
    { ...pro(midnight), status: 'expired' },
  ]) {
    assert.throws(() => validateTerm(invalid, midnight), { code: 'INVALID_INPUT' });
  }
  validateTerm(free, midnight);
  validateTerm(pro(midnight + 1), midnight);
});

test('AC-6 AC-7 expiry preserves edits at the Free limit and suspends them above it', () => {
  const term = pro(midnight);
  const at = usage => entitlement(term, 2, midnight, limits, { ...saved, usage });
  assert.equal(entitlement(term, 2, midnight - 1, limits, saved).state.plan, 'pro');
  assert.equal(at(2).state.canCreate, true);
  assert.deepEqual(at(3).state, {
    plan: 'free',
    usage: 3,
    limit: 3,
    selection: 'none',
    subscriptionVersion: 3,
    canCreate: false,
  });
  assert.equal(mayEdit(at(3).state.selection, null), true);
  assert.equal(at(4).state.selection, 'pending');
  assert.equal(mayEdit(at(4).state.selection, null), false);
  assert.equal(at(4).term.cancelAtEnd, false);
});

test('AC-7 inconsistent slot counts and changed limits cannot grant rights', () => {
  const locked = { ...saved, state: 'locked', limit: 3, slots: 3, highest: 3 };
  assert.equal(entitlement(free, 3, midnight, limits, locked).valid, true);
  for (const change of [
    { slots: 2 },
    { highest: 4 },
    { limit: 4 },
    { state: 'pending' },
    { usage: 3 },
  ]) {
    const rights = entitlement(free, 3, midnight, limits, { ...locked, ...change });
    assert.equal(rights.valid, false);
    assert.equal(rights.state.canCreate, false);
  }
});
