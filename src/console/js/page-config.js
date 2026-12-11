/* 配置页：默认模型与执行模式、agy settings.json、按模型的上下文上限。 */

const AGENT_MODES = [['accept-edits', '接受编辑'], ['auto', '自动执行'], ['plan', '先规划']];
const POLICY_OPTIONS = [['', '未设置'], ['default', '跟随默认'], ['ask', '每次询问'], ['always-proceed', '直接执行'], ['never', '从不']];
const CONTEXT_MODES = [['default', '默认（128K）'], ['dynamic', '跟随终端设置'], ['fixed', '固定值']];
const configView = { tab: 'visual', rawDraft: null, visualDirty: false, contextModel: null };

function loadConfigDoc(force = false) {
  return loadResource('config-doc', () => api.get('/api/config/document'), { ttl: 20000, force }).catch(() => {});
}
function loadModels(force = false) {
  return loadResource('models', () => api.get('/api/models', { refresh: force ? 1 : undefined }), { ttl: 600000, force }).catch(() => {});
}
function budgetSourceLabel(source) {
  const text = String(source || '');
  if (text.endsWith(':dynamic')) return '跟随终端设置';
  if (text.startsWith('per_model_pref')) return '自定义';
  if (text === 'cli_settings_contextWindow') return '终端设置';
  if (text === 'model_catalog') return '模型目录';
  return '未知';
}

function renderModelCard() {
  const doc = peekResource('config-doc')?.data;
  const models = peekResource('models');
  const visual = doc?.visual || {};
  const list = models?.data?.models || [];
  const current = list.find(m => m.label === visual.model || m.id === visual.model);
  let select;
  if (list.length) {
    select = html`<select name="model" required>
      ${current ? '' : html`<option value="" selected>${visual.model ? `${visual.model}（不在可用列表中）` : '请选择模型'}</option>`}
      ${list.map(m => html`<option value="${m.id}"${attrIf('selected', current?.id === m.id)}>${m.label}${m.vendor && m.vendor !== '其他' ? ` · ${m.vendor}` : ''}</option>`)}
    </select>`;
  } else if (models?.error) {
    select = html`<div class="row wrap"><span class="form-error">${models.error.message}</span><button type="button" class="btn xs" data-action="config-models-reload">重试</button></div>`;
  } else {
    select = html`<div class="row"><span class="muted">${visual.model || '未设置'}</span><span class="muted small">正在读取 agy 可用模型…</span></div>`;
  }
  return html`<form data-form="config-model" class="stack-lg">
    <label class="field"><span class="field-label">默认模型</span>${select}<span class="field-help">新启动的 agy 会话使用这个模型。</span></label>
    <div class="field"><span class="field-label">执行模式</span>${segRadio('agentMode', AGENT_MODES, visual.agentMode || '')}
      <span class="field-help">${visual.agentMode ? '' : '当前未设置，agy 使用自己的默认值。'}「接受编辑」会自动应用文件修改；「先规划」会先给出计划再执行。</span></div>
    <div class="form-actions"><button type="submit" class="btn primary"${attrIf('disabled', !list.length)}${busyAttrs('config:model')}>保存</button></div>
  </form>`;
}

