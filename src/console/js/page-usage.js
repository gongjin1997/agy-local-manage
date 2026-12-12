/* 用量页：agy 会话的 Token、API 参考费用与缓存节省。趋势、月度、按模型、按账号和每次请求五个视图，
 * 可以按时间范围（月度视图按月份）和账号筛选。费用按公开 API 价格估算，只作参考。 */

const USAGE_RANGE_OPTIONS = [['today', '今天'], ['7d', '近 7 天'], ['30d', '近 30 天'], ['month', '本月'], ['year', '今年'], ['all', '全部']];
const USAGE_TABS = [['trend', '趋势'], ['month', '月度'], ['models', '按模型'], ['accounts', '按账号'], ['requests', '每次请求']];
const TREND_METRICS = [['tokens', 'Token'], ['cost', '费用'], ['requests', '请求数']];
const MONTH_VIEW_METRICS = [['totalTokens', 'Token'], ['costUsd', '费用'], ['requests', '请求数']];
const SPEED_METRICS = [['tps', '输出速度'], ['ttft', '首字延迟'], ['duration', '总耗时']];
const SPEED_STATS = [['median', '中位数'], ['avg', '均值']];
const REQUEST_METRICS = [['tps', '速度'], ['ttft', '首字'], ['duration', '耗时'], ['cost', '费用'], ['hit', '缓存命中']];
const usageView = { range: '7d', account: '', tab: 'trend', metric: 'tokens', month: '', monthMetric: 'totalTokens', model: '', req: null, reqError: null, reqLoading: false, reqSeq: 0, speedMetric: 'tps', speedStat: 'median', reqMetric: 'tps' };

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
    usageView.req = mode === 'more' && usageView.req
      ? { ...out, summary: usageView.req.summary, requests: [...usageView.req.requests, ...out.requests] }
      : out;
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

/**
 * Daily rows grouped into days, weeks or months so the line stays readable; today's range by hour.
 * Speed and first-token wait are medians per day; a week or month takes the medians of its days,
 * weighted by how many requests each day timed.
 */
function trendBuckets(data) {
  if (data.range === 'today' && Array.isArray(data.hourly)) {
    const nowHour = new Date().getHours();
    return {
      unit: 'hour',
      rows: data.hourly.map(row => ({ ...row, future: row.hour > nowHour, label: `${pad2(row.hour)}:00–${pad2(row.hour)}:59`, shortLabel: `${row.hour}:00` }))
    };
  }
  const daily = data.daily || [];
  const unit = daily.length <= 62 ? 'day' : daily.length <= 400 ? 'week' : 'month';
  if (unit === 'day') return { unit, rows: daily.map(row => ({ ...row, key: row.date, label: dayLabel(row.date), shortLabel: row.date.slice(5) })) };
  const map = new Map();
  const sums = ['requests', 'inputTokens', 'cacheTokens', 'outputTokens', 'totalTokens', 'costUsd', 'savedUsd', 'timedRequests'];
  for (const row of daily) {
    const key = bucketKey(row.date, unit);
    let b = map.get(key);
    if (!b) {
      b = { key, tpsW: 0, tpsN: 0, ttftW: 0, ttftN: 0, durW: 0, durN: 0 };
      for (const f of sums) b[f] = 0;
      map.set(key, b);
    }
    for (const f of sums) b[f] += Number(row[f]) || 0;
    const weight = Number(row.timedRequests) || 0;
    if (row.tpsMedian !== null && weight) { b.tpsW += row.tpsMedian * weight; b.tpsN += weight; }
    if (row.ttftMedianSec !== null && weight) { b.ttftW += row.ttftMedianSec * weight; b.ttftN += weight; }
    if (row.durationMedianSec !== null && weight) { b.durW += row.durationMedianSec * weight; b.durN += weight; }
  }
  const rows = [...map.values()].map((b) => {
    const timing = {
      tpsMedian: b.tpsN ? Math.round((b.tpsW / b.tpsN) * 10) / 10 : null,
      ttftMedianSec: b.ttftN ? Math.round((b.ttftW / b.ttftN) * 100) / 100 : null,
      durationMedianSec: b.durN ? Math.round((b.durW / b.durN) * 100) / 100 : null
    };
    if (unit === 'month') return { ...b, ...timing, label: `${b.key.slice(0, 4)} 年 ${Number(b.key.slice(5))} 月`, shortLabel: b.key.slice(2).replace('-', '/') };
    return { ...b, ...timing, label: `${b.key} 起的一周`, shortLabel: b.key.slice(5) };
  });
  return { unit, rows };
}

