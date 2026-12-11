/* 调度页：策略、候选账号、额度预测与历史记录。 */

const STRATEGY_META = {
  balanced: { label: '均衡', help: '按所选额度池的剩余额度和优先级综合评分。' },
  'fill-first': { label: '优先级优先', help: '先用优先级最高的账号，直到它低于阈值。' },
  'round-robin': { label: '轮换', help: '优先选择最久没有用过的账号。' }
};
const WINDOW_META = { both: '5H 和 7D', '5h': '只看 5H', '7d': '只看 7D' };
const DECISION_META = {
  applied: { label: '已切换', tone: 'good' },
  scheduled: { label: '已预约', tone: 'accent' },
  recommend: { label: '建议切换', tone: 'accent' },
  cancelled: { label: '已取消', tone: '' },
  detected: { label: '检测到变更', tone: '' },
  failed: { label: '失败', tone: 'critical' },
  blocked: { label: '未执行', tone: 'warning' },
  refreshed: { label: '手动检查', tone: '' }
};
const LEDGER_SOURCE = { switch: '面板切换', detected: '检测到', bootstrap: '启动时' };
const routingView = { dirty: false, historyTab: 'decisions' };

function segRadio(name, options, value) {
  return html`<div class="seg-radio" role="radiogroup">${options.map(([key, label]) => html`<label><input type="radio" name="${name}" value="${key}"${attrIf('checked', value === key)}><span>${label}</span></label>`)}</div>`;
}

function renderPolicyForm(policy) {
  const p = policy || {};
  const ar = p.autoRefresh || {};
  return html`<form data-form="routing-policy" id="policy-form" data-input="policy-dirty" class="stack-lg">
    <div class="field">
      <span class="field-label">调度模式</span>
      ${segRadio('mode', Object.entries(MODE_META).map(([key, meta]) => [key, meta.label]), p.mode)}
      <span class="field-help">${MODE_META[p.mode]?.help || ''}</span>
    </div>
    <div class="form-grid">
      <label class="field"><span class="field-label">选择策略</span>
        <select name="strategy">${Object.entries(STRATEGY_META).map(([key, meta]) => html`<option value="${key}"${attrIf('selected', p.strategy === key)}>${meta.label}</option>`)}</select>
        <span class="field-help">${STRATEGY_META[p.strategy]?.help || ''}</span>
      </label>
      <label class="field"><span class="field-label">看哪个额度池</span>
        <select name="pool">${Object.entries(POOL_LABELS).map(([key, label]) => html`<option value="${key}"${attrIf('selected', p.pool === key)}>${label}</option>`)}</select>
        <span class="field-help">按你主要使用的模型选择；选「任一」时取两个池中较高的一个。</span>
      </label>
      <label class="field"><span class="field-label">看哪个时间窗口</span>
        <select name="window">${Object.entries(WINDOW_META).map(([key, label]) => html`<option value="${key}"${attrIf('selected', p.window === key)}>${label}</option>`)}</select>
      </label>
      <label class="field"><span class="field-label">切换阈值</span>
        <span class="inline-input"><input name="switchBelowPct" type="number" min="1" max="95" value="${p.switchBelowPct}" required> %</span>
        <span class="field-help">当前账号剩余额度不高于这个比例时，建议或执行切换。</span>
      </label>
      <label class="field"><span class="field-label">最短停留</span>
        <span class="inline-input"><input name="minDwellMinutes" type="number" min="0" max="1440" value="${p.minDwellMinutes}" required> 分钟</span>
        <span class="field-help">切换到一个账号后，至少用这么久才会再自动切换（额度用尽时除外）。</span>
      </label>
      <label class="field"><span class="field-label">排除标签</span>
        <input name="excludeTags" value="${(p.excludeTags || []).join(', ')}" placeholder="例如：备用, 测试">
        <span class="field-help">带这些标签的账号不会被调度选中。</span>
      </label>
      <label class="toggle span-2"><input type="checkbox" name="deferWhenBusy"${attrIf('checked', p.deferWhenBusy)}><span class="track"></span><span>agy 运行时先预约，等进程退出再切换</span></label>
    </div>
    <div class="stack">
      <span class="field-label">自动刷新额度</span>
      <label class="toggle"><input type="checkbox" name="autoRefreshEnabled"${attrIf('checked', ar.enabled)}><span class="track"></span><span>定时读取官方额度</span></label>
      <div class="row wrap">
        <label class="inline-input">当前账号每 <input name="activeEveryMin" type="number" min="5" max="240" value="${ar.activeEveryMin}"> 分钟</label>
        <label class="inline-input">其他账号每 <input name="allEveryMin" type="number" min="15" max="1440" value="${ar.allEveryMin}"> 分钟</label>
      </div>
      <span class="field-help">其他账号在独立环境里读取，每次只刷新一个最久没更新的账号。</span>
    </div>
    <div class="form-actions">
      <span id="policy-dirty-note"></span>
      <button type="button" class="btn" data-action="policy-reset">还原</button>
      <button type="submit" class="btn primary"${busyAttrs('routing:policy')}>保存策略</button>
    </div>
  </form>`;
}
function readPolicyForm(form) {
  const data = new FormData(form);
  return {
    mode: String(data.get('mode') || 'assist'),
    strategy: String(data.get('strategy') || 'balanced'),
    pool: String(data.get('pool') || 'gemini'),
    window: String(data.get('window') || 'both'),
    switchBelowPct: Number(data.get('switchBelowPct')),
    minDwellMinutes: Number(data.get('minDwellMinutes')),
    deferWhenBusy: data.get('deferWhenBusy') === 'on',
    excludeTags: String(data.get('excludeTags') || '').split(/[,，]+/).map(tag => tag.trim()).filter(Boolean),
    autoRefresh: {
      enabled: data.get('autoRefreshEnabled') === 'on',
      activeEveryMin: Number(data.get('activeEveryMin')),
      allEveryMin: Number(data.get('allEveryMin'))
    }
  };
}

