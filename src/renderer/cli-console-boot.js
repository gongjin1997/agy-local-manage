/* ==========================================================================
   agy CLI 管理台 · 启动
   ========================================================================== */

applyTheme(localStorage.getItem('agy-account-ui-theme-v2') || 'light');
applyDensity(localStorage.getItem('agy-account-ui-density-v1'));
syncNavLayout();
narrowMq.addEventListener('change', syncNavLayout);

const edgeBtn = byId('sidebar-toggle-edge');
if (edgeBtn) edgeBtn.onclick = toggleNav;
const mobileBtn = byId('mobile-menu-btn');
if (mobileBtn) mobileBtn.onclick = toggleNav;
byId('nav-scrim').onclick = closeNavDrawer;

/* 右上角主题弹出菜单 */
const themeBtn = byId('theme-toggle');
const themePopover = byId('theme-popover');
const themeMenu = byId('theme-menu');
function closeThemeMenu() {
  if (!themePopover) return;
  themePopover.hidden = true;
  themeBtn?.setAttribute('aria-expanded', 'false');
}
if (themeBtn && themePopover) {
  themeBtn.onclick = e => {
    e.stopPropagation();
    const open = themePopover.hidden;
    themePopover.hidden = !open;
    themeBtn.setAttribute('aria-expanded', String(open));
  };
  themePopover.onclick = e => {
    const pick = e.target.closest('[data-theme-pick]');
    if (!pick) return;
    applyTheme(pick.dataset.themePick);
    closeThemeMenu();
  };
  document.addEventListener('mousedown', e => {
    if (!themePopover.hidden && themeMenu && !themeMenu.contains(e.target)) closeThemeMenu();
  });
}

const hdrRefresh = byId('hdr-refresh-btn');
if (hdrRefresh) {
  hdrRefresh.onclick = () => withBusy(hdrRefresh, async () => {
    await refreshAll();
    bus.emit('header:refresh', state.page);
    toast('已刷新当前数据。', 'success', 2000);
  });
}

byId('palette-btn').onclick = openPalette;
byId('me-card').onclick = () => { const acc = activeAccount(); navigate('accounts', acc ? { id: acc.accountId } : {}); };
byId('dialog-close').onclick = closeDialog;
byId('dialog').addEventListener('close', () => {
  if (dialogCleanup) { const f = dialogCleanup; dialogCleanup = null; try { f(); } catch {} }
  byId('dialog-body').replaceChildren();
});
byId('drawer-close').onclick = () => drawer.close();
byId('drawer-scrim').onclick = () => drawer.close();

document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!byId('unlock').hidden) return; openPalette(); return; }
  if (e.key === 'Escape') {
    if (themePopover && !themePopover.hidden) { closeThemeMenu(); return; }
    if (drawer.isOpen() && !byId('dialog').open && !byId('confirm-dialog').open) drawer.close();
  }
});

document.addEventListener('click', e => {
  const acc = e.target.closest('[data-open-account]');
  if (acc && !e.target.closest('[data-stop]')) {
    e.preventDefault();
    const id = acc.dataset.openAccount;
    if (hooks.openAccount) hooks.openAccount(id); else navigate('accounts', { id });
    return;
  }
  const ses = e.target.closest('[data-open-session]');
  if (ses) {
    e.preventDefault();
    if (hooks.openSession) hooks.openSession(ses.dataset.openSession, ses.dataset.source || 'cli');
    else navigate('sessions', { id: ses.dataset.openSession });
    return;
  }
  const r = e.target.closest('[data-route]');
  if (r && !r.matches('a[href]')) {
    e.preventDefault();
    const params = r.dataset.routeTab ? { tab: r.dataset.routeTab } : {};
    navigate(r.dataset.route, params);
  }
});

addEventListener('hashchange', route);

function takeKeyFromUrl() {
  const url = new URL(location.href);
  const param = url.searchParams.get('key');
  if (param) {
    sessionStorage.setItem('agy-account-ui-key', param);
    url.searchParams.delete('key');
    history.replaceState(null, '', url.pathname + url.search + url.hash);
  }
  state.key = sessionStorage.getItem('agy-account-ui-key') || '';
}

let booted = false;
async function bootstrap() {
  if (!state.key) { showUnlock(true); return; }
  showUnlock(false);
  if (!booted) { booted = true; route(); }
  setLive('busy', '连接中');
  await Promise.all([load('overview', { force: true, silent: false }), load('routing', { force: true }), load('alerts', { force: true })]);
  void connectEvents();
}

byId('unlock-form').onsubmit = async e => {
  e.preventDefault();
  const key = byId('unlock-key').value.trim();
  if (!key) return;
  state.key = key;
  sessionStorage.setItem('agy-account-ui-key', key);
  try {
    await api('/api/accounts');
    byId('unlock-key').value = '';
    void bootstrap();
  } catch {}
};

setInterval(() => {
  if (document.hidden || !state.key || state.sseConnected) return;
  void refreshAll();
}, 45000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !state.key) return;
  if (Date.now() - (state.loaded.overview || 0) > 30000) void refreshAll();
  if (!state.sseConnected) void connectEvents();
});

takeKeyFromUrl();
void bootstrap();
