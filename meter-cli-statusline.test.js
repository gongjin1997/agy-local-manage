'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Readable } = require('stream');
const agy = require('./meter-cli-agy');
const {
  WAITING_LINE,
  compactTokens,
  sessionStatus,
  formatStatusLine,
  resolveSessionId,
  bindSession,
  runStatusline
} = require('./meter-cli-statusline');
const { parseCompanionArgs } = require('./meter-cli-companion');

function tempRoot(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-statusline-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const agCliDir = path.join(root, 'cli');
  const stateDir = path.join(root, 'state');
  fs.mkdirSync(path.join(agCliDir, 'brain'), { recursive: true });
  fs.mkdirSync(stateDir, { recursive: true });
  return { root, agCliDir, stateDir };
}

/** A session started in `cwd`: agy writes the working directory into its first lines. */
function writeSession(agCliDir, id, { cwd, model = 'Gemini 3.1 Pro', input = 40000, cache = 120000, output = 2000, mtimeMs = Date.now() } = {}) {
  const file = path.join(agCliDir, 'brain', id, '.system_generated', 'logs', 'transcript.jsonl');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const at = new Date(mtimeMs - 5000).toISOString();
  fs.writeFileSync(file, [
    { created_at: at, type: 'USER_INPUT', step_index: 0, content: `<USER_REQUEST>hi</USER_REQUEST>\nCommand Working Directory: ${cwd}` },
    { created_at: at, step_index: 1, type: 'PLANNER_RESPONSE', chatModel: { modelDisplayName: model, usage: { inputTokens: input, cacheReadTokens: cache, outputTokens: output }, timeToFirstToken: '1s', streamingDuration: '20s' } }
  ].map(line => JSON.stringify(line)).join('\n') + '\n');
  const when = new Date(mtimeMs);
  fs.utimesSync(file, when, when);
  return file;
}

test('agy helpers: context windows like agy reads them, account ids, and the data folder', () => {
  assert.equal(agy.parseContextWindow('200K'), 200000);
  assert.equal(agy.parseContextWindow('1M'), 1048576);
  assert.equal(agy.parseContextWindow('1.5m'), 1572864);
  assert.equal(agy.parseContextWindow('300000'), 300000);
  assert.equal(agy.parseContextWindow('lots'), null);
  assert.equal(agy.parseContextWindow(''), null);

  assert.equal(agy.normalizeEmail(' User@Example.COM '), 'user@example.com');
  assert.equal(agy.normalizeEmail('nobody'), '');
  assert.match(agy.buildAccountScopeKey('user@example.com'), /^acct_[0-9a-f]{16}$/);
  assert.equal(agy.buildAccountScopeKey('User@Example.com'), agy.buildAccountScopeKey('user@example.com'));

  assert.equal(agy.resolveAgyCliDir({ agCliDir: '/tmp/x/../y' }), path.resolve('/tmp/y'));
  assert.equal(agy.resolveAgyCliDir({ homeDir: '/home/someone' }).endsWith(path.join('.gemini', 'antigravity-cli')), true);
  assert.match(agy.PROJECT_VERSION, /^\d+\.\d+\.\d+/);
});

test('process bindings: written per pid, read back, removed, and ignored for missing ids', (t) => {
  const { stateDir } = tempRoot(t);
  agy.recordProcessSessionBinding({ pid: 4242, sessionId: 'sess-1', cwd: '/work/a', stateDir });
  assert.equal(agy.getProcessSessionBinding(4242, { stateDir }).sessionId, 'sess-1');
  agy.recordProcessSessionBinding({ pid: 0, sessionId: 'sess-2', stateDir });
  agy.recordProcessSessionBinding({ pid: 4343, sessionId: '', stateDir });
  assert.equal(agy.getProcessSessionBinding(4343, { stateDir }), null);
  agy.removeProcessSessionBinding(4242, { stateDir });
  assert.equal(agy.getProcessSessionBinding(4242, { stateDir }), null);
  assert.equal(agy.isPidAlive(process.pid), true);
  assert.equal(agy.isPidAlive(2147483640), false);
  assert.equal(agy.isPidAlive('nope'), false);
});

