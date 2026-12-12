/* 额度看板与图表：分段额度条（带时间标记和节奏）、堆叠柱、环形图、活跃热力图。
 * 颜色只表示类别或等级，数值始终用文字给出；每个数据点都有悬停提示。 */

const WINDOW_MS = { '5h': 5 * 3600 * 1000, '7d': 7 * 86400 * 1000 };
const TOKEN_PARTS = [
  { key: 'inputTokens', label: '新输入', cls: 's-input' },
  { key: 'cacheTokens', label: '缓存读取', cls: 's-cache' },
  { key: 'outputTokens', label: '输出', cls: 's-output' }
];
const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function fmtUsd(value, { precise = false } = {}) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  if (n === 0) return '$0';
  const abs = Math.abs(n);
  if (abs < 0.01) return precise ? `$${n.toFixed(4)}` : '<$0.01';
  if (abs < 100) return `$${n.toFixed(2)}`;
  if (abs < 100000) return `$${numberFormat.format(Math.round(n))}`;
  return `$${(n / 1000).toFixed(0)}K`;
}

function fmtSec(sec) {
  const n = Number(sec);
  if (sec === null || sec === undefined || !Number.isFinite(n)) return '—';
  if (n < 1) return `${Math.round(n * 1000)} 毫秒`;
  if (n < 60) return `${n.toFixed(n < 10 ? 1 : 0)} 秒`;
  return fmtSpan(n * 1000);
}

function dayLabel(date) {
  const d = new Date(`${date}T00:00:00`);
  return Number.isNaN(d.getTime()) ? date : `${date} ${WEEKDAYS[d.getDay()]}`;
}

// ===== 额度：剩余额度和剩余时间比较 =====
const PACE_META = {
  ahead: { label: '宽裕', tone: 'good', tip: '剩余额度比剩余时间多，按现在的速度用不完' },
  even: { label: '均衡', tone: 'info', tip: '额度消耗和时间流逝差不多' },
  behind: { label: '偏快', tone: 'warning', tip: '额度比时间用得快，可能在重置前用完' },
  empty: { label: '已用完', tone: 'critical', tip: '这个窗口的额度用完了，等重置' }
};

/**
 * How a window is being used: the share of its time still left, a pace label from
 * remaining quota minus remaining time, and when it runs out at the current rate.
 */
function windowPace(win, key, nowMs = Date.now()) {
  if (!win || win.frac === null || win.frac === undefined) return null;
  if (win.frac <= 0.005) return { timeLeft: null, pace: 'empty', runOutMs: null };
  const length = WINDOW_MS[key];
  if (!length || !win.resetAtMs || win.resetAtMs <= nowMs) return { timeLeft: null, pace: null, runOutMs: null };
  const leftMs = win.resetAtMs - nowMs;
  const timeLeft = Math.min(1, Math.max(0, leftMs / length));
  const diff = win.frac - timeLeft;
  const elapsed = length - leftMs;
  const used = 1 - win.frac;
  let runOutMs = null;
  if (used > 0.02 && elapsed > 60000) {
    const toEmpty = win.frac / (used / elapsed);
    if (toEmpty < leftMs) runOutMs = nowMs + toEmpty;
  }
  return { timeLeft, pace: diff >= 0.1 ? 'ahead' : diff <= -0.1 ? 'behind' : 'even', runOutMs };
}

function paceBadge(pace) {
  const meta = pace && PACE_META[pace];
  return meta ? html`<span class="badge" data-tone="${meta.tone}" data-tip="${meta.tip}">${meta.label}</span>` : '';
}

/** Ten segments with a 2px gap; the fill shows what is left and the tick shows how much time is left. */
function segmentBar(frac, { timeLeft = null, label = '', small = false } = {}) {
  const value = frac === null || frac === undefined ? null : Math.max(0, Math.min(1, Number(frac)));
  const pct = value === null ? 0 : value * 100;
  const segs = [];
  for (let i = 0; i < 10; i++) {
    const fill = Math.max(0, Math.min(1, (pct - i * 10) / 10));
    segs.push(`<span class="qseg"><span style="width:${(fill * 100).toFixed(1)}%"></span></span>`);
  }
  return html`<div class="qbar${small ? ' small' : ''}" role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}">
    ${raw(segs.join(''))}
    ${timeLeft !== null && timeLeft !== undefined ? html`<span class="qbar-time" style="left:${(timeLeft * 100).toFixed(1)}%" data-tip="时间还剩 ${fmtPct(timeLeft)}%"></span>` : ''}
  </div>`;
}

function windowState(account, pool, key, nowMs = Date.now()) {
  const win = account?.windows?.[pool + key] || null;
  if (!win) return { win: null, frac: null, expired: false, pace: null };
  const expired = Boolean(win.resetAtMs && win.resetAtMs <= nowMs && win.frac < 1);
  return { win, frac: expired ? 1 : win.frac, expired, pace: expired ? null : windowPace(win, key, nowMs) };
}

function windowTip(account, pool, key) {
  const { win, frac, expired, pace } = windowState(account, pool, key);
  if (!win) return `${POOL_LABELS[pool]} ${key.toUpperCase()}：暂无数据`;
  const lines = [`${POOL_LABELS[pool]} ${key.toUpperCase()}：剩余 ${expired ? '约 ' : ''}${fmtPct(frac)}%`, resetText(win)];
  if (pace?.timeLeft !== null && pace?.timeLeft !== undefined) lines.push(`时间还剩 ${fmtPct(pace.timeLeft)}%`);
  if (pace?.pace) lines.push(`节奏：${PACE_META[pace.pace].label}`);
  if (pace?.runOutMs) lines.push(`按现在的速度约 ${fmtRelative(pace.runOutMs)}用完`);
  if (expired) lines.push('已过重置时间，刷新后确认');
  return lines.join('\n');
}

function quotaTile(account, pool, key) {
  const { win, frac, expired, pace } = windowState(account, pool, key);
  const level = quotaLevel(frac);
  const alertIcon = level === 'warning' || level === 'serious' || level === 'critical';
  return html`<div class="qtile" data-level="${level}" data-tip="${windowTip(account, pool, key)}">
    <div class="qtile-head"><span class="qtile-name">${key.toUpperCase()}</span>${paceBadge(pace?.pace)}</div>
    <div class="qtile-value">${alertIcon ? icon(level === 'critical' ? 'error' : 'alert') : ''}${frac === null ? '—' : html`${expired ? '≈' : ''}${fmtPct(frac)}<span class="unit">%</span>`}</div>
    ${segmentBar(frac, { timeLeft: pace?.timeLeft, label: `${POOL_LABELS[pool]} ${key.toUpperCase()} 剩余额度` })}
    <div class="qtile-foot">${win ? resetText(win) : '暂无数据'}${pace?.runOutMs ? html` · <span class="warn-text">约 ${fmtRelative(pace.runOutMs)}用完</span>` : ''}</div>
  </div>`;
}

