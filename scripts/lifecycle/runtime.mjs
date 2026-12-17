import { spawnSync } from 'node:child_process';

export const cliProgram = (platform = process.platform) => platform === 'win32' ? 'codex.exe' : 'codex';

// Prefer the supported Windows container backend without changing saved settings.
// Codex still enforces managed requirements and the stage's permission boundary.
export function cliArgs(args, platform = process.platform) {
  return [...(platform === 'win32' ? ['--enable', 'prefer_mxc'] : []), ...args];
}

export function workerArgs(mode, model, output, platform = process.platform) {
  return cliArgs(['exec', '--ephemeral', '--sandbox', mode,
    '-c', 'approvals_reviewer="auto_review"', '--model', model, '--output-schema',
    'scripts/lifecycle/result.schema.json', '-o', output, '-'], platform);
}

// Exercise a real restricted command before spending usage on a worker.
// Retry only this harmless probe, never a stage that may have edited files.
export function runtimePreflight(execute = spawnSync, platform = process.platform) {
  if (platform !== 'win32') return;
  const marker = 'SWITCHQR_RUNTIME_OK';
  const args = cliArgs(['sandbox', '--include-managed-config', '--permission-profile',
    ':workspace', '--', 'cmd.exe', '/d', '/c', 'echo', marker], platform);
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = execute(cliProgram(platform), args, {
      encoding: 'utf8', timeout: 30000, windowsHide: true,
    });
    if (!result.error && result.status === 0 && result.stdout?.trim() === marker) {
      console.log('Restricted Windows worker startup checked.');
      return;
    }
    const detail = String(result.stderr ?? '') + String(result.error?.message ?? '');
    const transient = /provisioning service is unavailable|setup refresh had errors|ETIMEDOUT/i.test(detail);
    if (attempt === 0 && transient) continue;
    throw new Error('Windows worker startup failed before the stage. The restricted sandbox probe did not complete. ' +
      'Run codex --enable prefer_mxc sandbox --include-managed-config --permission-profile :workspace -- cmd.exe /d /c echo SWITCHQR_RUNTIME_OK, ' +
      'restore the runtime if needed, then resume. No stage was retried or permission boundary removed.');
  }
}
