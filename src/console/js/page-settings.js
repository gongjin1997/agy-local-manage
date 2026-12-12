/* 设置页：左边是分类，右边是这一类的设置。每项一行（左边名称和说明，右边控件），改完自动保存。 */

const AGENT_MODES = [['accept-edits', 'accept-edits：自动接受修改'], ['auto', 'auto：自动执行'], ['plan', 'plan：先给计划']];
const POOL_CHOICES = [['auto', '跟随默认模型'], ['gemini', 'Gemini'], ['thirdParty', 'Claude/GPT']];
const BUSY_CHOICES = [['wait', '等 agy 退出后再切换'], ['takeover', '停止 agy，切换后续跑']];
const RESUME_CHOICES = [['terminal', '在新终端窗口打开'], ['background', '在后台继续'], ['none', '先不续跑']];
const SETTING_NUMBERS = { 'auto.threshold': [0, 50], 'auto.returnAbove': [10, 100], 'resume.stalledMinutes': [1, 240] };
const CONTEXT_WINDOWS = ['128K', '200K', '256K', '512K', '1M'];
const BUDGET_CHOICES = ['128K', '200K', '256K', '400K', '512K', '1M', '2M'];
const ALERT_CHOICES = [['', '不提醒'], ['70', '用到 70% 时'], ['80', '用到 80% 时'], ['85', '用到 85% 时'], ['90', '用到 90% 时'], ['95', '用到 95% 时']];
const QUOTA_INTERVAL_CHOICES = [5, 10, 15, 30, 60].map(n => [String(n), `每 ${n} 分钟`]);
const RESTART_COMMAND = 'node cli.js console restart --host 0.0.0.0 --port 15678';
const SETTING_CATEGORIES = [
  { id: 'agy', label: 'agy 与上下文', icon: 'terminal', sections: ['agy', 'context'] },
  { id: 'accounts', label: '账号与额度', icon: 'users', sections: ['quota', 'auto'] },
  { id: 'resume', label: '续跑与卡住', icon: 'play', sections: ['resume'] },
  { id: 'usage', label: '用量与费用', icon: 'chart', sections: ['usage'] },
  { id: 'network', label: '网络与代理', icon: 'globe', sections: ['network'] },
  { id: 'appearance', label: '外观与通知', icon: 'palette', sections: ['appearance', 'notify'] },
  { id: 'diagnostics', label: '诊断', icon: 'pulse', sections: ['diagnostics'] },
  { id: 'console', label: '管理台', icon: 'settings', sections: ['console'] }
];
const WIDE_SECTIONS = new Set(['context', 'network', 'diagnostics', 'appearance']);
const settingsView = { category: 'agy', revealKey: false, key: '', savedTimer: null, networkTest: null, detected: undefined };

function loadSettings(force = false) {
  return loadResource('settings', () => api.get('/api/settings'), { ttl: 30000, force }).catch(() => {});
}
function loadModels(force = false) {
  return loadResource('models', () => api.get('/api/settings/models', force ? { refresh: 1 } : undefined), { ttl: 300000, force }).catch(() => {});
}
function loadDiagnostics(force = false) {
  return loadResource('diagnostics', () => api.get('/api/diagnostics', force ? { refresh: 1 } : undefined), { ttl: 60000, force }).catch(() => {});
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

// ===== agy 与上下文 =====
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
  const windowValue = agy?.contextWindow ? (CONTEXT_WINDOWS.includes(agy.contextWindow.toUpperCase()) ? agy.contextWindow.toUpperCase() : agy.contextWindow) : '';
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
    }),
    settingRow({
      label: '上下文窗口',
      forId: 'set-context',
      help: agy?.contextWindowTokens
        ? `agy 的 contextWindow 设置，${fmtLimit(agy.contextWindowTokens)} 是 ${fmtInt(agy.contextWindowTokens)} Token，对所有模型生效。`
        : '没有设置时，没有单独预算的模型只显示用了多少 Token，不显示占比。',
      control: html`<select id="set-context" data-change="setting" data-key="agy.contextWindow">${optionList([
        ['', '未设置（agy 默认）'],
        ...(agy?.contextWindow && !CONTEXT_WINDOWS.includes(agy.contextWindow.toUpperCase()) ? [[agy.contextWindow, agy.contextWindow]] : []),
        ...CONTEXT_WINDOWS.map(v => [v, v])
      ], windowValue)}</select>`
    })
  ], { desc: agy?.settingsPath ? html`写入 agy 的设置文件 <span class="mono" title="${agy.settingsPath}">${shortPath(agy.settingsPath, 64)}</span>` : '' });
}

