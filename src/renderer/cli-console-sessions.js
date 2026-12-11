/* ==========================================================================
   会话管理与上下文检查页（Sessions & Inspector）
   ========================================================================== */
(() => {
  const PAGE_SIZE = 20;
  const UUID_RE = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
  const SOURCE_OPTIONS = [
    { id: 'all', label: '全部' },
    { id: 'cli', label: 'CLI' },
    { id: 'desktop', label: '桌面端' }
  ];
  const STATUS_OPTIONS = [
    { id: 'all', label: '全部' },
    { id: 'active', label: '运行中' },
    { id: 'idle', label: '空闲' },
    { id: 'stale', label: '已归档' }
  ];

  const ses = {
    root: null,
    data: null,
    search: '',
    source: 'all',
    status: 'all',
    role: 'all',
    sort: 'active',
    page: 1,
    seq: 0,
    openSessionId: ''
  };

  function statusMeta(status) {
    return ({
      active: { label: '运行中', tone: 'ok' },
      started: { label: '已启动', tone: 'info' },
      idle: { label: '空闲', tone: 'warn' },
      stale: { label: '已归档', tone: '' }
    })[status] || { label: '未知', tone: '' };
  }

  function statusBadgeHtml(status, compact = false) {
    const m = statusMeta(status);
    return '<span class="cx-badge dot ' + m.tone + (compact ? ' sm' : '') + '">' + esc(m.label) + '</span>';
  }

  function isRunning(s) {
    return s.status === 'active' || s.status === 'started';
  }

  function sessionSource(s) {
    return s?.source === 'desktop' ? 'desktop' : 'cli';
  }

  function sessionTitle(s) {
    if (s.title) return s.title;
    if (s.parentTitle) return s.parentTitle;
    if (s.isSubagent) return '子代理会话 ' + (s.shortId || '');
    return '未命名会话';
  }

  function ctxTone(pct) {
    if (pct >= 85) return 'bad';
    if (pct >= 65) return 'warn';
    return '';
  }

  function activePidForSession(s) {
    if (s?.pid) return s.pid;
    const procs = state.data.routing?.busy?.processes || [];
    const hit = procs.find(p => p?.session?.sessionId && p.session.sessionId === s?.sessionId);
    return hit?.pid || null;
  }

  function updateNavBadge() {
    const badge = byId('nav-badge-sessions');
    if (!badge) return;
    const count = Number(ses.data?.activeSessionCount || 0);
    badge.hidden = count <= 0;
    if (count > 0) badge.textContent = String(count);
  }

  function matchesCommonFilters(s) {
    if (ses.source !== 'all' && sessionSource(s) !== ses.source) return false;
    if (ses.role === 'main' && s.isSubagent) return false;
    if (ses.role === 'subagent' && !s.isSubagent) return false;
    const q = ses.search.trim().toLowerCase();
    if (q) {
      const hay = [s.sessionId, s.shortId, s.title, s.parentTitle, s.cwd, s.model, s.modelLabel].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }

  function matchesStatusFilter(s) {
    if (ses.status === 'all') return true;
    if (ses.status === 'active') return isRunning(s);
    return s.status === ses.status;
  }

  function sortSessions(list) {
    const out = [...list];
    if (ses.sort === 'context') {
      out.sort((a, b) => Number(b.contextUsedTokens || 0) - Number(a.contextUsedTokens || 0) || Number(b.lastActiveMs || 0) - Number(a.lastActiveMs || 0));
    } else if (ses.sort === 'steps') {
      out.sort((a, b) => Number(b.stepCount || 0) - Number(a.stepCount || 0) || Number(b.lastActiveMs || 0) - Number(a.lastActiveMs || 0));
    } else if (ses.sort === 'speed') {
      out.sort((a, b) => Number(b.speedTokPerSec || 0) - Number(a.speedTokPerSec || 0) || Number(b.lastActiveMs || 0) - Number(a.lastActiveMs || 0));
    } else {
      out.sort((a, b) => Number(b.lastActiveMs || 0) - Number(a.lastActiveMs || 0));
    }
    return out;
  }

  function mount(root) {
    ses.root = root;
    root.innerHTML =
      '<header class="cx-page-head">' +
        '<div class="ses-head-meta">' +
          '<div class="cx-eyebrow bar">SESSIONS · 会话与上下文</div>' +
          '<h1>会话管理与上下文检查</h1>' +
          '<p data-subtitle><span class="cx-skel w60"></span></p>' +
        '</div>' +
        '<div class="cx-page-actions">' +
          segHtml(SOURCE_OPTIONS, ses.source, 'data-ses-source', 'pill') +
          '<button id="ses-refresh" class="cx-btn sm" type="button">' + icon('refresh') + '刷新</button>' +
        '</div>' +
      '</header>' +

      '<div class="ses-toolbar">' +
        '<div class="cx-search">' + icon('search') +
          '<input id="ses-search" class="cx-input" type="search" placeholder="搜索标题、ID、目录或模型…" autocomplete="off">' +
        '</div>' +
        segHtml(STATUS_OPTIONS, ses.status, 'data-ses-status', 'sm') +
        '<div class="ses-toolbar-selects">' +
          '<select id="ses-role" class="cx-select sm" aria-label="角色筛选">' +
            '<option value="all">全部角色</option>' +
            '<option value="main">主会话</option>' +
            '<option value="subagent">子代理</option>' +
          '</select>' +
          '<select id="ses-sort" class="cx-select sm" aria-label="排序方式">' +
            '<option value="active">按最近活动</option>' +
            '<option value="context">按上下文占用</option>' +
            '<option value="steps">按步数</option>' +
            '<option value="speed">按速度</option>' +
          '</select>' +
        '</div>' +
      '</div>' +

      '<section id="ses-running-sec" class="cx-section" hidden>' +
        '<div class="cx-section-head"><div><span class="cx-eyebrow bar">LIVE SESSIONS</span><h2>运行中会话</h2><p id="ses-running-meta">点击卡片查看实时上下文、各轮消耗与导出选项。</p></div></div>' +
        '<div id="ses-running-grid" class="ses-run-grid"></div>' +
      '</section>' +

      '<section class="cx-section">' +
        '<div class="cx-section-head"><div><span class="cx-eyebrow bar">ARCHIVE</span><h2>全部会话</h2><p id="ses-list-meta">按条件筛选并检查会话上下文、导出或维护存档。</p></div></div>' +
        '<div class="cx-card">' +
          '<div class="cx-card-body" style="padding:0">' +
            '<div class="cx-table-wrap"><table class="cx-table">' +
              '<thead><tr><th>来源与会话目录</th><th>状态</th><th>模型</th><th class="r">步数 / Token</th><th>上下文占用</th><th>最近更新</th><th class="r">操作</th></tr></thead>' +
              '<tbody id="ses-body"><tr><td colspan="7"><div class="cx-empty sm">正在读取会话列表…</div></td></tr></tbody>' +
            '</table></div>' +
          '</div>' +
          '<div class="cx-card-foot">' +
            '<span id="ses-page-total" class="faint mono">—</span>' +
            '<div class="cx-pager">' +
              '<button id="ses-prev" class="cx-btn sm" type="button" disabled>上一页</button>' +
              '<span id="ses-page-no" class="num">1 / 1</span>' +
              '<button id="ses-next" class="cx-btn sm" type="button" disabled>下一页</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</section>';

    byId('ses-refresh').onclick = e => withBusy(e.currentTarget, () => loadSessions(true));
    byId('ses-search').oninput = debounce(e => {
      ses.search = e.target.value;
      ses.page = 1;
      renderAll();
    }, 160);
    byId('ses-role').onchange = e => {
      ses.role = e.target.value;
      ses.page = 1;
      renderAll();
    };
    byId('ses-sort').onchange = e => {
      ses.sort = e.target.value;
      ses.page = 1;
      renderAll();
    };
    byId('ses-prev').onclick = () => {
      if (ses.page > 1) { ses.page -= 1; renderTable(); }
    };
    byId('ses-next').onclick = () => {
      ses.page += 1;
      renderTable();
    };

    root.addEventListener('click', e => {
      const srcBtn = e.target.closest('[data-ses-source]');
      if (srcBtn) {
        ses.source = srcBtn.dataset.sesSource;
        ses.page = 1;
        setActiveIn(root, 'data-ses-source', ses.source);
        renderAll();
        return;
      }
      const stBtn = e.target.closest('[data-ses-status]');
      if (stBtn) {
        ses.status = stBtn.dataset.sesStatus;
        ses.page = 1;
        setActiveIn(root, 'data-ses-status', ses.status);
        renderAll();
        return;
      }
      const expBtn = e.target.closest('[data-ses-export]');
      if (expBtn) {
        e.stopPropagation();
        void exportSessionFile(expBtn.dataset.sesExport, 'md', {}, expBtn);
        return;
      }
      const maintBtn = e.target.closest('[data-ses-maint]');
      if (maintBtn) {
        e.stopPropagation();
        const act = maintBtn.dataset.sesMaint;
        const sid = maintBtn.dataset.sesId;
        void runSessionMaintenance(sid, act, act === 'clean', maintBtn);
        return;
      }
      const detBtn = e.target.closest('[data-ses-detail]');
      if (detBtn) {
        e.stopPropagation();
        void openSessionDrawer(detBtn.dataset.sesDetail, detBtn.dataset.source || 'cli');
        return;
      }
      const row = e.target.closest('[data-ses-row]');
      if (row) {
        void openSessionDrawer(row.dataset.sesRow, row.dataset.source || 'cli');
      }
    });

    root.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const card = e.target.closest('.ses-run-card[data-open-session]');
      if (card) {
        e.preventDefault();
        void openSessionDrawer(card.dataset.openSession, card.dataset.source || 'cli');
      }
    });

    bus.on('header:refresh', p => {
      if (p === 'sessions') void loadSessions(true);
    });
    bus.on('data:routing', () => {
      if (state.page === 'sessions' && ses.data) renderRunning();
    });
    const onSessionsChanged = debounce(() => {
      if (state.page === 'sessions') void loadSessions(false);
    }, 1000);
    bus.on('sse:sessions-changed', onSessionsChanged);
  }

  async function loadSessions(force) {
    const seq = ++ses.seq;
    try {
      const res = await api('/api/sessions' + (force ? '?refresh=1' : ''));
      if (seq !== ses.seq) return;
      ses.data = res;
      updateNavBadge();
      renderAll();
    } catch (err) {
      if (seq !== ses.seq) return;
      toast(err.message, 'error');
      if (!ses.data) {
        const sub = $('[data-subtitle]', ses.root);
        if (sub) sub.textContent = '暂时无法读取会话列表：' + err.message;
        const tbody = byId('ses-body');
        if (tbody) tbody.innerHTML = '<tr><td colspan="7"><div class="cx-empty sm"><strong>读取失败</strong>' + esc(err.message) + '</div></td></tr>';
      }
    }
  }

  function renderAll() {
    renderSummary();
    renderRunning();
    renderTable();
  }

  function renderSummary() {
    const sub = $('[data-subtitle]', ses.root);
    if (!sub || !ses.data) return;
    const all = ses.data.sessions || [];
    const total = all.length;
    const running = Number(ses.data.activeSessionCount != null ? ses.data.activeSessionCount : all.filter(isRunning).length);
    const mainCount = all.filter(s => !s.isSubagent).length;
    const subCount = total - mainCount;
    if (total === 0) {
      sub.textContent = '还没有发现 CLI 会话。在终端运行 agy 开始对话后，这里会自动出现记录。';
      return;
    }
    const runPart = running > 0 ? '其中 ' + running + ' 个正在运行' : '目前没有正在运行的会话';
    sub.textContent = '共 ' + total + ' 个会话，' + runPart + '（主会话 ' + mainCount + ' 个，子代理 ' + subCount + ' 个）。';
  }

  function renderRunningCardContext(s) {
    if (Number.isFinite(s.contextPercent) && s.contextLimitTokens) {
      const pct = clamp(Number(s.contextPercent), 0, 100);
      const tone = ctxTone(pct);
      return '<div class="cx-meter ' + tone + '">' +
        '<div class="cx-meter-top"><span>上下文水位</span><strong>' + esc(s.contextPercent) + '%</strong></div>' +
        '<div class="cx-meter-track"><i style="width:' + pct.toFixed(1) + '%"></i></div>' +
        '<div class="cx-meter-sub"><span>' + esc(fmt.token(s.contextUsedTokens)) + ' / ' + esc(fmt.token(s.contextLimitTokens)) + '</span>' +
          '<span>' + (s.contextRemainingTokens != null ? '剩余 ' + esc(fmt.token(s.contextRemainingTokens)) : '') + '</span></div>' +
      '</div>';
    }
    if (s.contextUsedTokens != null) {
      return '<div class="cx-meter none">' +
        '<div class="cx-meter-top"><span>当前上下文</span><strong>' + esc(fmt.token(s.contextUsedTokens)) + '</strong></div>' +
        '<div class="cx-meter-track"><i style="width:0%"></i></div>' +
        '<div class="cx-meter-sub"><span>未设上下文上限</span><span></span></div>' +
      '</div>';
    }
    return '<div class="faint" style="font-size:12.5px">尚未产生上下文用量</div>';
  }

  function renderRunning() {
    const sec = byId('ses-running-sec');
    const grid = byId('ses-running-grid');
    const meta = byId('ses-running-meta');
    if (!sec || !grid || !ses.data) return;

    const allowRunning = ses.status === 'all' || ses.status === 'active';
    const running = allowRunning
      ? sortSessions((ses.data.sessions || []).filter(s => isRunning(s) && matchesCommonFilters(s)))
      : [];

    sec.hidden = running.length === 0;
    if (!running.length) {
      grid.innerHTML = '';
      return;
    }

    if (meta) {
      meta.textContent = running.length + ' 个会话正在活动，点击卡片或「检查会话」查看实时轮次与上下文构成。';
    }

    grid.innerHTML = running.map(s => {
      const title = sessionTitle(s);
      const src = sessionSource(s);
      const pid = activePidForSession(s);
      const started = s.status === 'started';
      const speedText = s.speedTokPerSec != null ? fmt.tps(s.speedTokPerSec) : '待生成';
      return '<article class="cx-card interactive ses-run-card" tabindex="0" data-open-session="' + esc(s.sessionId) + '" data-source="' + esc(src) + '">' +
        '<div class="ses-run-head">' +
          '<div class="ses-run-title-wrap">' +
            '<div class="ses-run-badges">' +
              '<span class="ses-live-pill' + (started ? ' started' : '') + '"><i></i>' + (started ? 'STARTED' : 'LIVE') + '</span>' +
              (pid ? '<span class="cx-tag">PID ' + esc(pid) + '</span>' : '') +
              (s.isSubagent ? '<span class="cx-tag">子代理</span>' : '') +
            '</div>' +
            '<div class="ses-run-title" title="' + esc(title) + '">' + esc(title) + '</div>' +
            '<div class="ses-run-meta">' +
              '<span class="cx-tag">' + esc(s.modelLabel || s.model || '未知模型') + '</span>' +
              (s.cwd ? '<span class="cx-tag ses-cwd-tag" title="' + esc(s.cwd) + '">' + esc(s.cwd) + '</span>' : '<span class="cx-tag">' + esc(s.shortId || '') + '</span>') +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="ses-run-body">' + renderRunningCardContext(s) + '</div>' +
        '<div class="ses-run-foot">' +
          '<span class="mono num">' + esc(speedText) + ' · ' + esc(fmt.int(s.stepCount || 0)) + ' 步 · ' + esc(fmt.rel(s.lastActiveAt || s.lastActiveMs)) + '</span>' +
          '<button class="cx-btn sm" type="button" data-ses-detail="' + esc(s.sessionId) + '" data-source="' + esc(src) + '">检查会话</button>' +
        '</div>' +
      '</article>';
    }).join('');
  }

  function renderTableContextCell(s) {
    if (Number.isFinite(s.contextPercent) && s.contextLimitTokens) {
      const pct = clamp(Number(s.contextPercent), 0, 100);
      const tone = ctxTone(pct);
      return '<div class="ses-ctx">' +
        '<div class="ses-ctx-top">' +
          '<span class="ses-ctx-bar ' + tone + '"><i style="width:' + pct.toFixed(1) + '%"></i></span>' +
          '<span class="ses-ctx-pct num ' + tone + '">' + esc(s.contextPercent) + '%</span>' +
        '</div>' +
        '<div class="cx-cell-sub mono num">' + esc(fmt.token(s.contextUsedTokens)) + ' / ' + esc(fmt.token(s.contextLimitTokens)) + '</div>' +
      '</div>';
    }
    if (s.contextUsedTokens != null) {
      return '<div class="mono num"><strong>' + esc(fmt.token(s.contextUsedTokens)) + '</strong></div><div class="cx-cell-sub">未设上限</div>';
    }
    return '<span class="faint">—</span>';
  }

  function renderTable() {
    const tbody = byId('ses-body');
    const totalEl = byId('ses-page-total');
    const pageNoEl = byId('ses-page-no');
    const prevBtn = byId('ses-prev');
    const nextBtn = byId('ses-next');
    const listMeta = byId('ses-list-meta');
    if (!tbody || !ses.data) return;

    const filtered = sortSessions((ses.data.sessions || []).filter(s => matchesCommonFilters(s) && matchesStatusFilter(s)));
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    ses.page = clamp(ses.page, 1, totalPages);
    const slice = filtered.slice((ses.page - 1) * PAGE_SIZE, ses.page * PAGE_SIZE);

    if (totalEl) totalEl.textContent = '匹配 ' + filtered.length + ' 个会话';
    if (pageNoEl) pageNoEl.textContent = ses.page + ' / ' + totalPages;
    if (prevBtn) prevBtn.disabled = ses.page <= 1;
    if (nextBtn) nextBtn.disabled = ses.page >= totalPages;
    if (listMeta) {
      listMeta.textContent = filtered.length
        ? '点击任意行打开会话检查抽屉，也可直接导出 Markdown 或压缩清理存档。'
        : '当前筛选条件下没有会话。';
    }

    if (!slice.length) {
      tbody.innerHTML = '<tr><td colspan="7"><div class="cx-empty"><strong>没有符合条件的会话</strong>尝试切换来源/状态筛选或清空搜索关键词。</div></td></tr>';
      return;
    }

    tbody.innerHTML = slice.map(s => {
      const title = sessionTitle(s);
      const src = sessionSource(s);
      const srcTag = '<span class="cx-tag">' + (src === 'desktop' ? '桌面端' : 'CLI') + '</span>';
      const subTag = s.isSubagent ? '<span class="cx-tag" title="父会话 ' + esc(s.parentSessionId || '') + '">子代理</span>' : '';
      const subLine = '<code>' + esc(s.shortId || '') + '</code>' + (s.cwd ? ' · ' + esc(s.cwd) : '');
      const tokText = s.sessionTotalTokens != null ? fmt.token(s.sessionTotalTokens) + ' tok' : (s.speedTokPerSec != null ? fmt.tps(s.speedTokPerSec) : '—');
      const ts = s.lastActiveAt || s.lastActiveMs;
      const isUuid = UUID_RE.test(s.sessionId || '');
      return '<tr class="clickable" data-ses-row="' + esc(s.sessionId) + '" data-source="' + esc(src) + '">' +
        '<td>' +
          '<div class="ses-title-row">' + srcTag + subTag + '<span class="cx-cell-title" title="' + esc(title) + '">' + esc(title) + '</span></div>' +
          '<div class="cx-cell-sub mono" title="' + esc(s.cwd || s.sessionId) + '">' + subLine + '</div>' +
        '</td>' +
        '<td>' + statusBadgeHtml(s.status, true) + '</td>' +
        '<td><span class="ellipsis mono" style="display:block;max-width:160px" title="' + esc(s.modelLabel || s.model || '') + '">' + esc(s.modelLabel || s.model || '—') + '</span></td>' +
        '<td class="r mono num"><div>' + esc(fmt.int(s.stepCount || 0)) + ' 步</div><div class="cx-cell-sub">' + esc(tokText) + '</div></td>' +
        '<td>' + renderTableContextCell(s) + '</td>' +
        '<td><div>' + esc(fmt.rel(ts)) + '</div><div class="cx-cell-sub mono num">' + esc(fmt.date(ts)) + '</div></td>' +
        '<td class="r"><div class="ses-row-actions">' +
          '<button class="cx-btn sm ghost" type="button" data-ses-detail="' + esc(s.sessionId) + '" data-source="' + esc(src) + '">检查</button>' +
          '<button class="cx-btn sm" type="button" data-ses-export="' + esc(s.sessionId) + '" title="导出 Markdown">导出</button>' +
          (isUuid ? '<button class="cx-btn sm ghost" type="button" data-ses-maint="compact" data-ses-id="' + esc(s.sessionId) + '" title="预览并压缩上下文">压缩</button>' : '') +
          (isUuid ? '<button class="cx-btn sm danger" type="button" data-ses-maint="clean" data-ses-id="' + esc(s.sessionId) + '" title="预览并清理存档">清理</button>' : '') +
        '</div></td>' +
      '</tr>';
    }).join('');
  }

  async function exportSessionFile(sessionId, format = 'md', opts = {}, btn = null) {
    const run = async () => {
      try {
        const res = await post('/api/sessions/export', {
          sessionId,
          format,
          includeThinking: Boolean(opts.includeThinking),
          includeTools: Boolean(opts.includeTools)
        });
        const ext = res.format === 'html' ? 'html' : 'md';
        const mime = ext === 'html' ? 'text/html;charset=utf-8' : 'text/markdown;charset=utf-8';
        const filename = res.suggestedFilename || ('session-' + String(sessionId).slice(0, 8) + '.' + ext);
        downloadText(filename, res.content || '', mime);
        toast('已导出 ' + filename + '（共 ' + (res.exportedTurns || 0) + ' 轮）。', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    };
    return btn ? withBusy(btn, run, '导出中…') : run();
  }

  async function runSessionMaintenance(sessionId, action, danger, btn = null) {
    const work = async () => {
      try {
        const preview = await post('/api/terminal/action', {
          kind: 'conversations',
          action,
          name: sessionId
        });
        const confirmed = await confirmAction({
          title: action === 'clean' ? '确认清理会话' : '确认压缩会话',
          message: action === 'clean'
            ? '清理将移除该会话的本地存档，操作不可撤销。请先核对下方预览内容：'
            : '将对该会话执行上下文压缩，请先核对下方预览内容：',
          detail: preview?.text || '（终端未返回预览输出）',
          confirmText: action === 'clean' ? '执行清理' : '执行压缩',
          danger
        });
        if (!confirmed) return;
        await post('/api/terminal/action', {
          kind: 'conversations',
          action,
          name: sessionId,
          apply: true
        });
        toast(action === 'clean' ? '会话已清理。' : '会话压缩已完成。', 'success');
        if (action === 'clean' && ses.openSessionId === sessionId) drawer.close();
        if (ses.root) void loadSessions(true);
      } catch (err) {
        toast(err.message, 'error');
      }
    };
    return btn ? withBusy(btn, work, '预览中…') : work();
  }

  function formatDurationChip(ms) {
    const val = Number(ms || 0);
    if (val <= 0) return '';
    if (val < 60000) return Math.max(1, Math.round(val / 1000)) + ' 秒';
    return fmt.dur(val);
  }

  async function openSessionDrawer(sessionId, source = 'cli') {
    const cleanId = String(sessionId || '').trim();
    if (!cleanId) return;
    const cleanSource = source === 'desktop' ? 'desktop' : 'cli';
    const cached = (ses.data?.sessions || []).find(s => s.sessionId === cleanId) || null;
    ses.openSessionId = cleanId;

    const tok = drawer.open({
      eyebrow: 'SESSION INSPECTOR · ' + cleanId.slice(0, 8),
      title: cached ? sessionTitle(cached) : cleanId.slice(0, 8),
      body: '<div class="stack"><span class="cx-skel h24 w60"></span><span class="cx-skel h60"></span><span class="cx-skel h60"></span></div>',
      foot: '<button type="button" class="cx-btn" id="ses-drawer-close">关闭</button>',
      wide: true,
      onClose() {
        ses.openSessionId = '';
        if (state.page === 'sessions' && state.params.id) {
          setParams({ id: '', source: '' });
        }
      }
    });
    const initClose = byId('ses-drawer-close');
    if (initClose) initClose.onclick = () => drawer.close();

    try {
      const det = await api('/api/sessions/detail?sessionId=' + encodeURIComponent(cleanId) + '&source=' + encodeURIComponent(cleanSource));
      if (drawer.current() !== tok) return;

      const title = det.titlePreview || det.parentTitle || cached?.title || cached?.parentTitle || det.shortId || cleanId.slice(0, 8);
      drawer.setTitle(title, 'SESSION INSPECTOR · ' + (det.shortId || cleanId.slice(0, 8)));

      const turns = Array.isArray(det.turns)
        ? det.turns
        : (Array.isArray(det.timeline?.turns) ? det.timeline.turns : []);

      const hasLimit = Number.isFinite(det.contextPercent) && det.contextLimitTokens;
      const ctxVal = hasLimit
        ? det.contextPercent + '%'
        : (det.contextUsedTokens != null ? fmt.token(det.contextUsedTokens) : '—');
      const ctxSub = hasLimit
        ? fmt.token(det.contextUsedTokens) + ' / ' + fmt.token(det.contextLimitTokens)
        : (det.contextUsedTokens != null ? '未设上下文上限' : '暂无上下文数据');
      const ctxStatTone = hasLimit
        ? (det.contextPercent >= 85 ? 'tone-bad' : det.contextPercent >= 65 ? 'tone-warn' : 'tone-ok')
        : 'tone-primary';
      const cacheVal = det.cacheHitRate != null ? det.cacheHitRate + '%' : '—';
      const speedSub = det.speedTokPerSec != null ? '生成速度 ' + fmt.tps(det.speedTokPerSec) : '暂无速度数据';
      const tokSub = (det.sessionInputTokens != null || det.sessionOutputTokens != null)
        ? '输入 ' + fmt.token(det.sessionInputTokens || 0) + ' · 输出 ' + fmt.token(det.sessionOutputTokens || 0)
        : (det.turnCount ? det.turnCount + ' 轮对话' : '会话累计消耗');
      const pid = activePidForSession(det);

      const chips = [];
      if (det.modelBreakdown?.length) {
        chips.push('模型分布：' + det.modelBreakdown.map(m => (m.modelLabel || m.modelKey) + ' ×' + (m.callCount || 0)).join(' / '));
      }
      if (det.timingSummary?.totalDurationMs) {
        chips.push('耗时 ' + formatDurationChip(det.timingSummary.totalDurationMs));
      }
      if (det.fileActivitySummary?.totalFiles) {
        chips.push('涉及文件 ' + det.fileActivitySummary.totalFiles + ' 个');
      }
      if (det.commandSummary?.totalCommands) {
        chips.push('执行命令 ' + det.commandSummary.totalCommands + ' 次');
      }
      if (det.agentFleetSummary?.subagentCount) {
        chips.push('子代理 ' + det.agentFleetSummary.subagentCount + ' 个');
      }

      const isUuid = UUID_RE.test(det.sessionId || '');

      const turnsHtml = turns.length
        ? turns.map(t => {
            const created = t.createdAt || t.created_at || t.timestamp;
            return '<tr>' +
              '<td class="mono num muted">#' + esc(t.turnIndex) + '</td>' +
              '<td><div class="ses-turn-preview" title="' + esc(t.preview || '') + '">' + esc(t.preview || '—') + '</div>' +
                '<div class="cx-cell-sub mono num">' + esc(fmt.date(created)) + '</div></td>' +
              '<td class="r mono num">' + esc(fmt.int(t.callCount || 0)) + '</td>' +
              '<td class="r mono num">' + esc(fmt.token(t.peakContextTokens || 0)) + '</td>' +
              '<td class="r mono num"><strong>' + esc(fmt.token(t.totalTokens || 0)) + '</strong></td>' +
              '<td class="r mono num muted">' + esc(fmt.token(t.cacheReadTokens || 0)) + '</td>' +
            '</tr>';
          }).join('')
        : '<tr><td colspan="6"><div class="cx-empty sm">暂无轮次记录。</div></td></tr>';

      const tokParts = [
        { label: '新输入', value: Number(det.sessionInputTokens || 0), color: 'var(--primary-color)' },
        { label: '输出', value: Number(det.sessionOutputTokens || 0), color: 'var(--viz-success)' },
        { label: '缓存读取', value: Number(det.sessionCacheReadTokens || 0), color: 'var(--amber-color)' }
      ].filter(p => p.value > 0);
      const tokPartsTotal = tokParts.reduce((s, p) => s + p.value, 0);

      const breakdownHtml =
        '<div class="stack">' +
          (tokPartsTotal > 0
            ? '<div class="cx-card pad">' +
                '<div class="cx-eyebrow bar" style="margin-bottom:8px">TOKEN BREAKDOWN</div>' +
                stackBarHtml(tokParts) +
                '<div class="ses-breakdown-list">' +
                  tokParts.map(p =>
                    '<div class="ses-breakdown-row">' +
                      '<span class="row"><i style="width:8px;height:8px;border-radius:2px;background:' + esc(p.color) + '"></i>' + esc(p.label) + '</span>' +
                      '<span class="mono num"><strong>' + esc(fmt.token(p.value)) + '</strong> <span class="faint">' + (p.value / tokPartsTotal * 100).toFixed(1) + '%</span></span>' +
                    '</div>'
                  ).join('') +
                '</div>' +
              '</div>'
            : '<div class="cx-note">当前会话暂无细分 Token 构成统计。</div>') +
          (det.modelBreakdown?.length
            ? '<div class="cx-card pad">' +
                '<div class="cx-eyebrow bar" style="margin-bottom:10px">MODEL USAGE</div>' +
                '<dl class="cx-kv">' +
                  det.modelBreakdown.map(mb =>
                    '<dt>' + esc(mb.modelLabel || mb.modelKey || '未知模型') + '</dt>' +
                    '<dd class="mono num">' + esc(fmt.int(mb.callCount || 0)) + ' 次调用' + (mb.totalTokens ? ' · ' + esc(fmt.token(mb.totalTokens)) : '') + '</dd>'
                  ).join('') +
                '</dl>' +
              '</div>'
            : '') +
        '</div>';

      const ctxBarHtml = hasLimit
        ? '<div class="cx-card pad"><div class="cx-meter lg ' + ctxTone(det.contextPercent) + '">' +
            '<div class="cx-meter-top"><span>当前上下文水位</span><strong>' + esc(det.contextPercent) + '%</strong></div>' +
            '<div class="cx-meter-track"><i style="width:' + clamp(Number(det.contextPercent), 0, 100).toFixed(1) + '%"></i></div>' +
            '<div class="cx-meter-sub"><span>已占用 ' + esc(fmt.token(det.contextUsedTokens)) + '</span><span>上限 ' + esc(fmt.token(det.contextLimitTokens)) + '</span></div>' +
          '</div></div>'
        : '';

      const bodyHtml =
        '<div class="ses-det-id">' +
          '<div class="ses-det-id-row">' +
            '<span class="ses-det-id-label">会话 ID</span>' +
            '<code class="ses-det-id-val">' + esc(det.sessionId) + '</code>' +
            (pid ? '<span class="cx-tag">PID ' + esc(pid) + '</span>' : '') +
            statusBadgeHtml(det.status || cached?.status || 'stale', true) +
            '<button type="button" class="cx-icon-btn sm" id="ses-copy-id" title="复制会话 ID">' + icon('copy') + '</button>' +
          '</div>' +
          (det.cwd
            ? '<div class="ses-det-id-row">' +
                '<span class="ses-det-id-label">工作目录</span>' +
                '<code class="ses-det-id-val">' + esc(det.cwd) + '</code>' +
                '<button type="button" class="cx-icon-btn sm" id="ses-copy-cwd" title="复制工作目录">' + icon('copy') + '</button>' +
              '</div>'
            : '') +
        '</div>' +

        '<div class="ses-det-strip">' +
          '<article class="cx-stat tone-primary"><span class="cx-stat-label">当前模型</span><strong class="cx-stat-value sm" title="' + esc(det.modelLabel || det.model || '') + '">' + esc(det.modelLabel || det.model || '未知') + '</strong><span class="cx-stat-sub">' + (det.lastActiveAt ? '活跃于 ' + esc(fmt.rel(det.lastActiveAt)) : '本地记录') + '</span></article>' +
          '<article class="cx-stat ' + ctxStatTone + '"><span class="cx-stat-label">当前上下文</span><strong class="cx-stat-value sm">' + esc(ctxVal) + '</strong><span class="cx-stat-sub">' + esc(ctxSub) + '</span></article>' +
          '<article class="cx-stat tone-primary"><span class="cx-stat-label">累计 Token</span><strong class="cx-stat-value sm">' + esc(fmt.token(det.sessionTotalTokens || 0)) + '</strong><span class="cx-stat-sub">' + esc(tokSub) + '</span></article>' +
          '<article class="cx-stat tone-ok"><span class="cx-stat-label">缓存命中与速度</span><strong class="cx-stat-value sm">' + esc(cacheVal) + '</strong><span class="cx-stat-sub">' + esc(speedSub) + '</span></article>' +
        '</div>' +

        ctxBarHtml +

        (chips.length ? '<div class="ses-chips">' + chips.map(c => '<span class="cx-tag">' + esc(c) + '</span>').join('') + '</div>' : '') +

        '<div class="cx-card flat pad"><div class="ses-action-bar">' +
          '<div class="ses-action-group">' +
            (det.hasTranscript
              ? '<button type="button" id="ses-exp-md" class="cx-btn sm primary">' + icon('download') + '导出 Markdown</button>' +
                '<button type="button" id="ses-exp-html" class="cx-btn sm">导出 HTML</button>' +
                '<label class="cx-check"><input type="checkbox" id="ses-inc-think"> 含思考</label>' +
                '<label class="cx-check"><input type="checkbox" id="ses-inc-tools"> 含工具</label>'
              : '<span class="faint">未找到本地记录文件（transcript.jsonl），暂不支持导出。</span>') +
          '</div>' +
          (isUuid
            ? '<div class="ses-action-group">' +
                '<button type="button" id="ses-act-compact" class="cx-btn sm">预览压缩</button>' +
                '<button type="button" id="ses-act-clean" class="cx-btn sm danger">预览清理</button>' +
              '</div>'
            : '') +
        '</div></div>' +

        tabsHtml([{ id: 'turns', label: '对话轮次', count: turns.length }, { id: 'breakdown', label: 'Token 与模型分布' }], 'turns', 'data-ses-ins-tab') +

        '<div id="ses-ins-turns" class="cx-card">' +
          '<div class="cx-card-body" style="padding:0">' +
            '<div class="cx-table-wrap"><table class="cx-table">' +
              '<thead><tr><th>轮次</th><th>用户输入摘要</th><th class="r">调用</th><th class="r">峰值上下文</th><th class="r">总 Token</th><th class="r">缓存读</th></tr></thead>' +
              '<tbody>' + turnsHtml + '</tbody>' +
            '</table></div>' +
          '</div>' +
        '</div>' +
        '<div id="ses-ins-breakdown" hidden>' + breakdownHtml + '</div>';

      drawer.setBody(bodyHtml);

      const dBody = drawer.body();
      dBody.onclick = e => {
        const t = e.target.closest('[data-ses-ins-tab]');
        if (!t) return;
        const next = t.dataset.sesInsTab;
        setActiveIn(dBody, 'data-ses-ins-tab', next);
        const turnsPane = byId('ses-ins-turns');
        const bdPane = byId('ses-ins-breakdown');
        if (turnsPane) turnsPane.hidden = next !== 'turns';
        if (bdPane) bdPane.hidden = next !== 'breakdown';
      };

      const copyIdBtn = byId('ses-copy-id');
      if (copyIdBtn) copyIdBtn.onclick = () => copyText(det.sessionId, '已复制会话 ID。');
      const copyCwdBtn = byId('ses-copy-cwd');
      if (copyCwdBtn) copyCwdBtn.onclick = () => copyText(det.cwd, '已复制工作目录。');

      const readExportOpts = () => ({
        includeThinking: Boolean(byId('ses-inc-think')?.checked),
        includeTools: Boolean(byId('ses-inc-tools')?.checked)
      });
      const expMdBtn = byId('ses-exp-md');
      if (expMdBtn) expMdBtn.onclick = () => void exportSessionFile(det.sessionId, 'md', readExportOpts(), expMdBtn);
      const expHtmlBtn = byId('ses-exp-html');
      if (expHtmlBtn) expHtmlBtn.onclick = () => void exportSessionFile(det.sessionId, 'html', readExportOpts(), expHtmlBtn);

      const compactBtn = byId('ses-act-compact');
      if (compactBtn) compactBtn.onclick = () => void runSessionMaintenance(det.sessionId, 'compact', false, compactBtn);
      const cleanBtn = byId('ses-act-clean');
      if (cleanBtn) cleanBtn.onclick = () => void runSessionMaintenance(det.sessionId, 'clean', true, cleanBtn);
    } catch (err) {
      if (drawer.current() !== tok) return;
      drawer.setTitle('读取失败', 'SESSION INSPECTOR');
      drawer.setBody('<div class="cx-note bad">' + esc(err.message) + '</div>');
    }
  }

  hooks.openSession = (sessionId, source = 'cli') => {
    void openSessionDrawer(sessionId, source);
  };

  registerCommands([
    { id: 'ses-refresh', title: '会话 · 刷新终端会话列表', hint: '洞察', run: () => { navigate('sessions'); void loadSessions(true); } }
  ]);

  definePage('sessions', {
    title: '会话监控',
    group: '洞察',
    mount,
    show(params) {
      void loadSessions(false);
      if (params?.id && params.id !== ses.openSessionId) {
        void openSessionDrawer(params.id, params.source || 'cli');
      }
    }
  });
})();
