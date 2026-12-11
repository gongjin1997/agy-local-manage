/* 图表与额度条。单一数据系列只用一个颜色、不显示图例；每张图都可以切换成数据表。 */

const QUOTA_WINDOWS = [
  { key: 'gemini5h', pool: 'gemini', win: '5h', label: 'Gemini 5H' },
  { key: 'gemini7d', pool: 'gemini', win: '7d', label: 'Gemini 7D' },
  { key: 'thirdParty5h', pool: 'thirdParty', win: '5h', label: 'Claude/GPT 5H' },
  { key: 'thirdParty7d', pool: 'thirdParty', win: '7d', label: 'Claude/GPT 7D' }
];
const POOL_LABELS = { gemini: 'Gemini', thirdParty: 'Claude/GPT', any: '任一额度池' };

function switchThresholdPct() {
  return Number(store.state?.routing?.policy?.switchBelowPct) || 10;
}

/** Meter level: the fill color carries severity, always next to a number and an icon. */
function quotaLevel(frac, thresholdPct = switchThresholdPct()) {
  if (frac === null || frac === undefined || !Number.isFinite(Number(frac))) return 'empty';
  const pct = Number(frac) * 100;
  if (pct <= 0.1) return 'critical';
  if (pct <= thresholdPct) return 'serious';
  if (pct <= 25) return 'warning';
  return 'normal';
}

function quotaWindowsOf(account) {
  const windows = account?.quotaWindows || {};
  const breakdown = account?.scoreBreakdown || {};
  const out = {};
  for (const def of QUOTA_WINDOWS) {
    const entry = windows[def.key];
    if (entry && Number.isFinite(Number(entry.frac))) {
      out[def.key] = { frac: Number(entry.frac), resetAtMs: toMs(entry.resetAtMs), blockedByWeekly: Boolean(entry.blockedByWeekly) };
    } else if (breakdown[def.key] !== null && breakdown[def.key] !== undefined && Number.isFinite(Number(breakdown[def.key]))) {
      out[def.key] = { frac: Number(breakdown[def.key]), resetAtMs: null, blockedByWeekly: false };
    } else {
      out[def.key] = null;
    }
  }
  return out;
}

/** The lower of the 5H and 7D windows of one pool, with the window that binds. */
function poolAvailability(windows, pool) {
  const a = windows[pool + '5h'];
  const b = windows[pool + '7d'];
  if (!a && !b) return null;
  // On a tie the weekly window is the one that binds longer.
  if (a && b) return a.frac < b.frac ? { ...a, win: '5H' } : { ...b, win: '7D' };
  return a ? { ...a, win: '5H' } : { ...b, win: '7D' };
}

function resetText(entry) {
  if (!entry) return '暂无数据';
  if (entry.blockedByWeekly) return '本周额度已用完';
  if (!entry.resetAtMs) return '重置时间未知';
  if (entry.resetAtMs <= Date.now()) return '已到重置时间，待刷新';
  return `${fmtRelative(entry.resetAtMs)}重置`;
}

function meter({ label, frac, level = null, sub = '', compact = false, tip = '' }) {
  const value = frac === null || frac === undefined || !Number.isFinite(Number(frac)) ? null : Math.max(0, Math.min(1, Number(frac)));
  const lvl = level || quotaLevel(value);
  const pct = value === null ? 0 : Math.round(value * 1000) / 10;
  const alertIcon = lvl === 'warning' || lvl === 'serious' || lvl === 'critical';
  return html`<div class="meter${compact ? ' compact' : ''}" data-level="${lvl}"${tip ? raw(` data-tip="${escapeHtml(tip)}"`) : ''}>
    <div class="meter-head">
      <span class="meter-label">${label}</span>
      <span class="meter-value">${alertIcon ? icon(lvl === 'critical' ? 'error' : 'alert') : ''}${value === null ? '—' : fmtPct(value)}${value === null ? '' : html`<span class="unit">%</span>`}</span>
    </div>
    <div class="meter-track" role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}">
      <div class="meter-fill" style="width:${pct}%"></div>
    </div>
    ${sub ? html`<div class="meter-sub">${sub}</div>` : ''}
  </div>`;
}

function quotaMeters(account) {
  const windows = quotaWindowsOf(account);
  return html`<div class="meters">${QUOTA_WINDOWS.map(def => meter({
    label: def.label,
    frac: windows[def.key]?.frac ?? null,
    sub: resetText(windows[def.key]),
    tip: windows[def.key]?.resetAtMs ? `${def.label}\n剩余 ${fmtPct(windows[def.key].frac)}%\n重置：${fmtClock(windows[def.key].resetAtMs)}` : ''
  }))}</div>`;
}