/** Same units as agy: K is a thousand, M is 1024 × 1024. */
function parseWindow(text) {
  const m = String(text || '').trim().match(/^(\d+(?:\.\d+)?)\s*([km])?$/i);
  if (!m) return null;
  const n = Number(m[1]);
  const unit = (m[2] || '').toLowerCase();
  return Math.round(unit === 'm' ? n * 1048576 : unit === 'k' ? n * 1000 : n);
}
function windowLabel(tokens) {
  const choice = BUDGET_CHOICES.find(v => parseWindow(v) === tokens);
  if (choice) return choice;
  if (tokens >= 1048576 && tokens % 1048576 === 0) return `${tokens / 1048576}M`;
  return `${Math.round(tokens / 1000)}K`;
}
const budgetKey = label => String(label || '').trim().toLowerCase().replace(/\s+/g, ' ');

/** Models used lately, models agy offers and models with a saved budget, one row each. */
function budgetRows(data) {
  const rows = new Map();
  const add = (label, extra) => {
    const key = budgetKey(label);
    if (!key) return;
    const row = rows.get(key) || { label: String(label).trim(), requests: 0, lastAtMs: 0, inAgy: false, budget: null };
    rows.set(key, Object.assign(row, extra));
  };
  for (const m of data.usageModels || []) add(m.label, { requests: m.requests, lastAtMs: m.lastAtMs });
  for (const m of peekResource('models')?.data?.models || []) add(m.label, { inAgy: true });
  for (const [label, tokens] of Object.entries(data.usage?.contextBudgets || {})) add(label, { budget: tokens, label });
  return [...rows.values()].sort((a, b) => Boolean(b.budget) - Boolean(a.budget) || b.requests - a.requests || a.label.localeCompare(b.label));
}

function renderContextSection(data) {
  const prefs = data.usage || {};
  const agyWindow = data.agy?.contextWindow || '';
  const rows = budgetRows(data);
  const alert = prefs.contextAlertPct ? String(prefs.contextAlertPct) : '';
  const follow = `跟随 agy（${agyWindow || '未设置'}）`;
  return settingSection('上下文预算与提醒', [
    settingRow({
      label: '上下文快满时提醒',
      forId: 'set-ctx-alert',
      help: '运行中的会话用到这个比例时，进程页会标出来，开启通知时还会提醒你。在 agy 里输入 /compact 可以压缩上下文。',
      control: html`<select id="set-ctx-alert" data-change="setting" data-key="usage.contextAlertPct">${optionList(ALERT_CHOICES, alert)}</select>`
    }),
    html`<div class="set-row stacked">
      <div class="set-text">
        <span class="set-label">按模型设置预算</span>
        <span class="set-help">给某个模型单独设预算后，会话详情、进程页和 agy 状态栏按它计算占比和提醒。只影响这里的显示，不改变 agy 实际使用的上下文。</span>
      </div>
      ${rows.length ? html`<div class="table-wrap budget-wrap"><table class="table budget-table">
        <thead><tr><th>模型</th><th>最近使用</th><th class="num">预算</th></tr></thead>
        <tbody>${rows.map(row => {
          const current = row.budget ? windowLabel(row.budget) : '';
          const options = [['', follow], ...BUDGET_CHOICES.map(v => [v, v])];
          if (current && !BUDGET_CHOICES.includes(current)) options.push([current, current]);
          options.push(['custom', '自定义…']);
          return html`<tr${row.budget ? raw(' class="has-budget"') : ''}>
            <td><span class="model-name">${row.label}</span>${row.inAgy && !row.requests ? html` <span class="tag">agy 可用</span>` : ''}</td>
            <td class="muted small nowrap">${row.requests ? `${fmtInt(row.requests)} 次请求 · ${fmtRelative(row.lastAtMs)}` : '还没用过'}</td>
            <td class="num"><select class="budget-select" data-change="budget" data-model="${row.label}" aria-label="${row.label} 的上下文预算">${optionList(options, current)}</select></td>
          </tr>`;
        })}</tbody>
      </table></div>` : html`<p class="muted small">还没有用过的模型。用 agy 对话后，这里会列出用过的模型。</p>`}
    </div>`
  ]);
}

