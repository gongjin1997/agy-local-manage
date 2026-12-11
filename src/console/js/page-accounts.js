/* 账号页：当前登录、切换建议、提醒、已保存账号与添加账号。 */

const HEALTH_META = {
  healthy: { label: '充足', tone: 'good' },
  warning: { label: '偏低', tone: 'warning' },
  exhausted: { label: '用尽', tone: 'critical' },
  cooldown: { label: '冷却中', tone: 'info' },
  disabled: { label: '已停用', tone: 'muted' },
  unknown: { label: '暂无额度', tone: 'muted' }
};
const MODE_META = {
  manual: { label: '手动', help: '只提示，不预约也不切换。' },
  assist: { label: '辅助', help: '给出切换建议，由你确认。' },
  auto: { label: '自动', help: '额度低于阈值时自动切换；agy 运行中会等它退出。' }
};
const accountsView = { query: '', filter: 'all', sort: 'smart', selected: new Set() };

function currentOverview() {
  return store.state?.overview || null;
}
function currentRouting() {
  return store.state?.routing || null;
}
function findAccount(accountId) {
  return currentOverview()?.accounts?.find(acc => acc.accountId === accountId) || null;
}
function candidateIndex() {
  const map = new Map();
  (currentRouting()?.decision?.candidates || []).forEach((candidate, index) => map.set(candidate.accountId, { ...candidate, index }));
  return map;
}
function healthBadge(account) {
  const meta = HEALTH_META[account.healthState] || HEALTH_META.unknown;
  const tone = meta.tone === 'muted' ? '' : meta.tone === 'info' ? 'accent' : meta.tone;
  return html`<span class="badge" data-tone="${tone}">${icon(TONE_ICONS[meta.tone])}${meta.label}</span>`;
}
function accountBadges(account) {
  return html`${account.isActive ? html`<span class="badge" data-tone="solid">当前</span>` : ''}
    ${account.tierName ? html`<span class="badge">${account.tierName}</span>` : ''}
    ${!account.hasCredential ? html`<span class="badge" data-tone="warning">${icon('alert')}未保存凭据</span>` : ''}
    ${account.lastVerifyOk === false ? html`<span class="badge" data-tone="critical" data-tip="${account.lastVerifyMessage || '上次验证未通过'}">${icon('error')}凭据异常</span>` : ''}`;
}
function quotaUpdatedText(account) {
  const ms = toMs(account?.quota?.updatedAtMs);
  return ms ? `额度更新于 ${fmtRelative(ms)}` : '尚未读取额度';
}
function processRows() {
  const busy = currentRouting()?.busy;
  if (busy && Array.isArray(busy.processes)) return busy.processes;
  return (currentOverview()?.runningProcesses || []).map(proc => ({ ...proc, session: null }));
}

// ===== 操作 =====
/** Switches now when no agy process runs; otherwise books the switch for when they exit. */
async function switchToAccount(accountId) {
  const target = findAccount(accountId);
  if (!target) return;
  if (currentOverview()?.canSwitch === false) return scheduleSwitchTo(accountId);
  await runTask(`switch:${accountId}`, async () => {
    try {
      const out = await api.post('/api/accounts/switch', { accountId });
      applyOverview(out);
      refreshState({ soon: true });
      toast(`已切换到 ${target.email}。之后启动的 agy 会使用这个账号。`, 'good');
    } catch (err) {
      if (err?.code !== 'AGY_RUNNING') throw err;
      refreshState();
      const ok = await confirmAction({
        title: 'agy 正在运行',
        message: err.message,
        detail: '可以先预约，等所有 agy 进程退出后自动切换。',
        confirmLabel: '预约切换'
      });
      if (ok) await requestScheduledSwitch(accountId);
    }
  });
}
async function requestScheduledSwitch(accountId) {
  const target = findAccount(accountId);
  const out = await api.post('/api/routing/schedule', { accountId });
  applyRoutingState(out.state);
  applyOverview(out.overview);
  refreshState({ soon: true });
  toast(out.applied
    ? `已切换到 ${target?.email || '目标账号'}。`
    : `已预约切换到 ${target?.email || '目标账号'}，agy 进程全部退出后执行。`, 'good');
}
function scheduleSwitchTo(accountId) {
  return runTask(`switch:${accountId}`, () => requestScheduledSwitch(accountId));
}
function cancelScheduledSwitch() {
  return runTask('routing:cancel', async () => {
    const out = await api.post('/api/routing/cancel');
    applyRoutingState(out);
    toast('已取消预约切换。', 'good');
  });
}
function refreshAccountQuota(accountId) {
  const active = currentOverview()?.activeAccountId;
  const key = `refresh:${!accountId || accountId === active ? 'active' : accountId}`;
  return runTask(key, async () => {
    const out = await api.post('/api/accounts/refresh', accountId ? { accountId } : {});
    applyOverview(out);
    refreshState({ soon: true });
    return out;
  }, { success: '额度已更新。' });
}
function refreshAllQuotas() {
  const ids = (currentOverview()?.accounts || []).filter(acc => acc.hasCredential && !acc.disabled).map(acc => acc.accountId);
  if (!ids.length) return toast('没有可以刷新的账号。', 'warning');
  return runTask('refresh:all', async () => {
    const out = await api.post('/api/accounts/batch', { action: 'refresh', accountIds: ids });
    applyOverview(out.overview);
    refreshState({ soon: true });
    toast(out.failed ? `已刷新 ${out.succeeded}/${out.total} 个账号，${out.failed} 个未完成。` : `已刷新 ${out.total} 个账号的额度。`, out.failed ? 'warning' : 'good');
  });
}
function importCurrentAccount() {
  return runTask('import-current', async () => {
    const out = await api.post('/api/accounts/import-current');
    applyOverview(out);
    refreshState({ soon: true });
  }, { success: '已保存当前登录账号。' });
}
function verifyAccountCredential(accountId) {
  return runTask(`verify:${accountId}`, async () => {
    const out = await api.post('/api/accounts/verify', { accountId });
    applyOverview(out.overview);
    toast(out.verified ? `${out.email} 的凭据有效。` : `${out.email}：${out.message}`, out.verified ? 'good' : 'warning');
  });
}
async function removeSavedAccount(accountId) {
  const account = findAccount(accountId);
  if (!account) return;
  const ok = await confirmAction({
    title: '移除这个账号？',
    message: `将从账号库中删除 ${account.email} 的登录凭据。`,
    detail: '之后需要重新登录才能再切换到它。',
    confirmLabel: '移除',
    danger: true
  });
  if (!ok) return;
  await runTask(`remove:${accountId}`, async () => {
    const out = await api.post('/api/accounts/remove', { accountId });
    accountsView.selected.delete(accountId);
    applyOverview(out);
    refreshState({ soon: true });
  }, { success: '账号已移除。' });
}
function exportAccountToDesktop(accountId) {
  return runTask(`export:${accountId}`, () => api.post('/api/accounts/desktop/export', { accountId }), { success: '已复制到桌面端账号库。' });
}
function updateAccountSettings(accountId, patch, success = '设置已保存。') {
  return runTask(`policy:${accountId}`, async () => {
    const out = await api.post('/api/accounts/policy', { accountId, ...patch });
    applyOverview(out);
    refreshState({ soon: true });
    return out;
  }, { success });
}
function setRoutingMode(mode) {
  if (currentRouting()?.policy?.mode === mode) return;
  return runTask('routing:policy', async () => {
    const out = await api.post('/api/routing/policy', { mode });
    applyRoutingState(out);
    toast(`调度模式已改为「${MODE_META[mode].label}」。`, 'good');
  });
}
function runAlertAction(alert) {
  const action = alert?.action;
  if (!action) return;
  if (action.kind === 'schedule' && action.accountId) return switchToAccount(action.accountId);
  if (action.kind === 'refresh') return refreshAccountQuota(action.accountId);
  if (action.kind === 'open-account' && action.accountId) return openAccountDialog(action.accountId);
  if (action.kind === 'import-current') return importCurrentAccount();
  return navigate('routing');
}

