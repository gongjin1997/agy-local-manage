'use strict';

/**
 * agy CLI 管理台 HTTP 服务。
 *
 * 默认只监听 127.0.0.1。浏览器第一次用带访问密钥的地址打开后，服务端下发一个
 * 由密钥派生的 HttpOnly 会话 Cookie，之后直接打开 http://127.0.0.1:<端口>/ 即可；
 * 显式传入 --host 0.0.0.0 时，局域网设备同样需要先输入一次访问密钥。
 */

const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const net = require('net');
const zlib = require('zlib');
const { spawn } = require('child_process');
const { getStateDir } = require('./asar-engine');
const { createCliAccountsManager, CliAccountError } = require('./meter-cli-accounts');
const { createManagementService } = require('./meter-cli-management');
const { createRoutingEngine } = require('./meter-cli-routing');
const consoleView = require('./meter-cli-management-view');
const { PROJECT_VERSION, DISPLAY_VERSION } = require('./modules-config');

const DEFAULT_CLI_ACCOUNT_UI_PORT = 15678;
const MAX_PORT_ATTEMPTS = 20;
const MAX_JSON_BODY_BYTES = 32 * 1024;
const LARGE_JSON_BODY_BYTES = 256 * 1024;
const ACCESS_TOKEN_PATTERN = /^[A-Za-z0-9._-]{8,256}$/;
const SESSION_MAX_AGE_SECONDS = 30 * 24 * 3600;
const UNLOCK_FAILURE_LIMIT = 10;
const UNLOCK_FAILURE_WINDOW_MS = 60000;
const WATCH_INTERVAL_MS = 2500;
const HEARTBEAT_INTERVAL_MS = 20000;
const STATUS_KIND = 'agy-cli-account-ui';

function getCliAccountUiLockFilePath(stateDir = null) {
  return path.join(stateDir || getStateDir(), '.cli-account-ui-server.json');
}

function getCliAccountUiTokenFilePath(stateDir = null) {
  return path.join(stateDir || getStateDir(), '.cli-account-ui-token');
}

function getCliAccountUiLogFilePath(stateDir = null) {
  return path.join(stateDir || getStateDir(), 'cli-console.log');
}

function isProcessAlive(pid) {
  try {
    process.kill(Number(pid), 0);
    return true;
  } catch (err) {
    // EPERM: the process exists but belongs to another user.
    return err?.code === 'EPERM';
  }
}

function readRunningCliAccountUiServer(stateDir = null) {
  const lockFile = getCliAccountUiLockFilePath(stateDir);
  let info;
  try {
    info = JSON.parse(fs.readFileSync(lockFile, 'utf8'));
  } catch (err) {
    if (err?.code !== 'ENOENT') {
      try { fs.unlinkSync(lockFile); } catch {}
    }
    return null;
  }
  if (!info || !Number(info.port) || !Number(info.pid) || !isProcessAlive(info.pid)) {
    try { fs.unlinkSync(lockFile); } catch {}
    return null;
  }
  return info;
}

function writePrivateFile(filePath, text) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, text, { mode: 0o600, flag: 'w' });
  try { fs.chmodSync(filePath, 0o600); } catch {}
}

function writeRunningCliAccountUiServer(info, stateDir = null) {
  writePrivateFile(getCliAccountUiLockFilePath(stateDir), JSON.stringify(info, null, 2) + '\n');
}

function clearRunningCliAccountUiServer(stateDir = null, expectedPid = process.pid) {
  const lockFile = getCliAccountUiLockFilePath(stateDir);
  try {
    const current = JSON.parse(fs.readFileSync(lockFile, 'utf8'));
    if (!expectedPid || Number(current?.pid) === Number(expectedPid)) fs.unlinkSync(lockFile);
  } catch {}
}

function readCliAccountUiToken(stateDir = null) {
  try {
    const existing = fs.readFileSync(getCliAccountUiTokenFilePath(stateDir), 'utf8').trim();
    return ACCESS_TOKEN_PATTERN.test(existing) ? existing : null;
  } catch {
    return null;
  }
}

function getOrCreateCliAccountUiToken(stateDir = null, suppliedToken = null) {
  const tokenFile = getCliAccountUiTokenFilePath(stateDir);
  if (suppliedToken !== null && suppliedToken !== undefined) {
    const token = String(suppliedToken).trim();
    if (!ACCESS_TOKEN_PATTERN.test(token)) {
      throw new Error('访问密钥须为 8 至 256 位，仅可包含字母、数字、点、下划线和连字符。');
    }
    writePrivateFile(tokenFile, token + '\n');
    return token;
  }
  const existing = readCliAccountUiToken(stateDir);
  if (existing) return existing;
  const token = crypto.randomBytes(32).toString('base64url');
  writePrivateFile(tokenFile, token + '\n');
  return token;
}

/** Writes a new access key. Every browser session signed in with the old key ends. */
function rotateCliAccountUiToken(stateDir = null) {
  const token = crypto.randomBytes(32).toString('base64url');
  writePrivateFile(getCliAccountUiTokenFilePath(stateDir), token + '\n');
  return token;
}

function normalizeBindHost(rawHost) {
  const host = String(rawHost || '127.0.0.1').trim().toLowerCase();
  if (host === 'localhost') return '127.0.0.1';
  if (host === '0.0.0.0' || net.isIP(host) === 4) return host;
  throw new Error(`不支持的监听地址: ${rawHost}`);
}

function normalizeSocketAddress(rawAddress) {
  const value = String(rawAddress || '').trim().toLowerCase();
  return value.startsWith('::ffff:') ? value.slice(7) : value;
}

function isLoopbackAddress(rawAddress) {
  const address = normalizeSocketAddress(rawAddress);
  return address === '::1' || (net.isIPv4(address) && address.startsWith('127.'));
}

