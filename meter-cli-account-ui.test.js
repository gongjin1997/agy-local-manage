'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const vm = require('vm');
const {
  getCliAccountUiLockFilePath,
  getCliAccountUiTokenFilePath,
  renderCliAccountHtml,
  startCliAccountUiServer
} = require('./meter-cli-account-ui');

function requestJson(port, route, { token = null, method = 'GET', body = null, origin = true, hostHeader = null } = {}) {
  return new Promise((resolve, reject) => {
    const headers = {};
    if (token) headers['X-AGY-Panel-Token'] = token;
    if (hostHeader) headers.Host = `${hostHeader}:${port}`;
    if (method === 'POST') {
      headers['Content-Type'] = 'application/json';
      if (origin) headers.Origin = `http://127.0.0.1:${port}`;
    }
    const request = http.request({ host: '127.0.0.1', port, path: route, method, headers }, response => {
      let raw = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { raw += chunk; });
      response.on('end', () => {
        let parsed = null;
        try { parsed = JSON.parse(raw); } catch {}
        resolve({ status: response.statusCode, headers: response.headers, raw, body: parsed });
      });
    });
    request.on('error', reject);
    request.end(body === null ? undefined : JSON.stringify(body));
  });
}

test('agy CLI account UI requires an access key and wires account actions without exposing credentials', async (t) => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-account-ui-'));
  t.after(() => fs.rmSync(stateDir, { recursive: true, force: true }));
  const accessToken = 'key.1234';
  const calls = [];
  const overview = {
    ok: true,
    scope: 'agy-cli',
    activeAccountEmail: 'current@example.com',
    activeAccountId: 'acct_current',
    currentAccountSaved: true,
    accountCount: 1,
    canSwitch: true,
    runningProcesses: [],
    accounts: [{
      accountId: 'acct_current',
      email: 'current@example.com',
      isActive: true,
      hasCredential: true,
      quota: { updatedAtMs: Date.now(), groups: [] }
    }]
  };
  const manager = {
    getOverview: () => overview,
    getUsage: async period => ({ ok: true, period, totals: { totalTokens: 100, inputTokens: 60, cacheTokens: 30, outputTokens: 10 } }),
    getSessions: () => ({ ok: true, sessionCount: 1, sessions: [{ shortId: 'session1', sessionId: '11111111-2222-3333-4444-555555555555' }] }),
    getSessionDetail: id => ({ ok: true, sessionId: id, shortId: '11111111', turns: [{ turnIndex: 1, preview: 'hi' }] }),
    exportSession: async body => { calls.push(`export:${body.sessionId}:${body.format}`); return { ok: true, format: body.format || 'md', suggestedFilename: 'chat.md', content: '# chat', exportedTurns: 1 }; },
    getModels: async () => ({ ok: true, models: [{ id: 'model-1', label: 'Model One' }] }),
    getConfig: () => ({ ok: true, model: 'Model One', agentMode: 'plan' }),
    getRuntime: async () => ({ ok: true, version: '1.5.27', processes: [] }),
    getSystemInfo: async () => ({ ok: true, panelVersion: '1.0.0', paths: {} }),
    importCurrentAccount: async () => { calls.push('import'); return overview; },
    refreshActiveQuota: async () => { calls.push('refresh'); return overview; },
    switchAccount: async id => { calls.push(`switch:${id}`); return overview; },
    removeAccount: async id => { calls.push(`remove:${id}`); return overview; },
    updateConfig: async value => { calls.push(`config:${value.model}`); return { ok: true, ...value }; },
    updateContextPreference: async value => { calls.push(`context:${value.model}`); return { ok: true, ...value }; }
  };
  const service = await startCliAccountUiServer({
    host: '127.0.0.1',
    port: 0,
    noOpen: true,
    stateDir,
    accessToken,
    manager
  });
  t.after(() => service.close());

  const page = await requestJson(service.port, '/');
  assert.equal(page.status, 200);
  assert.match(page.raw, /agy CLI 管理台/);
  assert.match(page.raw, /账号管理与切换/);
  assert.match(page.raw, /账号池/);
  assert.doesNotMatch(page.raw, new RegExp(accessToken));

  const denied = await requestJson(service.port, '/api/accounts');
  assert.equal(denied.status, 401);

  const accounts = await requestJson(service.port, '/api/accounts', { token: accessToken });
  assert.equal(accounts.status, 200);
  assert.equal(accounts.body.scope, 'agy-cli');
  assert.doesNotMatch(accounts.raw, /refresh_token|access_token/);

  const usage = await requestJson(service.port, '/api/usage?period=month', { token: accessToken });
  assert.equal(usage.status, 200);
  assert.equal(usage.body.period, 'month');

  for (const [route, expected] of [
    ['/api/sessions', 1],
    ['/api/sessions/detail?sessionId=11111111-2222-3333-4444-555555555555', '11111111'],
    ['/api/models', 1],
    ['/api/config', 'Model One'],
    ['/api/runtime', '1.5.27'],
    ['/api/system', '1.0.0']
  ]) {
    const response = await requestJson(service.port, route, { token: accessToken });
    assert.equal(response.status, 200);
    assert.match(response.raw, new RegExp(String(expected).replace('.', '\\.')));
  }

  const csrfBlocked = await requestJson(service.port, '/api/accounts/import-current', {
    token: accessToken,
    method: 'POST',
    body: {},
    origin: false
  });
  assert.equal(csrfBlocked.status, 403);

  for (const [route, body, expected] of [
    ['/api/accounts/import-current', {}, 'import'],
    ['/api/accounts/refresh', {}, 'refresh'],
    ['/api/accounts/switch', { accountId: 'acct_other' }, 'switch:acct_other'],
    ['/api/accounts/remove', { accountId: 'acct_other' }, 'remove:acct_other'],
    ['/api/config', { model: 'model-1', agentMode: 'plan' }, 'config:model-1'],
    ['/api/context', { model: 'model-1', mode: 'fixed', limitTokens: '128K' }, 'context:model-1'],
    ['/api/sessions/export', { sessionId: '11111111-2222-3333-4444-555555555555', format: 'md' }, 'export:11111111-2222-3333-4444-555555555555:md']
  ]) {
    const response = await requestJson(service.port, route, { token: accessToken, method: 'POST', body });
    assert.equal(response.status, 200);
    assert.equal(calls.at(-1), expected);
  }

  assert.equal(fs.statSync(getCliAccountUiLockFilePath(stateDir)).mode & 0o777, 0o600);
  assert.equal(fs.statSync(getCliAccountUiTokenFilePath(stateDir)).mode & 0o777, 0o600);
});

