/* 总览：当前账号的额度看板、正在运行的 agy、最近会话，以及今天到全部时间的用量和一年的活跃度。 */

function loadHomeOverview(force = false) {
  return loadResource('usage:overview', () => api.get('/api/usage/overview'), { ttl: 60000, force }).catch(() => {});
}
function loadHomeSessions(force = false) {
  return loadResource('home-sessions', () => api.get('/api/sessions', { limit: 6 }), { ttl: 20000, force }).catch(() => {});
}

function greeting() {
  const h = new Date().getHours();
  const part = h < 5 ? '夜深了' : h < 11 ? '早上好' : h < 13 ? '中午好' : h < 18 ? '下午好' : '晚上好';
  const d = new Date();
  return `${part}，今天是 ${d.getMonth() + 1} 月 ${d.getDate()} 日 ${WEEKDAYS[d.getDay()]}。`;
}

function renderHomeQuota() {
  const { overview, sw, procs } = accountsState();
  const active = overview.accounts.find(acc => acc.isActive) || null;
  if (!active) {
    return html`<section class="card">
      <div class="card-head"><h2>额度</h2></div>
      ${emptyState('agy 还没有登录', '在终端运行 agy login 登录，或者先添加账号再切换过去。', html`<button type="button" class="btn primary" data-action="account-add">${icon('plus')}添加账号</button>`)}
    </section>`;
  }
  const others = overview.accounts.filter(acc => !acc.isActive && acc.saved);
  const pool = sw.pool || 'gemini';
  const ready = others.filter(acc => (acc.pools?.[pool]?.frac ?? 0) * 100 > autoThresholdPct());
  return html`<section class="card quota-card">
    <div class="card-head">
      <div class="current-who">
        <div class="eyebrow">当前账号</div>
        <h2 class="current-email">${active.email}</h2>
      </div>
      <span class="muted small" data-tip="${active.quotaUpdatedAtMs ? fmtDateTime(active.quotaUpdatedAtMs) : ''}">${active.quotaUpdatedAtMs ? `额度更新于${fmtRelative(active.quotaUpdatedAtMs)}` : '还没有读取额度'}</span>
      <button type="button" class="btn sm" data-action="account-refresh" data-id="${active.accountId}"${busyAttrs(`refresh:${active.accountId}`)}>${icon('refresh')}刷新</button>
    </div>
    ${quotaBoard(active, { watched: pool })}
    <div class="stack-sm">${renderBanners(sw, procs)}</div>
    <div class="card-foot muted small">
      <span>${others.length ? `另外 ${others.length} 个已保存账号，${ready.length} 个 ${POOL_LABELS[pool]} 额度高于 ${autoThresholdPct()}%` : '只有这一个账号'}</span>
      <span class="sep"></span>
      <span>${sw.auto?.enabled ? '自动切换已开启' : '自动切换未开启'}</span>
      <a href="#/accounts">全部账号</a>
    </div>
  </section>`;
}

/** One row per process: a process can be out of quota and nearly full at the same time. */
function alertsByProcess(alerts) {
  const byPid = new Map();
  for (const alert of alerts) {
    const key = alert.pid || alert.sessionId || alert.title;
    const item = byPid.get(key);
    if (item) {
      if (!item.states.includes(alert.state)) item.states.push(alert.state);
    } else {
      byPid.set(key, { ...alert, states: [alert.state] });
    }
  }
  return [...byPid.values()];
}

function renderHomeWork() {
  const procs = store.state?.processes || {};
  const alerts = procs.alerts || [];
  const order = ['working', 'waiting', 'stalled', 'quota', 'error', 'idle'];
  const chips = order.filter(state => procs[state]).map(state => html`<span class="work-chip">${stateBadge(state)}<b>${procs[state]}</b></span>`);
  return html`<section class="card">
    <div class="card-head"><h2 class="grow">正在运行</h2><a class="small" href="#/processes">进程页</a></div>
    ${procs.total
      ? html`<div class="work-chips">${chips}</div>
        ${alerts.length
          ? html`<ul class="work-list">${alertsByProcess(alerts).slice(0, 4).map(item => html`<li>
              ${item.states.map(state => stateBadge(state))}
              ${item.sessionId ? html`<button type="button" class="link-btn grow" data-action="session-open" data-id="${item.sessionId}">${item.title}</button>` : html`<span class="grow ellipsis">${item.title}</span>`}
              <span class="muted small nowrap">PID ${item.pid}</span>
            </li>`)}</ul>`
          : html`<p class="muted small">${fmtInt(procs.total)} 个 agy 进程，没有需要处理的。</p>`}`
      : html`<p class="muted">现在没有 agy 在运行。</p>
        <div><button type="button" class="btn sm" data-action="launch-open">${icon('plus')}新建任务</button></div>`}
  </section>`;
}

