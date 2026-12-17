import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalog, plan, prompt, queue, read, requireThat, skillPath, stages, tail } from './scripts/lifecycle/policy.mjs';
import { cliProgram, runtimePreflight, workerArgs } from './scripts/lifecycle/runtime.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const dir = '.switchqr';
const current = dir + '/run.json';
const lock = dir + '/lock';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 16e6 }).trimEnd();
const head = () => git('rev-parse', 'HEAD');
const branch = () => git('branch', '--show-current');
const split = text => text.split('\0').filter(Boolean);
const changed = () => [...new Set([...split(git('diff', '--no-renames', '--name-only', '-z', 'HEAD')),
  ...split(git('ls-files', '--others', '--exclude-standard', '-z'))])].sort();
const doc = path => /(^|\/)(AGENTS|CLAUDE|CHANGELOG|design)\.md$|^docs\/.*\.md$/.test(path);
function fingerprint(files) {
  const hash = createHash('sha256');
  for (const file of files) {
    hash.update(file + '\0');
    hash.update(existsSync(file) ? readFileSync(file) : '<deleted>');
    hash.update('\0');
  }
  return hash.digest('hex');
}
const snapshot = () => fingerprint(changed());
// Include new files in review, and make Windows and CI text checkouts comparable.
function sourceDigest() {
  const files = split(git('ls-files', '--cached', '--others', '--exclude-standard', '-z'));
  const hash = createHash('sha256');
  for (const file of files.sort()) {
    if (doc(file) || /^docs\/workflow\/[^/]+\.json$/.test(file) || !existsSync(file)) continue;
    requireThat(lstatSync(file).isFile(), 'Expected a regular project file: ' + file);
    const data = readFileSync(file);
    hash.update(file + '\0');
    hash.update(data.includes(0) ? data : data.toString('utf8').replaceAll('\r\n', '\n'));
    hash.update('\0');
  }
  return hash.digest('hex');
}
const loadState = () => existsSync(current) ? JSON.parse(read(current)) : null;
function save(state, acceptChanges = true) {
  if (acceptChanges) state.snapshot = snapshot();
  writeFileSync(current + '.tmp', JSON.stringify(state, null, 2) + '\n');
  renameSync(current + '.tmp', current);
}

function run(program, args, options = {}) {
  const result = spawnSync(program, args, { stdio: 'inherit', ...options });
  if (result.error) throw result.error;
  requireThat(result.status === 0, program + ' failed (' + (result.signal || result.status) + ')');
}
function gates(id) {
  run(process.execPath, ['--test', 'scripts/lifecycle/runtime.test.mjs', 'scripts/lifecycle/workflow.test.mjs']);
  requireThat(existsSync('package.json'), 'Application manifest missing');
  const scripts = JSON.parse(read('package.json')).scripts ?? {};
  const tasks = id === 1 ? ['test', 'build', 'test:export'] :
    ['lint', 'format:check', 'typecheck', 'test', 'build', 'test:export', 'test:packaged'];
  for (const task of tasks) {
    requireThat(scripts[task], 'Missing required root script ' + task);
    if (process.platform === 'win32') run('cmd.exe', ['/d', '/c', 'pnpm.cmd', 'run', task]);
    else run('pnpm', ['run', task]);
  }
  return tasks.map(t => 'pnpm run ' + t);
}

function agent(state, stage, model) {
  const output = dir + '/response.json';
  if (existsSync(output)) unlinkSync(output);
  const mode = stage === 'review' ? 'read-only' : 'workspace-write';
  run(cliProgram(), workerArgs(mode, model, output),
    { input: prompt(state, stage), stdio: ['pipe', 'ignore', 'inherit'],
      env: { ...process.env, SWITCHQR_STAGE: stage } });
  const result = JSON.parse(read(output));
  requireThat(['pass', 'fix', 'decision', 'blocked'].includes(result.status) &&
    typeof result.summary === 'string' && result.summary.trim() &&
    Array.isArray(result.evidence) && result.evidence.every(e => typeof e === 'string' && e.trim()) &&
    (result.status !== 'pass' || result.evidence.length), 'Invalid result or missing evidence for ' + stage);
  return result;
}

