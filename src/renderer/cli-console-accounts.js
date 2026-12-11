/* ==========================================================================
   账号与凭证池：VaultPulse 健康谱 · 卡片网格 / 列表视图 · 批量操作 · 详情抽屉
   ========================================================================== */
(() => {
  const accPage = {
    root: null,
    query: '',
    status: 'all',
    sort: 'recommended',
    view: localStorage.getItem('agy-console-accounts-view') === 'list' ? 'list' : 'cards',
    selected: new Set(),
    forecast: null,
    attr: { today: null, week: null, month: null },
    attrAt: {},
    refreshAllJob: null,
    drawerId: null,
    drawerToken: 0,
    policyDirty: false,
    pendingDeepLinkId: null
  };

  const COMPACT_WIN_LABELS = {
    gemini5h: 'Gemini 5H',
    gemini7d: 'Gemini 本周',
    thirdParty5h: 'Claude / GPT 5H',
    thirdParty7d: 'Claude / GPT 本周'
  };

  const VIEW_ICONS = {
    cards: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/></svg>',
    list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
    details: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 10v6M12 7.5v.01"/></svg>'
  };

  function busyProcessCount() {
    const r = state.data.routing;
    if (r?.busy && typeof r.busy.processCount === 'number') return r.busy.processCount;
    return state.data.overview?.runningProcesses?.length || 0;
  }

  function forecastFor(accountId) {
    const list = accPage.forecast?.accounts || [];
    const hit = list.find(a => a.accountId === accountId);
    if (hit) return hit.windows || [];
    const r = state.data.routing;
    if (r?.forecast && r.forecast.accountId === accountId) return r.forecast.windows || [];
    return [];
  }

  function fcByKey(list, key) {
    return (list || []).find(w => w.key === key) || null;
  }

  function attributionFor(period, accountId) {
    const bundle = accPage.attr[period];
    if (!bundle || !Array.isArray(bundle.accounts)) return null;
    return bundle.accounts.find(a => a.accountId === accountId) || null;
  }

  function windowFrac(account, key) {
    const w = quotaWindows(account).find(x => x.key === key);
    if (!w || w.frac == null) return -1;
    return w.blocked ? 0 : w.frac;
  }

  function loadForecast() {
    return api('/api/insights/forecast')
      .then(res => { accPage.forecast = res; })
      .catch(() => { accPage.forecast = null; })
      .finally(() => {
        if (state.page === 'accounts') renderList();
        if (accPage.drawerId && drawer.isOpen()) renderDrawerQuota();
      });
  }

  function loadAttribution(period, { force = false } = {}) {
    if (!force && accPage.attr[period] && accPage.attrAt[period] && Date.now() - accPage.attrAt[period] < 30000) {
      return Promise.resolve(accPage.attr[period]);
    }
    return api('/api/insights/attribution?period=' + encodeURIComponent(period))
      .then(res => {
        accPage.attr[period] = res;
        accPage.attrAt[period] = Date.now();
        return res;
      })
      .catch(() => {
        if (!accPage.attr[period]) accPage.attr[period] = null;
        return accPage.attr[period];
      });
  }

  async function loadPageInsights(force = false) {
    await Promise.all([
      loadForecast(),
      loadAttribution('today', { force }).then(() => {
        if (state.page === 'accounts') renderList();
      })
    ]);
  }

  async function loadDrawerAttribution(force = false) {
    await Promise.all([
      loadAttribution('today', { force }),
      loadAttribution('week', { force }),
      loadAttribution('month', { force })
    ]);
    if (accPage.drawerId && drawer.isOpen()) renderDrawerUsage();
  }

  async function refreshPage() {
    await Promise.all([
      load('overview', { force: true }),
      load('routing', { force: true }),
      load('alerts', { force: true }),
      loadPageInsights(true)
    ]);
  }

  function matchesStatus(a, status) {
    const isDisabled = Boolean(a.disabled || a.healthState === 'disabled');
    if (status === 'all') return true;
    if (status === 'disabled') return isDisabled;
    if (isDisabled) return false;
    if (status === 'healthy') return a.healthState === 'healthy';
    if (status === 'low') return a.healthState === 'warning' || a.healthState === 'cooldown';
    if (status === 'exhausted') return a.healthState === 'exhausted';
    return true;
  }

  function countStatuses(list) {
    const counts = { all: list.length, healthy: 0, low: 0, exhausted: 0, disabled: 0, creds: 0 };
    for (const a of list) {
      if (a.hasCredential || a.isActive) counts.creds++;
      if (a.disabled || a.healthState === 'disabled') counts.disabled++;
      else if (a.healthState === 'healthy') counts.healthy++;
      else if (a.healthState === 'warning' || a.healthState === 'cooldown') counts.low++;
      else if (a.healthState === 'exhausted') counts.exhausted++;
    }
    return counts;
  }

  function filterAndSort(list) {
    const q = accPage.query.trim().toLowerCase();
    const out = (list || []).filter(a => {
      if (!matchesStatus(a, accPage.status)) return false;
      if (!q) return true;
      const hay = [
        a.email,
        a.maskedEmail,
        a.note,
        a.tier,
        ...(Array.isArray(a.tags) ? a.tags : [])
      ].filter(Boolean).join(' ').toLowerCase();
      return hay.includes(q);
    });
    const sorters = {
      recommended: (a, b) =>
        Number(Boolean(b.isActive)) - Number(Boolean(a.isActive)) ||
        Number(Boolean(a.disabled)) - Number(Boolean(b.disabled)) ||
        (Number(b.effectiveScore) || 0) - (Number(a.effectiveScore) || 0) ||
        (Number(b.priority) || 50) - (Number(a.priority) || 50),
      gemini5h: (a, b) =>
        windowFrac(b, 'gemini5h') - windowFrac(a, 'gemini5h') ||
        (Number(b.effectiveScore) || 0) - (Number(a.effectiveScore) || 0),
      thirdParty5h: (a, b) =>
        windowFrac(b, 'thirdParty5h') - windowFrac(a, 'thirdParty5h') ||
        (Number(b.effectiveScore) || 0) - (Number(a.effectiveScore) || 0),
      today: (a, b) => {
        const ta = attributionFor('today', a.accountId)?.totalTokens || 0;
        const tb = attributionFor('today', b.accountId)?.totalTokens || 0;
        return tb - ta || (Number(b.effectiveScore) || 0) - (Number(a.effectiveScore) || 0);
      },
      priority: (a, b) =>
        (Number(b.priority) || 50) - (Number(a.priority) || 50) ||
        (Number(b.weight) || 10) - (Number(a.weight) || 10) ||
        (Number(b.effectiveScore) || 0) - (Number(a.effectiveScore) || 0)
    };
    return out.sort(sorters[accPage.sort] || sorters.recommended);
  }

  function buildSubtitle() {
    const ov = state.data.overview;
    if (!ov) return '正在读取账号池状态…';
    const list = ov.accounts || [];
    if (!list.length) return '账号池暂未保存凭证。添加新账号、导入凭据，或先备份当前 agy 登录。';
    const credCount = list.filter(a => a.hasCredential || a.isActive).length;
    const active = activeAccount();
    const pending = state.data.routing?.pendingSwitch;
    const parts = [credCount + ' 个有效凭证'];
    parts.push(active ? '当前激活 ' + displayEmail(active) : '当前未检测到登录账号');
    if (pending) {
      parts.push('已预约切至 ' + displayEmail(pending));
    } else if (ov.activeAccountId && ov.currentAccountSaved === false) {
      parts.push('当前账号尚未备份，建议先备份');
    }
    return parts.join(' · ');
  }

  function renderSubtitle() {
    const el = accPage.root && $('[data-subtitle]', accPage.root);
    if (el) el.textContent = buildSubtitle();
    const saveBtn = byId('save-current');
    if (saveBtn && state.data.overview) {
      const unsaved = Boolean(state.data.overview.activeAccountId && state.data.overview.currentAccountSaved === false);
      saveBtn.className = unsaved ? 'cx-btn accent' : 'cx-btn';
    }
    const maskBtn = byId('acc-mask');
    if (maskBtn) {
      maskBtn.textContent = state.hideEmail ? '显示邮箱' : '隐藏邮箱';
      maskBtn.setAttribute('aria-pressed', String(state.hideEmail));
    }
  }

  function renderBanner() {
    const host = byId('acc-banner');
    if (!host) return;
    const routing = state.data.routing;
    const pending = routing?.pendingSwitch;
    const busyN = busyProcessCount();
    if (pending) {
      host.hidden = false;
      host.innerHTML =
        '<div class="ac-banner pending">' +
          '<div class="ac-banner-body"><span class="ac-banner-dot" aria-hidden="true"></span><span>已预约切换到 <strong>' + esc(displayEmail(pending)) + '</strong>。' +
            (busyN > 0 ? '还有 ' + busyN + ' 个 agy 进程运行中，退出后将自动生效。' : '当前无阻塞进程，即将完成切换…') +
            (pending.reason ? ' <span class="muted">（' + esc(pending.reason) + '）</span>' : '') +
            '</span></div>' +
          '<div class="ac-banner-actions">' +
            '<button class="cx-btn sm" type="button" data-acc-cancel-pending>取消预约</button>' +
            '<button class="cx-btn sm ghost" type="button" data-route="routing">查看占用进程</button>' +
          '</div>' +
        '</div>';
      return;
    }
    if (busyN > 0) {
      host.hidden = false;
      host.innerHTML =
        '<div class="ac-banner busy">' +
          '<div class="ac-banner-body"><span class="ac-banner-dot" aria-hidden="true"></span><span>当前有 ' + busyN + ' 个 agy 进程正在运行，点击切换会自动预约并在进程退出后生效。</span></div>' +
          '<div class="ac-banner-actions"><button class="cx-btn sm ghost" type="button" data-route="routing">查看占用进程</button></div>' +
        '</div>';
      return;
    }
    host.hidden = true;
    host.innerHTML = '';
  }

  function renderVaultAndFilters() {
    const accs = availableAccounts();
    const counts = countStatuses(accs);
    const vaultHost = byId('acc-vault');
    if (vaultHost) {
      const pill = (status, dotCls, label, count) =>
        '<button type="button" class="ac-vault-pill' + (accPage.status === status ? ' active' : '') + '" data-acc-status="' + status + '">' +
          '<i class="cx-dot ' + dotCls + '"></i>' + esc(label) + ' <b>' + count + '</b>' +
        '</button>';
      vaultHost.innerHTML =
        '<div class="ac-vault-head">' +
          '<div class="ac-vault-title-wrap">' +
            '<span class="cx-eyebrow bar">VAULT PULSE · 凭证健康谱</span>' +
            '<span class="ac-vault-total">' + counts.creds + ' / ' + counts.all + ' 可调度凭证</span>' +
          '</div>' +
          '<div class="ac-vault-pills">' +
            pill('healthy', 'ok', '健康', counts.healthy) +
            pill('low', 'warn', '低余量', counts.low) +
            pill('exhausted', 'bad', '耗尽', counts.exhausted) +
            pill('disabled', '', '已停用', counts.disabled) +
          '</div>' +
        '</div>' +
        vaultPulseHtml(accs);
    }

    const filterHost = byId('acc-filter-group');
    if (filterHost) {
      const items = [
        { id: 'all', label: '全部', count: counts.all },
        { id: 'healthy', label: '可用', count: counts.healthy },
        { id: 'low', label: '低余量', count: counts.low },
        { id: 'exhausted', label: '耗尽', count: counts.exhausted },
        { id: 'disabled', label: '停用', count: counts.disabled }
      ];
      filterHost.innerHTML = items.map(it =>
        '<button type="button" class="ac-filter-pill' + (accPage.status === it.id ? ' active' : '') + '" data-acc-status="' + it.id + '">' +
          esc(it.label) + '<span class="cx-count">' + it.count + '</span>' +
        '</button>'
      ).join('');
    }
  }

  function pruneSelection() {
    const ids = new Set(availableAccounts().map(a => a.accountId));
    for (const id of [...accPage.selected]) {
      if (!ids.has(id)) accPage.selected.delete(id);
    }
  }

  function syncFloatbar() {
    if (state.page !== 'accounts' || accPage.selected.size === 0) {
      floatbar.hide('accounts-batch');
      return;
    }
    const n = accPage.selected.size;
    floatbar.show('accounts-batch', {
      label: '已选 ' + n + ' 个账号',
      actions:
        '<button class="cx-btn sm" type="button" data-batch="refresh">批量刷新</button>' +
        '<button class="cx-btn sm" type="button" data-batch="verify">验活</button>' +
        '<button class="cx-btn sm" type="button" data-batch="enable">启用</button>' +
        '<button class="cx-btn sm" type="button" data-batch="disable">停用</button>' +
        '<button class="cx-btn sm" type="button" data-batch="cooldown">冷却 2h</button>' +
        '<button class="cx-btn sm" type="button" data-batch="clear_cooldown">清冷却</button>' +
        '<button class="cx-btn sm danger" type="button" data-batch="remove">移除</button>' +
        '<button class="cx-btn sm ghost" type="button" data-batch-clear>取消选择</button>',
      bind(bar) {
        bar.onclick = e => {
          if (e.target.closest('[data-batch-clear]')) {
            accPage.selected.clear();
            renderList();
            syncFloatbar();
            return;
          }
          const btn = e.target.closest('[data-batch]');
          if (btn) void runBatchAction(btn.dataset.batch, btn);
        };
      }
    });
  }

  async function runBatchAction(action, btn) {
    const accountIds = [...accPage.selected];
    if (!accountIds.length) return;
    if (action === 'disable' || action === 'remove') {
      const isRemove = action === 'remove';
      const ok = await confirmAction({
        title: isRemove ? '批量移除已保存账号' : '批量停用账号',
        message: isRemove
          ? '确认从本机备份库中移除已选的 ' + accountIds.length + ' 个账号？不影响远端 Google 账号，当前活跃账号会被跳过。'
          : '确认停用已选的 ' + accountIds.length + ' 个账号？停用后它们不会参与自动或推荐调度。',
        confirmText: isRemove ? '确认移除' : '确认停用',
        danger: isRemove
      });
      if (!ok) return;
    }
    const payload = { action, accountIds };
    if (action === 'cooldown') {
      payload.cooldownMinutes = 120;
      payload.reason = '批量冷却 2 小时';
    }
    await withBusy(btn, async () => {
      try {
        const res = await post('/api/accounts/batch', payload);
        if (res.overview) setData('overview', res.overview);
        if (action === 'remove') accPage.selected.clear();
        void load('routing', { force: true });
        void load('alerts', { force: true });
        void loadForecast();
        syncFloatbar();
        const failed = res.failed || 0;
        const firstErr = (res.results || []).find(r => !r.ok)?.error;
        toast(
          '批量操作完成：成功 ' + res.succeeded + ' / ' + res.total + (failed ? '，失败 ' + failed + (firstErr ? '（' + firstErr + '）' : '') : '') + '。',
          failed ? 'warn' : 'success'
        );
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  async function toggleAccountEnabled(accountId, enabled, inputEl) {
    if (inputEl) inputEl.disabled = true;
    try {
      const ov = await post('/api/accounts/policy', { accountId, disabled: !enabled });
      setData('overview', ov);
      void load('routing', { force: true });
      toast(enabled ? '账号已启用。' : '账号已停用。', 'success');
    } catch (err) {
      if (inputEl) inputEl.checked = !enabled;
      toast(err.message, 'error');
    } finally {
      if (inputEl && inputEl.isConnected) inputEl.disabled = false;
    }
  }

  function renderCardHtml(a, ctx) {
    const wins = quotaWindows(a);
    const fc = forecastFor(a.accountId);
    const attrToday = attributionFor('today', a.accountId);
    const checked = accPage.selected.has(a.accountId);
    const isPending = ctx.pendingId && ctx.pendingId === a.accountId;
    const isRec = !isPending && ctx.recId && ctx.recId === a.accountId;
    const cardCls = [
      'ac-card',
      a.isActive ? 'is-active' : '',
      isPending ? 'is-pending' : '',
      checked ? 'is-selected' : '',
      a.disabled ? 'is-disabled' : ''
    ].filter(Boolean).join(' ');

    const badges = [];
    if (a.isActive) badges.push('<span class="cx-badge ok dot sm">当前激活</span>');
    else if (isPending) badges.push('<span class="cx-badge warn dot sm">已预约</span>');
    else if (isRec) badges.push('<span class="cx-badge accent sm">建议切入</span>');
    if (!a.isActive || a.healthState !== 'healthy') {
      badges.push(healthBadge(a.healthState).replace('cx-badge', 'cx-badge sm'));
    }
    badges.push('<span class="ac-prio" title="调度优先级 / 权重">P' + esc(a.priority ?? 50) + '</span>');
    if (!a.hasCredential) badges.push('<span class="cx-badge warn sm">未备份</span>');
    if (a.tier && a.tier !== '套餐未知') badges.push('<span class="cx-badge outline sm">' + esc(a.tier) + '</span>');

    const updatedMs = a.quota?.updatedAtMs;
    const updatedHtml = updatedMs
      ? '刷新于 <span class="ac-meta-val" data-countdown="' + esc(new Date(updatedMs).toISOString()) + '" data-countdown-mode="rel">' + esc(fmt.rel(updatedMs)) + '</span>'
      : '尚未刷新';
    const scoreVal = a.effectiveScore != null ? String(Math.round(a.effectiveScore)) : '—';
    const todayTok = attrToday && attrToday.totalTokens > 0 ? fmt.token(attrToday.totalTokens) : '0';
    const todayCost = attrToday && attrToday.costUSD > 0 ? fmt.usd(attrToday.costUSD) : '$0';

    const footTags = [];
    if (a.inCooldown && a.cooldownUntilMs) {
      footTags.push('<span class="cx-badge info sm">冷却剩 <span data-countdown="' + esc(new Date(a.cooldownUntilMs).toISOString()) + '">' + esc(fmt.until(a.cooldownUntilMs)) + '</span></span>');
    }
    for (const tag of (a.tags || []).slice(0, 3)) {
      footTags.push('<span class="cx-tag">' + esc(tag) + '</span>');
    }
    if ((a.tags || []).length > 3) footTags.push('<span class="faint mono" style="font-size:11px">+' + (a.tags.length - 3) + '</span>');
    if (a.note) footTags.push('<span class="ac-card-note ellipsis" title="' + esc(a.note) + '">' + esc(a.note) + '</span>');

    let primaryBtn = '';
    if (a.isActive) {
      primaryBtn =
        (a.hasCredential ? '' : '<button class="cx-btn sm accent" type="button" data-action="save-current">备份</button>') +
        '<button class="cx-btn sm ac-active-pill" type="button" disabled>当前使用中</button>';
    } else {
      const swLabel = isPending ? '已预约' : (ctx.busyN > 0 ? '预约切换' : '切换账号');
      const swCls = isRec ? 'cx-btn sm primary' : 'cx-btn sm';
      const swDisabled = !a.hasCredential || a.disabled;
      const swTitle = !a.hasCredential ? '缺少本地凭据' : (a.disabled ? '账号已停用' : '');
      primaryBtn =
        '<button class="' + swCls + '" type="button" data-action="switch" data-id="' + esc(a.accountId) + '"' +
          (swDisabled ? ' disabled title="' + esc(swTitle) + '"' : '') + '>' + esc(swLabel) + '</button>';
    }

    return (
      '<article class="' + cardCls + '" data-account-card="' + esc(a.accountId) + '">' +
        '<header class="ac-card-head">' +
          '<label class="cx-check ac-card-check" data-stop aria-label="选择 ' + esc(displayEmail(a)) + '">' +
            '<input type="checkbox" data-acc-select="' + esc(a.accountId) + '"' + (checked ? ' checked' : '') + '>' +
          '</label>' +
          '<div class="ac-card-ident">' +
            '<div class="ac-card-badges">' + badges.join('') + '</div>' +
            '<button type="button" class="ac-card-email" data-open-account="' + esc(a.accountId) + '" title="' + esc(displayEmail(a)) + '">' +
              esc(displayEmail(a)) +
            '</button>' +
          '</div>' +
          '<div class="ac-card-quick">' +
            '<button type="button" class="ac-icon-outline" data-action="refresh" data-id="' + esc(a.accountId) + '" title="刷新额度" aria-label="刷新额度"' + (a.hasCredential || a.isActive ? '' : ' disabled') + '>' + icon('refresh') + '</button>' +
            '<button type="button" class="ac-icon-outline" data-open-account="' + esc(a.accountId) + '" title="账号详情" aria-label="账号详情">' + VIEW_ICONS.details + '</button>' +
          '</div>' +
        '</header>' +
        (a.lastVerifyOk === false
          ? '<div class="ac-card-warn">' + icon('alert') + '<span class="ellipsis">上次隔离验活失败' + (a.lastVerifyMessage ? '：' + esc(a.lastVerifyMessage) : '，请进入详情核查') + '</span></div>'
          : '') +
        '<div class="ac-quota-box">' +
          '<div class="ac-quota-grid">' +
            wins.map(w => meterHtml(w, { forecast: fcByKey(fc, w.key), label: COMPACT_WIN_LABELS[w.key] || w.label })).join('') +
          '</div>' +
        '</div>' +
        '<div class="ac-meta-strip">' +
          '<span>评分 <span class="ac-meta-val">' + esc(scoreVal) + '</span></span>' +
          '<span class="ac-meta-sep" aria-hidden="true">·</span>' +
          '<span>今日 <span class="ac-meta-val">' + esc(todayTok) + '</span> tok</span>' +
          '<span class="ac-meta-sep" aria-hidden="true">·</span>' +
          '<span>费用 <span class="ac-meta-val">' + esc(todayCost) + '</span></span>' +
          '<span class="ac-meta-sep" aria-hidden="true">·</span>' +
          '<span>' + updatedHtml + '</span>' +
        '</div>' +
        '<footer class="ac-card-foot">' +
          '<div class="ac-card-tags">' + (footTags.length ? footTags.join('') : '<span class="faint" style="font-size:11.5px">无备注</span>') + '</div>' +
          '<div class="ac-card-actions" data-stop>' +
            '<label class="cx-switch ac-mini-switch" title="' + (a.disabled ? '点击启用参与调度' : '点击停用此账号') + '">' +
              '<input type="checkbox" data-acc-toggle="' + esc(a.accountId) + '"' + (a.disabled ? '' : ' checked') + '><i></i>' +
            '</label>' +
            primaryBtn +
          '</div>' +
        '</footer>' +
      '</article>'
    );
  }

  function renderTableHtml(rows, ctx) {
    return (
      '<div class="cx-card ac-table-card"><div class="cx-table-wrap"><table class="cx-table ac-table"><thead><tr>' +
        '<th style="width:36px"></th>' +
        '<th>账号与状态</th>' +
        '<th>4 窗口配额</th>' +
        '<th class="r">评分</th>' +
        '<th class="r">今日用量 / 费用</th>' +
        '<th class="r">操作</th>' +
      '</tr></thead><tbody>' +
      rows.map(a => {
        const wins = quotaWindows(a);
        const attrToday = attributionFor('today', a.accountId);
        const checked = accPage.selected.has(a.accountId);
        const isPending = ctx.pendingId && ctx.pendingId === a.accountId;
        const isRec = !isPending && ctx.recId && ctx.recId === a.accountId;
        const trCls = [
          'clickable',
          a.isActive ? 'is-active' : '',
          checked ? 'is-selected' : '',
          a.disabled ? 'is-disabled' : ''
        ].filter(Boolean).join(' ');

        const badges = [];
        if (a.isActive) badges.push('<span class="cx-badge ok dot sm">当前激活</span>');
        else if (isPending) badges.push('<span class="cx-badge warn dot sm">已预约</span>');
        else if (isRec) badges.push('<span class="cx-badge accent sm">建议切入</span>');
        badges.push(healthBadge(a.healthState).replace('cx-badge', 'cx-badge sm'));
        badges.push('<span class="ac-prio">P' + esc(a.priority ?? 50) + '</span>');
        if (!a.hasCredential) badges.push('<span class="cx-badge warn sm">未备份</span>');

        let swBtn = '';
        if (a.isActive) {
          swBtn = '<button class="cx-btn sm ac-active-pill" type="button" data-stop disabled>当前使用中</button>';
        } else {
          const swLabel = isPending ? '已预约' : (ctx.busyN > 0 ? '预约切换' : '切换账号');
          const swDisabled = !a.hasCredential || a.disabled;
          swBtn = '<button class="cx-btn sm' + (isRec ? ' primary' : '') + '" type="button" data-stop data-action="switch" data-id="' + esc(a.accountId) + '"' + (swDisabled ? ' disabled' : '') + '>' + esc(swLabel) + '</button>';
        }

        const todayTok = attrToday && attrToday.totalTokens > 0 ? fmt.token(attrToday.totalTokens) + ' tok' : '—';
        const todayCost = attrToday && attrToday.costUSD > 0 ? fmt.usd(attrToday.costUSD) : '';

        return (
          '<tr class="' + trCls + '" data-open-account="' + esc(a.accountId) + '">' +
            '<td data-stop><label class="cx-check" aria-label="选择 ' + esc(displayEmail(a)) + '"><input type="checkbox" data-acc-select="' + esc(a.accountId) + '"' + (checked ? ' checked' : '') + '></label></td>' +
            '<td><div class="ac-table-ident">' + avatarHtml(a, 'sm') + '<div style="min-width:0">' +
              '<div class="ac-table-email ellipsis">' + esc(displayEmail(a)) + '</div>' +
              '<div class="ac-card-badges" style="margin-top:4px">' + badges.join('') + '</div>' +
            '</div></div></td>' +
            '<td><div class="ac-table-meters">' +
              wins.map(w => meterHtml(w, { showReset: false, label: COMPACT_WIN_LABELS[w.key] || w.label })).join('') +
            '</div></td>' +
            '<td class="r mono num" style="font-weight:650">' + esc(a.effectiveScore != null ? Math.round(a.effectiveScore) : '—') + '</td>' +
            '<td class="r mono num"><div>' + esc(todayTok) + '</div>' + (todayCost ? '<div class="faint" style="font-size:11px">' + esc(todayCost) + '</div>' : '') + '</td>' +
            '<td class="r"><div class="ac-table-actions">' +
              swBtn +
              '<button type="button" class="ac-icon-outline" data-stop data-action="refresh" data-id="' + esc(a.accountId) + '" title="刷新额度"' + (a.hasCredential || a.isActive ? '' : ' disabled') + '>' + icon('refresh') + '</button>' +
              '<button type="button" class="cx-btn sm ghost" data-open-account="' + esc(a.accountId) + '">详情</button>' +
            '</div></td>' +
          '</tr>'
        );
      }).join('') +
      '</tbody></table></div></div>'
    );
  }

  function renderList() {
    const host = byId('acc-list');
    if (!host) return;
    renderVaultAndFilters();
    const ov = state.data.overview;
    if (!ov) {
      host.innerHTML =
        '<div class="ac-grid">' +
          Array(3).fill('<div class="ac-card"><span class="cx-skel h24 w60"></span><span class="cx-skel h60"></span><span class="cx-skel w40"></span></div>').join('') +
        '</div>';
      return;
    }
    pruneSelection();
    const all = availableAccounts();
    const rows = filterAndSort(all);

    const selAll = byId('acc-select-all');
    if (selAll) {
      const checkedCount = rows.filter(a => accPage.selected.has(a.accountId)).length;
      selAll.disabled = rows.length === 0;
      selAll.checked = rows.length > 0 && checkedCount === rows.length;
      selAll.indeterminate = checkedCount > 0 && checkedCount < rows.length;
    }

    if (!all.length) {
      host.innerHTML =
        '<div class="cx-card"><div class="cx-empty"><strong>账号池还是空的</strong>添加 Google 账号、导入已有凭据，或直接备份当前 agy 登录。' +
        '<div class="row wrap" style="justify-content:center;margin-top:14px">' +
          '<button class="cx-btn primary pill" type="button" data-acc-empty-add>添加账号</button>' +
          '<button class="cx-btn" type="button" data-acc-empty-import>导入凭据</button>' +
        '</div></div></div>';
      syncFloatbar();
      return;
    }

    if (!rows.length) {
      host.innerHTML =
        '<div class="cx-card"><div class="cx-empty"><strong>没有匹配的账号</strong>试试调整搜索关键字或状态筛选。' +
        '<div style="margin-top:12px"><button class="cx-btn sm" type="button" data-acc-clear-filter>清除筛选</button></div></div></div>';
      syncFloatbar();
      return;
    }

    const routing = state.data.routing;
    const ctx = {
      busyN: busyProcessCount(),
      pendingId: routing?.pendingSwitch?.accountId || null,
      recId: routing?.decision?.action === 'switch' ? routing.decision.target?.accountId : null
    };

    if (accPage.view === 'list') {
      host.innerHTML = renderTableHtml(rows, ctx);
    } else {
      host.innerHTML = '<div class="ac-grid">' + rows.map(a => renderCardHtml(a, ctx)).join('') + '</div>';
    }
    syncFloatbar();
  }

  /* ---------- 全部刷新（支持中途取消） ---------- */
  async function runRefreshAll() {
    const btn = byId('acc-refresh-all');
    if (accPage.refreshAllJob) {
      accPage.refreshAllJob.cancelled = true;
      return;
    }
    const targets = availableAccounts().filter(a => a.isActive || a.hasCredential);
    if (!targets.length) {
      toast('当前没有可刷新的账号。', 'info');
      return;
    }
    accPage.refreshAllJob = { cancelled: false };
    let done = 0;
    let failed = 0;
    let lastErr = '';
    try {
      for (const row of targets) {
        if (accPage.refreshAllJob.cancelled) break;
        if (btn) btn.innerHTML = icon('x') + '取消 ' + done + '/' + targets.length;
        try {
          const ov = await post('/api/accounts/refresh', { accountId: row.accountId });
          setData('overview', ov);
        } catch (err) {
          failed++;
          lastErr = err.message;
        }
        done++;
      }
      const cancelled = accPage.refreshAllJob.cancelled;
      void load('routing', { force: true });
      void load('alerts', { force: true });
      void loadForecast();
      toast(
        (cancelled ? '已停止刷新 · ' : '全部刷新完成：') +
          '成功 ' + (done - failed) + ' 个' + (failed ? '，失败 ' + failed + ' 个' + (lastErr ? '（' + lastErr + '）' : '') : '') + '。',
        failed ? 'warn' : 'success'
      );
    } finally {
      accPage.refreshAllJob = null;
      if (btn) btn.innerHTML = icon('refresh') + '全部刷新';
    }
  }

  /* ---------- 导入对话框（JSON / Tools / 桌面库） ---------- */
  function openImportDialog(initialTab = 'json') {
    let tab = initialTab;
    const { el, close } = openDialog({
      title: '导入账号凭据',
      body:
        tabsHtml([
          { id: 'json', label: 'JSON 凭据' },
          { id: 'tools', label: 'Tools 导入' },
          { id: 'desktop', label: '桌面账号库' }
        ], tab, 'data-import-tab') +
        '<div id="acc-import-pane"></div>'
    });

    function switchTab(next) {
      tab = next;
      setActiveIn(el, 'data-import-tab', tab);
      if (tab === 'json') renderJsonPane();
      else if (tab === 'tools') void renderToolsPane();
      else void renderDesktopPane();
    }

    function renderJsonPane() {
      const pane = $('#acc-import-pane', el);
      pane.innerHTML =
        '<div class="stack">' +
          '<p class="muted">拖放或粘贴来自其他机器的 <code>antigravity-oauth-token</code> JSON（单个对象或数组）。凭据仅写入本机账号备份库，不改变当前登录。</p>' +
          '<div id="acc-json-drop" class="ac-dropzone" role="button" tabindex="0">拖放 JSON 文件到此处，或点击选择文件<input id="acc-json-file" type="file" accept=".json,application/json" hidden></div>' +
          '<div class="cx-field"><label for="acc-json-paste">或直接粘贴 JSON 内容</label>' +
            '<textarea id="acc-json-paste" class="cx-textarea code" rows="6" placeholder=\'{"id_token_email":"user@example.com","token":{"refresh_token":"..."}}\'></textarea></div>' +
          '<p id="acc-import-err" class="cx-error-text" hidden></p>' +
          '<div class="cx-dialog-actions">' +
            '<button type="button" class="cx-btn ghost" data-close-dlg>取消</button>' +
            '<button id="acc-json-submit" type="button" class="cx-btn primary">验证并导入</button>' +
          '</div>' +
        '</div>';
      const dz = $('#acc-json-drop', pane);
      const fi = $('#acc-json-file', pane);
      const ta = $('#acc-json-paste', pane);
      const errEl = $('#acc-import-err', pane);
      const readFile = async f => { if (f) ta.value = await f.text(); };
      dz.onclick = () => fi.click();
      dz.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fi.click(); } };
      dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); };
      dz.ondragleave = () => dz.classList.remove('over');
      dz.ondrop = e => { e.preventDefault(); dz.classList.remove('over'); void readFile(e.dataTransfer?.files?.[0]); };
      fi.onchange = () => void readFile(fi.files?.[0]);
      $('#acc-json-submit', pane).onclick = e => {
        errEl.hidden = true;
        let parsed;
        try { parsed = JSON.parse(ta.value.trim()); }
        catch { errEl.textContent = 'JSON 格式无效，请检查括号与引号。'; errEl.hidden = false; return; }
        void withBusy(e.currentTarget, async () => {
          try {
            const res = await post('/api/accounts/import-json', Array.isArray(parsed) ? { credentials: parsed } : parsed);
            setData('overview', res);
            void load('routing', { force: true });
            void load('alerts', { force: true });
            close();
            toast('已导入 ' + res.imported + ' 个账号' + (res.skipped ? '，跳过 ' + res.skipped + ' 个' : '') + '。', 'success');
          } catch (err) {
            errEl.textContent = err.message;
            errEl.hidden = false;
          }
        }, '导入中…');
      };
    }

    async function renderToolsPane() {
      const pane = $('#acc-import-pane', el);
      pane.innerHTML = '<div class="cx-empty sm">正在扫描本机 Tools 账号索引…</div>';
      try {
        const res = await api('/api/accounts/tools');
        if (tab !== 'tools' || !pane.isConnected) return;
        const rows = Array.isArray(res?.accounts) ? res.accounts : [];
        if (!rows.length) {
          pane.innerHTML = '<div class="cx-empty sm"><strong>未发现可导入账号</strong>本机没有检测到 Antigravity Tools 或 Cockpit Tools 的凭据记录。</div>';
          return;
        }
        pane.innerHTML =
          '<div class="stack">' +
            '<p class="muted">发现 ' + rows.length + ' 个本机工具账号，勾选后导入到 agy 账号池。</p>' +
            '<div class="ac-import-list">' +
              rows.map((r, i) =>
                '<label class="ac-import-item">' +
                  '<span class="row grow"><input type="checkbox" data-tool-idx="' + i + '" checked>' +
                    '<span class="ellipsis">' + esc(displayEmail(r)) + '</span></span>' +
                  '<span class="cx-tag">' + esc(r.sourceLabel || 'Tools') + '</span>' +
                '</label>'
              ).join('') +
            '</div>' +
            '<p id="acc-import-err" class="cx-error-text" hidden></p>' +
            '<div class="cx-dialog-actions">' +
              '<button type="button" class="cx-btn ghost" data-close-dlg>取消</button>' +
              '<button id="acc-tools-submit" type="button" class="cx-btn primary">导入所选账号</button>' +
            '</div>' +
          '</div>';
        $('#acc-tools-submit', pane).onclick = e => {
          const errEl = $('#acc-import-err', pane);
          errEl.hidden = true;
          const emails = $$('[data-tool-idx]:checked', pane).map(box => rows[Number(box.dataset.toolIdx)].email);
          if (!emails.length) { errEl.textContent = '请至少选择一个账号。'; errEl.hidden = false; return; }
          void withBusy(e.currentTarget, async () => {
            try {
              const out = await post('/api/accounts/tools', { emails });
              setData('overview', out);
              void load('routing', { force: true });
              void load('alerts', { force: true });
              close();
              toast('已导入 ' + out.imported + ' 个账号' + (out.skipped ? '，跳过 ' + out.skipped + ' 个' : '') + '。', 'success');
            } catch (err) {
              errEl.textContent = err.message;
              errEl.hidden = false;
            }
          }, '导入中…');
        };
      } catch (err) {
        if (tab === 'tools' && pane.isConnected) {
          pane.innerHTML = '<div class="cx-note bad">' + esc(err.message) + '</div>';
        }
      }
    }

    async function renderDesktopPane() {
      const pane = $('#acc-import-pane', el);
      pane.innerHTML = '<div class="cx-empty sm">正在读取桌面账号库…</div>';
      try {
        const res = await post('/api/native/accounts-overview', {});
        if (tab !== 'desktop' || !pane.isConnected) return;
        const existing = new Set(availableAccounts().filter(a => a.hasCredential).map(a => String(a.email || '').toLowerCase()));
        const rows = (Array.isArray(res?.accounts) ? res.accounts : []).filter(r => r.hasRefreshToken && r.source !== 'agy_cli');
        if (!rows.length) {
          pane.innerHTML = '<div class="cx-empty sm"><strong>没有可导入的桌面账号</strong>桌面账号库中暂未找到带刷新凭据的账号。</div>';
          return;
        }
        pane.innerHTML =
          '<div class="stack">' +
            '<p class="muted">从桌面端 Context Viewer 账号库中复制 OAuth 凭据到 agy 账号池。</p>' +
            '<div class="ac-import-list">' +
              rows.map((r, i) => {
                const already = existing.has(String(r.email || '').toLowerCase());
                return '<label class="ac-import-item">' +
                  '<span class="row grow"><input type="checkbox" data-desk-idx="' + i + '"' + (already ? '' : ' checked') + '>' +
                    '<span class="ellipsis">' + esc(displayEmail(r)) + '</span></span>' +
                  (already ? '<span class="cx-badge sm">已在池中</span>' : '<span class="cx-badge ok sm">新凭据</span>') +
                '</label>';
              }).join('') +
            '</div>' +
            '<p id="acc-import-err" class="cx-error-text" hidden></p>' +
            '<div class="cx-dialog-actions">' +
              '<button type="button" class="cx-btn ghost" data-close-dlg>取消</button>' +
              '<button id="acc-desk-submit" type="button" class="cx-btn primary">导入到账号池</button>' +
            '</div>' +
          '</div>';
        $('#acc-desk-submit', pane).onclick = e => {
          const errEl = $('#acc-import-err', pane);
          errEl.hidden = true;
          const emails = $$('[data-desk-idx]:checked', pane).map(box => rows[Number(box.dataset.deskIdx)].email);
          if (!emails.length) { errEl.textContent = '请至少选择一个要导入的账号。'; errEl.hidden = false; return; }
          void withBusy(e.currentTarget, async () => {
            try {
              const out = await post('/api/native/import-desktop', { emails });
              setData('overview', out);
              void load('routing', { force: true });
              void load('alerts', { force: true });
              close();
              toast('已从桌面账号库导入 ' + out.imported + ' 个账号。', 'success');
            } catch (err) {
              errEl.textContent = err.message;
              errEl.hidden = false;
            }
          }, '导入中…');
        };
      } catch (err) {
        if (tab === 'desktop' && pane.isConnected) {
          pane.innerHTML = '<div class="cx-note bad">' + esc(err.message) + '</div>';
        }
      }
    }

    el.addEventListener('click', e => {
      const tb = e.target.closest('[data-import-tab]');
      if (tb) { switchTab(tb.dataset.importTab); return; }
      if (e.target.closest('[data-close-dlg]')) close();
    });
    switchTab(tab);
  }

  /* ---------- 添加账号 OAuth 对话框 ---------- */
  function openAddAccountDialog() {
    let jobId = null;
    let stopped = false;
    let pollTimer = null;

    const { el, close } = openDialog({
      title: '添加 agy 账号',
      body:
        '<div class="stack">' +
          '<p class="muted">通过独立隔离环境启动 Google OAuth 登录，不会影响或覆盖你当前正在使用的 agy 账号。</p>' +
          '<div id="acc-login-stage"></div>' +
          '<p id="acc-login-status" class="faint" role="status"></p>' +
          '<div id="acc-login-foot" class="cx-dialog-actions">' +
            '<button type="button" class="cx-btn ghost" data-close-dlg>取消</button>' +
            '<button id="acc-login-start" type="button" class="cx-btn primary">开始 Google 登录</button>' +
          '</div>' +
        '</div>',
      onClose() {
        stopped = true;
        clearTimeout(pollTimer);
        if (jobId) {
          const id = jobId;
          jobId = null;
          void post('/api/accounts/login/cancel', { id }).catch(() => {});
        }
      }
    });

    const setStatus = (msg, isError = false) => {
      const st = $('#acc-login-status', el);
      if (!st) return;
      st.textContent = msg || '';
      st.className = isError ? 'cx-error-text' : 'faint';
    };

    async function poll() {
      if (stopped || !jobId) return;
      try {
        const job = await api('/api/accounts/login?id=' + encodeURIComponent(jobId));
        if (stopped) return;
        if (job.phase === 'complete') {
          jobId = null;
          close();
          await load('overview', { force: true });
          void load('routing', { force: true });
          void load('alerts', { force: true });
          toast('新账号授权成功并已加入账号池。', 'success');
          return;
        }
        if (job.phase === 'failed' || job.phase === 'cancelled') {
          jobId = null;
          setStatus(job.message || '授权未完成，请重试。', true);
          const startBtn = $('#acc-login-start', el);
          if (startBtn) startBtn.disabled = false;
          return;
        }
        if (job.phase === 'awaiting-code' && !$('#acc-login-code', el)) {
          let parsedUrl;
          try { parsedUrl = new URL(job.url); } catch { throw new Error('登录链接格式无效。'); }
          if (parsedUrl.origin !== 'https://accounts.google.com') throw new Error('登录链接域名不受信任。');
          const stage = $('#acc-login-stage', el);
          const foot = $('#acc-login-foot', el);
          stage.innerHTML =
            '<div class="stack">' +
              '<div class="row wrap">' +
                '<a id="acc-google-link" class="cx-btn primary" target="_blank" rel="noopener noreferrer">打开 Google 授权页 ↗</a>' +
                '<button id="acc-copy-url" class="cx-btn" type="button">' + icon('copy') + '复制链接</button>' +
              '</div>' +
              '<div class="ac-oauth-url mono">' + esc(parsedUrl.href) + '</div>' +
              '<div class="cx-field"><label for="acc-login-code">粘贴授权码或回调内容</label>' +
                '<input id="acc-login-code" class="cx-input mono" type="text" autocomplete="off" spellcheck="false" placeholder="完成 Google 授权后将页面返回的授权码粘贴到此处"></div>' +
            '</div>';
          $('#acc-google-link', stage).href = parsedUrl.href;
          $('#acc-copy-url', stage).onclick = () => copyText(parsedUrl.href, '已复制 Google 授权链接。');
          foot.innerHTML =
            '<button type="button" class="cx-btn ghost" data-close-dlg>取消</button>' +
            '<button id="acc-login-finish" type="button" class="cx-btn primary">完成授权</button>';
          setStatus('请在浏览器完成 Google 授权，再将授权码粘贴到上方输入框。');
          const codeInput = $('#acc-login-code', stage);
          const finishBtn = $('#acc-login-finish', foot);
          const submitCode = () => {
            const code = codeInput.value.trim();
            if (!code) { setStatus('请先粘贴授权码。', true); codeInput.focus(); return; }
            void withBusy(finishBtn, async () => {
              try {
                await post('/api/accounts/login/finish', { id: jobId, code });
                codeInput.value = '';
                setStatus('正在核验并保存凭据…');
              } catch (err) {
                setStatus(err.message, true);
              }
            }, '验证中…');
          };
          finishBtn.onclick = submitCode;
          codeInput.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); submitCode(); } };
        }
        pollTimer = setTimeout(poll, 750);
      } catch (err) {
        if (!stopped) setStatus(err.message, true);
      }
    }

    el.addEventListener('click', e => {
      if (e.target.closest('[data-close-dlg]')) close();
    });

    $('#acc-login-start', el).onclick = async e => {
      const btn = e.currentTarget;
      btn.disabled = true;
      setStatus('正在启动独立 agy 登录流程…');
      try {
        const res = await post('/api/accounts/login/start', {});
        jobId = res.id;
        if (stopped) {
          await post('/api/accounts/login/cancel', { id: jobId }).catch(() => {});
          return;
        }
        await poll();
      } catch (err) {
        if (!stopped) {
          setStatus(err.message, true);
          btn.disabled = false;
        }
      }
    };
  }

  /* ---------- 账号详情抽屉 ---------- */
  function drawerAccount() {
    return accPage.drawerId ? findAccount(accPage.drawerId) : null;
  }

  function renderDrawerMetrics() {
    const host = byId('acc-dr-metrics');
    const a = drawerAccount();
    if (!host || !a) return;
    const all = availableAccounts();
    const ranked = [...all].sort((x, y) => (Number(y.effectiveScore) || 0) - (Number(x.effectiveScore) || 0));
    const rankIdx = ranked.findIndex(x => x.accountId === a.accountId);
    const healthTone = a.disabled ? '' : a.healthState === 'healthy' ? 'tone-ok' : (a.healthState === 'warning' || a.healthState === 'cooldown') ? 'tone-warn' : a.healthState === 'exhausted' ? 'tone-bad' : '';
    const healthSub = a.disabled
      ? '不参与自动调度'
      : a.inCooldown && a.cooldownUntilMs
        ? '冷却至 ' + fmt.shortDate(a.cooldownUntilMs)
        : a.hasCredential ? '可正常参与调度' : '未保存本地凭据';
    const verifySub = a.lastVerifyOk === true
      ? '验活通过 · ' + fmt.rel(a.lastVerifiedAtMs)
      : a.lastVerifyOk === false
        ? '上次验活失败'
        : '尚未验活';
    host.innerHTML =
      '<div class="cx-stat ' + healthTone + '">' +
        '<span class="cx-stat-label">健康状态</span>' +
        '<span class="cx-stat-value sm" style="margin-top:2px">' + healthBadge(a.healthState) + '</span>' +
        '<span class="cx-stat-sub">' + esc(healthSub) + '</span>' +
      '</div>' +
      '<div class="cx-stat tone-primary">' +
        '<span class="cx-stat-label">综合评分</span>' +
        '<span class="cx-stat-value num">' + esc(a.effectiveScore != null ? Math.round(a.effectiveScore) : '—') + '</span>' +
        '<span class="cx-stat-sub">' + (rankIdx >= 0 ? '账号池第 ' + (rankIdx + 1) + ' / ' + all.length : '—') + '</span>' +
      '</div>' +
      '<div class="cx-stat">' +
        '<span class="cx-stat-label">优先级 / 权重</span>' +
        '<span class="cx-stat-value num">P' + esc(a.priority ?? 50) + '<small>/ ' + esc(a.weight ?? 10) + '</small></span>' +
        '<span class="cx-stat-sub">调度排序参数</span>' +
      '</div>' +
      '<div class="cx-stat">' +
        '<span class="cx-stat-label">最近使用</span>' +
        '<span class="cx-stat-value sm">' + esc(a.lastUsedAtMs ? fmt.rel(a.lastUsedAtMs) : '暂无记录') + '</span>' +
        '<span class="cx-stat-sub">' + esc(verifySub) + '</span>' +
      '</div>';
  }

  function renderDrawerQuota() {
    const host = byId('acc-dr-quota');
    const meta = byId('acc-dr-quota-meta');
    const a = drawerAccount();
    if (!host || !a) return;
    const wins = quotaWindows(a);
    const fc = forecastFor(a.accountId);
    if (meta) {
      meta.innerHTML = a.quota?.updatedAtMs
        ? '更新于 ' + esc(fmt.date(a.quota.updatedAtMs)) + '（<span data-countdown="' + esc(new Date(a.quota.updatedAtMs).toISOString()) + '" data-countdown-mode="rel">' + esc(fmt.rel(a.quota.updatedAtMs)) + '</span>）'
        : '尚未读取额度';
    }
    const notes = [];
    for (const w of wins) {
      const f = fcByKey(fc, w.key);
      if (!f || f.confidence === 'none' || f.burnPctPerHour == null) continue;
      const rateText = '约 ' + f.burnPctPerHour + '% / 小时';
      if (f.exhaustBeforeReset && f.etaExhaustAt) {
        notes.push('<div class="ac-forecast-line bad">' +
          esc(w.label + ' 按当前速度（' + rateText + '），预计 ' + fmt.shortDate(f.etaExhaustAt) + ' 耗尽，早于 ' + fmt.shortDate(f.resetAt) + ' 的重置时间。') +
          '</div>');
      } else if (f.etaExhaustAt) {
        notes.push('<div class="ac-forecast-line">' +
          esc(w.label + ' 当前消耗 ' + rateText + '，预计可撑到 ' + fmt.shortDate(f.resetAt) + ' 重置（基于 ' + f.sampleCount + ' 次采样）。') +
          '</div>');
      }
    }
    const forecastHtml = notes.length
      ? '<div class="ac-forecast-list">' + notes.join('') + '</div>'
      : '<div class="ac-forecast-list"><div class="ac-forecast-line">持续刷新额度后，系统会基于周期内多次采样估算消耗速度与耗尽时刻。</div></div>';

    host.innerHTML =
      '<div class="ac-drawer-meters">' +
        wins.map(w => meterHtml(w, { size: 'lg', forecast: fcByKey(fc, w.key) })).join('') +
      '</div>' + forecastHtml;
  }

  function renderDrawerDiff() {
    const host = byId('acc-dr-diff');
    const meta = byId('acc-dr-diff-meta');
    const a = drawerAccount();
    if (!host || !a) return;
    if (!a.previousQuota?.groups?.length) {
      if (meta) meta.textContent = '';
      host.innerHTML = '<div class="cx-empty sm">还没有上一次额度快照，刷新一次后会在这里显示窗口变动。</div>';
      return;
    }
    if (meta) {
      meta.textContent = (a.previousQuota.updatedAtMs ? fmt.rel(a.previousQuota.updatedAtMs) : '上次') +
        ' → ' + (a.quota?.updatedAtMs ? fmt.rel(a.quota.updatedAtMs) : '当前');
    }
    const prevWins = quotaWindows({ quota: a.previousQuota });
    const curWins = quotaWindows(a);
    host.innerHTML =
      '<div class="cx-table-wrap"><table class="cx-table"><thead><tr>' +
        '<th>窗口</th><th class="r">上次</th><th class="r">当前</th><th class="r">变动</th>' +
      '</tr></thead><tbody>' +
      curWins.map((cur, i) => {
        const prev = prevWins[i];
        const prevText = prev.blocked ? '受周限制' : fmt.pct(prev.frac);
        const curText = cur.blocked ? '受周限制' : fmt.pct(cur.frac);
        let deltaHtml = '<span class="ac-diff-delta flat">—</span>';
        if (prev.frac != null && cur.frac != null) {
          const d = (cur.frac - prev.frac) * 100;
          if (Math.abs(d) < 0.05) deltaHtml = '<span class="ac-diff-delta flat">无变化</span>';
          else if (d > 0) deltaHtml = '<span class="ac-diff-delta up">+' + d.toFixed(1) + '%</span>';
          else deltaHtml = '<span class="ac-diff-delta ' + (d <= -15 ? 'drop' : 'down') + '">' + d.toFixed(1) + '%</span>';
        }
        return '<tr><td>' + esc(cur.label) + '</td><td class="r mono num muted">' + esc(prevText) + '</td><td class="r mono num">' + esc(curText) + '</td><td class="r">' + deltaHtml + '</td></tr>';
      }).join('') +
      '</tbody></table></div>';
  }

  function renderDrawerUsage() {
    const host = byId('acc-dr-usage');
    const meta = byId('acc-dr-usage-meta');
    const a = drawerAccount();
    if (!host || !a) return;
    const today = attributionFor('today', a.accountId);
    const week = attributionFor('week', a.accountId);
    const month = attributionFor('month', a.accountId);
    const bundle = accPage.attr.month || accPage.attr.week || accPage.attr.today;
    if (meta) {
      meta.textContent = bundle?.ledgerSinceMs ? '按台账自 ' + fmt.shortDate(bundle.ledgerSinceMs) + ' 起归属' : '';
    }
    const statCell = (title, row) =>
      '<div class="ac-period-cell">' +
        '<span class="ac-period-label">' + esc(title) + '</span>' +
        '<span class="ac-period-value">' + esc(row ? fmt.token(row.totalTokens) : '—') + '</span>' +
        '<span class="ac-period-sub">' + (row ? esc(fmt.int(row.requests) + ' 次 · ' + fmt.usd(row.costUSD)) : '暂无数据') + '</span>' +
      '</div>';

    host.innerHTML =
      '<div class="ac-usage-periods">' +
        statCell('今日归属', today) +
        statCell('近 7 天', week) +
        statCell('本月归属', month) +
      '</div>' +
      '<div class="ac-usage-chart-wrap">' +
        '<div id="acc-dr-usage-readout" class="cx-readout"></div>' +
        '<div id="acc-dr-usage-bars"></div>' +
      '</div>';

    const dailySrc = (accPage.attr.month?.daily?.length ? accPage.attr.month.daily : accPage.attr.week?.daily) || [];
    const barRows = dailySrc.slice(-30).map(d => ({
      label: String(d.date || '').slice(5),
      fullDate: d.date,
      value: Number(d.byAccount?.[a.accountId]) || 0
    }));
    mountBars(byId('acc-dr-usage-bars'), barRows, {
      height: 136,
      readoutEl: byId('acc-dr-usage-readout'),
      readout: r => '<strong>' + esc(r.fullDate) + '</strong> · ' + esc(fmt.token(r.value)) + ' Token',
      emptyText: '这个账号最近还没有按日归属的 CLI 用量记录。'
    });
  }

  function renderDrawerCooldown() {
    const host = byId('acc-dr-cooldown');
    const a = drawerAccount();
    if (!host || !a) return;
    const statusText = a.inCooldown && a.cooldownUntilMs
      ? '当前冷却中，将在 <strong data-countdown="' + esc(new Date(a.cooldownUntilMs).toISOString()) + '">' + esc(fmt.until(a.cooldownUntilMs)) + '</strong> 后解除（' + esc(fmt.shortDate(a.cooldownUntilMs)) + (a.cooldownReason ? ' · ' + esc(a.cooldownReason) : '') + '）。'
      : '临时暂停此账号参与自动调度，不影响当前登录与本地凭据。';
    host.innerHTML =
      '<div class="cx-field-label">手动冷却</div>' +
      '<p class="cx-field-hint">' + statusText + '</p>' +
      '<div class="ac-cooldown-chips">' +
        '<button class="cx-btn sm" type="button" data-dr-cd="30">冷却 30 分钟</button>' +
        '<button class="cx-btn sm" type="button" data-dr-cd="120">冷却 2 小时</button>' +
        '<button class="cx-btn sm" type="button" data-dr-cd="1440">冷却 24 小时</button>' +
        (a.inCooldown ? '<button class="cx-btn sm accent" type="button" data-dr-cd-clear>立即解除</button>' : '') +
      '</div>';
  }

  function renderDrawerOps() {
    const host = byId('acc-dr-ops');
    const a = drawerAccount();
    if (!host || !a) return;
    let verifyBanner = '';
    if (a.lastVerifiedAtMs) {
      const cls = a.lastVerifyOk ? 'ok' : 'bad';
      verifyBanner = '<div class="ac-verify-box ' + cls + '">' +
        '<strong>' + (a.lastVerifyOk ? '最近验活通过' : '最近验活失败') + '</strong> · ' +
        esc(fmt.rel(a.lastVerifiedAtMs)) + (a.lastVerifyMessage ? '：' + esc(a.lastVerifyMessage) : '') +
      '</div>';
    }
    host.innerHTML =
      verifyBanner +
      '<div class="ac-ops-row">' +
        '<button class="cx-btn sm" type="button" id="acc-dr-verify"' + (a.hasCredential || a.isActive ? '' : ' disabled') + '>' + icon('shield') + '隔离验活</button>' +
        '<button class="cx-btn sm" type="button" id="acc-dr-refresh"' + (a.hasCredential || a.isActive ? '' : ' disabled') + '>' + icon('refresh') + '立即刷新</button>' +
        (a.hasCredential || a.isActive ? '<button class="cx-btn sm" type="button" id="acc-dr-save-desk">复制到桌面库</button>' : '') +
        (a.isActive ? '' : '<button class="cx-btn sm danger ac-remove-btn" type="button" id="acc-dr-remove">移除备份</button>') +
      '</div>';

    const verifyBtn = byId('acc-dr-verify');
    if (verifyBtn) {
      verifyBtn.onclick = () => withBusy(verifyBtn, async () => {
        try {
          const res = await post('/api/accounts/verify', { accountId: a.accountId });
          if (res.overview) setData('overview', res.overview);
          void load('alerts', { force: true });
          toast(res.verified ? '凭据验活通过：' + displayEmail(a) : res.message, res.verified ? 'success' : 'error');
        } catch (err) { toast(err.message, 'error'); }
      }, '验活中…');
    }

    const refreshBtn = byId('acc-dr-refresh');
    if (refreshBtn) {
      refreshBtn.onclick = () => actions.refresh(a.accountId, refreshBtn).then(() => loadForecast());
    }

    const deskBtn = byId('acc-dr-save-desk');
    if (deskBtn) {
      deskBtn.onclick = async () => {
        const ok = await confirmAction({
          title: '复制到桌面账号库',
          message: '将 ' + displayEmail(a) + ' 的登录凭据复制到桌面端账号库？',
          confirmText: '确认复制'
        });
        if (!ok) return;
        await withBusy(deskBtn, async () => {
          try {
            await post('/api/native/save-to-desktop', { accountId: a.accountId });
            toast('已复制到桌面账号库。', 'success');
          } catch (err) { toast(err.message, 'error'); }
        }, '复制中…');
      };
    }

    const rmBtn = byId('acc-dr-remove');
    if (rmBtn) {
      rmBtn.onclick = async () => {
        const ok = await confirmAction({
          title: '移除已保存账号',
          message: '将从本机多账号备份库中移除 ' + displayEmail(a) + '，不会影响远端 Google 账号。',
          confirmText: '移除备份',
          danger: true
        });
        if (!ok) return;
        await withBusy(rmBtn, async () => {
          try {
            const ov = await post('/api/accounts/remove', { accountId: a.accountId });
            accPage.selected.delete(a.accountId);
            setData('overview', ov);
            void load('routing', { force: true });
            void load('alerts', { force: true });
            drawer.close();
            toast('账号备份已移除。', 'success');
          } catch (err) { toast(err.message, 'error'); }
        }, '移除中…');
      };
    }
  }

  function renderDrawerFoot() {
    const a = drawerAccount();
    if (!a) return;
    const busyN = busyProcessCount();
    const isPending = state.data.routing?.pendingSwitch?.accountId === a.accountId;
    let rightBtn = '';
    if (!a.isActive && a.hasCredential) {
      const label = isPending ? '取消预约' : (busyN > 0 ? '预约切换到此账号' : '切换到此账号');
      const cls = isPending ? 'cx-btn' : 'cx-btn primary';
      rightBtn = '<button id="acc-dr-primary" type="button" class="' + cls + '"' +
        (!isPending && a.disabled ? ' disabled title="请先启用此账号"' : '') + '>' + esc(label) + '</button>';
    } else if (a.isActive && !a.hasCredential) {
      rightBtn = '<button id="acc-dr-backup" type="button" class="cx-btn primary">备份当前账号</button>';
    }
    drawer.setFoot('<button id="acc-dr-close" type="button" class="cx-btn ghost">关闭</button>' + rightBtn);
    const closeBtn = byId('acc-dr-close');
    if (closeBtn) closeBtn.onclick = () => drawer.close();
    const primBtn = byId('acc-dr-primary');
    if (primBtn) {
      primBtn.onclick = () => {
        if (isPending) void actions.cancelPending(primBtn);
        else void actions.schedule(a.accountId, { btn: primBtn, reason: '账号详情切换' });
      };
    }
    const bkBtn = byId('acc-dr-backup');
    if (bkBtn) bkBtn.onclick = () => actions.importCurrent(bkBtn);
  }

  function syncDrawerPolicyForm() {
    const a = drawerAccount();
    if (!a || accPage.policyDirty) return;
    const enabledEl = byId('acc-pol-enabled');
    const prioEl = byId('acc-pol-prio');
    const weightEl = byId('acc-pol-weight');
    const tagsEl = byId('acc-pol-tags');
    const noteEl = byId('acc-pol-note');
    if (enabledEl) enabledEl.checked = !a.disabled;
    if (prioEl) prioEl.value = String(a.priority ?? 50);
    if (weightEl) weightEl.value = String(a.weight ?? 10);
    if (tagsEl) tagsEl.value = Array.isArray(a.tags) ? a.tags.join(', ') : '';
    if (noteEl) noteEl.value = a.note || '';
    const stateLabel = byId('acc-pol-enabled-text');
    if (stateLabel) stateLabel.textContent = a.disabled ? '已停用' : '参与调度';
  }

  function refreshDrawerLive() {
    const a = drawerAccount();
    if (!a) {
      if (drawer.isOpen()) drawer.close();
      return;
    }
    const eyebrow = (a.isActive ? '当前激活凭证' : '凭证详情') + (a.tier && a.tier !== '套餐未知' ? ' · ' + a.tier : '');
    drawer.setTitle(displayEmail(a), eyebrow);
    renderDrawerMetrics();
    renderDrawerQuota();
    renderDrawerDiff();
    renderDrawerCooldown();
    renderDrawerOps();
    renderDrawerFoot();
    syncDrawerPolicyForm();
  }

  async function openAccountDrawer(accountId) {
    if (!accountId) return;
    if (!state.data.overview) await load('overview');
    const a = findAccount(accountId);
    if (!a) {
      toast('找不到该账号信息。', 'warn');
      return;
    }
    accPage.drawerId = a.accountId;
    accPage.policyDirty = false;
    const eyebrow = (a.isActive ? '当前激活凭证' : '凭证详情') + (a.tier && a.tier !== '套餐未知' ? ' · ' + a.tier : '');
    const tok = drawer.open({
      eyebrow,
      title: displayEmail(a),
      wide: true,
      body:
        '<div id="acc-dr-metrics" class="cx-stat-strip ac-drawer-strip"></div>' +

        '<section class="ac-drawer-sec">' +
          '<div class="ac-drawer-sec-head"><h3>额度与消耗预测</h3><span id="acc-dr-quota-meta"></span></div>' +
          '<div class="cx-card pad" id="acc-dr-quota"></div>' +
        '</section>' +

        '<section class="ac-drawer-sec">' +
          '<div class="ac-drawer-sec-head"><h3>额度变动对比</h3><span id="acc-dr-diff-meta"></span></div>' +
          '<div class="cx-card" id="acc-dr-diff"></div>' +
        '</section>' +

        '<section class="ac-drawer-sec">' +
          '<div class="ac-drawer-sec-head"><h3>归属用量</h3><span id="acc-dr-usage-meta"></span></div>' +
          '<div class="cx-card" id="acc-dr-usage"><div class="cx-empty sm">正在统计归属用量…</div></div>' +
        '</section>' +

        '<section class="ac-drawer-sec">' +
          '<div class="ac-drawer-sec-head"><h3>调度策略与元数据</h3><span id="acc-pol-hint">调整优先级、权重、标签、备注与冷却</span></div>' +
          '<div class="cx-card pad">' +
            '<form id="acc-policy-form" class="cx-form-grid">' +
              '<div class="cx-field"><label>调度状态</label>' +
                '<label class="cx-switch" style="height:34px"><input id="acc-pol-enabled" type="checkbox"><i></i><span id="acc-pol-enabled-text">参与调度</span></label></div>' +
              '<div class="cx-field"><label for="acc-pol-tags">标签</label>' +
                '<input id="acc-pol-tags" class="cx-input" type="text" placeholder="主力, 备用（逗号分隔）"></div>' +
              '<div class="cx-field"><label for="acc-pol-prio">优先级（1–100）</label>' +
                '<input id="acc-pol-prio" class="cx-input num" type="number" min="1" max="100" step="1"></div>' +
              '<div class="cx-field"><label for="acc-pol-weight">权重（1–100）</label>' +
                '<input id="acc-pol-weight" class="cx-input num" type="number" min="1" max="100" step="1"></div>' +
              '<div class="cx-field full"><label for="acc-pol-note">备注</label>' +
                '<input id="acc-pol-note" class="cx-input" type="text" maxlength="240" placeholder="记录用途、套餐来源或提醒事项"></div>' +
              '<div class="cx-form-actions full">' +
                '<button id="acc-pol-save" type="submit" class="cx-btn primary sm">保存策略</button>' +
                '<span id="acc-pol-status" class="faint" style="font-size:12px"></span>' +
              '</div>' +
            '</form>' +
            '<div id="acc-dr-cooldown" class="ac-cooldown-box"></div>' +
          '</div>' +
        '</section>' +

        '<section class="ac-drawer-sec">' +
          '<div class="ac-drawer-sec-head"><h3>凭据与操作</h3></div>' +
          '<div class="cx-card pad" id="acc-dr-ops"></div>' +
        '</section>',
      onClose() {
        if (drawer.current() === tok) {
          accPage.drawerId = null;
          accPage.policyDirty = false;
          if (state.page === 'accounts' && state.params.id) setParams({ id: '' });
        }
      }
    });
    accPage.drawerToken = tok;
    if (state.page === 'accounts' && state.params.id !== a.accountId) setParams({ id: a.accountId });

    const bodyEl = drawer.body();
    const form = $('#acc-policy-form', bodyEl);
    const markDirty = () => {
      accPage.policyDirty = true;
      const st = byId('acc-pol-status');
      if (st) st.textContent = '有未保存更改';
      const enabledEl = byId('acc-pol-enabled');
      const lbl = byId('acc-pol-enabled-text');
      if (enabledEl && lbl) lbl.textContent = enabledEl.checked ? '参与调度' : '已停用';
    };
    form.addEventListener('input', markDirty);
    form.addEventListener('change', markDirty);
    form.onsubmit = e => {
      e.preventDefault();
      const cur = drawerAccount();
      if (!cur) return;
      const saveBtn = byId('acc-pol-save');
      const tags = (byId('acc-pol-tags')?.value || '').split(/[,，]/).map(s => s.trim()).filter(Boolean);
      const priority = clamp(Math.round(Number(byId('acc-pol-prio')?.value) || 50), 1, 100);
      const weight = clamp(Math.round(Number(byId('acc-pol-weight')?.value) || 10), 1, 100);
      const disabled = !byId('acc-pol-enabled')?.checked;
      const note = (byId('acc-pol-note')?.value || '').trim();
      void withBusy(saveBtn, async () => {
        try {
          const ov = await post('/api/accounts/policy', {
            accountId: cur.accountId,
            disabled,
            priority,
            weight,
            tags,
            note
          });
          accPage.policyDirty = false;
          setData('overview', ov);
          void load('routing', { force: true });
          const st = byId('acc-pol-status');
          if (st) st.textContent = '已保存';
          toast('账号策略已更新。', 'success');
        } catch (err) {
          toast(err.message, 'error');
        }
      }, '保存中…');
    };

    const cdHost = byId('acc-dr-cooldown');
    cdHost.onclick = e => {
      const cur = drawerAccount();
      if (!cur) return;
      const cdBtn = e.target.closest('[data-dr-cd]');
      if (cdBtn) {
        const mins = Number(cdBtn.dataset.drCd);
        void withBusy(cdBtn, async () => {
          try {
            const ov = await post('/api/accounts/policy', {
              accountId: cur.accountId,
              cooldownMinutes: mins,
              cooldownReason: '手动冷却保护'
            });
            setData('overview', ov);
            void load('routing', { force: true });
            toast('已进入冷却保护。', 'success');
          } catch (err) { toast(err.message, 'error'); }
        });
        return;
      }
      const clrBtn = e.target.closest('[data-dr-cd-clear]');
      if (clrBtn) {
        void withBusy(clrBtn, async () => {
          try {
            const ov = await post('/api/accounts/policy', { accountId: cur.accountId, clearCooldown: true });
            setData('overview', ov);
            void load('routing', { force: true });
            toast('已解除冷却。', 'success');
          } catch (err) { toast(err.message, 'error'); }
        });
      }
    };

    refreshDrawerLive();
    void loadForecast();
    void loadDrawerAttribution();
  }

  hooks.openAccount = openAccountDrawer;

  /* ---------- 挂载页面 ---------- */
  function mount(root) {
    accPage.root = root;
    root.innerHTML =
      '<header class="cx-page-head">' +
        '<div>' +
          '<div class="cx-eyebrow bar">CREDENTIALS · 凭证库</div>' +
          '<h1 class="ac-head-title">账号与凭证池</h1>' +
          '<p data-subtitle>正在读取账号池状态…</p>' +
        '</div>' +
        '<div class="cx-page-actions">' +
          '<button id="acc-add" class="cx-btn primary pill" type="button">' + icon('plus') + '添加账号</button>' +
          '<button id="save-current" class="cx-btn" type="button">备份当前</button>' +
          '<button id="acc-import" class="cx-btn" type="button">' + icon('upload') + '导入</button>' +
          '<button id="acc-refresh-all" class="cx-btn ghost" type="button">' + icon('refresh') + '全部刷新</button>' +
        '</div>' +
      '</header>' +

      '<div id="acc-banner" hidden></div>' +

      '<section class="ac-vault-card" id="acc-vault" aria-label="凭证健康谱"></section>' +

      '<div class="ac-toolbar">' +
        '<div class="ac-toolbar-left">' +
          '<label class="cx-check ac-select-all"><input id="acc-select-all" type="checkbox"><span>全选</span></label>' +
          '<div id="acc-filter-group" class="ac-filter-group" role="group" aria-label="状态筛选"></div>' +
          '<div class="cx-search">' + icon('search') +
            '<input id="acc-search" class="cx-input" type="search" placeholder="搜索邮箱、标签或备注…" autocomplete="off"></div>' +
        '</div>' +
        '<div class="ac-toolbar-right">' +
          '<select id="acc-sort" class="cx-select ac-sort" aria-label="排序方式">' +
            '<option value="recommended">综合评分</option>' +
            '<option value="gemini5h">Gemini 5h</option>' +
            '<option value="thirdParty5h">Claude/GPT 5h</option>' +
            '<option value="today">今日用量</option>' +
            '<option value="priority">优先级</option>' +
          '</select>' +
          '<button id="acc-mask" class="cx-btn ghost sm" type="button">' + (state.hideEmail ? '显示邮箱' : '隐藏邮箱') + '</button>' +
          '<div class="cx-seg sm ac-view-seg" role="group" aria-label="视图切换">' +
            '<button type="button" data-acc-view="cards" class="' + (accPage.view === 'cards' ? 'active' : '') + '">' + VIEW_ICONS.cards + '卡片</button>' +
            '<button type="button" data-acc-view="list" class="' + (accPage.view === 'list' ? 'active' : '') + '">' + VIEW_ICONS.list + '列表</button>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div id="acc-list"></div>';

    byId('acc-add').onclick = () => openAddAccountDialog();
    byId('save-current').onclick = e => actions.importCurrent(e.currentTarget);
    byId('acc-import').onclick = () => openImportDialog('json');
    byId('acc-refresh-all').onclick = () => void runRefreshAll();
    byId('acc-mask').onclick = () => applyMask(!state.hideEmail);

    byId('acc-search').oninput = e => {
      accPage.query = e.target.value;
      renderList();
    };
    byId('acc-sort').onchange = e => {
      accPage.sort = e.target.value;
      renderList();
    };
    byId('acc-select-all').onchange = e => {
      const visible = filterAndSort(availableAccounts());
      for (const a of visible) {
        if (e.target.checked) accPage.selected.add(a.accountId);
        else accPage.selected.delete(a.accountId);
      }
      renderList();
    };

    root.addEventListener('change', e => {
      const box = e.target.closest('input[data-acc-select]');
      if (box) {
        const id = box.dataset.accSelect;
        if (box.checked) accPage.selected.add(id);
        else accPage.selected.delete(id);
        renderList();
        return;
      }
      const tog = e.target.closest('input[data-acc-toggle]');
      if (tog) {
        void toggleAccountEnabled(tog.dataset.accToggle, tog.checked, tog);
      }
    });

    root.addEventListener('click', e => {
      const stBtn = e.target.closest('[data-acc-status]');
      if (stBtn) {
        accPage.status = stBtn.dataset.accStatus;
        renderList();
        return;
      }
      const vwBtn = e.target.closest('[data-acc-view]');
      if (vwBtn) {
        accPage.view = vwBtn.dataset.accView === 'list' ? 'list' : 'cards';
        localStorage.setItem('agy-console-accounts-view', accPage.view);
        setActiveIn(root, 'data-acc-view', accPage.view);
        renderList();
        return;
      }
      const cancelBtn = e.target.closest('[data-acc-cancel-pending]');
      if (cancelBtn) { void actions.cancelPending(cancelBtn); return; }
      if (e.target.closest('[data-acc-empty-add]')) { openAddAccountDialog(); return; }
      if (e.target.closest('[data-acc-empty-import]')) { openImportDialog('json'); return; }
      if (e.target.closest('[data-acc-clear-filter]')) {
        accPage.query = '';
        accPage.status = 'all';
        const inp = byId('acc-search');
        if (inp) inp.value = '';
        renderList();
        return;
      }
      const actBtn = e.target.closest('button[data-action]');
      if (actBtn) {
        e.stopPropagation();
        const act = actBtn.dataset.action;
        const id = actBtn.dataset.id;
        if (act === 'switch' && id) {
          void actions.schedule(id, { btn: actBtn, reason: '账号池手动切换' });
        } else if (act === 'refresh' && id) {
          void actions.refresh(id, actBtn).then(() => loadForecast());
        } else if (act === 'save-current') {
          void actions.importCurrent(actBtn);
        }
      }
    });
  }

  /* 全局订阅（抽屉可能在任意页面打开） */
  const reloadInsightsSoon = debounce(() => {
    if (state.page === 'accounts') void loadPageInsights(true);
    if (accPage.drawerId && drawer.isOpen()) {
      void loadForecast();
      void loadDrawerAttribution(true);
    }
  }, 1200);

  bus.on('data:overview', () => {
    if (state.page === 'accounts') {
      renderSubtitle();
      renderBanner();
      renderList();
      if (accPage.pendingDeepLinkId) {
        const id = accPage.pendingDeepLinkId;
        accPage.pendingDeepLinkId = null;
        void openAccountDrawer(id);
      }
    }
    if (accPage.drawerId && drawer.isOpen()) refreshDrawerLive();
  });

  bus.on('data:routing', () => {
    if (state.page === 'accounts') {
      renderSubtitle();
      renderBanner();
      renderList();
    }
    if (accPage.drawerId && drawer.isOpen()) renderDrawerFoot();
  });

  bus.on('mask', () => {
    if (state.page === 'accounts') {
      renderSubtitle();
      renderBanner();
      renderList();
    }
    if (accPage.drawerId && drawer.isOpen()) refreshDrawerLive();
  });

  bus.on('header:refresh', p => {
    if (p === 'accounts') void refreshPage();
  });

  bus.on('sse:accounts-changed', reloadInsightsSoon);
  bus.on('sse:routing-changed', reloadInsightsSoon);

  registerCommands([
    {
      id: 'acc-add',
      title: '添加账号',
      hint: '账号池 · OAuth 登录',
      run: () => { navigate('accounts'); setTimeout(openAddAccountDialog, 40); }
    },
    {
      id: 'acc-import',
      title: '导入账号凭据',
      hint: '账号池 · JSON / Tools / 桌面库',
      run: () => { navigate('accounts'); setTimeout(() => openImportDialog('json'), 40); }
    },
    {
      id: 'acc-refresh-all',
      title: '刷新全部账号',
      hint: '账号池 · 批量更新额度',
      run: () => { navigate('accounts'); setTimeout(() => void runRefreshAll(), 40); }
    }
  ]);

  definePage('accounts', {
    title: '账号与凭证池',
    group: '凭证与调度',
    mount,
    show(params) {
      renderSubtitle();
      renderBanner();
      renderList();
      syncFloatbar();
      void load('overview');
      void load('routing');
      void loadPageInsights();
      if (params?.id) {
        if (findAccount(params.id)) void openAccountDrawer(params.id);
        else accPage.pendingDeepLinkId = params.id;
      }
    },
    hide() {
      floatbar.hide('accounts-batch');
    }
  });
})();
