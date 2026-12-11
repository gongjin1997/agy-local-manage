/* ==========================================================================
   agy CLI 管理台 · 可视化组件（零依赖 SVG / DOM）
   liveWireHtml · vaultPulseHtml · mountThroughput · mountBars · timelineHtml · diffHtml · stackBarHtml
   ========================================================================== */

function buildSmoothCurve(pts, minY, maxY) {
  if (!pts.length) return '';
  if (pts.length === 1) return 'M' + pts[0].x.toFixed(2) + ' ' + pts[0].y.toFixed(2);
  const cy = y => Math.max(minY, Math.min(maxY, y));
  let d = 'M' + pts[0].x.toFixed(2) + ' ' + pts[0].y.toFixed(2);
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = cy(p1.y + (p2.y - p0.y) / 6);
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = cy(p2.y - (p3.y - p1.y) / 6);
    d += ' C' + c1x.toFixed(2) + ' ' + c1y.toFixed(2) + ', ' + c2x.toFixed(2) + ' ' + c2y.toFixed(2) + ', ' + p2.x.toFixed(2) + ' ' + p2.y.toFixed(2);
  }
  return d;
}

/* 1. Hero 签名元素 LiveWire：平滑脉搏曲线 + 渐隐面积 + 末端呼吸光点 */
let lwGradSeq = 0;
function liveWireHtml(values, { live = true, height = null, ariaLabel = '实时流量趋势' } = {}) {
  const vals = (values || []).map(v => Number(v) || 0);
  const max = Math.max(0, ...vals);
  const W = 100, H = 40, topPad = 6, botPad = 4;
  const styleAttr = height ? ' style="height:' + height + 'px"' : '';
  if (vals.length < 2 || max <= 0) {
    return '<div class="lw-wire"' + styleAttr + '><svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="' + esc(ariaLabel) + '">' +
      '<path class="lw-idle" d="M0 ' + (H - botPad) + ' L' + W + ' ' + (H - botPad) + '" vector-effect="non-scaling-stroke"/></svg></div>';
  }
  const usable = H - topPad - botPad;
  const stepX = W / (vals.length - 1);
  const pts = vals.map((v, i) => ({ x: i * stepX, y: (H - botPad) - (v / max) * usable }));
  const line = buildSmoothCurve(pts, topPad, H - botPad);
  const area = line + ' L' + W + ' ' + H + ' L0 ' + H + ' Z';
  const last = pts[pts.length - 1];
  const gid = 'lw-g-' + (++lwGradSeq);
  return '<div class="lw-wire"' + styleAttr + '>' +
    '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="' + esc(ariaLabel) + '">' +
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="var(--wire-color)" stop-opacity="0.22"/>' +
        '<stop offset="100%" stop-color="var(--wire-color)" stop-opacity="0"/>' +
      '</linearGradient></defs>' +
      '<path class="lw-area" d="' + area + '" fill="url(#' + gid + ')"/>' +
      '<path class="lw-line" d="' + line + '" vector-effect="non-scaling-stroke"/>' +
    '</svg>' +
    (live ? '<span class="lw-pulse" style="top:' + ((last.y / H) * 100).toFixed(2) + '%" aria-hidden="true"></span>' : '') +
  '</div>';
}
const sparkHtml = (values, opts = {}) => liveWireHtml(values, opts);

