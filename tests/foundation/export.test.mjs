import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { on, once } from 'node:events';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempDisposableSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';
import test, { before, describe } from 'node:test';
import ts from 'typescript';

const { npm_execpath: pnpm } = process.env;

function runPnpm(args, env = process.env, cwd = process.cwd()) {
  assert.ok(pnpm, 'Run this suite with pnpm test:export');
  return execFileSync(process.execPath, [pnpm, ...args], {
    encoding: 'utf8',
    cwd,
    env,
    timeout: 180_000,
  });
}

function* filesIn(directory, excluded = new Set()) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (excluded.has(entry.name)) continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) yield* filesIn(path, excluded);
    if (entry.isFile()) yield path;
  }
}

function isInApi(path) {
  const fromApi = relative(resolve('apps/api'), path);
  return fromApi !== '..' && !fromApi.startsWith(`..${sep}`) && !isAbsolute(fromApi);
}

test('AC-3 the web and shared packages have no dependency path into the API', () => {
  for (const [directory, name] of [
    ['apps/web', '@switchqr/web'],
    ['packages/shared', '@switchqr/shared'],
  ]) {
    const list = runPnpm(['--filter', name, 'list', '--depth', 'Infinity', '--json']);
    assert.equal(JSON.parse(list)[0]?.name, name);
    assert.doesNotMatch(list, /"@switchqr\/api"/);

    const configPath = resolve(directory, 'tsconfig.json');
    const config = ts.readConfigFile(configPath, ts.sys.readFile);
    assert.equal(config.error, undefined);
    const { options } = ts.parseJsonConfigFileContent(config.config, ts.sys, resolve(directory));
    for (const file of filesIn(directory, new Set(['node_modules', '.next', 'dist', 'out']))) {
      if (!/\.[cm]?[jt]sx?$/.test(file) || file.endsWith('.d.ts')) continue;
      const { importedFiles } = ts.preProcessFile(readFileSync(file, 'utf8'), true, true);
      for (const { fileName: specifier } of importedFiles) {
        const resolved = ts.resolveModuleName(
          specifier,
          resolve(file),
          options,
          ts.sys,
        ).resolvedModule;
        assert.ok(
          !resolved || !isInApi(resolved.resolvedFileName),
          `${file} imports API code via ${specifier}`,
        );
      }
    }
  }
});

describe('Workspace build', () => {
  const sentinel = `foundation-private-${randomUUID()}`;
  before(() => {
    runPnpm(['build'], {
      ...process.env,
      NEXT_TELEMETRY_DISABLED: '1',
      DATABASE_URL: sentinel,
    });
  });
  test('AC-3 the build consumes the shared health contract without exporting a private setting', () => {
    const requireFromWeb = createRequire(resolve('apps/web/package.json'));
    const { healthPath } = requireFromWeb('@switchqr/shared');
    const html = readFileSync('apps/web/out/index.html', 'utf8');
    assert.match(html, /Service health/);
    assert.ok(html.includes(`href="${healthPath}"`));
    for (const file of filesIn('apps/web/out')) {
      assert.ok(!readFileSync(file).includes(sentinel), `Private setting in ${file}`);
    }
  });

  test('Tooling AC-2 development binds to loopback and the packaged entry points bind on all interfaces', () => {
    const probe = `data:text/javascript,${encodeURIComponent(`
      import { Server } from 'node:net';
      Server.prototype.listen = function (port, host) {
        console.log(JSON.stringify({ port, host }));
        process.exit(0);
      };
    `)}`;
    for (const [entry, host, env] of [
      ['scripts/dev.mjs', '127.0.0.1', demoEnvironment()],
      [
        'apps/api/dist/demo/main.demo.js',
        '0.0.0.0',
        demoEnvironment({ PUBLIC_DIR: 'apps/web/out' }),
      ],
      [
        'apps/api/dist/hosted/main.hosted.js',
        '0.0.0.0',
        {
          APP_MODE: 'hosted',
          PUBLIC_DIR: 'apps/web/out',
          PUBLIC_ORIGIN: 'https://qr.example.test',
          SUPABASE_URL: 'https://storage.example.test',
          SUPABASE_STORAGE_BUCKET: 'logos',
          DATABASE_URL: 'postgresql://db.example.test/switchqr',
        },
      ],
    ]) {
      const output = execFileSync(process.execPath, ['--import', probe, entry], {
        env,
        encoding: 'utf8',
        timeout: 10_000,
      });
      assert.deepEqual(JSON.parse(output), { port: 3000, host }, entry);
    }
  });

  test('Tooling AC-2 the development launcher fails cleanly when the export is missing', () => {
    const result = spawnSync(process.execPath, ['scripts/dev.mjs'], {
      env: demoEnvironment({ PUBLIC_DIR: resolve(`missing-export-${randomUUID()}`) }),
      encoding: 'utf8',
      timeout: 10_000,
    });
    if (result.error) throw result.error;
    assert.equal(result.status, 1);
    assert.equal(result.stderr.trim(), 'Application startup failed.');
    assert.equal(result.stdout, '');
  });

  test('Tooling AC-2 the development launcher serves the default export and Nest routes on one origin', async t => {
    const reservation = createServer().listen(0, '127.0.0.1');
    await once(reservation, 'listening');
    const { port } = reservation.address();
    await new Promise((resolve, reject) => {
      reservation.close(error => (error ? reject(error) : resolve()));
    });

    const origin = `http://127.0.0.1:${port}`;
    const child = spawn(process.execPath, ['scripts/dev.mjs'], {
      env: demoEnvironment({ PORT: String(port), PUBLIC_ORIGIN: origin }),
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    await once(child, 'spawn');
    const closed = once(child, 'close');
    t.after(async () => {
      child.kill();
      await closed;
    });

    const output = createInterface({ input: child.stdout });
    const expected = JSON.stringify({ event: 'server_ready', port });
    let ready = false;
    for await (const [line] of on(output, 'line', {
      close: ['close'],
      signal: AbortSignal.timeout(10_000),
    })) {
      if (line === expected) {
        ready = true;
        break;
      }
    }
    assert.ok(ready, 'The development launcher exited before listening');

    const request = (path, options) =>
      fetch(new URL(path, origin), { signal: AbortSignal.timeout(5000), ...options });
    const home = await request('/');
    assert.equal(home.status, 200);
    assert.match(await home.text(), /href="\/health"[^>]*>Service health<\/a>/);
    const health = await request('/health');
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: 'ok' });

    const page = await request('/404.html', { headers: { Range: 'bytes=0-20' } });
    assert.equal(page.status, 404);
    assert.match(await page.text(), /href="\/"[^>]*>Go to the homepage<\/a>/);
    const api = await request('/api/missing');
    assert.equal(api.status, 404);
    assert.equal((await api.json()).code, 'NOT_FOUND');
    const redirect = await request('/r/missing', { method: 'HEAD' });
    assert.equal(redirect.status, 404);
    assert.equal(redirect.headers.get('cache-control'), 'no-store');
    assert.equal(await redirect.text(), '');
  });
});

