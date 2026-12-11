/* 用量页：agy 会话的 Token、API 参考费用与缓存节省。趋势、月度、按模型、按账号和每次请求五个视图，
 * 可以按时间范围（月度视图按月份）和账号筛选。费用按公开 API 价格估算，只作参考。 */

const USAGE_RANGE_OPTIONS = [['today', '今天'], ['7d', '近 7 天'], ['30d', '近 30 天'], ['month', '本月'], ['year', '今年'], ['all', '全部']];
const USAGE_TABS = [['trend', '趋势'], ['month', '月度'], ['models', '按模型'], ['accounts', '按账号'], ['requests', '请求明细']];
const TREND_METRICS = [['tokens', 'Token'], ['cost', '费用'], ['requests', '请求数']];
const MONTH_VIEW_METRICS = [['totalTokens', 'Token'], ['costUsd', '费用'], ['requests', '请求数']];
const usageView = { range: '7d', account: '', tab: 'trend', metric: 'tokens', month: '', monthMetric: 'totalTokens', model: '', req: null, reqError: null, reqLoading: false, reqSeq: 0 };

function usageKey() {
  return `usage:${usageView.range}:${usageView.account}`;
}
function loadUsage(force = false) {
  const { range, account } = usageView;
  return loadResource(`usage:${range}:${account}`, () => api.get('/api/usage', { range, account }), { ttl: 60000, force }).catch(() => {});
}
function monthKey() {
  return `usage:month:${usageView.month || 'current'}:${usageView.account}`;
}
function loadMonth(force = false) {
  const { month, account } = usageView;
  return loadResource(monthKey(), () => api.get('/api/usage/month', { month, account }), { ttl: 60000, force }).catch(() => {});
}
function shiftMonth(key, delta) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}
const monthTitle = key => `${key.slice(0, 4)} 年 ${Number(key.slice(5))} 月`;
const planTimes = ratio => (ratio >= 10 ? String(Math.round(ratio)) : ratio.toFixed(1));

/** reset: the first page for the current filters; more: the next page. */
async function loadRequests(mode = 'reset') {
  const seq = ++usageView.reqSeq;
  const before = mode === 'more' ? usageView.req?.nextBefore : null;
  usageView.reqLoading = true;
  renderCurrentPage();
  try {
    const out = await api.get('/api/usage/requests', { range: usageView.range, account: usageView.account, model: usageView.model, before, limit: 60 });
    if (seq !== usageView.reqSeq) return;
    usageView.req = mode === 'more' && usageView.req ? { ...out, requests: [...usageView.req.requests, ...out.requests] } : out;
    usageView.reqError = null;
  } catch (err) {
    if (seq === usageView.reqSeq) usageView.reqError = err;
  } finally {
    if (seq === usageView.reqSeq) {
      usageView.reqLoading = false;
      renderCurrentPage();
    }
  }
}

/** New input, cache and output; each pair stays on one line. */
function tokenParts(t) {
  return html`<span class="nowrap">新输入 ${fmtTokens(t.inputTokens)}</span> · <span class="nowrap">缓存 ${fmtTokens(t.cacheTokens)}</span> · <span class="nowrap">输出 ${fmtTokens(t.outputTokens)}</span>`;
}
/** A space on each side of a Latin word inside Chinese text: 每天的 Token 连成波形, 每天的费用连成波形. */
const spaced = name => (/^[A-Za-z0-9]/.test(name) ? ` ${name} ` : name);

function usageTile(label, value, sub = '', tip = '') {
  return html`<div class="card stat"${tip ? raw(` data-tip="${escapeHtml(tip)}"`) : ''}><span class="stat-label">${label}</span><span class="stat-value">${value}</span>${sub ? html`<span class="stat-sub">${sub}</span>` : ''}</div>`;
}

