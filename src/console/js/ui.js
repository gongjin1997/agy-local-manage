/* 共用界面组件：额度条、状态标记、菜单、柱状图、排行条与悬停提示。 */

const POOL_LABELS = { gemini: 'Gemini', thirdParty: 'Claude/GPT' };
const POOLS = ['gemini', 'thirdParty'];

const STATE_META = {
  working: { label: '运行中', tone: 'good' },
  waiting: { label: '等待输入', tone: 'info' },
  stalled: { label: '可能卡住', tone: 'warning' },
  quota: { label: '额度用尽', tone: 'critical' },
  error: { label: '出错停下', tone: 'serious' },
  idle: { label: '空闲', tone: 'muted' },
  unknown: { label: '未识别会话', tone: 'muted' },
  command: { label: '命令', tone: 'muted' }
};

function stateBadge(state, label = '') {
  const meta = STATE_META[state] || { label: label || state, tone: 'muted' };
  return html`<span class="badge" data-tone="${meta.tone}"><span class="dot"></span>${label || meta.label}</span>`;
}

function autoThresholdPct() {
  return Number(store.state?.switch?.auto?.threshold) || 5;
}

/** Fill level of a quota meter. Color always comes with a number, and an icon when low. */
function quotaLevel(frac) {
  if (frac === null || frac === undefined || !Number.isFinite(Number(frac))) return 'empty';
  const pct = Number(frac) * 100;
  if (pct <= 0.5) return 'critical';
  if (pct <= Math.max(autoThresholdPct(), 10)) return 'serious';
  if (pct <= 25) return 'warning';
  return 'normal';
}

function resetText(win) {
  if (!win) return '暂无数据';
  if (win.blockedByWeekly) return '本周额度已用完';
  if (!win.resetAtMs) return '重置时间未知';
  if (win.resetAtMs <= Date.now()) return '已过重置时间，刷新后确认';
  return `${fmtRelative(win.resetAtMs)}重置`;
}

function poolTip(account, pool) {
  const lines = [POOL_LABELS[pool]];
  for (const win of ['5h', '7d']) {
    const row = account?.windows?.[pool + win];
    lines.push(`${win.toUpperCase()}：${row ? `${fmtPct(row.frac)}% · ${resetText(row)}` : '暂无数据'}`);
  }
  const avail = account?.pools?.[pool];
  if (avail?.estimated) lines.push('有窗口已过重置时间，按已恢复估计');
  return lines.join('\n');
}

function meter({ label, tag = '', frac, sub = '', compact = false, tip = '', estimated = false }) {
  const value = frac === null || frac === undefined || !Number.isFinite(Number(frac)) ? null : Math.max(0, Math.min(1, Number(frac)));
  const level = quotaLevel(value);
  const pct = value === null ? 0 : Math.round(value * 1000) / 10;
  const alertIcon = level === 'warning' || level === 'serious' || level === 'critical';
  return html`<div class="meter${compact ? ' compact' : ''}" data-level="${level}"${tip ? raw(` data-tip="${escapeHtml(tip)}"`) : ''}>
    <div class="meter-head">
      <span class="meter-label">${label}${tag ? html`<span class="tag">${tag}</span>` : ''}</span>
      <span class="meter-value">${alertIcon ? icon(level === 'critical' ? 'error' : 'alert') : ''}${value === null ? '—' : html`${estimated ? '≈' : ''}${fmtPct(value)}<span class="unit">%</span>`}</span>
    </div>
    <div class="meter-track" role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}">
      <div class="meter-fill" style="width:${pct}%"></div>
    </div>
    ${sub ? html`<div class="meter-sub">${sub}</div>` : ''}
  </div>`;
}

/** One meter per pool for a row; the window that limits the pool decides the value. */
function poolMeters(account) {
  return html`<div class="pool-meters">${POOLS.map((pool) => {
    const avail = account?.pools?.[pool] || null;
    return meter({
      label: avail ? `${POOL_LABELS[pool]} · ${avail.window.toUpperCase()}` : POOL_LABELS[pool],
      frac: avail ? avail.frac : null,
      compact: true,
      estimated: Boolean(avail?.estimated),
      tip: poolTip(account, pool)
    });
  })}</div>`;
}

