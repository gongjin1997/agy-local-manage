'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { annotateQuotaGroups, CliAccountError } = require('./meter-cli-accounts');
const {
  createRoutingEngine,
  evaluateRouting,
  normalizePolicy,
  defaultPolicy,
  forecastWindow,
  ROUTING_STATE_FILE
} = require('./meter-cli-routing');

const MIN = 60000;
const HOUR = 3600000;

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-routing-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function groups({ g5h = 1, g7d = 1, p5h = 1, p7d = 1, g5hReset = null, g7dReset = null } = {}) {
  const iso = ms => (ms ? new Date(ms).toISOString() : null);
  return annotateQuotaGroups([
    {
      name: 'Gemini Models',
      buckets: [
        { id: 'gemini-weekly', name: 'Weekly Limit Remaining', window: 'weekly', remainingFraction: g7d, resetTime: iso(g7dReset) },
        { id: 'gemini-5h', name: 'Five Hour Limit Remaining', window: '5h', remainingFraction: g5h, resetTime: iso(g5hReset) }
      ]
    },
    {
      name: 'Claude and GPT models',
      buckets: [
        { id: '3p-weekly', name: 'Weekly Limit Remaining', window: 'weekly', remainingFraction: p7d, resetTime: null },
        { id: '3p-5h', name: 'Five Hour Limit Remaining', window: '5h', remainingFraction: p5h, resetTime: null }
      ]
    }
  ]);
}

function account(id, opts = {}) {
  return {
    accountId: id,
    email: `${id}@example.com`,
    hasCredential: opts.hasCredential !== false,
    disabled: Boolean(opts.disabled),
    inCooldown: Boolean(opts.inCooldown),
    priority: opts.priority ?? 50,
    tags: opts.tags || [],
    effectiveScore: opts.score ?? 50,
    lastUsedAtMs: opts.lastUsedAtMs ?? null,
    lastVerifyOk: opts.lastVerifyOk ?? null,
    quota: opts.noQuota ? null : { updatedAtMs: opts.updatedAtMs ?? 0, groups: groups(opts.q || {}) }
  };
}

function createWorld(clock, accounts, activeId) {
  const world = {
    accounts,
    activeId,
    processes: [],
    sessions: [],
    calls: [],
    currentSaved: true,
    onRefresh: null
  };
  const overview = () => ({
    ok: true,
    activeAccountId: world.activeId,
    activeAccountEmail: world.activeId ? `${world.activeId}@example.com` : null,
    currentAccountSaved: world.currentSaved,
    canSwitch: world.processes.length === 0,
    runningProcesses: world.processes.slice(),
    accounts: world.accounts.map(acc => ({ ...acc, isActive: acc.accountId === world.activeId }))
  });
  world.manager = {
    getOverview: overview,
    getSessions: () => ({ ok: true, sessions: world.sessions }),
    switchAccount: async (id) => {
      world.calls.push(`switch:${id}`);
      if (world.processes.length) throw new CliAccountError('AGY_RUNNING', 'busy', 409);
      if (!world.accounts.some(acc => acc.accountId === id)) throw new CliAccountError('ACCOUNT_NOT_FOUND', 'missing', 404);
      world.activeId = id;
      return overview();
    },
    refreshActiveQuota: async () => {
      world.calls.push('refresh-active');
      const acc = world.accounts.find(a => a.accountId === world.activeId);
      if (acc?.quota) acc.quota = { ...acc.quota, updatedAtMs: clock.t };
      world.onRefresh?.(world.activeId);
      return overview();
    },
    refreshAccount: async (id) => {
      world.calls.push(`refresh:${id}`);
      const acc = world.accounts.find(a => a.accountId === id);
      if (acc?.quota) acc.quota = { ...acc.quota, updatedAtMs: clock.t };
      return overview();
    }
  };
  return world;
}