function isPrivateNetworkAddress(rawAddress) {
  const address = normalizeSocketAddress(rawAddress);
  if (isLoopbackAddress(address)) return true;
  if (net.isIP(address) === 4) {
    const parts = address.split('.').map(Number);
    return parts[0] === 10
      || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31)
      || (parts[0] === 192 && parts[1] === 168)
      || (parts[0] === 169 && parts[1] === 254);
  }
  return net.isIPv6(address) && /^(?:f[cd]|fe[89ab])/.test(address);
}

function listLanUrls(port, token = null, options = {}) {
  const interfaces = options.networkInterfaces || os.networkInterfaces();
  const preferred = [];
  const fallback = [];
  for (const [interfaceName, rows] of Object.entries(interfaces || {})) {
    for (const row of rows || []) {
      if (!row || row.internal || row.family !== 'IPv4' || !isPrivateNetworkAddress(row.address)) continue;
      const base = `http://${row.address}:${port}/`;
      const url = token ? `${base}?key=${encodeURIComponent(token)}` : base;
      fallback.push(url);
      if (!/^(?:br-|docker|veth|virbr|tun|tap|utun|wg|tailscale|singbox)/i.test(interfaceName)) preferred.push(url);
    }
  }
  return [...new Set(preferred.length ? preferred : fallback)];
}

function openUrlInDefaultBrowser(url) {
  if (!url || process.env.AG_NO_BROWSER_OPEN === '1') return false;
  try {
    const command = process.platform === 'win32' ? 'cmd.exe' : (process.platform === 'darwin' ? 'open' : 'xdg-open');
    const args = process.platform === 'win32' ? ['/c', 'start', '', url.replace(/&/g, '^&')] : [url];
    const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', () => {});
    child.unref();
    return true;
  } catch {
    return false;
  }
}

// ===== 静态资源：启动时计算内容哈希与 gzip，浏览器可长期缓存 =====

function buildStaticAssets() {
  const make = (body, type) => {
    const buffer = Buffer.from(body, 'utf8');
    const hash = crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 12);
    return { type, buffer, gzip: zlib.gzipSync(buffer, { level: 9 }), hash, etag: `"${hash}"` };
  };
  const css = make(consoleView.styles || '', 'text/css; charset=utf-8');
  const js = make(`(function () {\n'use strict';\n${consoleView.script || ''}\n})();\n`, 'text/javascript; charset=utf-8');
  const icon = make(consoleView.icon || '', 'image/svg+xml');
  const assets = new Map([
    [`/assets/console-${css.hash}.css`, css],
    [`/assets/console-${js.hash}.js`, js],
    ['/favicon.svg', icon]
  ]);
  return { css, js, icon, assets };
}

let cachedAssets = null;
function staticAssets() {
  cachedAssets ||= buildStaticAssets();
  return cachedAssets;
}

function escapeHtmlAttribute(value) {
  return String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function renderCliAccountHtml(options = {}) {
  const { css, js } = staticAssets();
  const displayVersion = DISPLAY_VERSION || PROJECT_VERSION || '1.0.0';
  return String(consoleView.html || '')
    .replace(/__CONSOLE_TITLE__/g, () => `agy 管理台 · ${escapeHtmlAttribute(displayVersion)}`)
    .replace(/__CONSOLE_VERSION__/g, () => escapeHtmlAttribute(displayVersion))
    .replace(/__CONSOLE_CSS__/g, () => `/assets/console-${css.hash}.css`)
    .replace(/__CONSOLE_JS__/g, () => `/assets/console-${js.hash}.js`)
    .replace(/__CONSOLE_KEY_STATE__/g, () => (options.keyRejected ? 'rejected' : ''));
}

// ===== 请求工具 =====

function safeTokenMatches(actual, expected) {
  const a = Buffer.from(String(actual || ''));
  const b = Buffer.from(String(expected || ''));
  return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
}

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const index = part.indexOf('=');
    if (index <= 0) continue;
    const name = part.slice(0, index).trim();
    if (name && !Object.hasOwn(out, name)) out[name] = part.slice(index + 1).trim();
  }
  return out;
}

function deriveSession(token) {
  return {
    cookieName: `agyc_${crypto.createHash('sha256').update(token).digest('hex').slice(0, 10)}`,
    cookieValue: crypto.createHmac('sha256', token).update('agy-console-session-v1').digest('base64url')
  };
}

function readJsonBody(req, maxBytes = MAX_JSON_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let failed = false;
    req.on('data', chunk => {
      if (failed) return;
      size += chunk.length;
      if (size > maxBytes) {
        failed = true;
        reject(new CliAccountError('BODY_TOO_LARGE', '请求内容过大。', 413));
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (failed) return;
      const body = Buffer.concat(chunks).toString('utf8');
      if (!body) return resolve({});
      try { resolve(JSON.parse(body)); }
      catch { reject(new CliAccountError('INVALID_JSON', '请求 JSON 无效。', 400)); }
    });
    req.on('error', reject);
  });
}

function respondJson(res, status, value, extraHeaders = {}) {
  if (res.headersSent) {
    try { res.end(); } catch {}
    return;
  }
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders });
  res.end(JSON.stringify(value));
}

function acceptsGzip(req) {
  return /\bgzip\b/i.test(String(req.headers['accept-encoding'] || ''));
}

