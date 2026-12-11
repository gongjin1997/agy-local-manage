/* 进程页：运行中的 agy、待续跑的会话、后台任务与最近会话。 */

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
      <h3 class="proc-title grow" title="${procTitle(proc)}">${procTitle(proc)}</h3>
      <div class="row-actions">
        ${recommendation ? html`<button type="button" class="btn sm primary" data-action="switch-open" data-id="${recommendation.accountId}" data-tip="切到 ${recommendation.email}（${POOL_LABELS[pool]} 剩余 ${fmtPct(recommendation.pools[pool].frac)}%），停止后接着做">${icon('swap')}换号继续</button>` : ''}
        <button type="button" class="btn sm${proc.state === 'stalled' || proc.state === 'quota' ? ' danger' : ''}" data-action="proc-stop" data-pid="${proc.pid}"${busyAttrs(stopKey)}>${icon('stop')}停止</button>
        ${menu([
          { label: '强制结束', icon: 'power', action: 'proc-kill', danger: true, data: { pid: proc.pid } },
          resumeCmd ? { label: '复制续跑命令', icon: 'copy', action: 'copy', data: { text: resumeCmd, label: '续跑命令' } } : null,
          proc.session ? { label: '复制会话 ID', icon: 'copy', action: 'copy', data: { text: proc.session.sessionId, label: '会话 ID' } } : null
        ])}
      </div>
    </div>
    ${proc.detail ? html`<p class="proc-detail" data-tone="${STATE_META[proc.state]?.tone || 'muted'}">${proc.detail}</p>` : ''}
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
        <span class="grow ellipsis" title="${task.title || task.sessionId}">${task.title || `会话 ${task.sessionId.slice(0, 8)}`}</span>
        <span class="muted small">${fmtClock(task.startedAtMs)} 开始 · ${task.status === 'running' ? '已' : '共'}${fmtSpan(end - task.startedAtMs)}</span>
        <div class="row-actions">
          <button type="button" class="btn sm ghost" data-action="task-log" data-id="${task.id}">${icon('file')}输出</button>
          ${task.status === 'running' ? html`<button type="button" class="btn sm" data-action="task-stop" data-id="${task.id}"${busyAttrs(`task-stop:${task.id}`)}>${icon('stop')}停止</button>` : ''}
        </div>
      </div>`;
    })}</div>
  </section>`;
}

function renderRecent(recent) {
  if (!recent.length) return '';
  return html`<section class="section">
    <details class="recent"${attrIf('open', procView.recentOpen)}>
      <summary data-action="recent-toggle"><h2>最近的会话</h2><span class="muted small">没有在运行的会话也可以接着做</span></summary>
      <div class="recent-list">${recent.map(s => html`<div class="recent-row">
        <div class="grow">
          <div class="ellipsis" title="${s.title || s.sessionId}">${s.title || `会话 ${s.sessionId.slice(0, 8)}`}</div>
          <div class="proc-meta">
            ${s.lastActiveMs ? html`<span>${fmtRelative(s.lastActiveMs)}</span>` : ''}
            ${s.cwd ? html`<span class="path" title="${s.cwd}">${icon('folder')}${shortPath(s.cwd)}</span>` : ''}
            ${s.model ? html`<span>${s.model}</span>` : ''}
          </div>
        </div>
        <div class="row-actions">
          <button type="button" class="btn sm" data-action="session-resume" data-id="${s.sessionId}"${attrIf('disabled', !s.cwd)}${busyAttrs(`resume:${s.sessionId}`)}>${icon('terminal')}新终端打开</button>
          ${copyButton(s.command)}
        </div>
      </div>`)}</div>
    </details>
  </section>`;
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
        </div>
      </header>
      <div id="proc-pending"></div>
      <section class="section">
        <div class="section-head"><h2>正在运行</h2><span class="muted small" id="proc-checked"></span></div>
        <div id="proc-list"></div>
      </section>
      <div id="proc-tickets"></div>
      <div id="proc-tasks"></div>
      <div id="proc-recent"></div>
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
      : emptyState('没有正在运行的 agy', '在终端里启动 agy 后，这里会显示它的会话和状态。'));
    const stopAll = $('#btn-stop-all');
    if (stopAll) {
      stopAll.hidden = list.length < 2;
      stopAll.disabled = isBusy('stop-all');
    }
    patch($('#proc-tickets'), renderTickets(snap.tickets || []));
    patch($('#proc-tasks'), renderTasks(snap.tasks || []));
    patch($('#proc-recent'), renderRecent(snap.recent || []));
  },
  onServerEvent(name, payload) {
    if (name === 'changed' && payload.topics?.includes('processes')) loadProcesses(true);
  }
});

// ===== 操作 =====
function afterProcessChange() {
  loadProcesses(true);
  refreshState({ soon: true });
}

async function stopProcesses({ pids = null, force = false }) {
  const snap = peekResource('processes')?.data;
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
  if (!ok) return;
  const key = pids === null ? 'stop-all' : `stop:${pids[0]}`;
  await runTask(key, async () => {
    const out = await api.post('/api/processes/stop', pids === null ? { all: true, force } : { pids, force });
    if (out.failed?.length) toast(`${out.failed.length} 个进程没有停止：${out.failed.map(f => `PID ${f.pid}`).join('、')}。可以再试一次强制结束。`, 'critical');
    else toast(`已停止 ${out.stopped.length} 个进程${out.tickets?.length ? `，${out.tickets.length} 个会话进入待续跑` : ''}。`, 'good');
    afterProcessChange();
  });
}

async function resumeTicket(id, mode, sessionId = null) {
  const key = `resume:${id || sessionId}`;
  await runTask(key, async () => {
    const out = await api.post('/api/processes/resume', id ? { ticketId: id, mode } : { sessionId, mode });
    toast(mode === 'background' ? '已在后台继续，可以在「后台任务」里查看输出。' : '已在新终端窗口打开会话。', 'good');
    afterProcessChange();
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
  'proc-stop': el => stopProcesses({ pids: [Number(el.dataset.pid)] }),
  'proc-kill': (el) => {
    closeMenus();
    stopProcesses({ pids: [Number(el.dataset.pid)], force: true });
  },
  'proc-stop-all': () => stopProcesses({ pids: null }),
  'ticket-resume': el => resumeTicket(el.dataset.id, el.dataset.mode),
  'ticket-dismiss': (el) => {
    closeMenus();
    runTask(`dismiss:${el.dataset.id}`, async () => {
      await api.post('/api/processes/dismiss', { ticketId: el.dataset.id });
      afterProcessChange();
    });
  },
  'session-resume': el => resumeTicket(null, 'terminal', el.dataset.id),
  'task-log': el => showTaskLog(el.dataset.id),
  'task-log-copy': () => copyText($('#task-log')?.textContent || '', '输出'),
  'task-stop': el => runTask(`task-stop:${el.dataset.id}`, async () => {
    await api.post('/api/processes/task-stop', { id: el.dataset.id });
    afterProcessChange();
  }, { success: '已停止后台任务。' }),
  'recent-toggle': (el, event) => {
    // Let <details> toggle itself; remember the state across re-renders.
    event.preventDefault();
    procView.recentOpen = !procView.recentOpen;
    renderCurrentPage();
  }
});

bus.on('processes-changed', () => loadProcesses(true));