function makeEngine(t, world, clock, extra = {}) {
  const stateDir = extra.stateDir || tempDir(t);
  const logs = [];
  const events = [];
  const engine = createRoutingEngine({
    manager: world.manager,
    stateDir,
    now: () => clock.t,
    appendLog: entry => logs.push(entry),
    broadcast: (name, data) => events.push({ name, data }),
    ...extra.options
  });
  t.after(() => engine.stop());
  return { engine, stateDir, logs, events };
}

const NOON = new Date(2026, 11, 10, 12, 0, 0, 0).getTime();

test('policy validation rejects bad enums, clamps ranges and persists', async (t) => {
  const clock = { t: NOON };
  const world = createWorld(clock, [account('a', { updatedAtMs: NOON })], 'a');
  const { engine, stateDir, logs } = makeEngine(t, world, clock);
  await assert.rejects(engine.updatePolicy({ mode: 'turbo' }), err => err.code === 'INVALID_POLICY' && err.statusCode === 400);
  await assert.rejects(engine.updatePolicy({ switchBelowPct: 'abc' }), err => err.code === 'INVALID_POLICY');
  const state = await engine.updatePolicy({
    mode: 'auto', strategy: 'fill-first', pool: 'any', window: '5h',
    switchBelowPct: 200, minDwellMinutes: -5, excludeTags: ['x', ' X ', 'reserve'],
    autoRefresh: { activeEveryMin: 1, allEveryMin: 99999, enabled: false }
  });
  assert.equal(state.policy.mode, 'auto');
  assert.equal(state.policy.strategy, 'fill-first');
  assert.equal(state.policy.switchBelowPct, 95);
  assert.equal(state.policy.minDwellMinutes, 0);
  assert.deepEqual(state.policy.excludeTags, ['x', 'reserve']);
  assert.deepEqual(state.policy.autoRefresh, { enabled: false, activeEveryMin: 5, allEveryMin: 1440 });
  const saved = JSON.parse(fs.readFileSync(path.join(stateDir, ROUTING_STATE_FILE), 'utf8'));
  assert.equal(saved.version, 1);
  assert.equal(saved.policy.pool, 'any');
  assert.ok(logs.some(entry => entry.action === 'policy' && entry.level === 'audit'));
  assert.deepEqual(normalizePolicy({ mode: 'bogus' }, defaultPolicy(), false).mode, 'assist');
});

test('evaluate picks targets per strategy and explains ineligible candidates', () => {
  const nowMs = NOON;
  const overview = {
    activeAccountId: 'act',
    accounts: [
      { ...account('act', { q: { g5h: 0.05 }, score: 5 }), isActive: true },
      account('a', { score: 80, priority: 10, lastUsedAtMs: 3000, q: { g5h: 0.9, g7d: 0.9 } }),
      account('b', { score: 60, priority: 90, lastUsedAtMs: 1000, q: { g5h: 0.6, g7d: 0.7 } }),
      account('e', { score: 40, priority: 20, lastUsedAtMs: 500, q: { g5h: 0.5, g7d: 0.5 } }),
      account('c', { score: 95, disabled: true }),
      account('d', { score: 90, tags: ['reserve'] }),
      account('f', { score: 70, hasCredential: false }),
      account('g', { score: 30, q: { g7d: 0.05 } })
    ]
  };
  const policy = normalizePolicy({ excludeTags: ['reserve'] });
  const balanced = evaluateRouting({ overview, policy, nowMs });
  assert.equal(balanced.action, 'switch');
  assert.equal(balanced.target.accountId, 'a');
  assert.equal(balanced.blockedBy, 'mode');
  assert.equal(balanced.activeAvailablePct, 5);
  const why = Object.fromEntries(balanced.candidates.map(c => [c.accountId, c]));
  assert.equal(why.c.eligible, false);
  assert.match(why.c.why, /停用/);
  assert.match(why.d.why, /标签/);
  assert.match(why.f.why, /凭据/);
  assert.match(why.g.why, /阈值/);
  assert.equal(balanced.candidates[0].accountId, 'a');
  assert.equal(evaluateRouting({ overview, policy: { ...policy, strategy: 'fill-first' }, nowMs }).target.accountId, 'b');
  assert.equal(evaluateRouting({ overview, policy: { ...policy, strategy: 'round-robin' }, nowMs }).target.accountId, 'e');
  const auto = evaluateRouting({ overview, policy: { ...policy, mode: 'auto' }, nowMs, processCount: 2 });
  assert.equal(auto.blockedBy, 'processes');
  const healthy = { ...overview, accounts: overview.accounts.map(acc => acc.accountId === 'act' ? { ...acc, quota: { updatedAtMs: 1, groups: groups({ g5h: 0.5 }) } } : acc) };
  const stay = evaluateRouting({ overview: healthy, policy, nowMs });
  assert.equal(stay.action, 'stay');
  assert.equal(stay.target, null);
  const weekly = { ...overview, accounts: overview.accounts.map(acc => acc.accountId === 'act' ? { ...acc, quota: { updatedAtMs: 1, groups: groups({ g5h: 0.9, g7d: 0 }) } } : acc) };
  const blocked = evaluateRouting({ overview: weekly, policy: { ...policy, window: '5h' }, nowMs });
  assert.equal(blocked.activeAvailablePct, 0, 'weekly exhaustion zeroes the 5H window');
  assert.equal(blocked.action, 'switch');
});