function validate(record) {
  const { history, author, reviewer } = record;
  requireThat(author && reviewer && author !== reviewer, 'An independent reviewer is required');
  const closing = history.slice(-tail.length);
  requireThat(tail.every((name, i) => closing[i]?.stage === name && closing[i].status === 'pass' &&
    closing[i].evidence.some(e => e.trim()) &&
    closing[i].model === (name === 'review' ? reviewer : name === 'gates' ? 'local' : author)),
    'Incomplete GA evidence for ' + record.item.name);
  requireThat(history.some(h => ['develop', 'debug'].includes(h.stage) && h.status === 'pass'),
    'Missing implementation evidence');
  requireThat(existsSync(record.review), 'Missing review report');
  requireThat(record.source && record.source === closing[3].source, 'Missing review fingerprint');
}
function check() {
  for (const path of ['AGENTS.md', 'CLAUDE.md', 'workflow-guide.md', 'docs/lifecycle.md', 'docs/SwitchQR-build-brief.md']) {
    requireThat(read(path).trim(), 'Missing ' + path);
  }
  const rows = catalog();
  const receipts = existsSync('docs/workflow') ? readdirSync('docs/workflow').filter(p => p.endsWith('.json')) : [];
  const digest = sourceDigest();
  let reviewed = false;
  for (const file of receipts) {
    const record = JSON.parse(read('docs/workflow/' + file));
    requireThat(file === (record.item.id ?? 'fix-' + record.base.slice(0, 12)) + '.json', 'Mismatched receipt ' + file);
    validate(record);
    if (record.source === digest) reviewed = true;
  }
  for (const row of rows.filter(r => r.status === 'done'))
    requireThat(receipts.includes(row.id + '.json'), 'Missing receipt for ' + row.name);
  requireThat(reviewed || (!receipts.length && !existsSync('package.json') && !existsSync('apps')),
    'No completed review covers the current source');
  console.log('Checked project instructions and ' + rows.length + ' scope entries.');
}
function doctor() {
  runtimePreflight();
  check();
  const skills = new Set(Object.keys(stages).map(skillPath));
  for (const path of skills) requireThat(read(path).trim(), 'Empty skill ' + path);
  console.log('Located ' + skills.size + ' engineering skills');
  const codex = process.platform === 'win32' ? 'codex.exe' : 'codex';
  run(codex, ['login', 'status']);
  const help = execFileSync(codex, ['exec', '--help'], { encoding: 'utf8' });
  for (const flag of ['--ephemeral', '--sandbox', '--output-schema', '--output-last-message', '--model'])
    requireThat(help.includes(flag), 'Codex CLI lacks ' + flag);
  requireThat(!changed().length || existsSync(current), 'Uncommitted work present');
  console.log('Local prerequisites checked. No model was started.');
}
function start(item, steps, batch, services, limit = 1) {
  const author = process.env.SWITCHQR_AUTHOR || 'gpt-6.2-sol';
  const reviewer = process.env.SWITCHQR_REVIEWER || 'gpt-6.3-astra';
  requireThat(author !== reviewer, 'Select a distinct reviewer model');
  for (const s of Object.keys(stages)) services.skillPath(s);
  requireThat(!changed().length && !git('diff', '--cached', '--name-only'), 'Preserve existing edits in a separate commit before starting.');
  const base = head();
  const slug = item.id ? item.id + '-' + item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48) : item.kind + '-' + base.slice(0, 8);
  if (!branch().startsWith('feat/')) git('switch', '-c', 'feat/' + slug);
  const state = { item, steps, batch, limit, base, branch: branch(), author, reviewer, history: [], answers: [], repairs: 0 };
  save(state);
  return state;
}

class BoundaryError extends Error {}

