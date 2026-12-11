/* 用量页：agy 会话的 Token 统计、每日趋势、模型和账号分布。 */

const USAGE_PERIODS = [['today', '今天'], ['week', '近 7 天'], ['month', '本月'], ['all', '全部']];
const usageView = { period: 'week' };

function loadUsage(force = false) {
  const period = usageView.period;
  return loadResource(`usage:${period}`, () => api.get('/api/usage', { period }), { ttl: 60000, force }).catch(() => {});
}

function statTile(label, value, sub = '') {
  return html`<div class="card stat"><span class="stat-label">${label}</span><span class="stat-value">${value}</span>${sub ? html`<span class="stat-sub">${sub}</span>` : ''}</div>`;
}

function groupDaily(daily) {
  const rows = Array.isArray(daily) ? daily : [];
  const tip = r => `${r.date}\n总 ${fmtTokens(r.totalTokens)} · 输入 ${fmtTokens(r.inputTokens)} · 缓存 ${fmtTokens(r.cacheTokens)} · 输出 ${fmtTokens(r.outputTokens)}\n${fmtInt(r.steps)} 步`;
  if (rows.length <= 92) return rows.map(row => ({ label: row.date, shortLabel: String(row.date || '').slice(5), value: Number(row.totalTokens) || 0, row, tip: tip(row) }));
  const months = new Map();
  for (const row of rows) {
    const key = String(row.date || '').slice(0, 7);
    const m = months.get(key) || { date: key, totalTokens: 0, inputTokens: 0, cacheTokens: 0, outputTokens: 0, steps: 0 };
    for (const field of ['totalTokens', 'inputTokens', 'cacheTokens', 'outputTokens', 'steps']) m[field] += Number(row[field]) || 0;
    months.set(key, m);
  }
  return [...months.values()].map(m => ({ label: m.date, shortLabel: m.date.slice(2), value: m.totalTokens, row: m, tip: tip(m) }));
}

function renderUsage(data) {
  const t = data.totals || {};
  const cacheBase = (Number(t.inputTokens) || 0) + (Number(t.cacheTokens) || 0);
  const trendRows = groupDaily(data.daily);
  const width = measureWidth('#usage-body', 680) - 34;
  const models = (data.models || []).map(m => ({ label: m.label, value: m.totalTokens, tip: `${m.label}\n${fmtTokens(m.totalTokens)} Token · ${fmtInt(m.steps)} 步` }));
  const accounts = (data.accounts || []).map(a => ({ label: a.email || a.accountId || '未知账号', value: a.totalTokens }));
  return html`
    <div class="stats">
      ${statTile('总 Token', fmtTokens(t.totalTokens), fmtInt(t.totalTokens))}
      ${statTile('输入', fmtTokens(t.inputTokens))}
      ${statTile('缓存读取', fmtTokens(t.cacheTokens), cacheBase ? `占输入 ${fmtPct((Number(t.cacheTokens) || 0) / cacheBase)}%` : '')}
      ${statTile('输出', fmtTokens(t.outputTokens))}
      ${statTile('步数', fmtInt(t.steps), t.activeDays ? `${t.activeDays} 天有使用` : '')}
    </div>
    ${usageView.period === 'today' ? '' : html`<section class="card" id="usage-trend">
      <div class="card-head"><h2 class="grow">每日用量</h2>${tableToggle('usage-trend')}</div>
      ${columnChart({ rows: trendRows, width, ariaLabel: '每日 Token 用量' })}
      ${dataTable('usage-trend', [
        { label: '日期', value: r => r.label },
        { label: '总 Token', num: true, value: r => fmtInt(r.row.totalTokens) },
        { label: '输入', num: true, value: r => fmtTokens(r.row.inputTokens) },
        { label: '缓存', num: true, value: r => fmtTokens(r.row.cacheTokens) },
        { label: '输出', num: true, value: r => fmtTokens(r.row.outputTokens) },
        { label: '步数', num: true, value: r => fmtInt(r.row.steps) }
      ], trendRows.slice().reverse())}
    </section>`}
    <div class="grid-2">
      <section class="card"><div class="card-head"><h2>按模型</h2></div>${rankList(models, { empty: '这段时间没有模型用量。' })}</section>
      <section class="card"><div class="card-head"><h2>按账号</h2></div>${rankList(accounts, { empty: '这段时间没有账号用量。' })}
        ${data.unattributedTokens ? html`<p class="muted small">另有 ${fmtTokens(data.unattributedTokens)} Token 无法确定属于哪个账号。</p>` : ''}</section>
    </div>
    <p class="muted small">只统计 agy 命令行会话。${data.updatedAt ? `数据更新于 ${fmtClock(data.updatedAt)}。` : ''}</p>`;
}

definePage('usage', {
  title: '用量',
  mount(view) {
    patch(view, html`<div class="page">
      <header class="page-head">
        <div class="grow"><h1>用量</h1><p class="muted">agy 会话消耗的 Token，按天、模型和账号统计。</p></div>
        <div class="page-actions">
          <div class="segmented" role="group" aria-label="时间范围" id="usage-periods"></div>
          <button type="button" class="icon-btn" data-action="usage-reload" title="重新读取" aria-label="重新读取">${icon('refresh')}</button>
        </div>
      </header>
      <div id="usage-body" class="stack"></div>
    </div>`);
    loadUsage();
    this.render();
  },
  render() {
    patch($('#usage-periods'), USAGE_PERIODS.map(([key, label]) => html`<button type="button" data-action="usage-period" data-period="${key}" aria-pressed="${ariaBool(usageView.period === key)}">${label}</button>`));
    const entry = peekResource(`usage:${usageView.period}`);
    if (entry?.data) patch($('#usage-body'), renderUsage(entry.data));
    else patch($('#usage-body'), entry?.error ? errorBox(entry.error, 'usage-reload') : skeleton(4));
  }
});

defineActions({
  'usage-period': (el) => {
    usageView.period = el.dataset.period;
    loadUsage();
    renderCurrentPage();
  },
  'usage-reload': () => runTask('usage-reload', () => loadUsage(true))
});
