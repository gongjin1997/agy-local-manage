/* 会话页：所有 agy 对话，按状态、文件夹和关键字筛选；详情里看最近的步骤，接着做或停止。 */

const SESSION_FILTERS = [['all', '全部'], ['running', '运行中'], ['pending', '待续跑']];
const SESSION_PAGE = 30;
const sessionsView = { q: '', filter: 'all', cwd: '', data: null, error: null, loading: false, seq: 0, timer: null, searchTimer: null };

/**
 * reset: first page for new filters. refresh: the rows already shown, again.
 * more: the next page, appended.
 */
async function loadSessions(mode = 'refresh') {
  const seq = ++sessionsView.seq;
  const shown = sessionsView.data?.items || [];
  const offset = mode === 'more' ? shown.length : 0;
  const limit = mode === 'refresh' ? Math.min(100, Math.max(SESSION_PAGE, shown.length)) : SESSION_PAGE;
  sessionsView.loading = true;
  renderCurrentPage();
  try {
    const out = await api.get('/api/sessions', { q: sessionsView.q, filter: sessionsView.filter, cwd: sessionsView.cwd, offset, limit });
    if (seq !== sessionsView.seq) return;
    if (mode === 'more' && sessionsView.data) {
      const ids = new Set(shown.map(item => item.sessionId));
      sessionsView.data = { ...out, items: [...shown, ...out.items.filter(item => !ids.has(item.sessionId))] };
    } else {
      sessionsView.data = out;
    }
    sessionsView.error = null;
  } catch (err) {
    if (seq === sessionsView.seq) sessionsView.error = err;
  } finally {
    if (seq === sessionsView.seq) {
      sessionsView.loading = false;
      renderCurrentPage();
    }
  }
}

function sessionName(item) {
  return item.title || `会话 ${item.sessionId.slice(0, 8)}`;
}

function sessionBadge(item) {
  if (item.process) return stateBadge(item.process.state, item.process.stateLabel);
  if (item.ticketId) return html`<span class="badge" data-tone="accent"><span class="dot"></span>待续跑</span>`;
  if (item.lastError) return html`<span class="badge" data-tone="serious" data-tip="${item.lastError}"><span class="dot"></span>上次出错</span>`;
  return '';
}

function sessionMetaParts(item) {
  const parts = [];
  if (item.cwd) parts.push(html`<span class="path" title="${item.cwd}">${icon('folder')}${shortPath(item.cwd)}</span>`);
  if (item.lastActiveMs) parts.push(html`<span data-tip="${fmtDateTime(item.lastActiveMs)}">${fmtRelative(item.lastActiveMs)}</span>`);
  if (item.stepCount) parts.push(html`<span>${fmtInt(item.stepCount)} 步</span>`);
  if (item.model) parts.push(html`<span>${item.model}</span>`);
  if (item.isSubagent) parts.push(html`<span>子任务</span>`);
  return parts;
}

/** What a running agy is doing right now, with how long it has been at it. */
function activityLine(activity) {
  if (!activity?.text) return '';
  const since = activity.sinceMs ? ` · ${fmtSpan(Date.now() - activity.sinceMs)}` : '';
  return html`<p class="activity-line">${icon('terminal')}<span class="ellipsis" title="${activity.text}">正在${activity.text}${since}</span></p>`;
}

function requestLine(text) {
  if (!text) return '';
  return html`<p class="request-line" title="${text}"><span class="who">你</span><span class="ellipsis">${text}</span></p>`;
}

function renderSessionRow(item) {
  const running = Boolean(item.process);
  return html`<article class="session-row" data-state="${item.process?.state || (item.ticketId ? 'pending' : 'idle')}">
    <div class="session-main">
      <div class="session-head">
        ${sessionBadge(item)}
        <button type="button" class="link-btn session-title" data-action="session-open" data-id="${item.sessionId}" title="${sessionName(item)}">${sessionName(item)}</button>
      </div>
      <div class="proc-meta">${sessionMetaParts(item)}</div>
      ${running && item.process.state === 'working' ? activityLine(item.process.activity) : ''}
      ${requestLine(item.lastRequest)}
    </div>
    <div class="row-actions">
      ${running ? '' : html`<button type="button" class="btn sm" data-action="session-resume" data-id="${item.sessionId}"${attrIf('disabled', !item.cwd)}${busyAttrs(`resume:${item.sessionId}`)} data-tip="${item.cwd ? '在新终端窗口接着这个对话' : '不知道这个会话的工作目录'}">${icon('terminal')}新终端打开</button>`}
      <button type="button" class="btn sm ghost" data-action="session-open" data-id="${item.sessionId}">查看</button>
      ${menu([
        running ? { label: '停止', icon: 'stop', action: 'proc-stop', danger: true, data: { pid: item.process.pid } } : null,
        { label: '复制续跑命令', icon: 'copy', action: 'copy', data: { text: item.command, label: '续跑命令' } },
        { label: '复制会话 ID', icon: 'copy', action: 'copy', data: { text: item.sessionId, label: '会话 ID' } },
        item.cwd ? { label: '在这个文件夹新建任务', icon: 'plus', action: 'launch-open', data: { cwd: item.cwd } } : null
      ])}
    </div>
  </article>`;
}

function sessionsSummary(data) {
  if (!data) return '正在读取会话…';
  const parts = [`${fmtInt(data.total)} 个会话`];
  if (sessionsView.q || sessionsView.cwd || sessionsView.filter !== 'all') parts[0] = `找到 ${fmtInt(data.total)} 个会话`;
  if (data.counts?.running) parts.push(`${data.counts.running} 个运行中`);
  if (data.counts?.pending) parts.push(`${data.counts.pending} 个待续跑`);
  return parts.join(' · ');
}

