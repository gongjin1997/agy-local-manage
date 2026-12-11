/* 公共工具：HTML 转义模板、请求、全局状态、事件分发、提示、弹窗与页面路由。
 * 构建时所有脚本按顺序拼接进同一个函数作用域。 */

// ===== HTML 模板 =====
class SafeHtml {
  constructor(text) { this.text = text; }
  toString() { return this.text; }
}
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, ch => ESCAPES[ch]);
}
function raw(text) {
  return new SafeHtml(String(text ?? ''));
}
function htmlValue(value) {
  if (value === null || value === undefined || value === false || value === true) return '';
  if (value instanceof SafeHtml) return value.text;
  if (Array.isArray(value)) return value.map(htmlValue).join('');
  return escapeHtml(value);
}
/** Tagged template: interpolated values are escaped unless they come from html`` or raw(). */
function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += htmlValue(values[i]) + strings[i + 1];
  return new SafeHtml(out);
}
function attrIf(name, condition) {
  return condition ? raw(` ${name}`) : '';
}
/** For aria-pressed / aria-selected: html`` drops booleans, so spell them out. */
function ariaBool(value) {
  return value ? 'true' : 'false';
}

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const renderedHtml = new WeakMap();
/**
 * Replaces an element's content only when the markup changed. Keeps focus and
 * caret position on an element with an id inside it.
 */
function patch(el, content) {
  if (!el) return false;
  const next = htmlValue(content);
  if (renderedHtml.get(el) === next) return false;
  const active = document.activeElement;
  const keep = active && active !== el && el.contains(active) && active.id ? {
    id: active.id,
    start: typeof active.selectionStart === 'number' ? active.selectionStart : null,
    end: typeof active.selectionEnd === 'number' ? active.selectionEnd : null
  } : null;
  renderedHtml.set(el, next);
  el.innerHTML = next;
  if (keep) {
    const again = document.getElementById(keep.id);
    if (again && el.contains(again)) {
      again.focus({ preventScroll: true });
      if (keep.start !== null && typeof again.setSelectionRange === 'function') {
        try { again.setSelectionRange(keep.start, keep.end); } catch {}
      }
    }
  }
  return true;
}
function forgetRendered(el) {
  if (el) renderedHtml.delete(el);
}

