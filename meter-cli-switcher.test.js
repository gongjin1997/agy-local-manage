'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { CliAccountError } = require('./meter-cli-accounts');
const {
  DEFAULT_SETTINGS,
  normalizeSettings,
  applySettingsPatch,
  createSwitchStore,
  rankCandidates,
  createSwitcher
} = require('./meter-cli-switcher');

const MIN = 60000;

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-switcher-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function account(email, { gemini = 0.5, thirdParty = 0.5, active = false, saved = true, excluded = false, lastUsedAtMs = 0, quotaUpdatedAtMs = 1, quotaError = null } = {}) {
  const pool = frac => (frac === null ? null : { frac, resetAtMs: null, window: '5h', estimated: false });
  return { accountId: `acct_${email}`, email, isActive: active, saved, excluded, lastUsedAtMs, quotaUpdatedAtMs, quotaError, pools: { gemini: pool(gemini), thirdParty: pool(thirdParty) } };
}

/** A manager and process controller with just enough behaviour for the switcher. */
function makeWorld(t, { accounts, running = [], model = 'Gemini 3 Pro', stopFails = false } = {}) {
  const stateDir = tempDir(t);
  let clock = Date.UTC(2027, 0, 1, 12);
  const world = {
    stateDir,
    accounts,
    running,
    calls: { switch: [], stop: [], resume: [], refreshActive: 0, refreshAccount: [] },
    logs: [],
    tick: ms => { clock += ms; },
    now: () => clock
  };
  const overview = () => ({
    ok: true,
    activeAccountEmail: world.accounts.find(a => a.isActive)?.email || null,
    accounts: world.accounts.map(a => ({ ...a }))
  });
  world.manager = {
    stateDir,
    getOverview: overview,
    getAgySettings: () => ({ ok: true, model }),
    async switchAccount(accountId) {
      world.calls.switch.push(accountId);
      if (world.running.length) throw new CliAccountError('AGY_RUNNING', 'busy', 409);
      for (const a of world.accounts) a.isActive = a.accountId === accountId;
      return overview();
    },
    async refreshActiveQuota() {
      world.calls.refreshActive++;
      return overview();
    },
    async refreshAccount(accountId) {
      world.calls.refreshAccount.push(accountId);
      const row = world.accounts.find(a => a.accountId === accountId);
      if (row?.quotaError) throw new CliAccountError('AGY_LOGIN_REQUIRED', 'login', 409);
      if (row) row.quotaUpdatedAtMs = clock;
      return overview();
    }
  };
  world.processes = {
    async snapshot() {
      return { ok: true, processes: world.running.map(p => ({ ...p })) };
    },
    async stop({ pids, reason }) {
      world.calls.stop.push({ pids, reason });
      if (stopFails) {
        return { ok: false, stopped: [], failed: world.running.map(p => ({ pid: p.pid, error: 'stuck' })), tickets: [] };
      }
      const stopped = world.running.map(p => ({ pid: p.pid, kind: 'session', label: 'agy' }));
      const tickets = world.running.filter(p => p.session).map(p => ({ id: `t${p.pid}`, sessionId: p.session.sessionId, state: p.state }));
      world.running = [];
      return { ok: true, stopped, failed: [], tickets };
    },
    async resumeMany(tickets, mode) {
      world.calls.resume.push({ tickets: tickets.map(tk => tk.id), mode });
      return tickets.map(tk => ({ ticketId: tk.id, ok: true }));
    }
  };
  world.switcher = createSwitcher({ manager: world.manager, processes: world.processes, stateDir, now: world.now, log: entry => world.logs.push(entry) });
  return world;
}

