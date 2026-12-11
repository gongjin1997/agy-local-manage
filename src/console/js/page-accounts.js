/* 账号页：当前账号与额度、切换建议、账号列表；切换账号与添加账号的弹窗。 */

const RESUME_MODE_KEY = 'agy-console-resume-mode';
const RESUME_MODES = {
  terminal: { label: '在新终端窗口打开', hint: '每个会话开一个终端窗口，接着原来的对话。agy 打开后等你输入，例如输入「继续」。' },
  background: { label: '在后台继续', hint: '不开窗口，让 agy 在后台接着做被打断的任务，输出写入日志。等待输入的会话会留在待续跑列表。' },
  none: { label: '先不续跑', hint: '会话留在进程页的「待续跑」里，之后再决定。' }
};

function savedResumeMode() {
  try {
    const value = localStorage.getItem(RESUME_MODE_KEY);
    return RESUME_MODES[value] ? value : 'terminal';
  } catch {
    return 'terminal';
  }
}

function accountsState() {
  const state = store.state || {};
  return {
    overview: state.overview || { accounts: [] },
    sw: state.switch || {},
    agy: state.agy || null,
    procs: state.processes || null
  };
}

function findAccount(accountId) {
  return (store.state?.overview?.accounts || []).find(acc => acc.accountId === accountId) || null;
}

function accountFlags(acc) {
  const flags = [];
  if (acc.isActive) flags.push(html`<span class="badge" data-tone="accent">当前</span>`);
  if (store.state?.switch?.preferred?.accountId === acc.accountId) {
    flags.push(html`<span class="badge" data-tone="info" data-tip="自动切换时优先用这个账号，切走后额度恢复会切回来">${icon('star')}优先</span>`);
  }
  if (!acc.saved) flags.push(html`<span class="badge" data-tone="warning" data-tip="没有保存刷新凭据，切换不到这个账号">未保存</span>`);
  if (acc.excluded) flags.push(html`<span class="badge" data-tone="muted" data-tip="自动切换不会选这个账号，手动切换不受影响">跳过自动切换</span>`);
  const err = acc.quotaError;
  if (err && (err.code === 'AGY_LOGIN_REQUIRED' || err.code === 'ACCOUNT_MISMATCH')) {
    flags.push(html`<span class="badge" data-tone="critical" data-tip="${err.message}">需要重新登录</span>`);
  } else if (err) {
    flags.push(html`<span class="badge" data-tone="warning" data-tip="${err.message}">额度读取失败</span>`);
  }
  return flags;
}

function sortedAccounts(accounts, pool) {
  const score = acc => (acc.pools?.[pool] ? acc.pools[pool].frac : -1);
  return [...accounts].sort((a, b) => Number(b.isActive) - Number(a.isActive) || score(b) - score(a) || a.email.localeCompare(b.email));
}

