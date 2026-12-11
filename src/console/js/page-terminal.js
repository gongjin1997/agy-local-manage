/* 终端页：agy 版本与更新、MCP、插件、远程控制、会话存档和命令帮助。
 * 每个操作都对应服务端的一个具名动作，页面不会拼接任意命令。 */

const terminalView = { helpOpen: false, archiveLoaded: false, archiveQuery: '' };

function loadTerminal(kind, force = false) {
  const loaders = {
    runtime: () => api.get('/api/runtime'),
    mcp: () => api.get('/api/terminal/list', { kind: 'mcp' }),
    plugin: () => api.get('/api/terminal/list', { kind: 'plugin' }),
    remote: () => api.get('/api/terminal/list', { kind: 'remote-control' }),
    conversations: () => api.get('/api/terminal/list', { kind: 'conversations' }),
    catalog: () => api.get('/api/terminal', { refresh: force ? 1 : undefined })
  };
  return loadResource(`term:${kind}`, loaders[kind], { ttl: kind === 'catalog' ? 600000 : 60000, force }).catch(() => {});
}
function terminalBlock(kind, renderData) {
  const entry = peekResource(`term:${kind}`);
  if (entry?.data) return renderData(entry.data);
  if (entry?.error) {
    return html`<div class="error-box"><span class="error-text">${entry.error.message}</span><button type="button" class="btn sm" data-action="term-reload" data-kind="${kind}">重试</button></div>`;
  }
  return html`<div class="card-body"><span class="skeleton"></span><span class="skeleton w-60"></span></div>`;
}
async function terminalAction(body, { key, success, confirm: confirmOptions, resource } = {}) {
  if (confirmOptions && !(await confirmAction(confirmOptions))) return undefined;
  return runTask(key || `term:${body.kind}:${body.action}:${body.name || ''}`, async () => {
    const out = await api.post('/api/terminal/action', body);
    if (resource) setResource(`term:${resource}`, out);
    return out;
  }, { success });
}

