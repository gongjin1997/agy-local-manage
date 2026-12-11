/* 设置页：agy 默认设置、自动切换、续跑、通知、管理台。 */

const AGENT_MODES = [['', '不设置（使用 agy 默认）'], ['accept-edits', 'accept-edits：自动接受修改'], ['auto', 'auto：自动执行'], ['plan', 'plan：先给计划']];
const settingsView = { revealKey: false, key: '' };
const RESTART_COMMAND = 'node cli.js console restart --host 0.0.0.0 --port 15678';

function loadSettings(force = false) {
  return loadResource('settings', () => api.get('/api/settings'), { ttl: 30000, force }).catch(() => {});
}
function loadModels(force = false) {
  return loadResource('models', () => api.get('/api/settings/models', force ? { refresh: 1 } : undefined), { ttl: 300000, force }).catch(() => {});
}

function optionList(options, selected) {
  return options.map(([value, label]) => html`<option value="${value}"${attrIf('selected', value === selected)}>${label}</option>`);
}

function renderAgyCard(data) {
  const agy = data.agy;
  const models = peekResource('models');
  const list = models?.data?.models || [];
  const current = agy?.model || '';
  const known = list.some(m => m.label === current || m.id === current);
  const modelOptions = [
    ...(current && !known ? [[current, `${current}（当前）`]] : []),
    ...(current ? [] : [['', '不设置']]),
    ...list.map(m => [m.label, `${m.label}${m.pool === 'thirdParty' ? ' · Claude/GPT 额度' : ' · Gemini 额度'}`])
  ];
  return html`<section class="card">
    <div class="card-head"><h2 class="grow">agy 默认设置</h2><span class="muted small mono ellipsis" title="${agy?.settingsPath || ''}">${agy?.settingsPath ? shortPath(agy.settingsPath, 40) : ''}</span></div>
    ${data.agyError ? html`<div class="notice" data-tone="critical">${icon('error')}<span>${data.agyError}</span></div>` : html`
    <form data-form="settings-agy" class="form-grid">
      <label class="field span-2">
        <span class="field-label">默认模型</span>
        <span class="field-row">
          <select name="model" id="set-model"${attrIf('disabled', !list.length && !current)}>${optionList(modelOptions, current)}</select>
          <button type="button" class="icon-btn" data-action="settings-models-reload" title="重新读取模型列表" aria-label="重新读取模型列表"${busyAttrs('models')}>${icon('refresh', isBusy('models') ? 'spin' : '')}</button>
        </span>
        <span class="field-help">${models?.error ? `模型列表读取失败：${models.error.message}` : (list.length ? '新打开的 agy 会使用这个模型。自动切换按它判断看哪个额度池。' : '正在读取 agy models…')}</span>
      </label>
      <label class="field">
        <span class="field-label">执行模式</span>
        <select name="agentMode" id="set-mode">${optionList(AGENT_MODES, agy?.agentMode || '')}</select>
      </label>
      <div class="form-actions"><button type="submit" class="btn primary"${busyAttrs('save-agy')}>保存</button></div>
    </form>`}
  </section>`;
}

function preferredOptions(auto) {
  const accounts = (store.state?.overview?.accounts || []).filter(acc => acc.saved);
  const options = [['', '不设置'], ...accounts.map(acc => [acc.accountId, acc.email])];
  if (auto.preferred && !accounts.some(acc => acc.accountId === auto.preferred)) options.push([auto.preferred, '（已移除的账号）']);
  return options;
}

