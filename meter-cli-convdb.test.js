'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createConversationDb, decodeGenMetadata, sqliteUri, loadSqlite } = require('./meter-cli-convdb');
const { createUsageStore, readSessionUsageSync, UNKNOWN_MODEL } = require('./meter-cli-usage');

// ----- a small protobuf writer for agy's gen_metadata rows -----
function varint(n) {
  const out = [];
  let v = Number(n);
  while (v >= 0x80) {
    out.push((v % 128) | 0x80);
    v = Math.floor(v / 128);
  }
  out.push(v);
  return Buffer.from(out);
}
const bytesField = (field, payload) => Buffer.concat([varint(field * 8 + 2), varint(payload.length), payload]);
const varintField = (field, value) => Buffer.concat([varint(field * 8), varint(value)]);
const textField = (field, text) => bytesField(field, Buffer.from(text, 'utf8'));
const duration = (field, sec) => bytesField(field, Buffer.concat([varintField(1, Math.floor(sec)), varintField(2, Math.round((sec % 1) * 1e9))]));

/** One gen_metadata row as agy writes it. */
function genRow({ steps, label, rawModel, modelEnum, ttft, stream, usage, ctxUsed, ctxMax, packed = true }) {
  const inner = [];
  if (usage) {
    inner.push(bytesField(4, Buffer.concat([
      varintField(2, usage.input), varintField(3, usage.output), varintField(5, usage.cache), varintField(9, usage.thinking || 0),
      textField(7, 'resp-1')
    ])));
  }
  if (ctxUsed !== undefined || ctxMax !== undefined) {
    const ctx = [];
    if (ctxUsed !== undefined) ctx.push(varintField(1, ctxUsed));
    if (ctxMax !== undefined) ctx.push(varintField(4, ctxMax));
    inner.push(bytesField(9, bytesField(10, Buffer.concat(ctx))));
  }
  if (ttft !== undefined) inner.push(duration(11, ttft));
  if (stream !== undefined) inner.push(duration(12, stream));
  if (rawModel) inner.push(textField(19, rawModel));
  if (modelEnum) inner.push(bytesField(20, Buffer.concat([textField(1, 'model_enum'), textField(2, modelEnum)])));
  if (label) inner.push(textField(21, label));
  const parts = [bytesField(1, Buffer.concat(inner))];
  if (packed) parts.push(bytesField(2, Buffer.concat(steps.map(varint))));
  else for (const s of steps) parts.push(varintField(2, s));
  return Buffer.concat(parts);
}

const SESSION = 'cccccccc-0000-4000-8000-000000000003';

function tempCli(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-convdb-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const agCliDir = path.join(root, 'cli');
  fs.mkdirSync(path.join(agCliDir, 'conversations'), { recursive: true });
  fs.mkdirSync(path.join(agCliDir, 'brain'), { recursive: true });
  return { root, agCliDir, stateDir: path.join(root, 'state') };
}

function writeDb(agCliDir, id, rows, { wal = false } = {}) {
  const { DatabaseSync } = loadSqlite();
  const db = new DatabaseSync(path.join(agCliDir, 'conversations', `${id}.db`));
  if (wal) db.exec('PRAGMA journal_mode=WAL');
  db.exec('CREATE TABLE IF NOT EXISTS gen_metadata (idx INTEGER PRIMARY KEY, data BLOB, size INTEGER)');
  const insert = db.prepare('INSERT INTO gen_metadata (data, size) VALUES (?, ?)');
  for (const row of rows) insert.run(row, row.length);
  return db;
}

function writeTranscript(agCliDir, id, rows) {
  const file = path.join(agCliDir, 'brain', id, '.system_generated', 'logs', 'transcript.jsonl');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, rows.map(r => JSON.stringify(r)).join('\n') + '\n');
  return file;
}

