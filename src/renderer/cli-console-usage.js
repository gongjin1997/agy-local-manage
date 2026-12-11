/* ==========================================================================
   用量、归属与成本分析页（Analytics）
   ========================================================================== */
(() => {
  const PERIODS = [
    { id: 'today', label: '今日' },
    { id: 'week', label: '7 天' },
    { id: 'month', label: '本月' },
    { id: 'all', label: '全部' }
  ];
  const PERIOD_NAME = { today: '今日', week: '近 7 天', month: '本月', all: '累计' };
  const METRICS = [
    { id: 'tokens', label: 'Token' },
    { id: 'requests', label: '请求数' },
    { id: 'cost', label: '费用' }
  ];
  const TABS = ['models', 'accounts', 'sessions', 'calls'];

  const usg = {
    root: null,
    period: localStorage.getItem('agy-console-usage-period') || 'month',
    source: '',
    model: '',
    metric: 'tokens',
    tab: 'models',
    callsSearch: '',
    callsStatus: 'all',
    usage: null,
    usageError: null,
    attribution: null,
    attributionFallback: false,
    attributionLoadedPeriod: '',
    sessionsData: null,
    telemetry: null,
    seq: { usage: 0, attr: 0, sess: 0, tele: 0 }
  };
  if (!PERIOD_NAME[usg.period]) usg.period = 'month';

  function periodStartMs(period) {
    const now = new Date();
    if (period === 'today') return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    if (period === 'week') return Date.now() - 7 * 86400000;
    if (period === 'month') return new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    return 0;
  }

  function cacheHitRatio(inp, cap) {
    const denom = (Number(inp) || 0) + (Number(cap) || 0);
    if (denom <= 0) return null;
    return (Number(cap) || 0) / denom;
  }

  function cacheHitText(inp, cap) {
    const r = cacheHitRatio(inp, cap);
    return r == null ? null : (r * 100).toFixed(1) + '%';
  }

  function filteredSessions() {
    const list = usg.sessionsData?.sessions || [];
    const since = periodStartMs(usg.period);
    const mq = usg.model.trim().toLowerCase();
    return list
      .filter(s => {
        if (since > 0 && Number(s.lastActiveMs || 0) < since) return false;
        if (mq && !(String(s.modelLabel || '') + ' ' + String(s.model || '')).toLowerCase().includes(mq)) return false;
        return true;
      })
      .sort((a, b) => Number(b.sessionTotalTokens || 0) - Number(a.sessionTotalTokens || 0) || Number(b.lastActiveMs || 0) - Number(a.lastActiveMs || 0));
  }

  function filteredCalls() {
    const list = usg.telemetry?.recentRequests || [];
    const q = usg.callsSearch.trim().toLowerCase();
    return list.filter(c => {
      const isErr = c.outcomeStatus === 'error' || Boolean(c.error);
      if (usg.callsStatus === 'ok' && isErr) return false;
      if (usg.callsStatus === 'err' && !isErr) return false;
      if (q) {
        const hay = [c.sessionTitle, c.sessionId, c.modelLabel, c.callId, c.error, c.source, c.agentRole].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function csvCell(v) {
    const s = v == null ? '' : String(v);
    return /[",\r\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
  }

  function exportCsv() {
    const stamp = new Date().toISOString().slice(0, 10);
    const lines = [];
    let suffix = usg.tab;

    if (usg.tab === 'accounts' && usg.attribution?.accounts) {
      lines.push(['账号', '状态', '总 Token', '请求数', '参考费用 (USD)', '最近调用'].map(csvCell).join(','));
      for (const a of usg.attribution.accounts) {
        const acc = findAccount(a.accountId) || a;
        lines.push([
          displayEmail(acc),
          a.isActive ? '当前' : '',
          a.totalTokens || 0,
          a.requests || 0,
          a.costUSD != null ? a.costUSD : '',
          a.lastCallAt ? fmt.date(a.lastCallAt) : ''
        ].map(csvCell).join(','));
      }
      const un = usg.attribution.unattributed;
      if (un && (un.totalTokens || un.requests)) {
        lines.push(['未归属', '历史', un.totalTokens || 0, un.requests || 0, un.costUSD != null ? un.costUSD : '', ''].map(csvCell).join(','));
      }
    } else if (usg.tab === 'sessions' && usg.sessionsData) {
      lines.push(['会话标题', '会话 ID', '工作目录', '模型', '累计 Token', '步数', '最近活动'].map(csvCell).join(','));
      for (const s of filteredSessions()) {
        lines.push([
          s.title || s.parentTitle || s.shortId || '',
          s.sessionId || '',
          s.cwd || '',
          s.modelLabel || s.model || '',
          s.sessionTotalTokens || 0,
          s.stepCount || 0,
          fmt.date(s.lastActiveAt || s.lastActiveMs)
        ].map(csvCell).join(','));
      }
    } else if (usg.tab === 'calls' && usg.telemetry) {
      lines.push(['时间', '会话标题', '模型', '状态', '总 Token', '输入 Token', '缓存读取', '输出 Token', '首字延迟(s)', '速度(tok/s)', '参考费用(USD)', '调用 ID'].map(csvCell).join(','));
      for (const c of filteredCalls()) {
        const isErr = c.outcomeStatus === 'error' || Boolean(c.error);
        lines.push([
          fmt.date(c.timestamp || c.createdAt),
          c.sessionTitle || c.sessionId || '',
          c.modelLabel || '',
          isErr ? '异常' : '正常',
          c.totalTokens || 0,
          c.inputTokens || 0,
          c.cacheReadTokens || 0,
          c.outputTokens || 0,
          c.ttftSec != null ? c.ttftSec : '',
          c.tps != null ? c.tps : '',
          c.costUSD != null ? c.costUSD : '',
          c.callId || ''
        ].map(csvCell).join(','));
      }
    } else {
      suffix = 'models';
      const models = usg.usage?.topModels || [];
      if (!models.length && !(usg.usage?.daily || []).length) {
        toast('当前范围内暂无可导出的用量数据。', 'info');
        return;
      }
      lines.push(['模型', '总 Token', '新输入', '缓存读取', '输出', '步数'].map(csvCell).join(','));
      for (const m of models) {
        lines.push([
          m.label || '未知模型',
          m.totalTokens || 0,
          m.inputTokens || 0,
          m.cacheTokens || 0,
          m.outputTokens || 0,
          m.steps || 0
        ].map(csvCell).join(','));
      }
      const daily = usg.usage?.daily || [];
      if (daily.length) {
        lines.push('');
        lines.push(['日期', '总 Token', '步数', '参考费用 (USD)'].map(csvCell).join(','));
        for (const d of daily) {
          lines.push([d.date || '', d.totalTokens || 0, d.steps || 0, d.costUSD != null ? d.costUSD : ''].map(csvCell).join(','));
        }
      }
    }

    if (lines.length <= 1) {
      toast('当前视图下没有可导出的记录。', 'info');
      return;
    }
    const filename = 'agy-usage-' + usg.period + '-' + suffix + '-' + stamp + '.csv';
    downloadText(filename, '\uFEFF' + lines.join('\n') + '\n', 'text/csv;charset=utf-8');
    toast('已导出 ' + filename + '。', 'success');
  }

  function mount(root) {
    usg.root = root;
    root.innerHTML =
      '<header class="cx-page-head">' +
        '<div class="usg-head-meta">' +
          '<div class="cx-eyebrow bar">ANALYTICS · 用量与成本</div>' +
          '<h1>用量、归属与成本分析</h1>' +
          '<p data-subtitle><span class="cx-skel w60"></span></p>' +
        '</div>' +
        '<div class="cx-page-actions">' +
          segHtml(PERIODS, usg.period, 'data-usg-period', 'pill') +
          '<button id="usg-export-csv" class="cx-btn sm" type="button">' + icon('download') + '导出 CSV</button>' +
          '<button id="usg-refresh" class="cx-btn sm" type="button">' + icon('refresh') + '刷新</button>' +
        '</div>' +
      '</header>' +

      '<div class="usg-filters">' +
        '<select id="usg-source" class="cx-select sm" aria-label="来源筛选">' +
          '<option value="">全部来源</option>' +
          '<option value="cli">仅 CLI</option>' +
          '<option value="desktop">仅桌面端</option>' +
        '</select>' +
        '<div class="cx-search">' + icon('search') +
          '<input id="usg-model" class="cx-input sm" type="search" placeholder="按模型名称筛选…" autocomplete="off">' +
        '</div>' +
        '<button id="usg-clear-filters" class="cx-btn sm ghost" type="button" hidden>清除筛选</button>' +
        '<span id="usg-range-hint" class="usg-range-hint"></span>' +
      '</div>' +

      '<section id="usg-strip" class="cx-stat-strip" aria-label="核心用量指标">' +
        '<article class="cx-stat tone-primary"><span class="cx-stat-label">总 Token</span><span class="cx-stat-value"><span class="cx-skel h24 w60"></span></span><span class="cx-stat-sub">—</span></article>' +
        '<article class="cx-stat tone-ok"><span class="cx-stat-label">估算费用</span><span class="cx-stat-value"><span class="cx-skel h24 w60"></span></span><span class="cx-stat-sub">—</span></article>' +
        '<article class="cx-stat tone-primary"><span class="cx-stat-label">请求步数与延迟</span><span class="cx-stat-value"><span class="cx-skel h24 w60"></span></span><span class="cx-stat-sub">—</span></article>' +
        '<article class="cx-stat tone-ok"><span class="cx-stat-label">缓存命中率</span><span class="cx-stat-value"><span class="cx-skel h24 w60"></span></span><span class="cx-stat-sub">—</span></article>' +
      '</section>' +

      '<section class="cx-section">' +
        '<div class="cx-section-head">' +
          '<div><span class="cx-eyebrow bar">THROUGHPUT</span><h2>每日消耗趋势与构成</h2><p id="usg-trend-meta">悬停或点击柱条查看当日明细。</p></div>' +
          segHtml(METRICS, usg.metric, 'data-usg-metric', 'sm') +
        '</div>' +
        '<div class="usg-chart-panel">' +
          '<div class="usg-chart-top">' +
            '<div id="usg-chart-readout" class="cx-readout">等待趋势数据…</div>' +
          '</div>' +
          '<div id="usg-chart-host"><div class="cx-empty sm">正在读取趋势数据…</div></div>' +
          '<div id="usg-breakdown-host" class="usg-breakdown" hidden></div>' +
        '</div>' +
      '</section>' +

      '<section class="cx-section">' +
        '<div id="usg-tabs-host"></div>' +
        '<div id="usg-tab-panel"></div>' +
      '</section>';

    const debouncedModel = debounce(() => {
      usg.model = (byId('usg-model')?.value || '').trim();
      syncFilterHint();
      void loadUsage(false);
      if (usg.tab === 'sessions') renderTabContent();
    }, 280);

    byId('usg-source').onchange = e => {
      usg.source = e.target.value;
      syncFilterHint();
      void loadUsage(false);
    };
    byId('usg-model').oninput = debouncedModel;
    byId('usg-clear-filters').onclick = () => {
      usg.source = '';
      usg.model = '';
      if (byId('usg-source')) byId('usg-source').value = '';
      if (byId('usg-model')) byId('usg-model').value = '';
      syncFilterHint();
      void loadUsage(false);
      if (usg.tab === 'sessions') renderTabContent();
    };
    byId('usg-export-csv').onclick = exportCsv;
    byId('usg-refresh').onclick = e => withBusy(e.currentTarget, () => refreshActive(true));

    root.addEventListener('click', e => {
      const pBtn = e.target.closest('[data-usg-period]');
      if (pBtn) {
        const next = pBtn.dataset.usgPeriod;
        if (next && next !== usg.period && PERIOD_NAME[next]) {
          usg.period = next;
          localStorage.setItem('agy-console-usage-period', next);
          setActiveIn(root, 'data-usg-period', next);
          setParams({ period: next });
          void loadUsage(false);
          if (usg.tab === 'accounts') void loadAttribution(true);
          else if (usg.tab === 'sessions') renderTabContent();
        }
        return;
      }
      const mBtn = e.target.closest('[data-usg-metric]');
      if (mBtn) {
        usg.metric = mBtn.dataset.usgMetric;
        setActiveIn(root, 'data-usg-metric', usg.metric);
        renderDailyChart();
        return;
      }
      const tBtn = e.target.closest('[data-usg-tab]');
      if (tBtn) {
        const next = tBtn.dataset.usgTab;
        if (TABS.includes(next)) switchTab(next, true);
        return;
      }
      const csBtn = e.target.closest('[data-usg-call-status]');
      if (csBtn) {
        usg.callsStatus = csBtn.dataset.usgCallStatus;
        setActiveIn(byId('usg-tab-panel'), 'data-usg-call-status', usg.callsStatus);
        renderCallsRows();
        return;
      }
      const callRow = e.target.closest('[data-usg-call-idx]');
      if (callRow) {
        const rows = filteredCalls();
        const call = rows[Number(callRow.dataset.usgCallIdx)];
        if (call) openCallDrawer(call);
      }
    });

    bus.on('mask', () => {
      if (state.page === 'usage' && usg.tab === 'accounts') renderTabContent();
    });
    bus.on('header:refresh', p => {
      if (p === 'usage') void refreshActive(true);
    });
    const onSessionsChanged = debounce(() => {
      if (state.page !== 'usage') return;
      if (usg.tab === 'sessions') void loadUsageSessions(false);
      else if (usg.tab === 'calls') void loadTelemetry(false);
    }, 1500);
    bus.on('sse:sessions-changed', onSessionsChanged);

    renderTabs();
  }

  async function refreshActive(force) {
    const jobs = [loadUsage(force), loadTelemetry(force)];
    if (usg.tab === 'accounts') jobs.push(loadAttribution(force));
    else if (usg.tab === 'sessions') jobs.push(loadUsageSessions(force));
    await Promise.all(jobs);
  }

  function syncFilterHint() {
    const clearBtn = byId('usg-clear-filters');
    if (clearBtn) clearBtn.hidden = !usg.source && !usg.model;
  }

  function switchTab(next, updateHash) {
    usg.tab = next;
    if (updateHash) setParams({ tab: next });
    renderTabs();
    renderTabContent();
    if (next === 'accounts' && (usg.attributionLoadedPeriod !== usg.period || (!usg.attribution && !usg.attributionFallback))) {
      void loadAttribution(false);
    } else if (next === 'sessions' && !usg.sessionsData) {
      void loadUsageSessions(false);
    } else if (next === 'calls' && !usg.telemetry) {
      void loadTelemetry(false);
    }
  }

  async function loadUsage(force) {
    const seq = ++usg.seq.usage;
    try {
      const qs = new URLSearchParams({ period: usg.period });
      if (usg.source) qs.set('source', usg.source);
      if (usg.model) qs.set('model', usg.model);
      if (force) qs.set('refresh', '1');
      const data = await api('/api/usage?' + qs.toString());
      if (seq !== usg.seq.usage) return;
      usg.usage = data;
      usg.usageError = null;
    } catch (err) {
      if (seq !== usg.seq.usage) return;
      if (err.code === 'MODEL_NOT_FOUND' || err.status === 404) {
        usg.usageError = { kind: 'not_found', message: err.message };
      } else {
        usg.usageError = { kind: 'error', message: err.message };
        toast(err.message, 'error');
      }
    }
    renderSummary();
    renderStats();
    renderDailyChart();
    renderBreakdown();
    renderTabs();
    if (usg.tab === 'models' || (usg.tab === 'accounts' && usg.attributionFallback)) {
      renderTabContent();
    }
  }

  async function loadAttribution(force) {
    if (!force && usg.attributionLoadedPeriod === usg.period && (usg.attribution || usg.attributionFallback)) {
      renderTabs();
      if (usg.tab === 'accounts') renderTabContent();
      return;
    }
    const seq = ++usg.seq.attr;
    try {
      const data = await api('/api/insights/attribution?period=' + encodeURIComponent(usg.period));
      if (seq !== usg.seq.attr) return;
      usg.attribution = data;
      usg.attributionFallback = false;
      usg.attributionLoadedPeriod = usg.period;
    } catch {
      if (seq !== usg.seq.attr) return;
      usg.attribution = null;
      usg.attributionFallback = true;
      usg.attributionLoadedPeriod = usg.period;
    }
    renderTabs();
    if (usg.tab === 'accounts') renderTabContent();
  }

  async function loadUsageSessions(force) {
    const seq = ++usg.seq.sess;
    try {
      const data = await api('/api/sessions' + (force ? '?refresh=1' : ''));
      if (seq !== usg.seq.sess) return;
      usg.sessionsData = data;
    } catch (err) {
      if (seq !== usg.seq.sess) return;
      toast(err.message, 'error');
    }
    renderTabs();
    if (usg.tab === 'sessions') renderTabContent();
  }

  async function loadTelemetry(force) {
    const seq = ++usg.seq.tele;
    try {
      const data = await api('/api/telemetry/live?window=10080' + (force ? '&refresh=1' : ''));
      if (seq !== usg.seq.tele) return;
      usg.telemetry = data;
    } catch (err) {
      if (seq !== usg.seq.tele) return;
      if (usg.tab === 'calls') toast(err.message, 'error');
    }
    renderStats();
    renderTabs();
    if (usg.tab === 'calls') renderTabContent();
  }

  function renderSummary() {
    const sub = $('[data-subtitle]', usg.root);
    const hint = byId('usg-range-hint');
    if (!sub) return;
    const pName = PERIOD_NAME[usg.period] || '当前时段';
    if (usg.usageError?.kind === 'not_found') {
      sub.textContent = pName + '未找到匹配「' + usg.model + '」的用量记录。';
      return;
    }
    if (usg.usageError?.kind === 'error' && !usg.usage) {
      sub.textContent = '暂时无法读取用量数据：' + usg.usageError.message;
      return;
    }
    const data = usg.usage;
    if (!data) return;
    const t = data.totals || {};
    const tot = Number(t.totalTokens || 0);
    const hit = cacheHitText(t.inputTokens, t.cacheTokens);
    const filterTag = [
      usg.source === 'cli' ? '仅 CLI' : usg.source === 'desktop' ? '仅桌面端' : '',
      usg.model ? '模型含「' + usg.model + '」' : ''
    ].filter(Boolean).join(' · ');
    if (tot <= 0) {
      sub.textContent = pName + (filterTag ? '（' + filterTag + '）' : '') + '暂无用量记录。';
    } else {
      const parts = [pName + '共消耗 ' + fmt.token(tot) + ' Token'];
      if (data.referenceCostUSD != null) parts.push('参考费用 ' + fmt.usd(data.referenceCostUSD));
      if (hit) parts.push('缓存命中率 ' + hit);
      sub.textContent = parts.join('，') + (filterTag ? '（筛选：' + filterTag + '）。' : '。');
    }
    if (hint) {
      hint.textContent = data.firstUseDate ? 'LEDGER SINCE ' + data.firstUseDate : '';
    }
  }

  function renderStats() {
    const strip = byId('usg-strip');
    if (!strip) return;
    if (usg.usageError?.kind === 'not_found') {
      strip.innerHTML =
        '<article class="cx-stat tone-primary"><span class="cx-stat-label">总 Token</span><strong class="cx-stat-value">0</strong><span class="cx-stat-sub">0 个活跃日 · 无匹配模型</span></article>' +
        '<article class="cx-stat tone-ok"><span class="cx-stat-label">估算费用</span><strong class="cx-stat-value">—</strong><span class="cx-stat-sub">当前筛选无计价数据</span></article>' +
        '<article class="cx-stat tone-primary"><span class="cx-stat-label">请求步数与延迟</span><strong class="cx-stat-value">0</strong><span class="cx-stat-sub">输入 0 · 输出 0</span></article>' +
        '<article class="cx-stat tone-warn"><span class="cx-stat-label">缓存命中率</span><strong class="cx-stat-value">—</strong><span class="cx-stat-sub">暂无缓存统计</span></article>';
      return;
    }
    const data = usg.usage;
    if (!data) return;
    const t = data.totals || {};
    const tot = Number(t.totalTokens || 0);
    const inp = Number(t.inputTokens || 0);
    const cap = Number(t.cacheTokens || 0);
    const out = Number(t.outputTokens || 0);
    const hitFrac = cacheHitRatio(inp, cap);
    const hitStr = hitFrac == null ? '—' : (hitFrac * 100).toFixed(1) + '%';
    const hitTone = hitFrac == null ? 'tone-warn' : hitFrac >= 0.5 ? 'tone-ok' : 'tone-warn';
    const costText = data.referenceCostUSD != null ? fmt.usd(data.referenceCostUSD) : '—';
    const costNote = data.referenceCostNote || '按公开标价估算，当前筛选无计价数据';

    const teleSum = usg.telemetry?.summary || {};
    const ttftPart = teleSum.avgTtftSec != null ? ' · 首字 ' + fmt.sec(teleSum.avgTtftSec) : '';
    const tpsPart = teleSum.avgTps != null ? ' · ' + Math.round(teleSum.avgTps) + ' tok/s' : '';
    const reqSub = '输入 ' + fmt.token(inp) + ' · 输出 ' + fmt.token(out) + tpsPart;

    strip.innerHTML =
      '<article class="cx-stat tone-primary">' +
        '<span class="cx-stat-label">总 Token</span>' +
        '<strong class="cx-stat-value">' + esc(fmt.token(tot)) + '</strong>' +
        '<span class="cx-stat-sub">' + esc(fmt.int(t.activeDays || 0)) + ' 个活跃日 · 新输入 ' + esc(fmt.token(inp)) + ' / 输出 ' + esc(fmt.token(out)) + '</span>' +
      '</article>' +
      '<article class="cx-stat tone-ok">' +
        '<span class="cx-stat-label">估算费用</span>' +
        '<strong class="cx-stat-value">' + esc(costText) + '</strong>' +
        '<span class="cx-stat-sub" title="' + esc(costNote) + '">' + esc(costNote) + '</span>' +
      '</article>' +
      '<article class="cx-stat tone-primary">' +
        '<span class="cx-stat-label">请求步数与延迟</span>' +
        '<strong class="cx-stat-value">' + esc(fmt.int(t.steps || 0)) + (ttftPart ? '<small>' + esc(ttftPart) + '</small>' : '<small>步</small>') + '</strong>' +
        '<span class="cx-stat-sub" title="' + esc(reqSub) + '">' + esc(reqSub) + '</span>' +
      '</article>' +
      '<article class="cx-stat ' + hitTone + '">' +
        '<span class="cx-stat-label">缓存命中率</span>' +
        '<strong class="cx-stat-value">' + esc(hitStr) + (cap > 0 ? '<small>' + esc(fmt.token(cap)) + '</small>' : '') + '</strong>' +
        '<span class="cx-stat-sub">' + (hitFrac != null ? '缓存读取占总输入的 ' + esc(hitStr) : '暂无输入与缓存数据') + '</span>' +
        (hitFrac != null
          ? '<div class="cx-meter ' + (hitFrac >= 0.5 ? '' : 'warn') + ' usg-stat-meter"><div class="cx-meter-track"><i style="width:' + clamp(hitFrac * 100, 0, 100).toFixed(1) + '%"></i></div></div>'
          : '') +
      '</article>';
  }

  function renderDailyChart() {
    const host = byId('usg-chart-host');
    const out = byId('usg-chart-readout');
    const meta = byId('usg-trend-meta');
    if (!host) return;
    if (usg.usageError?.kind === 'not_found') {
      mountThroughput(host, [], { readoutEl: out, height: 210, emptyText: '当前模型筛选条件下没有每日记录。' });
      if (meta) meta.textContent = '清空模型筛选后可查看完整趋势。';
      return;
    }
    const daily = usg.usage?.daily || [];
    const clipped = daily.length > 30 ? daily.slice(-30) : daily;
    if (meta) {
      meta.textContent = daily.length > 30
        ? '展示最近 30 个活跃日（共 ' + daily.length + ' 天），悬停或点击柱条查看当日明细。'
        : '悬停或点击柱条查看当日明细。';
    }
    const metric = usg.metric;
    const rows = clipped.map(d => {
      const value = metric === 'cost'
        ? (d.costUSD != null ? Number(d.costUSD) : 0)
        : metric === 'requests'
          ? Number(d.steps || 0)
          : Number(d.totalTokens || 0);
      return {
        label: String(d.date || '').length >= 10 ? String(d.date).slice(5) : String(d.date || ''),
        value,
        errorValue: 0,
        raw: d
      };
    });
    const format = metric === 'cost' ? v => fmt.usd(v) : metric === 'requests' ? v => fmt.int(v) : v => fmt.token(v);
    const totalSum = rows.reduce((s, r) => s + (Number(r.value) || 0), 0);
    const swatchCls = metric === 'cost' ? 'ok' : 'primary';
    const legendLabel = metric === 'cost' ? '区间参考费用' : metric === 'requests' ? '区间总步数' : '区间总 Token';
    const legend = '<span class="tp-legend-item"><i class="tp-swatch ' + swatchCls + '"></i>' + legendLabel + ' <b>' + esc(format(totalSum)) + '</b></span>' +
      '<span class="tp-legend-item">活跃天数 <b>' + esc(fmt.int(clipped.length)) + '</b></span>';
    const emptyText = metric === 'cost'
      ? '当前筛选条件下暂无按日计价数据。'
      : '当前时间范围内暂无按日记录。';

    mountThroughput(host, rows, {
      height: 210,
      format,
      legend,
      tone: metric === 'cost' ? 'ok' : 'primary',
      readoutEl: out,
      emptyText,
      readout: r => {
        const d = r.raw || {};
        const costPart = d.costUSD != null ? ' · 参考费用 ' + esc(fmt.usd(d.costUSD)) : '';
        return '<strong>' + esc(d.date || r.label) + '</strong> · ' +
          esc(fmt.token(d.totalTokens || 0)) + ' Token · ' +
          esc(fmt.int(d.steps || 0)) + ' 步' + costPart;
      },
      tooltip: r => {
        const d = r.raw || {};
        return '<b>' + esc(d.date || r.label) + '</b>' +
          '<div>Token：<b>' + esc(fmt.token(d.totalTokens || 0)) + '</b></div>' +
          '<div>请求步数：<b>' + esc(fmt.int(d.steps || 0)) + '</b></div>' +
          (d.costUSD != null ? '<div>参考费用：<b>' + esc(fmt.usd(d.costUSD)) + '</b></div>' : '');
      }
    });
  }

  function renderBreakdown() {
    const host = byId('usg-breakdown-host');
    if (!host) return;
    const t = usg.usage?.totals;
    if (!t || usg.usageError?.kind === 'not_found') {
      host.hidden = true;
      return;
    }
    const inp = Number(t.inputTokens || 0);
    const out = Number(t.outputTokens || 0);
    const cap = Number(t.cacheTokens || 0);
    const think = Number(t.thinkingTokens || t.reasoningTokens || 0);
    const parts = [
      { label: '新输入', value: inp, color: 'var(--primary-color)' },
      { label: '输出', value: out, color: 'var(--viz-success)' },
      { label: '缓存读取', value: cap, color: 'var(--amber-color)' }
    ];
    if (think > 0) parts.push({ label: '思考 Token', value: think, color: '#6366f1' });
    const sum = parts.reduce((s, p) => s + p.value, 0);
    if (sum <= 0) {
      host.hidden = true;
      return;
    }
    host.hidden = false;
    host.innerHTML =
      '<div class="usg-breakdown-head">' +
        '<span>Token 构成占比（输入 / 输出 / 缓存' + (think > 0 ? ' / 思考' : '') + '）</span>' +
        '<strong>合计 ' + esc(fmt.token(sum)) + '</strong>' +
      '</div>' +
      stackBarHtml(parts) +
      '<div class="cx-legend">' + parts.map(p => {
        const pct = (p.value / sum * 100).toFixed(1);
        return '<span><i style="background:' + esc(p.color) + '"></i>' + esc(p.label) + ' <b class="mono">' + esc(fmt.token(p.value)) + '</b> (' + pct + '%)</span>';
      }).join('') + '</div>';
  }

  function renderTabs() {
    const host = byId('usg-tabs-host');
    if (!host) return;
    const modelCount = usg.usageError?.kind === 'not_found' ? 0 : (usg.usage?.topModels?.length ?? null);
    const accCount = usg.attribution?.accounts
      ? usg.attribution.accounts.length
      : (usg.usage?.accounts?.length ?? null);
    const sessCount = usg.sessionsData ? filteredSessions().length : null;
    const callCount = usg.telemetry ? (usg.telemetry.recentRequests || []).length : null;
    const items = [
      { id: 'models', label: '按模型', count: modelCount },
      { id: 'accounts', label: '按账号归属', count: accCount },
      { id: 'sessions', label: '按会话', count: sessCount },
      { id: 'calls', label: '调用明细', count: callCount }
    ];
    host.innerHTML = tabsHtml(items, usg.tab, 'data-usg-tab');
  }

  function renderTabContent() {
    const panel = byId('usg-tab-panel');
    if (!panel) return;
    if (usg.tab === 'models') renderModelsTab(panel);
    else if (usg.tab === 'accounts') renderAccountsTab(panel);
    else if (usg.tab === 'sessions') renderSessionsTab(panel);
    else if (usg.tab === 'calls') renderCallsTab(panel);
  }

  function shareBarHtml(pct, muted = false) {
    const clamped = clamp(Number(pct) || 0, 0, 100);
    return '<div class="usg-share"><span class="usg-share-bar' + (muted ? ' muted-bar' : '') + '"><i style="width:' + clamped.toFixed(1) + '%"></i></span>' +
      '<span class="usg-share-pct num">' + clamped.toFixed(1) + '%</span></div>';
  }

  function renderModelsTab(panel) {
    if (usg.usageError?.kind === 'not_found') {
      panel.innerHTML = '<div class="cx-card"><div class="cx-empty"><strong>没有匹配的模型</strong>在当前时段内未找到名称包含「' + esc(usg.model) + '」的模型记录，可清空筛选词或扩大时段查看。</div></div>';
      return;
    }
    const data = usg.usage;
    if (!data) {
      panel.innerHTML = '<div class="cx-card pad"><span class="cx-skel h60"></span></div>';
      return;
    }
    const models = data.topModels || [];
    const total = Number(data.totals?.totalTokens || 0) || models.reduce((s, m) => s + Number(m.totalTokens || 0), 0);
    const rowsHtml = models.length
      ? models.map(m => {
          const share = total > 0 ? (Number(m.totalTokens || 0) / total) * 100 : 0;
          return '<tr>' +
            '<td><div class="cx-cell-title" title="' + esc(m.label) + '">' + esc(m.label || '未知模型') + '</div></td>' +
            '<td class="r mono num"><strong>' + esc(fmt.token(m.totalTokens)) + '</strong></td>' +
            '<td class="r mono num muted">' + esc(fmt.token(m.inputTokens)) + '</td>' +
            '<td class="r mono num muted">' + esc(fmt.token(m.cacheTokens)) + '</td>' +
            '<td class="r mono num muted">' + esc(fmt.token(m.outputTokens)) + '</td>' +
            '<td class="r mono num muted">' + esc(fmt.int(m.steps || 0)) + '</td>' +
            '<td class="r">' + shareBarHtml(share) + '</td>' +
          '</tr>';
        }).join('')
      : '<tr><td colspan="7"><div class="cx-empty sm"><strong>暂无模型消耗</strong>当前筛选范围内还没有记录到模型调用。</div></td></tr>';

    const sb = data.sourceBreakdown || { cli: 0, desktop: 0, legacyUnallocated: 0 };
    const sourceParts = [
      { label: 'agy CLI 终端', value: Number(sb.cli || 0), color: 'var(--primary-color)' },
      { label: 'Antigravity 桌面端', value: Number(sb.desktop || 0), color: 'var(--viz-success)' },
      { label: '历史未分来源', value: Number(sb.legacyUnallocated || 0), color: 'var(--text-quaternary)' }
    ];
    const sbTotal = sourceParts.reduce((s, p) => s + p.value, 0);
    const noteText = data.note || (data.firstUseDate ? '账本统计自 ' + data.firstUseDate + ' 起，与桌面端采用一致的记录口径。' : '');

    panel.innerHTML =
      '<div class="cx-grid main-side">' +
        '<div class="cx-card">' +
          '<div class="cx-card-head"><h3>模型消耗排行</h3><span class="faint mono">共 ' + esc(fmt.int(models.length)) + ' 个模型</span></div>' +
          '<div class="cx-card-body" style="padding-left:0;padding-right:0">' +
            '<div class="cx-table-wrap"><table class="cx-table">' +
              '<thead><tr><th>模型</th><th class="r">总 Token</th><th class="r">输入</th><th class="r">缓存读取</th><th class="r">输出</th><th class="r">步数</th><th class="r">占比</th></tr></thead>' +
              '<tbody>' + rowsHtml + '</tbody>' +
            '</table></div>' +
          '</div>' +
        '</div>' +
        '<div class="stack">' +
          '<div class="cx-card pad">' +
            '<div class="cx-eyebrow bar">SOURCE MIX</div>' +
            '<h3 class="usg-source-title">终端与桌面端占比</h3>' +
            stackBarHtml(sourceParts) +
            '<div class="usg-source-list">' +
              sourceParts.map(p => {
                const pct = sbTotal > 0 ? (p.value / sbTotal * 100).toFixed(1) : '0.0';
                return '<div class="usg-source-row">' +
                  '<span class="usg-source-name"><i class="usg-source-swatch" style="background:' + esc(p.color) + '"></i>' + esc(p.label) + '</span>' +
                  '<span class="usg-source-val num"><strong>' + esc(fmt.token(p.value)) + '</strong><span class="faint">' + pct + '%</span></span>' +
                '</div>';
              }).join('') +
            '</div>' +
          '</div>' +
          (noteText ? '<div class="cx-note">' + esc(noteText) + '</div>' : '') +
        '</div>' +
      '</div>';
  }

  function renderAccountsTab(panel) {
    if (!usg.attribution && !usg.attributionFallback) {
      panel.innerHTML = '<div class="cx-card pad"><span class="cx-skel h60"></span></div>';
      return;
    }

    if (usg.attribution) {
      const attr = usg.attribution;
      const accounts = Array.isArray(attr.accounts) ? attr.accounts : [];
      const unattr = attr.unattributed || { totalTokens: 0, requests: 0, costUSD: 0 };
      const sumTokens = accounts.reduce((s, a) => s + Number(a.totalTokens || 0), 0) + Number(unattr.totalTokens || 0);

      const parts = [];
      accounts.forEach((a, i) => {
        const val = Number(a.totalTokens || 0);
        if (val <= 0) return;
        const acc = findAccount(a.accountId) || a;
        parts.push({
          value: val,
          color: SERIES_COLORS[i % (SERIES_COLORS.length - 1)],
          label: displayEmail(acc)
        });
      });
      if (Number(unattr.totalTokens || 0) > 0) {
        parts.push({
          value: Number(unattr.totalTokens || 0),
          color: 'var(--text-quaternary)',
          label: '未归属历史调用'
        });
      }

      const legendHtml = parts.length
        ? '<div class="cx-legend">' + parts.map(p => {
            const pct = sumTokens > 0 ? (p.value / sumTokens * 100).toFixed(1) : '0.0';
            return '<span><i style="background:' + esc(p.color) + '"></i>' + esc(p.label) + ' · ' + pct + '%</span>';
          }).join('') + '</div>'
        : '';

      const rowsHtml = accounts.map(a => {
        const acc = findAccount(a.accountId) || a;
        const emailText = displayEmail(acc);
        const share = sumTokens > 0 ? (Number(a.totalTokens || 0) / sumTokens) * 100 : 0;
        const canOpen = Boolean(a.accountId);
        return '<tr' + (canOpen ? ' class="clickable" data-open-account="' + esc(a.accountId) + '"' : '') + '>' +
          '<td><div class="usg-acc-cell">' + avatarHtml({ email: acc.email || a.email, maskedEmail: acc.maskedEmail, isActive: a.isActive }, 'sm') +
            '<div class="usg-acc-meta"><span class="cx-cell-title">' + esc(emailText) + '</span>' +
            (a.isActive ? '<span class="cx-badge accent sm">当前</span>' : '') + '</div></div></td>' +
          '<td class="r mono num"><strong>' + esc(fmt.token(a.totalTokens)) + '</strong></td>' +
          '<td class="r mono num muted">' + esc(fmt.int(a.requests || 0)) + '</td>' +
          '<td class="r mono num muted">' + esc(a.costUSD != null ? fmt.usd(a.costUSD) : '—') + '</td>' +
          '<td class="muted" title="' + esc(a.lastCallAt ? fmt.date(a.lastCallAt) : '') + '">' + esc(a.lastCallAt ? fmt.rel(a.lastCallAt) : '暂无调用') + '</td>' +
          '<td class="r">' + shareBarHtml(share) + '</td>' +
        '</tr>';
      }).join('');

      const unattrShare = sumTokens > 0 ? (Number(unattr.totalTokens || 0) / sumTokens) * 100 : 0;
      const unattrRowHtml = (Number(unattr.totalTokens || 0) > 0 || Number(unattr.requests || 0) > 0)
        ? '<tr class="usg-unattr-row">' +
            '<td><div class="usg-acc-meta"><span class="cx-tag">未归属</span><span>历史 / 台账前调用</span></div></td>' +
            '<td class="r mono num"><strong>' + esc(fmt.token(unattr.totalTokens || 0)) + '</strong></td>' +
            '<td class="r mono num">' + esc(fmt.int(unattr.requests || 0)) + '</td>' +
            '<td class="r mono num">' + esc(unattr.costUSD != null ? fmt.usd(unattr.costUSD) : '—') + '</td>' +
            '<td class="faint">—</td>' +
            '<td class="r">' + shareBarHtml(unattrShare, true) + '</td>' +
          '</tr>'
        : '';

      const emptyRow = !rowsHtml && !unattrRowHtml
        ? '<tr><td colspan="6"><div class="cx-empty sm"><strong>暂无账号归属数据</strong>产生模型调用后，这里会按账号展示消耗占比。</div></td></tr>'
        : '';

      const ledgerNote = attr.ledgerSinceMs
        ? '使用台账自 ' + fmt.date(attr.ledgerSinceMs) + ' 起自动记录，此前的历史调用无法追溯归属；之后的切号与调用会自动归属到对应账号。'
        : '使用台账在发生切号与模型调用后会自动记录，此前的历史调用暂归入「未归属」统计。';

      panel.innerHTML =
        (parts.length
          ? '<div class="cx-card pad usg-attr-card">' +
              '<div class="row between wrap" style="margin-bottom:10px"><div><div class="cx-eyebrow bar">ATTRIBUTION</div><h3 class="usg-attr-title">' + esc(PERIOD_NAME[usg.period] || '当前时段') + '账号消耗归属分布</h3></div>' +
              '<span class="faint mono num">合计 ' + esc(fmt.token(sumTokens)) + ' Token</span></div>' +
              stackBarHtml(parts) + legendHtml +
            '</div>'
          : '') +
        '<div class="cx-card">' +
          '<div class="cx-card-head"><h3>按账号统计</h3><span class="faint">点击账号查看配额与调度详情</span></div>' +
          '<div class="cx-card-body" style="padding-left:0;padding-right:0">' +
            '<div class="cx-table-wrap"><table class="cx-table">' +
              '<thead><tr><th>账号</th><th class="r">总 Token</th><th class="r">请求数</th><th class="r">参考费用</th><th>最近调用</th><th class="r">占比</th></tr></thead>' +
              '<tbody>' + rowsHtml + unattrRowHtml + emptyRow + '</tbody>' +
            '</table></div>' +
          '</div>' +
        '</div>' +
        '<div class="cx-note usg-attr-note">' + esc(ledgerNote) + '</div>';
      return;
    }

    const fallbackAccounts = usg.usage?.accounts || [];
    const fallbackUnattr = Number(usg.usage?.unattributedTokens || 0);
    const total = fallbackAccounts.reduce((s, a) => s + Number(a.totalTokens || 0), 0) + fallbackUnattr;
    const rowsHtml = fallbackAccounts.map(a => {
      const matched = findAccount(a.email || a.accountScopeKey);
      const emailText = displayEmail(matched || a.email || a.accountScopeKey);
      const share = total > 0 ? (Number(a.totalTokens || 0) / total) * 100 : 0;
      const openAttr = matched?.accountId ? ' class="clickable" data-open-account="' + esc(matched.accountId) + '"' : '';
      return '<tr' + openAttr + '>' +
        '<td><div class="usg-acc-cell">' + avatarHtml(matched || { email: a.email, isActive: a.isActive }, 'sm') +
          '<div class="usg-acc-meta"><span class="cx-cell-title">' + esc(emailText) + '</span>' +
          (a.isActive ? '<span class="cx-badge accent sm">当前</span>' : '') + '</div></div></td>' +
        '<td class="r mono num"><strong>' + esc(fmt.token(a.totalTokens || 0)) + '</strong></td>' +
        '<td class="r">' + shareBarHtml(share) + '</td>' +
      '</tr>';
    }).join('');
    const unattrRow = fallbackUnattr > 0
      ? '<tr class="usg-unattr-row"><td><div class="usg-acc-meta"><span class="cx-tag">未归属</span><span>历史消耗</span></div></td>' +
        '<td class="r mono num"><strong>' + esc(fmt.token(fallbackUnattr)) + '</strong></td>' +
        '<td class="r">' + shareBarHtml(total > 0 ? (fallbackUnattr / total) * 100 : 0, true) + '</td></tr>'
      : '';

    panel.innerHTML =
      '<div class="cx-card">' +
        '<div class="cx-card-head"><h3>按账号统计</h3><span class="faint">账本汇总视图</span></div>' +
        '<div class="cx-card-body" style="padding-left:0;padding-right:0">' +
          '<div class="cx-table-wrap"><table class="cx-table">' +
            '<thead><tr><th>账号</th><th class="r">总 Token</th><th class="r">占比</th></tr></thead>' +
            '<tbody>' + (rowsHtml + unattrRow || '<tr><td colspan="3"><div class="cx-empty sm">暂无账号统计数据。</div></td></tr>') + '</tbody>' +
          '</table></div>' +
        '</div>' +
      '</div>' +
      '<div class="cx-note usg-attr-note">当前服务未启用独立归属台账，已回退显示基础账本中的账号汇总。</div>';
  }

  function renderSessionsTab(panel) {
    if (!usg.sessionsData) {
      panel.innerHTML = '<div class="cx-card pad"><span class="cx-skel h60"></span></div>';
      return;
    }
    const list = filteredSessions();
    const top = list.slice(0, 30);
    const maxTok = top.reduce((m, s) => Math.max(m, Number(s.sessionTotalTokens || 0)), 0);
    const rowsHtml = top.length
      ? top.map(s => {
          const title = s.title || s.parentTitle || (s.isSubagent ? '子代理会话 ' + (s.shortId || '') : '未命名会话 ' + (s.shortId || ''));
          const share = maxTok > 0 ? (Number(s.sessionTotalTokens || 0) / maxTok) * 100 : 0;
          return '<tr class="clickable" data-open-session="' + esc(s.sessionId) + '" data-source="' + esc(s.source || 'cli') + '">' +
            '<td>' +
              '<div class="cx-cell-title" title="' + esc(title) + '">' + (s.isSubagent ? '<span class="cx-tag" style="margin-right:6px">子代理</span>' : '') + esc(title) + '</div>' +
              '<div class="cx-cell-sub mono" title="' + esc(s.cwd || '') + '">' + esc(s.shortId || '') + (s.cwd ? ' · ' + esc(s.cwd) : '') + '</div>' +
            '</td>' +
            '<td><span class="ellipsis mono" style="display:block;max-width:170px">' + esc(s.modelLabel || s.model || '—') + '</span></td>' +
            '<td class="r"><div class="usg-share"><span class="usg-share-bar"><i style="width:' + clamp(share, 0, 100).toFixed(1) + '%"></i></span><strong class="mono num" style="min-width:58px;text-align:right">' + esc(fmt.token(s.sessionTotalTokens || 0)) + '</strong></div></td>' +
            '<td class="r mono num muted">' + esc(fmt.int(s.stepCount || 0)) + ' 步</td>' +
            '<td class="muted" title="' + esc(fmt.date(s.lastActiveAt || s.lastActiveMs)) + '">' + esc(fmt.rel(s.lastActiveAt || s.lastActiveMs)) + '</td>' +
          '</tr>';
        }).join('')
      : '<tr><td colspan="5"><div class="cx-empty sm"><strong>暂无会话记录</strong>' + esc(PERIOD_NAME[usg.period] || '当前时段') + '内没有活跃的 CLI 会话。</div></td></tr>';

    panel.innerHTML =
      '<div class="cx-card">' +
        '<div class="cx-card-head"><h3>会话用量排行</h3><span class="faint">按累计 Token 降序，点击打开会话检查抽屉</span></div>' +
        '<div class="cx-card-body" style="padding-left:0;padding-right:0">' +
          '<div class="cx-table-wrap"><table class="cx-table">' +
            '<thead><tr><th>标题与目录</th><th>模型</th><th class="r">累计 Token</th><th class="r">步数</th><th>最近活动</th></tr></thead>' +
            '<tbody>' + rowsHtml + '</tbody>' +
          '</table></div>' +
        '</div>' +
        (list.length > 0
          ? '<div class="cx-card-foot"><span class="faint mono">' + (list.length > 30 ? '显示前 30 个会话，共匹配 ' + list.length + ' 个' : '共 ' + list.length + ' 个会话') + '</span>' +
            '<button class="cx-btn sm ghost" type="button" data-route="sessions">前往会话页查看全部 →</button></div>'
          : '') +
      '</div>';
  }

  function renderCallsTab(panel) {
    if (!usg.telemetry) {
      panel.innerHTML = '<div class="cx-card pad"><span class="cx-skel h60"></span></div>';
      return;
    }
    panel.innerHTML =
      '<div class="usg-calls-bar">' +
        '<div class="cx-search">' + icon('search') +
          '<input id="usg-calls-search" class="cx-input sm" type="search" placeholder="搜索会话、模型、调用 ID 或报错…" value="' + esc(usg.callsSearch) + '" autocomplete="off">' +
        '</div>' +
        segHtml([{ id: 'all', label: '全部' }, { id: 'ok', label: '正常' }, { id: 'err', label: '异常' }], usg.callsStatus, 'data-usg-call-status', 'sm') +
        '<span id="usg-calls-count" class="usg-calls-count"></span>' +
      '</div>' +
      '<div class="cx-card">' +
        '<div class="cx-card-body" style="padding:0">' +
          '<div class="cx-table-wrap"><table class="cx-table">' +
            '<thead><tr><th>时间</th><th>所属会话与模型</th><th>状态</th><th class="r">Token / 缓存</th><th class="r">首字 / 速度</th><th class="r">费用</th></tr></thead>' +
            '<tbody id="usg-calls-body"></tbody>' +
          '</table></div>' +
        '</div>' +
      '</div>';

    const input = byId('usg-calls-search');
    if (input) {
      input.oninput = debounce(() => {
        usg.callsSearch = input.value;
        renderCallsRows();
      }, 150);
    }
    renderCallsRows();
  }

  function renderCallsRows() {
    const tbody = byId('usg-calls-body');
    const countEl = byId('usg-calls-count');
    if (!tbody) return;
    const all = usg.telemetry?.recentRequests || [];
    const rows = filteredCalls();
    if (countEl) countEl.textContent = '近 7 天记录 · 显示 ' + rows.length + ' / ' + all.length + ' 条';
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="6"><div class="cx-empty sm"><strong>暂无匹配的调用</strong>尝试切换状态筛选或清空搜索词。</div></td></tr>';
      return;
    }
    tbody.innerHTML = rows.map((c, idx) => {
      const isErr = c.outcomeStatus === 'error' || Boolean(c.error);
      const ts = c.timestamp || c.createdAt;
      const title = c.sessionTitle || (c.sessionId ? '会话 ' + c.sessionId.slice(0, 8) : '未命名会话');
      const cacheSub = c.cacheReadPct != null ? '缓存 ' + c.cacheReadPct + '%' : ('缓存 ' + fmt.token(c.cacheReadTokens || 0));
      const ttftText = c.ttftSec != null ? fmt.sec(c.ttftSec) : '—';
      const tpsText = c.tps != null ? fmt.tps(c.tps) : '—';
      return '<tr class="clickable" data-usg-call-idx="' + idx + '">' +
        '<td><div>' + esc(fmt.shortDate(ts)) + '</div><div class="cx-cell-sub mono num">' + esc(fmt.clock(ts)) + '</div></td>' +
        '<td>' +
          '<div class="cx-cell-title" title="' + esc(title) + '">' + esc(title) + '</div>' +
          '<div class="cx-cell-sub mono">' + esc(c.modelLabel || '未知模型') + (c.agentRole && c.agentRole !== 'main' ? ' · 子代理' : '') + '</div>' +
        '</td>' +
        '<td><span class="cx-badge dot ' + (isErr ? 'bad' : 'ok') + '">' + (isErr ? '异常' : '正常') + '</span></td>' +
        '<td class="r mono num"><div><strong>' + esc(fmt.token(c.totalTokens)) + '</strong></div><div class="cx-cell-sub">' + esc(cacheSub) + '</div></td>' +
        '<td class="r mono num"><div>' + esc(ttftText) + '</div><div class="cx-cell-sub">' + esc(tpsText) + '</div></td>' +
        '<td class="r mono num">' + esc(c.costUSD != null ? fmt.usd(c.costUSD) : '—') + '</td>' +
      '</tr>';
    }).join('');
  }

  function openCallDrawer(call) {
    const isErr = call.outcomeStatus === 'error' || Boolean(call.error);
    const ts = call.createdAt || call.timestamp;
    const sourceLabel = call.source === 'desktop' ? 'Antigravity 桌面端' : 'agy CLI 终端';
    const roleLabel = call.agentRole && call.agentRole !== 'main' ? '子代理 (' + call.agentRole + ')' : '主会话';
    const bodyHtml =
      '<div class="usg-drawer-strip">' +
        '<article class="cx-stat tone-primary"><span class="cx-stat-label">模型</span><strong class="cx-stat-value sm" title="' + esc(call.modelLabel || '') + '">' + esc(call.modelLabel || '未知模型') + '</strong></article>' +
        '<article class="cx-stat ' + (isErr ? 'tone-bad' : 'tone-ok') + '"><span class="cx-stat-label">调用状态</span><strong class="cx-stat-value sm">' + (isErr ? '异常' : '正常') + '</strong></article>' +
        '<article class="cx-stat tone-primary"><span class="cx-stat-label">总 Token</span><strong class="cx-stat-value sm">' + esc(fmt.token(call.totalTokens)) + '</strong><span class="cx-stat-sub">输入 ' + esc(fmt.token(call.inputTokens)) + ' · 输出 ' + esc(fmt.token(call.outputTokens)) + '</span></article>' +
        '<article class="cx-stat tone-ok"><span class="cx-stat-label">参考费用</span><strong class="cx-stat-value sm">' + esc(call.costUSD != null ? fmt.usd(call.costUSD) : '—') + '</strong><span class="cx-stat-sub">' + (call.tps != null ? esc(fmt.tps(call.tps)) : '无速度记录') + '</span></article>' +
      '</div>' +
      '<div class="cx-card pad"><dl class="cx-kv">' +
        '<dt>调用 ID</dt><dd><span class="usg-copy-inline"><code>' + esc(call.callId || '—') + '</code>' +
          (call.callId ? '<button type="button" class="cx-icon-btn sm" id="usg-copy-callid" title="复制调用 ID">' + icon('copy') + '</button>' : '') + '</span></dd>' +
        '<dt>发生时间</dt><dd class="mono num">' + esc(fmt.date(ts)) + '</dd>' +
        '<dt>来源与角色</dt><dd>' + esc(sourceLabel + ' · ' + roleLabel) + '</dd>' +
        '<dt>新输入 Token</dt><dd class="mono num">' + esc(fmt.int(call.inputTokens || 0)) + '</dd>' +
        '<dt>缓存读取</dt><dd class="mono num">' + esc(fmt.int(call.cacheReadTokens || 0)) + (call.cacheReadPct != null ? '（' + esc(call.cacheReadPct) + '%）' : '') + '</dd>' +
        '<dt>输出 Token</dt><dd class="mono num">' + esc(fmt.int(call.outputTokens || 0)) + '</dd>' +
        '<dt>首字延迟 (TTFT)</dt><dd class="mono num">' + esc(call.ttftSec != null ? fmt.sec(call.ttftSec) : '—') + '</dd>' +
        '<dt>流式 / 总耗时</dt><dd class="mono num">' + esc(call.streamingSec != null ? fmt.sec(call.streamingSec) : '—') + ' / ' + esc(call.durationSec != null ? fmt.sec(call.durationSec) : '—') + '</dd>' +
        '<dt>生成速度</dt><dd class="mono num">' + esc(call.tps != null ? fmt.tps(call.tps) : '—') + '</dd>' +
      '</dl></div>' +
      (call.error ? '<div class="stack tight"><div class="cx-eyebrow bar">ERROR DETAIL</div><pre class="usg-err-pre">' + esc(call.error) + '</pre></div>' : '');

    const footHtml =
      '<button type="button" class="cx-btn" id="usg-call-close">关闭</button>' +
      (call.sessionId ? '<button type="button" class="cx-btn primary" id="usg-call-open-session">打开所属会话</button>' : '');

    drawer.open({
      eyebrow: 'CALL INSPECTOR · ' + (call.modelLabel || '模型调用'),
      title: call.sessionTitle || (call.sessionId ? '会话 ' + call.sessionId.slice(0, 8) : '单次调用'),
      body: bodyHtml,
      foot: footHtml
    });

    const copyBtn = byId('usg-copy-callid');
    if (copyBtn) copyBtn.onclick = () => copyText(call.callId, '已复制调用 ID。');
    const closeBtn = byId('usg-call-close');
    if (closeBtn) closeBtn.onclick = () => drawer.close();
    const openBtn = byId('usg-call-open-session');
    if (openBtn) {
      openBtn.onclick = () => {
        if (hooks.openSession) hooks.openSession(call.sessionId, call.source || 'cli');
        else { drawer.close(); navigate('sessions', { id: call.sessionId }); }
      };
    }
  }

  registerCommands([
    { id: 'usg-models', title: '用量 · 按模型分析', hint: '洞察', run: () => navigate('usage', { tab: 'models' }) },
    { id: 'usg-accounts', title: '用量 · 按账号归属', hint: '洞察', run: () => navigate('usage', { tab: 'accounts' }) },
    { id: 'usg-calls', title: '用量 · 调用明细', hint: '洞察', run: () => navigate('usage', { tab: 'calls' }) }
  ]);

  definePage('usage', {
    title: '用量分析',
    group: '洞察',
    mount,
    show(params) {
      if (params?.period && PERIOD_NAME[params.period] && params.period !== usg.period) {
        usg.period = params.period;
        localStorage.setItem('agy-console-usage-period', usg.period);
      }
      setActiveIn(usg.root, 'data-usg-period', usg.period);
      if (params?.tab && TABS.includes(params.tab)) {
        usg.tab = params.tab;
      }
      renderTabs();
      renderTabContent();
      void loadUsage(false);
      if (!usg.telemetry) void loadTelemetry(false);
      if (usg.tab === 'accounts') void loadAttribution(false);
      else if (usg.tab === 'sessions') void loadUsageSessions(false);
    }
  });
})();
