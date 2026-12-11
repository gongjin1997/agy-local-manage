/* ==========================================================================
   模型目录与 settings.json 配置页（Config）
   ========================================================================== */
(() => {
  const WINDOW_PRESETS = ['128K', '200K', '256K', '512K', '1M'];
  const TABS = [
    { id: 'visual', label: '可视化配置' },
    { id: 'raw', label: 'JSON 源码' },
    { id: 'catalog', label: '模型与上下文目录' }
  ];
  const AGENT_MODE_LABELS = {
    '': '沿用默认',
    'accept-edits': 'accept-edits（自动接受编辑）',
    auto: 'auto（自动执行）',
    plan: 'plan（仅规划）'
  };

  const m = {
    root: null,
    tab: 'visual',
    doc: null,
    draftVisual: null,
    draftRaw: '',
    dirtyMode: null,
    diskChanged: false,
    modelsData: null,
    selectedModelId: '',
    modelQuery: '',
    modelVendor: '',
    lastSelfWriteAt: 0,
    lastSavedAt: null
  };

  function cloneVisual(v) {
    const out = JSON.parse(JSON.stringify(v || {
      model: '',
      agentMode: '',
      contextWindow: '',
      allowNonWorkspaceAccess: null,
      colorScheme: '',
      toolPermission: '',
      artifactReviewPolicy: '',
      trustedWorkspaces: [],
      statusLineConfigured: false,
      permissionAllowCount: 0
    }));
    if (!Array.isArray(out.trustedWorkspaces)) out.trustedWorkspaces = [];
    return out;
  }

  function formatBudgetSource(src) {
    if (!src || src === 'unknown') return '未设上限';
    if (String(src).startsWith('per_model_pref:')) return '单模型偏好';
    if (src === 'cli_settings_contextWindow') return '终端全局窗口';
    if (src === 'model_catalog') return '官方目录';
    return String(src);
  }

  function updateSubtitle() {
    const el = m.root?.querySelector('[data-subtitle]');
    if (!el) return;
    const v = m.doc?.visual || m.modelsData?.current;
    if (!v) {
      el.textContent = '正在读取 settings.json 配置。保存前支持 Unified Diff 预览，并自动生成回滚备份。';
      return;
    }
    const modelName = v.model || '沿用 agy 默认';
    const modeName = AGENT_MODE_LABELS[v.agentMode || ''] || v.agentMode;
    el.textContent = '默认模型：' + modelName + ' · 执行模式：' + modeName + '。支持行级差异预览、ETag 冲突保护与备份回滚。';
  }

  function syncFloatbar() {
    if (state.page !== 'models' || !m.dirtyMode) {
      floatbar.hide('models-save');
      return;
    }
    const label = m.dirtyMode === 'raw' ? 'JSON 源码存在未保存变更' : '可视化配置存在未保存变更';
    floatbar.show('models-save', {
      label,
      actions:
        '<button type="button" class="cx-btn sm" data-cfg-fb="diff">查看 Diff</button>' +
        '<button type="button" class="cx-btn sm primary" data-cfg-fb="save">直接保存</button>' +
        '<button type="button" class="cx-btn sm ghost" data-cfg-fb="discard">放弃修改</button>',
      bind(el) {
        el.onclick = e => {
          const btn = e.target.closest('[data-cfg-fb]');
          if (!btn) return;
          const act = btn.dataset.cfgFb;
          if (act === 'discard') discardDraft();
          else if (act === 'diff') void openDiffPreview(btn);
          else if (act === 'save') void saveDirect(btn);
        };
      }
    });
  }

  function renderDiskBanner() {
    const banner = byId('cfg-disk-banner');
    if (!banner) return;
    banner.hidden = !m.diskChanged;
  }

  function checkDirty(mode) {
    if (!m.doc) return;
    if (mode === 'raw') {
      m.dirtyMode = m.draftRaw === m.doc.rawText ? null : 'raw';
    } else {
      m.dirtyMode = JSON.stringify(m.draftVisual) === JSON.stringify(m.doc.visual) ? null : 'visual';
    }
    if (!m.dirtyMode) m.diskChanged = false;
    renderDiskBanner();
    renderHeaderMeta();
    renderRawStatus();
    syncFloatbar();
  }

  function discardDraft() {
    if (!m.doc) return;
    m.draftVisual = cloneVisual(m.doc.visual);
    m.draftRaw = m.doc.rawText || '{}\n';
    m.dirtyMode = null;
    m.diskChanged = false;
    renderDocFields();
    renderDiskBanner();
    syncFloatbar();
    toast('已放弃未保存的修改。', 'info');
  }

  function buildPayload(force = false) {
    if (m.dirtyMode === 'raw' || (m.dirtyMode === null && m.tab === 'raw')) {
      return { mode: 'raw', rawText: m.draftRaw, etag: m.doc?.etag, force: Boolean(force) };
    }
    return { mode: 'visual', visual: m.draftVisual || {}, etag: m.doc?.etag, force: Boolean(force) };
  }

  function validateRawIfNeeded() {
    if (m.dirtyMode !== 'raw' && m.tab !== 'raw') return true;
    try {
      const parsed = JSON.parse(m.draftRaw || '');
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        toast('顶层配置必须是 JSON 对象，请先修正语法。', 'error');
        return false;
      }
      return true;
    } catch (err) {
      toast('JSON 语法有误：' + err.message, 'error');
      return false;
    }
  }

  function renderHeaderMeta() {
    const pill = byId('cfg-etag-pill');
    const rb = byId('cfg-rollback');
    const d = m.doc;
    if (pill) {
      if (!d) {
        pill.className = 'cfg-etag-pill';
        pill.innerHTML = '<i></i>读取中…';
      } else {
        const cls = m.diskChanged ? ' conflict' : m.dirtyMode ? ' dirty' : '';
        const savedTxt = m.lastSavedAt ? ' · 已保存 ' + fmt.time(m.lastSavedAt) : '';
        pill.className = 'cfg-etag-pill' + cls;
        pill.innerHTML = '<i></i>ETag ' + esc(d.etag || '—') + esc(savedTxt);
      }
    }
    if (rb) {
      rb.disabled = !d?.hasBackup;
      rb.title = d?.hasBackup ? '恢复上次保存前的 .settings.json.bak 备份' : '尚无历史备份可回滚';
    }
  }

  function renderMetaBar() {
    renderHeaderMeta();
    const host = byId('cfg-meta-inline');
    if (!host) return;
    if (!m.doc) {
      host.innerHTML = '<span class="faint">正在读取 settings.json…</span>';
      return;
    }
    const d = m.doc;
    host.innerHTML =
      '<span class="faint">文件</span>' +
      '<code title="' + esc(d.settingsPath) + '">' + esc(d.settingsPath) + '</code>' +
      '<button type="button" class="cx-icon-btn sm" id="cfg-copy-path" title="复制配置文件路径" aria-label="复制配置文件路径">' + icon('copy') + '</button>' +
      (d.hasBackup ? '<span class="cx-badge ok sm">可回滚</span>' : '') +
      (d.visual?.statusLineConfigured ? '<span class="cx-badge info sm">状态栏已接入</span>' : '');
    const cp = byId('cfg-copy-path');
    if (cp) cp.onclick = () => void copyText(d.settingsPath, '配置文件路径已复制。');
  }

  function renderWsChips() {
    const host = byId('cfg-ws-chips');
    const countEl = byId('cfg-ws-count');
    if (!host) return;
    const list = m.draftVisual?.trustedWorkspaces || [];
    if (countEl) countEl.textContent = list.length + ' 个目录';
    if (!list.length) {
      host.innerHTML = '<span class="faint">暂未添加信任的工作区目录，进入新目录时 agy 会向你确认。</span>';
      return;
    }
    host.innerHTML = list.map((p, i) =>
      '<span class="cfg-ws-chip"><span class="mono" title="' + esc(p) + '">' + esc(p) + '</span>' +
      '<button type="button" data-cfg-rm-ws="' + i + '" aria-label="移除目录 ' + esc(p) + '">×</button></span>'
    ).join('');
  }

  function syncWindowPresetState() {
    const val = String(m.draftVisual?.contextWindow || '').trim().toUpperCase();
    for (const btn of $$('[data-cfg-win-preset]', m.root)) {
      btn.classList.toggle('active', btn.dataset.cfgWinPreset.toUpperCase() === val && val !== '');
    }
  }

  function syncEditorGutter() {
    const gutter = byId('cfg-raw-gutter');
    const editor = byId('cfg-raw-editor');
    const stats = byId('cfg-raw-stats');
    if (!gutter || !editor) return;
    const lines = String(editor.value || '').split('\n').length;
    if (gutter.dataset.lines !== String(lines)) {
      gutter.dataset.lines = String(lines);
      gutter.textContent = Array.from({ length: Math.max(1, lines) }, (_, i) => String(i + 1)).join('\n');
    }
    gutter.scrollTop = editor.scrollTop;
    if (stats) stats.textContent = lines + ' 行 · ' + editor.value.length + ' 字符';
  }

  function renderRawStatus() {
    const badge = byId('cfg-raw-badge');
    const errEl = byId('cfg-raw-err');
    const hintEl = byId('cfg-raw-cross-hint');
    if (!badge) return;
    if (hintEl) hintEl.hidden = m.dirtyMode !== 'visual';
    try {
      const parsed = JSON.parse(m.draftRaw || '{}');
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('顶层配置必须是 JSON 对象（例如 { ... }）');
      }
      badge.className = 'cx-badge ' + (m.dirtyMode === 'raw' ? 'warn' : 'ok');
      badge.textContent = m.dirtyMode === 'raw' ? 'JSON 有效 · 未保存' : 'JSON 语法正常';
      if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
    } catch (err) {
      badge.className = 'cx-badge bad';
      badge.textContent = 'JSON 语法错误';
      if (errEl) { errEl.hidden = false; errEl.textContent = '语法检查未通过：' + err.message; }
    }
    syncEditorGutter();
  }

  function renderDocFields() {
    renderMetaBar();
    updateSubtitle();
    const v = m.draftVisual;
    if (!v) return;
    const setVal = (id, val) => { const el = byId(id); if (el && el.value !== val) el.value = val; };
    setVal('cfg-vis-model', v.model || '');
    setVal('cfg-vis-mode', v.agentMode || '');
    setVal('cfg-vis-window', v.contextWindow || '');
    setVal('cfg-vis-tool-perm', v.toolPermission || '');
    setVal('cfg-vis-review', v.artifactReviewPolicy || '');
    setVal('cfg-vis-non-ws', v.allowNonWorkspaceAccess === true ? 'yes' : v.allowNonWorkspaceAccess === false ? 'no' : '');
    setVal('cfg-vis-color-scheme', v.colorScheme || '');
    syncWindowPresetState();
    renderWsChips();
    const rawEl = byId('cfg-raw-editor');
    if (rawEl && rawEl.value !== m.draftRaw) rawEl.value = m.draftRaw;
    renderRawStatus();
  }

  async function loadConfigDoc(silent = false) {
    try {
      const doc = await api('/api/config/document');
      m.doc = doc;
      m.draftVisual = cloneVisual(doc.visual);
      m.draftRaw = doc.rawText || '{}\n';
      m.dirtyMode = null;
      m.diskChanged = false;
      renderDocFields();
      renderDiskBanner();
      syncFloatbar();
    } catch (err) {
      if (!silent) toast(err.message, 'error');
      const bar = byId('cfg-meta-inline');
      if (bar && !m.doc) bar.innerHTML = '<span class="cx-error-text">读取 settings.json 失败：' + esc(err.message) + '</span>';
    }
  }

  async function saveDirect(triggerBtn = null) {
    if (!m.doc || !validateRawIfNeeded()) return;
    await applyConfigChanges(false, triggerBtn, null);
  }

  async function openDiffPreview(triggerBtn = null) {
    if (!m.doc || !validateRawIfNeeded()) return;
    const work = async () => {
      try {
        const diff = await post('/api/config/diff', buildPayload(false));
        const keysHtml = (diff.changedKeys || []).length
          ? '<div class="cfg-diff-keys"><span>改动字段：</span>' + diff.changedKeys.map(k => '<span class="cx-tag mono">' + esc(k) + '</span>').join('') + '</div>'
          : '';
        const summaryHtml = diff.hasChanges
          ? '<div class="cfg-diff-summary"><span class="cx-badge ok">+' + esc(diff.added) + ' 行</span><span class="cx-badge bad">-' + esc(diff.removed) + ' 行</span>' +
              (diff.etagConflict ? '<span class="cx-badge warn">磁盘文件已被外部修改</span>' : '<span class="faint">保存前将自动写入 .settings.json.bak 备份</span>') +
            '</div>' + keysHtml
          : '<div class="cx-note">当前草稿与磁盘上的 <code>settings.json</code> 内容一致，没有需要写入的改动。</div>';
        const conflictNote = diff.etagConflict
          ? '<div class="cx-note warn">开始编辑后，磁盘上的 settings.json 已被外部修改。建议先重新读取最新文件；若确认以当前草稿为准，可选择强制覆盖保存。</div>'
          : '';
        const body =
          summaryHtml +
          conflictNote +
          diffHtml(diff.diffLines) +
          '<div class="cx-dialog-actions">' +
            '<button type="button" class="cx-btn" id="cfg-diff-back">返回编辑</button>' +
            (diff.etagConflict ? '<button type="button" class="cx-btn" id="cfg-diff-reload">重新读取磁盘</button>' : '') +
            (diff.hasChanges ? '<button type="button" class="cx-btn ' + (diff.etagConflict ? 'accent' : 'primary') + '" id="cfg-diff-apply">' + (diff.etagConflict ? '强制覆盖保存' : '确认保存生效') + '</button>' : '') +
          '</div>';
        const { el, close } = openDialog({ title: 'settings.json 变更差异预览', body, wide: true });
        $('#cfg-diff-back', el).onclick = close;
        const reloadBtn = $('#cfg-diff-reload', el);
        if (reloadBtn) {
          reloadBtn.onclick = () => { close(); void loadConfigDoc(false); };
        }
        const applyBtn = $('#cfg-diff-apply', el);
        if (applyBtn) {
          applyBtn.onclick = () => void applyConfigChanges(Boolean(diff.etagConflict), applyBtn, close);
        }
      } catch (err) {
        toast(err.message, 'error');
      }
    };
    if (triggerBtn) await withBusy(triggerBtn, work);
    else await work();
  }

  async function applyConfigChanges(force, btn, closeDlg) {
    const run = async () => {
      try {
        m.lastSelfWriteAt = Date.now();
        const saved = await post('/api/config/apply', buildPayload(force));
        m.doc = saved;
        m.draftVisual = cloneVisual(saved.visual);
        m.draftRaw = saved.rawText || '{}\n';
        m.dirtyMode = null;
        m.diskChanged = false;
        m.lastSavedAt = Date.now();
        renderDocFields();
        renderDiskBanner();
        syncFloatbar();
        if (closeDlg) closeDlg();
        void loadModels(false, true);
        toast('settings.json 已保存，并已生成回滚备份。', 'success');
      } catch (err) {
        if (err.status === 409 || err.code === 'CONFIG_CONFLICT') {
          toast(err.message || '磁盘配置已被外部修改，请先核对最新差异。', 'warn');
          if (closeDlg) closeDlg();
          void openDiffPreview();
          return;
        }
        toast(err.message, 'error');
      }
    };
    if (btn) await withBusy(btn, run, '保存中…');
    else await run();
  }

  async function rollbackConfig(btn) {
    if (!m.doc?.hasBackup) {
      toast('当前尚无可用的历史备份文件。', 'info');
      return;
    }
    const ok = await confirmAction({
      title: '历史备份回滚',
      message: '将使用上次保存前自动生成的 .settings.json.bak 恢复当前 settings.json，未保存草稿也会被重置。确认执行回滚？',
      confirmText: '确认回滚',
      danger: true
    });
    if (!ok) return;
    await withBusy(btn, async () => {
      try {
        m.lastSelfWriteAt = Date.now();
        const restored = await post('/api/config/rollback', {});
        m.doc = restored;
        m.draftVisual = cloneVisual(restored.visual);
        m.draftRaw = restored.rawText || '{}\n';
        m.dirtyMode = null;
        m.diskChanged = false;
        m.lastSavedAt = Date.now();
        renderDocFields();
        renderDiskBanner();
        syncFloatbar();
        void loadModels(false, true);
        toast('已回滚至上一版 settings.json 配置。', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    }, '回滚中…');
  }

  /* ---------- 模型目录与单模型上下文偏好 ---------- */
  async function loadModels(force = false, silent = false) {
    try {
      m.modelsData = await api('/api/models' + (force ? '?refresh=1' : ''));
      populateModelDatalist();
      renderCatalog(true);
      updateSubtitle();
    } catch (err) {
      if (!silent) toast(err.message, 'error');
      const tbody = byId('cfg-models-body');
      if (tbody && !m.modelsData) {
        tbody.innerHTML = '<tr><td colspan="4"><div class="cx-empty sm"><strong>读取模型目录失败</strong>' + esc(err.message) + '</div></td></tr>';
      }
    }
  }

  function populateModelDatalist() {
    const dl = byId('cfg-model-datalist');
    if (!dl || !m.modelsData) return;
    const models = m.modelsData.models || [];
    dl.innerHTML = models.map(item =>
      '<option value="' + esc(item.label) + '">' + esc(item.id) + '</option>'
    ).join('');
  }

  function syncContextForm(modelId) {
    const models = m.modelsData?.models || [];
    const hit = models.find(item => item.id === modelId);
    const modeEl = byId('cfg-ctx-mode');
    const limitEl = byId('cfg-ctx-limit');
    const sumEl = byId('cfg-ctx-summary');
    const clearBtn = byId('cfg-ctx-clear');
    if (!modeEl || !limitEl) return;
    if (!hit) {
      if (sumEl) sumEl.innerHTML = '请选择一个模型以查看或覆盖它的上下文上限。';
      limitEl.value = '';
      limitEl.disabled = modeEl.value !== 'fixed';
      if (clearBtn) clearBtn.disabled = true;
      return;
    }
    const pref = hit.contextPreference;
    modeEl.value = pref?.mode || 'fixed';
    limitEl.value = pref?.limitTokens ? String(pref.limitTokens) : '';
    limitEl.disabled = modeEl.value !== 'fixed';
    if (clearBtn) clearBtn.disabled = !pref;
    if (sumEl) {
      sumEl.innerHTML = '<strong>' + esc(hit.label) + '</strong> · 当前生效上限 <span class="mono num">' +
        esc(hit.contextLimitTokens ? fmt.token(hit.contextLimitTokens) : '未设上限') + '</span>（' +
        esc(formatBudgetSource(hit.contextLimitSource)) + '）';
    }
    syncCtxPresetState();
  }

  function syncCtxPresetState() {
    const mode = byId('cfg-ctx-mode')?.value;
    const val = String(byId('cfg-ctx-limit')?.value || '').trim().toUpperCase();
    for (const btn of $$('[data-cfg-ctx-preset]', m.root)) {
      btn.classList.toggle('active', mode === 'fixed' && btn.dataset.cfgCtxPreset.toUpperCase() === val && val !== '');
    }
  }

  function renderCatalog(syncForm = false) {
    const data = m.modelsData;
    const tbody = byId('cfg-models-body');
    const vendorSel = byId('cfg-model-vendor');
    const ctxSel = byId('cfg-ctx-model');
    if (!data || !tbody || !vendorSel || !ctxSel) return;

    const models = data.models || [];
    const cur = data.current || {};
    const vendors = [...new Set(models.map(item => item.vendor).filter(Boolean))].sort();
    const vSig = JSON.stringify(vendors);
    if (vSig !== vendorSel.dataset.sig) {
      vendorSel.dataset.sig = vSig;
      vendorSel.innerHTML = '<option value="">全部厂商</option>' + vendors.map(v => '<option value="' + esc(v) + '">' + esc(v) + '</option>').join('');
      vendorSel.value = vendors.includes(m.modelVendor) ? m.modelVendor : '';
      m.modelVendor = vendorSel.value;
    }

    const mSig = JSON.stringify(models.map(item => item.id));
    if (mSig !== ctxSel.dataset.sig) {
      ctxSel.dataset.sig = mSig;
      ctxSel.innerHTML = models.map(item => '<option value="' + esc(item.id) + '">' + esc(item.label) + ' (' + esc(item.id) + ')</option>').join('');
    }

    const matchedCur = models.find(item => item.label === cur.model || item.id === cur.model);
    const prevSelected = m.selectedModelId;
    if (!m.selectedModelId || !models.some(item => item.id === m.selectedModelId)) {
      m.selectedModelId = matchedCur?.id || models[0]?.id || '';
    }
    if (m.selectedModelId && (syncForm || prevSelected !== m.selectedModelId)) {
      ctxSel.value = m.selectedModelId;
      syncContextForm(m.selectedModelId);
    }

    const q = m.modelQuery.trim().toLowerCase();
    const filtered = models.filter(item =>
      (!m.modelVendor || item.vendor === m.modelVendor) &&
      (!q || (item.label + ' ' + item.id + ' ' + (item.vendor || '')).toLowerCase().includes(q))
    );
    setText('cfg-models-count', filtered.length + ' / ' + models.length + ' 个模型');
    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="4"><div class="cx-empty sm"><strong>没有匹配的模型</strong>试试清空搜索词或切换厂商筛选。</div></td></tr>';
      return;
    }
    tbody.innerHTML = filtered.map(item => {
      const isCur = cur.model && (cur.model === item.label || cur.model === item.id);
      const isSel = item.id === m.selectedModelId;
      const caps = [];
      if (item.contextPreference) caps.push('<span class="cx-badge info sm">已覆写上限</span>');
      if (item.tier) caps.push('<span class="cx-tag">' + esc(item.tier) + '</span>');
      if (item.pricing?.inputPerMillion != null) {
        caps.push('<span class="cx-tag">$' + esc(item.pricing.inputPerMillion) + ' / $' + esc(item.pricing.outputPerMillion ?? '—') + '</span>');
      }
      return '<tr class="clickable cfg-model-row' + (isSel ? ' selected' : '') + '" data-cfg-model-row="' + esc(item.id) + '">' +
        '<td>' +
          '<div class="cx-cell-title">' + esc(item.label) + (isCur ? ' <span class="cx-badge accent sm">默认</span>' : '') + '</div>' +
          '<div class="cx-cell-sub mono">' + esc(item.id) + '</div>' +
          (caps.length ? '<div class="cfg-model-tags">' + caps.join('') + '</div>' : '') +
        '</td>' +
        '<td><span class="cx-tag">' + esc(item.vendor || '其他') + '</span></td>' +
        '<td class="r mono num"><strong>' + esc(item.contextLimitTokens ? fmt.token(item.contextLimitTokens) : '—') + '</strong></td>' +
        '<td class="muted">' + esc(formatBudgetSource(item.contextLimitSource)) + '</td>' +
      '</tr>';
    }).join('');
  }

  function switchTab(nextTab, syncUrl = true) {
    const valid = TABS.some(t => t.id === nextTab) ? nextTab : 'visual';
    m.tab = valid;
    if (syncUrl) setParams({ tab: valid });
    setActiveIn(m.root, 'data-cfg-tab', valid);
    for (const pane of $$('[data-cfg-pane]', m.root)) {
      pane.hidden = pane.dataset.cfgPane !== valid;
    }
    if (valid === 'raw') renderRawStatus();
    if (valid === 'catalog' && !m.modelsData) void loadModels(false);
    syncFloatbar();
  }

  function mount(root) {
    m.root = root;
    root.innerHTML =
      '<header class="cx-page-head">' +
        '<div class="cfg-head-meta">' +
          '<div class="cx-eyebrow bar">CONFIG · 模型与配置文件</div>' +
          '<h1>模型目录与 settings.json 配置</h1>' +
          '<p data-subtitle>正在读取 settings.json 配置。保存前支持 Unified Diff 预览，并自动生成回滚备份。</p>' +
        '</div>' +
        '<div class="cx-page-actions">' +
          '<span id="cfg-etag-pill" class="cfg-etag-pill"><i></i>读取中…</span>' +
          '<button id="cfg-reload" class="cx-btn sm" type="button">' + icon('refresh') + '重新读取</button>' +
          '<button id="cfg-rollback" class="cx-btn sm danger" type="button" disabled>历史备份与回滚</button>' +
        '</div>' +
      '</header>' +

      '<div id="cfg-disk-banner" class="cx-note warn cfg-banner" hidden>' +
        '<span>磁盘上的 <code>settings.json</code> 已被外部修改，当前未保存的草稿可能与磁盘版本存在冲突。</span>' +
        '<div class="cfg-banner-actions">' +
          '<button type="button" class="cx-btn sm" id="cfg-banner-diff">查看 Diff</button>' +
          '<button type="button" class="cx-btn sm" id="cfg-banner-reload">重新读取最新文件</button>' +
        '</div>' +
      '</div>' +

      '<div class="cfg-toolbar">' +
        '<div id="cfg-meta-inline" class="cfg-meta-inline"><span class="faint">正在读取 settings.json…</span></div>' +
        segHtml(TABS, m.tab, 'data-cfg-tab', 'pill') +
      '</div>' +

      /* Tab 1: 可视化配置 */
      '<div data-cfg-pane="visual" class="stack loose">' +
        '<article class="cfg-section-card">' +
          '<div class="cfg-section-head">' +
            '<div class="cfg-section-title-group">' +
              '<span class="cfg-index-badge">01</span>' +
              '<div><h3>模型与执行模式</h3><p>控制新开 agy 会话的默认模型、代理模式与全局上下文窗口。</p></div>' +
            '</div>' +
          '</div>' +
          '<div class="cx-form-grid">' +
            '<div class="cx-field">' +
              '<label for="cfg-vis-model">默认模型 <span class="faint mono">model</span></label>' +
              '<input id="cfg-vis-model" class="cx-input" list="cfg-model-datalist" placeholder="留空则沿用 agy 默认模型" autocomplete="off">' +
              '<datalist id="cfg-model-datalist"></datalist>' +
              '<span class="cx-field-hint">新开 agy 会话时默认使用的模型，可输入名称或从可用目录挑选。</span>' +
            '</div>' +
            '<div class="cx-field">' +
              '<label for="cfg-vis-mode">执行模式 <span class="faint mono">agentMode</span></label>' +
              '<select id="cfg-vis-mode" class="cx-select">' +
                '<option value="">沿用默认</option>' +
                '<option value="accept-edits">accept-edits（自动接受文件编辑）</option>' +
                '<option value="auto">auto（自动执行编辑与命令）</option>' +
                '<option value="plan">plan（仅规划不直接改动）</option>' +
              '</select>' +
              '<span class="cx-field-hint">决定 agy 修改代码与运行终端命令时的自主程度。</span>' +
            '</div>' +
            '<div class="cx-field full">' +
              '<label for="cfg-vis-window">全局上下文窗口 <span class="faint mono">contextWindow</span></label>' +
              '<input id="cfg-vis-window" class="cx-input" placeholder="留空跟随模型默认，如 200K、256K、1M">' +
              '<div class="cfg-presets">' +
                WINDOW_PRESETS.map(p => '<button type="button" class="cfg-chip-btn" data-cfg-win-preset="' + p + '">' + p + '</button>').join('') +
                '<button type="button" class="cfg-chip-btn" data-cfg-win-clear="1">恢复默认</button>' +
              '</div>' +
              '<span class="cx-field-hint">覆盖终端默认的上下文窗口大小；在「模型与上下文目录」里单独设置的模型偏好优先级更高。</span>' +
            '</div>' +
          '</div>' +
        '</article>' +

        '<article class="cfg-section-card">' +
          '<div class="cfg-section-head">' +
            '<div class="cfg-section-title-group">' +
              '<span class="cfg-index-badge">02</span>' +
              '<div><h3>权限与行为边界</h3><p>配置工具审批、产物审核、工作区外路径访问及终端配色。</p></div>' +
            '</div>' +
          '</div>' +
          '<div class="cx-form-grid">' +
            '<div class="cx-field">' +
              '<label for="cfg-vis-tool-perm">工具权限策略 <span class="faint mono">toolPermission</span></label>' +
              '<select id="cfg-vis-tool-perm" class="cx-select">' +
                '<option value="">沿用默认</option>' +
                '<option value="default">default（按默认策略）</option>' +
                '<option value="ask">ask（执行前询问）</option>' +
                '<option value="always-proceed">always-proceed（自动放行）</option>' +
                '<option value="never">never（不调用工具）</option>' +
              '</select>' +
              '<span class="cx-field-hint">控制 agy 调用命令和工具前是否暂停等待确认。</span>' +
            '</div>' +
            '<div class="cx-field">' +
              '<label for="cfg-vis-review">产物审核策略 <span class="faint mono">artifactReviewPolicy</span></label>' +
              '<select id="cfg-vis-review" class="cx-select">' +
                '<option value="">沿用默认</option>' +
                '<option value="default">default（按默认策略）</option>' +
                '<option value="ask">ask（生成后等待审核）</option>' +
                '<option value="always-proceed">always-proceed（自动继续）</option>' +
                '<option value="never">never（跳过审核）</option>' +
              '</select>' +
              '<span class="cx-field-hint">控制实现计划等阶段性产物是否需要手动批准后再推进。</span>' +
            '</div>' +
            '<div class="cx-field">' +
              '<label for="cfg-vis-non-ws">允许工作区外访问 <span class="faint mono">allowNonWorkspaceAccess</span></label>' +
              '<select id="cfg-vis-non-ws" class="cx-select">' +
                '<option value="">沿用默认</option>' +
                '<option value="yes">允许 (true)</option>' +
                '<option value="no">不允许 (false)</option>' +
              '</select>' +
              '<span class="cx-field-hint">是否允许 agy 访问当前项目工作区目录之外的文件路径。</span>' +
            '</div>' +
            '<div class="cx-field">' +
              '<label for="cfg-vis-color-scheme">终端配色方案 <span class="faint mono">colorScheme</span></label>' +
              '<input id="cfg-vis-color-scheme" class="cx-input" placeholder="留空沿用终端默认，如 dark / solarized light">' +
              '<span class="cx-field-hint">指定 agy 终端内使用的配色名称，留空则自动跟随终端外观。</span>' +
            '</div>' +
          '</div>' +
        '</article>' +

        '<article class="cfg-section-card">' +
          '<div class="cfg-section-head">' +
            '<div class="cfg-section-title-group">' +
              '<span class="cfg-index-badge">03</span>' +
              '<div><h3>已信任的工作区目录</h3><p>加入白名单的目录启动 agy 时不再重复确认，最多保存 60 个目录。</p></div>' +
            '</div>' +
            '<span id="cfg-ws-count" class="cx-tag">0 个目录</span>' +
          '</div>' +
          '<div>' +
            '<div id="cfg-ws-chips" class="cfg-ws-chips"></div>' +
            '<div class="cfg-ws-add">' +
              '<input id="cfg-ws-input" class="cx-input" placeholder="输入目录绝对路径，例如 /data/my-project">' +
              '<button id="cfg-ws-add" class="cx-btn" type="button">' + icon('plus') + '添加目录</button>' +
            '</div>' +
          '</div>' +
        '</article>' +
      '</div>' +

      /* Tab 2: JSON 源码 */
      '<div data-cfg-pane="raw" hidden class="stack">' +
        '<div id="cfg-raw-cross-hint" class="cx-note warn" hidden>你在「可视化配置」中有未保存修改。若直接修改下方源码，保存时将以 JSON 源码为准。</div>' +
        '<article class="cfg-source-shell">' +
          '<div class="cfg-source-bar">' +
            '<div class="row wrap" style="gap:10px">' +
              '<span class="cx-eyebrow bar">SETTINGS.JSON</span>' +
              '<span id="cfg-raw-badge" class="cx-badge ok">JSON 语法正常</span>' +
            '</div>' +
            '<div class="row wrap">' +
              '<button id="cfg-raw-format" class="cx-btn sm" type="button">格式化 JSON</button>' +
              '<button id="cfg-raw-copy" class="cx-btn sm" type="button">' + icon('copy') + '复制源码</button>' +
              '<button id="cfg-raw-diff" class="cx-btn sm" type="button">查看 Diff</button>' +
            '</div>' +
          '</div>' +
          '<div class="cfg-editor-frame">' +
            '<div id="cfg-raw-gutter" class="cfg-editor-gutter" aria-hidden="true">1</div>' +
            '<textarea id="cfg-raw-editor" class="cfg-raw-editor" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="settings.json JSON 源码"></textarea>' +
          '</div>' +
          '<div id="cfg-raw-err" class="cfg-raw-banner" role="alert" hidden></div>' +
          '<div class="cfg-source-foot">' +
            '<span>保存前自动执行 JSON 语法与 ETag 冲突校验，并写入 .settings.json.bak 回滚备份。</span>' +
            '<span id="cfg-raw-stats" class="mono">1 行 · 0 字符</span>' +
          '</div>' +
        '</article>' +
      '</div>' +

      /* Tab 3: 模型与上下文目录 */
      '<div data-cfg-pane="catalog" hidden>' +
        '<div class="cx-grid main-side">' +
          '<article class="cx-card">' +
            '<div class="cx-card-head">' +
              '<div><div class="cx-eyebrow bar">MODEL CATALOG</div><h3 style="margin-top:3px">可用模型目录</h3></div>' +
              '<div class="row">' +
                '<span id="cfg-models-count" class="faint mono" style="font-size:12px"></span>' +
                '<button id="cfg-models-refresh" class="cx-btn sm" type="button">' + icon('refresh') + '刷新目录</button>' +
              '</div>' +
            '</div>' +
            '<div class="cfg-catalog-toolbar">' +
              '<span class="cx-search">' + icon('search') + '<input id="cfg-model-search" class="cx-input sm" type="search" placeholder="搜索模型名称、标识或厂商…"></span>' +
              '<select id="cfg-model-vendor" class="cx-select sm" aria-label="按厂商筛选"><option value="">全部厂商</option></select>' +
            '</div>' +
            '<div class="cx-table-wrap">' +
              '<table class="cx-table">' +
                '<thead><tr><th>模型</th><th>厂商</th><th class="r">上下文上限</th><th>来源</th></tr></thead>' +
                '<tbody id="cfg-models-body"><tr><td colspan="4"><div class="cx-empty sm">正在读取可用模型目录…</div></td></tr></tbody>' +
              '</table>' +
            '</div>' +
          '</article>' +

          '<article class="cx-card">' +
            '<div class="cx-card-head"><div><div class="cx-eyebrow bar">CONTEXT VIEWER</div><h3 style="margin-top:3px">单模型上下文上限偏好</h3></div></div>' +
            '<div class="cx-card-body">' +
              '<form id="cfg-ctx-form" class="stack">' +
                '<p class="muted" style="font-size:13px">为单个模型覆写上下文窗口上限，状态栏与会话监控页会立即按此重新计算占比。点击左侧模型行快速切换。</p>' +
                '<div id="cfg-ctx-summary" class="cfg-ctx-summary">正在读取模型列表…</div>' +
                '<div class="cx-field">' +
                  '<label for="cfg-ctx-model">目标模型</label>' +
                  '<select id="cfg-ctx-model" class="cx-select"></select>' +
                '</div>' +
                '<div class="cx-field">' +
                  '<label for="cfg-ctx-mode">上限模式</label>' +
                  '<select id="cfg-ctx-mode" class="cx-select">' +
                    '<option value="fixed">固定上限</option>' +
                    '<option value="dynamic">跟随终端设置</option>' +
                    '<option value="default">默认 128K</option>' +
                  '</select>' +
                '</div>' +
                '<div class="cx-field">' +
                  '<label for="cfg-ctx-limit">上限值</label>' +
                  '<input id="cfg-ctx-limit" class="cx-input" placeholder="如 200K、512K、1M">' +
                  '<div class="cfg-presets">' +
                    WINDOW_PRESETS.map(p => '<button type="button" class="cfg-chip-btn" data-cfg-ctx-preset="' + p + '">' + p + '</button>').join('') +
                  '</div>' +
                '</div>' +
                '<div class="cx-form-actions" style="margin-top:4px">' +
                  '<button id="cfg-ctx-save" class="cx-btn primary" type="submit">保存偏好</button>' +
                  '<button id="cfg-ctx-clear" class="cx-btn danger" type="button">清除偏好</button>' +
                '</div>' +
              '</form>' +
            '</div>' +
          '</article>' +
        '</div>' +
      '</div>';

    /* 事件绑定 */
    root.addEventListener('click', e => {
      const tabBtn = e.target.closest('[data-cfg-tab]');
      if (tabBtn) { switchTab(tabBtn.dataset.cfgTab, true); return; }

      const winPreset = e.target.closest('[data-cfg-win-preset]');
      if (winPreset && m.draftVisual) {
        m.draftVisual.contextWindow = winPreset.dataset.cfgWinPreset;
        byId('cfg-vis-window').value = m.draftVisual.contextWindow;
        syncWindowPresetState();
        checkDirty('visual');
        return;
      }
      if (e.target.closest('[data-cfg-win-clear]') && m.draftVisual) {
        m.draftVisual.contextWindow = '';
        byId('cfg-vis-window').value = '';
        syncWindowPresetState();
        checkDirty('visual');
        return;
      }

      const rmWs = e.target.closest('[data-cfg-rm-ws]');
      if (rmWs && m.draftVisual) {
        const idx = Number(rmWs.dataset.cfgRmWs);
        m.draftVisual.trustedWorkspaces.splice(idx, 1);
        renderWsChips();
        checkDirty('visual');
        return;
      }

      const modelRow = e.target.closest('tr[data-cfg-model-row]');
      if (modelRow) {
        m.selectedModelId = modelRow.dataset.cfgModelRow;
        renderCatalog(true);
        return;
      }

      const ctxPreset = e.target.closest('[data-cfg-ctx-preset]');
      if (ctxPreset) {
        byId('cfg-ctx-mode').value = 'fixed';
        const inp = byId('cfg-ctx-limit');
        inp.disabled = false;
        inp.value = ctxPreset.dataset.cfgCtxPreset;
        syncCtxPresetState();
      }
    });

    byId('cfg-reload').onclick = async e => {
      const btn = e.currentTarget;
      if (m.dirtyMode) {
        const ok = await confirmAction({
          title: '放弃草稿并重新读取',
          message: '当前有未保存的配置修改，重新读取会用磁盘上的最新 settings.json 覆盖草稿。确认继续？',
          confirmText: '重新读取'
        });
        if (!ok) return;
      }
      await withBusy(btn, () => Promise.all([loadConfigDoc(false), loadModels(false, true)]));
      toast('已重新读取配置与模型目录。', 'info');
    };
    byId('cfg-rollback').onclick = e => void rollbackConfig(e.currentTarget);
    byId('cfg-banner-diff').onclick = e => void openDiffPreview(e.currentTarget);
    byId('cfg-banner-reload').onclick = () => void loadConfigDoc(false);

    const bindVisual = (id, key, transform = v => v) => {
      const el = byId(id);
      if (!el) return;
      const onChange = () => {
        if (!m.draftVisual) return;
        m.draftVisual[key] = transform(el.value);
        if (key === 'contextWindow') syncWindowPresetState();
        checkDirty('visual');
      };
      el.oninput = onChange;
      el.onchange = onChange;
    };
    bindVisual('cfg-vis-model', 'model', v => v.trim());
    bindVisual('cfg-vis-mode', 'agentMode');
    bindVisual('cfg-vis-window', 'contextWindow', v => v.trim());
    bindVisual('cfg-vis-tool-perm', 'toolPermission');
    bindVisual('cfg-vis-review', 'artifactReviewPolicy');
    bindVisual('cfg-vis-non-ws', 'allowNonWorkspaceAccess', v => v === 'yes' ? true : v === 'no' ? false : null);
    bindVisual('cfg-vis-color-scheme', 'colorScheme', v => v.trim());

    const addWorkspace = () => {
      const inp = byId('cfg-ws-input');
      const val = (inp.value || '').trim();
      if (!val || !m.draftVisual) return;
      if (!m.draftVisual.trustedWorkspaces.includes(val)) {
        m.draftVisual.trustedWorkspaces.push(val);
        renderWsChips();
        checkDirty('visual');
      }
      inp.value = '';
    };
    byId('cfg-ws-add').onclick = addWorkspace;
    byId('cfg-ws-input').onkeydown = e => {
      if (e.key === 'Enter') { e.preventDefault(); addWorkspace(); }
    };

    const rawEditor = byId('cfg-raw-editor');
    rawEditor.oninput = e => {
      m.draftRaw = e.target.value;
      checkDirty('raw');
    };
    rawEditor.onscroll = () => {
      const gutter = byId('cfg-raw-gutter');
      if (gutter) gutter.scrollTop = rawEditor.scrollTop;
    };
    rawEditor.onkeydown = e => {
      if (e.key === 'Tab') {
        e.preventDefault();
        const start = rawEditor.selectionStart;
        const end = rawEditor.selectionEnd;
        rawEditor.value = rawEditor.value.slice(0, start) + '  ' + rawEditor.value.slice(end);
        rawEditor.selectionStart = rawEditor.selectionEnd = start + 2;
        m.draftRaw = rawEditor.value;
        checkDirty('raw');
      }
    };
    byId('cfg-raw-format').onclick = () => {
      try {
        const pretty = JSON.stringify(JSON.parse(m.draftRaw || '{}'), null, 2) + '\n';
        m.draftRaw = pretty;
        rawEditor.value = pretty;
        checkDirty('raw');
        toast('JSON 已格式化。', 'success');
      } catch (err) {
        toast('无法格式化：' + err.message, 'error');
      }
    };
    byId('cfg-raw-copy').onclick = () => void copyText(m.draftRaw || '', 'settings.json 源码已复制。');
    byId('cfg-raw-diff').onclick = e => void openDiffPreview(e.currentTarget);

    byId('cfg-model-search').oninput = e => { m.modelQuery = e.target.value; renderCatalog(); };
    byId('cfg-model-vendor').onchange = e => { m.modelVendor = e.target.value; renderCatalog(); };
    byId('cfg-models-refresh').onclick = e => withBusy(e.currentTarget, () => loadModels(true, false));
    byId('cfg-ctx-model').onchange = e => { m.selectedModelId = e.target.value; renderCatalog(true); };
    byId('cfg-ctx-mode').onchange = () => {
      byId('cfg-ctx-limit').disabled = byId('cfg-ctx-mode').value !== 'fixed';
      syncCtxPresetState();
    };
    byId('cfg-ctx-limit').oninput = syncCtxPresetState;

    byId('cfg-ctx-form').onsubmit = async e => {
      e.preventDefault();
      const model = byId('cfg-ctx-model').value;
      if (!model) { toast('请先选择目标模型。', 'error'); return; }
      const mode = byId('cfg-ctx-mode').value;
      const limitTokens = mode === 'fixed' ? byId('cfg-ctx-limit').value.trim() : null;
      await withBusy(byId('cfg-ctx-save'), async () => {
        try {
          await post('/api/context', { model, mode, limitTokens });
          toast('单模型上下文上限偏好已保存。', 'success');
          await loadModels(false, true);
        } catch (err) {
          toast(err.message, 'error');
        }
      }, '保存中…');
    };

    byId('cfg-ctx-clear').onclick = async e => {
      const model = byId('cfg-ctx-model').value;
      if (!model) return;
      const ok = await confirmAction({
        title: '清除单模型上下文偏好',
        message: '确认清除「' + model + '」的自定义上下文上限？清除后将回落到终端全局窗口或官方目录值。',
        confirmText: '清除偏好',
        danger: true
      });
      if (!ok) return;
      await withBusy(e.currentTarget, async () => {
        try {
          await post('/api/context', { model, clear: true });
          toast('模型上下文偏好已清除。', 'success');
          await loadModels(false, true);
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    };

    bus.on('header:refresh', p => {
      if (p !== 'models') return;
      void loadModels(true, false);
      if (!m.dirtyMode) void loadConfigDoc(true);
    });

    bus.on('sse:config-changed', () => {
      if (Date.now() - m.lastSelfWriteAt < 1800) return;
      if (m.dirtyMode) {
        m.diskChanged = true;
        renderDiskBanner();
        renderHeaderMeta();
      } else {
        void loadConfigDoc(true);
        if (m.modelsData) void loadModels(false, true);
      }
    });
  }

  registerCommands([
    { id: 'cfg-visual', title: '可视化配置 (settings.json)', hint: '配置', run: () => navigate('models', { tab: 'visual' }) },
    { id: 'cfg-raw', title: '编辑 settings.json 源码', hint: '配置', run: () => navigate('models', { tab: 'raw' }) },
    { id: 'cfg-catalog', title: '模型目录与单模型上下文上限', hint: '配置', run: () => navigate('models', { tab: 'catalog' }) }
  ]);

  definePage('models', {
    title: '配置管理',
    group: '管理',
    mount,
    show(params) {
      const targetTab = params?.tab && TABS.some(t => t.id === params.tab) ? params.tab : m.tab;
      switchTab(targetTab, false);
      if (!m.doc) void loadConfigDoc(false);
      else if (!m.dirtyMode) void loadConfigDoc(true);
      if (!m.modelsData) void loadModels(false, true);
      syncFloatbar();
    },
    hide() {
      floatbar.hide('models-save');
    }
  });
})();
