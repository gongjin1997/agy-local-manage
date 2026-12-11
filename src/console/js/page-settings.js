/* 设置页：一列分组，每项一行（左边名称和说明，右边控件），改完自动保存。 */

const AGENT_MODES = [['accept-edits', 'accept-edits：自动接受修改'], ['auto', 'auto：自动执行'], ['plan', 'plan：先给计划']];
const POOL_CHOICES = [['auto', '跟随默认模型'], ['gemini', 'Gemini'], ['thirdParty', 'Claude/GPT']];
const BUSY_CHOICES = [['wait', '等 agy 退出后再切换'], ['takeover', '停止 agy，切换后续跑']];
const RESUME_CHOICES = [['terminal', '在新终端窗口打开'], ['background', '在后台继续'], ['none', '先不续跑']];
const SETTING_NUMBERS = { 'auto.threshold': [0, 50], 'auto.returnAbove': [10, 100], 'resume.stalledMinutes': [1, 240] };
const SETTING_SECTIONS = ['agy', 'auto', 'resume', 'notify', 'console'];
const RESTART_COMMAND = 'node cli.js console restart --host 0.0.0.0 --port 15678';
const settingsView = { revealKey: false, key: '', savedTimer: null };

function loadSettings(force = false) {
  return loadResource('settings', () => api.get('/api/settings'), { ttl: 30000, force }).catch(() => {});
}
function loadModels(force = false) {
  return loadResource('models', () => api.get('/api/settings/models', force ? { refresh: 1 } : undefined), { ttl: 300000, force }).catch(() => {});
}

function optionList(options, selected) {
  return options.map(([value, label]) => html`<option value="${value}"${attrIf('selected', value === selected)}>${label}</option>`);
}

/** One setting per row: its name and a short explanation on the left, the control on the right. */
function settingRow({ label, help = '', control = '', forId = '', stacked = false, warn = false }) {
  return html`<div class="set-row${stacked ? ' stacked' : ''}">
    <div class="set-text">
      ${forId ? html`<label class="set-label" for="${forId}">${label}</label>` : html`<span class="set-label">${label}</span>`}
      ${help ? html`<span class="set-help${warn ? ' warn' : ''}">${help}</span>` : ''}
    </div>
    ${control ? html`<div class="set-control">${control}</div>` : ''}
  </div>`;
}

function settingSection(title, rows, { desc = '' } = {}) {
  return html`<h2 class="set-title">${title}</h2>
    ${desc ? html`<p class="set-desc">${desc}</p>` : ''}
    <div class="set-card">${rows}</div>`;
}

function settingToggle(id, checked, label, { key = '', disabled = false } = {}) {
  return html`<label class="switch"><input type="checkbox" id="${id}" aria-label="${label}"${key ? raw(` data-change="setting" data-key="${key}"`) : ''}${attrIf('checked', checked)}${attrIf('disabled', disabled)}><span class="switch-track"></span><span class="switch-text">${checked ? '已开启' : '未开启'}</span></label>`;
}

function settingNumber(id, key, value, unit) {
  const [min, max] = SETTING_NUMBERS[key];
  return html`<input type="number" id="${id}" min="${min}" max="${max}" step="1" inputmode="numeric" value="${value}" data-change="setting" data-key="${key}"><span class="set-unit">${unit}</span>`;
}

function renderAgySection(data) {
  const agy = data.agy;
  if (data.agyError) {
    return settingSection('agy', html`<div class="set-row"><div class="notice grow" data-tone="critical">${icon('error')}<span>${data.agyError}</span></div></div>`);
  }
  const models = peekResource('models');
  const list = models?.data?.models || [];
  const current = agy?.model || '';
  const known = list.some(m => m.label === current || m.id === current);
  const modelOptions = [
    ...(current ? [] : [['', '未设置']]),
    ...(current && !known ? [[current, current]] : []),
    ...list.map(m => [m.label, `${m.label} · ${m.pool === 'thirdParty' ? 'Claude/GPT 额度' : 'Gemini 额度'}`])
  ];
  const modes = [...(agy?.agentMode ? [] : [['', '未设置（agy 默认）']]), ...AGENT_MODES];
  let modelHelp = '新打开的 agy 使用这个模型；自动切换按它判断看哪个额度池。';
  if (models?.error) modelHelp = `模型列表读取失败：${models.error.message}`;
  else if (!models?.data) modelHelp = '正在读取 agy models…';
  return settingSection('agy', [
    settingRow({
      label: '默认模型',
      forId: 'set-model',
      warn: Boolean(models?.error),
      help: modelHelp,
      control: html`<select id="set-model" class="with-btn" data-change="setting" data-key="agy.model"${attrIf('disabled', !list.length && !current)}>${optionList(modelOptions, current)}</select>
        <button type="button" class="icon-btn" data-action="settings-models-reload" title="重新读取模型列表" aria-label="重新读取模型列表"${busyAttrs('models')}>${icon('refresh', isBusy('models') ? 'spin' : '')}</button>`
    }),
    settingRow({
      label: '执行模式',
      forId: 'set-mode',
      help: '决定 agy 改文件、执行命令前要不要先问你。',
      control: html`<select id="set-mode" data-change="setting" data-key="agy.agentMode">${optionList(modes, agy?.agentMode || '')}</select>`
    })
  ], { desc: agy?.settingsPath ? html`保存在 <span class="mono" title="${agy.settingsPath}">${shortPath(agy.settingsPath, 64)}</span>` : '' });
}