test('switch settings are checked field by field and kept on disk', (t) => {
  assert.deepEqual(normalizeSettings(null), JSON.parse(JSON.stringify(DEFAULT_SETTINGS)));
  assert.deepEqual(normalizeSettings({ auto: { enabled: 'yes', threshold: 99, pool: 'other' } }).auto, DEFAULT_SETTINGS.auto);
  const base = normalizeSettings(null);
  const next = applySettingsPatch(base, { auto: { enabled: true, threshold: 12, whenBusy: 'takeover', resume: 'background' }, resume: { prompt: '  go on  ', stalledMinutes: 30 } });
  assert.deepEqual(next, {
    auto: { enabled: true, pool: 'auto', threshold: 12, whenBusy: 'takeover', resume: 'background', preferred: null, returnAbove: 50 },
    resume: { prompt: 'go on', stalledMinutes: 30 },
    quota: { autoRefresh: true, intervalMinutes: 10, includeSaved: false }
  });
  assert.deepEqual(applySettingsPatch(base, { quota: { autoRefresh: false, intervalMinutes: 30, includeSaved: true } }).quota,
    { autoRefresh: false, intervalMinutes: 30, includeSaved: true });
  for (const patch of [
    { quota: { intervalMinutes: 7 } },
    { quota: { autoRefresh: 'yes' } },
    { quota: { includeSaved: 1 } },
    { quota: null },
    { auto: { enabled: 1 } },
    { auto: { threshold: 51 } },
    { auto: { threshold: 2.5 } },
    { auto: { pool: 'openai' } },
    { auto: { whenBusy: 'kill' } },
    { auto: { resume: 'popup' } },
    { resume: { prompt: '   ' } },
    { resume: { stalledMinutes: 0 } },
    { auto: { preferred: '' } },
    { auto: { preferred: 42 } },
    { auto: { returnAbove: 5 } },
    { auto: { returnAbove: 101 } },
    // Returning at or below the switch-away line would flap.
    { auto: { threshold: 40, returnAbove: 40 } },
    []
  ]) {
    assert.throws(() => applySettingsPatch(base, patch), { code: 'INVALID_SETTING' }, JSON.stringify(patch));
  }

  assert.deepEqual(applySettingsPatch(base, { auto: { preferred: ' acct_a ', returnAbove: 80 } }).auto.preferred, 'acct_a');
  assert.equal(applySettingsPatch(base, { auto: { preferred: 'acct_a' } }).auto.returnAbove, 50);
  assert.equal(applySettingsPatch({ ...base, auto: { ...base.auto, preferred: 'acct_a' } }, { auto: { preferred: null } }).auto.preferred, null);

  const dir = tempDir(t);
  const store = createSwitchStore(dir);
  store.updateSettings({ auto: { enabled: true } });
  store.setPending({ id: 'p1', accountId: 'acct_b', email: 'b@example.com' });
  const reloaded = createSwitchStore(dir);
  assert.equal(reloaded.settings().auto.enabled, true);
  assert.equal(reloaded.pending().email, 'b@example.com');
  assert.equal(fs.statSync(reloaded.filePath).mode & 0o777, 0o600);
});

test('candidates exclude the active, unsaved and excluded accounts and sort by quota left', () => {
  const list = [
    account('active@x', { gemini: 0.9, active: true }),
    account('unsaved@x', { gemini: 0.9, saved: false }),
    account('excluded@x', { gemini: 0.9, excluded: true }),
    account('unknown@x', { gemini: null }),
    account('low@x', { gemini: 0.04 }),
    account('old@x', { gemini: 0.6, lastUsedAtMs: 1 }),
    account('recent@x', { gemini: 0.6, lastUsedAtMs: 9 }),
    account('best@x', { gemini: 0.8 })
  ];
  assert.deepEqual(rankCandidates(list, 'gemini', 5).map(a => a.email), ['best@x', 'old@x', 'recent@x']);
  assert.deepEqual(rankCandidates(list, 'gemini', 0).map(a => a.email), ['best@x', 'old@x', 'recent@x', 'low@x']);
});

test('switching now is refused while agy runs; takeover stops, switches and resumes', async (t) => {
  const running = [
    { pid: 1, state: 'quota', session: { sessionId: 's1', model: 'Gemini 3 Pro' } },
    { pid: 2, state: 'command', session: null }
  ];
  const world = makeWorld(t, { accounts: [account('a@x', { active: true }), account('b@x')], running });
  const { switcher } = world;

  await assert.rejects(switcher.switchTo({ accountId: 'acct_b@x', mode: 'now' }), (err) => {
    assert.equal(err.code, 'AGY_RUNNING');
    assert.deepEqual(err.details.processes.map(p => p.pid), [1, 2]);
    return true;
  });
  assert.equal(world.calls.stop.length, 0);

  const out = await switcher.switchTo({ accountId: 'acct_b@x', mode: 'takeover', resume: 'background' });
  assert.deepEqual(out.switched, { from: 'a@x', to: 'b@x' });
  assert.deepEqual(world.calls.stop.map(c => c.reason), ['切换到 b@x']);
  assert.deepEqual(world.calls.resume, [{ tickets: ['t1'], mode: 'background' }]);
  assert.equal(out.stopped.length, 2);
  assert.ok(world.logs.some(l => l.action === 'switch' && l.message === '已从 a@x 切换到 b@x'));

  const again = await switcher.switchTo({ accountId: 'acct_b@x', mode: 'now' });
  assert.equal(again.already, true);
  await assert.rejects(switcher.switchTo({ accountId: 'acct_missing', mode: 'now' }), { code: 'ACCOUNT_NOT_FOUND' });
  await assert.rejects(switcher.switchTo({ accountId: 'acct_a@x', mode: 'later' }), { code: 'INVALID_OPERATION' });
  await assert.rejects(switcher.switchTo({ accountId: 'acct_a@x', mode: 'now', resume: 'popup' }), { code: 'INVALID_OPERATION' });
});

