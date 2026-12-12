/* 启动、解锁、实时事件、左侧菜单与外观。 */

const THEME_KEY = 'agy-console-theme';
const NAV_KEY = 'agy-console-nav';
const NARROW_QUERY = '(max-width: 860px)';
const THEME_LABELS = { auto: '跟随系统', light: '浅色', dark: '深色' };
const CONN_LABELS = { connecting: '连接中', live: '已连接', reconnecting: '重新连接中', offline: '已断开' };
const PAGE_ORDER = ['home', 'accounts', 'processes', 'sessions', 'usage', 'settings', 'logs'];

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
  applyHeatPalette();
}
/** The theme in effect: the chosen one, or the system's when following it. */
function resolvedTheme() {
  const theme = document.documentElement.dataset.theme;
  if (theme === 'light' || theme === 'dark') return theme;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

// ===== 热力图配色：预设或逐档自定义，浅色和深色各一套，存在这个浏览器里 =====
const HEAT_KEY = 'agy-console-heat';
const HEAT_LEVEL_NAMES = ['没有用量', '少', '中', '多', '很多'];
const HEAT_PRESETS = {
  terracotta: { label: '赤陶', light: ['#eae8df', '#eba48a', '#df8461', '#c9623d', '#8a3c22'], dark: ['#3a3a37', '#a8553a', '#c96442', '#e39a7c', '#f0bba4'] },
  ocean: { label: '海蓝', light: ['#e6e9ee', '#a9c8ef', '#6fa3e6', '#2f7fd8', '#1b4f8f'], dark: ['#343a40', '#25508a', '#2f6fc0', '#5d9be6', '#a6c8f2'] },
  forest: { label: '森绿', light: ['#e6ebe5', '#9fd8c3', '#5fbf9d', '#00a383', '#00654f'], dark: ['#323a36', '#0f6650', '#13906f', '#3cbf98', '#94e0c6'] },
  violet: { label: '紫藤', light: ['#ebe8f0', '#c8b6ea', '#a68ad9', '#7f5bc4', '#4f3289'], dark: ['#38353f', '#55408a', '#7356b8', '#9f86dc', '#cdbdf0'] },
  graphite: { label: '石墨', light: ['#eceae4', '#c9c5ba', '#a29d8f', '#76705f', '#47423a'], dark: ['#363633', '#55534d', '#7a776f', '#a5a196', '#d4d0c5'] }
};
function heatSettings() {
  const out = { preset: 'terracotta', custom: {} };
  try {
    const saved = JSON.parse(localStorage.getItem(HEAT_KEY) || 'null');
    if (HEAT_PRESETS[saved?.preset]) out.preset = saved.preset;
    for (const mode of ['light', 'dark']) {
      const list = saved?.custom?.[mode];
      if (Array.isArray(list) && list.length === 5 && list.every(c => /^#[0-9a-f]{6}$/i.test(c))) out.custom[mode] = list.map(c => c.toLowerCase());
    }
  } catch {}
  return out;
}
function heatColors(heat = heatSettings(), mode = resolvedTheme()) {
  return [...(heat.custom?.[mode] || HEAT_PRESETS[heat.preset][mode])];
}
function applyHeatPalette() {
  const heat = heatSettings();
  const style = document.documentElement.style;
  const standard = heat.preset === 'terracotta' && !heat.custom.light && !heat.custom.dark;
  const colors = heatColors(heat);
  colors.forEach((color, level) => {
    if (standard) style.removeProperty(`--heat-${level}`);
    else style.setProperty(`--heat-${level}`, color);
  });
}
function saveHeatSettings(next) {
  try { localStorage.setItem(HEAT_KEY, JSON.stringify(next)); } catch {}
  applyHeatPalette();
}
function cycleTheme() {
  const order = ['auto', 'light', 'dark'];
  const next = order[(order.indexOf(currentTheme()) + 1) % order.length];
  applyTheme(next);
  renderCurrentPage();
  toast(`外观：${THEME_LABELS[next]}`, 'info', { timeout: 1600 });
}

// ===== 侧栏：宽屏可以收起成只有图标的窄栏，窄屏是抽屉 =====
let navResizeTimer = null;
function navCollapsed() {
  return document.documentElement.hasAttribute('data-nav-collapsed');
}
function storedNavCollapsed() {
  try { return localStorage.getItem(NAV_KEY) === 'collapsed'; } catch { return false; }
}
function applyNavCollapsed(collapsed, persist = true) {
  document.documentElement.toggleAttribute('data-nav-collapsed', collapsed);
  if (persist) {
    try { localStorage.setItem(NAV_KEY, collapsed ? 'collapsed' : 'expanded'); } catch {}
  }
  const button = $('#nav-collapse');
  if (button) {
    button.innerHTML = htmlValue(icon(collapsed ? 'panelOpen' : 'panelClose'));
    button.setAttribute('aria-label', collapsed ? '展开侧栏' : '收起侧栏');
    button.setAttribute('aria-expanded', String(!collapsed));
    button.dataset.tip = `${collapsed ? '展开' : '收起'}侧栏（[）`;
  }
  // In the narrow bar the labels are hidden, so each link names itself on hover.
  for (const link of $$('#nav a[data-page]')) {
    const label = link.querySelector('.nav-label')?.textContent || '';
    if (collapsed) link.dataset.tip = label;
    else delete link.dataset.tip;
  }
  renderSidebar();
  // Charts measure their container: draw them again once the menu has finished moving.
  clearTimeout(navResizeTimer);
  navResizeTimer = setTimeout(scheduleRender, 260);
}
function toggleNav() {
  if (window.matchMedia(NARROW_QUERY).matches) document.body.classList.toggle('nav-open');
  else applyNavCollapsed(!navCollapsed());
}

// ===== 渲染调度：同一帧内的多次更新只渲染一次 =====
let renderPending = false;
function scheduleRender() {
  if (renderPending) return;
  renderPending = true;
  requestAnimationFrame(() => {
    renderPending = false;
    renderSidebar();
    renderCurrentPage();
  });
}

function setConnState(state) {
  store.conn = state;
  const el = $('#conn');
  if (!el) return;
  el.dataset.state = state;
  el.textContent = CONN_LABELS[state] || state;
  el.dataset.tip = `实时更新：${CONN_LABELS[state] || state}`;
}

function navBadge(page, content, tone = 'muted', label = '') {
  const link = $(`#nav a[data-page="${page}"] .nav-badge`);
  if (!link) return;
  link.hidden = !content;
  link.dataset.tone = tone;
  link.dataset.kind = /^\d+$/.test(content || '') ? 'count' : 'word';
  link.textContent = content || '';
  link.setAttribute('aria-label', label);
}

function renderSidebar() {
  const state = store.state;
  if (!state) return;
  const procs = state.processes || {};
  navBadge('processes', procs.total ? String(procs.total) : '', procs.attention ? 'critical' : 'muted',
    procs.attention ? `${procs.total} 个进程，${procs.attention} 个需要处理` : `${procs.total || 0} 个进程`);
  const sw = state.switch || {};
  navBadge('accounts', sw.pending ? '等待' : (sw.recommendation ? '建议' : ''), sw.pending ? 'accent' : 'warning',
    sw.pending ? '有等待中的切换' : '建议切换账号');
  const active = (state.overview?.accounts || []).find(acc => acc.isActive) || null;
  if (navCollapsed()) {
    patch($('#side-account'), html`<a class="side-mini" href="#/accounts" data-tip="${active
      ? [`当前账号 ${active.email}`, ...POOLS.map((pool) => {
        const avail = active.pools?.[pool];
        return `${POOL_LABELS[pool]} ${avail ? `${avail.estimated ? '≈' : ''}${Math.round(avail.frac * 100)}%` : '—'}`;
      })].join('\n')
      : 'agy 未登录'}" aria-label="当前账号">${POOLS.map((pool) => {
        const avail = active?.pools?.[pool];
        return html`<span class="side-mini-bar" data-level="${quotaLevel(avail ? avail.frac : null)}"><span style="height:${avail ? Math.round(avail.frac * 100) : 0}%"></span></span>`;
      })}</a>`);
    return;
  }
  patch($('#side-account'), active
    ? html`<a class="side-account" href="#/accounts">
        <span class="side-label">当前账号</span>
        <span class="side-email" title="${active.email}">${active.email}</span>
        ${POOLS.map((pool) => {
          const avail = active.pools?.[pool];
          const pct = avail ? Math.round(avail.frac * 100) : null;
          return html`<span class="side-pool" data-level="${quotaLevel(avail ? avail.frac : null)}" data-tip="${poolTip(active, pool)}">
            <span class="side-pool-name">${POOL_LABELS[pool]}</span>
            <span class="side-pool-track"><span style="width:${pct ?? 0}%"></span></span>
            <span class="side-pool-value">${pct === null ? '—' : `${avail.estimated ? '≈' : ''}${pct}%`}</span>
          </span>`;
        })}
      </a>`
    : html`<a class="side-account" href="#/accounts"><span class="side-label">当前账号</span><span class="side-email muted">agy 未登录</span></a>`);
}

// ===== 解锁 =====
function showLock(message = '') {
  closeEventStream();
  if (dialogEl().open) closeDialog(null);
  document.body.classList.add('locked');
  $('#lock').hidden = false;
  const hint = $('#unlock-error');
  hint.textContent = message;
  hint.hidden = !message;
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
    try {
      await api.post('/api/session', { key }, { auth: false });
      setState(await api.get('/api/state'));
      startApp();
    } catch (err) {
      error.textContent = err.status === 401 ? '访问密钥不正确。' : err.message;
      error.hidden = false;
      input.select();
    } finally {
      button.disabled = false;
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
  if (name === 'log') noticeForLogEntry(payload);
  if (name === 'changed') {
    const topics = payload.topics || [];
    if (topics.some(topic => topic === 'accounts' || topic === 'processes' || topic === 'settings')) refreshState({ soon: true });
    if (topics.includes('settings')) invalidateResources('settings');
    // Pages that are not open read fresh usage the next time they mount.
    if (topics.includes('usage')) invalidateResources('usage');
  }
  if (currentPage && typeof currentPage.onServerEvent === 'function') {
    try { currentPage.onServerEvent(name, payload); } catch (err) { console.error(err); }
  }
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
  for (const name of ['changed', 'log']) {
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
    if ((await sessionStillValid()) === false) {
      showLock('登录已过期，请重新输入访问密钥。');
      return;
    }
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(() => { if (eventSource === source) openEventStream(); }, 5000);
  };
}

// ===== 快捷键：数字键切换页面，N 新建任务 =====
function isTypingTarget(el) {
  return Boolean(el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)));
}
function installShortcuts() {
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && document.body.classList.contains('nav-open')) {
      document.body.classList.remove('nav-open');
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || dialogEl().open || isTypingTarget(event.target)) return;
    if (document.body.classList.contains('locked') || !store.state) return;
    if (event.key === '[') {
      event.preventDefault();
      toggleNav();
      return;
    }
    if (event.key === 'n' || event.key === 'N') {
      event.preventDefault();
      openLaunchDialog();
      return;
    }
    const index = Number(event.key) - 1;
    if (Number.isInteger(index) && PAGE_ORDER[index]) {
      event.preventDefault();
      navigate(PAGE_ORDER[index]);
    }
  });
}

