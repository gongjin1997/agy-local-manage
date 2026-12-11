'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const {
  CliAccountError,
  normalizeCliCredential,
  parseAgyUsageEnvelope,
  extractQuotaWindows,
  poolAvailability,
  modelPool,
  mapWithConcurrency,
  createCliAccountsManager
} = require('./meter-cli-accounts');

function makeCredential(email, suffix = 'a') {
  return {
    token: {
      access_token: `access-${suffix}`,
      token_type: 'Bearer',
      refresh_token: `refresh-${suffix}`,
      expiry: '2027-01-01T00:00:00.000Z',
      expires_in: 3600
    },
    auth_method: 'consumer',
    id_token_email: email,
    writer_id: `writer-${suffix}`
  };
}

function usageEnvelope(fraction = 0.72, extra = []) {
  return {
    status: 'SUCCESS',
    command: {
      name: 'usage',
      data: {
        groups: [{
          name: 'Gemini Models',
          description: 'Shared model pool',
          buckets: [{
            id: 'gemini-5h',
            name: '5 hour window',
            window: '5h',
            remaining_fraction: fraction,
            reset_time: '2027-01-02T03:04:05Z'
          }]
        }, ...extra]
      }
    }
  };
}

function tempRoot(t, prefix) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const stateDir = path.join(root, 'state');
  const agCliDir = path.join(root, 'cli');
  fs.mkdirSync(agCliDir, { recursive: true });
  return { root, stateDir, agCliDir, tokenPath: path.join(agCliDir, 'antigravity-oauth-token') };
}

const writeToken = (file, email, suffix) => fs.writeFileSync(file, JSON.stringify(makeCredential(email, suffix)), { mode: 0o600 });
const tokenEmail = file => JSON.parse(fs.readFileSync(file, 'utf8')).id_token_email;

test('credential and usage parsing keep account identity while exposing no raw token fields', () => {
  const normalized = normalizeCliCredential(makeCredential('User@Example.com'));
  assert.equal(normalized.email, 'user@example.com');
  assert.equal(normalized.hasRefreshToken, true);
  assert.match(normalized.accountId, /^acct_/);

  const groups = parseAgyUsageEnvelope(JSON.stringify(usageEnvelope(0.675)));
  assert.equal(groups.length, 1);
  assert.equal(groups[0].buckets[0].remainingFraction, 0.675);
  assert.equal(groups[0].buckets[0].resetTime, '2027-01-02T03:04:05.000Z');
  assert.throws(() => parseAgyUsageEnvelope('{bad json'), err => err instanceof CliAccountError && err.code === 'AGY_USAGE_INVALID');
  assert.throws(() => parseAgyUsageEnvelope({ status: 'ERROR', error: 'quota service down' }), { code: 'AGY_USAGE_FAILED', message: 'quota service down' });
});