function policyOptions(currentValue) {
  const value = String(currentValue || '');
  const known = POLICY_OPTIONS.some(([key]) => key === value);
  return html`${known ? '' : html`<option value="${value}" selected>${value}（当前值）</option>`}${POLICY_OPTIONS.map(([key, label]) => html`<option value="${key}"${attrIf('selected', known && value === key)}>${label}</option>`)}`;
}
function visualFormValues(visual) {
  const v = visual || {};
  return {
    contextWindow: String(v.contextWindow || '').trim(),
    allowNonWorkspaceAccess: typeof v.allowNonWorkspaceAccess === 'boolean' ? v.allowNonWorkspaceAccess : null,
    toolPermission: String(v.toolPermission || ''),
    artifactReviewPolicy: String(v.artifactReviewPolicy || ''),
    colorScheme: String(v.colorScheme || '').trim(),
    trustedWorkspaces: (v.trustedWorkspaces || []).map(item => String(item).trim()).filter(Boolean)
  };
}
function renderVisualForm(visual) {
  const v = visual || {};
  const nonWorkspace = v.allowNonWorkspaceAccess === true ? 'true' : v.allowNonWorkspaceAccess === false ? 'false' : '';
  return html`<form data-form="config-visual" data-input="config-visual-dirty" class="stack-lg">
    <div class="form-grid">
      <label class="field"><span class="field-label">上下文窗口</span><input name="contextWindow" value="${v.contextWindow || ''}" placeholder="留空使用 agy 默认值，例如 256K、1M"><span class="field-help">对应 contextWindow。</span></label>
      <label class="field"><span class="field-label">访问工作区以外的文件</span>
        <select name="allowNonWorkspaceAccess">
          <option value=""${attrIf('selected', nonWorkspace === '')}>未设置</option>
          <option value="true"${attrIf('selected', nonWorkspace === 'true')}>允许</option>
          <option value="false"${attrIf('selected', nonWorkspace === 'false')}>不允许</option>
        </select></label>
      <label class="field"><span class="field-label">工具权限</span>
        <select name="toolPermission">${policyOptions(v.toolPermission)}</select></label>
      <label class="field"><span class="field-label">产物审核</span>
        <select name="artifactReviewPolicy">${policyOptions(v.artifactReviewPolicy)}</select></label>
      <label class="field"><span class="field-label">终端配色</span><input name="colorScheme" value="${v.colorScheme || ''}" placeholder="留空使用默认配色"></label>
      <div class="field"><span class="field-label">其他</span><span class="muted small">${v.statusLineConfigured ? '已配置状态栏' : '未配置状态栏'} · 权限白名单 ${v.permissionAllowCount || 0} 条</span></div>
      <label class="field span-2"><span class="field-label">信任的工作区</span><textarea name="trustedWorkspaces" rows="4" spellcheck="false" placeholder="每行一个目录">${(v.trustedWorkspaces || []).join('\n')}</textarea></label>
    </div>
    <div class="form-actions"><span id="config-visual-note"></span><button type="button" class="btn" data-action="config-visual-reset">还原</button><button type="submit" class="btn primary"${busyAttrs('config:diff')}>预览并保存</button></div>
  </form>`;
}
/** Returns only the fields the user changed, so keys the form cannot show stay untouched. */
function readVisualForm(form, baseVisual) {
  const data = new FormData(form);
  const nonWorkspace = String(data.get('allowNonWorkspaceAccess') || '');
  const next = {
    contextWindow: String(data.get('contextWindow') || '').trim(),
    allowNonWorkspaceAccess: nonWorkspace === '' ? null : nonWorkspace === 'true',
    toolPermission: String(data.get('toolPermission') || ''),
    artifactReviewPolicy: String(data.get('artifactReviewPolicy') || ''),
    colorScheme: String(data.get('colorScheme') || '').trim(),
    trustedWorkspaces: String(data.get('trustedWorkspaces') || '').split('\n').map(line => line.trim()).filter(Boolean)
  };
  const before = visualFormValues(baseVisual);
  const changed = {};
  for (const [key, value] of Object.entries(next)) {
    if (JSON.stringify(value) !== JSON.stringify(before[key])) changed[key] = value;
  }
  return changed;
}
function renderRawEditor(doc) {
  const text = configView.rawDraft !== null ? configView.rawDraft : doc.rawText;
  return html`<form data-form="config-raw" class="stack">
    <textarea class="input code-input" name="rawText" id="config-raw-text" data-input="config-raw" spellcheck="false" aria-label="settings.json 内容">${text}</textarea>
    <div class="form-actions"><span class="muted small grow">保存前会显示改动，并备份当前文件。</span>
      <button type="button" class="btn" data-action="config-raw-reset"${attrIf('disabled', configView.rawDraft === null)}>还原</button>
      <button type="submit" class="btn primary"${busyAttrs('config:diff')}>预览并保存</button></div>
  </form>`;
}
function renderSettingsCard() {
  const entry = peekResource('config-doc');
  if (!entry?.data && entry?.error) return html`<div class="error-box"><span class="error-text">${entry.error.message}</span><button type="button" class="btn sm" data-action="config-reload">重试</button></div>`;
  if (!entry?.data) return html`<div class="card-body"><span class="skeleton"></span><span class="skeleton w-60"></span></div>`;
  const doc = entry.data;
  return html`<div class="subtabs" role="tablist" style="padding:0 16px">
      <button type="button" role="tab" data-action="config-tab" data-tab="visual" aria-selected="${ariaBool(configView.tab === 'visual')}">常用设置</button>
      <button type="button" role="tab" data-action="config-tab" data-tab="raw" aria-selected="${ariaBool(configView.tab === 'raw')}">JSON</button>
    </div>
    <div class="card-body" id="config-editor">${configView.tab === 'raw' ? renderRawEditor(doc) : renderVisualForm(doc.visual)}</div>
    <div class="card-foot"><span class="mono ellipsis grow" title="${doc.settingsPath}">${doc.settingsPath}</span>${doc.exists ? '' : html`<span class="badge">文件尚未创建</span>`}
      ${doc.hasBackup ? html`<button type="button" class="btn xs" data-action="config-rollback"${busyAttrs('config:rollback')}>恢复上一次保存前的版本</button>` : ''}</div>`;
}

