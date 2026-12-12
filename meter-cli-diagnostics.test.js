'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { collectDiagnostics, formatDiagnosticsReport, maskEmail, nodeVersionOk } = require('./meter-cli-diagnostics');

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
