'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { createManagementService } = require('./meter-cli-management');
const {
  CliAccountError,
  normalizeCliCredential,
  parseAgyUsageEnvelope,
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

function usageEnvelope(fraction = 0.72) {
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
        }]
      }
    }
  };
}

test('agy CLI credential and usage parsing keep account identity while exposing no raw token fields', () => {
  const normalized = normalizeCliCredential(makeCredential('User@Example.com'));
  assert.equal(normalized.email, 'user@example.com');
  assert.equal(normalized.hasRefreshToken, true);
  assert.match(normalized.accountId, /^acct_/);

  const groups = parseAgyUsageEnvelope(JSON.stringify(usageEnvelope(0.675)));
  assert.equal(groups.length, 1);
  assert.equal(groups[0].buckets[0].remainingFraction, 0.675);
  assert.equal(groups[0].buckets[0].resetTime, '2027-01-02T03:04:05.000Z');
  assert.throws(
    () => parseAgyUsageEnvelope('{bad json'),
    err => err instanceof CliAccountError && err.code === 'AGY_USAGE_INVALID'
  );
});

test('agy CLI account manager imports, refreshes, guards running sessions, switches and removes accounts atomically', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-cli-accounts-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const stateDir = path.join(root, 'state');
  const agCliDir = path.join(root, 'cli');
  fs.mkdirSync(agCliDir, { recursive: true });
  const tokenPath = path.join(agCliDir, 'antigravity-oauth-token');
  const first = makeCredential('first@example.com', 'first');
  const second = makeCredential('second@example.com', 'second');
  fs.writeFileSync(tokenPath, JSON.stringify(first), { mode: 0o600 });

  let running = [];
  const manager = createCliAccountsManager({
    stateDir,
    agCliDir,
    now: () => 1800000000000,
    listProcesses: () => running,
    runUsage: async () => usageEnvelope(0.61),
    queryUsage: async ({ period }) => ({
      ok: true,
      period,
      totals: { totalTokens: 1234, inputTokens: 1000, cacheTokens: 200, outputTokens: 34 }
    })
  });

  const initial = manager.getOverview();
  assert.equal(initial.activeAccountEmail, 'first@example.com');
  assert.equal(initial.currentAccountSaved, false);
  assert.doesNotMatch(JSON.stringify(initial), /access-first|refresh-first/);

  const importedFirst = await manager.importCurrentAccount();
  assert.equal(importedFirst.currentAccountSaved, true);
  assert.equal(importedFirst.accountCount, 1);
  assert.equal(fs.statSync(manager.storePath).mode & 0o777, 0o600);

  const refreshed = await manager.refreshActiveQuota();
  const activeAfterRefresh = refreshed.accounts.find(account => account.isActive);
  assert.equal(activeAfterRefresh.quota.groups[0].buckets[0].remainingFraction, 0.61);
  assert.doesNotMatch(JSON.stringify(refreshed), /access-first|refresh-first/);

  fs.writeFileSync(tokenPath, JSON.stringify(second), { mode: 0o600 });
  const importedSecond = await manager.importCurrentAccount();
  assert.equal(importedSecond.accountCount, 2);
  const firstAccount = importedSecond.accounts.find(account => account.email === 'first@example.com');
  const secondAccount = importedSecond.accounts.find(account => account.email === 'second@example.com');
  assert.equal(secondAccount.isActive, true);

  running = [{ pid: 42, name: 'agy' }];
  await assert.rejects(
    manager.switchAccount(firstAccount.accountId),
    err => err instanceof CliAccountError && err.code === 'AGY_RUNNING'
  );
  assert.equal(JSON.parse(fs.readFileSync(tokenPath, 'utf8')).id_token_email, 'second@example.com');

  running = [];
  const switched = await manager.switchAccount(firstAccount.accountId);
  assert.equal(switched.activeAccountEmail, 'first@example.com');
  assert.equal(JSON.parse(fs.readFileSync(tokenPath, 'utf8')).id_token_email, 'first@example.com');
  assert.equal(fs.statSync(tokenPath).mode & 0o777, 0o600);

  const removed = await manager.removeAccount(secondAccount.accountId);
  assert.equal(removed.accountCount, 1);
  assert.equal(removed.accounts.some(account => account.email === 'second@example.com'), false);

  const usage = await manager.getUsage('month');
  assert.equal(usage.period, 'month');
  assert.equal(usage.totals.totalTokens, 1234);
});

