'use strict';

/**
 * agy CLI 多账号调度引擎。
 *
 * agy 进程共享同一个登录凭据文件，运行期间无法切换账号；引擎负责评估当前账号额度，
 * 推荐或预约切换目标，并在没有 agy 进程运行时自动完成预约切换。同时维护账号使用区间
 * 账本，用于把 CLI 调用按时间归属到具体账号，并基于额度采样预测耗尽时间。
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { atomicWritePrivateJson, CliAccountError } = require('./meter-cli-accounts');

const ROUTING_STATE_VERSION = 1;
const ROUTING_STATE_FILE = 'cli-routing-v1.json';
const LEDGER_CAP = 2000;
const SAMPLE_CAP = 800;
const SAMPLE_MAX_AGE_MS = 9 * 24 * 3600 * 1000;
const DECISION_CAP = 400;
const DEFAULT_TICK_MS = 60000;
const PENDING_TICK_MS = 15000;
const HOUR_MS = 3600000;
const MINUTE_MS = 60000;
const QUOTA_STALE_ALERT_MS = 30 * MINUTE_MS;
const PENDING_ALERT_MS = 10 * MINUTE_MS;
const FAILURE_DEDUPE_MS = 30 * MINUTE_MS;
const EXHAUSTED_FRACTION = 0.001;

const MODES = ['manual', 'assist', 'auto'];
const STRATEGIES = ['balanced', 'fill-first', 'round-robin'];
const POOLS = ['gemini', 'thirdParty', 'any'];
const WINDOWS = ['both', '5h', '7d'];
const PERIODS = ['today', 'week', 'month', 'all'];

const WINDOW_DEFS = [
  { key: 'gemini5h', pool: 'gemini', win: '5h', field: 'g5h', label: 'Gemini 5H' },
  { key: 'gemini7d', pool: 'gemini', win: '7d', field: 'g7d', label: 'Gemini 7D' },
  { key: 'thirdParty5h', pool: 'thirdParty', win: '5h', field: 'p5h', label: 'Claude/GPT 5H' },
  { key: 'thirdParty7d', pool: 'thirdParty', win: '7d', field: 'p7d', label: 'Claude/GPT 7D' }
];
const POOL_LABELS = { gemini: 'Gemini', thirdParty: 'Claude/GPT', any: '任一额度池' };
const WINDOW_LABELS = { both: '5H/7D', '5h': '5H', '7d': '7D' };

function defaultPolicy() {
  return {
    mode: 'assist',
    strategy: 'balanced',
    pool: 'gemini',
    switchBelowPct: 10,
    window: 'both',
    deferWhenBusy: true,
    minDwellMinutes: 15,
    excludeTags: [],
    autoRefresh: { enabled: true, activeEveryMin: 10, allEveryMin: 60 }
  };
}

function createEmptyState() {
  return {
    version: ROUTING_STATE_VERSION,
    policy: defaultPolicy(),
    pendingSwitch: null,
    ledger: [],
    quotaSamples: {},
    decisions: [],
    lastRefresh: { activeMs: 0, perAccount: {} }
  };
}

function finiteOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function clampNumber(value, min, max) {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function normalizeTagList(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    const clean = String(item ?? '').trim().slice(0, 24);
    if (!clean || seen.has(clean.toLowerCase())) continue;
    seen.add(clean.toLowerCase());
    out.push(clean);
    if (out.length >= 16) break;
  }
  return out;
}

function policyError(message) {
  return new CliAccountError('INVALID_POLICY', message, 400);
}

/**
 * 校验并合并调度策略。strict=true 时非法枚举或非数字会抛错，数值越界会被收敛到合法范围；
 * strict=false 用于读取持久化文件，非法字段回落为基线值。
 */
function normalizePolicy(partial, base = defaultPolicy(), strict = false) {
  const next = {
    ...base,
    excludeTags: [...(base.excludeTags || [])],
    autoRefresh: { ...defaultPolicy().autoRefresh, ...(base.autoRefresh || {}) }
  };
  if (!partial || typeof partial !== 'object' || Array.isArray(partial)) {
    if (strict) throw policyError('调度策略应为 JSON 对象。');
    return next;
  }
  const pickEnum = (key, allowed, label) => {
    if (!Object.hasOwn(partial, key)) return;
    const value = String(partial[key] ?? '');
    if (allowed.includes(value)) next[key] = value;
    else if (strict) throw policyError(`${label}取值无效：${value.slice(0, 32)}`);
  };
  const pickInt = (target, source, key, min, max, label) => {
    if (!Object.hasOwn(source, key)) return;
    const n = finiteOrNull(source[key]);
    if (n === null) {
      if (strict) throw policyError(`${label}必须是数字。`);
      return;
    }
    target[key] = clampNumber(n, min, max);
  };
  const pickBool = (target, source, key, label) => {
    if (!Object.hasOwn(source, key)) return;
    if (typeof source[key] === 'boolean') target[key] = source[key];
    else if (strict) throw policyError(`${label}必须是布尔值。`);
  };
  pickEnum('mode', MODES, '调度模式');
  pickEnum('strategy', STRATEGIES, '选择策略');
  pickEnum('pool', POOLS, '额度池');
  pickEnum('window', WINDOWS, '额度窗口');
  pickInt(next, partial, 'switchBelowPct', 1, 95, '切换阈值');
  pickInt(next, partial, 'minDwellMinutes', 0, 1440, '最短停留时间');
  pickBool(next, partial, 'deferWhenBusy', '忙碌时预约');
  if (Object.hasOwn(partial, 'excludeTags')) {
    if (Array.isArray(partial.excludeTags)) next.excludeTags = normalizeTagList(partial.excludeTags);
    else if (typeof partial.excludeTags === 'string') next.excludeTags = normalizeTagList(partial.excludeTags.split(/[,，\s]+/));
    else if (strict) throw policyError('排除标签应为字符串数组。');
  }
  if (Object.hasOwn(partial, 'autoRefresh')) {
    const ar = partial.autoRefresh;
    if (ar && typeof ar === 'object' && !Array.isArray(ar)) {
      pickBool(next.autoRefresh, ar, 'enabled', '自动刷新开关');
      pickInt(next.autoRefresh, ar, 'activeEveryMin', 5, 240, '当前账号刷新间隔');
      pickInt(next.autoRefresh, ar, 'allEveryMin', 15, 1440, '其他账号刷新间隔');
    } else if (strict) {
      throw policyError('自动刷新设置应为对象。');
    }
  }
  return next;
}

function sanitizeLoadedState(raw) {
  const state = createEmptyState();
  if (!raw || typeof raw !== 'object' || raw.version !== ROUTING_STATE_VERSION) return state;
  state.policy = normalizePolicy(raw.policy, defaultPolicy(), false);
  const p = raw.pendingSwitch;
  if (p && typeof p === 'object' && typeof p.accountId === 'string' && p.accountId) {
    state.pendingSwitch = {
      accountId: p.accountId,
      email: String(p.email || ''),
      reason: String(p.reason || '').slice(0, 240),
      requestedAtMs: finiteOrNull(p.requestedAtMs) || 0,
      source: p.source === 'auto' ? 'auto' : 'manual'
    };
  }
  if (Array.isArray(raw.ledger)) {
    state.ledger = raw.ledger
      .filter(row => row && typeof row.accountId === 'string' && finiteOrNull(row.startMs) !== null)
      .map(row => ({
        accountId: row.accountId,
        email: String(row.email || ''),
        startMs: Number(row.startMs),
        endMs: finiteOrNull(row.endMs),
        source: ['switch', 'detected', 'bootstrap'].includes(row.source) ? row.source : 'detected'
      }))
      .sort((a, b) => a.startMs - b.startMs)
      .slice(-LEDGER_CAP);
    // 只允许最后一个区间保持开放
    for (let i = 0; i < state.ledger.length - 1; i++) {
      if (state.ledger[i].endMs === null) state.ledger[i].endMs = state.ledger[i + 1].startMs;
    }
  }
  if (raw.quotaSamples && typeof raw.quotaSamples === 'object' && !Array.isArray(raw.quotaSamples)) {
    for (const [accountId, list] of Object.entries(raw.quotaSamples)) {
      if (!Array.isArray(list)) continue;
      const clean = list
        .filter(s => s && finiteOrNull(s.ts) !== null)
        .map(s => {
          const out = { ts: Number(s.ts) };
          for (const def of WINDOW_DEFS) {
            out[def.field] = finiteOrNull(s[def.field]);
            out[`${def.field}Reset`] = finiteOrNull(s[`${def.field}Reset`]);
          }
          return out;
        })
        .sort((a, b) => a.ts - b.ts)
        .slice(-SAMPLE_CAP);
      if (clean.length) state.quotaSamples[accountId] = clean;
    }
  }
  if (Array.isArray(raw.decisions)) {
    state.decisions = raw.decisions.filter(d => d && typeof d.kind === 'string' && finiteOrNull(d.ts) !== null).slice(-DECISION_CAP);
  }
  if (raw.lastRefresh && typeof raw.lastRefresh === 'object') {
    state.lastRefresh.activeMs = finiteOrNull(raw.lastRefresh.activeMs) || 0;
    const per = raw.lastRefresh.perAccount;
    if (per && typeof per === 'object' && !Array.isArray(per)) {
      for (const [id, ms] of Object.entries(per)) {
        if (finiteOrNull(ms) !== null) state.lastRefresh.perAccount[id] = Number(ms);
      }
    }
  }
  return state;
}