// ===== 当前账号 =====
function renderHero() {
  const ov = currentOverview();
  const active = ov?.accounts?.find(acc => acc.isActive) || null;
  if (!active) {
    return html`<div class="hero">
      <div class="empty">
        <div class="empty-title">未检测到 agy 登录</div>
        <p>在终端运行 <code>agy</code> 完成 Google 登录，或者在这里添加账号后切换过去。</p>
        <div class="row wrap">
          <button type="button" class="btn primary" data-action="add-account">${icon('plus')}添加账号</button>
          <button type="button" class="btn" data-action="refresh-state">${icon('refresh')}重新检测</button>
        </div>
      </div>
    </div>`;
  }
  const procs = processRows();
  const refreshKey = 'refresh:active';
  return html`<div class="hero">
    <div class="hero-head">
      <div class="hero-title">
        <div class="row wrap"><span class="badge" data-tone="solid">当前登录</span>${healthBadge(active)}${active.tierName ? html`<span class="badge">${active.tierName}</span>` : ''}</div>
        <div class="hero-email">${active.email}</div>
        <div class="hero-meta">${active.name ? html`<span>${active.name}</span><span>·</span>` : ''}<span data-tip="${toMs(active.quota?.updatedAtMs) ? fmtDateTime(active.quota.updatedAtMs) : ''}">${quotaUpdatedText(active)}</span></div>
      </div>
      <div class="row">
        <button type="button" class="btn sm" data-action="refresh-quota" data-id="${active.accountId}"${busyAttrs(refreshKey)}>${icon('refresh')}刷新额度</button>
        <button type="button" class="btn sm ghost" data-action="open-account" data-id="${active.accountId}">详情</button>
      </div>
    </div>
    ${ov.currentAccountSaved ? '' : html`<div class="banner" data-tone="warning">
      ${toneIcon('warning')}
      <div class="banner-body"><div class="banner-title">当前登录还没有保存</div><div class="banner-text">保存后才能在切换到其他账号之后再切回来。</div></div>
      <div class="banner-actions"><button type="button" class="btn sm primary" data-action="import-current"${busyAttrs('import-current')}>保存当前账号</button></div>
    </div>`}
    ${quotaMeters(active)}
    <div class="hero-foot">
      <span class="proc-state">${procs.length
        ? html`${toneIcon('warning')}${procs.length} 个 agy 进程正在运行，切换会等它们退出`
        : html`${toneIcon('good')}agy 没有在运行，可以随时切换`}</span>
      ${procs.length ? html`<button type="button" class="btn xs ghost" data-action="toggle-procs">${accountsView.showProcs ? '收起' : '查看进程'}</button>` : ''}
    </div>
    ${procs.length && accountsView.showProcs ? html`<div class="proc-list">${procs.map(proc => html`<div class="proc-item">
      <span class="mono">PID ${proc.pid}</span>
      <span class="grow break">${proc.session?.title || basename(proc.cwd) || proc.name || 'agy'}</span>
      ${proc.cwd ? html`<span class="muted small ellipsis" title="${proc.cwd}">${basename(proc.cwd)}</span>` : ''}
      ${proc.idleMinutes !== null && proc.idleMinutes !== undefined ? html`<span class="muted small nowrap">空闲 ${proc.idleMinutes} 分钟</span>` : ''}
    </div>`)}</div>` : ''}
  </div>`;
}