function renderCurrentCard(active, overview, sw, agy) {
  if (!active) {
    return html`<section class="card current-card">
      <div class="card-head"><h2>当前账号</h2></div>
      ${emptyState('agy 还没有登录', '在终端运行 agy login 登录，或者先添加账号再切换过去。', html`<button type="button" class="btn primary" data-action="account-add">${icon('plus')}添加账号</button>`)}
    </section>`;
  }
  const watched = sw.pool || 'gemini';
  return html`<section class="card current-card">
    <div class="card-head">
      <div class="current-who">
        <div class="eyebrow">当前账号</div>
        <h2 class="current-email">${active.email}</h2>
      </div>
      <span class="muted small" data-tip="${active.quotaUpdatedAtMs ? fmtDateTime(active.quotaUpdatedAtMs) : ''}">${active.quotaUpdatedAtMs ? `额度更新于${fmtRelative(active.quotaUpdatedAtMs)}` : '还没有读取额度'}</span>
      <button type="button" class="btn sm" data-action="account-refresh" data-id="${active.accountId}"${busyAttrs(`refresh:${active.accountId}`)}>${icon('refresh')}刷新</button>
    </div>
    ${overview.currentAccountSaved ? '' : html`<div class="notice" data-tone="warning">${icon('alert')}<span class="grow">当前登录还没有保存。保存后，切到别的账号也能再切回来。</span><button type="button" class="btn sm primary" data-action="account-import"${busyAttrs('import')}>保存当前登录</button></div>`}
    ${quotaBoard(active, { watched })}
    <div class="card-foot muted small">
      <span>默认模型：${agy?.model || '未设置'}${agy?.agentMode ? ` · 执行模式 ${agy.agentMode}` : ''}</span>
      <span class="sep"></span>
      <span>${sw.auto?.enabled
        ? `自动切换已开启：${POOL_LABELS[sw.pool] || ''} 低于 ${sw.auto.threshold}% 时${sw.auto.whenBusy === 'takeover' ? '停止 agy、切换并续跑' : '等 agy 退出后切换'}${sw.preferred?.email ? `；优先 ${sw.preferred.email}` : ''}`
        : '自动切换未开启'}</span>
      <a href="#/settings">设置</a>
    </div>
  </section>`;
}

function renderBanners(sw, procs) {
  const out = [];
  if (sw.pending) {
    const count = procs?.total || 0;
    out.push(html`<div class="notice" data-tone="accent" role="status">${icon('clock')}
      <span class="grow">${count ? `等 ${count} 个 agy 进程退出后` : '即将'}切换到 <b>${sw.pending.email}</b>${sw.pending.source === 'auto' ? '（自动切换）' : ''}${sw.pending.reason ? html`<span class="muted"> · ${sw.pending.reason}</span>` : ''}</span>
      <button type="button" class="btn sm" data-action="switch-open" data-id="${sw.pending.accountId}" data-mode="takeover">现在停止并切换</button>
      <button type="button" class="btn sm ghost" data-action="switch-cancel-pending"${busyAttrs('cancel-pending')}>取消</button>
    </div>`);
  } else if (sw.recommendation) {
    const rec = sw.recommendation;
    out.push(html`<div class="notice" data-tone="warning">${icon('alert')}
      <span class="grow">${rec.reason}。<b>${rec.email}</b> 还有 ${rec.estimated ? '约 ' : ''}${fmtPct(rec.frac)}%。</span>
      <button type="button" class="btn sm primary" data-action="switch-open" data-id="${rec.accountId}">切换到这个账号</button>
    </div>`);
  }
  if (sw.lastAuto && Date.now() - sw.lastAuto.atMs < 6 * 3600 * 1000) {
    out.push(html`<p class="muted small history-line">${icon('swap')}${fmtClock(sw.lastAuto.atMs)} 自动从 ${sw.lastAuto.from || '未登录'} 切换到 ${sw.lastAuto.to}${sw.lastAuto.reason ? `（${sw.lastAuto.reason}）` : ''}</p>`);
  }
  return out;
}

/** Last 7 days of usage per account, from the usage summary shared with the usage page. */
function accountUsageCell(acc) {
  const data = peekResource('usage:7d:')?.data;
  if (!data) return html`<span class="muted small">—</span>`;
  const row = (data.accounts || []).find(r => r.accountId === acc.accountId);
  if (!row || !row.totalTokens) return html`<span class="muted small">近 7 天没有使用</span>`;
  return html`<span class="acc-usage-value" data-tip="${`近 7 天：${fmtInt(row.requests)} 次请求\n${fmtInt(row.totalTokens)} Token\nAPI 参考价 ${fmtUsd(row.costUsd)} · 缓存节省 ${fmtUsd(row.savedUsd)}`}">${fmtTokens(row.totalTokens)}</span><span class="muted small">${fmtUsd(row.costUsd)} · 近 7 天</span>`;
}