// ===== 图标（线性图标，统一 24×24 画布） =====
const ICON_PATHS = {
  refresh: '<path d="M20 11a8 8 0 0 0-14.6-4.5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.6 4.5L20 16"/><path d="M20 20v-4h-4"/>',
  swap: '<path d="M7 4 3 8l4 4"/><path d="M3 8h14"/><path d="m17 20 4-4-4-4"/><path d="M21 16H7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16.5 9.5"/>',
  alert: '<path d="M12 3.5 2.5 20h19L12 3.5Z"/><path d="M12 10v4.5"/><path d="M12 17.5h.01"/>',
  error: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><path d="M12 7.5h.01"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pause: '<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>',
  auto: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18" /><path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" stroke="none"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9"/><path d="m17 6 3 3"/><path d="m14 9 2 2"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3"/><path d="M13 15h4"/>',
  power: '<path d="M12 3v8"/><path d="M6.3 6.8a8 8 0 1 0 11.4 0"/>',
  play: '<path d="M7 5v14l11-7L7 5Z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  logout: '<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4"/><path d="M10 16l-4-4 4-4"/><path d="M6 12h10"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>',
  panelClose: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/><path d="m16 10-2 2 2 2"/>',
  panelOpen: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/><path d="m14 10 2 2-2 2"/>',
  home: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/>',
  chart: '<path d="M4 20V4"/><path d="M4 20h16"/><path d="M8 16v-5M12 16V8M16 16v-3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1.2-3.5 3.6-5.2 6.5-5.2s5.3 1.7 6.5 5.2"/><path d="M15.5 4.8a3.5 3.5 0 0 1 0 6.4"/><path d="M18 14.8c1.6.7 2.8 2.4 3.5 5.2"/>',
  cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M10 10h4v4h-4z"/><path d="M9 2.5V6M15 2.5V6M9 18v3.5M15 18v3.5M2.5 9H6M2.5 15H6M18 9h3.5M18 15h3.5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z"/><path d="M14 3v5h5"/>',
  external: '<path d="M14 4h6v6"/><path d="M20 4 10 14"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
  chat: '<path d="M20 15a2 2 0 0 1-2 2H8l-4 3.5V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9Z"/><path d="M8 9h8M8 12.5h5"/>',
  bell: '<path d="M6 9.5a6 6 0 0 1 12 0c0 4.5 1.5 6 2 7H4c.5-1 2-2.5 2-7Z"/><path d="M10 19.5a2 2 0 0 0 4 0"/>',
  star: '<path d="m12 3.8 2.5 5.2 5.6.7-4.1 3.9 1 5.6-5-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.7L12 3.8Z"/>',
  send: '<path d="M4 12 20 4l-4 16-4-6.5L4 12Z"/><path d="M12 13.5 20 4"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z"/>',
  palette: '<path d="M12 3a9 9 0 0 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.6-1-2.6 0-.9.7-1.6 1.7-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3Z"/><circle cx="7.5" cy="11" r="1.1"/><circle cx="10" cy="7" r="1.1"/><circle cx="14.5" cy="7" r="1.1"/>',
  pulse: '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>',
  layers: '<path d="m12 3.5 9 4.5-9 4.5L3 8l9-4.5Z"/><path d="m3 12.5 9 4.5 9-4.5"/><path d="m3 16.5 9 4.5 9-4.5"/>',
  download: '<path d="M12 4v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M5 19.5h14"/>',
  chevronLeft: '<path d="m14.5 6-6 6 6 6"/>',
  chevronRight: '<path d="m9.5 6 6 6-6 6"/>'
};
function icon(name, extraClass = '') {
  return raw(`<svg class="i${extraClass ? ' ' + extraClass : ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICON_PATHS[name] || ''}</svg>`);
}
const TONE_ICONS = { good: 'checkCircle', warning: 'alert', serious: 'alert', critical: 'error', info: 'info', muted: 'pause', accent: 'info' };
function toneIcon(tone) {
  return html`<span class="status-icon" data-tone="${tone}">${icon(TONE_ICONS[tone] || 'info')}</span>`;
}