function preferredOptions(auto) {
  const accounts = (store.state?.overview?.accounts || []).filter(acc => acc.saved);
  const options = [['', '不设置'], ...accounts.map(acc => [acc.accountId, acc.email])];
  if (auto.preferred && !accounts.some(acc => acc.accountId === auto.preferred)) {
    // Until the account list has loaded, name it from the switch state instead of calling it removed.
    const known = store.state?.switch?.preferred;
    const label = known?.accountId === auto.preferred && known.email && !known.missing ? known.email : (store.state?.overview ? '（已移除的账号）' : '读取中…');
    options.push([auto.preferred, label]);
  }
  return options;
}

function renderAutoSection(data) {
  const auto = data.switch?.auto || {};
  const takeover = auto.whenBusy === 'takeover';
  return settingSection('自动切换', [
    settingRow({
      label: '自动切换账号',
      help: '当前账号额度低于下面的比例，或某个会话报告额度用尽时，换到额度最多的已保存账号。',
      control: settingToggle('auto-enabled', auto.enabled, '自动切换账号', { key: 'auto.enabled' })
    }),
    settingRow({
      label: '看哪个额度池',
      forId: 'set-pool',
      help: '跟随默认模型时，默认模型用哪个额度池就看哪个。',
      control: html`<select id="set-pool" data-change="setting" data-key="auto.pool">${optionList(POOL_CHOICES, auto.pool || 'auto')}</select>`
    }),
    settingRow({
      label: '剩余低于多少时切换',
      forId: 'set-threshold',
      help: '设为 0 时，只在额度用完时切换。',
      control: settingNumber('set-threshold', 'auto.threshold', auto.threshold ?? 5, '%')
    }),
    settingRow({
      label: '有 agy 在运行时',
      forId: 'set-busy',
      help: takeover ? '停止前记下会话，切换后按下面的方式接着做。' : '不打断正在做的任务；额度用尽的会话需要你自己结束。',
      control: html`<select id="set-busy" data-change="setting" data-key="auto.whenBusy">${optionList(BUSY_CHOICES, takeover ? 'takeover' : 'wait')}</select>`
    }),
    takeover ? settingRow({
      label: '续跑方式',
      forId: 'set-resume-mode',
      control: html`<select id="set-resume-mode" data-change="setting" data-key="auto.resume">${optionList(RESUME_CHOICES, auto.resume || 'terminal')}</select>`
    }) : '',
    settingRow({
      label: '优先账号',
      forId: 'set-preferred',
      help: '额度够时优先用它；切走以后额度恢复了会切回来。',
      control: html`<select id="set-preferred" data-change="setting" data-key="auto.preferred">${optionList(preferredOptions(auto), auto.preferred || '')}</select>`
    }),
    auto.preferred ? settingRow({
      label: '优先账号恢复到多少时切回',
      forId: 'set-return',
      help: '切走后每 10 分钟看一次它的额度；切回时等 agy 退出，不打断任务。',
      control: settingNumber('set-return', 'auto.returnAbove', auto.returnAbove ?? 50, '%')
    }) : ''
  ], { desc: '开启后每 5 分钟读取一次当前账号的额度，两次自动切换至少间隔 10 分钟。' });
}

