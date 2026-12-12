'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { collectDiagnostics, formatDiagnosticsReport, inspectSessionDbs, formatSessionDbReport, maskEmail, nodeVersionOk } = require('./meter-cli-diagnostics');
const { loadSqlite } = require('./meter-cli-convdb');
const { createUsageStore } = require('./meter-cli-usage');

const NOW = Date.UTC(2026, 11, 11, 12, 0, 0);

function tempHome(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-diag-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const agCliDir = path.join(home, '.gemini', 'antigravity-cli');
  fs.mkdirSync(path.join(agCliDir, 'brain'), { recursive: true });
  fs.writeFileSync(path.join(agCliDir, 'settings.json'), '{}');
  return { home, agCliDir, stateDir: path.join(home, 'state') };
}

function manager(agCliDir, overrides = {}) {
  return {
    agCliDir,
    getRuntime: async () => ({ ok: true, executable: path.join(agCliDir, 'bin', 'agy'), version: 'agy 1.14.2' }),
    getOverview: () => ({
      accounts: [
        { accountId: 'acct_a', email: 'alice@example.com', isActive: true, saved: true, quotaUpdatedAtMs: NOW - 5 * 60000, quotaError: null },
        { accountId: 'acct_c', email: 'carol@example.com', isActive: false, saved: true, quotaError: { code: 'AGY_LOGIN_REQUIRED', message: '需要重新登录' } }
      ]
    }),
    getAgySettings: () => ({ settingsPath: path.join(agCliDir, 'settings.json'), model: 'Gemini 3.1 Pro', agentMode: 'plan', contextWindow: '1M' }),
    ...overrides
  };
}

test('diagnostics list every check, explain problems, and keep paths and secrets out of the report', async (t) => {
  const { home, agCliDir, stateDir } = tempHome(t);
  const result = await collectDiagnostics({
    manager: manager(agCliDir),
    usage: { scan: async () => {}, stats: () => ({ sessions: 3, requests: 42 }) },
    processes: { snapshot: async () => ({ processes: [{ state: 'working' }, { state: 'stalled' }] }) },
    network: { get: () => ({ enabled: true, url: 'http://me:secret@127.0.0.1:7890', display: 'http://me:***@127.0.0.1:7890' }) },
    stateDir,
    server: { version: '1.0.16', host: '127.0.0.1', port: 15678, pid: 77, startedAt: new Date(NOW - 3 * 3600000).toISOString() },
    env: {},
    homeDir: home,
    now: () => NOW
  });
  const byId = Object.fromEntries(result.checks.map(check => [check.id, check]));
  assert.deepEqual(Object.keys(byId), ['node', 'agy', 'login', 'accounts', 'settings', 'transcripts', 'state', 'quota', 'network', 'processes', 'server']);
  assert.equal(byId.agy.value, 'agy 1.14.2 · ~/.gemini/antigravity-cli/bin/agy');
  assert.equal(byId.login.value, 'alice@example.com');
  assert.equal(byId.accounts.status, 'warn');
  assert.match(byId.accounts.hint, /carol@example\.com/);
  assert.equal(byId.settings.value, '模型 Gemini 3.1 Pro · 模式 plan · 上下文 1M');
  assert.equal(byId.transcripts.value, '3 个会话 · 42 次请求 · ~/.gemini/antigravity-cli/brain');
  assert.equal(byId.state.status, 'ok');
  assert.equal(byId.quota.value, '5 分钟前读取');
  assert.equal(byId.network.value, '管理台代理 http://me:***@127.0.0.1:7890');
  assert.equal(byId.processes.status, 'warn');
  assert.equal(byId.processes.value, '2 个运行中，1 个需要处理');
  assert.equal(byId.server.value, 'v1.0.16 · 127.0.0.1:15678 · PID 77 · 已运行 3 小时 0 分钟');
  assert.equal(result.counts.warn, 2);
  assert.equal(result.counts.error, 0);

  const report = formatDiagnosticsReport(result);
  assert.match(report, /^agy 控制台诊断报告\n/);
  assert.match(report, /结果：0 项异常，2 项需要注意/);
  // Problems first, then the rest.
  assert.ok(report.indexOf('[注意]') < report.indexOf('[正常]'));
  assert.match(report, /a\*\*\*@example\.com/);
  assert.doesNotMatch(report, /alice@|carol@|secret/);
  assert.equal(report.includes(home), false);
});