test('agy CLI account manager preserves an unreadable account store instead of overwriting it', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-cli-accounts-corrupt-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const agCliDir = path.join(root, 'cli');
  const stateDir = path.join(root, 'state');
  fs.mkdirSync(agCliDir, { recursive: true });
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(agCliDir, 'antigravity-oauth-token'), JSON.stringify(makeCredential('safe@example.com')));
  const storePath = path.join(stateDir, 'cli-accounts-v1.json');
  fs.writeFileSync(storePath, '{broken');
  const manager = createCliAccountsManager({ stateDir, agCliDir, listProcesses: () => [] });
  assert.throws(
    () => manager.getOverview(),
    err => err instanceof CliAccountError && err.code === 'INVALID_LOCAL_DATA'
  );
  assert.equal(fs.readFileSync(storePath, 'utf8'), '{broken');
});

test('agy CLI management APIs expose real sessions, models, safe settings and runtime metadata', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-cli-console-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const stateDir = path.join(root, 'state');
  const agCliDir = path.join(root, 'cli');
  fs.mkdirSync(agCliDir, { recursive: true });
  const settingsPath = path.join(agCliDir, 'settings.json');
  fs.writeFileSync(settingsPath, JSON.stringify({
    model: 'Model One',
    agentMode: 'plan',
    permissions: { allow: ['command(secret-looking-rule)'] },
    statusLine: { command: 'node statusline.js' }
  }));
  const manager = createCliAccountsManager({
    stateDir,
    agCliDir,
    cliSettingsPath: settingsPath,
    now: () => 1800000000000,
    listProcesses: () => [{ pid: 77, name: 'agy' }],
    scanSessions: () => ({
      ok: true,
      sessionCount: 1,
      activeSessionCount: 1,
      staleSessionCount: 0,
      sessions: [{ sessionId: 'session-1', shortId: 'session-', status: 'active' }]
    }),
    getAdapterStatus: () => ({
      ok: true,
      isAdapted: true,
      backupExists: true,
      statusLineConfigured: true,
      proxyScript: '/tmp/agy',
      chainInfo: { chain: ['/tmp/agy', '/tmp/agy.real'] }
    }),
    runAgy: async args => args[0] === '--version'
      ? '1.5.27\n'
      : 'model-one\tModel One\nmodel-two\tModel Two\n'
  });

  const sessions = manager.getSessions();
  assert.equal(sessions.sessionCount, 1);
  const models = await manager.getModels();
  assert.deepEqual(models.models.map(model => model.id), ['model-one', 'model-two']);
  assert.equal(models.current.model, 'Model One');
  assert.doesNotMatch(JSON.stringify(models.current), /secret-looking-rule/);

  const saved = await manager.updateConfig({ model: 'model-two', agentMode: 'accept-edits' });
  assert.equal(saved.model, 'Model Two');
  assert.equal(saved.agentMode, 'accept-edits');
  const rawSettings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
  assert.equal(rawSettings.model, 'Model Two');
  assert.deepEqual(rawSettings.permissions, { allow: ['command(secret-looking-rule)'] });
  assert.equal(fs.statSync(settingsPath).mode & 0o777, 0o600);
  await assert.rejects(
    manager.updateConfig({ model: 'not-available', agentMode: 'auto' }),
    err => err instanceof CliAccountError && err.code === 'MODEL_NOT_FOUND'
  );

  const runtime = await manager.getRuntime();
  assert.equal(runtime.version, '1.5.27');
  assert.equal(runtime.processes[0].pid, 77);
  assert.equal(runtime.adapter.isAdapted, true);
  const system = await manager.getSystemInfo();
  assert.equal(system.runtime.version, '1.5.27');
  assert.equal(system.paths.cliSettingsPath, settingsPath);
  assert.equal(Object.hasOwn(system, 'permissions'), false);
});