test('status line: context against the model budget or agy window, shortened to the terminal width', (t) => {
  const { agCliDir, stateDir, root } = tempRoot(t);
  const work = path.join(root, 'work');
  fs.mkdirSync(work);
  writeSession(agCliDir, 'sess-a', { cwd: work });

  // agy's own window first.
  fs.writeFileSync(path.join(agCliDir, 'settings.json'), JSON.stringify({ contextWindow: '1M' }));
  const fromAgy = sessionStatus({ agCliDir, sessionId: 'sess-a', stateDir });
  assert.equal(fromAgy.usedTokens, 162000);
  assert.equal(fromAgy.limitTokens, 1048576);
  assert.equal(fromAgy.limitSource, 'agy');
  assert.equal(fromAgy.percent, 15.4);
  const wide = formatStatusLine(fromAgy, { columns: 200 });
  assert.match(wide, /^◔ 上下文 15\.4% \(162K\/1M\(设置\)\) · 100 tok\/s · 缓存命中 75% · 累计 162K tok · 1 轮 1 步$/);

  // A budget saved in the console wins over agy's window.
  fs.writeFileSync(path.join(stateDir, 'cli-console-usage.json'), JSON.stringify({ contextBudgets: { 'Gemini 3.1 Pro': 200000 } }));
  const budgeted = sessionStatus({ agCliDir, sessionId: 'sess-a', stateDir });
  assert.equal(budgeted.limitSource, 'model');
  assert.equal(budgeted.percent, 81);
  const narrow = formatStatusLine(budgeted, { columns: 30 });
  assert.equal(narrow, '◔ 上下文 81% (162K/200K(模型预算))');
  assert.ok(formatStatusLine(budgeted, { columns: 60 }).length <= 60);

  assert.equal(sessionStatus({ agCliDir, sessionId: '../escape', stateDir }), null);
  assert.equal(formatStatusLine(null), WAITING_LINE);
  assert.deepEqual([compactTokens(57900), compactTokens(1200000), compactTokens(128000), compactTokens(-1)], ['57.9K', '1.2M', '128K', '0']);
});

test('a terminal finds its own session: a pid binding, else the only new session in its folder', (t) => {
  const { agCliDir, stateDir, root } = tempRoot(t);
  const workA = path.join(root, 'a');
  const workB = path.join(root, 'b');
  fs.mkdirSync(workA);
  fs.mkdirSync(workB);
  const startTime = Date.now() - 1000;
  writeSession(agCliDir, 'old-a', { cwd: workA, mtimeMs: startTime - 60000 });
  writeSession(agCliDir, 'new-a', { cwd: workA, mtimeMs: Date.now() });
  writeSession(agCliDir, 'new-b', { cwd: workB, mtimeMs: Date.now() });

  assert.equal(resolveSessionId({ stateDir, agCliDir, pids: [111], cwd: workA, startTime }), 'new-a');
  // Two new sessions in one folder: not certain, so nothing is borrowed.
  writeSession(agCliDir, 'new-a2', { cwd: workA, mtimeMs: Date.now() });
  assert.equal(resolveSessionId({ stateDir, agCliDir, pids: [111], cwd: workA, startTime }), null);
  // A binding settles it.
  bindSession({ sessionId: 'new-a2', pids: [111, 222, -1], cwd: workA, stateDir });
  assert.equal(resolveSessionId({ stateDir, agCliDir, pids: [999, 222], cwd: workA, startTime }), 'new-a2');
  assert.equal(resolveSessionId({ stateDir, agCliDir, pids: [333] }), null);
});

test('the status line command binds the session agy names on stdin and prints its line', async (t) => {
  const { agCliDir, stateDir, root } = tempRoot(t);
  const work = path.join(root, 'work');
  fs.mkdirSync(work);
  writeSession(agCliDir, 'sess-stdin', { cwd: work });
  fs.writeFileSync(path.join(agCliDir, 'settings.json'), JSON.stringify({ contextWindow: '200K' }));
  // Bindings of processes that have exited are dropped, so the test binds two that are alive.
  const agyPid = process.ppid;
  const companionPid = process.pid;
  const stdin = Readable.from([JSON.stringify({ session_id: 'sess-stdin', cwd: work })]);
  const line = await runStatusline({ args: ['--cli-dir', agCliDir, '--state-dir', stateDir], env: { AG_METER_COMPANION_PID: String(companionPid) }, stdin, ppid: agyPid });
  assert.match(line, /^◔ 上下文 81% \(162K\/200K\(设置\)\)/);
  assert.equal(agy.getProcessSessionBinding(agyPid, { stateDir }).sessionId, 'sess-stdin');
  assert.equal(agy.getProcessSessionBinding(companionPid, { stateDir }).sessionId, 'sess-stdin');
  assert.equal(fs.statSync(path.join(stateDir, '.cli-process-sessions.json')).mode & 0o777, 0o600);

  // Later calls without stdin find the session through the binding.
  const again = await runStatusline({ args: ['--cli-dir', agCliDir, '--state-dir', stateDir], env: {}, stdin: null, ppid: agyPid });
  assert.equal(again, line);
  const unknown = await runStatusline({ args: ['--cli-dir', agCliDir, '--state-dir', stateDir], env: {}, stdin: null, ppid: 2147483640 });
  assert.equal(unknown, WAITING_LINE);
});

test('companion arguments: everything after --run goes to agy unchanged', () => {
  const opts = parseCompanionArgs(['--cwd', '/work/a', '--interval', '1500', '--state-dir', '/s', '--run', '/usr/bin/agy', '--resume', 'x', '--interval', '5']);
  assert.equal(opts.cwd, '/work/a');
  assert.equal(opts.interval, 1500);
  assert.equal(opts.stateDir, '/s');
  assert.equal(opts.runTarget, '/usr/bin/agy');
  assert.deepEqual(opts.runArgs, ['--resume', 'x', '--interval', '5']);
  assert.equal(parseCompanionArgs(['--interval', '50']).interval, 1000, 'intervals below 200 ms are ignored');
  assert.equal(parseCompanionArgs([]).runTarget, null);
});