definePage('sessions', {
  title: '会话',
  mount(view) {
    patch(view, html`<div class="page fill">
      <header class="page-head">
        <div class="grow"><h1>会话</h1><p class="muted" id="sessions-summary">正在读取会话…</p></div>
        <div class="page-actions">
          <button type="button" class="btn" data-action="sessions-refresh">${icon('refresh')}刷新</button>
          <button type="button" class="btn primary" data-action="launch-open" title="新建任务（N）">${icon('plus')}新建任务</button>
        </div>
      </header>
      <div class="toolbar">
        <input type="search" id="sessions-q" data-input="sessions-search" placeholder="搜索标题、文件夹或会话 ID" aria-label="搜索会话">
        <div class="segmented" role="group" aria-label="状态" id="sessions-filters"></div>
        <select id="sessions-folder" data-change="sessions-folder" aria-label="文件夹"></select>
      </div>
      <div id="sessions-body" class="fill-body"></div>
    </div>`);
    $('#sessions-q').value = sessionsView.q;
    loadSessions(sessionsView.data ? 'refresh' : 'reset');
    clearInterval(sessionsView.timer);
    sessionsView.timer = setInterval(() => {
      if (!document.hidden && !dialogEl().open) loadSessions('refresh');
    }, 15000);
    this.render();
  },
  unmount() {
    clearInterval(sessionsView.timer);
    sessionsView.timer = null;
  },
  render() {
    const data = sessionsView.data;
    patch($('#sessions-summary'), sessionsSummary(data));
    patch($('#sessions-filters'), SESSION_FILTERS.map(([key, label]) => {
      const count = key === 'running' ? data?.counts?.running : key === 'pending' ? data?.counts?.pending : null;
      return html`<button type="button" data-action="sessions-filter" data-filter="${key}" aria-pressed="${ariaBool(sessionsView.filter === key)}">${label}${count ? html`<span class="seg-count">${count}</span>` : ''}</button>`;
    }));
    const folders = data?.folders || [];
    const selected = sessionsView.cwd;
    patch($('#sessions-folder'), html`<option value="">全部文件夹</option>${selected && !folders.some(f => f.cwd === selected) ? html`<option value="${selected}" selected>${shortPath(selected, 40)}</option>` : ''}${folders.map(f => html`<option value="${f.cwd}"${attrIf('selected', f.cwd === selected)}>${shortPath(f.cwd, 40)}（${f.count}）</option>`)}`);
    const body = $('#sessions-body');
    if (!data) {
      patch(body, sessionsView.error ? errorBox(sessionsView.error, 'sessions-refresh') : skeleton(4));
      return;
    }
    if (body) body.setAttribute('aria-busy', sessionsView.loading ? 'true' : 'false');
    if (!data.items.length) {
      const filtered = sessionsView.q || sessionsView.cwd || sessionsView.filter !== 'all';
      patch(body, filtered
        ? emptyState('没有符合条件的会话', '换个关键字，或者清除筛选。', html`<button type="button" class="btn" data-action="sessions-clear">清除筛选</button>`)
        : emptyState('还没有 agy 会话', '在终端里用过 agy 之后，对话会出现在这里。', html`<button type="button" class="btn primary" data-action="launch-open">${icon('plus')}新建任务</button>`));
      return;
    }
    const rest = data.total - data.items.length;
    patch(body, html`${sessionsView.error ? errorBox(sessionsView.error, 'sessions-refresh') : ''}
      <div class="session-list">${data.items.map(renderSessionRow)}${rest > 0 ? html`<div class="load-more"><button type="button" class="btn" data-action="sessions-more"${attrIf('disabled', sessionsView.loading)}>加载更多（还有 ${fmtInt(rest)} 个）</button></div>` : ''}</div>`);
  },
  onServerEvent(name, payload) {
    if (name === 'changed' && payload.topics?.includes('processes')) loadSessions('refresh');
  }
});

defineActions({
  'sessions-refresh': () => runTask('sessions-refresh', () => loadSessions('refresh')),
  'sessions-more': () => loadSessions('more'),
  'sessions-filter': (el) => {
    sessionsView.filter = el.dataset.filter || 'all';
    loadSessions('reset');
  },
  'sessions-clear': () => {
    sessionsView.q = '';
    sessionsView.cwd = '';
    sessionsView.filter = 'all';
    const input = $('#sessions-q');
    if (input) input.value = '';
    loadSessions('reset');
  },
  'session-open': (el) => {
    closeMenus();
    openSessionDetail(el.dataset.id);
  }
});
defineInputs({
  'sessions-search': (el) => {
    clearTimeout(sessionsView.searchTimer);
    sessionsView.searchTimer = setTimeout(() => {
      sessionsView.q = el.value.trim();
      loadSessions('reset');
    }, 250);
  },
  'sessions-folder': (el) => {
    sessionsView.cwd = el.value;
    loadSessions('reset');
  }
});

// ===== 会话详情 =====
const STEP_KINDS = {
  user: { label: '你', tone: 'accent' },
  assistant: { label: 'agy', tone: 'info' },
  tool: { label: '结果', tone: 'muted' },
  checkpoint: { label: '小结', tone: 'muted' },
  other: { label: '记录', tone: 'muted' }
};
const detailView = {
  id: '', data: null, error: null, timer: null, open: new Set(), first: true,
  // Steps, files or commands; kept when another session is opened.
  tab: 'steps', tools: null, toolsError: null, fileFilter: 'all', cmdFilter: 'all', openCmd: new Set(),
  // Every request of the session with its timing and cost.
  reqs: null, reqsError: null, reqMetric: 'tps'
};
const DETAIL_TABS = [['steps', '步骤'], ['requests', '请求'], ['files', '文件'], ['commands', '命令']];
const TOOL_TABS = new Set(['files', 'commands']);
const CMD_FILTERS = [['all', '全部'], ['failed', '失败'], ['background', '后台'], ['slow', '耗时长']];
const CMD_STATUS = {
  ok: { label: '完成', tone: 'good' },
  failed: { label: '失败', tone: 'critical' },
  background: { label: '后台', tone: 'info' },
  open: { label: '运行中', tone: 'good' },
  noresult: { label: '没有结果', tone: 'muted' }
};

function firstLine(text, max = 120) {
  const line = String(text || '').split('\n').find(row => row.trim()) || '';
  return line.trim().length > max ? `${line.trim().slice(0, max)}…` : line.trim();
}

function stepKey(step, i) {
  return `${step.index ?? 'n'}:${step.atMs ?? i}:${step.kind}`;
}

/** A path inside the session's folder, shown from that folder. */
function relativeTo(text, cwd) {
  const value = String(text || '');
  const base = String(cwd || '').replace(/[\\/]+$/, '');
  if (!base || value.length <= base.length || !value.startsWith(base)) return value;
  const rest = value.slice(base.length);
  return /^[\\/]/.test(rest) ? rest.slice(1) : value;
}

/** Index of the step whose tool call has no result yet. */
function runningStepIndex(d) {
  const tool = d.pendingTool;
  if (!tool || !d.process) return -1;
  for (let i = d.steps.length - 1; i >= 0; i--) {
    if ((d.steps[i].tools || []).some(t => t.name === tool.name && t.summary === tool.summary)) return i;
  }
  return -1;
}

