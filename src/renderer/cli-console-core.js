/* ==========================================================================
   agy CLI 管理台 · 核心运行时
   所有 cli-console-*.js 会被按顺序拼接进同一个函数作用域：
   core → charts → page-* → boot。页面文件只依赖本文件导出的标识符。
   ========================================================================== */

/* ---------- 1. DOM 与字符串工具 ---------- */
const byId = id => document.getElementById(id);
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const setText = (id, value) => { const el = typeof id === 'string' ? byId(id) : id; if (el) el.textContent = value == null ? '' : String(value); };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const debounce = (fn, ms = 200) => { let t = null; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

const ICONS = {
  refresh: '<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 20v-4h-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  swap: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 2.5"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  alert: '<path d="M12 8v5M12 16.5v.01"/>',
  info: '<path d="M12 11v5M12 7.5v.01"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
  shield: '<path d="M12 3 5 6v6c0 4.2 3 7.4 7 9 4-1.6 7-4.8 7-9V6z"/><path d="m9 12 2 2 4-4"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  moon: '<path d="M20.5 13.5A8.5 8.5 0 1 1 10.5 3.5a6.6 6.6 0 0 0 10 10z"/>',
  paper: '<rect x="5" y="3.5" width="14" height="17" rx="2"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>'
};
const icon = (name, cls = '') => '<svg viewBox="0 0 24 24"' + (cls ? ' class="' + cls + '"' : '') + ' aria-hidden="true">' + (ICONS[name] || '') + '</svg>';

/* ---------- 2. 格式化 ---------- */
const pad2 = x => String(x).padStart(2, '0');
const toMs = v => (typeof v === 'number' ? v : Date.parse(v || ''));
const fmt = {
  token(n) {
    const v = Number(n);
    if (!Number.isFinite(v)) return '—';
    const a = Math.abs(v);
    if (a >= 1e9) return (v / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return (v / 1e6).toFixed(a >= 1e8 ? 0 : 1) + 'M';
    if (a >= 1e3) return (v / 1e3).toFixed(a >= 1e5 ? 0 : 1) + 'K';
    return String(Math.round(v));
  },
  int(n) { const v = Number(n); return Number.isFinite(v) ? Math.round(v).toLocaleString('en-US') : '—'; },
  usd(n) {
    const v = Number(n);
    if (!Number.isFinite(v)) return '—';
    if (v >= 1000) return '$' + v.toLocaleString('en-US', { maximumFractionDigits: 0 });
    if (v >= 1) return '$' + v.toFixed(2);
    if (v === 0) return '$0';
    return '$' + v.toFixed(v < 0.01 ? 4 : 3);
  },
  pct(frac, digits = 0) {
    if (frac == null || !Number.isFinite(Number(frac))) return '—';
    const p = Number(frac) * 100;
    if (p > 0 && p < 1 && digits === 0) return '<1%';
    return p.toFixed(digits) + '%';
  },
  date(v) {
    const t = toMs(v);
    if (!Number.isFinite(t)) return '—';
    const d = new Date(t);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  },
  shortDate(v) {
    const t = toMs(v);
    if (!Number.isFinite(t)) return '—';
    const d = new Date(t);
    const today = new Date();
    const sameDay = d.toDateString() === today.toDateString();
    const tomorrow = new Date(today.getTime() + 86400000).toDateString() === d.toDateString();
    const hm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    if (sameDay) return '今天 ' + hm;
    if (tomorrow) return '明天 ' + hm;
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm;
  },
  time(v) { const t = toMs(v); if (!Number.isFinite(t)) return '—'; const d = new Date(t); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); },
  clock(v) { const d = new Date(Number.isFinite(toMs(v)) ? toMs(v) : Date.now()); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()); },
  rel(v) {
    const t = toMs(v);
    if (!Number.isFinite(t) || t <= 0) return '—';
    const diff = Date.now() - t;
    if (diff < 0) return fmt.until(v);
    if (diff < 45000) return '刚刚';
    if (diff < 3600000) return Math.max(1, Math.round(diff / 60000)) + ' 分钟前';
    if (diff < 86400000) return Math.round(diff / 3600000) + ' 小时前';
    if (diff < 30 * 86400000) return Math.round(diff / 86400000) + ' 天前';
    return fmt.date(t).slice(0, 10);
  },
  dur(ms) {
    const v = Math.max(0, Number(ms) || 0);
    const m = Math.round(v / 60000);
    if (m < 1) return '不到 1 分钟';
    if (m < 60) return m + ' 分钟';
    const h = Math.floor(m / 60);
    if (h < 24) return h + ' 小时' + (m % 60 ? ' ' + (m % 60) + ' 分' : '');
    const d = Math.floor(h / 24);
    return d + ' 天' + (h % 24 ? ' ' + (h % 24) + ' 小时' : '');
  },
  until(v) {
    const t = toMs(v);
    if (!Number.isFinite(t)) return '—';
    const diff = t - Date.now();
    if (diff <= 0) return '已到时间';
    const sec = Math.floor(diff / 1000);
    if (sec < 3600) return Math.floor(sec / 60) + ' 分 ' + pad2(sec % 60) + ' 秒';
    return fmt.dur(diff);
  },
  bytes(n) {
    const v = Number(n);
    if (!Number.isFinite(v) || v <= 0) return '—';
    if (v >= 1073741824) return (v / 1073741824).toFixed(2) + ' GB';
    if (v >= 1048576) return (v / 1048576).toFixed(1) + ' MB';
    if (v >= 1024) return (v / 1024).toFixed(0) + ' KB';
    return v + ' B';
  },
  tps(n) { const v = Number(n); return Number.isFinite(v) && v > 0 ? (v >= 100 ? Math.round(v) : v.toFixed(1)) + ' tok/s' : '—'; },
  sec(n) { const v = Number(n); return Number.isFinite(v) ? (v >= 10 ? v.toFixed(1) : v.toFixed(2)) + ' s' : '—'; }
};