test('quota windows: a used-up week empties the 5H window, ties count the week, passed resets are estimated', () => {
  const groups = parseAgyUsageEnvelope({
    status: 'SUCCESS',
    command: { name: 'usage', data: { groups: [
      { name: 'Gemini Models', buckets: [
        { id: 'g5', window: '5h', remaining_fraction: 0.9, reset_time: '2027-01-01T05:00:00Z' },
        { id: 'g7', window: '7d', remaining_fraction: 0, reset_time: '2027-01-05T00:00:00Z' }
      ] },
      { name: 'Claude and GPT models', buckets: [
        { id: 't5', window: '5h', remaining_fraction: 0.4, reset_time: '2027-01-01T02:00:00Z' },
        { id: 't7', window: '7d', remaining_fraction: 0.4, reset_time: '2027-01-06T00:00:00Z' }
      ] }
    ] } }
  });
  const windows = extractQuotaWindows(groups);
  assert.equal(windows.gemini5h.frac, 0);
  assert.equal(windows.gemini5h.blockedByWeekly, true);
  assert.equal(windows.gemini7d.frac, 0);

  const before = Date.parse('2027-01-01T01:00:00Z');
  const tie = poolAvailability(windows, 'thirdParty', before);
  assert.deepEqual(tie, { frac: 0.4, resetAtMs: Date.parse('2027-01-06T00:00:00Z'), window: '7d', estimated: false });

  // After the 5H reset the 7D window still limits the pool.
  const later = poolAvailability({ thirdParty5h: { frac: 0.1, resetAtMs: before }, thirdParty7d: { frac: 0.6, resetAtMs: before + 864e5 } }, 'thirdParty', before + 1000);
  assert.deepEqual(later, { frac: 0.6, resetAtMs: before + 864e5, window: '7d', estimated: true });
  const both = poolAvailability({ gemini5h: { frac: 0, resetAtMs: before }, gemini7d: { frac: 0.2, resetAtMs: before } }, 'gemini', before + 1);
  assert.equal(both.frac, 1);
  assert.equal(both.estimated, true);
  assert.equal(poolAvailability({}, 'gemini', before), null);

  assert.equal(modelPool('Claude Sonnet 4.5'), 'thirdParty');
  assert.equal(modelPool('gpt-5'), 'thirdParty');
  assert.equal(modelPool('Gemini 3 Pro'), 'gemini');
});

test('account manager imports, refreshes, guards running agy, switches and removes accounts atomically', async (t) => {
  const { stateDir, agCliDir, tokenPath } = tempRoot(t, 'agy-cli-accounts-');
  writeToken(tokenPath, 'first@example.com', 'first');
  let running = [];
  let usageCalls = 0;
  const manager = createCliAccountsManager({
    stateDir,
    agCliDir,
    now: () => 1800000000000,
    listProcesses: () => running,
    runUsage: async () => {
      usageCalls++;
      await new Promise(resolve => setTimeout(resolve, 20));
      return usageEnvelope(0.61);
    }
  });

  const initial = manager.getOverview();
  assert.equal(initial.activeAccountEmail, 'first@example.com');
  assert.equal(initial.currentAccountSaved, false);
  assert.doesNotMatch(JSON.stringify(initial), /access-first|refresh-first/);

  const importedFirst = await manager.importCurrentAccount();
  assert.equal(importedFirst.currentAccountSaved, true);
  assert.equal(importedFirst.accountCount, 1);
  assert.equal(fs.statSync(manager.storePath).mode & 0o777, 0o600);

  // Two refreshes at the same time share one agy usage call.
  const [refreshed] = await Promise.all([manager.refreshActiveQuota(), manager.refreshActiveQuota()]);
  assert.equal(usageCalls, 1);
  const active = refreshed.accounts.find(account => account.isActive);
  assert.equal(active.windows.gemini5h.frac, 0.61);
  assert.equal(active.pools.gemini.window, '5h');
  assert.equal(active.quotaUpdatedAtMs, 1800000000000);
  assert.doesNotMatch(JSON.stringify(refreshed), /access-first|refresh-first/);

  writeToken(tokenPath, 'second@example.com', 'second');
  const importedSecond = await manager.importCurrentAccount();
  assert.equal(importedSecond.accountCount, 2);
  const first = importedSecond.accounts.find(account => account.email === 'first@example.com');
  const second = importedSecond.accounts.find(account => account.email === 'second@example.com');
  assert.equal(second.isActive, true);

  running = [{ pid: 42, name: 'agy' }];
  await assert.rejects(manager.switchAccount(first.accountId), err => err instanceof CliAccountError && err.code === 'AGY_RUNNING');
  assert.equal(tokenEmail(tokenPath), 'second@example.com');

  running = [];
  const switched = await manager.switchAccount(first.accountId);
  assert.equal(switched.activeAccountEmail, 'first@example.com');
  assert.equal(tokenEmail(tokenPath), 'first@example.com');
  assert.equal(fs.statSync(tokenPath).mode & 0o777, 0o600);

  await assert.rejects(manager.removeAccount(first.accountId), { code: 'ACTIVE_ACCOUNT' });
  const excluded = await manager.setExcluded(second.accountId, true);
  assert.equal(excluded.accounts.find(a => a.email === 'second@example.com').excluded, true);
  assert.equal((await manager.setExcluded(second.accountId, false)).accounts.find(a => a.email === 'second@example.com').excluded, false);
  await assert.rejects(manager.setExcluded(second.accountId, 'yes'), { code: 'INVALID_OPERATION' });

  const removed = await manager.removeAccount(second.accountId);
  assert.equal(removed.accountCount, 1);
  assert.equal(removed.accounts.some(account => account.email === 'second@example.com'), false);
  await assert.rejects(manager.removeAccount(second.accountId), { code: 'ACCOUNT_NOT_FOUND' });

  // Usage is attributed to accounts by the login timeline: every login the console saw, in order, once each.
  const logins = manager.timeline.entries().map(entry => entry.email);
  assert.deepEqual(logins, ['first@example.com', 'second@example.com', 'first@example.com']);
  assert.equal(manager.timeline.accountAt(Date.now() + 1).email, 'first@example.com');
  const saved = JSON.parse(fs.readFileSync(path.join(stateDir, 'cli-account-timeline-v1.json'), 'utf8'));
  assert.equal(saved.entries.length, 3);
  assert.equal(fs.statSync(path.join(stateDir, 'cli-account-timeline-v1.json')).mode & 0o777, 0o600);
});