/* 2. VaultPulse 凭证谱条（颜色 + 高度双通道编码，点击直达详情抽屉） */
function vaultPulseHtml(accounts) {
  const list = Array.isArray(accounts) ? accounts : [];
  if (!list.length) {
    return '<div class="vp-pulse"><div class="vp-bars"><span style="flex:1;border-bottom:2px dashed var(--text-quaternary);opacity:.6;margin-bottom:6px"></span></div></div>';
  }
  const shown = list.slice(0, 64);
  const step = shown.length > 1 ? Math.min(24, 300 / (shown.length - 1)) : 0;
  const clsFor = a => {
    if (a.disabled) return 'disabled';
    if (a.healthState === 'healthy') return 'live';
    if (a.healthState === 'warning' || a.healthState === 'cooldown') return 'warn';
    if (a.healthState === 'exhausted') return 'bad';
    return 'idle';
  };
  return '<div class="vp-pulse" role="list" aria-label="账号池健康谱">' +
    '<div class="vp-bars">' + shown.map((a, i) => {
      const tip = displayEmail(a) + ' · ' + healthMeta(a.healthState).label + ' · 评分 ' + (a.effectiveScore ?? 0);
      return '<button type="button" class="vp-bar ' + clsFor(a) + (a.isActive ? ' active' : '') + '" style="--d:' + Math.round(i * step) + 'ms" data-open-account="' + esc(a.accountId) + '" title="' + esc(tip) + '" aria-label="' + esc(tip) + '"></button>';
    }).join('') + '</div>' +
    (list.length > 64 ? '<span class="mono faint" style="font-size:11px;font-weight:650">+' + (list.length - 64) + '</span>' : '') +
  '</div>';
}

function niceCeil(v) {
  if (!Number.isFinite(v) || v <= 0) return 1;
  const e = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e;
}