// ===== 切换建议 =====
function renderDecision() {
  const ov = currentOverview();
  const routing = currentRouting();
  if (!routing) return html`<div class="decision"><span class="skeleton w-60"></span><span class="skeleton"></span></div>`;
  const decision = routing.decision || {};
  const pending = routing.pendingSwitch;
  const busyCount = routing.busy?.processCount ?? (ov?.runningProcesses || []).length;
  const policy = routing.policy || {};
  let body;
  if (pending) {
    body = html`<div class="decision-kicker">${toneIcon('info')}已预约切换</div>
      <div class="decision-title">${pending.email}</div>
      <p class="decision-text">${busyCount ? `等待 ${busyCount} 个 agy 进程退出后执行。` : '马上执行。'}预约于 ${fmtClock(pending.requestedAtMs)}。</p>
      ${pending.reason ? html`<p class="decision-text">${pending.reason}</p>` : ''}
      <div class="decision-actions"><button type="button" class="btn sm" data-action="cancel-pending"${busyAttrs('routing:cancel')}>取消预约</button></div>`;
  } else if (decision.action === 'switch' && decision.target) {
    const target = findAccount(decision.target.accountId);
    const canNow = ov?.canSwitch !== false;
    body = html`<div class="decision-kicker">${toneIcon(decision.blockedBy === 'mode' ? 'warning' : 'info')}建议切换</div>
      <div class="decision-title">${decision.target.email}</div>
      <p class="decision-text">${decision.reason}</p>
      ${decision.reasons?.length > 1 ? html`<ul class="decision-reasons">${decision.reasons.slice(1).map(text => html`<li>${text}</li>`)}</ul>` : ''}
      <div class="decision-actions">
        <button type="button" class="btn sm primary" data-action="switch" data-id="${decision.target.accountId}"${busyAttrs(`switch:${decision.target.accountId}`)}>${icon('swap')}${canNow ? '立即切换' : '预约切换'}</button>
        ${target ? html`<button type="button" class="btn sm ghost" data-action="open-account" data-id="${target.accountId}">查看账号</button>` : ''}
      </div>`;
  } else if (decision.action === 'wait') {
    body = html`<div class="decision-kicker">${toneIcon('warning')}暂时没有可切换的账号</div>
      <div class="decision-title">${decision.recoveryAt ? `最早 ${fmtClock(decision.recoveryAt)} 恢复` : '等待额度恢复'}</div>
      <p class="decision-text">${decision.reason}</p>
      <div class="decision-actions"><button type="button" class="btn sm" data-action="add-account">${icon('plus')}添加账号</button></div>`;
  } else if (decision.action === 'stay') {
    body = html`<div class="decision-kicker">${toneIcon('good')}不需要切换</div>
      <div class="decision-title">当前账号可以继续使用</div>
      <p class="decision-text">${decision.reason}</p>`;
  } else {
    body = html`<div class="decision-kicker">${toneIcon('muted')}暂无建议</div>
      <p class="decision-text">${decision.reason || '登录 agy 并保存账号后，这里会给出切换建议。'}</p>`;
  }
  const mode = policy.mode || 'assist';
  return html`<div class="decision">
    ${body}
    <div class="mode-row">
      <div class="seg sm" role="group" aria-label="调度模式">${Object.entries(MODE_META).map(([key, meta]) => html`<button type="button" data-action="set-mode" data-mode="${key}" aria-pressed="${ariaBool(mode === key)}" title="${meta.help}"${attrIf('disabled', isBusy('routing:policy'))}>${meta.label}</button>`)}</div>
      <span>阈值 ${policy.switchBelowPct ?? 10}% · <a href="#/routing">调度设置</a></span>
    </div>
  </div>`;
}