test('switching keeps the newest copy of the outgoing login and checks for agy started meanwhile', async (t) => {
  const { stateDir, agCliDir, tokenPath } = tempRoot(t, 'agy-cli-switch-');
  writeToken(tokenPath, 'a@example.com', 'a1');
  let calls = 0;
  let lateStart = false;
  const manager = createCliAccountsManager({
    stateDir, agCliDir,
    listProcesses: () => {
      calls++;
      return lateStart && calls > 1 ? [{ pid: 7, name: 'agy' }] : [];
    }
  });
  await manager.importCurrentAccount();
  writeToken(tokenPath, 'b@example.com', 'b1');
  await manager.importCurrentAccount();
  const a = manager.getOverview().accounts.find(row => row.email === 'a@example.com');
  // agy refreshed b's tokens while it ran.
  writeToken(tokenPath, 'b@example.com', 'b2');
  await manager.switchAccount(a.accountId);
  const store = JSON.parse(fs.readFileSync(manager.storePath, 'utf8'));
  assert.equal(store.accounts['b@example.com'].credential.token.refresh_token, 'refresh-b2');

  // An agy that starts between the first check and the write stops the switch.
  const b = manager.getOverview().accounts.find(row => row.email === 'b@example.com');
  calls = 0;
  lateStart = true;
  await assert.rejects(manager.switchAccount(b.accountId), { code: 'AGY_RUNNING' });
  assert.equal(tokenEmail(tokenPath), 'a@example.com');
});

test('the account manager leaves an unreadable account store in place', async (t) => {
  const { stateDir, agCliDir, tokenPath } = tempRoot(t, 'agy-cli-accounts-corrupt-');
  fs.mkdirSync(stateDir, { recursive: true });
  writeToken(tokenPath, 'safe@example.com', 'safe');
  const storePath = path.join(stateDir, 'cli-accounts-v1.json');
  fs.writeFileSync(storePath, '{broken');
  const manager = createCliAccountsManager({ stateDir, agCliDir, listProcesses: () => [] });
  assert.throws(() => manager.getOverview(), err => err instanceof CliAccountError && err.code === 'INVALID_LOCAL_DATA');
  await assert.rejects(manager.importCurrentAccount(), { code: 'INVALID_LOCAL_DATA' });
  assert.equal(fs.readFileSync(storePath, 'utf8'), '{broken');
});