/** Both pools of an account, each with its 5H and 7D window. */
function quotaBoard(account, { watched = '' } = {}) {
  return html`<div class="qboard">${POOLS.map(pool => html`<div class="qpool${pool === watched ? ' watched' : ''}">
    <div class="qpool-head"><span class="qpool-name">${POOL_LABELS[pool]}</span>${pool === watched ? html`<span class="tag">默认模型使用</span>` : ''}</div>
    <div class="qpool-tiles">${quotaTile(account, pool, '5h')}${quotaTile(account, pool, '7d')}</div>
  </div>`)}</div>
  <p class="qcaption"><span class="qcaption-tick"></span>竖线是窗口还剩的时间：额度条超过竖线说明宽裕，没到竖线说明用得偏快。</p>`;
}

/** A compact window for account rows: name, small bar, value. */
function miniWindow(account, pool, key) {
  const { frac, expired, pace } = windowState(account, pool, key);
  return html`<div class="qmini" data-level="${quotaLevel(frac)}" data-tip="${windowTip(account, pool, key)}">
    <span class="qmini-name">${key.toUpperCase()}</span>
    ${segmentBar(frac, { timeLeft: pace?.timeLeft, label: `${POOL_LABELS[pool]} ${key.toUpperCase()}`, small: true })}
    <span class="qmini-value">${frac === null ? '—' : `${expired ? '≈' : ''}${fmtPct(frac)}%`}</span>
  </div>`;
}

// ===== 堆叠柱 =====
function roundedTop(x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h));
  return `M${x.toFixed(2)},${(y + h).toFixed(2)}V${(y + rr).toFixed(2)}Q${x.toFixed(2)},${y.toFixed(2)} ${(x + rr).toFixed(2)},${y.toFixed(2)}H${(x + w - rr).toFixed(2)}Q${(x + w).toFixed(2)},${y.toFixed(2)} ${(x + w).toFixed(2)},${(y + rr).toFixed(2)}V${(y + h).toFixed(2)}Z`;
}

/**
 * Columns stacked from the baseline. rows: [{ label, shortLabel, values: { key: n }, tip }];
 * series: [{ key, label, cls }]. A dashed line marks `average` when given.
 */
function stackedColumns({ rows, series, width = 640, height = 220, format = fmtTokens, average = null, averageLabel = '平均', ariaLabel = '' }) {
  const data = Array.isArray(rows) ? rows : [];
  const totals = data.map(row => series.reduce((sum, s) => sum + Math.max(0, Number(row.values?.[s.key]) || 0), 0));
  if (!data.length || totals.every(t => !(t > 0))) return html`<div class="chart-empty">这段时间没有数据。</div>`;
  const w = Math.max(280, Math.round(width));
  const pad = { left: 52, right: 10, top: 12, bottom: 24 };
  const plotW = w - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const max = Math.max(...totals, Number(average) || 0);
  const step = niceStep(max);
  const top = Math.max(step, Math.ceil(max / step) * step);
  const y = v => pad.top + plotH - (v / top) * plotH;
  const baseY = pad.top + plotH;
  const band = plotW / data.length;
  const barW = Math.max(2, Math.min(28, band - 2, band * 0.68));
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(plotW / 62))));
  const parts = [];
  for (let v = 0; v <= top + step / 2; v += step) {
    const ty = Math.round(y(v)) + 0.5;
    parts.push(`<line class="${v === 0 ? 'base-line' : 'grid-line'}" x1="${pad.left}" x2="${w - pad.right}" y1="${ty}" y2="${ty}"/>`);
    parts.push(`<text class="axis-text" x="${pad.left - 8}" y="${ty + 4}" text-anchor="end">${escapeHtml(format(v))}</text>`);
  }
  data.forEach((row, index) => {
    const x0 = pad.left + band * index;
    const cx = x0 + band / 2;
    const bx = cx - barW / 2;
    const tip = row.tip || [row.label, ...series.map(s => `${s.label} ${format(row.values?.[s.key] || 0)}`)].join('\n');
    parts.push(`<rect class="hit" x="${x0.toFixed(2)}" y="${pad.top}" width="${band.toFixed(2)}" height="${plotH}" data-tip="${escapeHtml(tip)}"/>`);
    const segs = [];
    let acc = 0;
    const visible = series.filter(s => Number(row.values?.[s.key]) > 0);
    visible.forEach((s, i) => {
      const value = Number(row.values[s.key]);
      const y1 = y(acc);
      const y2 = y(acc + value);
      acc += value;
      // A 2px gap separates stacked segments; the top one gets rounded corners.
      const gap = i > 0 && y1 - y2 > 3 ? 2 : 0;
      const h = Math.max(1, y1 - y2 - gap);
      if (i === visible.length - 1) segs.push(`<path class="seg ${s.cls}" d="${roundedTop(bx, y2, barW, h, 4)}"/>`);
      else segs.push(`<rect class="seg ${s.cls}" x="${bx.toFixed(2)}" y="${y2.toFixed(2)}" width="${barW.toFixed(2)}" height="${h.toFixed(2)}"/>`);
    });
    parts.push(`<g class="col">${segs.join('')}</g>`);
    if (index % labelEvery === 0) parts.push(`<text class="axis-text" x="${cx.toFixed(2)}" y="${height - 6}" text-anchor="middle">${escapeHtml(row.shortLabel || row.label)}</text>`);
  });
  if (Number(average) > 0) {
    const ay = Math.round(y(average)) + 0.5;
    parts.push(`<line class="avg-line" x1="${pad.left}" x2="${w - pad.right}" y1="${ay}" y2="${ay}"/>`);
    parts.push(`<text class="avg-text" x="${w - pad.right - 2}" y="${ay - 5}" text-anchor="end">${escapeHtml(`${averageLabel} ${format(average)}`)}</text>`);
  }
  return html`<div class="chart"><svg viewBox="0 0 ${w} ${height}" width="${w}" height="${height}" role="img" aria-label="${ariaLabel}">${raw(parts.join(''))}</svg></div>`;
}