/** A popup menu built on <details>: items are buttons with data-action. */
function menu(items, { label = '更多操作' } = {}) {
  const list = items.filter(Boolean);
  if (!list.length) return '';
  return html`<details class="menu">
    <summary class="icon-btn" aria-label="${label}" title="${label}">${icon('more')}</summary>
    <div class="menu-list" role="menu">${list.map(item => html`<button type="button" role="menuitem" class="menu-item${item.danger ? ' danger' : ''}" data-action="${item.action}"${raw(Object.entries(item.data || {}).map(([k, v]) => ` data-${k}="${escapeHtml(v)}"`).join(''))}>${item.icon ? icon(item.icon) : ''}${item.label}</button>`)}</div>
  </details>`;
}

function closeMenus(except = null) {
  for (const el of $$('details.menu[open]')) {
    if (el !== except) el.removeAttribute('open');
  }
}

function copyButton(text, label = '命令', { small = true } = {}) {
  return html`<button type="button" class="btn ${small ? 'sm' : ''} ghost" data-action="copy" data-text="${text}" data-label="${label}">${icon('copy')}复制${label}</button>`;
}

defineActions({
  copy: (el) => {
    closeMenus();
    copyText(el.dataset.text || '', el.dataset.label || '内容');
  }
});

function emptyState(title, text = '', action = '') {
  return html`<div class="empty"><div class="empty-title">${title}</div>${text ? html`<p>${text}</p>` : ''}${action}</div>`;
}

function errorBox(err, retryAction = '') {
  return html`<div class="error-box" role="alert">${icon('error')}<span class="grow">${err?.message || '读取没有成功。'}</span>${retryAction ? html`<button type="button" class="btn sm" data-action="${retryAction}">重试</button>` : ''}</div>`;
}

function skeleton(lines = 2) {
  return html`<div class="skeleton-group">${Array.from({ length: lines }, (_, i) => html`<span class="skeleton${i % 2 ? ' short' : ''}"></span>`)}</div>`;
}

// ===== 柱状图 =====
function niceStep(max, ticks = 4) {
  if (!(max > 0)) return 1;
  const rough = max / ticks;
  const power = Math.pow(10, Math.floor(Math.log10(rough)));
  const scaled = rough / power;
  const nice = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 2.5 ? 2.5 : scaled <= 5 ? 5 : 10;
  return nice * power;
}

let chartSeq = 0;
/** Columns on a baseline. rows: [{ label, shortLabel, value, tip }]. */
function columnChart({ rows, width = 640, height = 200, format = fmtTokens, ariaLabel = '' }) {
  const data = Array.isArray(rows) ? rows : [];
  if (!data.length || data.every(row => !(Number(row.value) > 0))) return html`<div class="chart-empty">这段时间没有数据。</div>`;
  const w = Math.max(280, Math.round(width));
  const pad = { left: 46, right: 8, top: 10, bottom: 24 };
  const plotW = w - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const max = Math.max(...data.map(row => Number(row.value) || 0));
  const step = niceStep(max);
  const top = Math.max(step, Math.ceil(max / step) * step);
  const y = v => pad.top + plotH - (v / top) * plotH;
  const band = plotW / data.length;
  const barW = Math.max(2, Math.min(24, band - 2, band * 0.64));
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(plotW / 58))));
  const clipId = `clip-${++chartSeq}`;
  const baseY = pad.top + plotH;
  const parts = [`<defs><clipPath id="${clipId}"><rect x="0" y="0" width="${w}" height="${baseY}"/></clipPath></defs>`];
  for (let v = 0; v <= top + step / 2; v += step) {
    const ty = Math.round(y(v)) + 0.5;
    parts.push(`<line class="${v === 0 ? 'base-line' : 'grid-line'}" x1="${pad.left}" x2="${w - pad.right}" y1="${ty}" y2="${ty}"/>`);
    parts.push(`<text class="axis-text" x="${pad.left - 8}" y="${ty + 4}" text-anchor="end">${escapeHtml(format(v))}</text>`);
  }
  data.forEach((row, index) => {
    const value = Math.max(0, Number(row.value) || 0);
    const cx = pad.left + band * index + band / 2;
    const tip = row.tip || `${row.label}\n${format(value)}`;
    parts.push(`<rect class="hit" x="${(pad.left + band * index).toFixed(2)}" y="${pad.top}" width="${band.toFixed(2)}" height="${plotH}" data-tip="${escapeHtml(tip)}"/>`);
    if (value > 0) {
      const bh = Math.max(1, (value / top) * plotH);
      parts.push(`<rect class="bar" clip-path="url(#${clipId})" x="${(cx - barW / 2).toFixed(2)}" y="${(baseY - bh).toFixed(2)}" width="${barW.toFixed(2)}" height="${(bh + 4).toFixed(2)}" rx="${Math.min(4, barW / 2).toFixed(1)}"/>`);
    }
    if (index % labelEvery === 0) parts.push(`<text class="axis-text" x="${cx.toFixed(2)}" y="${height - 6}" text-anchor="middle">${escapeHtml(row.shortLabel || row.label)}</text>`);
  });
  return html`<div class="chart"><svg viewBox="0 0 ${w} ${height}" width="${w}" height="${height}" role="img" aria-label="${ariaLabel}">${raw(parts.join(''))}</svg></div>`;
}

