'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  parseTranscriptLine,
  createUsageStore,
  createAccountTimeline,
  compactionsOf,
  resolveContextLimit,
  formatBudget,
  parseBudget,
  readUsagePrefs,
  localDay,
  UNATTRIBUTED
} = require('./meter-cli-usage');

// Local times, so day and hour buckets match whatever time zone the tests run in.
const at = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
const NOW = at(11, 20);
const SESSION_A = 'aaaaaaaa-0000-4000-8000-000000000001';
const SESSION_B = 'bbbbbbbb-0000-4000-8000-000000000002';

function tempRoot(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-usage-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const agCliDir = path.join(root, 'cli');
  const stateDir = path.join(root, 'state');
  fs.mkdirSync(path.join(agCliDir, 'brain'), { recursive: true });
  return { root, agCliDir, stateDir };
}

function request({ atMs, step, model = 'Gemini 3.1 Pro', input, cache = 0, output, status, ttft = 1.5, stream = 10 }) {
  return {
    created_at: new Date(atMs).toISOString(),
    step_index: step,
    type: 'PLANNER_RESPONSE',
    ...(status ? { status } : {}),
    chatModel: {
      modelDisplayName: model,
      usage: { inputTokens: input, cacheReadTokens: cache, outputTokens: output, thinkingOutputTokens: 100 },
      ...(ttft !== null ? { timeToFirstToken: `${ttft}s` } : {}),
      ...(stream !== null ? { streamingDuration: `${stream}s` } : {})
    }
  };
}
const userTurn = atMs => ({ created_at: new Date(atMs).toISOString(), type: 'USER_INPUT', step_index: 0 });

function transcriptPath(agCliDir, id) {
  return path.join(agCliDir, 'brain', id, '.system_generated', 'logs', 'transcript.jsonl');
}
function writeSession(agCliDir, id, rows) {
  const file = transcriptPath(agCliDir, id);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, rows.map(r => JSON.stringify(r)).join('\n') + '\n');
}

/** Session A grows to 38K, is compacted to 6K and goes on; session B uses a model without a price. */
function writeFixtures(agCliDir) {
  writeSession(agCliDir, SESSION_A, [
    userTurn(at(10, 9)),
    request({ atMs: at(10, 9, 1), step: 1, input: 30000, output: 2000 }),
    request({ atMs: at(10, 13), step: 2, input: 2000, cache: 30000, output: 2000 }),
    request({ atMs: at(11, 10), step: 3, input: 3000, cache: 32000, output: 3000 }),
    request({ atMs: at(11, 10, 5), step: 4, input: 6000, output: 1000 }),
    // Streaming, then final: the later line of a step wins.
    request({ atMs: at(11, 10, 10), step: 5, input: 1000, cache: 6000, output: 10, status: 'RUNNING' }),
    request({ atMs: at(11, 10, 10), step: 5, input: 1000, cache: 6000, output: 1000 })
  ]);
  writeSession(agCliDir, SESSION_B, [
    userTurn(at(11, 15)),
    request({ atMs: at(11, 15, 1), step: 1, model: 'GPT-5.2', input: 5000, output: 500 })
  ]);
}

function makeStore(dirs, extra = {}) {
  const timeline = createAccountTimeline({ stateDir: dirs.stateDir, now: () => NOW });
  // a logged in at noon on the 10th, b on the morning of the 11th; the first request predates both.
  timeline.observe('acct_a', 'a@example.com', { atMs: at(10, 12) });
  timeline.observe('acct_b', 'b@example.com', { atMs: at(11, 9) });
  return createUsageStore({ agCliDir: dirs.agCliDir, stateDir: dirs.stateDir, timeline, now: () => NOW, ...extra });
}

