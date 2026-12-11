/* 会话页：本机 agy 会话的状态、上下文占用与导出。 */

const SESSION_STATUS = {
  active: { label: '活跃', tone: 'good' },
  started: { label: '已启动', tone: 'accent' },
  idle: { label: '空闲', tone: '' },
  stale: { label: '已结束', tone: '' }
};
const sessionsView = { query: '', status: 'all', showSub: false, detailId: null, detailSource: 'cli', exportFormat: 'md', includeThinking: false, includeTools: false };

function loadSessions(force = false) {
  return loadResource('sessions', () => api.get('/api/sessions', { refresh: force ? 1 : undefined }), { ttl: 15000, force }).catch(() => {});
}
function sessionStatusBadge(status) {
  const meta = SESSION_STATUS[status] || SESSION_STATUS.stale;
  return html`<span class="badge" data-tone="${meta.tone}">${meta.label}</span>`;
}
function contextMeter(session) {
  if (session.contextPercent === null || session.contextPercent === undefined) return html`<span class="muted">—</span>`;
  const used = Number(session.contextPercent) / 100;
  const level = used >= 0.9 ? 'critical' : used >= 0.75 ? 'warning' : 'normal';
  return meter({
    label: `${fmtTokens(session.contextUsedTokens)} / ${fmtTokens(session.contextLimitTokens)}`,
    frac: Math.min(1, used),
    level,
    compact: true,
    tip: `上下文已用 ${fmtInt(session.contextUsedTokens)} / ${fmtInt(session.contextLimitTokens)} Token`
  });
}
function filteredSessions(list) {
  const query = sessionsView.query.trim().toLowerCase();
  return list.filter((s) => {
    if (!sessionsView.showSub && s.isSubagent) return false;
    if (sessionsView.status === 'live' && !['active', 'started'].includes(s.status)) return false;
    if (sessionsView.status === 'idle' && s.status !== 'idle') return false;
    if (sessionsView.status === 'stale' && s.status !== 'stale') return false;
    if (query) {
      const text = [s.title, s.sessionId, s.cwd, s.modelLabel, s.model, s.parentTitle].join(' ').toLowerCase();
      if (!text.includes(query)) return false;
    }
    return true;
  });
}
function renderSessionsList() {
  const entry = peekResource('sessions');
  if (!entry?.data && entry?.error) return html`<div class="error-box"><span class="error-text">${entry.error.message}</span><button type="button" class="btn sm" data-action="sessions-reload">重试</button></div>`;
  if (!entry?.data) return html`<div class="card-body"><span class="skeleton"></span><span class="skeleton w-60"></span><span class="skeleton"></span></div>`;
  const all = entry.data.sessions || [];
  const rows = filteredSessions(all).slice(0, 300);
  if (!all.length) return html`<div class="empty"><div class="empty-title">还没有 agy 会话</div><p>在终端运行 agy 后，会话会出现在这里。</p></div>`;
  if (!rows.length) return html`<div class="empty"><p>没有符合条件的会话。</p></div>`;
  return html`<div class="table-wrap"><table class="table responsive">
    <thead><tr><th>状态</th><th>会话</th><th>模型</th><th>上下文</th><th class="num">Token</th><th>最近活动</th></tr></thead>
    <tbody>${rows.map(s => html`<tr class="clickable" data-action="open-session" data-id="${s.sessionId}" data-source="${s.source || 'cli'}">
      <td data-label="状态">${sessionStatusBadge(s.status)}</td>
      <td data-label="会话"><div class="acct-cell">
        <div class="acct-email"><a href="#/sessions" class="break" data-action="open-session" data-id="${s.sessionId}" data-source="${s.source || 'cli'}">${s.title || '（无标题）'}</a>${s.isSubagent ? html`<span class="badge">子代理</span>` : ''}</div>
        <div class="acct-sub"><span class="mono">${s.shortId || String(s.sessionId).slice(0, 8)}</span>${s.cwd ? html`<span title="${s.cwd}">${basename(s.cwd)}</span>` : ''}</div>
      </div></td>
      <td data-label="模型" class="nowrap">${s.modelLabel || s.model || html`<span class="muted">—</span>`}</td>
      <td data-label="上下文" style="min-width:150px">${contextMeter(s)}</td>
      <td data-label="Token" class="num">${fmtTokens(s.sessionTotalTokens)}</td>
      <td data-label="最近活动" class="nowrap">${s.lastActiveAt ? fmtRelative(s.lastActiveAt) : '—'}</td>
    </tr>`)}</tbody>
  </table></div>`;
}

