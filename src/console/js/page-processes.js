/* 进程页：运行中的 agy、待续跑的会话、后台任务；新建任务的弹窗。 */

const STATE_ORDER = { quota: 0, stalled: 1, error: 2, working: 3, waiting: 4, idle: 5, unknown: 6, command: 7 };
const MAPPING_NOTES = {
  exact: '',
  registry: '',
  presence: '',
  guess: '按工作目录和启动时间推测的会话'
};
const TASK_STATUS = {
  running: { label: '运行中', tone: 'good' },
  done: { label: '已结束', tone: 'muted' },
  failed: { label: '出错退出', tone: 'critical' },
  stopped: { label: '已停止', tone: 'muted' }
};

const procView = { timer: null };

function loadProcesses(force = false) {
  return loadResource('processes', () => api.get('/api/processes', force ? { fresh: 1 } : undefined), { ttl: 3000, force }).catch(() => {});
}

function procMeta(proc) {
  const parts = [];
  if (proc.cwd) parts.push(html`<span class="path" title="${proc.cwd}">${icon('folder')}${shortPath(proc.cwd)}</span>`);
  parts.push(html`<span>PID ${proc.pid}${proc.children ? `（含 ${proc.children} 个子进程）` : ''}</span>`);
  if (proc.startedAtMs) parts.push(html`<span data-tip="${fmtDateTime(proc.startedAtMs)}">已运行 ${fmtSpan(Date.now() - proc.startedAtMs)}</span>`);
  if (proc.session?.lastActiveMs) parts.push(html`<span data-tip="${fmtDateTime(proc.session.lastActiveMs)}">${fmtRelative(proc.session.lastActiveMs)}有活动</span>`);
  if (proc.session?.model) parts.push(html`<span>${proc.session.model}</span>`);
  const ctx = proc.context;
  if (ctx) {
    const frac = ctx.limitTokens ? ctx.usedTokens / ctx.limitTokens : null;
    const level = contextLevel(frac, ctx.alertPct);
    const limitText = ctx.limitTokens ? `，${ctx.limitSource === 'model' ? '模型预算' : '上下文窗口'} ${fmtLimit(ctx.limitTokens)}` : '（没有设置上下文窗口）';
    const tip = [
      `上下文：最近一次请求用了 ${fmtInt(ctx.usedTokens)} Token${limitText}`,
      `这个会话累计 ${fmtTokens(ctx.totalTokens)} Token`,
      ...(level !== 'normal' ? ['快满了：在 agy 里输入 /compact 压缩上下文'] : [])
    ].join('\n');
    parts.push(html`<span class="ctx-chip"${level !== 'normal' ? raw(` data-tone="${level}"`) : ''} data-tip="${tip}">上下文 ${frac === null ? fmtTokens(ctx.usedTokens) : `${fmtPct(frac)}%`}</span>`);
    if (ctx.tokPerSec) parts.push(html`<span data-tip="最近一次请求的生成速度">${ctx.tokPerSec} tok/s</span>`);
  }
  return parts;
}

function procTitle(proc) {
  if (proc.kind === 'command') return proc.label;
  if (proc.session?.title) return proc.session.title;
  if (proc.session) return `会话 ${proc.session.sessionId.slice(0, 8)}`;
  return `agy 进程 ${proc.pid}`;
}

function modelPoolOf(model) {
  return /claude|gpt|\bo\d/i.test(String(model || '')) ? 'thirdParty' : 'gemini';
}

/** The saved account with the most quota left in a pool, for a session that ran out. */
function bestCandidate(pool) {
  const accounts = store.state?.overview?.accounts || [];
  return accounts
    .filter(acc => !acc.isActive && acc.saved && !acc.excluded && acc.pools?.[pool] && acc.pools[pool].frac > 0.01)
    .sort((a, b) => b.pools[pool].frac - a.pools[pool].frac)[0] || null;
}

