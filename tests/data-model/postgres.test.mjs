import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { cpSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { openHosted, postgresDatabase } from '../../apps/api/dist/hosted/db/hosted.js';
import { contract, migrationFailures, temporaryDirectory } from './contract.mjs';

const image = 'public.ecr.aws/supabase/postgres:17.12.0.006';
const password = randomUUID();
let container;
let port;

function docker(args, input) {
  const result = spawnSync('docker', args, {
    input,
    encoding: 'utf8',
    timeout: 180000,
    env: { ...process.env, PGPASSWORD: password },
  });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stderr.replaceAll(password, '[redacted]'));
  return result.stdout.trim();
}

function sql(statement) {
  return docker(
    ['exec', '-i', container, 'psql', '-h', '/tmp', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1'],
    statement,
  );
}

function url(db, role = 'postgres') {
  return `postgres://${role}:${password}@127.0.0.1:${port}/${db}`;
}

function migrate(db, cwd = process.cwd(), status = 0) {
  const result = spawnSync(
    process.execPath,
    [resolve('apps/api/dist/hosted/db/migrate.hosted.js')],
    {
      cwd,
      encoding: 'utf8',
      timeout: 15000,
      env: { ...process.env, DATABASE_URL: url(db) },
    },
  );
  assert.equal(result.status, status, result.stderr.replaceAll(password, '[redacted]'));
  assert.match(
    status ? result.stderr : result.stdout,
    status ? /PostgreSQL migration failed/ : /PostgreSQL migrations applied/,
  );
}

describe('Local PostgreSQL', () => {
  before(async () => {
    // Use a disposable cluster. Never read an application or hosted database URL.
    container = docker([
      'run',
      '--rm',
      '-d',
      '--user',
      'postgres',
      '--entrypoint',
      'sh',
      '-p',
      '127.0.0.1::5432',
      '-e',
      'PGPASSWORD',
      image,
      '-ec',
      `
        umask 077
        echo "$PGPASSWORD" >/tmp/password
        initdb -D /tmp/data -U postgres --auth-local=trust --auth-host=scram-sha-256 --pwfile=/tmp/password
        echo 'host all all all scram-sha-256' >>/tmp/data/pg_hba.conf
        exec postgres -D /tmp/data -k /tmp -h '*' -p 5432
      `,
    ]);
    const binding = docker(['port', container, '5432/tcp']);
    assert.match(binding, /^127\.0\.0\.1:\d+$/);
    port = binding.split(':')[1];
    for (let attempt = 0; attempt < 40; attempt++) {
      const check = spawnSync('docker', [
        'exec',
        container,
        'pg_isready',
        '-h',
        '/tmp',
        '-U',
        'postgres',
      ]);
      if (check.status === 0) break;
      await delay(200);
    }
    sql('CREATE DATABASE baseline');
    migrate('baseline');
    migrate('baseline');
    sql(`CREATE ROLE app LOGIN PASSWORD '${password}' IN ROLE switchqr_runtime`);
  });
  after(() => {
    if (container) docker(['rm', '-f', container]);
  });

  function clone() {
    const name = 'test_' + randomUUID().replaceAll('-', '');
    sql('CREATE DATABASE ' + name + ' TEMPLATE baseline');
    return name;
  }
  contract(() => {
    const name = clone();
    const login = url(name, 'app');
    return {
      postgres: true,
      admin: () => postgresDatabase(url(name)),
      database: () => postgresDatabase(login),
      open: options => openHosted(options, login),
    };
  });

  test('AC-8 runtime cannot simulate plans, migrate or remove reservations', async t => {
    const db = postgresDatabase(url('baseline', 'app'));
    t.after(() => db.close());
    const [rights] = await db.transaction(false, tx =>
      tx.query(`SELECT
      has_schema_privilege('switchqr_migrations','USAGE') AS ledger,
      has_schema_privilege('switchqr','CREATE') AS ddl,
      has_table_privilege('switchqr.editable_codes','DELETE') AS remove,
      has_table_privilege('switchqr.editable_codes','TRUNCATE') AS truncate`),
    );
    assert.deepEqual(rights, { ledger: false, ddl: false, remove: false, truncate: false });
    assert.equal(existsSync('apps/api/dist/hosted/db/demo.js'), false);
  });

  test('AC-8 PostgreSQL rejects broken or divergent migration histories', async t => {
    const db = clone();
    const admin = postgresDatabase(url(db));
    t.after(() => admin.close());
    const cwd = temporaryDirectory(t);
    const dir = join(cwd, 'supabase/migrations');
    cpSync('supabase/migrations', dir, { recursive: true });
    await migrationFailures(
      dir,
      status => migrate(db, cwd, status),
      statement => admin.transaction(true, tx => tx.query(statement)),
      'switchqr_migrations.',
    );
  });
});
