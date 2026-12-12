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

/** Proto3 Duration helper: omits field 1 (seconds) when sub-second, matching real agy output. */
function proto3Duration(field, sec) {
  if (sec === null) return bytesField(field, Buffer.alloc(0));
  const whole = Math.floor(sec);
  const nanos = Math.round((sec - whole) * 1e9);
  const parts = [];
  if (whole > 0) parts.push(varintField(1, whole));
  if (nanos > 0) parts.push(varintField(2, nanos));
  return bytesField(field, Buffer.concat(parts));
}

/**
 * Sanitized gen_metadata row modeled on the real agy schema:
 * top-level order 2 (packed steps) -> optional 3 (session config) -> 4 (uuid) ->
 * optional 5 (error text) -> 8 (opaque bytes) -> optional 10 -> 1 (metadata message).
 */
function realSchemaGenRow({
  steps = [],
  includeConfig = false,
  uuid = '00000000-0000-4000-8000-000000000001',
  errorText = '',
  extraFlag = null,
  usage = null,
  ctxUsed = null,
  ctxMax = null,
  ttft = null,
  stream = null,
  rawModel = '',
  modelEnum = '',
  label = '',
  kv = []
}) {
  const inner = [];
  // 1.2 nested trace entry and 1.3 varint (structural placeholders only)
  inner.push(bytesField(2, Buffer.concat([varintField(2, 1), varintField(4, 1), varintField(18, 1)])));
  inner.push(varintField(3, 1));
  if (usage) {
    const usageBuf = Buffer.concat([
      varintField(1, 1),
      varintField(2, usage.input),
      varintField(3, usage.output),
      varintField(5, usage.cache),
      varintField(6, usage.input + usage.cache + usage.output),
      textField(7, 'resp-synthetic-000000001'),
      bytesField(8, Buffer.concat([textField(1, 'tier-demo'), textField(2, 'synthetic-region-01')])),
      varintField(9, usage.thinking || 0),
      varintField(10, 1),
      textField(11, 'resp-synthetic-000000001'),
      textField(12, 'resp-synthetic-000000001')
    ]);
    inner.push(bytesField(4, usageBuf));
    inner.push(bytesField(17, Buffer.concat([bytesField(2, usageBuf), textField(4, 'attempt-0001')])));
  } else {
    // Aborted row: 1.4 carries only field 1 without token counts
    inner.push(bytesField(4, varintField(1, 1)));
  }
  const ctxInner = [];
  if (ctxUsed !== null) ctxInner.push(varintField(1, ctxUsed));
  ctxInner.push(bytesField(3, Buffer.alloc(16, 0x2a)));
  if (ctxMax !== null) ctxInner.push(varintField(4, ctxMax));
  inner.push(bytesField(9, Buffer.concat([
    varintField(1, 10),
    varintField(2, 20),
    bytesField(10, Buffer.concat(ctxInner))
  ])));
  inner.push(bytesField(10, varintField(1, 1)));
  inner.push(proto3Duration(11, ttft));
  inner.push(proto3Duration(12, stream));
  if (rawModel) inner.push(textField(19, rawModel));
  const pairs = [
    ...(modelEnum ? [['model_enum', modelEnum]] : []),
    ...kv
  ];
  for (const [k, v] of pairs) {
    inner.push(bytesField(20, Buffer.concat([textField(1, k), textField(2, v)])));
  }
  if (label) inner.push(textField(21, label));

  const top = [];
  if (steps.length) top.push(bytesField(2, Buffer.concat(steps.map(varint))));
  if (includeConfig) {
    const fixed64 = Buffer.alloc(8);
    fixed64.writeDoubleLE(1.0, 0);
    const fixed64Field = (f, b) => Buffer.concat([varint(f * 8 + 1), b]);
    const cfg = Buffer.concat([
      varintField(1, 1),
      bytesField(13, bytesField(2, Buffer.concat([textField(1, 'cfg-01'), varintField(2, 1)]))),
      bytesField(30, bytesField(2, Buffer.concat([varintField(1, 1), fixed64Field(3, fixed64), fixed64Field(5, fixed64)])))
    ]);
    top.push(bytesField(3, cfg));
  }
  top.push(textField(4, uuid));
  if (errorText) top.push(textField(5, errorText));
  top.push(bytesField(8, Buffer.alloc(360, 0x55)));
  if (extraFlag !== null) top.push(varintField(10, extraFlag));
  top.push(bytesField(1, Buffer.concat(inner)));
  return Buffer.concat(top);
}

