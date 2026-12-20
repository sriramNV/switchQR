import postgres from 'postgres';
import { resolve } from 'node:path';
import { ledger, migrations, pending } from './infrastructure/migrations.js';

// Keep the recorded 0001 file intact. Its role is shared across databases,
// whose migration locks and ledgers are independent.
function baselineGuards(sql: string) {
  const create = 'CREATE ROLE switchqr_runtime NOLOGIN;';
  return sql.replace(
    create,
    `DO $role$
    BEGIN
      IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'switchqr_runtime') THEN
        BEGIN
          ${create}
        EXCEPTION WHEN duplicate_object OR unique_violation THEN
          -- A concurrent initializer committed first. Validate the winner below.
          NULL;
        END;
      END IF;
    END
    $role$;`,
  );
}

async function migrate() {
  const url = process.env.DATABASE_URL;
  const parsed = URL.parse(url ?? '');
  if (!url || !parsed?.hostname || !['postgres:', 'postgresql:'].includes(parsed.protocol))
    throw Error('DATABASE_URL');
  const files = migrations(resolve('supabase/migrations'));
  const db = postgres(url, { max: 1, prepare: false, onnotice: () => {}, connect_timeout: 5 });
  try {
    await db.begin(async tx => {
      await tx`SET LOCAL lock_timeout TO '5s'`;
      await tx`SELECT pg_advisory_xact_lock(730003)`;
      await tx`CREATE SCHEMA IF NOT EXISTS switchqr_migrations`;
      await tx`SET LOCAL search_path TO switchqr_migrations`;
      await tx.unsafe(ledger);
      const rows = await tx<
        { version: string; checksum: string }[]
      >`SELECT version,checksum FROM schema_migrations ORDER BY version`;
      for (const step of pending(files, rows)) {
        const sql = step.version === '0001' ? baselineGuards(step.sql) : step.sql;
        await tx.unsafe(sql).simple();
        await tx`INSERT INTO schema_migrations(version,checksum) VALUES (${step.version},${step.checksum})`;
      }
      const [group] = await tx`
        SELECT oid FROM pg_roles r WHERE rolname = 'switchqr_runtime'
          AND NOT (rolcanlogin OR rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)
          AND NOT EXISTS (SELECT FROM pg_auth_members WHERE member = r.oid)`;
      if (!group) throw Error('Invalid runtime group');
    });
  } finally {
    await db.end();
  }
}
try {
  await migrate();
  console.log('PostgreSQL migrations applied');
} catch {
  console.error(
    'PostgreSQL migration failed. Check DATABASE_URL, privileges and migration history.',
  );
  process.exitCode = 1;
}