test('takeover leaves the account alone when a process does not stop', async (t) => {
  const world = makeWorld(t, { accounts: [account('a@x', { active: true }), account('b@x')], running: [{ pid: 7, state: 'stalled', session: null }], stopFails: true });
  await assert.rejects(world.switcher.switchTo({ accountId: 'acct_b@x', mode: 'takeover' }), (err) => {
    assert.equal(err.code, 'STOP_FAILED');
    assert.deepEqual(err.details.failed.map(f => f.pid), [7]);
    return true;
  });
  assert.equal(world.calls.switch.length, 0);
  assert.equal(world.accounts.find(a => a.isActive).email, 'a@x');
});

test('a waiting switch runs once every agy has exited, and can be cancelled', async (t) => {
  const world = makeWorld(t, { accounts: [account('a@x', { active: true }), account('b@x'), account('c@x')], running: [{ pid: 1, state: 'working', session: { sessionId: 's1' } }] });
  const { switcher } = world;
  const waiting = await switcher.switchTo({ accountId: 'acct_b@x', mode: 'wait' });
  assert.equal(waiting.pending.email, 'b@x');
  assert.equal(waiting.waitingFor, 1);
  assert.equal(switcher.getState().pending.email, 'b@x');

  await switcher.tick();
  assert.equal(world.calls.switch.length, 0, 'nothing happens while agy still runs');
  world.running = [];
  await switcher.tick();
  assert.deepEqual(world.calls.switch, ['acct_b@x']);
  assert.equal(world.accounts.find(a => a.isActive).email, 'b@x');
  assert.equal(switcher.getState().pending, null);

  world.running = [{ pid: 3, state: 'working', session: null }];
  await switcher.switchTo({ accountId: 'acct_c@x', mode: 'wait' });
  assert.deepEqual(switcher.cancelPending(), { ok: true, cancelled: true });
  world.running = [];
  await switcher.tick();
  assert.equal(world.accounts.find(a => a.isActive).email, 'b@x');
  assert.deepEqual(switcher.cancelPending(), { ok: true, cancelled: false });
});

test('two switches at once: the second one is refused', async (t) => {
  const world = makeWorld(t, { accounts: [account('a@x', { active: true }), account('b@x'), account('c@x')] });
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const original = world.manager.switchAccount;
  world.manager.switchAccount = async (id) => {
    await gate;
    return original(id);
  };
  const first = world.switcher.switchTo({ accountId: 'acct_b@x', mode: 'now' });
  await new Promise(resolve => setImmediate(resolve));
  await assert.rejects(world.switcher.switchTo({ accountId: 'acct_c@x', mode: 'now' }), { code: 'SWITCH_BUSY' });
  assert.equal(world.switcher.getState().switching, true);
  release();
  await first;
  assert.equal(world.switcher.getState().switching, false);
});

test('a recommendation appears when the current pool runs low or the login broke', (t) => {
  const low = makeWorld(t, { accounts: [account('a@x', { active: true, gemini: 0.1 }), account('b@x', { gemini: 0.9 })] });
  assert.deepEqual(low.switcher.getState().recommendation, { accountId: 'acct_b@x', email: 'b@x', frac: 0.9, estimated: false, reason: '当前账号 Gemini 剩余 10%' });
  assert.equal(low.switcher.getState().pool, 'gemini');

  const fine = makeWorld(t, { accounts: [account('a@x', { active: true, gemini: 0.4 }), account('b@x', { gemini: 0.9 })] });
  assert.equal(fine.switcher.getState().recommendation, null);

  const broken = makeWorld(t, { accounts: [account('a@x', { active: true, gemini: 0.9, quotaError: { code: 'AGY_LOGIN_REQUIRED' } }), account('b@x', { gemini: 0.3 })] });
  assert.equal(broken.switcher.getState().recommendation.reason, '当前账号的登录已失效');

  // The watched pool follows the default model.
  const claude = makeWorld(t, { model: 'Claude Sonnet 4.5', accounts: [account('a@x', { active: true, gemini: 0.05, thirdParty: 0.8 }), account('b@x', { gemini: 0.9, thirdParty: 0.9 })] });
  assert.equal(claude.switcher.getState().pool, 'thirdParty');
  assert.equal(claude.switcher.getState().recommendation, null);
});