function renderUsageTiles(data) {
  const t = data.totals;
  const perDay = t.activeDays ? t.costUsd / t.activeDays : 0;
  const share = t.costUsd + t.savedUsd > 0 ? t.savedUsd / (t.costUsd + t.savedUsd) : 0;
  const fee = Number(data.planMonthlyUsd) || 0;
  let costSub = t.activeDays > 1 ? `有使用的日子平均 ${fmtUsd(perDay)}` : (t.unpricedRequests ? `${fmtInt(t.unpricedRequests)} 次请求的模型没有参考价` : '按公开 API 价格估算');
  if (fee > 0 && t.costUsd > 0 && (data.range === 'month' || data.range === '30d')) costSub = html`相当于月费 $${fee} 的 <b>${planTimes(t.costUsd / fee)}</b> 倍`;
  return html`<div class="stats">
    ${usageTile('Token', fmtTokens(t.totalTokens), tokenParts(t), `共 ${fmtInt(t.totalTokens)} Token\n思考 ${fmtTokens(t.thinkingTokens)}（agy 单独报告的部分）`)}
    ${usageTile('API 参考费用', fmtUsd(t.costUsd), costSub, '输入、缓存读取、输出分别按模型的公开价格计算；订阅套餐不按此计费')}
    ${usageTile('缓存命中率', `${fmtPct(t.cacheHitRate)}%`, `缓存读取 ${fmtTokens(t.cacheTokens)} Token`, '缓存读取 ÷（新输入 + 缓存读取）')}
    ${usageTile('缓存节省', fmtUsd(t.savedUsd), share > 0 ? `不用缓存要多花 ${fmtPct(share / (1 - share))}%` : '这段时间没有缓存读取', '缓存读取按输入价计费时要多付的钱')}
    ${usageTile('请求', fmtInt(t.requests), `${fmtInt(t.sessions)} 个会话 · ${t.activeDays} 天有使用`)}
  </div>`;
}

// ----- 趋势 -----

