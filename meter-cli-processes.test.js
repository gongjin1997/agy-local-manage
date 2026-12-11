'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('node:events');
const {
  describeAgyArgs,
  splitWindowsCommandLine,
  parseEtime,
  readPresence,
  readTranscriptTail,
  attachSessions,
  classifyProcess,
  descendantsOf,
  stopProcessTree,
  agyCommandText,
  resumeCommandText,
  openTerminal,
  startBackground,
  createProcessController,
  DEFAULT_CONTINUE_PROMPT
} = require('./meter-cli-processes');

const ID = {
  a: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  b: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  c: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  d: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
};
const MIN = 60000;

function tempDir(t, prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('agy command lines are read without keeping prompt text', () => {
  const info = describeAgyArgs(['--conversation', ID.a.toUpperCase(), '-p', 'secret prompt text', '--model', 'gemini-3-pro']);
  assert.deepEqual(info, { subcommand: null, conversationId: ID.a, headless: true, model: 'gemini-3-pro' });
  assert.doesNotMatch(JSON.stringify(info), /secret/);
  assert.equal(describeAgyArgs(['remote-control', '--port', '9']).subcommand, 'remote-control');
  assert.equal(describeAgyArgs(['--model=claude-x', 'fix', 'the', 'bug']).subcommand, null);
  assert.equal(describeAgyArgs(['--model=claude-x']).model, 'claude-x');
  assert.equal(describeAgyArgs(['--conversation', 'not-a-uuid']).conversationId, null);

  assert.deepEqual(
    splitWindowsCommandLine('"C:\\Program Files\\agy\\agy.exe" --conversation 1234 -p "say \\"hi\\"" C:\\a\\\\b'),
    ['C:\\Program Files\\agy\\agy.exe', '--conversation', '1234', '-p', 'say "hi"', 'C:\\a\\\\b']
  );
  assert.equal(parseEtime('05:03'), 303000);
  assert.equal(parseEtime('1-02:03:04'), ((26 * 60 + 3) * 60 + 4) * 1000);
  assert.equal(parseEtime('soon'), null);
});

test('presence locks and transcript tails describe a session', (t) => {
  const dir = tempDir(t, 'agy-presence-');
  const presence = path.join(dir, 'presence');
  fs.mkdirSync(presence);
  fs.writeFileSync(path.join(presence, `${ID.a}.lock`), JSON.stringify({ pid: 321 }));
  fs.writeFileSync(path.join(presence, `${ID.b}.lock`), '654\n');
  fs.writeFileSync(path.join(presence, `${ID.c}.lock`), '1');
  fs.writeFileSync(path.join(presence, 'not-a-session.lock'), '9');
  const locks = readPresence(dir);
  assert.equal(locks.size, 3);
  assert.equal(locks.get(ID.a).pid, 321);
  assert.equal(locks.get(ID.b).pid, 654);
  assert.equal(locks.get(ID.c).pid, null);
  assert.equal(readPresence(path.join(dir, 'missing')).size, 0);

  const file = path.join(dir, 'transcript.jsonl');
  const at = s => new Date(Date.UTC(2027, 0, 1, 10, 0, s)).toISOString();
  const lines = [
    { type: 'USER_INPUT', created_at: at(0), content: 'do it' },
    { type: 'MODEL_RESPONSE', model: 'Claude Sonnet 4.5', created_at: at(5), usage: { input_tokens: 9 } },
    'not json',
    { type: 'ERROR', created_at: at(9), error: { message: 'RESOURCE_EXHAUSTED: quota used up' } }
  ];
  fs.writeFileSync(file, lines.map(l => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n') + '\n');
  const tail = readTranscriptTail(file);
  assert.equal(tail.exists, true);
  assert.equal(tail.model, 'Claude Sonnet 4.5');
  assert.equal(tail.lastUserAtMs, Date.parse(at(0)));
  assert.deepEqual(tail.lastError, { text: 'RESOURCE_EXHAUSTED: quota used up', atMs: Date.parse(at(9)), quota: true });

  // A later prompt from the user clears the error.
  fs.appendFileSync(file, JSON.stringify({ type: 'USER_INPUT', created_at: at(20) }) + '\n');
  assert.equal(readTranscriptTail(file).lastError, null);
  assert.equal(readTranscriptTail(path.join(dir, 'none.jsonl')).exists, false);
});

test('processes are matched to sessions by argument, record, lock and then by directory', () => {
  const now = Date.UTC(2027, 0, 1, 12);
  const sessions = [
    { sessionId: ID.a, cwd: '/w/a', runStatus: 'running', lastActiveMs: now - MIN },
    { sessionId: ID.b, cwd: '/w/b', runStatus: 'idle', lastActiveMs: now - 2 * MIN },
    { sessionId: ID.c, cwd: '/w/c', runStatus: 'idle', lastActiveMs: now - 3 * MIN, presence: true, presencePid: 303 },
    { sessionId: ID.d, cwd: '/w/d', runStatus: 'running', lastActiveMs: now - MIN, presence: true, presenceMtimeMs: now - 4 * MIN }
  ];
  const procs = [
    { pid: 101, cwd: '/w/a', info: { conversationId: ID.a }, startedAtMs: now - 60 * MIN },
    { pid: 202, ppid: 20, cwd: '/w/b', info: {}, startedAtMs: now - 60 * MIN },
    { pid: 303, cwd: '/elsewhere', info: {}, startedAtMs: now - 60 * MIN },
    { pid: 404, cwd: '/w/d', info: {}, startedAtMs: now - 5 * MIN },
    { pid: 505, cwd: '/w/d', info: { subcommand: 'remote-control' }, startedAtMs: now - 5 * MIN },
    { pid: 606, cwd: '/w/d', info: {}, parentAgyPid: 404, startedAtMs: now - MIN }
  ];
  const out = attachSessions(procs, sessions, { registry: { 20: { sessionId: ID.b } }, platform: 'linux' });
  assert.deepEqual([...out].map(([pid, m]) => [pid, m.session.sessionId, m.mapping]), [
    [101, ID.a, 'exact'],
    [202, ID.b, 'registry'],
    [303, ID.c, 'presence'],
    [404, ID.d, 'guess']
  ]);
});

test('process state: old errors of a resumed session do not count, quiet running sessions are stalled', () => {
  const now = Date.UTC(2027, 0, 1, 12);
  const opts = { nowMs: now, stalledMs: 10 * MIN };
  const quota = { text: 'RESOURCE_EXHAUSTED', atMs: now - 7 * MIN, quota: true };
  const proc = (startedMinAgo, info = {}) => ({ pid: 1, startedAtMs: now - startedMinAgo * MIN, info });

  assert.equal(classifyProcess(proc(5, { subcommand: 'mcp' }), null, opts).state, 'command');
  assert.equal(classifyProcess(proc(5), null, opts).state, 'unknown');
  assert.equal(classifyProcess(proc(30), { lastActiveMs: now - 7 * MIN, lastError: quota }, opts).state, 'quota');
  // Started after the error: the old error belongs to the previous run.
  assert.equal(classifyProcess(proc(1), { lastActiveMs: now - 7 * MIN, lastError: quota, runStatus: 'running' }, opts).state, 'waiting');
  assert.equal(classifyProcess(proc(1, { headless: true }), { lastActiveMs: now - 7 * MIN, runStatus: 'running' }, opts).state, 'working');
  assert.equal(classifyProcess(proc(20, { headless: true }), { lastActiveMs: now - 30 * MIN }, opts).state, 'stalled');
  // A prompt after the error clears it.
  assert.equal(classifyProcess(proc(30), { lastActiveMs: now - MIN, lastUserAtMs: now - 2 * MIN, lastError: quota, runStatus: 'running' }, opts).state, 'working');

  const stalled = classifyProcess(proc(60), { lastActiveMs: now - 24 * MIN, runStatus: 'running' }, opts);
  assert.deepEqual(stalled, { state: 'stalled', label: '可能卡住', detail: '已经 24 分钟没有新进展。' });
  assert.equal(classifyProcess(proc(60), { lastActiveMs: now - 9 * MIN, runStatus: 'running' }, opts).state, 'working');
  assert.equal(classifyProcess(proc(60), { lastActiveMs: now - 9 * MIN, runStatus: 'idle' }, opts).state, 'waiting');
  assert.equal(classifyProcess(proc(60), { lastActiveMs: now - 9 * MIN, lastError: { text: 'tool crashed', atMs: now - 9 * MIN, quota: false } }, opts).state, 'error');
  assert.equal(classifyProcess(proc(60), { lastActiveMs: now - 2 * MIN }, opts).state, 'working');
  assert.equal(classifyProcess(proc(60), { lastActiveMs: now - 40 * MIN }, opts).state, 'idle');
  // Without a start time the process is judged by its session alone.
  assert.equal(classifyProcess({ pid: 1, info: {} }, { lastActiveMs: now - 7 * MIN, lastError: quota }, opts).state, 'quota');
});

test('stopping a process: SIGTERM first, SIGKILL for the tree when it does not exit', async () => {
  const children = new Map([[10, [11, 12]], [11, [13]]]);
  assert.deepEqual(descendantsOf(10, children), [11, 12, 13]);

  const run = async ({ stubborn = [], force = false }) => {
    const alive = new Set([10, 11, 12, 13]);
    const sent = [];
    const kill = (pid, signal) => {
      sent.push(`${signal}:${pid}`);
      if (signal === 'SIGKILL' || (signal === 'SIGTERM' && !stubborn.includes(pid))) alive.delete(pid);
    };
    const result = await stopProcessTree(10, { platform: 'linux', children, kill, isAlive: pid => alive.has(pid), graceMs: 50, force });
    return { result, sent, alive };
  };

  const polite = await run({ stubborn: [11, 12, 13] });
  assert.equal(polite.result.ok, true);
  assert.equal(polite.result.method, 'term');
  // agy exited; the commands it left running get SIGTERM, then SIGKILL.
  assert.deepEqual(polite.sent, ['SIGTERM:10', 'SIGTERM:11', 'SIGTERM:12', 'SIGTERM:13', 'SIGKILL:11', 'SIGKILL:12', 'SIGKILL:13']);

  const stuck = await run({ stubborn: [10] });
  assert.equal(stuck.result.method, 'kill');
  assert.deepEqual(stuck.sent, ['SIGTERM:10', 'SIGKILL:10', 'SIGKILL:11', 'SIGKILL:12', 'SIGKILL:13']);
  assert.equal(stuck.alive.size, 0);

  const forced = await run({ force: true });
  assert.deepEqual(forced.sent, ['SIGKILL:10', 'SIGKILL:11', 'SIGKILL:12', 'SIGKILL:13']);

  const calls = [];
  const win = await stopProcessTree(77, { platform: 'win32', exec: async (...args) => { calls.push(args.slice(0, 2)); }, isAlive: () => false });
  assert.deepEqual(calls, [['taskkill.exe', ['/PID', '77', '/T', '/F']]]);
  assert.equal(win.ok, true);
});

test('resume commands and terminals quote paths for each platform', async (t) => {
  assert.equal(resumeCommandText(ID.a, "/home/u/it's here", 'linux'), `cd '/home/u/it'\\''s here' && agy --conversation ${ID.a}`);
  assert.equal(resumeCommandText(ID.a, "C:\\Users\\o'neil", 'win32'), `Set-Location -LiteralPath 'C:\\Users\\o''neil'; agy --conversation ${ID.a}`);
  assert.equal(resumeCommandText(ID.a, null, 'darwin'), `agy --conversation ${ID.a}`);
  assert.equal(agyCommandText('agy remote-control', '/w', 'linux'), "cd '/w' && agy remote-control");
  assert.equal(resumeCommandText('', '/w', 'linux'), '');

  const args = ['--conversation', ID.a];
  await assert.rejects(openTerminal({ platform: 'linux', exe: '/bin/agy', args, cwd: '/w', env: { PATH: '' }, dryRun: true }), { code: 'NO_TERMINAL' });
  const bin = tempDir(t, 'agy-term-');
  fs.writeFileSync(path.join(bin, 'xterm'), '');
  const linux = await openTerminal({ platform: 'linux', exe: '/bin/agy', args, cwd: '/w x', env: { PATH: bin, DISPLAY: ':0' }, dryRun: true });
  assert.equal(linux.terminal, 'xterm');
  assert.deepEqual(linux.args, ['-e', 'bash', '-lc', `cd '/w x' && '/bin/agy' '--conversation' '${ID.a}'; exec bash`]);

  const mac = await openTerminal({ platform: 'darwin', exe: '/opt/agy', args, cwd: '/Users/me/"q"', dryRun: true });
  assert.match(mac.appleScript, /^tell application "Terminal"\n {2}do script "cd '\/Users\/me\/\\"q\\"' && '\/opt\/agy'/);

  const win = await openTerminal({ platform: 'win32', exe: 'C:\\agy\\agy.cmd', args: [...args, 'a&b'], cwd: 'C:\\w&x', env: {}, stateDir: bin, dryRun: true });
  assert.match(win.script, /cd \/d "!AGY_RESUME_CWD!"/);
  assert.match(win.script, new RegExp(`call "!AGY_RESUME_EXE!" --conversation ${ID.a}\\r\\n`));
  assert.doesNotMatch(win.script, /a&b|w&x/);
  assert.match(win.commandLine, /^\/d \/s \/c "start "agy" /);
});

test('background runs write their output to a private log file', (t) => {
  const dir = tempDir(t, 'agy-bg-');
  const logFile = path.join(dir, 'logs', 'task.log');
  let spawned;
  const child = startBackground({
    platform: 'linux', exe: '/bin/agy', args: ['--conversation', ID.a, '-p', 'keep going'], cwd: dir, env: { A: '1' }, logFile,
    spawnFn: (exe, args, opts) => {
      spawned = { exe, args, detached: opts.detached, stdio: opts.stdio.length };
      return { pid: 4242, unref() {} };
    }
  });
  assert.equal(child.pid, 4242);
  assert.deepEqual(spawned, { exe: '/bin/agy', args: ['--conversation', ID.a, '-p', 'keep going'], detached: true, stdio: 3 });
  const text = fs.readFileSync(logFile, 'utf8');
  assert.match(text, new RegExp(`agy --conversation ${ID.a} -p ----`));
  assert.doesNotMatch(text, /keep going/);
  if (process.platform !== 'win32') assert.equal(fs.statSync(logFile).mode & 0o777, 0o600);
  assert.throws(() => startBackground({ platform: 'win32', exe: 'C:\\agy\\agy.cmd', args: [], cwd: dir, logFile }), { code: 'BACKGROUND_UNSUPPORTED' });
});

function makeController(t, { stubborn = [] } = {}) {
  const root = tempDir(t, 'agy-controller-');
  const stateDir = path.join(root, 'state');
  const work = path.join(root, 'work');
  for (const name of ['a', 'b', 'c']) fs.mkdirSync(path.join(work, name), { recursive: true });
  let clock = Date.UTC(2027, 0, 1, 12);
  const procs = [
    { pid: 101, ppid: 1, name: 'agy', cwd: path.join(work, 'a'), argv: ['--conversation', ID.a], startedAtMs: clock - 60 * MIN },
    { pid: 102, ppid: 1, name: 'agy', cwd: path.join(work, 'b'), argv: ['--conversation', ID.b], startedAtMs: clock - 60 * MIN },
    { pid: 103, ppid: 1, name: 'agy', cwd: work, argv: ['remote-control'], startedAtMs: clock - 600 * MIN }
  ];
  const sessions = [
    { sessionId: ID.a, title: 'Task A', cwd: path.join(work, 'a'), runStatus: 'running', lastActiveMs: clock - 30 * MIN, model: 'Gemini 3 Pro' },
    { sessionId: ID.b, title: 'Task B', cwd: path.join(work, 'b'), runStatus: 'idle', lastActiveMs: clock - 2 * MIN },
    { sessionId: ID.c, title: 'Task C', cwd: path.join(work, 'c'), runStatus: 'idle', lastActiveMs: clock - 90 * MIN },
    { sessionId: ID.d, title: 'Gone dir', cwd: path.join(root, 'missing'), runStatus: 'idle', lastActiveMs: clock - 99 * MIN }
  ];
  const launched = [];
  const children = [];
  const logs = [];
  let notified = 0;
  let nextPid = 900;
  const controller = createProcessController({
    manager: {
      stateDir,
      agCliDir: path.join(root, 'cli'),
      ownChildPids: new Set(),
      agyPaths: () => ({ launch: '/usr/bin/agy', real: '/usr/bin/agy.real' }),
      agyEnv: () => ({ PATH: '/usr/bin', NO_COLOR: '1' })
    },
    platform: 'linux',
    now: () => clock,
    log: entry => logs.push(entry),
    notify: () => { notified++; },
    getSettings: () => ({ stalledMinutes: 10, continuePrompt: '' }),
    listProcesses: () => procs.map(p => ({ ...p })),
    scanSessions: () => sessions,
    stopProcess: async (pid) => {
      if (stubborn.includes(pid)) return { pid, ok: false, error: '进程没有退出。' };
      const i = procs.findIndex(p => p.pid === pid);
      if (i >= 0) procs.splice(i, 1);
      return { pid, ok: true, method: 'term' };
    },
    launcher: {
      terminal: async (opts) => {
        launched.push({ kind: 'terminal', ...opts });
        return { ok: true };
      },
      background: (opts) => {
        launched.push({ kind: 'background', ...opts });
        fs.mkdirSync(path.dirname(opts.logFile), { recursive: true });
        fs.writeFileSync(opts.logFile, '\x1b[32mworking\x1b[0m\ndone\n');
        const child = new EventEmitter();
        child.pid = nextPid++;
        children.push(child);
        return child;
      }
    }
  });
  return { controller, procs, sessions, launched, children, logs, stateDir, work, tick: ms => { clock += ms; }, notifications: () => notified };
}

test('the controller reports processes with their session, state and resume command', async (t) => {
  const { controller } = makeController(t);
  const snap = await controller.snapshot({ fresh: true });
  assert.deepEqual(snap.processes.map(p => [p.pid, p.kind, p.state, p.session?.title || null]), [
    [101, 'session', 'stalled', 'Task A'],
    [102, 'session', 'waiting', 'Task B'],
    [103, 'command', 'command', null]
  ]);
  assert.equal(snap.processes[0].detail, '已经 30 分钟没有新进展。');
  assert.match(snap.processes[0].command, new RegExp(`agy --conversation ${ID.a}$`));
  assert.equal(snap.processes[2].command, null);
  assert.deepEqual(snap.counts, { total: 3, attention: 1, stalled: 1, waiting: 1, command: 1 });
  assert.deepEqual(snap.recent.map(s => s.title), ['Task C', 'Gone dir']);
  assert.deepEqual(snap.tickets, []);
});

test('stopping leaves resume tickets for sessions and the stopped commands for the user to rerun', async (t) => {
  const { controller, launched, children, logs, work, tick } = makeController(t);
  const out = await controller.stop({ pids: null, reason: '切换到 b@example.com' });
  assert.equal(out.ok, true);
  assert.deepEqual(out.stopped.map(s => [s.pid, s.kind]), [[101, 'session'], [102, 'session'], [103, 'command']]);
  assert.equal(out.stopped[2].command, `cd '${work}' && agy remote-control`);
  assert.deepEqual(out.tickets.map(tk => [tk.title, tk.interrupted]), [['Task A', true], ['Task B', false]]);
  assert.equal(logs.filter(l => l.action === 'stop').length, 3);

  const snap = await controller.snapshot({ fresh: true });
  assert.equal(snap.processes.length, 0);
  assert.equal(snap.tickets.length, 2);
  // Sessions waiting for a resume are not listed again under recent sessions.
  assert.deepEqual(snap.recent.map(s => s.title), ['Task C', 'Gone dir']);

  // Background resume: only interrupted sessions get the continue prompt.
  const results = await controller.resumeMany(out.tickets, 'background');
  assert.equal(results[0].ok, true);
  assert.equal(results[1].skipped, true);
  const bg = launched.find(l => l.kind === 'background');
  assert.deepEqual(bg.args, ['--conversation', ID.a, '-p', DEFAULT_CONTINUE_PROMPT]);
  assert.equal(bg.exe, '/usr/bin/agy.real');
  assert.equal(bg.env.NO_COLOR, undefined);
  const taskId = results[0].taskId;
  assert.equal(controller.taskLog(taskId).text, 'working\ndone\n');
  assert.equal(controller.taskLog(taskId).status, 'running');
  tick(1000);
  children[0].emit('exit', 0, null);
  assert.equal(controller.taskLog(taskId).status, 'done');
  assert.ok(logs.some(l => l.action === 'background_exit'));

  // Terminal resume of the session that was waiting for input.
  const after = await controller.snapshot({ fresh: true });
  assert.deepEqual(after.tickets.map(tk => tk.title), ['Task B']);
  const term = await controller.resume({ ticketId: after.tickets[0].id, mode: 'terminal' });
  assert.equal(term.ok, true);
  const opened = launched.find(l => l.kind === 'terminal');
  assert.deepEqual(opened.args, ['--conversation', ID.b]);
  assert.equal(opened.exe, '/usr/bin/agy');
  assert.equal((await controller.snapshot({ fresh: true })).tickets.length, 0);
  await assert.rejects(controller.resume({ ticketId: after.tickets[0].id, mode: 'terminal' }), { code: 'TICKET_NOT_FOUND' });
});

test('resume refuses running sessions, missing directories and bad input', async (t) => {
  const { controller } = makeController(t);
  await assert.rejects(controller.resume({ sessionId: ID.a, mode: 'terminal' }), { code: 'SESSION_RUNNING' });
  await assert.rejects(controller.resume({ sessionId: ID.d, mode: 'terminal' }), { code: 'CWD_MISSING' });
  await assert.rejects(controller.resume({ sessionId: 'nope', mode: 'terminal' }), { code: 'INVALID_SESSION_ID' });
  await assert.rejects(controller.resume({ sessionId: ID.c, mode: 'popup' }), { code: 'INVALID_OPERATION' });
  const ok = await controller.resume({ sessionId: ID.c, mode: 'terminal' });
  assert.equal(ok.sessionId, ID.c);
  await assert.rejects(controller.stop({ pids: [999] }), { code: 'PROCESS_NOT_FOUND' });
  assert.throws(() => controller.dismiss('missing'), { code: 'TICKET_NOT_FOUND' });
});

test('a process that does not stop is reported and keeps running; tickets can be dismissed', async (t) => {
  const { controller, procs } = makeController(t, { stubborn: [102] });
  const out = await controller.stop({ pids: [101, 102] });
  assert.equal(out.ok, false);
  assert.deepEqual(out.failed.map(f => f.pid), [102]);
  assert.deepEqual(out.tickets.map(tk => tk.title), ['Task A']);
  assert.deepEqual(procs.map(p => p.pid), [102, 103]);
  controller.dismiss(out.tickets[0].id);
  assert.equal((await controller.snapshot({ fresh: true })).tickets.length, 0);
});

test('a background task can be stopped from the console', async (t) => {
  const { controller, procs, children } = makeController(t);
  await controller.stop({ pids: [101] });
  const [ticket] = (await controller.snapshot({ fresh: true })).tickets;
  const { taskId } = await controller.resume({ ticketId: ticket.id, mode: 'background', prompt: '  run the tests  ' });
  procs.push({ pid: children[0].pid, ppid: 1, name: 'agy', cwd: ticket.cwd, argv: ['--conversation', ID.a, '-p', 'x'], startedAtMs: Date.UTC(2027, 0, 1, 12) });
  const snap = await controller.snapshot({ fresh: true });
  const row = snap.processes.find(p => p.pid === children[0].pid);
  assert.equal(row.kind, 'background');
  assert.equal(row.taskId, taskId);
  const stopped = await controller.stopTask(taskId);
  assert.deepEqual(stopped, { ok: true, status: 'stopped' });
  assert.equal(controller.taskLog(taskId).status, 'stopped');
  await assert.rejects(controller.stopTask('missing'), { code: 'TASK_NOT_FOUND' });
});