// ===== 格式化 =====
const numberFormat = new Intl.NumberFormat('zh-CN');
function fmtInt(value) {
  const n = Number(value);
  return Number.isFinite(n) ? numberFormat.format(Math.round(n)) : '—';
}
function fmtTokens(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  if (abs >= 1e9) return trimZeros((n / 1e9).toFixed(abs >= 1e10 ? 1 : 2)) + 'B';
  if (abs >= 1e6) return trimZeros((n / 1e6).toFixed(abs >= 1e7 ? 1 : 2)) + 'M';
  if (abs >= 1e4) return trimZeros((n / 1e3).toFixed(abs >= 1e5 ? 0 : 1)) + 'K';
  return numberFormat.format(Math.round(n));
}
/** 1.50 → 1.5, 2.00 → 2. */
function trimZeros(text) {
  return text.includes('.') ? text.replace(/0+$/, '').replace(/\.$/, '') : text;
}
/** A context limit the way agy's settings write it: 200K, 1M. agy's M is 1,048,576 Token and its K is 1,000. */
function fmtLimit(tokens) {
  const n = Number(tokens);
  if (!(n > 0)) return '—';
  if (n >= 262144 && n % 262144 === 0) return `${trimZeros((n / 1048576).toFixed(2))}M`;
  if (n % 1000 === 0) return `${n / 1000}K`;
  return fmtTokens(n);
}
function fmtPct(fraction, { digits = null } = {}) {
  if (fraction === null || fraction === undefined || !Number.isFinite(Number(fraction))) return '—';
  const pct = Number(fraction) * 100;
  const places = digits !== null ? digits : (pct > 0 && pct < 10 && Math.abs(pct - Math.round(pct)) > 0.05 ? 1 : 0);
  return pct.toFixed(places);
}
function fmtPctValue(pct) {
  if (pct === null || pct === undefined || !Number.isFinite(Number(pct))) return '—';
  return fmtPct(Number(pct) / 100);
}
const pad2 = n => String(n).padStart(2, '0');
function toMs(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}
function fmtClock(value) {
  const ms = toMs(value);
  if (ms === null) return '—';
  const d = new Date(ms);
  const now = new Date();
  const hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  if (d.toDateString() === now.toDateString()) return `今天 ${hm}`;
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (d.toDateString() === tomorrow.toDateString()) return `明天 ${hm}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return `昨天 ${hm}`;
  return d.getFullYear() === now.getFullYear()
    ? `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${hm}`
    : `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${hm}`;
}
function fmtDateTime(value) {
  const ms = toMs(value);
  if (ms === null) return '—';
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}
function fmtSpan(ms) {
  const minutes = Math.max(0, Math.round(ms / 60000));
  if (minutes < 1) return '不到 1 分钟';
  if (minutes < 60) return `${minutes} 分钟`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours < 24) return rest && hours < 10 ? `${hours} 小时 ${rest} 分` : `${hours} 小时`;
  const days = Math.floor(hours / 24);
  const restHours = hours % 24;
  return restHours && days < 7 ? `${days} 天 ${restHours} 小时` : `${days} 天`;
}
function fmtRelative(value) {
  const ms = toMs(value);
  if (ms === null) return '—';
  const diff = ms - Date.now();
  if (Math.abs(diff) < 45000) return '刚刚';
  return diff > 0 ? `${fmtSpan(diff)}后` : `${fmtSpan(-diff)}前`;
}
function basename(p) {
  const text = String(p || '');
  const parts = text.split(/[\\/]+/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : text;
}
/** A path shortened from the left so its last folders stay readable. */
/** Shows the home directory as ~ and keeps the end of long paths. */
function shortPath(p, max = 48) {
  let text = String(p || '');
  const home = String(store.state?.server?.home || '').replace(/[\\/]+$/, '');
  if (home && (text === home || text.startsWith(home + '/') || text.startsWith(home + '\\'))) text = '~' + text.slice(home.length);
  if (text.length <= max) return text;
  const parts = text.split(/([\\/])/);
  let out = '';
  for (let i = parts.length - 1; i >= 0; i--) {
    if ((parts[i] + out).length > max - 1) break;
    out = parts[i] + out;
  }
  return `…${out || text.slice(-(max - 1))}`;
}

// ===== 事件总线 =====
const bus = {
  handlers: new Map(),
  on(name, fn) {
    if (!this.handlers.has(name)) this.handlers.set(name, new Set());
    this.handlers.get(name).add(fn);
    return () => this.handlers.get(name)?.delete(fn);
  },
  emit(name, payload) {
    for (const fn of [...(this.handlers.get(name) || [])]) {
      try { fn(payload); } catch (err) { console.error(err); }
    }
  }
};

// ===== 请求 =====
class ApiError extends Error {
  constructor(code, message, status, data = null) {
    super(message);
    this.code = code;
    this.status = status;
    this.data = data;
  }
}
function withQuery(path, params) {
  if (!params) return path;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    query.set(key, String(value));
  }
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}
const api = {
  async request(method, path, body, { auth = true, signal } = {}) {
    const init = { method, headers: { Accept: 'application/json' }, credentials: 'same-origin', cache: 'no-store' };
    if (body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    if (signal) init.signal = signal;
    let response;
    try {
      response = await fetch(path, init);
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
      throw new ApiError('NETWORK', '连接不到管理台，请确认它仍在运行。', 0);
    }
    const text = await response.text();
    let data = null;
    if (text) {
      try { data = JSON.parse(text); } catch { data = null; }
    }
    if (response.status === 401 && auth) {
      bus.emit('unauthorized');
      throw new ApiError('UNAUTHORIZED', data?.error || '需要访问密钥。', 401, data);
    }
    if (!response.ok || data?.ok === false) {
      throw new ApiError(data?.code || `HTTP_${response.status}`, data?.error || `请求未完成（${response.status}）。`, response.status, data);
    }
    return data;
  },
  get(path, params, options) { return this.request('GET', withQuery(path, params), undefined, options); },
  post(path, body = {}, options) { return this.request('POST', path, body, options); }
};

// ===== 全局状态 =====
const store = {
  state: null,
  stateAt: 0,
  stateError: null,
  conn: 'connecting',
  busy: new Set()
};
let stateInFlight = null;
let stateQueued = false;
let stateTimer = null;

function setState(next) {
  store.state = next;
  store.stateAt = Date.now();
  store.stateError = null;
  bus.emit('state', next);
}
/** Puts an overview returned by an action in place before the next full refresh. */
function applyOverview(overview) {
  if (!overview || !Array.isArray(overview.accounts) || !store.state) return;
  store.state = { ...store.state, overview };
  bus.emit('state', store.state);
}
/** Reloads /api/state. Concurrent calls share one request; a call during a request queues one more. */
function refreshState({ soon = false } = {}) {
  if (soon) {
    clearTimeout(stateTimer);
    stateTimer = setTimeout(() => { refreshState(); }, 300);
    return Promise.resolve(store.state);
  }
  if (stateInFlight) {
    stateQueued = true;
    return stateInFlight;
  }
  stateInFlight = api.get('/api/state')
    .then((data) => { setState(data); return data; })
    .catch((err) => {
      if (err?.status !== 401) {
        store.stateError = err;
        bus.emit('state-error', err);
      }
      return null;
    })
    .finally(() => {
      stateInFlight = null;
      if (stateQueued) {
        stateQueued = false;
        refreshState();
      }
    });
  return stateInFlight;
}

// 页面数据缓存：同一个键在有效期内复用，正在请求时共享同一个 Promise。
const resources = new Map();
function loadResource(key, loader, { ttl = 30000, force = false } = {}) {
  const entry = resources.get(key);
  if (!force && entry?.data !== undefined && Date.now() - entry.at < ttl) return Promise.resolve(entry.data);
  if (entry?.promise) return entry.promise;
  const promise = Promise.resolve()
    .then(loader)
    .then((data) => {
      resources.set(key, { data, at: Date.now(), error: null });
      bus.emit('resource', key);
      return data;
    })
    .catch((err) => {
      const previous = resources.get(key);
      resources.set(key, { data: previous?.data, at: previous?.at || 0, error: err });
      bus.emit('resource', key);
      throw err;
    });
  resources.set(key, { ...(entry || {}), promise });
  return promise;
}
function setResource(key, data) {
  resources.set(key, { data, at: Date.now(), error: null });
  bus.emit('resource', key);
}
function peekResource(key) {
  return resources.get(key) || null;
}
function invalidateResources(prefix) {
  for (const key of [...resources.keys()]) {
    if (key === prefix || key.startsWith(prefix + ':')) {
      const entry = resources.get(key);
      if (entry && !entry.promise) entry.at = 0;
    }
  }
}

// ===== 任务状态：按键记录正在进行的操作，重绘后按钮仍保持忙碌 =====
function isBusy(key) {
  return store.busy.has(key);
}
function busyAttrs(key) {
  return isBusy(key) ? raw(' disabled aria-busy="true"') : '';
}
async function runTask(key, fn, { success = '', silent = false } = {}) {
  if (key && store.busy.has(key)) return undefined;
  if (key) {
    store.busy.add(key);
    bus.emit('busy', key);
  }
  try {
    const result = await fn();
    if (success) toast(typeof success === 'function' ? success(result) : success, 'good');
    return result;
  } catch (err) {
    if (!silent && err?.status !== 401 && err?.name !== 'AbortError') toast(err?.message || '操作没有完成。', 'critical');
    return undefined;
  } finally {
    if (key) {
      store.busy.delete(key);
      bus.emit('busy', key);
    }
  }
}

// ===== 提示消息 =====
function toast(message, tone = 'info', { timeout } = {}) {
  const host = $('#toasts');
  if (!host || !message) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = htmlValue(html`${toneIcon(tone === 'good' ? 'good' : tone)}<div class="toast-text">${message}</div><button type="button" class="icon-btn" aria-label="关闭">${icon('close')}</button>`);
  const remove = () => {
    el.remove();
  };
  el.querySelector('button').addEventListener('click', remove);
  host.appendChild(el);
  while (host.children.length > 4) host.firstElementChild.remove();
  setTimeout(remove, timeout || (tone === 'critical' ? 8000 : 4200));
}

/** Puts text on the clipboard; resolves false when the browser refuses. */
async function writeClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

async function copyText(text, label = '内容') {
  if (await writeClipboard(text)) toast(`已复制${label}。`, 'good');
  else toast('复制没有成功，请手动选择文本复制。', 'warning');
}


// ===== 弹窗 =====
const dialogState = { onClose: null, resolve: null };
function dialogEl() {
  return $('#dialog');
}
/**
 * Opens the shared dialog. `body` and `foot` are html`` fragments; actions
 * inside use the normal data-action handlers.
 */
function openDialog({ title, subtitle = '', body = '', foot = '', wide = false, className = '', onClose = null, bare = false }) {
  const el = dialogEl();
  if (el.open) closeDialog(null, { silent: true });
  el.className = `dialog${wide ? ' wide' : ''}${className ? ' ' + className : ''}`;
  forgetRendered(el);
  el.setAttribute('aria-label', title);
  el.innerHTML = bare ? htmlValue(body) : htmlValue(html`
    <div class="dialog-head">
      <div class="grow">
        <h2 id="dialog-title">${title}</h2>
        ${subtitle ? html`<p class="dialog-sub">${subtitle}</p>` : ''}
      </div>
      <button type="button" class="icon-btn" data-action="dialog-close" aria-label="关闭">${icon('close')}</button>
    </div>
    <div class="dialog-body" id="dialog-body">${body}</div>
    ${foot ? html`<div class="dialog-foot" id="dialog-foot">${foot}</div>` : ''}`);
  dialogState.onClose = onClose;
  el.showModal();
  const focusTarget = el.querySelector('[autofocus]') || el.querySelector('.dialog-body input, .dialog-body textarea, .dialog-body select');
  if (focusTarget) focusTarget.focus();
  return el;
}
function closeDialog(result = null, { silent = false } = {}) {
  const el = dialogEl();
  const onClose = dialogState.onClose;
  const resolve = dialogState.resolve;
  dialogState.onClose = null;
  dialogState.resolve = null;
  if (el.open) el.close();
  el.innerHTML = '';
  forgetRendered(el);
  if (!silent && typeof onClose === 'function') onClose(result);
  if (resolve) resolve(result);
}
function updateDialogBody(content) {
  patch($('#dialog-body'), content);
}
function updateDialogFoot(content) {
  patch($('#dialog-foot'), content);
}
function dialogOpen(className) {
  const el = dialogEl();
  return el.open && (!className || el.classList.contains(className));
}
/** Resolves true when the person confirms. */
function confirmAction({ title, message = '', confirmLabel = '确认', danger = false, detail = '' }) {
  return new Promise((resolve) => {
    openDialog({
      title,
      body: html`${message ? html`<p>${message}</p>` : ''}${detail ? html`<p class="muted small">${detail}</p>` : ''}`,
      foot: html`<button type="button" class="btn" data-action="dialog-close">取消</button>
        <button type="button" class="btn ${danger ? 'danger solid' : 'primary'}" data-action="dialog-confirm" autofocus>${confirmLabel}</button>`
    });
    dialogState.resolve = value => resolve(value === true);
  });
}
/** Asks for one line of text. Resolves the text, or null when cancelled. */
function promptText({ title, message = '', label = '', value = '', placeholder = '', hint = '', confirmLabel = '确定' }) {
  return new Promise((resolve) => {
    openDialog({
      title,
      body: html`<form data-form="dialog-prompt" id="dialog-prompt-form" class="prompt-form">
        ${message ? html`<p>${message}</p>` : ''}
        <label class="field"><span class="field-label">${label}</span><input name="value" value="${value}" placeholder="${placeholder}" autocomplete="off" spellcheck="false" autofocus></label>
        ${hint ? html`<p class="field-help">${hint}</p>` : ''}
      </form>`,
      foot: html`<button type="button" class="btn" data-action="dialog-close">取消</button>
        <button type="submit" form="dialog-prompt-form" class="btn primary">${confirmLabel}</button>`
    });
    dialogState.resolve = result => resolve(typeof result === 'string' ? result : null);
  });
}

// ===== 事件委托 =====
const actions = Object.create(null);
const forms = Object.create(null);
const inputs = Object.create(null);
function defineActions(map) { Object.assign(actions, map); }
function defineForms(map) { Object.assign(forms, map); }
function defineInputs(map) { Object.assign(inputs, map); }

defineActions({
  'dialog-close': () => closeDialog(null),
  'dialog-confirm': () => closeDialog(true)
});
defineForms({
  'dialog-prompt': form => closeDialog(String(new FormData(form).get('value') ?? '').trim())
});

function installDelegates() {
  document.addEventListener('click', (event) => {
    const el = event.target.closest('[data-action]');
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
    const fn = actions[el.dataset.action];
    if (!fn) return;
    event.preventDefault();
    fn(el, event);
  });
  document.addEventListener('submit', (event) => {
    const form = event.target.closest('form[data-form]');
    if (!form) return;
    event.preventDefault();
    const fn = forms[form.dataset.form];
    if (fn) fn(form, event);
  });
  const onInput = (event) => {
    const el = event.target.closest('[data-input]');
    if (!el) return;
    const fn = inputs[el.dataset.input];
    if (fn) fn(el, event);
  };
  document.addEventListener('input', onInput);
  document.addEventListener('change', (event) => {
    const el = event.target.closest('[data-change]');
    if (!el) return;
    const fn = inputs[el.dataset.change];
    if (fn) fn(el, event);
  });
  const dialog = dialogEl();
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeDialog(null);
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) closeDialog(null);
  });
}

// ===== 路由 =====
const pages = new Map();
let currentPage = null;
let currentPageId = '';
function definePage(id, page) {
  pages.set(id, { id, ...page });
}
function pageFromHash() {
  const hash = location.hash.replace(/^#\/?/, '');
  const [id, ...rest] = hash.split('/');
  return { id: pages.has(id) ? id : 'home', params: rest.map(decodeURIComponent) };
}
function navigate(id, ...params) {
  const next = `#/${[id, ...params.map(encodeURIComponent)].join('/')}`;
  if (location.hash === next) route();
  else location.hash = next;
}
function route() {
  const { id, params } = pageFromHash();
  const view = $('#view');
  if (currentPage && currentPageId !== id && typeof currentPage.unmount === 'function') {
    try { currentPage.unmount(); } catch (err) { console.error(err); }
  }
  const page = pages.get(id);
  const changed = currentPageId !== id;
  currentPage = page;
  currentPageId = id;
  for (const link of $$('#nav a[data-page]')) {
    if (link.dataset.page === id) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  document.title = `${page.title} · agy 控制台`;
  document.body.classList.remove('nav-open');
  if (changed) {
    forgetRendered(view);
    view.innerHTML = '';
    view.scrollTop = 0;
    view.classList.remove('scrolled');
  }
  page.mount(view, params, { changed });
}
/** Re-renders the visible page from the data it already has. */
function renderCurrentPage() {
  if (currentPage && typeof currentPage.render === 'function' && store.state) {
    try { currentPage.render(); } catch (err) { console.error(err); }
  }
}
