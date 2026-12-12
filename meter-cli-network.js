'use strict';

/**
 * 网络与代理（对应桌面版的「免 TUN 本地代理」）。
 *
 * agy 要能连上 Google 的服务。没有开 TUN 模式时，可以让 agy 经本地代理连接：管理台保存一个
 * 代理地址，启动 agy（新任务、续跑、登录、刷新额度、读取模型）时写进 HTTPS_PROXY 等环境变量。
 * 连通性测试直接或经代理连接 agy 用到的 Google 服务，给出每一项的结果和耗时。
 */

const fs = require('fs');
const path = require('path');
const net = require('net');
const tls = require('tls');
const { execFileSync } = require('child_process');

const NETWORK_FILE = 'cli-console-network.json';
const PROTOCOLS = new Set(['http:', 'https:', 'socks5:', 'socks5h:']);
const ALWAYS_DIRECT = ['localhost', '127.0.0.1', '::1'];
const PROXY_KEYS = ['HTTPS_PROXY', 'https_proxy', 'HTTP_PROXY', 'http_proxy', 'ALL_PROXY', 'all_proxy', 'NO_PROXY', 'no_proxy'];
const TEST_TARGETS = [
  { host: 'oauth2.googleapis.com', label: '登录' },
  { host: 'cloudcode-pa.googleapis.com', label: '模型与额度' },
  { host: 'daily-cloudcode-pa.googleapis.com', label: '对话' }
];
const TEST_TIMEOUT_MS = 8000;
const SOCKS_REPLIES = {
  1: '代理服务器出错',
  2: '代理规则不允许',
  3: '网络不可达',
  4: '主机不可达',
  5: '连接被拒绝',
  6: 'TTL 过期',
  7: '不支持的命令',
  8: '不支持的地址类型'
};

function settingError(message) {
  const err = new Error(message);
  err.code = 'INVALID_SETTING';
  err.statusCode = 400;
  return err;
}