// ===== 账号与额度 =====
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

function renderQuotaSection(data) {
  const quota = data.switch?.quota || { autoRefresh: true, intervalMinutes: 10, includeSaved: false };
  const savedCount = (store.state?.overview?.accounts || []).filter(acc => acc.saved && !acc.isActive).length;
  return settingSection('额度刷新', [
    settingRow({
      label: '定时刷新额度',
      help: '管理台在后台按间隔读取额度，总览和账号页的数字保持新鲜。关闭后只在你点刷新时读取。',
      control: settingToggle('quota-auto', quota.autoRefresh, '定时刷新额度', { key: 'quota.autoRefresh' })
    }),
    quota.autoRefresh ? settingRow({
      label: '刷新间隔',
      forId: 'set-quota-interval',
      help: '每次刷新会运行一次 agy usage。',
      control: html`<select id="set-quota-interval" data-change="setting" data-key="quota.intervalMinutes">${optionList(QUOTA_INTERVAL_CHOICES, String(quota.intervalMinutes))}</select>`
    }) : '',
    quota.autoRefresh ? settingRow({
      label: '同时刷新已保存的账号',
      help: savedCount
        ? `另外 ${savedCount} 个已保存账号也按间隔刷新，每次最多 4 个，在独立的临时目录里查询，不影响当前登录。登录失效的账号隔一个间隔再试。`
        : '保存其他账号后，可以让它们也按间隔刷新。',
      control: settingToggle('quota-saved', quota.includeSaved, '同时刷新已保存的账号', { key: 'quota.includeSaved' })
    }) : ''
  ], { desc: '开启自动切换时，当前账号至少每 5 分钟读取一次。' });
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
  ], { desc: '两次自动切换至少间隔 10 分钟。' });
}

// ===== 续跑 =====
function renderResumeSection(data) {
  const resume = data.switch?.resume || {};
  return settingSection('续跑与卡住判断', [
    settingRow({
      label: '后台继续时发送的提示词',
      forId: 'set-prompt',
      stacked: true,
      help: '后台继续会执行 agy --conversation <会话> -p <提示词>，接着原来的对话做。',
      control: html`<textarea id="set-prompt" rows="3" maxlength="2000" data-change="setting" data-key="resume.prompt">${resume.prompt || ''}</textarea>`
    }),
    settingRow({
      label: '多久没有进展算可能卡住',
      forId: 'set-stalled',
      help: '一条命令一直没有结果，也按这个时间判断。',
      control: settingNumber('set-stalled', 'resume.stalledMinutes', resume.stalledMinutes ?? 10, '分钟')
    })
  ]);
}

// ===== 用量与费用 =====
function renderUsageSection(data) {
  const fee = data.usage?.planMonthlyUsd;
  return settingSection('用量与费用', [
    settingRow({
      label: '套餐月费',
      forId: 'set-plan',
      help: fee ? `总览和用量页会显示 API 参考费用相当于 $${fee} 月费的几倍。清空就不再显示。` : '填写订阅套餐每月的价格（美元），总览和用量页会显示 API 参考费用相当于月费的几倍。',
      control: html`<input type="number" id="set-plan" class="money" min="0" max="100000" step="0.01" inputmode="decimal" placeholder="未设置" value="${fee ?? ''}" data-change="setting" data-key="usage.planMonthlyUsd"><span class="set-unit">美元/月</span>`
    }),
    settingRow({
      label: '费用怎么算',
      help: '新输入、缓存读取和输出分别乘以各模型的公开 API 单价（每百万 Token），在用量页的「按模型」里悬停模型名可以看到单价。缓存节省是缓存读取按输入价计费时要多付的钱。只作参考，订阅套餐不按此收费。'
    })
  ], { desc: '用量来自 agy 写在本机的会话记录，不会上传。' });
}

