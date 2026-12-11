/* 用量页：Token 统计、每日趋势、模型分布、账号归属与最近请求。 */

const PERIODS = [['today', '今日'], ['week', '近 7 天'], ['month', '本月'], ['all', '全部']];
const SOURCES = [['', '全部来源'], ['cli', 'CLI'], ['desktop', '桌面端']];
const TELEMETRY_WINDOWS = [[60, '1 小时'], [180, '3 小时'], [720, '12 小时'], [1440, '24 小时'], [10080, '7 天']];
const usageView = { period: 'week', account: '', source: '', telemetry: 180 };

function usageKey() {
  return `usage:${usageView.period}:${usageView.account}:${usageView.source}`;
}
function loadUsage(force = false) {
  const { period, account, source } = usageView;
  loadResource(usageKey(), () => api.get('/api/usage', { period, account, source, refresh: force ? 1 : undefined }), { ttl: 60000, force }).catch(() => {});
  loadResource(`attribution:${period}`, () => api.get('/api/insights/attribution', { period }), { ttl: 60000, force }).catch(() => {});
  const win = usageView.period === 'today' ? 1440 : usageView.telemetry;
  loadResource(`telemetry:${win}`, () => api.get('/api/telemetry/live', { window: win }), { ttl: 30000, force }).catch(() => {});
}

function resourceState(key, renderData, { skeleton = 2 } = {}) {
  const entry = peekResource(key);
  if (entry?.data !== undefined && entry?.data !== null) return renderData(entry.data);
  if (entry?.error) {
    return html`<div class="error-box"><span class="error-text">${entry.error.message}</span><button type="button" class="btn sm" data-action="usage-reload">重试</button></div>`;
  }
  return html`<div>${Array.from({ length: skeleton }, (_, i) => html`<span class="skeleton${i % 2 ? ' w-60' : ''}"></span>`)}</div>`;
}

function renderUsageStats(data) {
  const t = data.totals || {};
  const tile = (label, value, sub = '') => html`<div class="card stat"><span class="stat-label">${label}</span><span class="stat-value">${value}</span>${sub ? html`<span class="stat-sub">${sub}</span>` : ''}</div>`;
  const cacheBase = (Number(t.inputTokens) || 0) + (Number(t.cacheTokens) || 0);
  return html`<div class="stats">
    ${tile('总 Token', fmtTokens(t.totalTokens), `${fmtInt(t.totalTokens)}`)}
    ${tile('输入', fmtTokens(t.inputTokens))}
    ${tile('缓存读取', fmtTokens(t.cacheTokens), cacheBase ? `命中 ${fmtPct((Number(t.cacheTokens) || 0) / cacheBase)}%` : '')}
    ${tile('输出', fmtTokens(t.outputTokens))}
    ${tile('请求步数', fmtInt(t.steps), t.activeDays ? `${t.activeDays} 个活跃日` : '')}
    ${tile('参考费用', data.referenceCostUSD === null || data.referenceCostUSD === undefined ? '—' : fmtUSD(data.referenceCostUSD), data.referenceCostNote ? '按官方单价估算' : '')}
  </div>`;
}

function groupDaily(daily) {
  const rows = Array.isArray(daily) ? daily : [];
  if (rows.length <= 92) {
    return rows.map(row => ({
      label: row.date,
      shortLabel: String(row.date || '').slice(5),
      value: Number(row.totalTokens) || 0,
      row,
      tip: `${row.date}\n总 Token ${fmtTokens(row.totalTokens)}\n输入 ${fmtTokens(row.inputTokens)} · 缓存 ${fmtTokens(row.cacheTokens)} · 输出 ${fmtTokens(row.outputTokens)}\n${fmtInt(row.steps)} 步`
    }));
  }
  const months = new Map();
  for (const row of rows) {
    const key = String(row.date || '').slice(0, 7);
    const m = months.get(key) || { date: key, totalTokens: 0, inputTokens: 0, cacheTokens: 0, outputTokens: 0, steps: 0 };
    m.totalTokens += Number(row.totalTokens) || 0;
    m.inputTokens += Number(row.inputTokens) || 0;
    m.cacheTokens += Number(row.cacheTokens) || 0;
    m.outputTokens += Number(row.outputTokens) || 0;
    m.steps += Number(row.steps) || 0;
    months.set(key, m);
  }
  return [...months.values()].map(m => ({
    label: m.date,
    shortLabel: m.date.slice(2),
    value: m.totalTokens,
    row: m,
    tip: `${m.date}\n总 Token ${fmtTokens(m.totalTokens)}\n${fmtInt(m.steps)} 步`
  }));
}