test('balanced strategy ranks candidates by the pool the policy watches', () => {
  const nowMs = NOON;
  const overview = {
    activeAccountId: 'act',
    accounts: [
      { ...account('act', { q: { g5h: 0.5, g7d: 0.5, p5h: 0.05, p7d: 0.4 }, score: 30 }), isActive: true },
      // Strong Gemini quota gives x the higher health score, but its Claude/GPT pool is nearly empty.
      account('x', { score: 90, q: { g5h: 0.95, g7d: 0.95, p5h: 0.15, p7d: 0.15 } }),
      account('y', { score: 40, q: { g5h: 0.3, g7d: 0.3, p5h: 0.9, p7d: 0.9 } })
    ]
  };
  const thirdParty = evaluateRouting({ overview, policy: normalizePolicy({ pool: 'thirdParty' }), nowMs });
  assert.equal(thirdParty.action, 'switch');
  assert.equal(thirdParty.target.accountId, 'y');
  assert.equal(thirdParty.activeAvailablePct, 5);
  assert.deepEqual(thirdParty.candidates.map(c => [c.accountId, c.availablePct]), [['y', 90], ['x', 15]]);
  const gemini = evaluateRouting({ overview, policy: normalizePolicy({ pool: 'gemini' }), nowMs });
  assert.equal(gemini.action, 'stay');
  assert.equal(gemini.candidates[0].accountId, 'x');
});

test('no eligible candidate yields wait with the earliest recovery time', () => {
  const nowMs = NOON;
  const overview = {
    activeAccountId: 'act',
    accounts: [
      { ...account('act', { q: { g5h: 0, g5hReset: nowMs + 3 * HOUR } }), isActive: true },
      account('x', { q: { g5h: 0.02, g5hReset: nowMs + 2 * HOUR } }),
      account('y', { q: { g5h: 0.01, g7d: 0.03, g5hReset: nowMs + HOUR, g7dReset: nowMs + 5 * HOUR } }),
      account('z', { disabled: true, q: { g5h: 0, g5hReset: nowMs + 10 * MIN } })
    ]
  };
  const decision = evaluateRouting({ overview, policy: defaultPolicy(), nowMs });
  assert.equal(decision.action, 'wait');
  assert.equal(decision.target, null);
  assert.equal(decision.recoveryAt, new Date(nowMs + 2 * HOUR).toISOString());
  assert.match(decision.reason, /恢复/);
});

