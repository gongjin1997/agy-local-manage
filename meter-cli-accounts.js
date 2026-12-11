'use strict';

/**
 * agy CLI 多账号与官方额度适配层。
 *
 * 这一层只读写 ~/.gemini/antigravity-cli/antigravity-oauth-token，
 * 不触碰 Antigravity 桌面客户端的数据库、系统凭据或语言服务。
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile, execFileSync, spawn: spawnProcess } = require('child_process');
const { promisify } = require('util');
const { getStateDir } = require('./asar-engine');
const { buildAccountScopeKey, normalizeEmail, maskEmail, createAccountsManager, normalizeSubscriptionTierInfo } = require('./meter-accounts');
const {
  queryCliUsage,
  parseCliWindowString,
  scanCliSessions,
  getSessionDetail: readCliSessionDetail,
  resolveCliModelContextBudget,
  saveCliModelContextPreference
} = require('./meter-cli-monitor');
const { collectTokenHistoryAsync } = require('./meter-collector');
const {
  exportSessionTranscriptAsync,
  isValidConversationId
} = require('./meter-session-export');
const { resolveCliExecutable } = require('./meter-cli-launcher');
const { statusCliAdapter } = require('./meter-cli-adapter');
const { PROJECT_VERSION, DISPLAY_VERSION } = require('./modules-config');

const execFileAsync = promisify(execFile);
const CLI_ACCOUNTS_STORE_VERSION = 1;
const DEFAULT_AGY_USAGE_TIMEOUT_MS = 25000;
const DEFAULT_AGY_INFO_TIMEOUT_MS = 12000;
const VALID_AGENT_MODES = new Set(['accept-edits', 'auto', 'plan']);

class CliAccountError extends Error {
  constructor(code, message, statusCode = 400) {
    super(message);
    this.name = 'CliAccountError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

function readJsonStrict(filePath, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
  } catch (err) {
    if (err?.code === 'ENOENT') return fallback;
    throw new CliAccountError('INVALID_LOCAL_DATA', `本地账号数据无法解析: ${path.basename(filePath)}`, 500);
  }
}

function decodeJwtPayload(rawToken) {
  try {
    const part = String(rawToken || '').split('.')[1];
    if (!part) return null;
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

function normalizeCliCredential(rawCredential) {
  if (!rawCredential || typeof rawCredential !== 'object' || Array.isArray(rawCredential)) return null;
  const rawToken = rawCredential.token;
  if (!rawToken || typeof rawToken !== 'object' || Array.isArray(rawToken)) return null;
  const jwtClaims = decodeJwtPayload(rawCredential.id_token || rawToken.id_token);
  const email = normalizeEmail(rawCredential.id_token_email || jwtClaims?.email || '');
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  if (jwtClaims?.email && normalizeEmail(jwtClaims.email) !== email) return null;

  const accessToken = typeof rawToken.access_token === 'string' ? rawToken.access_token : '';
  const refreshToken = typeof rawToken.refresh_token === 'string' ? rawToken.refresh_token : '';
  if (!accessToken && !refreshToken) return null;

  const token = {
    access_token: accessToken,
    token_type: typeof rawToken.token_type === 'string' && rawToken.token_type.trim()
      ? rawToken.token_type.trim()
      : 'Bearer',
    refresh_token: refreshToken
  };
  if (typeof rawToken.expiry === 'string' && rawToken.expiry.trim()) token.expiry = rawToken.expiry.trim();
  if (Number.isFinite(Number(rawToken.expires_in))) token.expires_in = Number(rawToken.expires_in);

  const credential = {
    token,
    auth_method: 'consumer',
    id_token_email: email
  };
  if (typeof rawCredential.id_token === 'string' && rawCredential.id_token) {
    credential.id_token = rawCredential.id_token;
  }
  if (typeof rawCredential.writer_id === 'string' && rawCredential.writer_id) {
    credential.writer_id = rawCredential.writer_id;
  }

  return {
    email,
    accountId: buildAccountScopeKey(email),
    credential,
    hasRefreshToken: Boolean(refreshToken),
    expiresAt: typeof token.expiry === 'string' ? token.expiry : null
  };
}

function atomicWritePrivateJson(filePath, value) {
  const directory = path.dirname(filePath);
  fs.mkdirSync(directory, { recursive: true });
  const temporary = path.join(
    directory,
    `.${path.basename(filePath)}.${process.pid}.${Date.now()}.${crypto.randomBytes(5).toString('hex')}.tmp`
  );
  let fd = null;
  try {
    fd = fs.openSync(temporary, 'wx', 0o600);
    fs.writeFileSync(fd, JSON.stringify(value, null, 2) + '\n', 'utf8');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    fs.renameSync(temporary, filePath);
    try { fs.chmodSync(filePath, 0o600); } catch {}
  } finally {
    if (fd !== null) {
      try { fs.closeSync(fd); } catch {}
    }
    try { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); } catch {}
  }
}

function normalizeQuotaText(raw, maxLength = 160) {
  return typeof raw === 'string' ? raw.trim().slice(0, maxLength) : '';
}

const WEEKLY_SUPPRESS_PATTERN = /hit your weekly limit|5-hour limit does not currently apply|weekly limit.*does not.*apply/i;

// The account list, the routing engine and the console all read quota windows
// through these helpers, so a bucket is classified the same way everywhere.
const QUOTA_WINDOW_DEFS = Object.freeze([
  Object.freeze({ key: 'gemini5h', pool: 'gemini', win: '5h', field: 'g5h', label: 'Gemini 5H' }),
  Object.freeze({ key: 'gemini7d', pool: 'gemini', win: '7d', field: 'g7d', label: 'Gemini 7D' }),
  Object.freeze({ key: 'thirdParty5h', pool: 'thirdParty', win: '5h', field: 'p5h', label: 'Claude/GPT 5H' }),
  Object.freeze({ key: 'thirdParty7d', pool: 'thirdParty', win: '7d', field: 'p7d', label: 'Claude/GPT 7D' })
]);

function inferQuotaWindowKey(bucket) {
  if (bucket?.windowKey === '5h' || bucket?.windowKey === '7d') return bucket.windowKey;
  const raw = `${bucket?.id || ''} ${bucket?.window || ''} ${bucket?.name || ''}`;
  if (/(?:5\s*h|5h|five[-_\s]*hour)/i.test(raw)) return '5h';
  if (/(?:7\s*d|7d|week)/i.test(raw)) return '7d';
  return 'other';
}

function quotaPoolOf(groupName) {
  const text = String(groupName || '');
  if (/gemini/i.test(text)) return 'gemini';
  if (/claude|gpt/i.test(text)) return 'thirdParty';
  return null;
}

function finiteFraction(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * Reads the four quota windows of an account. Each window keeps the lowest
 * effective remaining fraction (a weekly limit zeroes the 5H bucket) and the
 * reset time of that bucket.
 */
function scanQuotaGroups(groups) {
  const windows = { gemini5h: null, gemini7d: null, thirdParty5h: null, thirdParty7d: null };
  let hasAnyBucket = false;
  let blockedByWeekly = false;
  for (const group of Array.isArray(groups) ? groups : []) {
    const pool = quotaPoolOf(group?.name);
    for (const bucket of Array.isArray(group?.buckets) ? group.buckets : []) {
      let frac = finiteFraction(bucket?.effectiveFraction);
      if (frac === null) {
        const remaining = finiteFraction(bucket?.remainingFraction);
        frac = remaining === null ? null : (bucket?.blockedByWeekly ? 0 : remaining);
      }
      if (frac === null) continue;
      hasAnyBucket = true;
      if (bucket?.blockedByWeekly) blockedByWeekly = true;
      const win = inferQuotaWindowKey(bucket);
      if (!pool || (win !== '5h' && win !== '7d')) continue;
      frac = Math.max(0, Math.min(1, frac));
      const key = pool + win;
      const resetMs = bucket?.resetTime ? Date.parse(bucket.resetTime) : NaN;
      if (!windows[key] || frac < windows[key].frac) {
        windows[key] = {
          frac,
          resetAtMs: Number.isFinite(resetMs) ? resetMs : null,
          ...(bucket?.blockedByWeekly ? { blockedByWeekly: true } : {})
        };
      }
    }
  }
  return { windows, hasAnyBucket, blockedByWeekly };
}

function extractQuotaWindows(account) {
  const { windows } = scanQuotaGroups(account?.quota?.groups);
  if (QUOTA_WINDOW_DEFS.some(def => windows[def.key])) return windows;
  const breakdown = account?.scoreBreakdown;
  if (breakdown && typeof breakdown === 'object') {
    for (const def of QUOTA_WINDOW_DEFS) {
      const value = finiteFraction(breakdown[def.key]);
      if (value !== null) windows[def.key] = { frac: Math.max(0, Math.min(1, value)), resetAtMs: null };
    }
  }
  return windows;
}

function minWindowFraction(a, b) {
  if (a && b) return Math.min(a.frac, b.frac);
  return (a || b)?.frac ?? null;
}

function annotateQuotaGroups(groups) {
  if (!Array.isArray(groups)) return [];
  return groups.map((group) => {
    const rawBuckets = Array.isArray(group?.buckets) ? group.buckets : [];
    const weeklyExhausted = rawBuckets.some((bucket) =>
      inferQuotaWindowKey(bucket) === '7d'
      && bucket?.remainingFraction !== null
      && bucket?.remainingFraction !== undefined
      && Number.isFinite(Number(bucket.remainingFraction))
      && Number(bucket.remainingFraction) <= 0
    );
    const buckets = rawBuckets.map((bucket) => {
      const windowKey = inferQuotaWindowKey(bucket);
      const frac = bucket?.remainingFraction != null && Number.isFinite(Number(bucket.remainingFraction))
        ? Math.max(0, Math.min(1, Number(bucket.remainingFraction)))
        : null;
      const blockedByWeekly = Boolean(
        windowKey === '5h'
        && (weeklyExhausted || WEEKLY_SUPPRESS_PATTERN.test(String(bucket?.description || '')))
      );
      return {
        ...bucket,
        windowKey,
        remainingFraction: frac,
        blockedByWeekly,
        effectiveFraction: blockedByWeekly ? 0 : frac
      };
    });
    return { ...group, weeklyExhausted, buckets };
  });
}

function parseAgyUsageEnvelope(rawEnvelope) {
  let envelope = rawEnvelope;
  if (Buffer.isBuffer(envelope)) envelope = envelope.toString('utf8');
  if (typeof envelope === 'string') {
    try {
      envelope = JSON.parse(envelope);
    } catch {
      throw new CliAccountError('AGY_USAGE_INVALID', 'agy 返回了无法识别的额度数据。', 502);
    }
  }
  const groups = envelope?.command?.name === 'usage' ? envelope.command?.data?.groups : null;
  if (envelope?.status !== 'SUCCESS' || !Array.isArray(groups)) {
    const message = normalizeQuotaText(envelope?.error || envelope?.response, 240);
    throw new CliAccountError('AGY_USAGE_FAILED', message || 'agy 暂时无法读取账号额度。', 502);
  }
  return annotateQuotaGroups(groups.map((group) => ({
    name: normalizeQuotaText(group?.name) || '额度组',
    description: normalizeQuotaText(group?.description, 240),
    buckets: (Array.isArray(group?.buckets) ? group.buckets : []).map((bucket) => ({
      id: normalizeQuotaText(bucket?.id || bucket?.bucket_id, 80),
      name: normalizeQuotaText(bucket?.name) || normalizeQuotaText(bucket?.window) || '额度',
      description: normalizeQuotaText(bucket?.description, 240),
      window: normalizeQuotaText(bucket?.window, 80),
      remainingFraction: bucket?.remaining_fraction != null && Number.isFinite(Number(bucket.remaining_fraction))
        ? Math.max(0, Math.min(1, Number(bucket.remaining_fraction)))
        : null,
      remainingAmount: bucket?.remaining_amount != null && Number.isFinite(Number(bucket.remaining_amount))
        ? Number(bucket.remaining_amount)
        : null,
      resetTime: typeof bucket?.reset_time === 'string' && Number.isFinite(Date.parse(bucket.reset_time))
        ? new Date(bucket.reset_time).toISOString()
        : null
    }))
  })));
}