function renderSwitchCard(data) {
  const auto = data.switch?.auto || {};
  return html`<section class="card">
    <div class="card-head"><h2 class="grow">自动切换账号</h2>
      <label class="switch"><input type="checkbox" name="enabled" form="form-auto" id="auto-enabled"${attrIf('checked', auto.enabled)}><span class="switch-track"></span><span>${auto.enabled ? '已开启' : '未开启'}</span></label>
    </div>
    <p class="muted small">当前账号的额度低于阈值，或某个会话报告额度用尽时，切换到额度最多的账号。每 5 分钟读取一次当前账号额度，两次自动切换至少间隔 10 分钟。</p>
    <form data-form="settings-auto" id="form-auto" class="form-grid">
      <label class="field">
        <span class="field-label">看哪个额度池</span>
        <select name="pool">${optionList([['auto', '跟随默认模型'], ['gemini', 'Gemini'], ['thirdParty', 'Claude/GPT']], auto.pool || 'auto')}</select>
      </label>
      <label class="field">
        <span class="field-label">剩余低于</span>
        <span class="field-row"><input type="number" name="threshold" min="0" max="50" step="1" value="${auto.threshold ?? 5}" required><span class="muted">%</span></span>
      </label>
      <label class="field">
        <span class="field-label">优先账号</span>
        <select name="preferred">${optionList(preferredOptions(auto), auto.preferred || '')}</select>
      </label>
      <label class="field">
        <span class="field-label">优先账号恢复到</span>
        <span class="field-row"><input type="number" name="returnAbove" min="10" max="100" step="1" value="${auto.returnAbove ?? 50}" required><span class="muted">% 时切回</span></span>
      </label>
      <p class="field-help span-2">设了优先账号，额度够时就用它：切走以后每 10 分钟看一次它的额度，恢复到这个比例就切回来。切回时等 agy 退出，不打断任务。</p>
      <fieldset class="field span-2">
        <legend class="field-label">有 agy 在运行时</legend>
        <label class="radio-line"><input type="radio" name="whenBusy" value="wait"${attrIf('checked', auto.whenBusy !== 'takeover')}><span><b>等 agy 退出后再切换</b><span class="muted small">不打断正在做的任务。额度用尽的会话需要你自己结束。</span></span></label>
        <label class="radio-line"><input type="radio" name="whenBusy" value="takeover"${attrIf('checked', auto.whenBusy === 'takeover')}><span><b>停止 agy，切换后续跑</b><span class="muted small">停止前记下会话，切换后按下面的方式接着做。</span></span></label>
      </fieldset>
      <label class="field">
        <span class="field-label">续跑方式</span>
        <select name="resume">${optionList([['terminal', '在新终端窗口打开'], ['background', '在后台继续'], ['none', '先不续跑']], auto.resume || 'terminal')}</select>
      </label>
      <div class="form-actions"><button type="submit" class="btn primary"${busyAttrs('save-auto')}>保存</button></div>
    </form>
  </section>`;
}

function renderResumeCard(data) {
  const resume = data.switch?.resume || {};
  return html`<section class="card">
    <div class="card-head"><h2>续跑与卡住判断</h2></div>
    <form data-form="settings-resume" class="form-grid">
      <label class="field span-2">
        <span class="field-label">后台继续时发送的提示词</span>
        <textarea name="prompt" rows="2" maxlength="2000" required>${resume.prompt || ''}</textarea>
        <span class="field-help">后台继续会执行 agy --conversation &lt;会话&gt; -p &lt;提示词&gt;，接着原来的对话做。</span>
      </label>
      <label class="field">
        <span class="field-label">多久没有进展算可能卡住</span>
        <span class="field-row"><input type="number" name="stalledMinutes" min="1" max="240" step="1" value="${resume.stalledMinutes ?? 10}" required><span class="muted">分钟</span></span>
      </label>
      <div class="form-actions"><button type="submit" class="btn primary"${busyAttrs('save-resume')}>保存</button></div>
    </form>
  </section>`;
}

function renderNotifyCard() {
  const support = notifySupport();
  const on = notifyActive();
  const hint = {
    unsupported: '这个浏览器不支持网页通知。',
    insecure: '浏览器只允许 https 或本机地址（127.0.0.1、localhost）的网页发通知。在运行管理台的电脑上用本机地址打开就可以开启。',
    denied: '浏览器已经拒绝了这个网站的通知。在地址栏左侧的网站设置里改为允许，再回来开启。'
  }[support] || '';
  return html`<section class="card">
    <div class="card-head"><h2 class="grow">通知</h2>
      <label class="switch"><input type="checkbox" id="notify-enabled"${attrIf('checked', on)}${attrIf('disabled', support !== 'ok')}><span class="switch-track"></span><span>${on ? '已开启' : '未开启'}</span></label>
    </div>
    <p class="muted small">管理台页面不在前台时，这些情况会弹出系统通知：</p>
    <ul class="bullets small">
      <li>agy 可能卡住、额度用尽或出错停下</li>
      <li>自动切换了账号，或者没有可以切换的账号</li>
      <li>后台任务结束</li>
    </ul>
    ${hint ? html`<div class="notice" data-tone="warning">${icon('alert')}<span class="grow">${hint}</span></div>` : ''}
    <div class="form-actions"><button type="button" class="btn" data-action="notify-test"${attrIf('disabled', !on)}>${icon('bell')}发送测试通知</button></div>
  </section>`;
}