function perform(state, stage, services) {
  const model = stage === 'review' ? state.reviewer : stage === 'gates' ? 'local' : state.author;
  console.log('[' + state.item.name + '] ' + stage + ' (' + model + ')');
  const before = changed();
  const source = fingerprint(before.filter(p => !doc(p)));
  const priorIds = stage === 'scope' ? catalog().map(r => r.id) : [];
  let result;
  if (stage === 'gates') {
    try {
      result = { status: 'pass', summary: 'Local checks passed', evidence: services.gates(state.item.id) };
    } catch (error) {
      result = { status: 'fix', summary: error.message, evidence: ['Reproduce the failing gate and fix its root cause.'] };
    }
  } else result = services.agent(state, stage, model);
  if (head() !== state.base || branch() !== state.branch || git('diff', '--cached', '--name-only'))
    throw new BoundaryError('Git revision or index changed during ' + stage);
  const files = changed();
  if (['review', 'verify', 'gates'].includes(stage)) {
    if (snapshot() !== state.snapshot) throw new BoundaryError(stage + ' changed the working tree. Inspect before resuming.');
  } else if (['scope', 'architect', 'audit', 'document', 'sync'].includes(stage)) {
    if (source !== fingerprint(files.filter(p => !doc(p)))) throw new BoundaryError('Unexpected source change during ' + stage);
  }
  const event = { ...result, stage, model, at: new Date().toISOString() };
  state.history.push(event);
  if (stage === 'review') {
    event.source = sourceDigest();
    mkdirSync('docs/reviews', { recursive: true });
    state.review = 'docs/reviews/' + event.at.slice(0, 10) + '-' + state.branch.replaceAll('/', '-') +
      '-' + state.base.slice(0, 8) + '-' + state.repairs + '.md';
    writeFileSync(state.review, ['# ' + state.item.name, model + ' · base ' + state.base, result.summary,
      ...result.evidence].join('\n\n') + '\n');
  }
  if (result.status === 'pass') {
    if (stage === 'scope') {
      const added = catalog().filter(row => !priorIds.includes(row.id));
      requireThat(added.length === 1, 'Expected one new scope entry');
      state.item = added[0];
      state.steps = plan(state.item);
    } else {
      if (stage === 'architect') requireThat(files.some(p => p.startsWith('docs/specs/')), 'Missing design artifact');
      if (stage === 'develop') requireThat(files.some(p => !doc(p)), 'No implementation found');
      if (stage === 'document') requireThat(files.includes('CHANGELOG.md'), 'No changelog entry');
      if (stage === 'sync' && state.item.id)
        requireThat(catalog().some(r => r.id === state.item.id && r.status === 'done'), 'Scope closure missing');
      state.steps.shift();
    }
    delete state.issue;
  } else {
    state.issue = result;
    if (result.status === 'fix' && state.repairs < 2 && ['verify', 'test', 'gates', 'review'].includes(stage)) {
      state.repairs++;
      state.steps = ['debug', ...tail];
    } else {
      save(state);
      throw new Error(result.status + ' at ' + stage + '. ' + result.summary);
    }
  }
  save(state);
}

function finish(state) {
  state.source = sourceDigest();
  validate(state);
  const key = state.item.id ?? ('fix-' + state.base.slice(0, 12));
  const receipt = 'docs/workflow/' + key + '.json';
  mkdirSync('docs/workflow', { recursive: true });
  const { item, base, branch, author, reviewer, history, review, source } = state;
  writeFileSync(receipt, JSON.stringify({ item, base, branch, author, reviewer, history, review, source }, null, 2) + '\n');
  save(state);
  check();
  const files = changed();
  requireThat(files.every(f => !/(^|\/)(\.env(?!\.example$)|\.ssh\/|\.codex\/|\.agents\/|.*\.(pem|key|db|sqlite))/.test(f)),
    'Unexpected local configuration or data file. Inspect the change.');
  git('--literal-pathspecs', 'add', '--', ...files);
  git('diff', '--cached', '--check');
  const message = (item.id ? 'feat: ' : 'fix: ') + item.name.split('\n')[0].slice(0, 90);
  git('--literal-pathspecs', 'commit', '-m', message, '--', ...files);
  unlinkSync(current);
  console.log('Completed ' + key + ' at ' + head().slice(0, 10));
}