function renderProcessCard(proc) {
  const note = MAPPING_NOTES[proc.mapping] || '';
  const resumeCmd = proc.command || '';
  const stopKey = `stop:${proc.pid}`;
  const pool = proc.session?.model ? modelPoolOf(proc.session.model) : (store.state?.switch?.pool || 'gemini');
  const recommendation = proc.state === 'quota' ? bestCandidate(pool) : null;
  return html`<article class="proc-card" data-state="${proc.state}">
    <div class="proc-head">
      ${stateBadge(proc.state, proc.stateLabel)}
      ${proc.kind === 'background' ? html`<span class="badge" data-tone="muted">管理台后台任务</span>` : ''}
      <h3 class="proc-title grow" title="${procTitle(proc)}">${proc.session ? html`<button type="button" class="link-btn" data-action="session-open" data-id="${proc.session.sessionId}">${procTitle(proc)}</button>` : procTitle(proc)}</h3>
      <div class="row-actions">
        ${recommendation ? html`<button type="button" class="btn sm primary" data-action="switch-open" data-id="${recommendation.accountId}" data-tip="切到 ${recommendation.email}（${POOL_LABELS[pool]} 剩余 ${fmtPct(recommendation.pools[pool].frac)}%），停止后接着做">${icon('swap')}换号继续</button>` : ''}
        <button type="button" class="btn sm${proc.state === 'stalled' || proc.state === 'quota' ? ' danger' : ''}" data-action="proc-stop" data-pid="${proc.pid}"${busyAttrs(stopKey)}>${icon('stop')}停止</button>
        ${menu([
          proc.session ? { label: '查看会话', icon: 'chat', action: 'session-open', data: { id: proc.session.sessionId } } : null,
          { label: '强制结束', icon: 'power', action: 'proc-kill', danger: true, data: { pid: proc.pid } },
          resumeCmd ? { label: '复制续跑命令', icon: 'copy', action: 'copy', data: { text: resumeCmd, label: '续跑命令' } } : null,
          proc.session ? { label: '复制会话 ID', icon: 'copy', action: 'copy', data: { text: proc.session.sessionId, label: '会话 ID' } } : null
        ])}
      </div>
    </div>
    ${proc.detail ? html`<p class="proc-detail" data-tone="${STATE_META[proc.state]?.tone || 'muted'}">${proc.detail}</p>` : ''}
    ${proc.state === 'working' ? activityLine(proc.activity) : ''}
    ${requestLine(proc.session?.lastRequest)}
    <div class="proc-meta">${procMeta(proc)}</div>
    ${note ? html`<p class="muted small">${icon('info')}${note}</p>` : ''}
    ${!proc.session && proc.kind === 'session' ? html`<p class="muted small">${icon('info')}找不到对应的会话，停止后不能自动续跑。</p>` : ''}
  </article>`;
}


function renderTickets(tickets) {
  if (!tickets.length) return '';
  return html`<section class="section">
    <div class="section-head"><h2>待续跑</h2><span class="muted small">停止时记下的会话，可以在新终端打开，或让 agy 在后台接着做。</span></div>
    <div class="ticket-list">${tickets.map(ticket => html`<article class="ticket">
      <div class="ticket-main">
        <h3 class="ellipsis" title="${ticket.title || ticket.sessionId}">${ticket.title || `会话 ${ticket.sessionId.slice(0, 8)}`}</h3>
        <div class="proc-meta">
          <span>${ticket.interrupted ? html`<span class="warn-text">停止时任务还在进行</span>` : '停止时在等待输入'}</span>
          <span data-tip="${fmtDateTime(ticket.stoppedAtMs)}">${fmtRelative(ticket.stoppedAtMs)}停止</span>
          ${ticket.cwd ? html`<span class="path" title="${ticket.cwd}">${icon('folder')}${shortPath(ticket.cwd)}</span>` : ''}
          ${ticket.reason ? html`<span>${ticket.reason}</span>` : ''}
        </div>
      </div>
      <div class="row-actions">
        <button type="button" class="btn sm primary" data-action="ticket-resume" data-id="${ticket.id}" data-mode="terminal"${busyAttrs(`resume:${ticket.id}`)}>${icon('terminal')}新终端打开</button>
        <button type="button" class="btn sm" data-action="ticket-resume" data-id="${ticket.id}" data-mode="background"${busyAttrs(`resume:${ticket.id}`)} data-tip="${ticket.interrupted ? '在后台发送续跑提示词，接着做被打断的任务' : '这个会话停止时在等待输入，后台继续会发送续跑提示词'}">${icon('play')}后台继续</button>
        ${menu([
          { label: '复制续跑命令', icon: 'copy', action: 'copy', data: { text: ticket.command, label: '续跑命令' } },
          { label: '不再提醒', icon: 'close', action: 'ticket-dismiss', data: { id: ticket.id } }
        ])}
      </div>
    </article>`)}</div>
  </section>`;
}