function sendAsset(req, res, asset, cacheControl) {
  if (req.headers['if-none-match'] === asset.etag) {
    res.writeHead(304, { ETag: asset.etag, 'Cache-Control': cacheControl });
    res.end();
    return;
  }
  const gzip = acceptsGzip(req);
  const body = gzip ? asset.gzip : asset.buffer;
  res.writeHead(200, {
    'Content-Type': asset.type,
    'Content-Length': body.length,
    'Cache-Control': cacheControl,
    ETag: asset.etag,
    Vary: 'Accept-Encoding',
    ...(gzip ? { 'Content-Encoding': 'gzip' } : {})
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

function requestOriginMatches(req) {
  const host = String(req.headers.host || '').trim().toLowerCase();
  const origin = String(req.headers.origin || '').trim().toLowerCase();
  return Boolean(host && origin === `http://${host}`);
}

function hostHeaderMatchesSocket(req, bindHost = '127.0.0.1') {
  const rawHost = String(req.headers.host || '').trim();
  if (!rawHost) return false;
  try {
    const parsed = new URL(`http://${rawHost}`);
    const requested = normalizeSocketAddress(parsed.hostname);
    const local = normalizeSocketAddress(req.socket.localAddress);
    if (bindHost === '0.0.0.0') {
      return requested === '0.0.0.0'
        || requested === 'localhost'
        || (net.isIPv4(requested) && isPrivateNetworkAddress(requested));
    }
    return requested === local || (isLoopbackAddress(local) && (requested === 'localhost' || isLoopbackAddress(requested)));
  } catch {
    return false;
  }
}

function probeConsoleStatus(host, port, timeoutMs = 800) {
  const probeHost = host === '0.0.0.0' ? '127.0.0.1' : (host || '127.0.0.1');
  return new Promise(resolve => {
    const request = http.get({ host: probeHost, port, path: '/api/status', timeout: timeoutMs }, response => {
      let raw = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { if (raw.length < 4096) raw += chunk; });
      response.on('end', () => {
        try {
          const body = JSON.parse(raw);
          resolve(response.statusCode === 200 && body?.kind === STATUS_KIND ? body : null);
        } catch { resolve(null); }
      });
    });
    request.on('error', () => resolve(null));
    request.on('timeout', () => { request.destroy(); resolve(null); });
  });
}

function consoleError(code, message, statusCode = 400) {
  return new CliAccountError(code, message, statusCode);
}

// ===== 服务 =====

async function startCliAccountUiServer(options = {}) {
  const stateDir = options.stateDir || getStateDir();
  const host = normalizeBindHost(options.host || '127.0.0.1');
  const hasExplicitPort = options.port !== undefined && options.port !== null && options.port !== '';
  const requestedPort = hasExplicitPort ? Number(options.port) : DEFAULT_CLI_ACCOUNT_UI_PORT;
  if (!Number.isInteger(requestedPort) || requestedPort < 0 || requestedPort > 65535) {
    throw new Error(`无效端口: ${options.port}`);
  }
  let token = getOrCreateCliAccountUiToken(stateDir, options.accessToken);
  let session = deriveSession(token);
  const wantsBrowser = options.open !== false && !options.noOpen;

  // One console per state directory: two routing engines would race on the same state file.
  const existing = readRunningCliAccountUiServer(stateDir);
  if (existing) {
    const status = await probeConsoleStatus(existing.host, existing.port);
    if (status) {
      const sameHost = String(existing.host || '127.0.0.1') === host;
      const samePort = !hasExplicitPort || requestedPort === 0 || Number(existing.port) === requestedPort;
      if (!sameHost || !samePort) {
        const err = new Error(`管理台已在 ${existing.host || '127.0.0.1'}:${existing.port} 运行（PID ${existing.pid}）。如需更换监听地址或端口，请执行 node cli.js console restart 并带上新的参数。`);
        err.code = 'CONSOLE_RUNNING';
        err.existing = existing;
        throw err;
      }
      const localHost = host === '0.0.0.0' ? '127.0.0.1' : host;
      const baseUrl = `http://${localHost}:${existing.port}/`;
      const accessUrl = `${baseUrl}?key=${encodeURIComponent(token)}`;
      if (wantsBrowser) openUrlInDefaultBrowser(accessUrl);
      return {
        ok: true,
        reused: true,
        host,
        port: Number(existing.port),
        pid: Number(existing.pid),
        baseUrl,
        url: accessUrl,
        accessToken: token,
        lanUrls: host === '0.0.0.0' ? listLanUrls(existing.port, token, options) : []
      };
    }
  }

  const manager = options.manager || createCliAccountsManager(options);
  const management = createManagementService(manager, options);
  const sseClients = new Set();
  const startedAt = new Date().toISOString();
  const unlockFailures = new Map();
  let boundPort = requestedPort;
  let closed = false;

  function broadcastEvent(eventName, data = {}) {
    if (!sseClients.size) return;
    const frame = `event: ${eventName}\ndata: ${JSON.stringify({ ...data, ts: Date.now() })}\n\n`;
    for (const client of [...sseClients]) {
      try { client.write(frame); }
      catch { sseClients.delete(client); }
    }
  }

  const routing = options.routingEngine || createRoutingEngine({
    manager,
    stateDir,
    agDir: options.agDir,
    appendLog: entry => management.appendLog(entry),
    broadcast: broadcastEvent,
    ...(typeof options.routingNow === 'function' ? { now: options.routingNow } : {}),
    ...(typeof options.routingListProcesses === 'function' ? { listProcesses: options.routingListProcesses } : {}),
    ...(typeof options.routingLoadCalls === 'function' ? { loadCalls: options.routingLoadCalls } : {})
  });
  if (options.routingAutoStart !== false) routing.start();

  const detachLogListener = management.onLog(entry => broadcastEvent('log', entry));
  const log = (entry) => management.appendLog(entry);
  log({ level: 'info', category: 'system', action: 'server_boot', message: `管理台已启动（监听 ${host}）` });

  const readOverview = () => (typeof manager.getOverviewAsync === 'function'
    ? manager.getOverviewAsync()
    : Promise.resolve(manager.getOverview()));

  function serverInfo() {
    return {
      kind: STATUS_KIND,
      version: PROJECT_VERSION || '1.0.0',
      displayVersion: DISPLAY_VERSION || PROJECT_VERSION || '1.0.0',
      host,
      port: boundPort,
      pid: process.pid,
      startedAt,
      lan: host !== '127.0.0.1',
      lanUrls: host === '0.0.0.0' ? listLanUrls(boundPort, null, options) : (host !== '127.0.0.1' ? [`http://${host}:${boundPort}/`] : []),
      sseClients: sseClients.size
    };
  }

  function isAuthorized(req) {
    if (safeTokenMatches(req.headers['x-agy-panel-token'], token)) return true;
    const cookie = parseCookies(req.headers.cookie)[session.cookieName];
    return Boolean(cookie) && safeTokenMatches(cookie, session.cookieValue);
  }

  function sessionCookieHeader(clear = false) {
    return `${session.cookieName}=${clear ? '' : session.cookieValue}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${clear ? 0 : SESSION_MAX_AGE_SECONDS}`;
  }

  function noteUnlockFailure(address) {
    const nowMs = Date.now();
    const row = unlockFailures.get(address);
    if (!row || nowMs - row.since > UNLOCK_FAILURE_WINDOW_MS) unlockFailures.set(address, { since: nowMs, count: 1 });
    else row.count += 1;
  }

  function unlockBlocked(address) {
    const row = unlockFailures.get(address);
    return Boolean(row && Date.now() - row.since <= UNLOCK_FAILURE_WINDOW_MS && row.count >= UNLOCK_FAILURE_LIMIT);
  }

  // ----- 路由表：GET 读取，POST 变更；POST 一律校验 Origin -----
  const q = (ctx, name) => ctx.url.searchParams.get(name);
  const flag = (ctx, name) => ctx.url.searchParams.get(name) === '1';
  const accountsChanged = (source = 'api') => broadcastEvent('accounts-changed', { source });
  const routingChanged = (source = 'api') => broadcastEvent('routing-changed', { source });
  const configChanged = (source = 'api') => broadcastEvent('config-changed', { source });

  const routes = new Map();
  const get = (pathname, handler) => routes.set(`GET ${pathname}`, { handler });
  const post = (pathname, handler, bodyLimit = MAX_JSON_BODY_BYTES) => routes.set(`POST ${pathname}`, { handler, bodyLimit });

  get('/api/state', async () => {
    const overview = await readOverview();
    const routingState = await routing.getState({ overview });
    return { ok: true, overview, routing: routingState, server: serverInfo(), generatedAt: Date.now() };
  });
  get('/api/session/key', () => ({ ok: true, key: token }));
  get('/api/accounts', () => readOverview());
  get('/api/accounts/tools', () => manager.previewTools());
  get('/api/accounts/desktop', () => management.listDesktopAccounts());
  get('/api/accounts/login', ctx => manager.loginState(q(ctx, 'id')));
  get('/api/quota/fleet', async () => manager.getQuotaFleet(await readOverview()));
  get('/api/telemetry/live', ctx => manager.getLiveTelemetry({
    windowMinutes: Number(q(ctx, 'window') || q(ctx, 'windowMinutes') || 180),
    refresh: flag(ctx, 'refresh')
  }));
  get('/api/routing', async () => routing.getState({ overview: await readOverview() }));
  get('/api/routing/history', ctx => routing.getHistory({ limit: Number(q(ctx, 'limit') || 100) }));
  get('/api/insights/forecast', () => routing.getForecast());
  get('/api/insights/attribution', ctx => routing.getAttribution({ period: q(ctx, 'period') || 'today' }));
  get('/api/alerts', async () => routing.getAlerts({ overview: await readOverview() }));
  get('/api/usage', ctx => manager.getUsage(q(ctx, 'period') || 'today', {
    account: q(ctx, 'account'),
    model: q(ctx, 'model'),
    source: q(ctx, 'source'),
    refresh: flag(ctx, 'refresh')
  }));
  get('/api/sessions', ctx => manager.getSessions({ refresh: flag(ctx, 'refresh') }));
  get('/api/sessions/detail', ctx => manager.getSessionDetail(q(ctx, 'sessionId'), q(ctx, 'source')));
  get('/api/models', ctx => manager.getModels({ refresh: flag(ctx, 'refresh') }));
  get('/api/config', () => manager.getConfig());
  get('/api/config/document', () => management.getConfigDocument());
  get('/api/runtime', () => manager.getRuntime());
  get('/api/system', async () => ({ ...(await manager.getSystemInfo()), server: serverInfo() }));
  get('/api/health/diagnostics', () => management.getDiagnostics());
  get('/api/logs', ctx => management.getLogs({
    afterSeq: Number(q(ctx, 'afterSeq') || 0),
    level: q(ctx, 'level') || '',
    query: q(ctx, 'q') || '',
    limit: Number(q(ctx, 'limit') || 200)
  }));
  get('/api/terminal', ctx => management.catalog(flag(ctx, 'refresh')));
  get('/api/terminal/help', ctx => management.help(q(ctx, 'name'), q(ctx, 'sub')));
  get('/api/terminal/list', ctx => management.inventory(q(ctx, 'kind')));

  post('/api/accounts/import-current', async () => {
    const out = await manager.importCurrentAccount();
    log({ level: 'audit', category: 'accounts', action: 'import_current', message: `已保存当前登录账号 ${out.activeAccountEmail || ''}`.trim() });
    accountsChanged();
    return out;
  });
  post('/api/accounts/refresh', async ({ body }) => {
    const out = body.accountId ? await manager.refreshAccount(body.accountId) : await manager.refreshActiveQuota();
    log({ level: 'info', category: 'accounts', action: 'refresh_quota', message: body.accountId ? `已刷新账号额度 (${body.accountId})` : '已刷新当前账号额度。' });
    accountsChanged();
    return out;
  });
  post('/api/accounts/switch', async ({ body }) => {
    routing.expectManualSwitch?.(body.accountId);
    const out = await manager.switchAccount(body.accountId);
    await routing.onManualSwitch?.(out);
    log({ level: 'audit', category: 'accounts', action: 'switch', message: `已切换 agy 登录账号至 ${out.activeAccountEmail || body.accountId}` });
    accountsChanged();
    routingChanged();
    return out;
  });
  post('/api/accounts/remove', async ({ body }) => {
    const out = await manager.removeAccount(body.accountId);
    log({ level: 'audit', category: 'accounts', action: 'remove', message: `已移除已保存账号 (${body.accountId})` });
    accountsChanged();
    return out;
  });
  post('/api/accounts/policy', async ({ body }) => {
    const out = await manager.updateAccountPolicy(body.accountId, body);
    log({ level: 'audit', category: 'accounts', action: 'policy', message: `已更新账号设置 (${body.accountId})` });
    accountsChanged();
    return out;
  });
  post('/api/accounts/verify', async ({ body }) => {
    const out = await manager.verifyAccount(body.accountId);
    log({ level: out.verified ? 'audit' : 'warn', category: 'accounts', action: 'verify', message: `检查账号凭据：${out.email}`, detail: out.message });
    accountsChanged();
    return out;
  });
  post('/api/accounts/import-json', async ({ body }) => {
    const out = await manager.importCredentialJson(body);
    log({ level: 'audit', category: 'accounts', action: 'import_json', message: `JSON 凭据导入 ${out.imported} 个，跳过 ${out.skipped} 个` });
    accountsChanged();
    return out;
  }, LARGE_JSON_BODY_BYTES);
  post('/api/accounts/batch', async ({ body }) => {
    const out = await manager.batchAccountsAction(body);
    log({ level: out.failed ? 'warn' : 'audit', category: 'accounts', action: `batch_${body.action}`, message: `批量操作 ${body.action}：成功 ${out.succeeded}/${out.total}` });
    accountsChanged();
    return out;
  });
  post('/api/accounts/tools', async ({ body }) => {
    const out = await manager.importTools(body.emails);
    log({ level: 'audit', category: 'accounts', action: 'import_tools', message: `导入 Tools 账号：成功 ${out.imported}，跳过 ${out.skipped}` });
    accountsChanged();
    return out;
  });
  post('/api/accounts/desktop/import', async ({ body }) => {
    const out = await management.importDesktopAccounts(body.emails);
    log({ level: 'audit', category: 'accounts', action: 'import_desktop', message: `从桌面端账号库导入：成功 ${out.imported}，跳过 ${out.skipped}` });
    accountsChanged();
    return out;
  });
  post('/api/accounts/desktop/export', async ({ body }) => {
    const out = await management.exportToDesktop(body.accountId);
    log({ level: 'audit', category: 'accounts', action: 'export_desktop', message: `已复制账号到桌面端账号库 (${body.accountId})` });
    return out;
  });
  post('/api/accounts/login/start', async () => {
    log({ level: 'audit', category: 'accounts', action: 'oauth_start', message: '已开始添加 Google 账号的登录流程。' });
    return manager.startLogin();
  });
  post('/api/accounts/login/finish', ({ body }) => manager.finishLogin(body.id, body.code));
  post('/api/accounts/login/cancel', ({ body }) => manager.cancelLogin(body.id));

  post('/api/routing/policy', async ({ body }) => {
    const out = await routing.updatePolicy(body);
    routingChanged();
    return out;
  });
  post('/api/routing/schedule', async ({ body }) => {
    const out = await routing.scheduleSwitch(body.accountId, {
      source: 'manual',
      reason: typeof body.reason === 'string' ? body.reason : undefined
    });
    if (out.applied) accountsChanged('routing');
    routingChanged();
    return out;
  });
  post('/api/routing/cancel', async () => {
    const out = await routing.cancelPending();
    routingChanged();
    return out;
  });
  post('/api/routing/run', async () => {
    const out = await routing.runNow();
    log({ level: 'info', category: 'routing', action: 'run', message: '已手动触发调度检查。' });
    accountsChanged('routing');
    routingChanged();
    return out;
  });

  post('/api/config', async ({ body }) => {
    const out = await manager.updateConfig(body);
    const parts = [body?.model ? `默认模型 ${out.model}` : '', body?.agentMode ? `执行模式 ${out.agentMode}` : ''].filter(Boolean);
    log({ level: 'audit', category: 'config', action: 'update_model', message: `已更新${parts.join('、') || '默认模型'}` });
    configChanged();
    return out;
  });
  post('/api/config/diff', ({ body }) => management.previewConfigDiff(body), LARGE_JSON_BODY_BYTES);
  post('/api/config/apply', ({ body }) => {
    const out = management.applyConfigDocument(body);
    configChanged();
    return out;
  }, LARGE_JSON_BODY_BYTES);
  post('/api/config/rollback', () => {
    const out = management.rollbackConfigDocument();
    configChanged();
    return out;
  });
  post('/api/context', async ({ body }) => {
    const out = await manager.updateContextPreference(body);
    log({ level: 'audit', category: 'config', action: 'context_pref', message: `更新模型上下文上限偏好 (${body.model})` });
    configChanged();
    return out;
  });
  post('/api/terminal/preferences', async ({ body }) => {
    const out = await manager.updateTerminalPreferences(body);
    log({ level: 'audit', category: 'config', action: 'terminal_pref', message: '已更新终端偏好。' });
    configChanged();
    return out;
  });
  post('/api/terminal/action', async ({ body }) => {
    const out = await management.terminalAction(body);
    log({ level: 'audit', category: 'terminal', action: `${body.kind}:${body.action}`, message: `执行终端操作 agy ${body.kind} ${body.action} ${body.name || ''}`.trim() });
    if (body.kind === 'logout') accountsChanged();
    return out;
  });
  post('/api/sessions/export', async ({ body }) => {
    const out = await manager.exportSession(body);
    log({ level: 'info', category: 'sessions', action: 'export', message: `导出会话 ${String(body.sessionId || '').slice(0, 8)} (${out.format})` });
    return out;
  });
  post('/api/logs/clear', () => management.clearLogs());
  post('/api/session/logout', ({ res }) => {
    res.setHeader('Set-Cookie', sessionCookieHeader(true));
    return { ok: true };
  });
  post('/api/server/shutdown', () => {
    log({ level: 'audit', category: 'system', action: 'shutdown', message: '管理台收到停止请求。' });
    setTimeout(() => {
      close();
      if (typeof options.onShutdown === 'function') options.onShutdown();
    }, 60).unref?.();
    return { ok: true, stopping: true };
  });

  function openEventStream(req, res) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.write(`retry: 3000\nevent: connected\ndata: ${JSON.stringify({ ok: true, pid: process.pid, ts: Date.now() })}\n\n`);
    sseClients.add(res);
    const drop = () => sseClients.delete(res);
    req.on('close', drop);
    res.on('error', drop);
  }

  async function handleUnlock(req, res, remoteAddress) {
    if (!requestOriginMatches(req)) return respondJson(res, 403, { ok: false, error: '请从管理台页面内操作。' });
    if (unlockBlocked(remoteAddress)) return respondJson(res, 429, { ok: false, error: '尝试次数过多，请稍后再试。' });
    const body = await readJsonBody(req);
    if (!safeTokenMatches(String(body?.key || '').trim(), token)) {
      noteUnlockFailure(remoteAddress);
      return respondJson(res, 401, { ok: false, code: 'INVALID_KEY', error: '访问密钥不正确。' });
    }
    unlockFailures.delete(remoteAddress);
    return respondJson(res, 200, { ok: true }, { 'Set-Cookie': sessionCookieHeader() });
  }

  async function handleRequest(req, res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");

    const remoteAddress = normalizeSocketAddress(req.socket.remoteAddress);
    const allowedClient = host === '127.0.0.1' ? isLoopbackAddress(remoteAddress) : isPrivateNetworkAddress(remoteAddress);
    if (!allowedClient) return respondJson(res, 403, { ok: false, error: '该入口仅供本机或局域网设备使用。' });
    if (!hostHeaderMatchesSocket(req, host)) return respondJson(res, 400, { ok: false, error: '请使用本机或局域网 IPv4 地址访问。' });

    let url;
    try { url = new URL(req.url, 'http://127.0.0.1'); }
    catch { return respondJson(res, 400, { ok: false, error: '请求地址无效。' }); }
    const pathname = url.pathname;
    const isRead = req.method === 'GET' || req.method === 'HEAD';

    if (!pathname.startsWith('/api/')) {
      if (!isRead) return respondJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      if (pathname === '/' || pathname === '/index.html') {
        const suppliedKey = url.searchParams.get('key');
        if (suppliedKey !== null && safeTokenMatches(suppliedKey.trim(), token)) {
          // Trade the key in the address bar for a session cookie and drop it from the URL.
          res.writeHead(302, { Location: '/', 'Set-Cookie': sessionCookieHeader(), 'Cache-Control': 'no-store' });
          res.end();
          return;
        }
        const html = renderCliAccountHtml({ keyRejected: suppliedKey !== null });
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(req.method === 'HEAD' ? undefined : html);
        return;
      }
      if (pathname === '/favicon.ico') {
        res.writeHead(204, { 'Cache-Control': 'public, max-age=86400' });
        res.end();
        return;
      }
      const asset = staticAssets().assets.get(pathname);
      if (asset) return sendAsset(req, res, asset, pathname === '/favicon.svg' ? 'public, max-age=86400' : 'public, max-age=31536000, immutable');
      return respondJson(res, 404, { ok: false, error: 'Not Found' });
    }

    res.setHeader('Cache-Control', 'no-store');
    if (pathname === '/api/status' && isRead) {
      return respondJson(res, 200, { ok: true, ...serverInfo(), lanUrls: undefined, sseClients: undefined, now: new Date().toISOString() });
    }
    if (pathname === '/api/session' && req.method === 'POST') return handleUnlock(req, res, remoteAddress);
    if (pathname === '/api/session' && isRead) return respondJson(res, 200, { ok: true, authenticated: isAuthorized(req) });
    if (!isAuthorized(req)) return respondJson(res, 401, { ok: false, code: 'UNAUTHORIZED', error: '访问密钥无效或会话已过期。' });

    if (pathname === '/api/events' && isRead) return openEventStream(req, res);
    const route = routes.get(`${isRead ? 'GET' : req.method} ${pathname}`);
    if (!route) return respondJson(res, 404, { ok: false, error: 'Not Found' });
    let body = {};
    if (req.method === 'POST') {
      // Browsers cannot send the token header cross-site without a CORS preflight,
      // which this server never grants, so only cookie requests need the Origin check.
      const viaHeader = safeTokenMatches(req.headers['x-agy-panel-token'], token);
      if (!viaHeader && !requestOriginMatches(req)) return respondJson(res, 403, { ok: false, error: '请从管理台页面内执行操作。' });
      body = await readJsonBody(req, route.bodyLimit);
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw consoleError('INVALID_BODY', '请求应为 JSON 对象。');
    }
    const result = await route.handler({ req, res, url, body });
    return respondJson(res, 200, result);
  }

  function onRequest(req, res) {
    handleRequest(req, res).catch(err => {
      const known = err instanceof CliAccountError;
      if (!known) console.error('agy console request failed:', err?.message || err);
      respondJson(res, known ? err.statusCode : 500, {
        ok: false,
        code: err?.code || 'INTERNAL_ERROR',
        error: known ? err.message : '管理台暂时无法完成这个请求。'
      });
    });
  }

  // ----- 文件变化：账号与凭据文件始终检查并通知调度引擎；其余文件只在有页面连接时检查 -----
  const statFingerprint = (p) => {
    if (!p) return '';
    try {
      const st = fs.statSync(p);
      return `${st.mtimeMs}:${st.size}`;
    } catch { return ''; }
  };
  const dirFingerprint = (dir) => {
    if (!dir) return '';
    try {
      return fs.readdirSync(dir).sort().map(name => `${name}:${statFingerprint(path.join(dir, name))}`).join('|');
    } catch { return ''; }
  };
  const tokenFile = getCliAccountUiTokenFilePath(stateDir);
  const presenceDir = manager.agCliDir ? path.join(manager.agCliDir, 'presence') : null;
  const fingerprints = {
    token: statFingerprint(manager.tokenPath),
    store: statFingerprint(manager.storePath),
    settings: statFingerprint(manager.cliSettingsPath),
    presence: dirFingerprint(presenceDir),
    accessKey: statFingerprint(tokenFile)
  };
  const watchTimer = setInterval(() => {
    const accessKey = statFingerprint(tokenFile);
    if (accessKey !== fingerprints.accessKey) {
      fingerprints.accessKey = accessKey;
      const next = readCliAccountUiToken(stateDir);
      if (next && next !== token) {
        token = next;
        session = deriveSession(token);
        log({ level: 'audit', category: 'system', action: 'key_rotated', message: '访问密钥已更换，其他设备需要重新输入。' });
        broadcastEvent('session-changed', {});
      }
    }
    const curToken = statFingerprint(manager.tokenPath);
    const curStore = statFingerprint(manager.storePath);
    if (curToken !== fingerprints.token || curStore !== fingerprints.store) {
      fingerprints.token = curToken;
      fingerprints.store = curStore;
      try { routing.notifyAccountsChanged(); } catch {}
      accountsChanged('watcher');
    }
    if (!sseClients.size) return;
    const curSettings = statFingerprint(manager.cliSettingsPath);
    const curPresence = dirFingerprint(presenceDir);
    if (curSettings !== fingerprints.settings) {
      fingerprints.settings = curSettings;
      configChanged('watcher');
    }
    if (curPresence !== fingerprints.presence) {
      fingerprints.presence = curPresence;
      manager.invalidateCaches?.();
      broadcastEvent('sessions-changed', { source: 'watcher' });
    }
  }, WATCH_INTERVAL_MS);
  watchTimer.unref?.();

  const heartbeatTimer = setInterval(() => {
    if (sseClients.size) broadcastEvent('heartbeat', { clients: sseClients.size });
  }, HEARTBEAT_INTERVAL_MS);
  heartbeatTimer.unref?.();

  function close() {
    if (closed) return;
    closed = true;
    clearInterval(watchTimer);
    clearInterval(heartbeatTimer);
    try { routing.stop(); } catch {}
    detachLogListener();
    for (const client of [...sseClients]) {
      try { client.end(); } catch {}
    }
    sseClients.clear();
    try { manager.close?.(); } catch {}
    clearRunningCliAccountUiServer(stateDir, process.pid);
    if (server) {
      try {
        server.closeAllConnections?.();
        server.close();
        server.unref?.();
      } catch {}
    }
  }

  let server = null;
  const maxAttempts = requestedPort === 0 ? 1 : MAX_PORT_ATTEMPTS;
  for (let attempt = 0; attempt < maxAttempts && !server; attempt++) {
    const candidatePort = requestedPort === 0 ? 0 : requestedPort + attempt;
    const candidate = http.createServer(onRequest);
    candidate.keepAliveTimeout = 5000;
    try {
      await new Promise((resolve, reject) => {
        candidate.once('error', reject);
        candidate.listen(candidatePort, host, resolve);
      });
      server = candidate;
    } catch (err) {
      try { candidate.close(); } catch {}
      if (err?.code !== 'EADDRINUSE' || requestedPort === 0) {
        close();
        throw err;
      }
    }
  }
  if (!server) {
    close();
    throw new Error(`无法在 ${host}:${requestedPort} 附近启动 agy 管理台。`);
  }
  boundPort = server.address().port;

  const localHost = host === '0.0.0.0' ? '127.0.0.1' : host;
  const baseUrl = `http://${localHost}:${boundPort}/`;
  const accessUrl = `${baseUrl}?key=${encodeURIComponent(token)}`;
  writeRunningCliAccountUiServer({ pid: process.pid, host, port: boundPort, startedAt }, stateDir);

  if (options.handleSignals) {
    const stop = () => {
      close();
      if (typeof options.onShutdown === 'function') options.onShutdown();
    };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    process.once('exit', () => clearRunningCliAccountUiServer(stateDir, process.pid));
  }

  if (wantsBrowser) openUrlInDefaultBrowser(accessUrl);
  if (!options.manager && options.warm !== false && !process.env.NODE_TEST_CONTEXT) {
    setTimeout(() => { try { manager.warmCaches?.(); } catch {} }, 250).unref?.();
  }
  return {
    ok: true,
    reused: false,
    host,
    port: boundPort,
    pid: process.pid,
    baseUrl,
    url: accessUrl,
    accessToken: token,
    lanUrls: host === '0.0.0.0' ? listLanUrls(boundPort, token, options) : [],
    routes: [...routes.keys()],
    server,
    close
  };
}

// ===== 后台运行：供 node cli.js console 启动、停止与查询 =====

const CONSOLE_LOG_MAX_BYTES = 2 * 1024 * 1024;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function waitUntil(check, timeoutMs, intervalMs = 150) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await check()) return true;
    if (Date.now() >= deadline) return false;
    await sleep(intervalMs);
  }
}

