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
const detailView = { id: '', data: null, error: null, timer: null, open: new Set(), first: true };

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
    </section>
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
        <dt>平均首字</dt><dd>${fmtSec(u.avgTtftSec)}</dd>
        <dt>生成速度</dt><dd>${u.tokPerSec !== null && u.tokPerSec !== undefined ? `${u.tokPerSec} tok/s` : '—'}</dd>
        ${(u.models || []).length > 1 ? html`<dt>模型</dt><dd>${u.models.map(m => html`<div class="ellipsis" title="${m.label}">${m.label} <span class="muted small">${fmtTokens(m.totalTokens)}</span></div>`)}</dd>` : ''}
      </dl>
    </section>
    ${rows.length > 1 ? html`<section class="sd-panel">
      <div class="section-head"><h3 class="grow">最近 ${rows.length} 次请求</h3><span class="muted small">悬停看耗时</span></div>
      ${stackedColumns({ rows, series: TOKEN_PARTS, width: 280, height: 128, ariaLabel: '最近每次请求的 Token' })}
    </section>` : ''}`;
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
    return html`<div class="sd-status">${toneIcon(tone)}<span class="grow" title="${proc.detail || ''}"><b>${proc.stateLabel || STATE_META[proc.state]?.label || proc.state}</b> · PID ${proc.pid}${proc.detail ? html`<span class="muted"> · ${proc.detail}</span>` : ''}</span></div>
    <div class="sd-actions">
      ${menu([
        { label: '复制续跑命令', icon: 'copy', action: 'copy', data: { text: d.command, label: '续跑命令' } },
        { label: '强制结束', icon: 'power', action: 'sd-stop', danger: true, data: { pid: proc.pid, force: '1' } }
      ])}
      <span class="grow"></span>
      <button type="button" class="btn${proc.state === 'stalled' || proc.state === 'quota' || proc.state === 'error' ? ' danger' : ''}" data-action="sd-stop" data-pid="${proc.pid}"${busyAttrs(`stop:${proc.pid}`)} data-tip="停止后这个会话进入待续跑，可以换号后接着做">${icon('stop')}停止</button>
      ${best ? html`<button type="button" class="btn primary" data-action="sd-switch" data-id="${best.accountId}" data-tip="停止 agy，切到 ${best.email}（${POOL_LABELS[pool]} 剩余 ${fmtPct(best.pools[pool].frac)}%），再接着做">${icon('swap')}换号继续</button>` : ''}
    </div>`;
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
  patch($('#sd-main'), html`
    <div class="stack-sm">${renderDetailStatus(d)}</div>
    <div class="section-head sd-steps-head"><h3>最近的步骤</h3><span class="muted small">${d.truncated ? `只显示最后 ${d.steps.length} 步` : `共 ${d.steps.length} 步`}${d.process ? ' · 每 4 秒更新' : ''}</span></div>
    ${d.steps.length ? html`<ol class="timeline">${d.steps.map((step, i) => renderStep(step, i, { cwd: s.cwd, running: i === runningAt ? d.pendingTool : null }))}</ol>` : html`<p class="muted small">这个会话还没有可显示的步骤。</p>`}`);
  const draft = $('#sd-prompt')?.value;
  patch($('#sd-side'), renderDetailSide(d));
  patch($('#sd-foot'), renderDetailFoot(d));
  const area = $('#sd-prompt');
  if (area && draft !== undefined && area.value !== draft) area.value = draft;
  if (scroller && (detailView.first || atBottom)) scroller.scrollTop = scroller.scrollHeight;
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
  if (detailView.id === id && detailView.data?.process && !document.hidden) {
    detailView.timer = setTimeout(loadSessionDetail, 4000);
  }
}

function openSessionDetail(id) {
  if (!id) return;
  clearTimeout(detailView.timer);
  Object.assign(detailView, { id, data: null, error: null, first: true });
  detailView.open.clear();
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
