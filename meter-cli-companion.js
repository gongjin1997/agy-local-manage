'use strict';

/**
 * 终端伴随程序。install-cli 改写后的 agy 启动脚本这样调用它：
 *   node meter-cli-companion.js --run <真实 agy> <参数…>
 * 它原样启动 agy（同一终端、同一参数），把当前会话的上下文用量写进窗口标题，
 * agy 退出后清理绑定记录、恢复标题，并以 agy 的退出码退出。
 */

const { spawn, spawnSync } = require('child_process');
const agy = require('./meter-cli-agy');
const { sessionStatus, formatStatusLine, resolveSessionId, bindSession } = require('./meter-cli-statusline');

const WAITING_TITLE = '◔ 上下文: 等待当前会话就绪… | agy';

function setTerminalTitle(title) {
  if (!title) return;
  try {
    if (process.stdout.isTTY) process.stdout.write(`\x1b]0;${title}\x07`);
    else if (process.stderr.isTTY) process.stderr.write(`\x1b]0;${title}\x07`);
    else if (process.platform === 'win32') spawnSync('cmd.exe', ['/c', 'title', title], { stdio: 'ignore', windowsHide: true, timeout: 1000 });
  } catch {}
}

function parseCompanionArgs(argv = process.argv.slice(2)) {
  const opts = { cwd: process.cwd(), interval: 1000, stateDir: null, agCliDir: null, runTarget: null, runArgs: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--run' && i + 1 < argv.length) {
      opts.runTarget = argv[++i];
      opts.runArgs = argv.slice(i + 1);
      break;
    } else if (a === '--cwd' && i + 1 < argv.length) opts.cwd = argv[++i];
    else if (a === '--interval' && i + 1 < argv.length) {
      const n = parseInt(argv[++i], 10);
      if (Number.isInteger(n) && n >= 200) opts.interval = n;
    } else if (a === '--state-dir' && i + 1 < argv.length) opts.stateDir = argv[++i];
    else if (a === '--ag-cli-dir' && i + 1 < argv.length) opts.agCliDir = argv[++i];
  }
  return opts;
}

function runCompanion(options = {}) {
  const opts = { ...parseCompanionArgs(), ...options };
  if (!opts.runTarget) {
    process.stderr.write('用法: node meter-cli-companion.js --run <agy 路径> [agy 参数…]\n');
    process.exitCode = 2;
    return null;
  }
  const agCliDir = agy.resolveAgyCliDir({ agCliDir: opts.agCliDir });
  const startTime = Date.now();
  let timer = null;
  let cleaned = false;
  setTerminalTitle(WAITING_TITLE);

  const child = spawn(opts.runTarget, opts.runArgs, {
    stdio: 'inherit',
    cwd: opts.cwd,
    env: { ...process.env, AG_METER_COMPANION_PID: String(process.pid) },
    windowsHide: false
  });
  const targetPid = child.pid;

  // A resumed conversation is known from the start.
  const resumeAt = opts.runArgs.indexOf('--conversation');
  if (targetPid && resumeAt !== -1 && opts.runArgs[resumeAt + 1]) {
    bindSession({ sessionId: String(opts.runArgs[resumeAt + 1]).trim(), pids: [targetPid, process.pid], cwd: opts.cwd, stateDir: opts.stateDir });
  }

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (timer) clearInterval(timer);
    timer = null;
    if (targetPid) agy.removeProcessSessionBinding(targetPid, { stateDir: opts.stateDir });
    agy.removeProcessSessionBinding(process.pid, { stateDir: opts.stateDir });
    setTerminalTitle('agy');
  };

  const tick = () => {
    if (!agy.isPidAlive(targetPid)) return cleanup();
    try {
      const pids = [targetPid, process.pid];
      const sessionId = resolveSessionId({ stateDir: opts.stateDir, agCliDir, pids, cwd: opts.cwd, startTime });
      if (sessionId) bindSession({ sessionId, pids: [targetPid], cwd: opts.cwd, stateDir: opts.stateDir });
      const status = sessionId ? sessionStatus({ agCliDir, sessionId, stateDir: opts.stateDir }) : null;
      setTerminalTitle(status ? `${formatStatusLine(status, { columns: 100 })} | agy` : WAITING_TITLE);
    } catch {}
  };

  setTimeout(tick, 300).unref?.();
  timer = setInterval(tick, opts.interval);
  timer.unref?.();

  child.on('exit', (code, signal) => {
    cleanup();
    process.exit(typeof code === 'number' ? code : (signal ? 1 : 0));
  });
  child.on('error', (err) => {
    cleanup();
    process.stderr.write(`启动 agy 失败: ${err.message}\n`);
    process.exit(1);
  });
  // Ctrl+C reaches agy directly through the shared terminal; wait for it to exit.
  process.on('SIGINT', () => {});
  process.on('SIGTERM', () => { try { child.kill('SIGTERM'); } catch {} });
  return { child, stop: cleanup, tick };
}

if (require.main === module) runCompanion();

module.exports = { setTerminalTitle, parseCompanionArgs, runCompanion };