function consoleAddresses(host, port, token) {
  const bindHost = String(host || '127.0.0.1');
  const localHost = bindHost === '0.0.0.0' ? '127.0.0.1' : bindHost;
  const baseUrl = `http://${localHost}:${port}/`;
  return {
    baseUrl,
    url: token ? `${baseUrl}?key=${encodeURIComponent(token)}` : baseUrl,
    lanUrls: bindHost === '0.0.0.0' ? listLanUrls(port, token) : []
  };
}

/** Reads the lock file and asks the recorded port whether a console still answers there. */
async function getConsoleStatus(options = {}) {
  const stateDir = options.stateDir || getStateDir();
  const logFile = getCliAccountUiLogFilePath(stateDir);
  const info = readRunningCliAccountUiServer(stateDir);
  if (!info) return { running: false, stateDir, logFile };
  const status = await probeConsoleStatus(info.host, info.port, options.timeoutMs || 800);
  if (!status) {
    return { running: false, responding: false, pid: Number(info.pid), host: info.host || '127.0.0.1', port: Number(info.port), stateDir, logFile };
  }
  const host = status.host || info.host || '127.0.0.1';
  const port = Number(status.port) || Number(info.port);
  const token = readCliAccountUiToken(stateDir);
  return {
    running: true,
    pid: Number(status.pid) || Number(info.pid),
    host,
    port,
    startedAt: status.startedAt || info.startedAt || null,
    version: status.displayVersion || status.version || null,
    accessToken: token,
    ...consoleAddresses(host, port, token),
    stateDir,
    logFile
  };
}