function renderTrend(data) {
  const width = measureWidth('#usage-trend', 560) - 32;
  if (usageView.period === 'today') {
    const tele = peekResource('telemetry:1440')?.data;
    if (!tele) return html`<span class="skeleton tall"></span>`;
    const rows = (tele.buckets || []).map(b => ({
      label: b.label,
      value: b.totalTokens,
      tip: `${b.label} 起的一小时\n${fmtTokens(b.totalTokens)} Token · ${b.requests} 次请求`
    }));
    return html`${columnChart({ rows, width, ariaLabel: '近 24 小时每小时 Token 用量' })}
      <div class="chart-tools">${tableToggle('trend')}</div>
      ${dataTable('trend', [
        { label: '时间', value: r => r.label },
        { label: 'Token', num: true, value: r => fmtInt(r.value) }
      ], rows)}`;
  }
  const rows = groupDaily(data.daily);
  return html`${columnChart({ rows, width, ariaLabel: '每日 Token 用量' })}
    <div class="chart-tools">${tableToggle('trend')}</div>
    ${dataTable('trend', [
      { label: '日期', value: r => r.label },
      { label: '总 Token', num: true, value: r => fmtInt(r.row.totalTokens) },
      { label: '输入', num: true, value: r => fmtTokens(r.row.inputTokens) },
      { label: '缓存', num: true, value: r => fmtTokens(r.row.cacheTokens) },
      { label: '输出', num: true, value: r => fmtTokens(r.row.outputTokens) },
      { label: '步数', num: true, value: r => fmtInt(r.row.steps) }
    ], rows.slice().reverse())}`;
}

function renderModels(data) {
  const models = data.topModels || [];
  const rows = models.map(m => ({
    label: m.label,
    value: m.totalTokens,
    other: /未归属|unattributed/i.test(m.label || ''),
    tip: `${m.label}\n总 ${fmtTokens(m.totalTokens)} · 输入 ${fmtTokens(m.inputTokens)} · 缓存 ${fmtTokens(m.cacheTokens)} · 输出 ${fmtTokens(m.outputTokens)}\n${fmtInt(m.steps)} 步`
  }));
  const breakdown = data.sourceBreakdown;
  return html`${rankList(rows, { empty: '这个时间段没有模型用量。' })}
    ${breakdown ? html`<p class="muted small" style="margin-top:12px">来源：CLI ${fmtTokens(breakdown.cli)} · 桌面端 ${fmtTokens(breakdown.desktop)}${breakdown.legacyUnallocated ? ` · 未区分来源 ${fmtTokens(breakdown.legacyUnallocated)}` : ''}</p>` : ''}`;
}

function renderAttribution(data) {
  const rows = (data.accounts || []).map(acc => ({
    label: acc.email || acc.accountId,
    value: acc.totalTokens,
    valueText: `${fmtTokens(acc.totalTokens)}${acc.costUSD ? ` · ${fmtUSD(acc.costUSD)}` : ''}`,
    tip: `${acc.email}\n${fmtTokens(acc.totalTokens)} Token · ${fmtInt(acc.requests)} 次请求${acc.lastCallAt ? `\n最近 ${fmtClock(acc.lastCallAt)}` : ''}`
  }));
  if (data.unattributed?.totalTokens) {
    rows.push({ label: '无法归属', value: data.unattributed.totalTokens, other: true, tip: '这些请求发生在开始记录账号使用区间之前，或发生在桌面端。' });
  }
  return html`${rankList(rows, { empty: '这个时间段没有 CLI 请求。' })}
    <p class="muted small" style="margin-top:12px">按请求发生时 agy 登录的账号归属${data.ledgerSinceMs ? `，记录从 ${fmtClock(data.ledgerSinceMs)} 开始` : ''}。</p>`;
}

function renderTelemetry(data) {
  const width = measureWidth('#usage-telemetry', 560) - 32;
  const s = data.summary || {};
  const rows = (data.buckets || []).map(b => ({
    label: b.label,
    value: b.requests,
    tip: `${b.label}\n${b.requests} 次请求${b.error ? `（${b.error} 次出错）` : ''}\n${fmtTokens(b.totalTokens)} Token${b.avgTps ? `\n平均 ${b.avgTps} tok/s` : ''}`
  }));
  return html`<div class="row wrap" style="gap:18px;margin-bottom:10px">
      <span><span class="muted small">请求</span> <strong class="num">${fmtInt(s.requests)}</strong></span>
      <span><span class="muted small">成功率</span> <strong class="num">${Number(s.requests) > 0 && s.successRatePct !== null && s.successRatePct !== undefined ? `${s.successRatePct}%` : '—'}</strong></span>
      <span><span class="muted small">平均速度</span> <strong class="num">${s.avgTps ? `${s.avgTps} tok/s` : '—'}</strong></span>
      <span><span class="muted small">首字延迟</span> <strong class="num">${s.avgTtftSec ? `${s.avgTtftSec} 秒` : '—'}</strong></span>
    </div>
    ${columnChart({ rows, width, height: 170, format: v => fmtInt(v), ariaLabel: '每个时间段的请求次数' })}
    <div class="chart-tools">${tableToggle('telemetry')}</div>
    ${dataTable('telemetry', [
      { label: '时间', value: r => r.label },
      { label: '请求', num: true, value: r => fmtInt(r.value) }
    ], rows)}`;
}