test('gen_metadata rows: steps, model names, waits, usage and the context window', () => {
  const meta = decodeGenMetadata(genRow({
    steps: [4, 5],
    label: 'Gemini 3.8 Flash (High)',
    rawModel: 'MODEL_PLACEHOLDER_M18',
    modelEnum: 'MODEL_PLACEHOLDER_M18',
    ttft: 1.25,
    stream: 8.5,
    usage: { input: 1200, output: 340, cache: 9000, thinking: 50 },
    ctxUsed: 10540,
    ctxMax: 1048576
  }));
  assert.deepEqual(meta.steps, [4, 5]);
  assert.equal(meta.label, 'Gemini 3.8 Flash (High)');
  assert.equal(meta.rawModel, 'MODEL_PLACEHOLDER_M18');
  assert.equal(meta.modelEnum, 'MODEL_PLACEHOLDER_M18');
  assert.equal(meta.ttftSec, 1.25);
  assert.equal(meta.streamSec, 8.5);
  assert.deepEqual(meta.usage, { input: 1200, output: 340, cache: 9000, thinking: 50 });
  assert.equal(meta.responseId, 'resp-1');
  assert.equal(meta.ctxUsed, 10540);
  assert.equal(meta.ctxMax, 1048576);

  // Steps one by one instead of packed; a window outside 8K–16M is not a window.
  const single = decodeGenMetadata(genRow({ steps: [7, 9], packed: false, rawModel: 'gemini-3.8-flash-n', ctxMax: 512 }));
  assert.deepEqual(single.steps, [7, 9]);
  assert.equal(single.ctxMax, null);
  // No steps, nothing useful, or bytes that are not a message.
  assert.equal(decodeGenMetadata(genRow({ steps: [], label: 'x' })), null);
  assert.equal(decodeGenMetadata(genRow({ steps: [1] })), null);
  assert.equal(decodeGenMetadata(Buffer.from([0xff, 0xff, 0xff])), null);
  assert.equal(decodeGenMetadata(null), null);
  // node:sqlite returns BLOBs as Uint8Array.
  const raw = genRow({ steps: [2], ttft: 0.5 });
  assert.equal(decodeGenMetadata(new Uint8Array(raw)).ttftSec, 0.5);
});

test('database paths become SQLite URIs on Windows, WSL shares and POSIX', () => {
  assert.equal(sqliteUri('C:\\dir with space\\a#1.db', 'immutable=1'), 'file:///C:/dir%20with%20space/a%231.db?immutable=1');
  assert.equal(sqliteUri('\\\\wsl.localhost\\Ubuntu\\home\\u\\.gemini\\antigravity-cli\\conversations\\c1.db', 'mode=ro'),
    'file:////wsl.localhost/Ubuntu/home/u/.gemini/antigravity-cli/conversations/c1.db?mode=ro');
  assert.equal(sqliteUri('/home/u/.gemini/a?b.db', 'mode=ro'), 'file:///home/u/.gemini/a%3Fb.db?mode=ro');
});