function readLogFrom(logFile, offset, maxLines = 12) {
  try {
    const text = fs.readFileSync(logFile, 'utf8');
    return text.slice(Math.max(0, Math.min(offset, text.length))).split(/\r?\n/).filter(line => line.trim()).slice(-maxLines).join('\n');
  } catch {
    return '';
  }
}

/**
 * Starts the console as a detached process and waits until it answers.
 * `args` is the command line for process.execPath, normally cli.js console --foreground.
 * A console started meanwhile by another command is accepted as well.
 */
async function startConsoleInBackground(options = {}) {
  const stateDir = options.stateDir || getStateDir();
  const timeoutMs = Number(options.timeoutMs) || 20000;
  const logFile = getCliAccountUiLogFilePath(stateDir);
  fs.mkdirSync(path.dirname(logFile), { recursive: true });
  try {
    if (fs.statSync(logFile).size > CONSOLE_LOG_MAX_BYTES) fs.renameSync(logFile, `${logFile}.1`);
  } catch {}
  const fd = fs.openSync(logFile, 'a', 0o600);
  let offset = 0;
  let child;
  try {
    try { fs.fchmodSync(fd, 0o600); } catch {}
    offset = fs.fstatSync(fd).size;
    fs.writeSync(fd, `--- ${new Date().toISOString()} 启动管理台\n`);
    child = spawn(options.command || process.execPath, Array.isArray(options.args) ? options.args : [], {
      detached: true,
      // A long-running process should not keep the caller's current folder busy.
      cwd: options.cwd || os.homedir(),
      stdio: ['ignore', fd, fd],
      windowsHide: true,
      env: { ...process.env, ...(options.env || {}) }
    });
  } finally {
    fs.closeSync(fd);
  }
  let exited = null;
  const onExit = (code, signal) => { exited = { code, signal }; };
  const onError = (err) => { exited = { error: err }; };
  child.on('exit', onExit);
  child.on('error', onError);
  child.unref();

  try {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const status = await getConsoleStatus({ stateDir, timeoutMs: 600 });
      if (status.running) return { ...status, started: status.pid === child.pid };
      if (exited) {
        const after = await getConsoleStatus({ stateDir, timeoutMs: 600 });
        if (after.running) return { ...after, started: false };
        const detail = readLogFrom(logFile, offset);
        const reason = exited.error ? `：${exited.error.message}` : (Number.isInteger(exited.code) ? `（退出码 ${exited.code}）` : '');
        const err = new Error(`管理台进程启动失败${reason}${detail ? `\n${detail}` : ''}`);
        err.code = 'CONSOLE_START_FAILED';
        err.logFile = logFile;
        throw err;
      }
      await sleep(150);
    }
  } finally {
    child.removeListener('exit', onExit);
    child.removeListener('error', onError);
  }
  try { process.kill(child.pid); } catch {}
  const err = new Error(`管理台在 ${Math.round(timeoutMs / 1000)} 秒内没有就绪，已结束这次启动的进程。日志：${logFile}`);
  err.code = 'CONSOLE_START_TIMEOUT';
  err.logFile = logFile;
  throw err;
}

