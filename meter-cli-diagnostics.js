'use strict';

/**
 * 诊断：逐项检查 Node.js、agy、登录、设置文件、会话记录、数据目录、额度、代理、进程和管理台自身，
 * 并生成一份可以直接复制的文字报告。报告不含令牌、密钥和代理密码，邮箱只保留首字母，
 * 用户目录写成 ~。
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { resolveAgyCliDir, transcriptPathFor } = require('./meter-cli-agy');
const { decodeGenMetadata, fileSignature, loadSqlite, readVarint, sqliteStatus, sqliteUri, toBuffer } = require('./meter-cli-convdb');
const { redactProxyUrl } = require('./meter-cli-network');
const { parseTranscriptLine } = require('./meter-cli-usage');

const MIN_NODE = [22, 4];
const QUOTA_STALE_MS = 60 * 60000;
const STATUS_ORDER = { error: 0, warn: 1, info: 2, ok: 3 };
const STATUS_TEXT = { ok: '正常', info: '提示', warn: '注意', error: '异常' };
const ENV_PROXY_KEYS = ['HTTPS_PROXY', 'https_proxy', 'ALL_PROXY', 'all_proxy', 'HTTP_PROXY', 'http_proxy'];
const SESSION_ID_RE = /^[A-Za-z0-9][A-Za-z0-9-]{0,127}$/;
const SESSIONDB_MATCH_WARN_PCT = 80;
const MAX_CENSUS_DEPTH = 3;
const READ_CHUNK_BYTES = 1 << 20;
const UTF8_STRICT = new TextDecoder('utf-8', { fatal: true });
const COVERAGE_FIELDS = [
  ['label', '模型显示名'],
  ['rawModel', '模型 ID'],
  ['modelEnum', 'model_enum'],
  ['ttft', '首字'],
  ['stream', '生成时间'],
  ['usage', 'Token 用量'],
  ['ctxMax', '上下文窗口']
];

function nodeVersionOk(version) {
  const [major, minor] = String(version || '').split('.').map(n => Number(n) || 0);
  return major > MIN_NODE[0] || (major === MIN_NODE[0] && minor >= MIN_NODE[1]);
}

function ago(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '';
  const minutes = Math.floor(ms / 60000);
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} 小时前`;
  return `${Math.floor(hours / 24)} 天前`;
}

function duration(ms) {
  const minutes = Math.max(0, Math.floor(ms / 60000));
  if (minutes < 60) return `${minutes} 分钟`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} 小时 ${minutes % 60} 分钟`;
  return `${Math.floor(hours / 24)} 天`;
}

/** Writes and removes a small file to see whether the directory accepts writes. */
function dirWritable(dir) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const probe = path.join(dir, `.write-check-${process.pid}-${Date.now()}`);
    fs.writeFileSync(probe, 'ok', { mode: 0o600 });
    fs.rmSync(probe, { force: true });
    return true;
  } catch {
    return false;
  }
}