function acquire() {
  mkdirSync(dir, { recursive: true });
  if (existsSync(lock)) {
    const pid = Number(read(lock));
    try { process.kill(pid, 0); }
    catch (e) { if (e.code === 'ESRCH') unlinkSync(lock); else throw e; }
  }
  writeFileSync(lock, String(process.pid), { flag: 'wx' });
}

export function main(args, services = { agent, gates, skillPath, preflight: runtimePreflight }) {
  const [command = 'status', value, answer] = args;
  let state = loadState();
  const rows = state ? [] : catalog();
  if (command === 'doctor') return doctor();
  if (command === 'check') return check();
  if (command === 'gates') return gates(catalog().find(r => r.id === 2)?.status === 'planned' ? 1 : 2);
  if (command === 'status') {
    const item = state?.item ?? queue(rows);
    console.log(item ? JSON.stringify({ item: item.name, id: item.id, remaining: state?.steps ?? plan(item),
      branch: branch(), issue: state?.issue, completed: state?.history.map(h => h.stage) }, null, 2) : 'Queue complete');
    return;
  }
  requireThat(!process.env.SWITCHQR_STAGE, 'A worker cannot launch a second coordinator');
  requireThat(['run', 'next', 'add', 'fix', 'resume'].includes(command),
    'Use status, doctor, check, gates, run, next [id], add "feature", fix "symptom", or resume [--answer "decision"].');
  requireThat(command !== 'run' || !value, 'Use next <id> for one item or run for the whole active queue.');
  acquire();
  try {
    state = loadState();
    if (state) {
      requireThat(['resume', 'run'].includes(command), 'Work already in progress. Use resume.');
      requireThat(head() === state.base && branch() === state.branch && snapshot() === state.snapshot,
        'Work changed outside the recorded run. Inspect the branch and checkpoint before resuming.');
      if (state.issue?.status === 'decision') {
        requireThat(value === '--answer' && answer?.trim(), state.issue.summary);
        state.answers.push({ question: state.issue.summary, answer });
        delete state.issue;
        save(state);
      }
    } else if (command === 'fix' || command === 'add') {
      requireThat(value?.trim(), 'Supply a description');
      state = start({ name: value, kind: command }, command === 'fix' ? ['debug', ...tail] : ['scope'], false, services);
    } else {
      requireThat(command !== 'resume', 'No checkpoint. Use run or next.');
      const selected = command === 'next' && value ? rows.find(row => row.id === Number(value)) : queue(rows);
      if (!selected && !value) return console.log('Queue complete');
      requireThat(selected && ['planned', 'in-progress'].includes(selected.status) && !/^deferred$/i.test(selected.phase), 'Unavailable scope item');
      const batch = command === 'run';
      state = start(selected, plan(selected), batch, services, batch ? rows.length + 1 : 1);
    }
    // Older checkpoints can lack a limit if preflight failed before the first stage.
    const limit = state.batch ? state.limit ?? catalog().length + 1 : 1;
    state.limit = limit;
    try { services.preflight?.(); }
    catch (error) {
      state.issue = { status: 'blocked', summary: error.message };
      save(state, false);
      throw error;
    }
    for (let i = 0; i < limit; i++) {
      while (state.steps.length) {
        const stage = state.steps[0];
        try { perform(state, stage, services); }
        catch (error) {
          if (state.issue?.status !== 'decision') {
            state.issue = { status: 'blocked', summary: error.message };
            save(state, !(error instanceof BoundaryError));
          }
          throw error;
        }
      }
      finish(state);
      if (!state.batch) return;
      const next = queue(catalog());
      if (!next) return console.log('Queue complete');
      state = start(next, plan(next), true, services, limit - i - 1);
    }
    throw new Error('Queue grew beyond the initial scope. Check the remaining work.');
  } finally { unlinkSync(lock); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.chdir(root);
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