/** `127.0.0.1:7890` becomes http://127.0.0.1:7890; null when the text is not a usable proxy address. */
function normalizeProxyUrl(raw) {
  const text = String(raw ?? '').trim();
  if (!text || /\s/.test(text) || text.length > 300) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `http://${text}`;
  let url;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  const protocol = url.protocol.toLowerCase();
  if (!PROTOCOLS.has(protocol) || !url.hostname) return null;
  if ((url.pathname && url.pathname !== '/') || url.search || url.hash) return null;
  const port = url.port ? Number(url.port) : (protocol === 'https:' ? 443 : protocol === 'http:' ? 80 : 1080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  const auth = url.username ? `${url.username}${url.password ? `:${url.password}` : ''}@` : '';
  return `${protocol}//${auth}${url.hostname}:${port}`;
}

/** The address with its password hidden, for logs and reports. */
function redactProxyUrl(raw) {
  try {
    const url = new URL(raw);
    if (url.password) url.password = '***';
    return url.toString().replace(/\/$/, '');
  } catch {
    return '';
  }
}

/** Hosts that never go through the proxy; this machine is always one of them. */
function normalizeNoProxy(raw) {
  const items = String(raw ?? '').split(/[,;\s]+/).map(s => s.trim()).filter(Boolean);
  const seen = new Set(items.map(s => s.toLowerCase()));
  for (const host of ALWAYS_DIRECT.slice().reverse()) {
    if (!seen.has(host)) items.unshift(host);
  }
  return [...new Set(items)].slice(0, 64).join(',');
}

/** Proxy variables for an agy child process. socks5h becomes socks5, which Go's HTTP client accepts. */
function proxyEnv(settings) {
  if (!settings?.enabled || !settings.url) return {};
  const url = settings.url.replace(/^socks5h:/i, 'socks5:');
  const noProxy = normalizeNoProxy(settings.noProxy);
  return {
    HTTPS_PROXY: url, https_proxy: url,
    HTTP_PROXY: url, http_proxy: url,
    ALL_PROXY: url, all_proxy: url,
    NO_PROXY: noProxy, no_proxy: noProxy
  };
}

/**
 * The environment with the console's proxy applied. Proxy variables in any letter case are replaced,
 * so a leftover `Https_Proxy` on Windows cannot shadow the configured one.
 */
function applyProxyEnv(baseEnv, settings) {
  const extra = proxyEnv(settings);
  if (!Object.keys(extra).length) return { ...baseEnv };
  const managed = new Set(PROXY_KEYS.map(k => k.toLowerCase()));
  const env = {};
  for (const [key, value] of Object.entries(baseEnv || {})) {
    if (!managed.has(key.toLowerCase())) env[key] = value;
  }
  return Object.assign(env, extra);
}

/** The proxy this computer is set to use: Windows Internet settings, macOS network settings, or the environment. */
function detectSystemProxy({ platform = process.platform, env = process.env, exec = execFileSync } = {}) {
  const candidate = (raw, scheme = 'http') => {
    const text = String(raw || '').trim();
    if (!text) return null;
    return normalizeProxyUrl(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `${scheme}://${text}`);
  };
  try {
    if (platform === 'win32') {
      const out = String(exec('reg.exe', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'], {
        encoding: 'utf8', timeout: 2000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore']
      }) || '');
      const enable = out.match(/^\s*ProxyEnable\s+REG_DWORD\s+(?:0x([0-9a-f]+)|(\d+))/im);
      const enabled = enable ? (enable[1] ? parseInt(enable[1], 16) : parseInt(enable[2], 10)) === 1 : false;
      const server = out.match(/^\s*ProxyServer\s+REG_SZ\s+(.+)$/im)?.[1]?.trim();
      const bypass = out.match(/^\s*ProxyOverride\s+REG_SZ\s+(.+)$/im)?.[1]?.trim() || '';
      if (enabled && server) {
        let url = null;
        if (server.includes('=')) {
          const map = {};
          for (const pair of server.split(';')) {
            const eq = pair.indexOf('=');
            if (eq > 0) map[pair.slice(0, eq).trim().toLowerCase()] = pair.slice(eq + 1).trim();
          }
          url = candidate(map.https || map.http, 'http') || candidate(map.socks || map.socks5, 'socks5');
        } else {
          url = candidate(server, 'http');
        }
        if (url) return { url, noProxy: bypass.replace(/;/g, ','), source: 'Windows 系统代理' };
      }
    } else if (platform === 'darwin') {
      const out = String(exec('scutil', ['--proxy'], { encoding: 'utf8', timeout: 2000, stdio: ['ignore', 'pipe', 'ignore'] }) || '');
      const field = key => out.match(new RegExp(`^\\s*${key}\\s*:\\s*(.+)$`, 'm'))?.[1]?.trim() || '';
      for (const [kind, scheme] of [['HTTPS', 'http'], ['HTTP', 'http'], ['SOCKS', 'socks5']]) {
        if (field(`${kind}Enable`) === '1' && field(`${kind}Proxy`) && field(`${kind}Port`)) {
          const url = candidate(`${field(`${kind}Proxy`)}:${field(`${kind}Port`)}`, scheme);
          if (url) return { url, noProxy: '', source: 'macOS 系统代理' };
        }
      }
    }
  } catch {}
  const fromEnv = candidate(env.HTTPS_PROXY || env.https_proxy || env.HTTP_PROXY || env.http_proxy || env.ALL_PROXY || env.all_proxy, 'http');
  if (fromEnv) return { url: fromEnv, noProxy: String(env.NO_PROXY || env.no_proxy || ''), source: '环境变量' };
  return null;
}

/** Saved proxy settings of the console. */
function createNetworkSettings({ stateDir = null } = {}) {
  const file = stateDir ? path.join(stateDir, NETWORK_FILE) : null;
  const normalize = (saved) => {
    const url = normalizeProxyUrl(saved?.url) || '';
    return { enabled: Boolean(saved?.enabled && url), url, noProxy: saved?.noProxy ? normalizeNoProxy(saved.noProxy) : '' };
  };
  let proxy = normalize(null);
  if (file) {
    try { proxy = normalize(JSON.parse(fs.readFileSync(file, 'utf8')).proxy); } catch {}
  }

  function save() {
    if (!file) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ version: 1, proxy }, null, 2) + '\n', { mode: 0o600 });
    fs.renameSync(tmp, file);
  }

  function get() {
    return { ...proxy, display: proxy.url ? redactProxyUrl(proxy.url) : '' };
  }

  function update(patch = {}) {
    const next = { ...proxy };
    if (Object.prototype.hasOwnProperty.call(patch, 'url')) {
      const raw = String(patch.url ?? '').trim();
      if (!raw) next.url = '';
      else {
        const url = normalizeProxyUrl(raw);
        if (!url) throw settingError('代理地址的格式不对，例如 http://127.0.0.1:7890 或 socks5://127.0.0.1:1080。');
        next.url = url;
      }
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'noProxy')) {
      const raw = String(patch.noProxy ?? '');
      if (raw.length > 2000) throw settingError('不走代理的地址太长了。');
      next.noProxy = raw.trim() ? normalizeNoProxy(raw) : '';
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'enabled')) {
      if (typeof patch.enabled !== 'boolean') throw settingError('代理开关应为 true 或 false。');
      next.enabled = patch.enabled;
    }
    if (next.enabled && !next.url) throw settingError('先填写代理地址，再开启代理。');
    proxy = next;
    save();
    return get();
  }

  return {
    get,
    update,
    /** Variables to add to the environment of each agy the console starts. */
    env: () => proxyEnv(proxy),
    apply: baseEnv => applyProxyEnv(baseEnv, proxy)
  };
}

