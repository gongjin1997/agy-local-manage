'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { getStateDir, getConfiguredCustomAsarPath, saveConfiguredCustomAsarPath, clearConfiguredCustomAsarPath, resolveAsarTarget } = require('./asar-engine');
const { CliAccountError, atomicWritePrivateJson } = require('./meter-cli-accounts');
const { loadCliConversationMetadata, parseCliWindowString } = require('./meter-cli-monitor');
const { createAccountsManager, dispatchAccountsAction } = require('./meter-accounts');
const { getPluginSettings, savePluginSettings, checkUpdateAsync } = require('./meter-collector');
const { PROJECT_VERSION, getHostCoreBuildId, loadModulesConfig } = require('./modules-config');

// Only named management operations reach the LAN API. Filesystem overrides,
// arbitrary child arguments and desktop bridge credentials are server-owned.
const uiKeys = new Set((
  'themeMode panelLanguage displayMode displayModePresets panelDockMode dockPosition topbarMode hideTopbar autoHideTopbarOnDockedPanel ' +
  'topbarUsageStyle mainCapsuleEnabled capsuleMetricFontSize cliIconColorMode cliIconCustomColor showTopbarThemeSwitch ' +
  'sessionFourViewsEnabled profileHomeEnabled sessionStatusPillEnabled sessionStatusPillLang rightPaneNativePopoverEntry rightPaneShowRecentTurns ' +
  'sidebarStatusIconEnabled sidebarStatusReserveSpace sidebarStatusFilterBarEnabled sidebarStatusRememberFilter fileLinkContextMenuEnabled sidebarContextMenuMode ' +
  'shareButtonPosition shareButtonShowLabel auxCoexistMode auxLayoutShortcut panelColors colors customColors ' +
  'radialTopbarEnabled radialBottombarEnabled radialOrbEnabled quickMenuStyle floatingOrbHidden ' +
  'showComposerBar showTurnFooterStats showComposerQuotaSummary barFontScale composerBarAlign footerContrast speedDisplayMode ' +
  'autoQuotaRefreshEnabled autoQuotaRefreshIntervalMin perTurnQuotaStatsEnabled directBackupAccountQuotaQueryEnabled ' +
  'hideAccountEmail quotaBoardColorMode quotaBadgeWindowMode autoCompactEnabled autoCompactThreshold nextPromptEnabled ' +
  'codeCollapseEnabled codeCollapseThresholdLines autoCheckUpdate allowBetaUpdates composerGlow dynamicBg typingPredictionFx ' +
  'contextScopeMode contextUnifiedPreference contextPreference clearContextPreferences heatPreset autoSessionStatusEnabled sidebarStatusFilter ' +
  'savedHeatView defaultViewPrefs simplifiedModelPickerEnabled auxLayoutMode auxAutoCollapseSessions compactModeToggleGuideSeen'
).split(' '));
const cleanObject = v => v && typeof v === 'object' && !Array.isArray(v);
const bad = message => { throw new CliAccountError('INVALID_OPERATION', message); };
function publicValue(value) {
  if (Array.isArray(value)) return value.map(publicValue);
  if (typeof value === 'string' && /:\/\/[^/\s]*@/.test(value)) return value.replace(/(:\/\/)[^/\s]*@/g,'$1');
  if (!cleanObject(value)) return value;
  return Object.fromEntries(Object.entries(value).filter(([k]) =>
    !/^(?:__proto__|constructor|prototype|credential|credentials|access_?token|refresh_?token|id_?token|token|secret|oauthClientSecret|client_?secret|csrfToken|password|authorization|env|headers)$/i.test(k)
  ).map(([k, v]) => [k, publicValue(v)]));
}

function pickPrefs(input, strict = false) {
  if (!cleanObject(input)) bad('设置必须为对象。');
  const result = {};
  for (const [key, value] of Object.entries(input)) {
    if (!uiKeys.has(key) && !/^dynamicBg(?:Enabled|ColorLogo|Scope|Spread|DotTrigger|ThinkingMode|ThinkingDurationMode|ThinkingDurationSec|AmbientTint|TranslucentBubbles|KeepInSettings|Intensity|Speed|SpatialLag|Depth|DotPitch|DotGlow|DotDuration)$/.test(key)) {
      if (strict) bad('此字段由宿主管理。');
      continue;
    }
    result[key] = publicValue(value);
  }
  return result;
}

// A help request is always sent through 'agy help'. It never invokes the
// command described by the page (some older plugin subcommands treat --help as a target).
const CLI_HELP = Object.freeze({
  login: [], logout: [], models: [], usage: [], agent: [], agents: [],
  conversations: ['list', 'compact', 'clean'],
  mcp: ['list', 'add', 'enable', 'disable', 'remove'],
  plugin: ['list', 'install', 'uninstall', 'enable', 'disable', 'validate', 'link', 'import'],
  plugins: [], 'remote-control': ['status', 'start', 'stop'],
  install: [], update: [], changelog: [], acp: [], 'mic-serve': [], help: []
});