/* ---------- 3. 全局状态与偏好 ---------- */
const state = {
  key: '',
  page: 'overview',
  params: {},
  data: { overview: null, routing: null, alerts: null },
  loaded: {},
  hideEmail: localStorage.getItem('agy-management-mask') === 'yes',
  sseConnected: false,
  sseAbort: null,
  busyAccounts: new Set()
};

/* ---------- 4. 事件总线 ---------- */
const bus = (() => {
  const map = new Map();
  return {
    on(evt, fn) { if (!map.has(evt)) map.set(evt, new Set()); map.get(evt).add(fn); return () => map.get(evt)?.delete(fn); },
    emit(evt, payload) { for (const fn of [...(map.get(evt) || [])]) { try { fn(payload); } catch (err) { console.warn('[bus]', evt, err); } } }
  };
})();

/* ---------- 5. 接口访问 ---------- */
function showUnlock(visible, message = '') {
  byId('unlock').hidden = !visible;
  const err = byId('unlock-error');
  err.textContent = message;
  err.hidden = !message;
  if (visible) setTimeout(() => byId('unlock-key')?.focus(), 30);
}

async function api(route, opts = {}) {
  const headers = { 'X-AGY-Panel-Token': state.key, ...(opts.headers || {}) };
  if (opts.method === 'POST' && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  let res;
  try { res = await fetch(route, { ...opts, headers }); }
  catch { const e = new Error('无法连接管理服务，请检查网络或服务状态。'); e.code = 'NETWORK'; throw e; }
  let body = null;
  try { body = await res.json(); } catch {}
  if (res.status === 401) {
    state.key = '';
    sessionStorage.removeItem('agy-account-ui-key');
    stopEvents();
    showUnlock(true, '访问密钥无效或已变更，请重新输入。');
    throw new Error(body?.error || '访问密钥无效。');
  }
  if (!res.ok || body?.ok === false) {
    const e = new Error(body?.error || ('请求失败（' + res.status + '）'));
    e.code = body?.code; e.status = res.status; e.body = body;
    throw e;
  }
  return body;
}
const post = (route, payload = {}) => api(route, { method: 'POST', body: JSON.stringify(payload) });

/* 带去重与订阅的数据资源 */
const RESOURCES = { overview: '/api/accounts', routing: '/api/routing', alerts: '/api/alerts' };
const inflight = new Map();
/* 返回最新数据；失败时回落到已有缓存（不抛出），页面据此渲染降级态 */
function load(name, { force = false, silent = true } = {}) {
  if (inflight.has(name)) return inflight.get(name);
  if (!force && state.data[name] && state.loaded[name] && Date.now() - state.loaded[name] < 4000) {
    return Promise.resolve(state.data[name]);
  }
  const p = api(RESOURCES[name])
    .then(value => { setData(name, value); return value; })
    .catch(err => {
      if (!silent) toast(err.message, 'error');
      if (err.status === 404 && !state.data[name]) { state.loaded[name] = Date.now(); bus.emit('data:' + name, null); }
      return state.data[name];
    })
    .finally(() => inflight.delete(name));
  inflight.set(name, p);
  return p;
}
function setData(name, value) {
  state.data[name] = value;
  state.loaded[name] = Date.now();
  bus.emit('data:' + name, value);
}
const refreshAll = () => Promise.all([load('overview', { force: true }), load('routing', { force: true }), load('alerts', { force: true })]);

/* ---------- 6. 实时推送（Header 鉴权的 SSE 流） ---------- */
function setLive(mode, label) {
  const el = byId('live');
  if (el) el.dataset.state = mode;
  setText('live-text', label);
  bus.emit('live', { mode, label });
}
function stopEvents() {
  if (state.sseAbort) { try { state.sseAbort.abort(); } catch {} }
  state.sseAbort = null;
  state.sseConnected = false;
}
async function connectEvents() {
  stopEvents();
  if (!state.key) return;
  const ctrl = new AbortController();
  state.sseAbort = ctrl;
  try {
    const res = await fetch('/api/events', { headers: { 'X-AGY-Panel-Token': state.key, Accept: 'text/event-stream' }, signal: ctrl.signal });
    if (!res.ok || !res.body) throw new Error('SSE unavailable');
    state.sseConnected = true;
    setLive('live', '实时');
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf('\n\n')) !== -1) {
        const chunk = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        let evt = 'message'; let raw = '';
        for (const line of chunk.split('\n')) {
          if (line.startsWith('event:')) evt = line.slice(6).trim();
          else if (line.startsWith('data:')) raw += line.slice(5).trim();
        }
        if (!raw) continue;
        let payload = null;
        try { payload = JSON.parse(raw); } catch { continue; }
        handleServerEvent(evt, payload);
      }
    }
    throw new Error('closed');
  } catch {
    if (ctrl.signal.aborted) return;
    state.sseConnected = false;
    setLive('busy', '重连中');
    setTimeout(() => { if (state.key && state.sseAbort === ctrl) void connectEvents(); }, 4000);
  }
}
const reloadAccountsSoon = debounce(() => { void load('overview', { force: true }); void load('alerts', { force: true }); }, 350);
const reloadRoutingSoon = debounce(() => { void load('routing', { force: true }); }, 350);
const reloadAlertsSoon = debounce(() => { void load('alerts', { force: true }); }, 350);
function handleServerEvent(evt, payload) {
  if (evt === 'connected' || evt === 'heartbeat') { setLive('live', '实时 · ' + fmt.time(Date.now())); return; }
  if (evt === 'accounts-changed') { reloadAccountsSoon(); reloadRoutingSoon(); }
  else if (evt === 'routing-changed') reloadRoutingSoon();
  else if (evt === 'alerts-changed') reloadAlertsSoon();
  bus.emit('sse:' + evt, payload);
}