function demoEnvironment(overrides = {}) {
  return {
    APP_MODE: 'demo',
    BILLING_ENABLED: 'false',
    DEMO_DATABASE_FILE: ':memory:',
    ...overrides,
  };
}

function installCleanWorkspace(t) {
  // Keep fixtures on the checkout drive so pnpm finds the same offline store.
  const fixtureRoot = resolve('.switchqr');
  mkdirSync(fixtureRoot, { recursive: true });
  const workspace = mkdtempDisposableSync(join(fixtureRoot, 'switchqr-build-'));
  t.after(() =>
    rmSync(workspace.path, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }),
  );
  const generated = new Set(['node_modules', '.next', 'out', 'dist', 'next-env.d.ts']);
  for (const entry of [
    'package.json',
    'pnpm-lock.yaml',
    'pnpm-workspace.yaml',
    'tsconfig.base.json',
    'apps',
    'packages',
    'scripts',
  ]) {
    cpSync(entry, join(workspace.path, entry), {
      recursive: true,
      filter(source) {
        const name = basename(source);
        return !generated.has(name) && !name.startsWith('.env') && !name.endsWith('.tsbuildinfo');
      },
    });
  }
  const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1' };
  const lockfile = join(workspace.path, 'pnpm-lock.yaml');
  const originalLockfile = readFileSync(lockfile);
  runPnpm(['install', '--frozen-lockfile', '--offline'], env, workspace.path);
  assert.deepEqual(readFileSync(lockfile), originalLockfile);
  return { directory: workspace.path, env };
}

function buildInCleanWorkspace(t, command, outputs) {
  const { directory, env } = installCleanWorkspace(t);
  const paths = outputs.map(output => join(directory, output));
  for (const path of paths) assert.ok(!existsSync(path), `Unexpected build output ${path}`);
  runPnpm(['run', command], env, directory);
  for (const path of paths) assert.ok(existsSync(path), `${command} did not create ${path}`);
  return paths;
}

test('Tooling AC-1 and AC-2 a frozen install can type check the workspace before a build', t => {
  const { directory, env } = installCleanWorkspace(t);
  const declarations = join(directory, 'packages/shared/dist/index.d.ts');
  const routes = join(directory, 'apps/web/.next/types/routes.d.ts');
  assert.equal(existsSync(declarations), false);
  assert.equal(existsSync(routes), false);

  runPnpm(['run', 'typecheck'], env, directory);

  assert.ok(existsSync(declarations), 'Type checks need fresh shared declarations');
  assert.ok(existsSync(routes), 'Type checks need fresh Next.js route types');

  writeFileSync(
    join(directory, 'apps/web/app/tooling-typecheck-probe.ts'),
    "export const count: number = 'one';\n",
    { flag: 'wx' },
  );
  assert.throws(
    () => runPnpm(['run', 'typecheck'], env, directory),
    error => {
      assert.ok(Number.isInteger(error.status) && error.status !== 0);
      assert.match(error.stdout, /tooling-typecheck-probe\.ts.*\bTS2322\b/);
      return true;
    },
  );
});

test('Tooling AC-3 build:web produces a fresh web export', t => {
  const [home] = buildInCleanWorkspace(t, 'build:web', ['apps/web/out/index.html']);
  assert.match(readFileSync(home, 'utf8'), /Create your QR code/);
});

test('Tooling AC-3 build:api produces fresh demo and hosted entry points', t => {
  const entries = buildInCleanWorkspace(t, 'build:api', [
    'apps/api/dist/demo/main.demo.js',
    'apps/api/dist/hosted/main.hosted.js',
  ]);
  for (const entry of entries) execFileSync(process.execPath, ['--check', entry]);
});