function postConsoleShutdown(host, port, token, timeoutMs = 2000) {
  const requestHost = host === '0.0.0.0' ? '127.0.0.1' : (host || '127.0.0.1');
  return new Promise(resolve => {
    const request = http.request({
      host: requestHost,
      port,
      path: '/api/server/shutdown',
      method: 'POST',
      timeout: timeoutMs,
      headers: { 'Content-Type': 'application/json', 'Content-Length': 2, 'X-AGY-Panel-Token': token }
    }, response => {
      response.resume();
      response.on('end', () => resolve(response.statusCode === 200));
    });
    request.on('error', () => resolve(false));
    request.on('timeout', () => { request.destroy(); resolve(false); });
    request.end('{}');
  });
}

/**
 * Stops the console recorded in the lock file: asks it to shut down, then waits
 * until the port stops answering. A process that keeps answering gets SIGTERM.
 */
async function stopRunningConsole(options = {}) {
  const stateDir = options.stateDir || getStateDir();
  const timeoutMs = Number(options.timeoutMs) || 6000;
  const info = readRunningCliAccountUiServer(stateDir);
  if (!info) return { ok: true, wasRunning: false };
  const host = info.host || '127.0.0.1';
  const port = Number(info.port);
  const status = await probeConsoleStatus(host, port);
  if (!status) return { ok: false, wasRunning: true, responding: false, pid: Number(info.pid), host, port };
  const pid = Number(status.pid) || Number(info.pid);
  const token = readCliAccountUiToken(stateDir);
  const requested = token ? await postConsoleShutdown(host, port, token) : false;
  const stillAnswering = async () => Boolean(await probeConsoleStatus(host, port, 400));
  let stopped = requested && await waitUntil(async () => !(await stillAnswering()), timeoutMs);
  if (!stopped && pid !== process.pid) {
    try { process.kill(pid, 'SIGTERM'); } catch {}
    stopped = await waitUntil(async () => !isProcessAlive(pid) || !(await stillAnswering()), 3000);
  }
  if (!stopped) return { ok: false, wasRunning: true, responding: true, pid, host, port };
  // A closed port is enough: the exiting process holds no socket the next start needs.
  clearRunningCliAccountUiServer(stateDir, pid);
  return { ok: true, wasRunning: true, pid, host, port };
}

module.exports = {
  DEFAULT_CLI_ACCOUNT_UI_PORT,
  STATUS_KIND,
  getCliAccountUiLockFilePath,
  getCliAccountUiTokenFilePath,
  getCliAccountUiLogFilePath,
  readRunningCliAccountUiServer,
  readCliAccountUiToken,
  getOrCreateCliAccountUiToken,
  rotateCliAccountUiToken,
  probeConsoleStatus,
  listLanUrls,
  openUrlInDefaultBrowser,
  renderCliAccountHtml,
  normalizeBindHost,
  startCliAccountUiServer,
  getConsoleStatus,
  startConsoleInBackground,
  stopRunningConsole
};
