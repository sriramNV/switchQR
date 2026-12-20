import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { ESLint } from 'eslint';
import * as prettier from 'prettier';
import ts from 'typescript';
import { readDemoConfig } from '../apps/api/src/config/demo.ts';
import { readHostedConfig } from '../apps/api/src/config/hosted.ts';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('Tooling AC-1 workspace guides match the runtime pins and strict TypeScript settings', () => {
  const root = JSON.parse(read('package.json'));
  const guide = read('AGENTS.md');
  assert.equal(read('.node-version').trim(), root.engines.node);
  assert.ok(guide.includes(`Node.js \`${root.engines.node}\``));
  assert.ok(guide.includes(`pnpm \`${root.packageManager.split('@')[1]}\``));

  for (const directory of ['apps/api', 'apps/web', 'packages/shared']) {
    const manifest = JSON.parse(read(`${directory}/package.json`));
    const workspaceGuide = read(`${directory}/AGENTS.md`);
    const filter = directory === 'packages/shared' ? manifest.name : `'${manifest.name}...'`;
    assert.ok(workspaceGuide.includes(`pnpm --filter ${filter} run build`), directory);
    assert.ok(manifest.scripts.build);
    const { options, errors } = ts.getParsedCommandLineOfConfigFile(
      resolve(directory, 'tsconfig.json'),
      {},
      {
        ...ts.sys,
        onUnRecoverableConfigFileDiagnostic: diagnostic => assert.fail(diagnostic.messageText),
      },
    );
    assert.deepEqual(errors, [], directory);
    assert.equal(options.strict, true, directory);
    assert.equal(options.noUncheckedIndexedAccess, true, directory);
  }
});

test('Tooling AC-2 lint accepts strict TypeScript and rejects explicit any', async () => {
  const linter = new ESLint();
  const options = { filePath: 'apps/web/app/tooling-probe.tsx' };
  const [valid] = await linter.lintText('export const value: number = 1;\n', options);
  assert.deepEqual(valid.messages, []);

  const [invalid] = await linter.lintText('export const value: any = 1;\n', options);
  assert.ok(
    invalid.messages.some(
      message => message.ruleId === '@typescript-eslint/no-explicit-any' && message.severity === 2,
    ),
  );
  assert.equal(await linter.isPathIgnored('apps/web/.next/types/tooling-probe.ts'), true);
  assert.equal(await linter.isPathIgnored('apps/api/dist/demo/tooling-probe.js'), true);
});

test('Tooling AC-2 formatting flags source differences and skips the lockfile', async () => {
  const filepath = 'apps/web/app/tooling-probe.tsx';
  const config = await prettier.resolveConfig(filepath);
  const options = { ...config, filepath };
  const source = 'export const label="SwitchQR"';
  assert.equal(await prettier.check(source, options), false);
  assert.equal(await prettier.format(source, options), "export const label = 'SwitchQR';\n");
  assert.equal(
    (await prettier.getFileInfo('pnpm-lock.yaml', { ignorePath: '.prettierignore' })).ignored,
    true,
  );
  assert.equal(
    (await prettier.getFileInfo(filepath, { ignorePath: '.prettierignore' })).ignored,
    false,
  );
});

test('Tooling AC-3 CI checks pushes and pull requests with the pinned toolchain', () => {
  const workflow = read('.github/workflows/lifecycle.yml');
  assert.match(workflow, /^on:\s*\[(?:push,\s*pull_request|pull_request,\s*push)\]\s*$/m);
  assert.match(workflow, /^\s+runs-on:\s*ubuntu-24\.04\s*$/m);
  assert.match(workflow, /^\s+node-version-file:\s*\.node-version\s*$/m);
  const commands = workflow
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => /^(corepack|pnpm) /.test(line));
  assert.deepEqual(commands, [
    'corepack enable',
    'pnpm install --frozen-lockfile',
    'pnpm exec playwright install --with-deps chromium',
    'pnpm run lint',
    'pnpm run format:check',
    'pnpm run typecheck',
    'pnpm run test',
    'pnpm run build',
    'pnpm run test:export',
    'pnpm run test:packaged',
  ]);
});

