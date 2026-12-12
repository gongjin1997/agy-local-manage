'use strict';

/**
 * 切换 agy 账号。
 *
 * 运行中的 agy 会定时刷新登录文件，切换前必须先让它们退出，否则可能把旧账号写回去。
 * 所以切换有三种方式：
 * - now：没有 agy 在运行，直接切换；
 * - takeover：先停止正在运行的 agy（记下各自的会话），切换后按设置续跑；
 * - wait：记下要切换的账号，等 agy 全部退出后自动切换。
 *
 * 自动切换：当前账号的额度低于阈值，或某个会话报告额度用尽时，换到额度最多的账号。
 * 设了优先账号时：低额度切换优先回到它；平时它的额度恢复到设定比例以上，就等 agy 退出后切回去。
 *
 * 定时刷新额度：不开自动切换也会按间隔刷新当前账号的额度，可选连同已保存的账号一起刷新。
 */

const path = require('path');
const crypto = require('crypto');
const { CliAccountError, atomicWritePrivateJson, readJsonStrict, mapWithConcurrency, modelPool } = require('./meter-cli-accounts');
const { DEFAULT_CONTINUE_PROMPT } = require('./meter-cli-processes');

const SETTINGS_FILE = 'cli-console-switch.json';
const SETTINGS_VERSION = 1;
const POOLS = ['gemini', 'thirdParty'];
const POOL_LABELS = { gemini: 'Gemini', thirdParty: 'Claude/GPT' };
const RESUME_MODES = ['terminal', 'background', 'none'];
const TICK_MS = 15000;
const ACTIVE_REFRESH_MS = 5 * 60000;
const CANDIDATE_STALE_MS = 30 * 60000;
const AUTO_COOLDOWN_MS = 10 * 60000;
const NOTICE_INTERVAL_MS = 30 * 60000;
const RECOMMEND_BELOW = 0.15;
const PREFERRED_REFRESH_MS = 10 * 60000;
const QUOTA_INTERVALS = [5, 10, 15, 30, 60];
const SAVED_REFRESH_BATCH = 4;

const DEFAULT_SETTINGS = Object.freeze({
  auto: Object.freeze({ enabled: false, pool: 'auto', threshold: 5, whenBusy: 'wait', resume: 'terminal', preferred: null, returnAbove: 50 }),
  resume: Object.freeze({ prompt: DEFAULT_CONTINUE_PROMPT, stalledMinutes: 10 }),
  quota: Object.freeze({ autoRefresh: true, intervalMinutes: 10, includeSaved: false })
});

const invalid = message => new CliAccountError('INVALID_SETTING', message, 400);
const pct = frac => `${Math.round(Math.max(0, Math.min(1, Number(frac) || 0)) * 100)}%`;

// How a changed setting reads in the activity log. The switch and the preferred account have their own entries.
const SETTING_CHANGE_TEXT = {
  'auto.pool': v => `额度池改为${v === 'auto' ? '跟随默认模型' : POOL_LABELS[v]}`,
  'auto.threshold': v => `切换阈值改为 ${v}%`,
  'auto.whenBusy': v => (v === 'takeover' ? '有 agy 运行时改为停止后续跑' : '有 agy 运行时改为等它退出'),
  'auto.resume': v => `续跑方式改为${{ terminal: '新终端窗口', background: '后台继续', none: '先不续跑' }[v]}`,
  'auto.returnAbove': v => `优先账号切回阈值改为 ${v}%`,
  'resume.prompt': () => '续跑提示词已修改',
  'resume.stalledMinutes': v => `卡住判断改为 ${v} 分钟`,
  'quota.autoRefresh': v => (v ? '已开启定时刷新额度' : '已关闭定时刷新额度'),
  'quota.intervalMinutes': v => `额度刷新间隔改为 ${v} 分钟`,
  'quota.includeSaved': v => (v ? '定时刷新包括已保存的账号' : '定时刷新只刷新当前账号')
};

function describeSettingsChange(before, next) {
  return Object.entries(SETTING_CHANGE_TEXT).flatMap(([key, text]) => {
    const [group, field] = key.split('.');
    return before[group][field] === next[group][field] ? [] : [text(next[group][field])];
  });
}

