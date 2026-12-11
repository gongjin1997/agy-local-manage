/* 系统页：运行检查、管理台信息与访问密钥、外观、路径和活动日志。 */

const LOG_LEVELS = [['all', '全部'], ['audit', '操作'], ['info', '信息'], ['warn', '警告'], ['error', '错误']];
const LOG_TONE = { audit: 'accent', info: '', warn: 'warning', error: 'critical' };
const LOG_LABEL = { audit: '操作', info: '信息', warn: '警告', error: '错误' };
const THEMES = [['auto', '跟随系统'], ['light', '浅色'], ['dark', '深色']];
const systemView = { key: null, showKey: false, logLevel: 'all', logQuery: '' };
const logStore = { items: [], latestSeq: 0, loaded: false, error: null };

function loadLogs() {
  return api.get('/api/logs', { limit: 300 }).then((data) => {
    logStore.items = data.items || [];
    logStore.latestSeq = data.latestSeq || 0;
    logStore.loaded = true;
    logStore.error = null;
  }).catch((err) => {
    logStore.error = err;
  }).finally(renderCurrentPage);
}
function appendLogEntry(entry) {
  if (!entry || !logStore.loaded || entry.seq <= logStore.latestSeq) return;
  logStore.items.push(entry);
  logStore.latestSeq = entry.seq;
  if (logStore.items.length > 500) logStore.items.splice(0, logStore.items.length - 500);
}

function renderDiagnostics() {
  const entry = peekResource('diagnostics');
  if (!entry?.data && entry?.error) return html`<div class="error-box"><span class="error-text">${entry.error.message}</span><button type="button" class="btn sm" data-action="sys-diagnose">重试</button></div>`;
  if (!entry?.data) return html`<div class="card-body"><span class="skeleton"></span><span class="skeleton w-60"></span><span class="skeleton"></span></div>`;
  const data = entry.data;
  return html`<div class="check-list">${data.checks.map(check => html`<div class="check-row">
      ${toneIcon(check.ok ? 'good' : check.warnOnly ? 'warning' : 'critical')}
      <div class="check-main"><span>${check.label}</span><span class="check-detail">${check.detail}</span></div>
    </div>`)}</div>
    <div class="card-foot">${data.overallStatus === 'healthy' ? '运行正常' : '有需要处理的问题'} · 检查于 ${fmtClock(data.checkedAt)}</div>`;
}

function renderServerCard() {
  const server = store.state?.server;
  if (!server) return '';
  const origin = `${location.protocol}//${location.host}`;
  const keyText = systemView.key ? (systemView.showKey ? systemView.key : '•'.repeat(Math.min(24, systemView.key.length))) : '';
  return html`<div class="card-body stack-lg">
    <dl class="kv">
      <dt>地址</dt><dd><span class="copy-field"><code>${origin}/</code><button type="button" class="icon-btn sm" data-action="copy" data-text="${origin}/" data-label="地址" aria-label="复制地址">${icon('copy')}</button></span></dd>
      <dt>监听</dt><dd>${server.host}:${server.port}${server.lan ? html` <span class="badge" data-tone="warning">局域网可访问</span>` : html` <span class="badge">仅本机</span>`}</dd>
      ${(server.lanUrls || []).length ? html`<dt>局域网地址</dt><dd class="stack">${server.lanUrls.map(url => html`<span class="copy-field"><code>${url}</code><button type="button" class="icon-btn sm" data-action="copy" data-text="${url}" data-label="局域网地址" aria-label="复制">${icon('copy')}</button></span>`)}</dd>` : ''}
      <dt>进程</dt><dd>PID ${server.pid} · 版本 ${server.displayVersion || server.version}</dd>
      <dt>启动时间</dt><dd>${fmtDateTime(server.startedAt)}（${fmtRelative(server.startedAt)}）</dd>
      <dt>访问密钥</dt><dd>${systemView.key
        ? html`<span class="copy-field"><code>${keyText}</code>
            <button type="button" class="icon-btn sm" data-action="sys-key-toggle" aria-label="${systemView.showKey ? '隐藏' : '显示'}密钥">${icon(systemView.showKey ? 'close' : 'key')}</button>
            <button type="button" class="icon-btn sm" data-action="copy" data-text="${systemView.key}" data-label="访问密钥" aria-label="复制密钥">${icon('copy')}</button></span>`
        : html`<button type="button" class="btn xs" data-action="sys-key-load"${busyAttrs('sys:key')}>${icon('key')}显示</button>`}</dd>
    </dl>
    <p class="muted small">在其他设备打开时，带上密钥的链接只需要用一次：<code>${origin}/?key=…</code>。更换密钥请在终端运行 <code>node cli.js console key --rotate</code>，已登录的浏览器都需要重新输入。</p>
    <div class="row wrap">
      ${systemView.key ? html`<button type="button" class="btn sm" data-action="copy" data-text="${origin}/?key=${encodeURIComponent(systemView.key)}" data-label="带密钥的访问链接">${icon('link')}复制带密钥的链接</button>` : ''}
      <button type="button" class="btn sm" data-action="sys-logout">${icon('logout')}让这个浏览器退出</button>
      <button type="button" class="btn sm danger" data-action="sys-shutdown"${busyAttrs('sys:shutdown')}>${icon('power')}停止管理台</button>
    </div>
  </div>`;
}