test('login, cancellation and per-account quota use private profiles and keep the current login', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-login-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const token = path.join(root, 'login.json');
  fs.writeFileSync(token, JSON.stringify(makeCredential('active@example.test', 'active')));
  const original = fs.readFileSync(token);
  let job;
  let dir;
  let expectedCommand;
  let statusEmail = 'new@example.test';
  const m = createCliAccountsManager({
    homeDir: root, stateDir: root, tokenPath: token, cliPath: process.execPath, listProcesses: () => [],
    env: { JETSKI_OAUTH_TOKEN: 'inherited-secret' },
    spawnLogin: (_bin, args, opts) => {
      expectedCommand = args;
      dir = opts.env.JETSKI_APP_DATA_DIR;
      assert.ok(fs.existsSync(path.join(dir, 'keyring-marker-disabled')));
      assert.equal(opts.env.JETSKI_OAUTH_TOKEN, undefined);
      job = Object.assign(new EventEmitter(), { pid: 99999, stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill() { this.emit('close', 1); } });
      return job;
    },
    runAgy: async (args, profile) => {
      assert.deepEqual(args, ['login', '--status']);
      assert.ok(profile?.env.JETSKI_APP_DATA_DIR);
      return `Signed in as ${statusEmail} (Google OAuth).`;
    },
    runUsage: async (profile) => {
      assert.equal(profile.env.JETSKI_OAUTH_TOKEN, undefined);
      return usageEnvelope(0.43);
    }
  });
  const start = m.startLogin();
  assert.deepEqual(expectedCommand, ['login', '--no-browser']);
  assert.equal(start.phase, 'starting');
  assert.ok(m.ownChildPids.has(99999), 'the login process does not count as a user session');
  assert.throws(() => m.startLogin(), { code: 'LOGIN_BUSY' });
  const profilePath = dir;
  job.stdout.write('Authorize https://accounts.google.com/o/oauth2/auth?state=test\n');
  assert.equal(m.loginState(start.id).phase, 'awaiting-code');
  assert.throws(() => m.finishLogin(start.id, ' '), { code: 'INVALID_CODE' });
  assert.equal(m.finishLogin(start.id, 'dummy-code').phase, 'verifying');
  fs.writeFileSync(path.join(dir, 'antigravity-oauth-token'), JSON.stringify(makeCredential('new@example.test', 'new')));
  job.emit('close', 0);
  for (let i = 0; i < 50 && m.loginState(start.id).phase === 'verifying'; i++) await new Promise(resolve => setTimeout(resolve, 5));
  const done = m.loginState(start.id);
  assert.equal(done.phase, 'complete');
  assert.equal(done.email, 'new@example.test');
  assert.equal(fs.existsSync(profilePath), false);
  assert.equal(m.ownChildPids.has(99999), false);

  const row = m.getOverview().accounts.find(a => a.email === 'new@example.test');
  const fresh = await m.refreshAccount(row.accountId);
  assert.equal(fresh.accounts.find(a => a.accountId === row.accountId).windows.gemini5h.frac, 0.43);
  assert.deepEqual(fs.readFileSync(token), original);

  statusEmail = 'wrong@example.test';
  await assert.rejects(m.refreshAccount(row.accountId), { code: 'ACCOUNT_MISMATCH' });
  const flagged = m.getOverview().accounts.find(a => a.accountId === row.accountId);
  assert.equal(flagged.quotaError.code, 'ACCOUNT_MISMATCH');
  assert.deepEqual(fs.readFileSync(token), original);

  const cancel = m.startLogin();
  const cancelledDir = dir;
  assert.equal(m.cancelLogin(cancel.id).phase, 'cancelled');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(fs.existsSync(cancelledDir), false);
  assert.throws(() => m.loginState('other-id'), { code: 'LOGIN_EXPIRED' });
});