/* ---------- 7. 浮层：提示 / 对话框 / 确认 / 抽屉 / 悬浮栏 ---------- */
function toast(message, tone = 'info', ms) {
  if (!message) return;
  const host = byId('toasts');
  const el = document.createElement('div');
  el.className = 'cx-toast ' + tone;
  el.setAttribute('role', tone === 'error' ? 'alert' : 'status');
  el.innerHTML = '<i></i><span>' + esc(message) + '</span><button type="button" aria-label="关闭">×</button>';
  const close = () => { el.classList.add('leaving'); setTimeout(() => el.remove(), 200); };
  el.querySelector('button').onclick = close;
  host.append(el);
  while (host.children.length > 4) host.firstElementChild.remove();
  setTimeout(close, ms || (tone === 'error' ? 7000 : 3600));
}

const dialogEl = () => byId('dialog');
let dialogCleanup = null;
function openDialog({ title = '', body = '', wide = false, size = '', onClose = null } = {}) {
  const dlg = dialogEl();
  if (dialogCleanup) { try { dialogCleanup(); } catch {} }
  dialogCleanup = onClose;
  dlg.className = 'cx-dialog' + (wide ? ' wide' : '') + (size ? ' ' + size : '');
  setText('dialog-title', title);
  const bodyEl = byId('dialog-body');
  if (typeof body === 'string') bodyEl.innerHTML = body; else { bodyEl.replaceChildren(body); }
  if (!dlg.open) dlg.showModal();
  return { el: bodyEl, close: () => dlg.open && dlg.close() };
}
function closeDialog() { const dlg = dialogEl(); if (dlg.open) dlg.close(); }

function confirmAction({ title = '确认操作', message = '', detail = '', confirmText = '确认', cancelText = '取消', danger = false } = {}) {
  return new Promise(resolve => {
    const dlg = byId('confirm-dialog');
    setText('confirm-title', title);
    setText('confirm-message', message);
    const det = byId('confirm-detail');
    det.textContent = detail || '';
    det.hidden = !detail;
    const ok = byId('confirm-ok');
    const cancel = byId('confirm-cancel');
    ok.textContent = confirmText;
    cancel.textContent = cancelText;
    ok.className = 'cx-btn ' + (danger ? 'danger-solid' : 'primary');
    let settled = false;
    const done = v => { if (settled) return; settled = true; if (dlg.open) dlg.close(); resolve(v); };
    ok.onclick = () => done(true);
    cancel.onclick = () => done(false);
    dlg.oncancel = e => { e.preventDefault(); done(false); };
    dlg.showModal();
    (danger ? cancel : ok).focus();
  });
}