function createManagementService(manager, options = {}) {
  const home = options.homeDir || os.homedir();
  const stateDir = options.stateDir || getStateDir();
  const isolated = options.homeDir || (options.stateDir && path.resolve(options.stateDir) !== path.resolve(getStateDir()));
  const agDir = options.agDir || (isolated ? path.join(home === os.homedir() ? stateDir : home, '.gemini', 'antigravity') : undefined);
  const agCliDir = options.agCliDir || process.env.AG_CLI_DIR || path.join(home, '.gemini', 'antigravity-cli');
  const settingsOpts = agDir ? { targetDir: agDir } : {};
  let systemAccounts;
  const accounts = () => systemAccounts ||= createAccountsManager({ stateDir, homeDir: home, agDir, disableOsKeyring: !!isolated });
  const run = (args, timeout) => manager.runAgy(args, timeout);
  let terminalCache;
  let desktopHealth = { checked:0, ok:false };

  function liveSession() {
    try {
      const row = JSON.parse(fs.readFileSync(path.join(stateDir, '.live-session.json'), 'utf8'));
      if (!Number.isInteger(row.port) || row.port < 1 || row.port > 65535 || !Number.isInteger(row.pid) || row.pid < 1 || !row.token) return null;
      process.kill(row.pid, 0);
      const origin = new URL(row.origin);
      if (!['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname) || !['http:', 'https:'].includes(origin.protocol)) return null;
      return { port: row.port, origin: origin.origin, token: row.token };
    } catch { return null; }
  }
  async function desktop(route, fields) {
    const live = liveSession();
    if (!live) throw new CliAccountError('DESKTOP_REQUIRED', '此操作需要已连接的 Antigravity 桌面客户端。打开桌面客户端的 Context Viewer 后重试。', 409);
    const response = await fetch('http://127.0.0.1:' + live.port + '/' + route, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(route === 'runtime-info' ? 1500 : route === 'accounts-action' && fields.action === 'oauth_login' ? 130000 : 30000),
      headers: { Origin: live.origin, 'Content-Type': 'application/json', 'X-AG-Context-Token': live.token },
      body: JSON.stringify(fields)
    });
    if (!response.ok) throw new CliAccountError('DESKTOP_UNAVAILABLE', '桌面连接暂不可用，请重新打开客户端。', 502);
    return publicValue(await response.json());
  }
  async function connected() {
    if (!liveSession()) return false;
    if (Date.now() - desktopHealth.checked < 3000) return desktopHealth.ok;
    const info = await desktop('runtime-info', {}).catch(() => null);
    const ok = Boolean(info?.ok && info?.backendVersion);
    desktopHealth = { checked:Date.now(), ok };
    return ok;
  }

  function cliQuotaToNativeSnapshot(quota) {
    if (!quota || !Array.isArray(quota.groups) || !quota.groups.length) return null;
    const pools = quota.groups.map(group => {
      const gName = String(group?.name || 'Model Pool');
      const isGemini = /gemini/i.test(gName);
      const is3p = /claude|gpt/i.test(gName);
      const poolKey = isGemini ? 'shared_gemini_main' : (is3p ? 'shared_3p_pool' : gName.toLowerCase().replace(/[^a-z0-9]+/g, '_'));
      const modelsMatch = String(group?.description || '').match(/models within this group:\s*(.+)/i);
      const models = modelsMatch ? modelsMatch[1].split(/[,、]/).map(s => s.trim()).filter(Boolean) : [];
      const buckets = (Array.isArray(group?.buckets) ? group.buckets : []).map(bucket => {
        const rawW = String(bucket?.window || bucket?.name || '');
        const is5h = /five|5\s*h|5h/i.test(rawW);
        const is7d = /week|7\s*d|7d/i.test(rawW);
        const frac = Number.isFinite(Number(bucket?.effectiveFraction))
          ? Number(bucket.effectiveFraction)
          : (Number.isFinite(Number(bucket?.remainingFraction)) ? Number(bucket.remainingFraction) : null);
        return {
          bucketId: bucket?.id || `${poolKey}:${is5h ? '5h' : (is7d ? '7d' : 'primary')}`,
          windowKey: is5h ? '5h' : (is7d ? 'weekly' : 'primary'),
          windowShort: is5h ? '5h' : (is7d ? '7d' : ''),
          label: bucket?.name || bucket?.window || '额度',
          remainingFraction: frac,
          remainingPercent: frac !== null ? Math.round(frac * 1000) / 10 : null,
          blockedByWeekly: Boolean(bucket?.blockedByWeekly),
          resetTime: bucket?.resetTime || null
        };
      });
      return { poolKey, title: isGemini ? 'Gemini' : (is3p ? 'Claude / GPT' : gName), models, buckets };
    });
    return { fetchedAtMs: Number(quota.updatedAtMs) || Date.now(), source: 'agy_cli', pools };
  }

  function mergedNativeAccountsOverview() {
    const base = publicValue(accounts().getOverviewState());
    let cliOv = null;
    try { cliOv = manager.getOverview(); } catch {}
    if (!cliOv || !Array.isArray(cliOv.accounts) || !cliOv.accounts.length) return base;
    const activeEmail = cliOv.activeAccountEmail || base.activeAccountEmail || null;
    const byEmail = new Map();
    for (const row of Array.isArray(base.accounts) ? base.accounts : []) {
      const email = String(row?.email || '').trim().toLowerCase();
      if (!email) continue;
      byEmail.set(email, { ...row, isActive: Boolean(activeEmail && email === activeEmail.toLowerCase()) });
    }
    for (const cliAcc of cliOv.accounts) {
      const email = String(cliAcc?.email || '').trim().toLowerCase();
      if (!email) continue;
      const snap = cliQuotaToNativeSnapshot(cliAcc.quota);
      const existing = byEmail.get(email);
      if (existing) {
        existing.isActive = Boolean(cliAcc.isActive || (activeEmail && email === activeEmail.toLowerCase()));
        if (snap && (!existing.quotaSnapshot || Number(snap.fetchedAtMs) > Number(existing.lastQuotaUpdatedAtMs || existing.quotaSnapshot?.fetchedAtMs || 0))) {
          existing.quotaSnapshot = snap;
          existing.lastQuotaUpdatedAtMs = snap.fetchedAtMs;
        }
        if (!existing.hasRefreshToken && cliAcc.hasCredential) existing.hasRefreshToken = true;
      } else {
        byEmail.set(email, {
          email: cliAcc.email,
          maskedEmail: cliAcc.maskedEmail,
          accountScopeKey: cliAcc.accountId,
          name: cliAcc.name || cliAcc.email.split('@')[0],
          tierCode: cliAcc.tierCode || null,
          tierName: cliAcc.tierName || null,
          isActive: Boolean(cliAcc.isActive),
          hasRefreshToken: Boolean(cliAcc.hasCredential),
          addedAtMs: cliAcc.addedAtMs || null,
          lastUsedAtMs: cliAcc.lastUsedAtMs || null,
          lastQuotaUpdatedAtMs: snap?.fetchedAtMs || null,
          source: 'agy_cli',
          quotaSnapshot: snap
        });
      }
    }
    const mergedList = Array.from(byEmail.values()).sort((a, b) =>
      (b.isActive ? 1 : 0) - (a.isActive ? 1 : 0) || String(a.email).localeCompare(String(b.email))
    );
    return {
      ...base,
      activeAccountEmail: activeEmail,
      activeAccountScopeKey: cliOv.activeAccountId || base.activeAccountScopeKey || null,
      accounts: mergedList
    };
  }

  function settings() {
    const raw = getPluginSettings(settingsOpts);
    const data = { ...pickPrefs(raw), ok: raw.ok, panelLanguageExplicit: raw.panelLanguageExplicit,
      hideAccountEmailExplicit: raw.hideAccountEmailExplicit, uiPreferences: pickPrefs(raw.uiPreferences || {}),
      contextPreferences: publicValue(raw.contextPreferences || {}) };
    return data;
  }
  async function native(route, body = {}) {
    switch (route) {
      case 'runtime-info':
        return { ok: true, backendVersion: PROJECT_VERSION, hostBuildId: getHostCoreBuildId(__dirname), backendSource: 'cli-management', pid: process.pid, desktopConnected: await connected() };
      case 'get-settings': return settings();
      case 'save-settings': {
        const { uiPreferences, ...rest } = body;
        const payload = pickPrefs(rest, true);
        if (uiPreferences !== undefined) payload.uiPreferences = pickPrefs(uiPreferences, true);
        const saved = savePluginSettings(payload, settingsOpts);
        if (!saved?.ok) throw new CliAccountError('SAVE_FAILED', '设置保存失败，请检查本机状态目录。', 500);
        return settings();
      }
      case 'accounts-overview':
        return await connected() ? desktop(route, {}) : mergedNativeAccountsOverview();
      case 'import-desktop': return manager.importTools(body.emails, accounts());
      case 'save-to-desktop': return manager.copyToLibrary(body.accountId, accounts());
      case 'accounts-action': {
        if (!['overview','detect_active','preview_tools','import_tools','import_current','refresh_quota','verify_account','remove','switch','update_auto_switch','ack_auto_switch_notice','oauth_login','oauth_cancel','mark_suspended','clear_suspended','stop_keepalive','update_keepalive'].includes(body.action)) bad('未知账号操作。');
        const request = { action: body.action, email: typeof body.email === 'string' ? body.email : undefined,
          emails: Array.isArray(body.emails) ? body.emails.filter(e => typeof e === 'string') : undefined,
          config: cleanObject(body.config) ? publicValue(body.config) : undefined,
          force: body.force === true, manual: true, explicitVerify: body.explicitVerify === true,
          forceWhileBusy:body.forceWhileBusy === true, warnIfActiveUnrecoverable:body.warnIfActiveUnrecoverable === true,
          confirmSwitchWithoutBackup:body.confirmSwitchWithoutBackup === true, reason:typeof body.reason === 'string' ? body.reason.slice(0,200) : undefined,
          noticeId: typeof body.noticeId === 'string' ? body.noticeId : undefined };
        if (['oauth_login', 'oauth_cancel'].includes(body.action)) return desktop(route, request);
        if (await connected()) return desktop(route, request);
        if (body.action === 'switch') {
          const cliHit = (manager.getOverview().accounts || []).find(a => a.email === request.email);
          if (cliHit && cliHit.hasCredential) {
            await manager.switchAccount(cliHit.accountId);
            return { ok: true, overview: mergedNativeAccountsOverview(), message: 'agy CLI 登录已切换。' };
          }
          return desktop(route, request);
        }
        if (body.action === 'import_current') {
          await manager.importCurrentAccount();
          try { await accounts().importFromCurrentClient(); } catch {}
          return { ok: true, overview: mergedNativeAccountsOverview(), message: '当前 agy 账号已导入。' };
        }
        if (body.action === 'refresh_quota') {
          const cliList = manager.getOverview().accounts || [];
          const cliHit = request.email ? cliList.find(a => a.email === request.email) : cliList.find(a => a.isActive);
          if (cliHit) {
            await (cliHit.isActive ? manager.refreshActiveQuota() : manager.refreshAccount(cliHit.accountId));
            return { ok: true, overview: mergedNativeAccountsOverview() };
          }
        }
        if (body.action === 'remove' && request.email) {
          const nativeHas = Boolean(accounts().loadStore().accounts?.[request.email]);
          const cliHit = (manager.getOverview().accounts || []).find(a => a.email === request.email);
          if (nativeHas) await dispatchAccountsAction(accounts(), request);
          if (cliHit && !cliHit.isActive) await manager.removeAccount(cliHit.accountId);
          return { ok: true, overview: mergedNativeAccountsOverview() };
        }
        const out = publicValue(await dispatchAccountsAction(accounts(), request));
        return out && typeof out === 'object' ? { ...out, overview: mergedNativeAccountsOverview() } : out;
      }
      case 'modules-status': {
        if (await connected()) return desktop(route, {});
        const cfg = loadModulesConfig({ stateDir, homeDir: home });
        // Proxy URLs can contain authentication details; only return the
        // module presence/state until a desktop client can perform an action.
        return { ok: true, data: { modules: {
          chinese: { enabled: !!cfg.modules?.chinese?.enabled, language: cfg.modules?.chinese?.language, brandTitle: cfg.modules?.chinese?.brandTitle },
          proxy: { enabled: !!cfg.modules?.proxy?.enabled }
        } }, disk: {}, runtime: { backendSource: 'cli-management' } };
      }
      case 'host-theme':
        if (body.action === 'set') return desktop(route, { action: 'set', mode: body.mode });
        return require('./local-api').readHostThemeConfig(isolated ? { homeDir: home } : {});
      case 'host-guard-status': return publicValue(require('./host-guard').getHostGuardOverview({ stateDir }));
      case 'rehydrate-status': case 'rehydrate-apply': case 'rehydrate-disable': case 'rehydrate-restore': case 'rehydrate-install-python': {
        const action = route.slice('rehydrate-'.length);
        const lib = require('./meter-rehydrate');
        const handle = {status:lib.getRehydrateStatusAsync, apply:lib.applyRehydrateAsync, disable:lib.disableRehydrateAsync, restore:lib.restoreRehydrateAsync, 'install-python':lib.installPythonRuntimeAsync}[action];
        const result = publicValue(await handle({...lib.sanitizeRehydrateRendererOptions(body, action), ...(isolated ? {homeDir:home,stateDir} : {})}));
        return action === 'status' ? {ok:true,data:result} : result;
      }
      case 'autoguard-status': case 'autoguard-apply': case 'autoguard-disable': case 'autoguard-restore': {
        const action = route.slice('autoguard-'.length);
        const lib = require('./meter-autoguard');
        const handle = {status:lib.getAutoGuardStatusAsync, apply:lib.applyAutoGuardAsync, disable:lib.disableAutoGuardAsync, restore:lib.restoreAutoGuardAsync}[action];
        const result = publicValue(await handle({...lib.sanitizeAutoGuardRendererOptions(body, action), ...(isolated ? {homeDir:home,stateDir} : {})}));
        return action === 'status' ? {ok:true,data:result} : result;
      }
      case 'personal-instructions':
        return publicValue(require('./meter-storage').personalInstructions({ action: body.action, previous: body.previous, text: body.text }, home));
      case 'host-install-path': {
        if (body.action === 'browse') throw new CliAccountError('DESKTOP_PICKER', '请输入服务器上的安装路径。', 409);
        if (body.action === 'set') {
          const customPath = body.customPath ?? body.path;
          if (typeof customPath !== 'string' || !customPath.trim() || !path.isAbsolute(customPath)) bad('请输入完整的客户端安装路径。');
          return publicValue({...saveConfiguredCustomAsarPath(customPath, {stateDir}), resolved:resolveAsarTarget(null, {stateDir})});
        }
        if (body.action === 'clear') return clearConfiguredCustomAsarPath({stateDir});
        const customPath = getConfiguredCustomAsarPath({stateDir});
        const target = resolveAsarTarget(customPath, {stateDir});
        return {ok:true, customPath, resolved:target, effectiveAsarPath:target?.asarPath || null, effectiveSource:target?.source || 'not_found'};
      }
      case 'check-update': return publicValue(await checkUpdateAsync({ force: !!body.force, allowBeta: !!body.allowBeta }));
      case 'apply-update': {
        const version = typeof body.version === 'string' && /^v?\d+\.\d+\.\d+(?:-[a-z\d.-]+)?$/i.test(body.version) ? body.version : undefined;
        return desktop(route, {version, allowBetaUpdates:body.allowBetaUpdates === true});
      }
      case 'host-guard-action': {
        if (!['enable','disable','recover','status','check'].includes(body.action)) bad('未知恢复操作。');
        return desktop(route, {action:body.action});
      }
      case 'enhance-apply': {
        const tier = Number(body.promptTier);
        if (body.promptTier != null && (!Number.isInteger(tier) || tier < 0 || tier > 4)) bad('无效提示词档位。');
        return desktop(route, { promptTier:body.promptTier == null ? undefined : tier, chineseTitle:body.chineseTitle, restartLanguageServer:false });
      }
      case 'context-unlock-apply': {
        if (!['fixed','dynamic','default'].includes(body.mode)) bad('无效上下文模式。');
        if (body.mode === 'fixed' && (!Number.isSafeInteger(body.limitTokens) || body.limitTokens <= 0)) bad('无效上下文窗口。');
        return desktop(route,{mode:body.mode,limitTokens:body.limitTokens});
      }
      case 'cloudcode-context-save':
        return desktop(route,{enabled:body.enabled === true, ...(cleanObject(body.overrides) ? {overrides:publicValue(body.overrides)} : {})});
      case 'launcher-configure': return desktop(route,{ cdpEnabled:body.cdpEnabled !== false });
      case 'restart-host': case 'context-unlock-restore': case 'enhance-restore': case 'restart-language-servers':
      case 'launcher-relaunch': case 'native-migration-restore-asar':
        return desktop(route,{});
      case 'cloudcode-context-status': case 'launcher-status': case 'native-migration-status':
      case 'enhance-status': case 'context-unlock-status': case 'plugin-state':
        if (route === 'plugin-state' && !await connected()) return { ok: true, enabled: true, desktopConnected: false };
        return desktop(route, {});
      case 'toggle-module': {
        if (!['proxy','chinese'].includes(body.name)) bad('未知模块。');
        const opts = body.opts || {};
        const config = { language: opts.language, brandTitle: opts.brandTitle };
        if (body.name === 'proxy') config.proxyUrl = checkedProxy(opts.proxyUrl);
        return desktop(route, { name: body.name, enable: body.enable === true, opts: config });
      }
      case 'test-proxy': return {ok:true, data:publicValue(await require('./modules-config').testProxyHealth(checkedProxy(body.proxyUrl)))};
      default: throw new CliAccountError('HOST_ACTION', '请在 Antigravity 桌面窗口中执行此项操作。', 409);
    }
  }
  function checkedProxy(raw) {
    if (!raw) return '';
    let url;
    try { url = new URL(raw); } catch { bad('代理地址无效。'); }
    if (!['http:','https:','socks5:','socks5h:'].includes(url.protocol) || url.username || url.password) bad('请使用本机配置的代理地址。');
    return url.href;
  }

  async function catalog(force = false) {
    if (!terminalCache || force) {
      const raw = await run(['--help']);
      const groups = raw.split(/Available subcommands:/i)[1] || '';
      const commands = [...groups.matchAll(/^\s+([a-z][\w-]*)\s{2,}([^\r\n]+)/gm)]
        .map(([, name, description]) => ({ name, description: description.trim(), actions: CLI_HELP[name] || [] }));
      if (!commands.length) throw new CliAccountError('CLI_HELP_UNAVAILABLE', '未能读取本机 agy 的命令列表。', 502);
      terminalCache = { ok: true, commands, help: raw, shell: process.platform === 'win32' ? 'powershell' : 'sh' };
    }
    return terminalCache;
  }
  async function help(name, sub) {
    const found = (await catalog()).commands.find(c => c.name === name);
    if (!found || (sub && !found.actions.includes(sub))) bad('未找到这个 agy 命令。');
    const command = ['agy', name, ...(sub ? [sub] : [])].join(' ');
    const args = sub && (['mcp','conversations','remote-control'].includes(name) || (name === 'plugin' && sub === 'validate'))
      ? [name, sub, '--help'] : ['help', name];
    return { ok: true, command, help: await run(args) };
  }
  async function inventory(kind) {
    if (kind === 'changelog') return { ok: true, text: (await run(['changelog'])).trim() };
    if (kind === 'plugin' || kind === 'plugins') {
      const raw = JSON.parse(await run(['plugin','list','--json']));
      const rows = Array.isArray(raw) ? raw : raw.plugins;
      if (!Array.isArray(rows)) throw new CliAccountError('UNKNOWN_FORMAT', '无法识别 agy 的插件清单。', 502);
      return { ok: true, items: rows.map(row => ({ name: row.name || row.id, version: row.version || '', enabled: typeof row.enabled === 'boolean' ? row.enabled : null })).filter(row => typeof row.name === 'string') };
    }
    if (kind === 'mcp') {
      const raw = await run(['mcp','list']);
      const items = [];
      for (const line of raw.split(/\r?\n/)) {
        const table = line.match(/^\s*([\w.@-]+)\s+(stdio|http|sse)\s+(enabled|disabled)\b/i);
        if (table) {
          items.push({ name: table[1], enabled: table[3].toLowerCase() === 'enabled', type: table[2] });
          continue;
        }
        const matched = line.match(/^\s*(?:[-•]\s*)?([\w.@-]+)\s*(?::|\t|\s+\().*?(enabled|disabled)?\s*$/i);
        if (matched && !/^(?:MCP|Configured|Name|Command|URL|Type|Environment|Headers)$/i.test(matched[1]))
          items.push({ name: matched[1], enabled: /\bdisabled\b/i.test(line) ? false : /\benabled\b/i.test(line) ? true : null });
      }
      if (!items.length && raw.trim() && !/no .*servers|not configured/i.test(raw)) throw new CliAccountError('UNKNOWN_FORMAT', '当前版本的 MCP 清单格式未识别，请在终端运行 agy mcp list。', 502);
      return { ok: true, items };
    }
    if (kind === 'agent' || kind === 'agents') return { ok: true, text: (await run([kind])).trim() };
    if (kind === 'remote-control') {
      const output = await run([kind,'status']);
      const status = output.match(/daemon status:\s*([a-z-]+)/i)?.[1];
      return { ok: true, text: status || '状态未知' };
    }
    if (kind === 'conversations') {
      const text = (await run([kind,'list','--limit','0','--sort','age'])).trim();
      const metaMap = loadCliConversationMetadata(agCliDir);
      const conversations = [];
      for (const line of text.split(/\r?\n/)) {
        const m = line.trim().match(/^([\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})\s+([\d.]+\s*[KMGTP]?B)\s+(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})\s+(\S+)\s*(.*)$/i);
        if (m) {
          const id = m[1];
          const rawTitle = (m[5] || '').trim();
          const meta = metaMap.get(id) || null;
          const title = (rawTitle && rawTitle !== '(untitled)')
            ? rawTitle
            : (meta?.title || meta?.preview || '(untitled)');
          conversations.push({
            id,
            size: m[2],
            modified: m[3],
            status: m[4],
            title: title.slice(0, 200),
            cwd: meta?.cwd || null,
            stepCount: meta?.stepCount || null,
            isSubagent: Boolean(meta?.isSubagent),
            parentSessionId: meta?.parentSessionId || null,
            parentTitle: meta?.parentTitle || null
          });
        }
      }
      conversations.sort((a, b) => String(b.modified || '').localeCompare(String(a.modified || '')));
      return { ok: true, text, conversations };
    }
    bad('未知终端资源。');
  }
  async function terminalAction(body) {
    const { kind, action, name } = body;
    if (kind === 'logout' && action === 'logout') return manager.signOut();
    if (kind === 'update' && action === 'update') {
      if (manager.getOverview().runningProcesses.length) throw new CliAccountError('AGY_RUNNING','请退出正在运行的 agy 后更新。',409);
      await run(['update'], 120000);
      terminalCache = null;
      manager.invalidateCaches?.();
      return { ok:true, text: 'agy ' + (await run(['--version'])).trim() };
    }
    if (kind === 'mcp' && action === 'add') {
      if (typeof name !== 'string' || !/^[\w][\w.-]{0,100}$/.test(name)) bad('请输入有效的 MCP 名称。');
      let endpoint;
      try { endpoint = new URL(body.endpoint); } catch { bad('请输入 HTTP 或 HTTPS 服务地址。'); }
      if (!['http:', 'https:'].includes(endpoint.protocol) || endpoint.username || endpoint.password) bad('请输入 HTTP 或 HTTPS 服务地址，身份验证信息由服务器终端配置。');
      await run(['mcp','add','--type','http',name,endpoint.href]);
      return inventory('mcp');
    }
    if (kind === 'plugin' && action === 'install') {
      // Local directories and arbitrary download URLs are entered at the server
      // terminal. The web form accepts an installed marketplace's package name.
      if (typeof name !== 'string' || !/^[\w][\w.-]{0,80}(?:@[\w][\w.-]{0,80})?$/.test(name) || name.includes('..')) bad('请输入插件名或 插件名@市场名。');
      await run(['plugin','install',name],90000);
      return inventory('plugin');
    }
    if (kind === 'plugin' || kind === 'mcp') {
      const actions = kind === 'plugin' ? ['enable','disable','uninstall'] : ['enable','disable','remove'];
      if (!actions.includes(action) || typeof name !== 'string' || !/^[\w@][\w.@-]{0,150}$/.test(name)) bad('操作或名称无效。');
      if (!(await inventory(kind)).items.some(row => row.name === name)) bad('所选条目已不存在。');
      await run([kind, action, name]);
      return inventory(kind);
    }
    if (kind === 'conversations') {
      if (!['clean','compact','undo'].includes(action) || typeof name !== 'string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(name)) bad('请选择具体会话。');
      const args = [kind, action === 'undo' ? 'compact' : action, ...(action === 'undo' ? ['--undo'] : []), body.apply === true ? '--yes' : '--dry-run', name];
      return { ok: true, text: (await run(args, 30000)).trim() };
    }
    if (kind === 'remote-control' && ['start','stop'].includes(action)) {
      await run([kind, action], 20000);
      return inventory(kind);
    }
    bad('未知终端管理操作。');
  }
  const MAX_ACTIVITY_LOGS = 500;
  const activityLogs = [];
  let activitySeq = 0;
  const logListeners = new Set();

  function redactLogText(raw) {
    return String(raw || '')
      .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1[redacted]')
      .replace(/(refresh_?token|access_?token|id_?token|password|secret|api_?key)["']?\s*[:=]\s*["']?[^\s"',}]+/gi, '$1=[redacted]')
      .slice(0, 400);
  }

  function appendLog({ level = 'info', category = 'system', action = '', message = '', detail = '' } = {}) {
    const safeLevel = ['info', 'warn', 'error', 'audit'].includes(level) ? level : 'info';
    const entry = {
      seq: ++activitySeq,
      timestamp: new Date().toISOString(),
      level: safeLevel,
      category: String(category || 'system').slice(0, 40),
      action: String(action || '').slice(0, 64),
      message: redactLogText(message),
      detail: detail ? redactLogText(detail) : ''
    };
    activityLogs.push(entry);
    if (activityLogs.length > MAX_ACTIVITY_LOGS) activityLogs.splice(0, activityLogs.length - MAX_ACTIVITY_LOGS);
    for (const fn of logListeners) {
      try { fn(entry); } catch {}
    }
    return entry;
  }

  function onLog(listener) {
    if (typeof listener !== 'function') return () => {};
    logListeners.add(listener);
    return () => logListeners.delete(listener);
  }

  function getLogs({ afterSeq = 0, level = '', query = '', limit = 200 } = {}) {
    const minSeq = Number.isFinite(Number(afterSeq)) ? Number(afterSeq) : 0;
    const lvl = String(level || '').trim().toLowerCase();
    const q = String(query || '').trim().toLowerCase();
    const lim = Math.max(1, Math.min(500, Number(limit) || 200));
    const filtered = activityLogs.filter(row => {
      if (row.seq <= minSeq) return false;
      if (lvl && lvl !== 'all' && row.level !== lvl) return false;
      if (q && !(row.message + ' ' + row.detail + ' ' + row.category + ' ' + row.action).toLowerCase().includes(q)) return false;
      return true;
    });
    const slice = filtered.slice(-lim);
    return {
      ok: true,
      latestSeq: activitySeq,
      totalBuffered: activityLogs.length,
      items: slice
    };
  }

  function clearLogs() {
    activityLogs.length = 0;
    appendLog({ level: 'audit', category: 'logs', action: 'clear', message: '已清空内存活动日志缓冲区。' });
    return { ok: true, latestSeq: activitySeq };
  }

  // ===== 双模 settings.json 配置引擎（可视化 + 原始 JSON + Diff 预览 + ETag + 回滚） =====
  const cliSettingsPath = manager.cliSettingsPath || path.join(agCliDir, 'settings.json');
  const cliSettingsBackupPath = path.join(path.dirname(cliSettingsPath), '.settings.json.bak');
  const VALID_AGENT_MODES = new Set(['accept-edits', 'auto', 'plan']);
  const VALID_POLICIES = new Set(['always-proceed', 'ask', 'default', 'never']);

  function readRawSettingsDoc() {
    let raw = '{}';
    let exists = false;
    try {
      raw = fs.readFileSync(cliSettingsPath, 'utf8').replace(/^\uFEFF/, '');
      exists = true;
    } catch (err) {
      if (err?.code !== 'ENOENT') throw new CliAccountError('SETTINGS_UNREADABLE', '无法读取 agy settings.json。', 500);
    }
    let parsed = {};
    try {
      parsed = raw.trim() ? JSON.parse(raw) : {};
    } catch {
      throw new CliAccountError('INVALID_CLI_SETTINGS', 'agy settings.json 存在语法错误，请先手动修复。', 500);
    }
    if (!cleanObject(parsed)) throw new CliAccountError('INVALID_CLI_SETTINGS', 'agy settings.json 顶层必须是 JSON 对象。', 500);
    const pretty = JSON.stringify(parsed, null, 2) + '\n';
    const etag = crypto.createHash('sha256').update(pretty, 'utf8').digest('hex').slice(0, 20);
    return { exists, parsed, pretty, etag };
  }

  function extractVisualConfig(parsed) {
    return {
      model: typeof parsed.model === 'string' ? parsed.model : '',
      agentMode: VALID_AGENT_MODES.has(parsed.agentMode) ? parsed.agentMode : '',
      contextWindow: typeof parsed.contextWindow === 'string' || Number.isFinite(parsed.contextWindow) ? String(parsed.contextWindow) : '',
      allowNonWorkspaceAccess: typeof parsed.allowNonWorkspaceAccess === 'boolean' ? parsed.allowNonWorkspaceAccess : null,
      colorScheme: typeof parsed.colorScheme === 'string' ? parsed.colorScheme : '',
      toolPermission: typeof parsed.toolPermission === 'string' ? parsed.toolPermission : '',
      artifactReviewPolicy: typeof parsed.artifactReviewPolicy === 'string' ? parsed.artifactReviewPolicy : '',
      trustedWorkspaces: Array.isArray(parsed.trustedWorkspaces)
        ? parsed.trustedWorkspaces.filter(v => typeof v === 'string' && v.trim()).slice(0, 60)
        : [],
      statusLineConfigured: Boolean(parsed.statusLine),
      permissionAllowCount: Array.isArray(parsed.permissions?.allow) ? parsed.permissions.allow.length : 0
    };
  }

  function buildNextSettingsObject(currentObj, input = {}) {
    const mode = input.mode === 'raw' ? 'raw' : 'visual';
    if (mode === 'raw') {
      if (typeof input.rawText !== 'string' || !input.rawText.trim()) {
        throw new CliAccountError('INVALID_JSON', '配置 JSON 内容不能为空。', 400);
      }
      if (Buffer.byteLength(input.rawText, 'utf8') > 64 * 1024) {
        throw new CliAccountError('INVALID_JSON', '配置内容超出 64KB 限制。', 400);
      }
      let next;
      try { next = JSON.parse(input.rawText); }
      catch (err) { throw new CliAccountError('INVALID_JSON', 'JSON 语法错误：' + (err?.message || '解析失败'), 400); }
      if (!cleanObject(next)) throw new CliAccountError('INVALID_JSON', '顶层配置必须是 JSON 对象。', 400);
      if (next.agentMode !== undefined && next.agentMode !== '' && !VALID_AGENT_MODES.has(next.agentMode)) {
        throw new CliAccountError('INVALID_SETTINGS', 'agentMode 必须是 accept-edits、auto 或 plan。', 400);
      }
      if (next.contextWindow !== undefined && next.contextWindow !== '') {
        const w = parseCliWindowString(next.contextWindow);
        if (!Number.isSafeInteger(w) || w <= 0) throw new CliAccountError('INVALID_WINDOW', 'contextWindow 须为正整数或 K/M 窗口值。', 400);
      }
      if (next.trustedWorkspaces !== undefined) {
        if (!Array.isArray(next.trustedWorkspaces) || next.trustedWorkspaces.some(v => typeof v !== 'string' || !v.trim())) {
          throw new CliAccountError('INVALID_SETTINGS', 'trustedWorkspaces 必须是非空路径字符串数组。', 400);
        }
      }
      return next;
    }

    const v = cleanObject(input.visual) ? input.visual : {};
    const next = { ...currentObj };
    if (Object.hasOwn(v, 'model')) {
      const m = String(v.model || '').trim();
      if (!m) delete next.model;
      else if (m.length <= 160) next.model = m;
      else throw new CliAccountError('INVALID_MODEL', '模型名称长度超出限制。', 400);
    }
    if (Object.hasOwn(v, 'agentMode')) {
      const am = String(v.agentMode || '').trim();
      if (!am) delete next.agentMode;
      else if (VALID_AGENT_MODES.has(am)) next.agentMode = am;
      else throw new CliAccountError('INVALID_AGENT_MODE', '执行模式必须是 accept-edits、auto 或 plan。', 400);
    }
    if (Object.hasOwn(v, 'contextWindow')) {
      const cw = String(v.contextWindow || '').trim();
      if (!cw) delete next.contextWindow;
      else {
        const parsedW = parseCliWindowString(cw);
        if (!Number.isSafeInteger(parsedW) || parsedW <= 0) throw new CliAccountError('INVALID_WINDOW', '上下文窗口须为正整数或 K/M 值（如 256K / 1M）。', 400);
        next.contextWindow = cw;
      }
    }
    if (Object.hasOwn(v, 'allowNonWorkspaceAccess')) {
      if (v.allowNonWorkspaceAccess === null || v.allowNonWorkspaceAccess === '') delete next.allowNonWorkspaceAccess;
      else if (typeof v.allowNonWorkspaceAccess === 'boolean') next.allowNonWorkspaceAccess = v.allowNonWorkspaceAccess;
      else throw new CliAccountError('INVALID_SETTINGS', '工作区外访问选项无效。', 400);
    }
    if (Object.hasOwn(v, 'colorScheme')) {
      const cs = String(v.colorScheme || '').trim();
      if (!cs) delete next.colorScheme;
      else if (/^[\w\s.-]{1,64}$/.test(cs)) next.colorScheme = cs;
      else throw new CliAccountError('INVALID_SETTINGS', '终端配色方案名称无效。', 400);
    }
    if (Object.hasOwn(v, 'toolPermission')) {
      const tp = String(v.toolPermission || '').trim();
      if (!tp) delete next.toolPermission;
      else if (VALID_POLICIES.has(tp)) next.toolPermission = tp;
      else throw new CliAccountError('INVALID_SETTINGS', '工具权限策略无效。', 400);
    }
    if (Object.hasOwn(v, 'artifactReviewPolicy')) {
      const ap = String(v.artifactReviewPolicy || '').trim();
      if (!ap) delete next.artifactReviewPolicy;
      else if (VALID_POLICIES.has(ap)) next.artifactReviewPolicy = ap;
      else throw new CliAccountError('INVALID_SETTINGS', '产物审核策略无效。', 400);
    }
    if (Object.hasOwn(v, 'trustedWorkspaces')) {
      if (!Array.isArray(v.trustedWorkspaces)) throw new CliAccountError('INVALID_SETTINGS', '信任工作区列表格式无效。', 400);
      const cleaned = [];
      const seen = new Set();
      for (const item of v.trustedWorkspaces) {
        const p = String(item || '').trim();
        if (!p || p.length > 300 || p.includes('\0')) continue;
        if (seen.has(p)) continue;
        seen.add(p);
        cleaned.push(p);
        if (cleaned.length >= 60) break;
      }
      next.trustedWorkspaces = cleaned;
    }
    return next;
  }

  function computeLineDiff(beforeText, afterText) {
    const a = String(beforeText || '').split('\n');
    const b = String(afterText || '').split('\n');
    const m = a.length;
    const n = b.length;
    // DP LCS table (settings.json typically < 200 lines)
    const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const lines = [];
    let i = 0; let j = 0;
    let added = 0; let removed = 0;
    while (i < m && j < n) {
      if (a[i] === b[j]) {
        lines.push({ type: 'ctx', oldLine: i + 1, newLine: j + 1, text: a[i] });
        i++; j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        lines.push({ type: 'del', oldLine: i + 1, newLine: null, text: a[i] });
        removed++; i++;
      } else {
        lines.push({ type: 'add', oldLine: null, newLine: j + 1, text: b[j] });
        added++; j++;
      }
    }
    while (i < m) { lines.push({ type: 'del', oldLine: i + 1, newLine: null, text: a[i] }); removed++; i++; }
    while (j < n) { lines.push({ type: 'add', oldLine: null, newLine: j + 1, text: b[j] }); added++; j++; }
    return { lines, added, removed };
  }

  function getConfigDocument() {
    const doc = readRawSettingsDoc();
    return {
      ok: true,
      settingsPath: cliSettingsPath,
      exists: doc.exists,
      etag: doc.etag,
      hasBackup: fs.existsSync(cliSettingsBackupPath),
      visual: extractVisualConfig(doc.parsed),
      rawText: doc.pretty
    };
  }

  function previewConfigDiff(input = {}) {
    const doc = readRawSettingsDoc();
    const nextObj = buildNextSettingsObject(doc.parsed, input);
    const nextText = JSON.stringify(nextObj, null, 2) + '\n';
    const diff = computeLineDiff(doc.pretty, nextText);
    const allKeys = new Set([...Object.keys(doc.parsed), ...Object.keys(nextObj)]);
    const changedKeys = [...allKeys].filter(k => JSON.stringify(doc.parsed[k]) !== JSON.stringify(nextObj[k]));
    return {
      ok: true,
      etag: doc.etag,
      etagConflict: Boolean(input.etag && input.etag !== doc.etag),
      hasChanges: changedKeys.length > 0,
      changedKeys,
      added: diff.added,
      removed: diff.removed,
      diffLines: diff.lines,
      nextRawText: nextText,
      nextVisual: extractVisualConfig(nextObj)
    };
  }

  function applyConfigDocument(input = {}) {
    const doc = readRawSettingsDoc();
    if (input.etag && input.etag !== doc.etag && input.force !== true) {
      throw new CliAccountError('CONFIG_CONFLICT', 'settings.json 已被外部修改，请先刷新配置并核对差异后再保存。', 409);
    }
    const nextObj = buildNextSettingsObject(doc.parsed, input);
    const nextText = JSON.stringify(nextObj, null, 2) + '\n';
    if (doc.exists && nextText !== doc.pretty) {
      atomicWritePrivateJson(cliSettingsBackupPath, doc.parsed);
    }
    atomicWritePrivateJson(cliSettingsPath, nextObj);
    const updated = getConfigDocument();
    appendLog({
      level: 'audit',
      category: 'config',
      action: input.mode === 'raw' ? 'apply_raw' : 'apply_visual',
      message: '已更新 agy settings.json 配置。',
      detail: `etag=${updated.etag}`
    });
    return updated;
  }

  function rollbackConfigDocument() {
    if (!fs.existsSync(cliSettingsBackupPath)) {
      throw new CliAccountError('NO_BACKUP', '未找到可回滚的 settings.json 备份文件。', 404);
    }
    const prev = JSON.parse(fs.readFileSync(cliSettingsBackupPath, 'utf8'));
    if (!cleanObject(prev)) throw new CliAccountError('INVALID_BACKUP', '备份文件内容无效。', 500);
    atomicWritePrivateJson(cliSettingsPath, prev);
    const restored = getConfigDocument();
    appendLog({ level: 'audit', category: 'config', action: 'rollback', message: '已从备份恢复 agy settings.json。' });
    return restored;
  }

  async function getDiagnostics() {
    const [runtime, sys] = await Promise.all([manager.getRuntime(), manager.getSystemInfo()]);
    const ov = manager.getOverview();
    const fleet = typeof manager.getQuotaFleet === 'function' ? manager.getQuotaFleet() : null;
    const tokenExists = Boolean(manager.tokenPath && fs.existsSync(manager.tokenPath));
    const metaJsonExists = fs.existsSync(path.join(agCliDir, 'cache', 'conversation_metadata.json'));
    const metaDbExists = fs.existsSync(path.join(agCliDir, 'conversation_summaries.db'));
    const checks = [
      { id: 'cli', label: 'agy 可执行文件', ok: Boolean(runtime.executableResolved), detail: runtime.version ? `${runtime.version} (${runtime.executable})` : '未检测到 agy' },
      { id: 'adapter', label: '终端状态栏适配器', ok: Boolean(runtime.adapter?.isAdapted), detail: runtime.adapter?.statusLineConfigured ? 'statusLine 已接入' : '未接入 statusLine' },
      { id: 'storage', label: '凭据存储模式', ok: tokenExists, detail: tokenExists ? '文件存储优先（免 Keyring 抢占）' : '未检测到本地 OAuth 凭据文件' },
      { id: 'guard', label: '切号进程守卫', ok: (ov.runningProcesses || []).length === 0, warnOnly: true, detail: (ov.runningProcesses || []).length ? `${ov.runningProcesses.length} 个 agy 进程运行中` : '空闲，允许切换账号' },
      { id: 'fleet', label: '账号金库健康度', ok: Boolean(fleet?.summary?.healthy > 0), detail: fleet ? `健康 ${fleet.summary.healthy} / 告警 ${fleet.summary.warning} / 耗尽 ${fleet.summary.exhausted} / 停用 ${fleet.summary.disabled}` : `已保存 ${ov.accountCount} 个账号` },
      { id: 'metadata', label: '会话摘要索引', ok: metaJsonExists || metaDbExists, detail: [metaDbExists ? 'SQLite 摘要库可用' : null, metaJsonExists ? 'JSON 元数据可用' : null].filter(Boolean).join(' · ') || '未检测到本地摘要库' }
    ];
    return {
      ok: true,
      checkedAt: new Date().toISOString(),
      overallStatus: checks.every(c => c.ok || c.warnOnly) ? 'healthy' : 'degraded',
      desktopConnected: await connected(),
      checks,
      runtime,
      system: sys
    };
  }

  return {
    native, catalog, help, inventory, terminalAction,
    appendLog, onLog, getLogs, clearLogs,
    getConfigDocument, previewConfigDiff, applyConfigDocument, rollbackConfigDocument,
    getDiagnostics
  };
}
module.exports = { createManagementService };