/** Horizontal bars sorted by value, in one hue. rows: [{ label, value, valueText, tip }]. */
function rankList(rows, { format = fmtTokens, empty = '暂无数据。' } = {}) {
  const data = (rows || []).filter(row => Number(row.value) > 0);
  if (!data.length) return html`<div class="chart-empty">${empty}</div>`;
  const max = Math.max(...data.map(row => Number(row.value)));
  return html`<div class="rank-list">${data.map(row => html`<div class="rank-row"${row.tip ? raw(` data-tip="${escapeHtml(row.tip)}"`) : ''}>
    <span class="rank-label" title="${row.label}">${row.label}</span>
    <span class="rank-track"><span class="rank-bar" style="width:${Math.max(0.6, (Number(row.value) / max) * 100).toFixed(2)}%"></span></span>
    <span class="rank-value">${row.valueText || format(row.value)}</span>
  </div>`)}</div>`;
}

const openTables = new Set();
function tableToggle(id) {
  const open = openTables.has(id);
  return html`<button type="button" class="btn xs ghost" data-action="toggle-table" data-id="${id}" aria-pressed="${ariaBool(open)}">${icon(open ? 'chart' : 'table')}${open ? '隐藏数据表' : '数据表'}</button>`;
}
function dataTable(id, columns, rows) {
  if (!openTables.has(id)) return '';
  return html`<div class="data-table"><table class="table">
    <thead><tr>${columns.map(col => html`<th class="${col.num ? 'num' : ''}">${col.label}</th>`)}</tr></thead>
    <tbody>${rows.map(row => html`<tr>${columns.map(col => html`<td class="${col.num ? 'num' : ''}">${col.value(row)}</td>`)}</tr>`)}</tbody>
  </table></div>`;
}
defineActions({
  'toggle-table': (el) => {
    const id = el.dataset.id;
    if (openTables.has(id)) openTables.delete(id);
    else openTables.add(id);
    renderCurrentPage();
  }
});

function measureWidth(selector, fallback = 640) {
  const el = typeof selector === 'string' ? $(selector) : selector;
  const width = el ? el.clientWidth : 0;
  return width > 0 ? width : fallback;
}

function installTooltip() {
  const tip = $('#tooltip');
  let current = null;
  const hide = () => {
    current = null;
    tip.hidden = true;
  };
  const place = (x, y) => {
    const rect = tip.getBoundingClientRect();
    let left = x + 14;
    let top = y + 16;
    if (left + rect.width > window.innerWidth - 8) left = x - rect.width - 14;
    if (top + rect.height > window.innerHeight - 8) top = y - rect.height - 12;
    tip.style.left = `${Math.max(8, left)}px`;
    tip.style.top = `${Math.max(8, top)}px`;
  };
  document.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    const el = event.target.closest ? event.target.closest('[data-tip]') : null;
    if (!el || !el.dataset.tip) {
      if (current) hide();
      return;
    }
    if (el !== current) {
      current = el;
      tip.textContent = el.dataset.tip;
      tip.hidden = false;
    }
    place(event.clientX, event.clientY);
  }, { passive: true });
  window.addEventListener('scroll', hide, { passive: true });
  document.addEventListener('pointerdown', hide, { passive: true });
}