function renderTool(tool, cwd, running) {
  const summary = relativeTo(tool.summary, cwd);
  return html`<li${running ? raw(' class="running"') : ''}><span class="tl-tool">${tool.label}</span>${summary ? html`<code title="${tool.summary}">${summary}</code>` : ''}${running ? html`<span class="badge" data-tone="good"><span class="dot"></span>进行中${running.sinceMs ? ` · ${fmtSpan(Date.now() - running.sinceMs)}` : ''}</span>` : ''}</li>`;
}

function renderStep(step, i, { cwd = '', running = null } = {}) {
  const meta = step.kind === 'other' && step.error ? { label: '出错', tone: 'critical' } : (STEP_KINDS[step.kind] || STEP_KINDS.other);
  const key = stepKey(step, i);
  const folded = step.kind === 'tool' || step.kind === 'checkpoint' || step.kind === 'other';
  const open = detailView.open.has(key);
  return html`<li class="tl-step" data-kind="${step.kind}">
    <div class="tl-head">
      <span class="tl-who" data-tone="${meta.tone}">${meta.label}</span>
      ${step.atMs ? html`<time data-tip="${fmtDateTime(step.atMs)}">${fmtClock(step.atMs)}</time>` : ''}
      ${step.model ? html`<span class="muted small">${step.model}</span>` : ''}
    </div>
    ${step.text ? (folded
      ? html`<div class="tl-fold">
          <button type="button" class="tl-fold-btn" data-action="step-fold" data-key="${key}" aria-expanded="${ariaBool(open)}">${firstLine(step.text) || '（空）'}</button>
          ${open ? html`<pre class="tl-text">${step.text}</pre>` : ''}
        </div>`
      : html`<div class="tl-text">${step.text}</div>`) : ''}
    ${step.tools?.length ? html`<ul class="tl-tools">${step.tools.map(tool => renderTool(tool, cwd, running && tool.name === running.name && tool.summary === running.summary ? running : null))}</ul>` : ''}
    ${step.error ? html`<p class="tl-error">${icon('error')}<span>${step.error}</span></p>` : ''}
  </li>`;
}

function isQuotaText(text) {
  return /RESOURCE_EXHAUSTED|quota|rate[ _-]?limit|\b429\b|exhausted|额度/i.test(String(text || ''));
}

function renderDetailStatus(d) {
  const out = [];
  const proc = d.process;
  if (!proc && d.ticket) {
    out.push(html`<div class="notice" data-tone="accent">${icon('pause')}<span class="grow">待续跑：${d.ticket.interrupted ? '停止时任务还在进行' : '停止时在等待输入'} · ${fmtRelative(d.ticket.stoppedAtMs)}停止${d.ticket.reason ? ` · ${d.ticket.reason}` : ''}</span></div>`);
  }
  if (!proc && d.session.lastError) {
    const quota = isQuotaText(d.session.lastError);
    out.push(html`<div class="notice" data-tone="critical">${icon('error')}<span class="grow">最后一步出错：${d.session.lastError}${quota ? html`<br><span class="small">像是额度用尽：先切换到额度充足的账号，再回来接着做。</span>` : ''}</span>${quota ? html`<a class="btn sm" href="#/accounts" data-action="dialog-close-nav" data-page="accounts">去切换账号</a>` : ''}</div>`);
  }
  if (!d.session.cwdExists) {
    out.push(html`<div class="notice" data-tone="warning">${icon('alert')}<span class="grow">${d.session.cwd ? `工作目录已不存在：${d.session.cwd}。` : '不知道这个会话的工作目录。'}不能在原目录打开，可以复制会话 ID 到其他目录用 agy --conversation 打开。</span></div>`);
  }
  return out;
}

function renderDetailMeta(d) {
  const s = d.session;
  return html`<dl class="kv sd-meta">
    <dt>会话 ID</dt><dd class="field-row"><code class="mono small">${s.sessionId}</code><button type="button" class="btn xs ghost" data-action="copy" data-text="${s.sessionId}" data-label="会话 ID">${icon('copy')}复制</button></dd>
    ${s.cwd ? html`<dt>文件夹</dt><dd class="mono small">${s.cwd}</dd>` : ''}
    ${s.model ? html`<dt>模型</dt><dd>${s.model}</dd>` : ''}
    ${s.stepCount ? html`<dt>步数</dt><dd>${fmtInt(s.stepCount)}</dd>` : ''}
    ${s.lastActiveMs ? html`<dt>最后活动</dt><dd>${fmtDateTime(s.lastActiveMs)}（${fmtRelative(s.lastActiveMs)}）</dd>` : ''}
    ${s.isSubagent && s.parentSessionId ? html`<dt>上级会话</dt><dd><button type="button" class="link-btn" data-action="session-open" data-id="${s.parentSessionId}">${s.parentSessionId.slice(0, 8)}</button></dd>` : ''}
  </dl>`;
}