test('AC-4 demo defaults need no external configuration', () => {
  assert.deepEqual(readDemoConfig({}), {
    mode: 'demo',
    port: 3000,
    publicOrigin: 'http://localhost:3000',
  });
  assert.deepEqual(readDemoConfig({ PORT: '4000', PUBLIC_ORIGIN: 'http://example.test:4000/' }), {
    mode: 'demo',
    port: 4000,
    publicOrigin: 'http://example.test:4000',
  });
});

test('AC-4 demo errors name the setting without including its value', () => {
  for (const PORT of ['', '0', '65536', ' 443', '2e3', 'private-port-marker']) {
    assert.throws(() => readDemoConfig({ PORT }), { message: 'Invalid configuration: PORT' });
  }
  for (const PUBLIC_ORIGIN of [
    'example.test',
    'https://name:secret@example.test',
    'https://example.test/private',
    'https://example.test/?',
    'https://example.test/#',
    'ftp://example.test',
  ]) {
    assert.throws(() => readDemoConfig({ PUBLIC_ORIGIN }), {
      message: 'Invalid configuration: PUBLIC_ORIGIN',
    });
  }
});

test('AC-4 demo accepts the port bounds and normalizes an IPv6 origin', () => {
  for (const port of [1, 65535]) {
    assert.deepEqual(
      readDemoConfig({
        PORT: String(port),
        APP_MODE: 'demo',
        BILLING_ENABLED: 'false',
        PUBLIC_ORIGIN: 'http://[::1]:80/',
      }),
      { mode: 'demo', port, publicOrigin: 'http://[::1]' },
    );
  }
  assert.throws(() => readDemoConfig({ APP_MODE: 'hosted' }), {
    message: 'Invalid configuration: APP_MODE',
  });
});

test('hosted startup requires its own settings and keeps billing disabled', () => {
  const hosted = {
    APP_MODE: 'hosted',
    PUBLIC_ORIGIN: 'https://qr.example.test',
    SUPABASE_URL: 'https://database.example.test',
    DATABASE_URL: 'postgresql://database.example.test/switchqr',
    SUPABASE_STORAGE_BUCKET: 'logos',
  };
  assert.deepEqual(readHostedConfig(hosted), {
    mode: 'hosted',
    port: 3000,
    publicOrigin: hosted.PUBLIC_ORIGIN,
  });
  const invalid = {
    APP_MODE: 'demo',
    PUBLIC_ORIGIN: 'http://qr.example.test',
    SUPABASE_URL: undefined,
    DATABASE_URL: 'file:///private-database',
    SUPABASE_STORAGE_BUCKET: '',
    BILLING_ENABLED: 'true',
  };
  for (const [setting, value] of Object.entries(invalid)) {
    assert.throws(() => readHostedConfig({ ...hosted, [setting]: value }), {
      message: `Invalid configuration: ${setting}`,
    });
  }
});

test('hosted configuration requires HTTPS for Supabase and accepts PostgreSQL URLs', () => {
  const settings = {
    PUBLIC_ORIGIN: 'https://qr.example.test',
    SUPABASE_URL: 'https://supabase.example.test',
    SUPABASE_STORAGE_BUCKET: 'logos',
    BILLING_ENABLED: 'false',
  };
  for (const protocol of ['postgres', 'postgresql']) {
    assert.equal(
      readHostedConfig({
        ...settings,
        DATABASE_URL: `${protocol}://database.example.test/switchqr`,
      }).publicOrigin,
      settings.PUBLIC_ORIGIN,
    );
  }
  assert.throws(
    () =>
      readHostedConfig({
        ...settings,
        SUPABASE_URL: 'http://supabase.example.test',
      }),
    { message: 'Invalid configuration: SUPABASE_URL' },
  );
});
