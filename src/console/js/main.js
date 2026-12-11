/* 启动、解锁、实时事件、顶栏、快速操作面板与快捷键。 */

const THEME_KEY = 'agy-console-theme';
const THEME_LABELS = { auto: '跟随系统', light: '浅色', dark: '深色' };
const CONN_LABELS = { connecting: '连接中', live: '实时', reconnecting: '重新连接中', offline: '已断开' };
const PAGE_ORDER = ['accounts', 'routing', 'usage', 'sessions', 'config', 'terminal', 'system'];
// Cached data that a server event makes stale, by event name.
const EVENT_INVALIDATES = {
  'accounts-changed': ['forecast', 'routing-history', 'attribution', 'diagnostics'],
  'routing-changed': ['forecast', 'routing-history'],
  'config-changed': ['config-doc'],
  'sessions-changed': ['sessions', 'telemetry']
};

// ===== 外观 =====
function currentTheme() {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === 'light' || value === 'dark' ? value : 'auto';
  } catch {
    return 'auto';
  }
}
function applyTheme(theme, persist = true) {
  const root = document.documentElement;
  if (theme === 'light' || theme === 'dark') root.dataset.theme = theme;
  else delete root.dataset.theme;
  if (persist) {
    try { localStorage.setItem(THEME_KEY, theme); } catch {}
  }
  const button = $('#theme-btn');
  if (button) {
    button.innerHTML = htmlValue(icon(theme === 'dark' ? 'moon' : theme === 'light' ? 'sun' : 'auto'));
    button.title = `外观：${THEME_LABELS[theme] || THEME_LABELS.auto}（点击切换）`;
  }
  scheduleRender();
}
function cycleTheme() {
  const order = ['auto', 'light', 'dark'];
  const next = order[(order.indexOf(currentTheme()) + 1) % order.length];
  applyTheme(next);
  toast(`外观：${THEME_LABELS[next]}`, 'info', { timeout: 1600 });
}

// ===== 渲染调度：同一帧内的多次更新只渲染一次 =====
let renderPending = false;
function scheduleRender() {
  if (renderPending) return;
  renderPending = true;
  requestAnimationFrame(() => {
    renderPending = false;
    renderTopbar();
    renderCurrentPage();
  });
}

function setConnState(state) {
  store.conn = state;
  const el = $('#conn');
  if (!el) return;
  el.dataset.state = state;
  el.textContent = CONN_LABELS[state] || state;
  el.title = state === 'live' ? '已连接，数据变化会自动更新' : state === 'offline' ? '与管理台的连接已断开' : '正在连接管理台';
}

function renderTopbar() {
  const ov = store.state?.overview;
  const routing = store.state?.routing;
  const active = ov?.accounts?.find(acc => acc.isActive) || null;
  const pct = routing?.decision?.activeAvailablePct;
  const pool = POOL_LABELS[routing?.policy?.pool] || '';
  patch($('#topbar-account'), active
    ? html`<a class="account-chip" href="#/accounts" title="当前 agy 登录账号">${icon('user')}<span class="chip-email">${active.email}</span>${pct === null || pct === undefined ? '' : html`<span class="chip-pct">${pool} ${fmtPctValue(pct)}%</span>`}</a>`
    : (store.state ? html`<a class="account-chip" href="#/accounts">${icon('user')}<span class="chip-email muted">agy 未登录</span></a>` : ''));
  const critical = (routing?.alerts || []).some(item => item.level === 'critical');
  const tab = $('#tabs a[data-page="accounts"]');
  if (tab) {
    const dot = tab.querySelector('.tab-dot');
    if (critical && !dot) tab.insertAdjacentHTML('beforeend', '<span class="tab-dot" aria-label="有紧急提醒"></span>');
    if (!critical && dot) dot.remove();
  }
}