// ===== 折线与面积：随时间变化的量 =====
const linePath = pts => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(2)},${p[1].toFixed(2)}`).join('');

/**
 * Values over time. Lines by default; `stacked` stacks areas from the baseline (parts of a whole),
 * `area` shades under a single line. rows: [{ label, shortLabel, tip, values: { key: n | null } }];
 * series: [{ key, label, cls }]. A missing value (null) breaks the line instead of dropping to zero.
 * Hovering anywhere above a row shows a crosshair, its points and the row's tooltip.
 */
function lineChart({ rows, series, width = 640, height = 220, format = fmtTokens, stacked = false, area = null, average = null, averageLabel = '平均', ariaLabel = '', emptyText = '这段时间没有数据。' }) {
  const data = Array.isArray(rows) ? rows : [];
  const shade = area === null ? !stacked && series.length === 1 : area;
  const valueOf = (row, key) => {
    const raw = row.values ? row.values[key] : null;
    const n = Number(raw);
    return raw === null || raw === undefined || !Number.isFinite(n) ? null : n;
  };
  // For stacked areas, the top of each band; otherwise the values themselves.
  const tops = data.map((row) => {
    let acc = 0;
    return series.map((s) => {
      const v = valueOf(row, s.key);
      if (!stacked) return v;
      acc += Math.max(0, v || 0);
      return acc;
    });
  });
  const all = tops.flat().filter(v => v !== null);
  if (!data.length || !all.some(v => v > 0)) return html`<div class="chart-empty">${emptyText}</div>`;
  const w = Math.max(280, Math.round(width));
  const pad = { left: 52, right: 14, top: 14, bottom: 24 };
  const plotW = w - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const max = Math.max(...all, Number(average) || 0);
  const step = niceStep(max);
  const top = Math.max(step, Math.ceil(max / step) * step);
  const n = data.length;
  const x = i => (n === 1 ? pad.left + plotW / 2 : pad.left + (plotW * i) / (n - 1));
  const y = v => pad.top + plotH - (Math.max(0, v) / top) * plotH;
  const baseY = pad.top + plotH;
  const parts = [];
  for (let v = 0; v <= top + step / 2; v += step) {
    const ty = Math.round(y(v)) + 0.5;
    parts.push(`<line class="${v === 0 ? 'base-line' : 'grid-line'}" x1="${pad.left}" x2="${w - pad.right}" y1="${ty}" y2="${ty}"/>`);
    parts.push(`<text class="axis-text" x="${pad.left - 8}" y="${ty + 4}" text-anchor="end">${escapeHtml(format(v))}</text>`);
  }
  if (stacked) {
    series.forEach((s, si) => {
      const upper = data.map((_, i) => [x(i), y(tops[i][si])]);
      const lower = data.map((_, i) => [x(i), y(si ? tops[i][si - 1] : 0)]).reverse();
      if (n === 1) {
        upper.push([upper[0][0] + 0.01, upper[0][1]]);
        lower.unshift([lower[0][0] + 0.01, lower[0][1]]);
      }
      parts.push(`<path class="band ${s.cls}" d="${linePath(upper)}L${linePath(lower).slice(1)}Z"/>`);
    });
    // A 2px line of the surface colour on top of each band keeps neighbouring bands apart.
    series.forEach((s, si) => {
      if (si === series.length - 1) return;
      parts.push(`<path class="band-edge" d="${linePath(data.map((_, i) => [x(i), y(tops[i][si])]))}"/>`);
    });
    const last = series.length - 1;
    parts.push(`<path class="line ${series[last].cls} total-line" d="${linePath(data.map((_, i) => [x(i), y(tops[i][last])]))}"/>`);
  } else {
    series.forEach((s, si) => {
      const segments = [];
      let current = [];
      data.forEach((_, i) => {
        const v = tops[i][si];
        if (v === null) {
          if (current.length) segments.push(current);
          current = [];
        } else current.push([x(i), y(v)]);
      });
      if (current.length) segments.push(current);
      for (const seg of segments) {
        if (seg.length === 1) {
          parts.push(`<circle class="line-dot ${s.cls}" cx="${seg[0][0].toFixed(2)}" cy="${seg[0][1].toFixed(2)}" r="3.5"/>`);
          continue;
        }
        if (shade && si === 0) parts.push(`<path class="line-area ${s.cls}" d="${linePath(seg)}L${seg[seg.length - 1][0].toFixed(2)},${baseY}L${seg[0][0].toFixed(2)},${baseY}Z"/>`);
        parts.push(`<path class="line ${s.cls}" d="${linePath(seg)}"/>`);
      }
    });
  }
  if (Number(average) > 0) {
    const ay = Math.round(y(average)) + 0.5;
    parts.push(`<line class="avg-line" x1="${pad.left}" x2="${w - pad.right}" y1="${ay}" y2="${ay}"/>`);
    parts.push(`<text class="avg-text" x="${w - pad.right - 2}" y="${ay - 5}" text-anchor="end">${escapeHtml(`${averageLabel} ${format(average)}`)}</text>`);
  }
  const band = n > 1 ? plotW / (n - 1) : plotW;
  data.forEach((row, i) => {
    const x0 = Math.max(pad.left - 4, x(i) - band / 2);
    const x1 = Math.min(w - pad.right + 4, x(i) + band / 2);
    const tip = row.tip || [row.label, ...series.map(s => `${s.label} ${valueOf(row, s.key) === null ? '—' : format(valueOf(row, s.key))}`)].join('\n');
    const dots = series.map((s, si) => (tops[i][si] === null ? '' : `<circle class="xh-dot ${s.cls}" cx="${x(i).toFixed(2)}" cy="${y(tops[i][si]).toFixed(2)}" r="4"/>`)).join('');
    parts.push(`<g class="xh"><rect class="hit" x="${x0.toFixed(2)}" y="${pad.top}" width="${Math.max(1, x1 - x0).toFixed(2)}" height="${plotH}" data-tip="${escapeHtml(tip)}"/><line class="xh-line" x1="${x(i).toFixed(2)}" x2="${x(i).toFixed(2)}" y1="${pad.top}" y2="${baseY}"/>${dots}</g>`);
  });
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(plotW / 64))));
  data.forEach((row, i) => {
    if (i % labelEvery !== 0 && i !== n - 1) return;
    if (i === n - 1 && i % labelEvery !== 0 && (n - 1) % labelEvery < labelEvery * 0.6) return;
    const anchor = n > 1 && i === 0 ? 'start' : n > 1 && i === n - 1 ? 'end' : 'middle';
    parts.push(`<text class="axis-text" x="${x(i).toFixed(2)}" y="${height - 6}" text-anchor="${anchor}">${escapeHtml(row.shortLabel || row.label)}</text>`);
  });
  return html`<div class="chart"><svg viewBox="0 0 ${w} ${height}" width="${w}" height="${height}" role="img" aria-label="${ariaLabel}">${raw(parts.join(''))}</svg></div>`;
}

// ===== 每次请求：一次请求一个点 =====
/** Estimates pixel width of an axis label: 12px for CJK characters, 7px for ASCII digits/letters. */
function estimateLabelWidth(text) {
  let px = 0;
  for (const ch of String(text || '')) {
    px += ch.charCodeAt(0) > 0x7f ? 12 : 7;
  }
  return px;
}

/**
 * Requests in the order they were sent, one dot each. points: [{ value, tip, tone }], oldest first;
 * a dashed line marks `median` with its value aligned on the left y-axis column. Dots carry a ring
 * of the surface colour so close ones stay apart, and a larger invisible target for the tooltip.
 */
function dotPlot({ points, width = 640, height = 170, format = v => String(v), median = null, medianLabel = '中位', firstLabel = '', lastLabel = '', ariaLabel = '', emptyText = '没有可以画的数据。' }) {
  const data = (Array.isArray(points) ? points : []).filter(p => p.value !== null && p.value !== undefined && Number.isFinite(Number(p.value)) && Number(p.value) >= 0);
  if (!data.length) return html`<div class="chart-empty">${emptyText}</div>`;
  const w = Math.max(280, Math.round(width));
  const hasMedian = Number(median) > 0;
  const medText = hasMedian ? `${medianLabel} ${format(median)}` : '';
  const pad = { left: Math.max(52, hasMedian ? Math.ceil(estimateLabelWidth(medText)) + 12 : 52), right: 14, top: 12, bottom: 22 };
  const plotW = w - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const max = Math.max(...data.map(p => Number(p.value)), Number(median) || 0);
  const step = niceStep(max, 3);
  const top = Math.max(step, Math.ceil(max / step) * step);
  const n = data.length;
  const x = i => (n === 1 ? pad.left + plotW / 2 : pad.left + 6 + ((plotW - 12) * i) / (n - 1));
  const y = v => pad.top + plotH - (v / top) * plotH;
  const my = hasMedian ? Math.round(y(median)) + 0.5 : null;
  const parts = [];
  for (let v = 0; v <= top + step / 2; v += step) {
    const ty = Math.round(y(v)) + 0.5;
    parts.push(`<line class="${v === 0 ? 'base-line' : 'grid-line'}" x1="${pad.left}" x2="${w - pad.right}" y1="${ty}" y2="${ty}"/>`);
    if (!hasMedian || Math.abs(ty - my) >= 12) {
      parts.push(`<text class="axis-text" x="${pad.left - 8}" y="${ty + 4}" text-anchor="end">${escapeHtml(format(v))}</text>`);
    }
  }
  if (hasMedian) {
    parts.push(`<line class="avg-line" x1="${pad.left}" x2="${w - pad.right}" y1="${my}" y2="${my}"/>`);
    parts.push(`<text class="median-text" x="${pad.left - 8}" y="${my + 4}" text-anchor="end">${escapeHtml(medText)}</text>`);
  }
  const r = n > 120 ? 3 : 4;
  data.forEach((p, i) => {
    const cx = x(i).toFixed(2);
    const cy = y(Number(p.value)).toFixed(2);
    parts.push(`<circle class="dot${p.tone ? ` ${p.tone}` : ''}" cx="${cx}" cy="${cy}" r="${r}"/>`);
    parts.push(`<circle class="dot-hit" cx="${cx}" cy="${cy}" r="9" data-tip="${escapeHtml(p.tip || format(p.value))}"/>`);
  });
  if (firstLabel) parts.push(`<text class="axis-text" x="${pad.left}" y="${height - 5}">${escapeHtml(firstLabel)}</text>`);
  if (lastLabel) parts.push(`<text class="axis-text" x="${w - pad.right}" y="${height - 5}" text-anchor="end">${escapeHtml(lastLabel)}</text>`);
  return html`<div class="chart"><svg viewBox="0 0 ${w} ${height}" width="${w}" height="${height}" role="img" aria-label="${ariaLabel}">${raw(parts.join(''))}</svg></div>`;
}

// ===== 每次请求的表格：会话页和用量页共用 =====
/** Cache share of a request's prompt as a short bar with its percentage. */
function hitCell(rate) {
  if (rate === null || rate === undefined) return html`<span class="muted">—</span>`;
  const pct = Math.max(0, Math.min(1, Number(rate)));
  return html`<span class="hit-cell" data-tip="缓存读取占这次提示的 ${fmtPct(pct)}%"><span class="hit-track"><span style="width:${(pct * 100).toFixed(1)}%"></span></span><span class="hit-value">${fmtPct(pct)}%</span></span>`;
}

const tpsText = v => (v === null || v === undefined ? '—' : `${v >= 100 ? Math.round(v) : v}`);

/** The columns both request tables share: prompt (new part below), cache, output, waits, speed and cost. */
function requestCells(r) {
  const prompt = (r.inputTokens || 0) + (r.cacheTokens || 0);
  return html`<td class="num" data-tip="${`提示 ${fmtInt(prompt)} Token\n新输入 ${fmtInt(r.inputTokens)} · 缓存读取 ${fmtInt(r.cacheTokens)}`}"><span class="cell-main">${fmtTokens(prompt)}</span><span class="cell-sub">新 ${fmtTokens(r.inputTokens)}</span></td>
    <td class="hit-col">${hitCell(r.cacheHitRate)}</td>
    <td class="num">${fmtTokens(r.outputTokens)}${r.thinkingTokens > 0 ? html`<span class="cell-sub" data-tip="思考 Token（agy 单独报告）">思考 ${fmtTokens(r.thinkingTokens)}</span>` : ''}</td>
    <td class="num">${fmtSec(r.ttftSec)}</td>
    <td class="num"${r.streamSec !== null && r.streamSec !== undefined ? raw(` data-tip="${escapeHtml(`等首字 ${fmtSec(r.ttftSec)} + 生成 ${fmtSec(r.streamSec)}`)}"`) : ''}>${fmtSec(r.durationSec)}</td>
    <td class="num">${tpsText(r.tokPerSec)}</td>
    <td class="num"${r.priced && r.savedUsd > 0 ? raw(` data-tip="${escapeHtml(`缓存省了 ${fmtUsd(r.savedUsd, { precise: true })}`)}"`) : ''}>${r.priced ? fmtUsd(r.costUsd, { precise: true }) : html`<span class="muted" data-tip="这个模型没有参考价">—</span>`}</td>`;
}
const REQUEST_HEAD = html`<th class="num" title="新输入 + 缓存读取">输入</th><th class="hit-col" title="缓存读取 ÷ 输入">缓存命中</th><th class="num">输出</th><th class="num" title="发出请求到收到第一个字">首字</th><th class="num" title="首字等待 + 生成">耗时</th><th class="num" title="输出 Token ÷ 生成时间">tok/s</th><th class="num" title="按公开 API 价格估算">费用</th>`;

/** One-line summary of a list of requests: medians of speed and waits, and the total cost. */
function requestSummary(rows) {
  const pick = key => rows.map(r => r[key]).filter(v => v !== null && v !== undefined && Number.isFinite(Number(v))).map(Number).sort((a, b) => a - b);
  const mid = (list) => {
    if (!list.length) return null;
    const m = list.length >> 1;
    return list.length % 2 ? list[m] : (list[m - 1] + list[m]) / 2;
  };
  const tps = pick('tokPerSec');
  const ttft = pick('ttftSec');
  const duration = pick('durationSec');
  const cost = rows.reduce((sum, r) => sum + (r.priced ? Number(r.costUsd) || 0 : 0), 0);
  return { count: rows.length, timed: Math.max(tps.length, ttft.length), tps: mid(tps), ttft: mid(ttft), duration: mid(duration), cost };
}

function legend(series, values = null, format = fmtTokens) {
  return html`<div class="legend">${series.map(s => html`<span class="legend-item"><span class="swatch ${s.cls}"></span>${s.label}${values ? html`<b>${format(values[s.key] || 0)}</b>` : ''}</span>`)}</div>`;
}

// ===== 环形图 =====
/** parts: [{ label, value, cls }]. Segments are separated by a 2px gap; each has a tooltip. */
function donut(parts, { size = 136, thickness = 18, center = '', sub = '', format = fmtTokens } = {}) {
  const list = parts.filter(p => Number(p.value) > 0);
  const total = list.reduce((sum, p) => sum + Number(p.value), 0);
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const cx = size / 2;
  const segs = [];
  let offset = 0;
  const gap = list.length > 1 ? 2 : 0;
  for (const p of list) {
    const len = (Number(p.value) / total) * c;
    const dash = Math.max(0.5, len - gap);
    segs.push(`<circle class="arc ${p.cls}" cx="${cx}" cy="${cx}" r="${r.toFixed(2)}" stroke-width="${thickness}" stroke-dasharray="${dash.toFixed(2)} ${(c - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cx})" data-tip="${escapeHtml(`${p.label}：${format(p.value)}（${fmtPct(p.value / total)}%）`)}"/>`);
    offset += len;
  }
  return html`<div class="donut" style="width:${size}px;height:${size}px">
    <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${list.map(p => `${p.label} ${fmtPct(p.value / total)}%`).join('，')}">
      <circle class="arc-track" cx="${cx}" cy="${cx}" r="${r.toFixed(2)}" stroke-width="${thickness}"/>
      ${raw(segs.join(''))}
    </svg>
    <div class="donut-center"><b>${center}</b>${sub ? html`<span>${sub}</span>` : ''}</div>
  </div>`;
}

// ===== 活跃热力图 =====
function heatLevels(values) {
  const nonzero = values.filter(v => v > 0).sort((a, b) => a - b);
  if (!nonzero.length) return [Infinity, Infinity, Infinity];
  const q = p => nonzero[Math.min(nonzero.length - 1, Math.floor(p * nonzero.length))];
  return [q(0.25), q(0.5), q(0.75)];
}

/**
 * A year of days as weeks (columns, Monday first) by weekday (rows).
 * days: [[tokens, requests, costUsd], …] starting at `start` (YYYY-MM-DD).
 */
function heatmap({ start, days, width = 760 }) {
  const first = new Date(`${start}T00:00:00`);
  if (Number.isNaN(first.getTime()) || !Array.isArray(days) || !days.length) return html`<div class="chart-empty">暂无数据。</div>`;
  const offset = (first.getDay() + 6) % 7;
  const cols = Math.ceil((offset + days.length) / 7);
  const labelW = 26;
  const gap = 3;
  const cell = Math.max(7, Math.min(20, Math.floor((width - labelW) / cols) - gap));
  const unit = cell + gap;
  const w = labelW + cols * unit;
  const h = 18 + 7 * unit;
  const [t1, t2, t3] = heatLevels(days.map(d => d[0]));
  const parts = [];
  let lastMonth = -1;
  for (let i = 0; i < days.length; i++) {
    const date = new Date(first);
    date.setDate(first.getDate() + i);
    const slot = offset + i;
    const col = Math.floor(slot / 7);
    const row = slot % 7;
    if (row === 0 || i === 0) {
      const month = date.getMonth();
      if (month !== lastMonth && (date.getDate() <= 7 || i === 0)) {
        if (col < cols - 1 || i === 0) parts.push(`<text class="axis-text" x="${labelW + col * unit}" y="11">${month + 1}月</text>`);
        lastMonth = month;
      }
    }
    const [tokens, requests, cost] = days[i];
    const level = tokens <= 0 ? 0 : tokens <= t1 ? 1 : tokens <= t2 ? 2 : tokens <= t3 ? 3 : 4;
    const key = `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
    const tip = tokens > 0
      ? `${dayLabel(key)}\n${fmtTokens(tokens)} Token · ${fmtInt(requests)} 次请求${cost > 0 ? ` · ${fmtUsd(cost)}` : ''}`
      : `${dayLabel(key)}\n没有使用`;
    parts.push(`<rect class="heat lv${level}" x="${labelW + col * unit}" y="${18 + row * unit}" width="${cell}" height="${cell}" rx="2.5" data-tip="${escapeHtml(tip)}"/>`);
  }
  for (const [row, label] of [[0, '一'], [2, '三'], [4, '五']]) {
    parts.push(`<text class="axis-text" x="0" y="${18 + row * unit + cell - 1}">${label}</text>`);
  }
  return html`<div class="heatmap"><svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="近一年每天的 Token 用量">${raw(parts.join(''))}</svg></div>
    <div class="heat-legend"><span>少</span>${[0, 1, 2, 3, 4].map(l => html`<span class="heat-swatch lv${l}"></span>`)}<span>多</span></div>`;
}