function renderAccountRows(accounts, pool) {
  if (!accounts.length) {
    return emptyState('还没有保存账号', '添加账号后，就可以在这里一键切换。', html`<button type="button" class="btn primary" data-action="account-add">${icon('plus')}添加账号</button>`);
  }
  return html`<div class="account-list" role="list">${sortedAccounts(accounts, pool).map(acc => html`
    <div class="account-row${acc.isActive ? ' is-active' : ''}" role="listitem">
      <div class="account-main">
        <div class="account-email">${acc.email}</div>
        <div class="account-flags">${accountFlags(acc)}<span class="muted small">${acc.quotaUpdatedAtMs ? `额度${fmtRelative(acc.quotaUpdatedAtMs)}更新` : '额度未读取'}</span></div>
      </div>
      <div class="acc-quota">${POOLS.map(p => html`<div class="acc-pool${p === pool ? ' watched' : ''}"><span class="acc-pool-name">${POOL_LABELS[p]}</span>${miniWindow(acc, p, '5h')}${miniWindow(acc, p, '7d')}</div>`)}</div>
      <div class="acc-usage">${accountUsageCell(acc)}</div>
      <div class="row-actions">
        ${acc.isActive
          ? html`<span class="muted small current-mark">${icon('check')}使用中</span>`
          : html`<button type="button" class="btn sm" data-action="switch-open" data-id="${acc.accountId}"${attrIf('disabled', !acc.saved)}>${icon('swap')}切换</button>`}
        <button type="button" class="icon-btn" data-action="account-refresh" data-id="${acc.accountId}" title="刷新额度" aria-label="刷新 ${acc.email} 的额度"${busyAttrs(`refresh:${acc.accountId}`)}>${icon('refresh', isBusy(`refresh:${acc.accountId}`) ? 'spin' : '')}</button>
        ${menu([
          acc.saved ? (store.state?.switch?.preferred?.accountId === acc.accountId
            ? { label: '取消优先账号', icon: 'star', action: 'account-prefer', data: { id: acc.accountId, on: '0' } }
            : { label: '设为优先账号', icon: 'star', action: 'account-prefer', data: { id: acc.accountId, on: '1' } }) : null,
          acc.isActive ? null : { label: acc.excluded ? '恢复参与自动切换' : '自动切换时跳过', icon: 'pause', action: 'account-exclude', data: { id: acc.accountId, excluded: acc.excluded ? '0' : '1' } },
          acc.isActive || !acc.saved ? null : { label: '移除账号', icon: 'trash', action: 'account-remove', danger: true, data: { id: acc.accountId } }
        ])}
      </div>
    </div>`)}</div>`;
}

definePage('accounts', {
  title: '账号',
  mount(view) {
    patch(view, html`<div class="page">
      <header class="page-head">
        <div class="grow"><h1>账号</h1><p class="muted">当前 agy 登录与已保存的账号。切换时会处理正在运行的 agy。</p></div>
        <div class="page-actions">
          <button type="button" class="btn" data-action="account-refresh-all" id="btn-refresh-all">${icon('refresh')}刷新全部额度</button>
          <button type="button" class="btn primary" data-action="account-add">${icon('plus')}添加账号</button>
        </div>
      </header>
      <div id="acc-current"></div>
      <div id="acc-banners" class="stack-sm"></div>
      <section class="section">
        <div class="section-head"><h2>全部账号</h2><span class="muted small" id="acc-sort-note"></span></div>
        <div id="acc-list"></div>
      </section>
    </div>`);
    loadResource('usage:7d:', () => api.get('/api/usage', { range: '7d' }), { ttl: 60000 }).catch(() => {});
    this.render();
  },
  render() {
    const { overview, sw, agy, procs } = accountsState();
    const active = overview.accounts.find(acc => acc.isActive) || null;
    const pool = sw.pool || 'gemini';
    patch($('#acc-current'), renderCurrentCard(active, overview, sw, agy));
    patch($('#acc-banners'), renderBanners(sw, procs));
    patch($('#acc-sort-note'), overview.accounts.length > 1 ? `按 ${POOL_LABELS[pool]} 剩余额度排序` : '');
    patch($('#acc-list'), renderAccountRows(overview.accounts, pool));
    const all = $('#btn-refresh-all');
    if (all) {
      all.disabled = isBusy('refresh-all') || !overview.accounts.length;
      all.setAttribute('aria-busy', isBusy('refresh-all') ? 'true' : 'false');
    }
  }
});

