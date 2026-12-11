'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const vm = require('vm');
const zlib = require('zlib');
const { execFileSync } = require('child_process');
const {
  getCliAccountUiLockFilePath,
  getCliAccountUiTokenFilePath,
  getCliAccountUiLogFilePath,
  readRunningCliAccountUiServer,
  renderCliAccountHtml,
  rotateCliAccountUiToken,
  startCliAccountUiServer,
  getConsoleStatus,
  startConsoleInBackground,
  stopRunningConsole
} = require('./meter-cli-account-ui');

function request(port, route, { token = null, cookie = null, method = 'GET', body = null, origin = true, hostHeader = null, headers: extra = {} } = {}) {
  return new Promise((resolve, reject) => {
    const headers = { ...extra };
    if (token) headers['X-AGY-Panel-Token'] = token;
    if (cookie) headers.Cookie = cookie;
    if (hostHeader) headers.Host = `${hostHeader}:${port}`;
    if (method === 'POST') {
      headers['Content-Type'] = 'application/json';
      if (origin) headers.Origin = `http://127.0.0.1:${port}`;
    }
    const req = http.request({ host: '127.0.0.1', port, path: route, method, headers }, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => {
        const buffer = Buffer.concat(chunks);
        const raw = buffer.toString('utf8');
        let parsed = null;
        try { parsed = JSON.parse(raw); } catch {}
        resolve({ status: response.statusCode, headers: response.headers, buffer, raw, body: parsed });
      });
    });
    req.on('error', reject);
    req.end(body === null ? undefined : JSON.stringify(body));
  });
}
const requestJson = request;

function cookieFrom(response) {
  const header = [].concat(response.headers['set-cookie'] || [])[0] || '';
  return header.split(';')[0];
}

function minimalManager(extra = {}) {
  return {
    getOverview: () => ({ ok: true, accounts: [], runningProcesses: [], canSwitch: true }),
    getUsage: async () => ({ ok: true, totals: {} }),
    ...extra
  };
}

test('agy console requires a session and wires account actions without exposing credentials', async (t) => {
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
    manager,
    routingAutoStart: false
  });
  t.after(() => service.close());

  const page = await request(service.port, '/');
  assert.equal(page.status, 200);
  assert.match(page.raw, /agy 管理台/);
  assert.doesNotMatch(page.raw, new RegExp(accessToken));
  assert.match(String(page.headers['content-security-policy']), /script-src 'self'/);
  assert.equal(page.headers['cache-control'], 'no-store');

  assert.equal((await request(service.port, '/api/accounts')).status, 401);
  assert.equal((await request(service.port, '/api/state')).status, 401);
  assert.deepEqual((await request(service.port, '/api/session')).body, { ok: true, authenticated: false });

  const accounts = await request(service.port, '/api/accounts', { token: accessToken });
  assert.equal(accounts.status, 200);
  assert.equal(accounts.body.scope, 'agy-cli');
  assert.doesNotMatch(accounts.raw, /refresh_token|access_token/);

  const state = await request(service.port, '/api/state', { token: accessToken });
  assert.equal(state.status, 200);
  assert.equal(state.body.overview.activeAccountId, 'acct_current');
  assert.equal(state.body.server.kind, 'agy-cli-account-ui');
  assert.ok(state.body.routing.policy);
  assert.doesNotMatch(state.raw, new RegExp(accessToken));

  const usage = await request(service.port, '/api/usage?period=month', { token: accessToken });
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
    const response = await request(service.port, route, { token: accessToken });
    assert.equal(response.status, 200);
    assert.match(response.raw, new RegExp(String(expected).replace('.', '\\.')));
  }

  for (const [route, body, expected] of [
    ['/api/accounts/import-current', {}, 'import'],
    ['/api/accounts/refresh', {}, 'refresh'],
    ['/api/accounts/switch', { accountId: 'acct_other' }, 'switch:acct_other'],
    ['/api/accounts/remove', { accountId: 'acct_other' }, 'remove:acct_other'],
    ['/api/config', { model: 'model-1', agentMode: 'plan' }, 'config:model-1'],
    ['/api/context', { model: 'model-1', mode: 'fixed', limitTokens: '128K' }, 'context:model-1'],
    ['/api/sessions/export', { sessionId: '11111111-2222-3333-4444-555555555555', format: 'md' }, 'export:11111111-2222-3333-4444-555555555555:md']
  ]) {
    const response = await request(service.port, route, { token: accessToken, method: 'POST', body });
    assert.equal(response.status, 200, route);
    assert.equal(calls.at(-1), expected);
  }

  // Scripts send the key in a header, which browsers cannot do cross-site, so no Origin is needed.
  const scripted = await request(service.port, '/api/accounts/refresh', { token: accessToken, method: 'POST', body: {}, origin: false });
  assert.equal(scripted.status, 200);

  assert.equal(fs.statSync(getCliAccountUiLockFilePath(stateDir)).mode & 0o777, 0o600);
  assert.equal(fs.statSync(getCliAccountUiTokenFilePath(stateDir)).mode & 0o777, 0o600);
});

