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
const { getStateDir, PROJECT_VERSION } = require('./meter-cli-agy');
const { createCliAccountsManager, CliAccountError } = require('./meter-cli-accounts');
const { createProcessController } = require('./meter-cli-processes');
const { createSwitcher } = require('./meter-cli-switcher');
const { createActivityLog } = require('./meter-cli-activity');
const { createUsageStore, budgetFromPrefs, formatBudget } = require('./meter-cli-usage');
const { createNetworkSettings, detectSystemProxy, testConnectivity, normalizeProxyUrl, redactProxyUrl } = require('./meter-cli-network');
const { collectDiagnostics, formatDiagnosticsReport } = require('./meter-cli-diagnostics');
const { createSessionTools } = require('./meter-cli-session-tools');
const consoleView = require('./meter-cli-management-view');

const DEFAULT_CLI_ACCOUNT_UI_PORT = 15678;
const MAX_PORT_ATTEMPTS = 20;
const MAX_JSON_BODY_BYTES = 32 * 1024;
const MAX_TOOL_COMMANDS = 300;
const ACCESS_TOKEN_PATTERN = /^[A-Za-z0-9._-]{8,256}$/;
const SESSION_MAX_AGE_SECONDS = 30 * 24 * 3600;
const UNLOCK_FAILURE_LIMIT = 10;
const UNLOCK_FAILURE_WINDOW_MS = 60000;
const WATCH_INTERVAL_MS = 2500;
const USAGE_SCAN_INTERVAL_MS = 10000;
const HEARTBEAT_INTERVAL_MS = 20000;
const ATTENTION_INTERVAL_MS = 15000;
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
  const displayVersion = PROJECT_VERSION || '1.0.0';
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

