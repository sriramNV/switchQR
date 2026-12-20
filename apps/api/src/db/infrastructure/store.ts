import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type {
  Creation,
  Cursor,
  Identity,
  Options,
  Report,
  Save,
  Storage,
  Resolution,
} from '../application/contracts.js';
import {
  days,
  fields,
  profileName,
  requireValue,
  StorageError,
  text,
  utcDay,
  uuid,
} from '../domain/rules.js';
import { readOrigin } from '../../config/server.js';
import { account, assignSlot, logAccess, type Account } from './accounts.js';
import {
  current,
  history,
  issued,
  owned,
  permissions,
  summary,
  totals,
  values,
  type Aggregate,
  type CodeRow,
} from './codes.js';
import { milliseconds, type Database, type Session } from './database.js';

class Collision extends Error {}
const editable = ['name', 'destination', 'foreground', 'logoKey', 'folderId'];
const slugPattern = /^[a-f0-9]{32}$/;
// Both adapters accept UTC cursor dates within four digit years.
const firstCursorTime = Date.parse('0001-01-01T00:00:00.000Z');
const lastCursorTime = Date.parse('9999-12-31T23:59:59.999Z');
export class Store implements Storage {
  protected readonly options;
  private readonly db: Database;
  constructor(database: Database, options: Options) {
    this.db = database;
    const { free = 3, pro = 100 } = options.limits ?? {};
    requireValue(
      [free, pro].every(n => Number.isSafeInteger(n) && n > 0 && n <= 2147483647) && pro >= free,
    );
    this.options = {
      ...options,
      limits: { free, pro },
      now: options.now ?? Date.now,
      publicOrigin: readOrigin(options.publicOrigin, 'PUBLIC_ORIGIN', false),
    };
  }
  close() {
    return this.db.close();
  }
  protected async run<T>(
    operation: string,
    write: boolean,
    fn: (db: Session) => Promise<T>,
  ): Promise<T> {
    const start = performance.now();
    try {
      for (let attempt = 1; ; attempt++) {
        try {
          return await this.db.transaction(write, fn);
        } catch (error) {
          if (!(error instanceof Collision) || attempt >= 3) throw error;
        }
      }
    } catch (error) {
      const code =
        operation === 'incrementDay'
          ? 'COUNT_FAILED'
          : error instanceof StorageError
            ? error.code
            : 'STORAGE_UNAVAILABLE';
      try {
        this.options.diagnostic?.(operation, code, performance.now() - start);
      } catch {
        /* Diagnostics must not change the result. */
      }
      throw new StorageError(code);
    }
  }
  protected withAccount<T>(
    op: string,
    owner: string,
    write: boolean,
    work: (db: Session, a: Account) => Promise<T>,
  ) {
    return this.run(op, write, async db => work(db, await account(db, owner, this.options, write)));
  }
  openAccount(identity: Identity) {
    return this.run('openAccount', true, async db => {
      requireValue(
        identity && typeof identity.subject === 'string' && identity.subject.trim(),
        'UNAUTHENTICATED',
      );
      const subject = text(identity.subject);
      requireValue(subject === identity.subject, 'UNAUTHENTICATED');
      const id = randomUUID();
      const created = await db.query(
        'INSERT INTO accounts(id,auth_user_id,email,display_name,created_at) VALUES (?,?,?,?,?) ON CONFLICT(auth_user_id) DO NOTHING RETURNING id',
        id,
        subject,
        text(identity.email),
        text(identity.displayName),
        new Date(this.options.now()),
      );
      if (created.length) await db.query('INSERT INTO subscriptions(account_id) VALUES (?)', id);
      const [profile] = await db.query<{
        id: string;
        email: string;
        display_name: string;
        created_at: number | string;
      }>('SELECT id,email,display_name,created_at FROM accounts WHERE auth_user_id=?', subject);
      requireValue(profile, 'STORAGE_UNAVAILABLE');
      return {
        id: profile.id,
        subject,
        email: profile.email,
        displayName: profile.display_name,
        createdAt: milliseconds(profile.created_at),
      };
    });
  }
  getProfile(owner: string) {
    return this.run('getProfile', false, async db => {
      uuid(owner);
      const [profile] = await db.query<{
        id: string;
        auth_user_id: string;
        email: string;
        display_name: string;
        created_at: number | string;
      }>('SELECT id,auth_user_id,email,display_name,created_at FROM accounts WHERE id=?', owner);
      requireValue(profile, 'UNAUTHENTICATED');
      return {
        id: profile.id,
        subject: profile.auth_user_id,
        email: profile.email,
        displayName: profile.display_name,
        createdAt: milliseconds(profile.created_at),
      };
    });
  }
  updateProfile(owner: string, value: string) {
    return this.withAccount('updateProfile', owner, true, async (db, a) => {
      const displayName = profileName(value);
      await db.query('UPDATE accounts SET display_name=? WHERE id=?', displayName, a.id);
      const [profile] = await db.query<{
        email: string;
        display_name: string;
        created_at: number | string;
      }>('SELECT email,display_name,created_at FROM accounts WHERE id=?', a.id);
      requireValue(profile, 'STORAGE_UNAVAILABLE');
      return {
        id: a.id,
        subject: a.subject,
        email: profile.email,
        displayName: profile.display_name,
        createdAt: milliseconds(profile.created_at),
      };
    });
  }
  getOwned(owner: string, id: string) {
    return this.withAccount('getOwned', owner, false, async (db, a) => {
      uuid(id);
      const [row] = await db.query<CodeRow & Aggregate>(
        summary + ' AND c.id=? GROUP BY c.id',
        owner,
        id,
      );
      requireValue(row, 'NOT_FOUND');
      return { ...a.state, code: owned(this.options.publicOrigin, a, row) };
    });
  }
  listOwned(owner: string, cursor?: Cursor) {
    return this.withAccount('listOwned', owner, false, async (db, a) => {
      if (cursor) {
        uuid(cursor.id);
        requireValue(
          Number.isSafeInteger(cursor.updatedAt) &&
            cursor.updatedAt >= firstCursorTime &&
            cursor.updatedAt <= lastCursorTime,
        );
      }
      const rows = await db.query<CodeRow & Aggregate>(
        summary +
          (cursor ? ' AND (c.updated_at,c.id)<(?,?)' : '') +
          ' GROUP BY c.id ORDER BY c.updated_at DESC,c.id DESC LIMIT 26',
        owner,
        ...(cursor ? [new Date(cursor.updatedAt), cursor.id] : []),
      );
      const codes = rows.slice(0, 25).map(row => owned(this.options.publicOrigin, a, row));
      const last = codes.at(-1);
      return {
        ...a.state,
        codes,
        next: rows.length > 25 && last ? { id: last.id, updatedAt: last.updatedAt } : null,
      };
    });
  }
  protected slug() {
    return randomBytes(16).toString('hex');
  }
  createCode(owner: string, input: Creation) {
    return this.withAccount('createCode', owner, true, async (db, a) => {
      fields(input, [...editable, 'createKey', 'contentType']);
      uuid(input.createKey);
      requireValue(input.contentType === 'website');
      const origin = this.options.publicOrigin;
      const v = values(input, origin);
      const fingerprint = createHash('sha256')
        .update(
          JSON.stringify([
            1,
            v.name,
            input.contentType,
            v.destination,
            1,
            v.foreground,
            v.logoKey,
            v.folderId,
          ]),
        )
        .digest('hex');
      const [previous] = await db.query<{ id: string; slug: string; create_fingerprint: string }>(
        'SELECT id,slug,create_fingerprint FROM editable_codes WHERE owner_id=? AND create_key=?',
        owner,
        input.createKey,
      );
      if (previous) {
        requireValue(previous.create_fingerprint === fingerprint, 'CONFLICT');
        return issued(origin, previous);
      }
      requireValue(a.valid, 'CONFLICT');
      requireValue(a.state.canCreate, 'QUOTA_REACHED');
      await permissions(db, a, this.options, v);
      const id = randomUUID(),
        slug = this.slug(),
        now = new Date(a.now);
      const rows = await db.query(
        `INSERT INTO editable_codes(id,owner_id,slug,create_key,create_fingerprint,name,content_type,destination,foreground,logo_key,folder_id,created_at,updated_at)
 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(slug) DO NOTHING RETURNING id`,
        id,
        owner,
        slug,
        input.createKey,
        fingerprint,
        v.name,
        input.contentType,
        v.destination,
        v.foreground,
        v.logoKey,
        v.folderId,
        now,
        now,
      );
      if (!rows.length) throw new Collision();
      await history(db, a, id, 1);
      return issued(origin, { id, slug });
    });
  }
  saveCode(owner: string, id: string, expected: number, input: Save) {
    return this.withAccount('saveCode', owner, true, async (db, a) => {
      const c = await current(db, owner, id);
      requireValue(c.version === expected, 'CONFLICT');
      requireValue(input && typeof input === 'object');
      const now = new Date(Math.max(a.now, milliseconds(c.updated_at) + 1));
      if ('command' in input) {
        fields(input, ['command']);
        requireValue(input.command === 'pause' || input.command === 'resume');
        const paused = input.command === 'pause';
        requireValue(paused || !c.restricted, 'EDIT_DENIED');
        if (paused === Boolean(c.paused)) return expected;
        await db.query(
          'UPDATE editable_codes SET paused=?,version=version+1,updated_at=? WHERE owner_id=? AND id=?',
          paused,
          now,
          owner,
          id,
        );
        await logAccess(db, a, paused ? 'paused' : 'resumed', id);
      } else {
        fields(input, editable);
        requireValue(Object.keys(input).length);
        const v = values(input, this.options.publicOrigin, c);
        await permissions(db, a, this.options, v, c);
        if (
          v.destination === c.destination &&
          v.name === c.name &&
          v.logoKey === c.logo_key &&
          v.foreground === c.foreground &&
          v.folderId === c.folder_id
        )
          return expected;
        await db.query(
          `UPDATE editable_codes SET name=?,destination=?,foreground=?,logo_key=?,folder_id=?,version=version+1,updated_at=? WHERE owner_id=? AND id=?`,
          v.name,
          v.destination,
          v.foreground,
          v.logoKey,
          v.folderId,
          now,
          owner,
          id,
        );
        if (v.destination !== c.destination) await history(db, a, id, expected + 1);
      }
      return expected + 1;
    });
  }
  setRestriction(id: string, expected: number, restricted: boolean, supportSubject: string) {
    return this.run('setRestriction', true, async db => {
      uuid(id);
      const actor = text(supportSubject);
      requireValue(typeof restricted === 'boolean');
      const [row] = await db.query<{ owner_id: string }>(
        'SELECT owner_id FROM editable_codes WHERE id=?',
        id,
      );
      requireValue(row, 'NOT_FOUND');
      const a = await account(db, row.owner_id, this.options, true);
      const c = await current(db, a.id, id);
      requireValue(c.version === expected, 'CONFLICT');
      if (Boolean(c.restricted) === restricted) return expected;
      await db.query(
        'UPDATE editable_codes SET restricted=?,version=version+1,updated_at=? WHERE owner_id=? AND id=?',
        restricted,
        new Date(Math.max(a.now, milliseconds(c.updated_at) + 1)),
        a.id,
        id,
      );
      await logAccess(db, a, restricted ? 'restricted' : 'released', id, 'support', actor);
      return expected + 1;
    });
  }
  selectFree(owner: string, expected: number, ids: string[]) {
    return this.withAccount('selectFree', owner, true, async (db, a) => {
      requireValue(expected === a.state.subscriptionVersion, 'CONFLICT');
      requireValue(a.valid && a.state.selection !== 'none', 'EDIT_DENIED');
      requireValue(
        Array.isArray(ids) && ids.length === a.state.limit && new Set(ids).size === ids.length,
      );
      const sorted = [...ids].sort();
      const selected: CodeRow[] = [];
      for (const id of sorted) {
        const row = await current(db, owner, id, 'INVALID_INPUT');
        if (a.state.selection === 'locked') requireValue(row.free_slot !== null, 'CONFLICT');
        selected.push(row);
      }
      if (a.state.selection === 'pending') {
        for (const [i, code] of selected.entries()) {
          await assignSlot(db, a, code, i + 1);
          await logAccess(db, a, 'selection_locked', code.id);
        }
        await db.query("UPDATE accounts SET selection_state='locked' WHERE id=?", owner);
      }
      return sorted;
    });
  }
  createFolder(owner: string, id: string, name: string) {
    return this.withAccount('createFolder', owner, true, async (db, a) => {
      uuid(id);
      name = text(name);
      requireValue(a.valid && a.state.plan === 'pro', 'EDIT_DENIED');
      await db.query(
        'INSERT INTO folders(id,owner_id,name,name_key) VALUES (?,?,?,?) ON CONFLICT DO NOTHING',
        id,
        owner,
        name,
        name.normalize('NFC').toLowerCase(),
      );
      const [row] = await db.query<{ name: string }>(
        'SELECT name FROM folders WHERE id=? AND owner_id=?',
        id,
        owner,
      );
      requireValue(row?.name === name, 'CONFLICT');
      return { id, name };
    });
  }
  resolve(slug: string): Promise<Resolution> {
    return this.run('resolve', false, async db => {
      requireValue(typeof slug === 'string' && slugPattern.test(slug), 'NOT_FOUND');
      const [row] = await db.query<Pick<CodeRow, 'id' | 'paused' | 'restricted' | 'destination'>>(
        'SELECT id,paused,restricted,destination FROM editable_codes WHERE slug=?',
        slug,
      );
      requireValue(row, 'NOT_FOUND');
      return row.restricted || row.paused
        ? { active: false }
        : { active: true, id: row.id, destination: row.destination };
    });
  }
  incrementDay(id: string, instant: number) {
    return this.run('incrementDay', true, async db => {
      uuid(id);
      requireValue(Number.isSafeInteger(instant));
      await db.query(
        `INSERT INTO daily_scans(code_id,utc_day,request_count,last_request_at) VALUES (?,?,1,?)
 ON CONFLICT(code_id,utc_day) DO UPDATE SET request_count=daily_scans.request_count+1,
 last_request_at=CASE WHEN excluded.last_request_at>daily_scans.last_request_at THEN excluded.last_request_at ELSE daily_scans.last_request_at END`,
        id,
        utcDay(instant),
        new Date(instant),
      );
    });
  }
  readCounts(owner: string, id: string, start?: string, end?: string) {
    return this.withAccount('readCounts', owner, false, async (db, a) => {
      uuid(id);
      const [row] = await db.query<Aggregate>(summary + ' AND c.id=? GROUP BY c.id', owner, id);
      requireValue(row, 'NOT_FOUND');
      requireValue(a.valid, 'RANGE_DENIED');
      const range = days(a.now, a.state.plan, start, end);
      const rows = await db.query<{ utc_day: string; amount: string }>(
        `SELECT utc_day,cast(request_count as text) AS amount FROM daily_scans d JOIN editable_codes c ON c.id=d.code_id
 WHERE c.owner_id=? AND code_id=? AND utc_day BETWEEN ? AND ?`,
        owner,
        id,
        range[0]!,
        range.at(-1)!,
      );
      const counts = new Map(rows.map(r => [r.utc_day, BigInt(r.amount)]));
      const daily = range.map(day => ({ day, count: counts.get(day) ?? 0n }));
      return { ...totals(row), daily, sum: daily.reduce((sum, d) => sum + d.count, 0n) };
    });
  }
  recordReport(report: Report) {
    return this.run('recordReport', true, async db => {
      fields(report, ['id', 'slug', 'category', 'description']);
      const { id, slug, category } = report;
      uuid(id);
      requireValue(
        typeof slug === 'string' &&
          slugPattern.test(slug) &&
          ['phishing', 'malware', 'spam', 'other'].includes(category),
      );
      const description = report.description === undefined ? null : text(report.description);
      // Only issued slugs can create a receipt. Compare the winning receipt even
      // when the supplied slug was never issued or a concurrent insert won.
      await db.query(
        `INSERT INTO abuse_reports(id,slug,category,description,submitted_at)
         SELECT ?,slug,?,?,? FROM editable_codes WHERE slug=? ON CONFLICT(id) DO NOTHING`,
        id,
        category,
        description,
        new Date(this.options.now()),
        slug,
      );
      const [row] = await db.query<Report>(
        'SELECT slug,category,description FROM abuse_reports WHERE id=?',
        id,
      );
      requireValue(row);
      requireValue(
        row.slug === slug && row.category === category && row.description === description,
        'CONFLICT',
      );
      return { id };
    });
  }
}