function isAgyProcessName(rawName) {
  const name = path.basename(String(rawName || '')).toLowerCase();
  return name === 'agy' || name === 'agy.exe' || name === 'agy.real';
}

function summarizeSafeCmdline(rawBytes) {
  try {
    const parts = String(rawBytes || '').split('\0').filter(Boolean);
    if (!parts.length) return '';
    const out = [path.basename(parts[0])];
    for (let i = 1; i < parts.length && out.length < 4; i++) {
      const arg = parts[i];
      if (!arg) continue;
      if (arg.startsWith('--') && !arg.includes('=')) {
        out.push(arg.slice(0, 32));
        if (/token|key|secret|password|auth|code/i.test(arg)) i++;
      } else if (/^[a-z][a-z0-9_-]{0,24}$/i.test(arg)) {
        out.push(arg);
      }
    }
    return out.join(' ').slice(0, 80);
  } catch {
    return '';
  }
}

function normalizeInjectedProcessRows(rows) {
  return Array.isArray(rows) ? rows.map(row => ({
    pid: Number(row.pid),
    name: String(row.name || 'agy'),
    ...(row.cwd ? { cwd: String(row.cwd) } : {}),
    ...(row.command ? { command: String(row.command) } : {})
  })) : [];
}

function linuxParentPid(pid) {
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
    // The command name is wrapped in parentheses and may contain spaces.
    const rest = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
    const ppid = Number(rest[1]);
    return Number.isInteger(ppid) && ppid > 0 ? ppid : null;
  } catch {
    return null;
  }
}

// agy commands started by this process (quota reads, isolated logins) are not
// user sessions and must not block account switching.
function isOwnDescendant(pid, ancestorPid, parentOf, maxDepth = 8) {
  if (!ancestorPid) return false;
  let current = pid;
  for (let depth = 0; depth < maxDepth && current; depth++) {
    const parent = parentOf(current);
    if (!parent || parent === current) return false;
    if (parent === ancestorPid) return true;
    current = parent;
  }
  return false;
}

function isExcludedProcess(pid, options, parentOf) {
  if (pid === process.pid) return true;
  if (options.excludePids instanceof Set && options.excludePids.has(pid)) return true;
  return parentOf ? isOwnDescendant(pid, options.excludeDescendantsOf, parentOf) : false;
}

function listLinuxAgyProcesses(options) {
  const rows = [];
  let entries = [];
  try { entries = fs.readdirSync('/proc'); } catch { return rows; }
  for (const entry of entries) {
    if (!/^\d+$/.test(entry)) continue;
    const pid = Number(entry);
    if (!pid || pid === process.pid) continue;
    try {
      const procDir = path.join('/proc', entry);
      if (typeof process.getuid === 'function' && fs.statSync(procDir).uid !== process.getuid()) continue;
      const comm = fs.readFileSync(path.join(procDir, 'comm'), 'utf8').trim();
      let executable = '';
      try { executable = fs.readlinkSync(path.join(procDir, 'exe')); } catch {}
      if (!isAgyProcessName(comm) && !isAgyProcessName(executable)) continue;
      if (isExcludedProcess(pid, options, linuxParentPid)) continue;
      let cwd = null;
      let command = '';
      try { cwd = fs.readlinkSync(path.join(procDir, 'cwd')); } catch {}
      try { command = summarizeSafeCmdline(fs.readFileSync(path.join(procDir, 'cmdline'), 'utf8')); } catch {}
      rows.push({
        pid,
        name: path.basename(comm || executable),
        ...(cwd ? { cwd } : {}),
        ...(command ? { command } : {})
      });
    } catch (err) {
      if (!['ENOENT', 'ESRCH', 'EACCES'].includes(String(err?.code || ''))) throw err;
    }
  }
  return rows;
}

function parseDarwinProcessTable(output, options) {
  const parents = new Map();
  const candidates = [];
  for (const line of String(output || '').split(/\r?\n/)) {
    const match = line.trim().match(/^(\d+)\s+(\d+)\s+(.+)$/);
    if (!match) continue;
    const pid = Number(match[1]);
    parents.set(pid, Number(match[2]));
    if (isAgyProcessName(match[3])) candidates.push({ pid, name: path.basename(match[3]) });
  }
  const parentOf = pid => parents.get(pid) || null;
  return candidates.filter(row => !isExcludedProcess(row.pid, options, parentOf));
}

function parseWindowsTaskList(output, options) {
  const rows = [];
  for (const line of String(output || '').split(/\r?\n/)) {
    const match = line.match(/^"([^"]+)","(\d+)"/);
    if (!match || !isAgyProcessName(match[1])) continue;
    const pid = Number(match[2]);
    if (!isExcludedProcess(pid, options, null)) rows.push({ pid, name: match[1] });
  }
  return rows;
}

const DARWIN_PS_ARGS = ['-axo', 'pid=,ppid=,comm='];
const WINDOWS_TASKLIST_ARGS = ['/FO', 'CSV', '/NH'];

function listRunningAgyProcesses(options = {}) {
  if (typeof options.listProcesses === 'function') return normalizeInjectedProcessRows(options.listProcesses());
  const platform = options.platform || process.platform;
  if (platform === 'linux') return listLinuxAgyProcesses(options);
  try {
    if (platform === 'darwin') {
      return parseDarwinProcessTable(execFileSync('ps', DARWIN_PS_ARGS, { encoding: 'utf8', timeout: 2500 }), options);
    }
    if (platform === 'win32') {
      return parseWindowsTaskList(execFileSync('tasklist.exe', WINDOWS_TASKLIST_ARGS, { encoding: 'utf8', timeout: 3000, windowsHide: true }), options);
    }
  } catch {}
  return [];
}

/** Same result as listRunningAgyProcesses without blocking the event loop on macOS and Windows. */
async function listRunningAgyProcessesAsync(options = {}) {
  if (typeof options.listProcesses === 'function') return normalizeInjectedProcessRows(await options.listProcesses());
  const platform = options.platform || process.platform;
  if (platform === 'linux') return listLinuxAgyProcesses(options);
  try {
    if (platform === 'darwin') {
      const { stdout } = await execFileAsync('ps', DARWIN_PS_ARGS, { encoding: 'utf8', timeout: 2500 });
      return parseDarwinProcessTable(stdout, options);
    }
    if (platform === 'win32') {
      const { stdout } = await execFileAsync('tasklist.exe', WINDOWS_TASKLIST_ARGS, { encoding: 'utf8', timeout: 3000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 });
      return parseWindowsTaskList(stdout, options);
    }
  } catch {}
  return [];
}

async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function lane() {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, lane));
  return results;
}

function createEmptyStore() {
  return { version: CLI_ACCOUNTS_STORE_VERSION, accounts: {} };
}

function sanitizeQuotaSnapshot(quota) {
  if (!quota || typeof quota !== 'object') return null;
  return {
    ...quota,
    groups: annotateQuotaGroups(quota.groups)
  };
}

function normalizeAccountTags(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    const clean = String(item || '').trim().slice(0, 24);
    if (!clean || seen.has(clean.toLowerCase())) continue;
    seen.add(clean.toLowerCase());
    out.push(clean);
    if (out.length >= 8) break;
  }
  return out;
}

function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function evaluateAccountHealthAndScore(account, nowMs = Date.now()) {
  const disabled = Boolean(account.disabled);
  const cooldownUntilMs = Number(account.cooldownUntilMs) || null;
  const inCooldown = Boolean(cooldownUntilMs && cooldownUntilMs > nowMs);
  const priority = clampInt(account.priority, 1, 100, 50);
  const weight = clampInt(account.weight, 1, 100, 10);

  const { windows, hasAnyBucket, blockedByWeekly } = scanQuotaGroups(account.quota?.groups);
  const gemini5h = windows.gemini5h?.frac ?? null;
  const gemini7d = windows.gemini7d?.frac ?? null;
  const thirdParty5h = windows.thirdParty5h?.frac ?? null;
  const thirdParty7d = windows.thirdParty7d?.frac ?? null;
  const gemEff = minWindowFraction(windows.gemini5h, windows.gemini7d);
  const p3Eff = minWindowFraction(windows.thirdParty5h, windows.thirdParty7d);

  const primaryAvail = gemEff !== null ? gemEff : p3Eff;
  let healthState = 'unknown';
  if (disabled) healthState = 'disabled';
  else if (inCooldown) healthState = 'cooldown';
  else if (!hasAnyBucket) healthState = 'unknown';
  else if (primaryAvail !== null && primaryAvail <= 0.001) healthState = 'exhausted';
  else if (primaryAvail !== null && primaryAvail <= 0.25) healthState = 'warning';
  else healthState = 'healthy';

  let finalScore = 0;
  if (!disabled && !inCooldown && hasAnyBucket) {
    const baseQuota = gemEff !== null && p3Eff !== null
      ? (gemEff * 0.72 + p3Eff * 0.28)
      : (primaryAvail ?? 0);
    const priorityFactor = 0.85 + (priority / 100) * 0.3;
    finalScore = Math.max(0, Math.min(100, Math.round(baseQuota * 100 * priorityFactor)));
    if (gemEff !== null && gemEff <= 0.001) finalScore = Math.min(finalScore, 15);
  }

  return {
    inCooldown,
    healthState,
    effectiveScore: finalScore,
    // The four windows with reset times, read by the console and the routing engine.
    quotaWindows: windows,
    scoreBreakdown: {
      gemini5h,
      gemini7d,
      thirdParty5h,
      thirdParty7d,
      blockedByWeekly,
      inCooldown,
      disabled,
      priority,
      weight,
      finalScore
    }
  };
}

function sanitizeStoredAccount(record, activeEmail, nowMs = Date.now()) {
  const normalized = normalizeCliCredential(record?.credential);
  const email = normalizeEmail(record?.email || normalized?.email || '');
  if (!email) return null;
  const cooldownUntilMs = Number(record?.cooldownUntilMs) || null;
  const base = {
    accountId: buildAccountScopeKey(email),
    email,
    maskedEmail: maskEmail(email),
    name: String(record.name || '').slice(0, 140),
    ...normalizeSubscriptionTierInfo(record.tierName || null),
    isActive: Boolean(activeEmail && email === activeEmail),
    hasCredential: Boolean(normalized?.hasRefreshToken),
    expiresAt: normalized?.expiresAt || null,
    addedAtMs: Number(record?.addedAtMs) || null,
    lastUsedAtMs: Number(record?.lastUsedAtMs) || null,
    disabled: Boolean(record?.disabled),
    priority: clampInt(record?.priority, 1, 100, 50),
    weight: clampInt(record?.weight, 1, 100, 10),
    note: typeof record?.note === 'string' ? record.note.trim().slice(0, 240) : '',
    tags: normalizeAccountTags(record?.tags),
    cooldownUntilMs: cooldownUntilMs && cooldownUntilMs > nowMs ? cooldownUntilMs : null,
    cooldownReason: cooldownUntilMs && cooldownUntilMs > nowMs && typeof record?.cooldownReason === 'string'
      ? record.cooldownReason.trim().slice(0, 160) : '',
    lastVerifiedAtMs: Number(record?.lastVerifiedAtMs) || null,
    lastVerifyOk: typeof record?.lastVerifyOk === 'boolean' ? record.lastVerifyOk : null,
    lastVerifyMessage: typeof record?.lastVerifyMessage === 'string' ? record.lastVerifyMessage.slice(0, 160) : '',
    quota: sanitizeQuotaSnapshot(record?.quota),
    previousQuota: sanitizeQuotaSnapshot(record?.previousQuota)
  };
  return { ...base, ...evaluateAccountHealthAndScore(base, nowMs) };
}

