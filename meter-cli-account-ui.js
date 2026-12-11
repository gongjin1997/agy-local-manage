'use strict';

/**
 * agy CLI 账号与终端管理台 HTTP 服务。
 * 默认仅监听回环；显式传入 --host 0.0.0.0 时使用访问密钥保护 API 与局域网访问。
 */

const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const net = require('net');
const { spawn } = require('child_process');
const { getStateDir } = require('./asar-engine');
const { createCliAccountsManager, CliAccountError } = require('./meter-cli-accounts');
const { createManagementService } = require('./meter-cli-management');
const { createRoutingEngine } = require('./meter-cli-routing');
const { managementMarkup, managementStyles, managementClient } = require('./meter-cli-management-view');
const { PROJECT_VERSION, DISPLAY_VERSION } = require('./modules-config');

const DEFAULT_CLI_ACCOUNT_UI_PORT = 15678;
const MAX_PORT_ATTEMPTS = 20;
const MAX_JSON_BODY_BYTES = 32 * 1024;
const ACCESS_TOKEN_PATTERN = /^[A-Za-z0-9._-]{8,256}$/;

function getCliAccountUiLockFilePath(stateDir = null) {
  return path.join(stateDir || getStateDir(), '.cli-account-ui-server.json');
}

function getCliAccountUiTokenFilePath(stateDir = null) {
  return path.join(stateDir || getStateDir(), '.cli-account-ui-token');
}

function readRunningCliAccountUiServer(stateDir = null) {
  const lockFile = getCliAccountUiLockFilePath(stateDir);
  try {
    const info = JSON.parse(fs.readFileSync(lockFile, 'utf8'));
    if (!info || !Number(info.port) || !Number(info.pid)) return null;
    process.kill(Number(info.pid), 0);
    return info;
  } catch (err) {
    if (err?.code !== 'ENOENT') {
      try { fs.unlinkSync(lockFile); } catch {}
    }
    return null;
  }
}

function writeRunningCliAccountUiServer(info, stateDir = null) {
  const lockFile = getCliAccountUiLockFilePath(stateDir);
  fs.mkdirSync(path.dirname(lockFile), { recursive: true });
  fs.writeFileSync(lockFile, JSON.stringify(info, null, 2) + '\n', { mode: 0o600 });
  try { fs.chmodSync(lockFile, 0o600); } catch {}
}

function clearRunningCliAccountUiServer(stateDir = null, expectedPid = process.pid) {
  const lockFile = getCliAccountUiLockFilePath(stateDir);
  try {
    const current = JSON.parse(fs.readFileSync(lockFile, 'utf8'));
    if (!expectedPid || Number(current?.pid) === Number(expectedPid)) fs.unlinkSync(lockFile);
  } catch {}
}

function getOrCreateCliAccountUiToken(stateDir = null, suppliedToken = null) {
  const tokenFile = getCliAccountUiTokenFilePath(stateDir);
  if (suppliedToken !== null && suppliedToken !== undefined) {
    const token = suppliedToken.trim();
    if (!ACCESS_TOKEN_PATTERN.test(token)) {
      throw new Error('访问密钥须为 8 至 256 位，仅可包含字母、数字、点、下划线和连字符。');
    }
    fs.mkdirSync(path.dirname(tokenFile), { recursive: true });
    fs.writeFileSync(tokenFile, token + '\n', { mode: 0o600, flag: 'w' });
    try { fs.chmodSync(tokenFile, 0o600); } catch {}
    return token;
  }
  try {
    const existing = fs.readFileSync(tokenFile, 'utf8').trim();
    if (ACCESS_TOKEN_PATTERN.test(existing)) return existing;
  } catch {}
  const token = crypto.randomBytes(32).toString('base64url');
  fs.mkdirSync(path.dirname(tokenFile), { recursive: true });
  fs.writeFileSync(tokenFile, token + '\n', { mode: 0o600, flag: 'w' });
  try { fs.chmodSync(tokenFile, 0o600); } catch {}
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
  if (!url || process.env.AG_NO_BROWSER_OPEN === '1') return;
  try {
    const command = process.platform === 'win32' ? 'cmd.exe' : (process.platform === 'darwin' ? 'open' : 'xdg-open');
    const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
    const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', () => {});
    child.unref();
  } catch {}
}

