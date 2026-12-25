import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { describe, test } from 'node:test';
import { DemoStore } from '../../apps/api/dist/demo/db/demo.js';
import { openSQLite } from '../../apps/api/dist/demo/db/infrastructure/sqlite.js';
import { WorkspaceService } from '../../apps/api/dist/demo/demo/application/workspace.service.js';
import { demoIdentities } from '../../apps/api/dist/demo/demo/domain/identities.js';
import { SqliteDemoFixtures } from '../../apps/api/dist/demo/demo/infrastructure/sample-fixtures.js';
import { DemoSessionStore } from '../../apps/api/dist/demo/demo/infrastructure/session-store.js';

function workspace(now = () => Date.parse('2026-12-20T12:00:00.000Z')) {
  const database = openSQLite(':memory:');
  const storage = new DemoStore(database, { publicOrigin: 'http://localhost:3000', now });
  const fixtures = new SqliteDemoFixtures(database, now);
  return {
    database,
    storage,
    fixtures,
    service: new WorkspaceService(storage, fixtures),
  };
}

async function freePort() {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise((resolve, reject) =>
    server.close(error => (error ? reject(error) : resolve())),
  );
  return port;
}

async function startWorkspaceServer(
  directory,
  origin,
  entry = 'apps/api/dist/demo/main.demo.js',
  environment = {},
) {
  const child = spawn(process.execPath, [entry], {
    env: {
      ...process.env,
      APP_MODE: entry.includes('hosted') ? 'hosted' : 'demo',
      PORT: new URL(origin).port,
      PUBLIC_ORIGIN: origin,
      PUBLIC_DIR: directory,
      DEMO_DATABASE_FILE: join(directory, 'workspace.sqlite'),
      ...environment,
    },
    stdio: 'ignore',
  });
  const stop = async () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const exited = once(child, 'exit');
    child.kill();
    await exited;
  };
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) break;
    const response = await fetch(origin + '/health').catch(() => undefined);
    if (response?.ok) {
      await response.body?.cancel();
      return stop;
    }
    await response?.body?.cancel();
    await delay(50);
  }
  await stop();
  assert.fail(`Demo server did not start (exit ${child.exitCode ?? child.signalCode})`);
}