function renderRuntimeCard(runtime) {
  return html`<div class="card-body stack-lg">
    <dl class="kv">
      <dt>版本</dt><dd>${runtime.version || html`<span class="muted">未检测到</span>`}</dd>
      <dt>可执行文件</dt><dd class="mono break">${runtime.executable || '—'}</dd>
      <dt>运行中的进程</dt><dd>${(runtime.processes || []).length ? `${runtime.processes.length} 个` : '没有'}</dd>
      <dt>状态栏适配</dt><dd>${runtime.adapter?.isAdapted ? '已接入' : '未接入（可选）'}</dd>
    </dl>
    <div class="row wrap">
      <button type="button" class="btn" data-action="term-update"${busyAttrs('term:update')}>${icon('download')}检查并安装更新</button>
      <button type="button" class="btn ghost" data-action="term-changelog"${busyAttrs('term:changelog')}>更新日志</button>
    </div>
  </div>`;
}
function renderInventory(kind, data) {
  const items = data.items || [];
  const removeAction = kind === 'plugin' ? 'uninstall' : 'remove';
  const list = items.length ? html`<div class="list">${items.map(item => html`<div class="list-item">
      <div class="list-main"><span class="list-title">${item.name}</span><span class="list-sub">${[item.type, item.version].filter(Boolean).join(' · ') || ' '}</span></div>
      ${item.enabled === null || item.enabled === undefined ? html`<span class="muted small">状态未知</span>` : html`<label class="toggle" title="${item.enabled ? '已启用' : '已停用'}">
        <input type="checkbox" data-change="term-toggle" data-kind="${kind}" data-name="${item.name}"${attrIf('checked', item.enabled)}${attrIf('disabled', isBusy(`term:${kind}:toggle:${item.name}`))}><span class="track"></span></label>`}
      <button type="button" class="icon-btn sm" data-action="term-remove" data-kind="${kind}" data-name="${item.name}" data-op="${removeAction}" aria-label="移除 ${item.name}" title="移除"${busyAttrs(`term:${kind}:${removeAction}:${item.name}`)}>${icon('trash')}</button>
    </div>`)}</div>` : html`<div class="empty"><p>${kind === 'mcp' ? '还没有配置 MCP 服务。' : '还没有安装插件。'}</p></div>`;
  const form = kind === 'mcp'
    ? html`<form data-form="term-mcp-add" class="row wrap" style="padding:12px 16px;border-top:1px solid var(--border)">
        <input class="input sm" name="name" placeholder="名称" required maxlength="101" style="width:140px" aria-label="MCP 名称">
        <input class="input sm grow" name="endpoint" placeholder="https://example.com/mcp" required type="url" aria-label="服务地址" style="min-width:200px">
        <button type="submit" class="btn sm"${busyAttrs('term:mcp:add')}>${icon('plus')}添加</button>
      </form>`
    : html`<form data-form="term-plugin-install" class="row wrap" style="padding:12px 16px;border-top:1px solid var(--border)">
        <input class="input sm grow" name="name" placeholder="插件名，或 插件名@市场名" required aria-label="插件名" style="min-width:200px">
        <button type="submit" class="btn sm"${busyAttrs('term:plugin:install')}>${icon('download')}安装</button>
      </form>`;
  return html`${list}${form}`;
}
function renderRemote(data) {
  const status = String(data.text || '状态未知');
  const running = /running|active|started|运行/i.test(status) && !/not\s+running|stopped/i.test(status);
  return html`<div class="card-body stack">
    <div class="row">${toneIcon(running ? 'good' : 'muted')}<span>守护进程：${status}</span></div>
    <div class="row wrap">
      <button type="button" class="btn sm" data-action="term-remote" data-op="start"${busyAttrs('term:remote-control:start:')}>${icon('play')}启动</button>
      <button type="button" class="btn sm" data-action="term-remote" data-op="stop"${busyAttrs('term:remote-control:stop:')}>${icon('power')}停止</button>
    </div>
  </div>`;
}
function renderArchive() {
  if (!terminalView.archiveLoaded) {
    return html`<div class="empty"><p>列出 agy 保存的全部会话，可以压缩或清理不再需要的会话。</p><button type="button" class="btn sm" data-action="term-archive-load">${icon('table')}读取会话列表</button></div>`;
  }
  return terminalBlock('conversations', (data) => {
    const query = terminalView.archiveQuery.trim().toLowerCase();
    const rows = (data.conversations || []).filter(c => !query || [c.id, c.title, c.cwd].join(' ').toLowerCase().includes(query));
    return html`<div class="toolbar"><label class="search">${icon('search')}<input class="input sm" type="search" id="term-archive-search" data-input="term-archive-search" value="${terminalView.archiveQuery}" placeholder="搜索会话" aria-label="搜索会话存档"></label><span class="muted small">共 ${fmtInt((data.conversations || []).length)} 个</span></div>
      ${rows.length ? html`<div class="table-wrap" style="max-height:420px;overflow:auto"><table class="table responsive">
        <thead><tr><th>会话</th><th>大小</th><th>修改时间</th><th>状态</th><th class="right">操作</th></tr></thead>
        <tbody>${rows.slice(0, 200).map(c => html`<tr>
          <td data-label="会话"><div class="acct-cell"><span class="break">${c.title}</span><span class="muted small mono">${c.id.slice(0, 8)}${c.cwd ? html` · <span title="${c.cwd}">${basename(c.cwd)}</span>` : ''}</span></div></td>
          <td data-label="大小" class="nowrap">${c.size}</td>
          <td data-label="修改时间" class="nowrap">${c.modified}</td>
          <td data-label="状态"><span class="badge">${c.status}</span></td>
          <td class="actions"><div class="row">
            <button type="button" class="btn xs" data-action="term-archive" data-op="compact" data-id="${c.id}">压缩</button>
            <button type="button" class="btn xs" data-action="term-archive" data-op="undo" data-id="${c.id}">撤销压缩</button>
            <button type="button" class="btn xs danger" data-action="term-archive" data-op="clean" data-id="${c.id}">清理</button>
          </div></td>
        </tr>`)}</tbody>
      </table></div>` : html`<div class="empty"><p>没有符合条件的会话。</p></div>`}`;
  });
}
function renderHelp() {
  if (!terminalView.helpOpen) {
    return html`<div class="empty"><p>查看本机 agy 支持的命令与参数说明。</p><button type="button" class="btn sm" data-action="term-help-open">${icon('terminal')}读取命令列表</button></div>`;
  }
  return terminalBlock('catalog', data => html`<div class="list">${(data.commands || []).map(cmd => html`<div class="list-item">
    <div class="list-main"><span class="list-title mono">agy ${cmd.name}</span><span class="list-sub">${cmd.description}</span></div>
    <div class="row wrap" style="justify-content:flex-end">
      <button type="button" class="btn xs" data-action="term-help" data-name="${cmd.name}">说明</button>
      ${(cmd.actions || []).map(sub => html`<button type="button" class="btn xs ghost" data-action="term-help" data-name="${cmd.name}" data-sub="${sub}">${sub}</button>`)}
    </div>
  </div>`)}</div>`);
}