function createCliAccountsManager(options = {}) {
  const stateDir = options.stateDir || getStateDir();
  const homeDir = options.homeDir || os.homedir();
  const preferencesDir = options.agDir || (options.stateDir && path.resolve(stateDir) !== path.resolve(getStateDir())
    ? stateDir : process.env.AG_DIR || path.join(homeDir, '.gemini', 'antigravity'));
  const agCliDir = options.agCliDir || process.env.AG_CLI_DIR || path.join(homeDir, '.gemini', 'antigravity-cli');
  const tokenPath = options.tokenPath || path.join(agCliDir, 'antigravity-oauth-token');
  const cliSettingsPath = options.cliSettingsPath || path.join(agCliDir, 'settings.json');
  const storePath = options.storePath || path.join(stateDir, 'cli-accounts-v1.json');
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const queryUsage = typeof options.queryUsage === 'function' ? options.queryUsage : queryCliUsage;
  const processOptions = {
    platform: options.platform,
    listProcesses: options.listProcesses
  };
  const cliEnv = { ...(options.env || process.env) };
  if (options.homeDir) { cliEnv.HOME = homeDir; cliEnv.USERPROFILE = homeDir; }
  if (options.agCliDir || options.homeDir || process.env.AG_CLI_DIR) cliEnv.JETSKI_APP_DATA_DIR = agCliDir;
  // Two queues keep slow network calls away from quick edits:
  // - storeQueue: every read-modify-write of the account store (short, file only);
  // - tokenQueue: everything that writes the live credential file or runs agy
  //   against it (switch, sign-out, quota of the current login).
  // Quota reads and checks for other accounts run in isolated profiles outside
  // both queues and only commit their result through storeQueue.
  let storeQueue = Promise.resolve();
  let tokenQueue = Promise.resolve();
  let settingsQueue = Promise.resolve();
  const inFlightRefresh = new Map();
  const ownChildPids = new Set();
  const PROCESS_CACHE_TTL_MS = 1500;
  const injectedProcessList = typeof options.listProcesses === 'function';
  let processCache = null;
  let processInFlight = null;
  const createdAtMs = now();
  let login = null;
  const SESSIONS_CACHE_TTL_MS = 15000;
  const HISTORY_CACHE_TTL_MS = 120000;
  const MODELS_CACHE_TTL_MS = 120000;
  const VERSION_CACHE_TTL_MS = 300000;
  let sessionsCache = null;
  let historyCache = null;
  let historyInFlight = null;
  let modelsRawCache = null;
  let modelsInFlight = null;
  let versionCache = null;

  // A second CLI login must have its own home, credential file and keyring
  // marker, including when the parent process has an explicit login override.
  function isolatedProfile(credential) {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-management-'));
    const dir = path.join(home, '.gemini', 'antigravity-cli');
    const tokenFile = path.join(dir, 'antigravity-oauth-token');
    const cleanup = () => fs.rmSync(home, { recursive: true, force: true });
    try {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      fs.writeFileSync(path.join(dir, 'keyring-marker-disabled'), '1', { mode: 0o600 });
      if (credential) atomicWritePrivateJson(tokenFile, credential);
      const env = {
        ...cliEnv, HOME: home, USERPROFILE: home,
        APPDATA: path.join(home, 'config'), LOCALAPPDATA: path.join(home, 'data'),
        XDG_CONFIG_HOME: path.join(home, 'config'), XDG_DATA_HOME: path.join(home, 'data'),
        XDG_STATE_HOME: path.join(home, 'state'), XDG_CACHE_HOME: path.join(home, 'cache'),
        JETSKI_APP_DATA_DIR: dir, AG_CLI_DIR: dir, DBUS_SESSION_BUS_ADDRESS: 'disabled:',
        SSH_CONNECTION: cliEnv.SSH_CONNECTION || '127.0.0.1 0 127.0.0.1 22'
      };
      for (const key of ['JETSKI_OAUTH_TOKEN', 'AG_CLI_ACCOUNT_EMAIL', 'GOOGLE_APPLICATION_CREDENTIALS',
        'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'ANTIGRAVITY_API_KEY']) delete env[key];
      return { env, home, tokenFile, cleanup };
    } catch (error) {
      cleanup();
      throw error;
    }
  }

  function cliExecutable() {
    const cli = resolveCliExecutable(options.cliPath, { homeDir, stateDir, agDir: options.agDir });
    if (!cli?.ok || !cli.cliPath) throw new CliAccountError('AGY_NOT_FOUND', '未找到 agy 可执行文件。', 503);
    // The installed POSIX adapter points to this sibling. Running the real
    // executable avoids starting a terminal-status companion for short commands.
    const real = cli.cliPath + '.real';
    if (process.platform !== 'win32' && fs.existsSync(real) && fs.statSync(real).isFile()) {
      const fd = fs.openSync(cli.cliPath, 'r');
      try {
        const head = Buffer.alloc(2048);
        fs.readSync(fd, head, 0, head.length, 0);
        if (head.toString().includes('meter-cli-companion.js') && head.toString().includes(real)) return real;
      } finally { fs.closeSync(fd); }
    }
    return process.platform === 'win32' && cli.exePath ? cli.exePath : cli.cliPath;
  }

  function loadStore() {
    const raw = readJsonStrict(storePath, null);
    if (raw === null) return createEmptyStore();
    if (raw.version !== CLI_ACCOUNTS_STORE_VERSION || !raw.accounts || typeof raw.accounts !== 'object' || Array.isArray(raw.accounts)) {
      throw new CliAccountError('INVALID_ACCOUNT_STORE', 'CLI 账号存储格式不受支持，原文件已保留。', 500);
    }
    return raw;
  }

  function saveStore(store) {
    atomicWritePrivateJson(storePath, store);
  }

  function readCurrentCredential() {
    const raw = readJsonStrict(tokenPath, null);
    return raw ? normalizeCliCredential(raw) : null;
  }

  function upsertCredential(store, normalized, extra = {}) {
    const previous = store.accounts[normalized.email] || {};
    store.accounts[normalized.email] = {
      ...previous,
      email: normalized.email,
      credential: normalized.credential,
      addedAtMs: Number(previous.addedAtMs) || now(),
      ...extra
    };
    return store.accounts[normalized.email];
  }

  function processListOptions() {
    return { ...processOptions, excludePids: ownChildPids, excludeDescendantsOf: process.pid };
  }

  /** Short-lived process snapshot: one listing serves the burst of reads a page load makes. */
  function snapshotProcesses({ fresh = false } = {}) {
    if (injectedProcessList) return listRunningAgyProcesses(processOptions);
    if (!fresh && processCache && Date.now() - processCache.at < PROCESS_CACHE_TTL_MS) return processCache.rows;
    const rows = listRunningAgyProcesses(processListOptions());
    processCache = { at: Date.now(), rows };
    return rows;
  }

  async function snapshotProcessesAsync({ fresh = false } = {}) {
    if (injectedProcessList) return listRunningAgyProcesses(processOptions);
    if (!fresh && processCache && Date.now() - processCache.at < PROCESS_CACHE_TTL_MS) return processCache.rows;
    if (!fresh && processInFlight) return processInFlight;
    const task = listRunningAgyProcessesAsync(processListOptions()).then(rows => {
      processCache = { at: Date.now(), rows };
      return rows;
    });
    processInFlight = task;
    task.finally(() => { if (processInFlight === task) processInFlight = null; }).catch(() => {});
    return task;
  }

  function trackChild(child) {
    const pid = child?.pid;
    if (!pid) return () => {};
    ownChildPids.add(pid);
    processCache = null;
    return () => { ownChildPids.delete(pid); processCache = null; };
  }

  function execAgyFile(executable, args, execOptions) {
    const pending = execFileAsync(executable, args, execOptions);
    const release = trackChild(pending.child);
    return pending.finally(release);
  }

  function buildOverview(snapshot = null) {
    const nowMs = now();
    const store = loadStore();
    const current = readCurrentCredential();
    const activeEmail = current?.email || null;
    const runningProcesses = Array.isArray(snapshot?.processes) ? snapshot.processes : snapshotProcesses();
    const accounts = Object.values(store.accounts)
      .map(record => sanitizeStoredAccount(record, activeEmail, nowMs))
      .filter(Boolean);
    if (current && !accounts.some(account => account.email === current.email)) {
      const unsaved = {
        accountId: current.accountId,
        email: current.email,
        maskedEmail: maskEmail(current.email),
        isActive: true,
        hasCredential: false,
        expiresAt: current.expiresAt,
        addedAtMs: null,
        lastUsedAtMs: null,
        disabled: false,
        priority: 50,
        weight: 10,
        note: '',
        tags: [],
        cooldownUntilMs: null,
        cooldownReason: '',
        lastVerifiedAtMs: null,
        lastVerifyOk: null,
        lastVerifyMessage: '',
        quota: null
      };
      accounts.push({ ...unsaved, ...evaluateAccountHealthAndScore(unsaved, nowMs) });
    }
    accounts.sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.email.localeCompare(b.email));
    return {
      ok: true,
      scope: 'agy-cli',
      activeAccountEmail: activeEmail,
      activeAccountId: current?.accountId || null,
      currentAccountSaved: Boolean(current && store.accounts[current.email]?.credential),
      accountCount: accounts.filter(account => account.hasCredential).length,
      canSwitch: runningProcesses.length === 0,
      runningProcesses,
      tokenPath,
      accounts
    };
  }

  function enqueueStore(fn) {
    const operation = storeQueue.then(fn, fn);
    storeQueue = operation.catch(() => {});
    return operation;
  }

  function enqueueToken(fn) {
    const operation = tokenQueue.then(fn, fn);
    tokenQueue = operation.catch(() => {});
    return operation;
  }

  function enqueueSettings(fn) {
    const operation = settingsQueue.then(fn, fn);
    settingsQueue = operation.catch(() => {});
    return operation;
  }

  function dedupeRefresh(key, fn) {
    if (inFlightRefresh.has(key)) return inFlightRefresh.get(key);
    const task = Promise.resolve().then(fn);
    inFlightRefresh.set(key, task);
    task.finally(() => { if (inFlightRefresh.get(key) === task) inFlightRefresh.delete(key); }).catch(() => {});
    return task;
  }

  function findStoredEntry(store, accountId) {
    const cleanId = String(accountId || '').trim();
    return Object.entries(store.accounts).find(([email]) => buildAccountScopeKey(email) === cleanId) || null;
  }

  function effectiveCliEnv(profile = null) {
    if (profile?.env) return profile.env;
    // When file-based CLI credentials exist (e.g. SSH / headless logins), force
    // agy's composite token storage onto file mode so a systemd daemon never
    // reads a stale GNOME Keyring account and overwrites antigravity-oauth-token.
    if (fs.existsSync(tokenPath)) {
      return {
        ...cliEnv,
        DBUS_SESSION_BUS_ADDRESS: 'disabled:',
        SSH_CONNECTION: cliEnv.SSH_CONNECTION || '127.0.0.1 0 127.0.0.1 22'
      };
    }
    return cliEnv;
  }

  async function runNativeQuota(profile = null) {
    if (typeof options.runUsage === 'function') {
      return parseAgyUsageEnvelope(await options.runUsage(profile));
    }
    try {
      const result = await execAgyFile(cliExecutable(), ['usage', '--json'], {
        cwd: profile?.home || homeDir,
        env: effectiveCliEnv(profile),
        encoding: 'utf8',
        timeout: Number(options.usageTimeoutMs) || DEFAULT_AGY_USAGE_TIMEOUT_MS,
        maxBuffer: 512 * 1024,
        windowsHide: true
      });
      return parseAgyUsageEnvelope(result.stdout);
    } catch (err) {
      if (err instanceof CliAccountError) throw err;
      const combined = `${err?.stdout || ''}\n${err?.stderr || ''}`;
      const authRequired = /sign\s*in|log\s*in|authenticat|credential/i.test(combined);
      throw new CliAccountError(
        authRequired ? 'AGY_LOGIN_REQUIRED' : 'AGY_USAGE_FAILED',
        authRequired ? 'agy 当前没有有效的 Google 登录，请先在终端完成登录。' : 'agy 额度查询失败，请稍后重试。',
        authRequired ? 409 : 502
      );
    }
  }

  function importCurrentAccount() {
    return enqueueStore(async () => {
      const current = readCurrentCredential();
      if (!current) {
        throw new CliAccountError('AGY_LOGIN_REQUIRED', '未检测到有效的 agy Google 登录。', 409);
      }
      if (!current.hasRefreshToken) {
        throw new CliAccountError('REFRESH_TOKEN_REQUIRED', '当前 agy 登录没有可保存的刷新凭据，请重新登录后再试。', 409);
      }
      const store = loadStore();
      upsertCredential(store, current, { lastUsedAtMs: now() });
      saveStore(store);
      return buildOverview();
    });
  }

  function removeAccount(accountId) {
    return enqueueStore(async () => {
      const store = loadStore();
      const current = readCurrentCredential();
      const entry = findStoredEntry(store, accountId);
      if (!entry) throw new CliAccountError('ACCOUNT_NOT_FOUND', '找不到这个已保存账号。', 404);
      if (current?.email === entry[0]) {
        throw new CliAccountError('ACTIVE_ACCOUNT', '当前登录账号不能移除，请先切换账号。', 409);
      }
      delete store.accounts[entry[0]];
      saveStore(store);
      return buildOverview();
    });
  }

  function switchAccount(accountId) {
    return enqueueToken(() => enqueueStore(async () => {
      const runningProcesses = snapshotProcesses({ fresh: true });
      if (runningProcesses.length > 0) {
        throw new CliAccountError('AGY_RUNNING', `检测到 ${runningProcesses.length} 个正在运行的 agy 进程，请先退出后再切换。`, 409);
      }
      const store = loadStore();
      const targetEntry = findStoredEntry(store, accountId);
      if (!targetEntry) throw new CliAccountError('ACCOUNT_NOT_FOUND', '找不到这个已保存账号。', 404);
      const target = normalizeCliCredential(targetEntry[1]?.credential);
      if (!target?.hasRefreshToken) {
        throw new CliAccountError('ACCOUNT_CREDENTIAL_MISSING', '目标账号缺少有效登录凭据，请重新保存。', 409);
      }
      const current = readCurrentCredential();
      if (current?.email === target.email) return buildOverview();
      if (current?.hasRefreshToken) upsertCredential(store, current, { lastUsedAtMs: now() });
      if (snapshotProcesses({ fresh: true }).length > 0) {
        throw new CliAccountError('AGY_RUNNING', '切换前检测到新的 agy 进程，请先退出后再试。', 409);
      }
      atomicWritePrivateJson(tokenPath, target.credential);
      const applied = readCurrentCredential();
      if (applied?.email !== target.email) {
        if (current) atomicWritePrivateJson(tokenPath, current.credential);
        throw new CliAccountError('SWITCH_VERIFY_FAILED', '账号文件写入后核验失败，已恢复原登录。', 500);
      }
      store.accounts[target.email].lastUsedAtMs = now();
      saveStore(store);
      return buildOverview();
    }));
  }

  /**
   * Reads the official quota of the current login. The agy call runs in the
   * token queue (agy may rewrite the credential file while it runs, so a switch
   * waits for it) and the result is committed through the store queue.
   */
  function refreshActiveQuota() {
    return dedupeRefresh('active', () => enqueueToken(async () => {
      const before = readCurrentCredential();
      if (!before) throw new CliAccountError('AGY_LOGIN_REQUIRED', '请先在 agy 中登录 Google 账号。', 409);
      const groups = await runNativeQuota();
      return enqueueStore(() => {
        const after = readCurrentCredential();
        if (!after || after.email !== before.email) {
          throw new CliAccountError('ACCOUNT_CHANGED', '额度查询期间账号发生变化，请重新刷新。', 409);
        }
        const store = loadStore();
        const previous = store.accounts[after.email] || { email: after.email, addedAtMs: now() };
        store.accounts[after.email] = {
          ...previous,
          email: after.email,
          ...(after.hasRefreshToken ? { credential: after.credential } : {}),
          previousQuota: previous.quota || null,
          quota: { updatedAtMs: now(), groups }
        };
        saveStore(store);
        return buildOverview();
      });
    }));
  }

  /** Quota of a saved account that is not the current login, read in an isolated profile. */
  async function refreshAccount(accountId) {
    const cleanId = String(accountId || '').trim();
    const current = readCurrentCredential();
    if (!cleanId || current?.accountId === cleanId) return refreshActiveQuota();
    return dedupeRefresh(cleanId, async () => {
      const entry = findStoredEntry(loadStore(), cleanId);
      if (!entry) throw new CliAccountError('ACCOUNT_NOT_FOUND', '账号不存在。', 404);
      const target = normalizeCliCredential(entry[1].credential);
      if (!target?.hasRefreshToken) throw new CliAccountError('AGY_LOGIN_REQUIRED', '请重新登录该账号后刷新。', 409);
      const profile = isolatedProfile(target.credential);
      let groups;
      let verified;
      try {
        const status = await runAgy(['login', '--status'], 15000, profile);
        if (!status.toLowerCase().split(/[\s(),]+/).includes(target.email)) {
          throw new CliAccountError('ACCOUNT_MISMATCH', '独立登录身份未核对成功，已保留上次额度。', 409);
        }
        groups = await runNativeQuota(profile);
        verified = normalizeCliCredential(readJsonStrict(profile.tokenFile));
      } finally {
        profile.cleanup();
      }
      if (verified?.email !== target.email) throw new CliAccountError('ACCOUNT_CHANGED', '查询期间登录身份有变，请重试。', 409);
      return enqueueStore(() => {
        const latest = loadStore();
        const previous = latest.accounts[target.email];
        // The account may have been removed while its quota was being read.
        if (!previous) throw new CliAccountError('ACCOUNT_NOT_FOUND', '账号已被移除，本次额度未写入。', 404);
        latest.accounts[target.email] = {
          ...previous,
          ...(verified.hasRefreshToken ? { credential: verified.credential } : {}),
          previousQuota: previous.quota || null,
          quota: { updatedAtMs: now(), groups }
        };
        saveStore(latest);
        return buildOverview();
      });
    });
  }

  function toolsManager(dir) {
    return createAccountsManager({ stateDir: dir, homeDir, agDir: options.agDir, disableOsKeyring: true });
  }
  function withTools(read) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-tools-import-'));
    try { return read(toolsManager(dir)); }
    finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
  function previewTools() {
    const preview = withTools(manager => manager.listAntigravityToolsAccounts());
    return { ok: true, accounts: preview.accounts.map(({ email, name, sourceLabel }) => ({ email, name, sourceLabel })) };
  }
  function importTools(emails, library = null) {
    if (!Array.isArray(emails) || !emails.length || emails.length > 300 || emails.some(v => typeof v !== 'string')) {
      throw new CliAccountError('INVALID_SELECTION', '请选择要导入的账号。');
    }
    function importRecords(manager) {
      if (!library) {
        const result = manager.importFromAntigravityTools(emails);
        if (!result.ok) throw new CliAccountError('TOOLS_IMPORT_FAILED', 'Tools 账号文件无法读取。', 409);
      }
      const store = loadStore();
      let imported = 0;
      for (const record of Object.values(manager.loadStore().accounts)) {
        const c = record.credential || {};
        const account = normalizeCliCredential({ id_token_email: record.email, id_token: c.idToken,
          token: { refresh_token: c.refreshToken, access_token: c.accessToken, expiry: c.expiresAt } });
        if (!account?.hasRefreshToken || !emails.includes(account.email)) continue;
        upsertCredential(store, account, { name: record.name, tierName: record.tierName || store.accounts[account.email]?.tierName });
        imported++;
      }
      if (!imported) throw new CliAccountError('TOOLS_NO_CREDENTIAL', '所选账号没有可供 agy 使用的登录凭据。', 409);
      saveStore(store);
      return { ...buildOverview(), imported, skipped: emails.length - imported };
    }
    return enqueueStore(() => library ? importRecords(library) : withTools(importRecords));
  }

  function copyToLibrary(accountId, library) {
    return enqueueStore(() => {
      const current = readCurrentCredential();
      const record = Object.values(loadStore().accounts).find(row => buildAccountScopeKey(row.email) === accountId);
      const auth = (current?.accountId === accountId && current.hasRefreshToken) ? current : normalizeCliCredential(record?.credential);
      if (!auth?.hasRefreshToken) throw new CliAccountError('NO_CREDENTIAL', '该账号尚无可用的登录凭据。', 409);
      const c = auth.credential;
      const saved = library.addAccountWithCredential({
        email:auth.email, name:record?.name || auth.email.split('@')[0], refreshToken:c.token.refresh_token,
        accessToken:c.token.access_token, expiresAt:c.token.expiry, idToken:c.id_token, source:'agy_cli_import'
      });
      if (!saved?.ok) throw new CliAccountError('IMPORT_FAILED','桌面账号库保存失败。',500);
      return { ok:true };
    });
  }

  function loginState(id) {
    if (!login || login.id !== id) throw new CliAccountError('LOGIN_EXPIRED', '登录已结束，请重新开始。', 404);
    return { ok: true, id: login.id, phase: login.phase, url: login.url, message: login.message };
  }
  async function startLogin() {
    if (login?.child) throw new CliAccountError('LOGIN_BUSY', '已有登录流程正在进行。', 409);
    const executable = cliExecutable();
    const profile = isolatedProfile();
    const job = { id: crypto.randomUUID(), phase: 'starting', url: null, message: '', child: null };
    let child;
    try {
      child = (options.spawnLogin || spawnProcess)(executable, ['login', '--no-browser'], {
        env: profile.env, cwd: profile.home, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true
      });
    } catch (error) {
      profile.cleanup();
      throw new CliAccountError('LOGIN_FAILED', '无法启动 agy 登录。', 502);
    }
    login = job;
    job.child = child;
    const releaseChild = trackChild(child);
    let tail = '';
    const read = chunk => {
      tail = (tail + chunk.toString()).slice(-16384);
      const m = tail.match(/https:\/\/accounts\.google\.com\/[^\s<>"\x1b]+(?=\s|\x1b)/);
      if (!m || job.phase !== 'starting') return;
      job.url = m[0];
      job.phase = 'awaiting-code';
      tail = '';
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.stdin.on('error', () => {});
    const timer = setTimeout(() => cancelLogin(job.id), 180000);
    timer.unref?.();
    child.once('error', () => { job.phase = 'failed'; job.message = 'agy 登录未能启动。'; });
    child.once('close', async code => {
      clearTimeout(timer);
      releaseChild();
      try {
        if (job.phase === 'cancelled') return;
        const added = code === 0 && normalizeCliCredential(readJsonStrict(profile.tokenFile));
        if (!added?.hasRefreshToken) throw new Error();
        await enqueueStore(() => {
          const store = loadStore();
          upsertCredential(store, added);
          saveStore(store);
        });
        job.phase = 'complete';
      } catch {
        job.phase = 'failed';
        job.message = '授权未完成。请检查授权码和当前 agy 版本后重试。';
      } finally { job.child = null; job.url = null; profile.cleanup(); }
    });
    return loginState(job.id);
  }
  function finishLogin(id, code) {
    loginState(id);
    if (login.phase !== 'awaiting-code' || typeof code !== 'string' || !/^[^\s\x00-\x1f]{4,2048}$/.test(code)) {
      throw new CliAccountError('INVALID_CODE', '请输入本次 Google 登录返回的授权码。');
    }
    login.phase = 'verifying';
    login.url = null;
    login.child.stdin.end(code + '\n');
    return loginState(id);
  }
  function cancelLogin(id) {
    loginState(id);
    if (login.child) {
      login.phase = 'cancelled';
      login.url = null;
      login.child.kill();
    }
    return loginState(id);
  }

  function fetchSharedHistory(forceRefresh = false) {
    if (!forceRefresh && historyCache) {
      if (Date.now() - historyCache.at >= HISTORY_CACHE_TTL_MS && !historyInFlight) {
        void fetchSharedHistory(true).catch(() => {});
      }
      return Promise.resolve(historyCache.value);
    }
    if (historyInFlight) return historyInFlight;
    const task = collectTokenHistoryAsync({
      stateDir,
      agCliDir,
      agDir: options.agDir,
      readOnly: true,
      force: false,
      userStatus: null
    }).then(hist => {
      historyCache = { at: Date.now(), value: hist };
      return hist;
    });
    historyInFlight = task;
    task.finally(() => { if (historyInFlight === task) historyInFlight = null; }).catch(() => {});
    return task;
  }

  function mergeKnownCliAccountsIntoUsage(result) {
    let cliAccounts = [];
    try { cliAccounts = buildOverview().accounts || []; } catch {}
    const existing = Array.isArray(result?.accounts) ? result.accounts.slice() : [];
    const byKey = new Map(existing.map(row => [String(row.accountScopeKey || '').toLowerCase(), row]));
    for (const acc of cliAccounts) {
      const key = String(acc.accountId || '').toLowerCase();
      if (!key) continue;
      const found = byKey.get(key);
      if (found) {
        if (!found.email) found.email = acc.email;
        found.isActive = Boolean(acc.isActive);
      } else {
        const entry = {
          accountScopeKey: acc.accountId,
          email: acc.email,
          maskedEmail: acc.maskedEmail,
          isActive: Boolean(acc.isActive),
          totalTokens: 0,
          todayTokens: 0,
          monthTokens: 0
        };
        existing.push(entry);
        byKey.set(key, entry);
      }
    }
    existing.sort((a, b) => Number(Boolean(b.isActive)) - Number(Boolean(a.isActive)) || Number(b.totalTokens || 0) - Number(a.totalTokens || 0));
    return existing;
  }

  async function getUsage(period = 'today', filters = {}) {
    const safePeriod = ['today', 'week', 'month', 'all'].includes(period) ? period : 'today';
    const account = typeof filters.account === 'string' && filters.account.trim() ? filters.account.trim().slice(0, 254) : undefined;
    const model = typeof filters.model === 'string' && filters.model.trim() ? filters.model.trim().slice(0, 160) : undefined;
    const source = typeof filters.source === 'string' && filters.source.trim() ? filters.source.trim().slice(0, 40) : undefined;
    const customQuery = typeof options.queryUsage === 'function';
    const sharedHistory = customQuery ? undefined : await fetchSharedHistory(filters.refresh === true);
    const result = await queryUsage({
      period: safePeriod,
      source,
      account,
      model,
      stateDir,
      agCliDir,
      agDir: options.agDir,
      readOnly: true,
      force: false,
      ...(sharedHistory ? { _history: sharedHistory } : {})
    });
    if (!result?.ok) {
      if (result?.code === 'ACCOUNT_NOT_FOUND' && account) {
        const enriched = mergeKnownCliAccountsIntoUsage({ accounts: result.availableAccounts || [] });
        const matched = enriched.find(a =>
          String(a.accountScopeKey || '').toLowerCase() === account.toLowerCase()
          || String(a.email || '').toLowerCase() === account.toLowerCase()
        );
        if (matched) {
          return {
            ok: true,
            readOnly: true,
            period: safePeriod,
            account: matched.accountScopeKey,
            accountLabel: matched.email || matched.accountScopeKey,
            ...(source ? { source } : {}),
            modelFilter: model || null,
            firstUseDate: sharedHistory?.firstUseDate || null,
            updatedAt: sharedHistory?.updatedAt || null,
            totals: { totalTokens: 0, inputTokens: 0, cacheTokens: 0, outputTokens: 0, steps: 0, activeDays: 0 },
            sourceBreakdown: { desktop: 0, cli: 0, legacyUnallocated: 0 },
            topModels: [],
            referenceCostUSD: null,
            accounts: enriched,
            unattributedTokens: sharedHistory?.unattributedUsage?.totalTokens || 0,
            sources: sharedHistory?.sources || null,
            note: '该账号当前时段暂无已归属的账本记录（历史 CLI 会话暂归在“未归属”统计中）。'
          };
        }
      }
      const status = ['ACCOUNT_NOT_FOUND', 'MODEL_NOT_FOUND'].includes(result?.code) ? 404 : 500;
      throw new CliAccountError(result?.code || 'USAGE_UNAVAILABLE', result?.error || 'Token 用量暂不可用。', status);
    }
    if (customQuery) return result;
    return { ...result, accounts: mergeKnownCliAccountsIntoUsage(result) };
  }

  function getSessions(opts = {}) {
    const useCache = typeof options.scanSessions !== 'function' && opts?.refresh !== true;
    if (useCache && sessionsCache && Date.now() - sessionsCache.at < SESSIONS_CACHE_TTL_MS) {
      return sessionsCache.value;
    }
    const scan = typeof options.scanSessions === 'function'
      ? options.scanSessions()
      : scanCliSessions({ stateDir, agCliDir, agDir: options.agDir, homeDir });
    if (!scan?.ok) {
      throw new CliAccountError('SESSIONS_UNAVAILABLE', scan?.error || 'CLI 会话暂不可用。', 500);
    }
    if (useCache) sessionsCache = { at: Date.now(), value: scan };
    return scan;
  }

  function getSessionDetailInfo(sessionId, source = 'cli') {
    const cleanId = typeof sessionId === 'string' ? sessionId.trim() : '';
    if (!/^[a-zA-Z0-9._-]{4,128}$/.test(cleanId) || cleanId.includes('..')) {
      throw new CliAccountError('INVALID_SESSION_ID', '会话 ID 格式无效。', 400);
    }
    const cleanSource = source === 'desktop' ? 'desktop' : 'cli';
    const detail = typeof options.getSessionDetail === 'function'
      ? options.getSessionDetail({ sessionId: cleanId, source: cleanSource })
      : readCliSessionDetail({ sessionId: cleanId, source: cleanSource, stateDir, agCliDir, agDir: options.agDir, homeDir });
    if (!detail?.ok) {
      const status = detail?.code === 'SESSION_NOT_FOUND' ? 404 : 400;
      throw new CliAccountError(detail?.code || 'SESSION_NOT_FOUND', detail?.error || '未找到该会话的详情记录。', status);
    }
    const tl = detail.timeline && typeof detail.timeline === 'object' ? detail.timeline : null;
    const turns = Array.isArray(tl?.turns) ? tl.turns.slice(-200).map(turn => ({
      turnIndex: Number(turn.turnIndex) || 0,
      createdAt: turn.created_at || (turn.timestamp ? new Date(turn.timestamp).toISOString() : null),
      preview: typeof turn.preview === 'string' ? turn.preview.slice(0, 240) : '',
      callCount: Number(turn.callCount) || 0,
      errorCount: Number(turn.errorCount) || 0,
      inputTokens: Number(turn.inputTokens) || 0,
      cacheReadTokens: Number(turn.cacheReadTokens) || 0,
      outputTokens: Number(turn.outputTokens) || 0,
      totalTokens: Number(turn.totalTokens) || 0,
      peakContextTokens: Number(turn.peakContextTokens) || 0
    })) : [];
    return {
      ok: true,
      sessionId: detail.sessionId,
      shortId: detail.shortId,
      source: detail.source || cleanSource,
      titlePreview: typeof detail.titlePreview === 'string' ? detail.titlePreview.slice(0, 240) : '',
      cwd: detail.cwd || null,
      model: detail.model || null,
      modelLabel: detail.modelLabel || detail.model || null,
      status: detail.status || 'stale',
      hasTranscript: Boolean(detail.hasTranscript),
      contextUsedTokens: detail.contextUsedTokens ?? null,
      contextLimitTokens: detail.contextLimitTokens ?? null,
      contextLimitSource: detail.contextLimitSource || null,
      contextPercent: detail.contextPercent ?? null,
      sessionTotalTokens: Number(detail.sessionTotalTokens) || 0,
      sessionInputTokens: Number(detail.sessionInputTokens) || 0,
      sessionCacheTokens: Number(detail.sessionCacheTokens) || 0,
      sessionOutputTokens: Number(detail.sessionOutputTokens) || 0,
      cacheHitRate: detail.cacheHitRate ?? null,
      turnCount: Number(detail.turnCount) || turns.length,
      stepCount: Number(detail.stepCount) || 0,
      requestCount: Number(detail.requestCount) || 0,
      speedTokPerSec: detail.speedTokPerSec ?? null,
      lastActiveAt: detail.lastActiveAt || null,
      modelBreakdown: Array.isArray(detail.modelBreakdown) ? detail.modelBreakdown.slice(0, 24) : [],
      timingSummary: tl?.timingSummary || null,
      fileActivitySummary: tl?.fileActivitySummary || null,
      commandSummary: tl?.commandSummary || null,
      agentFleetSummary: tl?.agentFleetSummary || null,
      turns
    };
  }

  async function exportSession(input = {}) {
    const cleanId = typeof input?.sessionId === 'string'
      ? input.sessionId.trim()
      : (typeof input?.conversationId === 'string' ? input.conversationId.trim() : '');
    if (!isValidConversationId(cleanId)) {
      throw new CliAccountError('INVALID_SESSION_ID', '无效的会话 ID。', 400);
    }
    const rawFormat = String(input?.format || 'md').trim().toLowerCase();
    const format = rawFormat === 'html' ? 'html' : (rawFormat === 'md' || rawFormat === 'markdown' ? 'md' : null);
    if (!format) {
      throw new CliAccountError('INVALID_FORMAT', '导出格式仅支持 Markdown (md) 或 HTML。', 400);
    }
    const maxTurn = input?.maxTurn != null && input.maxTurn !== '' ? Number(input.maxTurn) : null;
    if (maxTurn !== null && (!Number.isInteger(maxTurn) || maxTurn < 1 || maxTurn > 10000)) {
      throw new CliAccountError('INVALID_MAX_TURN', '导出轮次范围必须是正整数。', 400);
    }
    const exporter = typeof options.exportSession === 'function' ? options.exportSession : exportSessionTranscriptAsync;
    const out = await exporter({
      conversationId: cleanId,
      format,
      includeThinking: input?.includeThinking === true,
      includeTools: input?.includeTools === true,
      maxTurn,
      returnContent: true
    }, {
      appDataDir: agCliDir,
      extraDirs: [preferencesDir]
    });
    if (!out?.ok) {
      const status = out?.code === 'TRANSCRIPT_NOT_FOUND' ? 404 : 400;
      throw new CliAccountError(out?.code || 'EXPORT_FAILED', out?.error || '会话导出失败。', status);
    }
    return {
      ok: true,
      format: out.format,
      suggestedFilename: out.suggestedFilename,
      byteLength: out.byteLength,
      totalTurns: out.totalTurns,
      exportedTurns: out.exportedTurns,
      content: out.content
    };
  }

  function readCliSettings() {
    let parsed = {};
    try {
      parsed = JSON.parse(fs.readFileSync(cliSettingsPath, 'utf8').replace(/^\uFEFF/, ''));
    } catch (err) {
      if (err?.code !== 'ENOENT') {
        throw new CliAccountError('INVALID_CLI_SETTINGS', 'agy settings.json 无法解析，已保留原文件。', 500);
      }
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new CliAccountError('INVALID_CLI_SETTINGS', 'agy settings.json 顶层必须是 JSON 对象。', 500);
    }
    return parsed;
  }

  function sanitizeCliSettings(settings = readCliSettings()) {
    const trustedWorkspaces = Array.isArray(settings.trustedWorkspaces)
      ? settings.trustedWorkspaces.filter(v => typeof v === 'string' && v.trim()).slice(0, 50)
      : [];
    return {
      ok: true,
      settingsPath: cliSettingsPath,
      model: typeof settings.model === 'string' ? settings.model : null,
      agentMode: VALID_AGENT_MODES.has(settings.agentMode) ? settings.agentMode : null,
      contextWindow: typeof settings.contextWindow === 'string' || Number.isFinite(settings.contextWindow)
        ? String(settings.contextWindow)
        : null,
      colorScheme: typeof settings.colorScheme === 'string' ? settings.colorScheme : null,
      toolPermission: typeof settings.toolPermission === 'string' ? settings.toolPermission : null,
      artifactReviewPolicy: typeof settings.artifactReviewPolicy === 'string' ? settings.artifactReviewPolicy : null,
      allowNonWorkspaceAccess: typeof settings.allowNonWorkspaceAccess === 'boolean' ? settings.allowNonWorkspaceAccess : null,
      trustedWorkspaceCount: trustedWorkspaces.length,
      trustedWorkspaces,
      statusLineConfigured: Boolean(settings.statusLine)
    };
  }

  async function runAgy(args, timeoutMs = DEFAULT_AGY_INFO_TIMEOUT_MS, profile = null) {
    if (typeof options.runAgy === 'function') return options.runAgy(args, profile);
    const executable = cliExecutable();
    try {
      const result = await execAgyFile(executable, args, {
        cwd: profile?.home || homeDir,
        env: effectiveCliEnv(profile),
        encoding: 'utf8',
        timeout: timeoutMs,
        maxBuffer: 1024 * 1024,
        windowsHide: true
      });
      return String(result.stdout || result.stderr || '');
    } catch (err) {
      throw new CliAccountError('AGY_COMMAND_FAILED', 'agy 命令未完成，请检查登录、版本和网络连接。', 502);
    }
  }

  function parseModelsOutput(raw) {
    const models = [];
    const seen = new Set();
    for (const line of String(raw || '').split(/\r?\n/)) {
      const match = line.trim().match(/^([^\t]+)\t(.+)$/);
      if (!match) continue;
      const id = match[1].trim();
      const label = match[2].trim();
      if (!id || !label || id.length > 160 || label.length > 160 || seen.has(id)) continue;
      seen.add(id);
      const budget = resolveCliModelContextBudget([id, label], {
        stateDir: preferencesDir,
        agCliDir,
        agDir: preferencesDir,
        homeDir,
        cliSettingsPath
      });
      models.push({
        id,
        label,
        vendor: /^claude-/i.test(id) ? 'Anthropic' : /^gemini-/i.test(id) ? 'Google' : /^gpt-/i.test(id) ? 'OpenAI' : '其他',
        contextLimitTokens: budget.limitTokens,
        contextLimitSource: budget.budgetSource,
        contextPreference: budget.preference || null
      });
    }
    return models;
  }

  async function fetchModelsRaw(forceRefresh = false) {
    const canCache = typeof options.runAgy !== 'function';
    if (canCache && !forceRefresh && modelsRawCache && Date.now() - modelsRawCache.at < MODELS_CACHE_TTL_MS) {
      return modelsRawCache.raw;
    }
    if (canCache && modelsInFlight) return modelsInFlight;
    const task = runAgy(['models'], 25000).then(raw => {
      if (canCache) modelsRawCache = { at: Date.now(), raw };
      return raw;
    });
    if (canCache) {
      modelsInFlight = task;
      task.finally(() => { if (modelsInFlight === task) modelsInFlight = null; }).catch(() => {});
    }
    return task;
  }

  async function getModels(opts = {}) {
    const models = parseModelsOutput(await fetchModelsRaw(opts?.refresh === true));
    return {
      ok: true,
      models,
      current: sanitizeCliSettings(),
      updatedAt: new Date(now()).toISOString()
    };
  }

  /** Writes the default model and/or execution mode; a field left out keeps its current value. */
  async function updateConfig(input = {}) {
    const nextModel = typeof input.model === 'string' ? input.model.trim() : '';
    const nextMode = typeof input.agentMode === 'string' ? input.agentMode.trim() : '';
    if (!nextModel && !nextMode) {
      throw new CliAccountError('INVALID_MODEL', '请选择有效的默认模型。', 400);
    }
    if (nextModel.length > 160) {
      throw new CliAccountError('INVALID_MODEL', '请选择有效的默认模型。', 400);
    }
    if (nextMode && !VALID_AGENT_MODES.has(nextMode)) {
      throw new CliAccountError('INVALID_AGENT_MODE', '执行模式必须是 accept-edits、auto 或 plan。', 400);
    }
    let selected = null;
    if (nextModel) {
      // The model catalog comes from a network call; read it before taking the settings queue.
      const catalog = parseModelsOutput(await fetchModelsRaw(false));
      selected = catalog.find(item => item.id === nextModel || item.label === nextModel);
      if (!selected) throw new CliAccountError('MODEL_NOT_FOUND', '该模型不在 agy 当前可用列表中。', 400);
    }
    return enqueueSettings(() => {
      const settings = readCliSettings();
      if (selected) settings.model = selected.label;
      if (nextMode) settings.agentMode = nextMode;
      atomicWritePrivateJson(cliSettingsPath, settings);
      return sanitizeCliSettings(settings);
    });
  }

  function updateTerminalPreferences(input) {
    return enqueueSettings(() => {
      const settings = readCliSettings();
      if (!input || !Object.keys(input).length || Object.keys(input).some(key => !['contextWindow','allowNonWorkspaceAccess'].includes(key))) {
        throw new CliAccountError('INVALID_SETTINGS', '请选择可编辑的终端设置。');
      }
      if (Object.hasOwn(input, 'contextWindow')) {
        const value = input.contextWindow;
        if (value === '') delete settings.contextWindow;
        else if (typeof value === 'string' && value.length < 24 && Number.isSafeInteger(parseCliWindowString(value)) && parseCliWindowString(value) > 0) settings.contextWindow = value.trim();
        else throw new CliAccountError('INVALID_WINDOW', '上下文窗口须为正整数或 K/M 值。');
      }
      if (Object.hasOwn(input, 'allowNonWorkspaceAccess')) {
        if (input.allowNonWorkspaceAccess === null) delete settings.allowNonWorkspaceAccess;
        else if (typeof input.allowNonWorkspaceAccess === 'boolean') settings.allowNonWorkspaceAccess = input.allowNonWorkspaceAccess;
        else throw new CliAccountError('INVALID_SETTINGS', '工作区访问选项无效。');
      }
      atomicWritePrivateJson(cliSettingsPath, settings);
      return sanitizeCliSettings(settings);
    });
  }

  function updateContextPreference(input = {}) {
    return enqueueSettings(async () => {
      const model = typeof input.model === 'string' ? input.model.trim() : '';
      const mode = typeof input.mode === 'string' ? input.mode.trim() : 'fixed';
      const clear = Boolean(input.clear);
      if (!/^[\w][\w.:+-]{0,159}$/.test(model) || ['constructor','prototype','__proto__'].includes(model)) throw new CliAccountError('INVALID_MODEL', '请选择要配置的模型。', 400);
      if (!clear && !['default', 'dynamic', 'fixed'].includes(mode)) {
        throw new CliAccountError('INVALID_CONTEXT_MODE', '上下文模式必须是默认、动态或固定。', 400);
      }
      const result = saveCliModelContextPreference({
        model,
        mode,
        limitTokens: input.limitTokens,
        clear,
        syncCliSettings: false,
        stateDir: preferencesDir,
        agCliDir,
        homeDir
      });
      if (!result?.ok) throw new CliAccountError('CONTEXT_SAVE_FAILED', result?.error || '上下文偏好保存失败。', 400);
      return result;
    });
  }

  async function getRuntime() {
    const adapter = typeof options.getAdapterStatus === 'function'
      ? options.getAdapterStatus()
      : statusCliAdapter({ homeDir, stateDir, agDir: options.agDir, settingsPath: cliSettingsPath });
    const executable = resolveCliExecutable(options.cliPath, { homeDir, stateDir, agDir: options.agDir });
    let version = null;
    const canCacheVer = typeof options.runAgy !== 'function';
    if (canCacheVer && versionCache && Date.now() - versionCache.at < VERSION_CACHE_TTL_MS) {
      version = versionCache.value;
    } else {
      try {
        version = (await runAgy(['--version'], 10000)).trim().split(/\r?\n/).filter(Boolean).pop() || null;
        if (canCacheVer && version) versionCache = { at: Date.now(), value: version };
      } catch {}
    }
    return {
      ok: true,
      version,
      executable: executable?.cliPath || null,
      executableResolved: Boolean(executable?.ok),
      processes: await snapshotProcessesAsync(),
      adapter: {
        isAdapted: Boolean(adapter?.isAdapted),
        backupExists: Boolean(adapter?.backupExists),
        statusLineConfigured: Boolean(adapter?.statusLineConfigured),
        proxyScript: adapter?.proxyScript || null,
        chain: Array.isArray(adapter?.chainInfo?.chain) ? adapter.chainInfo.chain : []
      },
      checkedAt: new Date(now()).toISOString()
    };
  }

  async function signOut() {
    return enqueueToken(async () => {
      if (snapshotProcesses({ fresh: true }).length) throw new CliAccountError('AGY_RUNNING', '请退出运行中的 agy 后再退出登录。', 409);
      const before = readCurrentCredential();
      if (!before) throw new CliAccountError('AGY_LOGIN_REQUIRED', '当前没有可退出的 agy 登录。', 409);
      if (before.hasRefreshToken) {
        await enqueueStore(() => {
          const store = loadStore();
          upsertCredential(store, before);
          saveStore(store);
        });
      }
      await runAgy(['logout']);
      if (readCurrentCredential()) throw new CliAccountError('LOGOUT_UNCONFIRMED', 'agy 尚未清除当前登录。', 409);
      return buildOverview();
    });
  }

  async function getSystemInfo() {
    const runtime = await getRuntime();
    return {
      ok: true,
      panelVersion: DISPLAY_VERSION || PROJECT_VERSION || '1.0.0',
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
      hostname: os.hostname(),
      uptimeSeconds: Math.max(0, Math.round((now() - createdAtMs) / 1000)),
      memory: {
        totalBytes: os.totalmem(),
        freeBytes: os.freemem()
      },
      paths: {
        homeDir,
        stateDir,
        agCliDir,
        cliSettingsPath,
        tokenPath,
        accountStorePath: storePath
      },
      runtime: {
        version: runtime.version,
        executable: runtime.executable
      }
    };
  }

  /** Applies one policy patch to a stored record and returns the next record. */
  function applyPolicyPatch(record, patch = {}) {
    const next = { ...record };
    if (Object.hasOwn(patch, 'disabled')) {
      if (typeof patch.disabled !== 'boolean') throw new CliAccountError('INVALID_POLICY', '启用/停用状态必须为布尔值。', 400);
      next.disabled = patch.disabled;
    }
    if (Object.hasOwn(patch, 'priority')) {
      const p = Number(patch.priority);
      if (!Number.isFinite(p) || p < 1 || p > 100) throw new CliAccountError('INVALID_POLICY', '优先级须在 1 到 100 之间。', 400);
      next.priority = Math.round(p);
    }
    if (Object.hasOwn(patch, 'weight')) {
      const w = Number(patch.weight);
      if (!Number.isFinite(w) || w < 1 || w > 100) throw new CliAccountError('INVALID_POLICY', '权重须在 1 到 100 之间。', 400);
      next.weight = Math.round(w);
    }
    if (Object.hasOwn(patch, 'note')) {
      next.note = typeof patch.note === 'string' ? patch.note.trim().slice(0, 240) : '';
    }
    if (Object.hasOwn(patch, 'name')) {
      next.name = typeof patch.name === 'string' ? patch.name.trim().slice(0, 140) : '';
    }
    if (Object.hasOwn(patch, 'tags')) {
      next.tags = normalizeAccountTags(patch.tags);
    }
    if (patch.clearCooldown === true || patch.cooldownUntilMs === null) {
      delete next.cooldownUntilMs;
      delete next.cooldownReason;
    } else if (patch.cooldownMinutes != null && patch.cooldownMinutes !== '') {
      const mins = Number(patch.cooldownMinutes);
      if (!Number.isFinite(mins) || mins < 1 || mins > 43200) {
        throw new CliAccountError('INVALID_POLICY', '冷却时长须在 1 分钟至 30 天之间。', 400);
      }
      next.cooldownUntilMs = now() + Math.round(mins * 60000);
      next.cooldownReason = typeof patch.cooldownReason === 'string' && patch.cooldownReason.trim()
        ? patch.cooldownReason.trim().slice(0, 160)
        : '手动暂停调度';
    }
    return next;
  }

  function updateAccountPolicy(accountId, patch = {}) {
    return enqueueStore(async () => {
      const store = loadStore();
      const entry = findStoredEntry(store, accountId);
      if (!entry) throw new CliAccountError('ACCOUNT_NOT_FOUND', '找不到这个已保存账号，请先保存后再配置策略。', 404);
      const [email, record] = entry;
      store.accounts[email] = applyPolicyPatch(record, patch);
      saveStore(store);
      return buildOverview();
    });
  }

  /** Checks a saved credential with `agy login --status` in an isolated profile. */
  async function checkCredential(accountId) {
    const cleanId = String(accountId || '').trim();
    const current = readCurrentCredential();
    const entry = findStoredEntry(loadStore(), cleanId);
    const isActive = current?.accountId === cleanId;
    if (!isActive && !entry) throw new CliAccountError('ACCOUNT_NOT_FOUND', '账号不存在。', 404);
    const target = isActive ? current : normalizeCliCredential(entry?.[1]?.credential);
    if (!target || (!isActive && !target.hasRefreshToken)) {
      throw new CliAccountError('ACCOUNT_CREDENTIAL_MISSING', '该账号缺少可验证的登录凭据。', 409);
    }
    const profile = isolatedProfile(target.credential);
    try {
      const statusOut = await runAgy(['login', '--status'], 15000, profile);
      const ok = statusOut.toLowerCase().split(/[\s(),]+/).includes(target.email);
      return { email: target.email, ok, message: ok ? '凭据有效，已核验登录身份。' : ('身份核验未匹配：' + statusOut.trim().slice(0, 120)) };
    } catch (err) {
      return { email: target.email, ok: false, message: err?.message || '独立凭据核验失败，可能需要重新授权。' };
    } finally {
      profile.cleanup();
    }
  }

  function commitVerifyResults(results) {
    return enqueueStore(() => {
      const latest = loadStore();
      let changed = false;
      for (const result of results) {
        if (!result || !latest.accounts[result.email]) continue;
        latest.accounts[result.email] = {
          ...latest.accounts[result.email],
          lastVerifiedAtMs: now(),
          lastVerifyOk: result.ok,
          lastVerifyMessage: result.message
        };
        changed = true;
      }
      if (changed) saveStore(latest);
      return buildOverview();
    });
  }

  function verifyAccount(accountId) {
    const key = `verify:${String(accountId || '').trim()}`;
    return dedupeRefresh(key, async () => {
      const result = await checkCredential(accountId);
      const overview = await commitVerifyResults([result]);
      return { ok: true, verified: result.ok, email: result.email, message: result.message, overview };
    });
  }

  function importCredentialJson(payload) {
    return enqueueStore(async () => {
      let candidates = [];
      if (Array.isArray(payload)) candidates = payload;
      else if (Array.isArray(payload?.accounts)) candidates = payload.accounts;
      else if (Array.isArray(payload?.credentials)) candidates = payload.credentials;
      else if (payload && typeof payload === 'object') candidates = [payload.credential || payload];
      if (!candidates.length || candidates.length > 100) {
        throw new CliAccountError('INVALID_CREDENTIAL_JSON', '请提供 1 至 100 条合法的 agy OAuth 凭据 JSON。', 400);
      }
      const store = loadStore();
      let imported = 0;
      let skipped = 0;
      const importedEmails = [];
      for (const item of candidates) {
        const rawCred = item?.credential && typeof item.credential === 'object' ? item.credential : item;
        const norm = normalizeCliCredential(rawCred);
        if (!norm?.hasRefreshToken) { skipped++; continue; }
        upsertCredential(store, norm, {
          ...(typeof item?.name === 'string' && item.name.trim() ? { name: item.name.trim().slice(0, 140) } : {}),
          ...(typeof item?.note === 'string' && item.note.trim() ? { note: item.note.trim().slice(0, 240) } : {}),
          ...(Array.isArray(item?.tags) ? { tags: normalizeAccountTags(item.tags) } : {})
        });
        imported++;
        importedEmails.push(norm.email);
      }
      if (!imported) {
        throw new CliAccountError('INVALID_CREDENTIAL_JSON', '未在 JSON 中找到包含有效邮箱与 refresh_token 的 agy 凭据。', 400);
      }
      saveStore(store);
      return { ...buildOverview(), imported, skipped, importedEmails };
    });
  }

  const BATCH_ACTIONS = ['enable', 'disable', 'clear_cooldown', 'cooldown', 'tag', 'untag', 'refresh', 'verify', 'remove'];

  function batchPatchFor(action, input, record) {
    if (action === 'enable') return { disabled: false };
    if (action === 'disable') return { disabled: true };
    if (action === 'clear_cooldown') return { clearCooldown: true };
    if (action === 'cooldown') {
      return { cooldownMinutes: Number(input.cooldownMinutes) || 60, cooldownReason: input.reason || '批量冷却' };
    }
    const tag = String(input.tag || '').trim();
    if (!tag) throw new CliAccountError('INVALID_POLICY', '请填写标签。', 400);
    if (action === 'tag') return { tags: [...(record.tags || []), tag] };
    return { tags: (record.tags || []).filter(item => String(item).toLowerCase() !== tag.toLowerCase()) };
  }

  /**
   * Policy edits and removals are applied in one store transaction; quota reads
   * and credential checks run a few at a time in isolated profiles.
   */
  async function batchAccountsAction(input = {}) {
    const action = String(input?.action || '').trim();
    const ids = Array.isArray(input?.accountIds)
      ? [...new Set(input.accountIds.map(v => String(v || '').trim()).filter(Boolean))].slice(0, 100)
      : [];
    if (!BATCH_ACTIONS.includes(action)) {
      throw new CliAccountError('INVALID_BATCH_ACTION', '不支持的批量操作类型。', 400);
    }
    if (!ids.length) {
      throw new CliAccountError('INVALID_SELECTION', '请先勾选至少一个账号。', 400);
    }
    let results;
    let overview = null;
    if (action === 'refresh') {
      results = await mapWithConcurrency(ids, 3, async (id) => {
        try { await refreshAccount(id); return { accountId: id, ok: true }; }
        catch (err) { return { accountId: id, ok: false, error: err?.message || '操作失败' }; }
      });
    } else if (action === 'verify') {
      const checks = await mapWithConcurrency(ids, 3, async (id) => {
        try { return { accountId: id, result: await checkCredential(id) }; }
        catch (err) { return { accountId: id, error: err?.message || '操作失败' }; }
      });
      overview = await commitVerifyResults(checks.map(row => row.result).filter(Boolean));
      results = checks.map(row => row.result
        ? { accountId: row.accountId, ok: row.result.ok, ...(row.result.ok ? {} : { error: row.result.message }) }
        : { accountId: row.accountId, ok: false, error: row.error });
    } else {
      results = await enqueueStore(() => {
        const store = loadStore();
        const current = readCurrentCredential();
        const rows = [];
        let changed = false;
        for (const id of ids) {
          try {
            const entry = findStoredEntry(store, id);
            if (!entry) throw new CliAccountError('ACCOUNT_NOT_FOUND', '找不到这个已保存账号。', 404);
            const [email, record] = entry;
            if (action === 'remove') {
              if (current?.email === email) throw new CliAccountError('ACTIVE_ACCOUNT', '当前登录账号不能移除，请先切换账号。', 409);
              delete store.accounts[email];
            } else {
              store.accounts[email] = applyPolicyPatch(record, batchPatchFor(action, input, record));
            }
            changed = true;
            rows.push({ accountId: id, ok: true });
          } catch (err) {
            rows.push({ accountId: id, ok: false, error: err?.message || '操作失败' });
          }
        }
        if (changed) saveStore(store);
        return rows;
      });
    }
    const succeeded = results.filter(r => r.ok).length;
    return {
      ok: true,
      action,
      total: ids.length,
      succeeded,
      failed: ids.length - succeeded,
      results,
      overview: overview || buildOverview()
    };
  }

  function getQuotaFleet(precomputed = null) {
    const nowMs = now();
    const ov = precomputed && Array.isArray(precomputed.accounts) ? precomputed : buildOverview();
    const accounts = ov.accounts || [];
    const counts = { total: accounts.length, enabled: 0, disabled: 0, healthy: 0, warning: 0, exhausted: 0, cooldown: 0, unknown: 0 };
    const sums = { g5: [], g7: [], p5: [], p7: [] };
    const lanes = [];
    let nextReset = null;

    for (const acc of accounts) {
      if (acc.disabled) counts.disabled++; else counts.enabled++;
      if (acc.healthState !== 'disabled' && Object.hasOwn(counts, acc.healthState)) counts[acc.healthState]++;
      const sb = acc.scoreBreakdown || {};
      if (!acc.disabled) {
        if (sb.gemini5h != null) sums.g5.push(sb.gemini5h);
        if (sb.gemini7d != null) sums.g7.push(sb.gemini7d);
        if (sb.thirdParty5h != null) sums.p5.push(sb.thirdParty5h);
        if (sb.thirdParty7d != null) sums.p7.push(sb.thirdParty7d);
      }
      const resets = [];
      for (const group of acc.quota?.groups || []) {
        const gName = String(group?.name || '额度组');
        const poolKey = quotaPoolOf(gName);
        const pool = poolKey === 'gemini' ? 'Gemini' : poolKey === 'thirdParty' ? 'Claude / GPT' : gName;
        for (const b of group?.buckets || []) {
          const resetAtMs = b.resetTime ? Date.parse(b.resetTime) : null;
          if (!resetAtMs || !Number.isFinite(resetAtMs)) continue;
          const wk = inferQuotaWindowKey(b);
          const item = {
            pool,
            windowKey: wk,
            label: `${pool} ${wk === '5h' ? '5H' : wk === '7d' ? '7D' : (b.name || '窗口')}`,
            resetTime: b.resetTime,
            resetAtMs,
            remainingFraction: b.remainingFraction,
            effectiveFraction: b.effectiveFraction,
            blockedByWeekly: Boolean(b.blockedByWeekly)
          };
          resets.push(item);
          if (resetAtMs > nowMs && (!nextReset || resetAtMs < nextReset.resetAtMs)) {
            nextReset = { ...item, accountId: acc.accountId, email: acc.email, maskedEmail: acc.maskedEmail };
          }
        }
      }
      resets.sort((a, b) => a.resetAtMs - b.resetAtMs);
      lanes.push({
        accountId: acc.accountId,
        email: acc.email,
        maskedEmail: acc.maskedEmail,
        isActive: acc.isActive,
        disabled: acc.disabled,
        healthState: acc.healthState,
        effectiveScore: acc.effectiveScore,
        resets
      });
    }

    const avg = arr => arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 1000) / 10 : null;
    const candidates = accounts
      .filter(a => a.hasCredential && !a.disabled && !a.inCooldown && a.effectiveScore > 0)
      .sort((a, b) => b.effectiveScore - a.effectiveScore || b.priority - a.priority || b.weight - a.weight);
    const best = candidates[0] || null;

    return {
      ok: true,
      generatedAt: new Date(nowMs).toISOString(),
      summary: {
        ...counts,
        avgGemini5hPct: avg(sums.g5),
        avgGemini7dPct: avg(sums.g7),
        avg3p5hPct: avg(sums.p5),
        avg3p7dPct: avg(sums.p7)
      },
      recommendation: best ? {
        accountId: best.accountId,
        email: best.email,
        maskedEmail: best.maskedEmail,
        isActive: best.isActive,
        effectiveScore: best.effectiveScore,
        reason: best.isActive ? '当前登录账号综合可用度最高' : `推荐切换：综合评分 ${best.effectiveScore} 分（优先级 ${best.priority}）`
      } : null,
      nextReset,
      lanes
    };
  }

  async function getLiveTelemetry(opts = {}) {
    const windowMinutes = [60, 180, 720, 1440, 10080].includes(Number(opts.windowMinutes))
      ? Number(opts.windowMinutes) : 180;
    const nowMs = now();
    const history = typeof options.queryUsage === 'function' ? null : await fetchSharedHistory(opts.refresh === true);
    const rawLogs = Array.isArray(history?.recentRequestLogs) ? history.recentRequestLogs : [];
    const speedRecs = Array.isArray(history?.speedRecords) ? history.speedRecords : [];

    // 决定分桶粒度：60m->12×5m, 180m->18×10m, 720m->24×30m, 1440m->24×1h, 10080m->14×12h
    const bucketCount = windowMinutes === 60 ? 12 : windowMinutes === 180 ? 18 : windowMinutes === 10080 ? 14 : 24;
    const bucketMs = (windowMinutes * 60000) / bucketCount;
    const startMs = nowMs - windowMinutes * 60000;
    const pad = x => String(x).padStart(2, '0');
    const fmtLabel = (ms) => {
      const d = new Date(ms);
      return windowMinutes >= 10080
        ? `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:00`
        : `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };

    const buckets = Array.from({ length: bucketCount }, (_, i) => {
      const bStart = startMs + i * bucketMs;
      return {
        index: i,
        startMs: bStart,
        endMs: bStart + bucketMs,
        label: fmtLabel(bStart),
        requests: 0,
        success: 0,
        error: 0,
        totalTokens: 0,
        inputTokens: 0,
        cacheTokens: 0,
        outputTokens: 0,
        costUSD: 0,
        _tpsSum: 0,
        _tpsN: 0,
        _ttftSum: 0,
        _ttftN: 0
      };
    });

    const costByCallId = new Map();
    for (const r of rawLogs) {
      if (r?.callId && Number.isFinite(Number(r.costUSD))) costByCallId.set(r.callId, Number(r.costUSD));
    }
    const sourcePool = speedRecs.length > rawLogs.length ? speedRecs : rawLogs;
    let winRequests = 0;
    let winErrors = 0;
    let winTokens = 0;
    let winInput = 0;
    let winCache = 0;
    let winCost = 0;
    let tpsSum = 0; let tpsN = 0;
    let ttftSum = 0; let ttftN = 0;

    for (const rec of sourcePool) {
      const ts = Number(rec?.timestamp || (rec?.created_at ? Date.parse(rec.created_at) : 0));
      if (!Number.isFinite(ts) || ts < startMs || ts > nowMs + 60000) continue;
      const idx = Math.max(0, Math.min(bucketCount - 1, Math.floor((ts - startMs) / bucketMs)));
      const b = buckets[idx];
      const tot = Number(rec.totalTokens || 0);
      const inp = Number(rec.inputTokens || 0);
      const cap = Number(rec.cacheReadTokens ?? rec.cacheTokens ?? 0);
      const out = Number(rec.outputTokens || 0);
      const isErr = String(rec.outcomeStatus || rec.status || '').toLowerCase() === 'error' || Boolean(rec.error);
      b.requests++;
      if (isErr) { b.error++; winErrors++; } else b.success++;
      b.totalTokens += tot;
      b.inputTokens += inp;
      b.cacheTokens += cap;
      b.outputTokens += out;
      const callCost = Number.isFinite(Number(rec.costUSD)) ? Number(rec.costUSD) : costByCallId.get(rec.callId);
      if (Number.isFinite(callCost)) { b.costUSD += callCost; winCost += callCost; }
      const tps = Number(rec.streamingTps ?? rec.tps);
      if (Number.isFinite(tps) && tps > 0 && tps < 5000) { b._tpsSum += tps; b._tpsN++; tpsSum += tps; tpsN++; }
      const ttft = Number(rec.ttftSec);
      if (Number.isFinite(ttft) && ttft >= 0 && ttft < 600) { b._ttftSum += ttft; b._ttftN++; ttftSum += ttft; ttftN++; }
      winRequests++;
      winTokens += tot;
      winInput += inp;
      winCache += cap;
    }

    // 如果近期窗口内没有请求日志但存在按日统计，用每日数据生成平稳回退用于 LiveWire
    const cleanBuckets = buckets.map(b => ({
      index: b.index,
      startMs: b.startMs,
      endMs: b.endMs,
      label: b.label,
      requests: b.requests,
      success: b.success,
      error: b.error,
      totalTokens: b.totalTokens,
      inputTokens: b.inputTokens,
      cacheTokens: b.cacheTokens,
      outputTokens: b.outputTokens,
      costUSD: Number(b.costUSD.toFixed(4)),
      avgTps: b._tpsN > 0 ? Number((b._tpsSum / b._tpsN).toFixed(1)) : null,
      avgTtftSec: b._ttftN > 0 ? Number((b._ttftSum / b._ttftN).toFixed(2)) : null
    }));

    const recentRequests = rawLogs
      .slice()
      .sort((a, b) => Number(b.timestamp || 0) - Number(a.timestamp || 0))
      .slice(0, 80)
      .map(r => ({
        callId: r.callId || '',
        sessionId: r.cascadeId || '',
        sessionTitle: typeof r.sessionTitle === 'string' ? r.sessionTitle.slice(0, 140) : '',
        stepIndex: r.stepIndex ?? null,
        createdAt: r.created_at || (r.timestamp ? new Date(r.timestamp).toISOString() : null),
        timestamp: Number(r.timestamp || 0) || null,
        source: r.source || 'cli',
        agentRole: r.agentRole || 'main',
        modelLabel: r.modelLabel || r.model || '未知模型',
        inputTokens: Number(r.inputTokens || 0),
        cacheReadTokens: Number(r.cacheReadTokens || 0),
        outputTokens: Number(r.outputTokens || 0),
        totalTokens: Number(r.totalTokens || 0),
        cacheReadPct: r.cacheReadPct != null ? Number(r.cacheReadPct) : null,
        costUSD: Number.isFinite(Number(r.costUSD)) ? Number(Number(r.costUSD).toFixed(5)) : null,
        ttftSec: Number.isFinite(Number(r.ttftSec)) ? Number(Number(r.ttftSec).toFixed(2)) : null,
        streamingSec: Number.isFinite(Number(r.streamingSec)) ? Number(Number(r.streamingSec).toFixed(2)) : null,
        durationSec: Number.isFinite(Number(r.durationSec)) ? Number(Number(r.durationSec).toFixed(2)) : null,
        tps: Number.isFinite(Number(r.streamingTps ?? r.tps)) ? Number(Number(r.streamingTps ?? r.tps).toFixed(1)) : null,
        outcomeStatus: r.outcomeStatus || r.status || 'final',
        error: typeof r.error === 'string' ? r.error.slice(0, 200) : null
      }));

    // 同步最近活跃会话作为实时在途状态
    let activeSessions = [];
    try {
      const scan = getSessions();
      activeSessions = (scan.sessions || []).filter(s => s.status === 'active' || s.status === 'started').slice(0, 10);
    } catch {}
    const processes = await snapshotProcessesAsync();

    return {
      ok: true,
      windowMinutes,
      generatedAt: new Date(nowMs).toISOString(),
      summary: {
        requests: winRequests,
        errors: winErrors,
        successRatePct: winRequests > 0 ? Number((((winRequests - winErrors) / winRequests) * 100).toFixed(1)) : 100,
        totalTokens: winTokens,
        cacheHitPct: (winInput + winCache) > 0 ? Number(((winCache / (winInput + winCache)) * 100).toFixed(1)) : null,
        costUSD: Number(winCost.toFixed(4)),
        avgTps: tpsN > 0 ? Number((tpsSum / tpsN).toFixed(1)) : null,
        avgTtftSec: ttftN > 0 ? Number((ttftSum / ttftN).toFixed(2)) : null
      },
      inFlight: {
        activeSessionCount: activeSessions.length,
        processCount: processes.length,
        processes,
        activeSessions: activeSessions.map(s => ({
          sessionId: s.sessionId,
          shortId: s.shortId,
          title: s.title || '',
          cwd: s.cwd || null,
          modelLabel: s.modelLabel || s.model || null,
          contextUsedTokens: s.contextUsedTokens ?? null,
          speedTokPerSec: s.speedTokPerSec ?? null,
          lastActiveAt: s.lastActiveAt || null
        }))
      },
      liveWirePoints: cleanBuckets.map(b => b.totalTokens),
      buckets: cleanBuckets,
      recentRequests
    };
  }

  return {
    stateDir,
    storePath,
    tokenPath,
    agCliDir,
    cliSettingsPath,
    getOverview: () => buildOverview(),
    getOverviewAsync: async () => buildOverview({ processes: await snapshotProcessesAsync() }),
    listProcesses: (opts = {}) => snapshotProcessesAsync(opts),
    previewTools, importTools, copyToLibrary, refreshAccount, startLogin, finishLogin, cancelLogin, loginState,
    close: () => { if (login?.child) cancelLogin(login.id); },
    runAgy, signOut, updateTerminalPreferences,
    updateAccountPolicy,
    verifyAccount,
    importCredentialJson,
    batchAccountsAction,
    getQuotaFleet,
    getLiveTelemetry,
    importCurrentAccount,
    removeAccount,
    switchAccount,
    refreshActiveQuota,
    getUsage,
    getSharedHistory: (forceRefresh = false) => (typeof options.queryUsage === 'function'
      ? Promise.resolve(null)
      : fetchSharedHistory(forceRefresh === true)),
    getSessions,
    getSessionDetail: getSessionDetailInfo,
    exportSession,
    getModels,
    invalidateCaches: () => { versionCache = null; modelsRawCache = null; sessionsCache = null; },
    warmCaches: () => {
      if (typeof options.queryUsage !== 'function') void fetchSharedHistory(false).catch(() => {});
      if (typeof options.runAgy !== 'function') void fetchModelsRaw(false).catch(() => {});
    },
    getConfig: () => sanitizeCliSettings(),
    updateConfig,
    updateContextPreference,
    getRuntime,
    getSystemInfo
  };
}

module.exports = {
  CLI_ACCOUNTS_STORE_VERSION,
  QUOTA_WINDOW_DEFS,
  CliAccountError,
  atomicWritePrivateJson,
  normalizeCliCredential,
  annotateQuotaGroups,
  inferQuotaWindowKey,
  quotaPoolOf,
  extractQuotaWindows,
  parseAgyUsageEnvelope,
  listRunningAgyProcesses,
  listRunningAgyProcessesAsync,
  createCliAccountsManager
};