test('transcript lines: usage from chatModel or flat fields, user turns, and lines to skip', () => {
  const rec = parseTranscriptLine(JSON.stringify(request({ atMs: at(11, 10), step: 3, input: 3000, cache: 32000, output: 3000 })), 7);
  assert.equal(rec.key, 's3');
  assert.equal(rec.label, 'Gemini 3.1 Pro');
  assert.deepEqual([rec.input, rec.cache, rec.output, rec.thinking], [3000, 32000, 3000, 100]);
  assert.equal(rec.ttft, 1.5);
  assert.equal(rec.stream, 10);
  assert.equal(rec.priced, true);
  assert.ok(rec.cost > 0 && rec.saved > 0, 'a priced model has a cost and a cache saving');

  const flat = parseTranscriptLine(JSON.stringify({ created_at: new Date(at(11, 11)).toISOString(), input_tokens: 10, output_tokens: 5, cache_read_tokens: 2, message_id: 'm1' }), 3);
  assert.equal(flat.key, 'rm1');
  assert.deepEqual([flat.input, flat.cache, flat.output], [10, 2, 5]);

  assert.deepEqual(parseTranscriptLine(JSON.stringify(userTurn(at(11, 9)))), { user: true, atMs: at(11, 9) });
  assert.equal(parseTranscriptLine(JSON.stringify({ ...userTurn(at(11, 9)), source: 'SYSTEM_SDK' })), null);
  assert.equal(parseTranscriptLine('not json'), null);
  assert.equal(parseTranscriptLine(JSON.stringify({ created_at: 'never', chatModel: { usage: { inputTokens: 5 } } })), null);
  assert.equal(parseTranscriptLine(JSON.stringify(request({ atMs: at(11, 10), step: 1, input: 0, output: 0 }))), null);

  const unpriced = parseTranscriptLine(JSON.stringify(request({ atMs: at(11, 10), step: 1, model: 'GPT-5.2', input: 100, output: 10 })));
  assert.equal(unpriced.priced, false);
  assert.equal(unpriced.cost, 0);
});

test('usage summaries count each request once and attribute it to the login of its time', async (t) => {
  const dirs = tempRoot(t);
  writeFixtures(dirs.agCliDir);
  const usage = makeStore(dirs);
  await usage.scan();

  const today = usage.summary({ range: 'today' });
  assert.equal(today.totals.requests, 4);
  assert.equal(today.totals.totalTokens, 38000 + 7000 + 8000 + 5500);
  assert.equal(today.totals.unpricedRequests, 1);
  assert.equal(today.hourly.length, 24);
  assert.equal(today.hourly[10].requests, 3);
  assert.equal(today.hourly[15].requests, 1);

  const week = usage.summary({ range: '7d' });
  assert.equal(week.totals.requests, 6);
  assert.equal(week.totals.sessions, 2);
  assert.equal(week.totals.activeDays, 2);
  assert.equal(week.daily.length, 7);
  assert.equal(week.daily.at(-1).requests, 4);
  // Longer ranges carry the hour of day summed over the range.
  assert.equal(week.hourly.length, 24);
  assert.equal(week.hourly[9].requests, 1);
  assert.deepEqual(week.accounts.map(a => [a.accountId, a.email, a.requests]), [
    ['acct_b', 'b@example.com', 4],
    ['acct_a', 'a@example.com', 1],
    [UNATTRIBUTED, null, 1]
  ]);
  assert.equal(week.models[0].label, 'Gemini 3.1 Pro');

  const onlyA = usage.summary({ range: '7d', account: 'acct_a' });
  assert.equal(onlyA.totals.requests, 1);
  assert.equal(onlyA.accounts.length, 3, 'the account list stays complete so the filter can switch');

  const listed = usage.requests({ range: '7d', model: 'GPT-5.2' });
  assert.equal(listed.requests.length, 1);
  assert.equal(listed.requests[0].email, 'b@example.com');
  const paged = usage.requests({ range: '7d', limit: 2 });
  assert.equal(paged.requests.length, 2);
  assert.equal(paged.more, true);
  assert.equal(usage.requests({ range: '7d', before: paged.nextBefore }).requests.length, 4);
});

test('month view: one row per day, days ahead marked, the first month with data', async (t) => {
  const dirs = tempRoot(t);
  writeFixtures(dirs.agCliDir);
  const usage = makeStore(dirs);
  await usage.scan();

  const month = usage.month({});
  assert.equal(month.month, '2026-12');
  assert.equal(month.currentMonth, '2026-12');
  assert.equal(month.firstMonth, '2026-12');
  assert.equal(month.days.length, 31);
  assert.equal(month.days[10].future, false);
  assert.equal(month.days[11].future, true);
  assert.equal(month.days[9].requests, 2);
  assert.equal(month.totals.requests, 6);
  assert.equal(month.totals.activeDays, 2);

  const november = usage.month({ month: '2026-11' });
  assert.equal(november.days.length, 30);
  assert.equal(november.totals.requests, 0);
  assert.equal(usage.month({ month: 'garbage' }).month, '2026-12');
});