// ===== 解锁 =====
function showLock(message = '') {
  closeEventStream();
  if (dialogEl().open) closeDialog(null);
  document.body.classList.add('locked');
  $('#lock').hidden = false;
  const hint = $('#unlock-error');
  if (message) {
    hint.textContent = message;
    hint.hidden = false;
  } else {
    hint.hidden = true;
  }
  setTimeout(() => $('#unlock-key')?.focus(), 30);
}
function hideLock() {
  document.body.classList.remove('locked');
  $('#lock').hidden = true;
  $('#unlock-error').hidden = true;
  const input = $('#unlock-key');
  if (input) input.value = '';
}
defineForms({
  unlock: async (form) => {
    const input = form.querySelector('#unlock-key');
    const error = $('#unlock-error');
    const button = $('#unlock-submit');
    const key = input.value.trim();
    if (key.length < 8) {
      error.textContent = '请输入完整的访问密钥。';
      error.hidden = false;
      return;
    }
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    try {
      await api.post('/api/session', { key }, { auth: false });
      const data = await api.get('/api/state');
      setState(data);
      startApp();
    } catch (err) {
      error.textContent = err.status === 401 ? '访问密钥不正确。' : err.message;
      error.hidden = false;
      input.select();
    } finally {
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  }
});
bus.on('unauthorized', () => showLock('访问密钥已更换或登录已过期，请重新输入。'));

async function sessionStillValid() {
  try {
    const out = await api.get('/api/session', undefined, { auth: false });
    return Boolean(out.authenticated);
  } catch {
    return null;
  }
}

// ===== 实时事件 =====
let eventSource = null;
let reconnectTimer = null;
function closeEventStream() {
  clearTimeout(reconnectTimer);
  reconnectTimer = null;
  if (eventSource) {
    eventSource.close();
    eventSource = null;
  }
}
function parseEventData(event) {
  try { return JSON.parse(event.data || '{}'); } catch { return {}; }
}
function handleServerEvent(name, payload) {
  if (name === 'accounts-changed' || name === 'routing-changed' || name === 'alerts-changed') refreshState({ soon: true });
  for (const prefix of EVENT_INVALIDATES[name] || []) invalidateResources(prefix);
  if (name === 'log') appendLogEntry(payload);
  if (currentPage && typeof currentPage.onServerEvent === 'function') {
    try { currentPage.onServerEvent(name, payload); } catch (err) { console.error(err); }
  }
  if (name === 'log' && currentPageId === 'system') scheduleRender();
}
function openEventStream() {
  closeEventStream();
  if (typeof EventSource === 'undefined') {
    setConnState('offline');
    return;
  }
  const source = new EventSource('/api/events');
  eventSource = source;
  setConnState('connecting');
  source.addEventListener('connected', () => {
    if (eventSource !== source) return;
    setConnState('live');
    refreshState();
  });
  for (const name of ['accounts-changed', 'routing-changed', 'config-changed', 'sessions-changed', 'alerts-changed', 'log']) {
    source.addEventListener(name, event => handleServerEvent(name, parseEventData(event)));
  }
  source.addEventListener('session-changed', async () => {
    if ((await sessionStillValid()) === false) showLock('访问密钥已更换，请输入新的密钥。');
  });
  source.onerror = async () => {
    if (eventSource !== source) return;
    if (source.readyState !== EventSource.CLOSED) {
      setConnState('reconnecting');
      return;
    }
    setConnState('offline');
    const valid = await sessionStillValid();
    if (valid === false) {
      showLock('登录已过期，请重新输入访问密钥。');
      return;
    }
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(() => { if (eventSource === source) openEventStream(); }, 5000);
  };
}

// ===== 快速操作面板 =====
const paletteState = { query: '', index: 0, items: [] };
function paletteCommands() {
  const ov = store.state?.overview;
  const routing = store.state?.routing;
  const commands = [];
  const active = ov?.accounts?.find(acc => acc.isActive);
  for (const acc of ov?.accounts || []) {
    if (acc.isActive || !acc.hasCredential || acc.disabled) continue;
    const pool = poolAvailability(quotaWindowsOf(acc), routing?.policy?.pool === 'thirdParty' ? 'thirdParty' : 'gemini');
    commands.push({
      label: `切换到 ${acc.email}`,
      hint: `${(HEALTH_META[acc.healthState] || HEALTH_META.unknown).label}${pool ? ` · ${fmtPct(pool.frac)}%` : ''}`,
      keywords: `switch qiehuan ${acc.name || ''} ${(acc.tags || []).join(' ')}`,
      run: () => switchToAccount(acc.accountId)
    });
  }
  if (active) commands.push({ label: '刷新当前账号额度', hint: 'R', keywords: 'refresh shuaxin', run: () => refreshAccountQuota() });
  if (ov?.accounts?.length) commands.push({ label: '刷新全部账号额度', keywords: 'refresh all', run: () => refreshAllQuotas() });
  if (active && ov && !ov.currentAccountSaved) commands.push({ label: '保存当前登录账号', keywords: 'save import', run: () => importCurrentAccount() });
  commands.push({ label: '添加账号', keywords: 'add login tianjia', run: () => openAddDialog('login') });
  if (routing?.pendingSwitch) commands.push({ label: `取消预约切换（${routing.pendingSwitch.email}）`, keywords: 'cancel', run: () => cancelScheduledSwitch() });
  commands.push({ label: '立即检查调度', keywords: 'routing run', run: () => actions['routing-run']() });
  for (const [mode, meta] of Object.entries(MODE_META)) {
    if (routing?.policy?.mode !== mode) commands.push({ label: `调度模式改为「${meta.label}」`, keywords: `mode ${mode}`, run: () => setRoutingMode(mode) });
  }
  PAGE_ORDER.forEach((id, index) => {
    const page = pages.get(id);
    if (page) commands.push({ label: `前往「${page.title}」`, hint: String(index + 1), keywords: `go ${id}`, run: () => navigate(id) });
  });
  commands.push({ label: '切换外观', keywords: 'theme dark light', run: () => cycleTheme() });
  return commands;
}
function filterPalette() {
  const terms = paletteState.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  paletteState.items = paletteCommands().filter((cmd) => {
    const text = `${cmd.label} ${cmd.hint || ''} ${cmd.keywords || ''}`.toLowerCase();
    return terms.every(term => text.includes(term));
  });
  paletteState.index = Math.min(paletteState.index, Math.max(0, paletteState.items.length - 1));
}
function renderPalette() {
  if (!dialogOpen('palette')) return;
  filterPalette();
  patch($('#palette-list'), paletteState.items.length
    ? html`${paletteState.items.map((cmd, index) => html`<div class="palette-item" role="option" id="palette-opt-${index}" data-action="palette-run" data-index="${index}" aria-selected="${ariaBool(index === paletteState.index)}">
        <span class="palette-label">${cmd.label}</span>${cmd.hint ? html`<span class="palette-hint">${cmd.hint}</span>` : ''}
      </div>`)}`
    : html`<div class="empty"><p>没有匹配的操作。</p></div>`);
  const input = $('#palette-input');
  if (input) input.setAttribute('aria-activedescendant', paletteState.items.length ? `palette-opt-${paletteState.index}` : '');
  $(`#palette-opt-${paletteState.index}`)?.scrollIntoView({ block: 'nearest' });
}
function openPalette() {
  if (!store.state) return;
  paletteState.query = '';
  paletteState.index = 0;
  openDialog({
    title: '快速操作',
    className: 'palette',
    bare: true,
    body: html`<input class="palette-input" id="palette-input" data-input="palette" placeholder="输入操作、邮箱或页面…" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="palette-list" autofocus>
      <div class="palette-list" id="palette-list" role="listbox" aria-label="操作"></div>
      <div class="palette-foot"><span><kbd>↑</kbd> <kbd>↓</kbd> 选择</span><span><kbd>Enter</kbd> 执行</span><span><kbd>Esc</kbd> 关闭</span></div>`
  });
  renderPalette();
}
function runPaletteItem(index) {
  const cmd = paletteState.items[index];
  if (!cmd) return;
  closeDialog(null);
  cmd.run();
}
defineActions({
  'palette': () => openPalette(),
  'palette-run': el => runPaletteItem(Number(el.dataset.index)),
  'cycle-theme': () => cycleTheme()
});
defineInputs({
  'palette': (el) => {
    paletteState.query = el.value;
    paletteState.index = 0;
    renderPalette();
  }
});

// ===== 快捷键 =====
function isTypingTarget(el) {
  return Boolean(el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)));
}
function installShortcuts() {
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
      if (document.body.classList.contains('locked')) return;
      event.preventDefault();
      if (dialogOpen('palette')) closeDialog(null);
      else openPalette();
      return;
    }
    if (dialogOpen('palette')) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const count = paletteState.items.length;
        if (!count) return;
        paletteState.index = (paletteState.index + (event.key === 'ArrowDown' ? 1 : -1) + count) % count;
        renderPalette();
      } else if (event.key === 'Enter') {
        event.preventDefault();
        runPaletteItem(paletteState.index);
      }
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || dialogEl().open || isTypingTarget(event.target)) return;
    if (document.body.classList.contains('locked') || !store.state) return;
    if (/^[1-7]$/.test(event.key)) {
      navigate(PAGE_ORDER[Number(event.key) - 1]);
      event.preventDefault();
    } else if (event.key === '/') {
      const search = $('#view input[type="search"]');
      if (search) {
        event.preventDefault();
        search.focus();
        search.select();
      }
    } else if (event.key === 'r' || event.key === 'R') {
      if (store.state?.overview?.activeAccountId) {
        event.preventDefault();
        refreshAccountQuota();
      }
    }
  });
}

