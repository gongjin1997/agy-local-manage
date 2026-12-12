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
    ownChildPids: new Set(),
    getOverview: () => ({ ok: true, accounts: [], activeAccountId: null, activeAccountEmail: null }),
    getAgySettings: () => ({ ok: true, model: null, agentMode: null }),
    ...extra
  };
}

/** A manager with two saved accounts; a is active with little Gemini quota left. */
function fakeManager(calls, extra = {}) {
  const accounts = [
    { accountId: 'acct_a', email: 'a@example.com', isActive: true, saved: true, excluded: false, quotaUpdatedAtMs: Date.now(), windows: {}, pools: { gemini: { frac: 0.04, window: '5h', resetAtMs: null, estimated: false }, thirdParty: null }, quotaError: null },
    { accountId: 'acct_b', email: 'b@example.com', isActive: false, saved: true, excluded: false, quotaUpdatedAtMs: Date.now(), windows: {}, pools: { gemini: { frac: 0.9, window: '7d', resetAtMs: null, estimated: false }, thirdParty: null }, quotaError: null }
  ];
  const overview = () => ({
    ok: true,
    activeAccountId: accounts.find(a => a.isActive)?.accountId || null,
    activeAccountEmail: accounts.find(a => a.isActive)?.email || null,
    currentAccountSaved: true,
    accountCount: accounts.length,
    accounts: accounts.map(a => ({ ...a }))
  });
  return {
    ownChildPids: new Set(),
    getOverview: overview,
    importCurrentAccount: async () => { calls.push('import'); return overview(); },
    refreshActiveQuota: async () => { calls.push('refresh:active'); return overview(); },
    refreshAccount: async (id) => { calls.push(`refresh:${id}`); return overview(); },
    refreshAll: async () => { calls.push('refresh:all'); return { ok: true, results: [{ accountId: 'acct_a', ok: true }], overview: overview() }; },
    removeAccount: async (id) => { calls.push(`remove:${id}`); return overview(); },
    setExcluded: async (id, value) => { calls.push(`exclude:${id}:${value}`); return overview(); },
    switchAccount: async (id) => {
      calls.push(`switch:${id}`);
      for (const a of accounts) a.isActive = a.accountId === id;
      return overview();
    },
    startLogin: () => { calls.push('login:start'); return { ok: true, id: 'login-1', phase: 'starting' }; },
    loginState: id => ({ ok: true, id, phase: 'awaiting-code', url: 'https://accounts.google.com/o/oauth2/auth?x=1' }),
    finishLogin: (id, code) => { calls.push(`login:finish:${code}`); return { ok: true, id, phase: 'verifying' }; },
    cancelLogin: (id) => { calls.push('login:cancel'); return { ok: true, id, phase: 'cancelled' }; },
    getAgySettings: () => ({ ok: true, settingsPath: '/home/u/.gemini/antigravity-cli/settings.json', model: 'Gemini 3 Pro', agentMode: 'plan' }),
    getModels: async () => ({ ok: true, models: [{ id: 'gemini-3-pro', label: 'Gemini 3 Pro', pool: 'gemini' }] }),
    updateAgySettings: async (body) => { calls.push(`settings:${body.model || ''}:${body.agentMode || ''}`); return { ok: true, model: body.model || 'Gemini 3 Pro', agentMode: body.agentMode || 'plan' }; },
    getRuntime: async () => ({ ok: true, executable: '/usr/bin/agy', version: 'agy 1.14.2' }),
    agyPaths: () => ({ launch: '/usr/bin/agy', real: '/usr/bin/agy' }),
    agyEnv: () => ({}),
    ...extra
  };
}