test('session context: compactions, the model budget before agy window, and the alert level', async (t) => {
  const dirs = tempRoot(t);
  writeFixtures(dirs.agCliDir);
  const usage = makeStore(dirs);
  await usage.scan();

  const detail = usage.session(SESSION_A, { contextLimit: 1048576 });
  assert.equal(detail.requests, 5);
  assert.equal(detail.turns, 1);
  assert.equal(detail.context.usedTokens, 8000);
  assert.equal(detail.context.limitTokens, 1048576);
  assert.equal(detail.context.limitSource, 'agy');
  assert.equal(detail.context.alertPct, 85);
  assert.equal(detail.compactionCount, 1);
  assert.deepEqual(detail.compactions.map(c => [c.step, c.beforeTokens, c.afterTokens]), [[4, 38000, 6000]]);
  assert.equal(detail.contextSeries.length, 5);
  assert.deepEqual(detail.contextSeries.map(p => p.compaction), [false, false, false, true, false]);
  assert.equal(detail.speed.tpsAvg, 180, '9,000 output tokens over 50 seconds of streaming');
  assert.equal(detail.latest.email, 'b@example.com');

  usage.setPrefs({ contextBudgets: { 'gemini 3.1 pro': '200K' } });
  const budgeted = usage.session(SESSION_A, { contextLimit: 1048576 });
  assert.equal(budgeted.context.limitSource, 'model');
  assert.equal(budgeted.context.limitTokens, 200000);
  assert.equal(budgeted.context.percent, 4);
  assert.equal(usage.sessionContext(SESSION_A, { contextLimit: 1048576 }).limitTokens, 200000);
  assert.equal(usage.session('missing'), null);

  // Without a budget or an agy window there is no percentage, only the tokens in use.
  usage.setPrefs({ contextBudgets: { 'Gemini 3.1 Pro': null } });
  assert.equal(usage.session(SESSION_A).context.percent, null);
  assert.deepEqual(usage.knownModels().map(m => m.label), ['Gemini 3.1 Pro', 'GPT-5.2']);
});

test('compaction needs a clear drop confirmed by the next request; one small side call is not one', () => {
  const call = (input, cache, output, atMs) => ({ input, cache, output, atMs, step: atMs });
  assert.equal(compactionsOf([call(30000, 0, 2000, 1), call(5000, 0, 100, 2), call(2000, 31000, 1000, 3)]).length, 0);
  assert.equal(compactionsOf([call(30000, 0, 2000, 1), call(5000, 0, 100, 2), call(1000, 5000, 100, 3)]).length, 1);
  assert.equal(compactionsOf([call(9000, 0, 500, 1), call(1000, 0, 100, 2), call(500, 1000, 50, 3)]).length, 0, 'small contexts are left alone');
});

test('preferences: plan fee, budgets written like agy, the alert default and turning it off', (t) => {
  const dirs = tempRoot(t);
  assert.equal(readUsagePrefs(null).contextAlertPct, 85);
  const usage = createUsageStore({ agCliDir: dirs.agCliDir, stateDir: dirs.stateDir, now: () => NOW });
  assert.deepEqual(usage.getPrefs(), { planMonthlyUsd: null, contextBudgets: {}, contextAlertPct: 85 });

  usage.setPrefs({ planMonthlyUsd: 20, contextBudgets: { 'Claude Sonnet 5.5': '200K', 'Gemini 3.1 Pro': '1M' }, contextAlertPct: null });
  const saved = readUsagePrefs(dirs.stateDir);
  assert.deepEqual(saved, { planMonthlyUsd: 20, contextBudgets: { 'Claude Sonnet 5.5': 200000, 'Gemini 3.1 Pro': 1048576 }, contextAlertPct: null });
  assert.equal(fs.statSync(path.join(dirs.stateDir, 'cli-console-usage.json')).mode & 0o777, 0o600);

  for (const bad of [{ contextAlertPct: 40 }, { contextAlertPct: 99.5 }, { contextBudgets: { X: '2K' } }, { contextBudgets: { X: '9M' } }]) {
    assert.throws(() => usage.setPrefs(bad), err => err.code === 'INVALID_SETTING' && err.statusCode === 400 && /[一-鿿]/.test(err.message));
  }
  assert.equal(usage.getPrefs().contextAlertPct, null, 'a refused change leaves the saved value');
  usage.setPrefs({ contextAlertPct: 90 });
  assert.equal(readUsagePrefs(dirs.stateDir).contextAlertPct, 90);

  assert.deepEqual([formatBudget(1048576), formatBudget(200000), formatBudget(1572864), formatBudget(12345), formatBudget(0)], ['1M', '200K', '1.5M', '12345 Token', '']);
  assert.deepEqual([parseBudget('200K'), parseBudget('1m'), parseBudget(300000), parseBudget('2K'), parseBudget('9M')], [200000, 1048576, 300000, null, null]);
  assert.deepEqual(resolveContextLimit({ contextBudgets: { 'Model X': 200000 } }, 'model x', 1048576), { tokens: 200000, source: 'model' });
  assert.deepEqual(resolveContextLimit({ contextBudgets: {} }, 'Model X', 1048576), { tokens: 1048576, source: 'agy' });
  assert.deepEqual(resolveContextLimit({ contextBudgets: {} }, 'Model X', null), { tokens: null, source: null });
});

