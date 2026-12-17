import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import test from 'node:test';
import ts from 'typescript';

const { npm_execpath: pnpm } = process.env;

function runPnpm(args, env = process.env) {
  assert.ok(pnpm, 'Run this suite with pnpm test:export');
  return execFileSync(process.execPath, [pnpm, ...args], {
    encoding: 'utf8',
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
        const resolved = ts.resolveModuleName(specifier, resolve(file), options, ts.sys).resolvedModule;
        assert.ok(!resolved || !isInApi(resolved.resolvedFileName),
          `${file} imports API code via ${specifier}`);
      }
    }
  }
});

test('AC-3 a workspace build consumes the shared health contract without exporting a private setting', () => {
  const sentinel = `foundation-private-${randomUUID()}`;
  runPnpm(['build'], {
    ...process.env,
    NEXT_TELEMETRY_DISABLED: '1',
    DATABASE_URL: sentinel,
  });
  const requireFromWeb = createRequire(resolve('apps/web/package.json'));
  const { healthPath } = requireFromWeb('@switchqr/shared');
  const html = readFileSync('apps/web/out/index.html', 'utf8');
  assert.match(html, /Service health/);
  assert.ok(html.includes(`href="${healthPath}"`));
  for (const file of filesIn('apps/web/out')) {
    assert.ok(!readFileSync(file).includes(sentinel), `Private setting in ${file}`);
  }
});
