import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cliArgs, runtimePreflight, workerArgs } from './runtime.mjs';

test('Windows workers prefer MXC and preserve stage permissions and model', () => {
  for (const mode of ['workspace-write', 'read-only']) {
    const args = workerArgs(mode, 'review-model', '.switchqr/response.json', 'win32');
    assert.deepEqual(args.slice(0, 3), ['--enable', 'prefer_mxc', 'exec']);
    assert.equal(args[args.indexOf('--sandbox') + 1], mode);
    assert.equal(args[args.indexOf('--model') + 1], 'review-model');
    assert.equal(args[args.indexOf('-c') + 1], 'approvals_reviewer="auto_review"');
    assert.ok(!args.some(arg => /danger|ignore-rules|ignore-user-config/.test(arg)));
  }
  assert.deepEqual(cliArgs(['exec'], 'linux'), ['exec']);
});

test('preflight checks real startup with managed workspace permissions', () => {
  let calls = 0;
  runtimePreflight((program, args, options) => {
    calls++;
    assert.equal(program, 'codex.exe');
    assert.deepEqual(args, ['--enable', 'prefer_mxc', 'sandbox', '--include-managed-config',
      '--permission-profile', ':workspace', '--', 'cmd.exe', '/d', '/c', 'echo', 'SWITCHQR_RUNTIME_OK']);
    assert.equal(options.timeout, 30000);
    return { status: 0, stdout: 'SWITCHQR_RUNTIME_OK\r\n' };
  }, 'win32');
  assert.equal(calls, 1);
});

test('only a transient startup probe is retried, once', () => {
  let calls = 0;
  runtimePreflight(() => ++calls === 1
    ? { status: 1, stderr: 'app runtime provisioning service is unavailable' }
    : { status: 0, stdout: 'SWITCHQR_RUNTIME_OK' }, 'win32');
  assert.equal(calls, 2);
  calls = 0;
  assert.throws(() => runtimePreflight(() => {
    calls++;
    return { status: 1, stderr: 'app runtime provisioning service is unavailable' };
  }, 'win32'), /startup failed before the stage/);
  assert.equal(calls, 2);
});

test('policy failures and missing markers stop without retry or unsafe fallback', () => {
  for (const result of [{ status: 1, stderr: 'managed policy disallows backend' },
    { status: 0, stdout: '' }, { status: null, error: new Error('spawn ENOENT') }]) {
    let calls = 0;
    assert.throws(() => runtimePreflight(() => { calls++; return result; }, 'win32'), /startup failed/);
    assert.equal(calls, 1);
  }
  runtimePreflight(() => assert.fail('Windows probe on Linux'), 'linux');
});

test('a policy failure after a transient error still blocks the worker', () => {
  const results = [
    { status: 1, stderr: 'app runtime provisioning service is unavailable' },
    { status: 1, stdout: 'SWITCHQR_RUNTIME_OK', stderr: 'managed policy disallows backend' },
  ];
  assert.throws(() => runtimePreflight(() => results.shift(), 'win32'), /startup failed/);
  assert.deepEqual(results, []);
});