/** Context in use against the window set in agy, the token mix, cost and speed of one session. */
function renderDetailUsage(d) {
  const u = d.usage;
  if (!u) {
    return html`<section class="sd-panel"><h3>用量</h3><p class="muted small">这个会话还没有用量记录。agy 写入第一次请求的用量后会显示在这里。</p></section>`;
  }
  const ctx = u.context || {};
  const frac = ctx.limitTokens ? ctx.usedTokens / ctx.limitTokens : null;
  const level = contextLevel(frac, ctx.alertPct);
  const settingsLink = html`<a href="#/settings/agy" data-action="dialog-close-nav" data-page="settings" data-params="agy">${ctx.limitTokens ? '调整' : '去设置'}</a>`;
  const limitText = ctx.limitSource === 'model' ? `${ctx.model || '这个模型'} 的预算` : 'agy 的上下文窗口';
  const compactions = u.compactions || [];
  const lastCompaction = compactions[compactions.length - 1] || null;
  const jump = u.biggestJump || null;
  const series = u.contextSeries || [];
  const rows = (u.recent || []).map(r => ({
    label: r.step !== null && r.step !== undefined ? `第 ${r.step} 步` : fmtClock(r.atMs),
    shortLabel: r.step !== null && r.step !== undefined ? String(r.step) : '',
    values: r,
    tip: [
      `${r.step !== null && r.step !== undefined ? `第 ${r.step} 步 · ` : ''}${fmtClock(r.atMs)}`,
      `新输入 ${fmtTokens(r.inputTokens)} · 缓存 ${fmtTokens(r.cacheTokens)} · 输出 ${fmtTokens(r.outputTokens)}`,
      `首字 ${fmtSec(r.ttftSec)} · 生成 ${fmtSec(r.streamSec)}${r.tokPerSec !== null ? ` · ${r.tokPerSec} tok/s` : ''}`,
      `参考费用 ${fmtUsd(r.costUsd, { precise: true })}`
    ].join('\n')
  }));
  return html`<section class="sd-panel">
      <div class="ctx" data-level="${level}">
        <div class="ctx-head"><h3>上下文</h3><span class="ctx-value">${frac === null ? fmtTokens(ctx.usedTokens) : html`${fmtPct(frac)}<span class="unit">%</span>`}</span></div>
        <div class="ctx-track" role="meter" aria-label="上下文用量" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${frac === null ? 0 : Math.round(frac * 100)}"><span style="width:${frac === null ? 0 : Math.min(100, frac * 100).toFixed(1)}%"></span></div>
        <p class="ctx-sub">${frac === null
          ? html`最近一次请求用了 ${fmtTokens(ctx.usedTokens)} Token。没有设置上下文窗口或模型预算，${settingsLink}`
          : html`已用 ${fmtTokens(ctx.usedTokens)} / ${fmtLimit(ctx.limitTokens)} · ${limitText} ${settingsLink}`}</p>
        ${level !== 'normal' ? html`<p class="ctx-hint">${icon('info')}<span>快满了。在 agy 里输入 <code>/compact</code> 压缩上下文，或者开一个新会话。</span></p>` : ''}
      </div>
      ${series.length > 2 ? html`<div class="ctx-chart">
        ${contextLine({ points: series, limit: ctx.limitTokens, compactions, width: 280, height: 128, ariaLabel: '每次请求前的上下文大小' })}
      </div>` : ''}
      <p class="ctx-sub">${u.compactionCount
        ? html`压缩过 ${fmtInt(u.compactionCount)} 次${lastCompaction ? html` · 最近一次 ${fmtTokens(lastCompaction.beforeTokens)} → ${fmtTokens(lastCompaction.afterTokens)}（${fmtClock(lastCompaction.atMs)}）` : ''}<span class="muted"> · 图上的圆点</span>`
        : '还没有压缩过上下文。'}</p>
      ${jump && jump.addedTokens >= 1000 ? html`<p class="ctx-sub" data-tip="${`${fmtTokens(jump.beforeTokens)} → ${fmtTokens(jump.afterTokens)}\n通常是一次读入大文件、长命令输出或粘贴了大段内容`}">单次增长最多 +${fmtTokens(jump.addedTokens)}（${jump.step !== null && jump.step !== undefined ? `第 ${jump.step} 步 · ` : ''}${fmtClock(jump.atMs)}）</p>` : ''}
    </section>
    ${renderTiming(u, d.toolCounts)}
    <section class="sd-panel">
      <h3>Token 构成</h3>
      <div class="sd-mix">
        ${donut(TOKEN_PARTS.map(p => ({ label: p.label, value: u[p.key], cls: p.cls })), { size: 112, thickness: 15, center: fmtTokens(u.totalTokens), sub: '累计' })}
        <ul class="sd-mix-list">${TOKEN_PARTS.map(p => html`<li><span class="swatch ${p.cls}"></span><span class="grow">${p.label}</span><b>${fmtTokens(u[p.key])}</b></li>`)}</ul>
      </div>
      <dl class="kv sd-kv">
        <dt>请求</dt><dd>${fmtInt(u.requests)} 次${u.turns ? ` · ${fmtInt(u.turns)} 轮对话` : ''}</dd>
        <dt>参考费用</dt><dd>${fmtUsd(u.costUsd)}${u.unpricedRequests ? html`<span class="muted small"> · ${fmtInt(u.unpricedRequests)} 次没有参考价</span>` : ''}</dd>
        <dt>缓存节省</dt><dd>${fmtUsd(u.savedUsd)}<span class="muted small"> · 命中 ${fmtPct(u.cacheHitRate)}%</span></dd>
        ${speedRows(u)}
        ${(u.models || []).length > 1 ? html`<dt>模型</dt><dd>${u.models.map(m => html`<div class="ellipsis" title="${m.label}">${m.label} <span class="muted small">${fmtTokens(m.totalTokens)}</span></div>`)}</dd>` : ''}
      </dl>
    </section>
    ${rows.length > 1 ? html`<section class="sd-panel">
      <div class="section-head"><h3 class="grow">最近 ${rows.length} 次请求</h3><span class="muted small">悬停看耗时</span></div>
      ${stackedColumns({ rows, series: TOKEN_PARTS, width: 280, height: 128, ariaLabel: '最近每次请求的 Token' })}
    </section>` : ''}`;
}

/** Median first-token wait, duration and speed of the session's requests; the switch to the request list. */
function speedRows(u) {
  const sp = u.speed || {};
  if (!sp.timedRequests) {
    return html`<dt>首字与速度</dt><dd class="muted">没有记录</dd>`;
  }
  const tps = value => (value !== null && value !== undefined ? `${tpsText(value)} tok/s` : '—');
  return html`<dt>首字</dt><dd data-tip="${`发出请求到收到第一个字\n中位 ${fmtSec(sp.ttftMedianSec)} · 平均 ${fmtSec(sp.ttftAvgSec)} · 最快 ${fmtSec(sp.ttftBestSec)}`}">中位 ${fmtSec(sp.ttftMedianSec)}<span class="muted small"> · 平均 ${fmtSec(sp.ttftAvgSec)}</span></dd>
    <dt>单次耗时</dt><dd data-tip="首字等待 + 生成">中位 ${fmtSec(sp.durationMedianSec)}<span class="muted small"> · 平均 ${fmtSec(sp.durationAvgSec)}</span></dd>
    <dt>生成速度</dt><dd data-tip="${`输出 Token ÷ 生成时间\n中位 ${tps(sp.tpsMedian)} · 平均 ${tps(sp.tpsAvg)} · 最快 ${tps(sp.tpsBest)}`}">中位 ${tps(sp.tpsMedian)}<span class="muted small"> · 最快 ${tps(sp.tpsBest)}</span></dd>
    <dt></dt><dd><button type="button" class="link-btn small" data-action="sd-tab" data-tab="requests">${sp.timedShare < 0.995 ? `${fmtPct(sp.timedShare)}% 的请求有记录 · ` : ''}查看每次请求</button></dd>`;
}

