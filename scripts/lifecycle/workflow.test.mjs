import { test } from 'node:test';
import assert from 'node:assert/strict';
import childProcess, { execFileSync } from 'node:child_process';
import fs, { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { catalog, plan, queue, read, tail } from './policy.mjs';
import { main } from '../../workflow.mjs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const write = (path, data) => writeFileSync(path, data + '\n');
const index = 'docs/scope/index.md';
const area = 'docs/scope/features.md';
function fixture(t) {
  const home = process.cwd();
  const folder = mkdtempSync(join(tmpdir(), 'switchqr-flow-'));
  const vars = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    /^(GIT_(DIR|INDEX_FILE|WORK_TREE|COMMON_DIR|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES)|SWITCHQR_(AUTHOR|REVIEWER|STAGE))$/.test(key)));
  for (const key of Object.keys(vars)) delete process.env[key];
  process.chdir(folder);
  t.after(() => {
    process.chdir(home);
    Object.assign(process.env, vars);
    if (resolve(folder).startsWith(resolve(tmpdir(), 'switchqr-flow-'))) rmSync(folder, { recursive: true, force: true });
  });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Workflow Test');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'core.autocrlf', 'false');
  git('config', 'core.hooksPath', '.no-hooks');
  mkdirSync('docs/scope', { recursive: true });
  for (const path of ['AGENTS.md', 'CLAUDE.md', 'workflow-guide.md', 'docs/lifecycle.md', 'docs/SwitchQR-build-brief.md']) write(path, '# Test fixture');
  write('.gitignore', '.switchqr/');
  write(index, '| 1 | First | Foundation | planned |\n| 2 | Tooling | Foundation | planned |\n| 3 | Extra | If time allows | planned |');
  write(area, ['architect', 'audit', 'develop'].map((s, i) =>
    '### ' + (i + 1) + '. ' + ['First', 'Tooling', 'Extra'][i] + ' · planned\n- [ ] Run `/' + s + '`').join('\n'));
  git('add', '.');
  git('commit', '-qm', 'docs: fixture');
  const calls = [];
  const services = {
    skillPath() {},
    gates() { calls.push('gates'); return ['checks passed']; },
    agent(state, stage, model) {
      calls.push(stage);
      const id = state.item.id;
      if (stage === 'scope') {
        write(index, read(index) + '| 4 | Fourth | First release | planned |');
        write(area, read(area) + '### 4. Fourth · planned\n- [ ] Run `/develop`');
      }
      if (stage === 'architect') {
        mkdirSync('docs/specs', { recursive: true });
        write('docs/specs/0001-first.md', 'AC1');
      }
      if (stage === 'develop' || stage === 'debug') write('app.js', 'export default ' + (id ?? 0) + ' + ' + state.repairs);
      if (stage === 'review') assert.notEqual(model, state.author);
      if (stage === 'document') write('CHANGELOG.md', state.item.name);
      if (stage === 'sync' && id) {
        for (const path of [index, area]) {
          write(path, read(path).trimEnd().split('\n').map(line =>
            line.includes(state.item.name) ? line.replace('planned', 'done') : line).join('\n'));
        }
      }
      return { status: 'pass', summary: 'OK', evidence: ['fixture result'] };
    },
  };
  return { calls, services, run: (...args) => main(args, services) };
}

test('queue respects in progress, skips optional work, and uses skill entry commands', t => {
  fixture(t);
  const rows = catalog();
  assert.deepEqual(plan(queue(rows)), ['architect', 'develop', ...tail]);
  rows[1].status = 'in-progress';
  assert.deepEqual(plan(queue(rows)), ['audit', 'develop', ...tail]);
  assert.equal(queue(rows.slice(2)), undefined);
  write(area, read(area).replace('First · planned', 'First · done'));
  assert.throws(catalog, /mismatch/);
});