function renderHomeSessions() {
  const entry = peekResource('home-sessions');
  const items = entry?.data?.items || [];
  return html`<section class="card">
    <div class="card-head"><h2 class="grow">最近会话</h2><a class="small" href="#/sessions">全部会话</a></div>
    ${entry?.data
      ? (items.length
        ? html`<ul class="recent-list">${items.slice(0, 5).map(item => html`<li>
            <button type="button" class="link-btn grow" data-action="session-open" data-id="${item.sessionId}" title="${sessionName(item)}">${sessionName(item)}</button>
            ${item.process ? stateBadge(item.process.state) : ''}
            <span class="muted small nowrap">${item.lastActiveMs ? fmtRelative(item.lastActiveMs) : ''}</span>
          </li>`)}</ul>`
        : html`<p class="muted">还没有 agy 会话。</p>`)
      : (entry?.error ? errorBox(entry.error) : skeleton(3))}
  </section>`;
}

const PERIOD_NAMES = { today: '今天', '7d': '近 7 天', month: '本月', year: '今年', all: '全部' };
const HOME_TREND_METRICS = [['tokens', 'Token'], ['cost', '费用'], ['requests', '请求数']];
const HOME_TREND_FIELDS = { tokens: 'totalTokens', cost: 'costUsd', requests: 'requests' };
const homeView = { metric: 'tokens' };

function renderPeriods(data) {
  const fee = Number(data.planMonthlyUsd) || 0;
  return html`<div class="period-row">${data.periods.map((p) => {
    const ratio = p.range === 'month' && fee > 0 && p.costUsd > 0 ? p.costUsd / fee : null;
    const months = (p.range === 'year' || p.range === 'all') && fee > 0 && p.costUsd > 0 ? p.costUsd / fee : null;
    return html`<div class="card period">
      <span class="stat-label">${PERIOD_NAMES[p.range] || p.range}</span>
      <span class="stat-value">${fmtTokens(p.totalTokens)}</span>
      <span class="period-cost" data-tip="按公开 API 价格估算的费用，套餐用户不按此计费">${fmtUsd(p.costUsd)}<span class="muted"> API 参考价</span></span>
      ${p.range === 'today'
        ? html`<span class="stat-sub">${fmtInt(p.requests)} 次请求</span>`
        : (p.activeDays
          ? html`<span class="stat-sub">${p.range === 'all' && p.from ? `自 ${p.from} 起 · ` : ''}${p.activeDays} 天有使用</span>
            <span class="stat-sub" data-tip="有使用的日子平均">日均 ${fmtTokens(p.avgTokensPerActiveDay)} · ${fmtUsd(p.avgCostPerActiveDay)}</span>`
          : html`<span class="stat-sub">没有使用</span>`)}
      ${ratio !== null ? html`<span class="stat-sub" data-tip="套餐月费 $${fee}">相当于套餐月费的 <b>${ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1)}</b> 倍</span>` : ''}
      ${months !== null ? html`<span class="stat-sub" data-tip="套餐月费 $${fee}">够付 <b>${months >= 10 ? Math.round(months) : months.toFixed(1)}</b> 个月的套餐费</span>` : ''}
    </div>`;
  })}</div>`;
}

function renderLifetime(data) {
  const s = data.stats;
  const items = [
    { label: '累计 Token', value: fmtTokens(s.totalTokens), sub: `${fmtInt(s.requests)} 次请求 · ${fmtInt(s.sessions)} 个会话` },
    { label: '缓存节省', value: fmtUsd(s.savedUsd), sub: `缓存命中 ${fmtPct(s.cacheHitRate)}%` },
    { label: '用量最多的一天', value: s.peakDay ? fmtTokens(s.peakDay.totalTokens) : '—', sub: s.peakDay ? dayLabel(s.peakDay.date) : '还没有数据' },
    { label: '最长的一轮任务', value: s.longestTurn ? fmtSpan(s.longestTurn.ms) : '—', sub: s.longestTurn ? (s.longestTurn.title || fmtClock(s.longestTurn.atMs)) : '还没有数据', id: s.longestTurn?.sessionId },
    { label: '连续使用', value: `${s.currentStreak} 天`, sub: `最长连续 ${s.longestStreak} 天 · 共 ${s.activeDays} 天` },
    { label: '最常用的模型', value: s.favoriteModel ? s.favoriteModel.label : '—', sub: s.favoriteModel ? `占 ${fmtPct(s.favoriteModel.share)}% 的 Token` : '还没有数据', small: true }
  ];
  return html`<div class="life-strip">${items.map(item => html`<div class="life-item">
    <span class="stat-label">${item.label}</span>
    ${item.id
      ? html`<button type="button" class="life-value link-btn" data-action="session-open" data-id="${item.id}" data-tip="打开这个会话">${item.value}</button>`
      : html`<span class="life-value${item.small ? ' small-value' : ''}" title="${item.value}">${item.value}</span>`}
    <span class="stat-sub ellipsis" title="${item.sub}">${item.sub}</span>
  </div>`)}</div>`;
}