function inferWindowKey(bucket) {
  if (bucket?.windowKey === '5h' || bucket?.windowKey === '7d') return bucket.windowKey;
  const raw = `${bucket?.id || ''} ${bucket?.window || ''} ${bucket?.name || ''}`;
  if (/(?:5\s*h|5h|five[-_\s]*hour)/i.test(raw)) return '5h';
  if (/(?:7\s*d|7d|week)/i.test(raw)) return '7d';
  return 'other';
}

function poolOfGroup(name) {
  const text = String(name || '');
  if (/gemini/i.test(text)) return 'gemini';
  if (/claude|gpt/i.test(text)) return 'thirdParty';
  return null;
}

/** 提取四个额度窗口的有效剩余比例（每周额度耗尽时 5H 视为 0）与重置时间。 */
function extractWindows(account) {
  const out = { gemini5h: null, gemini7d: null, thirdParty5h: null, thirdParty7d: null };
  const groups = Array.isArray(account?.quota?.groups) ? account.quota.groups : [];
  let found = false;
  for (const group of groups) {
    const pool = poolOfGroup(group?.name);
    if (!pool) continue;
    for (const bucket of Array.isArray(group?.buckets) ? group.buckets : []) {
      const wk = inferWindowKey(bucket);
      if (wk !== '5h' && wk !== '7d') continue;
      let frac = finiteOrNull(bucket?.effectiveFraction);
      if (frac === null) {
        const remaining = finiteOrNull(bucket?.remainingFraction);
        frac = remaining === null ? null : (bucket?.blockedByWeekly ? 0 : remaining);
      }
      if (frac === null) continue;
      frac = Math.max(0, Math.min(1, frac));
      const key = pool + wk;
      const resetMs = bucket?.resetTime ? Date.parse(bucket.resetTime) : NaN;
      const entry = { frac, resetAtMs: Number.isFinite(resetMs) ? resetMs : null };
      if (!out[key] || frac < out[key].frac) out[key] = entry;
      found = true;
    }
  }
  if (!found && account?.scoreBreakdown && typeof account.scoreBreakdown === 'object') {
    const sb = account.scoreBreakdown;
    for (const def of WINDOW_DEFS) {
      const v = finiteOrNull(sb[def.key]);
      if (v !== null) out[def.key] = { frac: Math.max(0, Math.min(1, v)), resetAtMs: null };
    }
  }
  return out;
}

function poolsFor(policy) {
  return policy.pool === 'any' ? ['gemini', 'thirdParty'] : [policy.pool];
}

function windowsFor(policy) {
  return policy.window === 'both' ? ['5h', '7d'] : [policy.window];
}

function relevantDefs(policy) {
  const pools = poolsFor(policy);
  const wins = windowsFor(policy);
  return WINDOW_DEFS.filter(def => pools.includes(def.pool) && wins.includes(def.win));
}

/** 主可用度：所选额度池内所选窗口的最小有效比例；any 取两个池中较高者。 */
function availabilityOf(windows, policy) {
  const values = [];
  for (const pool of poolsFor(policy)) {
    const fracs = windowsFor(policy)
      .map(win => windows[pool + win])
      .filter(Boolean)
      .map(entry => entry.frac);
    if (fracs.length) values.push(Math.min(...fracs));
  }
  if (!values.length) return null;
  return policy.pool === 'any' ? Math.max(...values) : values[0];
}

/** 估算账号恢复到阈值以上的时间：每个池需要所有低于阈值的窗口都完成重置。 */
function recoveryAtOf(windows, policy, nowMs) {
  const threshold = policy.switchBelowPct / 100;
  const perPool = [];
  for (const pool of poolsFor(policy)) {
    const blocking = windowsFor(policy).map(win => windows[pool + win]).filter(entry => entry && entry.frac <= threshold);
    if (!blocking.length) continue;
    if (blocking.some(entry => !entry.resetAtMs || entry.resetAtMs <= nowMs)) continue;
    perPool.push(Math.max(...blocking.map(entry => entry.resetAtMs)));
  }
  return perPool.length ? Math.min(...perPool) : null;
}