// ===== 网络与代理 =====
function networkResults(test) {
  if (!test) return '';
  if (test.error) return html`<div class="notice" data-tone="critical">${icon('error')}<span>${test.error}</span></div>`;
  const r = test.result;
  const failed = r.results.filter(item => !item.ok).length;
  return html`<div class="net-results">
    <p class="small muted">${r.via === 'direct' ? '直连' : html`经代理 <span class="mono">${r.via}</span>`} · ${fmtClock(r.testedAt)} 测试 · ${failed ? `${failed} 个服务连不上` : '都能连接'}</p>
    <ul class="check-list">${r.results.map(item => html`<li class="check-item" data-status="${item.ok ? 'ok' : 'error'}">
      ${toneIcon(item.ok ? 'good' : 'critical')}
      <div class="check-text"><span class="check-label">${item.label}</span><span class="mono small muted">${item.host}</span></div>
      <span class="check-value">${item.ok ? `可以连接 · ${item.ms} ms` : item.error}</span>
    </li>`)}</ul>
  </div>`;
}

function renderNetworkSection(data) {
  const net = data.network || { enabled: false, url: '', noProxy: '', display: '' };
  const hidden = Boolean(net.hasPassword);
  const detected = settingsView.detected;
  const testing = isBusy('network-test');
  let detectNote = '';
  if (detected && detected.display !== net.display) {
    detectNote = html`<div class="notice" data-tone="info">${icon('info')}<span class="grow">检测到${detected.source}：<span class="mono">${detected.display}</span></span>
      <button type="button" class="btn xs" data-action="network-use-detected">使用这个地址</button></div>`;
  } else if (detected === null) {
    detectNote = html`<p class="small muted">没有检测到系统代理。</p>`;
  }
  return settingSection('网络与代理', [
    settingRow({
      label: '使用代理',
      help: net.url
        ? '开启后，管理台启动的 agy（新任务、续跑、读取额度、添加账号）都经过这个代理连接 Google 服务。已经在运行的 agy 不受影响。'
        : '先在下面填写代理地址。不开启时，agy 沿用系统和终端里的网络设置。',
      control: settingToggle('net-enabled', net.enabled, '使用代理', { key: 'network.enabled', disabled: !net.url })
    }),
    settingRow({
      label: '代理地址',
      forId: 'set-proxy',
      help: hidden ? '地址里的密码已隐藏。要修改时请输入完整地址。' : '支持 http、https、socks5，例如 http://127.0.0.1:7890。用户名和密码可以写在地址里。',
      control: html`<input type="text" id="set-proxy" class="wide-input mono" placeholder="http://127.0.0.1:7890" value="${net.display || ''}" autocomplete="off" spellcheck="false" data-change="setting" data-key="network.url">
        <button type="button" class="btn sm" data-action="network-detect"${busyAttrs('network-detect')}>${icon('search')}检测系统代理</button>`
    }),
    detectNote ? html`<div class="set-row">${detectNote}</div>` : '',
    settingRow({
      label: '不走代理的地址',
      forId: 'set-noproxy',
      stacked: true,
      help: '用逗号分开。本机地址（localhost、127.0.0.1、::1）总是直连。',
      control: html`<input type="text" id="set-noproxy" class="mono" placeholder="例如 corp.example.com,10.0.0.0/8" value="${net.noProxy || ''}" autocomplete="off" spellcheck="false" data-change="setting" data-key="network.noProxy">`
    }),
    html`<div class="set-row stacked">
      <div class="set-text">
        <span class="set-label">连通性测试</span>
        <span class="set-help">分别连接 agy 用到的登录、模型与额度、对话三个服务。开启代理时经过代理测试，否则直连。</span>
      </div>
      <div class="set-control start">
        <button type="button" class="btn sm" data-action="network-test"${busyAttrs('network-test')}>${icon(testing ? 'refresh' : 'play', testing ? 'spin' : '')}${testing ? '测试中…' : net.enabled ? '经代理测试' : '直连测试'}</button>
        ${net.enabled ? html`<button type="button" class="btn sm ghost" data-action="network-test-direct"${busyAttrs('network-test')}>直连测试</button>` : ''}
      </div>
      ${networkResults(settingsView.networkTest)}
    </div>`
  ], { desc: 'agy 要连接 Google 的登录、模型和额度服务；所在网络连不上时，在这里设置代理。' });
}