// ===== 上下文增长：每次请求前的上下文大小，压缩处标记，虚线是上限 =====
/** points: [{ atMs, step, usedTokens, compaction }]; compactions: [{ atMs, beforeTokens, afterTokens }]. */
function contextLine({ points, limit = null, compactions = [], width = 280, height = 132, ariaLabel = '上下文增长' }) {
  const data = (Array.isArray(points) ? points : []).filter(p => Number(p.usedTokens) >= 0);
  if (data.length < 2) return '';
  const w = Math.max(240, Math.round(width));
  const pad = { left: 44, right: 10, top: 12, bottom: 20 };
  const plotW = w - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const max = Math.max(...data.map(p => p.usedTokens), Number(limit) || 0);
  const step = niceStep(max, 3);
  const top = Math.max(step, Math.ceil(max / step) * step);
  const x = i => pad.left + (plotW * i) / (data.length - 1);
  const y = v => pad.top + plotH - (v / top) * plotH;
  const baseY = pad.top + plotH;
  const parts = [];
  for (let v = 0; v <= top + step / 2; v += step) {
    const ty = Math.round(y(v)) + 0.5;
    parts.push(`<line class="${v === 0 ? 'base-line' : 'grid-line'}" x1="${pad.left}" x2="${w - pad.right}" y1="${ty}" y2="${ty}"/>`);
    parts.push(`<text class="axis-text" x="${pad.left - 6}" y="${ty + 4}" text-anchor="end">${escapeHtml(fmtTokens(v))}</text>`);
  }
  // Straight segments: a compaction is a sudden drop and should look like one.
  const line = data.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)},${y(p.usedTokens).toFixed(2)}`).join('');
  parts.push(`<path class="ctx-area" d="${line}L${x(data.length - 1).toFixed(2)},${baseY}L${x(0).toFixed(2)},${baseY}Z"/>`);
  parts.push(`<path class="ctx-line" d="${line}"/>`);
  if (Number(limit) > 0) {
    const ly = Math.round(y(limit)) + 0.5;
    parts.push(`<line class="avg-line" x1="${pad.left}" x2="${w - pad.right}" y1="${ly}" y2="${ly}"/>`);
    parts.push(`<text class="avg-text" x="${w - pad.right - 2}" y="${ly - 5}" text-anchor="end">${escapeHtml(`上限 ${fmtLimit(limit)}`)}</text>`);
  }
  const band = plotW / Math.max(1, data.length - 1);
  const byAt = new Map((compactions || []).map(c => [c.atMs, c]));
  data.forEach((p, i) => {
    const pct = Number(limit) > 0 ? ` · ${fmtPct(p.usedTokens / limit)}%` : '';
    const comp = p.compaction ? byAt.get(p.atMs) : null;
    const tip = [
      `${p.step !== null && p.step !== undefined ? `第 ${p.step} 步 · ` : ''}${fmtClock(p.atMs)}`,
      `上下文 ${fmtTokens(p.usedTokens)}${pct}`,
      ...(p.compaction ? [comp ? `压缩：${fmtTokens(comp.beforeTokens)} → ${fmtTokens(comp.afterTokens)}` : '这里压缩过上下文'] : [])
    ].join('\n');
    const x0 = Math.max(pad.left, x(i) - band / 2);
    const x1 = Math.min(w - pad.right, x(i) + band / 2);
    parts.push(`<rect class="hit" x="${x0.toFixed(2)}" y="${pad.top}" width="${Math.max(1, x1 - x0).toFixed(2)}" height="${plotH}" data-tip="${escapeHtml(tip)}"/>`);
  });
  data.forEach((p, i) => {
    if (p.compaction) parts.push(`<circle class="ctx-mark" cx="${x(i).toFixed(2)}" cy="${y(p.usedTokens).toFixed(2)}" r="4"/>`);
  });
  const last = data[data.length - 1];
  parts.push(`<circle class="ctx-end" cx="${x(data.length - 1).toFixed(2)}" cy="${y(last.usedTokens).toFixed(2)}" r="3.5"/>`);
  const first = data[0];
  const stepText = p => (p.step !== null && p.step !== undefined ? `第 ${p.step} 步` : fmtClock(p.atMs));
  parts.push(`<text class="axis-text" x="${pad.left}" y="${height - 5}">${escapeHtml(stepText(first))}</text>`);
  parts.push(`<text class="axis-text" x="${w - pad.right}" y="${height - 5}" text-anchor="end">${escapeHtml(stepText(last))}</text>`);
  return html`<div class="chart"><svg viewBox="0 0 ${w} ${height}" width="${w}" height="${height}" role="img" aria-label="${ariaLabel}">${raw(parts.join(''))}</svg></div>`;
}

// ===== 月度视图：每日脉冲、按周的山脊、绕成一圈的月相刻盘 =====
const MONTH_METRICS = {
  totalTokens: { label: 'Token', format: v => fmtTokens(v) },
  costUsd: { label: '参考费用', format: v => fmtUsd(v) },
  requests: { label: '请求', format: v => fmtInt(v) }
};

function monthDayTip(day) {
  if (day.future) return `${dayLabel(day.date)}\n还没到`;
  if (!day.requests) return `${dayLabel(day.date)}\n没有使用`;
  return [
    dayLabel(day.date),
    `${fmtTokens(day.totalTokens)} Token · ${fmtInt(day.requests)} 次请求`,
    `新输入 ${fmtTokens(day.inputTokens)} · 缓存 ${fmtTokens(day.cacheTokens)} · 输出 ${fmtTokens(day.outputTokens)}`,
    `参考费用 ${fmtUsd(day.costUsd)}${day.savedUsd > 0 ? ` · 缓存省 ${fmtUsd(day.savedUsd)}` : ''}`
  ].join('\n');
}

/** Monotone cubic path through the points, so a curve never overshoots below zero or above a peak. */
function smoothPath(pts) {
  if (pts.length < 2) return '';
  const n = pts.length;
  const dx = [];
  const slope = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1][0] - pts[i][0]);
    slope.push((pts[i + 1][1] - pts[i][1]) / (dx[i] || 1));
  }
  const tangent = [slope[0]];
  for (let i = 1; i < n - 1; i++) tangent.push(slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2);
  tangent.push(slope[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) { tangent[i] = 0; tangent[i + 1] = 0; continue; }
    const a = tangent[i] / slope[i];
    const b = tangent[i + 1] / slope[i];
    const h = Math.hypot(a, b);
    if (h > 3) { tangent[i] = (3 * a * slope[i]) / h; tangent[i + 1] = (3 * b * slope[i]) / h; }
  }
  let d = `M${pts[0][0].toFixed(2)},${pts[0][1].toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += `C${(pts[i][0] + h).toFixed(2)},${(pts[i][1] + tangent[i] * h).toFixed(2)} ${(pts[i + 1][0] - h).toFixed(2)},${(pts[i + 1][1] - tangent[i + 1] * h).toFixed(2)} ${pts[i + 1][0].toFixed(2)},${pts[i + 1][1].toFixed(2)}`;
  }
  return d;
}