const UNIT_NAMES = { hour: '每小时', day: '每天', week: '每周', month: '每月' };

const TREND_FIELDS = { tokens: 'totalTokens', cost: 'costUsd', requests: 'requests' };
const trendFormat = metric => (metric === 'cost' ? v => fmtUsd(v) : metric === 'requests' ? v => fmtInt(v) : fmtTokens);

function trendTip(r) {
  if (r.future) return `${r.label}\n还没到`;
  const lines = [r.label, `总 ${fmtTokens(r.totalTokens)} Token · ${fmtInt(r.requests)} 次请求`];
  if (r.totalTokens > 0) {
    lines.push(`新输入 ${fmtTokens(r.inputTokens)} · 缓存 ${fmtTokens(r.cacheTokens)} · 输出 ${fmtTokens(r.outputTokens)}`);
    lines.push(`参考费用 ${fmtUsd(r.costUsd)} · 缓存节省 ${fmtUsd(r.savedUsd)}`);
  }
  if (r.tpsMedian !== null && r.tpsMedian !== undefined) lines.push(`中位速度 ${r.tpsMedian} tok/s · 首字 ${fmtSec(r.ttftMedianSec)}`);
  return lines.join('\n');
}

function renderTrend(data) {
  const { unit, rows } = trendBuckets(data);
  const width = measureWidth('#usage-body', 900) - 34;
  const metric = usageView.metric;
  const field = TREND_FIELDS[metric] || 'totalTokens';
  const format = trendFormat(metric);
  const past = rows.filter(r => !r.future);
  const average = past.length > 1 ? past.reduce((sum, r) => sum + (Number(r[field]) || 0), 0) / past.length : null;
  const chartRows = rows.map(r => ({
    label: r.label,
    shortLabel: r.shortLabel,
    tip: trendTip(r),
    values: r.future ? {} : (metric === 'tokens' ? r : { [field]: r[field] })
  }));
  const name = metric === 'cost' ? '参考费用' : metric === 'requests' ? '请求数' : 'Token';
  const chart = metric === 'tokens'
    ? lineChart({ rows: chartRows, series: TOKEN_PARTS, stacked: true, width, height: 240, average, averageLabel: '平均', ariaLabel: `${UNIT_NAMES[unit]}的 Token 用量，按新输入、缓存读取和输出分层` })
    : lineChart({ rows: chartRows, series: [{ key: field, label: name, cls: metric === 'cost' ? 'm-cost' : 'm-req' }], width, height: 240, format, average, averageLabel: '平均', ariaLabel: `${UNIT_NAMES[unit]}的${name}` });
  const peak = past.reduce((best, r) => (!best || (Number(r[field]) || 0) > (Number(best[field]) || 0) ? r : best), null);
  return html`<section class="card" id="usage-trend">
    <div class="card-head">
      <h2 class="grow">${UNIT_NAMES[unit]}的${name}</h2>
      ${peak && Number(peak[field]) > 0 ? html`<span class="muted small">最多：${peak.label.split(' ')[0]} ${format(peak[field])}</span>` : ''}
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
      { label: '缓存节省', num: true, value: r => fmtUsd(r.savedUsd) },
      { label: '中位速度', num: true, value: r => (r.tpsMedian !== null && r.tpsMedian !== undefined ? `${r.tpsMedian} tok/s` : '—') },
      { label: '中位首字', num: true, value: r => fmtSec(r.ttftMedianSec) }
    ], past.slice().reverse())}
  </section>`;
}

/** Why speed and first-token wait are missing: an old Node.js, or agy did not record them. */
function timingNote(data) {
  if (data.sessionDb && !data.sessionDb.available) {
    return html`<p class="note warn-note">${icon('alert')}<span>这个 Node.js 不能读取 agy 的会话库，首字时间、生成速度和部分模型名、费用会缺失。升级到 Node.js 22.13 或更高版本后重启管理台即可。</span></p>`;
  }
  return html`<p class="muted small">这段时间的请求没有首字和速度记录：agy 的 transcript 和会话库里都没有写。</p>`;
}