function renderSystemInfo() {
  const entry = peekResource('system');
  if (!entry?.data && entry?.error) return html`<div class="error-box"><span class="error-text">${entry.error.message}</span></div>`;
  if (!entry?.data) return html`<div class="card-body"><span class="skeleton"></span><span class="skeleton w-60"></span></div>`;
  const sys = entry.data;
  const paths = sys.paths || {};
  const pathRow = (label, value) => value ? html`<dt>${label}</dt><dd><span class="copy-field"><code title="${value}">${value}</code><button type="button" class="icon-btn sm" data-action="copy" data-text="${value}" data-label="路径" aria-label="复制路径">${icon('copy')}</button></span></dd>` : '';
  return html`<div class="card-body stack-lg">
    <dl class="kv">
      <dt>主机</dt><dd>${sys.hostname} · ${sys.platform} ${sys.arch}</dd>
      <dt>Node.js</dt><dd>${sys.nodeVersion}</dd>
      <dt>agy</dt><dd>${sys.runtime?.version || '未检测到'}</dd>
      <dt>内存</dt><dd>可用 ${fmtBytes(sys.memory?.freeBytes)} / 共 ${fmtBytes(sys.memory?.totalBytes)}</dd>
    </dl>
    <div><div class="section-title">文件位置</div><dl class="kv">
      ${pathRow('账号库', paths.accountStorePath)}
      ${pathRow('agy 登录文件', paths.tokenPath)}
      ${pathRow('agy 设置', paths.cliSettingsPath)}
      ${pathRow('agy 数据目录', paths.agCliDir)}
      ${pathRow('管理台数据', paths.stateDir)}
    </dl></div>
  </div>`;
}

function renderLogs() {
  if (logStore.error && !logStore.loaded) return html`<div class="error-box"><span class="error-text">${logStore.error.message}</span><button type="button" class="btn sm" data-action="sys-logs-reload">重试</button></div>`;
  if (!logStore.loaded) return html`<div class="card-body"><span class="skeleton"></span><span class="skeleton w-60"></span></div>`;
  const query = systemView.logQuery.trim().toLowerCase();
  const rows = logStore.items.filter(row => (systemView.logLevel === 'all' || row.level === systemView.logLevel)
    && (!query || `${row.message} ${row.detail} ${row.category} ${row.action}`.toLowerCase().includes(query)))
    .slice(-300).reverse();
  if (!rows.length) return html`<div class="empty"><p>${logStore.items.length ? '没有符合条件的记录。' : '还没有活动记录。'}</p></div>`;
  return html`<div class="log-list">${rows.map(row => html`<div class="log-row">
    <span class="log-time" title="${fmtDateTime(row.timestamp)}">${fmtClock(row.timestamp)}</span>
    <span><span class="badge" data-tone="${LOG_TONE[row.level] || ''}">${LOG_LABEL[row.level] || row.level}</span></span>
    <div><div class="log-msg">${row.message}</div>${row.detail ? html`<div class="log-detail">${row.detail}</div>` : ''}</div>
  </div>`)}</div>`;
}

function showStoppedScreen() {
  closeEventStream();
  const view = $('#view');
  forgetRendered(view);
  view.innerHTML = htmlValue(html`<div class="empty" style="padding:80px 16px">
    <div class="empty-title">管理台已停止</div>
    <p>需要时在终端运行 <code>node cli.js console</code> 重新打开。</p>
  </div>`);
  setConnState('offline');
}