test('a full run completes two milestones, checks evidence and stops before optional work', t => {
  const { run, calls } = fixture(t);
  run('run');
  assert.deepEqual(calls, ['architect', 'develop', ...tail, 'audit', 'develop', ...tail]);
  assert.equal(git('rev-list', '--count', 'HEAD'), '3');
  assert.equal(git('status', '--porcelain'), '');
  assert.equal(existsSync('.switchqr/run.json'), false);
  run('check');
  write('app.js', 'unreviewed');
  assert.throws(() => run('check'), /No completed review/);
  write('app.js', 'export default 2 + 0');
  run('check');
  const receipt = JSON.parse(read('docs/workflow/1.json'));
  receipt.history = receipt.history.filter(h => h.stage !== 'review');
  write('docs/workflow/1.json', JSON.stringify(receipt));
  assert.throws(() => run('check'), /Incomplete GA evidence/);
});

test('a decision persists across sessions without repeating successful stages', t => {
  const { calls, run, services } = fixture(t);
  const normal = services.agent;
  services.agent = (s, stage, model) => stage === 'develop' && !s.answers.length
    ? { status: 'decision', summary: 'Change product promise?', evidence: [] }
    : normal(s, stage, model);
  assert.throws(() => run('next'), /Change product promise/);
  assert.throws(() => run('resume'), /Change product promise/);
  run('resume', '--answer', 'Keep the existing promise');
  assert.deepEqual(calls, ['architect', 'develop', ...tail]);
});

test('review findings return to debug and rerun every proof before closure', t => {
  const { calls, run, services } = fixture(t);
  const normal = services.agent;
  services.agent = (s, stage, model) => {
    const result = normal(s, stage, model);
    if (stage === 'review' && s.repairs === 0) result.status = 'fix';
    return result;
  };
  run('next');
  assert.deepEqual(calls, ['architect', 'develop', 'verify', 'test', 'gates', 'review', 'debug', ...tail]);
});

test('persistent gate failures stop after two repairs and never commit', t => {
  const { run, services, calls } = fixture(t);
  services.gates = () => { throw new Error('test failed'); };
  assert.throws(() => run('next'), /test failed/);
  assert.equal(calls.filter(s => s === 'debug').length, 2);
  assert.equal(git('rev-list', '--count', 'HEAD'), '1');
  write('other.txt', 'new work');
  assert.throws(() => run('resume'), /changed outside/);
});

test('unrelated edits and simultaneous runs are preserved', t => {
  const { run } = fixture(t);
  write('other.txt', 'private draft');
  assert.throws(() => run('next'), /existing edits/);
  write('.switchqr/lock', String(process.pid));
  assert.throws(() => run('next'), /EEXIST/);
  assert.equal(git('status', '--porcelain'), '?? other.txt');
});

test('new feature and standalone bug use their own entry points', t => {
  const { run, calls } = fixture(t);
  run('add', 'Fourth');
  assert.deepEqual(calls.splice(0), ['scope', 'develop', ...tail]);
  run('fix', 'Regression');
  assert.deepEqual(calls, ['debug', ...tail]);
});

test('an edit by a reviewer stops the run', t => {
  const { run, services } = fixture(t);
  const normal = services.agent;
  services.agent = (...args) => {
    if (args[1] === 'review') write('app.js', 'forbidden edit');
    return normal(...args);
  };
  assert.throws(() => run('next'), /review changed/);
  assert.throws(() => run('resume'), /changed outside/);
  assert.equal(git('rev-list', '--count', 'HEAD'), '1');
});

test('a nested worker or ambiguous command cannot start the queue', t => {
  const { run } = fixture(t);
  assert.throws(() => run('run', '1'), /Use next/);
  process.env.SWITCHQR_STAGE = 'verify';
  try { assert.throws(() => run('run'), /second coordinator/); }
  finally { delete process.env.SWITCHQR_STAGE; }
});