test('agy CLI account UI renders responsive management controls and exposes only a minimal public status probe', async (t) => {
  const html = renderCliAccountHtml();
  assert.match(html, /id="unlock-form"/);
  assert.match(html, /id="save-current"/);
  assert.match(html, /data-action="switch"/);
  assert.match(html, /@media \(max-width: 620px\)/);
  assert.match(html, /applyTheme\(localStorage\.getItem\('agy-account-ui-theme-v2'\) \|\| 'light'\)/);
  assert.match(html, /账号管理与切换/);
  assert.match(html, /data-page-view="overview"/);
  assert.match(html, /data-page-view="logs"/);
  assert.match(html, /data-page-view="accounts"/);
  assert.match(html, /data-page-view="routing"/);
  assert.match(html, /data-page-view="sessions"/);
  assert.match(html, /data-page-view="usage"/);
  assert.match(html, /data-page-view="models"/);
  assert.match(html, /data-page-view="system"/);
  assert.doesNotMatch(html, /side-link:not\(\.active\):nth-of-type/);
  assert.match(html, /id="confirm-dialog"/);
  assert.doesNotMatch(html, /\bwindow\.confirm\s*\(|\bconfirm\s*\(/);
  const inlineScript = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] || '';
  assert.doesNotThrow(() => new vm.Script(inlineScript), '内联管理台脚本必须保持有效 JavaScript');
  assert.doesNotMatch(html, /会话实时看板/);

  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-account-ui-status-'));
  t.after(() => fs.rmSync(stateDir, { recursive: true, force: true }));
  const manager = {
    getOverview: () => ({ ok: true, accounts: [], runningProcesses: [] }),
    getUsage: async () => ({ ok: true, totals: {} })
  };
  const service = await startCliAccountUiServer({ host: '127.0.0.1', port: 0, noOpen: true, stateDir, manager });
  t.after(() => service.close());
  const status = await requestJson(service.port, '/api/status');
  assert.equal(status.status, 200);
  assert.equal(status.body.kind, 'agy-cli-account-ui');
  assert.equal(Object.hasOwn(status.body, 'accessToken'), false);
  const favicon = await requestJson(service.port, '/favicon.ico');
  assert.equal(favicon.status, 204);
});

test('agy CLI account UI wildcard listener accepts 0.0.0.0 and private IPv4 Host headers', async (t) => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-account-ui-host-'));
  t.after(() => fs.rmSync(stateDir, { recursive: true, force: true }));
  const manager = {
    getOverview: () => ({ ok: true, accounts: [], runningProcesses: [] }),
    getUsage: async () => ({ ok: true, totals: {} })
  };
  const service = await startCliAccountUiServer({
    host: '0.0.0.0',
    port: 0,
    noOpen: true,
    stateDir,
    manager
  });
  t.after(() => service.close());
  assert.equal((await requestJson(service.port, '/api/status', { hostHeader: '0.0.0.0' })).status, 200);
  assert.equal((await requestJson(service.port, '/api/status', { hostHeader: '192.168.2.162' })).status, 200);
  assert.equal((await requestJson(service.port, '/api/status', { hostHeader: 'public.example' })).status, 400);
});