/** Where the session's time went: waiting for the first token, generating, and running tools. */
function renderTiming(u, counts) {
  const parts = [
    { label: '等首字', value: u.timing?.ttftSec || 0, cls: 't-wait', tip: '发出请求到模型开始输出' },
    { label: '生成', value: u.timing?.streamSec || 0, cls: 't-gen', tip: '模型输出内容的时间' },
    { label: '工具', value: counts?.toolSec || 0, cls: 't-tool', tip: '执行命令、读写文件和搜索的时间' }
  ].filter(p => p.value > 0);
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  if (!(total > 0)) return '';
  return html`<section class="sd-panel">
    <div class="section-head"><h3 class="grow">时间花在哪</h3><span class="muted small">共 ${fmtSec(total)}</span></div>
    <div class="time-bar" role="img" aria-label="${parts.map(p => `${p.label} ${fmtSec(p.value)}`).join('，')}">${parts.map(p => html`<span class="${p.cls}" style="flex-grow:${(p.value / total).toFixed(4)}" data-tip="${`${p.label} ${fmtSec(p.value)} · ${fmtPct(p.value / total)}%\n${p.tip}`}"></span>`)}</div>
    <ul class="sd-mix-list">${parts.map(p => html`<li><span class="swatch ${p.cls}"></span><span class="grow">${p.label}</span><b>${fmtSec(p.value)}</b><span class="muted small">${fmtPct(p.value / total)}%</span></li>`)}</ul>
  </section>`;
}

function renderDetailTabs(d) {
  const counts = d.toolCounts || null;
  const countOf = { requests: d.usage?.requests, files: counts?.files, commands: counts?.commands };
  return html`<div class="tabs sd-tabs" role="tablist" aria-label="会话内容">${DETAIL_TABS.map(([key, label]) => html`<button type="button" role="tab" data-action="sd-tab" data-tab="${key}" aria-selected="${ariaBool(detailView.tab === key)}">${label}${countOf[key] ? html`<span class="seg-count">${fmtInt(countOf[key])}</span>` : ''}${key === 'commands' && counts?.failed ? html`<span class="seg-count" data-tone="critical">${counts.failed} 失败</span>` : ''}</button>`)}</div>`;
}

/** A path inside the session's folder, with its folder part quieter than the file name. */
function filePathCell(filePath, cwd) {
  const shown = relativeTo(filePath, cwd);
  const cut = Math.max(shown.lastIndexOf('/'), shown.lastIndexOf('\\'));
  const dir = cut >= 0 ? shown.slice(0, cut + 1) : '';
  const name = cut >= 0 ? shown.slice(cut + 1) : shown;
  return html`<span class="file-path" title="${filePath}">${dir ? html`<span class="file-dir">${dir}</span>` : ''}<span class="file-name">${name}</span></span>`;
}

function diffText(added, removed) {
  if (!added && !removed) return html`<span class="muted">—</span>`;
  return html`<span class="diff-add">+${fmtInt(added)}</span> <span class="diff-del">−${fmtInt(removed)}</span>`;
}

function toolsPlaceholder() {
  if (detailView.toolsError) return errorBox(detailView.toolsError, 'sd-tools-reload');
  return skeleton(4);
}

function renderFilesTab(d) {
  const t = detailView.tools;
  if (!t) return toolsPlaceholder();
  const cwd = d.session.cwd;
  const tot = t.totals;
  if (!t.files.length && !t.lookups.length) {
    return html`<p class="muted small">这个会话还没有读写文件或搜索。</p>`;
  }
  const rows = detailView.fileFilter === 'changed' ? t.files.filter(f => f.writes > 0) : t.files;
  const summary = [
    `${fmtInt(tot.files)} 个文件`,
    tot.changedFiles ? `改了 ${fmtInt(tot.changedFiles)} 个` : '没有改动文件',
    tot.reads ? `读取 ${fmtInt(tot.reads)} 次` : '',
    tot.searches ? `搜索 ${fmtInt(tot.searches)} 次` : '',
    tot.web ? `查网页 ${fmtInt(tot.web)} 次` : ''
  ].filter(Boolean);
  return html`<div class="sd-tools">
    <div class="sd-tools-head">
      <p class="grow">${summary.join(' · ')}${tot.added || tot.removed ? html` · <span class="nowrap">${diffText(tot.added, tot.removed)} 行</span>` : ''}</p>
      ${tot.changedFiles && tot.changedFiles < tot.files ? html`<div class="segmented" role="group" aria-label="文件筛选">${[['all', '全部'], ['changed', '改过的']].map(([key, label]) => html`<button type="button" data-action="sd-file-filter" data-filter="${key}" aria-pressed="${ariaBool(detailView.fileFilter === key)}">${label}</button>`)}</div>` : ''}
    </div>
    ${rows.length ? html`<div class="table-wrap"><table class="table sd-files">
      <thead><tr><th>文件</th><th>做了什么</th><th class="num">改动行</th><th class="num">最后一次</th><th><span class="sr-only">操作</span></th></tr></thead>
      <tbody>${rows.map(f => html`<tr>
        <td class="sd-file-cell">${filePathCell(f.path, cwd)}</td>
        <td class="nowrap">${f.created ? html`<span class="badge" data-tone="accent">新建</span> ` : ''}${f.writes ? html`<span class="badge" data-tone="info">改 ${f.writes}</span> ` : ''}${f.reads ? html`<span class="badge">读 ${f.reads}</span> ` : ''}${f.failed ? html`<span class="badge" data-tone="critical">失败 ${f.failed}</span>` : ''}</td>
        <td class="num nowrap">${f.writes ? diffText(f.added, f.removed) : html`<span class="muted">—</span>`}</td>
        <td class="num nowrap"><time data-tip="${fmtDateTime(f.lastAtMs)}${f.lastStep !== null && f.lastStep !== undefined ? ` · 第 ${f.lastStep} 步` : ''}">${fmtClock(f.lastAtMs)}</time></td>
        <td class="num"><button type="button" class="icon-btn sm" data-action="copy" data-text="${f.path}" data-label="文件路径" aria-label="复制路径" data-tip="复制路径">${icon('copy')}</button></td>
      </tr>`)}</tbody>
    </table></div>` : html`<p class="muted small">没有改过的文件。</p>`}
    ${t.lookups.length ? html`<section class="stack-sm">
      <h3 class="sd-sub">搜索和网页<span class="muted small"> · 最近 ${t.lookups.length} 次</span></h3>
      <ul class="lookup-list">${t.lookups.map(l => html`<li${l.failed ? raw(' data-failed="1"') : ''}>
        <span class="lookup-kind">${l.kind}</span>
        ${l.query ? html`<code title="${l.query}">${l.query}</code>` : ''}
        ${l.where ? html`<span class="muted small ellipsis" title="${l.where}">${l.query ? '在 ' : ''}${relativeTo(l.where, cwd) || '.'}</span>` : ''}
        <time class="muted small" data-tip="${fmtDateTime(l.atMs)}">${fmtClock(l.atMs)}</time>
      </li>`)}</ul>
    </section>` : ''}
  </div>`;
}