function homeTrendTip(r) {
  const lines = [dayLabel(r.date), `总 ${fmtTokens(r.totalTokens)} Token · ${fmtInt(r.requests)} 次请求`];
  if (r.totalTokens > 0) {
    lines.push(`新输入 ${fmtTokens(r.inputTokens)} · 缓存 ${fmtTokens(r.cacheTokens)} · 输出 ${fmtTokens(r.outputTokens)}`);
    lines.push(`参考费用 ${fmtUsd(r.costUsd)} · 缓存节省 ${fmtUsd(r.savedUsd)}`);
  }
  if (r.tpsMedian !== null && r.tpsMedian !== undefined) lines.push(`中位速度 ${r.tpsMedian} tok/s · 首字 ${fmtSec(r.ttftMedianSec)}`);
  return lines.join('\n');
}

function renderHomeTrend(data, cardInner) {
  const days = Array.isArray(data.recent30) ? data.recent30 : [];
  const metric = homeView.metric;
  const field = HOME_TREND_FIELDS[metric] || 'totalTokens';
  const format = metric === 'cost' ? v => fmtUsd(v) : metric === 'requests' ? v => fmtInt(v) : fmtTokens;
  const totals30 = days.reduce((acc, r) => {
    acc.inputTokens += Number(r.inputTokens) || 0;
    acc.cacheTokens += Number(r.cacheTokens) || 0;
    acc.outputTokens += Number(r.outputTokens) || 0;
    acc.requests += Number(r.requests) || 0;
    return acc;
  }, { inputTokens: 0, cacheTokens: 0, outputTokens: 0, requests: 0 });
  const average = days.length > 1 ? days.reduce((sum, r) => sum + (Number(r[field]) || 0), 0) / days.length : null;
  const stackedLayout = cardInner <= 720;
  const chartWidth = stackedLayout ? cardInner : Math.max(280, cardInner - 220);
  const chartRows = days.map(r => ({
    label: dayLabel(r.date),
    shortLabel: r.date.slice(5),
    tip: homeTrendTip(r),
    values: metric === 'tokens' ? r : { [field]: r[field] }
  }));
  const name = metric === 'cost' ? '参考费用' : metric === 'requests' ? '请求数' : 'Token';
  const emptyText = metric === 'cost' && totals30.requests > 0 ? '近 30 天的模型都没有参考价。' : '近 30 天还没有用量记录。';
  const chart = metric === 'tokens'
    ? lineChart({ rows: chartRows, series: TOKEN_PARTS, stacked: true, width: chartWidth, height: 210, average, averageLabel: '日均', ariaLabel: '近 30 天每天的 Token 用量，按新输入、缓存读取和输出分层', emptyText })
    : lineChart({ rows: chartRows, series: [{ key: field, label: name, cls: metric === 'cost' ? 'm-cost' : 'm-req' }], width: chartWidth, height: 210, format, average, averageLabel: '日均', ariaLabel: `近 30 天每天的${name}`, emptyText });

  const sp = data.speed7d || {};
  const has7dRequests = (data.periods?.find(p => p.range === '7d')?.requests || 0) > 0 || (sp.timedRequests || 0) > 0;
  const speedTip = sp.tpsMedian !== null && sp.tpsMedian !== undefined
    ? ['近 7 天输出速度中位数', sp.tpsAvg !== null && sp.tpsAvg !== undefined ? `均值 ${sp.tpsAvg} tok/s` : '', sp.tpsBest !== null && sp.tpsBest !== undefined ? `最快 ${sp.tpsBest} tok/s` : ''].filter(Boolean).join('\n')
    : '近 7 天没有生成速度记录';
  const ttftTip = sp.ttftMedianSec !== null && sp.ttftMedianSec !== undefined
    ? ['近 7 天首字等待中位数', sp.ttftAvgSec !== null && sp.ttftAvgSec !== undefined ? `均值 ${fmtSec(sp.ttftAvgSec)}` : '', sp.ttftBestSec !== null && sp.ttftBestSec !== undefined ? `最快 ${fmtSec(sp.ttftBestSec)}` : ''].filter(Boolean).join('\n')
    : '近 7 天没有首字等待记录';

  return html`<section class="card home-trend-card" id="home-trend">
    <div class="card-head">
      <h2 class="grow">近 30 天</h2>
      <div class="segmented" role="group" aria-label="近 30 天指标">${HOME_TREND_METRICS.map(([key, label]) => html`<button type="button" data-action="home-trend-metric" data-metric="${key}" aria-pressed="${ariaBool(metric === key)}">${label}</button>`)}</div>
      <a class="small nowrap" href="#/usage/trend/30d">查看趋势</a>
    </div>
    <div class="home-trend">
      <div class="home-trend-main">
        ${metric === 'tokens' ? legend(TOKEN_PARTS, totals30) : ''}
        ${chart}
      </div>
      <div class="home-trend-side">
        <span class="eyebrow">近 7 天响应</span>
        <div class="home-trend-metrics">
          <div class="home-trend-stat" data-tip="${speedTip}">
            <span class="stat-label">中位速度</span>
            <span class="home-trend-val">${sp.tpsMedian !== null && sp.tpsMedian !== undefined ? html`${sp.tpsMedian}<span class="unit"> tok/s</span>` : '—'}</span>
          </div>
          <div class="home-trend-stat" data-tip="${ttftTip}">
            <span class="stat-label">中位首字</span>
            <span class="home-trend-val">${fmtSec(sp.ttftMedianSec)}</span>
          </div>
        </div>
        <span class="stat-sub" data-tip="首字和速度来自 transcript 或 agy 的会话库；没有记录的请求不计入">${has7dRequests ? `${fmtPct(sp.timedShare || 0)}% 的请求有记录` : '近 7 天还没有请求'}</span>
      </div>
    </div>
  </section>`;
}