function renderRoutingStatus() {
  const routing = currentRouting();
  if (!routing) return '';
  const next = routing.nextRefresh || {};
  const busy = routing.busy || { processCount: 0, processes: [] };
  return html`<div class="card-body"><dl class="kv">
    <dt>调度检查</dt><dd>${routing.running ? html`<span class="row">${toneIcon('good')}每分钟检查一次</span>` : html`<span class="row">${toneIcon('muted')}未运行</span>`}</dd>
    <dt>上次检查</dt><dd>${routing.lastTickAt ? fmtRelative(routing.lastTickAt) : '尚未检查'}</dd>
    <dt>当前账号额度</dt><dd>${next.activeAt ? `${fmtRelative(next.activeAt)}自动刷新` : '未开启自动刷新'}</dd>
    <dt>其他账号额度</dt><dd>${next.nextAccountAt ? `${fmtRelative(next.nextAccountAt)}刷新下一个` : '—'}</dd>
    <dt>agy 进程</dt><dd>${busy.processCount ? `${busy.processCount} 个运行中` : '没有运行'}</dd>
    <dt>使用记录</dt><dd>${routing.ledgerSinceMs ? `从 ${fmtClock(routing.ledgerSinceMs)} 开始记录` : '尚无记录'}</dd>
  </dl></div>`;
}