// ===== 提醒 =====
// The hero card already shows an unsaved login and the quota age; a switch
// suggestion already sits in the decision card unless it is critical.
const HIDDEN_ALERTS = new Set(['current-unsaved', 'quota-stale']);
function visibleAlerts() {
  const routing = currentRouting();
  return (routing?.alerts || []).filter(item => !HIDDEN_ALERTS.has(item.id)
    && !(item.action?.kind === 'schedule' && routing?.decision?.action === 'switch' && item.level !== 'critical'));
}
function renderAlerts() {
  const items = visibleAlerts();
  if (!items.length) return '';
  const toneOf = level => (level === 'critical' ? 'critical' : level === 'warning' ? 'warning' : 'info');
  return html`<div class="alerts">${items.map((item, index) => html`<div class="alert-item">
    ${toneIcon(toneOf(item.level))}
    <div class="alert-body"><div class="alert-title">${item.title}</div><div class="alert-detail">${item.detail}</div></div>
    ${item.action ? html`<button type="button" class="btn sm" data-action="alert-action" data-index="${index}">${item.action.label}</button>` : ''}
  </div>`)}</div>`;
}
// ===== 账号列表 =====
function filterAccounts(accounts, candidates) {
  const query = accountsView.query.trim().toLowerCase();
  return accounts.filter((acc) => {
    if (query) {
      const text = [acc.email, acc.name, acc.note, ...(acc.tags || [])].join(' ').toLowerCase();
      if (!text.includes(query)) return false;
    }
    if (accountsView.filter === 'ready') return acc.isActive || candidates.get(acc.accountId)?.eligible;
    if (accountsView.filter === 'low') return acc.healthState === 'warning' || acc.healthState === 'exhausted';
    if (accountsView.filter === 'off') return acc.disabled || acc.inCooldown || !acc.hasCredential;
    return true;
  });
}
function sortAccounts(accounts, candidates) {
  const list = accounts.slice();
  const byEmail = (a, b) => a.email.localeCompare(b.email);
  if (accountsView.sort === 'email') return list.sort(byEmail);
  if (accountsView.sort === 'recent') return list.sort((a, b) => (Number(b.lastUsedAtMs) || 0) - (Number(a.lastUsedAtMs) || 0) || byEmail(a, b));
  if (accountsView.sort === 'quota') {
    return list.sort((a, b) => (Number(b.effectiveScore) || 0) - (Number(a.effectiveScore) || 0) || byEmail(a, b));
  }
  return list.sort((a, b) => {
    if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
    const ca = candidates.get(a.accountId);
    const cb = candidates.get(b.accountId);
    const ea = ca?.eligible ? 0 : 1;
    const eb = cb?.eligible ? 0 : 1;
    if (ea !== eb) return ea - eb;
    if (ca && cb && ea === 0) return ca.index - cb.index;
    return (Number(b.effectiveScore) || 0) - (Number(a.effectiveScore) || 0) || byEmail(a, b);
  });
}
function renderChips() {
  const accounts = currentOverview()?.accounts || [];
  const candidates = candidateIndex();
  const counts = {
    all: accounts.length,
    ready: accounts.filter(acc => acc.isActive || candidates.get(acc.accountId)?.eligible).length,
    low: accounts.filter(acc => acc.healthState === 'warning' || acc.healthState === 'exhausted').length,
    off: accounts.filter(acc => acc.disabled || acc.inCooldown || !acc.hasCredential).length
  };
  const chip = (key, label) => html`<button type="button" class="chip" data-action="acc-filter" data-filter="${key}" aria-pressed="${ariaBool(accountsView.filter === key)}">${label}<span class="count">${counts[key]}</span></button>`;
  return html`<div class="chips">${chip('all', '全部')}${chip('ready', '可切换')}${chip('low', '偏低或用尽')}${chip('off', '停用或冷却')}</div>`;
}
function routingCell(account, candidates) {
  const decision = currentRouting()?.decision;
  if (account.isActive) {
    const score = decision?.activeScore;
    return html`<span class="num">${score ?? '—'}</span><div class="muted small">当前账号</div>`;
  }
  const candidate = candidates.get(account.accountId);
  if (!candidate) return html`<span class="muted">—</span>`;
  return html`<span class="num">${candidate.eligible ? candidate.score : '—'}</span><div class="muted small">${candidate.eligible ? `可切换 · 第 ${candidate.index + 1} 位` : candidate.why}</div>`;
}
function rowActions(account) {
  const canSwitch = !account.isActive && account.hasCredential && !account.disabled;
  const switchLabel = currentOverview()?.canSwitch === false ? '预约' : '切换';
  return html`<div class="row">
    ${canSwitch ? html`<button type="button" class="btn sm" data-action="switch" data-id="${account.accountId}"${busyAttrs(`switch:${account.accountId}`)}>${icon('swap')}${switchLabel}</button>` : ''}
    <button type="button" class="icon-btn sm" data-action="refresh-quota" data-id="${account.accountId}" title="刷新额度" aria-label="刷新 ${account.email} 的额度"${busyAttrs(`refresh:${account.isActive ? 'active' : account.accountId}`)}${attrIf('disabled', !account.hasCredential && !account.isActive)}>${icon('refresh')}</button>
    <button type="button" class="icon-btn sm" data-action="open-account" data-id="${account.accountId}" title="详情与设置" aria-label="${account.email} 的详情">${icon('more')}</button>
  </div>`;
}
function renderAccountList() {
  const ov = currentOverview();
  const accounts = ov?.accounts || [];
  if (!accounts.length) {
    return html`<div class="empty">
      <div class="empty-title">还没有保存账号</div>
      <p>${ov?.activeAccountEmail ? `先保存当前登录（${ov.activeAccountEmail}），再添加其他 Google 账号。` : '添加 Google 账号后，可以在这里切换和查看额度。'}</p>
      <div class="row wrap">
        ${ov?.activeAccountEmail ? html`<button type="button" class="btn primary" data-action="import-current"${busyAttrs('import-current')}>保存当前登录</button>` : ''}
        <button type="button" class="btn" data-action="add-account">${icon('plus')}添加账号</button>
      </div>
    </div>`;
  }
  const candidates = candidateIndex();
  const rows = sortAccounts(filterAccounts(accounts, candidates), candidates);
  if (!rows.length) return html`<div class="empty"><p>没有符合条件的账号。</p><button type="button" class="btn sm" data-action="acc-clear-filter">清除筛选</button></div>`;
  const allSelected = rows.every(acc => accountsView.selected.has(acc.accountId));
  return html`<div class="table-wrap"><table class="table responsive acc-table">
    <thead><tr>
      <th class="check-cell"><input type="checkbox" data-change="acc-select-all" aria-label="全选"${attrIf('checked', allSelected)}></th>
      <th>账号</th><th>状态</th><th>额度</th><th>调度评分</th><th>最近使用</th><th class="right">操作</th>
    </tr></thead>
    <tbody>${rows.map(acc => html`<tr class="${acc.isActive ? 'is-active' : ''}${acc.disabled ? ' is-dim' : ''}">
      <td class="check-cell"><input type="checkbox" data-change="acc-select" data-id="${acc.accountId}" aria-label="选择 ${acc.email}"${attrIf('checked', accountsView.selected.has(acc.accountId))}></td>
      <td data-label="账号"><div class="acct-cell">
        <div class="acct-email"><a href="#/accounts" data-action="open-account" data-id="${acc.accountId}">${acc.email}</a>${accountBadges(acc)}</div>
        ${acc.name || acc.note || acc.tags?.length ? html`<div class="acct-sub">${acc.name ? html`<span>${acc.name}</span>` : ''}${(acc.tags || []).map(tag => html`<span class="tag">${tag}</span>`)}${acc.note ? html`<span class="ellipsis" title="${acc.note}">${acc.note}</span>` : ''}</div>` : ''}
      </div></td>
      <td data-label="状态" class="col-status"><div class="stack start">${healthBadge(acc)}${acc.inCooldown && acc.cooldownUntilMs ? html`<span class="muted small" title="${acc.cooldownReason}">至 ${fmtClock(acc.cooldownUntilMs)}</span>` : ''}</div></td>
      <td data-label="额度">${poolMeters(acc)}<div class="muted small" style="margin-top:4px">${quotaUpdatedText(acc)}</div></td>
      <td data-label="调度评分" class="col-score">${routingCell(acc, candidates)}</td>
      <td data-label="最近使用" class="nowrap col-last">${acc.lastUsedAtMs ? fmtRelative(acc.lastUsedAtMs) : html`<span class="muted">—</span>`}</td>
      <td class="actions">${rowActions(acc)}</td>
    </tr>`)}</tbody>
  </table></div>`;
}
function renderBatchBar() {
  const ids = [...accountsView.selected].filter(id => findAccount(id));
  if (!ids.length) return '';
  const busy = isBusy('batch');
  const button = (action, label, extra = '') => html`<button type="button" class="btn sm ${extra}" data-action="acc-batch" data-batch="${action}"${attrIf('disabled', busy)}>${label}</button>`;
  return html`<div class="batch-bar" role="toolbar" aria-label="批量操作">
    <span class="batch-count">已选 ${ids.length} 个</span>
    ${button('refresh', '刷新额度')}${button('verify', '验证凭据')}${button('enable', '启用')}${button('disable', '停用')}
    ${button('cooldown', '暂停调度…')}${button('clear_cooldown', '解除冷却')}${button('tag', '加标签…')}${button('untag', '去标签…')}
    ${button('remove', '移除', 'danger')}
    <span class="grow"></span>
    <button type="button" class="btn sm" data-action="acc-select-none">取消选择</button>
  </div>`;
}
const BATCH_LABELS = { refresh: '刷新额度', verify: '验证凭据', enable: '启用', disable: '停用', cooldown: '暂停调度', clear_cooldown: '解除冷却', tag: '加标签', untag: '去标签', remove: '移除' };
async function runBatchAction(action) {
  const ids = [...accountsView.selected].filter(id => findAccount(id));
  if (!ids.length) return;
  const extra = {};
  if (action === 'remove') {
    const ok = await confirmAction({ title: `移除 ${ids.length} 个账号？`, message: '选中账号的登录凭据会从账号库删除，当前登录账号会被跳过。', confirmLabel: '移除', danger: true });
    if (!ok) return;
  } else if (action === 'cooldown') {
    const value = await promptValue({ title: '暂停调度', label: '暂停时长（分钟）', value: '60', type: 'number', min: 1, max: 43200, help: '暂停期间，调度不会选中这些账号。' });
    if (value === null) return;
    extra.cooldownMinutes = Number(value);
  } else if (action === 'tag' || action === 'untag') {
    const value = await promptValue({ title: action === 'tag' ? '添加标签' : '去掉标签', label: '标签', placeholder: '例如：备用', help: '最多 24 个字符。' });
    if (!value) return;
    extra.tag = value;
  }
  await runTask('batch', async () => {
    const out = await api.post('/api/accounts/batch', { action, accountIds: ids, ...extra });
    applyOverview(out.overview);
    refreshState({ soon: true });
    if (action === 'remove') {
      for (const row of out.results) if (row.ok) accountsView.selected.delete(row.accountId);
    }
    const firstError = out.results.find(row => !row.ok)?.error;
    toast(`${BATCH_LABELS[action]}：完成 ${out.succeeded}/${out.total}${firstError ? `。${firstError}` : '。'}`, out.failed ? 'warning' : 'good');
  });
}

