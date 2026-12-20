import { DatabaseSync } from 'node:sqlite';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { ledger, migrations, pending } from './migrations.js';
import type { Database, Parameter, Session } from './database.js';

// A synchronous busy wait would block the task holding the lock on this event loop.
// Share a queue per file. SQLite arbitrates writers on other threads and processes.
const queues = new Map<string, Promise<void>>();

export function migrateSQLite(
  db: DatabaseSync,
  directory = join(import.meta.dirname, '../migrations/sqlite'),
) {
  const files = migrations(directory);
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec(ledger);
    const rows = db
      .prepare('SELECT version,checksum FROM schema_migrations ORDER BY version')
      .all();
    for (const step of pending(
      files,
      rows.map(({ version, checksum }) => ({ version, checksum })),
    )) {
      db.exec(step.sql);
      db.prepare('INSERT INTO schema_migrations(version,checksum) VALUES (?,?)').run(
        step.version,
        step.checksum,
      );
    }
    db.exec('COMMIT');
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}

export function openSQLite(file: string): Database {
  const db = new DatabaseSync(file, { timeout: 3000 });
  try {
    db.exec('PRAGMA foreign_keys=ON; PRAGMA recursive_triggers=ON');
    if (
      db.prepare('PRAGMA foreign_keys').get()?.foreign_keys !== 1 ||
      db.prepare('PRAGMA recursive_triggers').get()?.recursive_triggers !== 1
    )
      throw Error('Missing SQLite guards');
    migrateSQLite(db);
  } catch (error) {
    db.close();
    throw error;
  }
  const key = file === ':memory:' ? file : realpathSync(file);
  const session: Session = {
    lock: '',
    expireSubscription:
      "UPDATE subscriptions SET status='expired',cancel_at_end=0,version=version+1 WHERE account_id=?",
    async query<T extends object>(sql: string, ...args: Parameter[]) {
      return db
        .prepare(sql)
        .all(
          ...args.map(v =>
            v instanceof Date ? v.getTime() : typeof v === 'boolean' ? Number(v) : v,
          ),
        ) as T[];
    },
  };
  return {
    transaction(write, work) {
      const idle = queues.get(key) ?? Promise.resolve();
      const result = idle.then(async () => {
        db.exec(write ? 'BEGIN IMMEDIATE' : 'BEGIN');
        try {
          const value = await work(session);
          db.exec('COMMIT');
          return value;
        } catch (error) {
          if (db.isTransaction) db.exec('ROLLBACK');
          throw error;
        }
      });
      const release = () => {
        if (queues.get(key) === tail) queues.delete(key);
      };
      const tail = result.then(release, release);
      queues.set(key, tail);
      return result;
    },
    async close() {
      await queues.get(key);
      db.close();
    },
  };
}
