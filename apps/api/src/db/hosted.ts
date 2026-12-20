import postgres from 'postgres';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import { readOrigin } from '../config/server.js';
import type { Options, Storage } from './application/contracts.js';
import type { Database, Parameter } from './infrastructure/database.js';
import { Store } from './infrastructure/store.js';

// SQL text comes exclusively from the repository. Bind each value separately.
function statement(source: string, parameters: Parameter[]) {
  const parts = source.split('?');
  if (parts.length !== parameters.length + 1) throw Error('Incorrect parameter count');
  const result = sql.raw(parts[0]!);
  parameters.forEach((p, i) => {
    result.append(sql`${p instanceof Date ? p.toISOString() : p}`);
    result.append(sql.raw(parts[i + 1]!));
  });
  return result;
}

export function postgresDatabase(url: string): Database {
  const client = postgres(url, { prepare: false, onnotice: () => {}, connect_timeout: 5 });
  const db = drizzle(client);
  return {
    transaction(write, work) {
      return db.transaction(
        async tx => {
          await tx.execute(sql`SET LOCAL search_path TO switchqr`);
          await tx.execute(sql`SET LOCAL lock_timeout TO '3s'`);
          return work({
            lock: ' FOR UPDATE',
            clock:
              'SELECT floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint::text AS now_ms',
            expireSubscription: 'SELECT switchqr.expire_subscription(?)',
            async query<T extends object>(source: string, ...parameters: Parameter[]) {
              const rows = await tx.execute(statement(source, parameters));
              return Array.from(rows) as T[];
            },
          });
        },
        write
          ? { isolationLevel: 'read committed' }
          : { isolationLevel: 'repeatable read', accessMode: 'read only' },
      );
    },
    close: () => client.end(),
  };
}

/** Use the restricted application login. Migrations run only through the release command. */
export function openHosted(options: Options, url: string): Storage {
  readOrigin(options.publicOrigin, 'PUBLIC_ORIGIN', true);
  return new Store(postgresDatabase(url), options);
}