// ===== 账号详情 =====
let accountDialogId = null;
function renderAccountDialogLive(account) {
  const windows = quotaWindowsOf(account);
  const groups = account.quota?.groups || [];
  const candidate = candidateIndex().get(account.accountId);
  return html`<div class="row wrap">${healthBadge(account)}${accountBadges(account)}</div>
    ${quotaMeters(account)}
    <p class="muted small">${quotaUpdatedText(account)}${candidate ? ` · 调度：${candidate.eligible ? `可切换，评分 ${candidate.score}` : candidate.why}` : ''}</p>
    ${groups.length ? html`<details>
      <summary class="muted small">官方额度明细（${groups.reduce((n, g) => n + (g.buckets?.length || 0), 0)} 项）</summary>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>额度组</th><th>项目</th><th class="num">剩余</th><th>重置时间</th></tr></thead>
        <tbody>${groups.flatMap(group => (group.buckets || []).map(bucket => html`<tr>
          <td>${group.name}</td>
          <td>${bucket.name}${bucket.blockedByWeekly ? html` <span class="badge" data-tone="warning">本周已用完</span>` : ''}</td>
          <td class="num">${bucket.effectiveFraction === null || bucket.effectiveFraction === undefined ? '—' : fmtPct(bucket.effectiveFraction) + '%'}</td>
          <td class="nowrap">${bucket.resetTime ? fmtClock(bucket.resetTime) : '—'}</td>
        </tr>`))}</tbody>
      </table></div>
    </details>` : ''}
    <dl class="kv">
      <dt>凭据</dt><dd>${account.lastVerifiedAtMs
        ? html`<span class="row">${toneIcon(account.lastVerifyOk ? 'good' : 'critical')}${account.lastVerifyOk ? '有效' : '异常'} · ${fmtRelative(account.lastVerifiedAtMs)}检查</span>${account.lastVerifyMessage && !account.lastVerifyOk ? html`<div class="muted small">${account.lastVerifyMessage}</div>` : ''}`
        : html`<span class="muted">尚未检查</span>`}</dd>
      <dt>调度暂停</dt><dd>${account.inCooldown
        ? html`<span class="row wrap">至 ${fmtClock(account.cooldownUntilMs)}${account.cooldownReason ? html`<span class="muted">（${account.cooldownReason}）</span>` : ''}<button type="button" class="btn xs" data-action="acc-cooldown-clear" data-id="${account.accountId}"${busyAttrs(`policy:${account.accountId}`)}>解除</button></span>`
        : html`<span class="row wrap"><span class="muted">未暂停</span>
            <button type="button" class="btn xs" data-action="acc-cooldown" data-id="${account.accountId}" data-minutes="60"${attrIf('disabled', account.isActive || isBusy(`policy:${account.accountId}`))}>暂停 1 小时</button>
            <button type="button" class="btn xs" data-action="acc-cooldown" data-id="${account.accountId}" data-minutes="300"${attrIf('disabled', account.isActive || isBusy(`policy:${account.accountId}`))}>暂停 5 小时</button></span>`}</dd>
      <dt>保存时间</dt><dd>${account.addedAtMs ? fmtDateTime(account.addedAtMs) : '—'}</dd>
      <dt>最近使用</dt><dd>${account.lastUsedAtMs ? fmtDateTime(account.lastUsedAtMs) : '—'}</dd>
      ${windows.gemini5h?.blockedByWeekly || windows.thirdParty5h?.blockedByWeekly ? html`<dt>说明</dt><dd class="muted">本周额度用完时，5H 额度也按 0 计算。</dd>` : ''}
    </dl>`;
}
function renderAccountDialogFoot(account) {
  const canSwitch = !account.isActive && account.hasCredential && !account.disabled;
  return html`<button type="button" class="btn danger" data-action="remove-account" data-id="${account.accountId}"${attrIf('disabled', account.isActive || !account.hasCredential)}${busyAttrs(`remove:${account.accountId}`)}>${icon('trash')}移除</button>
    <span class="grow"></span>
    <button type="button" class="btn" data-action="export-desktop" data-id="${account.accountId}"${busyAttrs(`export:${account.accountId}`)} title="复制到 Antigravity 桌面端的账号库">复制到桌面端</button>
    <button type="button" class="btn" data-action="verify-account" data-id="${account.accountId}"${busyAttrs(`verify:${account.accountId}`)}>${icon('shield')}验证凭据</button>
    <button type="button" class="btn" data-action="refresh-quota" data-id="${account.accountId}"${busyAttrs(`refresh:${account.isActive ? 'active' : account.accountId}`)}>${icon('refresh')}刷新额度</button>
    ${canSwitch ? html`<button type="button" class="btn primary" data-action="switch" data-id="${account.accountId}"${busyAttrs(`switch:${account.accountId}`)}>${icon('swap')}${currentOverview()?.canSwitch === false ? '预约切换' : '切换到此账号'}</button>` : ''}`;
}
function openAccountDialog(accountId) {
  const account = findAccount(accountId);
  if (!account) return;
  accountDialogId = accountId;
  const saved = account.hasCredential;
  openDialog({
    title: account.email,
    subtitle: account.name || (account.isActive ? '当前登录账号' : ''),
    wide: true,
    className: 'account-dialog',
    body: html`<div id="acct-live" class="stack-lg">${renderAccountDialogLive(account)}</div>
      ${saved ? html`<form data-form="account-settings" data-id="${account.accountId}" class="card" style="box-shadow:none">
        <div class="card-head"><h3>账号设置</h3></div>
        <div class="card-body"><div class="form-grid">
          <label class="field"><span class="field-label">显示名称</span><input name="name" maxlength="140" value="${account.name || ''}"></label>
          <label class="field"><span class="field-label">标签</span><input name="tags" value="${(account.tags || []).join(', ')}" placeholder="用逗号分隔，例如：主力, 备用"></label>
          <label class="field span-2"><span class="field-label">备注</span><input name="note" maxlength="240" value="${account.note || ''}"></label>
          <label class="field"><span class="field-label">优先级（1–100）</span><input name="priority" type="number" min="1" max="100" value="${account.priority}"><span class="field-help">数值越大越优先被调度选中。</span></label>
          <label class="field"><span class="field-label">权重（1–100）</span><input name="weight" type="number" min="1" max="100" value="${account.weight}"></label>
          <label class="toggle span-2"><input type="checkbox" name="disabled"${attrIf('checked', account.disabled)}><span class="track"></span><span>停用（调度和切换建议都会跳过它）</span></label>
        </div></div>
        <div class="card-foot" style="justify-content:flex-end"><button type="submit" class="btn primary sm"${busyAttrs(`policy:${account.accountId}`)}>保存设置</button></div>
      </form>` : html`<div class="banner" data-tone="warning">${toneIcon('warning')}<div class="banner-body"><div class="banner-title">这个账号还没有保存凭据</div><div class="banner-text">保存当前登录后才能设置和切换。</div></div><div class="banner-actions"><button type="button" class="btn sm primary" data-action="import-current">保存当前账号</button></div></div>`}`,
    foot: renderAccountDialogFoot(account),
    onClose: () => { accountDialogId = null; }
  });
}
function refreshAccountDialog() {
  if (!accountDialogId || !dialogOpen('account-dialog')) return;
  const account = findAccount(accountDialogId);
  if (!account) {
    closeDialog(null);
    return;
  }
  patch($('#acct-live'), renderAccountDialogLive(account));
  updateDialogFoot(renderAccountDialogFoot(account));
}