function renderCandidates() {
  const routing = currentRouting();
  const decision = routing?.decision;
  const ov = currentOverview();
  if (!decision) return '';
  const active = ov?.accounts?.find(acc => acc.isActive);
  const policy = routing.policy || {};
  const rows = decision.candidates || [];
  if (!active && !rows.length) return html`<div class="empty"><p>保存账号后，这里会列出可切换的候选账号。</p></div>`;
  const canNow = ov?.canSwitch !== false;
  const pct = value => (value === null || value === undefined ? '—' : `${fmtPctValue(value)}%`);
  return html`<div class="table-wrap"><table class="table responsive">
    <thead><tr><th>账号</th><th class="num" title="${POOL_LABELS[policy.pool] || ''} · ${WINDOW_META[policy.window] || ''}">可用</th><th class="num">评分</th><th class="right"><span class="sr-only">操作</span></th></tr></thead>
    <tbody>
      ${active ? html`<tr class="is-active">
        <td data-label="账号"><div class="acct-cell">
          <div class="acct-email">${active.email}<span class="badge" data-tone="solid">当前</span></div>
          <div class="acct-sub">${healthBadge(active)}</div>
        </div></td>
        <td data-label="可用" class="num">${pct(decision.activeAvailablePct)}</td>
        <td data-label="评分" class="num">${decision.activeScore ?? '—'}</td>
        <td class="actions"></td>
      </tr>` : ''}
      ${rows.map((row, index) => html`<tr class="${row.eligible ? '' : 'is-dim'}">
        <td data-label="账号"><div class="acct-cell">
          <div class="acct-email"><a href="#/routing" data-action="open-account" data-id="${row.accountId}">${row.email}</a>${row.eligible && index === 0 && decision.action === 'switch' ? html`<span class="badge" data-tone="accent">推荐</span>` : ''}</div>
          <div class="acct-sub">${row.eligible ? html`<span class="badge" data-tone="good">${icon('check')}可切换</span>` : row.why}</div>
        </div></td>
        <td data-label="可用" class="num">${pct(row.availablePct)}</td>
        <td data-label="评分" class="num">${row.eligible ? row.score : '—'}</td>
        <td class="actions">${row.eligible ? html`<button type="button" class="btn sm" data-action="switch" data-id="${row.accountId}"${busyAttrs(`switch:${row.accountId}`)}>${icon('swap')}${canNow ? '切换' : '预约'}</button>` : ''}</td>
      </tr>`)}
    </tbody>
  </table></div>`;
}

function forecastVerdict(win) {
  if (win.remainingPct === null || win.remainingPct === undefined) return html`<span class="muted">暂无数据</span>`;
  if (win.exhaustBeforeReset === true) return html`<span class="badge" data-tone="warning">${icon('alert')}重置前会用完</span>`;
  if (win.burnPctPerHour) return html`<span class="badge" data-tone="good">${icon('check')}能撑到重置</span>`;
  return html`<span class="muted small">${win.sampleCount > 1 ? '额度没有下降' : '采样不足'}</span>`;
}
function renderForecastTable(account) {
  return html`<div class="table-wrap"><table class="table">
    <thead><tr><th>窗口</th><th class="num">剩余</th><th class="num hide-sm">每小时消耗</th><th class="hide-sm">预计用完</th><th>重置时间</th><th>判断</th></tr></thead>
    <tbody>${account.windows.map(win => html`<tr>
      <td>${win.label}</td>
      <td class="num">${win.remainingPct === null || win.remainingPct === undefined ? '—' : `${fmtPctValue(win.remainingPct)}%`}</td>
      <td class="num hide-sm">${win.burnPctPerHour ? `${win.burnPctPerHour}%` : '—'}</td>
      <td class="nowrap hide-sm">${win.etaExhaustAt ? fmtClock(win.etaExhaustAt) : '—'}</td>
      <td class="nowrap">${win.resetAt ? fmtClock(win.resetAt) : '—'}</td>
      <td>${forecastVerdict(win)}${win.confidence === 'low' ? html` <span class="muted small">样本较少</span>` : ''}</td>
    </tr>`)}</tbody>
  </table></div>`;
}
function renderForecast() {
  const entry = peekResource('forecast');
  if (!entry?.data && entry?.error) return html`<div class="error-box"><span class="error-text">${entry.error.message}</span><button type="button" class="btn sm" data-action="routing-reload" data-what="forecast">重试</button></div>`;
  if (!entry?.data) return html`<div class="card-body"><span class="skeleton"></span><span class="skeleton w-60"></span></div>`;
  const accounts = (entry.data.accounts || []).slice().sort((a, b) => Number(b.isActive) - Number(a.isActive));
  if (!accounts.length) return html`<div class="empty"><p>还没有账号的额度采样。</p></div>`;
  const [first, ...others] = accounts;
  return html`<div class="card-body stack-lg">
    <div class="stack"><div class="row"><strong>${first.email}</strong>${first.isActive ? html`<span class="badge" data-tone="solid">当前</span>` : ''}<span class="muted small">${first.quotaUpdatedAtMs ? `额度更新于 ${fmtRelative(first.quotaUpdatedAtMs)}` : ''}</span></div>${renderForecastTable(first)}</div>
    ${others.length ? html`<details><summary class="muted">其他 ${others.length} 个账号</summary><div class="stack-lg" style="margin-top:12px">${others.map(acc => html`<div class="stack"><div class="row"><strong>${acc.email}</strong><span class="muted small">${acc.quotaUpdatedAtMs ? `额度更新于 ${fmtRelative(acc.quotaUpdatedAtMs)}` : '尚未读取额度'}</span></div>${renderForecastTable(acc)}</div>`)}</div></details>` : ''}
    <p class="muted small">消耗速度根据本次重置周期内的额度采样估算，样本越多越可靠。</p>
  </div>`;
}