function cmdKey(c, i) {
  return `${c.step ?? 'n'}:${c.atMs ?? i}`;
}

function renderCommand(c, i, cwd) {
  const meta = CMD_STATUS[c.status] || CMD_STATUS.noresult;
  const key = cmdKey(c, i);
  const open = detailView.openCmd.has(key);
  const hasOutput = Boolean(c.output || c.error);
  const label = c.status === 'failed' && c.exitCode !== null && c.exitCode !== undefined ? `退出码 ${c.exitCode}` : meta.label;
  const where = c.cwd && c.cwd !== cwd ? relativeTo(c.cwd, cwd) : '';
  return html`<li class="cmd" data-status="${c.status}">
    <div class="cmd-head">
      <span class="badge" data-tone="${meta.tone}">${c.status === 'open' ? html`<span class="dot"></span>` : ''}${label}</span>
      <code class="cmd-text" title="${c.command}">${c.command}</code>
      <button type="button" class="icon-btn sm" data-action="copy" data-text="${c.command}" data-label="命令" aria-label="复制命令" data-tip="复制命令">${icon('copy')}</button>
    </div>
    <div class="cmd-meta">
      <time data-tip="${fmtDateTime(c.atMs)}${c.step !== null && c.step !== undefined ? ` · 第 ${c.step} 步` : ''}">${fmtClock(c.atMs)}</time>
      ${c.durationSec !== null && c.durationSec !== undefined ? html`<span${c.slow ? raw(' class="slow"') : ''}>用时 ${fmtSec(c.durationSec)}</span>` : ''}
      ${where ? html`<span class="ellipsis" title="${c.cwd}">在 ${where}</span>` : ''}
      ${hasOutput ? html`<button type="button" class="link-btn" data-action="sd-cmd-fold" data-key="${key}" aria-expanded="${ariaBool(open)}">${open ? '收起输出' : (c.error ? '看错误' : '看输出')}</button>` : ''}
    </div>
    ${open && hasOutput ? html`${c.error ? html`<p class="tl-error">${icon('error')}<span>${c.error}</span></p>` : ''}${c.output ? html`<pre class="tl-text">${c.output}</pre>` : ''}` : ''}
  </li>`;
}

function renderCommandsTab(d) {
  const t = detailView.tools;
  if (!t) return toolsPlaceholder();
  const tot = t.totals;
  if (!t.commands.length) return html`<p class="muted small">这个会话还没有执行过命令。</p>`;
  const filter = detailView.cmdFilter;
  const rows = t.commands.filter(c => filter === 'all'
    || (filter === 'failed' && c.status === 'failed')
    || (filter === 'background' && c.status === 'background')
    || (filter === 'slow' && c.slow));
  const counts = { all: tot.commands, failed: tot.failed, background: tot.background, slow: tot.slow };
  const summary = [
    `${fmtInt(tot.commands)} 条命令`,
    tot.failed ? `${fmtInt(tot.failed)} 条失败` : '没有失败',
    tot.toolSec ? `工具共用时 ${fmtSec(tot.toolSec)}` : ''
  ].filter(Boolean);
  return html`<div class="sd-tools">
    <div class="sd-tools-head">
      <p class="grow">${summary.join(' · ')}${t.programs.length ? html`<span class="muted small"> · ${t.programs.slice(0, 5).map(p => `${p.program} ${p.count}`).join('、')}</span>` : ''}</p>
      <div class="segmented" role="group" aria-label="命令筛选">${CMD_FILTERS.filter(([key]) => key === 'all' || counts[key]).map(([key, label]) => html`<button type="button" data-action="sd-cmd-filter" data-filter="${key}" aria-pressed="${ariaBool(filter === key)}">${label}${key !== 'all' ? html`<span class="seg-count">${counts[key]}</span>` : ''}</button>`)}</div>
    </div>
    ${tot.commands > t.commands.length ? html`<p class="muted small">显示最近 ${fmtInt(t.commands.length)} 条，最新的在上面。</p>` : ''}
    ${rows.length ? html`<ol class="cmd-list">${rows.map((c, i) => renderCommand(c, i, d.session.cwd))}</ol>` : html`<p class="muted small">没有符合条件的命令。</p>`}
  </div>`;
}

async function loadSessionTools() {
  const id = detailView.id;
  if (!id || !TOOL_TABS.has(detailView.tab)) return;
  try {
    const data = await api.get('/api/sessions/tools', { id, live: detailView.data?.process ? '1' : '0', v: detailView.tools?.version || '' });
    if (detailView.id !== id) return;
    if (!data.unchanged) detailView.tools = data;
    detailView.toolsError = null;
  } catch (err) {
    if (detailView.id !== id) return;
    if (!detailView.tools) detailView.toolsError = err;
  }
  renderSessionDetail();
}

async function loadSessionRequests() {
  const id = detailView.id;
  if (!id || detailView.tab !== 'requests') return;
  try {
    const data = await api.get('/api/usage/requests', { range: 'all', session: id, limit: 300 });
    if (detailView.id !== id) return;
    detailView.reqs = data;
    detailView.reqsError = null;
  } catch (err) {
    if (detailView.id !== id) return;
    if (!detailView.reqs) detailView.reqsError = err;
  }
  renderSessionDetail();
}

/** The data of the open tab other than the steps, which come with the session. */
function loadDetailTab() {
  return detailView.tab === 'requests' ? loadSessionRequests() : loadSessionTools();
}