test('scans read only new bytes, keep a half-written line, and reset reads everything again', async (t) => {
  const dirs = tempRoot(t);
  writeFixtures(dirs.agCliDir);
  let clock = NOW;
  const usage = makeStore(dirs, { now: () => clock });
  await usage.scan();
  assert.deepEqual(usage.stats().sessions, 2);
  assert.equal(usage.stats().requests, 6);

  // A line still being written is held back until its newline arrives.
  const file = transcriptPath(dirs.agCliDir, SESSION_B);
  const line = JSON.stringify(request({ atMs: at(11, 16), step: 2, model: 'GPT-5.2', input: 100, output: 10 }));
  fs.appendFileSync(file, line.slice(0, 40));
  clock += 60000;
  await usage.scan({ force: true });
  assert.equal(usage.stats().requests, 6);
  fs.appendFileSync(file, line.slice(40) + '\n');
  clock += 60000;
  await usage.scan({ force: true });
  assert.equal(usage.stats().requests, 7);
  assert.equal(usage.summary({ range: 'today' }).totals.requests, 5);

  await usage.reset();
  assert.equal(usage.stats().requests, 0);
  await usage.scan();
  assert.equal(usage.stats().requests, 7);

  // A removed session leaves the totals.
  fs.rmSync(path.join(dirs.agCliDir, 'brain', SESSION_B), { recursive: true, force: true });
  clock += 60000;
  await usage.scan({ force: true });
  assert.equal(usage.summary({ range: '7d' }).totals.requests, 5);
});

test('requests() returns full filtered summary on page 1 and omits summary when paging', async (t) => {
  const dirs = tempRoot(t);
  const rows = [];
  for (let i = 0; i < 120; i++) {
    const isUnpriced = i % 10 === 9;
    rows.push(request({
      atMs: at(11, 10) + i * 1000,
      step: i + 1,
      model: isUnpriced ? 'Custom-No-Price' : 'Gemini 3.1 Pro',
      input: 10000,
      cache: 5000,
      output: 1000,
      ttft: 1 + (i % 5) * 0.2,
      stream: 5 + (i % 4)
    }));
  }
  writeSession(dirs.agCliDir, SESSION_A, rows);
  const usage = makeStore(dirs);
  await usage.scan();

  const page1 = usage.requests({ range: 'all', limit: 50 });
  assert.equal(page1.requests.length, 50);
  assert.equal(page1.more, true);
  assert.ok(page1.summary, 'first page includes summary');
  assert.equal(page1.summary.count, 120);
  assert.equal(page1.summary.unpricedRequests, 12);
  assert.equal(page1.summary.timedRequests, 120);

  const page2 = usage.requests({ range: 'all', limit: 50, before: page1.nextBefore });
  assert.equal(page2.requests.length, 50);
  assert.equal(page2.more, true);
  assert.equal(Object.hasOwn(page2, 'summary'), false, 'paged responses omit summary');

  const page3 = usage.requests({ range: 'all', limit: 50, before: page2.nextBefore });
  assert.equal(page3.requests.length, 20);
  assert.equal(page3.more, false);
  assert.equal(Object.hasOwn(page3, 'summary'), false);

  const allLoaded = [...page1.requests, ...page2.requests, ...page3.requests];
  assert.equal(allLoaded.length, 120);
  const summedCost = Math.round(allLoaded.reduce((sum, r) => sum + (r.priced ? r.costUsd : 0), 0) * 1e6) / 1e6;
  assert.equal(page1.summary.costUsd, summedCost);
  assert.equal(page1.summary.costUsd, usage.summary({ range: 'all' }).totals.costUsd);

  const onlyPro = usage.requests({ range: 'all', model: 'Gemini 3.1 Pro', limit: 50 });
  assert.equal(onlyPro.summary.count, 108);
  assert.equal(onlyPro.summary.unpricedRequests, 0);
  const onlyCustom = usage.requests({ range: 'all', model: 'Custom-No-Price', limit: 50 });
  assert.equal(onlyCustom.summary.count, 12);
  assert.equal(onlyCustom.summary.unpricedRequests, 12);
  assert.equal(onlyCustom.summary.costUsd, 0);
});