test('agy CLI account UI serves authenticated SSE /api/events and control-plane endpoints', async (t) => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-account-ui-sse-'));
  t.after(() => fs.rmSync(stateDir, { recursive: true, force: true }));
  const token = 'ssekey.1234';
  const manager = {
    getOverview: () => ({ ok: true, accounts: [], runningProcesses: [] }),
    getQuotaFleet: () => ({ ok: true, summary: { total: 0 }, lanes: [] }),
    getLiveTelemetry: async () => ({ ok: true, summary: { requests: 0 }, buckets: [], recentRequests: [], inFlight: { activeSessionCount: 0, processCount: 0 } }),
    getRuntime: async () => ({ ok: true, version: '1.5.28', processes: [], adapter: {} }),
    getSystemInfo: async () => ({ ok: true, panelVersion: '1.0.16', paths: {} }),
    updateAccountPolicy: async (id, body) => ({ ok: true, accounts: [], policyId: id, disabled: body.disabled }),
    batchAccountsAction: async body => ({ ok: true, action: body.action, total: 1, succeeded: 1, failed: 0, overview: { ok: true, accounts: [] } })
  };
  const service = await startCliAccountUiServer({ host: '127.0.0.1', port: 0, noOpen: true, stateDir, accessToken: token, manager });
  t.after(() => service.close());

  assert.equal((await requestJson(service.port, '/api/events')).status, 401);
  assert.equal((await requestJson(service.port, '/api/quota/fleet', { token })).status, 200);
  assert.equal((await requestJson(service.port, '/api/telemetry/live?window=180', { token })).status, 200);
  assert.equal((await requestJson(service.port, '/api/logs', { token })).status, 200);
  assert.equal((await requestJson(service.port, '/api/health/diagnostics', { token })).status, 200);
  assert.equal((await requestJson(service.port, '/api/accounts/policy', { token, method: 'POST', body: { accountId: 'acct_1', disabled: true } })).status, 200);
  assert.equal((await requestJson(service.port, '/api/accounts/batch', { token, method: 'POST', body: { action: 'enable', accountIds: ['acct_1'] } })).status, 200);

  // Verify live SSE stream returns connected event
  const sseFrame = await new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1', port: service.port, path: '/api/events', method: 'GET',
      headers: { 'X-AGY-Panel-Token': token }
    }, res => {
      assert.equal(res.statusCode, 200);
      assert.match(String(res.headers['content-type'] || ''), /text\/event-stream/);
      res.setEncoding('utf8');
      res.once('data', chunk => { req.destroy(); resolve(chunk); });
    });
    req.on('error', err => { if (err.code !== 'ECONNRESET') reject(err); });
    req.end();
  });
  assert.match(sseFrame, /event: connected/);
});