// ===== 账号操作 =====
function refreshAccountQuota(accountId) {
  return runTask(`refresh:${accountId}`, async () => {
    const out = await api.post('/api/accounts/refresh', { accountId });
    applyOverview(out.overview);
    refreshState({ soon: true });
  });
}

defineActions({
  'account-refresh': el => refreshAccountQuota(el.dataset.id),
  'account-refresh-all': () => runTask('refresh-all', async () => {
    const out = await api.post('/api/accounts/refresh', { all: true });
    applyOverview(out.overview);
    const failed = out.results.filter(row => !row.ok);
    if (failed.length) toast(`${failed.length} 个账号的额度没有读到：${failed.map(row => row.email).join('、')}`, 'warning');
    else toast(`已刷新 ${out.results.length} 个账号的额度。`, 'good');
    refreshState({ soon: true });
  }),
  'account-import': () => runTask('import', async () => {
    applyOverview(await api.post('/api/accounts/import-current'));
    refreshState({ soon: true });
  }, { success: '已保存当前登录。' }),
  'account-prefer': (el) => {
    closeMenus();
    const on = el.dataset.on === '1';
    const acc = findAccount(el.dataset.id);
    runTask(`prefer:${el.dataset.id}`, async () => {
      await api.post('/api/settings/switch', { auto: { preferred: on ? el.dataset.id : null } });
      invalidateResources('settings');
      await refreshState();
    }, {
      success: on
        ? `已把 ${acc?.email || '这个账号'} 设为优先账号${store.state?.switch?.auto?.enabled ? '。' : '，开启自动切换后生效。'}`
        : '已取消优先账号。'
    });
  },
  'account-exclude': (el) => {
    closeMenus();
    const excluded = el.dataset.excluded === '1';
    runTask(`exclude:${el.dataset.id}`, async () => {
      applyOverview(await api.post('/api/accounts/exclude', { accountId: el.dataset.id, excluded }));
      refreshState({ soon: true });
    }, { success: excluded ? '自动切换会跳过这个账号。' : '这个账号重新参与自动切换。' });
  },
  'account-remove': async (el) => {
    closeMenus();
    const acc = findAccount(el.dataset.id);
    if (!acc) return;
    const ok = await confirmAction({
      title: '移除账号',
      message: `从管理台移除 ${acc.email}？`,
      detail: '只删除管理台保存的登录凭据，不影响 Google 账号本身。之后可以重新添加。',
      confirmLabel: '移除',
      danger: true
    });
    if (!ok) return;
    runTask(`remove:${acc.accountId}`, async () => {
      applyOverview(await api.post('/api/accounts/remove', { accountId: acc.accountId }));
      refreshState({ soon: true });
    }, { success: '已移除。' });
  },
  'switch-cancel-pending': () => runTask('cancel-pending', async () => {
    await api.post('/api/accounts/cancel-pending');
    await refreshState();
  }, { success: '已取消等待中的切换。' })
});

// ===== 切换账号 =====
const switchFlow = { accountId: '', email: '', phase: 'idle', processes: [], mode: 'takeover', resume: 'terminal', result: null, error: null };

function processTitle(proc) {
  return proc.session?.title || (proc.kind === 'command' ? proc.label : `agy（PID ${proc.pid}）`);
}