test('automatic switching: low quota switches once, then waits out the cooldown', async (t) => {
  const world = makeWorld(t, { accounts: [account('a@x', { active: true, gemini: 0.04 }), account('b@x', { gemini: 0.9 }), account('c@x', { gemini: 0.7 })] });
  const { switcher } = world;
  await switcher.tick();
  assert.equal(world.calls.switch.length, 0, 'off by default');

  switcher.updateSettings({ auto: { enabled: true, threshold: 5 } });
  await switcher.tick();
  assert.deepEqual(world.calls.switch, ['acct_b@x']);
  const state = switcher.getState();
  assert.equal(state.lastAuto.to, 'b@x');
  assert.equal(state.lastAuto.reason, 'Gemini 剩余 4%');
  assert.ok(world.logs.some(l => l.action === 'auto_switch'));

  // b runs low right away: no second switch inside the cooldown.
  world.accounts.find(a => a.email === 'b@x').pools.gemini.frac = 0.01;
  await switcher.tick();
  assert.equal(world.calls.switch.length, 1);
  world.tick(11 * MIN);
  await switcher.tick();
  assert.deepEqual(world.calls.switch, ['acct_b@x', 'acct_c@x']);
});

test('automatic switching follows a session that ran out, and waits for running agy by default', async (t) => {
  const world = makeWorld(t, {
    accounts: [account('a@x', { active: true, gemini: 0.8, thirdParty: 0.3 }), account('b@x', { thirdParty: 0.9 })],
    running: [{ pid: 5, state: 'quota', session: { sessionId: 's5', model: 'Claude Sonnet 4.5' } }]
  });
  world.switcher.updateSettings({ auto: { enabled: true } });
  await world.switcher.tick();
  const state = world.switcher.getState();
  assert.equal(state.pending.email, 'b@x');
  assert.equal(state.pending.reason, '会话报告 Claude/GPT 额度用尽');
  assert.equal(world.calls.stop.length, 0);

  world.switcher.cancelPending();
  world.switcher.updateSettings({ auto: { whenBusy: 'takeover', resume: 'terminal' } });
  // The log names what changed; resume was already terminal, so only one item.
  assert.equal(world.logs.filter(l => l.action === 'switch_settings').at(-1).message, '有 agy 运行时改为停止后续跑');
  const logged = world.logs.length;
  world.switcher.updateSettings({ auto: { whenBusy: 'takeover' } });
  assert.equal(world.logs.length, logged, 'saving the same value again adds no log entry');
  await world.switcher.tick();
  assert.equal(world.calls.stop.length, 1);
  assert.deepEqual(world.calls.resume, [{ tickets: ['t5'], mode: 'terminal' }]);
  assert.equal(world.accounts.find(a => a.isActive).email, 'b@x');
});

test('automatic switching with no usable account says so once and does not keep re-reading broken logins', async (t) => {
  const world = makeWorld(t, {
    accounts: [
      account('a@x', { active: true, gemini: 0.02 }),
      account('broken@x', { gemini: null, quotaUpdatedAtMs: 0, quotaError: { code: 'AGY_LOGIN_REQUIRED' } })
    ]
  });
  world.switcher.updateSettings({ auto: { enabled: true, threshold: 5 } });
  await world.switcher.tick();
  await world.switcher.tick();
  world.tick(MIN);
  await world.switcher.tick();
  assert.deepEqual(world.calls.refreshAccount, ['acct_broken@x']);
  assert.equal(world.logs.filter(l => l.action === 'auto_none').length, 1);
  assert.equal(world.calls.switch.length, 0);
  world.tick(31 * MIN);
  await world.switcher.tick();
  assert.equal(world.calls.refreshAccount.length, 2);
});