test('a quota read that finishes after the account was removed does not bring it back', async (t) => {
  const { root, stateDir, agCliDir, tokenPath } = tempRoot(t, 'agy-refresh-removed-');
  let release = null;
  const manager = createCliAccountsManager({
    homeDir: root, stateDir, agCliDir, listProcesses: () => [],
    runAgy: async (args, profile) => (args.join(' ') === 'login --status' && profile
      ? `Logged in as ${tokenEmail(profile.tokenFile)}\n` : ''),
    runUsage: async (profile) => {
      if (profile) await new Promise(resolve => { release = resolve; });
      return usageEnvelope(0.5);
    }
  });
  writeToken(tokenPath, 'other@example.test', 'other');
  await manager.importCurrentAccount();
  writeToken(tokenPath, 'main@example.test', 'main');
  await manager.importCurrentAccount();
  const other = manager.getOverview().accounts.find(a => a.email === 'other@example.test');

  const pending = manager.refreshAccount(other.accountId);
  for (let i = 0; i < 100 && !release; i++) await new Promise(resolve => setTimeout(resolve, 10));
  assert.ok(release, 'the isolated quota read started');
  await manager.removeAccount(other.accountId);
  release();
  await assert.rejects(pending, err => err instanceof CliAccountError && err.code === 'ACCOUNT_NOT_FOUND');
  const after = manager.getOverview();
  assert.equal(after.accounts.some(a => a.email === 'other@example.test'), false);
  assert.equal(after.accountCount, 1);
});

test('refreshAll reads stale accounts two at a time and reports each result', async (t) => {
  const { root, stateDir, agCliDir, tokenPath } = tempRoot(t, 'agy-refresh-all-');
  let clock = 1800000000000;
  let active = 0;
  let peak = 0;
  const manager = createCliAccountsManager({
    homeDir: root, stateDir, agCliDir, listProcesses: () => [], now: () => clock,
    runAgy: async (args, profile) => `Logged in as ${tokenEmail(profile ? profile.tokenFile : tokenPath)}\n`,
    runUsage: async (profile) => {
      active++;
      peak = Math.max(peak, active);
      await new Promise(resolve => setTimeout(resolve, 15));
      active--;
      if (profile && tokenEmail(profile.tokenFile) === 'broken@example.test') return { status: 'ERROR', error: 'denied' };
      return usageEnvelope(0.3);
    }
  });
  for (const email of ['a@example.test', 'b@example.test', 'broken@example.test', 'main@example.test']) {
    writeToken(tokenPath, email, email[0]);
    await manager.importCurrentAccount();
  }
  const out = await manager.refreshAll();
  assert.equal(out.results.length, 4);
  assert.ok(peak <= 2, `at most two reads at once (saw ${peak})`);
  assert.deepEqual(out.results.filter(r => !r.ok).map(r => [r.email, r.code]), [['broken@example.test', 'AGY_USAGE_FAILED']]);

  clock += 60000;
  const again = await manager.refreshAll({ staleMs: 10 * 60000 });
  assert.deepEqual(again.results.map(r => r.email), ['broken@example.test']);
});