function renderCliAccountHtml() {
  const displayVersion = DISPLAY_VERSION || PROJECT_VERSION || '1.0.0';
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>agy CLI 管理台 · ${displayVersion}</title>
  <style>${managementStyles}</style>
</head>
<body>
${managementMarkup}
  <script>(${managementClient})();</script>
</body>
</html>`;
}

function safeTokenMatches(actual, expected) {
  const a = Buffer.from(String(actual || ''));
  const b = Buffer.from(String(expected || ''));
  return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
}

function readJsonBody(req, maxBytes = MAX_JSON_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', chunk => {
      body += chunk;
      if (Buffer.byteLength(body, 'utf8') > maxBytes) {
        reject(new CliAccountError('BODY_TOO_LARGE', '请求内容过大。', 413));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try { resolve(JSON.parse(body)); }
      catch { reject(new CliAccountError('INVALID_JSON', '请求 JSON 无效。', 400)); }
    });
    req.on('error', reject);
  });
}

function respondJson(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(value));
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

async function startCliAccountUiServer(options = {}) {
  const stateDir = options.stateDir || getStateDir();
  const host = normalizeBindHost(options.host || '127.0.0.1');
  const hasExplicitPort = options.port !== undefined && options.port !== null && options.port !== '';
  const requestedPort = hasExplicitPort ? Number(options.port) : DEFAULT_CLI_ACCOUNT_UI_PORT;
  if (!Number.isInteger(requestedPort) || requestedPort < 0 || requestedPort > 65535) {
    throw new Error(`无效端口: ${options.port}`);
  }
  const token = getOrCreateCliAccountUiToken(stateDir, options.accessToken);
  const existing = readRunningCliAccountUiServer(stateDir);

  if (existing && Number(existing.port) === requestedPort && String(existing.host || '127.0.0.1') === host) {
    const probeHost = host === '0.0.0.0' ? '127.0.0.1' : host;
    const alive = await new Promise(resolve => {
      const request = http.get({ host: probeHost, port: existing.port, path: '/api/status', timeout: 800 }, response => {
        response.resume();
        resolve(response.statusCode === 200);
      });
      request.on('error', () => resolve(false));
      request.on('timeout', () => { request.destroy(); resolve(false); });
    });
    if (alive) {
      const baseUrl = `http://${probeHost}:${existing.port}/`;
      const accessUrl = `${baseUrl}?key=${encodeURIComponent(token)}`;
      if (options.open !== false && !options.noOpen) openUrlInDefaultBrowser(accessUrl);
      return {
        ok: true,
        reused: true,
        host,
        port: existing.port,
        pid: existing.pid,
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
    appendLog: entry => management.appendLog?.(entry),
    broadcast: broadcastEvent,
    ...(typeof options.routingNow === 'function' ? { now: options.routingNow } : {}),
    ...(typeof options.routingListProcesses === 'function' ? { listProcesses: options.routingListProcesses } : {}),
    ...(typeof options.routingLoadCalls === 'function' ? { loadCalls: options.routingLoadCalls } : {})
  });
  if (options.routingAutoStart !== false) routing.start();

  const detachLogListener = management.onLog?.(entry => broadcastEvent('log', entry)) || (() => {});
  management.appendLog?.({
    level: 'info',
    category: 'system',
    action: 'server_boot',
    message: `agy CLI 管理台启动完成（监听 ${host}）`
  });

  // 轻量文件指纹轮询：账号与凭据文件始终检查并通知调度引擎，其余目录仅在存在 SSE 客户端时扫描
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
      const list = fs.readdirSync(dir).sort();
      return list.map(name => `${name}:${statFingerprint(path.join(dir, name))}`).join('|');
    } catch { return ''; }
  };
  const presenceDir = manager.agCliDir ? path.join(manager.agCliDir, 'presence') : null;
  let lastMtimes = {
    token: statFingerprint(manager.tokenPath),
    store: statFingerprint(manager.storePath),
    settings: statFingerprint(manager.cliSettingsPath),
    presence: dirFingerprint(presenceDir)
  };
  const watchTimer = setInterval(() => {
    const curToken = statFingerprint(manager.tokenPath);
    const curStore = statFingerprint(manager.storePath);
    if (curToken !== lastMtimes.token || curStore !== lastMtimes.store) {
      lastMtimes.token = curToken;
      lastMtimes.store = curStore;
      try { routing.notifyAccountsChanged(); } catch {}
      broadcastEvent('accounts-changed', { source: 'watcher' });
    }
    if (!sseClients.size) return;
    const curSettings = statFingerprint(manager.cliSettingsPath);
    const curPresence = dirFingerprint(presenceDir);
    if (curSettings !== lastMtimes.settings) {
      lastMtimes.settings = curSettings;
      broadcastEvent('config-changed', { source: 'watcher' });
    }
    if (curPresence !== lastMtimes.presence) {
      lastMtimes.presence = curPresence;
      manager.invalidateCaches?.();
      broadcastEvent('sessions-changed', { source: 'watcher' });
    }
  }, 2500);
  watchTimer.unref?.();

  const heartbeatTimer = setInterval(() => {
    if (!sseClients.size) return;
    broadcastEvent('heartbeat', { clients: sseClients.size });
  }, 20000);
  heartbeatTimer.unref?.();

  let server = null;
  let allocatedPort = requestedPort;
  const maxAttempts = requestedPort === 0 ? 1 : MAX_PORT_ATTEMPTS;
  let attempts = 0;

  while (attempts < maxAttempts) {
    const candidatePort = requestedPort === 0 ? 0 : requestedPort + attempts;
    const candidate = http.createServer(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");

      const remoteAddress = normalizeSocketAddress(req.socket.remoteAddress);
      const allowedClient = host === '127.0.0.1' ? isLoopbackAddress(remoteAddress) : isPrivateNetworkAddress(remoteAddress);
      if (!allowedClient) return respondJson(res, 403, { ok: false, error: '该入口仅供本机或局域网设备使用。' });
      if (!hostHeaderMatchesSocket(req, host)) return respondJson(res, 400, { ok: false, error: '请使用本机或局域网 IPv4 地址访问。' });

      let requestUrl;
      try { requestUrl = new URL(req.url, 'http://127.0.0.1'); }
      catch { return respondJson(res, 400, { ok: false, error: '请求地址无效。' }); }
      const pathname = requestUrl.pathname;
      if (['/assets/native-renderer.js', '/assets/native-core.js'].includes(pathname) && req.method === 'GET') {
        const stream = fs.createReadStream(path.join(__dirname, pathname.endsWith('-core.js') ? 'meter-core.js' : 'meter-renderer.js'));
        stream.once('error', () => { if (!res.headersSent) res.writeHead(503); res.end(); });
        res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
        stream.pipe(res);
        return;
      }

      if (pathname === '/' || pathname === '/index.html') {
        if (!['GET', 'HEAD'].includes(req.method)) return respondJson(res, 405, { ok: false, error: 'Method Not Allowed' });
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(req.method === 'HEAD' ? '' : renderCliAccountHtml());
        return;
      }
      if (pathname === '/favicon.ico' && req.method === 'GET') {
        res.writeHead(204);
        res.end();
        return;
      }
      if (pathname === '/api/status' && req.method === 'GET') {
        return respondJson(res, 200, {
          ok: true,
          kind: 'agy-cli-account-ui',
          version: PROJECT_VERSION || '1.0.0',
          displayVersion: DISPLAY_VERSION || PROJECT_VERSION || '1.0.0',
          host,
          port: server?.address()?.port || candidatePort,
          pid: process.pid,
          now: new Date().toISOString()
        });
      }

      if (!safeTokenMatches(req.headers['x-agy-panel-token'], token)) {
        return respondJson(res, 401, { ok: false, error: '访问密钥无效。' });
      }
      try {
        if (pathname === '/api/events' && req.method === 'GET') {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no'
          });
          res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, pid: process.pid, ts: Date.now() })}\n\n`);
          sseClients.add(res);
          req.on('close', () => sseClients.delete(res));
          res.on('error', () => sseClients.delete(res));
          return;
        }
        if (pathname === '/api/accounts' && req.method === 'GET') {
          return respondJson(res, 200, await Promise.resolve(manager.getOverview()));
        }
        if (pathname === '/api/quota/fleet' && req.method === 'GET') {
          return respondJson(res, 200, await Promise.resolve(manager.getQuotaFleet()));
        }
        if (pathname === '/api/telemetry/live' && req.method === 'GET') {
          return respondJson(res, 200, await manager.getLiveTelemetry({
            windowMinutes: Number(requestUrl.searchParams.get('window') || requestUrl.searchParams.get('windowMinutes') || 180),
            refresh: requestUrl.searchParams.get('refresh') === '1'
          }));
        }
        if (pathname === '/api/logs' && req.method === 'GET') {
          return respondJson(res, 200, management.getLogs({
            afterSeq: Number(requestUrl.searchParams.get('afterSeq') || 0),
            level: requestUrl.searchParams.get('level') || '',
            query: requestUrl.searchParams.get('q') || '',
            limit: Number(requestUrl.searchParams.get('limit') || 200)
          }));
        }
        if (pathname === '/api/config/document' && req.method === 'GET') {
          return respondJson(res, 200, management.getConfigDocument());
        }
        if (pathname === '/api/health/diagnostics' && req.method === 'GET') {
          return respondJson(res, 200, await management.getDiagnostics());
        }
        if (req.method === 'GET') {
          if (pathname === '/api/routing') return respondJson(res, 200, await routing.getState());
          if (pathname === '/api/routing/history') {
            return respondJson(res, 200, routing.getHistory({ limit: Number(requestUrl.searchParams.get('limit') || 100) }));
          }
          if (pathname === '/api/insights/forecast') return respondJson(res, 200, await routing.getForecast());
          if (pathname === '/api/insights/attribution') {
            return respondJson(res, 200, await routing.getAttribution({ period: requestUrl.searchParams.get('period') || 'today' }));
          }
          if (pathname === '/api/alerts') return respondJson(res, 200, await routing.getAlerts());
        }
        if (pathname === '/api/usage' && req.method === 'GET') {
          return respondJson(res, 200, await manager.getUsage(requestUrl.searchParams.get('period') || 'today', {
            account: requestUrl.searchParams.get('account'),
            model: requestUrl.searchParams.get('model'),
            source: requestUrl.searchParams.get('source'),
            refresh: requestUrl.searchParams.get('refresh') === '1'
          }));
        }
        if (req.method === 'GET') {
          if (pathname === '/api/accounts/tools') return respondJson(res, 200, manager.previewTools());
          if (pathname === '/api/accounts/login') return respondJson(res, 200, manager.loginState(requestUrl.searchParams.get('id')));
          if (pathname === '/api/sessions/detail') return respondJson(res, 200, await Promise.resolve(manager.getSessionDetail(requestUrl.searchParams.get('sessionId'), requestUrl.searchParams.get('source'))));
          if (pathname === '/api/terminal') return respondJson(res, 200, await management.catalog(requestUrl.searchParams.get('refresh') === '1'));
          if (pathname === '/api/terminal/help') return respondJson(res, 200, await management.help(requestUrl.searchParams.get('name'), requestUrl.searchParams.get('sub')));
          if (pathname === '/api/terminal/list') return respondJson(res, 200, await management.inventory(requestUrl.searchParams.get('kind')));
        }
        if (pathname === '/api/sessions' && req.method === 'GET') {
          return respondJson(res, 200, await Promise.resolve(manager.getSessions({ refresh: requestUrl.searchParams.get('refresh') === '1' })));
        }
        if (pathname === '/api/models' && req.method === 'GET') {
          return respondJson(res, 200, await manager.getModels({ refresh: requestUrl.searchParams.get('refresh') === '1' }));
        }
        if (pathname === '/api/config' && req.method === 'GET') {
          return respondJson(res, 200, await Promise.resolve(manager.getConfig()));
        }
        if (pathname === '/api/runtime' && req.method === 'GET') {
          return respondJson(res, 200, await manager.getRuntime());
        }
        if (pathname === '/api/system' && req.method === 'GET') {
          return respondJson(res, 200, await manager.getSystemInfo());
        }
        if (req.method === 'POST') {
          if (!requestOriginMatches(req)) return respondJson(res, 403, { ok: false, error: '请从账号管理页内执行操作。' });
          const largeBody = pathname === '/api/accounts/import-json' || pathname.startsWith('/api/config/');
          const body = await readJsonBody(req, largeBody ? 256 * 1024 : MAX_JSON_BODY_BYTES);
          if (!body || typeof body !== 'object' || Array.isArray(body)) throw new CliAccountError('INVALID_BODY', '请求应为 JSON 对象。');
          if (pathname === '/api/logs/clear') return respondJson(res, 200, management.clearLogs());
          if (pathname === '/api/routing/policy') {
            const out = await routing.updatePolicy(body);
            broadcastEvent('routing-changed', { source: 'api' });
            return respondJson(res, 200, out);
          }
          if (pathname === '/api/routing/schedule') {
            const out = await routing.scheduleSwitch(body.accountId, {
              source: 'manual',
              reason: typeof body.reason === 'string' ? body.reason : undefined
            });
            if (out.applied) broadcastEvent('accounts-changed', { source: 'routing' });
            broadcastEvent('routing-changed', { source: 'api' });
            return respondJson(res, 200, out);
          }
          if (pathname === '/api/routing/cancel') {
            const out = await routing.cancelPending();
            broadcastEvent('routing-changed', { source: 'api' });
            return respondJson(res, 200, out);
          }
          if (pathname === '/api/routing/run') {
            const out = await routing.runNow();
            management.appendLog?.({ level: 'info', category: 'routing', action: 'run', message: '已手动触发调度检查。' });
            broadcastEvent('accounts-changed', { source: 'routing' });
            broadcastEvent('routing-changed', { source: 'api' });
            return respondJson(res, 200, out);
          }
          if (pathname === '/api/config/diff') return respondJson(res, 200, management.previewConfigDiff(body));
          if (pathname === '/api/config/apply') {
            const out = management.applyConfigDocument(body);
            broadcastEvent('config-changed', { source: 'api' });
            return respondJson(res, 200, out);
          }
          if (pathname === '/api/config/rollback') {
            const out = management.rollbackConfigDocument();
            broadcastEvent('config-changed', { source: 'api' });
            return respondJson(res, 200, out);
          }
          if (pathname === '/api/accounts/policy') {
            const out = await manager.updateAccountPolicy(body.accountId, body);
            management.appendLog?.({ level: 'audit', category: 'accounts', action: 'policy', message: `已更新账号策略 (${body.accountId})` });
            broadcastEvent('accounts-changed', { source: 'api' });
            return respondJson(res, 200, out);
          }
          if (pathname === '/api/accounts/verify') {
            const out = await manager.verifyAccount(body.accountId);
            management.appendLog?.({ level: out.verified ? 'audit' : 'warn', category: 'accounts', action: 'verify', message: `账号凭据验活：${out.email}`, detail: out.message });
            broadcastEvent('accounts-changed', { source: 'api' });
            return respondJson(res, 200, out);
          }
          if (pathname === '/api/accounts/import-json') {
            const out = await manager.importCredentialJson(body);
            management.appendLog?.({ level: 'audit', category: 'accounts', action: 'import_json', message: `JSON 凭据导入成功 ${out.imported} 个，跳过 ${out.skipped} 个` });
            broadcastEvent('accounts-changed', { source: 'api' });
            return respondJson(res, 200, out);
          }
          if (pathname === '/api/accounts/batch') {
            const out = await manager.batchAccountsAction(body);
            management.appendLog?.({ level: out.failed ? 'warn' : 'audit', category: 'accounts', action: `batch_${body.action}`, message: `批量操作 ${body.action}：成功 ${out.succeeded}/${out.total}` });
            broadcastEvent('accounts-changed', { source: 'api' });
            return respondJson(res, 200, out);
          }
          if (pathname.startsWith('/api/native/')) {
            const routeName = pathname.slice('/api/native/'.length);
            const out = await management.native(routeName, body);
            if (['save-settings', 'accounts-action', 'import-desktop', 'save-to-desktop'].includes(routeName)) {
              management.appendLog?.({ level: 'audit', category: 'native', action: routeName, message: `执行共享配置/账号操作：${routeName}` });
              broadcastEvent('accounts-changed', { source: 'native' });
            }
            return respondJson(res, 200, out);
          }
          if (pathname === '/api/sessions/export') {
            const out = await manager.exportSession(body);
            management.appendLog?.({ level: 'info', category: 'sessions', action: 'export', message: `导出会话 ${String(body.sessionId || '').slice(0, 8)} (${out.format})` });
            return respondJson(res, 200, out);
          }
          if (pathname === '/api/terminal/action') {
            const out = await management.terminalAction(body);
            management.appendLog?.({ level: 'audit', category: 'terminal', action: `${body.kind}:${body.action}`, message: `执行终端操作 agy ${body.kind} ${body.action} ${body.name || ''}`.trim() });
            return respondJson(res, 200, out);
          }
          if (pathname === '/api/terminal/preferences') {
            const out = await manager.updateTerminalPreferences(body);
            management.appendLog?.({ level: 'audit', category: 'config', action: 'terminal_pref', message: '已更新终端全局偏好。' });
            broadcastEvent('config-changed', { source: 'api' });
            return respondJson(res, 200, out);
          }
          if (pathname === '/api/accounts/tools') {
            const out = await manager.importTools(body.emails);
            management.appendLog?.({ level: 'audit', category: 'accounts', action: 'import_tools', message: `导入 Tools 账号：成功 ${out.imported}，跳过 ${out.skipped}` });
            broadcastEvent('accounts-changed', { source: 'api' });
            return respondJson(res, 200, out);
          }
          if (pathname === '/api/accounts/login/start') {
            management.appendLog?.({ level: 'audit', category: 'accounts', action: 'oauth_start', message: '已启动独立 Google OAuth 登录流程。' });
            return respondJson(res, 200, await manager.startLogin());
          }
          if (pathname === '/api/accounts/login/finish') return respondJson(res, 200, manager.finishLogin(body.id, body.code));
          if (pathname === '/api/accounts/login/cancel') return respondJson(res, 200, manager.cancelLogin(body.id));
          if (pathname === '/api/accounts/import-current') {
            const out = await manager.importCurrentAccount();
            management.appendLog?.({ level: 'audit', category: 'accounts', action: 'import_current', message: `已保存当前登录账号 ${out.activeAccountEmail || ''}`.trim() });
            broadcastEvent('accounts-changed', { source: 'api' });
            return respondJson(res, 200, out);
          }
          if (pathname === '/api/accounts/refresh') {
            const overview = body.accountId ? await manager.refreshAccount(body.accountId) : await manager.refreshActiveQuota();
            management.appendLog?.({ level: 'info', category: 'accounts', action: 'refresh_quota', message: body.accountId ? `已刷新账号额度 (${body.accountId})` : '已刷新当前账号官方额度。' });
            broadcastEvent('accounts-changed', { source: 'api' });
            return respondJson(res, 200, overview);
          }
          if (pathname === '/api/accounts/switch') {
            routing.expectManualSwitch?.(body.accountId);
            const out = await manager.switchAccount(body.accountId);
            await routing.onManualSwitch?.(out);
            broadcastEvent('routing-changed', { source: 'api' });
            management.appendLog?.({ level: 'audit', category: 'accounts', action: 'switch', message: `已切换 agy 登录账号至 ${out.activeAccountEmail || body.accountId}` });
            broadcastEvent('accounts-changed', { source: 'api' });
            return respondJson(res, 200, out);
          }
          if (pathname === '/api/accounts/remove') {
            const out = await manager.removeAccount(body.accountId);
            management.appendLog?.({ level: 'audit', category: 'accounts', action: 'remove', message: `已移除账号备份 (${body.accountId})` });
            broadcastEvent('accounts-changed', { source: 'api' });
            return respondJson(res, 200, out);
          }
          if (pathname === '/api/config') {
            const out = await manager.updateConfig(body);
            management.appendLog?.({ level: 'audit', category: 'config', action: 'update_model', message: `默认模型更新为 ${out.model} (${out.agentMode})` });
            broadcastEvent('config-changed', { source: 'api' });
            return respondJson(res, 200, out);
          }
          if (pathname === '/api/context') {
            const out = await manager.updateContextPreference(body);
            management.appendLog?.({ level: 'audit', category: 'config', action: 'context_pref', message: `更新模型上下文上限偏好 (${body.model})` });
            return respondJson(res, 200, out);
          }
        }
        return respondJson(res, 404, { ok: false, error: 'Not Found' });
      } catch (err) {
        const status = err instanceof CliAccountError ? err.statusCode : 500;
        const message = err instanceof CliAccountError ? err.message : 'CLI 管理台暂时不可用。';
        if (!(err instanceof CliAccountError)) console.error('CLI account UI request failed:', err?.message || err);
        return respondJson(res, status, { ok: false, code: err?.code || 'INTERNAL_ERROR', error: message });
      }
    });

    try {
      await new Promise((resolve, reject) => {
        candidate.once('error', reject);
        candidate.listen(candidatePort, host, resolve);
      });
      server = candidate;
      allocatedPort = server.address().port;
      break;
    } catch (err) {
      try { candidate.close(); } catch {}
      if (err?.code === 'EADDRINUSE' && requestedPort !== 0) {
        attempts += 1;
        continue;
      }
      throw err;
    }
  }
  if (!server) throw new Error(`无法在 ${host}:${requestedPort} 附近启动 agy CLI 账号管理页。`);

  const localHost = host === '0.0.0.0' ? '127.0.0.1' : host;
  const baseUrl = `http://${localHost}:${allocatedPort}/`;
  const accessUrl = `${baseUrl}?key=${encodeURIComponent(token)}`;
  const lanUrls = host === '0.0.0.0' ? listLanUrls(allocatedPort, token, options) : [];
  writeRunningCliAccountUiServer({
    pid: process.pid,
    host,
    port: allocatedPort,
    startedAt: new Date().toISOString()
  }, stateDir);

  const close = () => {
    clearInterval(watchTimer);
    clearInterval(heartbeatTimer);
    try { routing.stop(); } catch {}
    detachLogListener();
    for (const client of [...sseClients]) {
      try { client.end(); } catch {}
    }
    sseClients.clear();
    manager.close?.();
    clearRunningCliAccountUiServer(stateDir, process.pid);
    try {
      if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
      if (typeof server.closeIdleConnections === 'function') server.closeIdleConnections();
      server.close();
      server.unref?.();
    } catch {}
  };
  process.once('exit', () => clearRunningCliAccountUiServer(stateDir, process.pid));
  process.once('SIGINT', close);
  process.once('SIGTERM', close);

  if (options.open !== false && !options.noOpen) openUrlInDefaultBrowser(accessUrl);
  if (!options.manager && options.warm !== false && !process.env.NODE_TEST_CONTEXT) {
    setTimeout(() => { try { manager.warmCaches?.(); } catch {} }, 250).unref?.();
  }
  return {
    ok: true,
    reused: false,
    host,
    port: allocatedPort,
    pid: process.pid,
    baseUrl,
    url: accessUrl,
    accessToken: token,
    lanUrls,
    server,
    close
  };
}

module.exports = {
  DEFAULT_CLI_ACCOUNT_UI_PORT,
  getCliAccountUiLockFilePath,
  getCliAccountUiTokenFilePath,
  readRunningCliAccountUiServer,
  getOrCreateCliAccountUiToken,
  listLanUrls,
  renderCliAccountHtml,
  startCliAccountUiServer
};