function renderContextTable() {
  const models = peekResource('models');
  if (!models?.data && models?.error) return html`<div class="error-box"><span class="error-text">${models.error.message}</span><button type="button" class="btn sm" data-action="config-models-reload">重试</button></div>`;
  if (!models?.data) return html`<div class="card-body"><span class="skeleton"></span><span class="skeleton w-60"></span></div>`;
  const list = models.data.models || [];
  if (!list.length) return html`<div class="empty"><p>agy 没有返回可用模型。</p></div>`;
  return html`<div class="table-wrap"><table class="table responsive">
    <thead><tr><th>模型</th><th>厂商</th><th class="num">上下文上限</th><th>来源</th><th class="right">操作</th></tr></thead>
    <tbody>${list.map(m => html`<tr>
      <td data-label="模型"><div class="acct-cell"><span>${m.label}</span><span class="muted small mono">${m.id}</span></div></td>
      <td data-label="厂商">${m.vendor}</td>
      <td data-label="上下文上限" class="num">${m.contextLimitTokens ? fmtTokens(m.contextLimitTokens) : '—'}</td>
      <td data-label="来源">${budgetSourceLabel(m.contextLimitSource)}${m.contextPreference ? html` <span class="badge" data-tone="accent">已自定义</span>` : ''}</td>
      <td class="actions"><button type="button" class="btn sm" data-action="config-context" data-id="${m.id}">设置</button></td>
    </tr>`)}</tbody>
  </table></div>`;
}

function showDiffDialog(diff, apply) {
  const lines = diff.diffLines || [];
  // Show changed lines with three lines of context around them.
  const keep = new Set();
  lines.forEach((line, index) => {
    if (line.type !== 'ctx') for (let k = Math.max(0, index - 3); k <= Math.min(lines.length - 1, index + 3); k++) keep.add(k);
  });
  const parts = [];
  let gap = false;
  lines.forEach((line, index) => {
    if (!keep.has(index)) {
      if (!gap) parts.push(html`<div class="diff-gap">⋯</div>`);
      gap = true;
      return;
    }
    gap = false;
    parts.push(html`<div class="diff-line ${line.type}"><span class="ln">${line.oldLine ?? ''}</span><span class="ln">${line.newLine ?? ''}</span><span class="sign">${line.type === 'add' ? '+' : line.type === 'del' ? '−' : ''}</span><span>${line.text}</span></div>`);
  });
  openDialog({
    title: diff.hasChanges ? '确认修改 settings.json' : '没有改动',
    subtitle: diff.hasChanges ? `新增 ${diff.added} 行，删除 ${diff.removed} 行，涉及 ${diff.changedKeys.join('、')}` : '内容和当前文件一致。',
    wide: true,
    body: html`${diff.etagConflict ? html`<div class="banner" data-tone="warning">${toneIcon('warning')}<div class="banner-body"><div class="banner-title">文件在你编辑期间被修改过</div><div class="banner-text">下面的改动基于最新文件计算。确认后会覆盖外部修改。</div></div></div>` : ''}
      ${diff.hasChanges ? html`<div class="diff">${parts}</div>` : ''}`,
    foot: html`<button type="button" class="btn" data-action="dialog-close">取消</button>${diff.hasChanges ? html`<button type="button" class="btn primary" data-action="config-apply" autofocus>保存</button>` : ''}`
  });
  configView.pendingApply = { apply, force: diff.etagConflict };
}