const ARCHIVE_LABELS = { compact: '压缩', undo: '撤销压缩', clean: '清理' };
async function runArchiveAction(op, id) {
  const label = ARCHIVE_LABELS[op];
  const preview = await runTask(`term:archive:${id}`, () => api.post('/api/terminal/action', { kind: 'conversations', action: op, name: id, apply: false }));
  if (!preview) return;
  const ok = await confirmAction({
    title: `${label}会话 ${id.slice(0, 8)}？`,
    message: '下面是 agy 的预演结果，确认后才会真正执行。',
    detail: preview.text || '（agy 没有输出）',
    confirmLabel: label,
    danger: op === 'clean'
  });
  if (!ok) return;
  await runTask(`term:archive:${id}`, async () => {
    const out = await api.post('/api/terminal/action', { kind: 'conversations', action: op, name: id, apply: true });
    toast(out.text ? out.text.split('\n').slice(-1)[0] : `已${label}。`, 'good');
    invalidateResources('sessions');
    await loadTerminal('conversations', true);
  });
}

defineActions({
  'term-reload': el => { loadTerminal(el.dataset.kind, true); renderCurrentPage(); },
  'term-update': () => terminalAction({ kind: 'update', action: 'update' }, {
    key: 'term:update',
    confirm: { title: '更新 agy？', message: '会运行 agy update。更新期间请不要启动 agy。', confirmLabel: '开始更新' }
  }).then((out) => {
    if (!out) return;
    toast(`更新完成：${out.text}`, 'good');
    loadTerminal('runtime', true);
  }),
  'term-changelog': () => runTask('term:changelog', async () => {
    const out = await api.get('/api/terminal/list', { kind: 'changelog' });
    openDialog({ title: 'agy 更新日志', wide: true, body: html`<pre class="code">${out.text || '没有内容。'}</pre>` });
  }),
  'term-remove': (el) => {
    const { kind, name, op } = el.dataset;
    return terminalAction({ kind, action: op, name }, {
      resource: kind,
      success: `已移除 ${name}。`,
      confirm: { title: `移除 ${name}？`, message: kind === 'mcp' ? '会从 agy 的 MCP 配置中删除这个服务。' : '会卸载这个插件。', confirmLabel: '移除', danger: true }
    });
  },
  'term-remote': el => terminalAction({ kind: 'remote-control', action: el.dataset.op }, { resource: 'remote', success: el.dataset.op === 'start' ? '已启动远程控制。' : '已停止远程控制。' }),
  'term-archive-load': () => { terminalView.archiveLoaded = true; loadTerminal('conversations'); renderCurrentPage(); },
  'term-archive': el => runArchiveAction(el.dataset.op, el.dataset.id),
  'term-help-open': () => { terminalView.helpOpen = true; loadTerminal('catalog'); renderCurrentPage(); },
  'term-help': el => runTask(`term:help:${el.dataset.name}:${el.dataset.sub || ''}`, async () => {
    const out = await api.get('/api/terminal/help', { name: el.dataset.name, sub: el.dataset.sub || undefined });
    openDialog({ title: out.command, wide: true, body: html`<pre class="code">${out.help || '没有说明。'}</pre>` });
  }),
  'term-logout': () => terminalAction({ kind: 'logout', action: 'logout' }, {
    key: 'term:logout',
    confirm: {
      title: '退出 agy 登录？',
      message: '会先把当前登录保存到账号库，再运行 agy logout。',
      detail: '之后可以在账号页切换回来。',
      confirmLabel: '退出登录',
      danger: true
    }
  }).then((out) => {
    if (!out) return;
    applyOverview(out);
    refreshState({ soon: true });
    toast('已退出 agy 登录。', 'good');
  })
});
defineForms({
  'term-mcp-add': (form) => {
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    return terminalAction({ kind: 'mcp', action: 'add', name: String(data.get('name')).trim(), endpoint: String(data.get('endpoint')).trim() }, {
      key: 'term:mcp:add', resource: 'mcp', success: '已添加 MCP 服务。'
    }).then(out => out && form.reset());
  },
  'term-plugin-install': (form) => {
    if (!form.reportValidity()) return;
    const name = String(new FormData(form).get('name')).trim();
    return terminalAction({ kind: 'plugin', action: 'install', name }, { key: 'term:plugin:install', resource: 'plugin', success: `已安装 ${name}。` })
      .then(out => out && form.reset());
  }
});
defineInputs({
  'term-toggle': (el) => {
    const { kind, name } = el.dataset;
    const enable = el.checked;
    terminalAction({ kind, action: enable ? 'enable' : 'disable', name }, {
      key: `term:${kind}:toggle:${name}`,
      resource: kind,
      success: `${name} 已${enable ? '启用' : '停用'}。`
    }).then((out) => {
      if (!out) {
        el.checked = !enable;
      }
    });
  },
  'term-archive-search': (el) => { terminalView.archiveQuery = el.value; renderCurrentPage(); }
});