test('real agy session database structure: multi-table schema, sub-second proto3 durations and aborted rows', async (t) => {
  if (!loadSqlite()) return t.skip('node:sqlite is not available in this Node.js');
  const { agCliDir, stateDir } = tempCli(t);
  const sessionId = 'eeeeeeee-0000-4000-8000-000000000005';
  const { DatabaseSync } = loadSqlite();
  const dbPath = path.join(agCliDir, 'conversations', `${sessionId}.db`);
  const db = new DatabaseSync(dbPath);
  // Mirror the seven tables present in real agy conversation databases.
  db.exec(`
    CREATE TABLE battle_mode_infos (idx INTEGER PRIMARY KEY, data BLOB);
    CREATE TABLE executor_metadata (idx INTEGER PRIMARY KEY, data BLOB);
    CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB, size INTEGER);
    CREATE TABLE parent_references (idx INTEGER PRIMARY KEY, data BLOB);
    CREATE TABLE steps (idx INTEGER PRIMARY KEY, data BLOB);
    CREATE TABLE trajectory_meta (idx INTEGER PRIMARY KEY, data BLOB);
    CREATE TABLE trajectory_metadata_blob (idx INTEGER PRIMARY KEY, data BLOB);
  `);

  const rowFirst = realSchemaGenRow({
    steps: [2, 3],
    includeConfig: true,
    uuid: '00000000-0000-4000-8000-000000000011',
    usage: { input: 14000, output: 520, cache: 96000, thinking: 180 },
    ctxUsed: 110520,
    ctxMax: 512000,
    ttft: 4.5167,
    stream: 2.6003,
    rawModel: 'MODEL_PLACEHOLDER_M532',
    modelEnum: 'MODEL_PLACEHOLDER_M532',
    label: 'Gemini 4 Neon (XHigh)',
    kv: [
      ['cascade_id', 'synthetic-cascade-01'],
      ['last_step_index', '3'],
      ['request_id', 'synthetic-req-01'],
      ['trajectory_source', 'cli'],
      ['used_non_gemini_model', 'false']
    ]
  });
  // Sub-second streamingDuration omits proto3 field 1 (seconds) and writes nanos only.
  const rowSubSec = realSchemaGenRow({
    steps: [5, 6, 7],
    uuid: '00000000-0000-4000-8000-000000000012',
    extraFlag: 1,
    usage: { input: 8000, output: 129, cache: 120000, thinking: 40 },
    ctxUsed: 128129,
    ctxMax: 512000,
    ttft: 2.32,
    stream: 0.645,
    rawModel: 'MODEL_PLACEHOLDER_M400',
    modelEnum: 'MODEL_PLACEHOLDER_M400',
    label: 'Claude Opus 5.5 (High)',
    kv: [
      ['last_step_index', '7'],
      ['request_id', 'synthetic-req-02'],
      ['used_claude', 'true'],
      ['used_non_gemini_model', 'true']
    ]
  });
  // Aborted row (matches real 4:b,5:b,8:b,1:b rows): no step list, 0-byte durations, error string in field 5.
  const rowAborted = realSchemaGenRow({
    steps: [],
    uuid: '00000000-0000-4000-8000-000000000013',
    errorText: 'synthetic upstream timeout',
    usage: null,
    ctxUsed: 0,
    ctxMax: 512000,
    ttft: null,
    stream: null,
    label: 'Gemini 4 Neon (XHigh)'
  });

  const insert = db.prepare('INSERT INTO gen_metadata (data, size) VALUES (?, ?)');
  for (const row of [rowFirst, rowSubSec, rowAborted]) insert.run(row, row.length);
  db.close();

  assert.equal(decodeGenMetadata(rowAborted), null, 'aborted row without steps is skipped');
  const decodedFirst = decodeGenMetadata(rowFirst);
  assert.deepEqual(decodedFirst.steps, [2, 3]);
  assert.equal(decodedFirst.label, 'Gemini 4 Neon (XHigh)');
  assert.equal(decodedFirst.rawModel, 'MODEL_PLACEHOLDER_M532');
  assert.equal(decodedFirst.modelEnum, 'MODEL_PLACEHOLDER_M532');
  assert.equal(decodedFirst.ttftSec, 4.5167);
  assert.equal(decodedFirst.streamSec, 2.6003);
  assert.equal(decodedFirst.ctxUsed, 110520);
  assert.equal(decodedFirst.ctxMax, 512000);
  assert.deepEqual(decodedFirst.usage, { input: 14000, output: 520, cache: 96000, thinking: 180 });

  const decodedSub = decodeGenMetadata(rowSubSec);
  assert.deepEqual(decodedSub.steps, [5, 6, 7]);
  assert.equal(decodedSub.label, 'Claude Opus 5.5 (High)');
  assert.equal(decodedSub.ttftSec, 2.32);
  assert.equal(decodedSub.streamSec, 0.645, 'sub-second proto3 Duration with omitted seconds field decodes cleanly');
  assert.equal(decodedSub.ctxMax, 512000);

  const reader = createConversationDb({ agCliDir });
  const stepMap = reader.stepsFor(sessionId);
  assert.deepEqual([...stepMap.keys()].sort((a, b) => a - b), [2, 3, 5, 6, 7]);

  const now = Date.now();
  const iso = ms => new Date(ms).toISOString();
  writeTranscript(agCliDir, sessionId, [
    { type: 'USER_INPUT', created_at: iso(now - 60000), step_index: 0 },
    { step_index: 2, created_at: iso(now - 50000), input_tokens: 14000, cache_read_tokens: 96000, output_tokens: 520 },
    { step_index: 5, created_at: iso(now - 30000), input_tokens: 8000, cache_read_tokens: 120000, output_tokens: 129 }
  ]);
  const store = createUsageStore({ agCliDir, stateDir });
  await store.scan({ force: true });
  const reqs = store.requests({ range: 'all', sessionId, limit: 10 }).requests;
  const byStep = new Map(reqs.map(r => [r.step, r]));
  assert.equal(byStep.get(2).model, 'Gemini 4 Neon (XHigh)');
  assert.equal(byStep.get(2).priced, true);
  assert.equal(byStep.get(2).ttftSec, 4.5167);
  assert.equal(byStep.get(2).streamSec, 2.6003);
  assert.equal(byStep.get(2).contextMaxTokens, 512000);
  assert.equal(byStep.get(2).fromDb, true);
  assert.equal(byStep.get(5).model, 'Claude Opus 5.5 (High)');
  assert.equal(byStep.get(5).priced, true);
  assert.equal(byStep.get(5).ttftSec, 2.32);
  assert.equal(byStep.get(5).streamSec, 0.645);
  assert.equal(byStep.get(5).tokPerSec, 200);
  assert.equal(byStep.get(5).fromDb, true);
  assert.equal(store.stats().sessionDb.steppedRequests, 2);
  assert.equal(store.stats().sessionDb.matchedRequests, 2);
});
