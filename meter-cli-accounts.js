'use strict';

/**
 * agy CLI 账号：保存多个 Google 登录、读取官方额度、切换当前登录。
 *
 * 只读写 ~/.gemini/antigravity-cli 下的登录凭据与 settings.json，
 * 不触碰 Antigravity 桌面客户端的数据。
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile, spawn: spawnProcess } = require('child_process');
const { promisify } = require('util');
const { getStateDir } = require('./asar-engine');
const { buildAccountScopeKey, normalizeEmail } = require('./meter-accounts');
const { queryCliUsage } = require('./meter-cli-monitor');
const { collectTokenHistoryAsync } = require('./meter-collector');
const { resolveCliExecutable } = require('./meter-cli-launcher');

const execFileAsync = promisify(execFile);
const CLI_ACCOUNTS_STORE_VERSION = 1;
const DEFAULT_AGY_USAGE_TIMEOUT_MS = 25000;
const DEFAULT_AGY_INFO_TIMEOUT_MS = 12000;
const VALID_AGENT_MODES = new Set(['accept-edits', 'auto', 'plan']);
const REFRESH_CONCURRENCY = 2;
const HISTORY_CACHE_TTL_MS = 120000;
const MODELS_CACHE_TTL_MS = 300000;
const RUNTIME_CACHE_TTL_MS = 300000;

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
    return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^﻿/, ''));
  } catch (err) {
    if (err?.code === 'ENOENT') return fallback;
    throw new CliAccountError('INVALID_LOCAL_DATA', `本地数据无法解析: ${path.basename(filePath)}`, 500);
  }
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

function readFileHead(filePath, bytes = 2048) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buffer = Buffer.alloc(bytes);
    const read = fs.readSync(fd, buffer, 0, bytes, 0);
    return buffer.subarray(0, read).toString('utf8');
  } finally {
    fs.closeSync(fd);
  }
}

// ===== 登录凭据 =====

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
    token_type: typeof rawToken.token_type === 'string' && rawToken.token_type.trim() ? rawToken.token_type.trim() : 'Bearer',
    refresh_token: refreshToken
  };
  if (typeof rawToken.expiry === 'string' && rawToken.expiry.trim()) token.expiry = rawToken.expiry.trim();
  if (Number.isFinite(Number(rawToken.expires_in))) token.expires_in = Number(rawToken.expires_in);

  const credential = { token, auth_method: 'consumer', id_token_email: email };
  if (typeof rawCredential.id_token === 'string' && rawCredential.id_token) credential.id_token = rawCredential.id_token;
  if (typeof rawCredential.writer_id === 'string' && rawCredential.writer_id) credential.writer_id = rawCredential.writer_id;

  return {
    email,
    accountId: buildAccountScopeKey(email),
    credential,
    hasRefreshToken: Boolean(refreshToken),
    expiresAt: typeof token.expiry === 'string' ? token.expiry : null
  };
}

// ===== 额度：两个额度池（Gemini、Claude/GPT），各有 5 小时和 7 天两个窗口 =====

const WEEKLY_SUPPRESS_PATTERN = /hit your weekly limit|5-hour limit does not currently apply|weekly limit.*does not.*apply/i;

const QUOTA_WINDOW_DEFS = Object.freeze([
  Object.freeze({ key: 'gemini5h', pool: 'gemini', win: '5h', label: 'Gemini 5H' }),
  Object.freeze({ key: 'gemini7d', pool: 'gemini', win: '7d', label: 'Gemini 7D' }),
  Object.freeze({ key: 'thirdParty5h', pool: 'thirdParty', win: '5h', label: 'Claude/GPT 5H' }),
  Object.freeze({ key: 'thirdParty7d', pool: 'thirdParty', win: '7d', label: 'Claude/GPT 7D' })
]);
const QUOTA_POOLS = Object.freeze(['gemini', 'thirdParty']);

function normalizeQuotaText(raw, maxLength = 160) {
  return typeof raw === 'string' ? raw.trim().slice(0, maxLength) : '';
}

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

/** The pool a model draws from: Claude and GPT models use the third-party pool. */
function modelPool(model) {
  return /claude|gpt|\bo\d/i.test(String(model || '')) ? 'thirdParty' : 'gemini';
}