test('overview() returns 30-day daily rows matching 30d summary and 7-day speed medians', async (t) => {
  const dirs = tempRoot(t);
  writeSession(dirs.agCliDir, SESSION_A, [
    // Outside 30d window: excluded from both recent30 and speed7d.
    request({ atMs: at(11 - 35, 10), step: 1, input: 50000, cache: 10000, output: 5000, ttft: 9.0, stream: 50 }),
    // Inside 30d window, outside 7d window: included in recent30 only.
    request({ atMs: at(11 - 29, 10), step: 2, input: 20000, cache: 80000, output: 2000, ttft: 5.0, stream: 40 }),
    request({ atMs: at(11 - 10, 14), step: 3, input: 15000, cache: 30000, output: 1500, ttft: 4.0, stream: 30 }),
    // Inside 7d window (5 requests: 4 timed, 1 untimed).
    // Speeds (output / stream): 100, 150, 200, 300 -> median 175.
    // TTFTs: 0.8, 1.2, 1.6, 2.0 -> median 1.4.
    request({ atMs: at(11 - 6, 9), step: 4, input: 10000, cache: 20000, output: 1000, ttft: 0.8, stream: 10 }),
    request({ atMs: at(11 - 2, 11), step: 5, input: 12000, cache: 40000, output: 2000, ttft: 1.2, stream: 10 }),
    request({ atMs: at(11 - 1, 15), step: 6, input: 8000, cache: 16000, output: 1200, ttft: 1.6, stream: 8 }),
    request({ atMs: at(11, 10), step: 7, input: 6000, cache: 14000, output: 1500, ttft: 2.0, stream: 5 }),
    request({ atMs: at(11, 12), step: 8, input: 4000, cache: 0, output: 500, ttft: null, stream: null })
  ]);
  const usage = makeStore(dirs);
  await usage.scan();

  const ov = usage.overview();
  const s30 = usage.summary({ range: '30d' });

  assert.equal(ov.recent30.length, 30);
  assert.equal(ov.recent30[0].date, s30.from);
  assert.equal(ov.recent30[29].date, localDay(NOW));
  assert.equal(ov.recent30[29].date, s30.to);

  const sumField = key => ov.recent30.reduce((sum, row) => sum + row[key], 0);
  assert.equal(sumField('requests'), s30.totals.requests);
  assert.equal(sumField('inputTokens'), s30.totals.inputTokens);
  assert.equal(sumField('cacheTokens'), s30.totals.cacheTokens);
  assert.equal(sumField('outputTokens'), s30.totals.outputTokens);
  assert.equal(sumField('totalTokens'), s30.totals.totalTokens);
  assert.equal(Math.round(sumField('costUsd') * 1e6) / 1e6, s30.totals.costUsd);
  assert.equal(Math.round(sumField('savedUsd') * 1e6) / 1e6, s30.totals.savedUsd);

  assert.equal(ov.speed7d.timedRequests, 4);
  assert.equal(ov.speed7d.timedShare, 0.8);
  assert.equal(ov.speed7d.tpsMedian, 175);
  assert.equal(ov.speed7d.ttftMedianSec, 1.4);
});