// ===== 添加账号 =====
const addState = { tab: 'login', login: null, code: '', json: '', lists: {}, picks: new Set(), error: '', timer: null };
const ADD_TABS = [
  ['login', 'Google 登录'],
  ['json', '导入凭据 JSON'],
  ['desktop', '桌面端账号库'],
  ['tools', 'Antigravity Tools']
];
function stopLoginPolling() {
  if (addState.timer) clearTimeout(addState.timer);
  addState.timer = null;
}
function pollLogin(delay = 1000) {
  stopLoginPolling();
  addState.timer = setTimeout(async () => {
    const login = addState.login;
    if (!login || !dialogOpen('add-dialog')) return;
    try {
      addState.login = await api.get('/api/accounts/login', { id: login.id });
    } catch (err) {
      addState.login = { ...login, phase: 'failed', message: err.message };
    }
    const phase = addState.login.phase;
    if (phase === 'complete') {
      refreshState();
      toast('账号已添加。', 'good');
    }
    renderAddDialog();
    if (['starting', 'verifying', 'awaiting-code'].includes(phase)) pollLogin(phase === 'awaiting-code' ? 2500 : 1000);
  }, delay);
}
function renderLoginTab() {
  const login = addState.login;
  const phase = login?.phase || 'idle';
  if (phase === 'idle' || phase === 'cancelled' || phase === 'failed') {
    return html`<div class="steps">
      <div class="step"><div>点击「开始登录」，管理台会在后台启动一次独立的 agy 登录，不影响当前登录。</div></div>
      <div class="step"><div>在打开的 Google 页面完成授权，复制页面给出的授权码。</div></div>
      <div class="step"><div>把授权码粘贴回来，账号会保存到账号库。</div></div>
    </div>
    ${phase === 'failed' || phase === 'cancelled' ? html`<div class="banner" data-tone="${phase === 'failed' ? 'critical' : ''}">${toneIcon(phase === 'failed' ? 'critical' : 'muted')}<div class="banner-body"><div class="banner-text">${login?.message || (phase === 'cancelled' ? '登录已取消。' : '登录没有完成。')}</div></div></div>` : ''}
    <div><button type="button" class="btn primary" data-action="login-start"${busyAttrs('login')}>${icon('user')}开始登录</button></div>`;
  }
  if (phase === 'starting') return html`<div class="empty"><span class="skeleton w-60"></span><p>正在启动 agy 登录…</p></div>`;
  if (phase === 'awaiting-code') {
    return html`<div class="steps">
      <div class="step"><div class="stack">
        <div>打开 Google 授权页面并完成登录：</div>
        <div class="row wrap">
          <a class="btn primary sm" href="${login.url}" target="_blank" rel="noopener noreferrer">${icon('external')}打开授权页面</a>
          <button type="button" class="btn sm" data-action="copy-login-url">${icon('copy')}复制链接</button>
        </div>
        <p class="muted small">在其他设备上授权也可以，把链接复制过去即可。</p>
      </div></div>
      <div class="step"><form data-form="login-finish" class="stack">
        <label class="field"><span class="field-label">授权码</span><input name="code" id="login-code" autocomplete="off" spellcheck="false" value="${addState.code}" data-input="login-code" placeholder="粘贴 Google 页面显示的授权码" required></label>
        <div class="row"><button type="submit" class="btn primary sm"${busyAttrs('login')}>完成登录</button><button type="button" class="btn sm ghost" data-action="login-cancel">取消</button></div>
      </form></div>
    </div>`;
  }
  if (phase === 'verifying') return html`<div class="empty"><span class="skeleton w-60"></span><p>正在验证授权码并保存账号…</p></div>`;
  if (phase === 'complete') {
    return html`<div class="banner" data-tone="good">${toneIcon('good')}<div class="banner-body"><div class="banner-title">账号已添加</div><div class="banner-text">可以在账号列表里切换到它，或继续添加。</div></div></div>
      <div class="row"><button type="button" class="btn" data-action="login-again">继续添加</button><button type="button" class="btn primary" data-action="dialog-close">完成</button></div>`;
  }
  return '';
}
function renderPickTab(kind) {
  const list = addState.lists[kind];
  if (!list) return html`<div><span class="skeleton"></span><span class="skeleton w-60"></span></div>`;
  if (list.error) return html`<div class="error-box"><span class="error-text">${list.error}</span><button type="button" class="btn sm" data-action="add-reload" data-kind="${kind}">重试</button></div>`;
  const rows = list.accounts || [];
  if (!rows.length) return html`<div class="empty"><p>${kind === 'desktop' ? '桌面端账号库里没有账号。' : '没有找到 Antigravity Tools 的账号。'}</p></div>`;
  const selectable = rows.filter(row => !(kind === 'desktop' && (row.inCli || !row.hasCredential)));
  return html`<p class="muted small">${kind === 'desktop' ? '把 Antigravity 桌面端已登录的账号复制到 agy 账号库。' : '从 Antigravity Tools 读取已保存的账号凭据。'}</p>
    <div class="pick-list">${rows.map((row) => {
      const disabled = kind === 'desktop' && (row.inCli || !row.hasCredential);
      return html`<label class="pick-item${disabled ? ' is-disabled' : ''}">
        <input type="checkbox" data-change="add-pick" data-email="${row.email}"${attrIf('checked', addState.picks.has(row.email))}${attrIf('disabled', disabled)}>
        <span class="pick-main"><span>${row.email}</span><span class="pick-sub">${row.name || ''}${row.sourceLabel ? ` · ${row.sourceLabel}` : ''}${kind === 'desktop' && row.inCli ? ' · 已在账号库' : ''}${kind === 'desktop' && !row.hasCredential ? ' · 没有可用凭据' : ''}</span></span>
      </label>`;
    })}</div>
    <div class="row between"><button type="button" class="btn xs ghost" data-action="add-pick-all" data-kind="${kind}">${addState.picks.size >= selectable.length ? '全不选' : '全选'}</button>
      <button type="button" class="btn primary sm" data-action="add-import" data-kind="${kind}"${attrIf('disabled', !addState.picks.size)}${busyAttrs('add-import')}>导入所选（${addState.picks.size}）</button></div>`;
}
function renderJsonTab() {
  return html`<form data-form="import-json" class="stack">
    <p class="muted small">支持单个 agy 凭据对象、对象数组，或带 accounts / credentials 数组的 JSON，最多 100 条。</p>
    <textarea class="input code-input" style="min-height:200px" name="json" id="import-json-text" data-input="import-json-text" spellcheck="false" placeholder='{"token": {"refresh_token": "…"}, "email": "…"}'>${addState.json}</textarea>
    <div class="row between">
      <label class="btn sm">${icon('upload')}选择文件<input type="file" accept=".json,application/json" data-change="import-json-file" hidden></label>
      <button type="submit" class="btn primary sm"${busyAttrs('add-import')}>导入</button>
    </div>
  </form>`;
}
function renderAddDialog() {
  if (!dialogOpen('add-dialog')) return;
  const tabs = html`<div class="subtabs" role="tablist">${ADD_TABS.map(([key, label]) => html`<button type="button" role="tab" data-action="add-tab" data-tab="${key}" aria-selected="${ariaBool(addState.tab === key)}">${label}</button>`)}</div>`;
  let content = '';
  if (addState.tab === 'login') content = renderLoginTab();
  else if (addState.tab === 'json') content = renderJsonTab();
  else content = renderPickTab(addState.tab);
  updateDialogBody(html`${tabs}<div class="stack-lg">${content}</div>`);
}
function loadPickList(kind, force = false) {
  if (addState.lists[kind] && !force) return;
  delete addState.lists[kind];
  renderAddDialog();
  const path = kind === 'desktop' ? '/api/accounts/desktop' : '/api/accounts/tools';
  api.get(path).then((data) => {
    addState.lists[kind] = { accounts: data.accounts || [] };
  }).catch((err) => {
    addState.lists[kind] = { error: err.message };
  }).finally(renderAddDialog);
}
function openAddDialog(tab = 'login') {
  stopLoginPolling();
  Object.assign(addState, { tab, login: null, code: '', json: '', lists: {}, picks: new Set(), error: '' });
  openDialog({
    title: '添加账号',
    subtitle: '账号凭据只保存在这台电脑的账号库里。',
    wide: true,
    className: 'add-dialog',
    body: '',
    onClose: () => {
      stopLoginPolling();
      const login = addState.login;
      if (login && ['starting', 'awaiting-code'].includes(login.phase)) {
        api.post('/api/accounts/login/cancel', { id: login.id }).catch(() => {});
      }
    }
  });
  renderAddDialog();
  if (tab === 'desktop' || tab === 'tools') loadPickList(tab);
}