async function previewAndApply(payload) {
  const doc = peekResource('config-doc')?.data;
  await runTask('config:diff', async () => {
    const diff = await api.post('/api/config/diff', { ...payload, etag: doc?.etag });
    showDiffDialog(diff, payload);
  });
}

function openContextDialog(modelId) {
  const model = (peekResource('models')?.data?.models || []).find(m => m.id === modelId);
  if (!model) return;
  const pref = model.contextPreference || {};
  const mode = pref.mode || 'default';
  configView.contextModel = modelId;
  openDialog({
    title: `上下文上限 · ${model.label}`,
    subtitle: `当前 ${model.contextLimitTokens ? fmtTokens(model.contextLimitTokens) : '未知'}（${budgetSourceLabel(model.contextLimitSource)}）`,
    body: html`<form data-form="config-context" class="stack-lg">
      <div class="field"><span class="field-label">计算方式</span>${segRadio('mode', CONTEXT_MODES, mode)}</div>
      <label class="field"><span class="field-label">固定上限</span><input name="limitTokens" value="${pref.limitTokens ? String(pref.limitTokens) : ''}" placeholder="例如 200K、1M"><span class="field-help">只在「固定值」时使用。会话页和终端状态栏按这个上限计算占用比例。</span></label>
      <button type="submit" hidden></button>
    </form>`,
    foot: html`${model.contextPreference ? html`<button type="button" class="btn" data-action="config-context-clear">恢复默认</button>` : ''}<span class="grow"></span>
      <button type="button" class="btn" data-action="dialog-close">取消</button>
      <button type="button" class="btn primary" data-action="config-context-save"${busyAttrs('config:context')}>保存</button>`
  });
}
function saveContext(body) {
  return runTask('config:context', async () => {
    await api.post('/api/context', { model: configView.contextModel, ...body });
    closeDialog(null);
    invalidateResources('models');
    await loadModels(true);
  }, { success: '上下文上限已保存。' });
}