/* 3. ThroughputChart 堆叠柱状图（成功翡翠绿 / 失败砖红，带峰值直标 + 滑动玻璃悬停提示） */
function mountThroughput(host, rows, {
  height = 208,
  format = v => fmt.token(v),
  legend = null,
  tooltip = null,
  readout = null,
  readoutEl = null,
  tone = 'ok',
  emptyText = '当前时间窗口内暂无流量数据。'
} = {}) {
  if (!host) return;
  const list = Array.isArray(rows) ? rows : [];
  const totals = list.map(r => (Number(r.value) || 0) + (Number(r.errorValue) || 0));
  const peak = Math.max(0, ...totals);
  if (!list.length || peak <= 0) {
    host.innerHTML = '<div class="cx-empty sm">' + esc(emptyText) + '</div>';
    if (readoutEl) readoutEl.innerHTML = '';
    return;
  }
  const top = niceCeil(peak);
  const peakIdx = totals.indexOf(peak);
  const sig = list.length + ':' + (list[0]?.label || '') + ':' + tone;
  const animate = host.dataset.sig !== sig;
  host.dataset.sig = sig;
  const delay = list.length > 1 ? Math.min(18, 280 / (list.length - 1)) : 0;
  const xStep = Math.max(1, Math.ceil(list.length / 7));

  const yTicks = [1, 0.5, 0].map(r => '<span class="tp-ytick" style="top:' + ((1 - r) * 100) + '%">' + esc(format(top * r)) + '</span>').join('');
  const gridlines = [0, 50, 100].map(p => '<span class="tp-gridline" style="top:' + p + '%"></span>').join('');

  const colsHtml = list.map((r, i) => {
    const okV = Number(r.value) || 0;
    const errV = Number(r.errorValue) || 0;
    const sum = okV + errV;
    const hPct = sum > 0 ? Math.max(2, (sum / top) * 100) : 0;
    const errPct = sum > 0 && errV > 0 ? Math.max(2, (errV / top) * 100) : 0;
    const okPct = sum > 0 && okV > 0 ? Math.max(2, hPct - errPct) : 0;
    let segs = '';
    if (sum <= 0) {
      segs = '<i class="tp-idle"></i>';
    } else {
      if (errPct > 0) segs += '<i class="tp-seg bad' + (okPct > 0 ? ' gap' : '') + '" style="height:' + errPct.toFixed(2) + '%"></i>';
      if (okPct > 0) segs += '<i class="tp-seg ' + (r.error ? 'bad' : tone) + (errPct > 0 ? ' sq' : '') + '" style="height:' + okPct.toFixed(2) + '%"></i>';
    }
    const peakTag = i === peakIdx ? '<span class="tp-peak" style="bottom:' + Math.min(100, hPct).toFixed(1) + '%">' + esc(format(sum)) + '</span>' : '';
    return '<button type="button" class="tp-col" data-i="' + i + '" style="--d:' + Math.round(i * delay) + 'ms" aria-label="' + esc((r.label || '') + ' ' + format(sum)) + '">' +
      peakTag + '<span class="tp-stack">' + segs + '</span></button>';
  }).join('');

  const xTicks = list.map((r, i) => '<span>' + (i === 0 || i === list.length - 1 || i % xStep === 0 ? esc(r.label || '') : '') + '</span>').join('');

  host.innerHTML = '<div class="tp-chart' + (animate ? ' animate' : '') + '">' +
    (legend ? '<div class="tp-legend">' + legend + '</div>' : '') +
    '<div class="tp-plot">' +
      '<div class="tp-yaxis" style="height:' + height + 'px">' + yTicks + '</div>' +
      '<div class="tp-canvas" style="height:' + height + 'px">' +
        '<div class="tp-gridlines">' + gridlines + '</div>' +
        '<div class="tp-cols">' + colsHtml + '</div>' +
        '<div class="tp-tooltip" hidden></div>' +
      '</div>' +
    '</div>' +
    '<div class="tp-xaxis">' + xTicks + '</div>' +
  '</div>';

  const tipEl = $('.tp-tooltip', host);
  const colsEl = $('.tp-cols', host);
  const showReadout = i => {
    if (!readoutEl) return;
    const r = list[i];
    if (!r) return;
    readoutEl.innerHTML = readout ? readout(r) : '<strong>' + esc(r.label || '') + '</strong> · ' + esc(format((Number(r.value) || 0) + (Number(r.errorValue) || 0)));
  };
  showReadout(peakIdx);

  const onEnter = e => {
    const col = e.target.closest('.tp-col');
    if (!col) return;
    const i = Number(col.dataset.i);
    for (const x of $$('.tp-col.hot', colsEl)) x.classList.remove('hot');
    col.classList.add('hot');
    showReadout(i);
    if (tipEl) {
      const r = list[i];
      tipEl.innerHTML = tooltip ? tooltip(r) : '<b>' + esc(r.label || '') + '</b><span>' + esc(format((Number(r.value) || 0) + (Number(r.errorValue) || 0))) + '</span>';
      const pct = ((i + 0.5) / Math.max(1, list.length)) * 100;
      tipEl.style.left = pct.toFixed(1) + '%';
      tipEl.style.transform = pct > 72 ? 'translateX(-100%)' : pct < 28 ? 'translateX(0)' : 'translateX(-50%)';
      tipEl.hidden = false;
    }
  };
  colsEl.onmouseover = onEnter;
  colsEl.onfocusin = onEnter;
  colsEl.onclick = onEnter;
  colsEl.onmouseleave = () => {
    for (const x of $$('.tp-col.hot', colsEl)) x.classList.remove('hot');
    if (tipEl) tipEl.hidden = true;
    showReadout(peakIdx);
  };
}

/* 兼容 mountBars 签名（内部复用 ThroughputChart 渲染） */
function mountBars(host, rows, opts = {}) {
  return mountThroughput(host, rows, {
    height: opts.height || 196,
    format: opts.format || (v => fmt.token(v)),
    readout: opts.readout || null,
    readoutEl: opts.readoutEl || null,
    tooltip: opts.readout ? (r => '<div>' + opts.readout(r) + '</div>') : null,
    tone: 'primary',
    emptyText: opts.emptyText || '当前范围内暂无数据。'
  });
}