const drawer = (() => {
  let onCloseFn = null;
  let token = 0;
  const el = () => byId('drawer');
  function open({ eyebrow = '', title = '', body = '', foot = '', wide = false, onClose = null } = {}) {
    token += 1;
    if (onCloseFn) { const f = onCloseFn; onCloseFn = null; try { f(); } catch {} }
    onCloseFn = onClose;
    setText('drawer-eyebrow', eyebrow);
    setText('drawer-title', title);
    setBody(body);
    setFoot(foot);
    const d = el();
    d.classList.toggle('wide', Boolean(wide));
    const scrim = byId('drawer-scrim');
    scrim.hidden = false;
    d.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => { scrim.classList.add('open'); d.classList.add('open'); });
    return token;
  }
  function setBody(body) { const b = byId('drawer-body'); if (typeof body === 'string') b.innerHTML = body; else b.replaceChildren(body); b.scrollTop = 0; }
  function setFoot(foot) { const f = byId('drawer-foot'); if (!foot) { f.hidden = true; f.innerHTML = ''; } else { f.hidden = false; if (typeof foot === 'string') f.innerHTML = foot; else f.replaceChildren(foot); } }
  function setTitle(title, eyebrow) { setText('drawer-title', title); if (eyebrow != null) setText('drawer-eyebrow', eyebrow); }
  function close() {
    const d = el();
    if (!d.classList.contains('open')) return;
    d.classList.remove('open');
    d.setAttribute('aria-hidden', 'true');
    const scrim = byId('drawer-scrim');
    scrim.classList.remove('open');
    setTimeout(() => { if (!d.classList.contains('open')) scrim.hidden = true; }, 260);
    if (onCloseFn) { const f = onCloseFn; onCloseFn = null; try { f(); } catch {} }
  }
  const isOpen = () => el().classList.contains('open');
  const current = () => token;
  return { open, close, setBody, setFoot, setTitle, isOpen, current, body: () => byId('drawer-body') };
})();

/* 悬浮操作栏：按插槽管理（例如 batch / save），同一时间最多展示一个 */
const floatbar = (() => {
  const slots = new Map();
  function render() {
    const host = byId('floatbar-host');
    const entry = [...slots.values()].pop();
    if (!entry) { host.innerHTML = ''; return; }
    if (host.firstElementChild?.dataset.slot === entry.slot && host.firstElementChild.dataset.sig === entry.sig) return;
    host.innerHTML = '<div class="cx-floatbar" data-slot="' + esc(entry.slot) + '" data-sig="' + esc(entry.sig) + '" role="region" aria-label="' + esc(entry.label) + '">' +
      '<span class="cx-floatbar-label">' + esc(entry.label) + '</span><div class="cx-floatbar-actions">' + entry.actions + '</div></div>';
    entry.bind?.(host.firstElementChild);
  }
  return {
    show(slot, { label, actions, bind }) { slots.delete(slot); slots.set(slot, { slot, label, actions, bind, sig: label + '|' + actions.length }); render(); },
    hide(slot) { if (slots.delete(slot)) render(); }
  };
})();

async function withBusy(btn, fn, busyText) {
  if (btn?.disabled) return undefined;
  const prev = btn ? btn.innerHTML : '';
  if (btn) { btn.disabled = true; btn.classList.add('is-loading'); if (busyText) btn.textContent = busyText; }
  try { return await fn(); }
  finally { if (btn && btn.isConnected) { btn.disabled = false; btn.classList.remove('is-loading'); btn.innerHTML = prev; } }
}

async function copyText(str, okMsg = '已复制到剪贴板。') {
  try {
    if (window.isSecureContext && navigator.clipboard) await navigator.clipboard.writeText(str);
    else {
      const ta = document.createElement('textarea');
      ta.value = str; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.append(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove();
      if (!ok) throw new Error('copy');
    }
    toast(okMsg, 'success');
  } catch { toast('浏览器未授予剪贴板权限，请手动复制。', 'error'); }
}

function downloadText(filename, content, type = 'text/plain;charset=utf-8') {
  const href = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = href; a.download = filename;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1500);
}

/* ---------- 8. 领域辅助：账号、额度、健康状态 ---------- */
const HEALTH = {
  healthy: { label: '健康', tone: 'ok' },
  warning: { label: '余量偏低', tone: 'warn' },
  exhausted: { label: '已耗尽', tone: 'bad' },
  cooldown: { label: '冷却中', tone: 'info' },
  disabled: { label: '已停用', tone: '' },
  unknown: { label: '待刷新', tone: '' }
};
const healthMeta = s => HEALTH[s] || HEALTH.unknown;
const healthBadge = s => { const m = healthMeta(s); return '<span class="cx-badge dot ' + m.tone + '">' + esc(m.label) + '</span>'; };

function displayEmail(row) {
  const email = typeof row === 'string' ? row : row?.email;
  if (!email) return '未登录';
  if (!state.hideEmail) return email;
  return (typeof row === 'object' && row.maskedEmail) || String(email).replace(/^(.).*?@/, '$1•••@');
}
function avatarHtml(row, size = '') {
  const label = displayEmail(row);
  return '<span class="cx-avatar ' + size + (row?.isActive ? ' active' : '') + '" aria-hidden="true">' + esc(label.charAt(0).toUpperCase() || '·') + '</span>';
}

