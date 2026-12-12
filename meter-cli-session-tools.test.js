'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createSessionTools, maskSecrets, programOf, editLines, resultOf } = require('./meter-cli-session-tools');

test('credentials on a command line are masked', () => {
  assert.equal(maskSecrets('curl -H "Authorization: Bearer abcdefghijklmnop1234" https://x'), 'curl -H "Authorization: Bearer ***" https://x');
  assert.equal(maskSecrets('GITHUB_TOKEN=ghp_abc npm publish'), 'GITHUB_TOKEN=*** npm publish');
  assert.equal(maskSecrets('mysql --password=hunter2 -u root'), 'mysql --password=*** -u root');
  assert.equal(maskSecrets('git clone https://me:s3cret@example.com/r.git'), 'git clone https://me:***@example.com/r.git');
  assert.equal(maskSecrets('echo ghp_0123456789abcdefghijABCDEFGHIJ'), 'echo ***');
  assert.equal(maskSecrets('fetch https://x/api?key=AIzaSyA&page=2'), 'fetch https://x/api?key=***&page=2');
  assert.equal(maskSecrets('npm test -- --watch'), 'npm test -- --watch');
});

test('the program of a command skips setup steps and assignments', () => {
  assert.equal(programOf('cd /repo && npm run lint'), 'npm');
  assert.equal(programOf('FOO=1 sudo node scripts/a.js'), 'node');
  assert.equal(programOf('C:\\Tools\\git.exe status'), 'git');
  assert.equal(programOf('export A=1; pytest -q | tail -5'), 'pytest');
  assert.equal(programOf('cd /repo'), 'cd');
  assert.equal(programOf(''), '');
});

test('edits count the lines they add and remove', () => {
  assert.deepEqual(editLines('write_to_file', { CodeContent: 'a\nb\nc\n' }), { added: 3, removed: 0 });
  assert.deepEqual(editLines('replace_file_content', { TargetContent: 'x\n', ReplacementContent: 'y\nz' }), { added: 2, removed: 1 });
  const chunks = [{ TargetContent: 'a\nb', ReplacementContent: 'c' }, { TargetContent: 'd', ReplacementContent: 'e\nf' }];
  assert.deepEqual(editLines('multi_replace_file_content', { ReplacementChunks: chunks }), { added: 3, removed: 3 });
  assert.deepEqual(editLines('multi_replace_file_content', { ReplacementChunks: JSON.stringify(chunks) }), { added: 3, removed: 3 });
});

test('a tool result gives its times, exit code and output', () => {
  const r = resultOf({ type: 'GENERIC', content: 'Created At: 2026-01-01T00:00:00Z\nCompleted At: 2026-01-01T00:00:05Z\nok\nCommand exited with code 2.' });
  assert.equal(r.completedMs - r.createdMs, 5000);
  assert.equal(r.exitCode, 2);
  assert.equal(r.output, 'ok\nCommand exited with code 2.');
  assert.equal(resultOf({ type: 'GENERIC', status: 'ERROR', error: { message: 'denied' }, content: '' }).error, 'denied');
  assert.equal(resultOf({ type: 'GENERIC', content: 'Background command ID: 7' }).background, true);
});