test('schedule applies immediately when idle and defers while agy runs', async (t) => {
  const clock = { t: NOON };
  const world = createWorld(clock, [
    account('a', { updatedAtMs: NOON, q: { g5h: 0.5 } }),
    account('b', { updatedAtMs: NOON, q: { g5h: 0.9 } }),
    account('c', { updatedAtMs: NOON, q: { g5h: 0.9 } }),
    account('n', { updatedAtMs: NOON, hasCredential: false })
  ], 'a');
  const { engine, logs } = makeEngine(t, world, clock, { options: { tickMs: 999999 } });
  await engine.tick();
  await assert.rejects(engine.scheduleSwitch('missing'), err => err.code === 'ACCOUNT_NOT_FOUND');
  await assert.rejects(engine.scheduleSwitch('n'), err => err.code === 'ACCOUNT_CREDENTIAL_MISSING');
  await assert.rejects(engine.scheduleSwitch('a'), err => err.code === 'ALREADY_ACTIVE');

  clock.t += 20 * MIN;
  const now1 = await engine.scheduleSwitch('b', { reason: 'test' });
  assert.equal(now1.applied, true);
  assert.equal(world.activeId, 'b');
  assert.equal(now1.state.pendingSwitch, null);
  let history = engine.getHistory();
  assert.equal(history.decisions[0].kind, 'applied');
  assert.equal(history.ledger[0].accountId, 'b');
  assert.equal(history.ledger[0].source, 'switch');
  assert.equal(history.ledger[1].endMs, clock.t);

  clock.t += MIN;
  world.processes = [{ pid: 11, name: 'agy', cwd: '/work/one' }];
  world.sessions = [{ sessionId: 's-1', shortId: 's1', cwd: '/work/one', title: 'demo', status: 'active', lastActiveMs: clock.t - 3 * MIN }];
  const deferred = await engine.scheduleSwitch('c');
  assert.equal(deferred.applied, false);
  assert.equal(world.activeId, 'b');
  assert.equal(deferred.state.pendingSwitch.accountId, 'c');
  assert.equal(deferred.state.pendingSwitch.source, 'manual');
  assert.equal(deferred.state.busy.processCount, 1);
  assert.equal(deferred.state.busy.processes[0].session.sessionId, 's-1');
  assert.equal(deferred.state.busy.processes[0].idleMinutes, 3);
  assert.equal(engine.getHistory().decisions[0].kind, 'scheduled');
  assert.ok(logs.some(entry => entry.action === 'switch_scheduled'));

  clock.t += MIN;
  await engine.tick();
  assert.equal(world.activeId, 'b', 'still busy');
  world.processes = [];
  clock.t += MIN;
  await engine.tick();
  assert.equal(world.activeId, 'c');
  const state = await engine.getState();
  assert.equal(state.pendingSwitch, null);
  history = engine.getHistory();
  assert.equal(history.decisions[0].kind, 'applied');
  assert.equal(history.ledger[0].accountId, 'c');
  assert.equal(history.ledger[0].source, 'switch');

  world.processes = [{ pid: 12, name: 'agy' }];
  await engine.scheduleSwitch('a');
  const cancelled = await engine.cancelPending();
  assert.equal(cancelled.pendingSwitch, null);
  assert.equal(engine.getHistory().decisions[0].kind, 'cancelled');
});

test('auto mode honors dwell time, defers while busy and applies when idle', async (t) => {
  const clock = { t: NOON };
  const world = createWorld(clock, [
    account('a', { updatedAtMs: NOON, q: { g5h: 0.8 }, score: 80 }),
    account('b', { updatedAtMs: NOON, q: { g5h: 0.9 }, score: 90 })
  ], 'a');
  const { engine, logs } = makeEngine(t, world, clock, { options: { tickMs: 999999 } });
  await engine.updatePolicy({ mode: 'auto', minDwellMinutes: 15, autoRefresh: { enabled: false } });
  await engine.tick();
  await engine.scheduleSwitch('a' === world.activeId ? 'b' : 'a');
  assert.equal(world.activeId, 'b');
  // b falls under the threshold shortly after switching in
  world.accounts.find(a => a.accountId === 'b').quota = { updatedAtMs: clock.t + MIN, groups: groups({ g5h: 0.05 }) };
  clock.t += 5 * MIN;
  await engine.tick();
  let state = await engine.getState();
  assert.equal(state.decision.action, 'switch');
  assert.equal(state.decision.blockedBy, 'dwell');
  assert.equal(state.pendingSwitch, null);
  assert.equal(world.activeId, 'b');

  world.processes = [{ pid: 7, name: 'agy', cwd: '/w' }];
  clock.t += 15 * MIN;
  await engine.tick();
  state = await engine.getState();
  assert.equal(state.pendingSwitch.accountId, 'a');
  assert.equal(state.pendingSwitch.source, 'auto');
  assert.equal(engine.getHistory().decisions.filter(d => d.kind === 'scheduled').length, 1);
  clock.t += MIN;
  await engine.tick();
  assert.equal(engine.getHistory().decisions.filter(d => d.kind === 'scheduled').length, 1, 'scheduled only once');

  world.processes = [];
  clock.t += MIN;
  await engine.tick();
  assert.equal(world.activeId, 'a');
  assert.equal((await engine.getState()).pendingSwitch, null);
  assert.ok(logs.some(entry => entry.action === 'switch_applied'));
});