function renderTasks(tasks) {
  if (!tasks.length) return '';
  return html`<section class="section">
    <div class="section-head"><h2>后台任务</h2><span class="muted small">管理台在后台启动的 agy，输出写在日志里。</span></div>
    <div class="task-list">${tasks.map((task) => {
      const meta = TASK_STATUS[task.status] || { label: task.status, tone: 'muted' };
      const end = task.endedAtMs || Date.now();
      return html`<div class="task-row">
        <span class="badge" data-tone="${meta.tone}"><span class="dot"></span>${meta.label}${task.status === 'failed' && task.exitCode !== null ? `（${task.exitCode}）` : ''}</span>
        <span class="grow ellipsis" title="${task.title || task.sessionId || ''}"><span class="tag first">${task.kind === 'launch' ? '新任务' : '续跑'}</span>${task.title || (task.sessionId ? `会话 ${task.sessionId.slice(0, 8)}` : '后台任务')}</span>
        <span class="muted small">${fmtClock(task.startedAtMs)} 开始 · ${task.status === 'running' ? '已' : '共'}${fmtSpan(end - task.startedAtMs)}</span>
        <div class="row-actions">
          <button type="button" class="btn sm ghost" data-action="task-log" data-id="${task.id}">${icon('file')}输出</button>
          ${task.status === 'running' ? html`<button type="button" class="btn sm" data-action="task-stop" data-id="${task.id}"${busyAttrs(`task-stop:${task.id}`)}>${icon('stop')}停止</button>` : ''}
        </div>
      </div>`;
    })}</div>
  </section>`;
}

function renderSessionsLink(snap) {
  const count = (snap.recent || []).length;
  return html`<p class="more-link"><a href="#/sessions">${icon('chat')}全部会话</a><span class="muted small">${count ? '已经停下的对话、更早的任务都在这里，可以接着做。' : '在这里查看和继续所有 agy 对话。'}</span></p>`;
}

function renderProcessesSummary(snap) {
  const c = snap.counts || {};
  const parts = [];
  if (c.working) parts.push(`${c.working} 个运行中`);
  if (c.waiting) parts.push(`${c.waiting} 个等待输入`);
  if (c.stalled) parts.push(`${c.stalled} 个可能卡住`);
  if (c.quota) parts.push(`${c.quota} 个额度用尽`);
  if (c.error) parts.push(`${c.error} 个出错停下`);
  const other = (c.total || 0) - (c.working || 0) - (c.waiting || 0) - (c.stalled || 0) - (c.quota || 0) - (c.error || 0);
  if (other > 0) parts.push(`${other} 个其他`);
  return parts.join(' · ');
}