function renderSessionDetail(detail) {
  const tile = (label, value) => html`<div class="stat card" style="box-shadow:none"><span class="stat-label">${label}</span><span class="stat-value" style="font-size:18px">${value}</span></div>`;
  const turns = (detail.turns || []).slice().reverse();
  return html`<div class="row wrap">${sessionStatusBadge(detail.status)}${detail.modelLabel ? html`<span class="badge">${detail.modelLabel}</span>` : ''}${detail.hasTranscript ? '' : html`<span class="badge" data-tone="warning">没有对话记录文件</span>`}</div>
    <dl class="kv">
      <dt>会话 ID</dt><dd><span class="copy-field"><code>${detail.sessionId}</code><button type="button" class="icon-btn sm" data-action="copy" data-text="${detail.sessionId}" data-label="会话 ID" aria-label="复制会话 ID">${icon('copy')}</button></span></dd>
      ${detail.cwd ? html`<dt>工作目录</dt><dd class="break">${detail.cwd}</dd>` : ''}
      <dt>最近活动</dt><dd>${detail.lastActiveAt ? `${fmtDateTime(detail.lastActiveAt)}（${fmtRelative(detail.lastActiveAt)}）` : '—'}</dd>
    </dl>
    ${detail.contextPercent !== null && detail.contextPercent !== undefined ? meter({
      label: `上下文 ${fmtInt(detail.contextUsedTokens)} / ${fmtInt(detail.contextLimitTokens)}`,
      frac: Math.min(1, Number(detail.contextPercent) / 100),
      level: detail.contextPercent >= 90 ? 'critical' : detail.contextPercent >= 75 ? 'warning' : 'normal'
    }) : ''}
    <div class="stats">
      ${tile('总 Token', fmtTokens(detail.sessionTotalTokens))}
      ${tile('输入', fmtTokens(detail.sessionInputTokens))}
      ${tile('缓存读取', fmtTokens(detail.sessionCacheTokens))}
      ${tile('输出', fmtTokens(detail.sessionOutputTokens))}
      ${tile('缓存命中', detail.cacheHitRate === null || detail.cacheHitRate === undefined ? '—' : `${Math.round(Number(detail.cacheHitRate) * (Number(detail.cacheHitRate) <= 1 ? 100 : 1))}%`)}
      ${tile('轮次 / 请求', `${fmtInt(detail.turnCount)} / ${fmtInt(detail.requestCount)}`)}
    </div>
    ${detail.modelBreakdown?.length ? html`<div><div class="section-title">模型</div>${rankList(detail.modelBreakdown.map(m => ({
      label: m.modelLabel || m.modelKey,
      value: m.totalTokens,
      valueText: `${fmtTokens(m.totalTokens)} · ${fmtInt(m.callCount)} 次`,
      tip: `${m.modelLabel}\n输入 ${fmtTokens(m.inputTokens)} · 缓存 ${fmtTokens(m.cacheReadTokens)} · 输出 ${fmtTokens(m.outputTokens)}`
    })))}</div>` : ''}
    ${turns.length ? html`<div><div class="section-title">最近 ${Math.min(turns.length, 60)} 轮（共 ${fmtInt(detail.turnCount)} 轮）</div>
      <div class="table-wrap data-table" style="max-height:340px"><table class="table">
        <thead><tr><th class="num">#</th><th>时间</th><th>内容</th><th class="num">请求</th><th class="num">Token</th><th class="num">上下文峰值</th></tr></thead>
        <tbody>${turns.slice(0, 60).map(turn => html`<tr>
          <td class="num">${turn.turnIndex}</td>
          <td class="nowrap">${turn.createdAt ? fmtClock(turn.createdAt) : '—'}</td>
          <td><span class="break">${turn.preview || '—'}</span>${turn.errorCount ? html` <span class="badge" data-tone="critical">${turn.errorCount} 个错误</span>` : ''}</td>
          <td class="num">${turn.callCount}</td>
          <td class="num">${fmtTokens(turn.totalTokens)}</td>
          <td class="num">${fmtTokens(turn.peakContextTokens)}</td>
        </tr>`)}</tbody>
      </table></div></div>` : ''}`;
}
function renderExportControls() {
  return html`<div class="row wrap" style="flex:1">
    <div class="seg sm" role="group" aria-label="导出格式">
      <button type="button" data-action="session-format" data-value="md" aria-pressed="${ariaBool(sessionsView.exportFormat === 'md')}">Markdown</button>
      <button type="button" data-action="session-format" data-value="html" aria-pressed="${ariaBool(sessionsView.exportFormat === 'html')}">HTML</button>
    </div>
    <label class="check small"><input type="checkbox" data-change="session-thinking"${attrIf('checked', sessionsView.includeThinking)}>包含思考过程</label>
    <label class="check small"><input type="checkbox" data-change="session-tools"${attrIf('checked', sessionsView.includeTools)}>包含工具调用</label>
  </div>
  <button type="button" class="btn primary" data-action="session-export"${busyAttrs('session-export')}>${icon('download')}导出</button>`;
}
function renderSessionDialog() {
  if (!dialogOpen('session-dialog') || !sessionsView.detailId) return;
  const key = `session:${sessionsView.detailSource}:${sessionsView.detailId}`;
  const entry = peekResource(key);
  if (!entry?.data && entry?.error) updateDialogBody(html`<div class="error-box"><span class="error-text">${entry.error.message}</span></div>`);
  else if (!entry?.data) updateDialogBody(html`<span class="skeleton"></span><span class="skeleton w-60"></span><span class="skeleton tall"></span>`);
  else updateDialogBody(renderSessionDetail(entry.data));
  updateDialogFoot(renderExportControls());
}
function openSessionDialog(sessionId, source = 'cli') {
  const summary = (peekResource('sessions')?.data?.sessions || []).find(s => s.sessionId === sessionId);
  sessionsView.detailId = sessionId;
  sessionsView.detailSource = source;
  openDialog({
    title: summary?.title || '会话详情',
    subtitle: summary?.cwd || '',
    wide: true,
    className: 'session-dialog',
    body: '',
    foot: renderExportControls(),
    onClose: () => { sessionsView.detailId = null; }
  });
  renderSessionDialog();
  loadResource(`session:${source}:${sessionId}`, () => api.get('/api/sessions/detail', { sessionId, source }), { ttl: 10000 })
    .catch(() => {})
    .finally(renderSessionDialog);
}