// ===== 外观与通知 =====
function renderAppearanceSection() {
  const theme = currentTheme();
  const heat = heatSettings();
  const mode = resolvedTheme();
  const colors = heatColors(heat, mode);
  const themeChoices = [['auto', '跟随系统', 'auto'], ['light', '浅色', 'sun'], ['dark', '深色', 'moon']];
  return settingSection('外观', [
    settingRow({
      label: '主题',
      help: '也可以点左下角的按钮切换。只对这个浏览器生效。',
      control: html`<div class="segmented" role="group" aria-label="主题">${themeChoices.map(([value, label, ic]) => html`<button type="button" aria-pressed="${ariaBool(theme === value)}" data-action="settings-theme" data-theme-value="${value}">${icon(ic)}${label}</button>`)}</div>`
    }),
    html`<div class="set-row stacked">
      <div class="set-text">
        <span class="set-label">用量热力图配色</span>
        <span class="set-help">总览的每日热力图按用量分五档。选一套配色，或者逐档自定义；自定义的颜色分浅色和深色两套，现在编辑的是${mode === 'dark' ? '深色' : '浅色'}主题。</span>
      </div>
      <div class="palette-list" role="group" aria-label="热力图配色">
        ${Object.entries(HEAT_PRESETS).map(([id, preset]) => html`<button type="button" class="palette-option" aria-pressed="${ariaBool(heat.preset === id && !heat.custom?.[mode])}" data-action="heat-preset" data-preset="${id}">
          <span class="palette-swatches">${preset[mode].map(color => html`<span style="background:${color}"></span>`)}</span>
          <span class="palette-name">${preset.label}</span>
        </button>`)}
      </div>
      <div class="palette-custom">
        <span class="small muted">逐档自定义</span>
        ${colors.map((color, level) => html`<label class="color-pick" title="${HEAT_LEVEL_NAMES[level]}"><input type="color" value="${color}" data-change="heat-color" data-level="${level}" aria-label="${HEAT_LEVEL_NAMES[level]}的颜色"><span>${HEAT_LEVEL_NAMES[level]}</span></label>`)}
        ${heat.custom?.[mode] ? html`<button type="button" class="btn xs ghost" data-action="heat-reset">恢复这套配色</button>` : ''}
      </div>
    </div>`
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
      help: reason || '页面不在前台时提醒你：agy 可能卡住、额度用尽、上下文快满或出错停下，自动切换了账号或没有账号可切，后台任务结束。',
      control: settingToggle('notify-enabled', on, '浏览器通知', { disabled: support !== 'ok' })
    }),
    on ? settingRow({
      label: '测试通知',
      help: '没有弹出时，检查系统的勿扰或专注模式。',
      control: html`<button type="button" class="btn sm" data-action="notify-test">${icon('bell')}发送</button>`
    }) : ''
  ], { desc: '只对这个浏览器生效。' });
}

// ===== 诊断 =====
const CHECK_TONES = { ok: 'good', info: 'info', warn: 'warning', error: 'critical' };