definePage('processes', {
  title: '进程',
  mount(view) {
    patch(view, html`<div class="page">
      <header class="page-head">
        <div class="grow"><h1>进程</h1><p class="muted" id="proc-summary">正在读取运行中的 agy…</p></div>
        <div class="page-actions">
          <button type="button" class="btn" data-action="proc-refresh" id="btn-proc-refresh">${icon('refresh')}刷新</button>
          <button type="button" class="btn danger" data-action="proc-stop-all" id="btn-stop-all" hidden>${icon('stop')}全部停止</button>
          <button type="button" class="btn primary" data-action="launch-open" title="新建任务（N）">${icon('plus')}新建任务</button>
        </div>
      </header>
      <div id="proc-pending"></div>
      <section class="section">
        <div class="section-head"><h2>正在运行</h2><span class="muted small" id="proc-checked"></span></div>
        <div id="proc-list"></div>
      </section>
      <div id="proc-tickets"></div>
      <div id="proc-tasks"></div>
      <div id="proc-more"></div>
    </div>`);
    loadProcesses(true);
    clearInterval(procView.timer);
    procView.timer = setInterval(() => {
      if (!document.hidden && !dialogEl().open) loadProcesses(true);
    }, 5000);
    this.render();
  },
  unmount() {
    clearInterval(procView.timer);
    procView.timer = null;
  },
  render() {
    const entry = peekResource('processes');
    const snap = entry?.data;
    const sw = store.state?.switch || {};
    if (!snap) {
      patch($('#proc-list'), entry?.error ? errorBox(entry.error, 'proc-refresh') : skeleton(3));
      return;
    }
    const list = [...snap.processes].sort((a, b) => (STATE_ORDER[a.state] ?? 9) - (STATE_ORDER[b.state] ?? 9) || (a.startedAtMs || 0) - (b.startedAtMs || 0));
    patch($('#proc-summary'), list.length ? renderProcessesSummary(snap) : '没有正在运行的 agy。');
    patch($('#proc-checked'), `${fmtClock(snap.checkedAt)} 检查`);
    patch($('#proc-pending'), sw.pending ? html`<div class="notice" data-tone="accent">${icon('clock')}<span class="grow">这些进程全部退出后，会自动切换到 <b>${sw.pending.email}</b>。</span>
      <button type="button" class="btn sm" data-action="switch-open" data-id="${sw.pending.accountId}" data-mode="takeover">现在停止并切换</button>
      <button type="button" class="btn sm ghost" data-action="switch-cancel-pending">取消切换</button></div>` : '');
    patch($('#proc-list'), list.length
      ? html`<div class="proc-list">${list.map(proc => renderProcessCard(proc))}</div>`
      : emptyState('没有正在运行的 agy', '在终端里启动 agy，或者在这里新建一个任务，就会显示它的会话和状态。', html`<button type="button" class="btn primary" data-action="launch-open">${icon('plus')}新建任务</button>`));
    const stopAll = $('#btn-stop-all');
    if (stopAll) {
      stopAll.hidden = list.length < 2;
      stopAll.disabled = isBusy('stop-all');
    }
    patch($('#proc-tickets'), renderTickets(snap.tickets || []));
    patch($('#proc-tasks'), renderTasks(snap.tasks || []));
    patch($('#proc-more'), renderSessionsLink(snap));
  },
  onServerEvent(name, payload) {
    if (name === 'changed' && payload.topics?.includes('processes')) loadProcesses(true);
  }
});

// ===== 操作 =====
function afterProcessChange() {
  loadProcesses(true);
  refreshState({ soon: true });
  bus.emit('work-changed');
}

/** Asks, then stops. Resolves true when the processes were stopped. */
async function stopProcesses({ pids = null, force = false }) {
  const snap = peekResource('processes')?.data || await loadProcesses(true);
  const targets = (snap?.processes || []).filter(p => pids === null || pids.includes(p.pid));
  const withSession = targets.filter(p => p.session && p.kind !== 'command').length;
  const names = targets.slice(0, 3).map(procTitle).join('、') + (targets.length > 3 ? ` 等 ${targets.length} 个` : '');
  const ok = await confirmAction({
    title: force ? '强制结束进程' : (pids === null ? '停止全部 agy' : '停止进程'),
    message: `${force ? '强制结束' : '停止'} ${names || '所选进程'}？`,
    detail: `${force ? '直接结束进程和它启动的命令，不给 agy 收尾的时间。' : 'agy 会先收到退出信号，几秒内没有退出再强制结束，它启动的命令也会一起结束。'}${withSession ? ` 停止后 ${withSession} 个会话会进入「待续跑」，随时可以接着做。` : ''}`,
    confirmLabel: force ? '强制结束' : '停止',
    danger: true
  });
  if (!ok) return false;
  const key = pids === null ? 'stop-all' : `stop:${pids[0]}`;
  const done = await runTask(key, async () => {
    const out = await api.post('/api/processes/stop', pids === null ? { all: true, force } : { pids, force });
    if (out.failed?.length) toast(`${out.failed.length} 个进程没有停止：${out.failed.map(f => `PID ${f.pid}`).join('、')}。可以再试一次强制结束。`, 'critical');
    else toast(`已停止 ${out.stopped.length} 个进程${out.tickets?.length ? `，${out.tickets.length} 个会话进入待续跑` : ''}。`, 'good');
    afterProcessChange();
    return true;
  });
  return Boolean(done);
}

