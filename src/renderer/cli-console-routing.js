/* ==========================================================================
   智能路由与配额编排：优先级阶梯 · 进程切换锁 · 恢复时间线 · 右侧粘性策略控制台
   ========================================================================== */
(() => {
  const rt = {
    root: null,
    fleet: null,
    history: null,
    tlSpan: Number(localStorage.getItem('agy-console-routing-span')) || 24,
    histTab: 'decisions',
    policyDirty: false,
    draftMode: 'assist',
    draftStrategy: 'balanced',
    draftPool: 'gemini',
    draftWindow: 'both',
    refreshAllJob: null
  };

  const MODE_LABEL = { manual: '手动', assist: '辅助', auto: '自动' };
  const MODE_DESC = {
    manual: '仅持续监测额度并计算候选评分，不主动推送切换建议，完全由你手动切号。',
    assist: '当前账号低于阈值时在总览与告警中提示建议，确认后立即切换或进入预约。',
    auto: '当前账号低于阈值且满足最短驻留时间后自动切入最优账号；忙碌时按预约开关处理。'
  };
  const STRATEGY_META = [
    { id: 'balanced', label: '综合评分均衡', short: '按综合评分均衡', dots: [1, 0.6, 0.3] },
    { id: 'fill-first', label: '优先级优先', short: '按优先级依次消耗', dots: [1, 0.25, 0.25] },
    { id: 'round-robin', label: '轮换调度', short: '按最久未用轮换', dots: [1, 1, 1] }
  ];
  const STRATEGY_LABEL = Object.fromEntries(STRATEGY_META.map(s => [s.id, s.label]));
  const STRATEGY_SHORT = Object.fromEntries(STRATEGY_META.map(s => [s.id, s.short]));

  const DECISION_KIND = {
    applied: { label: '已切换', tone: 'ok' },
    scheduled: { label: '已预约', tone: 'accent' },
    recommend: { label: '切换建议', tone: 'warn' },
    cancelled: { label: '已取消', tone: '' },
    blocked: { label: '进程拦截', tone: 'warn' },
    detected: { label: '外部变更', tone: 'info' },
    refreshed: { label: '手动评估', tone: 'info' },
    failed: { label: '执行失败', tone: 'bad' }
  };
  const LEDGER_SOURCE = {
    switch: { label: '面板切换', tone: 'accent' },
    detected: { label: '外部检测', tone: 'info' },
    bootstrap: { label: '初始记录', tone: '' }
  };

  function strategyMarkSvg(dots) {
    return '<svg width="18" height="10" viewBox="0 0 18 10" aria-hidden="true">' +
      dots.map((op, i) => '<circle cx="' + (3 + i * 6) + '" cy="5" r="2.3" fill="currentColor" opacity="' + op + '"/>').join('') +
      '</svg>';
  }

  function maskTextEmails(text) {
    const raw = String(text || '');
    if (!state.hideEmail || !raw) return raw;
    let out = raw;
    for (const acc of availableAccounts()) {
      if (acc.email) out = out.split(acc.email).join(displayEmail(acc));
    }
    return out.replace(/([a-zA-Z0-9._%+-])([a-zA-Z0-9._%+-]*)(@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g, '$1•••$3');
  }

  function emailFor(accountId, fallbackEmail) {
    const acc = accountId ? findAccount(accountId) : null;
    if (acc) return displayEmail(acc);
    return fallbackEmail ? displayEmail(fallbackEmail) : '—';
  }

  function formatIdle(mins) {
    if (mins == null || !Number.isFinite(Number(mins))) return '空闲时长未知';
    const m = Math.max(0, Math.round(Number(mins)));
    if (m === 0) return '刚刚活跃';
    if (m < 60) return '已空闲 ' + m + ' 分钟';
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return '已空闲 ' + h + ' 小时' + (rem ? ' ' + rem + ' 分' : '');
  }

  function formatNextTs(ts, enabled) {
    if (!enabled) return '<span class="faint">已关闭</span>';
    if (!ts || !Number.isFinite(Number(ts))) return '<span class="faint">暂无计划</span>';
    if (ts <= Date.now()) return '即将执行';
    return '<span data-countdown="' + esc(new Date(ts).toISOString()) + '">' + esc(fmt.until(ts)) + '</span> 后';
  }

  function busyCount() {
    const r = state.data.routing;
    if (r?.busy && typeof r.busy.processCount === 'number') return r.busy.processCount;
    return state.data.overview?.runningProcesses?.length || 0;
  }

  function hasExcludedTag(acc, policy) {
    const excluded = Array.isArray(policy?.excludeTags) ? policy.excludeTags : [];
    if (!excluded.length || !Array.isArray(acc?.tags)) return false;
    const set = new Set(excluded.map(t => String(t).toLowerCase()));
    return acc.tags.some(t => set.has(String(t).toLowerCase()));
  }

  function compactWinPct(win) {
    if (!win) return '—';
    if (win.blocked) return '周限';
    return win.frac == null ? '—' : fmt.pct(win.frac);
  }

  function winToneCls(win) {
    if (!win || win.frac == null) return 'faint';
    if (win.blocked || win.frac <= 0.001) return 'bad';
    if (win.frac <= 0.2) return 'warn';
    return 'ok';
  }

  function buildSubtitle() {
    const r = state.data.routing;
    if (!r) return '正在读取调度状态与策略配置…';
    const p = r.policy || {};
    const mode = MODE_LABEL[p.mode] || '辅助';
    const strat = STRATEGY_LABEL[p.strategy] || '综合评分均衡';
    const th = p.switchBelowPct != null ? p.switchBelowPct + '%' : '10%';
    const active = activeAccount();
    const pending = r.pendingSwitch;
    const parts = [mode + '模式', strat, '阈值 ' + th];
    if (pending) {
      parts.push('已预约切至 ' + emailFor(pending.accountId, pending.email));
    } else if (active) {
      parts.push('当前服务 ' + displayEmail(active));
    }
    return parts.join(' · ');
  }

  function renderSubtitle() {
    const el = rt.root && $('[data-subtitle]', rt.root);
    if (el) el.textContent = buildSubtitle();
  }

  /* ---------- 0. 预约切换琥珀横幅 ---------- */
  function renderPendingBanner() {
    const host = byId('rt-pending-host');
    if (!host) return;
    const r = state.data.routing;
    const pending = r?.pendingSwitch;
    if (!pending) {
      host.hidden = true;
      host.innerHTML = '';
      return;
    }
    const n = busyCount();
    const targetLabel = emailFor(pending.accountId, pending.email);
    const waitText = n > 0
      ? '当前有 ' + n + ' 个 agy 进程运行中，退出后将自动生效'
      : '当前无阻塞进程，即将自动执行切换';
    host.hidden = false;
    host.innerHTML =
      '<div class="rt-pending-banner" role="status">' +
        '<div class="rt-pending-body">' +
          '<span class="rt-pending-dot" aria-hidden="true"></span>' +
          '<div style="min-width:0">' +
            '<div class="rt-pending-title">已预约切换到 ' + esc(targetLabel) +
              (pending.reason ? ' · <span class="muted" style="font-weight:500">' + esc(maskTextEmails(pending.reason)) + '</span>' : '') +
            '</div>' +
            '<div class="rt-pending-sub">' + esc(waitText) + ' · 预约于 ' + esc(fmt.rel(pending.requestedAtMs)) + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="rt-pending-actions">' +
          '<button class="cx-btn sm ghost" type="button" data-open-account="' + esc(pending.accountId) + '">查看目标账号</button>' +
          '<button class="cx-btn sm" type="button" data-rt-cancel>取消预约</button>' +
        '</div>' +
      '</div>';
  }

  /* ---------- 1. 优先级阶梯（Tier Ladder） ---------- */
  function renderMemberPill(acc, { isServing, isPending, isRec, unavailableReason, busyN }) {
    const wins = quotaWindows(acc);
    const g5 = wins.find(w => w.key === 'gemini5h');
    const c5 = wins.find(w => w.key === 'thirdParty5h');
    const m = healthMeta(acc.healthState);
    const prio = Number(acc.priority ?? 50);
    const canSwitch = !isServing && acc.hasCredential && !acc.disabled;

    const cls = [
      'rt-member',
      isServing ? 'serving' : '',
      isPending ? 'pending' : '',
      unavailableReason ? 'unavailable' : ''
    ].filter(Boolean).join(' ');

    let statusChip = '';
    if (isServing) statusChip = '<span class="cx-badge ok sm">当前</span>';
    else if (isPending) statusChip = '<span class="cx-badge warn sm">预约</span>';
    else if (isRec) statusChip = '<span class="cx-badge accent sm">建议</span>';
    else if (unavailableReason) statusChip = '<span class="cx-badge sm">' + esc(unavailableReason) + '</span>';

    const switchBtn = isServing
      ? ''
      : isPending
        ? '<button type="button" class="rt-mini-act" data-rt-cancel title="取消预约">取消</button>'
        : canSwitch
          ? '<button type="button" class="rt-mini-act' + (isRec ? ' primary' : '') + '" data-rt-switch="' + esc(acc.accountId) + '" title="' + (busyN > 0 ? '预约切换' : '立即切换') + '">' + (busyN > 0 ? '预约' : '切换') + '</button>'
          : '';

    const prioControls = acc.hasCredential || acc.isActive
      ? '<button type="button" class="rt-step-btn" data-rt-prio="up" data-id="' + esc(acc.accountId) + '" title="提高优先级 (+10)" aria-label="提高优先级"' + (prio >= 100 ? ' disabled' : '') + '>↑</button>' +
        '<button type="button" class="rt-step-btn" data-rt-prio="down" data-id="' + esc(acc.accountId) + '" title="降低优先级 (-10)" aria-label="降低优先级"' + (prio <= 1 ? ' disabled' : '') + '>↓</button>'
      : '';

    return (
      '<div class="' + cls + '" data-open-account="' + esc(acc.accountId) + '" title="' + esc(displayEmail(acc) + ' · P' + prio + ' · 评分 ' + Math.round(acc.effectiveScore || 0)) + '">' +
        '<i class="cx-dot ' + esc(m.tone) + '" aria-hidden="true"></i>' +
        '<div class="rt-member-body">' +
          '<span class="rt-member-email ellipsis">' + esc(displayEmail(acc)) + '</span>' +
          '<span class="rt-member-quota">G5h ' + esc(compactWinPct(g5)) + ' · C5h ' + esc(compactWinPct(c5)) + '</span>' +
        '</div>' +
        '<span class="rt-member-score" title="综合评分">' + esc(acc.effectiveScore != null ? Math.round(acc.effectiveScore) : '—') + '</span>' +
        statusChip +
        '<div class="rt-member-ops" data-stop>' +
          prioControls +
          switchBtn +
        '</div>' +
      '</div>'
    );
  }

  function renderLadder() {
    const host = byId('rt-ladder-card');
    if (!host) return;
    const r = state.data.routing;
    const accs = availableAccounts();
    const p = r?.policy || {};
    const d = r?.decision || {};
    const pending = r?.pendingSwitch || null;
    const nBusy = busyCount();
    const stratShort = STRATEGY_SHORT[p.strategy] || '按综合评分均衡';

    /* 评估简报条 */
    let verdictTone = 'ok';
    let verdictTitle = '保持当前';
    let verdictBadge = '正常';
    if (pending) {
      verdictTone = 'accent';
      verdictTitle = '已预约切换';
      verdictBadge = pending.source === 'auto' ? '自动预约' : '手动预约';
    } else if (d.action === 'switch') {
      verdictTone = 'warn';
      verdictTitle = '建议切换';
      verdictBadge = d.blockedBy === 'dwell' ? '驻留保护中' : d.blockedBy === 'processes' ? '等待进程退出' : '达到阈值';
    } else if (d.action === 'wait') {
      verdictTone = 'bad';
      verdictTitle = '暂无可切';
      verdictBadge = '等待恢复';
    } else if (!r || d.action === 'none') {
      verdictTone = '';
      verdictTitle = r ? '等待数据' : '读取中';
      verdictBadge = '待刷新';
    }

    const reasonText = maskTextEmails(d.reason || (r ? '当前账号余量充足，无需切换。' : '正在加载调度评估结果…'));
    let verdictAct = '';
    if (pending) {
      verdictAct = '<button class="cx-btn sm" type="button" data-rt-cancel>取消预约</button>';
    } else if (d.action === 'switch' && d.target) {
      const targetEmail = emailFor(d.target.accountId, d.target.email);
      verdictAct =
        '<button class="cx-btn sm primary" type="button" data-rt-switch="' + esc(d.target.accountId) + '">' +
          esc((nBusy > 0 ? '预约切至 ' : '立即切至 ') + targetEmail.split('@')[0]) +
        '</button>';
    } else if (d.action === 'wait' && d.recoveryAt) {
      verdictAct = '<span class="cx-badge warn sm">预计 <span data-countdown="' + esc(d.recoveryAt) + '">' + esc(fmt.until(d.recoveryAt)) + '</span> 后恢复</span>';
    }

    const verdictHtml =
      '<div class="rt-verdict-strip ' + verdictTone + '">' +
        '<div class="rt-verdict-copy">' +
          '<div class="rt-verdict-top">' +
            '<span class="rt-verdict-headline">' + esc(verdictTitle) + '</span>' +
            '<span class="cx-badge dot sm ' + verdictTone + '">' + esc(verdictBadge) + '</span>' +
            (d.activeAvailablePct != null ? '<span class="rt-verdict-meta">主池可用 ' + Math.round(d.activeAvailablePct) + '% / 阈值 ' + (d.thresholdPct ?? p.switchBelowPct ?? 10) + '%</span>' : '') +
          '</div>' +
          '<div class="rt-verdict-reason">' + esc(reasonText) + '</div>' +
        '</div>' +
        (verdictAct ? '<div class="rt-verdict-actions">' + verdictAct + '</div>' : '') +
      '</div>';

    /* 按可用阶梯与兜底受限分组 */
    const readyByPrio = new Map();
    const fallbackList = [];

    for (const acc of accs) {
      const isServing = Boolean(acc.isActive);
      const isPending = Boolean(pending && pending.accountId === acc.accountId);
      let unavailReason = '';
      if (acc.disabled || acc.healthState === 'disabled') unavailReason = '已停用';
      else if (acc.inCooldown) unavailReason = '冷却中';
      else if (acc.healthState === 'exhausted') unavailReason = '已耗尽';
      else if (!acc.hasCredential && !isServing) unavailReason = '未备份';
      else if (!isServing && hasExcludedTag(acc, p)) unavailReason = '已排除';

      if (unavailReason && !isServing && !isPending) {
        fallbackList.push({ acc, reason: unavailReason });
      } else {
        const prio = Number(acc.priority ?? 50);
        if (!readyByPrio.has(prio)) readyByPrio.set(prio, []);
        readyByPrio.get(prio).push({ acc, reason: isServing ? '' : unavailReason });
      }
    }

    const sortedPrios = [...readyByPrio.keys()].sort((a, b) => b - a);
    const recId = d.action === 'switch' ? d.target?.accountId : null;

    let tiersHtml = '';
    if (!accs.length) {
      tiersHtml =
        '<li class="rt-gap"><span class="rt-rail" aria-hidden="true"></span></li>' +
        '<li class="rt-tier is-skipped"><div class="cx-empty sm"><strong>账号池为空</strong>前往账号与凭证池添加账号后，将按优先级自动排布调度阶梯。</div></li>';
    } else {
      tiersHtml = sortedPrios.map((prio, idx) => {
        const members = readyByPrio.get(prio).sort((x, y) =>
          Number(Boolean(y.acc.isActive)) - Number(Boolean(x.acc.isActive)) ||
          (Number(y.acc.effectiveScore) || 0) - (Number(x.acc.effectiveScore) || 0)
        );
        const hasServing = members.some(m => m.acc.isActive);
        const hasPending = !hasServing && members.some(m => pending && pending.accountId === m.acc.accountId);
        const allLow = !hasServing && !hasPending && members.every(m => m.acc.healthState === 'warning');
        const tierCls = 'rt-tier ' + (hasServing ? 'is-active' : hasPending ? 'is-pending' : 'is-standby');
        const tierState = hasServing ? '当前服务中' : hasPending ? '已预约切入' : allLow ? '余量偏低' : '候补就绪';
        const tierRole = idx === 0 ? '主用梯队' : '备选梯队 ' + idx;

        return (
          '<li class="rt-gap" aria-hidden="true"><span class="rt-rail"></span></li>' +
          '<li class="' + tierCls + '">' +
            '<div class="rt-tier-head">' +
              '<span class="rt-tier-index" aria-hidden="true">' + (idx + 1) + '</span>' +
              '<span class="rt-tier-name">优先级 P' + esc(prio) + '</span>' +
              '<span class="rt-tier-meta">' + esc(tierRole) + ' · ' + members.length + ' 个候选</span>' +
              '<span class="rt-tier-strat">' + esc(stratShort) + '</span>' +
              '<span class="rt-tier-state">' + esc(tierState) + '</span>' +
            '</div>' +
            '<div class="rt-members">' +
              members.map(item => renderMemberPill(item.acc, {
                isServing: Boolean(item.acc.isActive),
                isPending: Boolean(pending && pending.accountId === item.acc.accountId),
                isRec: Boolean(recId && recId === item.acc.accountId && !(pending && pending.accountId === item.acc.accountId)),
                unavailableReason: item.reason,
                busyN: nBusy
              })).join('') +
            '</div>' +
          '</li>'
        );
      }).join('');
    }

    const fallbackHtml = fallbackList.length
      ? '<div class="rt-exhausted-box"><div class="rt-members">' +
          fallbackList
            .sort((a, b) => (Number(b.acc.priority) || 50) - (Number(a.acc.priority) || 50))
            .map(item => renderMemberPill(item.acc, {
              isServing: false,
              isPending: false,
              isRec: false,
              unavailableReason: item.reason,
              busyN: nBusy
            })).join('') +
        '</div></div>'
      : '';

    host.innerHTML =
      '<div class="rt-ladder-head">' +
        '<div>' +
          '<div class="cx-eyebrow bar">TIER LADDER · 候选账号优先级阶梯</div>' +
        '</div>' +
        '<div class="rt-ladder-legend">' +
          '<span class="rt-legend-item"><i class="rt-legend-swatch serving"></i>绿框=当前服务中</span>' +
          '<span class="rt-legend-item"><i class="rt-legend-swatch pending"></i>金框=已预约</span>' +
          '<span class="rt-legend-item"><i class="rt-legend-swatch unavailable"></i>虚线=冷却/不可用</span>' +
        '</div>' +
      '</div>' +
      verdictHtml +
      '<ol class="rt-ladder">' +
        '<li class="rt-entry">' +
          '<span class="rt-entry-dot" aria-hidden="true"></span>' +
          '<span class="rt-entry-label">INCOMING TRAFFIC · 调度入口</span>' +
          '<span class="rt-entry-sub">' + esc((MODE_LABEL[p.mode] || '辅助') + '模式 · ' + sortedPrios.length + ' 层梯队') + '</span>' +
        '</li>' +
        tiersHtml +
        '<li class="rt-gap" aria-hidden="true"><span class="rt-rail"></span></li>' +
        '<li class="rt-exhausted">' +
          '<span class="rt-exhausted-dot' + (fallbackList.length ? '' : ' quiet') + '" aria-hidden="true"></span>' +
          '<span class="rt-exhausted-label">FALLBACK / EXHAUSTED · 耗尽与受限兜底</span>' +
          '<span class="rt-exhausted-sub">' + (fallbackList.length ? fallbackList.length + ' 个受限账号不参与自动切入' : '当前无耗尽或受限账号') + '</span>' +
        '</li>' +
      '</ol>' +
      fallbackHtml;
  }

  /* ---------- 2. 进程锁与活跃会话 ---------- */
  function renderBusy() {
    const host = byId('rt-busy-card');
    if (!host) return;
    const r = state.data.routing;
    const busy = r?.busy || {
      processCount: state.data.overview?.runningProcesses?.length || 0,
      canSwitch: (state.data.overview?.runningProcesses?.length || 0) === 0,
      processes: (state.data.overview?.runningProcesses || []).map(p => ({ ...p, session: null, idleMinutes: null }))
    };
    const procs = Array.isArray(busy.processes) ? busy.processes : [];

    let bodyHtml = '';
    if (busy.processCount === 0) {
      bodyHtml =
        '<div class="rt-lock-banner ok">' + icon('check') +
          '<div><strong>当前无运行中 agy 进程，可立即切换</strong>' +
            '<p>所有 agy 进程共享同一本地凭据文件；现在没有终端占用切换锁，切换账号会立刻生效。</p>' +
          '</div>' +
        '</div>';
    } else {
      bodyHtml =
        '<div class="rt-lock-banner warn">' + icon('clock') +
          '<div><strong>检测到 ' + busy.processCount + ' 个运行中的 agy 进程</strong>' +
            '<p>为避免运行中终端凭据冲突，此时切换会进入预约状态；待下方进程全部退出后自动生效。</p>' +
          '</div>' +
        '</div>' +
        '<div class="rt-proc-list">' +
          procs.map(proc => {
            const idle = formatIdle(proc.idleMinutes);
            const idleTone = proc.idleMinutes != null && proc.idleMinutes >= 15 ? 'warn' : '';
            const ses = proc.session;
            const sesHtml = ses && ses.sessionId
              ? '<button type="button" class="rt-proc-session" data-open-session="' + esc(ses.sessionId) + '" data-source="cli">' +
                  '<span class="ellipsis">' + esc(ses.title || '会话 ' + (ses.shortId || ses.sessionId.slice(0, 8))) + '</span>' +
                  icon('arrow') +
                '</button>'
              : '<span class="faint" style="font-size:12px">未匹配到对应会话记录</span>';
            return (
              '<div class="rt-proc-item">' +
                '<div class="rt-proc-top">' +
                  '<span class="row" style="gap:6px"><span class="cx-tag mono">PID ' + esc(proc.pid) + '</span><span style="font-size:12.5px;font-weight:600">' + esc(proc.name || 'agy') + '</span></span>' +
                  '<span class="cx-badge sm ' + idleTone + '">' + esc(idle) + '</span>' +
                '</div>' +
                (proc.cwd ? '<div class="rt-proc-cwd mono ellipsis" title="' + esc(proc.cwd) + '">' + esc(proc.cwd) + '</div>' : '') +
                sesHtml +
              '</div>'
            );
          }).join('') +
        '</div>';
    }

    host.innerHTML =
      '<div class="cx-card-head">' +
        '<div><div class="cx-eyebrow bar">SWITCH LOCK · 进程锁</div><h3 style="margin-top:4px">运行进程与活跃会话</h3></div>' +
        (busy.processCount === 0
          ? '<span class="cx-badge ok dot sm">可立即切换</span>'
          : '<span class="cx-badge warn dot sm">' + busy.processCount + ' 个占用</span>') +
      '</div>' +
      '<div class="cx-card-body">' + bodyHtml + '</div>';
  }

  /* ---------- 3. 右侧粘性策略控制台 ---------- */
  function readPolicyForm() {
    const arEnabled = Boolean(byId('rt-pol-ar-enabled')?.checked);
    const rawTags = (byId('rt-pol-tags')?.value || '').trim();
    const excludeTags = rawTags ? rawTags.split(/[,，\s]+/).map(s => s.trim()).filter(Boolean) : [];
    return {
      mode: rt.draftMode,
      strategy: rt.draftStrategy,
      pool: rt.draftPool,
      window: rt.draftWindow,
      switchBelowPct: clamp(Math.round(Number(byId('rt-pol-threshold')?.value) || 10), 1, 95),
      minDwellMinutes: clamp(Math.round(Number(byId('rt-pol-dwell')?.value) || 0), 0, 1440),
      deferWhenBusy: Boolean(byId('rt-pol-defer')?.checked),
      excludeTags,
      autoRefresh: {
        enabled: arEnabled,
        activeEveryMin: clamp(Math.round(Number(byId('rt-pol-ar-active')?.value) || 10), 5, 240),
        allEveryMin: clamp(Math.round(Number(byId('rt-pol-ar-all')?.value) || 60), 15, 1440)
      }
    };
  }

  function updateAutoRefreshFieldsState() {
    const on = Boolean(byId('rt-pol-ar-enabled')?.checked);
    const box = byId('rt-ar-fields');
    if (box) box.classList.toggle('is-dim', !on);
    const a1 = byId('rt-pol-ar-active');
    const a2 = byId('rt-pol-ar-all');
    if (a1) a1.disabled = !on;
    if (a2) a2.disabled = !on;
  }

  function updateDirtyUI() {
    const srv = state.data.routing?.policy;
    let dirty = false;
    if (srv) {
      const cur = readPolicyForm();
      const normSrv = {
        mode: srv.mode || 'assist',
        strategy: srv.strategy || 'balanced',
        pool: srv.pool || 'gemini',
        window: srv.window || 'both',
        switchBelowPct: Number(srv.switchBelowPct ?? 10),
        minDwellMinutes: Number(srv.minDwellMinutes ?? 15),
        deferWhenBusy: Boolean(srv.deferWhenBusy),
        excludeTags: Array.isArray(srv.excludeTags) ? srv.excludeTags : [],
        autoRefresh: {
          enabled: srv.autoRefresh?.enabled !== false,
          activeEveryMin: Number(srv.autoRefresh?.activeEveryMin ?? 10),
          allEveryMin: Number(srv.autoRefresh?.allEveryMin ?? 60)
        }
      };
      dirty = JSON.stringify(cur) !== JSON.stringify(normSrv);
    }
    rt.policyDirty = dirty;
    const ind = byId('rt-policy-dirty');
    if (ind) {
      ind.className = 'rt-dirty-indicator' + (dirty ? ' is-dirty' : '');
      ind.innerHTML = dirty
        ? '<span class="cx-dot warn"></span>有未保存的策略更改'
        : '<span class="cx-dot ok"></span>已与当前生效策略同步';
    }
    const resetBtn = byId('rt-policy-reset');
    if (resetBtn) resetBtn.disabled = !dirty;
    const saveBtn = byId('rt-policy-save');
    if (saveBtn) {
      saveBtn.disabled = !srv || !dirty;
      saveBtn.className = dirty ? 'cx-btn sm primary' : 'cx-btn sm';
    }
  }

  function renderPolicySummary() {
    const host = byId('rt-pol-summary');
    if (!host) return;
    const r = state.data.routing;
    const arEnabled = r ? r.policy?.autoRefresh?.enabled !== false : false;
    const next = r?.nextRefresh || {};
    const nBusy = busyCount();
    host.innerHTML =
      '<dl class="cx-kv">' +
        '<dt>下次巡检</dt><dd class="mono">' + formatNextTs(next.activeAt, arEnabled) + '</dd>' +
        '<dt>其余账号刷新</dt><dd class="mono">' + formatNextTs(next.nextAccountAt, arEnabled) + '</dd>' +
        '<dt>锁定状态</dt><dd>' + (nBusy > 0 ? '<span class="cx-badge warn sm">' + nBusy + ' 个进程占锁</span>' : '<span class="cx-badge ok sm">空闲可切</span>') + '</dd>' +
        '<dt>上次评估</dt><dd class="mono">' + esc(r?.lastTickAt ? fmt.rel(r.lastTickAt) : '尚未运行') + '</dd>' +
      '</dl>';
  }

  function syncPolicyForm({ force = false } = {}) {
    renderPolicySummary();
    if (!force && rt.policyDirty) return;
    const p = state.data.routing?.policy;
    if (!p) return;
    rt.draftMode = p.mode || 'assist';
    rt.draftStrategy = p.strategy || 'balanced';
    rt.draftPool = p.pool || 'gemini';
    rt.draftWindow = p.window || 'both';
    setActiveIn(rt.root, 'data-rt-mode', rt.draftMode);
    setActiveIn(rt.root, 'data-rt-strat', rt.draftStrategy);
    setActiveIn(rt.root, 'data-rt-pool', rt.draftPool);
    setActiveIn(rt.root, 'data-rt-win', rt.draftWindow);
    setText('rt-mode-desc', MODE_DESC[rt.draftMode] || MODE_DESC.assist);
    const th = byId('rt-pol-threshold');
    if (th) th.value = String(p.switchBelowPct ?? 10);
    const dwell = byId('rt-pol-dwell');
    if (dwell) dwell.value = String(p.minDwellMinutes ?? 15);
    const defer = byId('rt-pol-defer');
    if (defer) defer.checked = Boolean(p.deferWhenBusy);
    const tags = byId('rt-pol-tags');
    if (tags) tags.value = Array.isArray(p.excludeTags) ? p.excludeTags.join(', ') : '';
    const arOn = byId('rt-pol-ar-enabled');
    if (arOn) arOn.checked = p.autoRefresh?.enabled !== false;
    const arAct = byId('rt-pol-ar-active');
    if (arAct) arAct.value = String(p.autoRefresh?.activeEveryMin ?? 10);
    const arAll = byId('rt-pol-ar-all');
    if (arAll) arAll.value = String(p.autoRefresh?.allEveryMin ?? 60);
    updateAutoRefreshFieldsState();
    updateDirtyUI();
  }

  /* ---------- 4. 配额恢复时间线 ---------- */
  function shortPinLabel(r) {
    const rawPool = String(r.pool || r.poolKey || r.label || '');
    const pool = /gemini/i.test(rawPool) ? 'Gemini' : /claude|gpt|third/i.test(rawPool) ? 'Claude' : rawPool.slice(0, 6);
    const win = r.windowKey === '5h' ? '5H' : r.windowKey === '7d' ? '7D' : '';
    return (pool + (win ? ' ' + win : '')).trim() || r.label || '重置';
  }

  function loadFleet() {
    return api('/api/quota/fleet')
      .then(res => { rt.fleet = res; })
      .catch(() => { rt.fleet = null; })
      .finally(() => {
        if (state.page === 'routing') renderTimeline();
      });
  }

  function renderTimeline() {
    const banner = byId('rt-next-reset');
    const host = byId('rt-timeline');
    if (!host) return;
    const f = rt.fleet;
    if (!f) {
      if (banner) banner.hidden = true;
      host.innerHTML = '<div class="cx-empty sm">正在读取配额恢复时间线…</div>';
      return;
    }

    const nr = f.nextReset;
    if (banner) {
      banner.hidden = false;
      if (nr && nr.resetTime) {
        banner.className = 'cx-note rt-reset-banner';
        banner.innerHTML =
          '<span>最近一次恢复：<strong>' + esc(emailFor(nr.accountId, nr.email)) + '</strong> 的 ' + esc(nr.label || shortPinLabel(nr)) +
            ' 将在 <strong class="mono num" data-countdown="' + esc(nr.resetTime) + '">' + esc(fmt.until(nr.resetTime)) + '</strong> 后重置（' + esc(fmt.shortDate(nr.resetTime)) + '）。</span>' +
          '<button class="cx-btn sm ghost" type="button" data-open-account="' + esc(nr.accountId) + '">查看账号</button>';
      } else {
        banner.className = 'cx-note rt-reset-banner';
        banner.innerHTML = '<span>当前没有可预估的额度重置时间，刷新账号额度后会在此展示恢复时刻。</span>';
      }
    }

    const lanes = (f.lanes || []).map(lane => {
      const m = healthMeta(lane.healthState);
      return {
        accountId: lane.accountId,
        label: emailFor(lane.accountId, lane.email) + (lane.isActive ? ' · 当前' : ''),
        dotTone: m.tone,
        muted: Boolean(lane.disabled),
        pins: (lane.resets || []).map(r => {
          const frac = r.effectiveFraction != null ? r.effectiveFraction : r.remainingFraction;
          const tone = r.blockedByWeekly ? 'bad' : (toneForFrac(frac) || 'ok');
          return {
            atMs: r.resetAtMs,
            text: shortPinLabel(r),
            tone,
            title: emailFor(lane.accountId, lane.email) + ' · ' + (r.label || shortPinLabel(r)) +
              ' · 当前 ' + (r.blockedByWeekly ? '受周限制' : fmt.pct(frac)) +
              ' · 重置 ' + fmt.date(r.resetAtMs)
          };
        })
      };
    });
    host.innerHTML = timelineHtml(lanes, { spanHours: rt.tlSpan });
  }

  /* ---------- 5. 调度决策日志 / 路由评分明细 / 使用台账 ---------- */
  function loadHistory() {
    return api('/api/routing/history?limit=100')
      .then(res => { rt.history = res; })
      .catch(() => { rt.history = null; })
      .finally(() => {
        if (state.page === 'routing') renderHistory();
      });
  }

  function renderScoringTable() {
    const accs = availableAccounts();
    const r = state.data.routing;
    const pendingId = r?.pendingSwitch?.accountId || null;
    const nBusy = busyCount();
    const candMap = new Map((Array.isArray(r?.decision?.candidates) ? r.decision.candidates : []).map(c => [c.accountId, c]));

    if (!accs.length) {
      return '<div class="cx-empty sm">账号池暂无账号可参与评分。</div>';
    }

    const sorted = [...accs].sort((a, b) =>
      Number(Boolean(b.isActive)) - Number(Boolean(a.isActive)) ||
      (Number(b.effectiveScore) || 0) - (Number(a.effectiveScore) || 0) ||
      (Number(b.priority) || 50) - (Number(a.priority) || 50)
    );

    return (
      '<div class="cx-table-wrap"><table class="cx-table"><thead><tr>' +
        '<th>账号</th><th>资格与状态</th><th class="r">综合评分</th><th class="r">Gemini 5h / 7d</th><th class="r">Claude/GPT 5h / 7d</th><th>评估说明</th><th class="r">操作</th>' +
      '</tr></thead><tbody>' +
      sorted.map(acc => {
        const wins = quotaWindows(acc);
        const g5 = wins.find(w => w.key === 'gemini5h');
        const g7 = wins.find(w => w.key === 'gemini7d');
        const c5 = wins.find(w => w.key === 'thirdParty5h');
        const c7 = wins.find(w => w.key === 'thirdParty7d');
        const cand = candMap.get(acc.accountId);
        const isPending = pendingId === acc.accountId;

        let badgeHtml = '';
        if (acc.isActive) badgeHtml = '<span class="cx-badge ok dot sm">当前服务中</span>';
        else if (isPending) badgeHtml = '<span class="cx-badge warn dot sm">已预约</span>';
        else if (cand?.eligible) badgeHtml = '<span class="cx-badge ok sm">符合条件</span>';
        else badgeHtml = '<span class="cx-badge sm">' + esc(acc.disabled ? '已停用' : acc.inCooldown ? '冷却中' : '暂不参与') + '</span>';

        const whyText = acc.isActive
          ? (r?.decision?.activeAvailablePct != null ? '当前主池可用 ' + Math.round(r.decision.activeAvailablePct) + '%' : '当前激活账号')
          : maskTextEmails(cand?.why || (acc.disabled ? '已停用' : !acc.hasCredential ? '缺少本地凭据' : '—'));

        const canSwitch = !acc.isActive && acc.hasCredential && !acc.disabled;
        const opHtml = acc.isActive
          ? '<span class="faint mono" style="font-size:11.5px">P' + esc(acc.priority ?? 50) + '</span>'
          : isPending
            ? '<button class="cx-btn sm" type="button" data-rt-cancel>取消</button>'
            : '<button class="cx-btn sm ghost" type="button" data-rt-switch="' + esc(acc.accountId) + '"' + (canSwitch ? '' : ' disabled') + '>' + (nBusy > 0 ? '预约' : '切换') + '</button>';

        return (
          '<tr class="clickable" data-open-account="' + esc(acc.accountId) + '">' +
            '<td><div class="row" style="gap:8px">' + avatarHtml(acc, 'sm') +
              '<span class="ellipsis" style="max-width:190px;font-weight:600">' + esc(displayEmail(acc)) + '</span></div></td>' +
            '<td>' + badgeHtml + '</td>' +
            '<td class="r mono num" style="font-weight:700">' + esc(acc.effectiveScore != null ? Math.round(acc.effectiveScore) : '—') + '</td>' +
            '<td class="r"><span class="rt-score-pair"><span class="' + winToneCls(g5) + '">' + esc(compactWinPct(g5)) + '</span> / <span class="' + winToneCls(g7) + '">' + esc(compactWinPct(g7)) + '</span></span></td>' +
            '<td class="r"><span class="rt-score-pair"><span class="' + winToneCls(c5) + '">' + esc(compactWinPct(c5)) + '</span> / <span class="' + winToneCls(c7) + '">' + esc(compactWinPct(c7)) + '</span></span></td>' +
            '<td class="muted" style="font-size:12px;max-width:260px">' + esc(whyText) + '</td>' +
            '<td class="r" data-stop>' + opHtml + '</td>' +
          '</tr>'
        );
      }).join('') +
      '</tbody></table></div>'
    );
  }

  function renderHistory() {
    const tabHost = byId('rt-history-tabs');
    const bodyHost = byId('rt-history-body');
    if (!tabHost || !bodyHost) return;
    const decisions = Array.isArray(rt.history?.decisions) ? rt.history.decisions : [];
    const ledger = Array.isArray(rt.history?.ledger) ? rt.history.ledger : [];
    const accCount = availableAccounts().length;

    tabHost.innerHTML = tabsHtml([
      { id: 'decisions', label: '调度决策日志', count: decisions.length },
      { id: 'scoring', label: '路由评分明细', count: accCount },
      { id: 'ledger', label: '使用台账', count: ledger.length }
    ], rt.histTab, 'data-rt-htab');

    if (rt.histTab === 'scoring') {
      bodyHost.innerHTML = renderScoringTable();
      return;
    }

    if (!rt.history) {
      bodyHost.innerHTML = '<div class="cx-empty sm">正在读取历史记录…</div>';
      return;
    }

    if (rt.histTab === 'decisions') {
      if (!decisions.length) {
        bodyHost.innerHTML = '<div class="cx-empty sm"><strong>还没有调度决策日志</strong>触发自动调度、手动预约或立即评估后，事件会记录在此。</div>';
        return;
      }
      bodyHost.innerHTML =
        '<div class="cx-table-wrap"><table class="cx-table"><thead><tr>' +
          '<th>时间</th><th>类型</th><th>从 → 到</th><th>原因与详情</th>' +
        '</tr></thead><tbody>' +
        decisions.map(d => {
          const meta = DECISION_KIND[d.kind] || { label: d.kind || '事件', tone: '' };
          const fromText = d.fromEmail ? emailFor(d.fromAccountId, d.fromEmail) : '';
          const toText = d.toEmail ? emailFor(d.toAccountId, d.toEmail) : '';
          let pathHtml = '<span class="faint">—</span>';
          if (fromText && toText) {
            pathHtml = '<span class="rt-path"><span>' + esc(fromText) + '</span><span class="rt-path-arrow">→</span><strong>' + esc(toText) + '</strong></span>';
          } else if (toText) {
            pathHtml = '<span class="rt-path"><strong>' + esc(toText) + '</strong></span>';
          } else if (fromText) {
            pathHtml = '<span class="rt-path">' + esc(fromText) + '</span>';
          }
          return (
            '<tr>' +
              '<td class="mono num faint" style="white-space:nowrap" title="' + esc(fmt.date(d.ts)) + '">' + esc(fmt.shortDate(d.ts)) + '</td>' +
              '<td><span class="cx-badge sm ' + meta.tone + '">' + esc(meta.label) + '</span></td>' +
              '<td>' + pathHtml + '</td>' +
              '<td><div class="rt-history-reason">' + esc(maskTextEmails(d.reason || '—')) + '</div>' +
                (d.detail ? '<div class="rt-history-detail">' + esc(maskTextEmails(d.detail)) + '</div>' : '') + '</td>' +
            '</tr>'
          );
        }).join('') +
        '</tbody></table></div>';
      return;
    }

    if (!ledger.length) {
      bodyHost.innerHTML = '<div class="cx-empty sm"><strong>暂无使用台账</strong>检测到当前登录账号后，系统会持续记录账号切换区间用于用量归属。</div>';
      return;
    }
    const ledgerSince = state.data.routing?.ledgerSinceMs;
    bodyHost.innerHTML =
      '<div class="cx-table-wrap"><table class="cx-table"><thead><tr>' +
        '<th>账号</th><th>开始时间</th><th>结束时间</th><th class="r">持续时长</th><th>来源</th>' +
      '</tr></thead><tbody>' +
      ledger.map(row => {
        const src = LEDGER_SOURCE[row.source] || { label: row.source || '记录', tone: '' };
        const endHtml = row.endMs
          ? '<span class="mono num muted">' + esc(fmt.date(row.endMs)) + '</span>'
          : '<span class="cx-badge ok sm">进行中</span>';
        const durMs = Math.max(0, (row.endMs || Date.now()) - row.startMs);
        return (
          '<tr class="clickable" data-open-account="' + esc(row.accountId) + '">' +
            '<td><strong style="font-weight:600">' + esc(emailFor(row.accountId, row.email)) + '</strong></td>' +
            '<td class="mono num">' + esc(fmt.date(row.startMs)) + '</td>' +
            '<td>' + endHtml + '</td>' +
            '<td class="r mono num">' + esc(fmt.dur(durMs)) + '</td>' +
            '<td><span class="cx-badge sm ' + src.tone + '">' + esc(src.label) + '</span></td>' +
          '</tr>'
        );
      }).join('') +
      '</tbody></table></div>' +
      (ledgerSince ? '<div class="cx-card-foot"><span class="faint mono" style="font-size:11.5px">账本起始于 ' + esc(fmt.date(ledgerSince)) + '，用量归属依据此使用区间计算。</span></div>' : '');
  }

  /* ---------- 批量刷新全部额度 & 优先级快速微调 ---------- */
  async function runRefreshAllQuotas() {
    const btn = byId('rt-refresh-all');
    if (rt.refreshAllJob) {
      rt.refreshAllJob.cancelled = true;
      return;
    }
    const targets = availableAccounts().filter(a => a.isActive || a.hasCredential);
    if (!targets.length) {
      await refreshPage();
      toast('已刷新调度状态。', 'info');
      return;
    }
    rt.refreshAllJob = { cancelled: false };
    let done = 0;
    let failed = 0;
    try {
      for (const acc of targets) {
        if (rt.refreshAllJob.cancelled) break;
        if (btn) btn.innerHTML = icon('x') + '取消 ' + done + '/' + targets.length;
        try {
          const ov = await post('/api/accounts/refresh', { accountId: acc.accountId });
          setData('overview', ov);
        } catch {
          failed++;
        }
        done++;
      }
      const cancelled = rt.refreshAllJob.cancelled;
      await Promise.all([load('routing', { force: true }), load('alerts', { force: true }), loadFleet(), loadHistory()]);
      toast(
        (cancelled ? '已停止刷新 · ' : '全部额度刷新完成：') +
          '成功 ' + (done - failed) + ' 个' + (failed ? '，失败 ' + failed + ' 个' : '') + '。',
        failed ? 'warn' : 'success'
      );
    } finally {
      rt.refreshAllJob = null;
      if (btn) btn.innerHTML = icon('refresh') + '刷新全部额度';
    }
  }

  async function stepAccountPriority(accountId, dir, btn) {
    const acc = findAccount(accountId);
    if (!acc) return;
    const cur = Number(acc.priority ?? 50);
    const next = clamp(cur + (dir === 'up' ? 10 : -10), 1, 100);
    if (next === cur) return;
    await withBusy(btn, async () => {
      try {
        const ov = await post('/api/accounts/policy', { accountId, priority: next });
        setData('overview', ov);
        await load('routing', { force: true });
        toast(displayEmail(acc) + ' 优先级已调整为 P' + next + '。', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  async function refreshPage() {
    await Promise.all([
      load('routing', { force: true }),
      load('overview', { force: true }),
      load('alerts', { force: true }),
      loadFleet(),
      loadHistory()
    ]);
  }

  /* ---------- 挂载页面 ---------- */
  function mount(root) {
    rt.root = root;
    root.innerHTML =
      '<header class="cx-page-head">' +
        '<div>' +
          '<div class="cx-eyebrow bar">ROUTING · 调度与编排</div>' +
          '<h1 class="rt-head-title">智能路由与配额编排</h1>' +
          '<p data-subtitle>正在读取调度状态与策略配置…</p>' +
        '</div>' +
        '<div class="cx-page-actions">' +
          '<button id="rt-run-now" class="cx-btn primary pill" type="button">' + icon('swap') + '立即评估</button>' +
          '<button id="rt-refresh-all" class="cx-btn" type="button">' + icon('refresh') + '刷新全部额度</button>' +
        '</div>' +
      '</header>' +

      '<div id="rt-pending-host" hidden></div>' +

      '<div class="rt-layout">' +
        /* 左侧主区 */
        '<div class="rt-main">' +
          '<section class="rt-ladder-card" id="rt-ladder-card" aria-label="候选账号优先级阶梯">' +
            '<span class="cx-skel h24 w40"></span><span class="cx-skel h60"></span><span class="cx-skel h60"></span>' +
          '</section>' +

          '<article class="cx-card" id="rt-busy-card">' +
            '<div class="cx-card-body"><span class="cx-skel h24 w40"></span><div style="height:12px"></div><span class="cx-skel h60"></span></div>' +
          '</article>' +

          '<article class="cx-card" id="rt-timeline-card">' +
            '<div class="cx-card-head">' +
              '<div><div class="cx-eyebrow bar">QUOTA RECOVERY · 恢复时间线</div><h3 style="margin-top:4px">配额恢复时间线</h3></div>' +
              segHtml([{ id: 24, label: '24 小时' }, { id: 168, label: '7 天' }], rt.tlSpan, 'data-rt-span', 'sm') +
            '</div>' +
            '<div class="cx-card-body">' +
              '<div id="rt-next-reset" hidden></div>' +
              '<div id="rt-timeline"></div>' +
            '</div>' +
          '</article>' +

          '<article class="cx-card" id="rt-history-card">' +
            '<div class="cx-card-head">' +
              '<div><div class="cx-eyebrow bar">TELEMETRY & AUDIT · 决策与评分</div><h3 style="margin-top:4px">调度日志与评分明细</h3></div>' +
            '</div>' +
            '<div id="rt-history-tabs" class="rt-history-tabs" style="margin-top:8px"></div>' +
            '<div id="rt-history-body"></div>' +
          '</article>' +
        '</div>' +

        /* 右侧粘性策略控制台 */
        '<aside class="rt-policy-panel" aria-label="策略控制台">' +
          '<div class="rt-policy-head">' +
            '<span class="cx-eyebrow bar">POLICY</span>' +
            '<h2 class="rt-policy-title">策略控制台</h2>' +
          '</div>' +

          '<form id="rt-policy-form">' +
            '<div class="rt-pol-sec">' +
              '<span class="rt-pol-label">调度模式</span>' +
              segHtml([
                { id: 'manual', label: '手动' },
                { id: 'assist', label: '辅助' },
                { id: 'auto', label: '自动' }
              ], rt.draftMode, 'data-rt-mode', 'sm rt-mode-seg') +
              '<div id="rt-mode-desc" class="rt-mode-desc">' + esc(MODE_DESC.assist) + '</div>' +
            '</div>' +

            '<div class="rt-pol-sec">' +
              '<span class="rt-pol-label">选号策略</span>' +
              '<div class="rt-strategy-group" role="radiogroup" aria-label="选号策略">' +
                STRATEGY_META.map(s =>
                  '<button type="button" class="rt-strategy-opt' + (s.id === rt.draftStrategy ? ' active' : '') + '" data-rt-strat="' + s.id + '">' +
                    strategyMarkSvg(s.dots) + '<span>' + esc(s.label) + '</span>' +
                  '</button>'
                ).join('') +
              '</div>' +
            '</div>' +

            '<div class="rt-pol-sec">' +
              '<span class="rt-pol-label">监控池与窗口</span>' +
              '<div class="rt-pol-subgrid">' +
                segHtml([
                  { id: 'gemini', label: 'Gemini' },
                  { id: 'thirdParty', label: 'Claude·GPT' },
                  { id: 'any', label: '全部' }
                ], rt.draftPool, 'data-rt-pool', 'sm') +
                segHtml([
                  { id: 'both', label: '5H + 7D' },
                  { id: '5h', label: '5H' },
                  { id: '7d', label: '7D' }
                ], rt.draftWindow, 'data-rt-win', 'sm') +
              '</div>' +
            '</div>' +

            '<div class="rt-pol-sec">' +
              '<span class="rt-pol-label">触发阈值与保护</span>' +
              '<div class="rt-num-row">' +
                '<label for="rt-pol-threshold">切换阈值 (%)<small>余量不高于此值触发</small></label>' +
                '<input id="rt-pol-threshold" class="cx-input rt-num-input" type="number" min="1" max="95" step="1" value="10">' +
              '</div>' +
              '<div class="rt-num-row">' +
                '<label for="rt-pol-dwell">最短驻留 (分钟)<small>切入后停留保护时长</small></label>' +
                '<input id="rt-pol-dwell" class="cx-input rt-num-input" type="number" min="0" max="1440" step="1" value="15">' +
              '</div>' +
              '<div class="cx-field" style="margin-top:2px">' +
                '<label for="rt-pol-tags" style="font-size:12px;color:var(--text-secondary)">排除标签（逗号或空格分隔）</label>' +
                '<input id="rt-pol-tags" class="cx-input sm" type="text" placeholder="例如：备用, 个人">' +
              '</div>' +
            '</div>' +

            '<div class="rt-pol-sec">' +
              '<div class="rt-toggle-row">' +
                '<div class="rt-toggle-copy"><strong>忙碌时自动预约</strong><span>存在运行中 agy 进程时先预约，退出后自动切号</span></div>' +
                '<label class="cx-switch"><input id="rt-pol-defer" type="checkbox" checked><i></i></label>' +
              '</div>' +
            '</div>' +

            '<div class="rt-pol-sec">' +
              '<div class="rt-toggle-row">' +
                '<div class="rt-toggle-copy"><strong>后台自动巡检</strong><span>按设定周期自动刷新账号池额度</span></div>' +
                '<label class="cx-switch"><input id="rt-pol-ar-enabled" type="checkbox" checked><i></i></label>' +
              '</div>' +
              '<div id="rt-ar-fields" class="rt-ar-fields">' +
                '<div class="rt-num-row">' +
                  '<label for="rt-pol-ar-active">当前账号刷新 (分)</label>' +
                  '<input id="rt-pol-ar-active" class="cx-input rt-num-input" type="number" min="5" max="240" step="1" value="10">' +
                '</div>' +
                '<div class="rt-num-row">' +
                  '<label for="rt-pol-ar-all">其余账号刷新 (分)</label>' +
                  '<input id="rt-pol-ar-all" class="cx-input rt-num-input" type="number" min="15" max="1440" step="1" value="60">' +
                '</div>' +
              '</div>' +
            '</div>' +

            '<div class="rt-pol-foot">' +
              '<span id="rt-policy-dirty" class="rt-dirty-indicator"><span class="cx-dot ok"></span>已与当前生效策略同步</span>' +
              '<div class="rt-pol-actions">' +
                '<button id="rt-policy-reset" class="cx-btn sm ghost" type="button" disabled>还原</button>' +
                '<button id="rt-policy-save" class="cx-btn sm" type="submit" disabled>保存策略</button>' +
              '</div>' +
            '</div>' +
          '</form>' +

          '<div id="rt-pol-summary" class="rt-pol-summary"></div>' +
        '</aside>' +
      '</div>';

    byId('rt-run-now').onclick = e => withBusy(e.currentTarget, async () => {
      try {
        const res = await post('/api/routing/run', {});
        if (res.overview) setData('overview', res.overview);
        setData('routing', res);
        await Promise.all([loadHistory(), loadFleet(), load('alerts', { force: true })]);
        toast('已完成一次路由评估。', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    }, '评估中…');

    byId('rt-refresh-all').onclick = () => void runRefreshAllQuotas();

    const form = byId('rt-policy-form');
    form.addEventListener('input', () => { updateAutoRefreshFieldsState(); updateDirtyUI(); });
    form.addEventListener('change', () => { updateAutoRefreshFieldsState(); updateDirtyUI(); });

    byId('rt-policy-reset').onclick = () => {
      rt.policyDirty = false;
      syncPolicyForm({ force: true });
    };

    form.onsubmit = e => {
      e.preventDefault();
      const saveBtn = byId('rt-policy-save');
      const payload = readPolicyForm();
      void withBusy(saveBtn, async () => {
        try {
          const next = await post('/api/routing/policy', payload);
          rt.policyDirty = false;
          setData('routing', next);
          syncPolicyForm({ force: true });
          void loadHistory();
          toast('调度策略已保存并生效。', 'success');
        } catch (err) {
          toast(err.message, 'error');
        }
      }, '保存中…');
    };

    root.addEventListener('click', e => {
      const mBtn = e.target.closest('[data-rt-mode]');
      if (mBtn) {
        rt.draftMode = mBtn.dataset.rtMode;
        setActiveIn(root, 'data-rt-mode', rt.draftMode);
        setText('rt-mode-desc', MODE_DESC[rt.draftMode] || MODE_DESC.assist);
        updateDirtyUI();
        return;
      }
      const sBtn = e.target.closest('[data-rt-strat]');
      if (sBtn) {
        rt.draftStrategy = sBtn.dataset.rtStrat;
        setActiveIn(root, 'data-rt-strat', rt.draftStrategy);
        updateDirtyUI();
        return;
      }
      const pBtn = e.target.closest('[data-rt-pool]');
      if (pBtn) {
        rt.draftPool = pBtn.dataset.rtPool;
        setActiveIn(root, 'data-rt-pool', rt.draftPool);
        updateDirtyUI();
        return;
      }
      const wBtn = e.target.closest('[data-rt-win]');
      if (wBtn) {
        rt.draftWindow = wBtn.dataset.rtWin;
        setActiveIn(root, 'data-rt-win', rt.draftWindow);
        updateDirtyUI();
        return;
      }
      const spanBtn = e.target.closest('[data-rt-span]');
      if (spanBtn) {
        rt.tlSpan = Number(spanBtn.dataset.rtSpan) || 24;
        localStorage.setItem('agy-console-routing-span', String(rt.tlSpan));
        setActiveIn(root, 'data-rt-span', rt.tlSpan);
        renderTimeline();
        return;
      }
      const htab = e.target.closest('[data-rt-htab]');
      if (htab) {
        rt.histTab = htab.dataset.rtHtab;
        renderHistory();
        return;
      }
      const prioBtn = e.target.closest('[data-rt-prio]');
      if (prioBtn) {
        e.stopPropagation();
        void stepAccountPriority(prioBtn.dataset.id, prioBtn.dataset.rtPrio, prioBtn);
        return;
      }
      const cancelBtn = e.target.closest('[data-rt-cancel]');
      if (cancelBtn) {
        e.stopPropagation();
        void actions.cancelPending(cancelBtn).then(() => loadHistory());
        return;
      }
      const swBtn = e.target.closest('[data-rt-switch]');
      if (swBtn) {
        e.stopPropagation();
        const id = swBtn.dataset.rtSwitch;
        const reason = state.data.routing?.decision?.reason || '调度页手动切换';
        void actions.schedule(id, { btn: swBtn, reason }).then(() => loadHistory());
      }
    });
  }

  const reloadExtrasSoon = debounce(() => {
    if (state.page === 'routing') {
      void loadHistory();
      void loadFleet();
    }
  }, 500);

  bus.on('data:routing', () => {
    if (state.page !== 'routing') return;
    renderSubtitle();
    renderPendingBanner();
    renderLadder();
    renderBusy();
    syncPolicyForm();
    renderHistory();
  });

  bus.on('data:overview', () => {
    if (state.page !== 'routing') return;
    renderSubtitle();
    renderPendingBanner();
    renderLadder();
    renderBusy();
    renderHistory();
    void loadFleet();
  });

  bus.on('header:refresh', p => {
    if (p === 'routing') void refreshPage();
  });

  bus.on('sse:routing-changed', reloadExtrasSoon);
  bus.on('sse:accounts-changed', reloadExtrasSoon);

  bus.on('mask', () => {
    if (state.page !== 'routing') return;
    renderSubtitle();
    renderPendingBanner();
    renderLadder();
    renderTimeline();
    renderHistory();
  });

  registerCommands([
    {
      id: 'rt-run-now',
      title: '立即执行路由评估',
      hint: '调度 · 刷新并评估切换',
      run: async () => {
        navigate('routing');
        try {
          const res = await post('/api/routing/run', {});
          if (res.overview) setData('overview', res.overview);
          setData('routing', res);
          toast('已完成一次路由评估。', 'success');
        } catch (err) { toast(err.message, 'error'); }
      }
    }
  ]);

  definePage('routing', {
    title: '智能路由与配额编排',
    group: '凭证与调度',
    mount,
    show() {
      renderSubtitle();
      renderPendingBanner();
      renderLadder();
      renderBusy();
      syncPolicyForm();
      renderTimeline();
      renderHistory();
      void load('routing', { force: true });
      void load('overview');
      void loadFleet();
      void loadHistory();
    }
  });
})();