function renderSwitchProcesses(list) {
  return html`<ul class="mini-list">${list.map(proc => html`<li>
    ${stateBadge(proc.state, proc.stateLabel)}
    <span class="grow ellipsis" title="${processTitle(proc)}">${processTitle(proc)}</span>
    ${proc.cwd ? html`<span class="muted small ellipsis path" title="${proc.cwd}">${shortPath(proc.cwd, 32)}</span>` : ''}
  </li>`)}</ul>`;
}

function renderSwitchBody() {
  const flow = switchFlow;
  if (flow.phase === 'loading') return html`<p class="muted">正在检查运行中的 agy…</p>${skeleton(2)}`;
  if (flow.phase === 'running') {
    return html`<div class="progress-line">${raw('<span class="spinner" aria-hidden="true"></span>')}<span>${flow.processes.length && flow.mode === 'takeover' ? '正在停止 agy 进程并切换账号，可能需要几秒…' : '正在切换账号…'}</span></div>`;
  }
  if (flow.phase === 'error') {
    const details = flow.error?.data?.details || {};
    return html`<div class="notice" data-tone="critical">${icon('error')}<span class="grow">${flow.error?.message || '切换没有完成。'}</span></div>
      ${details.failed?.length ? html`<p class="small">没能停止的进程：${details.failed.map(row => `PID ${row.pid}`).join('、')}。可以在进程页强制结束后再试。</p>` : ''}
      ${details.tickets?.length ? html`<p class="small muted">已经停止的 ${details.tickets.length} 个会话在进程页的「待续跑」里，账号仍是原来的。</p>` : ''}`;
  }
  if (flow.phase === 'done') return renderSwitchResult(flow.result);
  const list = flow.processes;
  if (!list.length) {
    return html`<p>没有正在运行的 agy，可以直接切换。</p>
      <p class="muted small">切换后，新打开的 agy 会使用 ${flow.email}。</p>`;
  }
  const sessions = list.filter(p => p.session && p.kind !== 'command');
  const unknown = list.filter(p => !p.session && p.kind !== 'command');
  const commands = list.filter(p => p.kind === 'command');
  return html`<p>有 ${list.length} 个 agy 进程正在使用当前账号。运行中的 agy 会刷新登录文件，切换前需要让它们退出。</p>
    ${renderSwitchProcesses(list)}
    <fieldset class="choice-group">
      <legend class="sr-only">处理方式</legend>
      <label class="choice${flow.mode === 'takeover' ? ' selected' : ''}">
        <input type="radio" name="switch-mode" value="takeover" data-change="switch-mode"${attrIf('checked', flow.mode === 'takeover')}>
        <span class="choice-body">
          <span class="choice-title">停止这些进程，切换后接着做</span>
          <span class="choice-hint">先记下每个会话和它的工作目录，再停止进程、切换账号。${sessions.length ? `${sessions.length} 个会话可以续跑。` : ''}</span>
          ${flow.mode === 'takeover' && sessions.length ? html`<span class="resume-options">${Object.entries(RESUME_MODES).map(([key, meta]) => html`
            <label class="radio-line"><input type="radio" name="switch-resume" value="${key}" data-change="switch-resume"${attrIf('checked', flow.resume === key)}><span><b>${meta.label}</b><span class="muted small">${meta.hint}</span></span></label>`)}</span>` : ''}
        </span>
      </label>
      <label class="choice${flow.mode === 'wait' ? ' selected' : ''}">
        <input type="radio" name="switch-mode" value="wait" data-change="switch-mode"${attrIf('checked', flow.mode === 'wait')}>
        <span class="choice-body">
          <span class="choice-title">等它们自己退出后再切换</span>
          <span class="choice-hint">不打断正在做的任务。所有 agy 退出后自动切换，等待期间可以取消。</span>
        </span>
      </label>
    </fieldset>
    ${flow.mode === 'takeover' && unknown.length ? html`<p class="small warn-line">${icon('alert')}${unknown.length} 个进程找不到对应的会话，停止后不能自动续跑。</p>` : ''}
    ${flow.mode === 'takeover' && commands.length ? html`<p class="small muted">${commands.map(p => p.label).join('、')} 也会被停止。</p>` : ''}`;
}