function maskEmail(text) {
  return String(text).replace(/([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, '$1***@$2');
}

/**
 * Runs every check. Each dependency is optional, so a missing piece shows as a failed check
 * instead of failing the whole report.
 */
async function collectDiagnostics({
  manager,
  usage = null,
  processes = null,
  network = null,
  stateDir = null,
  server = null,
  env = process.env,
  homeDir = os.homedir(),
  now = () => Date.now(),
  refresh = false
} = {}) {
  const tilde = value => {
    const text = String(value ?? '');
    return homeDir && text.startsWith(homeDir) ? `~${text.slice(homeDir.length)}` : text;
  };
  const checks = [];
  const add = (id, label, status, value, hint = '') => checks.push({ id, label, status, value: String(value ?? ''), hint });

  // Node.js
  const nodeVersion = process.versions.node;
  if (nodeVersionOk(nodeVersion)) add('node', 'Node.js', 'ok', `v${nodeVersion}`);
  else add('node', 'Node.js', 'warn', `v${nodeVersion}`, `建议升级到 Node.js ${MIN_NODE.join('.')} 或更新的版本。`);

  // agy
  let runtime = null;
  try { runtime = await manager.getRuntime({ refresh }); } catch {}
  if (!runtime?.executable) {
    add('agy', 'agy 命令', 'error', '没有找到 agy', '确认 agy 已安装；装在别处时，可以设置环境变量 AG_CLI_PATH 指向 agy。');
  } else if (!runtime.version) {
    add('agy', 'agy 命令', 'warn', `读取版本失败 · ${tilde(runtime.executable)}`, '在终端运行 agy --version 看看报错。');
  } else {
    add('agy', 'agy 命令', 'ok', `${runtime.version} · ${tilde(runtime.executable)}`);
  }

  // 登录和账号
  let overview = null;
  try { overview = manager.getOverview(); } catch (err) {
    add('login', '当前登录', 'error', err?.message || '读取账号失败', '检查管理台数据目录是否可读。');
  }
  const active = overview?.accounts?.find(account => account.isActive) || null;
  if (overview) {
    if (active) add('login', '当前登录', 'ok', active.email);
    else add('login', '当前登录', 'warn', '没有登录', '在终端运行 agy login，或在账号页添加账号。');
    const saved = overview.accounts.filter(account => account.saved);
    const broken = saved.filter(account => account.quotaError?.code === 'AGY_LOGIN_REQUIRED');
    if (broken.length) {
      add('accounts', '已保存账号', 'warn', `${saved.length} 个，其中 ${broken.length} 个需要重新登录`, `需要重新登录：${broken.map(account => account.email).join('、')}`);
    } else {
      add('accounts', '已保存账号', saved.length ? 'ok' : 'info', saved.length ? `${saved.length} 个` : '还没有保存账号', saved.length ? '' : '在账号页保存当前登录，之后才能一键切换。');
    }
  }

  // agy 设置文件
  try {
    const settings = manager.getAgySettings();
    const exists = fs.existsSync(settings.settingsPath || manager.cliSettingsPath || '');
    const parts = [`模型 ${settings.model || '默认'}`, `模式 ${settings.agentMode || '默认'}`, `上下文 ${settings.contextWindow || '默认'}`];
    add('settings', 'agy 设置', exists ? 'ok' : 'info', exists ? parts.join(' · ') : '还没有设置文件，agy 使用默认设置');
  } catch (err) {
    add('settings', 'agy 设置', 'error', err?.message || 'settings.json 无法读取', '检查 settings.json 是不是合法的 JSON。');
  }

  // 会话记录
  const brainDir = manager.agCliDir ? path.join(manager.agCliDir, 'brain') : null;
  const brainExists = Boolean(brainDir && fs.existsSync(brainDir));
  if (!brainExists) {
    add('transcripts', '会话记录', 'warn', `没有找到 ${tilde(brainDir || 'brain')}`, '用 agy 对话一次后再看；数据目录不在默认位置时，启动管理台时加 --cli-dir。');
  } else {
    let stats = null;
    try {
      await usage?.scan?.();
      stats = usage?.stats?.() || null;
    } catch {}
    add('transcripts', '会话记录', 'ok', stats ? `${stats.sessions} 个会话 · ${stats.requests} 次请求 · ${tilde(brainDir)}` : tilde(brainDir));
    // agy's session databases hold the model, first-token wait and generation time the transcripts leave out.
    const db = stats?.sessionDb;
    if (db) {
      if (!db.available) {
        add('sessiondb', '会话库（首字与速度）', 'warn', db.problem || 'Node.js 不能读取 SQLite',
          '升级到 Node.js 22.13 或更高版本后重启管理台；在这之前，模型名、首字时间、生成速度和部分费用会缺失。');
      } else if (db.failures && !db.sessions) {
        add('sessiondb', '会话库（首字与速度）', 'warn', `读取失败：${db.lastProblem || '未知原因'}`, `检查 ${tilde(db.dir)} 是否可读。`);
      } else if (!db.sessions && !db.reads) {
        add('sessiondb', '会话库（首字与速度）', 'info', `没有找到 ${tilde(db.dir)} 下的会话库`,
          'agy 的这个版本可能不写会话库；首字时间和生成速度只能取 transcript 里有的部分。');
      } else {
        const totalReqs = Number(stats.requests) || 0;
        const stepped = Number(db.steppedRequests) || 0;
        const matched = Number(db.matchedRequests) || 0;
        const matchPct = stepped > 0 ? Math.round((matched / stepped) * 100) : null;
        const ttftCount = stats.ttftRequests !== undefined ? Number(stats.ttftRequests) || 0 : Number(stats.timedRequests) || 0;
        const speedCount = stats.speedRequests !== undefined ? Number(stats.speedRequests) || 0 : Number(stats.timedRequests) || 0;
        const ttftPct = totalReqs > 0 ? Math.round((ttftCount / totalReqs) * 100) : 0;
        const speedPct = totalReqs > 0 ? Math.round((speedCount / totalReqs) * 100) : 0;
        const parts = [`${db.sessions} 个会话`];
        if (matchPct !== null) parts.push(`匹配 ${matchPct}%`);
        parts.push(`首字 ${ttftPct}%`, `速度 ${speedPct}%`);
        const lowMatch = matchPct !== null && matchPct < SESSIONDB_MATCH_WARN_PCT;
        add(
          'sessiondb',
          '会话库（首字与速度）',
          lowMatch ? 'warn' : 'ok',
          parts.join(' · '),
          lowMatch ? '会话库匹配率低于 80%，建议运行 node cli.js console sessiondb 检查原因并把结果发出来。' : ''
        );
      }
    }
  }

  // 管理台数据目录
  if (stateDir) {
    if (dirWritable(stateDir)) add('state', '管理台数据目录', 'ok', tilde(stateDir));
    else add('state', '管理台数据目录', 'error', `无法写入 ${tilde(stateDir)}`, '检查目录权限，或启动时用 --state-dir 换一个目录。');
  }

  // 额度
  if (active) {
    const updated = Number(active.quotaUpdatedAtMs) || 0;
    if (active.quotaError) {
      add('quota', '当前账号额度', active.quotaError.code === 'AGY_LOGIN_REQUIRED' ? 'error' : 'warn', active.quotaError.message || active.quotaError.code || '读取失败',
        active.quotaError.code === 'AGY_LOGIN_REQUIRED' ? '这个账号需要重新登录。' : '检查网络或代理设置，再到账号页刷新。');
    } else if (!updated) {
      add('quota', '当前账号额度', 'info', '还没有读取过', '在账号页点刷新，或在设置里开启定时刷新。');
    } else if (now() - updated > QUOTA_STALE_MS) {
      add('quota', '当前账号额度', 'warn', `${ago(now() - updated)}读取`, '在设置里开启定时刷新，额度会按间隔自动更新。');
    } else {
      add('quota', '当前账号额度', 'ok', `${ago(now() - updated)}读取`);
    }
  }

  // 网络
  const proxy = network?.get?.() || null;
  if (proxy?.enabled) {
    add('network', '网络代理', 'ok', `管理台代理 ${proxy.display || redactProxyUrl(proxy.url)}`);
  } else {
    const key = ENV_PROXY_KEYS.find(name => env[name]);
    if (key) add('network', '网络代理', 'info', `沿用环境变量 ${key}=${redactProxyUrl(env[key])}`);
    else add('network', '网络代理', 'info', '直连', '连不上 Google 服务时，在设置的网络与代理里填写代理地址。');
  }

  // 进程
  if (processes?.snapshot) {
    try {
      const snap = await processes.snapshot({ fresh: true });
      const list = snap.processes || [];
      const stuck = list.filter(p => p.state === 'stalled' || p.state === 'quota' || p.state === 'error');
      add('processes', 'agy 进程', stuck.length ? 'warn' : 'ok',
        list.length ? `${list.length} 个运行中${stuck.length ? `，${stuck.length} 个需要处理` : ''}` : '没有运行中的 agy',
        stuck.length ? '到进程页查看，可以停止后切号续跑。' : '');
    } catch (err) {
      add('processes', 'agy 进程', 'warn', err?.message || '读取进程列表失败');
    }
  }

  // 管理台
  if (server) {
    const started = Date.parse(server.startedAt || '');
    const parts = [`v${server.version}`, `${server.host}:${server.port}`, `PID ${server.pid}`];
    if (Number.isFinite(started)) parts.push(`已运行 ${duration(now() - started)}`);
    add('server', '管理台', 'ok', parts.join(' · '));
  }

  const counts = { ok: 0, info: 0, warn: 0, error: 0 };
  for (const item of checks) counts[item.status] += 1;
  return {
    ok: true,
    generatedAt: now(),
    system: { platform: process.platform, arch: process.arch, release: os.release(), node: nodeVersion },
    counts,
    checks
  };
}

/** Plain text for pasting into a chat or an issue. */
function formatDiagnosticsReport(result) {
  const lines = [
    'agy 控制台诊断报告',
    `时间：${new Date(result.generatedAt).toISOString()}`,
    `系统：${result.system.platform} ${result.system.arch} ${result.system.release} · Node.js v${result.system.node}`,
    `结果：${result.counts.error} 项异常，${result.counts.warn} 项需要注意`,
    ''
  ];
  const sorted = [...result.checks].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);
  for (const item of sorted) {
    lines.push(`[${STATUS_TEXT[item.status]}] ${item.label}：${item.value}`);
    if (item.hint) lines.push(`        ${item.hint}`);
  }
  return maskEmail(lines.join('\n')) + '\n';
}

// ----- 会话库体检（10.1） -----

function isPlainText(buf, start, end) {
  if (end <= start) return false;
  for (let i = start; i < end; i++) {
    const b = buf[i];
    if (b < 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0d) return false;
    if (b === 0x7f) return false;
  }
  try {
    UTF8_STRICT.decode(buf.subarray(start, end));
    return true;
  } catch {
    return false;
  }
}

function isStrictMessage(buf, start, end) {
  if (end <= start) return false;
  let pos = start;
  let count = 0;
  let lastWire = -1;
  while (pos < end) {
    const tag = readVarint(buf, pos, end);
    if (!tag) return false;
    pos = tag[1];
    const field = Math.floor(tag[0] / 8);
    const wire = tag[0] % 8;
    if (field <= 0 || field > 200) return false;
    if (wire === 0) {
      const v = readVarint(buf, pos, end);
      if (!v) return false;
      pos = v[1];
    } else if (wire === 1) {
      if (pos + 8 > end) return false;
      pos += 8;
    } else if (wire === 2) {
      const len = readVarint(buf, pos, end);
      if (!len || len[1] + len[0] > end) return false;
      pos = len[1] + len[0];
    } else if (wire === 5) {
      if (pos + 4 > end) return false;
      pos += 4;
    } else {
      return false;
    }
    lastWire = wire;
    count += 1;
  }
  if (count === 1 && (lastWire === 1 || lastWire === 5)) return false;
  return count > 0 && pos === end;
}

function recordCensusField(acc, fieldPath, type, length = null) {
  const key = `${fieldPath}|${type}`;
  let row = acc.get(key);
  if (!row) {
    row = length === null
      ? { path: fieldPath, type, count: 0 }
      : { path: fieldPath, type, count: 0, minLen: length, maxLen: length };
    acc.set(key, row);
  }
  row.count += 1;
  if (length !== null) {
    if (length < row.minLen) row.minLen = length;
    if (length > row.maxLen) row.maxLen = length;
  }
}

/** Walks a raw protobuf buffer and records only field paths, wire/logical types, counts and lengths. */
function censusProtobuf(buf, start, end, acc, prefix = '', depth = 0) {
  let pos = start;
  while (pos < end) {
    const tag = readVarint(buf, pos, end);
    if (!tag) return;
    pos = tag[1];
    const field = Math.floor(tag[0] / 8);
    const wire = tag[0] % 8;
    if (field <= 0) return;
    const fieldPath = prefix ? `${prefix}.${field}` : String(field);
    if (wire === 0) {
      const v = readVarint(buf, pos, end);
      if (!v) return;
      pos = v[1];
      recordCensusField(acc, fieldPath, 'varint');
    } else if (wire === 1) {
      if (pos + 8 > end) return;
      pos += 8;
      recordCensusField(acc, fieldPath, 'fixed64');
    } else if (wire === 5) {
      if (pos + 4 > end) return;
      pos += 4;
      recordCensusField(acc, fieldPath, 'fixed32');
    } else if (wire === 2) {
      const len = readVarint(buf, pos, end);
      if (!len || len[1] + len[0] > end) return;
      const s = len[1];
      const e = s + len[0];
      pos = e;
      if (len[0] === 0) {
        recordCensusField(acc, fieldPath, 'bytes', 0);
      } else if (isPlainText(buf, s, e)) {
        recordCensusField(acc, fieldPath, 'string', len[0]);
      } else if (depth < MAX_CENSUS_DEPTH && isStrictMessage(buf, s, e)) {
        recordCensusField(acc, fieldPath, 'message', len[0]);
        censusProtobuf(buf, s, e, acc, fieldPath, depth + 1);
      } else {
        recordCensusField(acc, fieldPath, 'bytes', len[0]);
      }
    } else {
      return;
    }
  }
}

function compareFieldPaths(a, b) {
  const pa = a.path.split('.').map(Number);
  const pb = b.path.split('.').map(Number);
  const n = Math.min(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  if (pa.length !== pb.length) return pa.length - pb.length;
  return a.type.localeCompare(b.type);
}

function emptyCoverage() {
  return { label: 0, rawModel: 0, modelEnum: 0, ttft: 0, stream: 0, usage: 0, ctxMax: 0 };
}

function updateRange(range, value) {
  if (!Number.isInteger(value)) return range;
  if (!range) return [value, value];
  if (value < range[0]) range[0] = value;
  if (value > range[1]) range[1] = value;
  return range;
}

function mergeRange(target, part) {
  if (!part) return target;
  if (!target) return [part[0], part[1]];
  if (part[0] < target[0]) target[0] = part[0];
  if (part[1] > target[1]) target[1] = part[1];
  return target;
}

/** Reads deduplicated model request steps from one session transcript without keeping message text. */
function readTranscriptSteps(agCliDir, sessionId) {
  const file = transcriptPathFor(agCliDir, sessionId);
  let fd;
  try {
    const st = fs.statSync(file);
    if (!st.isFile()) return { hasTranscript: false, transcriptRequests: 0, steps: [] };
    fd = fs.openSync(file, 'r');
  } catch {
    return { hasTranscript: false, transcriptRequests: 0, steps: [] };
  }
  const calls = new Map();
  let lineNo = 0;
  const take = (rawLine) => {
    lineNo += 1;
    const line = rawLine.replace(/\r$/, '');
    if (!line || !line.includes('"created_at"') || !line.includes('okens')) return;
    const rec = parseTranscriptLine(line, lineNo);
    if (!rec || rec.user) return;
    calls.set(rec.key, rec.step);
  };
  try {
    const buf = Buffer.allocUnsafe(READ_CHUNK_BYTES);
    let carry = '';
    for (;;) {
      const bytesRead = fs.readSync(fd, buf, 0, buf.length, null);
      if (bytesRead <= 0) break;
      const chunk = buf.subarray(0, bytesRead);
      let start = 0;
      let nl = chunk.indexOf(0x0a, start);
      while (nl !== -1) {
        take(carry + chunk.subarray(start, nl).toString('utf8'));
        carry = '';
        start = nl + 1;
        nl = chunk.indexOf(0x0a, start);
      }
      if (start < bytesRead) carry += chunk.subarray(start).toString('utf8');
    }
    if (carry.trim().endsWith('}')) take(carry.trim());
  } catch {
    return { hasTranscript: true, transcriptRequests: calls.size, steps: [...calls.values()].filter(s => s !== null) };
  } finally {
    try { fs.closeSync(fd); } catch {}
  }
  const steps = [];
  for (const step of calls.values()) {
    if (step !== null) steps.push(step);
  }
  return { hasTranscript: true, transcriptRequests: calls.size, steps };
}

function resolveSqliteProvider(injected) {
  if (injected === null) {
    return { available: false, problem: `Node.js ${process.versions.node} 没有 node:sqlite（需要 22.13 或更高版本）`, mod: null };
  }
  if (injected && typeof injected === 'object') {
    if (injected.available === false) {
      return { available: false, problem: String(injected.problem || 'node:sqlite 不可用'), mod: null };
    }
    if (typeof injected.DatabaseSync === 'function') {
      return { available: true, problem: '', mod: injected };
    }
  }
  const status = sqliteStatus();
  return { available: status.available, problem: status.problem, mod: status.available ? loadSqlite() : null };
}

/**
 * Inspects the most recent N agy session databases in read-only mode.
 * Output contains no prompts, replies, file contents or email addresses.
 */
function inspectSessionDbs({
  agCliDir = resolveAgyCliDir(),
  limit = 20,
  sqlite = undefined,
  homeDir = os.homedir(),
  now = () => Date.now()
} = {}) {
  const cap = Math.max(1, Math.min(200, Math.floor(Number(limit)) || 20));
  const tilde = value => {
    const text = String(value ?? '');
    return homeDir && text.startsWith(homeDir) ? `~${text.slice(homeDir.length)}` : text;
  };
  const cleanText = value => maskEmail(tilde(value));
  const conversationsDir = path.join(agCliDir, 'conversations');
  const provider = resolveSqliteProvider(sqlite);

  const candidates = [];
  try {
    for (const entry of fs.readdirSync(conversationsDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith('.db')) continue;
      const sessionId = entry.name.slice(0, -3);
      if (!SESSION_ID_RE.test(sessionId)) continue;
      const file = path.join(conversationsDir, entry.name);
      let st;
      try { st = fs.statSync(file); } catch { continue; }
      let walMtime = 0;
      let walSize = 0;
      let hasWal = false;
      let hasShm = false;
      try {
        const wal = fs.statSync(`${file}-wal`);
        if (wal.isFile()) { hasWal = true; walSize = wal.size; walMtime = wal.mtimeMs; }
      } catch {}
      try { hasShm = fs.statSync(`${file}-shm`).isFile(); } catch {}
      candidates.push({
        sessionId,
        file,
        sizeBytes: st.size,
        mtimeMs: Math.max(st.mtimeMs, walMtime),
        hasWal,
        walSizeBytes: walSize,
        hasShm
      });
    }
  } catch {}
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const selected = candidates.slice(0, cap);

  const censusMap = new Map();
  const totalCov = emptyCoverage();
  let openedSessions = 0;
  let skippedSessions = 0;
  let failedSessions = 0;
  let totalGenRows = 0;
  let totalDecoded = 0;
  let totalTranscriptReqs = 0;
  let totalStepped = 0;
  let totalMatched = 0;
  let overallTranscriptRange = null;
  let overallDbRange = null;
  const sessions = [];

  for (const item of selected) {
    const sig = fileSignature(item.file);
    const cov = emptyCoverage();
    const dbSteps = new Set();
    let tables = [];
    let hasGenMetadata = false;
    let genMetadataRows = 0;
    let decodedRows = 0;
    let openMode = '';
    let error = '';

    if (!provider.available) {
      openMode = 'unavailable';
      error = cleanText(provider.problem || 'node:sqlite 不可用');
      skippedSessions += 1;
    } else if (!sig) {
      openMode = 'skip-empty';
      error = '空文件或不可读';
      skippedSessions += 1;
    } else if (sig.hasWal && sig.walSize > 0 && !sig.hasShm) {
      openMode = 'skipped-wal-no-shm';
      error = '存在 -wal 但缺少 -shm，已跳过以避免写入磁盘或读到不一致快照';
      skippedSessions += 1;
    } else {
      openMode = !sig.hasWal || !sig.walSize ? 'immutable=1' : 'mode=ro';
      let db = null;
      try {
        db = new provider.mod.DatabaseSync(sqliteUri(item.file, openMode), { readOnly: true });
        const tableRows = db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all();
        tables = tableRows.map(r => String(r.name));
        hasGenMetadata = tables.includes('gen_metadata');
        openedSessions += 1;
        if (!hasGenMetadata) {
          error = '缺少 gen_metadata 表';
        } else {
          let stmt;
          try {
            stmt = db.prepare('SELECT data FROM gen_metadata ORDER BY rowid');
          } catch {
            stmt = db.prepare('SELECT data FROM gen_metadata');
          }
          const iter = typeof stmt.iterate === 'function' ? stmt.iterate() : stmt.all();
          for (const row of iter) {
            genMetadataRows += 1;
            const rawBuf = toBuffer(row && row.data);
            if (rawBuf && rawBuf.length) censusProtobuf(rawBuf, 0, rawBuf.length, censusMap);
            const meta = decodeGenMetadata(rawBuf);
            if (!meta) continue;
            decodedRows += 1;
            if (meta.label) cov.label += 1;
            if (meta.rawModel) cov.rawModel += 1;
            if (meta.modelEnum) cov.modelEnum += 1;
            if (meta.ttftSec !== null) cov.ttft += 1;
            if (meta.streamSec !== null) cov.stream += 1;
            if (meta.usage) cov.usage += 1;
            if (meta.ctxMax) cov.ctxMax += 1;
            for (const step of meta.steps) dbSteps.add(step);
          }
        }
      } catch (err) {
        failedSessions += 1;
        error = cleanText(String((err && (err.message || err.code)) || err).slice(0, 200));
      } finally {
        if (db) {
          try { db.close(); } catch {}
        }
      }
    }

    let dbStepRange = null;
    for (const s of dbSteps) dbStepRange = updateRange(dbStepRange, s);

    const tr = readTranscriptSteps(agCliDir, item.sessionId);
    let transcriptStepRange = null;
    let matchedRequests = 0;
    for (const s of tr.steps) {
      transcriptStepRange = updateRange(transcriptStepRange, s);
      if (dbSteps.has(s)) matchedRequests += 1;
    }
    const steppedRequests = tr.steps.length;
    const matchRate = steppedRequests > 0 ? Math.round((matchedRequests / steppedRequests) * 1000) / 1000 : null;

    totalGenRows += genMetadataRows;
    totalDecoded += decodedRows;
    for (const [k] of COVERAGE_FIELDS) totalCov[k] += cov[k];
    totalTranscriptReqs += tr.transcriptRequests;
    totalStepped += steppedRequests;
    totalMatched += matchedRequests;
    overallTranscriptRange = mergeRange(overallTranscriptRange, transcriptStepRange);
    overallDbRange = mergeRange(overallDbRange, dbStepRange);

    sessions.push({
      sessionId: item.sessionId,
      sizeBytes: item.sizeBytes,
      mtimeMs: item.mtimeMs,
      hasWal: item.hasWal,
      walSizeBytes: item.walSizeBytes,
      hasShm: item.hasShm,
      openMode,
      error,
      tables,
      hasGenMetadata,
      genMetadataRows,
      decodedRows,
      coverage: cov,
      matching: {
        hasTranscript: tr.hasTranscript,
        transcriptRequests: tr.transcriptRequests,
        steppedRequests,
        matchedRequests,
        matchRate,
        transcriptStepRange,
        dbStepRange
      }
    });
  }

  const coverageSummary = {};
  for (const [k] of COVERAGE_FIELDS) {
    coverageSummary[k] = {
      count: totalCov[k],
      rate: totalGenRows > 0 ? Math.round((totalCov[k] / totalGenRows) * 1000) / 1000 : 0
    };
  }
  const fieldCensus = [...censusMap.values()].sort(compareFieldPaths);

  return {
    ok: true,
    generatedAt: now(),
    node: process.versions.node,
    sqlite: { available: provider.available, problem: cleanText(provider.problem || '') },
    agCliDir: tilde(agCliDir),
    conversationsDir: tilde(conversationsDir),
    limit: cap,
    totalDbFiles: candidates.length,
    inspected: sessions.length,
    summary: {
      openedSessions,
      skippedSessions,
      failedSessions,
      genMetadataRows: totalGenRows,
      decodedRows: totalDecoded,
      coverage: coverageSummary,
      matching: {
        transcriptRequests: totalTranscriptReqs,
        steppedRequests: totalStepped,
        matchedRequests: totalMatched,
        matchRate: totalStepped > 0 ? Math.round((totalMatched / totalStepped) * 1000) / 1000 : null,
        transcriptStepRange: overallTranscriptRange,
        dbStepRange: overallDbRange
      }
    },
    fieldCensus,
    sessions
  };
}

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

function formatRange(range) {
  return range ? `${range[0]}..${range[1]}` : '无';
}

function formatPct(rate) {
  return rate === null || rate === undefined ? '—' : `${Math.round(rate * 100)}%`;
}

/** Plain-text session database inspection report suitable for sharing. */
function formatSessionDbReport(report) {
  const s = report.summary;
  const m = s.matching;
  const lines = [
    'agy 会话库体检报告',
    `时间：${new Date(report.generatedAt).toISOString()}`,
    `Node.js：v${report.node} · node:sqlite ${report.sqlite.available ? '可用' : `不可用（${report.sqlite.problem || '未知原因'}）`}`,
    `目录：${report.conversationsDir}（共 ${report.totalDbFiles} 个库文件，检查最近 ${report.inspected} 个）`,
    ''
  ];

  lines.push('汇总：');
  lines.push(`  打开：成功 ${s.openedSessions}，跳过 ${s.skippedSessions}，失败 ${s.failedSessions}`);
  lines.push(`  解码：gen_metadata 共 ${s.genMetadataRows} 行，解出 ${s.decodedRows} 行`);
  const covParts = COVERAGE_FIELDS.map(([k, label]) => `${label} ${formatPct(s.coverage[k]?.rate)} (${s.coverage[k]?.count || 0})`);
  lines.push(`  字段覆盖率：${covParts.join(' · ')}`);
  lines.push(`  步骤号匹配：有步骤号请求 ${m.steppedRequests}，会话库命中 ${m.matchedRequests}（${formatPct(m.matchRate)}）`);
  lines.push(`  步骤号范围：会话记录 ${formatRange(m.transcriptStepRange)} · 会话库 ${formatRange(m.dbStepRange)}`);

  lines.push('');
  lines.push(`会话明细（${report.sessions.length}）：`);
  if (!report.sessions.length) {
    lines.push('  没有找到会话库文件。');
  } else {
    for (const row of report.sessions) {
      const id = row.sessionId.slice(0, 8);
      const wal = row.hasWal ? `有(${formatBytes(row.walSizeBytes)})` : '无';
      const shm = row.hasShm ? '有' : '无';
      const tables = row.tables.length ? row.tables.join(',') : '无';
      const match = row.matching;
      lines.push(
        `  - ${id} | ${formatBytes(row.sizeBytes)} | WAL:${wal} SHM:${shm} | 打开:${row.openMode} | 表:${tables} | gen_metadata:${row.genMetadataRows}行(解出${row.decodedRows}) | 匹配:${match.matchedRequests}/${match.steppedRequests}(${formatPct(match.matchRate)}) 范围:${formatRange(match.transcriptStepRange)} vs ${formatRange(match.dbStepRange)}`
      );
      if (row.error) lines.push(`    说明：${row.error}`);
    }
  }

  lines.push('');
  lines.push(`字段普查（${report.fieldCensus.length} 项）：`);
  if (!report.fieldCensus.length) {
    lines.push('  没有可统计的字段。');
  } else {
    for (const f of report.fieldCensus) {
      const lenPart = f.minLen !== undefined
        ? (f.minLen === f.maxLen ? ` · 长度 ${f.minLen}` : ` · 长度 ${f.minLen}..${f.maxLen}`)
        : '';
      lines.push(`  ${f.path.padEnd(14)} ${f.type.padEnd(8)} ${String(f.count).padStart(6)} 次${lenPart}`);
    }
  }
  return maskEmail(lines.join('\n')) + '\n';
}

module.exports = {
  collectDiagnostics,
  formatDiagnosticsReport,
  inspectSessionDbs,
  formatSessionDbReport,
  maskEmail,
  nodeVersionOk
};
