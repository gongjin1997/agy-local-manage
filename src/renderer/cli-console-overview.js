/* ==========================================================================
   总览 Dashboard（Ambient + Hero 判词/LiveWire + 4 StatTiles + ThroughputChart + 凭据健康/运行参数 + 快捷入口）
   ========================================================================== */
(() => {
  const ov = {
    root: null,
    windowMin: Number(localStorage.getItem('agy-console-home-window')) || 180,
    metric: 'requests',
    telemetry: null,
    today: null,
    forecast: null,
    runtime: null,
    timer: null
  };

  const WIN_LABELS = { 60: '1 小时', 180: '3 小时', 1440: '24 小时', 10080: '7 天' };
  const winName = () => WIN_LABELS[ov.windowMin] || (ov.windowMin + ' 分钟');

  function mount(root) {
    ov.root = root;
    root.innerHTML =
      '<div class="db-page">' +
        '<div class="db-ambient" aria-hidden="true"><span class="db-wash"></span><span class="db-grid-wash"></span></div>' +

        /* 1. Hero + Floating Telemetry Panel + LiveWire */
        '<section class="db-hero">' +
          '<div class="db-hero-copy" id="db-hero-copy">' +
            '<h1 class="db-hero-title">正在连接<span class="db-hero-dot" style="color:var(--text-quaternary)">.</span></h1>' +
            '<p class="db-hero-meta">正在读取 agy CLI 状态与遥测数据…</p>' +
          '</div>' +
          '<div class="db-hero-panel" id="db-hero-panel">' +
            '<div class="db-panel-top"><span class="db-panel-label">模型调用吞吐</span><span class="db-live-pill"><i></i>LIVE</span></div>' +
            '<strong class="db-hero-figure">—</strong>' +
            '<span class="db-hero-sub">正在汇总时间窗口…</span>' +
          '</div>' +
          '<div class="db-hero-wire" id="db-hero-wire"></div>' +
        '</section>' +

        /* 2. 4-Column StatTiles */
        '<section class="cx-stat-strip" id="db-stats" aria-label="关键运行指标">' +
          Array(4).fill('<article class="cx-stat"><span class="cx-skel w40"></span><span class="cx-skel h24 w60"></span></article>').join('') +
        '</section>' +

        /* 3. Alerts banner (if any) */
        '<section class="cx-section" id="db-alerts-sec" hidden>' +
          '<div class="cx-section-head"><div><span class="cx-eyebrow bar">ALERTS</span><h2>需要处理</h2></div><span class="faint mono" id="db-alerts-meta" style="font-size:12px"></span></div>' +
          '<div class="cx-card" id="db-alerts"></div>' +
        '</section>' +

        /* 4. ThroughputChart */
        '<section class="cx-section">' +
          '<div class="cx-section-head">' +
            '<div><span class="cx-eyebrow bar">TRAFFIC</span><h2>实时请求与吞吐分布</h2></div>' +
            '<div class="row wrap">' +
              segHtml([{ id: 'requests', label: '调用次数' }, { id: 'tokens', label: 'Token' }, { id: 'cost', label: '费用' }], ov.metric, 'data-db-metric', 'sm') +
              segHtml([{ id: 60, label: '1h' }, { id: 180, label: '3h' }, { id: 1440, label: '24h' }, { id: 10080, label: '7d' }], ov.windowMin, 'data-db-win', 'sm') +
            '</div>' +
          '</div>' +
          '<div class="db-panel">' +
            '<div class="cx-readout" id="db-tp-readout">等待流量数据…</div>' +
            '<div id="db-tp-chart"></div>' +
          '</div>' +
        '</section>' +

        /* 5. Two-column Detail Grid: Active Account & Fleet Health | Routing Decision & Runtime Specs */
        '<section class="cx-grid c2">' +
          '<div class="db-panel" id="db-fleet-panel"></div>' +
          '<div class="db-panel" id="db-runtime-panel"></div>' +
        '</section>' +

        /* 6. Quick Action CTA Cards */
        '<section class="cx-section">' +
          '<div class="cx-section-head"><div><span class="cx-eyebrow bar">WORKSPACE</span><h2>快捷入口</h2></div></div>' +
          '<div class="db-cta-grid">' +
            ctaCard('#accounts', '账号凭据', '配额余量、验活与多账号管理', '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/>') +
            ctaCard('#routing', '路由调度', '优先级阶梯、预约切换与恢复时间线', '<circle cx="6" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7"/><path d="M6 9v12"/>') +
            ctaCard('#usage', '用量分析', '按账号归属、模型消耗与参考费用', '<path d="M3 3v18h18"/><path d="M18 17V9M13 17V5M8 17v-3"/>') +
            ctaCard('#sessions', '会话监控', '实时上下文水位、轮次与导出清理', '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>') +
            ctaCard('#models', '配置管理', 'settings.json 双模编辑、Diff 与回滚', '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>') +
            ctaCard('#logs', '实时日志', 'SSE 审计事件流与近期模型调用明细', '<path d="M4 6h16M4 12h16M4 18h10"/>') +
          '</div>' +
        '</section>' +
      '</div>';

    root.addEventListener('click', e => {
      const w = e.target.closest('[data-db-win]');
      if (w) {
        ov.windowMin = Number(w.dataset.dbWin);
        localStorage.setItem('agy-console-home-window', String(ov.windowMin));
        setActiveIn(root, 'data-db-win', ov.windowMin);
        void loadActivity();
        return;
      }
      const m = e.target.closest('[data-db-metric]');
      if (m) {
        ov.metric = m.dataset.dbMetric;
        setActiveIn(root, 'data-db-metric', ov.metric);
        renderThroughput();
        return;
      }
      const sw = e.target.closest('[data-home-switch]');
      if (sw) { e.preventDefault(); void actions.schedule(sw.dataset.homeSwitch, { btn: sw, reason: '总览调度建议' }); return; }
      const cancel = e.target.closest('[data-home-cancel]');
      if (cancel) { e.preventDefault(); void actions.cancelPending(cancel); return; }
      const rf = e.target.closest('[data-home-refresh-acc]');
      if (rf) { e.preventDefault(); void actions.refresh(rf.dataset.homeRefreshAcc, rf).then(loadForecast); }
    });

    bus.on('data:overview', () => { if (state.page === 'overview') renderAll(); });
    bus.on('data:routing', () => { if (state.page === 'overview') renderAll(); });
    bus.on('data:alerts', () => { if (state.page === 'overview') renderAlerts(); });
    bus.on('live', () => { if (state.page === 'overview') renderHero(); });
    bus.on('mask', () => { if (state.page === 'overview') renderAll(); });
    bus.on('header:refresh', page => { if (page === 'overview') { void loadActivity(); void loadForecast(); void loadRuntime(); } });
    const soon = debounce(() => { if (state.page === 'overview') { void loadActivity(); void loadForecast(); } }, 1500);
    bus.on('sse:sessions-changed', soon);
    bus.on('sse:accounts-changed', soon);
  }

  function ctaCard(href, title, sub, svgBody) {
    return '<a class="db-cta-card" href="' + href + '">' +
      '<span class="db-cta-icon"><svg viewBox="0 0 24 24">' + svgBody + '</svg></span>' +
      '<span class="db-cta-title">' + esc(title) + '<span class="db-cta-sub">' + esc(sub) + '</span></span>' +
      '<span class="db-cta-arr" aria-hidden="true">→</span></a>';
  }

  async function loadActivity() {
    try {
      const [tele, today] = await Promise.all([
        api('/api/telemetry/live?window=' + ov.windowMin),
        ov.today && Date.now() - ov.today._at < 60000 ? Promise.resolve(ov.today) : api('/api/usage?period=today&source=cli').then(r => ({ ...r, _at: Date.now() }))
      ]);
      ov.telemetry = tele;
      ov.today = today;
    } catch {}
    if (state.page === 'overview') { renderHero(); renderStats(); renderThroughput(); }
  }

  async function loadForecast() {
    try { ov.forecast = await api('/api/insights/forecast'); } catch { ov.forecast = null; }
    if (state.page === 'overview') { renderHero(); renderFleetPanel(); }
  }

  async function loadRuntime() {
    try { ov.runtime = await api('/api/runtime'); } catch {}
    if (state.page === 'overview') { renderHero(); renderRuntimePanel(); }
  }

  function forecastFor(accountId) {
    const hit = (ov.forecast?.accounts || []).find(a => a.accountId === accountId);
    if (hit) return hit.windows || [];
    const r = state.data.routing;
    if (r?.forecast && (!r.forecast.accountId || r.forecast.accountId === accountId)) return r.forecast.windows || [];
    return [];
  }

  function renderAll() {
    renderHero();
    renderStats();
    renderAlerts();
    renderThroughput();
    renderFleetPanel();
    renderRuntimePanel();
  }

  function renderHero() {
    const copyEl = byId('db-hero-copy');
    const panelEl = byId('db-hero-panel');
    const wireEl = byId('db-hero-wire');
    if (!copyEl || !panelEl) return;
    const acc = activeAccount();
    const r = state.data.routing;
    const d = r?.decision || {};
    const pending = r?.pendingSwitch;
    const busyN = r?.busy?.processCount ?? state.data.overview?.runningProcesses?.length ?? 0;
    const tele = ov.telemetry;
    const sum = tele?.summary || {};
    const alive = (sum.requests || 0) > 0 || (tele?.inFlight?.activeSessionCount || 0) > 0;

    let verdict = '运行正常';
    let dotColor = 'var(--viz-success)';
    if (!acc) { verdict = '尚未登录'; dotColor = 'var(--text-quaternary)'; }
    else if (pending) { verdict = '已预约切换'; dotColor = 'var(--primary-color)'; }
    else if (d.action === 'wait' || acc.healthState === 'exhausted') { verdict = '配额耗尽'; dotColor = 'var(--viz-failure)'; }
    else if (d.action === 'switch') { verdict = '建议切换'; dotColor = 'var(--amber-color)'; }
    else if (acc.healthState === 'warning') { verdict = '余量偏低'; dotColor = 'var(--amber-color)'; }

    const ver = ov.runtime?.version ? 'agy v' + ov.runtime.version : 'agy CLI';
    const metaParts = [ver, state.sseConnected ? '实时已连接' : '连接中'];
    if (acc) metaParts.push(displayEmail(acc));
    if (busyN > 0) metaParts.push(busyN + ' 个运行进程');

    const fc = acc ? forecastFor(acc.accountId) : [];
    const risky = fc.filter(w => w.exhaustBeforeReset && w.etaExhaustAt).sort((a, b) => toMs(a.etaExhaustAt) - toMs(b.etaExhaustAt))[0];
    let desc = '';
    if (pending) {
      desc = '已预约切换到 ' + displayEmail(pending) + '，' + (busyN > 0 ? '等待当前 ' + busyN + ' 个 agy 进程全部退出后自动生效。' : '即将生效。');
    } else if (d.action === 'switch' && d.target) {
      desc = d.reason || ('建议切换到 ' + displayEmail(d.target));
    } else if (risky) {
      desc = '按当前消耗速率，' + (risky.label || risky.key) + ' 预计 ' + fmt.shortDate(risky.etaExhaustAt) + ' 耗尽，早于重置时间。';
    } else if (d.reason) {
      desc = d.reason;
    }

    let primaryCta = '<a class="db-primary-pill" href="#accounts">管理账号凭据</a>';
    if (pending) {
      primaryCta = '<button class="db-primary-pill" type="button" data-home-cancel>取消预约切换</button>';
    } else if (d.action === 'switch' && d.target) {
      primaryCta = '<button class="db-primary-pill" type="button" data-home-switch="' + esc(d.target.accountId) + '">' + (busyN > 0 ? '预约切换到 ' : '立即切换到 ') + esc(displayEmail(d.target).split('@')[0]) + '</button>';
    }

    copyEl.innerHTML =
      '<h1 class="db-hero-title">' + esc(verdict) + '<span class="db-hero-dot' + (alive ? ' live' : '') + '" style="color:' + dotColor + '">.</span></h1>' +
      '<p class="db-hero-meta">' + esc(metaParts.join(' · ')) + '</p>' +
      (desc ? '<p class="db-hero-desc">' + esc(desc) + '</p>' : '') +
      '<div class="db-hero-actions">' + primaryCta +
        '<a class="db-ghost-link" href="#logs">查看实时日志 <span class="arr" aria-hidden="true">→</span></a>' +
      '</div>';

    const reqTotal = Number(sum.requests || 0);
    const reqErr = Number(sum.errors || 0);
    const reqOk = Math.max(0, reqTotal - reqErr);
    panelEl.innerHTML =
      '<div class="db-panel-top"><span class="db-panel-label">近 ' + esc(winName()) + ' 调用</span>' +
        '<span class="db-live-pill"><i></i>' + (alive ? 'LIVE' : 'IDLE') + '</span></div>' +
      '<strong class="db-hero-figure">' + esc(fmt.int(reqTotal)) + '</strong>' +
      '<span class="db-hero-sub">Token ' + esc(fmt.token(sum.totalTokens || 0)) + ' · 今日参考费用 ' + esc(ov.today?.referenceCostUSD != null ? fmt.usd(ov.today.referenceCostUSD) : '—') + '</span>' +
      (reqTotal > 0
        ? '<div class="db-ratio-bar" aria-hidden="true">' +
            (reqOk > 0 ? '<span class="db-ratio-seg ok" style="flex-grow:' + reqOk + '"></span>' : '') +
            (reqErr > 0 ? '<span class="db-ratio-seg bad" style="flex-grow:' + reqErr + '"></span>' : '') +
          '</div>'
        : '') +
      '<div class="db-hero-split">' +
        '<span class="db-split-item"><i class="tp-swatch ok"></i>成功 <b>' + esc(fmt.int(reqOk)) + '</b></span>' +
        '<span class="db-split-item"><i class="tp-swatch bad"></i>异常 <b>' + esc(fmt.int(reqErr)) + '</b></span>' +
        '<span class="db-split-item">均速 <b>' + esc(sum.avgTps != null ? Math.round(sum.avgTps) + ' tok/s' : '—') + '</b></span>' +
        '<span class="db-split-item">缓存 <b>' + esc(sum.cacheHitPct != null ? sum.cacheHitPct + '%' : '—') + '</b></span>' +
      '</div>';

    if (wireEl) {
      const pts = (tele?.buckets || []).map(b => Number(b.totalTokens || b.requests || 0));
      wireEl.innerHTML = liveWireHtml(pts, { live: alive, ariaLabel: '近 ' + winName() + ' 实时吞吐曲线' });
    }
  }

  function renderStats() {
    const host = byId('db-stats');
    if (!host) return;
    const accs = availableAccounts();
    const acc = activeAccount();
    const healthy = accs.filter(a => !a.disabled && a.healthState === 'healthy').length;
    const sum = ov.telemetry?.summary || {};
    const inFlight = ov.telemetry?.inFlight || {};
    const r = state.data.routing;
    const availPct = r?.decision?.activeAvailablePct;
    const availTone = availPct == null ? '' : availPct <= 10 ? 'tone-bad' : availPct <= 30 ? 'tone-warn' : 'tone-ok';
    const rate = sum.successRatePct;
    const rateTone = rate == null ? '' : rate >= 95 ? 'tone-ok' : rate >= 80 ? 'tone-warn' : 'tone-bad';
    const modeName = { manual: '手动', assist: '建议', auto: '自动' }[r?.policy?.mode] || '建议';

    const miniMeter = (pct, cls) => '<div class="cx-meter ' + cls + '" style="margin-top:auto;padding-top:4px"><div class="cx-meter-track"><i style="width:' + clamp(pct || 0, 0, 100).toFixed(1) + '%"></i></div></div>';

    host.innerHTML =
      '<article class="cx-stat ' + availTone + '">' +
        '<span class="cx-stat-label">当前账号主池可用度</span>' +
        '<strong class="cx-stat-value">' + esc(availPct != null ? Math.round(availPct) + '%' : '—') + '</strong>' +
        '<span class="cx-stat-sub">' + esc(acc ? displayEmail(acc) : '未登录') + '</span>' +
        (availPct != null ? miniMeter(availPct, availPct <= 10 ? 'bad' : availPct <= 30 ? 'warn' : '') : '') +
      '</article>' +
      '<article class="cx-stat ' + rateTone + '">' +
        '<span class="cx-stat-label">调用成功率（' + esc(winName()) + '）</span>' +
        '<strong class="cx-stat-value">' + esc(rate != null ? rate + '%' : '—') + '</strong>' +
        '<span class="cx-stat-sub">首字延迟 ' + esc(sum.avgTtftSec != null ? sum.avgTtftSec + ' s' : '—') + '</span>' +
        (rate != null ? miniMeter(rate, rate < 80 ? 'bad' : rate < 95 ? 'warn' : '') : '') +
      '</article>' +
      '<article class="cx-stat tone-primary">' +
        '<span class="cx-stat-label">健康账号 / 账号池</span>' +
        '<strong class="cx-stat-value">' + esc(healthy + ' / ' + accs.length) + '</strong>' +
        '<span class="cx-stat-sub">后台巡检自动刷新</span>' +
        (accs.length ? miniMeter((healthy / accs.length) * 100, healthy === 0 ? 'bad' : '') : '') +
      '</article>' +
      '<article class="cx-stat">' +
        '<span class="cx-stat-label">活跃会话 / 调度模式</span>' +
        '<strong class="cx-stat-value">' + esc(String(inFlight.activeSessionCount || 0)) + '<small>· ' + esc(modeName) + '</small></strong>' +
        '<span class="cx-stat-sub">' + esc((r?.busy?.processCount || 0) ? r.busy.processCount + ' 个进程占锁（自动预约）' : '切号空闲可立即执行') + '</span>' +
      '</article>';
  }

  function renderAlerts() {
    const sec = byId('db-alerts-sec');
    if (!sec) return;
    const items = state.data.alerts?.items || [];
    sec.hidden = items.length === 0;
    if (!items.length) return;
    byId('db-alerts').innerHTML = alertsHtml(items, { limit: 5 });
    const crit = items.filter(i => i.level === 'critical').length;
    setText('db-alerts-meta', items.length + ' 项提醒' + (crit ? ' · ' + crit + ' 项紧急' : ''));
  }

  function renderThroughput() {
    const host = byId('db-tp-chart');
    const readout = byId('db-tp-readout');
    if (!host) return;
    const buckets = ov.telemetry?.buckets || [];
    const m = ov.metric;
    const rows = buckets.map(b => {
      if (m === 'tokens') return { label: b.label, value: Number(b.totalTokens || 0), errorValue: 0, raw: b };
      if (m === 'cost') return { label: b.label, value: Number(b.costUSD || 0), errorValue: 0, raw: b };
      return { label: b.label, value: Number(b.success || 0), errorValue: Number(b.error || 0), raw: b };
    });
    const format = v => m === 'cost' ? fmt.usd(v) : m === 'tokens' ? fmt.token(v) : fmt.int(v);
    const sum = ov.telemetry?.summary || {};
    const legend = m === 'requests'
      ? '<span class="tp-legend-item"><i class="tp-swatch ok"></i>成功 <b>' + esc(fmt.int(Math.max(0, (sum.requests || 0) - (sum.errors || 0)))) + '</b></span>' +
        '<span class="tp-legend-item"><i class="tp-swatch bad"></i>异常 <b>' + esc(fmt.int(sum.errors || 0)) + '</b></span>'
      : '<span class="tp-legend-item"><i class="tp-swatch ok"></i>窗口合计 <b>' + esc(m === 'cost' ? fmt.usd(sum.costUSD || 0) : fmt.token(sum.totalTokens || 0)) + '</b></span>';
    mountThroughput(host, rows, {
      height: 208,
      format,
      legend,
      tone: 'ok',
      readoutEl: readout,
      readout: r => '<strong>' + esc(r.label) + '</strong> · 调用 ' + esc(fmt.int(r.raw.requests)) + ' 次 · Token ' + esc(fmt.token(r.raw.totalTokens)) +
        (r.raw.costUSD > 0 ? ' · ' + esc(fmt.usd(r.raw.costUSD)) : '') + (r.raw.avgTps ? ' · ' + esc(Math.round(r.raw.avgTps)) + ' tok/s' : ''),
      tooltip: r => '<b>' + esc(r.label) + '</b>' +
        '<div>调用：<b>' + esc(fmt.int(r.raw.requests)) + '</b>（异常 ' + esc(fmt.int(r.raw.error || 0)) + '）</div>' +
        '<div>Token：<b>' + esc(fmt.token(r.raw.totalTokens)) + '</b></div>' +
        (r.raw.costUSD > 0 ? '<div>参考费用：<b>' + esc(fmt.usd(r.raw.costUSD)) + '</b></div>' : '')
    });
  }

  function renderFleetPanel() {
    const host = byId('db-fleet-panel');
    if (!host) return;
    const accs = availableAccounts();
    const acc = activeAccount();
    const counts = { ok: 0, warn: 0, bad: 0, off: 0 };
    for (const a of accs) {
      if (a.disabled) counts.off++;
      else if (a.healthState === 'healthy') counts.ok++;
      else if (a.healthState === 'warning' || a.healthState === 'cooldown') counts.warn++;
      else counts.bad++;
    }
    const wins = acc ? quotaWindows(acc) : [];
    const fc = acc ? forecastFor(acc.accountId) : [];
    const fcMap = Object.fromEntries(fc.map(w => [w.key, w]));

    host.innerHTML =
      '<div class="db-panel-head">' +
        '<div><span class="cx-eyebrow bar">CREDENTIALS</span><h3 class="db-panel-title" style="margin-top:4px">当前账号额度与舰队健康</h3></div>' +
        (acc ? '<button class="cx-btn sm" type="button" data-home-refresh-acc="' + esc(acc.accountId) + '">' + icon('refresh') + '刷新</button>' : '') +
      '</div>' +
      (acc
        ? '<div class="db-quota-grid">' + wins.map(w => meterHtml(w, { forecast: fcMap[w.key] || null })).join('') + '</div>'
        : '<div class="cx-empty sm">未检测到当前登录账号</div>') +
      '<div style="padding-top:12px;border-top:1px solid var(--border-color);display:flex;flex-direction:column;gap:10px">' +
        '<div class="row between"><span class="faint mono" style="font-size:11px">VAULT PULSE · ' + accs.length + ' 个账号</span><a class="cx-link" href="#accounts">查看全部 →</a></div>' +
        vaultPulseHtml(accs) +
        (accs.length
          ? '<div class="db-health-bar">' +
              (counts.ok ? '<span class="db-health-seg ok" style="flex-grow:' + counts.ok + '"></span>' : '') +
              (counts.warn ? '<span class="db-health-seg warn" style="flex-grow:' + counts.warn + '"></span>' : '') +
              (counts.bad ? '<span class="db-health-seg bad" style="flex-grow:' + counts.bad + '"></span>' : '') +
              (counts.off ? '<span class="db-health-seg off" style="flex-grow:' + counts.off + '"></span>' : '') +
            '</div>' +
            '<div class="row wrap" style="gap:14px;font-size:12px;color:var(--text-secondary)">' +
              '<span><i class="cx-dot ok"></i> 健康 <b class="mono">' + counts.ok + '</b></span>' +
              '<span><i class="cx-dot warn"></i> 偏低/冷却 <b class="mono">' + counts.warn + '</b></span>' +
              '<span><i class="cx-dot bad"></i> 耗尽 <b class="mono">' + counts.bad + '</b></span>' +
              '<span><i class="cx-dot"></i> 停用 <b class="mono">' + counts.off + '</b></span>' +
            '</div>'
          : '') +
      '</div>';
  }

  function renderRuntimePanel() {
    const host = byId('db-runtime-panel');
    if (!host) return;
    const r = state.data.routing;
    const pol = r?.policy || {};
    const busy = r?.busy || {};
    const stratLabel = { balanced: '综合评分均衡', 'fill-first': '优先级优先', 'round-robin': '轮换调度' }[pol.strategy] || '综合评分均衡';
    const modeLabel = { manual: '手动', assist: '建议', auto: '自动' }[pol.mode] || '建议';
    const nextAct = r?.nextRefresh?.activeAt;
    const pending = r?.pendingSwitch;

    host.innerHTML =
      '<div class="db-panel-head">' +
        '<div><span class="cx-eyebrow bar">RUNTIME</span><h3 class="db-panel-title" style="margin-top:4px">调度参数与切号守卫</h3></div>' +
        '<a class="cx-link" href="#routing">调度配置 →</a>' +
      '</div>' +
      '<dl class="cx-kv">' +
        '<dt>调度策略</dt><dd>' + esc(modeLabel + ' · ' + stratLabel) + '</dd>' +
        '<dt>触发阈值 / 驻留</dt><dd class="mono">' + esc((pol.switchBelowPct ?? 10) + '% · ' + (pol.minDwellMinutes ?? 15) + ' 分钟') + '</dd>' +
        '<dt>预约切换队列</dt><dd>' + (pending ? '<span class="cx-badge accent sm">' + esc(displayEmail(pending)) + '</span>' : '无预约') + '</dd>' +
        '<dt>下次自动巡检</dt><dd class="mono">' + (nextAct ? '<span data-countdown="' + esc(new Date(nextAct).toISOString()) + '">' + esc(fmt.until(nextAct)) + '</span>' : '—') + '</dd>' +
        '<dt>agy 版本</dt><dd class="mono">' + esc(ov.runtime?.version || '—') + '</dd>' +
      '</dl>' +
      '<div class="db-toggle-list">' +
        '<span class="db-toggle-pill ' + (pol.autoRefresh?.enabled !== false ? 'on' : '') + '">后台巡检 <b>' + (pol.autoRefresh?.enabled !== false ? 'ON' : 'OFF') + '</b></span>' +
        '<span class="db-toggle-pill ' + (pol.deferWhenBusy !== false ? 'on' : '') + '">忙碌预约 <b>' + (pol.deferWhenBusy !== false ? 'ON' : 'OFF') + '</b></span>' +
        '<span class="db-toggle-pill ' + ((busy.processCount || 0) > 0 ? 'warn' : 'on') + '">切号锁 <b>' + ((busy.processCount || 0) > 0 ? busy.processCount + ' 进程' : '空闲') + '</b></span>' +
        '<span class="db-toggle-pill ' + (ov.runtime?.adapter?.statusLineConfigured ? 'on' : '') + '">状态栏 <b>' + (ov.runtime?.adapter?.statusLineConfigured ? 'ON' : 'OFF') + '</b></span>' +
      '</div>';
  }

  definePage('overview', {
    title: '总览',
    group: '监控',
    mount,
    show() {
      renderAll();
      void loadActivity();
      void loadForecast();
      void loadRuntime();
      clearInterval(ov.timer);
      ov.timer = setInterval(() => { if (!document.hidden && state.page === 'overview') void loadActivity(); }, 30000);
    },
    hide() { clearInterval(ov.timer); ov.timer = null; }
  });
})();