/** Median speed and first-token wait per day (per hour today), side by side on their own scales. */
function renderSpeedTrend(data) {
  const timing = data.timing || {};
  if (!timing.timedRequests) return data.totals.requests ? timingNote(data) : '';
  const { unit, rows } = trendBuckets(data);
  const full = measureWidth('#usage-body', 900);
  const half = full >= 760 ? (full - 16) / 2 - 34 : full - 34;
  const chartRows = key => rows.map(r => ({ label: r.label, shortLabel: r.shortLabel, tip: trendTip(r), values: { [key]: r.future ? null : r[key] } }));
  const coverage = timing.timedShare < 0.995 ? html`<span class="muted small" data-tip="首字和速度来自 transcript 或 agy 的会话库；没有记录的请求不计入">${fmtPct(timing.timedShare)}% 的请求有记录</span>` : '';
  return html`<div class="grid-2">
    <section class="card">
      <div class="card-head"><h2 class="grow">生成速度</h2><span class="muted small" data-tip="输出 Token ÷ 生成时间，${UNIT_NAMES[unit]}取中位数">中位 <b>${timing.tpsMedian ?? '—'}</b> tok/s${timing.tpsBest ? ` · 最快 ${timing.tpsBest}` : ''}</span></div>
      ${lineChart({ rows: chartRows('tpsMedian'), series: [{ key: 'tpsMedian', label: '中位速度', cls: 't-gen' }], width: half, height: 170, format: v => `${Math.round(v)}`, ariaLabel: `${UNIT_NAMES[unit]}的中位生成速度`, emptyText: '没有生成时间的记录。' })}
    </section>
    <section class="card">
      <div class="card-head"><h2 class="grow">首字等待</h2><span class="muted small" data-tip="发出请求到收到第一个字，${UNIT_NAMES[unit]}取中位数">中位 <b>${fmtSec(timing.ttftMedianSec)}</b>${timing.ttftBestSec ? ` · 最快 ${fmtSec(timing.ttftBestSec)}` : ''}</span>${coverage}</div>
      ${lineChart({ rows: chartRows('ttftMedianSec'), series: [{ key: 'ttftMedianSec', label: '中位首字', cls: 't-wait' }], width: half, height: 170, format: v => (v >= 10 ? `${Math.round(v)}s` : `${Math.round(v * 10) / 10}s`), ariaLabel: `${UNIT_NAMES[unit]}的中位首字等待`, emptyText: '没有首字时间的记录。' })}
    </section>
  </div>`;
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
  const cls = metric === 'cost' ? 'm-cost' : metric === 'requests' ? 'm-req' : 's-input';
  const busiest = data.hourly.reduce((best, r) => ((Number(r[field]) || 0) > (Number(best[field]) || 0) ? r : best), data.hourly[0]);
  const days = data.daily || [];
  const showWeek = days.length >= 14;
  const width = measureWidth('#usage-body', 900);
  const half = showWeek ? Math.max(280, (width - 16) / 2 - 34) : width - 34;
  const hourRows = data.hourly.map(r => ({ ...r, label: `${r.hour}:00–${r.hour + 1}:00`, shortLabel: `${r.hour}时`, values: { [field]: r[field] }, tip: tipFor(`${r.hour}:00–${r.hour + 1}:00`, r) }));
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
      ${lineChart({ rows: hourRows, series: [{ key: field, label: name, cls }], width: half, height: 180, format, ariaLabel: `按小时合计的${name}` })}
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
        <th class="num" title="缓存读取 ÷（新输入 + 缓存读取）">命中率</th><th class="num" title="发出请求到收到第一个字，中位数">首字</th><th class="num" title="首字等待 + 生成，中位数">耗时</th><th class="num" title="输出 Token ÷ 生成时间，中位数">tok/s</th>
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
        <td class="num" data-tip="${m.ttftAvgSec !== null ? `均值 ${fmtSec(m.ttftAvgSec)} · 最快 ${fmtSec(m.ttftBestSec)}` : '没有首字记录'}">${fmtSec(m.ttftMedianSec)}</td>
        <td class="num" data-tip="${m.durationAvgSec !== null ? `均值 ${fmtSec(m.durationAvgSec)}` : '没有耗时记录'}">${fmtSec(m.durationMedianSec)}</td>
        <td class="num" data-tip="${m.tpsAvg !== null ? `按总量 ${m.tpsAvg} tok/s · 最快 ${m.tpsBest} tok/s · ${fmtInt(m.timedRequests)} 次有记录` : '没有生成时间的记录'}">${tpsText(m.tpsMedian)}</td>
        <td class="num">${m.priced ? fmtUsd(m.costUsd) : '—'}</td>
        <td class="num">${m.priced ? fmtUsd(m.savedUsd) : '—'}</td>
      </tr>`)}</tbody>
      <tfoot><tr>
        <td>合计</td><td class="num">${fmtInt(total.requests)}</td><td class="share-col"><span class="share-value">${fmtTokens(total.totalTokens)}</span></td>
        <td class="num">${fmtTokens(total.inputTokens)}</td><td class="num">${fmtTokens(total.cacheTokens)}</td><td class="num">${fmtTokens(total.outputTokens)}</td>
        <td class="num">${fmtPct(total.cacheHitRate)}%</td><td class="num">${fmtSec(data.timing?.ttftMedianSec)}</td><td class="num">${fmtSec(data.timing?.durationMedianSec)}</td><td class="num">${tpsText(data.timing?.tpsMedian)}</td>
        <td class="num">${fmtUsd(total.costUsd)}</td><td class="num">${fmtUsd(total.savedUsd)}</td>
      </tr></tfoot>
    </table></div>
  </section>
  ${renderSpeedCompare(models, data)}`;
}