const WINDOW_DEFS = [
  { key: 'gemini5h', pool: 'gemini', win: '5h', label: 'Gemini 5 小时' },
  { key: 'gemini7d', pool: 'gemini', win: '7d', label: 'Gemini 本周' },
  { key: 'thirdParty5h', pool: 'thirdParty', win: '5h', label: 'Claude / GPT 5 小时' },
  { key: 'thirdParty7d', pool: 'thirdParty', win: '7d', label: 'Claude / GPT 本周' }
];
function poolOfGroup(name) { const n = String(name || ''); if (/gemini/i.test(n)) return 'gemini'; if (/claude|gpt/i.test(n)) return 'thirdParty'; return 'other'; }
function quotaWindows(account) {
  const found = {};
  for (const g of account?.quota?.groups || []) {
    const pool = poolOfGroup(g.name);
    for (const b of g.buckets || []) {
      const key = pool + (b.windowKey === '5h' ? '5h' : b.windowKey === '7d' ? '7d' : '');
      if (!WINDOW_DEFS.some(w => w.key === key)) continue;
      const eff = b.effectiveFraction != null ? Number(b.effectiveFraction) : (b.remainingFraction != null ? Number(b.remainingFraction) : null);
      const prev = found[key];
      if (!prev || (eff != null && (prev.frac == null || eff < prev.frac))) {
        found[key] = { frac: Number.isFinite(eff) ? eff : null, raw: b.remainingFraction, resetTime: b.resetTime || null, blocked: Boolean(b.blockedByWeekly) };
      }
    }
  }
  return WINDOW_DEFS.map(def => ({ ...def, ...(found[def.key] || { frac: null, resetTime: null, blocked: false }) }));
}
const toneForFrac = frac => frac == null ? 'none' : frac <= 0.001 ? 'bad' : frac <= 0.2 ? 'warn' : '';

/* 额度条：win = quotaWindows() 项；forecast 为可选的同 key 预测 */
function meterHtml(win, { size = '', forecast = null, showReset = true, label } = {}) {
  const tone = win.blocked ? 'bad' : toneForFrac(win.frac);
  const pctText = win.blocked ? '受周限制' : win.frac == null ? '—' : fmt.pct(win.frac);
  const width = win.frac == null ? 0 : clamp(win.frac * 100, 0, 100);
  let sub = '';
  if (showReset) {
    let left = win.frac == null ? '暂无数据' : '';
    if (win.resetTime) {
      const u = fmt.until(win.resetTime);
      left = '<span data-countdown="' + esc(win.resetTime) + '" data-countdown-suffix=" 后重置">' + esc(u === '已到时间' ? '即将重置' : u + ' 后重置') + '</span>';
    }
    let right = '';
    if (forecast && forecast.etaExhaustAt && forecast.confidence !== 'none') {
      const cls = forecast.exhaustBeforeReset ? 'bad' : '';
      right = '<span class="' + cls + '">' + (forecast.exhaustBeforeReset ? '预计 ' + esc(fmt.shortDate(forecast.etaExhaustAt)) + ' 耗尽' : '可撑到重置') + '</span>';
    } else if (forecast && forecast.burnPctPerHour === 0) {
      right = '<span>暂无消耗</span>';
    }
    sub = '<div class="cx-meter-sub"><span>' + left + '</span>' + right + '</div>';
  }
  return '<div class="cx-meter ' + tone + (size ? ' ' + size : '') + '">' +
    '<div class="cx-meter-top"><span>' + esc(label || win.label) + '</span><strong>' + esc(pctText) + '</strong></div>' +
    '<div class="cx-meter-track"><i style="width:' + width.toFixed(1) + '%"></i></div>' + sub + '</div>';
}

function availableAccounts() { return state.data.overview?.accounts || []; }
function findAccount(id) { return availableAccounts().find(a => a.accountId === id || a.email === id) || null; }
function activeAccount() { return availableAccounts().find(a => a.isActive) || null; }

/* 跨页面共用的账号动作 */
const actions = {
  /* 切换或预约切换：无 agy 进程时立即生效，否则进入预约，进程全部退出后自动切换 */
  async schedule(accountId, { reason = '', btn = null, quiet = false } = {}) {
    const acc = findAccount(accountId);
    const label = acc ? displayEmail(acc) : '目标账号';
    return withBusy(btn, async () => {
      try {
        const res = await post('/api/routing/schedule', { accountId, reason });
        if (res.overview) setData('overview', res.overview);
        if (res.state) setData('routing', res.state);
        void load('alerts', { force: true });
        if (!quiet) toast(res.applied ? '已切换到 ' + label + '。' : '已预约切换到 ' + label + '，agy 进程全部退出后自动生效。', 'success');
        return res;
      } catch (err) {
        if (err.status === 404) {
          const ov = await post('/api/accounts/switch', { accountId });
          setData('overview', ov);
          toast('已切换到 ' + label + '。', 'success');
          return { applied: true, overview: ov };
        }
        toast(err.message, 'error');
        throw err;
      }
    });
  },
  async cancelPending(btn) {
    return withBusy(btn, async () => {
      try { const st = await post('/api/routing/cancel', {}); setData('routing', st?.state || st); toast('已取消预约切换。', 'success'); }
      catch (err) { toast(err.message, 'error'); }
    });
  },
  async refresh(accountId, btn) {
    return withBusy(btn, async () => {
      try {
        state.busyAccounts.add(accountId);
        const ov = await post('/api/accounts/refresh', { accountId });
        setData('overview', ov);
        void load('routing', { force: true }); void load('alerts', { force: true });
        toast('额度已更新。', 'success');
      } catch (err) { toast(err.message, 'error'); }
      finally { state.busyAccounts.delete(accountId); }
    });
  },
  async importCurrent(btn) {
    return withBusy(btn, async () => {
      try { const ov = await post('/api/accounts/import-current', {}); setData('overview', ov); void load('alerts', { force: true }); toast('已备份当前登录账号。', 'success'); }
      catch (err) { toast(err.message, 'error'); }
    });
  }
};