test('exhausted active account bypasses dwell; assist mode records one recommendation per hour', async (t) => {
  const clock = { t: NOON };
  const world = createWorld(clock, [
    account('a', { updatedAtMs: NOON, q: { g5h: 0 }, score: 10 }),
    account('b', { updatedAtMs: NOON, q: { g5h: 0.9 }, score: 90 })
  ], 'a');
  const { engine } = makeEngine(t, world, clock);
  await engine.updatePolicy({ autoRefresh: { enabled: false }, minDwellMinutes: 600 });
  await engine.tick();
  await engine.tick();
  clock.t += 10 * MIN;
  await engine.tick();
  const recs = engine.getHistory().decisions.filter(d => d.kind === 'recommend');
  assert.equal(recs.length, 1);
  assert.equal(recs[0].toAccountId, 'b');
  clock.t += HOUR;
  await engine.tick();
  assert.equal(engine.getHistory().decisions.filter(d => d.kind === 'recommend').length, 2);

  await engine.updatePolicy({ mode: 'auto' });
  await engine.tick();
  assert.equal(world.activeId, 'b', 'exhausted account switches despite dwell');
});

test('ledger bootstraps from the latest recorded switch and detects external changes', async (t) => {
  const clock = { t: NOON };
  const world = createWorld(clock, [
    account('a', { updatedAtMs: NOON, lastUsedAtMs: NOON - 2 * HOUR }),
    account('b', { updatedAtMs: NOON, lastUsedAtMs: NOON - 30 * HOUR })
  ], 'a');
  const { engine, events } = makeEngine(t, world, clock);
  await engine.updatePolicy({ autoRefresh: { enabled: false } });
  await engine.tick();
  let ledger = engine.getHistory().ledger;
  assert.equal(ledger.length, 1);
  assert.equal(ledger[0].source, 'bootstrap');
  assert.equal(ledger[0].startMs, NOON - 2 * HOUR);
  assert.ok(events.some(e => e.name === 'routing-changed'));

  world.activeId = 'b';
  clock.t += 5 * MIN;
  await engine.tick();
  ledger = engine.getHistory().ledger;
  assert.equal(ledger.length, 2);
  assert.equal(ledger[0].accountId, 'b');
  assert.equal(ledger[0].source, 'detected');
  assert.equal(ledger[1].endMs, clock.t);
  const detected = engine.getHistory().decisions.find(d => d.kind === 'detected');
  assert.equal(detected.fromEmail, 'a@example.com');
  assert.equal(detected.toEmail, 'b@example.com');

  // a manual switch through the account page is recorded as a panel switch
  engine.expectManualSwitch('a');
  world.activeId = 'a';
  await engine.onManualSwitch(world.manager.getOverview());
  ledger = engine.getHistory().ledger;
  assert.equal(ledger[0].accountId, 'a');
  assert.equal(ledger[0].source, 'switch');
  assert.equal(engine.getHistory().decisions[0].kind, 'applied');

  const fresh = createWorld(clock, [account('z', { updatedAtMs: NOON })], 'z');
  const { engine: second } = makeEngine(t, fresh, clock);
  await second.tick();
  assert.equal(second.getHistory().ledger[0].startMs, new Date(2026, 11, 10).getTime(), 'no evidence starts at local midnight');
});