/** Which model answers faster: output speed, first-token wait or total time, by median or average. */
function speedValue(m, metric, stat) {
  if (metric === 'ttft') return stat === 'avg' ? m.ttftAvgSec : m.ttftMedianSec;
  if (metric === 'duration') return stat === 'avg' ? m.durationAvgSec : m.durationMedianSec;
  return stat === 'avg' ? m.tpsAvg : m.tpsMedian;
}

function renderSpeedCompare(models, data) {
  const metric = usageView.speedMetric;
  const stat = usageView.speedStat;
  const higherIsBetter = metric === 'tps';
  const list = models.map(m => ({ m, v: speedValue(m, metric, stat) })).filter(x => Number(x.v) > 0)
    .sort((a, b) => (higherIsBetter ? b.v - a.v : a.v - b.v));
  const fmt = v => (metric === 'tps' ? `${tpsText(v)} tok/s` : fmtSec(v));
  const head = html`<div class="card-head">
      <h2 class="grow">速度对比</h2>
      <div class="segmented" role="group" aria-label="对比指标">${SPEED_METRICS.map(([key, label]) => html`<button type="button" data-action="usage-speed-metric" data-metric="${key}" aria-pressed="${ariaBool(metric === key)}">${label}</button>`)}</div>
      <div class="segmented" role="group" aria-label="统计口径">${SPEED_STATS.map(([key, label]) => html`<button type="button" data-action="usage-speed-stat" data-stat="${key}" aria-pressed="${ariaBool(stat === key)}">${label}</button>`)}</div>
    </div>`;
  if (!list.length) return html`<section class="card">${head}${data.timing?.timedRequests ? html`<p class="muted small">这个指标没有记录。</p>` : timingNote(data)}</section>`;
  const best = list[0].v;
  const max = Math.max(...list.map(x => x.v));
  const slower = (v) => {
    if (v === best) return html`<span class="badge" data-tone="good">最快</span>`;
    const ratio = higherIsBetter ? best / v : v / best;
    return html`<span class="muted small">慢 ${ratio >= 2 ? `${ratio.toFixed(1)} 倍` : `${Math.round((ratio - 1) * 100)}%`}</span>`;
  };
  return html`<section class="card">
    ${head}
    <p class="muted small">${metric === 'tps' ? '输出 Token ÷ 生成时间，条越长越快' : metric === 'ttft' ? '发出请求到收到第一个字，条越短越快' : '首字等待 + 生成，条越短越快'}；只算有记录的请求。</p>
    <div class="speed-list">${list.map(({ m, v }) => html`<div class="speed-row">
      <div class="speed-name"><span class="ellipsis" title="${m.label}">${m.label}</span>${slower(v)}</div>
      <div class="speed-bar"><span class="${metric === 'tps' ? 't-gen' : metric === 'ttft' ? 't-wait' : 'm-total'}" style="width:${Math.max(1.5, (v / max) * 100).toFixed(1)}%"></span></div>
      <div class="speed-value">${fmt(v)}</div>
      <div class="speed-meta">${metric !== 'ttft' && m.ttftMedianSec !== null ? html`<span>首字 ${fmtSec(m.ttftMedianSec)}</span>` : ''}${metric !== 'tps' && m.tpsMedian !== null ? html`<span>${tpsText(m.tpsMedian)} tok/s</span>` : ''}${m.outputMedian !== null ? html`<span>中位输出 ${fmtTokens(m.outputMedian)}</span>` : ''}<span>${fmtInt(m.timedRequests)} 次</span></div>
    </div>`)}</div>
  </section>`;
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

/** What the dot plot shows for one request. */
function requestMetricValue(r, metric) {
  if (metric === 'ttft') return r.ttftSec;
  if (metric === 'duration') return r.durationSec;
  if (metric === 'cost') return r.priced ? r.costUsd : null;
  if (metric === 'hit') return r.cacheHitRate === null || r.cacheHitRate === undefined ? null : r.cacheHitRate * 100;
  return r.tokPerSec;
}
const REQUEST_METRIC_META = {
  tps: { cls: 't-gen', format: v => `${Math.round(v)}`, unit: 'tok/s', name: '生成速度' },
  ttft: { cls: 't-wait', format: v => (v >= 10 ? `${Math.round(v)}s` : `${Math.round(v * 10) / 10}s`), unit: '', name: '首字等待' },
  duration: { cls: 'm-total', format: v => (v >= 10 ? `${Math.round(v)}s` : `${Math.round(v * 10) / 10}s`), unit: '', name: '耗时' },
  cost: { cls: 'm-cost', format: v => fmtUsd(v, { precise: true }), unit: '', name: '参考费用' },
  hit: { cls: 'm-hit', format: v => `${Math.round(v)}%`, unit: '', name: '缓存命中' }
};

function requestTip(r) {
  return [
    `${fmtDateTime(r.atMs)} · ${r.model}`,
    r.title ? `会话：${r.title}` : '',
    `输入 ${fmtTokens(r.inputTokens + r.cacheTokens)}（新 ${fmtTokens(r.inputTokens)}，缓存命中 ${r.cacheHitRate !== null ? `${fmtPct(r.cacheHitRate)}%` : '—'}）· 输出 ${fmtTokens(r.outputTokens)}`,
    `首字 ${fmtSec(r.ttftSec)} · 耗时 ${fmtSec(r.durationSec)} · ${tpsText(r.tokPerSec)} tok/s`,
    r.priced ? `参考费用 ${fmtUsd(r.costUsd, { precise: true })}` : '没有参考价'
  ].filter(Boolean).join('\n');
}

/** Requests oldest first as dots, with a metric switch and the median as a dashed line. */
function requestPlot(rows, width, { metric = usageView.reqMetric, action = 'usage-req-metric' } = {}) {
  const meta = REQUEST_METRIC_META[metric] || REQUEST_METRIC_META.tps;
  const ordered = rows.slice().sort((a, b) => a.atMs - b.atMs);
  const values = ordered.map(r => requestMetricValue(r, metric)).filter(v => v !== null && v !== undefined).sort((a, b) => a - b);
  const mid = values.length ? (values.length % 2 ? values[values.length >> 1] : (values[(values.length >> 1) - 1] + values[values.length >> 1]) / 2) : null;
  const points = ordered.map(r => ({ value: requestMetricValue(r, metric), tip: requestTip(r), tone: r.error ? 'failed' : '' }));
  const first = ordered[0];
  const last = ordered[ordered.length - 1];
  return html`<div class="plot-head">
      <div class="segmented" role="group" aria-label="每次请求的指标">${REQUEST_METRICS.map(([key, label]) => html`<button type="button" data-action="${action}" data-metric="${key}" aria-pressed="${ariaBool(metric === key)}">${label}</button>`)}</div>
      <span class="muted small">${values.length ? `${values.length} 次有记录${meta.unit ? ` · 单位 ${meta.unit}` : ''}` : ''}</span>
    </div>
    <div class="${meta.cls}">${dotPlot({ points, width, height: 170, format: meta.format, median: mid, medianLabel: '中位', firstLabel: first ? fmtClock(first.atMs) : '', lastLabel: last ? fmtClock(last.atMs) : '', ariaLabel: `每次请求的${meta.name}`, emptyText: metric === 'cost' ? '这些请求的模型没有参考价。' : '这些请求没有这项记录。' })}</div>`;
}

function requestSummaryLine(rows, serverSummary = null, { scopeLabel = '这段时间' } = {}) {
  const fromServer = serverSummary && typeof serverSummary === 'object';
  const sum = fromServer
    ? {
      count: Number(serverSummary.count) || 0,
      tps: serverSummary.tpsMedian ?? null,
      ttft: serverSummary.ttftMedianSec ?? null,
      duration: serverSummary.durationMedianSec ?? null,
      cost: Number(serverSummary.costUsd) || 0
    }
    : requestSummary(rows);
  if (!sum.count) return '';
  const prefix = fromServer ? scopeLabel : '最近';
  return html`<p class="req-summary">
    <span>${prefix} <b>${fmtInt(sum.count)}</b> 次请求</span>
    ${sum.tps !== null ? html`<span>中位速度 <b>${tpsText(sum.tps)}</b> tok/s</span>` : ''}
    ${sum.ttft !== null ? html`<span>中位首字 <b>${fmtSec(sum.ttft)}</b></span>` : ''}
    ${sum.duration !== null ? html`<span>中位耗时 <b>${fmtSec(sum.duration)}</b></span>` : ''}
    <span>参考费用 <b>${fmtUsd(sum.cost)}</b></span>
  </p>`;
}

function renderRequests(data) {
  const out = usageView.req;
  const models = data.models || [];
  const width = measureWidth('#usage-body', 900) - 34;
  return html`<section class="card">
    <div class="card-head">
      <h2 class="grow">每次请求</h2>
      <select class="mini-select" data-change="usage-model" aria-label="按模型筛选">
        <option value="">全部模型</option>
        ${models.map(m => html`<option value="${m.label}"${attrIf('selected', usageView.model === m.label)}>${m.label}</option>`)}
      </select>
    </div>
    ${out
      ? (out.requests.length
        ? html`${requestSummaryLine(out.requests, out.summary)}
          ${requestPlot(out.requests, width)}
          <div class="table-wrap scroll"><table class="table req-table">
            <thead><tr><th>时间</th><th>会话</th><th>模型</th>${REQUEST_HEAD}<th>账号</th></tr></thead>
            <tbody>${out.requests.map(r => html`<tr>
              <td class="nowrap" title="${fmtDateTime(r.atMs)}">${fmtClock(r.atMs)}</td>
              <td class="req-session"><button type="button" class="link-btn" data-action="session-open" data-id="${r.sessionId}" title="${r.title || r.sessionId}">${r.title || r.sessionId.slice(0, 8)}</button>${r.streaming ? html`<span class="badge" data-tone="good">生成中</span>` : ''}${r.error ? html`<span class="badge" data-tone="critical" data-tip="${r.error}">出错</span>` : ''}</td>
              <td class="nowrap req-model" title="${r.model}">${r.model}</td>
              ${requestCells(r)}
              <td class="ellipsis req-account" title="${r.email || ''}">${r.email || html`<span class="muted">未归属</span>`}</td>
            </tr>`)}</tbody>
          </table></div>
          <p class="muted small">${out.more ? `显示最近 ${fmtInt(out.requests.length)} 次，最新的在上面。` : `共 ${fmtInt(out.requests.length)} 次请求，最新的在上面。`}</p>
          ${out.more ? html`<div class="load-more"><button type="button" class="btn" data-action="usage-req-more"${attrIf('disabled', usageView.reqLoading)}>${usageView.reqLoading ? '读取中…' : '加载更多'}</button></div>` : ''}
          ${data.timing && !data.timing.timedRequests && data.totals.requests ? timingNote(data) : ''}`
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
    ${tab === 'trend' ? html`${renderTrend(data)}${renderSpeedTrend(data)}${renderRhythm(data)}` : tab === 'models' ? renderModels(data) : tab === 'accounts' ? renderAccounts(data) : renderRequests(data)}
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
  mount(view, params = [], { changed = true } = {}) {
    const [tabParam, rangeParam] = params;
    const prevRange = usageView.range;
    if (tabParam && USAGE_TABS.some(([id]) => id === tabParam)) usageView.tab = tabParam;
    else if (tabParam && USAGE_RANGE_OPTIONS.some(([id]) => id === tabParam)) usageView.range = tabParam;
    if (rangeParam && USAGE_RANGE_OPTIONS.some(([id]) => id === rangeParam)) usageView.range = rangeParam;
    if (usageView.range !== prevRange) usageView.req = null;
    if (changed || !$('#usage-body')) {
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
    }
    loadUsage();
    if (usageView.tab === 'month') loadMonth();
    if (usageView.tab === 'requests' && (changed || !usageView.req)) loadRequests();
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
  'usage-speed-metric': (el) => {
    usageView.speedMetric = el.dataset.metric;
    renderCurrentPage();
  },
  'usage-speed-stat': (el) => {
    usageView.speedStat = el.dataset.stat;
    renderCurrentPage();
  },
  'usage-req-metric': (el) => {
    usageView.reqMetric = el.dataset.metric;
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