/** 每日脉冲：一个月每天的量连成波形，周末有浅色底，最高的几天标出来，虚线是日均。 */
function pulseWave({ days, metric = 'totalTokens', width = 760, height = 220 }) {
  const meta = MONTH_METRICS[metric] || MONTH_METRICS.totalTokens;
  const list = Array.isArray(days) ? days : [];
  const past = list.filter(d => !d.future);
  const values = past.map(d => Number(d[metric]) || 0);
  if (!past.length || values.every(v => !(v > 0))) return html`<div class="chart-empty">这个月还没有用量。</div>`;
  const w = Math.max(320, Math.round(width));
  const pad = { left: 52, right: 14, top: 22, bottom: 26 };
  const plotW = w - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const max = Math.max(...values);
  const step = niceStep(max);
  const top = Math.max(step, Math.ceil(max / step) * step);
  const n = list.length;
  const band = plotW / n;
  const x = i => pad.left + band * (i + 0.5);
  const y = v => pad.top + plotH - (v / top) * plotH;
  const baseY = pad.top + plotH;
  const parts = [];
  list.forEach((d, i) => {
    if (d.weekday === 0 || d.weekday === 6) parts.push(`<rect class="weekend-band" x="${(pad.left + band * i).toFixed(2)}" y="${pad.top}" width="${band.toFixed(2)}" height="${plotH}"/>`);
  });
  for (let v = 0; v <= top + step / 2; v += step) {
    const ty = Math.round(y(v)) + 0.5;
    parts.push(`<line class="${v === 0 ? 'base-line' : 'grid-line'}" x1="${pad.left}" x2="${w - pad.right}" y1="${ty}" y2="${ty}"/>`);
    parts.push(`<text class="axis-text" x="${pad.left - 8}" y="${ty + 4}" text-anchor="end">${escapeHtml(meta.format(v))}</text>`);
  }
  const pts = past.map((d, i) => [x(i), y(Number(d[metric]) || 0)]);
  if (pts.length === 1) pts.push([pts[0][0] + 0.01, pts[0][1]]);
  const curve = smoothPath(pts);
  parts.push(`<path class="pulse-area" d="${curve}L${pts[pts.length - 1][0].toFixed(2)},${baseY}L${pts[0][0].toFixed(2)},${baseY}Z"/>`);
  parts.push(`<path class="pulse-line" d="${curve}"/>`);
  const active = values.filter(v => v > 0);
  const average = active.length ? values.reduce((a, b) => a + b, 0) / past.length : 0;
  if (average > 0) {
    const ay = Math.round(y(average)) + 0.5;
    parts.push(`<line class="avg-line" x1="${pad.left}" x2="${w - pad.right}" y1="${ay}" y2="${ay}"/>`);
    parts.push(`<text class="avg-text" x="${w - pad.right - 2}" y="${ay - 5}" text-anchor="end">${escapeHtml(`日均 ${meta.format(average)}`)}</text>`);
  }
  list.forEach((d, i) => {
    parts.push(`<rect class="hit" x="${(pad.left + band * i).toFixed(2)}" y="${pad.top}" width="${band.toFixed(2)}" height="${plotH}" data-tip="${escapeHtml(monthDayTip(d))}"/>`);
  });
  // The three busiest days get a marker; the busiest one also its value.
  const peaks = past.map((d, i) => ({ d, i, v: Number(d[metric]) || 0 })).filter(p => p.v > 0).sort((a, b) => b.v - a.v).slice(0, 3);
  peaks.forEach((p, rank) => {
    parts.push(`<circle class="pulse-peak" cx="${x(p.i).toFixed(2)}" cy="${y(p.v).toFixed(2)}" r="${rank ? 3.5 : 4.5}"/>`);
    if (!rank) {
      const anchor = p.i < n * 0.15 ? 'start' : p.i > n * 0.85 ? 'end' : 'middle';
      parts.push(`<text class="peak-text" x="${x(p.i).toFixed(2)}" y="${(y(p.v) - 9).toFixed(2)}" text-anchor="${anchor}">${escapeHtml(`${Number(p.d.date.slice(8))}日 ${meta.format(p.v)}`)}</text>`);
    }
  });
  const todayIndex = past.length - 1;
  if (list[todayIndex + 1]?.future) {
    parts.push(`<line class="today-line" x1="${x(todayIndex).toFixed(2)}" x2="${x(todayIndex).toFixed(2)}" y1="${pad.top}" y2="${baseY}"/>`);
  }
  list.forEach((d, i) => {
    const day = Number(d.date.slice(8));
    if (day === 1 || day % 5 === 0) parts.push(`<text class="axis-text${d.future ? ' future' : ''}" x="${x(i).toFixed(2)}" y="${height - 7}" text-anchor="middle">${day}</text>`);
  });
  return html`<div class="chart"><svg viewBox="0 0 ${w} ${height}" width="${w}" height="${height}" role="img" aria-label="${`每天的${meta.label}`}">${raw(parts.join(''))}</svg></div>`;
}