defineActions({
  'sys-diagnose': () => runTask('sys:diagnose', () => loadResource('diagnostics', () => api.get('/api/health/diagnostics'), { force: true })),
  'sys-key-load': () => runTask('sys:key', async () => {
    const out = await api.get('/api/session/key');
    systemView.key = out.key;
    systemView.showKey = false;
  }),
  'sys-key-toggle': () => { systemView.showKey = !systemView.showKey; renderCurrentPage(); },
  'sys-logout': async () => {
    const ok = await confirmAction({ title: '让这个浏览器退出？', message: '再次打开时需要输入访问密钥。', confirmLabel: '退出' });
    if (!ok) return;
    await runTask('sys:logout', async () => {
      await api.post('/api/session/logout');
      showLock('已退出。输入访问密钥可以重新进入。');
    });
  },
  'sys-shutdown': async () => {
    const ok = await confirmAction({
      title: '停止管理台？',
      message: '后台服务会退出，自动调度和额度刷新也会停止。',
      detail: '需要时在终端运行 node cli.js console 重新打开。',
      confirmLabel: '停止',
      danger: true
    });
    if (!ok) return;
    await runTask('sys:shutdown', async () => {
      await api.post('/api/server/shutdown');
      showStoppedScreen();
    });
  },
  'sys-theme': el => applyTheme(el.dataset.value),
  'sys-log-level': (el) => { systemView.logLevel = el.dataset.value; renderCurrentPage(); },
  'sys-logs-reload': () => loadLogs(),
  'sys-logs-clear': async () => {
    const ok = await confirmAction({ title: '清空活动日志？', message: '本机保存的活动记录会被删除。', confirmLabel: '清空', danger: true });
    if (!ok) return;
    await runTask('sys:logs-clear', async () => {
      await api.post('/api/logs/clear');
      await loadLogs();
    }, { success: '活动日志已清空。' });
  }
});
defineInputs({
  'sys-log-search': (el) => { systemView.logQuery = el.value; renderCurrentPage(); }
});

definePage('system', {
  title: '系统',
  mount(view) {
    patch(view, html`<div class="page">
      <div class="page-head"><div><h1>系统</h1><p>管理台和 agy 的运行信息。</p></div></div>
      <div class="grid-2">
        <section class="card" aria-labelledby="sys-diag-title"><div class="card-head"><h2 id="sys-diag-title">运行检查</h2><button type="button" class="btn sm" data-action="sys-diagnose" id="sys-diagnose">${icon('refresh')}重新检查</button></div><div class="card-body flush" id="sys-diag"></div></section>
        <section class="card" aria-labelledby="sys-server-title"><div class="card-head"><h2 id="sys-server-title">管理台</h2></div><div id="sys-server"></div></section>
      </div>
      <div class="grid-2">
        <section class="card" aria-labelledby="sys-info-title"><div class="card-head"><h2 id="sys-info-title">本机</h2></div><div id="sys-info"></div></section>
        <section class="card" aria-labelledby="sys-look-title"><div class="card-head"><h2 id="sys-look-title">外观与快捷键</h2></div><div class="card-body stack-lg" id="sys-look"></div></section>
      </div>
      <section class="card" aria-labelledby="sys-log-title">
        <div class="card-head"><h2 id="sys-log-title">活动日志</h2><button type="button" class="btn sm danger" data-action="sys-logs-clear">清空</button></div>
        <div class="toolbar">
          <label class="search">${icon('search')}<input class="input sm" type="search" id="sys-log-search" data-input="sys-log-search" value="${systemView.logQuery}" placeholder="搜索日志" aria-label="搜索日志"></label>
          <div id="sys-log-levels"></div>
        </div>
        <div id="sys-logs"></div>
      </section>
    </div>`);
    loadResource('diagnostics', () => api.get('/api/health/diagnostics'), { ttl: 60000 }).catch(() => {});
    loadResource('system', () => api.get('/api/system'), { ttl: 60000 }).catch(() => {});
    loadLogs();
    this.render();
  },
  render() {
    patch($('#sys-diag'), renderDiagnostics());
    patch($('#sys-server'), renderServerCard());
    patch($('#sys-info'), renderSystemInfo());
    patch($('#sys-look'), html`<div class="field"><span class="field-label">外观</span><div class="seg" role="group" aria-label="外观">${THEMES.map(([key, label]) => html`<button type="button" data-action="sys-theme" data-value="${key}" aria-pressed="${ariaBool(currentTheme() === key)}">${label}</button>`)}</div></div>
      <dl class="kv small">
        <dt><kbd>Ctrl</kbd> <kbd>K</kbd></dt><dd>快速操作：切换账号、刷新额度、跳转页面</dd>
        <dt><kbd>1</kbd> – <kbd>7</kbd></dt><dd>切换页面（不在输入框中时）</dd>
        <dt><kbd>/</kbd></dt><dd>聚焦当前页面的搜索框</dd>
        <dt><kbd>R</kbd></dt><dd>刷新当前账号额度</dd>
      </dl>`);
    patch($('#sys-log-levels'), html`<div class="seg sm" role="group" aria-label="日志级别">${LOG_LEVELS.map(([key, label]) => html`<button type="button" data-action="sys-log-level" data-value="${key}" aria-pressed="${ariaBool(systemView.logLevel === key)}">${label}</button>`)}</div>`);
    patch($('#sys-logs'), renderLogs());
    const diag = $('#sys-diagnose');
    if (diag) {
      diag.disabled = isBusy('sys:diagnose');
      if (diag.disabled) diag.setAttribute('aria-busy', 'true');
      else diag.removeAttribute('aria-busy');
    }
  }
});