test('official login, cancellation and per-account quota use private profiles and preserve the current login', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-parity-login-'));
  t.after(() => fs.rmSync(root, { recursive:true, force:true }));
  const token = path.join(root, 'login.json');
  fs.writeFileSync(token, JSON.stringify(makeCredential('active@example.test','active')));
  const original = fs.readFileSync(token);
  let job, dir, expectedCommand, statusEmail = 'new@example.test';
  const m = createCliAccountsManager({
    homeDir:root, stateDir:root, tokenPath:token, cliPath:process.execPath, listProcesses:()=>[],
    env:{JETSKI_OAUTH_TOKEN:'inherited-secret'}, spawnLogin:(_bin,args,opts) => {
      expectedCommand = args;
      dir = opts.env.JETSKI_APP_DATA_DIR;
      assert.ok(fs.existsSync(path.join(dir,'keyring-marker-disabled')));
      assert.equal(opts.env.JETSKI_OAUTH_TOKEN,undefined);
      job = Object.assign(new EventEmitter(), {stdout:new PassThrough(), stderr:new PassThrough(), stdin:new PassThrough(), kill() { this.emit('close',1); }});
      return job;
    },
    runAgy:async (args,profile) => {
      assert.deepEqual(args,['login','--status']);
      assert.ok(profile?.env.JETSKI_APP_DATA_DIR);
      return 'Signed in as ' + statusEmail + ' (Google OAuth).';
    },
    runUsage:async profile => { assert.equal(profile.env.JETSKI_OAUTH_TOKEN,undefined); return usageEnvelope(.43); }
  });
  const start=await m.startLogin();
  assert.deepEqual(expectedCommand,['login','--no-browser']);
  const profilePath=dir;
  job.stdout.write('Authorize https://accounts.google.com/o/oauth2/auth?state=test\n');
  assert.equal(m.loginState(start.id).phase,'awaiting-code');
  assert.equal(m.finishLogin(start.id,'dummy-code').phase,'verifying');
  fs.writeFileSync(path.join(dir,'antigravity-oauth-token'),JSON.stringify(makeCredential('new@example.test','new')));
  job.emit('close',0);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(m.loginState(start.id).phase,'complete');
  assert.equal(fs.existsSync(profilePath),false);
  const row=m.getOverview().accounts.find(a=>a.email==='new@example.test');
  const fresh=await m.refreshAccount(row.accountId);
  assert.equal(fresh.accounts.find(a=>a.accountId===row.accountId).quota.groups[0].buckets[0].remainingFraction,.43);
  assert.deepEqual(fs.readFileSync(token),original);
  statusEmail='wrong@example.test';
  await assert.rejects(m.refreshAccount(row.accountId), {code:'ACCOUNT_MISMATCH'});
  assert.deepEqual(fs.readFileSync(token),original);
  const cancel=await m.startLogin();const cancelledDir=dir;
  assert.equal(m.cancelLogin(cancel.id).phase,'cancelled');
  assert.equal(fs.existsSync(cancelledDir),false);
});

test('desktop account library import and export, and terminal administration uses named CLI arguments', async (t) => {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'agy-parity-settings-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const stateDir=path.join(root,'state'),agDir=path.join(root,'desktop'), agCliDir=path.join(root,'cli');
  fs.mkdirSync(agCliDir);fs.mkdirSync(agDir);
  fs.writeFileSync(path.join(agCliDir,'antigravity-oauth-token'),JSON.stringify(makeCredential('cli@example.test','cli')));
  const argsSeen=[];
  const opts={homeDir:root,stateDir,agDir,agCliDir,listProcesses:()=>[],runAgy:async args=>{
    argsSeen.push(args);
    if(args[0]==='--help') return 'Available subcommands:\n  mcp             Manage MCP servers\n  plugin          Manage plugins\n';
    if(args[0]==='mcp' && args[1]==='list') return 'NAME     TYPE   STATUS   COMMAND/URL\ntester   http   enabled  https://private.invalid/bearer\n';
    if(args[0]==='plugin' && args[1]==='list') return 'No plugins installed.\n';
    return '';
  }};
  const manager=createCliAccountsManager(opts);
  const service=createManagementService(manager,opts);
  const imported=await manager.importCurrentAccount();
  await service.exportToDesktop(imported.activeAccountId);
  const native=require('./meter-accounts').createAccountsManager({stateDir,homeDir:root,agDir,disableOsKeyring:true});
  native.addAccountWithCredential({email:'native@example.test',name:'Native',refreshToken:'fixture-secret'});
  assert.equal(native.getOverviewState().accounts.length,2);

  const listed=await service.listDesktopAccounts();
  assert.deepEqual(listed.accounts.map(a=>[a.email,a.inCli]),[['native@example.test',false],['cli@example.test',true]]);
  assert.doesNotMatch(JSON.stringify(listed),/fixture-secret|refresh-cli/);
  await service.importDesktopAccounts(['native@example.test']);
  assert.equal(manager.getOverview().activeAccountEmail,'cli@example.test');
  assert.equal(manager.getOverview().accountCount,2);
  assert.ok((await service.listDesktopAccounts()).accounts.every(a=>a.inCli));

  assert.deepEqual((await service.catalog()).commands.map(c=>c.name),['mcp','plugin']);
  assert.equal((await service.help('mcp','remove')).command,'agy mcp remove');
  assert.deepEqual(argsSeen.at(-1),['mcp','remove','--help']);
  const inventory=await service.inventory('mcp');
  assert.deepEqual(inventory.items,[{name:'tester',enabled:true,type:'http'}]);
  assert.doesNotMatch(JSON.stringify(inventory),/private.invalid/);
  // Output that is not the JSON list becomes a readable error instead of an internal one.
  await assert.rejects(service.inventory('plugin'),{code:'UNKNOWN_FORMAT'});
  await service.terminalAction({kind:'mcp',action:'disable',name:'tester'});
  assert.ok(argsSeen.some(a=>a.join(' ')==='mcp disable tester'));
  await assert.rejects(service.terminalAction({kind:'mcp',action:'remove',name:'--all'}),{code:'INVALID_OPERATION'});
  await assert.rejects(service.terminalAction({kind:'conversations',action:'clean',name:''}),{code:'INVALID_OPERATION'});
});