/** 周际山脊：每周一行，从周一到周日连成山脊；各行同一刻度，山脊可以高出本行，叠在上一行前面。 */
function weekRidges({ days, metric = 'totalTokens', width = 760 }) {
  const meta = MONTH_METRICS[metric] || MONTH_METRICS.totalTokens;
  const list = Array.isArray(days) ? days : [];
  const max = Math.max(0, ...list.filter(d => !d.future).map(d => Number(d[metric]) || 0));
  if (!(max > 0)) return html`<div class="chart-empty">这个月还没有用量。</div>`;
  const weeks = [];
  list.forEach((d) => {
    const col = (d.weekday + 6) % 7;
    if (!weeks.length || col === 0) weeks.push(new Array(7).fill(null));
    weeks[weeks.length - 1][col] = d;
  });
  const w = Math.max(320, Math.round(width));
  const labelW = 96;
  const rowH = 38;
  const rise = rowH * 1.55;
  const headH = 22;
  const h = headH + rise - rowH + weeks.length * rowH + 8;
  const plotW = w - labelW - 12;
  const colW = plotW / 7;
  const x = col => labelW + colW * (col + 0.5);
  const parts = [];
  ['一', '二', '三', '四', '五', '六', '日'].forEach((name, col) => {
    parts.push(`<text class="axis-text" x="${x(col).toFixed(2)}" y="14" text-anchor="middle">${name}</text>`);
  });
  weeks.forEach((week, row) => {
    const baseY = headH + rise - rowH + (row + 1) * rowH;
    const daysIn = week.filter(Boolean);
    const sum = daysIn.filter(d => !d.future).reduce((acc, d) => acc + (Number(d[metric]) || 0), 0);
    const firstDay = Number(daysIn[0].date.slice(8));
    const lastDay = Number(daysIn[daysIn.length - 1].date.slice(8));
    // Days still ahead are not zero: the ridge stops at today and the rest of the week stays dashed.
    const cut = week.findIndex(d => d && d.future);
    const ahead = cut === -1 ? w - 12 : labelW + colW * cut;
    parts.push(`<text class="ridge-label" x="0" y="${(baseY - 15).toFixed(2)}">${escapeHtml(firstDay === lastDay ? `${firstDay} 日` : `${firstDay}–${lastDay} 日`)}</text>`);
    parts.push(`<text class="axis-text" x="0" y="${(baseY - 2).toFixed(2)}">${escapeHtml(cut === 0 || daysIn.every(d => d.future) ? '还没到' : meta.format(sum))}</text>`);
    if (ahead > labelW) parts.push(`<line class="base-line" x1="${labelW}" x2="${ahead.toFixed(2)}" y1="${baseY + 0.5}" y2="${baseY + 0.5}"/>`);
    if (ahead < w - 12) parts.push(`<line class="ridge-ahead" x1="${ahead.toFixed(2)}" x2="${w - 12}" y1="${baseY + 0.5}" y2="${baseY + 0.5}"/>`);
    if (ahead > labelW) {
      // Days outside the month sit on the baseline.
      const pts = [];
      week.forEach((d, col) => { if (cut === -1 || col < cut) pts.push([x(col), baseY - (d ? ((Number(d[metric]) || 0) / max) * rise : 0)]); });
      const curve = smoothPath([[labelW, baseY], ...pts, [ahead, baseY]]);
      parts.push(`<path class="ridge-fill" d="${curve}Z"/>`);
      parts.push(`<path class="ridge-line" d="${curve}"/>`);
    }
    week.forEach((d, col) => {
      if (!d || d.future) return;
      parts.push(`<rect class="hit" x="${(labelW + colW * col).toFixed(2)}" y="${(baseY - rowH).toFixed(2)}" width="${colW.toFixed(2)}" height="${rowH}" data-tip="${escapeHtml(monthDayTip(d))}"/>`);
    });
  });
  return html`<div class="chart"><svg viewBox="0 0 ${w} ${h.toFixed(0)}" width="${w}" height="${h.toFixed(0)}" role="img" aria-label="${`按周排列的每天${meta.label}`}">${raw(parts.join(''))}</svg></div>`;
}