test('agy console trades the access key for an HttpOnly cookie and serves hashed cacheable assets', async (t) => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-account-ui-cookie-'));
  t.after(() => fs.rmSync(stateDir, { recursive: true, force: true }));
  const accessToken = 'cookie.key.1234';
  let refreshes = 0;
  const service = await startCliAccountUiServer({
    host: '127.0.0.1', port: 0, noOpen: true, stateDir, accessToken, routingAutoStart: false,
    manager: minimalManager({ refreshActiveQuota: async () => { refreshes++; return { ok: true, accounts: [] }; } })
  });
  t.after(() => service.close());

  // The key in the address bar becomes a cookie and is removed from the URL.
  const redirect = await request(service.port, `/?key=${encodeURIComponent(accessToken)}`);
  assert.equal(redirect.status, 302);
  assert.equal(redirect.headers.location, '/');
  const setCookie = [].concat(redirect.headers['set-cookie'])[0];
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /SameSite=Strict/);
  assert.match(setCookie, /Max-Age=2592000/);
  assert.doesNotMatch(setCookie, new RegExp(accessToken.replace(/\./g, '\\.')));
  const cookie = cookieFrom(redirect);

  const rejected = await request(service.port, '/?key=wrong-key-1234');
  assert.equal(rejected.status, 200);
  assert.match(rejected.raw, /data-key-state="rejected"/);

  assert.equal((await request(service.port, '/api/session', { cookie })).body.authenticated, true);
  const state = await request(service.port, '/api/state', { cookie });
  assert.equal(state.status, 200);
  assert.equal(state.body.ok, true);

  // Cookie requests that change something must come from the console page itself.
  assert.equal((await request(service.port, '/api/accounts/refresh', { cookie, method: 'POST', body: {}, origin: false })).status, 403);
  assert.equal((await request(service.port, '/api/accounts/refresh', { cookie, method: 'POST', body: {} })).status, 200);
  assert.equal(refreshes, 1);

  // The page is a shell without inline scripts; its assets are hashed, gzip-encoded and cacheable.
  const page = await request(service.port, '/', { cookie });
  assert.doesNotMatch(page.raw, /<script>[^<]/);
  assert.doesNotMatch(page.raw, /\son[a-z]+="/);
  for (const id of ['accounts', 'routing', 'usage', 'sessions', 'config', 'terminal', 'system']) {
    assert.match(page.raw, new RegExp(`data-page="${id}"`));
  }
  assert.match(page.raw, /data-form="unlock"/);
  const jsPath = page.raw.match(/src="(\/assets\/console-[0-9a-f]{12}\.js)"/)?.[1];
  const cssPath = page.raw.match(/href="(\/assets\/console-[0-9a-f]{12}\.css)"/)?.[1];
  assert.ok(jsPath && cssPath, 'page links hashed assets');
  const js = await request(service.port, jsPath, { headers: { 'Accept-Encoding': 'gzip' } });
  assert.equal(js.status, 200);
  assert.equal(js.headers['content-encoding'], 'gzip');
  assert.match(js.headers['cache-control'], /immutable/);
  const script = zlib.gunzipSync(js.buffer).toString('utf8');
  assert.doesNotThrow(() => new vm.Script(script), 'console script compiles');
  assert.doesNotMatch(script, new RegExp(accessToken.replace(/\./g, '\\.')));
  assert.equal((await request(service.port, jsPath, { headers: { 'If-None-Match': js.headers.etag } })).status, 304);
  const css = await request(service.port, cssPath);
  assert.equal(css.status, 200);
  assert.match(css.headers['content-type'], /text\/css/);
  assert.equal((await request(service.port, '/favicon.svg')).status, 200);
  assert.equal((await request(service.port, '/favicon.ico')).status, 204);
  assert.equal((await request(service.port, '/assets/console-000000000000.js')).status, 404);

  const status = await request(service.port, '/api/status');
  assert.equal(status.status, 200);
  assert.equal(status.body.kind, 'agy-cli-account-ui');
  assert.equal(Object.hasOwn(status.body, 'accessToken'), false);
  assert.equal(Object.hasOwn(status.body, 'lanUrls'), false);

  const logout = await request(service.port, '/api/session/logout', { cookie, method: 'POST', body: {} });
  assert.equal(logout.status, 200);
  assert.match([].concat(logout.headers['set-cookie'])[0], /Max-Age=0/);
});