test('a preferred account: chosen first when it has enough, switched back to after it recovers, never by stopping agy', async (t) => {
  const world = makeWorld(t, {
    accounts: [account('main@x', { gemini: 0.03, quotaUpdatedAtMs: 0 }), account('backup@x', { active: true, gemini: 0.6 }), account('spare@x', { gemini: 0.9 })]
  });
  const { switcher } = world;
  assert.throws(() => switcher.updateSettings({ auto: { preferred: 'acct_nobody' } }), { code: 'INVALID_SETTING' });
  switcher.updateSettings({ auto: { enabled: true, threshold: 5, preferred: 'acct_main@x', returnAbove: 60, whenBusy: 'takeover' } });
  assert.ok(world.logs.some(l => l.action === 'preferred_account' && /main@x/.test(l.message)));
  assert.deepEqual(switcher.getState().preferred, { accountId: 'acct_main@x', email: 'main@x', missing: false, isActive: false, frac: 0.03 });

  // main is still low after a fresh read: stay on backup.
  await switcher.tick();
  assert.deepEqual(world.calls.refreshAccount, ['acct_main@x']);
  assert.equal(world.calls.switch.length, 0);
  // Read again only after a while.
  world.tick(MIN);
  await switcher.tick();
  assert.equal(world.calls.refreshAccount.length, 1);

  // main recovered while an agy runs: the switch waits for it, even with takeover set.
  world.accounts.find(a => a.email === 'main@x').pools.gemini.frac = 0.95;
  world.running = [{ pid: 7, state: 'working', session: { sessionId: 's7', model: 'Gemini 3 Pro' } }];
  world.tick(11 * MIN);
  await switcher.tick();
  assert.equal(world.calls.stop.length, 0);
  const pending = switcher.getState().pending;
  assert.equal(pending.email, 'main@x');
  assert.equal(pending.reason, '优先账号 Gemini 额度恢复到 95%');
  world.running = [];
  await switcher.tick();
  assert.equal(world.accounts.find(a => a.isActive).email, 'main@x');

  // main runs low later: the most quota left wins, since backup has less than the return line.
  world.accounts.find(a => a.email === 'main@x').pools.gemini.frac = 0.02;
  world.tick(11 * MIN);
  await switcher.tick();
  assert.equal(world.accounts.find(a => a.isActive).email, 'spare@x');
});

test('a low account goes back to the preferred one first when it has enough again', async (t) => {
  const world = makeWorld(t, {
    accounts: [account('spare@x', { active: true, gemini: 0.02 }), account('main@x', { gemini: 0.7, quotaUpdatedAtMs: Date.UTC(2027, 0, 1, 12) }), account('other@x', { gemini: 0.95 })]
  });
  world.switcher.updateSettings({ auto: { enabled: true, threshold: 5, preferred: 'acct_main@x', returnAbove: 60 } });
  await world.switcher.tick();
  assert.equal(world.accounts.find(a => a.isActive).email, 'main@x');
  assert.equal(world.switcher.getState().lastAuto.reason, 'Gemini 剩余 2%');
});

test('scheduled quota refresh reads the current account every interval, and saved ones when asked', async (t) => {
  const world = makeWorld(t, {
    accounts: [
      account('a@example.com', { active: true }),
      account('b@example.com'),
      account('c@example.com', { excluded: true }),
      account('d@example.com', { quotaError: { code: 'AGY_LOGIN_REQUIRED' } })
    ]
  });
  // Automatic switching is off: the current account is still refreshed on schedule.
  await world.switcher.tick();
  assert.equal(world.calls.refreshActive, 1);
  assert.deepEqual(world.calls.refreshAccount, []);
  world.tick(5 * MIN);
  await world.switcher.tick();
  assert.equal(world.calls.refreshActive, 1, 'not again within the 10-minute interval');
  world.tick(5 * MIN);
  await world.switcher.tick();
  assert.equal(world.calls.refreshActive, 2);

  world.switcher.updateSettings({ quota: { includeSaved: true, intervalMinutes: 15 } });
  world.tick(15 * MIN);
  await world.switcher.tick();
  assert.equal(world.calls.refreshActive, 3);
  // Excluded accounts are skipped; a failing login is tried again only after another interval.
  assert.deepEqual(world.calls.refreshAccount.sort(), ['acct_b@example.com', 'acct_d@example.com']);
  world.tick(5 * MIN);
  await world.switcher.tick();
  assert.equal(world.calls.refreshAccount.length, 2);
  world.tick(15 * MIN);
  await world.switcher.tick();
  assert.deepEqual(world.calls.refreshAccount.slice(2).sort(), ['acct_b@example.com', 'acct_d@example.com']);

  world.switcher.updateSettings({ quota: { autoRefresh: false } });
  world.tick(60 * MIN);
  const before = world.calls.refreshActive;
  await world.switcher.tick();
  assert.equal(world.calls.refreshActive, before, 'turned off: no reads');
  assert.ok(world.logs.some(entry => /定时刷新/.test(entry.message)));
});
