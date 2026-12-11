/* ==========================================================================
   系统运行与偏好设置页（System）
   ========================================================================== */
(() => {
  const TABS = [
    { id: 'runtime', label: '运行与诊断' },
    { id: 'terminal', label: '终端命令参考' },
    { id: 'settings', label: '上下文查看器设置' },
    { id: 'appearance', label: '外观与偏好' }
  ];
  const THEME_CARDS = [
    { id: 'light', title: '羊皮纸', code: 'light', desc: '骨白羊皮纸底色搭配普鲁士蓝强调，长时间浏览柔和护眼。' },
    { id: 'white', title: '纯白', code: 'white', desc: '高对比清爽纯白画布，轮廓分明，适合明亮办公环境。' },
    { id: 'dark', title: '墨色深色', code: 'dark', desc: '深墨暗面搭配浅普鲁士蓝，夜间巡检终端与日志更舒适。' }
  ];
  const INVENTORY_KINDS = ['plugin', 'mcp', 'agent', 'conversations', 'remote-control', 'changelog'];
  const CMD_TARGET = { plugins: 'plugin', agents: 'agent' };
  const NATIVE_SHADOW_STYLE = ':host{display:block;width:100%;height:100%;overflow:auto;--ag-ns-accent:var(--primary-color,#0e3f66);--ag-ns-bg-content:var(--bg-primary,#fbfaf6)}.ag-ns-page{margin:0 auto;max-width:1180px;padding:18px 22px}.ag-ns-title{font-size:18px}.ag-ns-card{border-radius:12px;box-shadow:none}.ag-ns-row-title{font-size:14px}.ag-ns-row-desc{font-size:12px}@media(max-width:620px){:host{height:auto}.ag-ns-page{padding:12px}}';

  const sys = {
    root: null,
    tab: 'runtime',
    diag: null,
    runtime: null,
    systemInfo: null,
    statusInfo: null,
    terminalData: null,
    terminalCommand: 'conversations',
    terminalQuery: '',
    terminalSerial: 0,
    nativeController: null,
    nativeScriptPromise: null,
    lastNativeProbe: 0,
    pendingNativeTarget: null,
    timer: null,
    badgeProbed: false
  };

  /* ---------- 1. 页头与侧栏徽标 ---------- */
  function updateSystemBadge(diag) {
    const badge = byId('nav-badge-system');
    if (!badge) return;
    const checks = Array.isArray(diag?.checks) ? diag.checks : [];
    const issues = checks.filter(c => !c.ok);
    if (!issues.length) {
      badge.hidden = true;
      badge.textContent = '';
      return;
    }
    const hardFail = issues.some(c => !c.warnOnly);
    badge.hidden = false;
    badge.textContent = String(issues.length);
    badge.className = 'nav-badge ' + (hardFail ? 'danger' : 'warn');
  }

  function updateSubtitle() {
    const el = sys.root?.querySelector('[data-subtitle]');
    if (!el) return;
    const rt = sys.runtime || sys.diag?.runtime;
    const checks = sys.diag?.checks || [];
    if (!rt && !checks.length) {
      el.textContent = '查看本机 agy 运行状态、切号进程锁、终端命令清单与界面偏好。';
      return;
    }
    const okN = checks.filter(c => c.ok).length;
    const failN = checks.filter(c => !c.ok && !c.warnOnly).length;
    const warnN = checks.filter(c => !c.ok && c.warnOnly).length;
    const diagPart = checks.length
      ? (failN ? failN + ' 项检查异常' : warnN ? okN + '/' + checks.length + ' 项正常（' + warnN + ' 项留意）' : '全部 ' + checks.length + ' 项诊断正常')
      : '';
    const verPart = rt?.version ? 'agy v' + rt.version : 'agy 版本未知';
    const procs = mergedProcesses();
    const procPart = procs.length ? procs.length + ' 个进程占着切号锁' : '当前无阻塞进程';
    el.textContent = [diagPart, verPart, procPart].filter(Boolean).join(' · ') + '。';
  }

  /* ---------- 2. 运行与诊断（诊断 + 进程 + 启动链与路径） ---------- */
  async function loadStatusInfo() {
    try {
      const res = await fetch('/api/status');
      if (res.ok) sys.statusInfo = await res.json();
    } catch {}
    renderLanInfo();
  }

  async function loadRuntimeTab(silent = false) {
    const [diagRes, rtRes, sysRes] = await Promise.allSettled([
      api('/api/health/diagnostics'),
      api('/api/runtime'),
      api('/api/system'),
      loadStatusInfo()
    ]);
    if (diagRes.status === 'fulfilled') {
      sys.diag = diagRes.value;
      updateSystemBadge(sys.diag);
    }
    if (rtRes.status === 'fulfilled') sys.runtime = rtRes.value;
    else if (sys.diag?.runtime) sys.runtime = sys.diag.runtime;
    if (sysRes.status === 'fulfilled') sys.systemInfo = sysRes.value;
    else if (sys.diag?.system) sys.systemInfo = sys.diag.system;

    if (!silent && diagRes.status === 'rejected' && rtRes.status === 'rejected') {
      toast(rtRes.reason?.message || '读取系统运行状态失败。', 'error');
    }
    renderRuntimeTab();
    updateSubtitle();
  }

  function mergedProcesses() {
    const rtProcs = Array.isArray(sys.runtime?.processes) ? sys.runtime.processes : [];
    const busyList = Array.isArray(state.data.routing?.busy?.processes) ? state.data.routing.busy.processes : [];
    const byPid = new Map();
    for (const bp of busyList) {
      if (bp && bp.pid != null) byPid.set(Number(bp.pid), bp);
    }
    const seen = new Set();
    const out = [];
    for (const p of rtProcs) {
      const pid = Number(p.pid);
      seen.add(pid);
      const b = byPid.get(pid);
      out.push({
        pid: p.pid,
        name: p.name || b?.name || 'agy',
        cwd: p.cwd || b?.cwd || '',
        command: p.command || p.cmdline || p.name || '',
        cpu: p.cpu ?? null,
        mem: p.mem ?? p.memory ?? null,
        elapsed: p.elapsed ?? null,
        session: b?.session || null,
        idleMinutes: b?.idleMinutes ?? null
      });
    }
    for (const b of busyList) {
      const pid = Number(b?.pid);
      if (!pid || seen.has(pid)) continue;
      out.push({
        pid: b.pid,
        name: b.name || 'agy',
        cwd: b.cwd || '',
        command: b.name || 'agy',
        cpu: null,
        mem: null,
        elapsed: null,
        session: b.session || null,
        idleMinutes: b.idleMinutes ?? null
      });
    }
    return out;
  }

  function renderRuntimeTab() {
    const strip = byId('sys-rt-strip');
    if (!strip) return;
    const rt = sys.runtime;
    const info = sys.systemInfo;
    const st = sys.statusInfo;
    const diag = sys.diag;
    const procs = mergedProcesses();
    const checks = Array.isArray(diag?.checks) ? diag.checks : [];
    const okCount = checks.filter(c => c.ok).length;
    const failCount = checks.filter(c => !c.ok && !c.warnOnly).length;
    const warnCount = checks.filter(c => !c.ok && c.warnOnly).length;

    const uptimeVal = info?.uptimeSeconds != null ? fmt.dur(info.uptimeSeconds * 1000) : '在线';
    const listenSub = st?.port ? (st.host || '127.0.0.1') + ':' + st.port + (info?.panelVersion ? ' · v' + info.panelVersion : '') : (info?.panelVersion ? '管理台 v' + info.panelVersion : '正在读取监听端口');
    const procTone = procs.length > 0 ? 'tone-warn' : 'tone-ok';
    const sseTone = failCount > 0 ? 'tone-bad' : (!state.sseConnected || warnCount > 0) ? 'tone-warn' : 'tone-ok';

    strip.innerHTML =
      '<article class="cx-stat tone-primary">' +
        '<span class="cx-stat-label">服务运行与监听</span>' +
        '<strong class="cx-stat-value sm">' + esc(uptimeVal) + '</strong>' +
        '<span class="cx-stat-sub mono" title="' + esc(listenSub) + '">' + esc(listenSub) + '</span>' +
      '</article>' +
      '<article class="cx-stat ' + procTone + '">' +
        '<span class="cx-stat-label">活跃 agy 进程</span>' +
        '<strong class="cx-stat-value">' + esc(procs.length) + '</strong>' +
        '<span class="cx-stat-sub">' + (procs.length ? '存在运行进程 · 切号已锁定' : '切号锁空闲 · 可直接切号') + '</span>' +
      '</article>' +
      '<article class="cx-stat tone-primary">' +
        '<span class="cx-stat-label">本机 CLI 与适配</span>' +
        '<strong class="cx-stat-value sm" title="' + esc(rt?.version || '') + '">' + esc(rt?.version ? 'v' + rt.version : '未检测') + '</strong>' +
        '<span class="cx-stat-sub">' + (rt ? (rt.adapter?.statusLineConfigured ? '状态栏已接入' : rt.adapter?.isAdapted ? '已适配（状态栏未配置）' : '未适配') : '正在探测') + '</span>' +
      '</article>' +
      '<article class="cx-stat ' + sseTone + '">' +
        '<span class="cx-stat-label">实时连接与诊断</span>' +
        '<strong class="cx-stat-value sm">' + (state.sseConnected ? 'SSE 在线' : '重连中') + '</strong>' +
        '<span class="cx-stat-sub">' + (checks.length
          ? esc(okCount + '/' + checks.length + ' 项通过') + (failCount ? ' · ' + failCount + ' 异常' : warnCount ? ' · ' + warnCount + ' 留意' : '')
          : '正在检查环境') + '</span>' +
      '</article>';

    /* 系统就绪诊断 */
    const diagHost = byId('sys-diag-list');
    const diagDesc = byId('sys-diag-desc');
    if (diagDesc) {
      if (!checks.length) diagDesc.textContent = '正在执行本机环境检查…';
      else if (failCount) diagDesc.textContent = '发现 ' + failCount + ' 项异常，建议按下方说明排查后再使用。';
      else if (warnCount) diagDesc.textContent = '核心环境正常，有 ' + warnCount + ' 项状态值得留意。';
      else diagDesc.textContent = '全部 ' + checks.length + ' 项本机环境与凭据检查已通过' + (diag?.checkedAt ? '（' + fmt.clock(diag.checkedAt) + '）' : '') + '。';
    }
    if (diagHost) {
      if (!checks.length) {
        diagHost.innerHTML = '<div class="cx-empty sm">暂未获取到诊断数据。</div>';
      } else {
        diagHost.innerHTML = '<div class="cx-list">' + checks.map(c => {
          const tone = c.ok ? 'ok' : (c.warnOnly ? 'warn' : 'bad');
          const label = c.ok ? '正常' : (c.warnOnly ? '留意' : '异常');
          return '<div class="cx-list-item sys-diag-row">' +
            '<span class="cx-dot ' + tone + '"></span>' +
            '<div class="sys-diag-main">' +
              '<div class="sys-diag-title">' + esc(c.label) + '</div>' +
              (c.detail ? '<div class="sys-diag-detail">' + esc(c.detail) + '</div>' : '') +
              (c.message && c.message !== c.detail ? '<div class="sys-diag-msg">' + esc(c.message) + '</div>' : '') +
            '</div>' +
            '<span class="cx-badge ' + tone + '">' + label + '</span>' +
          '</div>';
        }).join('') + '</div>';
      }
    }

    /* 运行中的 agy 进程 */
    const procHost = byId('sys-proc-card');
    const procDesc = byId('sys-proc-desc');
    if (procDesc) {
      procDesc.textContent = procs.length
        ? 'agy 进程共享同一个凭据文件，以下进程全部退出后才会放开切号锁。'
        : '当前没有运行中的 agy 进程，可以直接切换账号。';
    }
    if (procHost) {
      if (!procs.length) {
        procHost.innerHTML = '<div class="cx-empty sm"><strong>切号锁空闲</strong>当前没有正在运行的 agy 进程，可立即切换账号或执行更新。</div>';
      } else {
        const noteHtml =
          '<div class="cx-note warn sys-proc-note">' +
            '<span>当前有 ' + procs.length + ' 个 agy 进程运行中，直接切换会被安全拦截。可前往「路由调度」预约切换，进程退出后自动生效。</span>' +
            '<button type="button" class="cx-btn sm" data-route="routing">前往路由调度</button>' +
          '</div>';
        const rowsHtml = procs.map(p => {
          let sesHtml = '<span class="faint">未匹配到会话</span>';
          if (p.session && p.session.sessionId) {
            const title = p.session.title || p.session.shortId || String(p.session.sessionId).slice(0, 8);
            const idleStr = p.idleMinutes != null
              ? (p.idleMinutes === 0 ? '刚刚活跃' : '已空闲 ' + fmt.dur(p.idleMinutes * 60000))
              : '';
            sesHtml =
              '<button type="button" class="cx-link sys-session-link" data-open-session="' + esc(p.session.sessionId) + '" data-source="cli" title="' + esc(title) + '">' + esc(title) + '</button>' +
              (idleStr ? '<div class="cx-cell-sub">' + esc(idleStr) + '</div>' : '');
          }
          const resourceParts = [
            p.cpu != null ? 'CPU ' + p.cpu : '',
            p.mem != null ? 'MEM ' + p.mem : '',
            p.elapsed ? p.elapsed : ''
          ].filter(Boolean);
          return '<tr>' +
            '<td class="mono num"><strong>' + esc(p.pid) + '</strong></td>' +
            '<td><div class="mono">' + esc(p.name) + '</div>' + (resourceParts.length ? '<div class="cx-cell-sub mono">' + esc(resourceParts.join(' · ')) + '</div>' : '') + '</td>' +
            '<td><span class="mono sys-proc-cwd" title="' + esc(p.cwd || '') + '">' + esc(p.cwd || '—') + '</span></td>' +
            '<td>' + sesHtml + '</td>' +
            '<td><span class="mono faint sys-proc-cmd" title="' + esc(p.command || '') + '">' + esc(p.command || '—') + '</span></td>' +
          '</tr>';
        }).join('');
        procHost.innerHTML =
          noteHtml +
          '<div class="cx-table-wrap" style="margin-top:12px">' +
            '<table class="cx-table">' +
              '<thead><tr><th>PID</th><th>进程 / 资源</th><th>工作目录</th><th>关联会话</th><th>启动命令</th></tr></thead>' +
              '<tbody>' + rowsHtml + '</tbody>' +
            '</table>' +
          '</div>';
      }
    }

    /* 启动链与环境目录 */
    const chainHost = byId('sys-chain-kv');
    if (chainHost) {
      const uniqueChain = [...new Set(Array.isArray(rt?.adapter?.chain) ? rt.adapter.chain.filter(Boolean) : [])];
      const usedMem = info?.memory ? Math.max(0, (info.memory.totalBytes || 0) - (info.memory.freeBytes || 0)) : 0;
      const listenerStr = st?.port ? (st.host || '127.0.0.1') + ':' + st.port : location.host;
      const chainRows = [
        ['管理台版本', info?.panelVersion || '—', false],
        ['服务监听地址', listenerStr, true],
        ['Node.js / 平台', info ? info.nodeVersion + ' · ' + info.platform + ' / ' + info.arch : '—', false],
        ['主机与内存', info ? info.hostname + ' · ' + fmt.bytes(usedMem) + ' / ' + fmt.bytes(info.memory?.totalBytes) : '—', false],
        ['agy 可执行文件', rt?.executable || '未解析', Boolean(rt?.executable)],
        ['包装脚本路径', rt?.adapter?.proxyScript || '无', Boolean(rt?.adapter?.proxyScript)],
        ['适配器备份', rt?.adapter?.backupExists ? '存在备份' : '无', false],
        ['启动调用链', uniqueChain.join(' → ') || '直接运行', false]
      ];
      chainHost.innerHTML = chainRows.map(([k, v, copyable]) =>
        '<dt>' + esc(k) + '</dt><dd><span class="sys-kv-val"><code class="' + (copyable ? '' : 'muted') + '">' + esc(v) + '</code>' +
        (copyable ? '<button type="button" class="cx-icon-btn sm" data-sys-copy="' + esc(v) + '" title="复制" aria-label="复制 ' + esc(k) + '">' + icon('copy') + '</button>' : '') +
        '</span></dd>'
      ).join('');
    }

    const pathsHost = byId('sys-paths-kv');
    if (pathsHost) {
      const p = info?.paths || {};
      const pathRows = [
        ['用户主目录', p.homeDir],
        ['状态目录', p.stateDir],
        ['agy 数据目录', p.agCliDir],
        ['agy 配置文件', p.cliSettingsPath],
        ['当前登录凭据', p.tokenPath],
        ['多账号备份存储', p.accountStorePath]
      ];
      pathsHost.innerHTML = pathRows.map(([k, v]) =>
        '<dt>' + esc(k) + '</dt><dd><span class="sys-kv-val"><code>' + esc(v || '—') + '</code>' +
        (v ? '<button type="button" class="cx-icon-btn sm" data-sys-copy="' + esc(v) + '" title="复制路径" aria-label="复制 ' + esc(k) + '">' + icon('copy') + '</button>' : '') +
        '</span></dd>'
      ).join('');
    }
  }

  /* ---------- 3. 终端命令参考（/api/terminal*） ---------- */
  function escapeShellArg(val) {
    if (/^[a-zA-Z0-9_.,/:@=+-]+$/.test(val)) return val;
    return "'" + val.replaceAll("'", sys.terminalData?.shell === 'powershell' ? "''" : "'\\''") + "'";
  }

  function sessionStatusBadge(status) {
    const map = { active: ['活跃', 'ok'], started: ['已启动', 'info'], idle: ['空闲', 'warn'], stale: ['已归档', ''] };
    const [label, tone] = map[status] || [status || '未知', ''];
    return '<span class="cx-badge sm dot ' + tone + '">' + esc(label) + '</span>';
  }

  async function loadTerminal(force = false) {
    const req = ++sys.terminalSerial;
    try {
      const data = sys.terminalData && !force ? sys.terminalData : await api('/api/terminal' + (force ? '?refresh=1' : ''));
      if (sys.terminalSerial !== req) return;
      sys.terminalData = data;
      if (sys.terminalCommand && !data.commands.some(c => c.name === sys.terminalCommand)) {
        sys.terminalCommand = data.commands[0]?.name || '';
      }
      renderTerminalNav();
      await selectTerminalCommand(sys.terminalCommand, '');
    } catch (err) {
      const detail = byId('sys-term-detail');
      if (detail) detail.innerHTML = '<div class="cx-card-body"><div class="cx-empty sm"><strong>未能读取 agy 命令列表</strong>' + esc(err.message) + '</div></div>';
    }
  }

  function renderTerminalNav() {
    const listEl = byId('sys-term-list');
    if (!listEl) return;
    const q = sys.terminalQuery.trim().toLowerCase();
    const cmds = (sys.terminalData?.commands || []).filter(c => !q || (c.name + ' ' + c.description).toLowerCase().includes(q));
    const items = [];
    if (!q || '启动参数 global agy'.includes(q)) {
      items.push('<button type="button" class="sys-cmd-item" data-term-cmd="" aria-current="' + String(sys.terminalCommand === '') + '"><strong>启动参数</strong><span>agy 顶层选项与帮助</span></button>');
    }
    for (const c of cmds) {
      items.push('<button type="button" class="sys-cmd-item" data-term-cmd="' + esc(c.name) + '" title="' + esc(c.description) + '" aria-current="' + String(sys.terminalCommand === c.name) + '"><strong>' + esc(c.name) + '</strong><span>' + esc(c.description) + '</span></button>');
    }
    listEl.innerHTML = items.join('') || '<div class="cx-empty sm">没有匹配的命令</div>';
  }

  async function selectTerminalCommand(name, sub = '') {
    const ver = ++sys.terminalSerial;
    sys.terminalCommand = name;
    for (const btn of $$('[data-term-cmd]', sys.root)) {
      btn.setAttribute('aria-current', String(btn.dataset.termCmd === name));
    }
    const host = byId('sys-term-detail');
    if (!host) return;
    host.innerHTML = '<div class="cx-card-body"><div class="cx-empty sm">正在读取命令详情…</div></div>';
    try {
      const def = (sys.terminalData?.commands || []).find(c => c.name === name);
      const info = name
        ? await api('/api/terminal/help?name=' + encodeURIComponent(name) + '&sub=' + encodeURIComponent(sub))
        : { command: 'agy', help: String(sys.terminalData?.help || '').split('Available subcommands:')[0] };
      if (sys.terminalSerial !== ver) return;

      const subSelect = def?.actions?.length
        ? '<select id="sys-term-sub" class="cx-select sm" aria-label="选择子命令"><option value="">全部子命令</option>' +
            def.actions.map(a => '<option value="' + esc(a) + '"' + (a === sub ? ' selected' : '') + '>' + esc(a) + '</option>').join('') +
          '</select>'
        : '';

      host.innerHTML =
        '<div class="cx-card-head">' +
          '<div><h3 class="mono">' + esc(info.command) + '</h3>' + (def?.description ? '<p class="muted" style="font-size:13px;margin-top:2px">' + esc(def.description) + '</p>' : '') + '</div>' +
          '<div class="row wrap">' + subSelect + '<button id="sys-term-copy" class="cx-btn sm" type="button">' + icon('copy') + '复制命令</button></div>' +
        '</div>' +
        '<div class="cx-card-body sys-term-detail-body">' +
          '<div id="sys-term-res"></div>' +
          '<details class="sys-term-builder">' +
            '<summary>构造可复制的命令行</summary>' +
            '<div class="stack tight">' +
              '<textarea id="sys-term-args" class="cx-textarea code" rows="2" placeholder="每行填一个附加参数，自动做 Shell 转义"></textarea>' +
              '<pre id="sys-term-preview" class="sys-code-block"></pre>' +
              '<div><button id="sys-term-copy-full" class="cx-btn sm" type="button">' + icon('copy') + '复制完整命令</button></div>' +
            '</div>' +
          '</details>' +
          '<div class="stack tight">' +
            '<span class="cx-eyebrow bar">LOCAL HELP OUTPUT</span>' +
            '<pre id="sys-term-help" class="sys-code-block"></pre>' +
          '</div>' +
        '</div>';

      byId('sys-term-help').textContent = info.help || '';
      byId('sys-term-copy').onclick = () => void copyText(info.command, '已复制命令：' + info.command);
      const argsEl = byId('sys-term-args');
      const prevEl = byId('sys-term-preview');
      const syncPreview = () => {
        prevEl.textContent = [info.command, ...argsEl.value.split(/\r?\n/).filter(Boolean).map(escapeShellArg)].join(' ');
      };
      argsEl.oninput = syncPreview;
      syncPreview();
      byId('sys-term-copy-full').onclick = () => void copyText(prevEl.textContent, '完整命令已复制。');
      if (subSelect) {
        byId('sys-term-sub').onchange = e => void selectTerminalCommand(name, e.target.value);
      }

      const resHost = byId('sys-term-res');
      if (!name) {
        resHost.innerHTML = '<div class="cx-note">常用 <code>settings.json</code> 参数可以直接在「配置管理」页面可视化编辑并预览差异。<div style="margin-top:10px"><button class="cx-btn sm primary" type="button" data-route="models">前往配置管理</button></div></div>';
        return;
      }
      if (['models', 'usage', 'login'].includes(name)) {
        const map = { models: ['models', '配置管理'], usage: ['usage', '用量分析'], login: ['accounts', '账号凭据'] };
        const [dest, title] = map[name];
        resHost.innerHTML = '<div class="cx-note">该能力已集成到管理台可视化页面。<div style="margin-top:10px"><button class="cx-btn sm primary" type="button" data-route="' + dest + '">打开「' + title + '」</button></div></div>';
        return;
      }
      if (name === 'update' || name === 'logout') {
        const isLogout = name === 'logout';
        resHost.innerHTML = '<div class="cx-form-actions"><button id="sys-term-special" class="cx-btn ' + (isLogout ? 'danger' : 'primary') + '" type="button">' + (isLogout ? '退出当前 agy 登录' : '执行 agy update') + '</button></div>';
        byId('sys-term-special').onclick = async e => {
          const btn = e.currentTarget;
          const ok = await confirmAction({
            title: isLogout ? '退出当前 agy 登录' : '更新 agy CLI',
            message: isLogout
              ? '将在本机退出当前 agy 登录（若含刷新凭据会先自动备份到账号库）。请确认没有正在运行的 agy 进程。'
              : '将在本机执行 agy update。请确认没有正在运行的 agy 进程。',
            confirmText: isLogout ? '确认退出登录' : '开始更新',
            danger: isLogout
          });
          if (!ok) return;
          await withBusy(btn, async () => {
            try {
              const r = await post('/api/terminal/action', { kind: name, action: name });
              await refreshAll();
              toast(r.text || '操作已完成。', 'success');
            } catch (err) { toast(err.message, 'error'); }
          });
        };
        return;
      }

      const kind = CMD_TARGET[name] || name;
      if (!INVENTORY_KINDS.includes(kind)) return;
      resHost.innerHTML = '<div class="cx-empty sm">正在读取本机清单…</div>';
      const list = await api('/api/terminal/list?kind=' + encodeURIComponent(kind));
      if (sys.terminalSerial !== ver) return;
      renderTerminalResources(resHost, kind, list);
    } catch (err) {
      if (sys.terminalSerial === ver) {
        host.insertAdjacentHTML('beforeend', '<div class="cx-card-body"><p class="cx-error-text">' + esc(err.message) + '</p></div>');
      }
    }
  }

  function renderTerminalResources(target, kind, list) {
    if (Array.isArray(list.items)) {
      const itemsHtml = list.items.length
        ? '<div class="cx-card"><div class="cx-list">' + list.items.map(row => {
            const ops = row.enabled === null ? ['enable', 'disable'] : [row.enabled ? 'disable' : 'enable'];
            ops.push(kind === 'mcp' ? 'remove' : 'uninstall');
            const stBadge = row.enabled === true ? '<span class="cx-badge ok sm">已启用</span>' : row.enabled === false ? '<span class="cx-badge sm">已停用</span>' : '';
            const opLabel = { enable: '启用', disable: '停用', remove: '移除', uninstall: '卸载' };
            return '<div class="cx-list-item">' +
              '<div class="grow row wrap" style="gap:8px">' +
                '<strong class="mono">' + esc(row.name) + '</strong>' +
                (row.type ? '<span class="cx-tag">' + esc(row.type) + '</span>' : '') +
                (row.version ? '<span class="faint mono" style="font-size:12px">' + esc(row.version) + '</span>' : '') +
                stBadge +
              '</div>' +
              '<div class="row">' +
                ops.map(a => '<button type="button" class="cx-btn sm ' + (['remove', 'uninstall'].includes(a) ? 'danger' : '') + '" data-term-op="' + a + '" data-name="' + esc(row.name) + '">' + opLabel[a] + '</button>').join('') +
              '</div>' +
            '</div>';
          }).join('') + '</div></div>'
        : '<div class="cx-note">本机尚未配置' + (kind === 'mcp' ? ' MCP 服务。' : '插件。') + '</div>';

      const formHtml = kind === 'mcp'
        ? '<form id="sys-res-create" class="sys-res-create"><input name="name" class="cx-input" required placeholder="MCP 服务名称"><input name="endpoint" class="cx-input" type="url" required placeholder="https://example.com/mcp"><button class="cx-btn primary" type="submit">添加 HTTP 服务</button></form>'
        : '<form id="sys-res-create" class="sys-res-create"><input name="name" class="cx-input" required placeholder="插件名 或 插件名@市场名"><button class="cx-btn primary" type="submit">安装插件</button></form>';

      target.innerHTML = '<div class="stack tight">' + itemsHtml + formHtml + '</div>';
      const form = byId('sys-res-create');
      form.onsubmit = async e => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(form));
        const ok = await confirmAction({
          title: kind === 'mcp' ? '添加 MCP 服务' : '安装插件',
          message: '确认提交此项本机配置变更？',
          confirmText: '确认提交'
        });
        if (!ok) return;
        const submitBtn = form.querySelector('button[type="submit"]');
        await withBusy(submitBtn, async () => {
          try {
            await post('/api/terminal/action', { kind, action: kind === 'mcp' ? 'add' : 'install', ...fd });
            toast('本机清单已更新。', 'success');
            await selectTerminalCommand(kind);
          } catch (err) { toast(err.message, 'error'); }
        });
      };
    } else if (kind === 'conversations' && Array.isArray(list.conversations) && list.conversations.length) {
      const headline = String(list.text || '').split(/\r?\n/)[0] || ('共 ' + list.conversations.length + ' 条会话');
      const rowsHtml = list.conversations.map(c => {
        const title = c.title !== '(untitled)' ? c.title : (c.isSubagent && c.parentTitle ? c.parentTitle : '未命名会话');
        const subTag = c.isSubagent ? '<span class="cx-tag" style="margin-right:6px">子代理</span>' : '';
        return '<tr>' +
          '<td><div class="cx-cell-title" title="' + esc(title) + '">' + subTag + esc(title) + '</div>' +
            '<div class="cx-cell-sub mono" title="' + esc(c.cwd || '') + '">' + esc(c.id.slice(0, 8)) + (c.cwd ? ' · ' + esc(c.cwd) : '') + '</div></td>' +
          '<td class="mono num">' + esc(c.size) + '</td>' +
          '<td class="mono num">' + esc(c.modified) + '</td>' +
          '<td>' + sessionStatusBadge(c.status) + '</td>' +
          '<td class="r"><div class="row" style="justify-content:flex-end">' +
            '<button class="cx-btn sm" type="button" data-open-session="' + esc(c.id) + '" data-source="cli">检查</button>' +
            '<button class="cx-btn sm" type="button" data-conv-op="compact" data-conv-id="' + esc(c.id) + '">压缩</button>' +
            '<button class="cx-btn sm" type="button" data-conv-op="undo" data-conv-id="' + esc(c.id) + '">还原</button>' +
            '<button class="cx-btn sm danger" type="button" data-conv-op="clean" data-conv-id="' + esc(c.id) + '">清理</button>' +
          '</div></td>' +
        '</tr>';
      }).join('');
      target.innerHTML =
        '<div class="stack tight">' +
          '<span class="faint" style="font-size:12.5px">' + esc(headline) + '（按最近修改倒序，已关联本地标题与目录）</span>' +
          '<div class="sys-conv-wrap"><table class="cx-table"><thead><tr><th>标题与目录</th><th>大小</th><th>修改时间</th><th>状态</th><th class="r">操作</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div>' +
        '</div>';
    } else if (kind === 'remote-control') {
      const running = /running|active|online/i.test(list.text || '');
      target.innerHTML =
        '<div class="cx-card"><div class="cx-list"><div class="cx-list-item">' +
          '<div class="grow row"><span>守护进程状态</span><span class="cx-badge ' + (running ? 'ok' : '') + '">' + esc(list.text || '未知') + '</span></div>' +
          '<div class="row"><button type="button" class="cx-btn sm primary" data-term-op="start">启动</button><button type="button" class="cx-btn sm danger" data-term-op="stop">停止</button></div>' +
        '</div></div></div>';
    } else {
      target.innerHTML = '<pre class="sys-code-block">' + esc(list.text || '暂无记录') + '</pre>';
    }

    target.onclick = async e => {
      const btn = e.target.closest('button[data-conv-op], button[data-term-op]');
      if (!btn) return;
      await withBusy(btn, async () => {
        try {
          if (btn.dataset.convOp) {
            const act = btn.dataset.convOp;
            const cid = btn.dataset.convId;
            const preview = await post('/api/terminal/action', { kind, action: act, name: cid });
            const ok = await confirmAction({
              title: act === 'clean' ? '确认清理会话' : act === 'undo' ? '确认还原压缩' : '确认压缩会话',
              message: '请核对以下模拟执行结果后确认：',
              detail: preview.text || '',
              confirmText: act === 'clean' ? '执行清理' : '确认执行',
              danger: act === 'clean'
            });
            if (!ok) return;
            await post('/api/terminal/action', { kind, action: act, name: cid, apply: true });
          } else {
            const act = btn.dataset.termOp;
            const nm = btn.dataset.name || '';
            const label = btn.textContent.trim();
            const ok = await confirmAction({
              title: label + (nm ? ' · ' + nm : ''),
              message: '确认在本机执行该终端操作？',
              confirmText: label,
              danger: ['remove', 'uninstall', 'stop'].includes(act)
            });
            if (!ok) return;
            await post('/api/terminal/action', { kind, action: act, name: nm || undefined });
          }
          toast('操作已完成。', 'success');
          await selectTerminalCommand(kind);
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    };
  }

  /* ---------- 4. 原生上下文查看器设置（#native-region 桥接） ---------- */
  function setNativeStatus(msg, isError = false) {
    const el = byId('sys-native-status');
    if (!el) return;
    el.textContent = msg;
    el.className = isError ? 'cx-error-text' : 'muted';
  }

  function syncNativeHostTheme(theme) {
    const host = byId('native-region')?.firstElementChild;
    if (!host) return;
    const tone = theme === 'dark' ? 'dark' : 'light';
    host.dataset.theme = tone;
    host.dataset.panelTone = tone;
  }

  async function exportSessionQuick(sessionId) {
    try {
      const res = await post('/api/sessions/export', { sessionId, format: 'md' });
      downloadText(res.suggestedFilename || ('session-' + String(sessionId).slice(0, 8) + '.md'), res.content || '', 'text/markdown;charset=utf-8');
      toast('会话已导出。', 'success');
    } catch (err) { toast(err.message, 'error'); }
  }

  async function invokeNative(route, body = {}) {
    try {
      const res = await post('/api/native' + route, body);
      if (res.ok === false && state.page === 'system' && sys.tab === 'settings') {
        setNativeStatus(res.error || '操作未完成。', true);
      }
      return res;
    } catch (err) {
      if (state.page === 'system' && sys.tab === 'settings' && !/(?:status|state|info|overview|scan|history|turn-state)$/.test(route)) {
        setNativeStatus(err.message, true);
      }
      return { ok: false, supported: false, error: err.message };
    }
  }

  const nativeSurface = {
    get region() { return byId('native-region'); },
    bind(ctrl) { sys.nativeController = ctrl; },
    present(host, nativePage, subpage) {
      const root = host.shadowRoot;
      if (root && !root.getElementById('management-theme')) {
        const s = document.createElement('style');
        s.id = 'management-theme';
        s.textContent = NATIVE_SHADOW_STYLE;
        root.append(s);
      }
      const tone = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
      host.dataset.theme = tone;
      host.dataset.panelTone = tone;
      if (state.page === 'system' && sys.tab === 'settings') {
        const nextSub = nativePage === 'accounts'
          ? 'native-accounts'
          : nativePage === 'composer-glow'
            ? 'glow'
            : nativePage === 'compaction'
              ? 'progress'
              : (subpage || '');
        if ((state.params.sub || '') !== nextSub) {
          setParams({ tab: 'settings', sub: nextSub || undefined });
        }
      }
    },
    handleAccountAction(name, payload) {
      if (!['switchAccount', 'addAccount', 'openSupport'].includes(name)) return false;
      if (name === 'openSupport') {
        window.open('https://antigravity.google/support', '_blank', 'noopener');
        return true;
      }
      void (async () => {
        if (name === 'switchAccount') {
          const ok = await confirmAction({
            title: '切换账号',
            message: '确认切换登录到此账号？',
            confirmText: '确认切换'
          });
          if (!ok) return;
        }
        try {
          const res = await invokeNative('/accounts-action', name === 'switchAccount'
            ? { action: 'switch', email: payload.email }
            : { action: 'oauth_login' });
          if (!res.ok) throw new Error(res.error);
          await sys.nativeController?.refreshAccounts?.();
          void load('overview', { force: true });
          toast(res.message || '操作已完成。', 'success');
        } catch (err) {
          setNativeStatus(err.message, true);
          toast(err.message, 'error');
        }
      })();
      return true;
    },
    handleNativeAction(name, payload) {
      const routeMap = {
        openAccountsTab: () => navigate('accounts'),
        openQuotaBoard: () => navigate('accounts'),
        openTokensBoard: () => navigate('usage'),
        openCompactionProgress: () => navigate('system', { tab: 'settings', sub: 'progress' }),
        openRight: () => navigate('overview'),
        openPage: () => navigate('overview')
      };
      if (routeMap[name]) { routeMap[name](); return true; }
      if (name === 'openColorPicker' && payload?.colorKey) {
        const val = byId('native-region')?.firstElementChild?.shadowRoot
          ?.querySelector('[data-ag-ns-color="' + CSS.escape(payload.colorKey) + '"]')?.style.backgroundColor;
        const { el, close } = openDialog({
          title: payload.label || '自定义颜色',
          size: 'sm',
          body:
            '<div class="cx-field"><label for="sys-native-color">选择颜色</label><input id="sys-native-color" type="color" style="height:44px;width:100%;border:1px solid var(--border-primary);border-radius:var(--radius-md);background:var(--bg-primary);padding:4px;outline:none;box-shadow:none"></div>' +
            '<div class="cx-dialog-actions"><button id="sys-native-color-cancel" type="button" class="cx-btn">取消</button><button id="sys-native-color-save" type="button" class="cx-btn primary">应用颜色</button></div>'
        });
        const colorInput = $('#sys-native-color', el);
        const rgb = val?.match(/\d+/g);
        if (rgb?.length >= 3) {
          colorInput.value = '#' + rgb.slice(0, 3).map(x => Number(x).toString(16).padStart(2, '0')).join('');
        }
        $('#sys-native-color-cancel', el).onclick = close;
        $('#sys-native-color-save', el).onclick = () => {
          sys.nativeController?.changeColor?.(payload.colorKey, colorInput.value);
          sys.nativeController?.sync?.();
          close();
        };
        return true;
      }
      if (name === 'openExternal') { window.open(location.origin + '/#overview', '_blank', 'noopener'); return true; }
      if (name === 'exportSession') {
        if (payload?.sessionId) void exportSessionQuick(payload.sessionId);
        else navigate('sessions');
        return true;
      }
      if (name === 'copyUrl') { void copyText(location.origin + '/#overview', '管理台地址已复制。'); return true; }
      if (name === 'showToast') { toast(payload?.message || '已保存。', 'success'); return true; }
      if (name === 'openReleasePage') { window.open('https://github.com/elviscjn-cjn/antigravity-context-viewer/releases', '_blank', 'noopener'); return true; }
      return false;
    }
  };

  async function loadNativeBundle(forceProbe = false) {
    if (!sys.nativeScriptPromise || forceProbe || Date.now() - sys.lastNativeProbe > 10000) {
      const info = await post('/api/native/runtime-info');
      sys.lastNativeProbe = Date.now();
      const tag = byId('sys-native-conn');
      if (tag) {
        tag.textContent = info.desktopConnected ? '桌面客户端已连接' : '独立模式';
        tag.className = 'cx-badge ' + (info.desktopConnected ? 'ok' : '');
      }
      setNativeStatus(info.desktopConnected
        ? '已连接到 Antigravity 桌面客户端。'
        : '共享设置可直接保存；桌面窗口操作将在客户端连接后自动启用。');
      const caps = {
        applyUpdate: info.desktopConnected,
        hostTheme: info.desktopConnected,
        restartHost: info.desktopConnected,
        launcher: info.desktopConnected,
        cloudCodeContextProxy: info.desktopConnected,
        enhance: info.desktopConnected,
        contextUnlock: info.desktopConnected
      };
      if (!sys.nativeScriptPromise) {
        window.__AGContextMeterHostTransport = {
          backendSource: 'cli-management',
          capabilities: {
            ...caps,
            embedMode: 'management',
            nativeSettings: true,
            nativeTitlebar: false,
            scan: false,
            turnState: false,
            recordCalls: false,
            tokenHistory: false,
            sessionTimeline: false,
            nextPrompt: false,
            accountAutoSwitch: false,
            quota: false,
            settings: true,
            accounts: true,
            checkUpdate: true,
            launchCli: false,
            pluginState: false,
            hotReload: false,
            modules: true,
            hostInstallPath: true,
            hostGuard: true,
            autoguard: true,
            rehydrate: true
          },
          managementSurface: nativeSurface,
          invoke: invokeNative,
          getActiveRoute: () => null
        };
        const loadJs = src => new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = src;
          s.onload = resolve;
          s.onerror = () => reject(new Error('无法加载原生设置脚本。'));
          document.head.append(s);
        });
        sys.nativeScriptPromise = loadJs('/assets/native-core.js')
          .then(() => loadJs('/assets/native-renderer.js'))
          .then(() => { if (!sys.nativeController) throw new Error('原生设置初始化失败。'); })
          .catch(err => { sys.nativeScriptPromise = null; throw err; });
      } else if (window.__AGContextMeterHostTransport?.capabilities) {
        Object.assign(window.__AGContextMeterHostTransport.capabilities, caps);
      }
    }
    await sys.nativeScriptPromise;
  }

  async function openNative(sub = null, forceProbe = false) {
    try {
      await loadNativeBundle(forceProbe);
      if (state.page !== 'system' || sys.tab !== 'settings') return;
      const cleanSub = sub ? String(sub).replace(/^settings\//, '').trim() : '';
      const pageName = cleanSub === 'native-accounts'
        ? 'accounts'
        : cleanSub === 'glow'
          ? 'composer-glow'
          : cleanSub === 'progress'
            ? 'compaction'
            : 'settings';
      const target = sys.pendingNativeTarget;
      sys.pendingNativeTarget = null;
      sys.nativeController.open({
        page: pageName,
        ...(pageName === 'settings' && cleanSub ? { subpage: cleanSub } : { view: 'hub' }),
        ...(target ? { targetId: target.targetId, targetSelector: target.targetSelector, expandTarget: target.expandTarget, highlight: true } : {})
      });
      if (pageName === 'accounts') await sys.nativeController.refreshAccounts?.();
    } catch (err) {
      setNativeStatus(err.message, true);
    }
  }

  /* ---------- 5. 外观偏好与局域网说明 ---------- */
  function syncAppearanceState() {
    if (!sys.root) return;
    const curTheme = document.documentElement.dataset.theme || 'light';
    for (const card of $$('[data-theme-pick]', sys.root)) {
      const on = card.dataset.themePick === curTheme;
      card.classList.toggle('active', on);
      card.setAttribute('aria-checked', String(on));
      const badge = card.querySelector('.sys-theme-active-badge');
      if (badge) badge.hidden = !on;
    }
    const curDensity = document.documentElement.dataset.density === 'compact' ? 'compact' : 'standard';
    setActiveIn(sys.root, 'data-sys-density', curDensity);
    const maskInput = byId('sys-pref-mask');
    if (maskInput) maskInput.checked = Boolean(state.hideEmail);
    const navPref = localStorage.getItem('agy-management-nav') === 'closed' ? 'closed' : 'open';
    setActiveIn(sys.root, 'data-sys-sidebar', navPref);
  }

  function applySidebarPref(mode) {
    const next = mode === 'closed' ? 'closed' : 'open';
    localStorage.setItem('agy-management-nav', next);
    const app = byId('app');
    if (app && !narrowMq.matches) app.dataset.collapsed = String(next === 'closed');
    syncAppearanceState();
  }

  function renderLanInfo() {
    const kv = byId('sys-lan-kv');
    if (!kv) return;
    const st = sys.statusInfo;
    const origin = location.origin;
    const listenMode = !st
      ? '本机服务'
      : st.host === '0.0.0.0'
        ? '局域网可访问（监听 0.0.0.0:' + st.port + '）'
        : '仅本机回环（监听 ' + st.host + ':' + st.port + '）';
    kv.innerHTML =
      '<dt>当前访问地址</dt><dd><span class="sys-kv-val"><code>' + esc(origin) + '</code>' +
        '<button type="button" class="cx-icon-btn sm" data-sys-copy="' + esc(origin) + '" title="复制地址" aria-label="复制当前访问地址">' + icon('copy') + '</button></span></dd>' +
      '<dt>服务监听模式</dt><dd>' + esc(listenMode) + '</dd>' +
      '<dt>访问保护</dt><dd>已启用访问密钥与同源校验，API 仅在验证密钥后开放</dd>';
  }

  /* ---------- 6. 页签切换、刷新与挂载 ---------- */
  async function refreshCurrentTab() {
    if (sys.tab === 'runtime') {
      await Promise.all([loadRuntimeTab(false), load('routing', { force: true })]);
    } else if (sys.tab === 'terminal') {
      await loadTerminal(true);
    } else if (sys.tab === 'settings') {
      await openNative(state.params.sub || null, true);
    } else if (sys.tab === 'appearance') {
      await loadStatusInfo();
      syncAppearanceState();
    }
  }

  function switchTab(nextTab, { syncUrl = true, sub = null } = {}) {
    if (nextTab === 'logs') {
      navigate('logs', {}, { replace: true });
      return;
    }
    const valid = TABS.some(t => t.id === nextTab) ? nextTab : 'runtime';
    sys.tab = valid;
    if (syncUrl) setParams({ tab: valid, sub: valid === 'settings' && sub ? sub : undefined });
    setActiveIn(sys.root, 'data-sys-tab', valid);
    for (const pane of $$('[data-sys-pane]', sys.root)) {
      pane.hidden = pane.dataset.sysPane !== valid;
    }
    if (valid === 'runtime') {
      void loadRuntimeTab(true);
    } else if (valid === 'terminal') {
      if (!sys.terminalData) void loadTerminal(false);
    } else if (valid === 'settings') {
      void openNative(sub ?? state.params.sub ?? null);
    } else if (valid === 'appearance') {
      syncAppearanceState();
      if (!sys.statusInfo) void loadStatusInfo();
      else renderLanInfo();
    }
  }

  function mount(root) {
    sys.root = root;
    root.innerHTML =
      '<header class="cx-page-head">' +
        '<div class="sys-head-meta">' +
          '<div class="cx-eyebrow bar">SYSTEM · 运行时与系统设置</div>' +
          '<h1>系统运行与偏好设置</h1>' +
          '<p data-subtitle>查看本机 agy 运行状态、切号进程锁、终端命令清单与界面偏好。</p>' +
        '</div>' +
        '<div class="cx-page-actions">' +
          '<button id="sys-open-logs" class="cx-btn sm" type="button">查看完整日志 →</button>' +
          '<button id="sys-refresh" class="cx-btn sm" type="button">' + icon('refresh') + '刷新状态</button>' +
        '</div>' +
      '</header>' +

      tabsHtml(TABS, sys.tab, 'data-sys-tab') +

      /* Tab 1: 运行与诊断 */
      '<div data-sys-pane="runtime" class="stack loose">' +
        '<section id="sys-rt-strip" class="cx-stat-strip" aria-label="系统运行关键指标">' +
          '<article class="cx-stat tone-primary"><span class="cx-stat-label">服务运行与监听</span><span class="cx-skel h24 w60"></span></article>' +
          '<article class="cx-stat tone-ok"><span class="cx-stat-label">活跃 agy 进程</span><span class="cx-skel h24 w40"></span></article>' +
          '<article class="cx-stat tone-primary"><span class="cx-stat-label">本机 CLI 与适配</span><span class="cx-skel h24 w40"></span></article>' +
          '<article class="cx-stat tone-ok"><span class="cx-stat-label">实时连接与诊断</span><span class="cx-skel h24 w60"></span></article>' +
        '</section>' +

        '<section class="cx-grid c2">' +
          '<article class="cx-card">' +
            '<div class="cx-card-head">' +
              '<div><div class="cx-eyebrow bar">DIAGNOSTICS</div><h3 style="margin-top:3px">系统就绪诊断</h3><p id="sys-diag-desc" class="faint" style="font-size:12px;margin-top:2px">正在检查本机 agy 环境与本地存储…</p></div>' +
              '<button id="sys-recheck-btn" class="cx-btn sm" type="button">' + icon('shield') + '重新自检</button>' +
            '</div>' +
            '<div id="sys-diag-list" style="margin-top:10px"><div class="cx-card-body"><span class="cx-skel h60"></span></div></div>' +
            '<div class="sys-quick-actions">' +
              '<button type="button" class="cx-btn sm" data-route="logs">实时日志</button>' +
              '<button type="button" class="cx-btn sm" data-route="models">配置文件</button>' +
              '<button type="button" class="cx-btn sm" data-route="routing">路由调度</button>' +
            '</div>' +
          '</article>' +

          '<div class="stack">' +
            '<article class="cx-card">' +
              '<div class="cx-card-head"><div><div class="cx-eyebrow bar">HOST RUNTIME</div><h3 style="margin-top:3px">运行时与启动调用链</h3></div></div>' +
              '<div class="cx-card-body"><dl id="sys-chain-kv" class="cx-kv"></dl></div>' +
            '</article>' +
            '<article class="cx-card">' +
              '<div class="cx-card-head"><div><div class="cx-eyebrow bar">PATHS</div><h3 style="margin-top:3px">关键目录与文件</h3></div></div>' +
              '<div class="cx-card-body"><dl id="sys-paths-kv" class="cx-kv"></dl></div>' +
            '</article>' +
          '</div>' +
        '</section>' +

        '<section class="cx-section">' +
          '<div class="cx-section-head"><div><span class="cx-eyebrow bar">PROCESSES</span><h2>运行中的 agy 进程</h2><p id="sys-proc-desc">正在探测本机 agy 进程与会话关联…</p></div></div>' +
          '<div class="cx-card" id="sys-proc-card"><div class="cx-empty sm">正在探测运行进程…</div></div>' +
        '</section>' +
      '</div>' +

      /* Tab 2: 终端命令参考 */
      '<div data-sys-pane="terminal" hidden>' +
        '<div class="sys-term-layout">' +
          '<aside class="cx-card">' +
            '<div class="sys-term-nav-head">' +
              '<input id="sys-term-filter" class="cx-input sm" type="search" placeholder="筛选 agy 子命令…" aria-label="筛选子命令">' +
              '<button id="sys-term-reload" class="cx-btn sm" type="button" title="重新读取 agy --help">刷新</button>' +
            '</div>' +
            '<div id="sys-term-list" class="sys-term-list"><div class="cx-empty sm">正在读取命令列表…</div></div>' +
          '</aside>' +
          '<article class="cx-card" id="sys-term-detail">' +
            '<div class="cx-card-body"><div class="cx-empty sm">正在读取命令说明…</div></div>' +
          '</article>' +
        '</div>' +
      '</div>' +

      /* Tab 3: 上下文查看器设置（Context Viewer 原生设置中心） */
      '<div data-sys-pane="settings" hidden>' +
        '<article class="cx-card">' +
          '<div class="sys-native-bar">' +
            '<div class="sys-native-bar-left">' +
              '<span id="sys-native-conn" class="cx-badge">独立模式</span>' +
              '<span id="sys-native-status" class="muted" role="status">共享设置可直接保存；桌面窗口操作将在客户端连接后自动启用。</span>' +
            '</div>' +
            '<button id="sys-native-hub" class="cx-btn sm" type="button">设置首页</button>' +
          '</div>' +
          '<div id="native-region" class="sys-native-region"></div>' +
        '</article>' +
      '</div>' +

      /* Tab 4: 外观与偏好 */
      '<div data-sys-pane="appearance" hidden class="stack loose">' +
        '<section class="cx-section">' +
          '<div class="cx-section-head"><div><span class="cx-eyebrow bar">THEME</span><h2>界面主题方案</h2><p>外观偏好仅保存在当前浏览器，与右上角主题菜单保持联动。</p></div></div>' +
          '<div class="sys-theme-grid" role="radiogroup" aria-label="选择界面主题">' +
            THEME_CARDS.map(t =>
              '<button type="button" class="sys-theme-card" role="radio" data-theme-pick="' + t.id + '" aria-checked="false">' +
                '<div class="sys-theme-preview" data-preview="' + t.id + '" aria-hidden="true">' +
                  '<div class="sys-theme-preview-side">' +
                    '<span class="sys-theme-preview-bar"></span>' +
                    '<span class="sys-theme-preview-bar" style="width:54%"></span>' +
                    '<span class="sys-theme-preview-bar" style="width:62%"></span>' +
                  '</div>' +
                  '<div class="sys-theme-preview-main">' +
                    '<span class="sys-theme-preview-bar" style="width:42%"></span>' +
                    '<div class="sys-theme-preview-card">' +
                      '<span class="sys-theme-preview-bar" style="width:72%"></span>' +
                      '<div class="sys-theme-preview-foot">' +
                        '<span class="sys-theme-preview-accent"></span>' +
                        '<span class="sys-theme-preview-signal"></span>' +
                      '</div>' +
                    '</div>' +
                  '</div>' +
                '</div>' +
                '<div class="sys-theme-meta">' +
                  '<span class="row"><strong>' + esc(t.title) + '</strong><span class="cx-tag">' + esc(t.code) + '</span></span>' +
                  '<span class="cx-badge accent sm sys-theme-active-badge" hidden>使用中</span>' +
                '</div>' +
                '<p class="sys-theme-desc">' + esc(t.desc) + '</p>' +
              '</button>'
            ).join('') +
          '</div>' +
        '</section>' +

        '<section class="cx-section">' +
          '<div class="cx-section-head"><div><span class="cx-eyebrow bar">PREFERENCES</span><h2>显示、隐私与侧栏</h2><p>调整界面密度、演示时的邮箱遮挡以及侧边栏默认展开状态。</p></div></div>' +
          '<div class="cx-card">' +
            '<div class="sys-pref-row">' +
              '<div class="sys-pref-copy"><strong>界面密度</strong><p>紧凑模式收窄行高与卡片留白，适合同时巡检更多账号与会话。</p></div>' +
              segHtml([{ id: 'standard', label: '标准' }, { id: 'compact', label: '紧凑' }], 'standard', 'data-sys-density') +
            '</div>' +
            '<div class="sys-pref-row">' +
              '<div class="sys-pref-copy"><strong>邮箱隐私遮挡</strong><p>开启后隐藏账号邮箱中间字符，方便共享屏幕或截屏时保护隐私。</p></div>' +
              '<label class="cx-switch"><input id="sys-pref-mask" type="checkbox"><i></i><span>隐藏邮箱</span></label>' +
            '</div>' +
            '<div class="sys-pref-row">' +
              '<div class="sys-pref-copy"><strong>侧边栏默认状态</strong><p>桌面宽屏下默认展开完整导航文字，或收起为紧凑图标栏。</p></div>' +
              segHtml([{ id: 'open', label: '展开' }, { id: 'closed', label: '收起' }], 'open', 'data-sys-sidebar') +
            '</div>' +
          '</div>' +
        '</section>' +

        '<section class="cx-section">' +
          '<div class="cx-section-head"><div><span class="cx-eyebrow bar">ACCESS</span><h2>局域网与访问说明</h2><p>查看当前服务的监听范围与安全保护状态。</p></div></div>' +
          '<article class="cx-card">' +
            '<div class="cx-card-body stack">' +
              '<dl id="sys-lan-kv" class="cx-kv"></dl>' +
              '<div class="cx-note">默认情况下管理台仅监听本机回环地址（<code>127.0.0.1</code>）。如需在局域网内其他设备打开，可在启动服务时指定 <code>--host 0.0.0.0</code>，访问时仍需验证访问密钥。</div>' +
            '</div>' +
          '</article>' +
        '</section>' +
      '</div>';

    /* 事件委托与绑定 */
    root.addEventListener('click', e => {
      const tabBtn = e.target.closest('[data-sys-tab]');
      if (tabBtn) { switchTab(tabBtn.dataset.sysTab, { syncUrl: true, sub: null }); return; }

      const copyBtn = e.target.closest('[data-sys-copy]');
      if (copyBtn) { void copyText(copyBtn.dataset.sysCopy, '已复制到剪贴板。'); return; }

      const cmdBtn = e.target.closest('[data-term-cmd]');
      if (cmdBtn) { void selectTerminalCommand(cmdBtn.dataset.termCmd, ''); return; }

      const themeCard = e.target.closest('[data-theme-pick]');
      if (themeCard) { applyTheme(themeCard.dataset.themePick); return; }

      const densBtn = e.target.closest('[data-sys-density]');
      if (densBtn) { applyDensity(densBtn.dataset.sysDensity); return; }

      const sideBtn = e.target.closest('[data-sys-sidebar]');
      if (sideBtn) { applySidebarPref(sideBtn.dataset.sysSidebar); }
    });

    byId('sys-open-logs').onclick = () => navigate('logs');
    byId('sys-refresh').onclick = e => withBusy(e.currentTarget, refreshCurrentTab);
    byId('sys-recheck-btn').onclick = e => withBusy(e.currentTarget, () => loadRuntimeTab(false));

    byId('sys-term-filter').oninput = e => { sys.terminalQuery = e.target.value; renderTerminalNav(); };
    byId('sys-term-reload').onclick = e => withBusy(e.currentTarget, () => loadTerminal(true));
    byId('sys-native-hub').onclick = () => {
      setParams({ tab: 'settings', sub: undefined });
      void openNative(null);
    };
    byId('sys-pref-mask').onchange = e => applyMask(e.currentTarget.checked);

    /* 事件总线订阅 */
    bus.on('header:refresh', p => {
      if (p === 'system') void refreshCurrentTab();
    });
    bus.on('data:routing', () => {
      if (state.page === 'system' && sys.tab === 'runtime') renderRuntimeTab();
    });
    bus.on('theme', next => {
      syncNativeHostTheme(next);
      syncAppearanceState();
    });
    bus.on('density', syncAppearanceState);
    bus.on('mask', syncAppearanceState);
  }

  bus.on('data:overview', () => {
    if (sys.badgeProbed || !state.key) return;
    sys.badgeProbed = true;
    void api('/api/health/diagnostics').then(diag => {
      sys.diag = diag;
      updateSystemBadge(diag);
      if (state.page === 'system') {
        if (sys.tab === 'runtime') renderRuntimeTab();
        updateSubtitle();
      }
    }).catch(() => {});
  });

  registerCommands([
    { id: 'sys-runtime', title: '系统运行与诊断', hint: '系统', run: () => navigate('system', { tab: 'runtime' }) },
    { id: 'sys-logs', title: '查看实时日志', hint: '监控', run: () => navigate('logs') },
    { id: 'sys-terminal', title: 'agy 终端命令参考', hint: '系统', run: () => navigate('system', { tab: 'terminal' }) },
    { id: 'sys-settings', title: '上下文查看器设置', hint: '系统', run: () => navigate('system', { tab: 'settings' }) },
    { id: 'sys-appearance', title: '外观主题与偏好', hint: '系统', run: () => navigate('system', { tab: 'appearance' }) }
  ]);

  definePage('system', {
    title: '系统状态',
    group: '管理',
    mount,
    show(params) {
      if (params?.tab === 'logs') {
        navigate('logs', {}, { replace: true });
        return;
      }
      const targetTab = params?.tab && TABS.some(t => t.id === params.tab) ? params.tab : sys.tab;
      switchTab(targetTab, { syncUrl: false, sub: params?.sub || null });
      clearInterval(sys.timer);
      sys.timer = setInterval(() => {
        if (!document.hidden && state.page === 'system' && sys.tab === 'runtime') {
          void loadRuntimeTab(true);
        }
      }, 30000);
    },
    hide() {
      clearInterval(sys.timer);
      sys.timer = null;
    }
  });
})();
