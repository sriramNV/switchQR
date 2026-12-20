import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { cpSync, existsSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { openHosted, postgresDatabase } from '../../apps/api/dist/hosted/db/hosted.js';
import { Store } from '../../apps/api/dist/hosted/db/infrastructure/store.js';
import { contract, migrationFailures, temporaryDirectory } from './contract.mjs';
import { active, draft, identity, origin } from './fixtures.mjs';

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

function migrationCommand(db, cwd = process.cwd()) {
  return [
    process.execPath,
    [resolve('apps/api/dist/hosted/db/migrate.hosted.js')],
    {
      cwd,
      encoding: 'utf8',
      timeout: 15000,
      env: { ...process.env, DATABASE_URL: url(db) },
    },
  ];
}

function migrate(db, cwd, status = 0) {
  const result = spawnSync(...migrationCommand(db, cwd));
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
    sql('CREATE DATABASE baseline; CREATE DATABASE parallel;');
    const databases = ['baseline', 'parallel'];
    await Promise.all(databases.map(name => promisify(execFile)(...migrationCommand(name))));
    for (const name of databases) migrate(name);
    sql(`CREATE ROLE app LOGIN PASSWORD '${password}' IN ROLE switchqr_runtime;
         CREATE ROLE simulator LOGIN PASSWORD '${password}' IN ROLE switchqr_runtime;
         \\connect baseline
         GRANT UPDATE ON switchqr.subscriptions TO simulator;`);
  });
  after(() => {
    if (container) docker(['rm', '-f', container]);
  });

  function clone() {
    const name = 'test_' + randomUUID().replaceAll('-', '');
    sql('CREATE DATABASE ' + name + ' TEMPLATE baseline');
    return name;
  }

  // Only the shared contract fixture substitutes a synthetic entitlement clock.
  function simulatedDatabase(url) {
    const db = postgresDatabase(url);
    return {
      transaction: (write, work) =>
        db.transaction(write, session => work({ ...session, clock: undefined })),
      close: () => db.close(),
    };
  }

  test('AC-6 hosted entitlement uses the database clock despite application clock skew', async t => {
    const name = clone();
    const realNow = Date.now;
    Date.now = () => realNow() + 86400000;
    const store = openHosted({ publicOrigin: origin }, url(name, 'app'));
    const explicit = openHosted({ publicOrigin: origin, now: Date.now }, url(name, 'app'));
    const admin = postgresDatabase(url(name));
    t.after(async () => {
      await store.close();
      await explicit.close();
      await admin.close();
      Date.now = realNow;
    });
    const { id } = await store.openAccount(identity());
    const code = await store.createCode(id, draft());
    await admin.transaction(true, tx =>
      tx.query(
        "UPDATE subscriptions SET plan='pro',status='active',paid_through=clock_timestamp()+interval '1 hour' WHERE account_id=?",
        id,
      ),
    );
    assert.equal((await store.getOwned(id, code.id)).plan, 'pro');
    assert.equal((await explicit.getOwned(id, code.id)).plan, 'pro');
    await explicit.saveCode(id, code.id, 1, { command: 'pause' });
  });
  contract(() => {
    const name = clone();
    const login = url(name, 'app');
    return {
      postgres: true,
      admin: () => postgresDatabase(url(name)),
      database: () => simulatedDatabase(url(name, 'simulator')),
      open: options => new Store(simulatedDatabase(login), options),
    };
  });

  test('AC-8 an independent baseline preserves issued links through upgrade and rerun', async t => {
    const cwd = temporaryDirectory(t);
    cpSync('supabase/migrations', join(cwd, 'supabase/migrations'), {
      recursive: true,
      filter: path => basename(path) === 'migrations' || /^000[01]_.*\.sql$/.test(basename(path)),
    });
    sql('CREATE DATABASE rehearsal');
    migrate('rehearsal', cwd);
    const login = url('rehearsal', 'app');
    const store = openHosted({ publicOrigin: origin }, login);
    t.after(() => store.close());
    const { id } = await store.openAccount(identity());
    const code = await store.createCode(id, draft());
    migrate('rehearsal');
    migrate('rehearsal');
    assert.deepEqual(await store.resolve(code.slug), active(code));
    const db = postgresDatabase(login);
    t.after(() => db.close());
    const [rights] = await db.transaction(false, tx =>
      tx.query("SELECT has_table_privilege('subscriptions','UPDATE') AS update"),
    );
    assert.equal(rights.update, false);
  });

  test('AC-8 an incompatible runtime role blocks setup without committing the ledger', async t => {
    sql('CREATE DATABASE incompatible');
    sql('ALTER ROLE switchqr_runtime CREATEDB');
    try {
      migrate('incompatible', process.cwd(), 1);
    } finally {
      sql('ALTER ROLE switchqr_runtime NOCREATEDB');
    }
    const db = postgresDatabase(url('incompatible'));
    t.after(() => db.close());
    const [row] = await db.transaction(false, tx =>
      tx.query("SELECT to_regnamespace('switchqr_migrations') AS ledger"),
    );
    assert.equal(row.ledger, null);
    migrate('incompatible');
  });

  test('AC-6 AC-8 runtime can initialize Free but cannot grant or extend Pro', async t => {
    const name = clone();
    const login = url(name, 'app');
    const store = openHosted({ publicOrigin: origin }, login);
    const db = postgresDatabase(login);
    const admin = postgresDatabase(url(name));
    t.after(() => Promise.all([store.close(), db.close(), admin.close()]));
    const { id } = await store.openAccount(identity());
    assert.equal((await store.listOwned(id)).plan, 'free');
    const denied = statement =>
      assert.rejects(
        db.transaction(true, tx => tx.query(statement, id)),
        error => error.cause?.code === '42501',
      );
    await denied(
      "UPDATE subscriptions SET plan='pro',paid_through=now()+interval '1 day' WHERE account_id=?",
    );
    await denied(
      "INSERT INTO subscriptions(account_id,plan,paid_through) VALUES (?,'pro',now()) ON CONFLICT DO NOTHING",
    );
    await admin.transaction(true, tx =>
      tx.query(
        "UPDATE subscriptions SET plan='pro',paid_through=now()+interval '1 day' WHERE account_id=?",
        id,
      ),
    );
    await denied(
      "UPDATE subscriptions SET paid_through=paid_through+interval '1 day' WHERE account_id=?",
    );
    await denied("UPDATE subscriptions SET provider_ref='test' WHERE account_id=?");
    await denied("UPDATE subscriptions SET status='active' WHERE account_id=?");
    await assert.rejects(
      db.transaction(true, tx => tx.query(tx.expireSubscription, id)),
      error => error.cause?.code === 'P0001',
    );
    assert.equal((await store.listOwned(id)).plan, 'pro');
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