function renderDiagnosticsSection() {
  const entry = peekResource('diagnostics');
  const d = entry?.data;
  const running = isBusy('diagnostics');
  const head = html`<div class="set-row diag-head">
    <div class="set-text">
      <span class="set-label">${d ? (d.counts.error ? `${d.counts.error} 项异常` : d.counts.warn ? `${d.counts.warn} 项需要注意` : '各项正常') : '正在检查…'}</span>
      <span class="set-help">${d ? `检查于 ${fmtClock(d.generatedAt)} · ${d.system.platform} ${d.system.arch} · Node.js v${d.system.node}` : '检查 agy、登录、设置文件、会话记录、数据目录、额度、代理和进程。'}</span>
    </div>
    <div class="set-control">
      <button type="button" class="btn sm" data-action="diagnostics-run"${busyAttrs('diagnostics')}>${icon('refresh', running ? 'spin' : '')}重新检查</button>
      <button type="button" class="btn sm" data-action="diagnostics-copy"${attrIf('disabled', !d)}>${icon('copy')}复制报告</button>
      <button type="button" class="btn sm ghost" data-action="diagnostics-download"${attrIf('disabled', !d)}>${icon('download')}下载</button>
    </div>
  </div>`;
  let list = skeleton(4);
  if (entry?.error && !d) list = errorBox(entry.error, 'diagnostics-run');
  else if (d) {
    const order = { error: 0, warn: 1, info: 2, ok: 3 };
    const checks = [...d.checks].sort((a, b) => order[a.status] - order[b.status]);
    list = html`<ul class="check-list">${checks.map(item => html`<li class="check-item" data-status="${item.status}">
      ${toneIcon(CHECK_TONES[item.status])}
      <div class="check-text"><span class="check-label">${item.label}</span>${item.hint ? html`<span class="small muted">${item.hint}</span>` : ''}</div>
      <span class="check-value">${item.value}</span>
    </li>`)}</ul>`;
  }
  return settingSection('诊断', [
    head,
    html`<div class="set-row stacked">${list}</div>`,
    settingRow({
      label: '重新读取数据',
      help: '重新读取全部会话记录、agy 版本和进程列表。用量数字和实际对不上，或者刚换过 agy 版本时可以用。',
      control: html`<button type="button" class="btn sm" data-action="diagnostics-reload"${busyAttrs('diagnostics-reload')}>${icon('refresh', isBusy('diagnostics-reload') ? 'spin' : '')}重新读取</button>`
    })
  ], { desc: '报告里不含令牌、访问密钥和代理密码，邮箱只留首字母，用户目录写成 ~，可以直接发给别人帮你看。' });
}

// ===== 管理台 =====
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

const SECTION_RENDERERS = {
  agy: renderAgySection,
  context: renderContextSection,
  quota: renderQuotaSection,
  auto: renderAutoSection,
  resume: renderResumeSection,
  usage: renderUsageSection,
  network: renderNetworkSection,
  appearance: renderAppearanceSection,
  notify: renderNotifySection,
  diagnostics: renderDiagnosticsSection,
  console: renderConsoleSection
};
const SETTING_ENDPOINTS = { agy: '/api/settings/agy', usage: '/api/settings/usage', network: '/api/settings/network' };

function currentCategory() {
  return SETTING_CATEGORIES.find(c => c.id === settingsView.category) || SETTING_CATEGORIES[0];
}

/** A text or number field with typing that has not been saved yet (its change event has not fired). */
function unsavedTyping(section, except) {
  const el = document.activeElement;
  if (!el || el === except || !section.contains(el)) return false;
  const typing = el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !['checkbox', 'radio', 'color'].includes(el.type));
  return typing && el.value !== el.defaultValue;
}

function renderSettingsNav() {
  const nav = $('#settings-nav');
  if (!nav) return;
  const diag = peekResource('diagnostics')?.data;
  const dot = { diagnostics: diag?.counts?.error ? 'critical' : diag?.counts?.warn ? 'warning' : '', network: peekResource('settings')?.data?.network?.enabled ? 'good' : '' };
  patch(nav, SETTING_CATEGORIES.map(c => html`<a href="#/settings/${c.id}" class="set-nav-link"${c.id === settingsView.category ? raw(' aria-current="page"') : ''}>
    ${icon(c.icon)}<span class="grow">${c.label}</span>${dot[c.id] ? html`<span class="dot" data-tone="${dot[c.id]}"></span>` : ''}
  </a>`));
}

/**
 * Renders each group of the chosen category on its own. A group where someone is typing waits until
 * they leave the field. `source` is the field just saved or refused: its group is redrawn from the stored settings.
 */
function renderSettings({ force = false, source = null } = {}) {
  const body = $('#settings-body');
  if (!body) return;
  renderSettingsNav();
  const entry = peekResource('settings');
  if (!entry?.data) {
    body.dataset.sections = '';
    patch(body, entry?.error ? errorBox(entry.error, 'settings-reload') : skeleton(4));
    return;
  }
  const category = currentCategory();
  const key = category.sections.join(',');
  if (body.dataset.sections !== key) {
    body.dataset.sections = key;
    forgetRendered(body);
    patch(body, category.sections.map(id => html`<section class="set-section${WIDE_SECTIONS.has(id) ? ' wide' : ''}" id="set-section-${id}" aria-label="${category.label}"></section>`));
    body.scrollTop = 0;
  }
  for (const id of category.sections) {
    const el = $(`#set-section-${id}`);
    if (!el || unsavedTyping(el, source)) continue;
    if (force) forgetRendered(el);
    patch(el, SECTION_RENDERERS[id](entry.data));
  }
}