test('agy console unlock form checks the origin, limits failed attempts and follows key rotation', async (t) => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-account-ui-unlock-'));
  t.after(() => fs.rmSync(stateDir, { recursive: true, force: true }));
  const accessToken = 'unlock.key.1234';
  const service = await startCliAccountUiServer({ host: '127.0.0.1', port: 0, noOpen: true, stateDir, accessToken, manager: minimalManager(), routingAutoStart: false });
  t.after(() => service.close());

  assert.equal((await request(service.port, '/api/session', { method: 'POST', body: { key: accessToken }, origin: false })).status, 403);
  const unlocked = await request(service.port, '/api/session', { method: 'POST', body: { key: accessToken } });
  assert.equal(unlocked.status, 200);
  const cookie = cookieFrom(unlocked);
  assert.equal((await request(service.port, '/api/state', { cookie })).status, 200);

  // A new key ends every session signed in with the old one.
  const nextKey = rotateCliAccountUiToken(stateDir);
  let rotated = false;
  for (let i = 0; i < 40 && !rotated; i++) {
    await new Promise(resolve => setTimeout(resolve, 150));
    rotated = (await request(service.port, '/api/state', { cookie })).status === 401;
  }
  assert.equal(rotated, true, 'old cookie stops working after rotation');
  assert.equal((await request(service.port, '/api/state', { token: nextKey })).status, 200);

  for (let i = 0; i < 10; i++) {
    const failed = await request(service.port, '/api/session', { method: 'POST', body: { key: `wrong-key-${i}` } });
    assert.equal(failed.status, 401);
    assert.equal(failed.body.code, 'INVALID_KEY');
  }
  assert.equal((await request(service.port, '/api/session', { method: 'POST', body: { key: nextKey } })).status, 429);
});