/** Two compact meters (one per pool) for account rows. */
function poolMeters(account) {
  const windows = quotaWindowsOf(account);
  const rows = ['gemini', 'thirdParty'].map((pool) => {
    const best = poolAvailability(windows, pool);
    const detail = QUOTA_WINDOWS.filter(def => def.pool === pool)
      .map(def => `${def.label}：${windows[def.key] ? fmtPct(windows[def.key].frac) + '%' : '暂无'}${windows[def.key]?.resetAtMs ? `（${fmtClock(windows[def.key].resetAtMs)} 重置）` : ''}`)
      .join('\n');
    return meter({
      label: best ? `${POOL_LABELS[pool]} · ${best.win}` : POOL_LABELS[pool],
      frac: best ? best.frac : null,
      compact: true,
      tip: detail
    });
  });
  return html`<div class="mini-meters">${rows}</div>`;
}

// ===== 柱状图 =====
function niceStep(max, ticks = 4) {
  if (!(max > 0)) return 1;
  const raw0 = max / ticks;
  const power = Math.pow(10, Math.floor(Math.log10(raw0)));
  const scaled = raw0 / power;
  const nice = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 2.5 ? 2.5 : scaled <= 5 ? 5 : 10;
  return nice * power;
}

let chartSeq = 0;
/**
 * Columns anchored to a baseline. rows: [{ label, value, tip }].
 * `width` is the pixel width of the container so text keeps its real size.
 */
function columnChart({ rows, width = 640, height = 200, format = fmtTokens, ariaLabel = '' }) {
  const data = Array.isArray(rows) ? rows : [];
  if (!data.length || data.every(row => !(Number(row.value) > 0))) {
    return html`<div class="chart-empty">这个时间段没有数据。</div>`;
  }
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
  const ticks = [];
  for (let v = 0; v <= top + step / 2; v += step) ticks.push(v);
  const parts = [];
  parts.push(`<defs><clipPath id="${clipId}"><rect x="0" y="0" width="${w}" height="${baseY}"/></clipPath></defs>`);
  for (const v of ticks) {
    const ty = Math.round(y(v)) + 0.5;
    parts.push(`<line class="${v === 0 ? 'base-line' : 'grid-line'}" x1="${pad.left}" x2="${w - pad.right}" y1="${ty}" y2="${ty}"/>`);
    parts.push(`<text class="axis-text" x="${pad.left - 8}" y="${ty + 4}" text-anchor="end">${escapeHtml(format(v))}</text>`);
  }
  data.forEach((row, index) => {
    const value = Math.max(0, Number(row.value) || 0);
    const cx = pad.left + band * index + band / 2;
    const barH = (value / top) * plotH;
    const tip = row.tip || `${row.label}\n${format(value)}`;
    parts.push(`<rect class="hit" x="${(pad.left + band * index).toFixed(2)}" y="${pad.top}" width="${band.toFixed(2)}" height="${plotH}" data-tip="${escapeHtml(tip)}"/>`);
    if (value > 0) {
      const bh = Math.max(1, barH);
      parts.push(`<rect class="bar${row.dim ? ' dim' : ''}" clip-path="url(#${clipId})" x="${(cx - barW / 2).toFixed(2)}" y="${(baseY - bh).toFixed(2)}" width="${barW.toFixed(2)}" height="${(bh + 4).toFixed(2)}" rx="${Math.min(4, barW / 2).toFixed(1)}"/>`);
    } else {
      parts.push('<g></g>');
    }
    if (index % labelEvery === 0) {
      parts.push(`<text class="axis-text" x="${cx.toFixed(2)}" y="${height - 6}" text-anchor="middle">${escapeHtml(row.shortLabel || row.label)}</text>`);
    }
  });
  return html`<div class="chart"><svg viewBox="0 0 ${w} ${height}" width="${w}" height="${height}" role="img" aria-label="${ariaLabel}">${raw(parts.join(''))}</svg></div>`;
}

/** Horizontal bars sorted by value, one hue; rows: [{ label, value, valueText, tip, other }]. */
function rankList(rows, { format = fmtTokens, empty = '暂无数据。' } = {}) {
  const data = (rows || []).filter(row => Number(row.value) > 0);
  if (!data.length) return html`<div class="chart-empty">${empty}</div>`;
  const max = Math.max(...data.map(row => Number(row.value)));
  return html`<div class="rank-list">${data.map(row => html`<div class="rank-row${row.other ? ' is-other' : ''}"${row.tip ? raw(` data-tip="${escapeHtml(row.tip)}"`) : ''}>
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