function renderSwitchResult(result) {
  if (!result) return '';
  if (result.pending) {
    return html`<div class="result-list">
      <div class="result-row" data-tone="accent">${icon('clock')}<span>会在 ${result.waitingFor} 个 agy 进程退出后切换到 <b>${switchFlow.email}</b>。</span></div>
      <p class="muted small">等待期间账号页顶部会显示进度，可以随时取消或改为立即切换。</p>
    </div>`;
  }
  if (result.already) return html`<p>${switchFlow.email} 已经是当前账号。</p>`;
  const rows = [];
  if (result.stopped?.length) rows.push(html`<div class="result-row" data-tone="good">${icon('check')}<span>已停止 ${result.stopped.length} 个 agy 进程</span></div>`);
  rows.push(html`<div class="result-row" data-tone="good">${icon('check')}<span>已切换到 <b>${result.switched?.to || switchFlow.email}</b></span></div>`);
  const resumed = (result.resumed || []).filter(r => r.ok);
  const skipped = (result.resumed || []).filter(r => !r.ok);
  if (resumed.length) {
    rows.push(html`<div class="result-row" data-tone="good">${icon('check')}<span>${switchFlow.resume === 'background' ? `已在后台继续 ${resumed.length} 个会话` : `已在新终端打开 ${resumed.length} 个会话`}</span></div>`);
  }
  for (const row of skipped) {
    rows.push(html`<div class="result-row" data-tone="${row.skipped ? 'muted' : 'warning'}">${icon(row.skipped ? 'pause' : 'alert')}<span class="grow">${row.reason}</span>${row.command ? copyButton(row.command) : ''}</div>`);
  }
  for (const row of (result.stopped || []).filter(r => r.kind === 'command')) {
    rows.push(html`<div class="result-row" data-tone="muted">${icon('info')}<span class="grow">${row.label} 已停止，需要的话在终端重新运行。</span>${row.command ? copyButton(row.command) : ''}</div>`);
  }
  const waiting = (result.tickets || []).length - resumed.length;
  return html`<div class="result-list">${rows}</div>
    ${waiting > 0 ? html`<p class="muted small">${waiting} 个会话在进程页的「待续跑」里，可以随时打开或在后台继续。</p>` : ''}`;
}

function renderSwitchFoot() {
  const flow = switchFlow;
  if (flow.phase === 'loading' || flow.phase === 'running') return html`<button type="button" class="btn" disabled>请稍候</button>`;
  if (flow.phase === 'done') {
    const toProcesses = (flow.result?.tickets?.length || flow.result?.pending) && currentPageId !== 'processes';
    return html`${toProcesses ? html`<button type="button" class="btn" data-action="switch-goto-processes">查看进程</button>` : ''}<button type="button" class="btn primary" data-action="dialog-close" autofocus>完成</button>`;
  }
  if (flow.phase === 'error') return html`<button type="button" class="btn" data-action="switch-goto-processes">去进程页</button><button type="button" class="btn primary" data-action="switch-retry">重新检查</button>`;
  const label = !flow.processes.length ? '切换' : flow.mode === 'wait' ? '等待后切换' : '停止并切换';
  return html`<button type="button" class="btn" data-action="dialog-close">取消</button>
    <button type="button" class="btn ${flow.mode === 'takeover' && flow.processes.length ? 'danger solid' : 'primary'}" data-action="switch-confirm" autofocus>${label}</button>`;
}

function renderSwitchDialog() {
  if (!dialogOpen('switch-dialog')) return;
  updateDialogBody(renderSwitchBody());
  updateDialogFoot(renderSwitchFoot());
}