defineActions({
  'sessions-reload': () => { loadSessions(true); renderCurrentPage(); },
  'sessions-refresh': () => runTask('sessions:refresh', () => loadResource('sessions', () => api.get('/api/sessions', { refresh: 1 }), { force: true })),
  'sessions-status': (el) => { sessionsView.status = el.dataset.value; renderCurrentPage(); },
  'open-session': el => openSessionDialog(el.dataset.id, el.dataset.source || 'cli'),
  'session-format': (el) => { sessionsView.exportFormat = el.dataset.value; renderSessionDialog(); },
  'session-export': () => runTask('session-export', async () => {
    const out = await api.post('/api/sessions/export', {
      sessionId: sessionsView.detailId,
      format: sessionsView.exportFormat,
      includeThinking: sessionsView.includeThinking,
      includeTools: sessionsView.includeTools
    });
    downloadText(out.suggestedFilename || `session.${out.format === 'html' ? 'html' : 'md'}`, out.content || '', out.format === 'html' ? 'text/html' : 'text/markdown');
    toast(`已导出 ${out.exportedTurns}/${out.totalTurns} 轮。`, 'good');
  }),
  'copy': el => copyText(el.dataset.text || '', el.dataset.label || '内容')
});
defineInputs({
  'sessions-search': (el) => { sessionsView.query = el.value; renderCurrentPage(); },
  'sessions-sub': (el) => { sessionsView.showSub = el.checked; renderCurrentPage(); },
  'session-thinking': (el) => { sessionsView.includeThinking = el.checked; },
  'session-tools': (el) => { sessionsView.includeTools = el.checked; }
});
bus.on('busy', renderSessionDialog);

definePage('sessions', {
  title: '会话',
  mount(view) {
    patch(view, html`<div class="page">
      <div class="page-head">
        <div><h1>会话</h1><p id="sessions-sub">本机 agy 会话，点开可以查看每一轮的用量并导出对话。</p></div>
        <div class="page-actions"><button type="button" class="btn" data-action="sessions-refresh" id="sessions-refresh">${icon('refresh')}重新扫描</button></div>
      </div>
      <section class="card">
        <div class="toolbar">
          <label class="search">${icon('search')}<input class="input sm" type="search" id="sessions-search" placeholder="搜索标题、目录、模型" data-input="sessions-search" value="${sessionsView.query}" aria-label="搜索会话"></label>
          <div id="sessions-chips"></div>
          <span class="grow"></span>
          <label class="check small"><input type="checkbox" data-change="sessions-sub"${attrIf('checked', sessionsView.showSub)}>显示子代理</label>
        </div>
        <div id="sessions-list"></div>
      </section>
    </div>`);
    loadSessions();
    this.render();
  },
  render() {
    const data = peekResource('sessions')?.data;
    const list = data?.sessions || [];
    const counts = {
      all: list.filter(s => sessionsView.showSub || !s.isSubagent).length,
      live: list.filter(s => (sessionsView.showSub || !s.isSubagent) && ['active', 'started'].includes(s.status)).length,
      idle: list.filter(s => (sessionsView.showSub || !s.isSubagent) && s.status === 'idle').length,
      stale: list.filter(s => (sessionsView.showSub || !s.isSubagent) && s.status === 'stale').length
    };
    const chip = (key, label) => html`<button type="button" class="chip" data-action="sessions-status" data-value="${key}" aria-pressed="${ariaBool(sessionsView.status === key)}">${label}<span class="count">${counts[key]}</span></button>`;
    patch($('#sessions-chips'), html`<div class="chips">${chip('all', '全部')}${chip('live', '活跃')}${chip('idle', '空闲')}${chip('stale', '已结束')}</div>`);
    patch($('#sessions-list'), renderSessionsList());
    const refresh = $('#sessions-refresh');
    if (refresh) {
      refresh.disabled = isBusy('sessions:refresh');
      if (refresh.disabled) refresh.setAttribute('aria-busy', 'true');
      else refresh.removeAttribute('aria-busy');
    }
  },
  tick() {
    loadSessions();
  },
  onServerEvent(name) {
    if (name === 'sessions-changed') {
      invalidateResources('sessions');
      loadSessions();
    }
  }
});