test('agy settings: each field is optional, the model must be listed, other keys are kept', async (t) => {
  const { root, agCliDir } = tempRoot(t, 'agy-config-partial-');
  const settingsPath = path.join(agCliDir, 'settings.json');
  fs.writeFileSync(settingsPath, JSON.stringify({ model: 'Model One', agentMode: 'auto', custom: { keep: true } }));
  const manager = createCliAccountsManager({
    homeDir: root, stateDir: path.join(root, 'state'), agCliDir, listProcesses: () => [],
    runAgy: async args => (args[0] === 'models' ? 'model-one\tModel One\nclaude-x\tClaude X\nbroken line\n' : 'agy 9.9.9\n')
  });
  assert.deepEqual(manager.getAgySettings(), { ok: true, settingsPath, model: 'Model One', agentMode: 'auto', contextWindow: null, contextWindowTokens: null });
  await manager.updateAgySettings({ agentMode: 'plan' });
  assert.deepEqual(JSON.parse(fs.readFileSync(settingsPath, 'utf8')), { model: 'Model One', agentMode: 'plan', custom: { keep: true } });
  await manager.updateAgySettings({ model: 'claude-x' });
  assert.deepEqual(JSON.parse(fs.readFileSync(settingsPath, 'utf8')), { model: 'Claude X', agentMode: 'plan', custom: { keep: true } });
  // The context window is written the way agy reads it: K is 1,000 and M is 1,048,576.
  await manager.updateAgySettings({ contextWindow: '512k' });
  assert.equal(JSON.parse(fs.readFileSync(settingsPath, 'utf8')).contextWindow, '512K');
  assert.equal(manager.getAgySettings().contextWindowTokens, 512000);
  await manager.updateAgySettings({ contextWindow: '1M' });
  assert.equal(manager.getAgySettings().contextWindowTokens, 1048576);
  await assert.rejects(manager.updateAgySettings({ contextWindow: '2K' }), { code: 'INVALID_CONTEXT_WINDOW' });
  await assert.rejects(manager.updateAgySettings({ contextWindow: '9M' }), { code: 'INVALID_CONTEXT_WINDOW' });
  await manager.updateAgySettings({ contextWindow: null });
  assert.deepEqual(JSON.parse(fs.readFileSync(settingsPath, 'utf8')), { model: 'Claude X', agentMode: 'plan', custom: { keep: true } });
  await assert.rejects(manager.updateAgySettings({}), { code: 'INVALID_SETTINGS' });
  await assert.rejects(manager.updateAgySettings({ agentMode: 'yolo' }), { code: 'INVALID_AGENT_MODE' });
  await assert.rejects(manager.updateAgySettings({ model: 'missing' }), { code: 'MODEL_NOT_FOUND' });
  const { models } = await manager.getModels();
  assert.deepEqual(models, [{ id: 'model-one', label: 'Model One', pool: 'gemini' }, { id: 'claude-x', label: 'Claude X', pool: 'thirdParty' }]);
  assert.equal((await manager.getRuntime()).version, 'agy 9.9.9');

  fs.writeFileSync(settingsPath, '[1, 2]');
  assert.throws(() => manager.getAgySettings(), { code: 'INVALID_CLI_SETTINGS' });
});

test('the proxy from the settings page reaches every agy the console starts', async (t) => {
  const { stateDir, agCliDir } = tempRoot(t, 'agy-cli-network-');
  const proxy = { HTTPS_PROXY: 'http://127.0.0.1:7890', HTTP_PROXY: 'http://127.0.0.1:7890', NO_PROXY: 'localhost,127.0.0.1,::1' };
  const manager = createCliAccountsManager({
    stateDir, agCliDir, listProcesses: () => [],
    env: { PATH: '/usr/bin', HTTPS_PROXY: 'http://old.example:1' },
    applyNetwork: env => ({ ...env, ...proxy }),
    networkEnv: () => proxy
  });
  assert.equal(manager.agyEnv().HTTPS_PROXY, 'http://127.0.0.1:7890');
  assert.equal(manager.agyEnv().PATH, '/usr/bin');
  assert.deepEqual(manager.networkEnv(), proxy);

  // Without the hooks agy keeps the environment the console was started with.
  const plain = createCliAccountsManager({ stateDir, agCliDir, listProcesses: () => [], env: { PATH: '/usr/bin', HTTPS_PROXY: 'http://old.example:1' } });
  assert.equal(plain.agyEnv().HTTPS_PROXY, 'http://old.example:1');
  assert.deepEqual(plain.networkEnv(), {});
});

test('mapWithConcurrency keeps order and never runs more than the limit', async () => {
  let running = 0;
  let peak = 0;
  const out = await mapWithConcurrency([5, 1, 4, 2, 3], 2, async (n) => {
    running++;
    peak = Math.max(peak, running);
    await new Promise(resolve => setTimeout(resolve, n * 3));
    running--;
    return n * 10;
  });
  assert.deepEqual(out, [50, 10, 40, 20, 30]);
  assert.equal(peak, 2);
});