test('attribution assigns calls to ledger intervals and keeps earlier calls unattributed', async (t) => {
  const clock = { t: NOON };
  const world = createWorld(clock, [
    account('a', { updatedAtMs: NOON, lastUsedAtMs: NOON - 2 * HOUR }),
    account('b', { updatedAtMs: NOON })
  ], 'a');
  const calls = [
    { source: 'cli', timestamp: NOON - 3 * HOUR, inputTokens: 10, cacheReadTokens: 0, outputTokens: 5, totalTokens: 15, costUSD: 0.1 },
    { source: 'cli', timestamp: NOON - HOUR, inputTokens: 100, cacheReadTokens: 50, outputTokens: 10, totalTokens: 160, costUSD: 0.2 },
    { source: 'desktop', timestamp: NOON - HOUR, totalTokens: 9999 },
    { source: 'cli', created_at: new Date(NOON + 30 * MIN).toISOString(), inputTokens: 1, cacheReadTokens: 2, outputTokens: 3, costUSD: 0.05 },
    { source: 'cli', timestamp: NOON - 30 * HOUR, totalTokens: 7 }
  ];
  const { engine } = makeEngine(t, world, clock, { options: { loadCalls: () => calls } });
  await engine.updatePolicy({ autoRefresh: { enabled: false } });
  const before = await engine.getAttribution({ period: 'today' });
  assert.equal(before.ledgerSinceMs, NOON - 2 * HOUR, 'attribution bootstraps the ledger on demand');
  assert.equal(before.accounts.find(r => r.accountId === 'a').totalTokens, 160);

  await engine.scheduleSwitch('b');
  clock.t = NOON + HOUR;
  const today = await engine.getAttribution({ period: 'today' });
  const byId = Object.fromEntries(today.accounts.map(r => [r.accountId, r]));
  assert.equal(byId.a.totalTokens, 160);
  assert.equal(byId.a.inputTokens, 100);
  assert.equal(byId.a.cacheTokens, 50);
  assert.equal(byId.a.requests, 1);
  assert.equal(byId.a.costUSD, 0.2);
  assert.equal(byId.b.totalTokens, 6);
  assert.equal(byId.b.isActive, true);
  assert.equal(byId.b.lastCallAt, NOON + 30 * MIN);
  assert.deepEqual(today.unattributed, { totalTokens: 15, requests: 1, costUSD: 0.1 });
  assert.equal(today.daily.length, 1);
  assert.equal(today.daily[0].date, '2026-12-10');
  assert.equal(today.daily[0].byAccount.a, 160);
  assert.equal(today.daily[0].unattributed, 15);
  const all = await engine.getAttribution({ period: 'all' });
  assert.equal(all.unattributed.totalTokens, 22);
  assert.equal(all.daily.length, 2);
  assert.equal((await engine.getAttribution({ period: 'nonsense' })).period, 'today');
});