/** Continues a stopped session by its resume ticket or its id. Resolves the server's answer, or undefined. */
async function resumeSession({ ticketId = null, sessionId = null, mode = 'terminal', prompt = '', quiet = false }) {
  const key = `resume:${ticketId || sessionId}`;
  return runTask(key, async () => {
    const body = ticketId ? { ticketId, mode } : { sessionId, mode };
    if (prompt) body.prompt = prompt;
    const out = await api.post('/api/processes/resume', body);
    if (!quiet) toast(mode === 'background' ? '已在后台继续，可以在「后台任务」里查看输出。' : '已在新终端窗口打开会话。', 'good');
    afterProcessChange();
    return out;
  });
}

const taskLogState = { id: '', timer: null };
async function showTaskLog(id) {
  taskLogState.id = id;
  openDialog({
    title: '后台任务输出',
    wide: true,
    className: 'log-dialog',
    body: html`<pre class="log-output" id="task-log">正在读取…</pre>`,
    foot: html`<button type="button" class="btn" data-action="task-log-copy">${icon('copy')}复制</button><button type="button" class="btn primary" data-action="dialog-close">关闭</button>`,
    onClose: () => {
      clearTimeout(taskLogState.timer);
      taskLogState.id = '';
    }
  });
  const load = async () => {
    if (taskLogState.id !== id) return;
    try {
      const out = await api.get('/api/processes/task-log', { id });
      const el = $('#task-log');
      if (!el) return;
      const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 24;
      el.textContent = out.text || '（还没有输出）';
      if (atBottom) el.scrollTop = el.scrollHeight;
      if (out.status === 'running') taskLogState.timer = setTimeout(load, 2000);
    } catch (err) {
      const el = $('#task-log');
      if (el) el.textContent = err.message;
    }
  };
  load();
}

defineActions({
  'proc-refresh': () => runTask('proc-refresh', () => loadProcesses(true)),
  'proc-stop': (el) => {
    closeMenus();
    stopProcesses({ pids: [Number(el.dataset.pid)] });
  },
  'proc-kill': (el) => {
    closeMenus();
    stopProcesses({ pids: [Number(el.dataset.pid)], force: true });
  },
  'proc-stop-all': () => stopProcesses({ pids: null }),
  'ticket-resume': el => resumeSession({ ticketId: el.dataset.id, mode: el.dataset.mode }),
  'ticket-dismiss': (el) => {
    closeMenus();
    runTask(`dismiss:${el.dataset.id}`, async () => {
      await api.post('/api/processes/dismiss', { ticketId: el.dataset.id });
      afterProcessChange();
    });
  },
  'session-resume': (el) => {
    closeMenus();
    resumeSession({ sessionId: el.dataset.id, mode: 'terminal' });
  },
  'task-log': el => showTaskLog(el.dataset.id),
  'task-log-copy': () => copyText($('#task-log')?.textContent || '', '输出'),
  'task-stop': el => runTask(`task-stop:${el.dataset.id}`, async () => {
    await api.post('/api/processes/task-stop', { id: el.dataset.id });
    afterProcessChange();
  }, { success: '已停止后台任务。' })
});

bus.on('processes-changed', () => loadProcesses(true));

// ===== 新建任务 =====
const LAUNCH_KEY = 'agy-console-launch';
const LAUNCH_MODES = {
  terminal: { title: '新终端打开 agy', hint: '打开一个终端窗口，在里面和 agy 对话。写好的内容会先复制，粘贴进去即可。' },
  background: { title: '后台运行', hint: '不开窗口，执行 agy -p <要做的事>，做完就结束，输出写进日志。' }
};