function renderHomeUsage() {
  const entry = peekResource('usage:overview');
  const data = entry?.data;
  if (!data) return entry?.error ? errorBox(entry.error, 'home-reload') : html`<section class="card">${skeleton(4)}</section>`;
  const yearTokens = data.heatmap.days.reduce((sum, d) => sum + d[0], 0);
  const width = measureWidth('#home-usage', 900) - 34;
  return html`
    ${renderPeriods(data)}
    ${renderHomeTrend(data, width)}
    <section class="card">${renderLifetime(data)}</section>
    <section class="card">
      <div class="card-head"><h2 class="grow">Token 活跃度</h2><span class="muted small">近一年 ${fmtTokens(yearTokens)} Token</span></div>
      ${heatmap({ start: data.heatmap.start, days: data.heatmap.days, width })}
    </section>
    ${data.trackingSinceMs ? '' : html`<p class="muted small">按账号分的用量从管理台第一次看到登录时开始记录。</p>`}`;
}

definePage('home', {
  title: '总览',
  mount(view) {
    patch(view, html`<div class="page">
      <header class="page-head">
        <div class="grow"><h1>总览</h1><p class="muted">${greeting()}</p></div>
        <div class="page-actions">
          <button type="button" class="icon-btn" data-action="home-reload" title="重新读取" aria-label="重新读取">${icon('refresh')}</button>
          <button type="button" class="btn primary" data-action="launch-open">${icon('plus')}新建任务</button>
        </div>
      </header>
      <div id="home-quota"></div>
      <div class="grid-2">
        <div id="home-work" class="stack"></div>
        <div id="home-sessions" class="stack"></div>
      </div>
      <div class="section-head"><h2>用量</h2><a class="small" href="#/usage">详细统计</a></div>
      <div id="home-usage" class="stack"></div>
    </div>`);
    loadHomeOverview();
    loadHomeSessions();
    this.render();
  },
  render() {
    patch($('#home-quota'), renderHomeQuota());
    patch($('#home-work'), renderHomeWork());
    patch($('#home-sessions'), renderHomeSessions());
    patch($('#home-usage'), renderHomeUsage());
  },
  onServerEvent(name, payload) {
    if (name !== 'changed') return;
    const topics = payload.topics || [];
    if (topics.includes('usage')) loadHomeOverview(true);
    if (topics.includes('processes') || topics.includes('usage')) loadHomeSessions(true);
  }
});

defineActions({
  'home-reload': () => runTask('home-reload', () => Promise.all([loadHomeOverview(true), loadHomeSessions(true), refreshState()])),
  'home-trend-metric': (el) => {
    const metric = el.dataset.metric;
    if (metric && HOME_TREND_FIELDS[metric]) {
      homeView.metric = metric;
      renderCurrentPage();
    }
  }
});