test('a blocked batch resumes at the interrupted stage and completes remaining work', t => {
  const { run, services, calls } = fixture(t);
  const normal = services.agent;
  services.agent = (state, stage, model) => {
    if (stage === 'verify' && !state.issue && state.item.id === 1)
      return { status: 'blocked', summary: 'Temporary outage', evidence: [] };
    return normal(state, stage, model);
  };
  assert.throws(() => run('run'), /Temporary outage/);
  run('resume');
  assert.deepEqual(calls, ['architect', 'develop', ...tail, 'audit', 'develop', ...tail]);
  run('check');
});

test('runtime preflight failure preserves the checkpoint and starts no worker', t => {
  const { run, services, calls } = fixture(t);
  services.preflight = () => { throw new Error('Runtime unavailable'); };
  assert.throws(() => run('next'), /Runtime unavailable/);
  const saved = JSON.parse(read('.switchqr/run.json'));
  assert.deepEqual(saved.steps, ['architect', 'develop', ...tail]);
  assert.deepEqual(saved.history, []);
  assert.equal(saved.issue.summary, 'Runtime unavailable');
  assert.deepEqual(calls, []);
  assert.throws(() => run('resume'), /Runtime unavailable/);
  assert.equal(JSON.parse(read('.switchqr/run.json')).snapshot, saved.snapshot);
  assert.equal(git('rev-list', '--count', 'HEAD'), '1');
});

for (const legacy of [false, true]) {
  test(`a batch resumes after preflight fails${legacy ? ' with an older checkpoint' : ''}`, t => {
    const { run, services, calls } = fixture(t);
    services.preflight = () => { throw new Error('Runtime unavailable'); };
    assert.throws(() => run('run'), /Runtime unavailable/);
    assert.deepEqual(calls, []);

    const saved = JSON.parse(read('.switchqr/run.json'));
    assert.equal(saved.limit, catalog().length + 1);
    if (legacy) {
      delete saved.limit;
      write('.switchqr/run.json', JSON.stringify(saved));
    }

    delete services.preflight;
    run('resume');
    assert.deepEqual(calls, ['architect', 'develop', ...tail, 'audit', 'develop', ...tail]);
    assert.equal(existsSync('.switchqr/run.json'), false);
    run('check');
  });
}

for (const status of ['planned', 'done']) {
  test(`the required checks enforce the export suite with tooling ${status}`, (t) => {
    const tasks = status === 'planned' ? ['test', 'build', 'test:export'] :
      ['lint', 'format:check', 'typecheck', 'test', 'build', 'test:export', 'test:packaged'];
    const files = {
      [index]: `| 2 | Tooling | Foundation | ${status} |`,
      [area]: `### 2. Tooling · ${status}`,
      'package.json': JSON.stringify({ scripts: Object.fromEntries(tasks.map(task => [task, 'fixture'])) }),
    };
    const calls = [];
    let exportStatus = 0;
    t.mock.method(fs, 'existsSync', path => Object.hasOwn(files, path));
    t.mock.method(fs, 'readdirSync', () => ['index.md', 'features.md']);
    t.mock.method(fs, 'readFileSync', path => {
      assert.ok(Object.hasOwn(files, path), `Unexpected read of ${path}`);
      return files[path];
    });
    t.mock.method(childProcess, 'spawnSync', (program, args) => {
      calls.push([program, args]);
      return { status: args.at(-1) === 'test:export' ? exportStatus : 0 };
    });
    t.after(() => {
      t.mock.restoreAll();
      syncBuiltinESMExports();
    });
    syncBuiltinESMExports();

    assert.deepEqual(main(['gates']), tasks.map(task => `pnpm run ${task}`));
    assert.deepEqual(calls[0], [process.execPath, [
      '--test', 'scripts/lifecycle/runtime.test.mjs', 'scripts/lifecycle/workflow.test.mjs',
    ]]);
    assert.deepEqual(calls.slice(1).map(([, args]) => args.at(-1)), tasks);

    calls.length = 0;
    exportStatus = 1;
    assert.throws(() => main(['gates']), /failed \(1\)/);
    assert.deepEqual(calls.slice(1).map(([, args]) => args.at(-1)),
      tasks.slice(0, tasks.indexOf('test:export') + 1));
  });
}