test('every API path the console page calls is served', async (t) => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-account-ui-routes-'));
  t.after(() => fs.rmSync(stateDir, { recursive: true, force: true }));
  const service = await startCliAccountUiServer({ host: '127.0.0.1', port: 0, noOpen: true, stateDir, manager: minimalManager(), routingAutoStart: false });
  t.after(() => service.close());
  const { script } = require('./meter-cli-management-view');
  const used = [...new Set([...script.matchAll(/['`](\/api\/[a-z][a-z/-]*)['`?]/g)].map(m => m[1]))];
  assert.ok(used.length > 30, `found ${used.length} API paths in the page script`);
  const served = new Set(service.routes.map(key => key.split(' ')[1]));
  for (const handled of ['/api/session', '/api/status', '/api/events']) served.add(handled);
  assert.deepEqual(used.filter(p => !served.has(p)), []);
});

test('agy console allows one instance per state directory', async (t) => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-account-ui-single-'));
  t.after(() => fs.rmSync(stateDir, { recursive: true, force: true }));
  const first = await startCliAccountUiServer({ host: '127.0.0.1', port: 0, noOpen: true, stateDir, manager: minimalManager(), routingAutoStart: false });
  t.after(() => first.close());
  assert.equal(readRunningCliAccountUiServer(stateDir).port, first.port);

  const reused = await startCliAccountUiServer({ host: '127.0.0.1', noOpen: true, stateDir, manager: minimalManager(), routingAutoStart: false });
  assert.equal(reused.reused, true);
  assert.equal(reused.port, first.port);

  await assert.rejects(
    startCliAccountUiServer({ host: '127.0.0.1', port: first.port + 1, noOpen: true, stateDir, manager: minimalManager(), routingAutoStart: false }),
    err => err.code === 'CONSOLE_RUNNING' && /console restart/.test(err.message)
  );

  const status = await getConsoleStatus({ stateDir });
  assert.equal(status.running, true);
  assert.equal(status.port, first.port);
  assert.equal(status.baseUrl, `http://127.0.0.1:${first.port}/`);

  first.close();
  assert.equal(readRunningCliAccountUiServer(stateDir), null);
  assert.equal((await getConsoleStatus({ stateDir })).running, false);
  assert.deepEqual(await stopRunningConsole({ stateDir }), { ok: true, wasRunning: false });
});

test('node cli.js console starts in the background, reports status and stops', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-console-bg-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const stateDir = path.join(root, 'state');
  const dirs = ['--state-dir', stateDir, '--cli-dir', path.join(root, 'cli'), '--ag-dir', path.join(root, 'ag')];
  const cli = path.join(__dirname, 'cli.js');
  const env = { ...process.env, AG_NO_BROWSER_OPEN: '1' };

  const port = await new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => { const { port: free } = probe.address(); probe.close(() => resolve(free)); });
  });
  const info = await startConsoleInBackground({
    stateDir,
    args: [cli, 'console', '--foreground', '--no-open', '--port', String(port), ...dirs],
    env: { AG_CONSOLE_BACKGROUND: '1', AG_NO_BROWSER_OPEN: '1' }
  });
  t.after(() => { try { process.kill(info.pid); } catch {} });
  assert.equal(info.running, true);
  assert.equal(info.started, true);
  assert.notEqual(info.pid, process.pid);
  assert.match(info.url, /\?key=/);

  const status = JSON.parse(execFileSync(process.execPath, [cli, 'console', 'status', '--json', ...dirs], { env, encoding: 'utf8' }));
  assert.equal(status.running, true);
  assert.equal(status.pid, info.pid);
  assert.equal(Object.hasOwn(status, 'accessToken'), false);
  assert.doesNotMatch(JSON.stringify(status), /key=/);

  // The background process writes to the log file, never the access key.
  const log = fs.readFileSync(getCliAccountUiLogFilePath(stateDir), 'utf8');
  assert.match(log, /管理台已启动/);
  assert.doesNotMatch(log, new RegExp(info.accessToken.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')));
  assert.equal(fs.statSync(getCliAccountUiLogFilePath(stateDir)).mode & 0o777, 0o600);

  const stopped = execFileSync(process.execPath, [cli, 'console', 'stop', ...dirs], { env, encoding: 'utf8' });
  assert.match(stopped, /已停止/);
  assert.equal(readRunningCliAccountUiServer(stateDir), null);
  assert.equal((await getConsoleStatus({ stateDir })).running, false);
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