function renderHistory() {
  const entry = peekResource('routing-history');
  const tabs = html`<div class="subtabs" role="tablist" style="padding:0 16px">
    <button type="button" role="tab" data-action="history-tab" data-tab="decisions" aria-selected="${ariaBool(routingView.historyTab === 'decisions')}">调度记录</button>
    <button type="button" role="tab" data-action="history-tab" data-tab="ledger" aria-selected="${ariaBool(routingView.historyTab === 'ledger')}">账号使用区间</button>
  </div>`;
  if (!entry?.data && entry?.error) return html`${tabs}<div class="error-box"><span class="error-text">${entry.error.message}</span><button type="button" class="btn sm" data-action="routing-reload" data-what="routing-history">重试</button></div>`;
  if (!entry?.data) return html`${tabs}<div class="card-body"><span class="skeleton"></span><span class="skeleton w-60"></span></div>`;
  if (routingView.historyTab === 'ledger') {
    const rows = entry.data.ledger || [];
    return html`${tabs}${rows.length ? html`<div class="timeline">${rows.map(row => html`<div class="tl-item">
      <span class="tl-time">${fmtClock(row.startMs)}</span>
      <div class="tl-main">
        <div class="tl-head"><strong>${row.email || row.accountId}</strong><span class="badge">${LEDGER_SOURCE[row.source] || row.source}</span>${row.endMs ? '' : html`<span class="badge" data-tone="solid">使用中</span>`}</div>
        <div class="tl-text">${row.endMs ? `到 ${fmtClock(row.endMs)}，共 ${fmtSpan(row.endMs - row.startMs)}` : `已使用 ${fmtSpan(Date.now() - row.startMs)}`}</div>
      </div>
    </div>`)}</div>` : html`<div class="empty"><p>还没有账号使用记录。</p></div>`}`;
  }
  const rows = entry.data.decisions || [];
  return html`${tabs}${rows.length ? html`<div class="timeline">${rows.map((row) => {
    const meta = DECISION_META[row.kind] || { label: row.kind, tone: '' };
    return html`<div class="tl-item">
      <span class="tl-time" title="${fmtDateTime(row.ts)}">${fmtClock(row.ts)}</span>
      <div class="tl-main">
        <div class="tl-head"><span class="badge" data-tone="${meta.tone}">${meta.label}</span>${row.toEmail ? html`<span class="break">${row.fromEmail ? `${row.fromEmail} → ` : ''}${row.toEmail}</span>` : ''}</div>
        ${row.reason ? html`<div class="tl-text">${row.reason}</div>` : ''}
        ${row.detail ? html`<div class="tl-text">${row.detail}</div>` : ''}
      </div>
    </div>`;
  })}</div>` : html`<div class="empty"><p>还没有调度记录。</p></div>`}`;
}

function loadRoutingExtras(force = false) {
  loadResource('forecast', () => api.get('/api/insights/forecast'), { ttl: 60000, force }).catch(() => {});
  loadResource('routing-history', () => api.get('/api/routing/history', { limit: 100 }), { ttl: 30000, force }).catch(() => {});
}