test('agy console requires a session and wires account actions without exposing credentials', async (t) => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-account-ui-'));
  t.after(() => fs.rmSync(stateDir, { recursive: true, force: true }));
  const accessToken = 'key.1234';
  const calls = [];
  const service = await startCliAccountUiServer({
    host: '127.0.0.1', port: 0, noOpen: true, stateDir, accessToken, autoSwitch: false,
    manager: fakeManager(calls),
    listProcesses: () => [],
    scanSessions: () => []
  });
  t.after(() => service.close());

  const page = await request(service.port, '/');
  assert.equal(page.status, 200);
  assert.match(page.raw, /agy 控制台/);
  assert.doesNotMatch(page.raw, new RegExp(accessToken));
  assert.match(String(page.headers['content-security-policy']), /script-src 'self'/);
  assert.equal(page.headers['cache-control'], 'no-store');

  assert.equal((await request(service.port, '/api/state')).status, 401);
  assert.equal((await request(service.port, '/api/processes')).status, 401);
  assert.deepEqual((await request(service.port, '/api/session')).body, { ok: true, authenticated: false });

  const state = await request(service.port, '/api/state', { token: accessToken });
  assert.equal(state.status, 200);
  assert.equal(state.body.overview.activeAccountId, 'acct_a');
  assert.equal(state.body.server.kind, 'agy-cli-account-ui');
  assert.equal(state.body.server.home, os.homedir());
  assert.equal(state.body.switch.pool, 'gemini');
  assert.equal(state.body.switch.recommendation.accountId, 'acct_b');
  assert.equal(state.body.processes.total, 0);
  assert.doesNotMatch(state.raw, new RegExp(accessToken));
  assert.doesNotMatch(state.raw, /refresh_token|access_token/);

  const usage = await request(service.port, '/api/usage?range=month', { token: accessToken });
  assert.equal(usage.status, 200);
  assert.equal(usage.body.range, 'month');
  assert.equal(usage.body.totals.requests, 0, 'a manager without an agy directory reads no transcripts');

  for (const [route, body, expected] of [
    ['/api/accounts/import-current', {}, 'import'],
    ['/api/accounts/refresh', { accountId: 'acct_b' }, 'refresh:acct_b'],
    ['/api/accounts/refresh', { all: true }, 'refresh:all'],
    ['/api/accounts/exclude', { accountId: 'acct_b', excluded: true }, 'exclude:acct_b:true'],
    ['/api/accounts/remove', { accountId: 'acct_b' }, 'remove:acct_b'],
    ['/api/accounts/login/start', {}, 'login:start'],
    ['/api/accounts/login/finish', { id: 'login-1', code: 'abcd-1234' }, 'login:finish:abcd-1234'],
    ['/api/accounts/login/cancel', { id: 'login-1' }, 'login:cancel'],
    ['/api/settings/agy', { model: 'gemini-3-pro' }, 'settings:gemini-3-pro:'],
    ['/api/accounts/switch', { accountId: 'acct_b', mode: 'now' }, 'switch:acct_b']
  ]) {
    const response = await request(service.port, route, { token: accessToken, method: 'POST', body });
    assert.equal(response.status, 200, `${route} ${response.raw}`);
    assert.equal(calls.at(-1), expected);
  }
  assert.equal((await request(service.port, '/api/accounts/login?id=login-1', { token: accessToken })).body.phase, 'awaiting-code');

  // Scripts send the key in a header, which browsers cannot do cross-site, so no Origin is needed.
  const scripted = await request(service.port, '/api/accounts/refresh', { token: accessToken, method: 'POST', body: {}, origin: false });
  assert.equal(scripted.status, 200);
  assert.equal(calls.at(-1), 'refresh:null');

  const settings = await request(service.port, '/api/settings', { token: accessToken });
  assert.equal(settings.body.agy.model, 'Gemini 3 Pro');
  assert.equal(settings.body.switch.auto.enabled, false);
  assert.equal(settings.body.runtime.version, 'agy 1.14.2');
  const saved = await request(service.port, '/api/settings/switch', { token: accessToken, method: 'POST', body: { auto: { enabled: true, threshold: 8 } } });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.settings.auto.threshold, 8);
  const refused = await request(service.port, '/api/settings/switch', { token: accessToken, method: 'POST', body: { auto: { threshold: 80 } } });
  assert.equal(refused.status, 400);
  assert.equal(refused.body.code, 'INVALID_SETTING');

  const logs = await request(service.port, '/api/logs', { token: accessToken });
  const messages = logs.body.items.map(entry => entry.message);
  assert.ok(messages.includes('已从 a@example.com 切换到 b@example.com'), messages.join('\n'));
  assert.ok(messages.includes('已开启自动切换账号'));
  assert.equal((await request(service.port, '/api/logs/clear', { token: accessToken, method: 'POST', body: {} })).status, 200);

  assert.equal(fs.statSync(getCliAccountUiLockFilePath(stateDir)).mode & 0o777, 0o600);
  assert.equal(fs.statSync(getCliAccountUiTokenFilePath(stateDir)).mode & 0o777, 0o600);
});