defineActions({
  'switch': el => switchToAccount(el.dataset.id),
  'refresh-quota': el => refreshAccountQuota(el.dataset.id),
  'refresh-all': () => refreshAllQuotas(),
  'import-current': () => importCurrentAccount(),
  'open-account': el => openAccountDialog(el.dataset.id),
  'verify-account': el => verifyAccountCredential(el.dataset.id),
  'remove-account': el => removeSavedAccount(el.dataset.id),
  'export-desktop': el => exportAccountToDesktop(el.dataset.id),
  'cancel-pending': () => cancelScheduledSwitch(),
  'set-mode': el => setRoutingMode(el.dataset.mode),
  'refresh-state': () => runTask('state', () => refreshState()),
  'toggle-procs': () => { accountsView.showProcs = !accountsView.showProcs; renderCurrentPage(); },
  'alert-action': el => runAlertAction(visibleAlerts()[Number(el.dataset.index)]),
  'acc-filter': (el) => { accountsView.filter = el.dataset.filter; renderCurrentPage(); },
  'acc-clear-filter': () => {
    accountsView.filter = 'all';
    accountsView.query = '';
    const input = $('#acc-search');
    if (input) input.value = '';
    renderCurrentPage();
  },
  'acc-select-none': () => { accountsView.selected.clear(); renderCurrentPage(); },
  'acc-batch': el => runBatchAction(el.dataset.batch),
  'acc-cooldown': el => updateAccountSettings(el.dataset.id, { cooldownMinutes: Number(el.dataset.minutes), cooldownReason: '手动暂停调度' }, '已暂停调度。'),
  'acc-cooldown-clear': el => updateAccountSettings(el.dataset.id, { clearCooldown: true }, '已解除暂停。'),
  'add-account': () => openAddDialog('login'),
  'add-tab': (el) => {
    addState.tab = el.dataset.tab;
    addState.picks = new Set();
    renderAddDialog();
    if (addState.tab === 'desktop' || addState.tab === 'tools') loadPickList(addState.tab);
  },
  'add-reload': el => loadPickList(el.dataset.kind, true),
  'add-pick-all': (el) => {
    const list = addState.lists[el.dataset.kind]?.accounts || [];
    const selectable = list.filter(row => !(el.dataset.kind === 'desktop' && (row.inCli || !row.hasCredential))).map(row => row.email);
    addState.picks = addState.picks.size >= selectable.length ? new Set() : new Set(selectable);
    renderAddDialog();
  },
  'add-import': (el) => {
    const kind = el.dataset.kind;
    const emails = [...addState.picks];
    return runTask('add-import', async () => {
      const out = await api.post(kind === 'desktop' ? '/api/accounts/desktop/import' : '/api/accounts/tools', { emails });
      toast(`已导入 ${out.imported ?? emails.length} 个账号${out.skipped ? `，跳过 ${out.skipped} 个` : ''}。`, 'good');
      addState.picks = new Set();
      refreshState();
      loadPickList(kind, true);
    }).finally(renderAddDialog);
  },
  'login-start': () => runTask('login', async () => {
    addState.code = '';
    addState.login = await api.post('/api/accounts/login/start');
    renderAddDialog();
    pollLogin(800);
  }).finally(renderAddDialog),
  'login-cancel': () => {
    const login = addState.login;
    stopLoginPolling();
    if (login) api.post('/api/accounts/login/cancel', { id: login.id }).catch(() => {});
    addState.login = { ...(login || {}), phase: 'cancelled', message: '登录已取消。' };
    renderAddDialog();
  },
  'login-again': () => { addState.login = null; addState.code = ''; renderAddDialog(); },
  'copy-login-url': () => addState.login?.url && copyText(addState.login.url, '授权链接')
});
defineForms({
  'account-settings': (form) => {
    const data = new FormData(form);
    const tags = String(data.get('tags') || '').split(/[,，]+/).map(tag => tag.trim()).filter(Boolean);
    return updateAccountSettings(form.dataset.id, {
      name: String(data.get('name') || ''),
      note: String(data.get('note') || ''),
      tags,
      priority: Number(data.get('priority')),
      weight: Number(data.get('weight')),
      disabled: data.get('disabled') === 'on'
    });
  },
  'login-finish': (form) => {
    const code = String(new FormData(form).get('code') || '').trim();
    if (!code) return toast('请先粘贴授权码。', 'warning');
    return runTask('login', async () => {
      addState.login = await api.post('/api/accounts/login/finish', { id: addState.login.id, code });
      renderAddDialog();
      pollLogin(800);
    }).finally(renderAddDialog);
  },
  'import-json': (form) => {
    let payload;
    try {
      payload = JSON.parse(String(new FormData(form).get('json') || ''));
    } catch {
      return toast('JSON 格式不正确，请检查后再导入。', 'critical');
    }
    return runTask('add-import', async () => {
      const out = await api.post('/api/accounts/import-json', Array.isArray(payload) ? { accounts: payload } : payload);
      applyOverview(out);
      refreshState({ soon: true });
      addState.json = '';
      toast(`已导入 ${out.imported} 个账号${out.skipped ? `，跳过 ${out.skipped} 个` : ''}。`, 'good');
    }).finally(renderAddDialog);
  }
});
defineInputs({
  'acc-search': (el) => { accountsView.query = el.value; renderCurrentPage(); },
  'acc-sort': (el) => { accountsView.sort = el.value; renderCurrentPage(); },
  'acc-select': (el) => {
    if (el.checked) accountsView.selected.add(el.dataset.id);
    else accountsView.selected.delete(el.dataset.id);
    renderCurrentPage();
  },
  'acc-select-all': (el) => {
    const candidates = candidateIndex();
    const rows = filterAccounts(currentOverview()?.accounts || [], candidates);
    for (const acc of rows) {
      if (el.checked) accountsView.selected.add(acc.accountId);
      else accountsView.selected.delete(acc.accountId);
    }
    renderCurrentPage();
  },
  'add-pick': (el) => {
    if (el.checked) addState.picks.add(el.dataset.email);
    else addState.picks.delete(el.dataset.email);
    renderAddDialog();
  },
  'login-code': (el) => { addState.code = el.value; },
  'import-json-text': (el) => { addState.json = el.value; },
  'import-json-file': (el) => {
    const file = el.files?.[0];
    if (!file) return;
    if (file.size > 256 * 1024) return toast('文件超过 256KB。', 'critical');
    file.text().then((text) => {
      addState.json = text;
      renderAddDialog();
    });
  }
});