test('forecast estimates burn rate, exhaustion time and reset race', async (t) => {
  const clock = { t: NOON };
  const reset = NOON + 2 * HOUR;
  const world = createWorld(clock, [account('a', { updatedAtMs: NOON, q: { g5h: 0.8, g5hReset: reset } })], 'a');
  const { engine } = makeEngine(t, world, clock);
  await engine.updatePolicy({ autoRefresh: { enabled: false } });
  const step = async (offsetMin, frac) => {
    clock.t = NOON + offsetMin * MIN;
    world.accounts[0].quota = { updatedAtMs: clock.t, groups: groups({ g5h: frac, g5hReset: reset }) };
    await engine.tick();
  };
  await engine.tick();
  let fc = await engine.forecastFor('a');
  let win = fc.windows.find(w => w.key === 'gemini5h');
  assert.equal(win.confidence, 'none');
  await step(30, 0.7);
  await step(60, 0.6);
  fc = await engine.forecastFor('a');
  win = fc.windows.find(w => w.key === 'gemini5h');
  assert.equal(win.sampleCount, 3);
  assert.equal(win.confidence, 'low');
  assert.equal(win.burnPctPerHour, 20);
  assert.equal(win.remainingPct, 60);
  assert.equal(win.etaExhaustAt, new Date(NOON + 60 * MIN + 3 * HOUR).toISOString());
  assert.equal(win.exhaustBeforeReset, false);
  await step(90, 0.1);
  win = (await engine.forecastFor('a')).windows.find(w => w.key === 'gemini5h');
  assert.equal(win.confidence, 'high');
  assert.equal(win.exhaustBeforeReset, true);
  const state = await engine.getState();
  assert.equal(state.forecast.accountId, 'a');
  assert.ok(state.alerts.some(a => a.id === 'forecast-gemini5h' && a.level === 'warning'));
  const all = await engine.getForecast();
  assert.equal(all.accounts.length, 1);
  assert.equal(all.accounts[0].windows.length, 4);
  await assert.rejects(engine.forecastFor('nope'), err => err.code === 'ACCOUNT_NOT_FOUND');

  // a quota increase starts a new cycle
  const def = { key: 'gemini5h', field: 'g5h', label: 'Gemini 5H' };
  const cycle = forecastWindow(def, [
    { ts: 0, g5h: 0.2 }, { ts: 20 * MIN, g5h: 0.1 }, { ts: 40 * MIN, g5h: 1 }, { ts: 60 * MIN, g5h: 0.9 }
  ], { frac: 0.9, resetAtMs: null }, 60 * MIN);
  assert.equal(cycle.sampleCount, 2);
  assert.equal(cycle.burnPctPerHour, 30);
  assert.equal(cycle.exhaustBeforeReset, null);
});

test('alerts cover exhaustion, staleness, unsaved login, failed verification and long pending switches', async (t) => {
  const clock = { t: NOON };
  const world = createWorld(clock, [
    account('a', { updatedAtMs: NOON - 2 * HOUR, q: { g5h: 0 } }),
    account('b', { updatedAtMs: NOON, q: { g5h: 0.9 }, lastVerifyOk: false })
  ], 'a');
  world.currentSaved = false;
  world.processes = [{ pid: 1, name: 'agy' }, { pid: 2, name: 'agy' }];
  const { engine } = makeEngine(t, world, clock);
  await engine.updatePolicy({ autoRefresh: { enabled: false } });
  await engine.scheduleSwitch('b');
  clock.t += 11 * MIN;
  const { items } = await engine.getAlerts();
  const ids = items.map(item => item.id);
  assert.equal(items[0].id, 'active-exhausted');
  assert.equal(items[0].level, 'critical');
  assert.deepEqual(items[0].action, { kind: 'schedule', accountId: 'b', label: '预约切换到 b@example.com' });
  for (const id of ['quota-stale', 'pending-waiting', 'verify-b', 'current-unsaved']) assert.ok(ids.includes(id), id);
  assert.match(items.find(i => i.id === 'pending-waiting').detail, /2 个 agy 进程/);
  assert.equal(items.find(i => i.id === 'quota-stale').action.kind, 'refresh');
  assert.equal(items.find(i => i.id === 'current-unsaved').action.kind, 'import-current');

  world.accounts[1].quota = { updatedAtMs: NOON, groups: groups({ g5h: 0.02, g5hReset: NOON + 4 * HOUR }) };
  await engine.cancelPending();
  const later = await engine.getAlerts();
  const wait = later.items.find(i => i.id === 'all-exhausted');
  assert.equal(wait.level, 'warning');
  assert.match(wait.detail, /恢复/);
});