test('session detail, transcript export, previousQuota tracking, and structured conversation inventory work safely', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-parity-sessions-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const stateDir = path.join(root, 'state');
  const agCliDir = path.join(root, 'cli');
  const agDir = path.join(root, 'desktop');
  const sid = '11111111-2222-3333-4444-555555555555';
  const logDir = path.join(agCliDir, 'brain', sid, '.system_generated', 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  fs.mkdirSync(agDir, { recursive: true });
  fs.writeFileSync(path.join(agCliDir, 'antigravity-oauth-token'), JSON.stringify(makeCredential('quota@example.test', 'q')));
  fs.writeFileSync(path.join(logDir, 'transcript.jsonl'), [
    JSON.stringify({ type: 'USER_INPUT', step_index: 0, created_at: '2026-12-10T10:00:00Z', content: '<USER_REQUEST>Hello export test</USER_REQUEST>' }),
    JSON.stringify({ type: 'PLANNER_RESPONSE', step_index: 1, created_at: '2026-12-10T10:00:02Z', content: 'Hi from assistant' })
  ].join('\n') + '\n');

  let fraction = 0.85;
  const argsSeen = [];
  const opts = {
    homeDir: root, stateDir, agCliDir, agDir, listProcesses: () => [],
    runUsage: async () => usageEnvelope(fraction),
    runAgy: async args => {
      argsSeen.push(args);
      if (args[0] === '--help') return 'Available subcommands:\n  plugin          Manage plugins\n  conversations   Manage saved conversations\n';
      if (args[0] === 'conversations' && args[1] === 'list') {
        return `Saved conversations: 1 (total 12.0 KB)\n\nID                                    SIZE      MODIFIED          STATUS  TITLE\n${sid}  12.0 KB   2026-12-10 10:00  idle    Sample chat\n`;
      }
      return 'Usage output';
    },
    getSessionDetail: ({ sessionId, source }) => ({
      ok: true,
      sessionId,
      shortId: sessionId.slice(0, 8),
      source,
      cwd: '/tmp/work',
      model: 'gemini-4-neon',
      modelLabel: 'Gemini 4 Neon',
      status: 'idle',
      hasTranscript: true,
      contextUsedTokens: 12000,
      contextLimitTokens: 128000,
      contextPercent: 9,
      sessionTotalTokens: 24000,
      turnCount: 1,
      stepCount: 2,
      timeline: {
        turns: [{ turnIndex: 1, created_at: '2026-12-10T10:00:00Z', preview: 'Hello export test', callCount: 1, totalTokens: 24000, peakContextTokens: 12000 }]
      }
    })
  };
  const manager = createCliAccountsManager(opts);
  const service = createManagementService(manager, opts);

  await manager.importCurrentAccount();
  await manager.refreshActiveQuota();
  fraction = 0.62;
  const second = await manager.refreshActiveQuota();
  const acct = second.accounts.find(a => a.email === 'quota@example.test');
  assert.equal(acct.quota.groups[0].buckets[0].remainingFraction, 0.62);
  assert.equal(acct.previousQuota.groups[0].buckets[0].remainingFraction, 0.85);

  const detail = manager.getSessionDetail(sid, 'cli');
  assert.equal(detail.ok, true);
  assert.equal(detail.turns.length, 1);
  assert.equal(detail.turns[0].preview, 'Hello export test');
  assert.throws(() => manager.getSessionDetail('../etc/passwd'), { code: 'INVALID_SESSION_ID' });

  const md = await manager.exportSession({ sessionId: sid, format: 'md' });
  assert.equal(md.ok, true);
  assert.equal(md.format, 'md');
  assert.match(md.content, /Hello export test/);
  assert.match(md.content, /Hi from assistant/);
  const html = await manager.exportSession({ sessionId: sid, format: 'html' });
  assert.equal(html.ok, true);
  assert.equal(html.format, 'html');
  assert.match(html.content, /<!DOCTYPE html>/i);
  await assert.rejects(manager.exportSession({ sessionId: '../bad', format: 'md' }), { code: 'INVALID_SESSION_ID' });
  await assert.rejects(manager.exportSession({ sessionId: sid, format: 'pdf' }), { code: 'INVALID_FORMAT' });

  await service.help('plugin', 'validate');
  assert.deepEqual(argsSeen.at(-1), ['plugin', 'validate', '--help']);
  await service.help('plugin', 'import');
  assert.deepEqual(argsSeen.at(-1), ['help', 'plugin']);
  const convs = await service.inventory('conversations');
  assert.equal(convs.conversations.length, 1);
  assert.equal(convs.conversations[0].id, sid);
  assert.equal(convs.conversations[0].title, 'Sample chat');
});