defineActions({
  'usage-period': (el) => { usageView.period = el.dataset.value; loadUsage(); renderCurrentPage(); },
  'usage-source': (el) => { usageView.source = el.dataset.value; loadUsage(); renderCurrentPage(); },
  'usage-telemetry': (el) => { usageView.telemetry = Number(el.dataset.value); loadUsage(); renderCurrentPage(); },
  'usage-reload': () => { loadUsage(true); renderCurrentPage(); },
  'usage-refresh': () => runTask('usage:refresh', async () => {
    const { period, account, source } = usageView;
    await loadResource(usageKey(), () => api.get('/api/usage', { period, account, source, refresh: 1 }), { force: true });
    loadUsage(true);
  })
});
defineInputs({
  'usage-account': (el) => { usageView.account = el.value; loadUsage(); renderCurrentPage(); }
});

definePage('usage', {
  title: '用量',
  mount(view) {
    patch(view, html`<div class="page">
      <div class="page-head">
        <div><h1>用量</h1><p>agy 与桌面端的 Token 用量，数据来自本机记录。</p></div>
        <div class="page-actions" id="usage-filters"></div>
      </div>
      <div id="usage-stats"></div>
      <div class="split">
        <section class="card" aria-labelledby="usage-trend-title"><div class="card-head"><h2 id="usage-trend-title">用量趋势</h2></div><div class="card-body" id="usage-trend"></div></section>
        <section class="card" aria-labelledby="usage-models-title"><div class="card-head"><h2 id="usage-models-title">模型分布</h2></div><div class="card-body" id="usage-models"></div></section>
      </div>
      <div class="split">
        <section class="card" aria-labelledby="usage-tele-title"><div class="card-head"><h2 id="usage-tele-title">最近请求</h2><div id="usage-tele-seg"></div></div><div class="card-body" id="usage-telemetry"></div></section>
        <section class="card" aria-labelledby="usage-attr-title"><div class="card-head"><h2 id="usage-attr-title">按账号归属</h2></div><div class="card-body" id="usage-attribution"></div></section>
      </div>
    </div>`);
    loadUsage();
    this.render();
  },
  render() {
    const accounts = currentOverview()?.accounts || [];
    patch($('#usage-filters'), html`
      <div class="seg" role="group" aria-label="时间范围">${PERIODS.map(([key, label]) => html`<button type="button" data-action="usage-period" data-value="${key}" aria-pressed="${ariaBool(usageView.period === key)}">${label}</button>`)}</div>
      <select class="select sm" style="width:auto;max-width:220px" data-change="usage-account" aria-label="账号">
        <option value="">全部账号</option>
        ${accounts.map(acc => html`<option value="${acc.accountId}"${attrIf('selected', usageView.account === acc.accountId)}>${acc.email}</option>`)}
      </select>
      <div class="seg" role="group" aria-label="来源">${SOURCES.map(([key, label]) => html`<button type="button" data-action="usage-source" data-value="${key}" aria-pressed="${ariaBool(usageView.source === key)}">${label}</button>`)}</div>
      <button type="button" class="icon-btn" data-action="usage-refresh" title="重新扫描本机记录" aria-label="重新扫描本机记录"${busyAttrs('usage:refresh')}>${icon('refresh')}</button>`);
    patch($('#usage-stats'), resourceState(usageKey(), renderUsageStats));
    patch($('#usage-trend'), resourceState(usageKey(), renderTrend, { skeleton: 3 }));
    patch($('#usage-models'), resourceState(usageKey(), renderModels, { skeleton: 4 }));
    patch($('#usage-attribution'), resourceState(`attribution:${usageView.period}`, renderAttribution, { skeleton: 3 }));
    const teleWindow = usageView.period === 'today' ? 1440 : usageView.telemetry;
    patch($('#usage-tele-seg'), usageView.period === 'today' ? html`<span class="muted small">近 24 小时</span>` : html`<div class="seg sm" role="group" aria-label="时间窗口">${TELEMETRY_WINDOWS.map(([value, label]) => html`<button type="button" data-action="usage-telemetry" data-value="${value}" aria-pressed="${ariaBool(usageView.telemetry === value)}">${label}</button>`)}</div>`);
    patch($('#usage-telemetry'), resourceState(`telemetry:${teleWindow}`, renderTelemetry, { skeleton: 3 }));
  },
  tick() {
    // Cached entries expire after 30–60 s; this only reloads stale ones.
    loadUsage();
  },
  onServerEvent(name) {
    if (name === 'sessions-changed' || name === 'accounts-changed') {
      invalidateResources(`telemetry:${usageView.period === 'today' ? 1440 : usageView.telemetry}`);
      loadUsage();
    }
  }
});
