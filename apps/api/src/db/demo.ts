import type { DemoStorage, Options } from './application/contracts.js';
import { fields, requireValue, validateTerm, type Term } from './domain/rules.js';
import { account, recordPlanChange } from './infrastructure/accounts.js';
import { Store } from './infrastructure/store.js';
import { openSQLite } from './infrastructure/sqlite.js';

export class DemoStore extends Store implements DemoStorage {
  applyPlan(owner: string, expected: number, term: Term) {
    return this.withAccount('applyPlan', owner, true, async (db, a) => {
      fields(term, ['plan', 'status', 'paidThrough', 'cancelAtEnd']);
      requireValue(a.valid && a.state.subscriptionVersion === expected, 'CONFLICT');
      validateTerm(term, a.now);
      const t = a.term;
      if (
        t.plan === term.plan &&
        t.status === term.status &&
        t.paidThrough === term.paidThrough &&
        t.cancelAtEnd === term.cancelAtEnd
      )
        return a.state;
      // A second Free event must never reset a locked choice.
      requireValue(
        a.state.plan === 'pro' || (term.plan === 'pro' && term.status === 'active'),
        'INVALID_INPUT',
      );
      await db.query(
        'UPDATE subscriptions SET plan=?,status=?,paid_through=?,cancel_at_end=?,version=version+1 WHERE account_id=?',
        term.plan,
        term.status,
        term.paidThrough === null ? null : new Date(term.paidThrough),
        term.cancelAtEnd,
        a.id,
      );
      await recordPlanChange(db, a, term, this.options.limits.free);
      return (await account(db, owner, { ...this.options, now: () => a.now }, false)).state;
    });
  }
}

export function openDemo(options: Options, file = '/app/data/switchqr.sqlite'): DemoStorage {
  return new DemoStore(openSQLite(file), options);
}