definePage('accounts', {
  title: '账号',
  mount(view) {
    patch(view, html`<div class="page">
      <div class="split">
        <section class="card" id="acc-hero" aria-label="当前登录"></section>
        <section class="card" id="acc-decision" aria-label="切换建议"></section>
      </div>
      <section id="acc-alerts" aria-label="提醒"></section>
      <section class="card" aria-labelledby="acc-list-title">
        <div class="card-head">
          <div><h2 id="acc-list-title">已保存账号</h2><div class="card-sub" id="acc-list-sub"></div></div>
          <div class="page-actions">
            <button type="button" class="btn sm" data-action="refresh-all" id="acc-refresh-all">${icon('refresh')}全部刷新</button>
            <button type="button" class="btn sm primary" data-action="add-account">${icon('plus')}添加账号</button>
          </div>
        </div>
        <div class="toolbar">
          <label class="search">${icon('search')}<input class="input sm" type="search" id="acc-search" placeholder="搜索邮箱、名称、标签" data-input="acc-search" value="${accountsView.query}" aria-label="搜索账号"></label>
          <div id="acc-chips"></div>
          <span class="grow"></span>
          <select class="select sm" style="width:auto" data-change="acc-sort" aria-label="排序">
            <option value="smart"${attrIf('selected', accountsView.sort === 'smart')}>按调度顺序</option>
            <option value="quota"${attrIf('selected', accountsView.sort === 'quota')}>按综合评分</option>
            <option value="recent"${attrIf('selected', accountsView.sort === 'recent')}>按最近使用</option>
            <option value="email"${attrIf('selected', accountsView.sort === 'email')}>按邮箱</option>
          </select>
        </div>
        <div id="acc-list"></div>
        <div id="acc-batch"></div>
      </section>
    </div>`);
    this.render();
  },
  render() {
    if (!store.state) return;
    const ov = currentOverview();
    patch($('#acc-hero'), renderHero());
    patch($('#acc-decision'), renderDecision());
    patch($('#acc-alerts'), renderAlerts());
    patch($('#acc-chips'), renderChips());
    patch($('#acc-list'), renderAccountList());
    patch($('#acc-batch'), renderBatchBar());
    const sub = $('#acc-list-sub');
    if (sub) sub.textContent = `${ov?.accountCount ?? 0} 个已保存凭据${ov?.runningProcesses?.length ? ` · ${ov.runningProcesses.length} 个 agy 进程运行中` : ''}`;
    const refreshAll = $('#acc-refresh-all');
    if (refreshAll) {
      const busy = isBusy('refresh:all');
      refreshAll.disabled = busy;
      if (busy) refreshAll.setAttribute('aria-busy', 'true');
      else refreshAll.removeAttribute('aria-busy');
    }
  }
});

// Both dialogs can be opened from any page, so they follow state and task changes on their own.
bus.on('state', refreshAccountDialog);
bus.on('busy', () => {
  refreshAccountDialog();
  renderAddDialog();
});
