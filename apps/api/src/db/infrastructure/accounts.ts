import { randomUUID } from 'node:crypto';
import type { Options, State } from '../application/contracts.js';
import {
  entitlement,
  requireValue,
  selection,
  uuid,
  type Selection,
  type Term,
} from '../domain/rules.js';
import { milliseconds, type Session } from './database.js';

type AccountRow = {
  auth_user_id: string;
  selection_state: Selection;
  selection_limit: number | null;
  plan: Term['plan'] | null;
  status: Term['status'];
  paid_through: string | number | null;
  cancel_at_end: boolean | number;
  version: number | null;
};
export type Account = {
  id: string;
  subject: string;
  now: number;
  state: State;
  term: Term;
  valid: boolean;
};
type Action =
  'plan_changed' | 'selection_locked' | 'paused' | 'resumed' | 'restricted' | 'released';
export async function logAccess(
  db: Session,
  a: Account,
  action: Action,
  code: string | null,
  actor: 'owner' | 'system' | 'support' = 'owner',
  ref = a.subject,
) {
  await db.query(
    'INSERT INTO access_changes(id,account_id,code_id,occurred_at,actor_kind,actor_ref,action) VALUES (?,?,?,?,?,?,?)',
    randomUUID(),
    a.id,
    code,
    new Date(a.now),
    actor,
    ref,
    action,
  );
}
export async function assignSlot(
  db: Session,
  a: Account,
  code: { id: string; updated_at: string | number },
  slot: number | null,
) {
  await db.query(
    'UPDATE editable_codes SET free_slot=?,version=version+1,updated_at=? WHERE owner_id=? AND id=?',
    slot,
    new Date(Math.max(a.now, milliseconds(code.updated_at) + 1)),
    a.id,
    code.id,
  );
}
export async function recordPlanChange(db: Session, a: Account, term: Term, free: number) {
  const choice = selection(term.plan === 'pro' && term.status === 'active', a.state.usage, free);
  await db.query(
    'UPDATE accounts SET selection_state=?,selection_limit=? WHERE id=?',
    choice.state,
    choice.limit,
    a.id,
  );
  const selected = await db.query<{ id: string; updated_at: string | number }>(
    'SELECT id,updated_at FROM editable_codes WHERE owner_id=? AND free_slot IS NOT NULL ORDER BY id' +
      db.lock,
    a.id,
  );
  for (const code of selected) await assignSlot(db, a, code, null);
  await logAccess(db, a, 'plan_changed', null, 'system', 'subscription');
}

export async function account(
  db: Session,
  id: string,
  options: Required<Pick<Options, 'now' | 'limits'>>,
  write: boolean,
): Promise<Account> {
  requireValue(id, 'UNAUTHENTICATED');
  uuid(id);
  if (write) await db.query('SELECT id FROM accounts WHERE id=?' + db.lock, id);
  let now: number;
  if (db.clock) {
    const [clock] = await db.query<{ now_ms: string }>(db.clock);
    requireValue(clock && Number.isSafeInteger(Number(clock.now_ms)), 'STORAGE_UNAVAILABLE');
    now = Number(clock.now_ms);
  } else now = options.now();
  const [row] = await db.query<AccountRow>(
    `SELECT auth_user_id,selection_state,selection_limit,plan,status,paid_through,cancel_at_end,version
 FROM accounts a LEFT JOIN subscriptions s ON s.account_id=a.id WHERE a.id=?`,
    id,
  );
  requireValue(row, 'UNAUTHENTICATED');
  const [stats] = await db.query<{
    usage: string | number;
    slots: string | number;
    highest: number | null;
  }>(
    'SELECT count(*) AS usage,count(free_slot) AS slots,max(free_slot) AS highest FROM editable_codes WHERE owner_id=?',
    id,
  );
  requireValue(stats, 'STORAGE_UNAVAILABLE');
  const { term, state, valid, elapsed } = entitlement(
    {
      plan: row.plan ?? 'free',
      status: row.status ?? 'active',
      paidThrough: row.paid_through === null ? null : milliseconds(row.paid_through),
      cancelAtEnd: Boolean(row.cancel_at_end),
    },
    row.version,
    now,
    options.limits,
    {
      usage: Number(stats.usage),
      slots: Number(stats.slots),
      highest: stats.highest,
      state: row.selection_state,
      limit: row.selection_limit,
    },
  );
  const a = { id, subject: row.auth_user_id, now, state, term, valid };
  if (write && valid && elapsed) {
    await db.query(db.expireSubscription, id);
    await recordPlanChange(db, a, term, options.limits.free);
  }
  return a;
}