function renderResumeSection(data) {
  const resume = data.switch?.resume || {};
  return settingSection('续跑与卡住判断', [
    settingRow({
      label: '后台继续时发送的提示词',
      forId: 'set-prompt',
      stacked: true,
      help: '后台继续会执行 agy --conversation <会话> -p <提示词>，接着原来的对话做。',
      control: html`<textarea id="set-prompt" rows="2" maxlength="2000" data-change="setting" data-key="resume.prompt">${resume.prompt || ''}</textarea>`
    }),
    settingRow({
      label: '多久没有进展算可能卡住',
      forId: 'set-stalled',
      help: '一条命令一直没有结果，也按这个时间判断。',
      control: settingNumber('set-stalled', 'resume.stalledMinutes', resume.stalledMinutes ?? 10, '分钟')
    })
  ]);
}

function renderNotifySection() {
  const support = notifySupport();
  const on = notifyActive();
  const reason = {
    unsupported: '这个浏览器不支持网页通知。',
    insecure: '浏览器只允许 https 或本机地址（127.0.0.1、localhost）的网页发通知。在运行管理台的电脑上用本机地址打开就可以开启。',
    denied: '浏览器已经拒绝了这个网站的通知。在地址栏左侧的网站设置里改为允许，再回来开启。'
  }[support] || '';
  return settingSection('通知', [
    settingRow({
      label: '浏览器通知',
      warn: Boolean(reason),
      help: reason || '页面不在前台时提醒你：agy 可能卡住、额度用尽或出错停下，自动切换了账号或没有账号可切，后台任务结束。',
      control: settingToggle('notify-enabled', on, '浏览器通知', { disabled: support !== 'ok' })
    }),
    on ? settingRow({
      label: '测试通知',
      help: '没有弹出时，检查系统的勿扰或专注模式。',
      control: html`<button type="button" class="btn sm" data-action="notify-test">${icon('bell')}发送</button>`
    }) : ''
  ], { desc: '只对这个浏览器生效。' });
}

function renderConsoleSection(data) {
  const server = data.server || {};
  const runtime = data.runtime || {};
  const local = `http://127.0.0.1:${server.port}/`;
  const keyText = settingsView.revealKey && settingsView.key ? settingsView.key : '••••••••••••••••';
  const lan = server.lanUrls || [];
  return settingSection('管理台', [
    settingRow({
      label: '地址',
      help: lan.length ? html`局域网：${lan.map((url, i) => html`${i ? '、' : ''}<span class="mono">${url}</span>`)}` : '只能在这台电脑上打开。',
      control: html`<a href="${local}" class="mono small">${local}</a>`
    }),
    settingRow({
      label: '访问密钥',
      help: '其他设备第一次打开时需要输入；更换后它们要重新输入。',
      control: html`<code class="key">${keyText}</code>
        <button type="button" class="btn xs ghost" data-action="settings-key-reveal">${settingsView.revealKey ? '隐藏' : '显示'}</button>
        <button type="button" class="btn xs ghost" data-action="settings-key-copy">${icon('copy')}复制</button>
        <button type="button" class="btn xs" data-action="settings-key-rotate"${busyAttrs('rotate-key')}>${icon('key')}更换</button>`
    }),
    settingRow({
      label: '换监听地址或端口',
      stacked: true,
      help: '在终端运行下面的命令，按需要改地址和端口：',
      control: html`<div class="cmd-line"><code>${RESTART_COMMAND.split(' ').map((word, i) => html`${i ? ' ' : ''}<span>${word}</span>`)}</code>${copyButton(RESTART_COMMAND)}</div>`
    }),
    settingRow({
      label: '版本',
      help: html`管理台 ${server.displayVersion || server.version || ''} · PID ${server.pid}${server.startedAt ? ` · ${fmtRelative(server.startedAt)}启动` : ''}<br>${runtime.version || 'agy 版本未知'}${runtime.executable ? html` · <span class="mono">${runtime.executable}</span>` : ''}`
    }),
    html`<div class="set-row set-actions">
      <button type="button" class="btn" data-action="settings-logout">${icon('logout')}退出登录</button>
      <button type="button" class="btn danger" data-action="settings-shutdown">${icon('power')}停止管理台</button>
    </div>`
  ]);
}

const SECTION_RENDERERS = { agy: renderAgySection, auto: renderAutoSection, resume: renderResumeSection, notify: renderNotifySection, console: renderConsoleSection };