definePage('terminal', {
  title: '终端',
  mount(view) {
    patch(view, html`<div class="page">
      <div class="page-head"><div><h1>终端</h1><p>管理本机 agy 的扩展与维护操作。这些操作会在运行管理台的电脑上执行。</p></div></div>
      <div class="grid-2">
        <section class="card" aria-labelledby="term-rt-title"><div class="card-head"><h2 id="term-rt-title">agy</h2></div><div id="term-runtime"></div></section>
        <section class="card" aria-labelledby="term-login-title"><div class="card-head"><h2 id="term-login-title">登录与远程控制</h2></div>
          <div class="card-body stack"><p class="muted small">退出登录前会自动保存当前账号，之后可以在账号页切换回来。</p><div><button type="button" class="btn danger sm" data-action="term-logout" id="term-logout">${icon('logout')}退出 agy 登录</button></div></div>
          <div id="term-remote"></div>
        </section>
      </div>
      <div class="grid-2">
        <section class="card" aria-labelledby="term-mcp-title"><div class="card-head"><h2 id="term-mcp-title">MCP 服务</h2><button type="button" class="icon-btn sm" data-action="term-reload" data-kind="mcp" aria-label="刷新 MCP 列表">${icon('refresh')}</button></div><div class="card-body flush" id="term-mcp"></div></section>
        <section class="card" aria-labelledby="term-plugin-title"><div class="card-head"><h2 id="term-plugin-title">插件</h2><button type="button" class="icon-btn sm" data-action="term-reload" data-kind="plugin" aria-label="刷新插件列表">${icon('refresh')}</button></div><div class="card-body flush" id="term-plugin"></div></section>
      </div>
      <section class="card" aria-labelledby="term-archive-title"><div class="card-head"><h2 id="term-archive-title">会话存档</h2></div><div id="term-archive"></div></section>
      <section class="card" aria-labelledby="term-help-title"><div class="card-head"><h2 id="term-help-title">命令说明</h2></div><div class="card-body flush" id="term-help"></div></section>
    </div>`);
    loadTerminal('runtime');
    loadTerminal('mcp');
    loadTerminal('plugin');
    loadTerminal('remote');
    this.render();
  },
  render() {
    patch($('#term-runtime'), terminalBlock('runtime', renderRuntimeCard));
    patch($('#term-remote'), terminalBlock('remote', renderRemote));
    patch($('#term-mcp'), terminalBlock('mcp', data => renderInventory('mcp', data)));
    patch($('#term-plugin'), terminalBlock('plugin', data => renderInventory('plugin', data)));
    patch($('#term-archive'), renderArchive());
    patch($('#term-help'), renderHelp());
    const logout = $('#term-logout');
    if (logout) {
      logout.disabled = isBusy('term:logout') || !currentOverview()?.activeAccountEmail;
      if (isBusy('term:logout')) logout.setAttribute('aria-busy', 'true');
      else logout.removeAttribute('aria-busy');
    }
  }
});