/* 告警动作按钮 → 统一执行 */
function alertActionHtml(item) {
  const a = item?.action;
  if (!a || !a.kind) return '';
  return '<button class="cx-btn sm" type="button" data-alert-action="' + esc(a.kind) + '" data-account="' + esc(a.accountId || '') + '">' + esc(a.label || '处理') + '</button>';
}
async function runAlertAction(btn) {
  const kind = btn.dataset.alertAction;
  const id = btn.dataset.account;
  if (kind === 'schedule' && id) return actions.schedule(id, { btn, reason: '告警处理' });
  if (kind === 'refresh') return actions.refresh(id || activeAccount()?.accountId, btn);
  if (kind === 'import-current') return actions.importCurrent(btn);
  if (kind === 'open-account' && id) return navigate('accounts', { id });
  if (kind === 'open-routing') return navigate('routing');
  return undefined;
}
function alertsHtml(items, { limit = 0 } = {}) {
  const list = (items || []).slice(0, limit || undefined);
  if (!list.length) return '<div class="cx-empty sm"><strong>一切正常</strong>当前没有需要处理的事项。</div>';
  return list.map(it => '<div class="cx-alert ' + esc(it.level || 'info') + '">' +
    '<span class="cx-alert-icon">' + icon(it.level === 'info' ? 'info' : 'alert') + '</span>' +
    '<div class="cx-alert-body"><strong>' + esc(it.title) + '</strong>' + (it.detail ? '<p>' + esc(it.detail) + '</p>' : '') + '</div>' +
    alertActionHtml(it) + '</div>').join('');
}
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-alert-action]');
  if (btn) { e.preventDefault(); void runAlertAction(btn); }
});

/* ---------- 9. 页面注册与路由 ---------- */
const PAGES = {};
/* 跨页面钩子：页面文件可注册 hooks.openAccount(id) / hooks.openSession(id, source) 等 */
const hooks = {};
const PAGE_ORDER = ['overview', 'logs', 'accounts', 'routing', 'usage', 'sessions', 'models', 'system'];
const PAGE_ALIASES = { home: 'overview', runtime: 'system', terminal: 'system', settings: 'system', appearance: 'system', config: 'models' };
function definePage(id, def) { PAGES[id] = { id, mounted: false, ...def }; }