function pct(fraction) {
  return fraction === null || fraction === undefined ? null : Math.round(fraction * 1000) / 10;
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function localDateKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function startOfLocalDay(ms) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function formatClock(ms, nowMs) {
  if (!Number.isFinite(ms)) return '未知时间';
  const d = new Date(ms);
  const hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  return localDateKey(ms) === localDateKey(nowMs) ? `今天 ${hm}` : `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${hm}`;
}

function sameCwd(a, b) {
  if (!a || !b) return false;
  const norm = value => path.resolve(String(value)).replace(/[\\/]+$/, '');
  return process.platform === 'win32' ? norm(a).toLowerCase() === norm(b).toLowerCase() : norm(a) === norm(b);
}

function hasExcludedTag(account, policy) {
  if (!policy.excludeTags.length || !Array.isArray(account?.tags)) return false;
  const excluded = new Set(policy.excludeTags.map(tag => tag.toLowerCase()));
  return account.tags.some(tag => excluded.has(String(tag).toLowerCase()));
}

/**
 * 纯函数评估：给出保持、切换、等待或无操作的结论与候选列表。
 */
function evaluateRouting({ overview, policy, nowMs, processCount = 0, openInterval = null }) {
  const accounts = Array.isArray(overview?.accounts) ? overview.accounts : [];
  const threshold = policy.switchBelowPct;
  const poolText = `${POOL_LABELS[policy.pool]} ${WINDOW_LABELS[policy.window]}`;
  const active = accounts.find(acc => acc.isActive) || null;
  const base = {
    action: 'none',
    reason: '',
    reasons: [],
    target: null,
    blockedBy: null,
    candidates: [],
    activeAccountId: active?.accountId || null,
    activeEmail: active?.email || null,
    activeAvailablePct: null,
    thresholdPct: threshold,
    recoveryAt: null
  };

  const candidates = accounts.filter(acc => !acc.isActive).map((acc) => {
    const windows = extractWindows(acc);
    const avail = availabilityOf(windows, policy);
    let why = '';
    if (!acc.hasCredential) why = '未保存登录凭据';
    else if (acc.disabled) why = '已停用';
    else if (acc.inCooldown) why = '冷却中';
    else if (hasExcludedTag(acc, policy)) why = '带有已排除的标签';
    else if (avail === null) why = '暂无额度数据';
    else if (avail * 100 <= threshold) why = `可用 ${pct(avail)}%，不高于阈值 ${threshold}%`;
    return {
      accountId: acc.accountId,
      email: acc.email,
      eligible: !why,
      score: Number(acc.effectiveScore) || 0,
      availablePct: pct(avail),
      priority: Number(acc.priority) || 50,
      lastUsedAtMs: Number(acc.lastUsedAtMs) || null,
      why: why || `可用 ${pct(avail)}%，评分 ${Number(acc.effectiveScore) || 0}`,
      _windows: windows
    };
  });
  const eligible = candidates.filter(c => c.eligible);
  const sorters = {
    balanced: (a, b) => b.score - a.score || (b.availablePct ?? 0) - (a.availablePct ?? 0),
    'fill-first': (a, b) => b.priority - a.priority || b.score - a.score,
    'round-robin': (a, b) => (a.lastUsedAtMs || 0) - (b.lastUsedAtMs || 0) || b.score - a.score
  };
  eligible.sort(sorters[policy.strategy] || sorters.balanced);
  const best = eligible[0] || null;
  const order = new Map(eligible.map((c, index) => [c.accountId, index]));
  base.candidates = candidates
    .sort((a, b) => (order.has(a.accountId) ? order.get(a.accountId) : 1e6) - (order.has(b.accountId) ? order.get(b.accountId) : 1e6)
      || b.score - a.score)
    .map(({ _windows, priority, lastUsedAtMs, ...rest }) => rest);

  if (!active) {
    base.reason = '未检测到当前 agy 登录账号。';
    base.reasons = [base.reason];
    return base;
  }

  const activeWindows = extractWindows(active);
  const activeAvail = availabilityOf(activeWindows, policy);
  base.activeAvailablePct = pct(activeAvail);
  const reasons = [];
  let hardBlocked = false;
  if (active.disabled) { reasons.push('当前账号已被停用'); hardBlocked = true; }
  if (active.inCooldown) { reasons.push('当前账号处于冷却期'); hardBlocked = true; }
  if (activeAvail !== null && activeAvail <= EXHAUSTED_FRACTION) { reasons.push(`当前账号 ${poolText} 额度已用尽`); hardBlocked = true; }
  else if (activeAvail !== null && activeAvail * 100 <= threshold) reasons.push(`当前账号 ${poolText} 可用 ${pct(activeAvail)}%，不高于阈值 ${threshold}%`);
  const triggered = reasons.length > 0;

  if (!triggered) {
    base.action = 'stay';
    base.reason = activeAvail === null
      ? `当前账号 ${active.email} 暂无 ${poolText} 额度数据，刷新额度后再评估。`
      : `当前账号 ${active.email} 可用 ${pct(activeAvail)}%，高于切换阈值 ${threshold}%。`;
    base.reasons = [base.reason];
    return base;
  }

  if (!best) {
    let earliest = null;
    for (const acc of accounts) {
      if (acc.disabled || (!acc.hasCredential && !acc.isActive)) continue;
      const at = recoveryAtOf(acc.isActive ? activeWindows : extractWindows(acc), policy, nowMs);
      if (at && (!earliest || at < earliest)) earliest = at;
    }
    base.action = 'wait';
    base.recoveryAt = earliest ? new Date(earliest).toISOString() : null;
    base.reason = earliest
      ? `没有可切换的账号，最早 ${formatClock(earliest, nowMs)} 恢复额度。`
      : '没有可切换的账号，暂无可预估的恢复时间。';
    base.reasons = [...reasons, base.reason];
    return base;
  }

  base.action = 'switch';
  base.target = { accountId: best.accountId, email: best.email };
  const dwellMs = policy.minDwellMinutes * MINUTE_MS;
  const dwellOk = hardBlocked || !openInterval || openInterval.accountId !== active.accountId || nowMs - openInterval.startMs >= dwellMs;
  if (policy.mode !== 'auto') base.blockedBy = 'mode';
  else if (!dwellOk) base.blockedBy = 'dwell';
  else if (processCount > 0) base.blockedBy = 'processes';
  const strategyText = { balanced: '综合评分最高', 'fill-first': '优先级最高', 'round-robin': '最久未使用' }[policy.strategy];
  base.reason = `${reasons[0]}，建议切换到 ${best.email}（${strategyText}，可用 ${best.availablePct}%）。`;
  base.reasons = [...reasons, `候选 ${eligible.length} 个，按${strategyText}选择 ${best.email}`];
  if (base.blockedBy === 'mode') base.reasons.push(policy.mode === 'assist' ? '当前为辅助模式，需要手动确认切换' : '当前为手动模式，不会自动切换');
  if (base.blockedBy === 'dwell') {
    const left = Math.ceil((dwellMs - (nowMs - openInterval.startMs)) / MINUTE_MS);
    base.reasons.push(`当前账号使用未满 ${policy.minDwellMinutes} 分钟，约 ${left} 分钟后再切换`);
  }
  if (base.blockedBy === 'processes') base.reasons.push(`有 ${processCount} 个 agy 进程在运行，切换会在进程全部退出后执行`);
  return base;
}

function leastSquaresSlope(points) {
  const n = points.length;
  const mx = points.reduce((s, p) => s + p.x, 0) / n;
  const my = points.reduce((s, p) => s + p.y, 0) / n;
  let num = 0;
  let den = 0;
  for (const p of points) {
    num += (p.x - mx) * (p.y - my);
    den += (p.x - mx) ** 2;
  }
  return den > 0 ? num / den : null;
}

/** 基于当前重置周期内的采样计算单个窗口的消耗速度与耗尽时间。 */
function forecastWindow(def, samples, current, nowMs) {
  const remainingPct = current ? pct(current.frac) : null;
  const resetAtMs = current?.resetAtMs || null;
  const result = {
    key: def.key,
    label: def.label,
    remainingPct,
    resetAt: resetAtMs ? new Date(resetAtMs).toISOString() : null,
    burnPctPerHour: null,
    etaExhaustAt: null,
    exhaustBeforeReset: null,
    confidence: 'none',
    sampleCount: 0
  };
  const pts = (samples || [])
    .filter(s => s[def.field] !== null && s[def.field] !== undefined)
    .map(s => ({ ts: s.ts, v: s[def.field], reset: s[`${def.field}Reset`] || null }))
    .sort((a, b) => a.ts - b.ts);
  if (!pts.length) return result;
  let start = pts.length - 1;
  while (start > 0) {
    const prev = pts[start - 1];
    const cur = pts[start];
    if (prev.v < cur.v - 0.005) break;
    if (prev.reset && cur.reset && Math.abs(prev.reset - cur.reset) > HOUR_MS) break;
    start--;
  }
  const segment = pts.slice(start);
  result.sampleCount = segment.length;
  const first = segment[0];
  const last = segment[segment.length - 1];
  const spanMs = last.ts - first.ts;
  if (segment.length < 2 || spanMs < 10 * MINUTE_MS || !(first.v - last.v > 0)) return result;
  let slope = leastSquaresSlope(segment.map(p => ({ x: (p.ts - first.ts) / HOUR_MS, y: p.v * 100 })));
  if (slope === null || slope >= 0) slope = ((last.v - first.v) * 100) / (spanMs / HOUR_MS);
  const burn = -slope;
  if (!(burn > 0)) return result;
  result.burnPctPerHour = Math.round(burn * 100) / 100;
  result.confidence = segment.length >= 4 && spanMs >= 30 * MINUTE_MS ? 'high' : 'low';
  const basePct = remainingPct !== null ? remainingPct : last.v * 100;
  if (basePct <= EXHAUSTED_FRACTION * 100) return result;
  const etaMs = last.ts + (basePct / burn) * HOUR_MS;
  result.etaExhaustAt = new Date(etaMs).toISOString();
  result.exhaustBeforeReset = resetAtMs ? etaMs < resetAtMs : null;
  return result;
}

function sampleFromQuota(quota) {
  const ts = finiteOrNull(quota?.updatedAtMs);
  if (!ts) return null;
  const windows = extractWindows({ quota });
  const sample = { ts };
  let any = false;
  for (const def of WINDOW_DEFS) {
    const entry = windows[def.key];
    sample[def.field] = entry ? Math.round(entry.frac * 1e6) / 1e6 : null;
    sample[`${def.field}Reset`] = entry?.resetAtMs || null;
    if (entry) any = true;
  }
  return any ? sample : null;
}

function normalizeCallRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  let ts = finiteOrNull(raw.timestamp);
  if (!ts && raw.created_at) ts = Date.parse(raw.created_at);
  if (!ts && raw.date) ts = Date.parse(raw.date);
  if (!Number.isFinite(ts) || ts <= 0) return null;
  const input = Math.max(0, Number(raw.inputTokens ?? raw.input_tokens ?? 0) || 0);
  const cache = Math.max(0, Number(raw.cacheReadTokens ?? raw.cacheTokens ?? 0) || 0);
  const output = Math.max(0, Number(raw.outputTokens ?? raw.output_tokens ?? 0) || 0);
  const total = Math.max(0, Number(raw.totalTokens ?? (input + cache + output)) || 0);
  const cost = finiteOrNull(raw.costUSD);
  return {
    ts,
    inputTokens: input,
    cacheTokens: cache,
    outputTokens: output,
    totalTokens: total,
    costUSD: cost !== null && cost >= 0 ? cost : 0
  };
}