test('session databases are read once per change, while agy still writes them, and never written', (t) => {
  if (!loadSqlite()) return t.skip('node:sqlite is not available in this Node.js');
  const { agCliDir } = tempCli(t);
  const reader = createConversationDb({ agCliDir });
  assert.equal(reader.stepsFor(SESSION), null, 'no database yet');
  assert.equal(reader.signatureOf(SESSION), '');
  assert.equal(reader.stepsFor('../etc/passwd'), null);
  assert.equal(reader.stepsFor(''), null);

  // agy keeps its connection open in WAL mode: the reader sees committed rows through the log.
  const writer = writeDb(agCliDir, SESSION, [genRow({ steps: [2], label: 'Gemini 3.1 Pro (High)', ttft: 2, stream: 10 })], { wal: true });
  t.after(() => { try { writer.close(); } catch {} });
  const file = path.join(agCliDir, 'conversations', `${SESSION}.db`);
  const before = fs.readFileSync(file);
  const first = reader.stepsFor(SESSION);
  assert.equal(first.get(2).label, 'Gemini 3.1 Pro (High)');
  assert.equal(reader.stepsFor(SESSION), first, 'unchanged file: the cached read');
  const sig = reader.signatureOf(SESSION);

  // A later row for the same step replaces the earlier one.
  writer.prepare('INSERT INTO gen_metadata (data, size) VALUES (?, ?)').run(genRow({ steps: [2, 3], label: 'Gemini 3.1 Pro (High)', ttft: 2.5, stream: 12 }), 1);
  assert.notEqual(reader.signatureOf(SESSION), sig);
  const second = reader.stepsFor(SESSION);
  assert.notEqual(second, first);
  assert.equal(second.get(2).streamSec, 12);
  assert.equal(second.get(3).ttftSec, 2.5);
  writer.close();
  assert.deepEqual(fs.readFileSync(file).subarray(0, 16), before.subarray(0, 16), 'the reader never writes');

  // A database without the table reads as empty instead of failing again and again.
  const other = 'dddddddd-0000-4000-8000-000000000004';
  const { DatabaseSync } = loadSqlite();
  const empty = new DatabaseSync(path.join(agCliDir, 'conversations', `${other}.db`));
  empty.exec('CREATE TABLE something_else (x INTEGER)');
  empty.close();
  assert.equal(reader.stepsFor(other).size, 0);
  assert.equal(reader.stats().available, true);
});