test('overview lists the unsaved active login, and refreshActiveQuota saves its credential with quota windows', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-parity-merge-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const stateDir = path.join(root, 'state');
  const agCliDir = path.join(root, 'cli');
  const agDir = path.join(root, 'desktop');
  for (const d of [stateDir, agCliDir, agDir]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(agCliDir, 'antigravity-oauth-token'), JSON.stringify(makeCredential('active.cli@example.test', 'act')));

  const manager = createCliAccountsManager({
    homeDir: root, stateDir, agCliDir, agDir, listProcesses: () => [],
    runUsage: async () => usageEnvelope(0.77)
  });

  const before = manager.getOverview();
  assert.equal(before.activeAccountEmail, 'active.cli@example.test');
  assert.equal(before.currentAccountSaved, false);

  // Refreshing the active quota also saves its credential, so it is not lost on the next switch.
  const refreshed = await manager.refreshActiveQuota();
  const activeRow = refreshed.accounts.find(a => a.email === 'active.cli@example.test');
  assert.equal(activeRow.hasCredential, true);
  assert.equal(refreshed.currentAccountSaved, true);
  assert.equal(refreshed.accounts.length, 1);
  assert.equal(activeRow.quotaWindows.gemini5h.frac, 0.77);
  assert.equal(activeRow.quotaWindows.gemini5h.resetAtMs, Date.parse('2027-01-02T03:04:05Z'));
  assert.doesNotMatch(JSON.stringify(refreshed), /access-act|refresh-act/);
});

test('a quota read that finishes after the account was removed does not bring it back', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-refresh-removed-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const stateDir = path.join(root, 'state');
  const agCliDir = path.join(root, 'cli');
  fs.mkdirSync(agCliDir, { recursive: true });
  const tokenPath = path.join(agCliDir, 'antigravity-oauth-token');
  let release = null;
  const manager = createCliAccountsManager({
    homeDir: root, stateDir, agCliDir, listProcesses: () => [],
    runAgy: async (args, profile) => (args.join(' ') === 'login --status' && profile
      ? `Logged in as ${JSON.parse(fs.readFileSync(profile.tokenFile, 'utf8')).id_token_email}\n` : ''),
    runUsage: async (profile) => {
      if (profile) await new Promise(resolve => { release = resolve; });
      return usageEnvelope(0.5);
    }
  });
  fs.writeFileSync(tokenPath, JSON.stringify(makeCredential('other@example.test', 'other')), { mode: 0o600 });
  await manager.importCurrentAccount();
  fs.writeFileSync(tokenPath, JSON.stringify(makeCredential('main@example.test', 'main')), { mode: 0o600 });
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

test('updateConfig changes only the fields it is given', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-config-partial-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const agCliDir = path.join(root, 'cli');
  fs.mkdirSync(agCliDir, { recursive: true });
  const settingsPath = path.join(agCliDir, 'settings.json');
  fs.writeFileSync(settingsPath, JSON.stringify({ model: 'Model One', agentMode: 'auto', custom: { keep: true } }));
  const manager = createCliAccountsManager({
    homeDir: root, stateDir: path.join(root, 'state'), agCliDir, listProcesses: () => [],
    runAgy: async args => (args[0] === 'models' ? 'model-one\tModel One\nmodel-two\tModel Two\n' : '')
  });
  await manager.updateConfig({ agentMode: 'plan' });
  assert.deepEqual(JSON.parse(fs.readFileSync(settingsPath, 'utf8')), { model: 'Model One', agentMode: 'plan', custom: { keep: true } });
  await manager.updateConfig({ model: 'model-two' });
  assert.deepEqual(JSON.parse(fs.readFileSync(settingsPath, 'utf8')), { model: 'Model Two', agentMode: 'plan', custom: { keep: true } });
  await assert.rejects(manager.updateConfig({}), { code: 'INVALID_MODEL' });
  await assert.rejects(manager.updateConfig({ agentMode: 'yolo' }), { code: 'INVALID_AGENT_MODE' });
});