describe('Demo workspace', () => {
  test('AC-2 AC-3 AC-4 HTTP boundaries protect profiles and return route errors', async t => {
    const directory = await mkdtemp(join(tmpdir(), 'switchqr-http-'));
    let stop;
    t.after(async () => {
      await stop?.();
      await rm(directory, { recursive: true, force: true });
    });
    await Promise.all(
      ['index.html', '404.html'].map(file => writeFile(join(directory, file), file)),
    );
    const origin = `http://127.0.0.1:${await freePort()}`;
    stop = await startWorkspaceServer(directory, origin);
    const request = (path, method = 'GET', body, cookie, requestOrigin = origin) =>
      fetch(origin + path, {
        method,
        headers: {
          Origin: requestOrigin,
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(cookie ? { Cookie: cookie } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: 'manual',
      });

    const marker = await request('/api/demo/session');
    assert.equal(marker.status, 204);
    assert.equal(marker.headers.get('cache-control'), 'no-store');
    assert.equal((await request('/api/workspace')).status, 401);
    assert.equal(
      (
        await fetch(origin + '/api/demo/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ workspace: 'personal' }),
        })
      ).status,
      403,
    );
    assert.equal((await request('/api/demo/session', 'POST', { workspace: 'other' })).status, 400);
    assert.equal(
      (await request('/api/demo/session', 'POST', { workspace: 'personal', extra: true })).status,
      400,
    );
    assert.equal((await request('/api/demo/session', 'POST', [])).status, 400);
    assert.equal((await request('/api/demo/session', 'POST', null)).status, 400);
    const anonymousLeave = await request('/api/demo/session', 'DELETE');
    assert.equal(anonymousLeave.status, 204);
    assert.match(anonymousLeave.headers.get('set-cookie'), /switchqr_demo_session=;/);
    assert.equal(
      (
        await request(
          '/api/demo/session',
          'POST',
          { workspace: 'personal' },
          undefined,
          'https://example.org',
        )
      ).status,
      403,
    );
    const entry = await request('/api/demo/session', 'POST', { workspace: 'personal' });
    assert.equal(entry.status, 200);
    assert.equal(entry.headers.get('cache-control'), 'no-store');
    const setCookie = entry.headers.get('set-cookie');
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Strict/i);
    assert.match(setCookie, /Path=\//i);
    assert.match(setCookie, /Max-Age=28800/i);
    assert.doesNotMatch(setCookie, /Secure/i);
    const cookie = setCookie.split(';')[0];
    assert.equal((await request('/api/demo/session', 'GET', undefined, cookie)).status, 204);
    const personalProfile = (await entry.json()).profile;
    assert.equal(
      (await request('/api/workspace', 'GET', undefined, 'switchqr_demo_session=invalid')).status,
      401,
    );
    assert.equal(
      (await request('/api/workspace', 'GET', undefined, 'switchqr_demo_session=%ZZ')).status,
      401,
    );
    assert.equal(
      (
        await request(
          '/api/workspace/profile',
          'PATCH',
          {
            profileId: personalProfile.id,
            displayName: 'Foreign',
          },
          cookie,
          'https://example.org',
        )
      ).status,
      403,
    );
    assert.equal(
      (await request('/api/demo/session', 'DELETE', undefined, cookie, 'https://example.org'))
        .status,
      403,
    );
    const initial = await request('/api/workspace', 'GET', undefined, cookie);
    assert.equal(initial.headers.get('cache-control'), 'no-store');
    assert.equal((await initial.json()).profile.displayName, personalProfile.displayName);
    const saved = await request(
      '/api/workspace/profile',
      'PATCH',
      { profileId: personalProfile.id, displayName: 'Owner' },
      cookie,
    );
    assert.equal(saved.status, 200);
    const invalid = await request(
      '/api/workspace/profile',
      'PATCH',
      { profileId: personalProfile.id, displayName: '' },
      cookie,
    );
    assert.equal(invalid.status, 400);
    assert.equal(
      (await (await request('/api/workspace', 'GET', undefined, cookie)).json()).profile
        .displayName,
      'Owner',
    );
    const sample = await request('/api/demo/session', 'POST', { workspace: 'sample' }, cookie);
    const sampleCookie = sample.headers.get('set-cookie').split(';')[0];
    assert.equal((await request('/api/workspace', 'GET', undefined, cookie)).status, 401);
    const sampleProfile = (
      await (await request('/api/workspace', 'GET', undefined, sampleCookie)).json()
    ).profile;
    assert.notEqual(sampleProfile.displayName, 'Owner');
    const stale = await request(
      '/api/workspace/profile',
      'PATCH',
      { profileId: personalProfile.id, displayName: 'Stale' },
      sampleCookie,
    );
    assert.equal(stale.status, 409);
    assert.equal((await stale.json()).code, 'CONFLICT');
    assert.equal(
      (await (await request('/api/workspace', 'GET', undefined, sampleCookie)).json()).profile
        .displayName,
      sampleProfile.displayName,
    );
    const leave = await request('/api/demo/session', 'DELETE', undefined, sampleCookie);
    assert.equal(leave.status, 204);
    assert.match(leave.headers.get('set-cookie'), /switchqr_demo_session=;/);
    assert.equal((await request('/api/workspace', 'GET', undefined, sampleCookie)).status, 401);
    assert.deepEqual(await (await request('/health')).json(), { status: 'ok' });
    const api = await request('/api/unknown');
    assert.equal(api.status, 404);
    assert.equal((await api.json()).code, 'NOT_FOUND');
    const page = await request('/unknown-page');
    assert.equal(page.status, 404);
    assert.equal(await page.text(), '404.html');
    const redirect = await request('/r/unknown');
    assert.equal(redirect.status, 404);
    assert.equal(redirect.headers.get('cache-control'), 'no-store');
  });

  test('AC-5 hosted delivery hides demo pages through canonical paths', async t => {
    const directory = await mkdtemp(join(tmpdir(), 'switchqr-hosted-'));
    let stop;
    t.after(async () => {
      await stop?.();
      await rm(directory, { recursive: true, force: true });
    });
    await mkdir(join(directory, 'demo'), { recursive: true });
    await mkdir(join(directory, 'workspace'), { recursive: true });
    await mkdir(join(directory, 'login'), { recursive: true });
    await mkdir(join(directory, 'signup'), { recursive: true });
    await Promise.all(
      [
        'index.html',
        '404.html',
        'demo/index.html',
        'workspace/index.html',
        'login/index.html',
        'signup/index.html',
      ].map(file => writeFile(join(directory, file), file)),
    );
    const origin = `http://127.0.0.1:${await freePort()}`;
    stop = await startWorkspaceServer(directory, origin, 'apps/api/dist/hosted/main.hosted.js', {
      PUBLIC_ORIGIN: 'https://example.test',
      SUPABASE_URL: 'https://example.supabase.co',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/switchqr',
      SUPABASE_STORAGE_BUCKET: 'logos',
    });
    assert.equal((await fetch(origin + '/')).status, 200);
    for (const path of [
      '/demo',
      '/demo/',
      '//demo/',
      '//demo/index.html',
      '///demo/index.html',
      '/%64emo/index.html',
      '/demo//',
      '/demo/index.html',
      '//demo/index.html',
      '/demo//index.html',
      '/workspace',
      '//workspace/',
      '//workspace/index.html',
      '///workspace/index.html',
      '/%77orkspace/index.html',
      '/workspace/index.html',
      '//workspace/index.html',
      '/login',
      '/login/',
      '/login/index.html',
      '//login/index.html',
      '/%6cogin/index.html',
      '/signup',
      '/signup/',
      '/signup/index.html',
      '//signup/index.html',
      '/signup//',
      '/signup//index.html',
    ]) {
      const response = await fetch(origin + path, { redirect: 'manual' });
      assert.equal(response.status, 404, path);
      await response.body?.cancel();
    }
    assert.equal((await fetch(origin + '/api/demo/session')).status, 404);
  });

  test('AC-1 AC-2 saved profiles and sample history survive reopening SQLite', async t => {
    const directory = await mkdtemp(join(tmpdir(), 'switchqr-workspace-'));
    t.after(() => rm(directory, { recursive: true, force: true }));
    const file = join(directory, 'workspace.sqlite');
    const open = () => {
      const database = openSQLite(file);
      const storage = new DemoStore(database, { publicOrigin: 'http://localhost:3000' });
      return { database, service: new WorkspaceService(storage, new SqliteDemoFixtures(database)) };
    };
    const first = open();
    let personal;
    let sample;
    let codes;
    try {
      personal = await first.service.enter('personal');
      await first.service.updateProfile(personal.profile.id, personal.profile.id, 'Saved Owner');
      sample = await first.service.enter('sample');
      codes = (await first.service.read(sample.profile.id, 'sample')).codes;
    } finally {
      await first.database.close();
    }
    const second = open();
    try {
      const restored = await second.service.enter('personal');
      assert.equal(restored.profile.id, personal.profile.id);
      assert.equal(restored.profile.displayName, 'Saved Owner');
      assert.deepEqual((await second.service.read(restored.profile.id, 'personal')).codes, []);
      const restoredSample = await second.service.enter('sample');
      assert.equal(restoredSample.profile.id, sample.profile.id);
      assert.deepEqual(
        (await second.service.read(restoredSample.profile.id, 'sample')).codes,
        codes,
      );
    } finally {
      await second.database.close();
    }
  });

  test('AC-1 AC-2 separate workspaces stay isolated and fixtures do not duplicate', async t => {
    const { database, service } = workspace();
    t.after(() => database.close());

    const personal = await service.enter('personal');
    const empty = await service.read(personal.profile.id, 'personal');
    assert.equal(empty.plan, 'free');
    assert.equal(empty.usage, 0);
    assert.deepEqual(empty.codes, []);

    await service.updateProfile(personal.profile.id, personal.profile.id, '  Anita  ');

    const sample = await service.enter('sample');
    const first = await service.read(sample.profile.id, 'sample');
    assert.equal(first.codes.length, 3);
    assert.ok(first.codes.some(code => code.paused));
    assert.ok(first.codes.every(code => code.lifetimeScans > 0));

    await service.enter('sample');
    const second = await service.read(sample.profile.id, 'sample');
    assert.deepEqual(
      second.codes.map(code => [code.id, code.lifetimeScans]),
      first.codes.map(code => [code.id, code.lifetimeScans]),
    );

    const kept = await service.read(personal.profile.id, 'personal');
    assert.equal(kept.profile.displayName, 'Anita');
    assert.deepEqual(kept.codes, []);
    assert.notEqual(kept.profile.id, sample.profile.id);
  });

  test('AC-3 a stale form cannot overwrite the other workspace profile', async t => {
    const { database, service } = workspace();
    t.after(() => database.close());
    const personal = await service.enter('personal');
    const sample = await service.enter('sample');

    await assert.rejects(
      service.updateProfile(sample.profile.id, personal.profile.id, 'Stale save'),
      { name: 'WorkspaceConflictError' },
    );
    assert.equal(
      (await service.read(sample.profile.id, 'sample')).profile.displayName,
      'Sample workspace',
    );
    assert.equal(
      (await service.read(personal.profile.id, 'personal')).profile.displayName,
      'Personal workspace',
    );

    await service.updateProfile(personal.profile.id, personal.profile.id, 'Anita');
    assert.equal(
      (await service.read(personal.profile.id, 'personal')).profile.displayName,
      'Anita',
    );
    assert.equal(
      (await service.read(sample.profile.id, 'sample')).profile.displayName,
      'Sample workspace',
    );
  });

  test('AC-3 profile names are trimmed, normalized and validated', async t => {
    const { database, service } = workspace();
    t.after(() => database.close());
    const { profile } = await service.enter('personal');

    const saved = await service.updateProfile(profile.id, profile.id, ' Cafe\u0301Own\u0065r ');
    assert.equal(saved.displayName, 'CaféOwner');
    assert.equal((await service.read(profile.id, 'personal')).profile.displayName, 'CaféOwner');

    for (const bad of ['', '   ', 'line\nbreak', 'x'.repeat(81)]) {
      await assert.rejects(service.updateProfile(profile.id, profile.id, bad), {
        code: 'INVALID_INPUT',
      });
    }
    assert.equal((await service.read(profile.id, 'personal')).profile.displayName, 'CaféOwner');
    const boundary = '😀'.repeat(80);
    assert.equal(
      (await service.updateProfile(profile.id, profile.id, boundary)).displayName,
      boundary,
    );
    await assert.rejects(service.updateProfile(profile.id, profile.id, boundary + '😀'), {
      code: 'INVALID_INPUT',
    });
    assert.equal((await service.read(profile.id, 'personal')).profile.displayName, boundary);
  });

  test('AC-3 session tokens expire, rotate and revoke', () => {
    let now = 0;
    const sessions = new DemoSessionStore(() => now, 1000);
    const first = sessions.create('account', 'personal');
    assert.deepEqual(sessions.read(first), { accountId: 'account', workspace: 'personal' });

    now = 999;
    assert.ok(sessions.read(first));
    now = 1000;
    assert.equal(sessions.read(first), undefined);

    const second = sessions.create('account', 'sample');
    sessions.revoke(second);
    assert.equal(sessions.read(second), undefined);
    assert.equal(sessions.read(undefined), undefined);

    const bounded = new DemoSessionStore(() => 0, 1000, 2);
    const firstBounded = bounded.create('one', 'personal');
    const secondBounded = bounded.create('two', 'personal');
    const thirdBounded = bounded.create('three', 'personal');
    assert.equal(bounded.read(firstBounded), undefined);
    assert.ok(bounded.read(secondBounded));
    assert.ok(bounded.read(thirdBounded));

    const rotating = new DemoSessionStore(() => 0, 1000, 2);
    const visitor = rotating.create('visitor', 'personal');
    const rotatingVisitor = rotating.create('switcher', 'personal');
    const rotated = rotating.rotate(rotatingVisitor, 'switcher', 'sample');
    assert.equal(rotating.read(rotatingVisitor), undefined);
    assert.deepEqual(rotating.read(visitor), { accountId: 'visitor', workspace: 'personal' });
    assert.deepEqual(rotating.read(rotated), { accountId: 'switcher', workspace: 'sample' });
  });

  test('AC-3 expired sessions do not evict a live session at capacity', () => {
    let now = 0;
    const sessions = new DemoSessionStore(() => now, 1000, 2);
    const expired = sessions.create('first', 'personal');
    now = 500;
    const live = sessions.create('second', 'sample');
    now = 1000;
    const latest = sessions.create('third', 'personal');
    assert.equal(sessions.read(expired), undefined);
    assert.deepEqual(sessions.read(live), { accountId: 'second', workspace: 'sample' });
    assert.deepEqual(sessions.read(latest), { accountId: 'third', workspace: 'personal' });
  });

  test('AC-2 the sample subject is stable across entries', async t => {
    const { database, service } = workspace();
    t.after(() => database.close());
    const first = await service.enter('sample');
    const second = await service.enter('sample');
    assert.equal(first.profile.id, second.profile.id);
    assert.equal(first.profile.email, demoIdentities.sample.email);
  });
});