test('agy CLI account UI exposes authenticated routing, forecast, attribution and alerts routes', async (t) => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-account-ui-routing-'));
  t.after(() => fs.rmSync(stateDir, { recursive: true, force: true }));
  const token = 'rtkey.5678';
  let activeId = 'acct_a';
  const makeOverview = () => ({
    ok: true,
    scope: 'agy-cli',
    activeAccountId: activeId,
    activeAccountEmail: activeId === 'acct_a' ? 'a@example.test' : 'b@example.test',
    currentAccountSaved: true,
    canSwitch: false,
    runningProcesses: [{ pid: 9001, name: 'agy', cwd: '/tmp/proj' }],
    accounts: [
      {
        accountId: 'acct_a', email: 'a@example.test', isActive: activeId === 'acct_a', hasCredential: true,
        healthState: 'warning', effectiveScore: 12, priority: 50, weight: 10,
        quota: { updatedAtMs: Date.now(), groups: [{ name: 'Gemini Models', buckets: [{ windowKey: '5h', remainingFraction: 0.05, effectiveFraction: 0.05, resetTime: new Date(Date.now() + 3600000).toISOString() }] }] }
      },
      {
        accountId: 'acct_b', email: 'b@example.test', isActive: activeId === 'acct_b', hasCredential: true,
        healthState: 'healthy', effectiveScore: 90, priority: 60, weight: 10,
        quota: { updatedAtMs: Date.now(), groups: [{ name: 'Gemini Models', buckets: [{ windowKey: '5h', remainingFraction: 0.9, effectiveFraction: 0.9, resetTime: new Date(Date.now() + 7200000).toISOString() }] }] }
      }
    ]
  });
  const manager = {
    getOverview: () => makeOverview(),
    getSessions: () => ({ ok: true, sessions: [{ sessionId: 's1', shortId: 's1', title: 'Demo Session', cwd: '/tmp/proj', status: 'active', lastActiveMs: Date.now() }] }),
    refreshActiveQuota: async () => makeOverview(),
    switchAccount: async id => { activeId = id; return makeOverview(); }
  };
  const service = await startCliAccountUiServer({
    host: '127.0.0.1', port: 0, noOpen: true, stateDir, accessToken: token, manager, routingAutoStart: false
  });
  t.after(() => service.close());

  assert.equal((await requestJson(service.port, '/api/routing')).status, 401);
  const rt = await requestJson(service.port, '/api/routing', { token });
  assert.equal(rt.status, 200);
  assert.equal(rt.body.decision.action, 'switch');
  assert.equal(rt.body.decision.target.accountId, 'acct_b');
  assert.equal(rt.body.busy.processCount, 1);

  assert.equal((await requestJson(service.port, '/api/insights/forecast', { token })).status, 200);
  assert.equal((await requestJson(service.port, '/api/insights/attribution?period=today', { token })).status, 200);
  const alerts = await requestJson(service.port, '/api/alerts', { token });
  assert.equal(alerts.status, 200);
  assert.ok(Array.isArray(alerts.body.items));

  const pol = await requestJson(service.port, '/api/routing/policy', { token, method: 'POST', body: { mode: 'auto', switchBelowPct: 15 } });
  assert.equal(pol.status, 200);
  assert.equal(pol.body.policy.mode, 'auto');
  assert.equal(pol.body.policy.switchBelowPct, 15);

  const sched = await requestJson(service.port, '/api/routing/schedule', { token, method: 'POST', body: { accountId: 'acct_b', reason: 'test' } });
  assert.equal(sched.status, 200);
  assert.equal(sched.body.applied, false);
  assert.equal(sched.body.state.pendingSwitch.accountId, 'acct_b');

  const hist = await requestJson(service.port, '/api/routing/history?limit=20', { token });
  assert.equal(hist.status, 200);
  assert.ok(hist.body.decisions.length >= 1);

  const cancel = await requestJson(service.port, '/api/routing/cancel', { token, method: 'POST', body: {} });
  assert.equal(cancel.status, 200);
  assert.equal(cancel.body.pendingSwitch, null);

  const run = await requestJson(service.port, '/api/routing/run', { token, method: 'POST', body: {} });
  assert.equal(run.status, 200);
});