function parseHash() {
  const raw = decodeURIComponent((location.hash || '').replace(/^#\/?/, ''));
  const [pathPart, query = ''] = raw.split('?');
  const segs = pathPart.split('/').filter(Boolean);
  let id = segs[0] || 'overview';
  const params = Object.fromEntries(new URLSearchParams(query));
  if (PAGE_ALIASES[id]) { if (!params.tab && id !== 'home' && id !== 'config') params.tab = id; id = PAGE_ALIASES[id]; }
  if (segs[1]) params.sub = segs.slice(1).join('/');
  if (!PAGES[id]) id = 'overview';
  return { id, params };
}
function buildHash(id, params = {}) {
  const { sub, ...rest } = params || {};
  const qs = new URLSearchParams(Object.entries(rest).filter(([, v]) => v != null && v !== '')).toString();
  return '#' + id + (sub ? '/' + sub : '') + (qs ? '?' + qs : '');
}
function navigate(id, params = {}, { replace = false } = {}) {
  const hash = buildHash(id, params);
  if (location.hash === hash) { route(); return; }
  if (replace) { history.replaceState(null, '', hash); route(); }
  else location.hash = hash;
}
/* 页面内更新参数而不触发重新渲染 */
function setParams(params, { merge = true } = {}) {
  state.params = merge ? { ...state.params, ...params } : { ...params };
  history.replaceState(null, '', buildHash(state.page, state.params));
}
function route() {
  const { id, params } = parseHash();
  const prev = state.page;
  const page = PAGES[id];
  state.params = params;
  if (prev !== id && PAGES[prev]?.mounted) { try { PAGES[prev].hide?.(); } catch (err) { console.warn(err); } }
  state.page = id;
  for (const sec of $$('.cx-page')) sec.classList.toggle('active', sec.dataset.pageView === id);
  for (const a of $$('[data-nav]')) a.classList.toggle('active', a.dataset.nav === id);
  document.title = (page.title || '管理台') + ' · agy CLI 管理台';
  const root = byId('page-' + id);
  if (!page.mounted) {
    page.mounted = true;
    try { page.mount?.(root, params); } catch (err) { console.error(err); root.innerHTML = '<div class="cx-empty"><strong>页面加载失败</strong>' + esc(err.message) + '</div>'; }
  }
  try { page.show?.(params, prev !== id); } catch (err) { console.error(err); }
  if (prev !== id) byId('scroller').scrollTop = 0;
  closeNavDrawer();
}

/* 页头 */
function pageHead({ title, subtitle = '', actions: acts = '' }) {
  return '<header class="cx-page-head"><div><h1>' + esc(title) + '</h1>' + (subtitle ? '<p data-subtitle>' + subtitle + '</p>' : '') + '</div>' +
    (acts ? '<div class="cx-page-actions">' + acts + '</div>' : '') + '</header>';
}
/* 下划线页签：items = [{id,label,count?}] */
function tabsHtml(items, activeId, attr = 'data-tab') {
  return '<div class="cx-tabs" role="tablist">' + items.map(it =>
    '<button type="button" role="tab" ' + attr + '="' + esc(it.id) + '" class="' + (it.id === activeId ? 'active' : '') + '" aria-selected="' + (it.id === activeId) + '">' +
    esc(it.label) + (it.count != null ? ' <span class="cx-count">' + esc(it.count) + '</span>' : '') + '</button>').join('') + '</div>';
}
function segHtml(items, activeId, attr = 'data-seg', cls = '') {
  return '<div class="cx-seg ' + cls + '" role="group">' + items.map(it =>
    '<button type="button" ' + attr + '="' + esc(it.id) + '" class="' + (String(it.id) === String(activeId) ? 'active' : '') + '">' + esc(it.label) + '</button>').join('') + '</div>';
}
function setActiveIn(container, attr, value) {
  for (const b of $$('[' + attr + ']', container)) {
    const on = b.getAttribute(attr) === String(value);
    b.classList.toggle('active', on);
    if (b.getAttribute('role') === 'tab') b.setAttribute('aria-selected', String(on));
  }
}

/* ---------- 10. 外壳：侧栏 / 主题 / 掩码 / 倒计时 ---------- */
const THEMES = ['light', 'white', 'dark'];
const THEME_LABEL = { light: '羊皮纸', white: '纯白', dark: '墨色深色' };
function applyTheme(theme) {
  const next = THEMES.includes(theme) ? theme : 'light';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('agy-account-ui-theme-v2', next);
  const ic = byId('theme-icon');
  if (ic) ic.innerHTML = next === 'dark' ? ICONS.moon : next === 'white' ? ICONS.paper : ICONS.sun;
  const btn = byId('theme-toggle');
  if (btn) btn.title = '主题：' + THEME_LABEL[next];
  for (const card of $$('[data-theme-pick]')) {
    const active = card.dataset.themePick === next;
    card.classList.toggle('active', active);
    card.setAttribute('aria-checked', String(active));
  }
  bus.emit('theme', next);
}
function applyDensity(density) {
  const next = density === 'compact' ? 'compact' : 'standard';
  document.documentElement.dataset.density = next;
  localStorage.setItem('agy-account-ui-density-v1', next);
  bus.emit('density', next);
}
function applyMask(masked) {
  state.hideEmail = Boolean(masked);
  localStorage.setItem('agy-management-mask', state.hideEmail ? 'yes' : 'no');
  bus.emit('mask', state.hideEmail);
  renderMe();
}

const narrowMq = matchMedia('(max-width: 820px)');
function closeNavDrawer() {
  const app = byId('app');
  if (!app) return;
  app.dataset.open = 'false';
  byId('nav-scrim').hidden = true;
}
function syncNavLayout() {
  const app = byId('app');
  const stored = localStorage.getItem('agy-management-nav');
  app.dataset.collapsed = String(!narrowMq.matches && (stored === null ? innerWidth < 1100 : stored === 'closed'));
  closeNavDrawer();
}
function toggleNav() {
  const app = byId('app');
  if (narrowMq.matches) {
    const open = app.dataset.open !== 'true';
    app.dataset.open = String(open);
    byId('nav-scrim').hidden = !open;
  } else {
    const next = app.dataset.collapsed !== 'true';
    app.dataset.collapsed = String(next);
    localStorage.setItem('agy-management-nav', next ? 'closed' : 'open');
  }
}

function renderMe() {
  const ov = state.data.overview;
  const acc = activeAccount();
  const avatar = byId('me-avatar');
  if (!ov) return;
  if (!acc) { setText('me-email', '未登录 agy'); setText('me-sub', '请在终端完成登录'); if (avatar) avatar.textContent = '?'; return; }
  setText('me-email', displayEmail(acc));
  const wins = quotaWindows(acc);
  const g = wins.find(w => w.key === 'gemini7d');
  setText('me-sub', healthMeta(acc.healthState).label + (g?.frac != null ? ' · Gemini 本周 ' + fmt.pct(g.frac) : ''));
  if (avatar) avatar.textContent = displayEmail(acc).charAt(0).toUpperCase();
}

function renderNavBadges() {
  const alerts = state.data.alerts?.items || [];
  const critical = alerts.filter(a => a.level === 'critical').length;
  const warn = alerts.filter(a => a.level === 'warning').length;
  const ob = byId('nav-badge-overview');
  if (ob) { const n = critical + warn; ob.hidden = n === 0; ob.textContent = String(n); ob.className = 'nav-badge ' + (critical ? 'danger' : 'warn'); }
  const ab = byId('nav-badge-accounts');
  const count = (state.data.overview?.accounts || []).filter(a => a.hasCredential).length;
  if (ab) { ab.hidden = !count; ab.textContent = String(count); }
  const rb = byId('nav-badge-routing');
  if (rb) { const pending = state.data.routing?.pendingSwitch; rb.hidden = !pending; rb.textContent = '预约'; }
}
bus.on('data:overview', () => { renderMe(); renderNavBadges(); });
bus.on('data:alerts', renderNavBadges);
bus.on('data:routing', renderNavBadges);

/* 每秒刷新 [data-countdown] 倒计时 */
setInterval(() => {
  if (document.hidden) return;
  for (const el of $$('[data-countdown]')) {
    const v = el.getAttribute('data-countdown');
    let next;
    if (el.dataset.countdownMode === 'rel') next = fmt.rel(v);
    else {
      const u = fmt.until(v);
      const suffix = el.dataset.countdownSuffix || '';
      next = suffix ? (u === '已到时间' ? '即将重置' : u + suffix) : u;
    }
    if (el.textContent !== next) el.textContent = next;
  }
}, 1000);

/* ---------- 11. 命令面板 ---------- */
const paletteCommands = [];
function registerCommands(list) { paletteCommands.push(...list); }
function openPalette() {
  const pageCmds = PAGE_ORDER.map(id => ({ id: 'go-' + id, title: '前往 ' + (PAGES[id]?.title || id), hint: PAGES[id]?.group || '', run: () => navigate(id) }));
  const accountCmds = availableAccounts().filter(a => !a.isActive && a.hasCredential).map(a => ({
    id: 'sw-' + a.accountId, title: '切换到 ' + displayEmail(a), hint: '账号 · ' + healthMeta(a.healthState).label, run: () => actions.schedule(a.accountId, { reason: '命令面板' })
  }));
  const base = [
    ...pageCmds,
    { id: 'theme', title: '切换主题', hint: '外观', run: () => applyTheme(THEMES[(THEMES.indexOf(document.documentElement.dataset.theme) + 1) % THEMES.length]) },
    { id: 'mask', title: state.hideEmail ? '显示完整邮箱' : '隐藏邮箱', hint: '隐私', run: () => applyMask(!state.hideEmail) },
    { id: 'refresh', title: '刷新全部数据', hint: '数据', run: () => refreshAll() },
    ...paletteCommands,
    ...accountCmds
  ];
  const { el, close } = openDialog({
    title: '搜索页面与操作',
    body: '<input id="palette-input" class="cx-palette-input" type="search" placeholder="输入页面、账号或操作…" autocomplete="off"><div id="palette-list" class="cx-palette-list" role="listbox"></div>'
  });
  const input = $('#palette-input', el);
  const list = $('#palette-list', el);
  let sel = 0; let shown = [];
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    shown = base.filter(c => !q || (c.title + ' ' + (c.hint || '')).toLowerCase().includes(q)).slice(0, 40);
    sel = clamp(sel, 0, Math.max(0, shown.length - 1));
    list.innerHTML = shown.length ? shown.map((c, i) => '<button type="button" class="cx-palette-item' + (i === sel ? ' sel' : '') + '" data-i="' + i + '"><span>' + esc(c.title) + '</span><small>' + esc(c.hint || '') + '</small></button>').join('') : '<div class="cx-empty sm">没有匹配的结果</div>';
  };
  const run = i => { const c = shown[i]; if (!c) return; close(); setTimeout(() => c.run(), 30); };
  input.oninput = () => { sel = 0; draw(); };
  input.onkeydown = e => {
    if (e.key === 'ArrowDown') { sel = Math.min(shown.length - 1, sel + 1); draw(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); }
    else if (e.key === 'Enter') { run(sel); e.preventDefault(); }
  };
  list.onclick = e => { const b = e.target.closest('[data-i]'); if (b) run(Number(b.dataset.i)); };
  draw();
  setTimeout(() => input.focus(), 20);
}