/* 4. 堆叠占比条 */
function stackBarHtml(parts) {
  const total = parts.reduce((s, p) => s + (Number(p.value) || 0), 0);
  if (total <= 0) return '<div class="cx-stack-bar"></div>';
  return '<div class="cx-stack-bar">' + parts.filter(p => Number(p.value) > 0).map(p =>
    '<i style="width:' + ((Number(p.value) || 0) / total * 100).toFixed(2) + '%;background:' + esc(p.color) + '" title="' + esc(p.label || '') + '"></i>'
  ).join('') + '</div>';
}
const SERIES_COLORS = ['var(--primary-color)', 'var(--viz-success)', 'var(--amber-color)', '#6366f1', 'var(--viz-failure)', 'var(--text-quaternary)'];

/* 5. QuotaTimeline 配额恢复时间线 */
function timelineHtml(lanes, { spanHours = 24 } = {}) {
  const now = Date.now();
  const span = spanHours * 3600000;
  const ticks = spanHours <= 24 ? 6 : 7;
  const tickHtml = Array.from({ length: ticks + 1 }, (_, i) => {
    const r = i / ticks;
    const d = new Date(now + r * span);
    const label = i === 0 ? '现在' : spanHours <= 24 ? pad2(d.getHours()) + ':' + pad2(d.getMinutes()) : (d.getMonth() + 1) + '/' + d.getDate();
    return '<span class="cx-tl-tick" style="left:' + (r * 100).toFixed(2) + '%">' + esc(label) + '</span>';
  }).join('');
  const rows = (lanes || []).map(lane => {
    const pins = (lane.pins || []).filter(p => p.atMs >= now - 60000 && p.atMs <= now + span)
      .map(p => ({ ...p, r: clamp((p.atMs - now) / span, 0.035, 0.965) })).sort((a, b) => a.r - b.r);
    let tall = false;
    const html = pins.map((p, i) => {
      const near = (pins[i - 1] && p.r - pins[i - 1].r < 0.075) || (pins[i + 1] && pins[i + 1].r - p.r < 0.075);
      if (near) tall = true;
      return '<button type="button" class="cx-tl-pin ' + esc(p.tone || '') + (near ? (i % 2 ? ' down' : ' up') : '') + '" style="left:' + (p.r * 100).toFixed(2) + '%" data-open-account="' + esc(lane.accountId) + '" title="' + esc(p.title || '') + '">' + esc(p.text) + '</button>';
    }).join('');
    return '<div class="cx-tl-row' + (tall ? ' tall' : '') + '"' + (lane.muted ? ' style="opacity:.52"' : '') + '>' +
      '<button type="button" class="cx-tl-label" data-open-account="' + esc(lane.accountId) + '"><i class="cx-dot ' + esc(lane.dotTone || '') + '"></i><span>' + esc(lane.label) + '</span></button>' +
      '<div class="cx-tl-track"><i class="cx-tl-now"></i>' + (html || '<span class="cx-tl-none">此时间窗口内无重置</span>') + '</div></div>';
  }).join('');
  return '<div class="cx-tl"><div class="cx-tl-axis"><div class="cx-tl-label head">账号</div><div class="cx-tl-ticks">' + tickHtml + '</div></div>' +
    (rows || '<div class="cx-empty sm">暂无账号配额时间线</div>') + '</div>';
}

/* 6. 行级 Unified Diff */
function diffHtml(lines) {
  const list = Array.isArray(lines) ? lines : [];
  if (!list.length) return '<div class="cx-empty sm">无文本差异。</div>';
  return '<div class="cx-diff"><table><tbody>' + list.map(l => {
    const sign = l.type === 'add' ? '+' : l.type === 'del' ? '-' : '';
    return '<tr class="' + (l.type === 'add' ? 'add' : l.type === 'del' ? 'del' : '') + '"><td class="ln">' + (l.oldLine ?? '') + '</td><td class="ln">' + (l.newLine ?? '') + '</td><td class="sg">' + sign + '</td><td>' + esc(l.text) + '</td></tr>';
  }).join('') + '</tbody></table></div>';
}