/** Errors meant for the person: a CliAccountError, or any error with a code and a 4xx statusCode. */
function isClientError(err) {
  if (err instanceof CliAccountError) return true;
  const status = err?.statusCode;
  return Number.isInteger(status) && status >= 400 && status < 500 && typeof err?.code === 'string' && typeof err?.message === 'string';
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

  // One console per state directory: two of them would both run waiting and automatic switches.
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

  // The proxy set on the settings page applies to every agy the console starts.
  const network = options.network || createNetworkSettings({ stateDir });
  const manager = options.manager || createCliAccountsManager({
    ...options,
    applyNetwork: env => network.apply(env),
    networkEnv: () => network.env()
  });
  const activity = options.activity || createActivityLog({ stateDir, persist: options.activityLog !== false });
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

  // Changes made within a short moment go out as one event, listing what changed.
  const pendingTopics = new Set();
  let topicTimer = null;
  function changed(...topics) {
    topics.forEach(topic => pendingTopics.add(topic));
    if (topicTimer) return;
    topicTimer = setTimeout(() => {
      topicTimer = null;
      const list = [...pendingTopics];
      pendingTopics.clear();
      broadcastEvent('changed', { topics: list });
    }, 120);
    topicTimer.unref?.();
  }

  const log = entry => activity.append(entry);
  const detachLogListener = activity.onAppend(entry => broadcastEvent('log', entry));

  let switcher = null;
  const processes = options.processes || createProcessController({
    manager,
    stateDir,
    platform: options.platform,
    log,
    notify: () => changed('processes'),
    getSettings: () => {
      const resume = switcher?.settings().resume;
      return resume ? { stalledMinutes: resume.stalledMinutes, continuePrompt: resume.prompt } : {};
    },
    ...(typeof options.listProcesses === 'function' ? { listProcesses: options.listProcesses } : {}),
    ...(typeof options.scanSessions === 'function' ? { scanSessions: options.scanSessions } : {}),
    ...(typeof options.sessionIndex === 'function' ? { sessionIndex: options.sessionIndex } : {}),
    ...(typeof options.transcriptPath === 'function' ? { transcriptPath: options.transcriptPath } : {}),
    ...(typeof options.stopProcess === 'function' ? { stopProcess: options.stopProcess } : {}),
    ...(options.launcher ? { launcher: options.launcher } : {})
  });
  switcher = options.switcher || createSwitcher({
    manager,
    processes,
    stateDir,
    log,
    notify: () => changed('accounts', 'processes'),
    ...(Number(options.switchTickMs) > 0 ? { tickMs: Number(options.switchTickMs) } : {})
  });
  if (options.autoSwitch !== false) switcher.start();

  // Token usage read from agy's transcripts; requests are attributed with the login timeline.
  let emailCache = null;
  function emailById(accountId) {
    if (!emailCache || Date.now() - emailCache.at > 3000) {
      let map = new Map();
      try { map = new Map(manager.getOverview().accounts.map(account => [account.accountId, account.email])); } catch {}
      emailCache = { at: Date.now(), map };
    }
    return emailCache.map.get(accountId) || null;
  }
  const usage = options.usage || createUsageStore({
    agCliDir: manager.agCliDir,
    stateDir,
    timeline: manager.timeline,
    emailOf: emailById,
    titleOf: id => (typeof processes.sessionTitle === 'function' ? processes.sessionTitle(id) : '')
  });
  const contextLimit = () => {
    try { return manager.getAgySettings().contextWindowTokens || null; } catch { return null; }
  };
  // Files, searches and commands of the conversations whose details are open.
  const sessionTools = options.sessionTools || createSessionTools({
    transcriptPath: id => (typeof processes.transcriptOf === 'function'
      ? processes.transcriptOf(id)
      : path.join(manager.agCliDir, 'brain', id, '.system_generated', 'logs', 'transcript.jsonl'))
  });

  log({ level: 'info', category: 'system', action: 'server_boot', message: `管理台已启动（监听 ${host}）` });

  function serverInfo() {
    return {
      kind: STATUS_KIND,
      version: PROJECT_VERSION || '1.0.0',
      displayVersion: PROJECT_VERSION || '1.0.0',
      host,
      port: boundPort,
      pid: process.pid,
      startedAt,
      home: os.homedir(),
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

  function emailOf(accountId) {
    try {
      return manager.getOverview().accounts.find(account => account.accountId === accountId)?.email || accountId;
    } catch {
      return accountId;
    }
  }

  // ----- 路由：GET 读取，POST 变更；带 Cookie 的 POST 校验 Origin -----
  const q = (ctx, name) => ctx.url.searchParams.get(name);
  const flag = (ctx, name) => ctx.url.searchParams.get(name) === '1';
  const routes = new Map();
  const get = (pathname, handler) => routes.set(`GET ${pathname}`, { handler });
  const post = (pathname, handler, bodyLimit = MAX_JSON_BODY_BYTES) => routes.set(`POST ${pathname}`, { handler, bodyLimit });

  /** Running sessions whose context passed the alert threshold set in the console. */
  function contextAlerts(list) {
    const threshold = usage.getPrefs().contextAlertPct;
    if (!threshold) return [];
    const limit = contextLimit();
    const out = [];
    for (const proc of list) {
      const id = proc.session?.sessionId;
      if (!id) continue;
      const info = usage.sessionContext(id, { contextLimit: limit });
      if (!info || info.percent === null || info.percent < threshold) continue;
      out.push({ pid: proc.pid, state: 'context', sessionId: id, title: proc.session?.title || `PID ${proc.pid}`, percent: info.percent });
    }
    return out;
  }

  get('/api/state', async () => {
    const overview = manager.getOverview();
    let processCounts = null;
    try { processCounts = await processes.summary({ extraAlerts: contextAlerts }); } catch {}
    let agy = null;
    try { agy = manager.getAgySettings(); } catch {}
    return { ok: true, overview, processes: processCounts, switch: switcher.getState(overview), agy, server: serverInfo(), generatedAt: Date.now() };
  });

  // 账号
  get('/api/accounts/login', ctx => manager.loginState(q(ctx, 'id')));
  post('/api/accounts/switch', async ({ body }) => {
    try {
      return await switcher.switchTo({ accountId: body.accountId, mode: body.mode || 'now', resume: body.resume || 'terminal', source: 'manual' });
    } finally {
      changed('accounts', 'processes');
    }
  });
  post('/api/accounts/cancel-pending', () => switcher.cancelPending());
  post('/api/accounts/refresh', async ({ body }) => {
    try {
      if (body.all === true) {
        const result = await manager.refreshAll();
        const failed = result.results.filter(row => !row.ok).length;
        log({ level: failed ? 'warn' : 'info', category: 'accounts', action: 'refresh_all', message: `已刷新 ${result.results.length} 个账号的额度${failed ? `，${failed} 个没有成功` : ''}` });
        return result;
      }
      return { ok: true, overview: await manager.refreshAccount(body.accountId || null) };
    } finally {
      changed('accounts');
    }
  });
  post('/api/accounts/remove', async ({ body }) => {
    const email = emailOf(body.accountId);
    const overview = await manager.removeAccount(body.accountId);
    if (switcher.settings().auto.preferred === body.accountId) switcher.updateSettings({ auto: { preferred: null } });
    log({ level: 'audit', category: 'accounts', action: 'remove', message: `已移除账号 ${email}` });
    changed('accounts');
    return overview;
  });
  post('/api/accounts/exclude', async ({ body }) => {
    const overview = await manager.setExcluded(body.accountId, body.excluded);
    log({ level: 'audit', category: 'accounts', action: 'exclude', message: `${body.excluded ? '自动切换将跳过' : '自动切换恢复使用'}账号 ${emailOf(body.accountId)}` });
    changed('accounts');
    return overview;
  });
  post('/api/accounts/import-current', async () => {
    const overview = await manager.importCurrentAccount();
    log({ level: 'audit', category: 'accounts', action: 'import_current', message: `已保存当前登录 ${overview.activeAccountEmail || ''}` });
    changed('accounts');
    return overview;
  });
  post('/api/accounts/login/start', () => {
    const state = manager.startLogin();
    log({ level: 'info', category: 'accounts', action: 'login_start', message: '开始添加账号' });
    return state;
  });
  post('/api/accounts/login/finish', ({ body }) => manager.finishLogin(body.id, body.code));
  post('/api/accounts/login/cancel', ({ body }) => manager.cancelLogin(body.id));

  // 进程
  get('/api/processes', async (ctx) => {
    const snap = await processes.snapshot({ fresh: flag(ctx, 'fresh') });
    await usage.scan().catch(() => {});
    const limit = contextLimit();
    // Context in use and speed of each running session, read from the usage store.
    return {
      ...snap,
      processes: snap.processes.map((proc) => {
        const info = proc.session?.sessionId ? usage.sessionContext(proc.session.sessionId, { contextLimit: limit }) : null;
        if (!info) return proc;
        return {
          ...proc,
          context: {
            usedTokens: info.usedTokens,
            model: info.model,
            limitTokens: info.limitTokens,
            limitSource: info.limitSource,
            percent: info.percent,
            alertPct: info.alertPct,
            tokPerSec: info.tokPerSec,
            totalTokens: info.totalTokens
          }
        };
      })
    };
  });
  post('/api/processes/stop', async ({ body }) => {
    const pids = body.all === true ? null : (Array.isArray(body.pids) ? body.pids.map(Number).filter(n => Number.isInteger(n) && n > 0) : []);
    if (pids !== null && !pids.length) throw consoleError('INVALID_OPERATION', '请选择要停止的进程。');
    const result = await processes.stop({ pids, force: body.force === true, reason: body.force === true ? '强制结束' : '手动停止' });
    switcher.poke();
    return result;
  });
  post('/api/processes/resume', ({ body }) => processes.resume({
    ticketId: body.ticketId ? String(body.ticketId) : null,
    sessionId: body.sessionId ? String(body.sessionId) : null,
    mode: body.mode || 'terminal',
    prompt: typeof body.prompt === 'string' ? body.prompt : null
  }));
  post('/api/processes/dismiss', ({ body }) => processes.dismiss(String(body.ticketId || '')));
  get('/api/processes/task-log', ctx => processes.taskLog(String(q(ctx, 'id') || '')));
  post('/api/processes/task-stop', ({ body }) => processes.stopTask(String(body.id || '')));
  get('/api/processes/folders', () => processes.recentFolders());
  post('/api/processes/launch', ({ body }) => processes.launch({
    cwd: typeof body.cwd === 'string' ? body.cwd : '',
    prompt: typeof body.prompt === 'string' ? body.prompt : '',
    mode: body.mode || 'terminal'
  }));

  // 会话
  get('/api/sessions', ctx => processes.listSessions({
    query: q(ctx, 'q') || '',
    filter: q(ctx, 'filter') || 'all',
    cwd: q(ctx, 'cwd') || '',
    offset: q(ctx, 'offset') || 0,
    limit: q(ctx, 'limit') || 50,
    subagents: flag(ctx, 'subagents')
  }));
  get('/api/sessions/detail', async (ctx) => {
    const detail = await processes.sessionDetail(String(q(ctx, 'id') || ''));
    try {
      await usage.scan();
      detail.usage = usage.session(detail.session.sessionId, { contextLimit: contextLimit() });
    } catch {
      detail.usage = null;
    }
    try {
      detail.toolCounts = await sessionTools.counts(detail.session.sessionId, { live: Boolean(detail.process) });
    } catch {
      detail.toolCounts = null;
    }
    return detail;
  });

  // What a conversation did with its tools. `v` is the version the page has; an unchanged summary is not sent again.
  get('/api/sessions/tools', async (ctx) => {
    const id = String(q(ctx, 'id') || '').toLowerCase();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) {
      throw new CliAccountError('INVALID_SESSION_ID', '会话 ID 无效。', 400);
    }
    const limit = Math.min(MAX_TOOL_COMMANDS, Math.max(1, Number(q(ctx, 'limit')) || 150));
    const tools = await sessionTools.get(id, { live: q(ctx, 'live') === '1', commandLimit: limit });
    if (!tools) throw new CliAccountError('SESSION_NOT_FOUND', '找不到这个会话的记录。', 404);
    if (q(ctx, 'v') && q(ctx, 'v') === tools.version) return { unchanged: true, version: tools.version };
    return tools;
  });

  // 用量
  get('/api/usage', async (ctx) => {
    await usage.scan();
    return usage.summary({ range: q(ctx, 'range') || '7d', account: q(ctx, 'account') || '' });
  });
  get('/api/usage/overview', async (ctx) => {
    await usage.scan();
    return usage.overview({ account: q(ctx, 'account') || '' });
  });
  get('/api/usage/month', async (ctx) => {
    await usage.scan();
    return usage.month({ month: q(ctx, 'month') || '', account: q(ctx, 'account') || '' });
  });
  get('/api/usage/requests', async (ctx) => {
    await usage.scan();
    return usage.requests({
      range: q(ctx, 'range') || '7d',
      account: q(ctx, 'account') || '',
      model: q(ctx, 'model') || '',
      sessionId: String(q(ctx, 'session') || '').toLowerCase(),
      before: q(ctx, 'before'),
      limit: q(ctx, 'limit')
    });
  });

  // 设置
  get('/api/settings', async () => {
    let agy = null;
    let agyError = null;
    try { agy = manager.getAgySettings(); } catch (err) { agyError = err?.message || 'agy settings.json 无法读取。'; }
    return {
      ok: true,
      agy,
      agyError,
      switch: switcher.settings(),
      usage: usage.getPrefs(),
      usageModels: usage.knownModels(),
      network: publicNetwork(),
      runtime: await manager.getRuntime(),
      server: serverInfo()
    };
  });
  get('/api/settings/models', ctx => manager.getModels({ refresh: flag(ctx, 'refresh') }));
  post('/api/settings/agy', async ({ body }) => {
    const input = {};
    for (const key of ['model', 'agentMode', 'contextWindow']) {
      if (Object.prototype.hasOwnProperty.call(body, key)) input[key] = body[key];
    }
    const result = await manager.updateAgySettings(input);
    const parts = [];
    if (input.model) parts.push(`默认模型 ${result.model}`);
    if (input.agentMode) parts.push(`执行模式 ${result.agentMode}`);
    if ('contextWindow' in input) parts.push(result.contextWindow ? `上下文窗口 ${result.contextWindow}` : '上下文窗口恢复默认');
    log({ level: 'audit', category: 'settings', action: 'agy_settings', message: `agy 设置已更新：${parts.join('；')}` });
    changed('settings', 'accounts', 'usage');
    return result;
  });
  post('/api/settings/usage', ({ body }) => {
    const before = usage.getPrefs();
    const input = {};
    for (const key of ['planMonthlyUsd', 'contextBudgets', 'contextAlertPct']) {
      if (Object.prototype.hasOwnProperty.call(body, key)) input[key] = body[key];
    }
    const result = usage.setPrefs(input);
    const parts = [];
    if (before.planMonthlyUsd !== result.planMonthlyUsd) parts.push(result.planMonthlyUsd ? `套餐月费设为 $${result.planMonthlyUsd}` : '已清除套餐月费');
    if (input.contextBudgets && typeof input.contextBudgets === 'object') {
      for (const label of Object.keys(input.contextBudgets)) {
        const tokens = budgetFromPrefs(result, label);
        parts.push(tokens ? `${label} 的上下文预算设为 ${formatBudget(tokens)}` : `${label} 的上下文预算改回跟随 agy`);
      }
    }
    if (before.contextAlertPct !== result.contextAlertPct) parts.push(result.contextAlertPct ? `上下文提醒设为 ${result.contextAlertPct}%` : '已关闭上下文提醒');
    if (parts.length) log({ level: 'audit', category: 'settings', action: 'usage_settings', message: parts.join('；') });
    changed('settings', 'usage', 'processes');
    return { ok: true, usage: result };
  });
  // The browser only sees the proxy address with its password masked; the password stays here.
  function publicNetwork() {
    const current = network.get();
    return { enabled: current.enabled, url: current.display, display: current.display, noProxy: current.noProxy, hasPassword: Boolean(current.url) && current.display !== current.url };
  }
  post('/api/settings/network', ({ body }) => {
    const before = network.get();
    const input = {};
    if (body.useDetected === true) {
      // The system proxy is read again here, so its password never travels to the browser and back.
      const found = detectSystemProxy();
      if (!found) throw consoleError('PROXY_NOT_FOUND', '没有检测到系统代理。', 409);
      Object.assign(input, { url: found.url, enabled: true, ...(found.noProxy ? { noProxy: found.noProxy } : {}) });
    } else {
      for (const key of ['enabled', 'url', 'noProxy']) {
        if (Object.prototype.hasOwnProperty.call(body, key)) input[key] = body[key];
      }
    }
    const result = network.update(input);
    const parts = [];
    if (before.enabled !== result.enabled) parts.push(result.enabled ? `已开启代理 ${result.display}` : '已关闭代理');
    else if (before.url !== result.url) parts.push(result.url ? `代理地址改为 ${result.display}` : '已清除代理地址');
    if (before.noProxy !== result.noProxy) parts.push('不走代理的地址已修改');
    if (parts.length) log({ level: 'audit', category: 'settings', action: 'network_settings', message: parts.join('；'), detail: '之后启动的 agy 生效，正在运行的不变。' });
    changed('settings');
    return { ok: true, network: publicNetwork() };
  });
  get('/api/network/detect', () => {
    const found = detectSystemProxy();
    return { ok: true, proxy: found ? { source: found.source, display: redactProxyUrl(found.url), noProxy: found.noProxy || '' } : null };
  });
  // A second request for the same proxy while a test runs gets the same result.
  const networkTests = new Map();
  post('/api/network/test', async ({ body }) => {
    let proxyUrl = '';
    if (typeof body.url === 'string' && body.url.trim()) {
      proxyUrl = normalizeProxyUrl(body.url);
      if (!proxyUrl) throw new CliAccountError('INVALID_SETTING', '代理地址的格式不对，例如 http://127.0.0.1:7890 或 socks5://127.0.0.1:1080。', 400);
    } else if (body.direct !== true) {
      const current = network.get();
      if (current.enabled) proxyUrl = current.url;
    }
    if (!networkTests.has(proxyUrl)) {
      networkTests.set(proxyUrl, testConnectivity({ proxyUrl }).finally(() => networkTests.delete(proxyUrl)));
    }
    return { ok: true, ...(await networkTests.get(proxyUrl)) };
  });

  // 诊断
  get('/api/diagnostics', async (ctx) => {
    const result = await collectDiagnostics({
      manager,
      usage,
      processes,
      network,
      stateDir,
      server: serverInfo(),
      refresh: flag(ctx, 'refresh')
    });
    return { ...result, report: formatDiagnosticsReport(result) };
  });
  post('/api/diagnostics/reload', async () => {
    await usage.reset?.();
    const results = await Promise.allSettled([
      usage.scan({ force: true }),
      manager.getRuntime({ refresh: true }),
      processes.snapshot({ fresh: true })
    ]);
    log({ level: 'info', category: 'system', action: 'reload_cache', message: '已重新读取会话记录、agy 版本和进程列表' });
    changed('accounts', 'processes', 'usage', 'settings');
    return { ok: true, failed: results.filter(r => r.status === 'rejected').length };
  });
  post('/api/settings/switch', ({ body }) => {
    const result = switcher.updateSettings(body);
    changed('settings', 'accounts');
    return result;
  });
  get('/api/settings/key', () => ({ ok: true, key: token }));
  post('/api/settings/key/rotate', ({ res }) => {
    token = rotateCliAccountUiToken(stateDir);
    session = deriveSession(token);
    fingerprints.accessKey = statFingerprint(tokenFile);
    log({ level: 'audit', category: 'system', action: 'key_rotated', message: '访问密钥已更换，其他设备需要重新输入。' });
    res.setHeader('Set-Cookie', sessionCookieHeader());
    broadcastEvent('session-changed', {});
    return { ok: true, key: token };
  });

  // 日志
  get('/api/logs', ctx => activity.list({
    afterSeq: q(ctx, 'after'),
    level: q(ctx, 'level'),
    category: q(ctx, 'category'),
    query: q(ctx, 'q'),
    limit: q(ctx, 'limit')
  }));
  post('/api/logs/clear', () => activity.clear());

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
      const known = isClientError(err);
      if (!known) console.error('agy console request failed:', err?.message || err);
      respondJson(res, known ? err.statusCode : 500, {
        ok: false,
        code: err?.code || 'INTERNAL_ERROR',
        error: known ? err.message : '管理台暂时无法完成这个请求。',
        ...(known && err.details ? { details: err.details } : {})
      });
    });
  }

  // ----- 文件变化：登录文件、账号库、agy 设置、会话锁目录、访问密钥 -----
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
      return fs.readdirSync(dir).sort().join('|');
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
    // A session starting or ending changes the lock directory: a waiting switch may now run.
    const curPresence = dirFingerprint(presenceDir);
    if (curPresence !== fingerprints.presence) {
      fingerprints.presence = curPresence;
      processes.invalidate?.();
      switcher.poke();
      changed('processes');
    }
    if (!sseClients.size) return;
    const curToken = statFingerprint(manager.tokenPath);
    const curStore = statFingerprint(manager.storePath);
    if (curToken !== fingerprints.token || curStore !== fingerprints.store) {
      fingerprints.token = curToken;
      fingerprints.store = curStore;
      changed('accounts');
    }
    const curSettings = statFingerprint(manager.cliSettingsPath);
    if (curSettings !== fingerprints.settings) {
      fingerprints.settings = curSettings;
      changed('settings', 'accounts');
    }
  }, WATCH_INTERVAL_MS);
  watchTimer.unref?.();

  // New requests in agy's transcripts: pages showing usage reload while someone is looking.
  let usageScanBusy = false;
  const usageTimer = setInterval(async () => {
    if (!sseClients.size || usageScanBusy) return;
    usageScanBusy = true;
    try {
      if (await usage.scan()) changed('usage');
    } catch {
      // The next round tries again.
    } finally {
      usageScanBusy = false;
    }
  }, USAGE_SCAN_INTERVAL_MS);
  usageTimer.unref?.();

  const heartbeatTimer = setInterval(() => {
    if (sseClients.size) broadcastEvent('heartbeat', { clients: sseClients.size });
  }, HEARTBEAT_INTERVAL_MS);
  heartbeatTimer.unref?.();

  // A process that starts to look stuck, runs out of quota or stops on an error changes
  // nothing on disk, so look for it while a page listens: pages notify about each one.
  let attentionKey = null;
  let attentionBusy = false;
  const attentionTimer = setInterval(async () => {
    if (!sseClients.size || attentionBusy) return;
    attentionBusy = true;
    try {
      const summary = await processes.summary();
      const key = (summary.alerts || []).map(alert => `${alert.pid}:${alert.state}`).sort().join(',');
      if (attentionKey !== null && key !== attentionKey) changed('processes');
      attentionKey = key;
    } catch {
      // The next round tries again.
    } finally {
      attentionBusy = false;
    }
  }, Number(options.attentionIntervalMs) || ATTENTION_INTERVAL_MS);
  attentionTimer.unref?.();

  function close() {
    if (closed) return;
    closed = true;
    clearInterval(watchTimer);
    clearInterval(usageTimer);
    clearInterval(heartbeatTimer);
    clearInterval(attentionTimer);
    clearTimeout(topicTimer);
    try { switcher.stop(); } catch {}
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
    setTimeout(() => { usage.scan().catch(() => {}); }, 250).unref?.();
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