test('agy console trades the access key for an HttpOnly cookie and serves hashed cacheable assets', async (t) => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-account-ui-cookie-'));
  t.after(() => fs.rmSync(stateDir, { recursive: true, force: true }));
  const accessToken = 'cookie.key.1234';
  let refreshes = 0;
  const service = await startCliAccountUiServer({
    host: '127.0.0.1', port: 0, noOpen: true, stateDir, accessToken, autoSwitch: false, listProcesses: () => [], scanSessions: () => [],
    manager: minimalManager({ refreshAccount: async () => { refreshes++; return { ok: true, accounts: [] }; } })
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
  for (const id of ['accounts', 'processes', 'usage', 'settings', 'logs']) {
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
  const service = await startCliAccountUiServer({ host: '127.0.0.1', port: 0, noOpen: true, stateDir, accessToken, manager: minimalManager(), autoSwitch: false });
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

test('a process that newly needs attention is pushed to open pages', async (t) => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-account-ui-attention-'));
  t.after(() => fs.rmSync(stateDir, { recursive: true, force: true }));
  const accessToken = 'attention.key.1234';
  let alerts = [];
  const processes = {
    summary: async () => ({ total: alerts.length, attention: alerts.length, alerts }),
    snapshot: async () => ({ ok: true, processes: [], counts: { total: 0, attention: 0 }, tickets: [], tasks: [], recent: [] }),
    invalidate: () => {}
  };
  const service = await startCliAccountUiServer({
    host: '127.0.0.1', port: 0, noOpen: true, stateDir, accessToken, manager: minimalManager(), autoSwitch: false, processes, attentionIntervalMs: 30
  });
  t.after(() => service.close());
  const frames = [];
  const stream = await new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: service.port, path: '/api/events', method: 'GET', headers: { 'X-AGY-Panel-Token': accessToken } }, (res) => {
      res.setEncoding('utf8');
      res.on('data', chunk => frames.push(chunk));
      resolve(req);
    });
    req.on('error', (err) => { if (err.code !== 'ECONNRESET') reject(err); });
    req.end();
  });
  t.after(() => stream.destroy());
  const changedCount = () => (frames.join('').match(/event: changed\ndata: \{"topics":\["processes"\]/g) || []).length;
  // The first reading only sets the baseline; nothing changes, nothing is sent.
  await new Promise(resolve => setTimeout(resolve, 250));
  assert.equal(changedCount(), 0);
  alerts = [{ pid: 7, state: 'stalled', sessionId: null, title: 'web' }];
  for (let i = 0; i < 40 && changedCount() < 1; i++) await new Promise(resolve => setTimeout(resolve, 25));
  assert.equal(changedCount(), 1);
  // The same alert is not sent again.
  await new Promise(resolve => setTimeout(resolve, 250));
  assert.equal(changedCount(), 1);
});