defineActions({
  'routing-run': () => runTask('routing:run', async () => {
    const out = await api.post('/api/routing/run');
    if (out.overview) applyOverview(out.overview);
    const { overview, ...routing } = out;
    applyRoutingState(routing);
    loadRoutingExtras(true);
  }, { success: '已完成一次调度检查。' }),
  'policy-reset': () => {
    routingView.dirty = false;
    // The markup may equal the last render while the inputs hold edits.
    forgetRendered($('#rt-policy'));
    renderCurrentPage();
  },
  'history-tab': (el) => {
    routingView.historyTab = el.dataset.tab;
    renderCurrentPage();
  },
  'routing-reload': el => loadResource(el.dataset.what, el.dataset.what === 'forecast'
    ? () => api.get('/api/insights/forecast')
    : () => api.get('/api/routing/history', { limit: 100 }), { force: true }).catch(() => {})
});
defineForms({
  'routing-policy': (form) => {
    if (!form.reportValidity()) return;
    return runTask('routing:policy', async () => {
      const out = await api.post('/api/routing/policy', readPolicyForm(form));
      routingView.dirty = false;
      applyRoutingState(out);
    }, { success: '调度策略已保存。' });
  }
});
defineInputs({
  'policy-dirty': () => {
    if (routingView.dirty) return;
    routingView.dirty = true;
    patch($('#policy-dirty-note'), html`<span class="dirty-note">${icon('edit')}有未保存的修改</span>`);
  }
});

definePage('routing', {
  title: '调度',
  mount(view) {
    routingView.dirty = false;
    patch(view, html`<div class="page">
      <div class="page-head">
        <div><h1>调度</h1><p>根据额度自动或半自动地在已保存账号之间切换。</p></div>
        <div class="page-actions"><button type="button" class="btn" data-action="routing-run" id="routing-run">${icon('play')}立即检查</button></div>
      </div>
      <div class="split">
        <section class="card" id="rt-decision" aria-label="切换建议"></section>
        <section class="card" aria-labelledby="rt-status-title"><div class="card-head"><h2 id="rt-status-title">运行状态</h2></div><div id="rt-status"></div></section>
      </div>
      <div class="split">
        <section class="card" aria-labelledby="rt-policy-title"><div class="card-head"><h2 id="rt-policy-title">调度策略</h2></div><div class="card-body" id="rt-policy"></div></section>
        <section class="card" aria-labelledby="rt-cand-title"><div class="card-head"><div><h2 id="rt-cand-title">候选账号</h2><div class="card-sub" id="rt-cand-sub">按当前策略排序</div></div></div><div class="card-body flush" id="rt-candidates"></div></section>
      </div>
      <section class="card" aria-labelledby="rt-forecast-title"><div class="card-head"><h2 id="rt-forecast-title">额度预测</h2></div><div id="rt-forecast"></div></section>
      <section class="card" aria-labelledby="rt-history-title"><div class="card-head"><h2 id="rt-history-title">历史</h2></div><div class="card-body flush" id="rt-history"></div></section>
    </div>`);
    loadRoutingExtras();
    this.render();
  },
  render() {
    const routing = currentRouting();
    patch($('#rt-decision'), renderDecision());
    patch($('#rt-status'), renderRoutingStatus());
    if (!routingView.dirty && routing?.policy) patch($('#rt-policy'), renderPolicyForm(routing.policy));
    const policy = routing?.policy;
    patch($('#rt-cand-sub'), policy ? `按当前策略排序 · ${POOL_LABELS[policy.pool] || ''} · ${WINDOW_META[policy.window] || ''}` : '按当前策略排序');
    patch($('#rt-candidates'), renderCandidates());
    patch($('#rt-forecast'), renderForecast());
    patch($('#rt-history'), renderHistory());
    const run = $('#routing-run');
    if (run) {
      run.disabled = isBusy('routing:run');
      if (run.disabled) run.setAttribute('aria-busy', 'true');
      else run.removeAttribute('aria-busy');
    }
  },
  onServerEvent(name) {
    if (name === 'routing-changed' || name === 'accounts-changed') {
      invalidateResources('forecast');
      invalidateResources('routing-history');
      loadRoutingExtras();
    }
  }
});
