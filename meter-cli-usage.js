'use strict';

/**
 * agy 会话的 Token 用量。
 *
 * 增量读取 ~/.gemini/antigravity-cli/brain/<会话>/ 下的 transcript.jsonl，取出每次模型请求的
 * Token 与耗时；transcript 没写的模型、首字时间和生成时长，从 agy 的会话库
 * conversations/<会话>.db 按步骤补上。按内置参考价估算 API 费用与缓存节省；再按时间、模型、
 * 账号和会话汇总。只读 agy 的文件。请求属于哪个账号，按管理台记录的登录时间线判断。
 */

const fs = require('fs');
const path = require('path');
const { parseContextWindow } = require('./meter-cli-agy');
const { createConversationDb } = require('./meter-cli-convdb');

const DAY_MS = 86400000;
const READ_CHUNK_BYTES = 1 << 20;
const SCAN_FRESH_MS = 4000;
const TIMELINE_FILE = 'cli-account-timeline-v1.json';
const PREFS_FILE = 'cli-console-usage.json';
const USAGE_RANGES = ['today', '7d', '30d', 'month', 'year', 'all'];
const UNATTRIBUTED = 'unattributed';
const HEATMAP_DAYS = 371;
const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const MIN_CONTEXT_TOKENS = 8000;
const MAX_CONTEXT_TOKENS = 4 * 1024 * 1024;
const MAX_BUDGETS = 64;
// A request whose prompt is at most this share of the context before it, and stays there, marks a compaction.
const COMPACTION_DROP = 0.6;
const COMPACTION_CONFIRM = 0.75;
const COMPACTION_MIN_TOKENS = 20000;
const SERIES_POINTS = 160;
const DEFAULT_ALERT_PCT = 85;
const UNKNOWN_MODEL = '未知模型';
// agy writes a session's database a little after its transcript; keep checking it this long after the last write.
const DB_WATCH_MS = 15 * 60 * 1000;
const SCAN_YIELD_EVERY = 25;
// Which values came from agy's session database rather than the transcript.
const FILL_LABEL = 1;
const FILL_TTFT = 2;
const FILL_STREAM = 4;
const FILL_PRICE = 8;

// ----- 参考价：美元 / 百万 Token（输入、输出、缓存读取）-----
// 思考 Token 不单独计费。按请求当天的本地日期和提示长度（输入 + 缓存）选价格档。
const PRICING = {
  'gemini-3.8-flash': [
    { to: '2026-12-31', input: 0.75, output: 3.75, cacheRead: 0.075 },
    { from: '2027-01-01', input: 1.5, output: 7.5, cacheRead: 0.15 }
  ],
  'gemini-4-hydrogen': [{ input: 1.5, output: 7.5, cacheRead: 0.075 }],
  'gemini-4-neon': [{ input: 3, output: 15, cacheRead: 0.15 }],
  'gemini-4-carbon': [
    { to: '2026-11-30', input: 2, output: 10, cacheRead: 0.1 },
    { from: '2026-12-01', input: 4, output: 20, cacheRead: 0.2 }
  ],
  'gemini-4-argon': [
    { to: '2026-11-30', input: 2, output: 10, cacheRead: 0.1 },
    { from: '2026-12-01', input: 4, output: 20, cacheRead: 0.2 }
  ],
  'gemini-3.1-pro-preview': [
    { maxPrompt: 200000, input: 2, output: 12, cacheRead: 0.2 },
    { minPrompt: 200001, input: 4, output: 18, cacheRead: 0.4 }
  ],
  'gemini-3.5-flash-lite': [{ input: 0.3, output: 2.5, cacheRead: 0.03 }],
  'gemini-2.5-pro': [
    { maxPrompt: 200000, input: 1.25, output: 10, cacheRead: 0.125 },
    { minPrompt: 200001, input: 2.5, output: 15, cacheRead: 0.25 }
  ],
  'claude-opus': [{ input: 4, output: 20, cacheRead: 0.2 }],
  'claude-sonnet': [{ input: 2, output: 10, cacheRead: 0.1 }]
};

const V55 = '5[._-]5(?![0-9]|\\.[0-9]|[-_](?!20\\d{6}(?![0-9]))[0-9])';
const OPUS_RE = new RegExp(`opus[-_ ]${V55}|${V55}[-_ ]opus`);
const SONNET_RE = new RegExp(`sonnet[-_ ]${V55}|${V55}[-_ ]sonnet`);

/** The price-table key for a model name or id agy reports, or null when it has no reference price. */
function normalizeModelKey(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  const code = list => new RegExp(`(?:^|[^a-z0-9])(?:(?:model_)?placeholder[_-]?)?m(?:${list})(?=$|[^a-z0-9])`).test(s);
  if (s.includes('3.8-flash') || s.includes('3.8 flash') || s.includes('flash-n') || code('318|319|320|322')) return 'gemini-3.8-flash';
  if (s.includes('hydrogen') || s.includes('worker-agy') || code('525|526|527|528|530|531|578|669')) return 'gemini-4-hydrogen';
  if (/\bneon\b/.test(s) || code('532|533|534|535|537')) return 'gemini-4-neon';
  if (s.includes('carbon') || code('427|437|438|667|670')) return 'gemini-4-carbon';
  if (s.includes('argon') || /\bgemini-pro-orchestrator(?:-(?:argon|g1(?:-pro)?))?$/.test(s) || code('417|418|419|668|681')) return 'gemini-4-argon';
  if (s.includes('3.1-pro') || s.includes('3.1 pro')) return 'gemini-3.1-pro-preview';
  if (s.includes('flash-lite')) return 'gemini-3.5-flash-lite';
  if (s.includes('2.5-pro') || s.includes('2.5 pro')) return 'gemini-2.5-pro';
  if (OPUS_RE.test(s) || code('400|401|402')) return 'claude-opus';
  if (SONNET_RE.test(s) || code('403|404|405')) return 'claude-sonnet';
  return null;
}

function pickPriceRule(key, day, promptTokens) {
  const rules = PRICING[key];
  if (!rules) return null;
  for (const rule of rules) {
    if (rule.to && day > rule.to) continue;
    if (rule.from && day < rule.from) continue;
    if (rule.maxPrompt && promptTokens > rule.maxPrompt) continue;
    if (rule.minPrompt && promptTokens < rule.minPrompt) continue;
    return rule;
  }
  return rules[0];
}

/** Reference cost and cache savings of one request, in USD. */
function priceRequest({ priceKey, day, input = 0, cache = 0, output = 0 }) {
  const rule = priceKey ? pickPriceRule(priceKey, day, input + cache) : null;
  if (!rule) return { priced: false, cost: 0, saved: 0, rule: null };
  return {
    priced: true,
    cost: (input * rule.input + cache * rule.cacheRead + output * rule.output) / 1e6,
    saved: (cache * Math.max(0, rule.input - rule.cacheRead)) / 1e6,
    rule
  };
}

// ----- 日期 -----