function describeNetworkError(err, viaProxy) {
  const code = err?.code || '';
  if (code === 'ECONNREFUSED') return viaProxy ? '代理拒绝连接，检查代理软件是否在运行、端口是否正确' : '连接被拒绝';
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return viaProxy ? '找不到代理服务器的地址' : '解析不到域名，可能需要代理';
  if (code === 'ETIMEDOUT') return viaProxy ? '经代理连接超时' : '连接超时，可能需要代理';
  if (code === 'ECONNRESET' || code === 'EPIPE') return '连接被重置';
  if (code === 'EHOSTUNREACH' || code === 'ENETUNREACH') return '网络不可达';
  if (/CERT|SELF_SIGNED|UNABLE_TO_VERIFY/i.test(code)) return '证书校验没有通过，可能被中间人拦截';
  return err?.message || '连接失败';
}

/** SOCKS5 handshake and CONNECT on an open socket; calls ready() once the tunnel is up. */
function socksConnect(socket, proxy, host, port, ready, fail) {
  const user = decodeURIComponent(proxy.username || '');
  const pass = decodeURIComponent(proxy.password || '');
  if (Buffer.byteLength(user) > 255 || Buffer.byteLength(pass) > 255 || Buffer.byteLength(host) > 255) {
    fail(new Error('SOCKS5 的用户名、密码或主机名太长'));
    return;
  }
  const methods = user ? [0x00, 0x02] : [0x00];
  let stage = 'method';
  let buf = Buffer.alloc(0);
  const sendConnect = () => {
    const name = Buffer.from(host);
    socket.write(Buffer.concat([Buffer.from([0x05, 0x01, 0x00, 0x03, name.length]), name, Buffer.from([port >> 8, port & 0xff])]));
  };
  const onData = (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    if (stage === 'method') {
      if (buf.length < 2) return;
      const ver = buf[0];
      const method = buf[1];
      buf = buf.subarray(2);
      if (ver !== 0x05) return fail(new Error('这个地址不是 SOCKS5 代理'));
      if (method === 0x02 && user) {
        stage = 'auth';
        const u = Buffer.from(user);
        const p = Buffer.from(pass);
        socket.write(Buffer.concat([Buffer.from([0x01, u.length]), u, Buffer.from([p.length]), p]));
        return;
      }
      if (method !== 0x00) return fail(new Error('SOCKS5 代理要求的认证方式不支持'));
      stage = 'connect';
      sendConnect();
      return;
    }
    if (stage === 'auth') {
      if (buf.length < 2) return;
      const status = buf[1];
      buf = buf.subarray(2);
      if (status !== 0x00) return fail(new Error('SOCKS5 代理的用户名或密码不对'));
      stage = 'connect';
      sendConnect();
      return;
    }
    if (buf.length < 5) return;
    if (buf[1] !== 0x00) return fail(new Error(`SOCKS5 代理没有连上目标：${SOCKS_REPLIES[buf[1]] || buf[1]}`));
    const atyp = buf[3];
    const len = atyp === 0x01 ? 4 : atyp === 0x04 ? 16 : atyp === 0x03 ? 1 + buf[4] : -1;
    if (len < 0) return fail(new Error('SOCKS5 代理的回复看不懂'));
    if (buf.length < 4 + len + 2) return;
    socket.removeListener('data', onData);
    ready();
  };
  socket.on('data', onData);
  socket.write(Buffer.from([0x05, methods.length, ...methods]));
}