test('missing pieces show as failed checks instead of failing the report', async (t) => {
  const { home, agCliDir } = tempHome(t);
  fs.rmSync(path.join(agCliDir, 'brain'), { recursive: true, force: true });
  const result = await collectDiagnostics({
    manager: manager(agCliDir, {
      getRuntime: async () => { throw new Error('agy not found'); },
      getOverview: () => ({ accounts: [{ accountId: 'acct_a', email: 'a@example.com', isActive: true, saved: true, quotaUpdatedAtMs: NOW - 3 * 3600000 }] }),
      getAgySettings: () => { throw new Error('settings.json 不是合法的 JSON'); }
    }),
    env: { HTTPS_PROXY: 'http://u:pw@proxy.local:3128' },
    homeDir: home,
    now: () => NOW
  });
  const byId = Object.fromEntries(result.checks.map(check => [check.id, check]));
  assert.equal(byId.agy.status, 'error');
  assert.match(byId.agy.hint, /AG_CLI_PATH/);
  assert.equal(byId.settings.status, 'error');
  assert.equal(byId.transcripts.status, 'warn');
  assert.equal(byId.quota.status, 'warn');
  assert.equal(byId.quota.value, '3 小时前读取');
  assert.equal(byId.network.value, '沿用环境变量 HTTPS_PROXY=http://u:***@proxy.local:3128');
  assert.equal(byId.processes, undefined, 'no process list was given');
  assert.equal(result.counts.error, 2);
});

test('helpers: Node.js version floor and email masking', () => {
  assert.equal(nodeVersionOk('22.4.0'), true);
  assert.equal(nodeVersionOk('22.3.9'), false);
  assert.equal(nodeVersionOk('24.0.0'), true);
  assert.equal(nodeVersionOk('20.11.1'), false);
  assert.equal(maskEmail('登录 bob.smith@mail.example.com 和 x@y.io'), '登录 b***@mail.example.com 和 x***@y.io');
});

// ----- 10.1 会话库体检与匹配率单测 -----

function encodeVarint(n) {
  const out = [];
  let v = Number(n);
  while (v >= 0x80) {
    out.push((v % 128) | 0x80);
    v = Math.floor(v / 128);
  }
  out.push(v);
  return Buffer.from(out);
}
const pbBytes = (field, payload) => Buffer.concat([encodeVarint(field * 8 + 2), encodeVarint(payload.length), payload]);
const pbVarint = (field, value) => Buffer.concat([encodeVarint(field * 8), encodeVarint(value)]);
const pbText = (field, text) => pbBytes(field, Buffer.from(text, 'utf8'));
const pbDuration = (field, sec) => pbBytes(field, Buffer.concat([pbVarint(1, Math.floor(sec)), pbVarint(2, Math.round((sec % 1) * 1e9))]));

function makeGenRow({ steps, label, rawModel, modelEnum, ttft, stream, usage, ctxMax, extraTop = [] }) {
  const inner = [];
  if (usage) {
    inner.push(pbBytes(4, Buffer.concat([
      pbVarint(2, usage.input), pbVarint(3, usage.output), pbVarint(5, usage.cache || 0), pbVarint(9, usage.thinking || 0)
    ])));
  }
  if (ctxMax !== undefined) inner.push(pbBytes(9, pbBytes(10, pbVarint(4, ctxMax))));
  if (ttft !== undefined) inner.push(pbDuration(11, ttft));
  if (stream !== undefined) inner.push(pbDuration(12, stream));
  if (rawModel) inner.push(pbText(19, rawModel));
  if (modelEnum) inner.push(pbBytes(20, Buffer.concat([pbText(1, 'model_enum'), pbText(2, modelEnum)])));
  if (label) inner.push(pbText(21, label));
  const parts = [pbBytes(1, Buffer.concat(inner))];
  if (steps && steps.length) parts.push(pbBytes(2, Buffer.concat(steps.map(encodeVarint))));
  for (const buf of extraTop) parts.push(buf);
  return Buffer.concat(parts);
}