test('every API path the console page calls is served', async (t) => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-account-ui-routes-'));
  t.after(() => fs.rmSync(stateDir, { recursive: true, force: true }));
  const service = await startCliAccountUiServer({ host: '127.0.0.1', port: 0, noOpen: true, stateDir, manager: minimalManager(), autoSwitch: false });
  t.after(() => service.close());
  const { script } = require('./meter-cli-management-view');
  const used = [...new Set([...script.matchAll(/['`](\/api\/[a-z][a-z/-]*)['`?]/g)].map(m => m[1]))];
  assert.ok(used.length > 20, `found ${used.length} API paths in the page script`);
  const served = new Set(service.routes.map(key => key.split(' ')[1]));
  for (const handled of ['/api/session', '/api/status', '/api/events']) served.add(handled);
  assert.deepEqual(used.filter(p => !served.has(p)), []);
});

test('agy console allows one instance per state directory', async (t) => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-account-ui-single-'));
  t.after(() => fs.rmSync(stateDir, { recursive: true, force: true }));
  const first = await startCliAccountUiServer({ host: '127.0.0.1', port: 0, noOpen: true, stateDir, manager: minimalManager(), autoSwitch: false });
  t.after(() => first.close());
  assert.equal(readRunningCliAccountUiServer(stateDir).port, first.port);

  const reused = await startCliAccountUiServer({ host: '127.0.0.1', noOpen: true, stateDir, manager: minimalManager(), autoSwitch: false });
  assert.equal(reused.reused, true);
  assert.equal(reused.port, first.port);

  await assert.rejects(
    startCliAccountUiServer({ host: '127.0.0.1', port: first.port + 1, noOpen: true, stateDir, manager: minimalManager(), autoSwitch: false }),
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
  const manager = minimalManager();
  const service = await startCliAccountUiServer({
    host: '0.0.0.0',
    port: 0,
    noOpen: true,
    stateDir,
    manager,
    autoSwitch: false
  });
  t.after(() => service.close());
  assert.equal((await requestJson(service.port, '/api/status', { hostHeader: '0.0.0.0' })).status, 200);
  assert.equal((await requestJson(service.port, '/api/status', { hostHeader: '192.168.2.162' })).status, 200);
  assert.equal((await requestJson(service.port, '/api/status', { hostHeader: 'public.example' })).status, 400);
});

test('agy console streams changes and the process API stops, switches and resumes sessions', async (t) => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-account-ui-proc-'));
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-account-ui-work-'));
  t.after(() => fs.rmSync(stateDir, { recursive: true, force: true }));
  t.after(() => fs.rmSync(work, { recursive: true, force: true }));
  const token = 'proc.key.5678';
  const calls = [];
  const sid = '12345678-1234-4234-8234-123456789abc';
  const now = Date.now();
  const procs = [
    { pid: 9001, ppid: 1, name: 'agy', cwd: work, argv: ['--conversation', sid], startedAtMs: now - 3600000 },
    { pid: 9002, ppid: 1, name: 'agy', cwd: work, argv: ['remote-control'], startedAtMs: now - 3600000 }
  ];
  const sessions = [{
    sessionId: sid, title: 'Fix the login page', cwd: work, runStatus: 'idle', lastActiveMs: now - 120000,
    lastError: { text: 'RESOURCE_EXHAUSTED: quota', atMs: now - 120000, quota: true }, model: 'Gemini 3 Pro'
  }];
  const launched = [];
  const service = await startCliAccountUiServer({
    host: '127.0.0.1', port: 0, noOpen: true, stateDir, accessToken: token, autoSwitch: false,
    manager: fakeManager(calls),
    listProcesses: () => procs.map(p => ({ ...p })),
    scanSessions: () => sessions,
    sessionIndex: () => sessions.map(s => ({ ...s, isSubagent: false, stepCount: 12, hasTranscript: false })),
    transcriptPath: id => path.join(work, `${id}.jsonl`),
    stopProcess: async (pid) => {
      const i = procs.findIndex(p => p.pid === pid);
      if (i >= 0) procs.splice(i, 1);
      return { pid, ok: true, method: 'term' };
    },
    launcher: {
      terminal: async (opts) => { launched.push(opts.args); return { ok: true }; },
      background: () => { throw new Error('not used'); }
    }
  });
  t.after(() => service.close());

  assert.equal((await requestJson(service.port, '/api/events')).status, 401);
  assert.equal((await requestJson(service.port, '/api/sessions')).status, 401);

  // Sessions page: the list knows which conversation has a running agy; a detail reads the transcript.
  const list = await requestJson(service.port, '/api/sessions?q=login', { token });
  assert.equal(list.status, 200, list.raw);
  assert.deepEqual(list.body.items.map(s => [s.title, s.process?.pid]), [['Fix the login page', 9001]]);
  assert.equal((await requestJson(service.port, '/api/sessions?q=nothing-like-this', { token })).body.total, 0);
  fs.writeFileSync(path.join(work, `${sid}.jsonl`), JSON.stringify({ type: 'USER_INPUT', created_at: new Date(now - 200000).toISOString(), content: '<USER_REQUEST>fix it</USER_REQUEST>' }) + '\n');
  const detail = await requestJson(service.port, `/api/sessions/detail?id=${sid}`, { token });
  assert.equal(detail.status, 200, detail.raw);
  assert.deepEqual(detail.body.steps.map(s => [s.kind, s.text]), [['user', 'fix it']]);
  assert.equal((await requestJson(service.port, '/api/sessions/detail?id=bad', { token })).status, 400);
  assert.deepEqual((await requestJson(service.port, '/api/processes/folders', { token })).body.folders.map(f => f.cwd), [work]);
  // A new task needs a real folder.
  assert.equal((await requestJson(service.port, '/api/processes/launch', { token, method: 'POST', body: { cwd: 'nope', mode: 'terminal' } })).body.code, 'CWD_INVALID');
  const opened = await requestJson(service.port, '/api/processes/launch', { token, method: 'POST', body: { cwd: work, mode: 'terminal' } });
  assert.equal(opened.status, 200, opened.raw);
  assert.deepEqual(launched.splice(0), [[]]);
  const frames = [];
  const stream = await new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: service.port, path: '/api/events', method: 'GET', headers: { 'X-AGY-Panel-Token': token } }, (res) => {
      assert.equal(res.statusCode, 200);
      assert.match(String(res.headers['content-type'] || ''), /text\/event-stream/);
      res.setEncoding('utf8');
      res.on('data', chunk => frames.push(chunk));
      resolve(req);
    });
    req.on('error', (err) => { if (err.code !== 'ECONNRESET') reject(err); });
    req.end();
  });
  t.after(() => stream.destroy());

  const snap = await requestJson(service.port, '/api/processes?fresh=1', { token });
  assert.equal(snap.status, 200);
  assert.deepEqual(snap.body.processes.map(p => [p.pid, p.state]), [[9001, 'quota'], [9002, 'command']]);
  assert.equal(snap.body.counts.attention, 1);

  // Switching now is refused while agy runs, with the list of processes.
  const busy = await requestJson(service.port, '/api/accounts/switch', { token, method: 'POST', body: { accountId: 'acct_b', mode: 'now' } });
  assert.equal(busy.status, 409);
  assert.equal(busy.body.code, 'AGY_RUNNING');
  assert.deepEqual(busy.body.details.processes.map(p => p.pid), [9001, 9002]);

  const switched = await requestJson(service.port, '/api/accounts/switch', { token, method: 'POST', body: { accountId: 'acct_b', mode: 'takeover', resume: 'terminal' } });
  assert.equal(switched.status, 200, switched.raw);
  assert.deepEqual(switched.body.switched, { from: 'a@example.com', to: 'b@example.com' });
  assert.deepEqual(switched.body.stopped.map(s => [s.pid, s.kind]), [[9001, 'session'], [9002, 'command']]);
  assert.equal(switched.body.resumed[0].ok, true);
  assert.deepEqual(launched, [['--conversation', sid]]);
  assert.ok(calls.includes('switch:acct_b'));

  assert.equal((await requestJson(service.port, '/api/processes/stop', { token, method: 'POST', body: { pids: [] } })).status, 400);
  assert.equal((await requestJson(service.port, '/api/processes/stop', { token, method: 'POST', body: { pids: [4242] } })).body.code, 'PROCESS_NOT_FOUND');
  assert.equal((await requestJson(service.port, '/api/processes/resume', { token, method: 'POST', body: { ticketId: 'missing' } })).status, 404);
  assert.equal((await requestJson(service.port, '/api/processes/task-log?id=missing', { token })).status, 404);

  for (let i = 0; i < 40 && !frames.join('').includes('event: changed'); i++) await new Promise(resolve => setTimeout(resolve, 25));
  const text = frames.join('');
  assert.match(text, /event: connected/);
  assert.match(text, /event: changed\ndata: \{"topics":\[[^\]]*"processes"/);
  assert.match(text, /event: log/);
});

test('the switch API waits for running agy and the wait can be cancelled', async (t) => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-account-ui-wait-'));
  t.after(() => fs.rmSync(stateDir, { recursive: true, force: true }));
  const token = 'wait.key.5678';
  const calls = [];
  const procs = [{ pid: 9100, ppid: 1, name: 'agy', cwd: stateDir, argv: [], startedAtMs: Date.now() - 60000 }];
  const service = await startCliAccountUiServer({
    host: '127.0.0.1', port: 0, noOpen: true, stateDir, accessToken: token, autoSwitch: false,
    manager: fakeManager(calls), listProcesses: () => procs.map(p => ({ ...p })), scanSessions: () => []
  });
  t.after(() => service.close());
  const pending = await requestJson(service.port, '/api/accounts/switch', { token, method: 'POST', body: { accountId: 'acct_b', mode: 'wait' } });
  assert.equal(pending.status, 200);
  assert.equal(pending.body.pending.email, 'b@example.com');
  assert.equal((await requestJson(service.port, '/api/state', { token })).body.switch.pending.accountId, 'acct_b');
  const cancelled = await requestJson(service.port, '/api/accounts/cancel-pending', { token, method: 'POST', body: {} });
  assert.deepEqual(cancelled.body, { ok: true, cancelled: true });
  assert.equal((await requestJson(service.port, '/api/state', { token })).body.switch.pending, null);
  assert.equal(calls.some(c => c.startsWith('switch:')), false);
});

test('usage, context budgets, the proxy and diagnostics go through the console API', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-console-usage-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const stateDir = path.join(root, 'state');
  const agCliDir = path.join(root, 'cli');
  const sessionId = 'cccccccc-0000-4000-8000-000000000003';
  const logs = path.join(agCliDir, 'brain', sessionId, '.system_generated', 'logs');
  fs.mkdirSync(logs, { recursive: true });
  const atMs = Date.now() - 60000;
  fs.writeFileSync(path.join(logs, 'transcript.jsonl'), [
    { created_at: new Date(atMs - 1000).toISOString(), type: 'USER_INPUT', step_index: 0 },
    { created_at: new Date(atMs).toISOString(), step_index: 1, type: 'PLANNER_RESPONSE', chatModel: { modelDisplayName: 'Gemini 3.1 Pro', usage: { inputTokens: 40000, cacheReadTokens: 120000, outputTokens: 2000 }, timeToFirstToken: '1.2s', streamingDuration: '20s' } }
  ].map(line => JSON.stringify(line)).join('\n') + '\n');
  const accessToken = 'key.5678';
  const service = await startCliAccountUiServer({
    host: '127.0.0.1', port: 0, noOpen: true, stateDir, accessToken, autoSwitch: false,
    manager: fakeManager([], {
      agCliDir,
      getAgySettings: () => ({ ok: true, settingsPath: path.join(agCliDir, 'settings.json'), model: 'Gemini 3.1 Pro', agentMode: 'plan', contextWindow: '1M', contextWindowTokens: 1048576 })
    }),
    listProcesses: () => [],
    scanSessions: () => [],
    env: { PATH: process.env.PATH || '' }
  });
  t.after(() => service.close());
  const get = route => request(service.port, route, { token: accessToken });
  const post = (route, body) => request(service.port, route, { token: accessToken, method: 'POST', body });

  const week = await get('/api/usage?range=7d');
  assert.equal(week.body.totals.requests, 1);
  assert.equal(week.body.totals.totalTokens, 162000);
  assert.equal(week.body.hourly.length, 24);
  assert.ok(week.body.totals.costUsd > 0);
  const d = new Date(atMs);
  const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const month = await get(`/api/usage/month?month=${monthKey}`);
  assert.equal(month.body.month, monthKey);
  assert.equal(month.body.totals.requests, 1);
  const overview = await get('/api/usage/overview');
  assert.deepEqual(overview.body.periods.map(p => p.range), ['today', '7d', 'month', 'year', 'all']);
  assert.equal((await get('/api/settings')).body.usageModels[0].label, 'Gemini 3.1 Pro');

  // Budgets are written the way agy writes its window, and a refused value says why in words.
  const budget = await post('/api/settings/usage', { contextBudgets: { 'Gemini 3.1 Pro': '200K' }, contextAlertPct: 90 });
  assert.equal(budget.status, 200);
  assert.equal(budget.body.usage.contextBudgets['Gemini 3.1 Pro'], 200000);
  const refused = await post('/api/settings/usage', { contextAlertPct: 40 });
  assert.equal(refused.status, 400);
  assert.equal(refused.body.code, 'INVALID_SETTING');
  assert.match(refused.body.error, /50 到 99/);
  const entries = (await get('/api/logs')).body.items.map(entry => entry.message);
  assert.ok(entries.some(message => message.includes('Gemini 3.1 Pro 的上下文预算设为 200K')), entries.join('\n'));

  // The proxy password is kept on the server: the browser only sees it masked.
  const badProxy = await post('/api/settings/network', { url: 'ftp://nope' });
  assert.equal(badProxy.status, 400);
  assert.match(badProxy.body.error, /代理地址的格式不对/);
  assert.equal((await post('/api/settings/network', { enabled: true })).status, 400);
  const savedProxy = await post('/api/settings/network', { url: 'http://me:secret@127.0.0.1:9', enabled: true });
  assert.equal(savedProxy.status, 200);
  assert.deepEqual(savedProxy.body.network, { enabled: true, url: 'http://me:***@127.0.0.1:9', display: 'http://me:***@127.0.0.1:9', noProxy: '', hasPassword: true });
  const settings = await get('/api/settings');
  assert.equal(settings.body.network.enabled, true);
  assert.doesNotMatch(settings.raw, /secret/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(stateDir, 'cli-console-network.json'), 'utf8')).proxy.url, 'http://me:secret@127.0.0.1:9');
  const detected = await get('/api/network/detect');
  assert.equal(detected.status, 200);
  assert.doesNotMatch(detected.raw, /secret/);

  // Port 9 on this machine refuses: every service fails quickly, and the request itself still succeeds.
  const closed = await new Promise((resolve) => {
    const probe = net.createServer();
    probe.listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
  });
  const tested = await post('/api/network/test', { url: `http://127.0.0.1:${closed}` });
  assert.equal(tested.status, 200);
  assert.equal(tested.body.ok, true);
  assert.equal(tested.body.allOk, false);
  assert.equal(tested.body.results.length, 3);
  assert.ok(tested.body.results.every(item => !item.ok && item.error));
  assert.equal((await post('/api/network/test', { url: 'not a proxy' })).status, 400);

  const diagnostics = await get('/api/diagnostics');
  assert.equal(diagnostics.status, 200);
  const byId = Object.fromEntries(diagnostics.body.checks.map(check => [check.id, check]));
  assert.equal(byId.transcripts.status, 'ok');
  assert.match(byId.transcripts.value, /1 个会话 · 1 次请求/);
  assert.equal(byId.network.value, '管理台代理 http://me:***@127.0.0.1:9');
  assert.equal(byId.login.value, 'a@example.com');
  assert.match(diagnostics.body.report, /a\*\*\*@example\.com/);
  assert.doesNotMatch(diagnostics.body.report, /a@example\.com|secret|key\.5678/);

  const reload = await post('/api/diagnostics/reload', {});
  assert.equal(reload.status, 200);
  assert.equal(reload.body.ok, true);
  assert.equal((await get('/api/usage?range=7d')).body.totals.requests, 1);
});

test("a session's files, searches and commands come from its transcript", async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-console-tools-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const agCliDir = path.join(root, 'cli');
  const cwd = path.join(root, 'work');
  fs.mkdirSync(cwd, { recursive: true });
  const sessionId = 'dddddddd-0000-4000-8000-000000000004';
  const logs = path.join(agCliDir, 'brain', sessionId, '.system_generated', 'logs');
  fs.mkdirSync(logs, { recursive: true });
  const base = Date.now() - 600000;
  const at = sec => new Date(base + sec * 1000).toISOString();
  const file = path.join(cwd, 'src', 'a.ts');
  fs.writeFileSync(path.join(logs, 'transcript.jsonl'), [
    { step_index: 0, type: 'USER_INPUT', created_at: at(0), content: '<USER_REQUEST>fix a.ts</USER_REQUEST>' },
    { step_index: 1, type: 'PLANNER_RESPONSE', created_at: at(1), content: 'look', tool_calls: [{ name: 'view_file', args: { AbsolutePath: JSON.stringify(file) } }, { name: 'grep_search', args: { Query: 'TODO', SearchPath: cwd } }] },
    { step_index: 2, type: 'GENERIC', content: `Created At: ${at(2)}\nCompleted At: ${at(3)}\nFile Path: ${file}` },
    { step_index: 3, type: 'GENERIC', content: `Completed At: ${at(4)}\nFound 1 result` },
    { step_index: 4, type: 'PLANNER_RESPONSE', created_at: at(5), content: 'edit and test', tool_calls: [{ name: 'replace_file_content', args: { TargetFile: file, TargetContent: 'a\n', ReplacementContent: 'b\nc\n' } }, { name: 'run_command', args: { CommandLine: 'API_TOKEN=abc123456789 npm test', Cwd: cwd } }] },
    { step_index: 5, type: 'GENERIC', content: `Created At: ${at(6)}\nCompleted At: ${at(6)}\nThe following changes were made` },
    { step_index: 6, type: 'GENERIC', content: `Created At: ${at(7)}\nCompleted At: ${at(19)}\n1 failing\nCommand exited with code 1.` }
  ].map(line => JSON.stringify(line)).join('\n') + '\n');
  const accessToken = 'key.tools';
  const service = await startCliAccountUiServer({
    host: '127.0.0.1', port: 0, noOpen: true, stateDir: path.join(root, 'state'), accessToken, autoSwitch: false,
    manager: fakeManager([], { agCliDir }),
    listProcesses: () => [],
    scanSessions: () => [],
    env: { PATH: process.env.PATH || '' }
  });
  t.after(() => service.close());
  const get = route => request(service.port, route, { token: accessToken });

  const detail = await get(`/api/sessions/detail?id=${sessionId}`);
  assert.equal(detail.status, 200);
  assert.deepEqual(
    { files: detail.body.toolCounts.files, changed: detail.body.toolCounts.changedFiles, commands: detail.body.toolCounts.commands, failed: detail.body.toolCounts.failed, added: detail.body.toolCounts.added, removed: detail.body.toolCounts.removed },
    { files: 1, changed: 1, commands: 1, failed: 1, added: 2, removed: 1 }
  );
  // A path agy wrote JSON-encoded twice reads as a plain path in the steps too.
  assert.equal(detail.body.steps.find(step => step.tools?.length)?.tools[0].summary, file);

  const tools = await get(`/api/sessions/tools?id=${sessionId}`);
  assert.equal(tools.status, 200);
  assert.equal(tools.body.files.length, 1);
  assert.deepEqual({ reads: tools.body.files[0].reads, writes: tools.body.files[0].writes, path: tools.body.files[0].path }, { reads: 1, writes: 1, path: file });
  const [command] = tools.body.commands;
  assert.equal(command.status, 'failed');
  assert.equal(command.exitCode, 1);
  assert.equal(command.durationSec, 12);
  assert.equal(command.slow, true);
  assert.equal(command.program, 'npm');
  assert.equal(command.command, 'API_TOKEN=*** npm test', 'a token on the command line is masked');
  assert.deepEqual(tools.body.lookups.map(l => [l.kind, l.query]), [['搜索内容', 'TODO']]);

  // The page sends the version it has: an unchanged summary is not sent again.
  const again = await get(`/api/sessions/tools?id=${sessionId}&v=${encodeURIComponent(tools.body.version)}`);
  assert.deepEqual({ unchanged: again.body.unchanged, version: again.body.version }, { unchanged: true, version: tools.body.version });
  assert.equal((await get('/api/sessions/tools?id=nope')).status, 400);
  assert.equal((await get('/api/sessions/tools?id=eeeeeeee-0000-4000-8000-000000000005')).status, 404);
});