test('files, searches and commands follow the transcript as agy writes it', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-session-tools-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = path.join(root, 'transcript.jsonl');
  const base = Date.parse('2026-03-01T10:00:00Z');
  const at = sec => new Date(base + sec * 1000).toISOString();
  const write = rows => fs.appendFileSync(file, rows.map(row => JSON.stringify(row)).join('\n') + '\n');
  write([
    { step_index: 0, type: 'USER_INPUT', created_at: at(0), content: 'go' },
    { step_index: 1, type: 'PLANNER_RESPONSE', created_at: at(1), tool_calls: [{ name: 'view_file', args: { AbsolutePath: '"/repo/src/a.ts"' } }, { name: 'search_web', args: { query: 'node streams' } }] },
    { step_index: 2, type: 'GENERIC', content: `Created At: ${at(1)}\nCompleted At: ${at(2)}\nFile Path: /repo/src/a.ts` },
    { step_index: 3, type: 'GENERIC', content: `Completed At: ${at(3)}\nresults` },
    // agy writes a step again when it finishes streaming; the later copy replaces the first.
    { step_index: 4, type: 'PLANNER_RESPONSE', created_at: at(4), tool_calls: [{ name: 'write_to_file', args: { TargetFile: '/repo/src/new.ts', CodeContent: 'x\n' } }] },
    { step_index: 4, type: 'PLANNER_RESPONSE', created_at: at(4), tool_calls: [{ name: 'write_to_file', args: { TargetFile: '/repo/src/new.ts', CodeContent: 'x\ny\n' } }, { name: 'run_command', args: { CommandLine: 'npm test' } }] },
    { step_index: 5, type: 'GENERIC', content: `Created At: ${at(5)}\nCompleted At: ${at(5)}\nCreated file` }
  ]);
  const tools = createSessionTools({ transcriptPath: () => file });

  const running = await tools.get('s1', { live: true });
  assert.equal(running.totals.tools, 4);
  assert.deepEqual(running.files.map(f => [f.path, f.reads, f.writes, f.added, f.created]), [
    ['/repo/src/new.ts', 0, 1, 2, true],
    ['/repo/src/a.ts', 1, 0, 0, false]
  ]);
  assert.deepEqual(running.commands.map(c => [c.command, c.status]), [['npm test', 'open']]);
  assert.deepEqual(running.lookups.map(l => [l.kind, l.query, l.web]), [['搜索网页', 'node streams', true]]);
  assert.equal(running.totals.web, 1);
  // Without a live agy, a call without a result did not finish.
  assert.equal((await tools.get('s1', { live: false })).commands[0].status, 'noresult');

  // The result arrives later; only the new bytes are read.
  write([{ step_index: 6, type: 'GENERIC', content: `Created At: ${at(6)}\nCompleted At: ${at(30)}\n2 passing\nCommand exited with code 0.` }]);
  const done = await tools.get('s1', { live: true });
  assert.notEqual(done.version, running.version);
  assert.deepEqual(done.commands.map(c => [c.status, c.exitCode, c.durationSec, c.slow]), [['ok', 0, 24, true]]);
  // A result with only its completion time counts from the call: the web search took 2 seconds.
  assert.equal(done.totals.toolSec, 1 + 2 + 0 + 24);

  // A failed command in the next turn; the open step is closed by the user's message.
  write([
    { step_index: 7, type: 'USER_INPUT', created_at: at(40), content: 'lint too' },
    { step_index: 8, type: 'PLANNER_RESPONSE', created_at: at(41), tool_calls: [{ name: 'run_command', args: { CommandLine: 'cd /repo && npm run lint' } }] },
    { step_index: 9, type: 'GENERIC', status: 'ERROR', error: 'lint failed', content: `Completed At: ${at(44)}` }
  ]);
  const counts = await tools.counts('s1');
  assert.deepEqual({ commands: counts.commands, failed: counts.failed, files: counts.files, changed: counts.changedFiles }, { commands: 2, failed: 1, files: 2, changed: 1 });
  const latest = await tools.get('s1');
  assert.deepEqual(latest.commands.map(c => [c.program, c.status, c.error]), [['npm', 'failed', 'lint failed'], ['npm', 'ok', '']]);
  assert.deepEqual(latest.programs, [{ program: 'npm', count: 2 }]);

  // A transcript that was rewritten shorter is read again from the start.
  fs.writeFileSync(file, JSON.stringify({ step_index: 0, type: 'PLANNER_RESPONSE', created_at: at(0), tool_calls: [{ name: 'view_file', args: { AbsolutePath: '/repo/b.ts' } }] }) + '\n');
  const rewritten = await tools.get('s1');
  assert.deepEqual(rewritten.files.map(f => f.path), ['/repo/b.ts']);
  assert.equal(rewritten.totals.commands, 0);

  assert.equal(await createSessionTools({ transcriptPath: () => path.join(root, 'missing.jsonl') }).get('s2'), null);
});