function finiteFraction(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Marks 5H buckets that a used-up weekly limit overrides, so they count as empty. */
function annotateQuotaGroups(groups) {
  if (!Array.isArray(groups)) return [];
  return groups.map((group) => {
    const rawBuckets = Array.isArray(group?.buckets) ? group.buckets : [];
    const weeklyExhausted = rawBuckets.some(bucket =>
      inferQuotaWindowKey(bucket) === '7d'
      && finiteFraction(bucket?.remainingFraction) !== null
      && Number(bucket.remainingFraction) <= 0);
    const buckets = rawBuckets.map((bucket) => {
      const windowKey = inferQuotaWindowKey(bucket);
      const frac = finiteFraction(bucket?.remainingFraction);
      const clamped = frac === null ? null : Math.max(0, Math.min(1, frac));
      const blockedByWeekly = Boolean(windowKey === '5h'
        && (weeklyExhausted || WEEKLY_SUPPRESS_PATTERN.test(String(bucket?.description || ''))));
      return { ...bucket, windowKey, remainingFraction: clamped, blockedByWeekly, effectiveFraction: blockedByWeekly ? 0 : clamped };
    });
    return { ...group, weeklyExhausted, buckets };
  });
}

/** The four windows of an account; each keeps its lowest effective fraction and that bucket's reset time. */
function extractQuotaWindows(groups) {
  const windows = { gemini5h: null, gemini7d: null, thirdParty5h: null, thirdParty7d: null };
  for (const group of annotateQuotaGroups(groups)) {
    const pool = quotaPoolOf(group?.name);
    if (!pool) continue;
    for (const bucket of group.buckets) {
      const frac = finiteFraction(bucket.effectiveFraction);
      if (frac === null || (bucket.windowKey !== '5h' && bucket.windowKey !== '7d')) continue;
      const key = pool + bucket.windowKey;
      const resetMs = bucket.resetTime ? Date.parse(bucket.resetTime) : NaN;
      if (!windows[key] || frac < windows[key].frac) {
        windows[key] = {
          frac,
          resetAtMs: Number.isFinite(resetMs) ? resetMs : null,
          ...(bucket.blockedByWeekly ? { blockedByWeekly: true } : {})
        };
      }
    }
  }
  return windows;
}

/**
 * What a pool can still serve: the lower of its two windows, with the reset
 * time of the window that limits it. On a tie the 7D window limits longer.
 * With nowMs, a window whose reset time has passed counts as full again and
 * the result is marked `estimated` until the next quota read confirms it.
 */
function poolAvailability(windows, pool, nowMs = null) {
  const read = (row) => {
    if (!row) return null;
    const reset = Boolean(nowMs && row.resetAtMs && row.resetAtMs <= nowMs && row.frac < 1);
    return { frac: reset ? 1 : row.frac, resetAtMs: reset ? null : (row.resetAtMs || null), reset };
  };
  const w5 = read(windows?.[`${pool}5h`]);
  const w7 = read(windows?.[`${pool}7d`]);
  if (!w5 && !w7) return null;
  const limiting = w5 && w7 ? (w5.frac < w7.frac ? '5h' : '7d') : (w5 ? '5h' : '7d');
  const row = limiting === '5h' ? w5 : w7;
  return { frac: row.frac, resetAtMs: row.resetAtMs, window: limiting, estimated: Boolean(w5?.reset || w7?.reset) };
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
  return annotateQuotaGroups(groups.map(group => ({
    name: normalizeQuotaText(group?.name) || '额度组',
    description: normalizeQuotaText(group?.description, 240),
    buckets: (Array.isArray(group?.buckets) ? group.buckets : []).map(bucket => ({
      id: normalizeQuotaText(bucket?.id || bucket?.bucket_id, 80),
      name: normalizeQuotaText(bucket?.name) || normalizeQuotaText(bucket?.window) || '额度',
      description: normalizeQuotaText(bucket?.description, 240),
      window: normalizeQuotaText(bucket?.window, 80),
      remainingFraction: finiteFraction(bucket?.remaining_fraction) === null
        ? null : Math.max(0, Math.min(1, Number(bucket.remaining_fraction))),
      remainingAmount: finiteFraction(bucket?.remaining_amount),
      resetTime: typeof bucket?.reset_time === 'string' && Number.isFinite(Date.parse(bucket.reset_time))
        ? new Date(bucket.reset_time).toISOString() : null
    }))
  })));
}

// ===== 账号库 =====

function createEmptyStore() {
  return { version: CLI_ACCOUNTS_STORE_VERSION, accounts: {} };
}

function describeAccount(record, activeEmail, nowMs = Date.now()) {
  const normalized = normalizeCliCredential(record?.credential);
  const email = normalizeEmail(record?.email || normalized?.email || '');
  if (!email) return null;
  const groups = Array.isArray(record?.quota?.groups) ? record.quota.groups : null;
  const windows = extractQuotaWindows(groups);
  const quotaError = record?.quotaError && typeof record.quotaError === 'object' ? {
    code: String(record.quotaError.code || ''),
    message: String(record.quotaError.message || '').slice(0, 200),
    atMs: Number(record.quotaError.atMs) || null
  } : null;
  return {
    accountId: buildAccountScopeKey(email),
    email,
    isActive: Boolean(activeEmail && email === activeEmail),
    saved: Boolean(normalized?.hasRefreshToken),
    // Stores written by earlier versions call this field `disabled`.
    excluded: Boolean(record?.disabled),
    addedAtMs: Number(record?.addedAtMs) || null,
    lastUsedAtMs: Number(record?.lastUsedAtMs) || null,
    quotaUpdatedAtMs: groups ? Number(record.quota.updatedAtMs) || null : null,
    windows,
    pools: { gemini: poolAvailability(windows, 'gemini', nowMs), thirdParty: poolAvailability(windows, 'thirdParty', nowMs) },
    quotaError
  };
}

function createCliAccountsManager(options = {}) {
  const stateDir = options.stateDir || getStateDir();
  const homeDir = options.homeDir || os.homedir();
  const agCliDir = options.agCliDir || process.env.AG_CLI_DIR || path.join(homeDir, '.gemini', 'antigravity-cli');
  const tokenPath = options.tokenPath || path.join(agCliDir, 'antigravity-oauth-token');
  const cliSettingsPath = options.cliSettingsPath || path.join(agCliDir, 'settings.json');
  const storePath = options.storePath || path.join(stateDir, 'cli-accounts-v1.json');
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const queryUsage = typeof options.queryUsage === 'function' ? options.queryUsage : queryCliUsage;
  const cliEnv = { ...(options.env || process.env) };
  if (options.homeDir) { cliEnv.HOME = homeDir; cliEnv.USERPROFILE = homeDir; }
  if (options.agCliDir || options.homeDir || process.env.AG_CLI_DIR) cliEnv.JETSKI_APP_DATA_DIR = agCliDir;

  // storeQueue: every read-modify-write of the account library (file only, short).
  // tokenQueue: everything that writes the live credential or runs agy against it.
  // Quota reads of other accounts run in isolated profiles outside both queues
  // and only commit their result through storeQueue.
  const queues = { store: Promise.resolve(), token: Promise.resolve(), settings: Promise.resolve() };
  const enqueue = (name, fn) => {
    const run = queues[name].then(fn, fn);
    queues[name] = run.catch(() => {});
    return run;
  };
  const enqueueStore = fn => enqueue('store', fn);
  const enqueueToken = fn => enqueue('token', fn);
  const enqueueSettings = fn => enqueue('settings', fn);

  const inFlight = new Map();
  function dedupe(key, fn) {
    if (inFlight.has(key)) return inFlight.get(key);
    const task = Promise.resolve().then(fn);
    inFlight.set(key, task);
    task.finally(() => { if (inFlight.get(key) === task) inFlight.delete(key); }).catch(() => {});
    return task;
  }

  // agy commands this console starts itself (quota reads, logins). They are not
  // user sessions and must not block switching.
  const ownChildPids = new Set();
  let login = null;
  let historyCache = null;
  let historyInFlight = null;
  let modelsCache = null;
  let runtimeCache = null;

  // ----- agy 可执行文件与运行环境 -----

  function agyPaths() {
    const cli = resolveCliExecutable(options.cliPath, { homeDir, stateDir, agDir: options.agDir });
    if (!cli?.ok || !cli.cliPath) throw new CliAccountError('AGY_NOT_FOUND', '未找到 agy 可执行文件。', 503);
    let real = process.platform === 'win32' && cli.exePath ? cli.exePath : cli.cliPath;
    // The installed POSIX adapter starts a terminal-status companion around the
    // real binary. Short commands and background runs use the binary directly.
    const sibling = cli.cliPath + '.real';
    if (process.platform !== 'win32' && fs.existsSync(sibling) && fs.statSync(sibling).isFile()) {
      try {
        const head = readFileHead(cli.cliPath);
        if (head.includes('meter-cli-companion.js') && head.includes(sibling)) real = sibling;
      } catch {}
    }
    return { launch: cli.cliPath, real };
  }

  function baseEnv() {
    // With a file credential present, keep agy on file storage so it never reads
    // a stale desktop keyring entry and overwrites the credential file.
    if (fs.existsSync(tokenPath)) {
      return { ...cliEnv, DBUS_SESSION_BUS_ADDRESS: 'disabled:', SSH_CONNECTION: cliEnv.SSH_CONNECTION || '127.0.0.1 0 127.0.0.1 22' };
    }
    return { ...cliEnv };
  }

  // A second login gets its own home, credential file and keyring marker.
  function isolatedProfile(credential) {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-console-'));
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

  function trackChild(child) {
    const pid = child?.pid;
    if (!pid) return () => {};
    ownChildPids.add(pid);
    return () => ownChildPids.delete(pid);
  }

  async function runAgy(args, timeoutMs = DEFAULT_AGY_INFO_TIMEOUT_MS, profile = null) {
    if (typeof options.runAgy === 'function') return options.runAgy(args, profile);
    const pending = execFileAsync(agyPaths().real, args, {
      cwd: profile?.home || homeDir,
      env: profile?.env || baseEnv(),
      encoding: 'utf8',
      timeout: timeoutMs,
      maxBuffer: 1024 * 1024,
      windowsHide: true
    });
    const release = trackChild(pending.child);
    try {
      const result = await pending;
      return String(result.stdout || result.stderr || '');
    } catch (err) {
      const error = new CliAccountError('AGY_COMMAND_FAILED', 'agy 命令未完成，请检查登录、版本和网络连接。', 502);
      error.output = `${err?.stdout || ''}\n${err?.stderr || ''}`.slice(-2000);
      throw error;
    } finally {
      release();
    }
  }

  async function runUsage(profile = null) {
    if (typeof options.runUsage === 'function') return parseAgyUsageEnvelope(await options.runUsage(profile));
    try {
      return parseAgyUsageEnvelope(await runAgy(['usage', '--json'], Number(options.usageTimeoutMs) || DEFAULT_AGY_USAGE_TIMEOUT_MS, profile));
    } catch (err) {
      if (err?.code !== 'AGY_COMMAND_FAILED') throw err;
      if (/sign\s*in|log\s*in|authenticat|credential/i.test(err.output || '')) {
        throw new CliAccountError('AGY_LOGIN_REQUIRED', '这个账号的登录已失效，需要重新登录。', 409);
      }
      throw new CliAccountError('AGY_USAGE_FAILED', 'agy 额度查询失败，请稍后重试。', 502);
    }
  }

  // ----- 账号库读写 -----

  function loadStore() {
    const raw = readJsonStrict(storePath, null);
    if (raw === null) return createEmptyStore();
    if (raw.version !== CLI_ACCOUNTS_STORE_VERSION || !raw.accounts || typeof raw.accounts !== 'object' || Array.isArray(raw.accounts)) {
      throw new CliAccountError('INVALID_ACCOUNT_STORE', 'CLI 账号存储格式不受支持，原文件已保留。', 500);
    }
    return raw;
  }

  const saveStore = store => atomicWritePrivateJson(storePath, store);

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

  function findStoredEntry(store, accountId) {
    const cleanId = String(accountId || '').trim();
    return Object.entries(store.accounts).find(([email]) => buildAccountScopeKey(email) === cleanId) || null;
  }

  function getOverview() {
    const store = loadStore();
    const current = readCurrentCredential();
    const activeEmail = current?.email || null;
    const nowMs = now();
    const accounts = Object.values(store.accounts).map(record => describeAccount(record, activeEmail, nowMs)).filter(Boolean);
    if (current && !accounts.some(account => account.email === current.email)) {
      accounts.push(describeAccount({ email: current.email }, activeEmail, nowMs));
    }
    accounts.sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.email.localeCompare(b.email));
    return {
      ok: true,
      activeAccountId: current?.accountId || null,
      activeAccountEmail: activeEmail,
      currentAccountSaved: Boolean(current && store.accounts[current.email]?.credential),
      accountCount: accounts.filter(account => account.saved).length,
      accounts
    };
  }

  /** agy processes other than this console's own commands, read now. */
  async function listBusyProcesses() {
    if (typeof options.listProcesses === 'function') {
      const rows = await options.listProcesses();
      return Array.isArray(rows) ? rows : [];
    }
    return require('./meter-cli-processes').listAgyProcesses({ platform: options.platform, excludePids: ownChildPids });
  }

  function importCurrentAccount() {
    return enqueueStore(() => {
      const current = readCurrentCredential();
      if (!current) throw new CliAccountError('AGY_LOGIN_REQUIRED', '未检测到有效的 agy Google 登录。', 409);
      if (!current.hasRefreshToken) {
        throw new CliAccountError('REFRESH_TOKEN_REQUIRED', '当前 agy 登录没有可保存的刷新凭据，请重新登录后再试。', 409);
      }
      const store = loadStore();
      upsertCredential(store, current, { lastUsedAtMs: now() });
      saveStore(store);
      return getOverview();
    });
  }

  function removeAccount(accountId) {
    return enqueueStore(() => {
      const store = loadStore();
      const entry = findStoredEntry(store, accountId);
      if (!entry) throw new CliAccountError('ACCOUNT_NOT_FOUND', '找不到这个已保存账号。', 404);
      if (readCurrentCredential()?.email === entry[0]) {
        throw new CliAccountError('ACTIVE_ACCOUNT', '当前登录账号不能移除，请先切换到其他账号。', 409);
      }
      delete store.accounts[entry[0]];
      saveStore(store);
      return getOverview();
    });
  }

  function setExcluded(accountId, excluded) {
    if (typeof excluded !== 'boolean') return Promise.reject(new CliAccountError('INVALID_OPERATION', '参数无效。', 400));
    return enqueueStore(() => {
      const store = loadStore();
      const entry = findStoredEntry(store, accountId);
      if (!entry) throw new CliAccountError('ACCOUNT_NOT_FOUND', '找不到这个已保存账号。', 404);
      if (excluded) store.accounts[entry[0]].disabled = true;
      else delete store.accounts[entry[0]].disabled;
      saveStore(store);
      return getOverview();
    });
  }

  /** Writes a saved credential as the current login. Refused while any agy process runs. */
  function switchAccount(accountId) {
    return enqueueToken(() => enqueueStore(async () => {
      const busy = await listBusyProcesses();
      if (busy.length) {
        throw new CliAccountError('AGY_RUNNING', `有 ${busy.length} 个 agy 进程正在运行，需要先停止它们再切换。`, 409);
      }
      const store = loadStore();
      const entry = findStoredEntry(store, accountId);
      if (!entry) throw new CliAccountError('ACCOUNT_NOT_FOUND', '找不到这个已保存账号。', 404);
      const target = normalizeCliCredential(entry[1]?.credential);
      if (!target?.hasRefreshToken) {
        throw new CliAccountError('ACCOUNT_CREDENTIAL_MISSING', '这个账号缺少登录凭据，请重新登录后保存。', 409);
      }
      const current = readCurrentCredential();
      if (current?.email === target.email) return getOverview();
      // agy refreshes the credential file while it runs; keep the latest copy of the outgoing login.
      if (current?.hasRefreshToken) upsertCredential(store, current);
      if ((await listBusyProcesses()).length) {
        throw new CliAccountError('AGY_RUNNING', '切换前检测到新的 agy 进程，请稍后再试。', 409);
      }
      atomicWritePrivateJson(tokenPath, target.credential);
      if (readCurrentCredential()?.email !== target.email) {
        if (current) atomicWritePrivateJson(tokenPath, current.credential);
        throw new CliAccountError('SWITCH_VERIFY_FAILED', '账号文件写入后核验失败，已恢复原登录。', 500);
      }
      store.accounts[target.email].lastUsedAtMs = now();
      saveStore(store);
      return getOverview();
    }));
  }

  // ----- 额度 -----

  function commitQuota(email, { groups = null, credential = null, error = null }) {
    return enqueueStore(() => {
      const store = loadStore();
      const previous = store.accounts[email];
      // The account may have been removed while its quota was being read.
      if (!previous) return false;
      const next = { ...previous };
      if (credential) next.credential = credential;
      if (groups) {
        next.quota = { updatedAtMs: now(), groups };
        delete next.quotaError;
      }
      if (error) next.quotaError = { code: error.code || 'ERROR', message: String(error.message || '').slice(0, 200), atMs: now() };
      store.accounts[email] = next;
      saveStore(store);
      return true;
    });
  }

  /** Reads the quota of the current login. agy may rewrite the credential while it runs, so a switch waits for it. */
  function refreshActiveQuota() {
    return dedupe('quota:active', () => enqueueToken(async () => {
      const before = readCurrentCredential();
      if (!before) throw new CliAccountError('AGY_LOGIN_REQUIRED', '请先在 agy 中登录 Google 账号。', 409);
      let groups;
      try {
        groups = await runUsage();
      } catch (err) {
        if (err instanceof CliAccountError) await commitQuota(before.email, { error: err });
        throw err;
      }
      const after = readCurrentCredential();
      if (!after || after.email !== before.email) {
        throw new CliAccountError('ACCOUNT_CHANGED', '额度查询期间账号发生变化，请重新刷新。', 409);
      }
      await enqueueStore(() => {
        const store = loadStore();
        if (!store.accounts[after.email]) store.accounts[after.email] = { email: after.email, addedAtMs: now() };
        if (after.hasRefreshToken) store.accounts[after.email].credential = after.credential;
        saveStore(store);
      });
      await commitQuota(after.email, { groups });
      return getOverview();
    }));
  }

  /** Quota of a saved account that is not the current login, read in an isolated profile. */
  async function refreshAccount(accountId) {
    const cleanId = String(accountId || '').trim();
    if (!cleanId || readCurrentCredential()?.accountId === cleanId) return refreshActiveQuota();
    return dedupe(`quota:${cleanId}`, async () => {
      const entry = findStoredEntry(loadStore(), cleanId);
      if (!entry) throw new CliAccountError('ACCOUNT_NOT_FOUND', '账号不存在。', 404);
      const target = normalizeCliCredential(entry[1].credential);
      if (!target?.hasRefreshToken) throw new CliAccountError('AGY_LOGIN_REQUIRED', '这个账号需要重新登录。', 409);
      const profile = isolatedProfile(target.credential);
      let groups;
      let verified;
      try {
        const status = await runAgy(['login', '--status'], 15000, profile);
        if (!status.toLowerCase().split(/[\s(),]+/).includes(target.email)) {
          throw new CliAccountError('ACCOUNT_MISMATCH', '登录身份核对未通过，这个账号可能需要重新登录。', 409);
        }
        groups = await runUsage(profile);
        verified = normalizeCliCredential(readJsonStrict(profile.tokenFile));
      } catch (err) {
        if (err instanceof CliAccountError && err.code !== 'AGY_NOT_FOUND') {
          const recorded = err.code === 'AGY_COMMAND_FAILED'
            ? new CliAccountError('AGY_LOGIN_REQUIRED', '这个账号的登录可能已失效。')
            : err;
          await commitQuota(target.email, { error: recorded });
        }
        throw err;
      } finally {
        profile.cleanup();
      }
      if (verified?.email !== target.email) throw new CliAccountError('ACCOUNT_CHANGED', '查询期间登录身份有变，请重试。', 409);
      const written = await commitQuota(target.email, { groups, credential: verified.hasRefreshToken ? verified.credential : null });
      if (!written) throw new CliAccountError('ACCOUNT_NOT_FOUND', '账号已被移除，本次额度未写入。', 404);
      return getOverview();
    });
  }

  /** Refreshes saved accounts two at a time. With staleMs, only quotas older than that. */
  async function refreshAll({ staleMs = 0 } = {}) {
    const targets = getOverview().accounts.filter(account =>
      (account.saved || account.isActive)
      && (!staleMs || !account.quotaUpdatedAtMs || now() - account.quotaUpdatedAtMs >= staleMs));
    const results = await mapWithConcurrency(targets, REFRESH_CONCURRENCY, async (account) => {
      try {
        await (account.isActive ? refreshActiveQuota() : refreshAccount(account.accountId));
        return { accountId: account.accountId, email: account.email, ok: true };
      } catch (err) {
        return { accountId: account.accountId, email: account.email, ok: false, code: err?.code || 'ERROR', error: err?.message || '刷新失败' };
      }
    });
    return { ok: true, results, overview: getOverview() };
  }

  // ----- 添加账号：在独立目录里运行 agy login，授权码由页面填写 -----

  function loginState(id) {
    if (!login || login.id !== id) throw new CliAccountError('LOGIN_EXPIRED', '登录已结束，请重新开始。', 404);
    return { ok: true, id: login.id, phase: login.phase, url: login.url, email: login.email || null, message: login.message };
  }

  function startLogin() {
    if (login?.child) throw new CliAccountError('LOGIN_BUSY', '已有登录流程正在进行。', 409);
    const executable = agyPaths().real;
    const profile = isolatedProfile();
    const job = { id: crypto.randomUUID(), phase: 'starting', url: null, email: null, message: '', child: null };
    let child;
    try {
      child = (options.spawnLogin || spawnProcess)(executable, ['login', '--no-browser'], {
        env: profile.env, cwd: profile.home, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true
      });
    } catch {
      profile.cleanup();
      throw new CliAccountError('LOGIN_FAILED', '无法启动 agy 登录。', 502);
    }
    login = job;
    job.child = child;
    const releaseChild = trackChild(child);
    let tail = '';
    const read = (chunk) => {
      tail = (tail + chunk.toString()).slice(-16384);
      const match = tail.match(/https:\/\/accounts\.google\.com\/[^\s<>"\x1b]+(?=\s|\x1b)/);
      if (!match || job.phase !== 'starting') return;
      job.url = match[0];
      job.phase = 'awaiting-code';
      tail = '';
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.stdin.on('error', () => {});
    const timer = setTimeout(() => { try { cancelLogin(job.id); } catch {} }, 180000);
    timer.unref?.();
    child.once('error', () => { job.phase = 'failed'; job.message = 'agy 登录未能启动。'; });
    child.once('close', async (code) => {
      clearTimeout(timer);
      releaseChild();
      try {
        if (job.phase === 'cancelled') return;
        const added = code === 0 && normalizeCliCredential(readJsonStrict(profile.tokenFile));
        if (!added?.hasRefreshToken) throw new Error('no credential');
        await enqueueStore(() => {
          const store = loadStore();
          upsertCredential(store, added);
          delete store.accounts[added.email].quotaError;
          saveStore(store);
        });
        job.email = added.email;
        job.phase = 'complete';
      } catch {
        job.phase = 'failed';
        job.message = '授权未完成。请检查授权码后重试。';
      } finally {
        job.child = null;
        job.url = null;
        profile.cleanup();
      }
    });
    return loginState(job.id);
  }

  function finishLogin(id, code) {
    loginState(id);
    if (login.phase !== 'awaiting-code' || typeof code !== 'string' || !/^[^\s\x00-\x1f]{4,2048}$/.test(code.trim())) {
      throw new CliAccountError('INVALID_CODE', '请输入本次 Google 登录返回的授权码。');
    }
    login.phase = 'verifying';
    login.url = null;
    login.child.stdin.end(code.trim() + '\n');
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

  // ----- agy 默认设置（settings.json） -----

  function readCliSettings() {
    const parsed = readJsonStrict(cliSettingsPath, {});
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new CliAccountError('INVALID_CLI_SETTINGS', 'agy settings.json 顶层必须是 JSON 对象。', 500);
    }
    return parsed;
  }

  function getAgySettings() {
    const settings = readCliSettings();
    return {
      ok: true,
      settingsPath: cliSettingsPath,
      model: typeof settings.model === 'string' ? settings.model : null,
      agentMode: VALID_AGENT_MODES.has(settings.agentMode) ? settings.agentMode : null
    };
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
      models.push({ id, label, pool: modelPool(`${id} ${label}`) });
    }
    return models;
  }

  async function getModels({ refresh = false } = {}) {
    const canCache = typeof options.runAgy !== 'function';
    if (canCache && !refresh && modelsCache && now() - modelsCache.at < MODELS_CACHE_TTL_MS) {
      return { ok: true, models: modelsCache.models };
    }
    const models = parseModelsOutput(await dedupe('models', () => runAgy(['models'], 25000)));
    if (canCache) modelsCache = { at: now(), models };
    return { ok: true, models };
  }

  /** Writes the default model and/or execution mode; a field left out keeps its value. */
  async function updateAgySettings(input = {}) {
    const nextModel = typeof input.model === 'string' ? input.model.trim() : '';
    const nextMode = typeof input.agentMode === 'string' ? input.agentMode.trim() : '';
    if (!nextModel && !nextMode) throw new CliAccountError('INVALID_SETTINGS', '没有需要保存的改动。', 400);
    if (nextModel.length > 160) throw new CliAccountError('INVALID_MODEL', '请选择有效的默认模型。', 400);
    if (nextMode && !VALID_AGENT_MODES.has(nextMode)) {
      throw new CliAccountError('INVALID_AGENT_MODE', '执行模式必须是 accept-edits、auto 或 plan。', 400);
    }
    let selected = null;
    if (nextModel) {
      // The model list comes from a network call; read it before taking the settings queue.
      const { models } = await getModels();
      selected = models.find(item => item.id === nextModel || item.label === nextModel);
      if (!selected) throw new CliAccountError('MODEL_NOT_FOUND', '这个模型不在 agy 当前可用列表中。', 400);
    }
    return enqueueSettings(() => {
      const settings = readCliSettings();
      if (selected) settings.model = selected.label;
      if (nextMode) settings.agentMode = nextMode;
      atomicWritePrivateJson(cliSettingsPath, settings);
      return getAgySettings();
    });
  }

  async function getRuntime({ refresh = false } = {}) {
    if (!refresh && runtimeCache && now() - runtimeCache.at < RUNTIME_CACHE_TTL_MS) return runtimeCache.value;
    let executable = null;
    try { executable = agyPaths().launch; } catch {}
    let version = null;
    if (executable || typeof options.runAgy === 'function') {
      try { version = (await runAgy(['--version'], 10000)).trim().split(/\r?\n/).filter(Boolean).pop() || null; } catch {}
    }
    const value = { ok: true, executable, version };
    runtimeCache = { at: now(), value };
    return value;
  }

  // ----- 用量：只统计 CLI 会话 -----

  function fetchHistory() {
    if (historyCache && now() - historyCache.at < HISTORY_CACHE_TTL_MS) return Promise.resolve(historyCache.value);
    if (historyInFlight) return historyInFlight;
    const task = collectTokenHistoryAsync({ stateDir, agCliDir, agDir: options.agDir, readOnly: true, force: false, userStatus: null })
      .then((history) => { historyCache = { at: now(), value: history }; return history; });
    historyInFlight = task;
    task.finally(() => { if (historyInFlight === task) historyInFlight = null; }).catch(() => {});
    return task;
  }

  async function getUsage(period = 'today') {
    const safePeriod = ['today', 'week', 'month', 'all'].includes(period) ? period : 'today';
    const custom = typeof options.queryUsage === 'function';
    const history = custom ? undefined : await fetchHistory();
    const result = await queryUsage({
      period: safePeriod,
      source: 'cli',
      stateDir,
      agCliDir,
      agDir: options.agDir,
      readOnly: true,
      force: false,
      ...(history ? { _history: history } : {})
    });
    if (!result?.ok) throw new CliAccountError(result?.code || 'USAGE_UNAVAILABLE', result?.error || 'Token 用量暂不可用。', 500);
    const emails = new Map(getOverview().accounts.map(account => [account.accountId, account.email]));
    return {
      ok: true,
      period: safePeriod,
      updatedAt: result.updatedAt || null,
      totals: result.totals || {},
      daily: Array.isArray(result.daily) ? result.daily : [],
      models: (result.topModels || []).map(row => ({
        model: String(row.modelKey || row.model || row.label || '未知模型'),
        label: String(row.label || row.modelKey || row.model || '未知模型'),
        totalTokens: Number(row.totalTokens) || 0,
        steps: Number(row.steps) || 0
      })),
      accounts: (result.accounts || []).map(row => ({
        accountId: row.accountScopeKey,
        email: row.email || emails.get(row.accountScopeKey) || null,
        totalTokens: Number(row.totalTokens) || 0,
        todayTokens: Number(row.todayTokens) || 0,
        monthTokens: Number(row.monthTokens) || 0
      })),
      unattributedTokens: Number(result.unattributedTokens) || 0
    };
  }

  return {
    stateDir,
    homeDir,
    agCliDir,
    storePath,
    tokenPath,
    cliSettingsPath,
    ownChildPids,
    agyPaths,
    agyEnv: baseEnv,
    runAgy,
    getOverview,
    listBusyProcesses,
    importCurrentAccount,
    removeAccount,
    setExcluded,
    switchAccount,
    refreshActiveQuota,
    refreshAccount,
    refreshAll,
    startLogin,
    finishLogin,
    cancelLogin,
    loginState,
    getAgySettings,
    getModels,
    updateAgySettings,
    getRuntime,
    getUsage,
    warmCaches() {
      if (typeof options.queryUsage !== 'function') void fetchHistory().catch(() => {});
    },
    close() {
      if (login?.child) {
        try { cancelLogin(login.id); } catch {}
      }
    }
  };
}

module.exports = {
  CLI_ACCOUNTS_STORE_VERSION,
  QUOTA_WINDOW_DEFS,
  QUOTA_POOLS,
  VALID_AGENT_MODES,
  CliAccountError,
  atomicWritePrivateJson,
  readJsonStrict,
  mapWithConcurrency,
  normalizeCliCredential,
  annotateQuotaGroups,
  inferQuotaWindowKey,
  quotaPoolOf,
  modelPool,
  extractQuotaWindows,
  poolAvailability,
  parseAgyUsageEnvelope,
  createCliAccountsManager
};