test('weekly-exhausted quota suppresses 5H bucket, metadata enriches sessions & conversations, and usage exposes referenceCostUSD & daily series', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-refactor-domain-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const stateDir = path.join(root, 'state');
  const agCliDir = path.join(root, 'cli');
  const agDir = path.join(root, 'desktop');
  const sidMain = '11111111-aaaa-4bbb-8ccc-000000000001';
  const sidSub = '22222222-aaaa-4bbb-8ccc-000000000002';
  for (const d of [
    stateDir, agDir,
    path.join(agCliDir, 'cache'),
    path.join(agCliDir, 'brain', sidMain, '.system_generated', 'logs'),
    path.join(agCliDir, 'brain', sidSub, '.system_generated', 'logs')
  ]) fs.mkdirSync(d, { recursive: true });

  // 1. Weekly-exhausted 5H suppression
  const groups = parseAgyUsageEnvelope({
    status: 'SUCCESS',
    command: {
      name: 'usage',
      data: {
        groups: [{
          name: 'Gemini Models',
          description: 'models within this group: Gemini 4 Neon',
          buckets: [
            { id: 'gemini-weekly', name: 'Weekly', window: '7d', remaining_fraction: 0, reset_time: '2027-01-05T00:00:00Z' },
            { id: 'gemini-5h', name: '5H', window: '5h', remaining_fraction: 1, description: 'You have hit your weekly limit, the 5-hour limit does not currently apply.' }
          ]
        }]
      }
    }
  });
  const b5h = groups[0].buckets.find(b => b.id === 'gemini-5h');
  assert.equal(groups[0].weeklyExhausted, true);
  assert.equal(b5h.blockedByWeekly, true);
  assert.equal(b5h.effectiveFraction, 0);

  // 2. Session & conversation metadata enrichment (title, workspace cwd, newest-first sort)
  fs.writeFileSync(path.join(agCliDir, 'cache', 'conversation_metadata.json'), JSON.stringify({
    conversations: {
      [sidMain]: {
        summary: {
          Title: 'Refactor Backend Architecture',
          WorkspaceURIs: ['file:///tmp/demo-repo'],
          NumSteps: 42
        },
        last_modified_time: '2026-12-10T10:00:00Z'
      },
      [sidSub]: {
        summary: {
          Title: '',
          Preview: 'Subtask preview',
          WorkspaceURIs: ['file:///tmp/demo-repo'],
          NumSteps: 9
        },
        last_modified_time: '2026-12-09T10:00:00Z'
      }
    }
  }));
  fs.writeFileSync(path.join(agCliDir, 'brain', sidMain, '.system_generated', 'logs', 'transcript.jsonl'),
    JSON.stringify({ type: 'PLANNER_RESPONSE', step_index: 1, created_at: '2026-12-10T10:00:00Z', model: 'gemini-4-neon', input_tokens: 1000, cache_read_tokens: 4000, output_tokens: 200 }) + '\n');
  fs.writeFileSync(path.join(agCliDir, 'brain', sidSub, '.system_generated', 'logs', 'transcript.jsonl'),
    JSON.stringify({ type: 'PLANNER_RESPONSE', step_index: 1, created_at: '2026-12-09T10:00:00Z', model: 'gemini-4-neon', input_tokens: 500, cache_read_tokens: 1000, output_tokens: 100 }) + '\n');

  const { scanCliSessions, queryCliUsage } = require('./meter-cli-monitor');
  const scan = scanCliSessions({ agCliDir, agDir, stateDir, homeDir: root });
  const mainRow = scan.sessions.find(s => s.sessionId === sidMain);
  assert.equal(mainRow.title, 'Refactor Backend Architecture');
  assert.equal(mainRow.cwd, '/tmp/demo-repo');
  assert.equal(mainRow.stepCount, 42);
  assert.equal(mainRow.sessionTotalSource, 'tail_only');

  const manager = createCliAccountsManager({
    homeDir: root, stateDir, agCliDir, agDir, listProcesses: () => [],
    runAgy: async args => {
      if (args[0] === 'conversations' && args[1] === 'list') {
        return `Saved conversations: 2\n\nID SIZE MODIFIED STATUS TITLE\n${sidSub} 10.0 KB 2026-12-09 10:00 idle (untitled)\n${sidMain} 20.0 KB 2026-12-10 10:00 idle (untitled)\n`;
      }
      return '';
    }
  });
  const service = createManagementService(manager, { homeDir: root, stateDir, agCliDir, agDir });
  const convInv = await service.inventory('conversations');
  assert.equal(convInv.conversations[0].id, sidMain); // newest first
  assert.equal(convInv.conversations[0].title, 'Refactor Backend Architecture');
  assert.equal(convInv.conversations[0].cwd, '/tmp/demo-repo');

  // 3. Usage referenceCostUSD (pricedRequestsCount + daily fallback) and daily series
  const mockHistory = {
    summary: { grandTotalTokens: 10000, totalInputTokens: 2000, totalCacheTokens: 7000, totalOutputTokens: 1000, totalSteps: 10, activeDaysCount: 2, todayTokens: 4000, monthTokens: 10000 },
    costEstimate: { pricedCostUSD: 12.3456, pricedRequestsCount: 10, coveragePercent: 99.1 },
    costEstimateCurrentMonth: { pricedCostUSD: 12.3456, pricedRequestsCount: 10, coveragePercent: 99.1 },
    costEstimateBySource: { cli: { pricedCostUSD: 12.3456, pricedRequestsCount: 10, coveragePercent: 99.1 } },
    dailyMap: {
      '2026-12-09': { total: 6000, input: 1200, cache: 4200, output: 600, steps: 6, costUSD: 7.1 },
      '2026-12-10': { total: 4000, input: 800, cache: 2800, output: 400, steps: 4, costUSD: 5.2456 }
    },
    dailyMapBySource: {
      cli: {
        '2026-12-09': { total: 6000, input: 1200, cache: 4200, output: 600, steps: 6, costUSD: 7.1 },
        '2026-12-10': { total: 4000, input: 800, cache: 2800, output: 400, steps: 4, costUSD: 5.2456 }
      },
      desktop: {},
      legacyUnallocated: {}
    },
    dailyModelMapBySource: { all: {}, cli: {} },
    usageByAccount: {},
    unattributedUsage: { totalTokens: 10000 }
  };
  const now = new Date('2026-12-10T12:00:00');
  const uAll = await queryCliUsage({ period: 'all', _history: mockHistory, agDir, stateDir, now });
  assert.equal(uAll.referenceCostUSD, 12.3456);
  assert.equal(uAll.costCoveragePercent, 99.1);
  assert.equal(uAll.daily.length, 2);
  assert.equal(uAll.daily[0].date, '2026-12-09');
  const uTodayCli = await queryCliUsage({ period: 'today', source: 'cli', _history: mockHistory, agDir, stateDir, now });
  assert.equal(uTodayCli.referenceCostUSD, 5.2456);
  assert.equal(uTodayCli.daily.length, 1);
});