function renderConsoleCard(data) {
  const server = data.server || {};
  const runtime = data.runtime || {};
  const local = `http://127.0.0.1:${server.port}/`;
  const keyText = settingsView.revealKey && settingsView.key ? settingsView.key : '••••••••••••••••';
  return html`<section class="card">
    <div class="card-head"><h2>管理台</h2></div>
    <dl class="kv">
      <dt>地址</dt><dd><a href="${local}">${local}</a>${(server.lanUrls || []).map(url => html`<br><span class="mono small">${url}</span>`)}</dd>
      <dt>访问密钥</dt><dd class="field-row">
        <code class="key">${keyText}</code>
        <button type="button" class="btn sm ghost" data-action="settings-key-reveal">${settingsView.revealKey ? '隐藏' : '显示'}</button>
        <button type="button" class="btn sm ghost" data-action="settings-key-copy">${icon('copy')}复制</button>
        <button type="button" class="btn sm" data-action="settings-key-rotate"${busyAttrs('rotate-key')}>${icon('key')}更换</button>
      </dd>
      <dt>agy</dt><dd>${runtime.version || '版本未知'}${runtime.executable ? html`<br><span class="mono small muted">${runtime.executable}</span>` : ''}</dd>
      <dt>版本</dt><dd>${server.displayVersion || server.version || ''} · PID ${server.pid} · ${server.startedAt ? `${fmtRelative(server.startedAt)}启动` : ''}</dd>
    </dl>
    <p class="muted small">换监听地址或端口，在终端运行：</p>
    <div class="cmd-line"><code>${RESTART_COMMAND.split(' ').map((word, i) => html`${i ? ' ' : ''}<span>${word}</span>`)}</code>${copyButton(RESTART_COMMAND)}</div>
    <div class="form-actions">
      <button type="button" class="btn" data-action="settings-logout">${icon('logout')}退出登录</button>
      <button type="button" class="btn danger" data-action="settings-shutdown">${icon('power')}停止管理台</button>
    </div>
  </section>`;
}

definePage('settings', {
  title: '设置',
  mount(view) {
    patch(view, html`<div class="page">
      <header class="page-head"><div class="grow"><h1>设置</h1><p class="muted">agy 默认设置、自动切换、续跑和通知。</p></div></header>
      <div id="settings-body" class="settings-grid"></div>
    </div>`);
    loadSettings(true);
    loadModels();
    this.render();
  },
  render() {
    const entry = peekResource('settings');
    if (!entry?.data) {
      patch($('#settings-body'), entry?.error ? errorBox(entry.error, 'settings-reload') : skeleton(4));
      return;
    }
    patch($('#settings-body'), html`${renderAgyCard(entry.data)}${renderSwitchCard(entry.data)}${renderResumeCard(entry.data)}${renderNotifyCard()}${renderConsoleCard(entry.data)}`);
  },
  onServerEvent(name, payload) {
    if (name === 'changed' && payload.topics?.includes('settings')) {
      // Keep what the person is typing: reload only when no field has focus.
      const active = document.activeElement;
      if (!active || !$('#settings-body')?.contains(active)) loadSettings(true);
    }
  }
});

async function saveSettings(key, request, success) {
  await runTask(key, async () => {
    await request();
    await loadSettings(true);
    refreshState({ soon: true });
  }, { success });
}