definePage('settings', {
  title: '设置',
  mount(view, params = [], { changed = true } = {}) {
    const wanted = SETTING_CATEGORIES.some(c => c.id === params[0]) ? params[0] : settingsView.category;
    settingsView.category = wanted;
    if (changed || !$('#settings-body')) {
      patch(view, html`<div class="page fill settings-page">
        <header class="page-head"><div class="grow"><h1>设置</h1><p class="muted">改动会自动保存。<span class="saved-hint" id="settings-saved" role="status" hidden>${icon('check')}已保存</span></p></div></header>
        <div class="settings-shell">
          <nav class="set-nav" id="settings-nav" aria-label="设置分类"></nav>
          <div class="set-pane" id="settings-body"></div>
        </div>
      </div>`);
      loadSettings(true);
      loadModels();
    }
    if (wanted === 'diagnostics') runTask('diagnostics', () => loadDiagnostics(true), { silent: true });
    if (wanted === 'network' && settingsView.detected === undefined) detectProxy({ quiet: true });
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
  if (key === 'usage.planMonthlyUsd') {
    const text = String(value).trim();
    const n = Number(text);
    if (text !== '' && (!Number.isFinite(n) || n < 0 || n > 100000)) return refuse('请填写 0 到 100000 之间的金额，清空表示不设置。');
    value = text === '' ? null : n;
  }
  if (key === 'usage.contextAlertPct') value = value ? Number(value) : null;
  if (key === 'quota.intervalMinutes') value = Number(value);
  if (key === 'network.url') {
    value = String(value).trim();
    if (value.includes(':***@')) return refuse('请输入完整的代理地址（包括密码）。');
  }
  if (key === 'auto.preferred') value = value || null;
  // Clearing the context window puts agy back on its own default.
  if (key === 'agy.contextWindow') value = value || 'default';
  else if (group === 'agy' && !value) return;
  const body = SETTING_ENDPOINTS[group] ? { [field]: value } : { [group]: { [field]: value } };
  // Clearing the proxy address also turns the proxy off.
  if (key === 'network.url' && !value) body.enabled = false;
  const saved = await runTask(`setting:${key}`, async () => {
    await api.post(SETTING_ENDPOINTS[group] || '/api/settings/switch', body);
    return true;
  });
  await loadSettings(true);
  renderSettings({ force: !saved, source: el });
  if (!saved) return;
  refreshState({ soon: true });
  if (key === 'auto.enabled') toast(value ? '已开启自动切换。' : '已关闭自动切换。', value ? 'good' : 'info');
  else if (key === 'network.enabled') toast(value ? '已开启代理，之后启动的 agy 会经过它。' : '已关闭代理。', value ? 'good' : 'info');
  else showSaved();
}

async function saveBudget(el) {
  const model = el.dataset.model || '';
  let value = el.value;
  if (value === 'custom') {
    const text = await promptText({
      title: `${model} 的上下文预算`,
      label: '预算',
      placeholder: '例如 300K 或 1.5M',
      hint: 'K 是一千，M 是 1024×1024，和 agy 的 contextWindow 写法相同。范围 8K 到 4M。'
    });
    if (text === null || !text) {
      renderSettings({ force: true, source: el });
      return;
    }
    const tokens = parseWindow(text);
    if (!tokens || tokens < 8000 || tokens > 4 * 1048576) {
      toast('预算需要在 8K 到 4M 之间，例如 300K 或 1.5M。', 'warning');
      renderSettings({ force: true, source: el });
      return;
    }
    value = tokens;
  }
  const saved = await runTask(`budget:${model}`, async () => {
    await api.post('/api/settings/usage', { contextBudgets: { [model]: value || null } });
    return true;
  });
  await loadSettings(true);
  renderSettings({ force: true, source: el });
  if (saved) {
    invalidateResources('usage');
    showSaved();
  }
}

async function detectProxy({ quiet = false } = {}) {
  await runTask('network-detect', async () => {
    const out = await api.get('/api/network/detect');
    settingsView.detected = out.proxy || null;
    if (!quiet && !out.proxy) toast('没有检测到系统代理。', 'info');
  }, { silent: quiet });
  renderSettings();
}

async function testNetwork(direct) {
  settingsView.networkTest = null;
  renderSettings();
  await runTask('network-test', async () => {
    try {
      const result = await api.post('/api/network/test', direct ? { direct: true } : {});
      settingsView.networkTest = { result };
    } catch (err) {
      settingsView.networkTest = { error: err?.message || '测试失败' };
    }
  }, { silent: true });
  renderSettings({ force: true });
}

defineInputs({
  setting: el => saveSetting(el),
  budget: el => saveBudget(el),
  'heat-color': (el) => {
    const mode = resolvedTheme();
    const heat = heatSettings();
    const colors = heatColors(heat, mode);
    colors[Number(el.dataset.level)] = el.value;
    saveHeatSettings({ ...heat, custom: { ...(heat.custom || {}), [mode]: colors } });
    renderSettings({ force: true, source: el });
  }
});

defineActions({
  'settings-reload': () => loadSettings(true),
  'settings-models-reload': () => runTask('models', () => loadModels(true)),
  'settings-theme': (el) => {
    applyTheme(el.dataset.themeValue);
    renderSettings({ force: true });
  },
  'heat-preset': (el) => {
    const heat = heatSettings();
    const custom = { ...(heat.custom || {}) };
    delete custom[resolvedTheme()];
    saveHeatSettings({ preset: el.dataset.preset, custom });
    renderSettings({ force: true });
  },
  'heat-reset': () => {
    const heat = heatSettings();
    const custom = { ...(heat.custom || {}) };
    delete custom[resolvedTheme()];
    saveHeatSettings({ ...heat, custom });
    renderSettings({ force: true });
  },
  'network-detect': () => detectProxy(),
  'network-use-detected': async () => {
    const found = settingsView.detected;
    if (!found) return;
    const ok = await runTask('network-save', async () => {
      await api.post('/api/settings/network', { useDetected: true });
      return true;
    }, { success: '已使用系统代理，之后启动的 agy 会经过它。' });
    await loadSettings(true);
    renderSettings({ force: true });
    if (ok) testNetwork(false);
  },
  'network-test': () => testNetwork(false),
  'network-test-direct': () => testNetwork(true),
  'diagnostics-run': () => runTask('diagnostics', () => loadDiagnostics(true), { silent: true }).then(() => renderSettings({ force: true })),
  'diagnostics-copy': () => {
    const report = peekResource('diagnostics')?.data?.report;
    if (report) copyText(report, '诊断报告');
  },
  'diagnostics-download': () => {
    const d = peekResource('diagnostics')?.data;
    if (!d?.report) return;
    const blob = new Blob([d.report], { type: 'text/plain;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `agy-console-diagnostics-${new Date(d.generatedAt).toISOString().slice(0, 10)}.txt`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  },
  'diagnostics-reload': () => runTask('diagnostics-reload', async () => {
    await api.post('/api/diagnostics/reload');
    invalidateResources('usage');
    invalidateResources('home-sessions');
    await loadDiagnostics(true);
    refreshState({ soon: true });
  }, { success: '已重新读取。' }).then(() => renderSettings({ force: true })),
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
      detail: '不影响正在运行的 agy。等待中的切换、自动切换和定时刷新会暂停，之后运行 node cli.js console 重新启动。',
      confirmLabel: '停止',
      danger: true
    });
    if (!ok) return;
    await api.post('/api/server/shutdown').catch(() => {});
    document.body.classList.add('stopped');
    patch($('#view'), emptyState('管理台已停止', '在终端运行 node cli.js console 重新启动。'));
  },
  'notify-test': () => {
    const shown = sendNotification('agy 控制台', '通知已开启。agy 卡住、额度用尽、上下文快满、自动切换或后台任务结束时会这样提醒你。', { tag: 'test', force: true });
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
