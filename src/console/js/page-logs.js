/* 日志页：管理台的操作记录，新记录实时追加。 */

const LOG_LEVELS = [['all', '全部'], ['audit', '操作'], ['warn', '提醒'], ['error', '错误'], ['info', '信息']];
const LOG_CATEGORIES = [['all', '全部类别'], ['accounts', '账号'], ['processes', '进程'], ['settings', '设置'], ['system', '管理台']];
const LEVEL_TONES = { info: 'muted', audit: 'accent', warn: 'warning', error: 'critical' };
const LEVEL_LABELS = { info: '信息', audit: '操作', warn: '提醒', error: '错误' };
const logsView = { level: 'all', category: 'all', query: '', items: [], latestSeq: 0, loaded: false, error: null };

async function loadLogs() {
  try {
    const out = await api.get('/api/logs', { limit: 500 });
    logsView.items = out.items || [];
    logsView.latestSeq = out.latestSeq || 0;
    logsView.loaded = true;
    logsView.error = null;
  } catch (err) {
    logsView.error = err;
  }
  renderCurrentPage();
}

function appendLogEntry(entry) {
  if (!logsView.loaded || !entry || entry.seq <= logsView.latestSeq) return;
  logsView.items.push(entry);
  logsView.latestSeq = entry.seq;
  if (logsView.items.length > 500) logsView.items.splice(0, logsView.items.length - 500);
}

function visibleLogs() {
  const q = logsView.query.trim().toLowerCase();
  return logsView.items.filter((row) => {
    if (logsView.level !== 'all' && row.level !== logsView.level) return false;
    if (logsView.category !== 'all' && row.category !== logsView.category) return false;
    if (q && !`${row.message} ${row.detail}`.toLowerCase().includes(q)) return false;
    return true;
  }).reverse();
}

definePage('logs', {
  title: '日志',
  mount(view) {
    patch(view, html`<div class="page fill">
      <header class="page-head">
        <div class="grow"><h1>日志</h1><p class="muted">切换账号、停止和续跑进程、修改设置的记录，保留最近 500 条。</p></div>
        <div class="page-actions"><button type="button" class="btn" data-action="logs-clear">${icon('trash')}清空</button></div>
      </header>
      <div class="toolbar">
        <div class="segmented" role="group" aria-label="级别" id="logs-levels"></div>
        <select data-change="logs-category" aria-label="类别" id="logs-category">${LOG_CATEGORIES.map(([value, label]) => html`<option value="${value}">${label}</option>`)}</select>
        <input type="search" id="logs-search" data-input="logs-search" placeholder="搜索记录" aria-label="搜索记录">
      </div>
      <div id="logs-body" class="fill-body"></div>
    </div>`);
    $('#logs-category').value = logsView.category;
    $('#logs-search').value = logsView.query;
    loadLogs();
    this.render();
  },
  render() {
    patch($('#logs-levels'), LOG_LEVELS.map(([key, label]) => html`<button type="button" data-action="logs-level" data-level="${key}" aria-pressed="${ariaBool(logsView.level === key)}">${label}</button>`));
    if (!logsView.loaded) {
      patch($('#logs-body'), logsView.error ? errorBox(logsView.error, 'logs-reload') : skeleton(5));
      return;
    }
    const rows = visibleLogs();
    patch($('#logs-body'), rows.length
      ? html`<ol class="log-list">${rows.map(row => html`<li class="log-row">
          <time datetime="${row.timestamp}" title="${fmtDateTime(row.timestamp)}">${fmtClock(row.timestamp)}</time>
          <span class="badge" data-tone="${LEVEL_TONES[row.level] || 'muted'}">${LEVEL_LABELS[row.level] || row.level}</span>
          <span class="log-text">${row.message}${row.detail ? html`<span class="muted"> · ${row.detail}</span>` : ''}</span>
        </li>`)}</ol>`
      : emptyState('没有符合条件的记录'));
  },
  onServerEvent(name, payload) {
    if (name === 'log') {
      appendLogEntry(payload);
      renderCurrentPage();
    }
  }
});

defineActions({
  'logs-level': (el) => {
    logsView.level = el.dataset.level;
    renderCurrentPage();
  },
  'logs-reload': () => loadLogs(),
  'logs-clear': async () => {
    const ok = await confirmAction({ title: '清空日志', message: '清空全部操作记录？', confirmLabel: '清空', danger: true });
    if (!ok) return;
    runTask('logs-clear', async () => {
      await api.post('/api/logs/clear');
      logsView.latestSeq = 0;
      await loadLogs();
    }, { success: '已清空。' });
  }
});
defineInputs({
  'logs-category': (el) => {
    logsView.category = el.value;
    renderCurrentPage();
  },
  'logs-search': (el) => {
    logsView.query = el.value;
    renderCurrentPage();
  }
});
