/* ==========================================================================
   实时日志 LogsPage（SSE 系统与审计日志流 + 近期模型调用流 + 调用明细抽屉）
   ========================================================================== */
(() => {
  const lg = {
    root: null,
    tab: 'requests',
    auditLogs: [],
    auditLevel: 'all',
    auditQuery: '',
    auditPaused: false,
    calls: [],
    callStatus: 'all',
    callQuery: ''
  };

  function updateNavBadge() {
    const b = byId('nav-badge-logs');
    if (!b) return;
    const n = lg.auditLogs.length;
    b.hidden = n === 0;
    b.textContent = n > 99 ? '99+' : String(n);
  }

  function mount(root) {
    lg.root = root;
    root.innerHTML =
      '<header class="lg-head">' +
        '<div><h1>实时日志</h1></div>' +
        segHtml([{ id: 'requests', label: '模型调用流' }, { id: 'audit', label: '系统与审计日志 (SSE)' }], lg.tab, 'data-lg-tab') +
      '</header>' +

      /* Tab 1: 模型调用流 */
      '<div class="lg-card" id="lg-pane-requests">' +
        '<div class="lg-filters">' +
          '<div class="cx-search"><svg viewBox="0 0 24 24">' + ICONS.search + '</svg><input id="lg-call-q" class="cx-input" type="search" placeholder="搜索会话标题、模型或调用 ID…"></div>' +
          segHtml([{ id: 'all', label: '全部' }, { id: 'ok', label: '正常' }, { id: 'err', label: '异常' }], lg.callStatus, 'data-lg-cstat', 'sm') +
          '<span class="grow"></span>' +
          '<span id="lg-call-meta" class="mono faint" style="font-size:12px"></span>' +
          '<button id="lg-call-refresh" class="cx-btn sm" type="button">' + icon('refresh') + '刷新</button>' +
        '</div>' +
        '<div class="cx-table-wrap"><table class="cx-table"><thead><tr>' +
          '<th>时间</th><th>所属会话与模型</th><th>状态</th><th class="r">Token / 缓存</th><th class="r">首字 / 速度</th><th class="r">费用</th><th class="r">详情</th>' +
        '</tr></thead><tbody id="lg-calls-body"><tr><td colspan="7" class="cx-empty sm">正在读取近期模型调用…</td></tr></tbody></table></div>' +
      '</div>' +

      /* Tab 2: SSE 实时系统与审计日志 */
      '<div class="lg-card" id="lg-pane-audit" hidden>' +
        '<div class="lg-filters">' +
          '<div class="cx-search"><svg viewBox="0 0 24 24">' + ICONS.search + '</svg><input id="lg-audit-q" class="cx-input" type="search" placeholder="过滤分类、动作或消息关键词…"></div>' +
          segHtml([{ id: 'all', label: '全部' }, { id: 'audit', label: '审计' }, { id: 'info', label: '信息' }, { id: 'warn', label: '告警' }, { id: 'error', label: '错误' }], lg.auditLevel, 'data-lg-lvl', 'sm') +
          '<span class="grow"></span>' +
          '<button id="lg-audit-pause" class="cx-btn sm" type="button">暂停滚动</button>' +
          '<button id="lg-audit-export" class="cx-btn sm" type="button">' + icon('download') + '导出 .log</button>' +
          '<button id="lg-audit-clear" class="cx-btn sm danger" type="button">清空缓冲</button>' +
        '</div>' +
        '<div id="lg-audit-stream" class="lg-stream" role="log" aria-live="polite"><div class="cx-empty sm">等待实时日志事件…</div></div>' +
      '</div>';

    root.addEventListener('click', e => {
      const tab = e.target.closest('[data-lg-tab]');
      if (tab) { switchTab(tab.dataset.lgTab); return; }
      const cs = e.target.closest('[data-lg-cstat]');
      if (cs) { lg.callStatus = cs.dataset.lgCstat; setActiveIn(root, 'data-lg-cstat', lg.callStatus); renderCalls(); return; }
      const lv = e.target.closest('[data-lg-lvl]');
      if (lv) { lg.auditLevel = lv.dataset.lgLvl; setActiveIn(root, 'data-lg-lvl', lg.auditLevel); renderAudit(); return; }
      const row = e.target.closest('[data-lg-call-idx]');
      if (row) { const call = lg._shownCalls?.[Number(row.dataset.lgCallIdx)]; if (call) openCallDrawer(call); }
    });

    byId('lg-call-q').oninput = debounce(e => { lg.callQuery = e.target.value.trim().toLowerCase(); renderCalls(); }, 150);
    byId('lg-audit-q').oninput = debounce(e => { lg.auditQuery = e.target.value.trim().toLowerCase(); renderAudit(); }, 150);
    byId('lg-call-refresh').onclick = e => withBusy(e.currentTarget, loadCalls);
    byId('lg-audit-pause').onclick = e => {
      lg.auditPaused = !lg.auditPaused;
      e.currentTarget.textContent = lg.auditPaused ? '恢复滚动' : '暂停滚动';
    };
    byId('lg-audit-export').onclick = () => {
      const lines = lg.auditLogs.map(r => r.timestamp + ' [' + String(r.level || 'info').toUpperCase() + '] ' + (r.category || '-') + ' ' + (r.message || '') + (r.detail ? ' (' + r.detail + ')' : ''));
      downloadText('agy-console-' + new Date().toISOString().slice(0, 10) + '.log', lines.join('\n') + '\n');
    };
    byId('lg-audit-clear').onclick = async () => {
      const ok = await confirmAction({ title: '清空实时日志缓冲', message: '清空后仅清除当前内存缓冲中的日志显示，不影响磁盘审计与会话数据。', confirmText: '清空缓冲', danger: true });
      if (!ok) return;
      try { await post('/api/logs/clear', {}); lg.auditLogs = []; updateNavBadge(); renderAudit(); toast('日志缓冲已清空。', 'success'); }
      catch (err) { toast(err.message, 'error'); }
    };

    bus.on('sse:log', entry => {
      if (!entry || lg.auditLogs.some(x => x.seq === entry.seq)) return;
      lg.auditLogs.push(entry);
      if (lg.auditLogs.length > 500) lg.auditLogs.shift();
      updateNavBadge();
      if (state.page === 'logs' && lg.tab === 'audit') renderAudit();
    });
    bus.on('header:refresh', p => { if (p === 'logs') { void loadCalls(); void loadAudit(); } });
  }

  function switchTab(next) {
    lg.tab = next === 'audit' ? 'audit' : 'requests';
    setActiveIn(lg.root, 'data-lg-tab', lg.tab);
    byId('lg-pane-requests').hidden = lg.tab !== 'requests';
    byId('lg-pane-audit').hidden = lg.tab !== 'audit';
    if (lg.tab === 'audit') renderAudit();
    else renderCalls();
  }

  async function loadCalls() {
    try {
      const res = await api('/api/telemetry/live?window=10080');
      lg.calls = Array.isArray(res.recentRequests) ? res.recentRequests : [];
    } catch (err) { toast(err.message, 'error'); }
    renderCalls();
  }

  async function loadAudit() {
    try {
      const res = await api('/api/logs?limit=300');
      lg.auditLogs = Array.isArray(res.items) ? res.items : [];
      updateNavBadge();
    } catch {}
    renderAudit();
  }

  function renderCalls() {
    const tbody = byId('lg-calls-body');
    if (!tbody) return;
    const filtered = lg.calls.filter(c => {
      const err = c.outcomeStatus === 'error' || Boolean(c.error);
      if (lg.callStatus === 'ok' && err) return false;
      if (lg.callStatus === 'err' && !err) return false;
      if (lg.callQuery && !(String(c.sessionTitle || '') + ' ' + String(c.modelLabel || '') + ' ' + String(c.callId || '') + ' ' + String(c.error || '')).toLowerCase().includes(lg.callQuery)) return false;
      return true;
    });
    lg._shownCalls = filtered;
    setText('lg-call-meta', '显示 ' + filtered.length + ' / ' + lg.calls.length + ' 条');
    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="cx-empty sm">没有符合条件的调用记录。</td></tr>';
      return;
    }
    tbody.innerHTML = filtered.map((c, idx) => {
      const err = c.outcomeStatus === 'error' || Boolean(c.error);
      return '<tr class="clickable" data-lg-call-idx="' + idx + '">' +
        '<td class="mono faint">' + esc(fmt.clock(c.timestamp || c.createdAt)) + '</td>' +
        '<td><div class="cx-cell-title">' + esc(c.sessionTitle || c.sessionId?.slice(0, 8) || '未知会话') + '</div><div class="cx-cell-sub mono">' + esc(c.modelLabel) + '</div></td>' +
        '<td><span class="cx-badge dot ' + (err ? 'bad' : 'ok') + '">' + (err ? '异常' : '成功') + '</span></td>' +
        '<td class="r"><div class="mono" style="font-weight:600">' + esc(fmt.token(c.totalTokens)) + '</div><div class="cx-cell-sub mono">' + (c.cacheReadPct != null ? '缓存 ' + c.cacheReadPct + '%' : '—') + '</div></td>' +
        '<td class="r"><div class="mono">' + esc(c.ttftSec != null ? c.ttftSec + 's' : '—') + '</div><div class="cx-cell-sub mono">' + esc(c.tps != null ? c.tps + ' tok/s' : '—') + '</div></td>' +
        '<td class="r mono">' + esc(c.costUSD != null ? fmt.usd(c.costUSD) : '—') + '</td>' +
        '<td class="r"><button class="cx-btn sm" type="button">查看</button></td>' +
      '</tr>';
    }).join('');
  }

  function renderAudit() {
    const host = byId('lg-audit-stream');
    if (!host) return;
    const list = lg.auditLogs.filter(r => {
      if (lg.auditLevel !== 'all' && r.level !== lg.auditLevel) return false;
      if (lg.auditQuery && !(String(r.message || '') + ' ' + String(r.detail || '') + ' ' + String(r.category || '') + ' ' + String(r.action || '')).toLowerCase().includes(lg.auditQuery)) return false;
      return true;
    });
    if (!list.length) {
      host.innerHTML = '<div class="cx-empty sm">暂无符合条件的实时日志。</div>';
      return;
    }
    host.innerHTML = list.map(r =>
      '<div class="lg-line">' +
        '<span class="lg-ts">' + esc(fmt.clock(r.timestamp)) + '</span>' +
        '<span class="lg-lvl ' + esc(r.level || 'info') + '">' + esc(r.level || 'info') + '</span>' +
        '<span class="lg-cat">' + esc(r.category || '-') + '</span>' +
        '<span class="lg-msg">' + esc(r.message || '') + (r.detail ? ' <span class="faint">(' + esc(r.detail) + ')</span>' : '') + '</span>' +
      '</div>'
    ).join('');
    if (!lg.auditPaused) host.scrollTop = host.scrollHeight;
  }

  function openCallDrawer(call) {
    const err = call.outcomeStatus === 'error' || Boolean(call.error);
    const body =
      '<div class="cx-grid c2">' +
        '<div class="cx-stat"><span class="cx-stat-label">模型</span><strong class="cx-stat-value sm">' + esc(call.modelLabel) + '</strong></div>' +
        '<div class="cx-stat ' + (err ? 'tone-bad' : 'tone-ok') + '"><span class="cx-stat-label">执行结果</span><strong class="cx-stat-value sm">' + (err ? '异常' : '成功') + '</strong></div>' +
        '<div class="cx-stat"><span class="cx-stat-label">总 Token</span><strong class="cx-stat-value sm">' + esc(fmt.token(call.totalTokens)) + '</strong></div>' +
        '<div class="cx-stat"><span class="cx-stat-label">参考费用</span><strong class="cx-stat-value sm">' + esc(call.costUSD != null ? fmt.usd(call.costUSD) : '—') + '</strong></div>' +
      '</div>' +
      '<dl class="cx-kv">' +
        '<dt>调用 ID</dt><dd class="mono">' + esc(call.callId || '—') + '</dd>' +
        '<dt>时间</dt><dd class="mono">' + esc(fmt.date(call.timestamp || call.createdAt)) + '</dd>' +
        '<dt>输入 Token</dt><dd class="mono">' + esc(fmt.token(call.inputTokens)) + '</dd>' +
        '<dt>缓存读取</dt><dd class="mono">' + esc(fmt.token(call.cacheReadTokens) + (call.cacheReadPct != null ? ' (' + call.cacheReadPct + '%)' : '')) + '</dd>' +
        '<dt>输出 Token</dt><dd class="mono">' + esc(fmt.token(call.outputTokens)) + '</dd>' +
        '<dt>首字延迟 / 速度</dt><dd class="mono">' + esc((call.ttftSec != null ? call.ttftSec + 's' : '—') + ' · ' + (call.tps != null ? call.tps + ' tok/s' : '—')) + '</dd>' +
      '</dl>' +
      (call.error ? '<pre class="cx-confirm-detail" style="color:var(--failure-badge-text)">' + esc(call.error) + '</pre>' : '');
    const foot = call.sessionId ? '<button id="lg-open-ses" class="cx-btn primary" type="button">打开所属完整会话</button>' : '';
    drawer.open({ eyebrow: 'REQUEST INSPECTOR', title: call.sessionTitle || call.sessionId?.slice(0, 8) || '调用详情', body, foot });
    const btn = byId('lg-open-ses');
    if (btn) btn.onclick = () => { if (hooks.openSession) hooks.openSession(call.sessionId, call.source || 'cli'); else navigate('sessions', { id: call.sessionId }); };
  }

  definePage('logs', {
    title: '实时日志',
    group: '监控',
    mount,
    show(params) {
      if (params?.tab === 'audit' || params?.tab === 'requests') switchTab(params.tab);
      void loadCalls();
      void loadAudit();
    }
  });
})();