/** Each request of the session: tokens, cache hit, first token, duration, speed and cost. */
function renderRequestsTab(d) {
  const out = detailView.reqs;
  if (!out) return detailView.reqsError ? errorBox(detailView.reqsError, 'sd-reqs-reload') : skeleton(4);
  const rows = out.requests || [];
  if (!rows.length) return html`<p class="muted small">这个会话还没有请求记录。agy 写入第一次请求的用量后会显示在这里。</p>`;
  const multiModel = new Set(rows.map(r => r.model)).size > 1;
  const width = measureWidth('#sd-main', 640);
  const untimed = rows.every(r => r.ttftSec === null && r.tokPerSec === null);
  return html`<div class="stack">
    ${requestSummaryLine(rows, out.summary, { scopeLabel: '本会话' })}
    ${requestPlot(rows, width, { metric: detailView.reqMetric, action: 'sd-req-metric' })}
    <div class="table-wrap scroll"><table class="table req-table">
      <thead><tr><th>步骤</th>${multiModel ? html`<th>模型</th>` : ''}${REQUEST_HEAD}</tr></thead>
      <tbody>${rows.map(r => html`<tr>
        <td class="nowrap" title="${fmtDateTime(r.atMs)}"><span class="cell-main">${r.step !== null && r.step !== undefined ? `第 ${r.step} 步` : fmtClock(r.atMs)}${r.streaming ? html` <span class="badge" data-tone="good">生成中</span>` : ''}${r.error ? html` <span class="badge" data-tone="critical" data-tip="${r.error}">出错</span>` : ''}</span><span class="cell-sub">${fmtClock(r.atMs)}</span></td>
        ${multiModel ? html`<td class="nowrap req-model" title="${r.model}">${r.model}</td>` : ''}
        ${requestCells(r)}
      </tr>`)}</tbody>
    </table></div>
    <p class="muted small">${out.more ? `显示最近 ${fmtInt(rows.length)} 次请求，最新的在上面。` : `共 ${fmtInt(rows.length)} 次请求，最新的在上面。`}${d.process ? ' 每 4 秒更新。' : ''}</p>
    ${untimed ? html`<p class="muted small">这些请求没有首字和速度记录：agy 的 transcript 和会话库里都没有写，或者 Node.js 低于 22.13，读不了会话库（系统页的诊断会说明）。</p>` : ''}
  </div>`;
}

function renderDetailSide(d) {
  return html`${renderDetailUsage(d)}<section class="sd-panel"><h3>会话</h3>${renderDetailMeta(d)}</section>`;
}

/** The steps column scrolls on its own when there is room for two columns; on narrow screens the whole body scrolls. */
function sessionScroller() {
  const steps = $('#sd-scroll');
  if (steps && getComputedStyle(steps).overflowY !== 'visible') return steps;
  return $('#sd-body') || steps;
}

function renderDetailFoot(d) {
  const s = d.session;
  const busyKey = `resume:${s.sessionId}`;
  if (d.process) {
    const proc = d.process;
    const tone = STATE_META[proc.state]?.tone || 'muted';
    const pool = s.model ? modelPoolOf(s.model) : (store.state?.switch?.pool || 'gemini');
    const best = proc.state === 'quota' ? bestCandidate(pool) : null;
    return html`<div class="sd-run"><div class="sd-status">${toneIcon(tone)}<span class="grow" title="${proc.detail || ''}"><b>${proc.stateLabel || STATE_META[proc.state]?.label || proc.state}</b> · PID ${proc.pid}${proc.detail ? html`<span class="muted"> · ${proc.detail}</span>` : ''}</span></div>
    <div class="sd-actions">
      ${menu([
        { label: '复制续跑命令', icon: 'copy', action: 'copy', data: { text: d.command, label: '续跑命令' } },
        { label: '强制结束', icon: 'power', action: 'sd-stop', danger: true, data: { pid: proc.pid, force: '1' } }
      ])}
      <span class="grow"></span>
      <button type="button" class="btn${proc.state === 'stalled' || proc.state === 'quota' || proc.state === 'error' ? ' danger' : ''}" data-action="sd-stop" data-pid="${proc.pid}"${busyAttrs(`stop:${proc.pid}`)} data-tip="停止后这个会话进入待续跑，可以换号后接着做">${icon('stop')}停止</button>
      ${best ? html`<button type="button" class="btn primary" data-action="sd-switch" data-id="${best.accountId}" data-tip="停止 agy，切到 ${best.email}（${POOL_LABELS[pool]} 剩余 ${fmtPct(best.pools[pool].frac)}%），再接着做">${icon('swap')}换号继续</button>` : ''}
    </div></div>`;
  }
  if (!s.cwdExists) {
    return html`<div class="sd-actions"><span class="grow"></span>${copyButton(d.command, '续跑命令', { small: false })}</div>`;
  }
  return html`<label class="field sd-prompt">
      <span class="field-label">让 agy 接着做什么</span>
      <textarea id="sd-prompt" rows="2" maxlength="2000" placeholder="不填就发送设置里的续跑提示词，例如「继续完成之前被中断的任务。」"></textarea>
    </label>
    <div class="sd-actions">
      ${menu([
        { label: '复制续跑命令', icon: 'copy', action: 'copy', data: { text: d.command, label: '续跑命令' } },
        { label: '在这个文件夹新建任务', icon: 'plus', action: 'launch-open', data: { cwd: s.cwd } },
        d.ticket ? { label: '不再提醒续跑', icon: 'close', action: 'ticket-dismiss', data: { id: d.ticket.id } } : null
      ])}
      <span class="grow"></span>
      <button type="button" class="btn" data-action="sd-resume" data-mode="terminal"${busyAttrs(busyKey)} data-tip="打开终端窗口接着对话；填写的内容会先复制，粘贴给 agy 即可">${icon('terminal')}新终端打开</button>
      <button type="button" class="btn primary" data-action="sd-resume" data-mode="background"${busyAttrs(busyKey)} data-tip="不开窗口，执行 agy --conversation <会话> -p <内容>">${icon('send')}后台发送</button>
    </div>`;
}