/** A text or number field with typing that has not been saved yet (its change event has not fired). */
function unsavedTyping(section, except) {
  const el = document.activeElement;
  if (!el || el === except || !section.contains(el)) return false;
  const typing = el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && el.type !== 'checkbox' && el.type !== 'radio');
  return typing && el.value !== el.defaultValue;
}

/**
 * Renders each group on its own. A group where someone is typing waits until they leave the field.
 * `source` is the field just saved or refused: its group is redrawn from the stored settings.
 */
function renderSettings({ force = false, source = null } = {}) {
  const body = $('#settings-body');
  if (!body) return;
  const entry = peekResource('settings');
  if (!entry?.data) {
    patch(body, entry?.error ? errorBox(entry.error, 'settings-reload') : skeleton(4));
    return;
  }
  if (!$('#set-section-agy')) patch(body, SETTING_SECTIONS.map(id => html`<section class="set-section" id="set-section-${id}"></section>`));
  for (const id of SETTING_SECTIONS) {
    const el = $(`#set-section-${id}`);
    if (unsavedTyping(el, source)) continue;
    if (force) forgetRendered(el);
    patch(el, SECTION_RENDERERS[id](entry.data));
  }
}

definePage('settings', {
  title: '设置',
  mount(view) {
    patch(view, html`<div class="page settings-page">
      <header class="page-head"><div class="grow"><h1>设置</h1><p class="muted">改动会自动保存。<span class="saved-hint" id="settings-saved" role="status" hidden>${icon('check')}已保存</span></p></div></header>
      <div id="settings-body" class="settings-list"></div>
    </div>`);
    loadSettings(true);
    loadModels();
    this.render();
  },
  render() {
    renderSettings();
  },
  onServerEvent(name, payload) {
    // Typing in progress is kept by renderSettings, so reloading here is safe.
    if (name === 'changed' && payload.topics?.includes('settings')) loadSettings(true);
  }
});

function showSaved() {
  const el = $('#settings-saved');
  if (!el) return;
  el.hidden = false;
  clearTimeout(settingsView.savedTimer);
  settingsView.savedTimer = setTimeout(() => { el.hidden = true; }, 2200);
}

/** Saves the one setting that changed. When it is refused, the stored value comes back into the field. */
async function saveSetting(el) {
  const key = el.dataset.key || '';
  const [group, field] = key.split('.');
  if (!group || !field) return;
  let value = el.type === 'checkbox' ? el.checked : el.value;
  const refuse = (message) => {
    toast(message, 'warning');
    renderSettings({ force: true, source: el });
  };
  if (SETTING_NUMBERS[key]) {
    const [min, max] = SETTING_NUMBERS[key];
    const n = Number(value);
    if (value === '' || !Number.isInteger(n) || n < min || n > max) return refuse(`请填写 ${min} 到 ${max} 之间的整数。`);
    value = n;
  }
  if (key === 'resume.prompt') {
    value = value.trim();
    if (!value) return refuse('提示词不能为空。');
  }
  if (key === 'auto.preferred') value = value || null;
  if (group === 'agy' && !value) return;
  const body = group === 'agy' ? { [field]: value } : { [group]: { [field]: value } };
  const saved = await runTask(`setting:${key}`, async () => {
    await api.post(group === 'agy' ? '/api/settings/agy' : '/api/settings/switch', body);
    return true;
  });
  await loadSettings(true);
  renderSettings({ force: !saved, source: el });
  if (!saved) return;
  refreshState({ soon: true });
  if (key === 'auto.enabled') toast(value ? '已开启自动切换。' : '已关闭自动切换。', value ? 'good' : 'info');
  else showSaved();
}

defineInputs({ setting: el => saveSetting(el) });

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
  },
  'notify-test': () => {
    const shown = sendNotification('agy 控制台', '通知已开启。agy 卡住、额度用尽、自动切换或后台任务结束时会这样提醒你。', { tag: 'test', force: true });
    if (!shown) toast('通知没有弹出。手机浏览器一般不支持网页直接发通知，也可能被系统的勿扰模式拦下了。', 'warning');
  }
});

// Notifications belong to this browser, not to the console, so they are kept in localStorage.
document.addEventListener('change', async (event) => {
  if (event.target?.id !== 'notify-enabled') return;
  const on = await setNotify(event.target.checked);
  if (event.target.checked && !on) toast('浏览器没有允许通知。', 'warning');
  else toast(on ? '已开启通知。' : '已关闭通知。', on ? 'good' : 'info');
  renderCurrentPage();
});