function bucketKey(date, unit) {
  if (unit === 'day') return date;
  if (unit === 'month') return date.slice(0, 7);
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Daily rows grouped into days, weeks or months so a column stays readable. */
function trendBuckets(data) {
  if (data.range === 'today' && Array.isArray(data.hourly)) {
    return { unit: 'hour', rows: data.hourly.map(row => ({ ...row, label: `${pad2(row.hour)}:00`, shortLabel: `${row.hour}时` })) };
  }
  const daily = data.daily || [];
  const unit = daily.length <= 62 ? 'day' : daily.length <= 400 ? 'week' : 'month';
  const map = new Map();
  for (const row of daily) {
    const key = bucketKey(row.date, unit);
    const b = map.get(key) || { key, requests: 0, inputTokens: 0, cacheTokens: 0, outputTokens: 0, totalTokens: 0, costUsd: 0, savedUsd: 0 };
    for (const f of ['requests', 'inputTokens', 'cacheTokens', 'outputTokens', 'totalTokens', 'costUsd', 'savedUsd']) b[f] += Number(row[f]) || 0;
    map.set(key, b);
  }
  const rows = [...map.values()].map((b) => {
    if (unit === 'day') return { ...b, label: dayLabel(b.key), shortLabel: b.key.slice(5) };
    if (unit === 'month') return { ...b, label: `${b.key.slice(0, 4)} 年 ${Number(b.key.slice(5))} 月`, shortLabel: b.key.slice(2).replace('-', '/') };
    return { ...b, label: `${b.key} 起的一周`, shortLabel: b.key.slice(5) };
  });
  return { unit, rows };
}

const UNIT_NAMES = { hour: '每小时', day: '每天', week: '每周', month: '每月' };

function renderTrend(data) {
  const { unit, rows } = trendBuckets(data);
  const width = measureWidth('#usage-body', 900) - 34;
  const metric = usageView.metric;
  const average = rows.length > 1 ? rows.reduce((sum, r) => sum + (metric === 'cost' ? r.costUsd : metric === 'requests' ? r.requests : r.totalTokens), 0) / rows.length : null;
  const tipFor = r => [r.label,
    `总 ${fmtTokens(r.totalTokens)} Token · ${fmtInt(r.requests)} 次请求`,
    `新输入 ${fmtTokens(r.inputTokens)} · 缓存 ${fmtTokens(r.cacheTokens)} · 输出 ${fmtTokens(r.outputTokens)}`,
    `参考费用 ${fmtUsd(r.costUsd)} · 缓存节省 ${fmtUsd(r.savedUsd)}`].join('\n');
  let chart;
  if (metric === 'tokens') {
    chart = stackedColumns({ rows: rows.map(r => ({ ...r, values: r, tip: tipFor(r) })), series: TOKEN_PARTS, width, average, averageLabel: '平均', ariaLabel: `${UNIT_NAMES[unit]}的 Token 用量` });
  } else if (metric === 'cost') {
    chart = stackedColumns({ rows: rows.map(r => ({ ...r, values: { costUsd: r.costUsd }, tip: tipFor(r) })), series: [{ key: 'costUsd', label: '参考费用', cls: 's-input' }], width, average, averageLabel: '平均', format: v => fmtUsd(v), ariaLabel: `${UNIT_NAMES[unit]}的 API 参考费用` });
  } else {
    chart = stackedColumns({ rows: rows.map(r => ({ ...r, values: { requests: r.requests }, tip: tipFor(r) })), series: [{ key: 'requests', label: '请求', cls: 's-input' }], width, average, averageLabel: '平均', format: v => fmtInt(v), ariaLabel: `${UNIT_NAMES[unit]}的请求数` });
  }
  return html`<section class="card" id="usage-trend">
    <div class="card-head">
      <h2 class="grow">${UNIT_NAMES[unit]}${metric === 'cost' ? '的参考费用' : metric === 'requests' ? '的请求数' : '的 Token'}</h2>
      <div class="segmented" role="group" aria-label="指标">${TREND_METRICS.map(([key, label]) => html`<button type="button" data-action="usage-metric" data-metric="${key}" aria-pressed="${ariaBool(metric === key)}">${label}</button>`)}</div>
      ${tableToggle('usage-trend')}
    </div>
    ${metric === 'tokens' ? legend(TOKEN_PARTS, data.totals) : ''}
    ${chart}
    ${dataTable('usage-trend', [
      { label: unit === 'hour' ? '时间' : '日期', value: r => r.label },
      { label: '新输入', num: true, value: r => fmtTokens(r.inputTokens) },
      { label: '缓存读取', num: true, value: r => fmtTokens(r.cacheTokens) },
      { label: '输出', num: true, value: r => fmtTokens(r.outputTokens) },
      { label: '请求', num: true, value: r => fmtInt(r.requests) },
      { label: '参考费用', num: true, value: r => fmtUsd(r.costUsd) },
      { label: '缓存节省', num: true, value: r => fmtUsd(r.savedUsd) }
    ], rows.slice().reverse())}
  </section>`;
}

/** When the work happens: hour of day across the range, and the seven weekdays once the range covers two weeks. */
function renderRhythm(data) {
  if (data.range === 'today' || !Array.isArray(data.hourly)) return '';
  const metric = usageView.metric;
  const field = metric === 'cost' ? 'costUsd' : metric === 'requests' ? 'requests' : 'totalTokens';
  const format = metric === 'cost' ? v => fmtUsd(v) : metric === 'requests' ? v => fmtInt(v) : fmtTokens;
  const name = metric === 'cost' ? '参考费用' : metric === 'requests' ? '请求' : 'Token';
  const total = data.hourly.reduce((sum, r) => sum + (Number(r[field]) || 0), 0);
  if (!(total > 0)) return '';
  const tipFor = (label, r) => `${label}\n${fmtTokens(r.totalTokens)} Token · ${fmtInt(r.requests)} 次请求 · ${fmtUsd(r.costUsd)}`;
  const bar = (rows, width, ariaLabel) => stackedColumns({
    rows, series: [{ key: field, label: name, cls: 's-input' }], width, height: 180, format, ariaLabel
  });
  const busiest = data.hourly.reduce((best, r) => ((Number(r[field]) || 0) > (Number(best[field]) || 0) ? r : best), data.hourly[0]);
  const days = data.daily || [];
  const showWeek = days.length >= 14;
  const width = measureWidth('#usage-body', 900);
  const half = showWeek ? Math.max(280, (width - 16) / 2 - 34) : width - 34;
  const hourRows = data.hourly.map(r => ({ ...r, label: `${r.hour}:00–${r.hour + 1}:00`, shortLabel: String(r.hour), values: r, tip: tipFor(`${r.hour}:00–${r.hour + 1}:00`, r) }));
  let weekCard = '';
  if (showWeek) {
    const week = ['一', '二', '三', '四', '五', '六', '日'].map((label, i) => ({ key: i, label: `周${label}`, shortLabel: label, requests: 0, totalTokens: 0, costUsd: 0, count: 0 }));
    for (const d of days) {
      const slot = week[(new Date(`${d.date}T00:00:00`).getDay() + 6) % 7];
      slot.requests += Number(d.requests) || 0;
      slot.totalTokens += Number(d.totalTokens) || 0;
      slot.costUsd += Number(d.costUsd) || 0;
      slot.count += 1;
    }
    const weekRows = week.map(w => ({ ...w, values: w, tip: `${w.label}（共 ${w.count} 天）\n${fmtTokens(w.totalTokens)} Token · ${fmtInt(w.requests)} 次请求 · ${fmtUsd(w.costUsd)}` }));
    const top = week.reduce((best, w) => (w[field] > best[field] ? w : best), week[0]);
    weekCard = html`<section class="card">
      <div class="card-head"><h2 class="grow">一周七天</h2><span class="muted small">${top[field] > 0 ? `${top.label}用得最多` : ''}</span></div>
      ${bar(weekRows, half, `按星期合计的${name}`)}
    </section>`;
  }
  return html`<div class="${showWeek ? 'grid-2' : ''}">
    <section class="card">
      <div class="card-head"><h2 class="grow">一天中的时段</h2><span class="muted small">${busiest[field] > 0 ? `最忙 ${busiest.hour}:00–${busiest.hour + 1}:00` : ''}</span></div>
      ${bar(hourRows, half, `按小时合计的${name}`)}
    </section>
    ${weekCard}
  </div>`;
}

// ----- 月度 -----

function renderMonthTiles(m) {
  const t = m.totals;
  const fee = Number(m.planMonthlyUsd) || 0;
  const elapsed = m.days.filter(d => !d.future).length;
  const current = m.month === m.currentMonth && elapsed < m.days.length;
  const perDay = elapsed ? t.costUsd / elapsed : 0;
  const projected = perDay * m.days.length;
  return html`<div class="stats">
    ${usageTile('Token', fmtTokens(t.totalTokens), tokenParts(t))}
    ${usageTile('API 参考费用', fmtUsd(t.costUsd), fee > 0 && t.costUsd > 0 ? html`相当于月费 $${fee} 的 <b>${planTimes(t.costUsd / fee)}</b> 倍` : `日均 ${fmtUsd(perDay)}`, '按公开 API 价格估算；订阅套餐不按此计费')}
    ${current && t.costUsd > 0 ? usageTile('月底预计', fmtUsd(projected), fee > 0 ? html`按前 ${elapsed} 天推算，约月费的 <b>${planTimes(projected / fee)}</b> 倍` : `按前 ${elapsed} 天的日均推算`) : ''}
    ${usageTile('缓存节省', fmtUsd(t.savedUsd), `缓存命中 ${fmtPct(t.cacheHitRate)}%`, '缓存读取按输入价计费时要多付的钱')}
    ${usageTile('有使用的日子', `${t.activeDays} / ${elapsed} 天`, `${fmtInt(t.requests)} 次请求 · ${fmtInt(t.sessions)} 个会话`)}
  </div>`;
}

function renderMonthView(m) {
  const metric = usageView.monthMetric;
  const full = measureWidth('#usage-body', 900) - 34;
  const half = measureWidth('#usage-ridge', full > 900 ? full / 2 - 30 : full) - 34;
  const dialSize = Math.min(340, Math.max(240, measureWidth('#usage-dial', 320) - 40));
  const metricName = MONTH_VIEW_METRICS.find(([key]) => key === metric)?.[1] || 'Token';
  const rows = m.days.filter(d => !d.future).slice().reverse();
  return html`<section class="card" id="usage-month">
      <div class="card-head">
        <h2 class="grow">每日脉冲</h2>
        <div class="segmented" role="group" aria-label="指标">${MONTH_VIEW_METRICS.map(([key, label]) => html`<button type="button" data-action="usage-month-metric" data-metric="${key}" aria-pressed="${ariaBool(metric === key)}">${label}</button>`)}</div>
        ${tableToggle('usage-month')}
      </div>
      <p class="muted small">每天的${spaced(metricName)}连成波形；浅色底是周末，圆点是最多的三天，虚线是日均。</p>
      ${pulseWave({ days: m.days, metric, width: full })}
      ${dataTable('usage-month', [
        { label: '日期', value: d => dayLabel(d.date) },
        { label: 'Token', num: true, value: d => fmtTokens(d.totalTokens) },
        { label: '请求', num: true, value: d => fmtInt(d.requests) },
        { label: '参考费用', num: true, value: d => fmtUsd(d.costUsd) },
        { label: '缓存节省', num: true, value: d => fmtUsd(d.savedUsd) }
      ], rows)}
    </section>
    <div class="grid-2 month-grid">
      <section class="card" id="usage-ridge">
        <div class="card-head"><h2 class="grow">周际山脊</h2><span class="muted small">每周一行，同一刻度</span></div>
        ${weekRidges({ days: m.days, metric, width: half })}
      </section>
      <section class="card" id="usage-dial">
        <div class="card-head"><h2 class="grow">月相刻盘</h2><span class="muted small">1 日在正上方，顺时针</span></div>
        ${monthDial({ days: m.days, metric, size: dialSize, centerLabel: `${Number(m.month.slice(5))} 月${spaced(metricName).trimEnd()}` })}
      </section>
    </div>`;
}

function monthNav() {
  const data = peekResource(monthKey())?.data;
  const key = data?.month || usageView.month || '';
  const prev = data && key > data.firstMonth;
  const next = data && key < data.currentMonth;
  return html`<div class="month-nav" role="group" aria-label="月份">
    <button type="button" class="icon-btn" data-action="usage-month-shift" data-delta="-1" aria-label="上个月"${attrIf('disabled', !prev)}>${icon('chevronLeft')}</button>
    <span class="month-label">${key ? monthTitle(key) : '本月'}</span>
    <button type="button" class="icon-btn" data-action="usage-month-shift" data-delta="1" aria-label="下个月"${attrIf('disabled', !next)}>${icon('chevronRight')}</button>
    ${data && key !== data.currentMonth ? html`<button type="button" class="btn xs ghost" data-action="usage-month-current">回到本月</button>` : ''}
  </div>`;
}

// ----- 按模型 -----

function priceText(m) {
  if (!m.price) return '没有参考价';
  return `每百万 Token：输入 $${m.price.input} · 输出 $${m.price.output} · 缓存 $${m.price.cacheRead}${m.price.tiered ? '（长提示另有价格）' : ''}`;
}

function renderModels(data) {
  const models = data.models || [];
  if (!models.length) return html`<section class="card">${emptyState('这段时间没有模型用量')}</section>`;
  const total = data.totals;
  const maxTokens = Math.max(...models.map(m => m.totalTokens));
  return html`<section class="card">
    <div class="card-head"><h2 class="grow">按模型</h2><span class="muted small">${models.length} 个模型 · 悬停查看参考单价</span></div>
    <div class="table-wrap"><table class="table model-table">
      <thead><tr>
        <th>模型</th><th class="num">请求</th><th class="share-col">Token</th><th class="num">新输入</th><th class="num">缓存读取</th><th class="num">输出</th>
        <th class="num" title="缓存读取 ÷（新输入 + 缓存读取）">命中率</th><th class="num" title="从发出请求到收到第一个字的平均时间">首字</th><th class="num" title="输出 Token ÷ 生成耗时">速度</th>
        <th class="num">参考费用</th><th class="num">缓存节省</th>
      </tr></thead>
      <tbody>${models.map(m => html`<tr>
        <td><span class="model-name" data-tip="${priceText(m)}">${m.label}</span>${m.priced ? '' : html`<span class="tag first" data-tip="没有这个模型的公开价格，不计入参考费用">无参考价</span>`}</td>
        <td class="num">${fmtInt(m.requests)}</td>
        <td class="share-col"><span class="share-bar" data-tip="${fmtInt(m.totalTokens)} Token，占 ${fmtPct(m.totalTokens / Math.max(1, total.totalTokens))}%"><span style="width:${Math.max(1, (m.totalTokens / maxTokens) * 100).toFixed(1)}%"></span></span><span class="share-value">${fmtTokens(m.totalTokens)}</span></td>
        <td class="num">${fmtTokens(m.inputTokens)}</td>
        <td class="num">${fmtTokens(m.cacheTokens)}</td>
        <td class="num">${fmtTokens(m.outputTokens)}</td>
        <td class="num">${fmtPct(m.cacheHitRate)}%</td>
        <td class="num">${fmtSec(m.avgTtftSec)}</td>
        <td class="num">${m.tokPerSec !== null ? `${m.tokPerSec} tok/s` : '—'}</td>
        <td class="num">${m.priced ? fmtUsd(m.costUsd) : '—'}</td>
        <td class="num">${m.priced ? fmtUsd(m.savedUsd) : '—'}</td>
      </tr>`)}</tbody>
      <tfoot><tr>
        <td>合计</td><td class="num">${fmtInt(total.requests)}</td><td class="share-col"><span class="share-value">${fmtTokens(total.totalTokens)}</span></td>
        <td class="num">${fmtTokens(total.inputTokens)}</td><td class="num">${fmtTokens(total.cacheTokens)}</td><td class="num">${fmtTokens(total.outputTokens)}</td>
        <td class="num">${fmtPct(total.cacheHitRate)}%</td><td class="num"></td><td class="num"></td>
        <td class="num">${fmtUsd(total.costUsd)}</td><td class="num">${fmtUsd(total.savedUsd)}</td>
      </tr></tfoot>
    </table></div>
  </section>
  ${renderSpeed(models)}`;
}

/** Output speed and time to first token per model, fastest first. */
function renderSpeed(models) {
  const speed = models.filter(m => m.tokPerSec > 0).sort((a, b) => b.tokPerSec - a.tokPerSec);
  const wait = models.filter(m => m.avgTtftSec > 0).sort((a, b) => a.avgTtftSec - b.avgTtftSec);
  if (!speed.length && !wait.length) return '';
  return html`<div class="grid-2">
    <section class="card">
      <div class="card-head"><h2 class="grow">生成速度</h2><span class="muted small">输出 Token ÷ 生成耗时，条越长越快</span></div>
      ${rankList(speed.map(m => ({ label: m.label, value: m.tokPerSec, valueText: `${m.tokPerSec} tok/s`, tip: `${m.label}\n${fmtInt(m.requests)} 次请求的平均速度` })), { empty: '没有记录生成耗时。' })}
    </section>
    <section class="card">
      <div class="card-head"><h2 class="grow">首字等待</h2><span class="muted small">发出请求到收到第一个字，条越短越快</span></div>
      ${rankList(wait.map(m => ({ label: m.label, value: m.avgTtftSec, valueText: fmtSec(m.avgTtftSec), tip: `${m.label}\n${fmtInt(m.requests)} 次请求的平均等待` })), { empty: '没有记录首字时间。' })}
    </section>
  </div>`;
}

// ----- 按账号 -----

function renderAccounts(data) {
  const rows = data.accounts || [];
  if (!rows.length) return html`<section class="card">${emptyState('这段时间没有用量')}</section>`;
  const max = Math.max(...rows.map(r => r.totalTokens));
  const since = data.trackingSinceMs;
  return html`<section class="card">
    <div class="card-head"><h2 class="grow">按账号</h2><span class="muted small">点一行只看这个账号</span></div>
    <div class="table-wrap"><table class="table">
      <thead><tr><th>账号</th><th class="num">请求</th><th class="share-col">Token</th><th class="num">参考费用</th><th class="num">缓存节省</th><th class="num">最后使用</th></tr></thead>
      <tbody>${rows.map(r => html`<tr class="clickable${usageView.account === r.accountId ? ' selected' : ''}" data-action="usage-account" data-id="${r.accountId}">
        <td>${r.unattributed ? html`<span class="muted" data-tip="${since ? `${fmtDateTime(since)} 之前的请求：那时管理台还没有记录 agy 的登录` : '管理台还没有记录过 agy 的登录'}">未归属${icon('info')}</span>` : (r.email || html`<span class="muted">已删除的账号</span>`)}</td>
        <td class="num">${fmtInt(r.requests)}</td>
        <td class="share-col"><span class="share-bar"><span style="width:${Math.max(1, (r.totalTokens / max) * 100).toFixed(1)}%"></span></span><span class="share-value">${fmtTokens(r.totalTokens)}</span></td>
        <td class="num">${fmtUsd(r.costUsd)}</td>
        <td class="num">${fmtUsd(r.savedUsd)}</td>
        <td class="num">${r.lastAtMs ? fmtRelative(r.lastAtMs) : '—'}</td>
      </tr>`)}</tbody>
    </table></div>
    <p class="muted small">请求按发出时 agy 登录的账号统计。管理台通过切换操作和登录文件的变化记录登录，没有运行时的变化按下次看到的时间推算。</p>
  </section>`;
}

// ----- 请求明细 -----

function renderRequests(data) {
  const out = usageView.req;
  const models = data.models || [];
  return html`<section class="card">
    <div class="card-head">
      <h2 class="grow">请求明细</h2>
      <select class="mini-select" data-change="usage-model" aria-label="按模型筛选">
        <option value="">全部模型</option>
        ${models.map(m => html`<option value="${m.label}"${attrIf('selected', usageView.model === m.label)}>${m.label}</option>`)}
      </select>
    </div>
    ${out
      ? (out.requests.length
        ? html`<div class="table-wrap scroll"><table class="table req-table">
            <thead><tr><th>时间</th><th>会话</th><th>模型</th><th class="num">新输入</th><th class="num">缓存</th><th class="num">输出</th><th class="num">费用</th><th class="num" title="缓存读取按输入价计费时要多付的钱">缓存节省</th><th class="num">首字</th><th class="num">速度</th><th>账号</th></tr></thead>
            <tbody>${out.requests.map(r => html`<tr>
              <td class="nowrap" title="${fmtDateTime(r.atMs)}">${fmtClock(r.atMs)}</td>
              <td class="req-session"><button type="button" class="link-btn" data-action="session-open" data-id="${r.sessionId}" title="${r.title || r.sessionId}">${r.title || r.sessionId.slice(0, 8)}</button>${r.streaming ? html`<span class="badge" data-tone="good">生成中</span>` : ''}${r.error ? html`<span class="badge" data-tone="critical" data-tip="${r.error}">出错</span>` : ''}</td>
              <td class="nowrap">${r.model}</td>
              <td class="num">${fmtTokens(r.inputTokens)}</td>
              <td class="num">${fmtTokens(r.cacheTokens)}</td>
              <td class="num">${fmtTokens(r.outputTokens)}</td>
              <td class="num">${r.priced ? fmtUsd(r.costUsd, { precise: true }) : '—'}</td>
              <td class="num">${r.priced && r.savedUsd > 0 ? fmtUsd(r.savedUsd, { precise: true }) : '—'}</td>
              <td class="num">${fmtSec(r.ttftSec)}</td>
              <td class="num">${r.tokPerSec !== null ? r.tokPerSec : '—'}</td>
              <td class="ellipsis req-account" title="${r.email || ''}">${r.email || html`<span class="muted">未归属</span>`}</td>
            </tr>`)}</tbody>
          </table></div>
          ${out.more ? html`<div class="load-more"><button type="button" class="btn" data-action="usage-req-more"${attrIf('disabled', usageView.reqLoading)}>${usageView.reqLoading ? '读取中…' : '加载更多'}</button></div>` : html`<p class="muted small">共 ${fmtInt(out.requests.length)} 次请求。</p>`}`
        : emptyState('没有符合条件的请求'))
      : (usageView.reqError ? errorBox(usageView.reqError, 'usage-req-reload') : skeleton(5))}
  </section>`;
}

function usageTabs() {
  const tab = usageView.tab;
  return html`<div class="tabs" role="tablist" aria-label="用量视图">${USAGE_TABS.map(([key, label]) => html`<button type="button" role="tab" data-action="usage-tab" data-tab="${key}" aria-selected="${ariaBool(tab === key)}">${label}</button>`)}</div>`;
}

const USAGE_FOOTNOTE = '只统计 agy 命令行会话。费用按各模型的公开 API 价格估算，思考 Token 不单独计价，订阅套餐不按此收费。';

function renderUsageBody(data) {
  const tab = usageView.tab;
  return html`
    ${renderUsageTiles(data)}
    ${usageTabs()}
    ${tab === 'trend' ? html`${renderTrend(data)}${renderRhythm(data)}` : tab === 'models' ? renderModels(data) : tab === 'accounts' ? renderAccounts(data) : renderRequests(data)}
    <p class="muted small">${USAGE_FOOTNOTE}${data.scannedAt ? `数据读取于 ${fmtClock(data.scannedAt)}。` : ''}</p>`;
}

function renderMonthBody(m) {
  return html`
    ${renderMonthTiles(m)}
    ${usageTabs()}
    ${renderMonthView(m)}
    <p class="muted small">${USAGE_FOOTNOTE}${m.scannedAt ? `数据读取于 ${fmtClock(m.scannedAt)}。` : ''}</p>`;
}

function accountOptions(data) {
  const seen = new Map();
  for (const acc of store.state?.overview?.accounts || []) seen.set(acc.accountId, acc.email);
  for (const row of data?.accounts || []) if (!row.unattributed && row.email) seen.set(row.accountId, row.email);
  const list = [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  return html`<option value="">全部账号</option>${list.map(([id, email]) => html`<option value="${id}"${attrIf('selected', usageView.account === id)}>${email}</option>`)}<option value="unattributed"${attrIf('selected', usageView.account === 'unattributed')}>未归属</option>`;
}

definePage('usage', {
  title: '用量',
  mount(view) {
    patch(view, html`<div class="page">
      <header class="page-head">
        <div class="grow"><h1>用量</h1><p class="muted">Token、API 参考费用和缓存节省，按时间、模型、账号和每次请求查看。</p></div>
        <div class="page-actions">
          <select class="mini-select" id="usage-account" data-change="usage-account-select" aria-label="账号"></select>
          <div id="usage-period"></div>
          <button type="button" class="icon-btn" data-action="usage-reload" title="重新读取" aria-label="重新读取">${icon('refresh')}</button>
        </div>
      </header>
      <div id="usage-body" class="stack"></div>
    </div>`);
    loadUsage();
    if (usageView.tab === 'month') loadMonth();
    if (usageView.tab === 'requests') loadRequests();
    this.render();
  },
  render() {
    const entry = peekResource(usageKey());
    patch($('#usage-period'), usageView.tab === 'month'
      ? monthNav()
      : html`<div class="segmented" role="group" aria-label="时间范围">${USAGE_RANGE_OPTIONS.map(([key, label]) => html`<button type="button" data-action="usage-range" data-range="${key}" aria-pressed="${ariaBool(usageView.range === key)}">${label}</button>`)}</div>`);
    patch($('#usage-account'), accountOptions(entry?.data));
    if (usageView.tab === 'month') {
      const month = peekResource(monthKey());
      if (month?.data) patch($('#usage-body'), renderMonthBody(month.data));
      else patch($('#usage-body'), month?.error ? errorBox(month.error, 'usage-reload') : skeleton(6));
      return;
    }
    if (entry?.data) patch($('#usage-body'), renderUsageBody(entry.data));
    else patch($('#usage-body'), entry?.error ? errorBox(entry.error, 'usage-reload') : skeleton(6));
  },
  onServerEvent(name, payload) {
    if (name === 'changed' && (payload.topics || []).includes('usage')) {
      loadUsage(true);
      if (usageView.tab === 'month') loadMonth(true);
      if (usageView.tab === 'requests' && !usageView.reqLoading && (usageView.req?.requests.length || 0) <= 60) loadRequests();
    }
  }
});

function usageFiltersChanged() {
  usageView.req = null;
  loadUsage();
  if (usageView.tab === 'month') loadMonth();
  if (usageView.tab === 'requests') loadRequests();
  renderCurrentPage();
}

defineActions({
  'usage-range': (el) => {
    usageView.range = el.dataset.range;
    usageFiltersChanged();
  },
  'usage-tab': (el) => {
    usageView.tab = el.dataset.tab;
    if (usageView.tab === 'requests' && !usageView.req) loadRequests();
    if (usageView.tab === 'month') loadMonth();
    renderCurrentPage();
  },
  'usage-month-metric': (el) => {
    usageView.monthMetric = el.dataset.metric;
    renderCurrentPage();
  },
  'usage-month-shift': (el) => {
    const data = peekResource(monthKey())?.data;
    const key = data?.month || usageView.month;
    if (!key) return;
    const next = shiftMonth(key, Number(el.dataset.delta) || 0);
    usageView.month = data && next === data.currentMonth ? '' : next;
    loadMonth();
    renderCurrentPage();
  },
  'usage-month-current': () => {
    usageView.month = '';
    loadMonth();
    renderCurrentPage();
  },
  'usage-metric': (el) => {
    usageView.metric = el.dataset.metric;
    renderCurrentPage();
  },
  'usage-account': (el) => {
    usageView.account = usageView.account === el.dataset.id ? '' : el.dataset.id;
    usageFiltersChanged();
  },
  'usage-reload': () => runTask('usage-reload', () => Promise.all([loadUsage(true), usageView.tab === 'month' ? loadMonth(true) : null, usageView.tab === 'requests' ? loadRequests() : null])),
  'usage-req-more': () => loadRequests('more'),
  'usage-req-reload': () => loadRequests()
});

defineInputs({
  'usage-account-select': (el) => {
    usageView.account = el.value;
    usageFiltersChanged();
  },
  'usage-model': (el) => {
    usageView.model = el.value;
    loadRequests();
  }
});