test('auto refresh refreshes the active account when stale and one other account per tick', async (t) => {
  const clock = { t: NOON };
  const world = createWorld(clock, [
    account('a', { updatedAtMs: NOON - 5 * MIN }),
    account('b', { updatedAtMs: NOON - 3 * HOUR }),
    account('c', { updatedAtMs: NOON - 5 * HOUR }),
    account('d', { updatedAtMs: NOON - 2 * HOUR, disabled: true }),
    account('e', { updatedAtMs: NOON - 4 * HOUR, hasCredential: false })
  ], 'a');
  const { engine } = makeEngine(t, world, clock);
  await engine.tick();
  assert.deepEqual(world.calls, ['refresh:c'], 'active is fresh; stalest other account first');
  clock.t += MIN;
  await engine.tick();
  assert.deepEqual(world.calls, ['refresh:c', 'refresh:b']);
  clock.t += MIN;
  await engine.tick();
  assert.deepEqual(world.calls, ['refresh:c', 'refresh:b']);
  clock.t = NOON + 10 * MIN;
  await engine.tick();
  assert.deepEqual(world.calls, ['refresh:c', 'refresh:b', 'refresh-active']);
  const state = await engine.getState();
  assert.equal(state.nextRefresh.activeAt, NOON + 20 * MIN);
  assert.equal(state.nextRefresh.nextAccountAt, NOON + 60 * MIN);

  world.manager.refreshActiveQuota = async () => { throw new Error('network down'); };
  clock.t += 11 * MIN;
  await engine.tick();
  clock.t += 11 * MIN;
  await engine.tick();
  assert.equal(engine.getHistory().decisions.filter(d => d.kind === 'failed').length, 1, 'repeated failures are deduplicated');
  const run = await engine.runNow();
  assert.equal(run.ok, true);
});

test('state persists across engine instances', async (t) => {
  const clock = { t: NOON };
  const world = createWorld(clock, [
    account('a', { updatedAtMs: NOON, q: { g5h: 0.5 } }),
    account('b', { updatedAtMs: NOON, q: { g5h: 0.9 } })
  ], 'a');
  world.processes = [{ pid: 3, name: 'agy' }];
  const { engine, stateDir } = makeEngine(t, world, clock);
  await engine.updatePolicy({ mode: 'manual', switchBelowPct: 33, autoRefresh: { enabled: false } });
  await engine.tick();
  await engine.scheduleSwitch('b', { reason: 'later' });
  engine.stop();
  const { engine: reloaded } = makeEngine(t, world, clock, { stateDir });
  const state = await reloaded.getState();
  assert.equal(state.policy.mode, 'manual');
  assert.equal(state.policy.switchBelowPct, 33);
  assert.equal(state.pendingSwitch.accountId, 'b');
  assert.equal(state.pendingSwitch.reason, 'later');
  assert.equal(reloaded.getHistory().ledger.length, 1);
  assert.ok(reloaded.getHistory().decisions.some(d => d.kind === 'scheduled'));
  assert.equal(fs.statSync(path.join(stateDir, ROUTING_STATE_FILE)).mode & 0o777, 0o600);

  fs.writeFileSync(path.join(stateDir, ROUTING_STATE_FILE), '{broken');
  const { engine: recovered } = makeEngine(t, world, clock, { stateDir });
  assert.equal((await recovered.getState()).policy.mode, 'assist');
  assert.ok(fs.readdirSync(stateDir).some(name => name.includes('.corrupt-')));
});

test('engine timers start, run and stop without keeping the process alive', async (t) => {
  const clock = { t: NOON };
  const world = createWorld(clock, [account('a', { updatedAtMs: NOON })], 'a');
  const { engine, stateDir } = makeEngine(t, world, clock, { options: { firstTickDelayMs: 5, notifyDebounceMs: 5 } });
  engine.start();
  assert.equal(engine.isRunning(), true);
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.ok(fs.existsSync(path.join(stateDir, ROUTING_STATE_FILE)));
  engine.notifyAccountsChanged();
  await new Promise(resolve => setTimeout(resolve, 30));
  engine.stop();
  assert.equal(engine.isRunning(), false);
  assert.ok((await engine.getState()).lastTickAt);
});