function localDay(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function startOfDay(ms) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function addDays(ms, days) {
  const d = new Date(ms);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

/** [from, to) of a range in local time. `all` starts at the first request. */
function rangeBounds(range, nowMs, firstMs = null) {
  const today = startOfDay(nowMs);
  const d = new Date(today);
  let from;
  switch (range) {
    case 'today': from = today; break;
    case '7d': from = addDays(today, -6); break;
    case '30d': from = addDays(today, -29); break;
    case 'month': from = new Date(d.getFullYear(), d.getMonth(), 1).getTime(); break;
    case 'year': from = new Date(d.getFullYear(), 0, 1).getTime(); break;
    default: from = firstMs ? Math.min(today, startOfDay(firstMs)) : today;
  }
  return { from, to: range === 'all' ? Infinity : addDays(today, 1), firstDay: localDay(from), lastDay: localDay(today) };
}

function daysBetween(fromMs, lastDayMs) {
  const out = [];
  for (let t = startOfDay(fromMs); t <= lastDayMs; t = addDays(t, 1)) out.push(localDay(t));
  return out;
}

// ----- 偏好：套餐月费、按模型的上下文预算、上下文提醒 -----

function settingError(message) {
  const err = new Error(message);
  err.code = 'INVALID_SETTING';
  err.statusCode = 400;
  return err;
}

function budgetKey(label) {
  return String(label || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Context budget in tokens from a number or text such as 200K or 1M; null when it is not a sensible window. */
function parseBudget(raw) {
  const n = typeof raw === 'number' ? Math.round(raw) : parseContextWindow(String(raw ?? '').trim());
  return Number.isFinite(n) && n >= MIN_CONTEXT_TOKENS && n <= MAX_CONTEXT_TOKENS ? n : null;
}

function normalizePrefs(saved) {
  const out = { planMonthlyUsd: null, contextBudgets: {}, contextAlertPct: DEFAULT_ALERT_PCT };
  if (!saved || typeof saved !== 'object') return out;
  const fee = Number(saved.planMonthlyUsd);
  if (Number.isFinite(fee) && fee > 0 && fee <= 100000) out.planMonthlyUsd = Math.round(fee * 100) / 100;
  if (saved.contextBudgets && typeof saved.contextBudgets === 'object') {
    for (const [label, value] of Object.entries(saved.contextBudgets).slice(0, MAX_BUDGETS)) {
      const name = String(label).trim().slice(0, 120);
      const tokens = parseBudget(value);
      if (name && tokens) out.contextBudgets[name] = tokens;
    }
  }
  // Absent means the default; a saved null means the reminder was turned off.
  if (Object.prototype.hasOwnProperty.call(saved, 'contextAlertPct')) {
    const alert = Number(saved.contextAlertPct);
    out.contextAlertPct = saved.contextAlertPct !== null && Number.isInteger(alert) && alert >= 50 && alert <= 99 ? alert : null;
  }
  return out;
}

/** Usage preferences as saved by the console, for readers outside it such as the agy status line. */
function readUsagePrefs(stateDir) {
  if (!stateDir) return normalizePrefs(null);
  try {
    return normalizePrefs(JSON.parse(fs.readFileSync(path.join(stateDir, PREFS_FILE), 'utf8')));
  } catch {
    return normalizePrefs(null);
  }
}

/** A budget the way agy's settings write it: 200K, 1M. M is 1,048,576 Token and K is 1,000, as agy reads them. */
function formatBudget(tokens) {
  const n = Number(tokens);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n >= 262144 && n % 262144 === 0) return `${Number((n / 1048576).toFixed(2))}M`;
  if (n % 1000 === 0) return `${n / 1000}K`;
  return `${n} Token`;
}

function budgetFromPrefs(prefs, label) {
  const key = budgetKey(label);
  if (!key || !prefs?.contextBudgets) return null;
  for (const [name, tokens] of Object.entries(prefs.contextBudgets)) {
    if (budgetKey(name) === key) return tokens;
  }
  return null;
}

/**
 * The window a session is measured against: the budget saved for its model in the console,
 * then the window agy recorded for the latest request, otherwise the contextWindow in agy's settings.
 * A recorded window smaller than what is already in use is not a window and is ignored.
 */
function resolveContextLimit(prefs, label, agyLimit, recordedLimit = null, usedTokens = 0) {
  const own = budgetFromPrefs(prefs, label);
  if (own) return { tokens: own, source: 'model' };
  const recorded = Number(recordedLimit);
  if (Number.isFinite(recorded) && recorded > 0 && recorded >= (Number(usedTokens) || 0)) return { tokens: Math.round(recorded), source: 'recorded' };
  const fromAgy = Number(agyLimit);
  if (Number.isFinite(fromAgy) && fromAgy > 0) return { tokens: Math.round(fromAgy), source: 'agy' };
  return { tokens: null, source: null };
}

/**
 * Compactions of one session, from its requests in time order. The context before a request is the
 * previous request's prompt plus its output; a prompt well below it that the next request confirms
 * means agy compacted the conversation. A single small request in between (a side call) is skipped.
 */
function compactionsOf(calls) {
  const out = [];
  let ref = 0;
  for (let i = 0; i < calls.length; i++) {
    const call = calls[i];
    const prompt = call.input + call.cache;
    if (ref >= COMPACTION_MIN_TOKENS && prompt <= ref * COMPACTION_DROP) {
      const next = calls[i + 1];
      const nextPrompt = next ? next.input + next.cache : prompt;
      if (nextPrompt <= ref * COMPACTION_CONFIRM) {
        out.push({ atMs: call.atMs, step: call.step, beforeTokens: ref, afterTokens: prompt });
        ref = prompt + call.output;
      }
      continue;
    }
    ref = prompt + call.output;
  }
  return out;
}

/** Context in use after each request, at most `points` of them; a point holding a compaction is marked. */
function contextSeries(calls, compactions, points = SERIES_POINTS) {
  const marks = new Set(compactions.map(c => c.atMs));
  const size = Math.max(1, Math.ceil(calls.length / points));
  const out = [];
  for (let i = 0; i < calls.length; i += size) {
    const group = calls.slice(i, i + size);
    const last = group[group.length - 1];
    out.push({
      atMs: last.atMs,
      step: last.step,
      usedTokens: last.input + last.cache + last.output,
      compaction: group.some(c => marks.has(c.atMs))
    });
  }
  return out;
}

/** The request that grew the context most over the one before it: what a tool result or a message added. */
function biggestJump(calls) {
  let best = null;
  for (let i = 1; i < calls.length; i++) {
    const prev = calls[i - 1];
    const call = calls[i];
    const before = prev.input + prev.cache + prev.output;
    const added = call.input + call.cache - before;
    if (added > 0 && (!best || added > best.addedTokens)) {
      best = { atMs: call.atMs, step: call.step, addedTokens: added, beforeTokens: before, afterTokens: call.input + call.cache };
    }
  }
  return best;
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

// ----- transcript 行 -----

function parseDurationSec(raw) {
  if (raw == null) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) && raw >= 0 ? raw : null;
  if (typeof raw === 'string') {
    const m = raw.trim().match(/^(\d+(?:\.\d+)?)\s*s?$/i);
    return m ? Number(m[1]) : null;
  }
  if (typeof raw === 'object') {
    const sec = Number(raw.seconds || 0) + Number(raw.nanos || 0) / 1e9;
    return Number.isFinite(sec) && sec >= 0 ? sec : null;
  }
  return null;
}

const tokens = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
};

/**
 * One transcript line: a model request with token usage, a user turn, or null.
 * The same step can appear more than once (streaming, then final); `key` lets the later line win.
 */
function parseTranscriptLine(text, lineNo = 0) {
  let ev;
  try {
    ev = JSON.parse(text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text);
  } catch {
    return null;
  }
  if (!ev || typeof ev !== 'object') return null;
  const atMs = Date.parse(ev.created_at);
  if (!Number.isFinite(atMs)) return null;
  if (ev.type === 'USER_INPUT' || ev.type === 'user_input') {
    return ev.source === 'SYSTEM_SDK' ? null : { user: true, atMs };
  }
  const cm = ev.chatModel && typeof ev.chatModel === 'object' ? ev.chatModel : {};
  let input; let cache; let output; let thinking;
  if (ev.input_tokens != null || ev.output_tokens != null || ev.cache_read_tokens != null) {
    input = tokens(ev.input_tokens);
    output = tokens(ev.output_tokens);
    cache = tokens(ev.cache_read_tokens);
    thinking = tokens(ev.thinking_output_tokens);
  } else if (cm.usage && typeof cm.usage === 'object') {
    input = tokens(cm.usage.inputTokens);
    output = tokens(cm.usage.outputTokens);
    cache = tokens(cm.usage.cacheReadTokens);
    thinking = tokens(cm.usage.thinkingOutputTokens);
  } else {
    return null;
  }
  if (input + cache + output <= 0) return null;

  const rawModel = String(cm.responseModel || cm.model || ev.model || ev.modelId || '').trim();
  const label = String(cm.modelDisplayName || rawModel || '').trim() || UNKNOWN_MODEL;
  const priceKey = normalizeModelKey(String(cm.modelId || '')) || normalizeModelKey(label) || normalizeModelKey(rawModel);
  const rawStep = ev.step_index ?? ev.stepIndex;
  const step = rawStep !== undefined && rawStep !== null && rawStep !== '' && Number.isInteger(Number(rawStep)) && Number(rawStep) >= 0
    ? Number(rawStep)
    : null;
  const usage = cm.usage || ev.usage || {};
  const responseId = usage.responseId || usage.response_id || ev.response_id || ev.responseId || ev.message_id || ev.messageId || ev.callId || ev.call_id || '';
  // Streaming and final lines of one step share the step index; the response id can appear only on the final line.
  const key = step !== null ? `s${step}` : (responseId ? `r${responseId}` : `l${lineNo}`);
  const day = localDay(atMs);
  const price = priceRequest({ priceKey, day, input, cache, output });
  return {
    key,
    atMs,
    day,
    step,
    label,
    priceKey,
    input,
    cache,
    output,
    thinking,
    ttft: parseDurationSec(cm.timeToFirstToken ?? ev.ttftSec),
    stream: parseDurationSec(cm.streamingDuration ?? ev.streamingSec),
    streaming: ev.status === 'RUNNING',
    error: ev.error ? String(typeof ev.error === 'object' ? (ev.error.message || ev.error.code || JSON.stringify(ev.error)) : ev.error).slice(0, 200) : '',
    priced: price.priced,
    cost: price.cost,
    saved: price.saved,
    ctxMax: null,
    fill: 0
  };
}

/** A model name worth replacing with the one agy recorded: missing, an internal code, or a raw id. */
function weakLabel(label) {
  const s = String(label || '').trim();
  return !s || s === UNKNOWN_MODEL || /placeholder|^model[_-]/i.test(s) || !/[A-Z\s]/.test(s);
}

/**
 * Fills a transcript request from agy's own record of the same step: the model and its price,
 * time to first token, generation time and the context window. Values the transcript has are
 * kept; values taken from an earlier read of the database are refreshed.
 */
function enrichCall(rec, meta) {
  if (!rec || !meta) return false;
  let changed = false;
  if ((rec.fill & FILL_LABEL) || weakLabel(rec.label)) {
    const names = [meta.label, meta.rawModel, meta.modelEnum].filter(Boolean);
    const better = names.find(n => !weakLabel(n)) || (rec.label === UNKNOWN_MODEL || (rec.fill & FILL_LABEL) ? names[0] : '');
    if (better && better !== rec.label) {
      rec.label = better;
      rec.fill |= FILL_LABEL;
      changed = true;
    }
  }
  if (!rec.priceKey || (rec.fill & FILL_PRICE)) {
    const key = normalizeModelKey(meta.modelEnum) || normalizeModelKey(meta.label) || normalizeModelKey(meta.rawModel);
    if (key && key !== rec.priceKey) {
      rec.priceKey = key;
      rec.fill |= FILL_PRICE;
      const price = priceRequest({ priceKey: key, day: rec.day, input: rec.input, cache: rec.cache, output: rec.output });
      rec.priced = price.priced;
      rec.cost = price.cost;
      rec.saved = price.saved;
      changed = true;
    }
  }
  if ((rec.ttft === null || (rec.fill & FILL_TTFT)) && meta.ttftSec !== null && meta.ttftSec !== rec.ttft) {
    rec.ttft = meta.ttftSec;
    rec.fill |= FILL_TTFT;
    changed = true;
  }
  if ((rec.stream === null || (rec.fill & FILL_STREAM)) && meta.streamSec !== null && meta.streamSec !== rec.stream) {
    rec.stream = meta.streamSec;
    rec.fill |= FILL_STREAM;
    changed = true;
  }
  if (meta.ctxMax && meta.ctxMax !== rec.ctxMax) {
    rec.ctxMax = meta.ctxMax;
    changed = true;
  }
  return changed;
}

// ----- 账号时间线 -----

/**
 * When each account became the agy login, as the console saw it. A request belongs to the
 * account that was logged in at its time; requests before the first entry stay unattributed.
 */
function createAccountTimeline({ stateDir = null, now = () => Date.now(), maxEntries = 2000 } = {}) {
  const file = stateDir ? path.join(stateDir, TIMELINE_FILE) : null;
  let entries = [];
  let version = 0;
  if (file) {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (Array.isArray(parsed?.entries)) {
        entries = parsed.entries
          .filter(row => row && Number.isFinite(Number(row.fromMs)))
          .map(row => ({ accountId: row.accountId ? String(row.accountId) : null, email: row.email ? String(row.email) : null, fromMs: Number(row.fromMs) }))
          .sort((a, b) => a.fromMs - b.fromMs);
      }
    } catch {}
  }

  function persist() {
    if (!file) return;
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = `${file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify({ version: 1, entries }, null, 2) + '\n', { mode: 0o600 });
      fs.renameSync(tmp, file);
    } catch {}
  }

  /**
   * Records the login seen now. `changedAtMs` (the credential file's mtime) dates a change
   * that happened before the console noticed it.
   */
  function observe(accountId, email = null, { atMs = now(), changedAtMs = null } = {}) {
    const id = accountId ? String(accountId) : null;
    const last = entries[entries.length - 1] || null;
    if (last && last.accountId === id) {
      if (email && last.email !== email) { last.email = email; persist(); }
      return false;
    }
    if (!last && !id) return false;
    let fromMs = Number(atMs) || now();
    const changed = Number(changedAtMs);
    if (Number.isFinite(changed) && changed > 0 && changed < fromMs) fromMs = changed;
    if (last && fromMs <= last.fromMs) fromMs = last.fromMs + 1;
    entries.push({ accountId: id, email: email || null, fromMs });
    if (entries.length > maxEntries) entries = entries.slice(-maxEntries);
    version += 1;
    persist();
    return true;
  }

  function accountAt(ms) {
    let lo = 0;
    let hi = entries.length - 1;
    let found = null;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (entries[mid].fromMs <= ms) { found = entries[mid]; lo = mid + 1; } else hi = mid - 1;
    }
    return found;
  }

  return {
    observe,
    accountAt,
    entries: () => entries.slice(),
    trackingSinceMs: () => (entries.length ? entries[0].fromMs : null),
    get version() { return version; }
  };
}

// ----- 用量库 -----

function emptyTotals() {
  return { requests: 0, input: 0, cache: 0, output: 0, thinking: 0, total: 0, cost: 0, saved: 0, unpriced: 0, unpricedTokens: 0 };
}

function addTo(t, call) {
  t.requests += 1;
  t.input += call.input;
  t.cache += call.cache;
  t.output += call.output;
  t.thinking += call.thinking;
  t.total += call.input + call.cache + call.output;
  if (call.priced) {
    t.cost += call.cost;
    t.saved += call.saved;
  } else {
    t.unpriced += 1;
    t.unpricedTokens += call.input + call.cache + call.output;
  }
}

const hitRate = t => (t.input + t.cache > 0 ? t.cache / (t.input + t.cache) : 0);
const round6 = n => Math.round(n * 1e6) / 1e6;

function publicTotals(t) {
  return {
    requests: t.requests,
    inputTokens: t.input,
    cacheTokens: t.cache,
    outputTokens: t.output,
    thinkingTokens: t.thinking,
    totalTokens: t.total,
    costUsd: round6(t.cost),
    savedUsd: round6(t.saved),
    cacheHitRate: Math.round(hitRate(t) * 1000) / 1000,
    unpricedRequests: t.unpriced,
    unpricedTokens: t.unpricedTokens
  };
}

/** Generation speed: output tokens per second of generating, once the first token arrived. */
function speedOf(call) {
  return call.stream && call.stream > 0.2 && call.output > 0 ? call.output / call.stream : null;
}

/** Time from sending a request to its last token: the wait for the first token plus generating. */
function durationOf(call) {
  if (call.ttft !== null && call.ttft !== undefined && call.stream !== null && call.stream !== undefined) return call.ttft + call.stream;
  if (call.stream !== null && call.stream !== undefined) return call.stream;
  return null;
}

const round1 = n => Math.round(n * 10) / 10;
const round2 = n => Math.round(n * 100) / 100;

function median(values) {
  if (!values.length) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Collects the timing of requests: medians and averages of speed, first-token wait and duration. */
function timingAcc() {
  return { tps: [], ttft: [], duration: [], outputs: [], outSum: 0, streamSum: 0, requests: 0 };
}
function addTiming(acc, call) {
  acc.requests += 1;
  const speed = speedOf(call);
  if (speed !== null) {
    acc.tps.push(speed);
    acc.outSum += call.output;
    acc.streamSum += call.stream;
    acc.outputs.push(call.output);
  }
  if (call.ttft !== null && call.ttft !== undefined && call.ttft > 0) acc.ttft.push(call.ttft);
  const duration = durationOf(call);
  if (duration !== null && duration > 0) acc.duration.push(duration);
}
function publicTiming(acc) {
  const avg = list => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
  const fix = (n, f) => (n === null ? null : f(n));
  const timed = Math.max(acc.tps.length, acc.ttft.length, acc.duration.length);
  return {
    timedRequests: timed,
    timedShare: acc.requests ? Math.round((timed / acc.requests) * 1000) / 1000 : 0,
    tpsMedian: fix(median(acc.tps), round1),
    tpsAvg: acc.streamSum > 0 ? round1(acc.outSum / acc.streamSum) : null,
    // A loop, not Math.max(...list): years of requests would overflow the argument list.
    tpsBest: fix(acc.tps.reduce((best, v) => (best === null || v > best ? v : best), null), round1),
    ttftMedianSec: fix(median(acc.ttft), round2),
    ttftAvgSec: fix(avg(acc.ttft), round2),
    ttftBestSec: fix(acc.ttft.reduce((best, v) => (best === null || v < best ? v : best), null), round2),
    durationMedianSec: fix(median(acc.duration), round2),
    durationAvgSec: fix(avg(acc.duration), round2),
    outputMedian: fix(median(acc.outputs), Math.round)
  };
}

/** Context in use (the latest request's prompt plus its output), speed and totals of one session. */
function contextOf(calls, turns = 0) {
  let latest = null;
  let total = 0; let cache = 0; let input = 0; let requests = 0;
  for (const call of calls) {
    requests += 1;
    if (!latest || call.atMs >= latest.atMs) latest = call;
    total += call.input + call.cache + call.output;
    cache += call.cache;
    input += call.input;
  }
  if (!latest) return null;
  return {
    usedTokens: latest.input + latest.cache + latest.output,
    model: latest.label,
    ctxMax: latest.ctxMax || null,
    tokPerSec: speedOf(latest) !== null ? Math.round(speedOf(latest) * 10) / 10 : null,
    cacheHitRate: input + cache > 0 ? cache / (input + cache) : 0,
    totalTokens: total,
    requests,
    turns,
    streaming: latest.streaming,
    lastAtMs: latest.atMs
  };
}

function shouldParse(line) {
  return Boolean(line) && line.includes('"created_at"')
    && (line.includes('okens') || line.includes('USER_INPUT') || line.includes('user_input'));
}

/** Reads one session's transcript in full, for the status line (a short-lived process). */
function readSessionUsageSync(agCliDir, sessionId, options = {}) {
  const id = String(sessionId || '').trim();
  if (!agCliDir || !id || id.includes('/') || id.includes('\\') || id.startsWith('.')) return null;
  const dir = path.join(agCliDir, 'brain', id);
  let text = null;
  for (const file of [path.join(dir, '.system_generated', 'logs', 'transcript.jsonl'), path.join(dir, 'transcript.jsonl')]) {
    try { text = fs.readFileSync(file, 'utf8'); break; } catch {}
  }
  if (text === null) return null;
  const calls = new Map();
  let turns = 0;
  let lineNo = 0;
  for (const raw of text.split('\n')) {
    lineNo += 1;
    const line = raw.replace(/\r$/, '');
    if (!shouldParse(line)) continue;
    const rec = parseTranscriptLine(line, lineNo);
    if (!rec) continue;
    if (rec.user) turns += 1;
    else calls.set(rec.key, rec);
  }
  const steps = options.conversationDb === null ? null : (options.conversationDb || createConversationDb({ agCliDir })).stepsFor(id);
  if (steps && steps.size) {
    for (const rec of calls.values()) if (rec.step !== null) enrichCall(rec, steps.get(rec.step));
  }
  return contextOf(calls.values(), turns) || { usedTokens: null, model: null, tokPerSec: null, cacheHitRate: null, totalTokens: 0, requests: 0, turns, streaming: false, lastAtMs: null };
}

/**
 * The usage library. `scan()` reads new transcript bytes; the query functions summarize what was read.
 */
function createUsageStore(options = {}) {
  const agCliDir = options.agCliDir;
  const stateDir = options.stateDir || null;
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const timeline = options.timeline || createAccountTimeline({ stateDir, now });
  const emailOf = typeof options.emailOf === 'function' ? options.emailOf : () => null;
  const titleOf = typeof options.titleOf === 'function' ? options.titleOf : () => '';
  const brainDir = agCliDir ? path.join(agCliDir, 'brain') : null;
  // agy's per-session database fills what transcripts leave out; null turns that off (tests, or no agy folder).
  const convDb = options.conversationDb !== undefined ? options.conversationDb : (agCliDir ? createConversationDb({ agCliDir }) : null);
  const files = new Map();
  let version = 0;
  let scannedAt = 0;
  let inFlight = null;
  let flat = null;
  const memo = new Map();
  const prefsFile = stateDir ? path.join(stateDir, PREFS_FILE) : null;
  let prefs = readUsagePrefs(stateDir);

  function fileState(sessionId, file) {
    let st = files.get(sessionId);
    if (!st || st.file !== file) {
      st = { sessionId, file, size: 0, mtimeMs: 0, offset: 0, lineNo: 0, calls: new Map(), users: [], db: null, dbSig: null };
      files.set(sessionId, st);
    }
    return st;
  }

  function resetFile(st) {
    st.size = 0;
    st.mtimeMs = 0;
    st.offset = 0;
    st.lineNo = 0;
    st.calls = new Map();
    st.users = [];
  }

  function takeLine(st, line) {
    st.lineNo += 1;
    if (!shouldParse(line)) return;
    const rec = parseTranscriptLine(line, st.lineNo);
    if (!rec) return;
    if (rec.user) {
      st.users.push(rec.atMs);
      return;
    }
    if (st.db && rec.step !== null) enrichCall(rec, st.db.get(rec.step));
    st.calls.set(rec.key, rec);
  }

  /** Re-reads the session's database when agy changed it, and fills every request again. */
  function refreshDb(st) {
    if (!convDb || !convDb.available()) return false;
    const sig = convDb.signatureOf(st.sessionId);
    if (sig === st.dbSig) return false;
    st.dbSig = sig;
    const steps = sig ? convDb.stepsFor(st.sessionId) : null;
    if (!steps) {
      // Locked or unreadable for now: try again on the next change.
      if (sig) st.dbSig = null;
      return false;
    }
    st.db = steps;
    let changed = false;
    for (const rec of st.calls.values()) {
      if (rec.step !== null && enrichCall(rec, steps.get(rec.step))) changed = true;
    }
    return changed;
  }

  async function readAppended(st, size) {
    const handle = await fs.promises.open(st.file, 'r');
    try {
      if (st.offset > 0) {
        // The file must still end a line where the last read stopped; otherwise it was rewritten.
        const probe = Buffer.alloc(1);
        const { bytesRead } = await handle.read(probe, 0, 1, st.offset - 1);
        if (bytesRead !== 1 || probe[0] !== 0x0a) {
          resetFile(st);
        }
      }
      const buf = Buffer.alloc(Math.min(READ_CHUNK_BYTES, Math.max(1, size - st.offset)));
      let pos = st.offset;
      let carry = '';
      let lastNewlineAt = st.offset;
      while (pos < size) {
        const { bytesRead } = await handle.read(buf, 0, Math.min(buf.length, size - pos), pos);
        if (bytesRead <= 0) break;
        const chunk = buf.subarray(0, bytesRead);
        let start = 0;
        let nl = chunk.indexOf(0x0a, start);
        while (nl !== -1) {
          const piece = chunk.subarray(start, nl).toString('utf8');
          takeLine(st, (carry + piece).replace(/\r$/, ''));
          carry = '';
          start = nl + 1;
          lastNewlineAt = pos + nl + 1;
          nl = chunk.indexOf(0x0a, start);
        }
        if (start < bytesRead) carry += chunk.subarray(start).toString('utf8');
        pos += bytesRead;
      }
      // Keep the unfinished last line for the next read; it may still be written.
      st.offset = lastNewlineAt;
      if (carry) {
        const rec = carry.trim().endsWith('}') ? parseTranscriptLine(carry.trim(), st.lineNo + 1) : null;
        if (rec && !rec.user) {
          if (st.db && rec.step !== null) enrichCall(rec, st.db.get(rec.step));
          st.calls.set(rec.key, rec);
        }
      }
    } finally {
      await handle.close();
    }
  }

  async function transcriptFor(sessionId) {
    if (!brainDir) return null;
    const dir = path.join(brainDir, sessionId);
    for (const file of [path.join(dir, '.system_generated', 'logs', 'transcript.jsonl'), path.join(dir, 'transcript.jsonl')]) {
      try {
        const stat = await fs.promises.stat(file);
        if (stat.isFile()) return { file, stat };
      } catch {}
    }
    return null;
  }

  async function doScan() {
    let names = [];
    try {
      if (brainDir) names = (await fs.promises.readdir(brainDir, { withFileTypes: true })).filter(d => d.isDirectory()).map(d => d.name);
    } catch {}
    let changed = false;
    const seen = new Set();
    let visited = 0;
    for (const sessionId of names) {
      // Reading many databases is synchronous work: give other requests a turn now and then.
      if (++visited % SCAN_YIELD_EVERY === 0) await new Promise(resolve => setImmediate(resolve));
      const found = await transcriptFor(sessionId);
      if (!found) continue;
      seen.add(sessionId);
      const st = fileState(sessionId, found.file);
      const { size, mtimeMs } = found.stat;
      const grown = !(size === st.size && mtimeMs === st.mtimeMs);
      // The database first, so requests read below are filled as they are parsed.
      if ((grown || st.dbSig === null || Date.now() - mtimeMs < DB_WATCH_MS) && refreshDb(st)) changed = true;
      if (!grown) continue;
      if (size < st.size) resetFile(st);
      try {
        await readAppended(st, size);
        st.size = size;
        st.mtimeMs = mtimeMs;
        changed = true;
      } catch {}
    }
    for (const id of [...files.keys()]) {
      if (!seen.has(id)) { files.delete(id); changed = true; }
    }
    if (changed) {
      version += 1;
      flat = null;
      memo.clear();
    }
    scannedAt = now();
    return changed;
  }

  /** Reads new transcript bytes unless a scan finished within the last few seconds. */
  function scan({ force = false } = {}) {
    if (!force && scannedAt && now() - scannedAt < SCAN_FRESH_MS) return Promise.resolve(false);
    if (inFlight) return inFlight;
    const task = doScan();
    inFlight = task;
    task.finally(() => { if (inFlight === task) inFlight = null; }).catch(() => {});
    return task;
  }

  /** How much has been read, for the diagnostics page. */
  function stats() {
    let requests = 0;
    let bytes = 0;
    for (const st of files.values()) {
      requests += st.calls.size;
      bytes += st.size;
    }
    let withDb = 0;
    let filled = 0;
    let stepped = 0;
    let matched = 0;
    let timed = 0;
    let ttft = 0;
    let speed = 0;
    for (const st of files.values()) {
      if (st.db && st.db.size) withDb += 1;
      for (const call of st.calls.values()) {
        if (call.step !== null) {
          stepped += 1;
          if (st.db && st.db.has(call.step)) matched += 1;
        }
        if (call.fill) filled += 1;
        if (call.ttft !== null || call.stream !== null) timed += 1;
        if (call.ttft !== null && call.ttft > 0) ttft += 1;
        if (speedOf(call) !== null) speed += 1;
      }
    }
    return {
      brainDir,
      sessions: files.size,
      requests,
      bytes,
      scannedAt,
      version,
      timedRequests: timed,
      ttftRequests: ttft,
      speedRequests: speed,
      sessionDb: convDb
        ? { ...convDb.stats(), sessions: withDb, filledRequests: filled, steppedRequests: stepped, matchedRequests: matched }
        : null
    };
  }

  /** Forgets everything read so far; the next scan reads every transcript again. */
  async function reset() {
    if (inFlight) {
      try { await inFlight; } catch {}
    }
    files.clear();
    flat = null;
    memo.clear();
    scannedAt = 0;
    version += 1;
  }

  /** Every request, oldest first, with the session and the account it belongs to. */
  function allCalls() {
    const tv = timeline.version;
    if (flat && flat.timelineVersion === tv) return flat.calls;
    const calls = [];
    for (const st of files.values()) {
      for (const call of st.calls.values()) {
        const owner = timeline.accountAt(call.atMs);
        calls.push({ ...call, sessionId: st.sessionId, accountId: owner?.accountId || UNATTRIBUTED, ownerEmail: owner?.email || null });
      }
    }
    calls.sort((a, b) => a.atMs - b.atMs);
    flat = { calls, timelineVersion: tv };
    memo.clear();
    return calls;
  }

  function memoized(key, build) {
    const k = `${version}|${timeline.version}|${localDay(now())}|${key}`;
    if (memo.has(k)) return memo.get(k);
    const value = build();
    if (memo.size > 64) memo.clear();
    memo.set(k, value);
    return value;
  }

  function filterCalls({ range = 'all', account = '' } = {}) {
    const calls = allCalls();
    const bounds = rangeBounds(range, now(), calls.length ? calls[0].atMs : null);
    const out = [];
    for (const call of calls) {
      if (call.atMs < bounds.from || call.atMs >= bounds.to) continue;
      if (account && call.accountId !== account) continue;
      out.push(call);
    }
    return { calls: out, bounds };
  }

  function accountEmail(accountId, fallback) {
    if (accountId === UNATTRIBUTED) return null;
    return emailOf(accountId) || fallback || null;
  }

  function modelRows(calls) {
    const byLabel = new Map();
    for (const call of calls) {
      let row = byLabel.get(call.label);
      if (!row) {
        row = { t: emptyTotals(), timing: timingAcc(), priceKey: call.priceKey, lastAtMs: 0, lastDay: call.day };
        byLabel.set(call.label, row);
      }
      addTo(row.t, call);
      addTiming(row.timing, call);
      if (call.atMs >= row.lastAtMs) { row.lastAtMs = call.atMs; row.lastDay = call.day; row.priceKey = call.priceKey || row.priceKey; }
    }
    return [...byLabel.entries()].map(([label, row]) => {
      const rule = row.priceKey ? pickPriceRule(row.priceKey, row.lastDay, 0) : null;
      const timing = publicTiming(row.timing);
      return {
        label,
        priceKey: row.priceKey || null,
        priced: Boolean(row.priceKey),
        price: rule ? { input: rule.input, output: rule.output, cacheRead: rule.cacheRead, tiered: PRICING[row.priceKey].some(r => r.maxPrompt || r.minPrompt) } : null,
        ...publicTotals(row.t),
        ...timing,
        avgTtftSec: timing.ttftAvgSec,
        tokPerSec: timing.tpsAvg,
        lastAtMs: row.lastAtMs
      };
    }).sort((a, b) => b.totalTokens - a.totalTokens);
  }

  function accountRows(calls) {
    const byAccount = new Map();
    for (const call of calls) {
      let row = byAccount.get(call.accountId);
      if (!row) { row = { t: emptyTotals(), email: call.ownerEmail, lastAtMs: 0 }; byAccount.set(call.accountId, row); }
      addTo(row.t, call);
      if (call.atMs > row.lastAtMs) row.lastAtMs = call.atMs;
    }
    return [...byAccount.entries()].map(([accountId, row]) => ({
      accountId,
      email: accountEmail(accountId, row.email),
      unattributed: accountId === UNATTRIBUTED,
      ...publicTotals(row.t),
      lastAtMs: row.lastAtMs
    })).sort((a, b) => Number(a.unattributed) - Number(b.unattributed) || b.totalTokens - a.totalTokens);
  }

  /** One time bucket: tokens, cost and the median speed and waits of its requests. */
  function bucketRow(t, timing) {
    const tm = timing ? publicTiming(timing) : null;
    return {
      requests: t.requests,
      inputTokens: t.input,
      cacheTokens: t.cache,
      outputTokens: t.output,
      totalTokens: t.total,
      costUsd: round6(t.cost),
      savedUsd: round6(t.saved),
      tpsMedian: tm ? tm.tpsMedian : null,
      ttftMedianSec: tm ? tm.ttftMedianSec : null,
      durationMedianSec: tm ? tm.durationMedianSec : null,
      timedRequests: tm ? tm.timedRequests : 0
    };
  }

  function dailyRows(calls, bounds) {
    const byDay = new Map();
    for (const call of calls) {
      let b = byDay.get(call.day);
      if (!b) { b = { t: emptyTotals(), timing: timingAcc() }; byDay.set(call.day, b); }
      addTo(b.t, call);
      addTiming(b.timing, call);
    }
    return daysBetween(bounds.from, startOfDay(now())).map((day) => {
      const b = byDay.get(day);
      return { date: day, ...bucketRow(b ? b.t : emptyTotals(), b ? b.timing : null) };
    });
  }

  function hourlyRows(calls) {
    const hours = Array.from({ length: 24 }, () => ({ t: emptyTotals(), timing: timingAcc() }));
    for (const call of calls) {
      const b = hours[new Date(call.atMs).getHours()];
      addTo(b.t, call);
      addTiming(b.timing, call);
    }
    return hours.map((b, hour) => ({ hour, ...bucketRow(b.t, b.t.requests ? b.timing : null) }));
  }

  /** Totals, daily series, models and accounts for a time range and, optionally, one account. */
  function summary({ range = '7d', account = '' } = {}) {
    const safeRange = USAGE_RANGES.includes(range) ? range : '7d';
    const safeAccount = typeof account === 'string' ? account.trim().slice(0, 64) : '';
    return memoized(`summary:${safeRange}:${safeAccount}`, () => {
      const { calls, bounds } = filterCalls({ range: safeRange, account: safeAccount });
      const totals = emptyTotals();
      const timing = timingAcc();
      const sessions = new Set();
      const days = new Set();
      for (const call of calls) {
        addTo(totals, call);
        addTiming(timing, call);
        sessions.add(call.sessionId);
        days.add(call.day);
      }
      // Accounts are listed for the whole range even when one account is selected, so the filter can switch.
      const accountSource = safeAccount ? filterCalls({ range: safeRange }).calls : calls;
      return {
        ok: true,
        range: safeRange,
        account: safeAccount,
        from: bounds.firstDay,
        to: bounds.lastDay,
        totals: { ...publicTotals(totals), sessions: sessions.size, activeDays: days.size },
        timing: publicTiming(timing),
        sessionDb: convDb ? { available: convDb.available() } : null,
        daily: dailyRows(calls, bounds),
        // Today: the hourly trend. Longer ranges: hour of day summed over the range.
        hourly: hourlyRows(calls),
        models: modelRows(calls),
        accounts: accountRows(accountSource),
        trackingSinceMs: timeline.trackingSinceMs(),
        planMonthlyUsd: prefs.planMonthlyUsd,
        scannedAt
      };
    });
  }

  function periodTotals(range, calls) {
    const bounds = rangeBounds(range, now(), calls.length ? calls[0].atMs : null);
    const t = emptyTotals();
    const days = new Set();
    for (const call of calls) {
      if (call.atMs < bounds.from || call.atMs >= bounds.to) continue;
      addTo(t, call);
      days.add(call.day);
    }
    const spanDays = Math.max(1, Math.round((startOfDay(now()) - bounds.from) / DAY_MS) + 1);
    return {
      range,
      from: bounds.firstDay,
      totalTokens: t.total,
      requests: t.requests,
      costUsd: round6(t.cost),
      savedUsd: round6(t.saved),
      activeDays: days.size,
      spanDays,
      avgTokensPerActiveDay: days.size ? Math.round(t.total / days.size) : 0,
      avgCostPerActiveDay: days.size ? round6(t.cost / days.size) : 0
    };
  }

  function longestTurn(st) {
    // A turn runs from a user message to the last request before the next user message.
    const users = st.users.slice().sort((a, b) => a - b);
    if (!users.length || !st.calls.size) return null;
    const times = [...st.calls.values()].map(c => c.atMs).sort((a, b) => a - b);
    let best = null;
    let ci = 0;
    for (let i = 0; i < users.length; i++) {
      const start = users[i];
      const end = i + 1 < users.length ? users[i + 1] : Infinity;
      while (ci < times.length && times[ci] < start) ci += 1;
      let last = null;
      let j = ci;
      while (j < times.length && times[j] < end) { last = times[j]; j += 1; }
      if (last !== null && (!best || last - start > best.ms)) best = { ms: last - start, atMs: start, sessionId: st.sessionId };
    }
    return best;
  }

  /** The home page: lifetime stats, period cards and a year of daily activity. */
  function overview({ account = '' } = {}) {
    const safeAccount = typeof account === 'string' ? account.trim().slice(0, 64) : '';
    return memoized(`overview:${safeAccount}`, () => {
      const calls = safeAccount ? allCalls().filter(c => c.accountId === safeAccount) : allCalls();
      const byDay = new Map();
      const models = new Map();
      const sessions = new Set();
      const total = emptyTotals();
      for (const call of calls) {
        addTo(total, call);
        sessions.add(call.sessionId);
        let d = byDay.get(call.day);
        if (!d) { d = { tokens: 0, requests: 0, cost: 0 }; byDay.set(call.day, d); }
        d.tokens += call.input + call.cache + call.output;
        d.requests += 1;
        d.cost += call.cost;
        models.set(call.label, (models.get(call.label) || 0) + call.input + call.cache + call.output);
      }
      let peak = null;
      for (const [day, d] of byDay) if (!peak || d.tokens > peak.totalTokens) peak = { date: day, totalTokens: d.tokens, requests: d.requests };

      const today = startOfDay(now());
      let current = 0;
      for (let t = byDay.has(localDay(today)) ? today : addDays(today, -1); byDay.has(localDay(t)); t = addDays(t, -1)) current += 1;
      let longest = 0;
      let run = 0;
      let prev = null;
      for (const day of [...byDay.keys()].sort()) {
        const dayMs = new Date(`${day}T00:00:00`).getTime();
        run = prev !== null && localDay(addDays(prev, 1)) === day ? run + 1 : 1;
        prev = dayMs;
        if (run > longest) longest = run;
      }

      let turn = null;
      for (const st of files.values()) {
        if (safeAccount && ![...st.calls.values()].some(c => (timeline.accountAt(c.atMs)?.accountId || UNATTRIBUTED) === safeAccount)) continue;
        const best = longestTurn(st);
        if (best && (!turn || best.ms > turn.ms)) turn = best;
      }
      if (turn) turn = { ...turn, title: titleOf(turn.sessionId) || '' };

      const favorite = [...models.entries()].sort((a, b) => b[1] - a[1])[0] || null;
      const heatStart = addDays(today, -(HEATMAP_DAYS - 1));
      const heatDays = daysBetween(heatStart, today);
      return {
        ok: true,
        account: safeAccount,
        stats: {
          ...publicTotals(total),
          sessions: sessions.size,
          activeDays: byDay.size,
          firstDay: calls.length ? calls[0].day : null,
          peakDay: peak,
          longestTurn: turn,
          currentStreak: current,
          longestStreak: longest,
          favoriteModel: favorite && total.total ? { label: favorite[0], share: favorite[1] / total.total } : null
        },
        periods: ['today', '7d', 'month', 'year', 'all'].map(range => periodTotals(range, calls)),
        heatmap: {
          start: heatDays[0],
          days: heatDays.map((day) => {
            const d = byDay.get(day);
            return d ? [d.tokens, d.requests, round6(d.cost)] : [0, 0, 0];
          })
        },
        trackingSinceMs: timeline.trackingSinceMs(),
        planMonthlyUsd: prefs.planMonthlyUsd,
        scannedAt
      };
    });
  }

  /** Requests, newest first, with optional filters. `before` pages back by request time. */
  function requests({ range = '7d', account = '', model = '', sessionId = '', limit = 100, before = null } = {}) {
    const safeRange = USAGE_RANGES.includes(range) ? range : '7d';
    const cap = Math.min(500, Math.max(1, Number(limit) || 100));
    const safeAccount = typeof account === 'string' ? account.trim() : '';
    const safeModel = typeof model === 'string' ? model : '';
    const safeSession = typeof sessionId === 'string' ? sessionId : '';
    const { calls } = filterCalls({ range: safeRange, account: safeAccount });
    const hasBefore = Boolean(Number(before));
    const beforeMs = hasBefore ? Number(before) : Infinity;
    const rows = [];
    let more = false;
    for (let i = calls.length - 1; i >= 0; i--) {
      const call = calls[i];
      if (call.atMs >= beforeMs) continue;
      if (safeModel && call.label !== safeModel) continue;
      if (safeSession && call.sessionId !== safeSession) continue;
      if (rows.length >= cap) { more = true; break; }
      rows.push(publicCall(call));
    }
    const out = { ok: true, range: safeRange, requests: rows, more, nextBefore: more && rows.length ? rows[rows.length - 1].atMs : null };
    if (!hasBefore) {
      out.summary = memoized(`req-summary:${safeRange}:${safeAccount}:${safeModel}:${safeSession}`, () => {
        const timing = timingAcc();
        let count = 0;
        let cost = 0;
        let unpriced = 0;
        for (const call of calls) {
          if (safeModel && call.label !== safeModel) continue;
          if (safeSession && call.sessionId !== safeSession) continue;
          count += 1;
          addTiming(timing, call);
          if (call.priced) cost += call.cost;
          else unpriced += 1;
        }
        return {
          ...publicTiming(timing),
          count,
          costUsd: round6(cost),
          unpricedRequests: unpriced
        };
      });
    }
    return out;
  }

  function publicCall(call) {
    return {
      atMs: call.atMs,
      sessionId: call.sessionId,
      title: titleOf(call.sessionId) || '',
      step: call.step,
      model: call.label,
      priced: call.priced,
      inputTokens: call.input,
      cacheTokens: call.cache,
      outputTokens: call.output,
      thinkingTokens: call.thinking,
      totalTokens: call.input + call.cache + call.output,
      costUsd: round6(call.cost),
      savedUsd: round6(call.saved),
      ttftSec: call.ttft,
      streamSec: call.stream,
      durationSec: durationOf(call) !== null ? round2(durationOf(call)) : null,
      tokPerSec: speedOf(call) !== null ? round1(speedOf(call)) : null,
      cacheHitRate: call.input + call.cache > 0 ? Math.round((call.cache / (call.input + call.cache)) * 1000) / 1000 : null,
      contextTokens: call.input + call.cache,
      contextMaxTokens: call.ctxMax || null,
      fromDb: Boolean(call.fill),
      streaming: call.streaming,
      error: call.error || '',
      accountId: call.accountId,
      email: accountEmail(call.accountId, call.ownerEmail)
    };
  }

  /** Usage of one session: totals, composition, context in use, speed and its latest requests. */
  function session(sessionId, { contextLimit = null } = {}) {
    const st = files.get(String(sessionId || '').toLowerCase()) || files.get(String(sessionId || ''));
    if (!st || !st.calls.size) return null;
    const calls = [...st.calls.values()].sort((a, b) => a.atMs - b.atMs);
    const t = emptyTotals();
    const speed = timingAcc();
    let ttftSum = 0; let ttftN = 0; let outSum = 0; let streamSum = 0; let streamAll = 0;
    for (const call of calls) {
      addTo(t, call);
      addTiming(speed, call);
      if (call.ttft != null && call.ttft > 0) { ttftSum += call.ttft; ttftN += 1; }
      if (call.stream != null && call.stream > 0) streamAll += call.stream;
      if (speedOf(call) !== null) { outSum += call.output; streamSum += call.stream; }
    }
    const latest = calls[calls.length - 1];
    const used = latest.input + latest.cache + latest.output;
    const resolved = resolveContextLimit(prefs, latest.label, contextLimit, latest.ctxMax, used);
    const limit = resolved.tokens;
    const owner = timeline.accountAt(latest.atMs);
    const compactions = compactionsOf(calls);
    return {
      ...publicTotals(t),
      turns: st.users.length,
      models: modelRows(calls).map(m => ({ label: m.label, totalTokens: m.totalTokens, requests: m.requests, costUsd: m.costUsd })),
      context: {
        usedTokens: used,
        model: latest.label,
        limitTokens: limit,
        limitSource: resolved.source,
        percent: limit ? Math.round((used / limit) * 1000) / 10 : null,
        alertPct: prefs.contextAlertPct
      },
      compactions: compactions.slice(-20),
      compactionCount: compactions.length,
      contextSeries: contextSeries(calls, compactions),
      avgTtftSec: ttftN ? Math.round((ttftSum / ttftN) * 100) / 100 : null,
      tokPerSec: streamSum > 0 ? Math.round((outSum / streamSum) * 10) / 10 : null,
      // Time spent waiting for the first token and generating, over the whole session.
      timing: { ttftSec: Math.round(ttftSum * 10) / 10, streamSec: Math.round(streamAll * 10) / 10 },
      speed: publicTiming(speed),
      biggestJump: biggestJump(calls),
      latest: publicCall({ ...latest, sessionId: st.sessionId, accountId: owner?.accountId || UNATTRIBUTED, ownerEmail: owner?.email || null }),
      recent: calls.slice(-24).map(call => ({
        atMs: call.atMs,
        step: call.step,
        inputTokens: call.input,
        cacheTokens: call.cache,
        outputTokens: call.output,
        ttftSec: call.ttft,
        streamSec: call.stream,
        tokPerSec: speedOf(call) !== null ? Math.round(speedOf(call) * 10) / 10 : null,
        costUsd: round6(call.cost)
      })),
      firstAtMs: calls[0].atMs,
      lastAtMs: latest.atMs
    };
  }

  /** Latest context in use per session, for live process rows, measured against its model's window. */
  function sessionContext(sessionId, { contextLimit = null } = {}) {
    const st = files.get(String(sessionId || ''));
    const info = st ? contextOf(st.calls.values(), st.users.length) : null;
    if (!info) return null;
    const resolved = resolveContextLimit(prefs, info.model, contextLimit, info.ctxMax, info.usedTokens);
    return {
      ...info,
      limitTokens: resolved.tokens,
      limitSource: resolved.source,
      percent: resolved.tokens ? Math.round((info.usedTokens / resolved.tokens) * 1000) / 10 : null,
      alertPct: prefs.contextAlertPct
    };
  }

  /** One calendar month day by day, for the monthly charts. */
  function month({ month: key = '', account = '' } = {}) {
    const today = startOfDay(now());
    const current = new Date(today);
    const m = MONTH_RE.exec(String(key || ''));
    const year = m ? Number(m[1]) : current.getFullYear();
    const index = m ? Number(m[2]) - 1 : current.getMonth();
    const from = new Date(year, index, 1).getTime();
    const to = new Date(year, index + 1, 1).getTime();
    const safeKey = `${year}-${pad2(index + 1)}`;
    const safeAccount = typeof account === 'string' ? account.trim().slice(0, 64) : '';
    return memoized(`month:${safeKey}:${safeAccount}`, () => {
      const all = allCalls();
      const byDay = new Map();
      const totals = emptyTotals();
      const sessions = new Set();
      for (const call of all) {
        if (call.atMs < from || call.atMs >= to) continue;
        if (safeAccount && call.accountId !== safeAccount) continue;
        addTo(totals, call);
        sessions.add(call.sessionId);
        let t = byDay.get(call.day);
        if (!t) { t = emptyTotals(); byDay.set(call.day, t); }
        addTo(t, call);
      }
      const days = daysBetween(from, addDays(to, -1)).map((day) => {
        const t = byDay.get(day) || emptyTotals();
        const dayMs = new Date(`${day}T00:00:00`).getTime();
        return {
          date: day,
          weekday: new Date(dayMs).getDay(),
          future: dayMs > today,
          requests: t.requests,
          inputTokens: t.input,
          cacheTokens: t.cache,
          outputTokens: t.output,
          totalTokens: t.total,
          costUsd: round6(t.cost),
          savedUsd: round6(t.saved)
        };
      });
      return {
        ok: true,
        month: safeKey,
        account: safeAccount,
        from: localDay(from),
        to: localDay(addDays(to, -1)),
        firstMonth: all.length ? all[0].day.slice(0, 7) : localDay(today).slice(0, 7),
        currentMonth: localDay(today).slice(0, 7),
        totals: { ...publicTotals(totals), sessions: sessions.size, activeDays: byDay.size },
        days,
        planMonthlyUsd: prefs.planMonthlyUsd,
        scannedAt
      };
    });
  }

  function getPrefs() {
    return { ...prefs, contextBudgets: { ...prefs.contextBudgets } };
  }

  /** Models seen in the transcripts, most used first, for the context budget list. */
  function knownModels() {
    return memoized('known-models', () => {
      const map = new Map();
      for (const call of allCalls()) {
        const row = map.get(call.label) || { label: call.label, totalTokens: 0, requests: 0, lastAtMs: 0 };
        row.totalTokens += call.input + call.cache + call.output;
        row.requests += 1;
        if (call.atMs > row.lastAtMs) row.lastAtMs = call.atMs;
        map.set(call.label, row);
      }
      return [...map.values()].sort((a, b) => b.totalTokens - a.totalTokens).slice(0, 40);
    });
  }

  function setPrefs(input = {}) {
    const next = { ...prefs, contextBudgets: { ...prefs.contextBudgets } };
    if (Object.prototype.hasOwnProperty.call(input, 'planMonthlyUsd')) {
      const raw = input.planMonthlyUsd;
      if (raw === null || raw === '' || raw === 0 || raw === '0') next.planMonthlyUsd = null;
      else {
        const fee = Number(raw);
        if (!Number.isFinite(fee) || fee < 0 || fee > 100000) throw settingError('套餐月费需要是 0 到 100000 之间的数字。');
        next.planMonthlyUsd = Math.round(fee * 100) / 100;
      }
    }
    if (Object.prototype.hasOwnProperty.call(input, 'contextBudgets')) {
      const patch = input.contextBudgets;
      if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw settingError('上下文预算的格式不对。');
      for (const [rawLabel, value] of Object.entries(patch)) {
        const label = String(rawLabel).trim();
        if (!label || label.length > 120) throw settingError('模型名称不能为空，也不能超过 120 个字符。');
        // The same model may have been saved with other spacing or letter case: replace it.
        for (const name of Object.keys(next.contextBudgets)) {
          if (budgetKey(name) === budgetKey(label)) delete next.contextBudgets[name];
        }
        if (value === null || value === '' || value === 'default') continue;
        const tokens = parseBudget(value);
        if (!tokens) throw settingError('上下文预算需要在 8K 到 4M 之间，例如 200K 或 1M。');
        next.contextBudgets[label] = tokens;
      }
      if (Object.keys(next.contextBudgets).length > MAX_BUDGETS) throw settingError(`最多为 ${MAX_BUDGETS} 个模型设置上下文预算。`);
    }
    if (Object.prototype.hasOwnProperty.call(input, 'contextAlertPct')) {
      const raw = input.contextAlertPct;
      if (raw === null || raw === '' || raw === 0 || raw === '0' || raw === false) next.contextAlertPct = null;
      else {
        const pct = Number(raw);
        if (!Number.isInteger(pct) || pct < 50 || pct > 99) throw settingError('上下文提醒需要是 50 到 99 之间的整数。');
        next.contextAlertPct = pct;
      }
    }
    prefs = next;
    if (prefsFile) {
      fs.mkdirSync(path.dirname(prefsFile), { recursive: true });
      const tmp = `${prefsFile}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(prefs, null, 2) + '\n', { mode: 0o600 });
      fs.renameSync(tmp, prefsFile);
    }
    memo.clear();
    return getPrefs();
  }

  return {
    timeline,
    scan,
    summary,
    overview,
    month,
    requests,
    session,
    sessionContext,
    knownModels,
    getPrefs,
    setPrefs,
    stats,
    reset,
    get version() { return version; },
    get scannedAt() { return scannedAt; }
  };
}

module.exports = {
  PRICING,
  UNKNOWN_MODEL,
  USAGE_RANGES,
  UNATTRIBUTED,
  normalizeModelKey,
  pickPriceRule,
  priceRequest,
  parseTranscriptLine,
  enrichCall,
  weakLabel,
  durationOf,
  median,
  parseDurationSec,
  readSessionUsageSync,
  readUsagePrefs,
  budgetFromPrefs,
  formatBudget,
  resolveContextLimit,
  compactionsOf,
  contextSeries,
  biggestJump,
  parseBudget,
  rangeBounds,
  localDay,
  createAccountTimeline,
  createUsageStore
};