defineActions({
  'config-tab': (el) => {
    // Unsaved edits in the visual form are dropped; a JSON draft is kept until it is saved or reset.
    configView.tab = el.dataset.tab;
    configView.visualDirty = false;
    patch($('#cfg-settings'), renderSettingsCard());
  },
  'config-reload': () => { loadConfigDoc(true); renderCurrentPage(); },
  'config-models-reload': () => { loadModels(true); renderCurrentPage(); },
  'config-visual-reset': () => {
    configView.visualDirty = false;
    forgetRendered($('#config-editor'));
    forgetRendered($('#cfg-settings'));
    renderCurrentPage();
  },
  'config-raw-reset': () => {
    configView.rawDraft = null;
    forgetRendered($('#cfg-settings'));
    renderCurrentPage();
  },
  'config-apply': () => {
    const pending = configView.pendingApply;
    if (!pending) return;
    return runTask('config:apply', async () => {
      try {
        await api.post('/api/config/apply', { ...pending.apply, etag: peekResource('config-doc')?.data?.etag, force: pending.force === true });
      } catch (err) {
        if (err?.code === 'CONFIG_CONFLICT') {
          closeDialog(null);
          await loadConfigDoc(true);
          throw new Error('文件刚被其他程序修改过，已重新读取，请再次预览。');
        }
        throw err;
      }
      closeDialog(null);
      configView.rawDraft = null;
      configView.visualDirty = false;
      configView.pendingApply = null;
      forgetRendered($('#cfg-settings'));
      await loadConfigDoc(true);
      renderCurrentPage();
    }, { success: 'settings.json 已保存，原文件已备份。' });
  },
  'config-rollback': async () => {
    const ok = await confirmAction({ title: '恢复上一次保存前的版本？', message: '会用备份覆盖当前的 settings.json。', confirmLabel: '恢复' });
    if (!ok) return;
    await runTask('config:rollback', async () => {
      await api.post('/api/config/rollback');
      configView.rawDraft = null;
      configView.visualDirty = false;
      forgetRendered($('#cfg-settings'));
      await loadConfigDoc(true);
      renderCurrentPage();
    }, { success: '已恢复备份。' });
  },
  'config-context': el => openContextDialog(el.dataset.id),
  'config-context-save': () => {
    const form = $('#dialog-body form[data-form="config-context"]');
    if (form) forms['config-context'](form);
  },
  'config-context-clear': () => saveContext({ clear: true })
});
defineForms({
  'config-model': (form) => {
    const data = new FormData(form);
    const visual = peekResource('config-doc')?.data?.visual || {};
    const models = peekResource('models')?.data?.models || [];
    const current = models.find(m => m.label === visual.model || m.id === visual.model);
    const model = String(data.get('model') || '');
    const agentMode = String(data.get('agentMode') || '');
    const body = {};
    if (model && model !== current?.id) body.model = model;
    if (agentMode && agentMode !== (visual.agentMode || '')) body.agentMode = agentMode;
    if (!model && !current) return toast('请选择一个模型。', 'warning');
    if (!Object.keys(body).length) return toast('没有需要保存的改动。');
    return runTask('config:model', async () => {
      await api.post('/api/config', body);
      forgetRendered($('#cfg-model'));
      await loadConfigDoc(true);
      renderCurrentPage();
    }, { success: '默认模型已保存。' });
  },
  'config-visual': (form) => {
    const visual = readVisualForm(form, peekResource('config-doc')?.data?.visual);
    if (!Object.keys(visual).length) return toast('没有需要保存的改动。');
    return previewAndApply({ mode: 'visual', visual });
  },
  'config-raw': (form) => {
    const rawText = String(new FormData(form).get('rawText') || '');
    try {
      JSON.parse(rawText);
    } catch (err) {
      return toast(`JSON 语法有误：${err.message}`, 'critical');
    }
    return previewAndApply({ mode: 'raw', rawText });
  },
  'config-context': (form) => {
    const data = new FormData(form);
    const mode = String(data.get('mode') || 'default');
    const limitTokens = String(data.get('limitTokens') || '').trim();
    if (mode === 'fixed' && !limitTokens) return toast('固定值需要填写上限。', 'warning');
    return saveContext({ mode, ...(mode === 'fixed' ? { limitTokens } : {}) });
  }
});
defineInputs({
  'config-raw': (el) => { configView.rawDraft = el.value; },
  'config-visual-dirty': () => {
    if (configView.visualDirty) return;
    configView.visualDirty = true;
    patch($('#config-visual-note'), html`<span class="dirty-note">${icon('edit')}有未保存的修改</span>`);
  }
});

definePage('config', {
  title: '配置',
  mount(view) {
    patch(view, html`<div class="page">
      <div class="page-head"><div><h1>配置</h1><p>修改 agy 的 settings.json。保存前会显示改动，并自动备份原文件。</p></div></div>
      <div class="split">
        <section class="card" aria-labelledby="cfg-settings-title"><div class="card-head"><h2 id="cfg-settings-title">settings.json</h2></div><div id="cfg-settings"></div></section>
        <section class="card" aria-labelledby="cfg-model-title"><div class="card-head"><h2 id="cfg-model-title">默认模型</h2></div><div class="card-body" id="cfg-model"></div></section>
      </div>
      <section class="card" aria-labelledby="cfg-context-title"><div class="card-head"><div><h2 id="cfg-context-title">模型上下文上限</h2><div class="card-sub">影响会话页和状态栏显示的上下文占用比例。</div></div></div><div class="card-body flush" id="cfg-context"></div></section>
    </div>`);
    loadConfigDoc();
    loadModels();
    this.render();
  },
  render() {
    const editing = configView.visualDirty || configView.rawDraft !== null;
    if (!editing) patch($('#cfg-settings'), renderSettingsCard());
    if (!document.activeElement?.closest?.('#cfg-model')) patch($('#cfg-model'), renderModelCard());
    patch($('#cfg-context'), renderContextTable());
  },
  onServerEvent(name) {
    if (name === 'config-changed') {
      invalidateResources('config-doc');
      loadConfigDoc();
    }
  }
});