// ===== 浏览器通知：页面不在前台时，提醒需要处理的事 =====
const NOTIFY_KEY = 'agy-console-notify';
const notifyState = { seen: null };

/** ok, unsupported, insecure (plain http on another host) or denied. */
function notifySupport() {
  if (typeof Notification === 'undefined') return 'unsupported';
  if (!window.isSecureContext) return 'insecure';
  if (Notification.permission === 'denied') return 'denied';
  return 'ok';
}
function notifyWanted() {
  try { return localStorage.getItem(NOTIFY_KEY) === '1'; } catch { return false; }
}
function notifyActive() {
  return notifySupport() === 'ok' && notifyWanted() && Notification.permission === 'granted';
}
/** Turns notifications on (asking the browser once) or off. Resolves whether they are on. */
async function setNotify(on) {
  let granted = false;
  if (on && notifySupport() === 'ok') {
    let permission = Notification.permission;
    if (permission === 'default') {
      try { permission = await Notification.requestPermission(); } catch { permission = 'denied'; }
    }
    granted = permission === 'granted';
  }
  try { localStorage.setItem(NOTIFY_KEY, granted ? '1' : '0'); } catch {}
  return granted;
}
function pageInBackground() {
  return document.visibilityState !== 'visible' || !document.hasFocus();
}
function sendNotification(title, body, { tag = '', page = '', force = false } = {}) {
  if (!notifyActive() || (!force && !pageInBackground())) return false;
  try {
    const note = new Notification(title, { body, tag: tag ? `agy-${tag}` : undefined, icon: '/favicon.svg' });
    note.onclick = () => {
      window.focus();
      if (page) navigate(page);
      note.close();
    };
    return true;
  } catch {
    return false;
  }
}

/** Notifies once for each process that newly needs attention. The first reading only records what is there. */
function notifyProcessAlerts(state) {
  const alerts = state?.processes?.alerts;
  if (!Array.isArray(alerts)) return;
  const current = new Map(alerts.map(alert => [`${alert.pid}:${alert.state}`, alert]));
  if (notifyState.seen) {
    for (const [key, alert] of current) {
      if (notifyState.seen.has(key)) continue;
      const label = STATE_META[alert.state]?.label || alert.state;
      sendNotification(`agy ${label}`, `${alert.title}（PID ${alert.pid}）`, { tag: key, page: 'processes' });
    }
  }
  notifyState.seen = new Set(current.keys());
}

const LOG_NOTICES = {
  'accounts:auto_switch': { title: '已自动切换账号', page: 'accounts', toast: 'info' },
  'accounts:switch': { title: '已切换账号', page: 'accounts' },
  'accounts:auto_failed': { title: '自动切换没有完成', page: 'logs', toast: 'critical' },
  'accounts:auto_error': { title: '自动切换出错', page: 'logs', toast: 'critical' },
  'accounts:auto_none': { title: '没有可以切换的账号', page: 'accounts', toast: 'warning' },
  'processes:background_exit': { title: '后台任务结束', page: 'processes', toast: 'info' }
};
/** Turns a new activity log entry into a toast on the page, or a notification when the page is in the background. */
function noticeForLogEntry(entry) {
  const meta = LOG_NOTICES[`${entry?.category}:${entry?.action}`];
  if (!meta) return;
  const body = entry.detail ? `${entry.message}（${entry.detail}）` : entry.message;
  if (pageInBackground()) sendNotification(meta.title, body, { tag: `log-${entry.seq || Date.now()}`, page: meta.page });
  else if (meta.toast) toast(body, meta.toast, { timeout: 6000 });
}