test('requests get the model, waits, price and window agy recorded when the transcript leaves them out', async (t) => {
  if (!loadSqlite()) return t.skip('node:sqlite is not available in this Node.js');
  const { agCliDir, stateDir } = tempCli(t);
  const now = Date.now();
  const iso = ms => new Date(ms).toISOString();
  // What agy's transcripts often hold: the step and its tokens, nothing else.
  writeTranscript(agCliDir, SESSION, [
    { type: 'USER_INPUT', created_at: iso(now - 60000), step_index: 0 },
    { step_index: 2, created_at: iso(now - 50000), input_tokens: 1000, cache_read_tokens: 9000, output_tokens: 300 },
    { step_index: 5, created_at: iso(now - 40000), input_tokens: 500, cache_read_tokens: 11000, output_tokens: 200 },
    // A transcript that does carry its own timing keeps it.
    { step_index: 8, created_at: iso(now - 30000), input_tokens: 200, cache_read_tokens: 12000, output_tokens: 100, chatModel: { modelDisplayName: 'Gemini 3.1 Pro', timeToFirstToken: '0.8s', streamingDuration: '4s' } },
    // A step agy has not recorded yet.
    { step_index: 11, created_at: iso(now - 20000), input_tokens: 100, cache_read_tokens: 12500, output_tokens: 50 }
  ]);
  const db = writeDb(agCliDir, SESSION, [
    genRow({ steps: [2, 3], label: 'Gemini 3.8 Flash (High)', rawModel: 'MODEL_PLACEHOLDER_M18', ttft: 1.5, stream: 6, ctxMax: 1048576 }),
    genRow({ steps: [5], rawModel: 'MODEL_PLACEHOLDER_M18', label: 'Gemini 3.8 Flash (High)', ttft: 2.5, stream: 4, ctxMax: 1048576 }),
    genRow({ steps: [8], label: 'Gemini 3.1 Pro (High)', ttft: 9, stream: 9 })
  ]);
  db.close();

  const store = createUsageStore({ agCliDir, stateDir });
  await store.scan({ force: true });
  const rows = store.requests({ range: 'all', sessionId: SESSION, limit: 10 }).requests;
  const byStep = new Map(rows.map(r => [r.step, r]));
  const s2 = byStep.get(2);
  assert.equal(s2.model, 'Gemini 3.8 Flash (High)');
  assert.equal(s2.priced, true, 'the recorded model has a reference price');
  assert.ok(s2.costUsd > 0);
  assert.equal(s2.ttftSec, 1.5);
  assert.equal(s2.streamSec, 6);
  assert.equal(s2.durationSec, 7.5);
  assert.equal(s2.tokPerSec, 50);
  assert.equal(s2.cacheHitRate, 0.9);
  assert.equal(s2.contextMaxTokens, 1048576);
  assert.equal(s2.fromDb, true);
  const s8 = byStep.get(8);
  assert.equal(s8.model, 'Gemini 3.1 Pro', 'a real name from the transcript stays');
  assert.equal(s8.ttftSec, 0.8, 'the transcript timing stays');
  assert.equal(s8.streamSec, 4);
  const s11 = byStep.get(11);
  assert.equal(s11.model, UNKNOWN_MODEL);
  assert.equal(s11.ttftSec, null);

  const summary = store.summary({ range: 'all' });
  assert.equal(summary.timing.timedRequests, 3);
  assert.equal(summary.timing.timedShare, 0.75);
  assert.equal(summary.timing.ttftMedianSec, 1.5);
  assert.equal(summary.timing.ttftBestSec, 0.8);
  const flash = summary.models.find(m => m.label === 'Gemini 3.8 Flash (High)');
  assert.equal(flash.requests, 2);
  assert.equal(flash.tpsMedian, 50, 'median of 300/6 and 200/4');
  assert.equal(flash.durationMedianSec, 7);
  assert.equal(flash.outputMedian, 250);
  const timedDays = summary.daily.filter(d => d.timedRequests > 0);
  assert.equal(timedDays.reduce((sum, d) => sum + d.timedRequests, 0), 3);
  // Speeds 50, 50 and 25 (unless the test runs across midnight and splits them).
  if (timedDays.length === 1) assert.equal(timedDays[0].tpsMedian, 50);

  // The window agy recorded is the limit when no budget is saved for the model.
  const detail = store.session(SESSION, { contextLimit: 200000 });
  assert.equal(detail.context.limitSource, 'agy', 'the latest request has no recorded window');
  assert.equal(detail.speed.timedRequests, 3);

  // agy records step 11 later: the next scan fills it without the transcript changing.
  const later = writeDb(agCliDir, SESSION, [genRow({ steps: [11], label: 'Gemini 3.8 Flash (High)', rawModel: 'MODEL_PLACEHOLDER_M18', ttft: 3, stream: 5, ctxMax: 1048576 })]);
  later.close();
  await store.scan({ force: true });
  const filled = store.requests({ range: 'all', sessionId: SESSION, limit: 10 }).requests.find(r => r.step === 11);
  assert.equal(filled.model, 'Gemini 3.8 Flash (High)');
  assert.equal(filled.ttftSec, 3);
  assert.equal(filled.tokPerSec, 10);
  const recorded = store.session(SESSION, { contextLimit: 200000 });
  assert.equal(recorded.context.limitSource, 'recorded');
  assert.equal(recorded.context.limitTokens, 1048576);
  assert.equal(store.sessionContext(SESSION, { contextLimit: 200000 }).limitSource, 'recorded');
  assert.equal(store.stats().sessionDb.sessions, 1);
  assert.equal(store.stats().sessionDb.steppedRequests, 4);
  assert.equal(store.stats().sessionDb.matchedRequests, 4);

  // The status line reads the same way, in one pass.
  const line = readSessionUsageSync(agCliDir, SESSION);
  assert.equal(line.model, 'Gemini 3.8 Flash (High)');
  assert.equal(line.tokPerSec, 10);
  assert.equal(line.ctxMax, 1048576);

  // Turned off, the transcript alone is used.
  const plain = createUsageStore({ agCliDir, stateDir, conversationDb: null });
  await plain.scan({ force: true });
  const bare = plain.requests({ range: 'all', sessionId: SESSION, limit: 10 }).requests.find(r => r.step === 2);
  assert.equal(bare.model, UNKNOWN_MODEL);
  assert.equal(bare.ttftSec, null);
  assert.equal(bare.priced, false);
});