// ===== 启动 =====
let appStarted = false;
function startApp() {
  hideLock();
  route();
  openEventStream();
  if (appStarted) return;
  appStarted = true;
  window.addEventListener('hashchange', route);
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(scheduleRender, 160);
  });
  setInterval(() => {
    if (document.hidden || document.body.classList.contains('locked')) return;
    scheduleRender();
    if (currentPage && typeof currentPage.tick === 'function') currentPage.tick();
    const age = Date.now() - store.stateAt;
    if (age > (store.conn === 'live' ? 60000 : 20000)) refreshState();
  }, 15000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !document.body.classList.contains('locked') && Date.now() - store.stateAt > 15000) refreshState();
  });
}

function showBootError(err) {
  const view = $('#view');
  forgetRendered(view);
  view.innerHTML = htmlValue(html`<div class="empty" style="padding:80px 16px">
    <div class="empty-title">管理台暂时打不开</div>
    <p>${err?.message || '读取状态没有成功。'}</p>
    <button type="button" class="btn primary" data-action="boot-retry">重试</button>
  </div>`);
  setConnState('offline');
}
defineActions({ 'boot-retry': () => boot() });

async function boot() {
  try {
    // The session cookie is HttpOnly, so ask the server whether it is still valid.
    const session = await api.get('/api/session', undefined, { auth: false });
    if (!session?.authenticated) {
      showLock(document.body.dataset.keyState === 'rejected' ? '链接里的访问密钥不正确，请重新输入。' : '');
      return;
    }
    const data = await api.get('/api/state', undefined, { auth: false });
    setState(data);
    startApp();
  } catch (err) {
    if (err?.status === 401) {
      showLock(document.body.dataset.keyState === 'rejected' ? '链接里的访问密钥不正确，请重新输入。' : '');
      return;
    }
    showBootError(err);
  }
}

bus.on('state', scheduleRender);
bus.on('busy', scheduleRender);
bus.on('resource', scheduleRender);
bus.on('state-error', (err) => {
  if (err?.code === 'NETWORK') setConnState('offline');
});

function init() {
  installDelegates();
  installTooltip();
  installShortcuts();
  applyTheme(currentTheme(), false);
  const paletteButton = $('#palette-btn');
  if (paletteButton) paletteButton.innerHTML = htmlValue(icon('command'));
  if (window.matchMedia) {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => { if (currentTheme() === 'auto') scheduleRender(); };
    if (media.addEventListener) media.addEventListener('change', onChange);
  }
  boot();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