defineForms({
  'settings-agy': (form) => {
    const model = form.model?.value || '';
    const agentMode = form.agentMode?.value || '';
    const current = peekResource('settings')?.data?.agy || {};
    const body = {};
    if (model && model !== current.model) body.model = model;
    if (agentMode && agentMode !== current.agentMode) body.agentMode = agentMode;
    if (!Object.keys(body).length) {
      toast('没有需要保存的改动。', 'info');
      return;
    }
    saveSettings('save-agy', () => api.post('/api/settings/agy', body), '已保存 agy 默认设置。');
  },
  'settings-auto': (form) => {
    const threshold = Number(form.threshold.value);
    saveSettings('save-auto', () => api.post('/api/settings/switch', {
      auto: {
        enabled: $('#auto-enabled').checked,
        pool: form.pool.value,
        threshold,
        whenBusy: form.querySelector('input[name="whenBusy"]:checked')?.value || 'wait',
        resume: form.resume.value,
        preferred: form.preferred.value || null,
        returnAbove: Number(form.returnAbove.value)
      }
    }), '已保存自动切换设置。');
  },
  'settings-resume': (form) => {
    saveSettings('save-resume', () => api.post('/api/settings/switch', {
      resume: { prompt: form.prompt.value, stalledMinutes: Number(form.stalledMinutes.value) }
    }), '已保存续跑设置。');
  }
});

defineActions({
  'settings-reload': () => loadSettings(true),
  'settings-models-reload': () => runTask('models', () => loadModels(true)),
  'settings-key-reveal': async () => {
    if (!settingsView.revealKey && !settingsView.key) {
      const out = await api.get('/api/settings/key').catch(() => null);
      settingsView.key = out?.key || '';
    }
    settingsView.revealKey = !settingsView.revealKey;
    renderCurrentPage();
  },
  'settings-key-copy': async () => {
    const out = await api.get('/api/settings/key').catch(() => null);
    if (out?.key) copyText(out.key, '访问密钥');
  },
  'settings-key-rotate': async () => {
    const ok = await confirmAction({
      title: '更换访问密钥',
      message: '生成新的访问密钥？',
      detail: '这个浏览器保持登录，其他设备和旧链接需要输入新密钥。',
      confirmLabel: '更换'
    });
    if (!ok) return;
    runTask('rotate-key', async () => {
      const out = await api.post('/api/settings/key/rotate');
      settingsView.key = out.key;
      settingsView.revealKey = true;
      renderCurrentPage();
    }, { success: '已更换访问密钥。' });
  },
  'settings-logout': async () => {
    await api.post('/api/session/logout').catch(() => {});
    location.reload();
  },
  'settings-shutdown': async () => {
    const ok = await confirmAction({
      title: '停止管理台',
      message: '停止管理台服务？',
      detail: '不影响正在运行的 agy。等待中的切换和自动切换会暂停，之后运行 node cli.js console 重新启动。',
      confirmLabel: '停止',
      danger: true
    });
    if (!ok) return;
    await api.post('/api/server/shutdown').catch(() => {});
    document.body.classList.add('stopped');
    patch($('#view'), emptyState('管理台已停止', '在终端运行 node cli.js console 重新启动。'));
  }
});

defineActions({
  'notify-test': () => {
    const shown = sendNotification('agy 控制台', '通知已开启。agy 卡住、额度用尽、自动切换或后台任务结束时会这样提醒你。', { tag: 'test', force: true });
    if (!shown) toast('通知没有弹出。手机浏览器一般不支持网页直接发通知，也可能被系统的勿扰模式拦下了。', 'warning');
  }
});

document.addEventListener('change', async (event) => {
  if (event.target?.id !== 'notify-enabled') return;
  const on = await setNotify(event.target.checked);
  if (event.target.checked && !on) toast('浏览器没有允许通知。', 'warning');
  else toast(on ? '已开启通知。' : '已关闭通知。', on ? 'good' : 'info');
  renderCurrentPage();
});

// The auto-switch toggle saves at once; the rest of the form saves with its button.
document.addEventListener('change', (event) => {
  if (event.target?.id !== 'auto-enabled') return;
  const enabled = event.target.checked;
  saveSettings('save-auto', () => api.post('/api/settings/switch', { auto: { enabled } }), enabled ? '已开启自动切换。' : '已关闭自动切换。');
});