async function loadSwitchProcesses() {
  switchFlow.phase = 'loading';
  renderSwitchDialog();
  try {
    const snap = await api.get('/api/processes', { fresh: 1 });
    switchFlow.processes = snap.processes || [];
    switchFlow.phase = 'choose';
  } catch (err) {
    switchFlow.error = err;
    switchFlow.phase = 'error';
  }
  renderSwitchDialog();
}

/** Opens the switch dialog for an account. mode 'takeover' preselects stopping running agy. */
function openSwitchDialog(accountId, { mode = 'takeover' } = {}) {
  const acc = findAccount(accountId);
  if (!acc) {
    toast('找不到这个账号。', 'warning');
    return;
  }
  Object.assign(switchFlow, {
    accountId,
    email: acc.email,
    phase: 'loading',
    processes: [],
    mode: mode === 'wait' ? 'wait' : 'takeover',
    resume: savedResumeMode(),
    result: null,
    error: null
  });
  openDialog({
    title: `切换到 ${acc.email}`,
    className: 'switch-dialog',
    body: renderSwitchBody(),
    foot: renderSwitchFoot()
  });
  loadSwitchProcesses();
}

async function confirmSwitch() {
  const flow = switchFlow;
  const mode = flow.processes.length ? flow.mode : 'now';
  flow.phase = 'running';
  renderSwitchDialog();
  try {
    flow.result = await api.post('/api/accounts/switch', { accountId: flow.accountId, mode, resume: flow.resume });
    flow.phase = 'done';
    if (flow.result.overview) applyOverview(flow.result.overview);
    if (!flow.result.pending && !flow.result.already) toast(`已切换到 ${flow.email}。`, 'good');
  } catch (err) {
    // A process started after the check: show the current list again.
    if (err.code === 'AGY_RUNNING' && mode === 'now') {
      toast('刚有新的 agy 进程启动，请选择处理方式。', 'warning');
      await loadSwitchProcesses();
      return;
    }
    flow.error = err;
    flow.phase = 'error';
  }
  renderSwitchDialog();
  refreshState();
  invalidateResources('processes');
  bus.emit('processes-changed');
}

defineActions({
  'switch-open': el => openSwitchDialog(el.dataset.id, { mode: el.dataset.mode || 'takeover' }),
  'switch-confirm': () => confirmSwitch(),
  'switch-retry': () => loadSwitchProcesses(),
  'switch-goto-processes': () => {
    closeDialog(null);
    navigate('processes');
  }
});
defineInputs({
  'switch-mode': (el) => {
    switchFlow.mode = el.value === 'wait' ? 'wait' : 'takeover';
    renderSwitchDialog();
  },
  'switch-resume': (el) => {
    if (!RESUME_MODES[el.value]) return;
    switchFlow.resume = el.value;
    try { localStorage.setItem(RESUME_MODE_KEY, el.value); } catch {}
    renderSwitchDialog();
  }
});

// ===== 添加账号 =====
const loginFlow = { id: '', phase: 'idle', url: '', email: '', message: '', timer: null };

function stopLoginPolling() {
  clearTimeout(loginFlow.timer);
  loginFlow.timer = null;
}