function writeSessionDb(agCliDir, sessionId, rows, { tableName = 'gen_metadata', wal = false } = {}) {
  const { DatabaseSync } = loadSqlite();
  const dir = path.join(agCliDir, 'conversations');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${sessionId}.db`);
  const db = new DatabaseSync(file);
  if (wal) db.exec('PRAGMA journal_mode=WAL');
  db.exec(`CREATE TABLE IF NOT EXISTS ${tableName} (idx INTEGER PRIMARY KEY, data BLOB, size INTEGER)`);
  const insert = db.prepare(`INSERT INTO ${tableName} (data, size) VALUES (?, ?)`);
  for (const row of rows) insert.run(row, row.length);
  return { db, file };
}

function writeSessionTranscript(agCliDir, sessionId, entries) {
  const file = path.join(agCliDir, 'brain', sessionId, '.system_generated', 'logs', 'transcript.jsonl');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, entries.map(row => JSON.stringify(row)).join('\n') + '\n');
  return file;
}

test('inspectSessionDbs covers the four abnormal scenarios and CLI output', (t) => {
  if (!loadSqlite()) return t.skip('node:sqlite is not available in this Node.js');
  const { home, agCliDir } = tempHome(t);
  const iso = offset => new Date(NOW - offset).toISOString();

  // 1. Missing node:sqlite
  const sidNormal = 'aaaaaaaa-0000-4000-8000-000000000001';
  const normal = writeSessionDb(agCliDir, sidNormal, [
    makeGenRow({ steps: [2], label: 'Gemini 3.8 Flash (High)', rawModel: 'MODEL_PLACEHOLDER_M18', modelEnum: 'MODEL_PLACEHOLDER_M18', ttft: 1.2, stream: 4.5, usage: { input: 1000, output: 200, cache: 500 }, ctxMax: 1048576 })
  ]);
  normal.db.close();
  writeSessionTranscript(agCliDir, sidNormal, [
    { step_index: 2, created_at: iso(5000), input_tokens: 1000, output_tokens: 200, cache_read_tokens: 500 }
  ]);

  const noSqlite = inspectSessionDbs({ agCliDir, sqlite: null, homeDir: home, now: () => NOW });
  assert.equal(noSqlite.sqlite.available, false);
  assert.match(noSqlite.sqlite.problem, /node:sqlite/);
  assert.equal(noSqlite.summary.skippedSessions, 1);
  assert.equal(noSqlite.summary.openedSessions, 0);
  assert.equal(noSqlite.sessions[0].openMode, 'unavailable');
  assert.equal(noSqlite.sessions[0].matching.steppedRequests, 1);
  assert.equal(noSqlite.sessions[0].matching.matchedRequests, 0);
  assert.match(formatSessionDbReport(noSqlite), /node:sqlite 不可用/);

  // 2. Missing gen_metadata table
  const sidNoTable = 'bbbbbbbb-0000-4000-8000-000000000002';
  const noTable = writeSessionDb(agCliDir, sidNoTable, [Buffer.from([1, 2, 3])], { tableName: 'other_table' });
  noTable.db.close();

  // 3. Unknown field numbers only (rows exist, 0 decoded, census still captures paths/types/counts)
  const sidUnknown = 'cccccccc-0000-4000-8000-000000000003';
  const unknownPayload = Buffer.concat([
    pbVarint(77, 42),
    pbBytes(88, Buffer.concat([pbVarint(3, 99), pbText(4, 'opaque-field-value')]))
  ]);
  const unknown = writeSessionDb(agCliDir, sidUnknown, [unknownPayload, unknownPayload]);
  unknown.db.close();

  // 4. WAL file present without SHM (must skip without creating -shm)
  const sidWalNoShm = 'dddddddd-0000-4000-8000-000000000004';
  const walDb = writeSessionDb(agCliDir, sidWalNoShm, [
    makeGenRow({ steps: [1], label: 'Gemini 3.8 Flash', ttft: 0.9, stream: 2.1 })
  ]);
  walDb.db.close();
  fs.writeFileSync(`${walDb.file}-wal`, Buffer.alloc(4096, 1));
  fs.rmSync(`${walDb.file}-shm`, { force: true });

  const report = inspectSessionDbs({ agCliDir, limit: 20, homeDir: home, now: () => NOW });
  assert.equal(report.sqlite.available, true);
  assert.equal(report.totalDbFiles, 4);
  assert.equal(report.inspected, 4);
  const byId = Object.fromEntries(report.sessions.map(s => [s.sessionId, s]));

  assert.equal(byId[sidNoTable].hasGenMetadata, false);
  assert.deepEqual(byId[sidNoTable].tables, ['other_table']);
  assert.equal(byId[sidNoTable].genMetadataRows, 0);
  assert.match(byId[sidNoTable].error, /gen_metadata/);

  assert.equal(byId[sidUnknown].hasGenMetadata, true);
  assert.equal(byId[sidUnknown].genMetadataRows, 2);
  assert.equal(byId[sidUnknown].decodedRows, 0);
  assert.equal(byId[sidUnknown].coverage.ttft, 0);
  const censusByKey = Object.fromEntries(report.fieldCensus.map(f => [`${f.path}:${f.type}`, f]));
  assert.equal(censusByKey['77:varint'].count, 2);
  assert.equal(censusByKey['88:message'].count, 2);
  assert.equal(censusByKey['88.3:varint'].count, 2);
  assert.equal(censusByKey['88.4:string'].count, 2);
  assert.equal(censusByKey['88.4:string'].minLen, 'opaque-field-value'.length);
  assert.equal(censusByKey['1.11.1:varint'].count, 1);

  assert.equal(byId[sidWalNoShm].hasWal, true);
  assert.ok(byId[sidWalNoShm].walSizeBytes > 0);
  assert.equal(byId[sidWalNoShm].hasShm, false);
  assert.equal(byId[sidWalNoShm].openMode, 'skipped-wal-no-shm');
  assert.equal(fs.existsSync(`${walDb.file}-shm`), false, 'inspecting WAL without SHM must not create -shm');

  const text = formatSessionDbReport(report);
  assert.match(text, /^agy 会话库体检报告\n/);
  assert.match(text, /skipped-wal-no-shm/);
  assert.match(text, /other_table/);
  assert.match(text, /88\.4/);

  // CLI end-to-end check with --limit and --json
  const cliPath = path.join(__dirname, 'cli.js');
  const cliText = execFileSync(process.execPath, [cliPath, 'console', 'sessiondb', '--limit', '2', '--cli-dir', agCliDir], { encoding: 'utf8' });
  assert.match(cliText, /agy 会话库体检报告/);
  assert.match(cliText, /检查最近 2 个/);
  const cliJson = JSON.parse(execFileSync(process.execPath, [cliPath, 'console', 'sessiondb', '--limit', '2', '--json', '--cli-dir', agCliDir], { encoding: 'utf8' }));
  assert.equal(cliJson.ok, true);
  assert.equal(cliJson.limit, 2);
  assert.equal(cliJson.inspected, 2);
});

test('inspectSessionDbs keeps prompt text, replies and emails out of both JSON and text reports', (t) => {
  if (!loadSqlite()) return t.skip('node:sqlite is not available in this Node.js');
  const { home, agCliDir } = tempHome(t);
  const sid = 'eeeeeeee-0000-4000-8000-000000000005';
  const promptSecret = 'TOP_SECRET_PROMPT_PHRASE_987654321';
  const replySecret = 'PRIVATE_ASSISTANT_REPLY_123456789';
  const emailSecret = 'private.owner@corp.example';

  const row = makeGenRow({
    steps: [3],
    label: `Custom ${promptSecret}`,
    rawModel: emailSecret,
    ttft: 1.1,
    stream: 2.2,
    extraTop: [pbText(99, promptSecret), pbBytes(98, pbText(2, replySecret))]
  });
  const { db } = writeSessionDb(agCliDir, sid, [row]);
  db.close();
  writeSessionTranscript(agCliDir, sid, [
    { type: 'USER_INPUT', created_at: new Date(NOW - 4000).toISOString(), content: `<USER_REQUEST>${promptSecret} ${emailSecret}</USER_REQUEST>` },
    { step_index: 3, created_at: new Date(NOW - 2000).toISOString(), input_tokens: 500, output_tokens: 150, text: replySecret }
  ]);

  const report = inspectSessionDbs({ agCliDir, homeDir: home, now: () => NOW });
  const jsonText = JSON.stringify(report);
  const plainText = formatSessionDbReport(report);
  for (const secret of [promptSecret, replySecret, emailSecret, home]) {
    assert.equal(jsonText.includes(secret), false, `JSON report must not include ${secret}`);
    assert.equal(plainText.includes(secret), false, `Text report must not include ${secret}`);
  }
  const f99 = report.fieldCensus.find(f => f.path === '99' && f.type === 'string');
  assert.ok(f99, 'unknown string field is still recorded in fieldCensus');
  assert.equal(f99.minLen, Buffer.byteLength(promptSecret, 'utf8'));
  assert.equal(f99.maxLen, Buffer.byteLength(promptSecret, 'utf8'));
});

test('sessionDb match counts and diagnostics check #7 handle full, half and zero matches', async (t) => {
  if (!loadSqlite()) return t.skip('node:sqlite is not available in this Node.js');
  const scenarios = [
    { name: 'all matched', dbSteps: [2, 4, 6, 8], expectedMatched: 4, expectedStatus: 'ok', expectedPct: 100 },
    { name: 'half matched', dbSteps: [2, 4], expectedMatched: 2, expectedStatus: 'warn', expectedPct: 50 },
    { name: 'none matched', dbSteps: [101, 102, 103, 104], expectedMatched: 0, expectedStatus: 'warn', expectedPct: 0 }
  ];

  for (const sc of scenarios) {
    const { home, agCliDir, stateDir } = tempHome(t);
    const sid = 'ffffffff-0000-4000-8000-000000000006';
    writeSessionTranscript(agCliDir, sid, [2, 4, 6, 8].map((step, i) => ({
      step_index: step,
      created_at: new Date(NOW - (4 - i) * 5000).toISOString(),
      input_tokens: 1000,
      cache_read_tokens: 2000,
      output_tokens: 300
    })));
    const { db } = writeSessionDb(
      agCliDir,
      sid,
      sc.dbSteps.map(step => makeGenRow({
        steps: [step],
        label: 'Gemini 3.8 Flash (High)',
        rawModel: 'MODEL_PLACEHOLDER_M18',
        ttft: 1.5,
        stream: 3,
        ctxMax: 1048576
      }))
    );
    db.close();

    const usage = createUsageStore({ agCliDir, stateDir, now: () => NOW });
    await usage.scan({ force: true });
    const st = usage.stats();
    assert.equal(st.sessionDb.steppedRequests, 4, `${sc.name}: steppedRequests`);
    assert.equal(st.sessionDb.matchedRequests, sc.expectedMatched, `${sc.name}: matchedRequests`);

    const diag = await collectDiagnostics({
      manager: manager(agCliDir),
      usage,
      stateDir,
      homeDir: home,
      now: () => NOW
    });
    const check = diag.checks.find(c => c.id === 'sessiondb');
    assert.ok(check, `${sc.name}: sessiondb check present`);
    assert.equal(check.status, sc.expectedStatus, `${sc.name}: check status`);
    assert.equal(check.value, `1 个会话 · 匹配 ${sc.expectedPct}% · 首字 ${sc.expectedPct}% · 速度 ${sc.expectedPct}%`, `${sc.name}: check value`);
    if (sc.expectedStatus === 'warn') {
      assert.match(check.hint, /node cli\.js console sessiondb/);
      assert.match(formatDiagnosticsReport(diag), /\[注意\] 会话库（首字与速度）：1 个会话 · 匹配/);
    } else {
      assert.equal(check.hint, '');
    }

    const inspect = inspectSessionDbs({ agCliDir, homeDir: home, now: () => NOW });
    assert.equal(inspect.summary.matching.steppedRequests, 4, `${sc.name}: inspect steppedRequests`);
    assert.equal(inspect.summary.matching.matchedRequests, sc.expectedMatched, `${sc.name}: inspect matchedRequests`);
    assert.deepEqual(inspect.summary.matching.transcriptStepRange, [2, 8]);
    assert.deepEqual(inspect.summary.matching.dbStepRange, [sc.dbSteps[0], sc.dbSteps[sc.dbSteps.length - 1]]);
  }
});