/** Opens TLS to host:443, directly or through the proxy, and returns the HTTP status of a HEAD request. */
function probeHost(host, proxyUrl, timeoutMs = TEST_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const proxy = proxyUrl ? new URL(proxyUrl) : null;
    let settled = false;
    let raw = null;
    let secure = null;
    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { secure?.destroy(); } catch {}
      try { raw?.destroy(); } catch {}
      if (err) reject(err);
      else resolve(value);
    };
    const timer = setTimeout(() => finish(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })), timeoutMs);
    const startTls = (socket) => {
      secure = tls.connect({
        ...(socket ? { socket } : { host, port: 443 }),
        servername: host,
        ALPNProtocols: ['http/1.1']
      });
      secure.once('error', err => finish(err));
      secure.once('secureConnect', () => {
        secure.write(`HEAD / HTTP/1.1\r\nHost: ${host}\r\nUser-Agent: agy-console\r\nConnection: close\r\n\r\n`);
      });
      let text = '';
      secure.on('data', (chunk) => {
        text += chunk.toString('latin1');
        const m = /^HTTP\/[12](?:\.[01])? (\d{3})/.exec(text);
        if (m) finish(null, Number(m[1]));
        else if (text.length > 4096) finish(new Error('返回的内容不是 HTTP'));
      });
      secure.once('end', () => finish(new Error('连接被对方关闭')));
    };
    if (!proxy) {
      startTls(null);
      return;
    }
    const secureProxy = proxy.protocol === 'https:';
    const port = Number(proxy.port) || (secureProxy ? 443 : proxy.protocol === 'http:' ? 80 : 1080);
    const hostname = proxy.hostname.replace(/^\[|\]$/g, '');
    raw = secureProxy ? tls.connect({ host: hostname, port, servername: hostname }) : net.connect({ host: hostname, port });
    raw.once('error', err => finish(err));
    raw.once(secureProxy ? 'secureConnect' : 'connect', () => {
      if (proxy.protocol.startsWith('socks')) {
        socksConnect(raw, proxy, host, 443, () => startTls(raw), err => finish(err));
        return;
      }
      const user = decodeURIComponent(proxy.username || '');
      const auth = user ? `Proxy-Authorization: Basic ${Buffer.from(`${user}:${decodeURIComponent(proxy.password || '')}`).toString('base64')}\r\n` : '';
      raw.write(`CONNECT ${host}:443 HTTP/1.1\r\nHost: ${host}:443\r\n${auth}\r\n`);
      let head = Buffer.alloc(0);
      const onData = (chunk) => {
        head = Buffer.concat([head, chunk]);
        const end = head.indexOf('\r\n\r\n');
        if (end < 0) {
          if (head.length > 8192) finish(new Error('代理的回复看不懂'));
          return;
        }
        raw.removeListener('data', onData);
        const line = head.subarray(0, head.indexOf('\r\n')).toString('latin1');
        const m = /^HTTP\/1\.[01] (\d{3})/.exec(line);
        if (!m || m[1] !== '200') {
          finish(Object.assign(new Error(m?.[1] === '407' ? '代理要求用户名和密码' : `代理没有建立连接：${line.slice(0, 80)}`), { code: 'PROXY_REFUSED' }));
          return;
        }
        startTls(raw);
      };
      raw.on('data', onData);
    });
  });
}

/** Connects to each service agy uses, directly or through `proxyUrl`, in parallel. */
async function testConnectivity({ proxyUrl = '', targets = TEST_TARGETS, timeoutMs = TEST_TIMEOUT_MS, probe = probeHost } = {}) {
  const viaProxy = Boolean(proxyUrl);
  const results = await Promise.all(targets.map(async (target) => {
    const started = Date.now();
    try {
      const status = await probe(target.host, proxyUrl || null, timeoutMs);
      return { host: target.host, label: target.label, ok: true, status, ms: Date.now() - started };
    } catch (err) {
      return { host: target.host, label: target.label, ok: false, error: describeNetworkError(err, viaProxy), ms: Date.now() - started };
    }
  }));
  return {
    allOk: results.every(r => r.ok),
    via: viaProxy ? redactProxyUrl(proxyUrl) : 'direct',
    results,
    testedAt: Date.now()
  };
}

module.exports = {
  NETWORK_FILE,
  TEST_TARGETS,
  normalizeProxyUrl,
  redactProxyUrl,
  normalizeNoProxy,
  proxyEnv,
  applyProxyEnv,
  detectSystemProxy,
  createNetworkSettings,
  describeNetworkError,
  probeHost,
  testConnectivity
};