function renderSessionDetail() {
  if (!dialogOpen('session-dialog')) return;
  const d = detailView.data;
  if (!d) {
    patch($('#sd-main'), detailView.error ? errorBox(detailView.error, 'sd-reload') : skeleton(5));
    patch($('#sd-side'), detailView.error ? '' : skeleton(4));
    return;
  }
  const s = d.session;
  patch($('#sd-head'), html`<div class="grow">
      <h2 id="dialog-title" class="ellipsis" title="${sessionName(s)}">${sessionName(s)}</h2>
      <p class="dialog-sub">${s.cwd ? shortPath(s.cwd, 60) : '工作目录未知'}${s.lastActiveMs ? ` · ${fmtRelative(s.lastActiveMs)}有活动` : ''}</p>
    </div>
    <button type="button" class="icon-btn" data-action="dialog-close" aria-label="关闭">${icon('close')}</button>`);
  const scroller = sessionScroller();
  const atBottom = scroller ? scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 40 : true;
  const runningAt = runningStepIndex(d);
  const tab = detailView.tab;
  let body;
  if (tab === 'files') body = renderFilesTab(d);
  else if (tab === 'commands') body = renderCommandsTab(d);
  else if (tab === 'requests') body = renderRequestsTab(d);
  else {
    body = html`<div class="section-head sd-steps-head"><h3>最近的步骤</h3><span class="muted small">${d.truncated ? `只显示最后 ${d.steps.length} 步` : `共 ${d.steps.length} 步`}${d.process ? ' · 每 4 秒更新' : ''}</span></div>
    ${d.steps.length ? html`<ol class="timeline">${d.steps.map((step, i) => renderStep(step, i, { cwd: s.cwd, running: i === runningAt ? d.pendingTool : null }))}</ol>` : html`<p class="muted small">这个会话还没有可显示的步骤。</p>`}`;
  }
  patch($('#sd-main'), html`
    ${renderDetailTabs(d)}
    <div class="stack-sm">${renderDetailStatus(d)}</div>
    ${body}`);
  const draft = $('#sd-prompt')?.value;
  patch($('#sd-side'), renderDetailSide(d));
  patch($('#sd-foot'), renderDetailFoot(d));
  const area = $('#sd-prompt');
  if (area && draft !== undefined && area.value !== draft) area.value = draft;
  if (scroller && tab === 'steps' && (detailView.first || atBottom)) scroller.scrollTop = scroller.scrollHeight;
  detailView.first = false;
}

async function loadSessionDetail() {
  const id = detailView.id;
  clearTimeout(detailView.timer);
  if (!id) return;
  try {
    const data = await api.get('/api/sessions/detail', { id });
    if (detailView.id !== id) return;
    detailView.data = data;
    detailView.error = null;
  } catch (err) {
    if (detailView.id !== id) return;
    detailView.error = err;
  }
  renderSessionDetail();
  if (detailView.id === id && detailView.tab !== 'steps') await loadDetailTab();
  if (detailView.id === id && detailView.data?.process && !document.hidden) {
    detailView.timer = setTimeout(loadSessionDetail, 4000);
  }
}

function openSessionDetail(id) {
  if (!id) return;
  clearTimeout(detailView.timer);
  Object.assign(detailView, { id, data: null, error: null, first: true, tools: null, toolsError: null, reqs: null, reqsError: null, cmdFilter: 'all', fileFilter: 'all' });
  detailView.open.clear();
  detailView.openCmd.clear();
  openDialog({
    title: '会话',
    bare: true,
    wide: true,
    className: 'session-dialog',
    body: html`<div class="dialog-head" id="sd-head"><div class="grow"><h2 id="dialog-title">会话</h2></div><button type="button" class="icon-btn" data-action="dialog-close" aria-label="关闭">${icon('close')}</button></div>
      <div class="sd-body" id="sd-body">
        <div class="dialog-body sd-steps" id="sd-scroll"><div id="sd-main" class="stack">${skeleton(5)}</div></div>
        <aside class="sd-side" id="sd-side" aria-label="用量和会话信息">${skeleton(4)}</aside>
      </div>
      <div class="dialog-foot sd-foot" id="sd-foot"></div>`,
    onClose: () => {
      clearTimeout(detailView.timer);
      detailView.id = '';
    }
  });
  loadSessionDetail();
}

defineActions({
  'sd-reload': () => loadSessionDetail(),
  'sd-tools-reload': () => {
    detailView.toolsError = null;
    renderSessionDetail();
    loadSessionTools();
  },
  'sd-tab': (el) => {
    const tab = el.dataset.tab || 'steps';
    if (tab === detailView.tab) return;
    detailView.tab = tab;
    detailView.first = tab === 'steps';
    renderSessionDetail();
    const scroller = sessionScroller();
    if (scroller && tab !== 'steps') scroller.scrollTop = 0;
    if (tab !== 'steps') loadDetailTab();
  },
  'sd-reqs-reload': () => {
    detailView.reqsError = null;
    renderSessionDetail();
    loadSessionRequests();
  },
  'sd-req-metric': (el) => {
    detailView.reqMetric = el.dataset.metric || 'tps';
    renderSessionDetail();
  },
  'sd-file-filter': (el) => {
    detailView.fileFilter = el.dataset.filter || 'all';
    renderSessionDetail();
  },
  'sd-cmd-filter': (el) => {
    detailView.cmdFilter = el.dataset.filter || 'all';
    renderSessionDetail();
  },
  'sd-cmd-fold': (el) => {
    const key = el.dataset.key;
    if (detailView.openCmd.has(key)) detailView.openCmd.delete(key);
    else detailView.openCmd.add(key);
    renderSessionDetail();
  },
  'step-fold': (el) => {
    const key = el.dataset.key;
    if (detailView.open.has(key)) detailView.open.delete(key);
    else detailView.open.add(key);
    renderSessionDetail();
  },
  'sd-resume': async (el) => {
    const d = detailView.data;
    if (!d) return;
    const mode = el.dataset.mode;
    const prompt = ($('#sd-prompt')?.value || '').trim();
    // Copy before the request: browsers allow the clipboard only right after a click.
    const copied = mode === 'terminal' && prompt ? await writeClipboard(prompt) : false;
    const out = await resumeSession({ sessionId: d.session.sessionId, mode, prompt: mode === 'background' ? prompt : '', quiet: true });
    if (!out) return;
    if (mode === 'background') {
      closeDialog(null);
      toast('已在后台发送，下面是 agy 的输出。', 'good');
      if (out.taskId) showTaskLog(out.taskId);
    } else {
      toast(copied ? '已在新终端打开会话，要说的话已复制，粘贴给 agy 即可。' : '已在新终端窗口打开会话。', 'good');
    }
  },
  'sd-switch': (el) => {
    // The switch dialog stops agy, switches and resumes the session, as on the processes page.
    closeDialog(null);
    openSwitchDialog(el.dataset.id, { mode: 'takeover' });
  },
  'sd-stop': async (el) => {
    closeMenus();
    const id = detailView.id;
    const stopped = await stopProcesses({ pids: [Number(el.dataset.pid)], force: el.dataset.force === '1' });
    // The confirmation replaced this dialog; bring the session back to resume it.
    if (id) openSessionDetail(id);
    if (stopped) loadSessions('refresh');
  },
  'dialog-close-nav': (el) => {
    closeDialog(null);
    navigate(el.dataset.page || 'accounts', ...(el.dataset.params ? [el.dataset.params] : []));
  }
});

// After a stop, resume or dismiss anywhere on the page, show the session as it is now.
bus.on('work-changed', () => {
  if (detailView.id && dialogOpen('session-dialog')) loadSessionDetail();
});