function renderLoginBody() {
  const flow = loginFlow;
  if (flow.phase === 'starting') return html`<div class="progress-line">${raw('<span class="spinner" aria-hidden="true"></span>')}<span>正在启动 agy login…</span></div>`;
  if (flow.phase === 'awaiting-code') {
    return html`<ol class="steps">
      <li><span>在浏览器里打开授权页面，登录要添加的 Google 账号。</span>
        <span class="step-actions"><a class="btn sm primary" href="${flow.url}" target="_blank" rel="noopener noreferrer">${icon('external')}打开授权页面</a>${copyButton(flow.url, '链接')}</span></li>
      <li><span>把页面最后显示的授权码粘贴到这里。</span>
        <form data-form="login-code" class="inline-form" autocomplete="off">
          <input name="code" id="login-code" placeholder="授权码" required spellcheck="false" autofocus>
          <button type="submit" class="btn primary">完成</button>
        </form></li>
    </ol>`;
  }
  if (flow.phase === 'verifying') return html`<div class="progress-line">${raw('<span class="spinner" aria-hidden="true"></span>')}<span>正在核对授权…</span></div>`;
  if (flow.phase === 'complete') return html`<div class="result-row" data-tone="good">${icon('checkCircle')}<span>已添加 <b>${flow.email}</b>，正在读取它的额度。</span></div>`;
  return html`<div class="notice" data-tone="critical">${icon('error')}<span class="grow">${flow.message || '登录没有完成。'}</span></div>`;
}

function renderLoginDialog() {
  if (!dialogOpen('login-dialog')) return;
  updateDialogBody(renderLoginBody());
  updateDialogFoot(loginFlow.phase === 'complete' || loginFlow.phase === 'failed'
    ? html`${loginFlow.phase === 'failed' ? html`<button type="button" class="btn" data-action="account-add">重新开始</button>` : ''}<button type="button" class="btn primary" data-action="dialog-close">完成</button>`
    : html`<button type="button" class="btn" data-action="dialog-close">取消</button>`);
}

async function pollLogin() {
  stopLoginPolling();
  if (!loginFlow.id) return;
  try {
    const state = await api.get('/api/accounts/login', { id: loginFlow.id });
    const before = loginFlow.phase;
    Object.assign(loginFlow, { phase: state.phase, url: state.url || loginFlow.url, email: state.email || '', message: state.message || '' });
    if (before !== loginFlow.phase) renderLoginDialog();
    if (loginFlow.phase === 'complete') {
      await refreshState();
      const added = (store.state?.overview?.accounts || []).find(acc => acc.email === loginFlow.email);
      if (added) refreshAccountQuota(added.accountId);
      return;
    }
    if (loginFlow.phase === 'failed' || loginFlow.phase === 'cancelled') return;
    if (loginFlow.phase !== 'awaiting-code') loginFlow.timer = setTimeout(pollLogin, 1000);
  } catch (err) {
    Object.assign(loginFlow, { phase: 'failed', message: err.message });
    renderLoginDialog();
  }
}

async function openAddDialog() {
  closeMenus();
  stopLoginPolling();
  Object.assign(loginFlow, { id: '', phase: 'starting', url: '', email: '', message: '' });
  openDialog({
    title: '添加账号',
    subtitle: '用 agy login 登录另一个 Google 账号，登录信息只保存在这台电脑上。',
    className: 'login-dialog',
    body: renderLoginBody(),
    foot: html`<button type="button" class="btn" data-action="dialog-close">取消</button>`,
    onClose: () => {
      stopLoginPolling();
      if (loginFlow.id && !['complete', 'failed', 'cancelled'].includes(loginFlow.phase)) {
        api.post('/api/accounts/login/cancel', { id: loginFlow.id }).catch(() => {});
      }
      loginFlow.id = '';
    }
  });
  try {
    const state = await api.post('/api/accounts/login/start');
    Object.assign(loginFlow, { id: state.id, phase: state.phase, url: state.url || '' });
    renderLoginDialog();
    pollLogin();
  } catch (err) {
    Object.assign(loginFlow, { phase: 'failed', message: err.message });
    renderLoginDialog();
  }
}

defineActions({ 'account-add': () => openAddDialog() });
defineForms({
  'login-code': async (form) => {
    const code = form.querySelector('input[name="code"]').value.trim();
    if (!code) return;
    try {
      const state = await api.post('/api/accounts/login/finish', { id: loginFlow.id, code });
      loginFlow.phase = state.phase;
      renderLoginDialog();
      pollLogin();
    } catch (err) {
      toast(err.message, 'critical');
    }
  }
});