// ===== 启动 =====
let appStarted = false;
function startApp() {
  hideLock();
  route();
  renderSidebar();
  openEventStream();
  if (appStarted) return;
  appStarted = true;
  window.addEventListener('hashchange', route);
  // The header of each page sticks to the top of #view; give it a hairline once content scrolls under it.
  const view = $('#view');
  view.addEventListener('scroll', () => {
    view.classList.toggle('scrolled', view.scrollTop > 4);
  }, { passive: true });
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(scheduleRender, 160);
  });
  setInterval(() => {
    if (document.body.classList.contains('locked')) return;
    // A hidden page keeps reading the state only to send notifications.
    if (document.hidden && !notifyActive()) return;
    const age = Date.now() - store.stateAt;
    if (age > (store.conn === 'live' ? 30000 : 15000)) refreshState();
    else if (!document.hidden) scheduleRender();
  }, 15000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !document.body.classList.contains('locked') && Date.now() - store.stateAt > 10000) refreshState();
  });
}

function showBootError(err) {
  patch($('#view'), html`<div class="page">${emptyState('管理台暂时打不开', err?.message || '读取状态没有成功。', html`<button type="button" class="btn primary" data-action="boot-retry">重试</button>`)}</div>`);
  setConnState('offline');
}

async function boot() {
  const rejected = document.body.dataset.keyState === 'rejected' ? '链接里的访问密钥不正确，请重新输入。' : '';
  try {
    // The session cookie is HttpOnly, so ask the server whether it is still valid.
    const session = await api.get('/api/session', undefined, { auth: false });
    if (!session?.authenticated) {
      showLock(rejected);
      return;
    }
    setState(await api.get('/api/state', undefined, { auth: false }));
    startApp();
  } catch (err) {
    if (err?.status === 401) showLock(rejected);
    else showBootError(err);
  }
}

defineActions({
  'boot-retry': () => boot(),
  'cycle-theme': () => cycleTheme(),
  'nav-toggle': () => document.body.classList.toggle('nav-open'),
  'nav-collapse': () => applyNavCollapsed(!navCollapsed()),
  'nav-close': () => document.body.classList.remove('nav-open')
});

bus.on('state', scheduleRender);
bus.on('state', notifyProcessAlerts);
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
  // Following the system: custom heatmap colours switch with it.
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    applyHeatPalette();
    renderCurrentPage();
  });
  applyNavCollapsed(storedNavCollapsed(), false);
  $('#nav-toggle').innerHTML = htmlValue(icon('menu'));
  for (const link of $$('#nav a[data-page]')) {
    const name = link.dataset.icon;
    link.insertAdjacentHTML('afterbegin', htmlValue(icon(name)));
  }
  // Clicking outside an open menu closes it.
  document.addEventListener('click', (event) => {
    const inside = event.target.closest ? event.target.closest('details.menu') : null;
    closeMenus(inside);
  });
  boot();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