function intIn(value, min, max) {
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

function normalizeSettings(raw) {
  const auto = { ...DEFAULT_SETTINGS.auto, ...(raw?.auto && typeof raw.auto === 'object' ? raw.auto : {}) };
  const resume = { ...DEFAULT_SETTINGS.resume, ...(raw?.resume && typeof raw.resume === 'object' ? raw.resume : {}) };
  const quota = { ...DEFAULT_SETTINGS.quota, ...(raw?.quota && typeof raw.quota === 'object' ? raw.quota : {}) };
  return {
    auto: {
      enabled: auto.enabled === true,
      pool: ['auto', ...POOLS].includes(auto.pool) ? auto.pool : 'auto',
      threshold: intIn(auto.threshold, 0, 50) ?? DEFAULT_SETTINGS.auto.threshold,
      whenBusy: auto.whenBusy === 'takeover' ? 'takeover' : 'wait',
      resume: RESUME_MODES.includes(auto.resume) ? auto.resume : 'terminal',
      preferred: typeof auto.preferred === 'string' && auto.preferred.trim() ? auto.preferred.trim().slice(0, 200) : null,
      returnAbove: intIn(auto.returnAbove, 10, 100) ?? DEFAULT_SETTINGS.auto.returnAbove
    },
    resume: {
      prompt: typeof resume.prompt === 'string' && resume.prompt.trim() ? resume.prompt.trim().slice(0, 2000) : DEFAULT_CONTINUE_PROMPT,
      stalledMinutes: intIn(resume.stalledMinutes, 1, 240) ?? DEFAULT_SETTINGS.resume.stalledMinutes
    },
    quota: {
      autoRefresh: quota.autoRefresh !== false,
      intervalMinutes: QUOTA_INTERVALS.includes(Number(quota.intervalMinutes)) ? Number(quota.intervalMinutes) : DEFAULT_SETTINGS.quota.intervalMinutes,
      includeSaved: quota.includeSaved === true
    }
  };
}

/** Checks a settings change field by field; unknown or bad values are refused, not dropped. */
function applySettingsPatch(current, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw invalid('设置应为 JSON 对象。');
  const next = { auto: { ...current.auto }, resume: { ...current.resume }, quota: { ...current.quota } };
  const auto = patch.auto;
  if (auto !== undefined) {
    if (!auto || typeof auto !== 'object') throw invalid('auto 应为对象。');
    if ('enabled' in auto) {
      if (typeof auto.enabled !== 'boolean') throw invalid('自动切换开关应为 true 或 false。');
      next.auto.enabled = auto.enabled;
    }
    if ('pool' in auto) {
      if (!['auto', ...POOLS].includes(auto.pool)) throw invalid('额度池只能是 auto、gemini 或 thirdParty。');
      next.auto.pool = auto.pool;
    }
    if ('threshold' in auto) {
      const n = intIn(auto.threshold, 0, 50);
      if (n === null) throw invalid('阈值应为 0 到 50 之间的整数。');
      next.auto.threshold = n;
    }
    if ('whenBusy' in auto) {
      if (!['wait', 'takeover'].includes(auto.whenBusy)) throw invalid('有 agy 在运行时的处理方式只能是 wait 或 takeover。');
      next.auto.whenBusy = auto.whenBusy;
    }
    if ('resume' in auto) {
      if (!RESUME_MODES.includes(auto.resume)) throw invalid('续跑方式只能是 terminal、background 或 none。');
      next.auto.resume = auto.resume;
    }
    if ('preferred' in auto) {
      if (auto.preferred !== null && (typeof auto.preferred !== 'string' || !auto.preferred.trim() || auto.preferred.length > 200)) throw invalid('优先账号应为账号 ID 或 null。');
      next.auto.preferred = auto.preferred === null ? null : auto.preferred.trim();
    }
    if ('returnAbove' in auto) {
      const n = intIn(auto.returnAbove, 10, 100);
      if (n === null) throw invalid('切回比例应为 10 到 100 之间的整数。');
      next.auto.returnAbove = n;
    }
    // Returning at or below the switch-away line would switch back and forth.
    if (next.auto.returnAbove <= next.auto.threshold) throw invalid('切回优先账号的比例应高于自动切换的阈值。');
  }
  const resume = patch.resume;
  if (resume !== undefined) {
    if (!resume || typeof resume !== 'object') throw invalid('resume 应为对象。');
    if ('prompt' in resume) {
      if (typeof resume.prompt !== 'string' || !resume.prompt.trim()) throw invalid('续跑提示词不能为空。');
      if (resume.prompt.trim().length > 2000) throw invalid('续跑提示词不能超过 2000 个字符。');
      next.resume.prompt = resume.prompt.trim();
    }
    if ('stalledMinutes' in resume) {
      const n = intIn(resume.stalledMinutes, 1, 240);
      if (n === null) throw invalid('判定卡住的时间应为 1 到 240 分钟之间的整数。');
      next.resume.stalledMinutes = n;
    }
  }
  const quota = patch.quota;
  if (quota !== undefined) {
    if (!quota || typeof quota !== 'object') throw invalid('quota 应为对象。');
    for (const key of ['autoRefresh', 'includeSaved']) {
      if (key in quota) {
        if (typeof quota[key] !== 'boolean') throw invalid('定时刷新的开关应为 true 或 false。');
        next.quota[key] = quota[key];
      }
    }
    if ('intervalMinutes' in quota) {
      const n = Number(quota.intervalMinutes);
      if (!QUOTA_INTERVALS.includes(n)) throw invalid(`刷新间隔只能是 ${QUOTA_INTERVALS.join('、')} 分钟。`);
      next.quota.intervalMinutes = n;
    }
  }
  return next;
}

function createSwitchStore(stateDir) {
  const filePath = path.join(stateDir, SETTINGS_FILE);
  let raw = null;
  try { raw = readJsonStrict(filePath, null); } catch { raw = null; }
  const data = {
    settings: normalizeSettings(raw),
    pending: raw?.pending && typeof raw.pending === 'object' && raw.pending.accountId ? raw.pending : null,
    lastAuto: raw?.lastAuto && typeof raw.lastAuto === 'object' ? raw.lastAuto : null
  };
  const save = () => atomicWritePrivateJson(filePath, { version: SETTINGS_VERSION, ...data.settings, pending: data.pending, lastAuto: data.lastAuto });
  return {
    filePath,
    settings: () => data.settings,
    pending: () => data.pending,
    lastAuto: () => data.lastAuto,
    updateSettings(patch) {
      data.settings = applySettingsPatch(data.settings, patch);
      save();
      return data.settings;
    },
    setPending(value) {
      data.pending = value;
      save();
    },
    setLastAuto(value) {
      data.lastAuto = value;
      save();
    }
  };
}

/** Accounts that could take over a pool, best first: most quota left, then the one used longest ago. */
function rankCandidates(accounts, pool, threshold = 0) {
  return (Array.isArray(accounts) ? accounts : [])
    .filter(account => !account.isActive && account.saved && !account.excluded && account.pools?.[pool])
    .filter(account => account.pools[pool].frac * 100 > threshold)
    .sort((a, b) => b.pools[pool].frac - a.pools[pool].frac || (a.lastUsedAtMs || 0) - (b.lastUsedAtMs || 0));
}

function createSwitcher(options = {}) {
  const manager = options.manager;
  const processes = options.processes;
  const store = options.store || createSwitchStore(options.stateDir || manager.stateDir);
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const log = typeof options.log === 'function' ? options.log : () => {};
  const notify = typeof options.notify === 'function' ? options.notify : () => {};
  const tickMs = Number(options.tickMs) || TICK_MS;
  let switching = null;
  let ticking = false;
  let timer = null;
  let pokeTimer = null;
  let lastActiveRefreshAtMs = 0;
  let lastPreferredRefreshAtMs = 0;
  let lastSavedRefreshAtMs = 0;
  let quotaRefresh = null;
  const lastNotice = new Map();

  function notice(key, entry) {
    if (now() - (lastNotice.get(key) || 0) < NOTICE_INTERVAL_MS) return;
    lastNotice.set(key, now());
    log(entry);
  }

  function watchedPool() {
    const pool = store.settings().auto.pool;
    if (pool !== 'auto') return pool;
    try {
      return modelPool(manager.getAgySettings().model);
    } catch {
      return 'gemini';
    }
  }

  function publicPending(pending) {
    if (!pending) return null;
    return { id: pending.id, accountId: pending.accountId, email: pending.email, source: pending.source, reason: pending.reason || '', createdAtMs: pending.createdAtMs };
  }

  function getState(overview = manager.getOverview()) {
    const settings = store.settings();
    const pool = watchedPool();
    const active = overview.accounts.find(account => account.isActive) || null;
    const activePool = active?.pools?.[pool] || null;
    const best = rankCandidates(overview.accounts, pool, settings.auto.threshold)[0] || null;
    let recommendation = null;
    if (best && active) {
      const activeFrac = activePool ? activePool.frac : null;
      const loginBroken = active.quotaError?.code === 'AGY_LOGIN_REQUIRED';
      const low = activeFrac !== null && activeFrac <= RECOMMEND_BELOW && best.pools[pool].frac >= activeFrac + 0.2;
      if (loginBroken || low) {
        recommendation = {
          accountId: best.accountId,
          email: best.email,
          frac: best.pools[pool].frac,
          estimated: Boolean(best.pools[pool].estimated),
          reason: loginBroken ? '当前账号的登录已失效' : `当前账号 ${POOL_LABELS[pool]} 剩余 ${pct(activeFrac)}`
        };
      }
    }
    const preferred = settings.auto.preferred ? overview.accounts.find(account => account.accountId === settings.auto.preferred) || null : null;
    return {
      ok: true,
      pool,
      poolLabel: POOL_LABELS[pool],
      auto: settings.auto,
      preferred: settings.auto.preferred ? {
        accountId: settings.auto.preferred,
        email: preferred?.email || null,
        missing: !preferred || !preferred.saved,
        isActive: Boolean(preferred?.isActive),
        frac: preferred?.pools?.[pool]?.frac ?? null
      } : null,
      pending: publicPending(store.pending()),
      lastAuto: store.lastAuto(),
      switching: Boolean(switching),
      recommendation
    };
  }

  function findAccount(accountId) {
    const overview = manager.getOverview();
    const account = overview.accounts.find(row => row.accountId === String(accountId || '').trim()) || null;
    if (!account) throw new CliAccountError('ACCOUNT_NOT_FOUND', '找不到这个账号。', 404);
    return { overview, account };
  }

  async function perform({ target, from, mode, resume, source, reason }) {
    const snap = await processes.snapshot({ fresh: true });
    const running = snap.processes;
    if (running.length && mode === 'now') {
      const err = new CliAccountError('AGY_RUNNING', `有 ${running.length} 个 agy 进程正在运行，先停止它们或选择等待退出后切换。`, 409);
      err.details = { processes: running.map(p => ({ pid: p.pid, state: p.state, title: p.session?.title || p.label })) };
      throw err;
    }
    if (running.length && mode === 'wait') {
      const pending = { id: crypto.randomUUID(), accountId: target.accountId, email: target.email, source, reason: String(reason || '').slice(0, 160), createdAtMs: now() };
      store.setPending(pending);
      log({ level: 'audit', category: 'accounts', action: 'switch_pending', message: `等 ${running.length} 个 agy 进程退出后切换到 ${target.email}`, detail: pending.reason });
      notify();
      return { ok: true, pending: publicPending(pending), waitingFor: running.length };
    }
    let stopped = null;
    if (running.length) {
      stopped = await processes.stop({ pids: null, reason: `切换到 ${target.email}` });
      if (!stopped.ok) {
        log({ level: 'error', category: 'accounts', action: 'switch_failed', message: `${stopped.failed.length} 个 agy 进程没能停止，没有切换到 ${target.email}` });
        const err = new CliAccountError('STOP_FAILED', `有 ${stopped.failed.length} 个 agy 进程没能停止，账号没有切换。可以在进程页强制结束后再试。`, 409);
        err.details = { stopped: stopped.stopped, failed: stopped.failed, tickets: stopped.tickets };
        throw err;
      }
    }
    let overview;
    try {
      overview = await manager.switchAccount(target.accountId);
    } catch (err) {
      log({ level: 'error', category: 'accounts', action: 'switch_failed', message: `没有切换到 ${target.email}：${err?.message || '未知错误'}` });
      // Stopped sessions stay in the resume list.
      if (stopped) err.details = { ...(err.details || {}), stopped: stopped.stopped, tickets: stopped.tickets };
      throw err;
    }
    if (store.pending()) store.setPending(null);
    log({
      level: 'audit',
      category: 'accounts',
      action: source === 'auto' ? 'auto_switch' : 'switch',
      message: `${source === 'auto' ? '自动' : '已'}从 ${from || '未登录'} 切换到 ${target.email}`,
      detail: reason || ''
    });
    if (source === 'auto') store.setLastAuto({ from: from || null, to: target.email, atMs: now(), reason: reason || '' });
    let resumed = [];
    if (stopped?.tickets?.length && resume !== 'none') resumed = await processes.resumeMany(stopped.tickets, resume);
    notify();
    return {
      ok: true,
      switched: { from: from || null, to: target.email },
      stopped: stopped ? stopped.stopped : [],
      tickets: stopped ? stopped.tickets : [],
      resumed,
      overview
    };
  }

  /**
   * Switches to a saved account. mode: now | takeover | wait.
   * resume (takeover only): terminal | background | none.
   */
  async function switchTo({ accountId, mode = 'now', resume = 'terminal', source = 'manual', reason = '' } = {}) {
    if (!['now', 'takeover', 'wait'].includes(mode)) throw new CliAccountError('INVALID_OPERATION', '切换方式只能是 now、takeover 或 wait。', 400);
    if (!RESUME_MODES.includes(resume)) throw new CliAccountError('INVALID_OPERATION', '续跑方式只能是 terminal、background 或 none。', 400);
    if (switching) throw new CliAccountError('SWITCH_BUSY', '正在切换账号，请稍候。', 409);
    const { overview, account } = findAccount(accountId);
    if (!account.saved) throw new CliAccountError('ACCOUNT_CREDENTIAL_MISSING', '这个账号没有保存登录凭据，请重新登录后再切换。', 409);
    if (account.isActive) {
      if (store.pending()) store.setPending(null);
      return { ok: true, already: true, switched: null, overview };
    }
    const task = perform({ target: account, from: overview.activeAccountEmail, mode, resume, source, reason });
    switching = task;
    try {
      return await task;
    } finally {
      switching = null;
      notify();
    }
  }

  function cancelPending() {
    const pending = store.pending();
    if (!pending) return { ok: true, cancelled: false };
    store.setPending(null);
    log({ level: 'audit', category: 'accounts', action: 'switch_cancel', message: `已取消切换到 ${pending.email}` });
    notify();
    return { ok: true, cancelled: true };
  }

  async function runPending() {
    const pending = store.pending();
    if (!pending || switching) return;
    const snap = await processes.snapshot({ fresh: true });
    if (snap.processes.length) return;
    let target;
    let overview;
    try {
      ({ overview, account: target } = findAccount(pending.accountId));
    } catch {
      store.setPending(null);
      log({ level: 'warn', category: 'accounts', action: 'switch_cancel', message: `等待中的切换已取消：账号 ${pending.email} 已不存在` });
      notify();
      return;
    }
    if (target.isActive) {
      store.setPending(null);
      notify();
      return;
    }
    const task = perform({ target, from: overview.activeAccountEmail, mode: 'now', resume: 'none', source: pending.source || 'manual', reason: pending.reason });
    switching = task;
    try {
      await task;
    } catch (err) {
      // A new agy started in the meantime: try again later. Anything else ends the wait.
      if (err?.code !== 'AGY_RUNNING') {
        store.setPending(null);
        notify();
      }
    } finally {
      switching = null;
    }
  }

  // An account whose quota read keeps failing (expired login) is tried again only after CANDIDATE_STALE_MS.
  const candidateAttempts = new Map();
  async function refreshStale(accounts) {
    const stale = accounts.filter(account =>
      (!account.quotaUpdatedAtMs || now() - account.quotaUpdatedAtMs > CANDIDATE_STALE_MS)
      && now() - (candidateAttempts.get(account.accountId) || 0) > CANDIDATE_STALE_MS).slice(0, 4);
    for (const account of stale) candidateAttempts.set(account.accountId, now());
    await mapWithConcurrency(stale, 2, async (account) => {
      try { await manager.refreshAccount(account.accountId); } catch {}
    });
    return stale.length > 0;
  }

  /**
   * Switches back to the preferred account once its quota is back above the
   * return line. There is no hurry, so running agy are never stopped for it.
   */
  async function returnToPreferred(overview, active, pool, settings) {
    const id = settings.preferred;
    if (!id || active.accountId === id) return;
    let target = overview.accounts.find(account => account.accountId === id);
    if (!target || !target.saved || target.excluded) return;
    if ((!target.quotaUpdatedAtMs || now() - target.quotaUpdatedAtMs >= PREFERRED_REFRESH_MS) && now() - lastPreferredRefreshAtMs >= PREFERRED_REFRESH_MS) {
      lastPreferredRefreshAtMs = now();
      try {
        const fresh = await manager.refreshAccount(id);
        target = fresh?.accounts?.find(account => account.accountId === id) || manager.getOverview().accounts.find(account => account.accountId === id) || target;
      } catch {
        return;
      }
    }
    const frac = target.pools?.[pool]?.frac;
    if (typeof frac !== 'number' || frac * 100 < settings.returnAbove || target.quotaError) return;
    try {
      await switchTo({ accountId: id, mode: 'wait', resume: 'none', source: 'auto', reason: `优先账号 ${POOL_LABELS[pool]} 额度恢复到 ${pct(frac)}` });
    } catch (err) {
      notice(`return:${id}`, { level: 'error', category: 'accounts', action: 'auto_failed', message: `切回优先账号 ${target.email} 没有成功：${err?.message || '未知错误'}` });
    }
  }

  /**
   * Scheduled quota refresh. The current account is read every interval; with includeSaved, saved
   * accounts whose quota is older than the interval are read a few at a time. A failed read is
   * tried again only after another interval, so an expired login does not run agy every tick.
   */
  async function runQuotaRefresh() {
    const quota = store.settings().quota;
    if (!quota?.autoRefresh || switching || quotaRefresh) return;
    const interval = quota.intervalMinutes * 60000;
    const overview = manager.getOverview();
    const active = overview.accounts.find(account => account.isActive) || null;
    const jobs = [];
    if (active && (!active.quotaUpdatedAtMs || now() - active.quotaUpdatedAtMs >= interval) && now() - lastActiveRefreshAtMs >= interval) {
      lastActiveRefreshAtMs = now();
      jobs.push(() => manager.refreshActiveQuota());
    }
    if (quota.includeSaved && now() - lastSavedRefreshAtMs >= interval) {
      const stale = overview.accounts.filter(account => !account.isActive && account.saved && !account.excluded
        && (!account.quotaUpdatedAtMs || now() - account.quotaUpdatedAtMs >= interval)
        && now() - (candidateAttempts.get(account.accountId) || 0) >= interval).slice(0, SAVED_REFRESH_BATCH);
      if (stale.length) {
        lastSavedRefreshAtMs = now();
        for (const account of stale) {
          candidateAttempts.set(account.accountId, now());
          jobs.push(() => manager.refreshAccount(account.accountId));
        }
      }
    }
    if (!jobs.length) return;
    quotaRefresh = mapWithConcurrency(jobs, 2, async (job) => {
      try { await job(); } catch {}
    });
    try {
      await quotaRefresh;
    } finally {
      quotaRefresh = null;
      notify();
    }
  }

  async function runAuto() {
    const settings = store.settings().auto;
    if (!settings.enabled || store.pending() || switching) return;
    const lastAuto = store.lastAuto();
    if (lastAuto?.atMs && now() - lastAuto.atMs < AUTO_COOLDOWN_MS) return;
    let overview = manager.getOverview();
    let active = overview.accounts.find(account => account.isActive);
    if (!active) return;
    if ((!active.quotaUpdatedAtMs || now() - active.quotaUpdatedAtMs >= ACTIVE_REFRESH_MS) && now() - lastActiveRefreshAtMs >= ACTIVE_REFRESH_MS) {
      lastActiveRefreshAtMs = now();
      try { overview = await manager.refreshActiveQuota(); } catch {}
      active = overview.accounts.find(account => account.isActive) || active;
    }
    const snap = await processes.snapshot();
    const exhausted = snap.processes.find(p => p.state === 'quota');
    const pool = exhausted?.session?.model ? modelPool(exhausted.session.model) : watchedPool();
    const available = active.pools?.[pool] || null;
    const low = available && available.frac * 100 <= settings.threshold;
    if (!low && !exhausted) {
      await returnToPreferred(overview, active, pool, settings);
      return;
    }
    const reason = exhausted ? `会话报告 ${POOL_LABELS[pool]} 额度用尽` : `${POOL_LABELS[pool]} 剩余 ${pct(available.frac)}`;
    const others = overview.accounts.filter(account => !account.isActive && account.saved && !account.excluded);
    if (await refreshStale(others)) overview = manager.getOverview();
    const ranked = rankCandidates(overview.accounts, pool, settings.threshold);
    // Back to the preferred account when it has enough again, otherwise the one with the most left.
    const best = ranked.find(account => account.accountId === settings.preferred && account.pools[pool].frac * 100 >= settings.returnAbove) || ranked[0];
    if (!best) {
      notice(`none:${pool}`, { level: 'warn', category: 'accounts', action: 'auto_none', message: `${reason}，但没有额度高于 ${settings.threshold}% 的其他账号可以切换` });
      return;
    }
    try {
      await switchTo({ accountId: best.accountId, mode: settings.whenBusy === 'takeover' ? 'takeover' : 'wait', resume: settings.resume, source: 'auto', reason });
    } catch (err) {
      notice(`fail:${best.accountId}`, { level: 'error', category: 'accounts', action: 'auto_failed', message: `自动切换到 ${best.email} 没有成功：${err?.message || '未知错误'}` });
    }
  }

  async function tick() {
    if (ticking) return;
    ticking = true;
    try {
      await runPending();
      await runQuotaRefresh();
      await runAuto();
    } catch (err) {
      notice('tick', { level: 'error', category: 'accounts', action: 'auto_error', message: `自动切换检查出错：${err?.message || err}` });
    } finally {
      ticking = false;
    }
  }

  /** Checks soon, for example after an agy process exits. */
  function poke() {
    if (pokeTimer) return;
    pokeTimer = setTimeout(() => {
      pokeTimer = null;
      void tick();
    }, 800);
    pokeTimer.unref?.();
  }

  function updateSettings(patch) {
    const before = store.settings();
    const preferred = patch?.auto?.preferred;
    if (typeof preferred === 'string' && preferred.trim()) {
      const row = manager.getOverview().accounts.find(account => account.accountId === preferred.trim());
      if (!row || !row.saved) throw invalid('优先账号需要是已保存的账号。');
    }
    const next = store.updateSettings(patch);
    const enabledChanged = before.auto.enabled !== next.auto.enabled;
    const preferredChanged = before.auto.preferred !== next.auto.preferred;
    if (enabledChanged) {
      log({ level: 'audit', category: 'settings', action: 'auto_switch', message: next.auto.enabled ? '已开启自动切换账号' : '已关闭自动切换账号' });
    }
    if (preferredChanged) {
      const email = next.auto.preferred ? manager.getOverview().accounts.find(account => account.accountId === next.auto.preferred)?.email : null;
      log({ level: 'audit', category: 'settings', action: 'preferred_account', message: email ? `优先账号设为 ${email}` : '已取消优先账号' });
      lastPreferredRefreshAtMs = 0;
    }
    const changes = describeSettingsChange(before, next);
    if (changes.length) {
      log({ level: 'audit', category: 'settings', action: 'switch_settings', message: changes.join('；') });
    }
    if (next.auto.enabled && (enabledChanged || preferredChanged)) poke();
    notify();
    return { ok: true, settings: next };
  }

  return {
    store,
    settings: () => store.settings(),
    getState,
    switchTo,
    cancelPending,
    updateSettings,
    tick,
    poke,
    start() {
      if (timer) return;
      timer = setInterval(() => void tick(), tickMs);
      timer.unref?.();
      poke();
    },
    stop() {
      clearInterval(timer);
      clearTimeout(pokeTimer);
      timer = null;
      pokeTimer = null;
    }
  };
}

module.exports = {
  SETTINGS_FILE,
  DEFAULT_SETTINGS,
  POOL_LABELS,
  QUOTA_INTERVALS,
  normalizeSettings,
  applySettingsPatch,
  createSwitchStore,
  rankCandidates,
  createSwitcher
};
