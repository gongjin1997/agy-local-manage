'use strict';

/**
 * agy CLI 管理台的终端管理、settings.json 配置、活动日志与诊断服务。
 * 只接受具名操作：文件系统路径、任意子命令参数与桌面端连接凭据都由服务端决定。
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { getStateDir } = require('./asar-engine');
const { CliAccountError, atomicWritePrivateJson } = require('./meter-cli-accounts');
const { loadCliConversationMetadata, parseCliWindowString } = require('./meter-cli-monitor');
const { createAccountsManager, normalizeEmail } = require('./meter-accounts');

const cleanObject = v => v && typeof v === 'object' && !Array.isArray(v);
const bad = message => { throw new CliAccountError('INVALID_OPERATION', message); };

const ACTIVITY_LOG_FILE = 'cli-console-activity.jsonl';
const MAX_ACTIVITY_LOGS = 500;
const ACTIVITY_LOG_ROTATE_BYTES = 512 * 1024;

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
  let desktopLibrary;
  const desktopAccounts = () => desktopLibrary ||= createAccountsManager({ stateDir, homeDir: home, agDir, disableOsKeyring: !!isolated });
  const run = (args, timeout) => manager.runAgy(args, timeout);
  let terminalCache;

  // ===== 桌面端账号库互导：只搬运登录凭据，不连接也不控制桌面客户端 =====
  async function readOverviewForDesktop() {
    return typeof manager.getOverviewAsync === 'function' ? manager.getOverviewAsync() : manager.getOverview();
  }

  async function listDesktopAccounts() {
    const overview = await readOverviewForDesktop();
    const cliEmails = new Set((overview?.accounts || []).filter(acc => acc.hasCredential).map(acc => acc.email));
    let records = {};
    try {
      records = desktopAccounts().loadStore().accounts || {};
    } catch {
      throw new CliAccountError('DESKTOP_LIBRARY_UNAVAILABLE', '桌面端账号库暂时无法读取。', 500);
    }
    const accounts = Object.values(records)
      .map(record => {
        const email = normalizeEmail(record?.email || '');
        if (!email) return null;
        return {
          email,
          name: String(record.name || email.split('@')[0]).slice(0, 140),
          hasCredential: Boolean(record.credential?.refreshToken),
          inCli: cliEmails.has(email)
        };
      })
      .filter(Boolean)
      .sort((a, b) => Number(a.inCli) - Number(b.inCli) || a.email.localeCompare(b.email));
    return { ok: true, accounts };
  }

  function importDesktopAccounts(emails) {
    return manager.importTools(emails, desktopAccounts());
  }

  function exportToDesktop(accountId) {
    return manager.copyToLibrary(String(accountId || ''), desktopAccounts());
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
      const output = String(await run(['plugin','list','--json']) || '').trim();
      if (!output) return { ok: true, items: [] };
      let raw;
      try { raw = JSON.parse(output); }
      catch { throw new CliAccountError('UNKNOWN_FORMAT', '无法识别 agy 的插件清单，请在终端运行 agy plugin list。', 502); }
      const rows = Array.isArray(raw) ? raw : raw?.plugins;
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
      const processes = typeof manager.listProcesses === 'function'
        ? await manager.listProcesses({ fresh: true })
        : manager.getOverview().runningProcesses;
      if (processes.length) throw new CliAccountError('AGY_RUNNING','请退出正在运行的 agy 后更新。',409);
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
  // ===== 活动日志：内存保留最近 500 条，并写入状态目录，管理台重启后仍可查看 =====
  const activityLogPath = options.activityLog === false ? null : path.join(stateDir, ACTIVITY_LOG_FILE);
  const activityLogs = loadActivityLog();
  let activitySeq = activityLogs.length ? activityLogs[activityLogs.length - 1].seq : 0;
  let appendsSinceCheck = 0;
  const logListeners = new Set();

  function loadActivityLog() {
    if (!activityLogPath) return [];
    let raw = '';
    try { raw = fs.readFileSync(activityLogPath, 'utf8'); } catch { return []; }
    const rows = [];
    for (const line of raw.split('\n').slice(-MAX_ACTIVITY_LOGS - 1)) {
      if (!line.trim()) continue;
      try {
        const row = JSON.parse(line);
        if (row && typeof row.message === 'string' && typeof row.timestamp === 'string') rows.push(row);
      } catch {}
    }
    return rows.slice(-MAX_ACTIVITY_LOGS).map((row, index) => ({
      seq: index + 1,
      timestamp: row.timestamp,
      level: ['info', 'warn', 'error', 'audit'].includes(row.level) ? row.level : 'info',
      category: String(row.category || 'system').slice(0, 40),
      action: String(row.action || '').slice(0, 64),
      message: redactLogText(row.message),
      detail: row.detail ? redactLogText(row.detail) : ''
    }));
  }

  function rewriteActivityLog() {
    if (!activityLogPath) return;
    const temporary = `${activityLogPath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    try {
      fs.writeFileSync(temporary, activityLogs.map(row => JSON.stringify(row)).join('\n') + (activityLogs.length ? '\n' : ''), { mode: 0o600 });
      fs.renameSync(temporary, activityLogPath);
    } catch {
      try { fs.unlinkSync(temporary); } catch {}
    }
  }

  function persistLogEntry(entry) {
    if (!activityLogPath) return;
    try {
      fs.mkdirSync(path.dirname(activityLogPath), { recursive: true });
      fs.appendFileSync(activityLogPath, JSON.stringify(entry) + '\n', { mode: 0o600 });
      if (++appendsSinceCheck >= 50) {
        appendsSinceCheck = 0;
        if (fs.statSync(activityLogPath).size > ACTIVITY_LOG_ROTATE_BYTES) rewriteActivityLog();
      }
    } catch {}
  }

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
    persistLogEntry(entry);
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
    return {
      ok: true,
      latestSeq: activitySeq,
      totalBuffered: activityLogs.length,
      items: filtered.slice(-lim)
    };
  }

  function clearLogs() {
    activityLogs.length = 0;
    rewriteActivityLog();
    appendLog({ level: 'audit', category: 'logs', action: 'clear', message: '已清空活动日志。' });
    return { ok: true, latestSeq: activitySeq };
  }

  // ===== settings.json 配置：可视化与原始 JSON 两种编辑方式，保存前预览差异，带版本校验与回滚 =====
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
    const [runtime, sys, ov] = await Promise.all([manager.getRuntime(), manager.getSystemInfo(), readOverviewForDesktop()]);
    const fleet = typeof manager.getQuotaFleet === 'function' ? manager.getQuotaFleet(ov) : null;
    const tokenExists = Boolean(manager.tokenPath && fs.existsSync(manager.tokenPath));
    const metaJsonExists = fs.existsSync(path.join(agCliDir, 'cache', 'conversation_metadata.json'));
    const metaDbExists = fs.existsSync(path.join(agCliDir, 'conversation_summaries.db'));
    const processes = ov?.runningProcesses || [];
    const checks = [
      { id: 'cli', label: 'agy 可执行文件', ok: Boolean(runtime.executableResolved), detail: [runtime.version, runtime.executable].filter(Boolean).join(' · ') || '未检测到 agy' },
      { id: 'adapter', label: '终端状态栏适配', ok: Boolean(runtime.adapter?.isAdapted), warnOnly: true, detail: runtime.adapter?.statusLineConfigured ? 'statusLine 已接入' : '未接入 statusLine（可选）' },
      { id: 'storage', label: '登录凭据文件', ok: tokenExists, detail: tokenExists ? '使用文件存储凭据' : '未检测到本地 OAuth 凭据文件' },
      { id: 'guard', label: '切换账号条件', ok: processes.length === 0, warnOnly: true, detail: processes.length ? `${processes.length} 个 agy 进程运行中，切换需等待退出` : '没有运行中的 agy，可以切换' },
      { id: 'fleet', label: '账号池额度', ok: Boolean(fleet?.summary?.healthy > 0), detail: fleet?.summary ? `充足 ${fleet.summary.healthy} / 偏低 ${fleet.summary.warning} / 用尽 ${fleet.summary.exhausted} / 停用 ${fleet.summary.disabled}` : `已保存 ${ov?.accountCount ?? 0} 个账号` },
      { id: 'metadata', label: '会话摘要索引', ok: metaJsonExists || metaDbExists, warnOnly: true, detail: [metaDbExists ? 'SQLite 摘要库可用' : null, metaJsonExists ? 'JSON 元数据可用' : null].filter(Boolean).join(' · ') || '未检测到本地摘要库' }
    ];
    return {
      ok: true,
      checkedAt: new Date().toISOString(),
      overallStatus: checks.every(c => c.ok || c.warnOnly) ? 'healthy' : 'degraded',
      checks,
      runtime,
      system: sys
    };
  }

  return {
    listDesktopAccounts, importDesktopAccounts, exportToDesktop,
    catalog, help, inventory, terminalAction,
    appendLog, onLog, getLogs, clearLogs,
    getConfigDocument, previewConfigDiff, applyConfigDocument, rollbackConfigDocument,
    getDiagnostics
  };
}

module.exports = { createManagementService, ACTIVITY_LOG_FILE };