function launchPrefs() {
  try {
    const value = JSON.parse(localStorage.getItem(LAUNCH_KEY) || '{}');
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

function renderLaunchModes(mode) {
  return Object.entries(LAUNCH_MODES).map(([key, meta]) => html`<label class="choice${key === mode ? ' selected' : ''}">
    <input type="radio" name="mode" value="${key}" data-change="launch-mode"${attrIf('checked', key === mode)}>
    <span class="choice-body"><span class="choice-title">${meta.title}</span><span class="choice-hint">${meta.hint}</span></span>
  </label>`);
}

function renderLaunchFolders(data) {
  const folders = data?.folders || [];
  patch($('#launch-folder-list'), folders.map(f => html`<option value="${f.cwd}"></option>`));
  patch($('#launch-chips'), folders.length
    ? html`<span class="muted small">最近：</span>${folders.slice(0, 6).map(f => html`<button type="button" class="chip" data-action="launch-pick" data-cwd="${f.cwd}" title="${f.cwd}">${basename(f.cwd)}</button>`)}`
    : '');
}

function openLaunchDialog({ cwd = '' } = {}) {
  const prefs = launchPrefs();
  const mode = LAUNCH_MODES[prefs.mode] ? prefs.mode : 'terminal';
  openDialog({
    title: '新建任务',
    subtitle: '在一个文件夹里启动 agy，用当前登录的账号。',
    className: 'launch-dialog',
    body: html`<form data-form="launch" id="launch-form" class="stack" autocomplete="off" novalidate>
      <div class="field">
        <label class="field-label" for="launch-cwd">文件夹</label>
        <input id="launch-cwd" name="cwd" required spellcheck="false" list="launch-folder-list" placeholder="/home/me/project 或 ~/project" value="${cwd || prefs.cwd || ''}"${attrIf('autofocus', !(cwd || prefs.cwd))}>
        <datalist id="launch-folder-list"></datalist>
        <div class="chips" id="launch-chips"></div>
      </div>
      <label class="field">
        <span class="field-label">要做的事</span>
        <textarea id="launch-prompt" name="prompt" rows="4" maxlength="4000" placeholder="例如：把登录页的单元测试修好，然后运行 npm test"${attrIf('autofocus', Boolean(cwd || prefs.cwd))}></textarea>
      </label>
      <fieldset class="choice-group" id="launch-modes">${renderLaunchModes(mode)}</fieldset>
      <p class="form-error" id="launch-error" role="alert" hidden></p>
    </form>`,
    foot: html`<button type="button" class="btn" data-action="dialog-close">取消</button>
      <button type="submit" form="launch-form" class="btn primary" id="launch-submit">${icon('play')}开始</button>`
  });
  const cached = peekResource('folders')?.data;
  if (cached) renderLaunchFolders(cached);
  loadResource('folders', () => api.get('/api/processes/folders'), { ttl: 60000 })
    .then((data) => { if (dialogOpen('launch-dialog')) renderLaunchFolders(data); })
    .catch(() => {});
}

function launchError(message) {
  const el = $('#launch-error');
  if (!el) return;
  el.textContent = message || '';
  el.hidden = !message;
}

defineActions({
  'launch-open': (el) => {
    closeMenus();
    openLaunchDialog({ cwd: el?.dataset?.cwd || '' });
  },
  'launch-pick': (el) => {
    const input = $('#launch-cwd');
    if (!input) return;
    input.value = el.dataset.cwd || '';
    launchError('');
    $('#launch-prompt')?.focus();
  }
});

defineInputs({
  'launch-mode': (el) => {
    patch($('#launch-modes'), renderLaunchModes(el.value));
  }
});

defineForms({
  launch: async (form) => {
    const cwd = form.cwd.value.trim();
    const prompt = form.prompt.value.trim();
    const mode = form.querySelector('input[name="mode"]:checked')?.value || 'terminal';
    if (!cwd) {
      launchError('请填写文件夹。');
      form.cwd.focus();
      return;
    }
    if (mode === 'background' && !prompt) {
      launchError('后台运行需要写明要做的事。');
      form.prompt.focus();
      return;
    }
    launchError('');
    try { localStorage.setItem(LAUNCH_KEY, JSON.stringify({ cwd, mode })); } catch {}
    // Copy before the request: browsers allow the clipboard only right after a click.
    const copied = mode === 'terminal' && prompt ? await writeClipboard(prompt) : false;
    const button = $('#launch-submit');
    if (button) {
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
    }
    try {
      const out = await api.post('/api/processes/launch', { cwd, prompt, mode });
      closeDialog(null);
      invalidateResources('folders');
      afterProcessChange();
      if (mode === 'background') {
        toast('已在后台开始，下面是 agy 的输出。', 'good');
        if (out.taskId) showTaskLog(out.taskId);
      } else {
        toast(copied ? '已在新终端打开 agy，要做的事已复制，粘贴进去即可。' : '已在新终端打开 agy。', 'good');
      }
    } catch (err) {
      if (err?.status !== 401) launchError(err?.message || '没有启动成功。');
    } finally {
      if (button?.isConnected) {
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    }
  }
});
