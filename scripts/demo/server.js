'use strict';

/**
 * Starts the agy console against offline demo data in a temporary directory.
 * Never reads or writes the real agy directory, state directory or network.
 *
 *   npm run demo
 *   node scripts/demo/server.js [--port 15688] [--host 127.0.0.1] [--json]
 */

const { createCliAccountsManager } = require('../../meter-cli-accounts');
const { startCliAccountUiServer } = require('../../meter-cli-account-ui');
const { createDemoFixtures } = require('./fixtures');

function parseArgs(argv) {
  let host = '127.0.0.1';
  let port = 0;
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--host' && argv[i + 1]) { host = argv[++i]; continue; }
    if (arg === '--port' && argv[i + 1]) { port = Number(argv[++i]) || 0; continue; }
    if (arg === '--json') { json = true; continue; }
    if (arg === '--help' || arg === '-h') {
      console.log('用法：node scripts/demo/server.js [--host 127.0.0.1] [--port 0] [--json]');
      process.exit(0);
    }
  }
  return { host, port, json };
}

async function startDemoServer(options = {}) {
  const fixtures = createDemoFixtures({ nowMs: options.nowMs });
  // Point HOME / USERPROFILE at the temporary root so UI paths display as ~/work/... and real folders stay untouched.
  const prevHome = process.env.HOME;
  const prevUserProfile = process.env.USERPROFILE;
  const prevAgCliDir = process.env.AG_CLI_DIR;
  process.env.HOME = fixtures.root;
  if (process.platform === 'win32') process.env.USERPROFILE = fixtures.root;
  process.env.AG_CLI_DIR = fixtures.agCliDir;

  const restoreEnv = () => {
    if (prevHome === undefined) delete process.env.HOME; else process.env.HOME = prevHome;
    if (prevUserProfile === undefined) delete process.env.USERPROFILE; else process.env.USERPROFILE = prevUserProfile;
    if (prevAgCliDir === undefined) delete process.env.AG_CLI_DIR; else process.env.AG_CLI_DIR = prevAgCliDir;
  };

  try {
    const manager = createCliAccountsManager({
      homeDir: fixtures.root,
      agCliDir: fixtures.agCliDir,
      stateDir: fixtures.stateDir,
      cliPath: fixtures.cliPath,
      runAgy: fixtures.runAgy,
      runUsage: fixtures.runUsage,
      listProcesses: fixtures.listProcesses
    });

    const server = await startCliAccountUiServer({
      host: options.host || '127.0.0.1',
      port: Number.isInteger(options.port) ? options.port : 0,
      stateDir: fixtures.stateDir,
      manager,
      listProcesses: fixtures.listProcesses,
      stopProcess: fixtures.stopProcess,
      launcher: fixtures.launcher,
      autoSwitch: false,
      open: false,
      accessToken: options.accessToken || 'demo-console-access-key-0001'
    });

    let closed = false;
    const close = async () => {
      if (closed) return;
      closed = true;
      try { await server.close(); } catch {}
      restoreEnv();
      fixtures.cleanup();
    };

    return {
      url: server.url,
      baseUrl: server.baseUrl,
      host: server.host,
      port: server.port,
      accessToken: server.accessToken,
      fixtures,
      close
    };
  } catch (err) {
    restoreEnv();
    fixtures.cleanup();
    throw err;
  }
}

if (require.main === module) {
  const args = parseArgs(process.argv.slice(2));
  let demo = null;
  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    if (demo) await demo.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  startDemoServer(args).then((started) => {
    demo = started;
    if (args.json) {
      console.log(JSON.stringify({
        ok: true,
        url: demo.url,
        baseUrl: demo.baseUrl,
        port: demo.port,
        accessToken: demo.accessToken,
        sessions: demo.fixtures.sessions
      }));
      return;
    }
    console.log('agy 控制台（离线示例数据模式）已启动');
    console.log(`访问地址（带密钥）：${demo.url}`);
    console.log(`访问密钥：${demo.accessToken}`);
    console.log(`示例数据：4 个账号 · ${demo.fixtures.sessions.count} 个会话 · ${demo.fixtures.sessions.totalRequests} 次请求 · ${demo.fixtures.sessions.convDbCount} 个会话库`);
    console.log('数据存放在临时目录，不读写本机 agy 目录；按 Ctrl+C 停止并清理。');
  }).catch((err) => {
    console.error(err?.message || err);
    process.exit(1);
  });
}

module.exports = { startDemoServer };