/** 月相刻盘：每天一根从圆心向外的刻度，越长用得越多；今天加深，还没到的日子只留短刻度。 */
function monthDial({ days, metric = 'totalTokens', size = 280, centerLabel = '' }) {
  const meta = MONTH_METRICS[metric] || MONTH_METRICS.totalTokens;
  const list = Array.isArray(days) ? days : [];
  const past = list.filter(d => !d.future);
  const max = Math.max(0, ...past.map(d => Number(d[metric]) || 0));
  if (!list.length) return html`<div class="chart-empty">暂无数据。</div>`;
  const s = Math.max(220, Math.round(size));
  const c = s / 2;
  const r0 = s * 0.25;
  const span = s * 0.19;
  const n = list.length;
  const stroke = Math.max(2.5, Math.min(7, ((2 * Math.PI * r0) / n) * 0.55));
  const angle = i => -Math.PI / 2 + (2 * Math.PI * i) / n;
  const total = past.reduce((acc, d) => acc + (Number(d[metric]) || 0), 0);
  const parts = [`<circle class="dial-ring" cx="${c}" cy="${c}" r="${(r0 - 6).toFixed(2)}"/>`];
  list.forEach((d, i) => {
    const a = angle(i);
    const v = d.future ? 0 : Number(d[metric]) || 0;
    const len = d.future ? 2 : max > 0 ? Math.max(2, (v / max) * span) : 2;
    const x1 = c + Math.cos(a) * r0;
    const y1 = c + Math.sin(a) * r0;
    const x2 = c + Math.cos(a) * (r0 + len);
    const y2 = c + Math.sin(a) * (r0 + len);
    const today = !d.future && list[i + 1]?.future;
    const cls = d.future ? 'dial-bar future' : today ? 'dial-bar today' : v > 0 ? 'dial-bar' : 'dial-bar empty';
    parts.push(`<line class="${cls}" x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke-width="${stroke.toFixed(2)}"/>`);
    // A wedge-shaped hover target, wider than the bar.
    const hx = c + Math.cos(a) * (r0 + span + 4);
    const hy = c + Math.sin(a) * (r0 + span + 4);
    parts.push(`<line class="dial-hit" x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${hx.toFixed(2)}" y2="${hy.toFixed(2)}" stroke-width="${Math.max(10, stroke * 2).toFixed(2)}" data-tip="${escapeHtml(monthDayTip(d))}"/>`);
    const day = i + 1;
    if (day === 1 || day % 5 === 0) {
      const lx = c + Math.cos(a) * (r0 + span + 14);
      const ly = c + Math.sin(a) * (r0 + span + 14);
      parts.push(`<text class="axis-text${d.future ? ' future' : ''}" x="${lx.toFixed(2)}" y="${(ly + 4).toFixed(2)}" text-anchor="middle">${day}</text>`);
    }
  });
  parts.push(`<text class="dial-value" x="${c}" y="${c + 2}" text-anchor="middle">${escapeHtml(meta.format(total))}</text>`);
  parts.push(`<text class="dial-sub" x="${c}" y="${c + 20}" text-anchor="middle">${escapeHtml(centerLabel || meta.label)}</text>`);
  return html`<div class="chart dial"><svg viewBox="0 0 ${s} ${s}" width="${s}" height="${s}" role="img" aria-label="${`一个月每天的${meta.label}，绕成一圈`}">${raw(parts.join(''))}</svg></div>`;
}