test('account vault policies, isolated verify, JSON import, batch ops, quota fleet timeline, dual-mode config diff/rollback, and audit logs', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-control-plane-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const stateDir = path.join(root, 'state');
  const agCliDir = path.join(root, 'cli');
  const agDir = path.join(root, 'desktop');
  for (const d of [stateDir, agCliDir, agDir]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(agCliDir, 'antigravity-oauth-token'), JSON.stringify(makeCredential('primary@example.test', 'p')));
  fs.writeFileSync(path.join(agCliDir, 'settings.json'), JSON.stringify({ model: 'Gemini 4 Neon', agentMode: 'accept-edits', trustedWorkspaces: ['/tmp/a'] }, null, 2));

  const manager = createCliAccountsManager({
    homeDir: root, stateDir, agCliDir, agDir, listProcesses: () => [],
    runUsage: async () => usageEnvelope(0.82),
    runAgy: async (args, profile) => {
      if (args[0] === '--version') return '1.5.28\n';
      if (args[0] === 'login' && args[1] === '--status') {
        const tok = JSON.parse(fs.readFileSync(profile.tokenFile, 'utf8'));
        return `Signed in as ${tok.id_token_email} (Google OAuth).`;
      }
      return '';
    }
  });
  const service = createManagementService(manager, { homeDir: root, stateDir, agCliDir, agDir });

  // 1. Import current + JSON import of 2 extra accounts
  await manager.importCurrentAccount();
  await manager.refreshActiveQuota();
  const imported = await manager.importCredentialJson({
    credentials: [
      { credential: makeCredential('backup1@example.test', 'b1'), note: 'Spare 1', tags: ['备用'] },
      { credential: makeCredential('backup2@example.test', 'b2'), note: 'Spare 2' }
    ]
  });
  assert.equal(imported.imported, 2);
  assert.equal(imported.accountCount, 3);

  const b1 = imported.accounts.find(a => a.email === 'backup1@example.test');
  const b2 = imported.accounts.find(a => a.email === 'backup2@example.test');

  // 2. Policy update (priority, weight, tags, cooldown, disabled)
  const pol = await manager.updateAccountPolicy(b1.accountId, { priority: 90, weight: 25, tags: ['主力', '高配额'], note: 'Updated', cooldownMinutes: 60 });
  const b1After = pol.accounts.find(a => a.accountId === b1.accountId);
  assert.equal(b1After.priority, 90);
  assert.equal(b1After.weight, 25);
  assert.deepEqual(b1After.tags, ['主力', '高配额']);
  assert.equal(b1After.inCooldown, true);
  assert.equal(b1After.healthState, 'cooldown');
  assert.equal(b1After.effectiveScore, 0);

  // 3. Isolated verify without mutating active login
  const ver = await manager.verifyAccount(b1.accountId);
  assert.equal(ver.verified, true);
  assert.equal(ver.overview.activeAccountEmail, 'primary@example.test');

  // 4. Batch ops (disable, clear_cooldown, enable)
  const batchDis = await manager.batchAccountsAction({ action: 'disable', accountIds: [b2.accountId] });
  assert.equal(batchDis.succeeded, 1);
  assert.equal(batchDis.overview.accounts.find(a => a.accountId === b2.accountId).disabled, true);
  const batchClr = await manager.batchAccountsAction({ action: 'clear_cooldown', accountIds: [b1.accountId] });
  assert.equal(batchClr.overview.accounts.find(a => a.accountId === b1.accountId).inCooldown, false);

  // 5. Quota Fleet & Timeline
  const fleet = manager.getQuotaFleet();
  assert.equal(fleet.ok, true);
  assert.equal(fleet.summary.total, 3);
  assert.equal(fleet.summary.disabled, 1);
  assert.equal(fleet.lanes.length, 3);
  assert.equal(fleet.recommendation.email, 'primary@example.test');

  // 6. Dual-Mode Config Engine: document, diff, ETag conflict, apply, rollback
  const doc1 = service.getConfigDocument();
  assert.equal(doc1.visual.model, 'Gemini 4 Neon');
  const diff = service.previewConfigDiff({ mode: 'visual', visual: { ...doc1.visual, contextWindow: '512K', trustedWorkspaces: ['/tmp/a', '/tmp/b'] }, etag: doc1.etag });
  assert.equal(diff.hasChanges, true);
  assert.ok(diff.changedKeys.includes('contextWindow'));
  assert.ok(diff.added > 0);

  const doc2 = service.applyConfigDocument({ mode: 'visual', visual: { ...doc1.visual, contextWindow: '512K' }, etag: doc1.etag });
  assert.equal(doc2.visual.contextWindow, '512K');
  assert.equal(doc2.hasBackup, true);
  assert.notEqual(doc2.etag, doc1.etag);
  assert.throws(() => service.applyConfigDocument({ mode: 'visual', visual: { ...doc2.visual, contextWindow: '1M' }, etag: doc1.etag }), { code: 'CONFIG_CONFLICT' });

  const rolled = service.rollbackConfigDocument();
  assert.equal(rolled.visual.contextWindow, '');

  // 7. Activity / Audit Logs + secret redaction + Diagnostics
  service.appendLog({ level: 'audit', category: 'test', action: 'check', message: 'Bearer supersecrettoken12345 refresh_token=abcxyz' });
  const logs = service.getLogs({ level: 'audit' });
  assert.ok(logs.items.length >= 2);
  assert.doesNotMatch(JSON.stringify(logs), /supersecrettoken12345|abcxyz/);

  const diag = await service.getDiagnostics();
  assert.equal(diag.ok, true);
  assert.ok(Array.isArray(diag.checks) && diag.checks.length >= 5);
});