function createRoutingEngine(options = {}) {
  const manager = options.manager;
  if (!manager || typeof manager.getOverview !== 'function') throw new Error('调度引擎需要账号管理器。');
  const stateDir = options.stateDir || manager.stateDir;
  if (!stateDir) throw new Error('调度引擎需要状态目录。');
  const statePath = path.join(stateDir, ROUTING_STATE_FILE);
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const appendLog = typeof options.appendLog === 'function' ? options.appendLog : () => {};
  const broadcast = typeof options.broadcast === 'function' ? options.broadcast : () => {};
  const tickMs = Math.max(1000, Number(options.tickMs) || DEFAULT_TICK_MS);
  const pendingTickMs = Math.min(tickMs, Math.max(1000, Number(options.pendingTickMs) || PENDING_TICK_MS));
  const firstTickDelayMs = Math.max(0, finiteOrNull(options.firstTickDelayMs) ?? 3000);
  const agDir = options.agDir || process.env.AG_DIR || path.join(os.homedir(), '.gemini', 'antigravity');

  let state = loadState();
  let lock = Promise.resolve();
  let timer = null;
  let notifyTimer = null;
  let started = false;
  let lastTickAt = null;
  let decisionSeq = 0;
  let lastRoutingSig = '';
  let lastAlertsSig = '';
  let expectedSwitch = null;
  const failureSeen = new Map();
  let callsCache = null;

  function loadState() {
    let raw = null;
    try {
      raw = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    } catch (err) {
      if (err?.code !== 'ENOENT') {
        try { fs.renameSync(statePath, `${statePath}.corrupt-${Date.now()}`); } catch {}
      }
      return createEmptyState();
    }
    return sanitizeLoadedState(raw);
  }

  function saveState() {
    try {
      atomicWritePrivateJson(statePath, state);
    } catch (err) {
      recordFailure('save-state', `调度状态保存失败：${err?.message || err}`);
    }
  }

  function serialize(fn) {
    const op = lock.then(fn, fn);
    lock = op.catch(() => {});
    return op;
  }

  function nextDecisionId(ts) {
    decisionSeq = (decisionSeq + 1) % 1e6;
    return `${ts.toString(36)}-${decisionSeq.toString(36)}`;
  }

  function pushDecision(kind, fields = {}) {
    const ts = now();
    const entry = {
      id: nextDecisionId(ts),
      ts,
      kind,
      fromEmail: fields.fromEmail || null,
      toEmail: fields.toEmail || null,
      fromAccountId: fields.fromAccountId || null,
      toAccountId: fields.toAccountId || null,
      reason: String(fields.reason || '').slice(0, 300),
      detail: fields.detail ? String(fields.detail).slice(0, 400) : ''
    };
    state.decisions.push(entry);
    if (state.decisions.length > DECISION_CAP) state.decisions.splice(0, state.decisions.length - DECISION_CAP);
    return entry;
  }

  function recordedRecently(kind, toAccountId, windowMs) {
    const since = now() - windowMs;
    for (let i = state.decisions.length - 1; i >= 0; i--) {
      const d = state.decisions[i];
      if (d.ts < since) break;
      if (d.kind === kind && d.toAccountId === toAccountId) return true;
    }
    return false;
  }

  function recordFailure(key, message, fields = {}) {
    const ts = now();
    const seen = failureSeen.get(key);
    if (seen && seen.message === message && ts - seen.ts < FAILURE_DEDUPE_MS) return false;
    failureSeen.set(key, { ts, message });
    pushDecision('failed', { ...fields, reason: message });
    appendLog({ level: 'warn', category: 'routing', action: key, message });
    return true;
  }

  function openInterval() {
    const last = state.ledger[state.ledger.length - 1];
    return last && last.endMs === null ? last : null;
  }

  function closeOpenInterval(nowMs) {
    const open = openInterval();
    if (open) open.endMs = Math.max(open.startMs, nowMs);
  }

  function openNewInterval(accountId, email, startMs, source) {
    state.ledger.push({ accountId, email: email || '', startMs, endMs: null, source });
    if (state.ledger.length > LEDGER_CAP) state.ledger.splice(0, state.ledger.length - LEDGER_CAP);
  }

  function bootstrapStartMs(overview, nowMs) {
    // 面板记录的最近一次切换时间之后的调用都属于当前账号；无记录时从本地今日零点开始归属。
    let evidence = 0;
    for (const acc of overview.accounts || []) {
      const used = Number(acc.lastUsedAtMs) || 0;
      if (used > evidence && used <= nowMs) evidence = used;
    }
    return Math.max(startOfLocalDay(nowMs), evidence);
  }

  function syncLedger(overview, nowMs) {
    const activeId = overview?.activeAccountId || null;
    const activeEmail = overview?.activeAccountEmail || '';
    const open = openInterval();
    if (!state.ledger.length) {
      if (!activeId) return false;
      openNewInterval(activeId, activeEmail, bootstrapStartMs(overview, nowMs), 'bootstrap');
      return true;
    }
    if (open && open.accountId === activeId) {
      if (activeEmail && open.email !== activeEmail) { open.email = activeEmail; return true; }
      return false;
    }
    if (!open && !activeId) return false;
    closeOpenInterval(nowMs);
    if (activeId) {
      const ownSwitch = expectedSwitch && expectedSwitch.accountId === activeId && nowMs - expectedSwitch.ts < 10 * MINUTE_MS;
      openNewInterval(activeId, activeEmail, nowMs, ownSwitch ? 'switch' : 'detected');
      if (ownSwitch && expectedSwitch.manual) {
        pushDecision('applied', {
          fromEmail: open?.email || null, fromAccountId: open?.accountId || null,
          toEmail: activeEmail, toAccountId: activeId, reason: '在账号页手动切换。', detail: '手动'
        });
      } else if (!ownSwitch) {
        pushDecision('detected', {
          fromEmail: open?.email || null,
          fromAccountId: open?.accountId || null,
          toEmail: activeEmail,
          toAccountId: activeId,
          reason: '检测到 agy 登录账号已在面板外变更。'
        });
      }
      expectedSwitch = null;
    }
    return true;
  }

  function recordSwitchLedger(newOverview, nowMs) {
    const activeId = newOverview?.activeAccountId || null;
    const open = openInterval();
    if (open && open.accountId === activeId) return false;
    closeOpenInterval(nowMs);
    if (activeId) openNewInterval(activeId, newOverview.activeAccountEmail || '', nowMs, 'switch');
    return true;
  }

  function recordSamples(overview, nowMs) {
    let changed = false;
    for (const acc of overview?.accounts || []) {
      if (!acc?.accountId) continue;
      for (const quota of [acc.previousQuota, acc.quota]) {
        const sample = sampleFromQuota(quota);
        if (!sample) continue;
        const list = state.quotaSamples[acc.accountId] || (state.quotaSamples[acc.accountId] = []);
        if (list.some(s => s.ts === sample.ts)) continue;
        list.push(sample);
        list.sort((a, b) => a.ts - b.ts);
        changed = true;
      }
    }
    const minTs = nowMs - SAMPLE_MAX_AGE_MS;
    for (const [id, list] of Object.entries(state.quotaSamples)) {
      const kept = list.filter(s => s.ts >= minTs).slice(-SAMPLE_CAP);
      if (kept.length !== list.length) changed = true;
      if (kept.length) state.quotaSamples[id] = kept;
      else delete state.quotaSamples[id];
    }
    return changed;
  }

  async function readOverview() {
    return await Promise.resolve(manager.getOverview());
  }

  async function safeOverview() {
    try {
      return await readOverview();
    } catch (err) {
      recordFailure('overview', `读取账号概览失败：${err?.message || err}`);
      return null;
    }
  }

  async function processesFrom(overview) {
    let rows = null;
    if (typeof options.listProcesses === 'function') {
      try { rows = await Promise.resolve(options.listProcesses()); } catch { rows = null; }
    }
    if (!Array.isArray(rows)) rows = Array.isArray(overview?.runningProcesses) ? overview.runningProcesses : [];
    return rows.map(row => ({
      pid: Number(row.pid) || 0,
      name: String(row.name || 'agy'),
      cwd: row.cwd ? String(row.cwd) : null,
      command: row.command || row.cmdline ? String(row.command || row.cmdline).slice(0, 120) : ''
    }));
  }

  async function readSessions() {
    if (typeof manager.getSessions !== 'function') return [];
    try {
      const scan = await Promise.resolve(manager.getSessions());
      return Array.isArray(scan?.sessions) ? scan.sessions : [];
    } catch {
      return [];
    }
  }

  function buildBusy(processes, sessions, nowMs) {
    const used = new Set();
    const rows = processes.map((proc) => {
      const matches = sessions
        .filter(s => sameCwd(s?.cwd, proc.cwd))
        .sort((a, b) => Number(Boolean(a.isSubagent)) - Number(Boolean(b.isSubagent)) || (Number(b.lastActiveMs) || 0) - (Number(a.lastActiveMs) || 0));
      const pick = matches.find(s => !used.has(s.sessionId)) || matches[0] || null;
      if (pick) used.add(pick.sessionId);
      const lastActiveMs = pick ? Number(pick.lastActiveMs) || null : null;
      return {
        pid: proc.pid,
        name: proc.name,
        cwd: proc.cwd,
        session: pick ? {
          sessionId: pick.sessionId || null,
          shortId: pick.shortId || (pick.sessionId ? String(pick.sessionId).slice(0, 8) : null),
          title: String(pick.title || pick.titlePreview || pick.parentTitle || '').slice(0, 140),
          status: pick.status || 'unknown',
          lastActiveMs
        } : null,
        idleMinutes: lastActiveMs ? Math.max(0, Math.floor((nowMs - lastActiveMs) / MINUTE_MS)) : null
      };
    });
    return { processCount: processes.length, canSwitch: processes.length === 0, processes: rows };
  }

  function forecastFromOverview(overview, accountId, nowMs) {
    const acc = (overview?.accounts || []).find(a => a.accountId === accountId);
    if (!acc) return null;
    const windows = extractWindows(acc);
    const samples = state.quotaSamples[accountId] || [];
    return {
      accountId: acc.accountId,
      email: acc.email,
      isActive: Boolean(acc.isActive),
      quotaUpdatedAtMs: Number(acc.quota?.updatedAtMs) || null,
      windows: WINDOW_DEFS.map(def => forecastWindow(def, samples, windows[def.key], nowMs))
    };
  }

  function computeNextRefresh(overview) {
    const policy = state.policy;
    if (!policy.autoRefresh.enabled) return { activeAt: null, nextAccountAt: null };
    const accounts = overview?.accounts || [];
    const active = accounts.find(a => a.isActive);
    const activeAt = active
      ? Math.max(Number(active.quota?.updatedAtMs) || 0, state.lastRefresh.activeMs || 0) + policy.autoRefresh.activeEveryMin * MINUTE_MS
      : null;
    let nextAccountAt = null;
    for (const acc of accounts) {
      if (acc.isActive || !acc.hasCredential || acc.disabled) continue;
      const due = Math.max(Number(acc.quota?.updatedAtMs) || 0, state.lastRefresh.perAccount[acc.accountId] || 0)
        + policy.autoRefresh.allEveryMin * MINUTE_MS;
      if (nextAccountAt === null || due < nextAccountAt) nextAccountAt = due;
    }
    return { activeAt, nextAccountAt };
  }

  function buildAlerts(overview, decision, forecast, processes, nowMs) {
    const items = [];
    const policy = state.policy;
    const accounts = overview?.accounts || [];
    const active = accounts.find(a => a.isActive) || null;
    const poolText = `${POOL_LABELS[policy.pool]} ${WINDOW_LABELS[policy.window]}`;
    const best = decision?.target || null;
    const scheduleAction = best ? { kind: 'schedule', accountId: best.accountId, label: `预约切换到 ${best.email}` } : { kind: 'open-routing', label: '查看调度' };
    const add = item => items.push({ ts: nowMs, ...item });

    if (active) {
      const avail = availabilityOf(extractWindows(active), policy);
      if (avail !== null && avail <= EXHAUSTED_FRACTION) {
        add({
          id: 'active-exhausted', level: 'critical', accountId: active.accountId,
          title: '当前账号额度已用尽',
          detail: `${active.email} 的 ${poolText} 额度已用完${best ? `，建议切换到 ${best.email}` : ''}。`,
          action: scheduleAction
        });
      } else if (avail !== null && avail * 100 <= policy.switchBelowPct) {
        add({
          id: 'below-threshold', level: 'warning', accountId: active.accountId,
          title: '当前账号低于切换阈值',
          detail: `${poolText} 剩余 ${pct(avail)}%，阈值 ${policy.switchBelowPct}%。`,
          action: scheduleAction
        });
      }
      const relevant = new Set(relevantDefs(policy).map(def => def.key));
      for (const win of forecast?.windows || []) {
        if (!relevant.has(win.key) || win.exhaustBeforeReset !== true) continue;
        add({
          id: `forecast-${win.key}`, level: 'warning', accountId: active.accountId,
          title: `${win.label} 预计在重置前用尽`,
          detail: `按每小时约 ${win.burnPctPerHour}% 的速度，${formatClock(Date.parse(win.etaExhaustAt), nowMs)} 用尽，${formatClock(Date.parse(win.resetAt), nowMs)} 才重置。`,
          action: { kind: 'open-routing', label: '查看调度' }
        });
      }
      const updatedAt = Number(active.quota?.updatedAtMs) || 0;
      if (!updatedAt || nowMs - updatedAt > QUOTA_STALE_ALERT_MS) {
        add({
          id: 'quota-stale', level: 'info', accountId: active.accountId,
          title: '当前账号额度数据较旧',
          detail: updatedAt ? `上次更新于 ${formatClock(updatedAt, nowMs)}。` : '尚未读取过额度。',
          action: { kind: 'refresh', accountId: active.accountId, label: '刷新额度' }
        });
      }
    }
    if (decision?.action === 'wait') {
      add({
        id: 'all-exhausted', level: 'warning',
        title: '没有可切换的账号',
        detail: decision.recoveryAt
          ? `所有可用账号都低于阈值，最早 ${formatClock(Date.parse(decision.recoveryAt), nowMs)} 恢复。`
          : '所有可用账号都低于阈值或不可用。',
        action: { kind: 'open-routing', label: '查看调度' }
      });
    }
    const pending = state.pendingSwitch;
    if (pending && nowMs - pending.requestedAtMs > PENDING_ALERT_MS) {
      add({
        id: 'pending-waiting', level: 'info', accountId: pending.accountId,
        title: '预约切换仍在等待',
        detail: `切换到 ${pending.email} 已等待 ${Math.floor((nowMs - pending.requestedAtMs) / MINUTE_MS)} 分钟，还有 ${processes.length} 个 agy 进程在运行。`,
        action: { kind: 'open-routing', label: '查看调度' }
      });
    }
    for (const acc of accounts) {
      if (acc.lastVerifyOk !== false) continue;
      add({
        id: `verify-${acc.accountId}`, level: 'warning', accountId: acc.accountId,
        title: '账号凭据验证失败',
        detail: `${acc.email} 上次验证未通过，可能需要重新登录。`,
        action: { kind: 'open-account', accountId: acc.accountId, label: '查看账号' }
      });
    }
    if (overview?.activeAccountId && overview.currentAccountSaved === false) {
      add({
        id: 'current-unsaved', level: 'warning', accountId: overview.activeAccountId,
        title: '当前登录账号尚未保存',
        detail: `${overview.activeAccountEmail || '当前账号'} 未保存到账号库，切走后将无法切回。`,
        action: { kind: 'import-current', label: '保存当前账号' }
      });
    }
    const rank = { critical: 0, warning: 1, info: 2 };
    items.sort((a, b) => rank[a.level] - rank[b.level]);
    return items;
  }

  function snapshot(overview, processes, nowMs) {
    const decision = overview
      ? evaluateRouting({ overview, policy: state.policy, nowMs, processCount: processes.length, openInterval: openInterval() })
      : { ...evaluateRouting({ overview: { accounts: [] }, policy: state.policy, nowMs }), reason: '账号概览暂不可用。', reasons: ['账号概览暂不可用。'] };
    const forecast = overview?.activeAccountId ? forecastFromOverview(overview, overview.activeAccountId, nowMs) : null;
    const alerts = overview ? buildAlerts(overview, decision, forecast, processes, nowMs) : [];
    return { decision, forecast, alerts };
  }

  function routingSignature(snap, processes) {
    const last = state.decisions[state.decisions.length - 1];
    return JSON.stringify([
      state.policy, state.pendingSwitch, snap.decision.action, snap.decision.target?.accountId || null,
      snap.decision.blockedBy, snap.decision.reason, last?.id || null, state.ledger.length, processes.length
    ]);
  }

  function emitChanges(snap, processes) {
    const routingSig = routingSignature(snap, processes);
    if (routingSig !== lastRoutingSig) {
      lastRoutingSig = routingSig;
      broadcast('routing-changed', { action: snap.decision.action, pending: Boolean(state.pendingSwitch) });
    }
    const alertsSig = JSON.stringify(snap.alerts.map(a => [a.id, a.level, a.detail]));
    if (alertsSig !== lastAlertsSig) {
      lastAlertsSig = alertsSig;
      broadcast('alerts-changed', { count: snap.alerts.length });
    }
  }

  async function applySwitch(accountId, source, reason, overview) {
    const prevId = overview?.activeAccountId || null;
    const prevEmail = overview?.activeAccountEmail || null;
    const target = (overview?.accounts || []).find(a => a.accountId === accountId);
    const targetEmail = target?.email || state.pendingSwitch?.email || accountId;
    expectedSwitch = { accountId, ts: now() };
    let out;
    try {
      out = await Promise.resolve(manager.switchAccount(accountId));
    } catch (err) {
      expectedSwitch = null;
      if (err?.code === 'AGY_RUNNING') return { applied: false, busy: true, error: err };
      recordFailure(`switch-${accountId}`, `切换到 ${targetEmail} 失败：${err?.message || err}`, {
        fromEmail: prevEmail, fromAccountId: prevId, toEmail: targetEmail, toAccountId: accountId
      });
      if (state.pendingSwitch?.accountId === accountId) state.pendingSwitch = null;
      return { applied: false, busy: false, error: err };
    }
    const nowMs = now();
    const newOverview = out && typeof out === 'object' && Array.isArray(out.accounts) ? out : await safeOverview();
    recordSwitchLedger(newOverview || { activeAccountId: accountId, activeAccountEmail: targetEmail }, nowMs);
    expectedSwitch = null;
    pushDecision('applied', {
      fromEmail: prevEmail, fromAccountId: prevId, toEmail: targetEmail, toAccountId: accountId,
      reason: reason || (source === 'auto' ? '自动调度切换' : '手动切换'),
      detail: source === 'auto' ? '自动' : '手动'
    });
    state.pendingSwitch = null;
    appendLog({
      level: 'audit', category: 'routing', action: 'switch_applied',
      message: `已切换 agy 登录账号到 ${targetEmail}（${source === 'auto' ? '自动调度' : '预约'}）`,
      detail: reason || ''
    });
    broadcast('accounts-changed', { source: 'routing' });
    return { applied: true, overview: newOverview };
  }

  function setPending(target, source, reason) {
    state.pendingSwitch = {
      accountId: target.accountId,
      email: target.email,
      reason: String(reason || '').slice(0, 240),
      requestedAtMs: now(),
      source
    };
  }

  function cancelPendingInternal(reason, fields = {}) {
    const pending = state.pendingSwitch;
    if (!pending) return false;
    state.pendingSwitch = null;
    pushDecision('cancelled', { toEmail: pending.email, toAccountId: pending.accountId, reason, ...fields });
    return true;
  }

  async function runRefresh(overview, nowMs, forceActive) {
    const policy = state.policy;
    let current = overview;
    let changed = false;
    const accounts = current?.accounts || [];
    const active = accounts.find(a => a.isActive);
    const activeLast = Math.max(Number(active?.quota?.updatedAtMs) || 0, state.lastRefresh.activeMs || 0);
    const refreshActive = active && typeof manager.refreshActiveQuota === 'function'
      && (forceActive || (policy.autoRefresh.enabled && nowMs - activeLast >= policy.autoRefresh.activeEveryMin * MINUTE_MS));
    if (refreshActive) {
      state.lastRefresh.activeMs = nowMs;
      changed = true;
      try {
        const out = await Promise.resolve(manager.refreshActiveQuota());
        if (out && Array.isArray(out.accounts)) current = out;
        failureSeen.delete('refresh-active');
      } catch (err) {
        recordFailure('refresh-active', `刷新当前账号额度失败：${err?.message || err}`, { toEmail: active.email, toAccountId: active.accountId });
      }
    }
    if (policy.autoRefresh.enabled && typeof manager.refreshAccount === 'function') {
      let stalest = null;
      let stalestAt = Infinity;
      for (const acc of (current?.accounts || [])) {
        if (acc.isActive || !acc.hasCredential || acc.disabled) continue;
        const last = Math.max(Number(acc.quota?.updatedAtMs) || 0, state.lastRefresh.perAccount[acc.accountId] || 0);
        if (nowMs - last < policy.autoRefresh.allEveryMin * MINUTE_MS) continue;
        if (last < stalestAt) { stalest = acc; stalestAt = last; }
      }
      if (stalest) {
        state.lastRefresh.perAccount[stalest.accountId] = nowMs;
        changed = true;
        try {
          const out = await Promise.resolve(manager.refreshAccount(stalest.accountId));
          if (out && Array.isArray(out.accounts)) current = out;
          failureSeen.delete(`refresh-${stalest.accountId}`);
        } catch (err) {
          recordFailure(`refresh-${stalest.accountId}`, `刷新 ${stalest.email} 额度失败：${err?.message || err}`, { toEmail: stalest.email, toAccountId: stalest.accountId });
        }
      }
    }
    return { overview: current, changed };
  }

  async function tickInner({ forceRefreshActive = false } = {}) {
    const nowMs = now();
    let changed = false;
    let overview = await safeOverview();
    if (!overview) {
      lastTickAt = nowMs;
      return null;
    }
    changed = syncLedger(overview, nowMs) || changed;
    const refreshed = await runRefresh(overview, nowMs, forceRefreshActive);
    overview = refreshed.overview;
    changed = refreshed.changed || changed;
    if (refreshed.changed) changed = syncLedger(overview, now()) || changed;
    changed = recordSamples(overview, nowMs) || changed;
    if (forceRefreshActive) {
      pushDecision('refreshed', { toEmail: overview.activeAccountEmail, toAccountId: overview.activeAccountId, reason: '已手动触发调度检查并刷新当前账号额度。' });
      changed = true;
    }

    let processes = await processesFrom(overview);
    const decision = evaluateRouting({ overview, policy: state.policy, nowMs, processCount: processes.length, openInterval: openInterval() });
    const policy = state.policy;
    const pending = state.pendingSwitch;
    if (pending) {
      const target = (overview.accounts || []).find(a => a.accountId === pending.accountId);
      if (!target || !target.hasCredential || target.disabled) {
        changed = cancelPendingInternal('预约目标账号已不可用，已取消预约。') || changed;
      } else if (target.isActive) {
        changed = cancelPendingInternal('预约目标已是当前账号，无需切换。') || changed;
      } else if (pending.source === 'auto' && decision.action === 'stay') {
        changed = cancelPendingInternal('当前账号额度已恢复，取消自动预约。') || changed;
      } else if (processes.length === 0) {
        const result = await applySwitch(pending.accountId, pending.source, pending.reason, overview);
        if (result.applied || !result.busy) changed = true;
        if (result.applied && result.overview) overview = result.overview;
      }
    } else if (policy.mode === 'auto' && decision.action === 'switch' && decision.target
      && decision.blockedBy !== 'dwell' && decision.blockedBy !== 'mode'
      && !recordedRecently('failed', decision.target.accountId, FAILURE_DEDUPE_MS)) {
      if (processes.length === 0) {
        const result = await applySwitch(decision.target.accountId, 'auto', decision.reason, overview);
        if (!result.applied && result.busy && policy.deferWhenBusy) {
          setPending(decision.target, 'auto', decision.reason);
          pushDecision('scheduled', {
            fromEmail: overview.activeAccountEmail, fromAccountId: overview.activeAccountId,
            toEmail: decision.target.email, toAccountId: decision.target.accountId, reason: decision.reason, detail: '自动'
          });
        }
        if (result.applied && result.overview) overview = result.overview;
        changed = true;
      } else if (policy.deferWhenBusy) {
        setPending(decision.target, 'auto', decision.reason);
        pushDecision('scheduled', {
          fromEmail: overview.activeAccountEmail, fromAccountId: overview.activeAccountId,
          toEmail: decision.target.email, toAccountId: decision.target.accountId,
          reason: decision.reason, detail: `自动，等待 ${processes.length} 个 agy 进程退出`
        });
        appendLog({
          level: 'audit', category: 'routing', action: 'switch_scheduled',
          message: `已自动预约切换到 ${decision.target.email}，将在 agy 进程全部退出后执行`, detail: decision.reason
        });
        changed = true;
      } else if (!recordedRecently('blocked', decision.target.accountId, HOUR_MS)) {
        pushDecision('blocked', {
          fromEmail: overview.activeAccountEmail, fromAccountId: overview.activeAccountId,
          toEmail: decision.target.email, toAccountId: decision.target.accountId,
          reason: `${decision.reason} 有 ${processes.length} 个 agy 进程在运行，且未开启忙碌时预约。`
        });
        changed = true;
      }
    } else if (policy.mode === 'assist' && decision.action === 'switch' && decision.target
      && !recordedRecently('recommend', decision.target.accountId, HOUR_MS)) {
      pushDecision('recommend', {
        fromEmail: overview.activeAccountEmail, fromAccountId: overview.activeAccountId,
        toEmail: decision.target.email, toAccountId: decision.target.accountId, reason: decision.reason
      });
      changed = true;
    }

    if (changed) {
      changed = recordSamples(overview, now()) || changed;
      saveState();
    }
    lastTickAt = nowMs;
    processes = await processesFrom(overview);
    const snap = snapshot(overview, processes, now());
    emitChanges(snap, processes);
    return overview;
  }

  async function tick(opts = {}) {
    return serialize(async () => {
      try {
        return await tickInner(opts);
      } catch (err) {
        recordFailure('tick', `调度检查出错：${err?.message || err}`);
        try { saveState(); } catch {}
        return null;
      }
    }).finally(() => { if (started) scheduleNext(); });
  }

  function scheduleNext(delay = null) {
    if (!started) return;
    if (timer) clearTimeout(timer);
    const wait = delay !== null ? delay : (state.pendingSwitch ? pendingTickMs : tickMs);
    timer = setTimeout(() => { timer = null; void tick(); }, wait);
    timer.unref?.();
  }

  function start() {
    if (started) return;
    started = true;
    scheduleNext(firstTickDelayMs);
  }

  function stop() {
    started = false;
    if (timer) clearTimeout(timer);
    if (notifyTimer) clearTimeout(notifyTimer);
    timer = null;
    notifyTimer = null;
  }

  function notifyAccountsChanged() {
    if (notifyTimer) clearTimeout(notifyTimer);
    notifyTimer = setTimeout(() => { notifyTimer = null; void tick(); }, Math.max(0, finiteOrNull(options.notifyDebounceMs) ?? 1500));
    notifyTimer.unref?.();
  }

  async function getState() {
    const nowMs = now();
    const overview = await safeOverview();
    const processes = await processesFrom(overview);
    const sessions = processes.length ? await readSessions() : [];
    const snap = snapshot(overview, processes, nowMs);
    const first = state.ledger[0];
    return {
      ok: true,
      running: started,
      policy: state.policy,
      pendingSwitch: state.pendingSwitch,
      decision: snap.decision,
      alerts: snap.alerts,
      busy: buildBusy(processes, sessions, nowMs),
      forecast: snap.forecast,
      lastTickAt,
      nextRefresh: computeNextRefresh(overview),
      ledgerSinceMs: first ? first.startMs : null,
      generatedAt: nowMs
    };
  }

  async function forecastFor(accountId) {
    const overview = await safeOverview();
    const result = forecastFromOverview(overview, String(accountId || ''), now());
    if (!result) throw new CliAccountError('ACCOUNT_NOT_FOUND', '找不到这个账号。', 404);
    return { ok: true, ...result };
  }

  async function getForecast() {
    const nowMs = now();
    const overview = await safeOverview();
    const accounts = (overview?.accounts || []).map(acc => forecastFromOverview(overview, acc.accountId, nowMs)).filter(Boolean);
    return { ok: true, generatedAt: nowMs, activeAccountId: overview?.activeAccountId || null, accounts };
  }

  async function getAlerts() {
    const nowMs = now();
    const overview = await safeOverview();
    const processes = await processesFrom(overview);
    return { ok: true, items: snapshot(overview, processes, nowMs).alerts };
  }

  function updatePolicy(partial) {
    return serialize(async () => {
      const input = partial && typeof partial === 'object' && partial.policy && typeof partial.policy === 'object' ? partial.policy : partial;
      const next = normalizePolicy(input, state.policy, true);
      const before = JSON.stringify(state.policy);
      state.policy = next;
      saveState();
      if (before !== JSON.stringify(next)) {
        appendLog({
          level: 'audit', category: 'routing', action: 'policy',
          message: `已更新调度策略：${{ manual: '手动', assist: '辅助', auto: '自动' }[next.mode]}模式，阈值 ${next.switchBelowPct}%`
        });
      }
    }).then(async () => {
      if (started) notifyAccountsChanged();
      return getState();
    });
  }

  function scheduleSwitch(accountId, opts = {}) {
    const source = opts.source === 'auto' ? 'auto' : 'manual';
    return serialize(async () => {
      const cleanId = String(accountId || '').trim();
      const overview = await readOverview();
      const target = (overview?.accounts || []).find(a => a.accountId === cleanId);
      if (!target) throw new CliAccountError('ACCOUNT_NOT_FOUND', '找不到这个已保存账号。', 404);
      if (!target.hasCredential) throw new CliAccountError('ACCOUNT_CREDENTIAL_MISSING', '目标账号缺少有效登录凭据，请重新保存。', 409);
      if (target.isActive) throw new CliAccountError('ALREADY_ACTIVE', '目标账号已是当前登录账号。', 409);
      const reason = typeof opts.reason === 'string' && opts.reason.trim()
        ? opts.reason.trim().slice(0, 240)
        : (source === 'auto' ? '自动调度' : `手动预约切换到 ${target.email}`);
      syncLedger(overview, now());
      const processes = await processesFrom(overview);
      let applied = false;
      let resultOverview = overview;
      if (processes.length === 0) {
        const result = await applySwitch(cleanId, source, reason, overview);
        if (result.applied) {
          applied = true;
          resultOverview = result.overview || overview;
        } else if (!result.busy) {
          saveState();
          throw result.error instanceof CliAccountError
            ? result.error
            : new CliAccountError('SWITCH_FAILED', '账号切换失败，请稍后重试。', 500);
        }
      }
      if (!applied) {
        const replaced = state.pendingSwitch && state.pendingSwitch.accountId !== cleanId ? state.pendingSwitch : null;
        setPending(target, source, reason);
        pushDecision('scheduled', {
          fromEmail: overview.activeAccountEmail, fromAccountId: overview.activeAccountId,
          toEmail: target.email, toAccountId: target.accountId, reason,
          detail: `${source === 'auto' ? '自动' : '手动'}，等待 ${processes.length} 个 agy 进程退出${replaced ? `，替换原预约 ${replaced.email}` : ''}`
        });
        appendLog({
          level: 'audit', category: 'routing', action: 'switch_scheduled',
          message: `已预约切换到 ${target.email}，将在 agy 进程全部退出后执行`,
          detail: `当前有 ${processes.length} 个 agy 进程在运行`
        });
      }
      recordSamples(resultOverview, now());
      saveState();
      return { applied, overview: resultOverview };
    }).then(async ({ applied, overview }) => {
      if (started) scheduleNext();
      return { ok: true, applied, overview, state: await getState() };
    });
  }

  function cancelPending() {
    return serialize(async () => {
      const pending = state.pendingSwitch;
      if (cancelPendingInternal('已手动取消预约切换。')) {
        saveState();
        appendLog({ level: 'audit', category: 'routing', action: 'switch_cancelled', message: `已取消预约切换到 ${pending.email}` });
      }
    }).then(() => getState());
  }

  async function runNow() {
    const overview = await tick({ forceRefreshActive: true });
    return { ...(await getState()), overview: overview || null };
  }

  /** 账号页直接切换前调用，使并发的定时检查把这次变更识别为面板切换。 */
  function expectManualSwitch(accountId) {
    if (accountId) expectedSwitch = { accountId: String(accountId), ts: now(), manual: true };
  }

  function onManualSwitch(newOverview) {
    return serialize(async () => {
      const overview = newOverview && Array.isArray(newOverview.accounts) ? newOverview : await safeOverview();
      if (!overview) return;
      const nowMs = now();
      const open = openInterval();
      if (expectedSwitch?.manual && expectedSwitch.accountId !== overview.activeAccountId) expectedSwitch = null;
      if (!state.ledger.length) {
        syncLedger(overview, nowMs);
        saveState();
        return;
      }
      if (open && open.accountId === overview.activeAccountId) {
        if (expectedSwitch?.manual && expectedSwitch.accountId === overview.activeAccountId) expectedSwitch = null;
        return;
      }
      expectedSwitch = null;
      recordSwitchLedger(overview, nowMs);
      pushDecision('applied', {
        fromEmail: open?.email || null, fromAccountId: open?.accountId || null,
        toEmail: overview.activeAccountEmail, toAccountId: overview.activeAccountId,
        reason: '在账号页手动切换。', detail: '手动'
      });
      if (state.pendingSwitch?.accountId === overview.activeAccountId) state.pendingSwitch = null;
      recordSamples(overview, nowMs);
      saveState();
    }).catch(() => {});
  }

  function getHistory(opts = {}) {
    const limit = clampNumber(finiteOrNull(opts.limit) ?? 100, 1, DECISION_CAP);
    return {
      ok: true,
      decisions: state.decisions.slice(-limit).reverse(),
      ledger: state.ledger.slice(-limit).reverse()
    };
  }

  async function defaultLoadCalls() {
    const collector = require('./meter-collector');
    let ledgerKey = '';
    let ledgerCalls = [];
    try {
      const ledgerPath = collector.getPricingLedgerPath(agDir);
      const st = fs.statSync(ledgerPath);
      ledgerKey = `${st.mtimeMs}:${st.size}`;
    } catch {}
    let history = null;
    if (typeof manager.getSharedHistory === 'function') {
      try { history = await manager.getSharedHistory(false); } catch { history = null; }
    }
    if (callsCache && callsCache.ledgerKey === ledgerKey && callsCache.history === history) return callsCache.calls;
    const byId = new Map();
    const add = (raw, fallbackCost) => {
      if (String(raw?.source || '').toLowerCase() !== 'cli') return;
      const call = normalizeCallRecord(raw);
      if (!call) return;
      if (!call.costUSD && Number.isFinite(fallbackCost)) call.costUSD = fallbackCost;
      const key = raw.callId ? String(raw.callId) : `${raw.cascadeId || ''}:${raw.stepIndex ?? ''}:${call.ts}`;
      if (!byId.has(key)) byId.set(key, call);
    };
    if (ledgerKey) {
      try {
        const ledger = collector.loadPricingLedger(agDir, { readOnly: true });
        if (ledger && !ledger.__corrupted && !ledger.__unreadable && ledger.calls) ledgerCalls = Object.values(ledger.calls);
      } catch {}
      for (const raw of ledgerCalls) add(raw);
    }
    if (history) {
      const costById = new Map();
      for (const row of Array.isArray(history.recentRequestLogs) ? history.recentRequestLogs : []) {
        if (row?.callId && Number.isFinite(Number(row.costUSD))) costById.set(row.callId, Number(row.costUSD));
      }
      for (const raw of Array.isArray(history.speedRecords) ? history.speedRecords : []) {
        let cost = costById.get(raw?.callId);
        if (!Number.isFinite(cost) && typeof collector.calculateRequestApiCost === 'function' && (raw?.model || raw?.modelKey)) {
          try {
            const calc = collector.calculateRequestApiCost({ ...raw, model: raw.modelExactId || raw.model || raw.modelKey });
            if (calc?.isPriced) cost = Number(calc.costUSD) || 0;
          } catch {}
        }
        add(raw, cost);
      }
      for (const raw of Array.isArray(history.recentRequestLogs) ? history.recentRequestLogs : []) add(raw);
    }
    const calls = [...byId.values()];
    callsCache = { ledgerKey, history, calls };
    return calls;
  }

  async function loadCalls() {
    if (typeof options.loadCalls === 'function') {
      const rows = await Promise.resolve(options.loadCalls());
      return (Array.isArray(rows) ? rows : [])
        .filter(row => !row?.source || String(row.source).toLowerCase() === 'cli')
        .map(normalizeCallRecord)
        .filter(Boolean);
    }
    return defaultLoadCalls();
  }

  function periodStartMs(period, nowMs) {
    if (period === 'today') return startOfLocalDay(nowMs);
    if (period === 'week') {
      const d = new Date(startOfLocalDay(nowMs));
      d.setDate(d.getDate() - 6);
      return d.getTime();
    }
    if (period === 'month') {
      const d = new Date(nowMs);
      return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
    }
    return -Infinity;
  }

  async function getAttribution(opts = {}) {
    const period = PERIODS.includes(opts.period) ? opts.period : 'today';
    const nowMs = now();
    // 账本为空时先建立当前账号的使用区间，保证当前账号能看到今日用量
    if (!state.ledger.length) {
      await serialize(async () => {
        const overview = await safeOverview();
        if (overview && syncLedger(overview, nowMs)) saveState();
      });
    }
    const overview = await safeOverview();
    const calls = await loadCalls();
    const since = periodStartMs(period, nowMs);
    const ledger = state.ledger.slice().sort((a, b) => a.startMs - b.startMs);
    const rows = new Map();
    const ensureRow = (accountId, email) => {
      if (!rows.has(accountId)) {
        rows.set(accountId, {
          accountId, email: email || '', isActive: false,
          totalTokens: 0, inputTokens: 0, outputTokens: 0, cacheTokens: 0, requests: 0, costUSD: 0, lastCallAt: null
        });
      }
      return rows.get(accountId);
    };
    for (const acc of overview?.accounts || []) {
      const row = ensureRow(acc.accountId, acc.email);
      row.isActive = Boolean(acc.isActive);
    }
    const unattributed = { totalTokens: 0, requests: 0, costUSD: 0 };
    const daily = new Map();
    const findInterval = (ts) => {
      let lo = 0;
      let hi = ledger.length - 1;
      let found = -1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (ledger[mid].startMs <= ts) { found = mid; lo = mid + 1; } else hi = mid - 1;
      }
      if (found < 0) return null;
      const interval = ledger[found];
      return interval.endMs === null || ts < interval.endMs ? interval : null;
    };
    for (const call of calls) {
      if (call.ts < since || call.ts > nowMs + MINUTE_MS) continue;
      const dateKey = localDateKey(call.ts);
      const day = daily.get(dateKey) || { date: dateKey, byAccount: {}, unattributed: 0 };
      daily.set(dateKey, day);
      const interval = findInterval(call.ts);
      if (!interval) {
        unattributed.totalTokens += call.totalTokens;
        unattributed.requests += 1;
        unattributed.costUSD += call.costUSD;
        day.unattributed += call.totalTokens;
        continue;
      }
      const row = ensureRow(interval.accountId, interval.email);
      row.totalTokens += call.totalTokens;
      row.inputTokens += call.inputTokens;
      row.outputTokens += call.outputTokens;
      row.cacheTokens += call.cacheTokens;
      row.requests += 1;
      row.costUSD += call.costUSD;
      if (!row.lastCallAt || call.ts > row.lastCallAt) row.lastCallAt = call.ts;
      day.byAccount[interval.accountId] = (day.byAccount[interval.accountId] || 0) + call.totalTokens;
    }
    const round4 = v => Math.round(v * 10000) / 10000;
    const accounts = [...rows.values()]
      .map(row => ({ ...row, costUSD: round4(row.costUSD) }))
      .sort((a, b) => Number(b.isActive) - Number(a.isActive) || b.totalTokens - a.totalTokens);
    return {
      ok: true,
      period,
      sinceMs: Number.isFinite(since) ? since : null,
      ledgerSinceMs: ledger[0] ? ledger[0].startMs : null,
      accounts,
      unattributed: { ...unattributed, costUSD: round4(unattributed.costUSD) },
      daily: [...daily.values()].sort((a, b) => a.date.localeCompare(b.date))
    };
  }

  return {
    statePath,
    start,
    stop,
    tick,
    notifyAccountsChanged,
    getState,
    forecastFor,
    getForecast,
    getAlerts,
    updatePolicy,
    scheduleSwitch,
    cancelPending,
    runNow,
    expectManualSwitch,
    onManualSwitch,
    getHistory,
    getAttribution,
    isRunning: () => started
  };
}

module.exports = {
  ROUTING_STATE_VERSION,
  ROUTING_STATE_FILE,
  defaultPolicy,
  normalizePolicy,
  extractWindows,
  availabilityOf,
  evaluateRouting,
  forecastWindow,
  createRoutingEngine
};
