/* 启动、解锁、实时事件、左侧菜单与外观。 */

const THEME_KEY = 'agy-console-theme';
const THEME_LABELS = { auto: '跟随系统', light: '浅色', dark: '深色' };
const CONN_LABELS = { connecting: '连接中', live: '已连接', reconnecting: '重新连接中', offline: '已断开' };
const PAGE_ORDER = ['accounts', 'processes', 'sessions', 'usage', 'settings', 'logs'];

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
}

function navBadge(page, content, tone = 'muted', label = '') {
  const link = $(`#nav a[data-page="${page}"] .nav-badge`);
  if (!link) return;
  link.hidden = !content;
  link.dataset.tone = tone;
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
