#!/usr/bin/env node
'use strict';

/**
 * agy 管理台命令行。
 *
 *   node cli.js console [start|stop|restart|status|key]   在后台运行管理台并打开浏览器
 *   node cli.js install-cli | restore-cli | status-cli     终端适配：agy 的标题栏和状态行显示上下文用量
 *   node cli.js statusline                                 由 agy 的 statusLine 设置调用
 */

const path = require('path');
const { PROJECT_VERSION } = require('./meter-cli-agy');

const CONSOLE_COMMANDS = new Set(['console', 'accounts-ui', 'account-ui', 'ui', 'dashboard']);
const CONSOLE_SUBCOMMANDS = new Set(['start', 'stop', 'restart', 'status', 'key', 'sessiondb']);
const VALUE_FLAGS = new Set(['--host', '--port', '--limit', '--state-dir', '--cli-dir', '--ag-dir', '--session', '--target-pid', '--proxy-script']);
const REMOVED_COMMANDS = new Set([
  'install', 'restore', 'live', 'watch', 'check', 'status', 'unlock', 'usage', 'monitor', 'proxy:set', 'proxy:test',
  'proxy:launch', 'proxy:launcher', 'install-plugin', 'migrate-to-plugin', 'uninstall', 'uninstall-plugin', 'i18n'
]);

function printUsage() {
  console.log(`agy 管理台 v${PROJECT_VERSION}

用法:
  node cli.js console                在后台启动管理台并打开浏览器（已在运行时直接打开）
  node cli.js console status         查看地址、PID、运行时长和日志位置（加 --json 输出 JSON）
  node cli.js console stop           停止管理台
  node cli.js console restart        重启管理台，可以同时换 --host / --port
  node cli.js console key            显示访问密钥；加 --rotate 换一个新密钥
  node cli.js console sessiondb      体检最近会话库（--limit N 默认 20，--json 输出 JSON）

  node cli.js install-cli            终端适配：agy 窗口标题和状态行显示当前会话的上下文用量
  node cli.js restore-cli            还原终端适配
  node cli.js status-cli             查看终端适配状态

管理台选项:
  --host <地址>       监听地址，默认 127.0.0.1；0.0.0.0 允许局域网访问（需要访问密钥）
  --port <端口>       默认 15678，被占用时自动往后找
  --no-open           不打开浏览器
  --foreground        在当前终端前台运行，Ctrl+C 停止
  --cli-dir <目录>    agy 数据目录，默认 ~/.gemini/antigravity-cli
  --state-dir <目录>  管理台自己的数据目录`);
}

function flagValue(args, flag) {
  const idx = args.indexOf(flag);
  return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : undefined;
}

/** The first and second positional words, e.g. `console` and `stop` in `console stop --json`. */
function positionals(args) {
  const out = [];
  for (let i = 0; i < args.length; i++) {
    const a = String(args[i] ?? '');
    if (VALUE_FLAGS.has(a)) { i++; continue; }
    if (a.startsWith('-')) continue;
    out.push(a);
  }
  return out;
}

function formatConsoleUptime(startedAt) {
  const ms = Date.now() - Date.parse(startedAt || '');
  if (!Number.isFinite(ms) || ms < 0) return '';
  const minutes = Math.floor(ms / 60000);
  if (minutes < 1) return '刚刚启动';
  if (minutes < 60) return `已运行 ${minutes} 分钟`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `已运行 ${hours} 小时 ${minutes % 60} 分钟`;
  return `已运行 ${Math.floor(hours / 24)} 天`;
}

function printConsoleAccess(info, { headline, opened = false, showKey = true } = {}) {
  console.log(headline);
  console.log(`  本机地址: ${info.baseUrl}`);
  if (showKey && info.url && info.url !== info.baseUrl) {
    console.log(`  带密钥:   ${info.url}`);
    console.log('            新浏览器或其他设备用这个地址打开一次，之后 30 天内直接打开本机地址即可。');
  }
  for (const [index, url] of (info.lanUrls || []).entries()) {
    console.log(`  ${index === 0 ? '局域网:  ' : '         '} ${url}`);
  }
  if (opened) console.log('  已在默认浏览器中打开。');
}

async function runConsoleCommand(args) {
  const consoleUi = require('./meter-cli-account-ui');
  const sub = (positionals(args)[1] || 'start').toLowerCase();
  if (!CONSOLE_SUBCOMMANDS.has(sub)) {
    console.error(`未知的管理台子命令: ${sub}`);
    printUsage();
    process.exitCode = 1;
    return;
  }
  const dirFlag = (flag) => {
    const value = flagValue(args, flag);
    return value === undefined ? undefined : path.resolve(value);
  };
  const stateDir = dirFlag('--state-dir');
  const hostArg = flagValue(args, '--host');
  const portArg = flagValue(args, '--port');
  const noOpen = args.includes('--no-open');
  const wantJson = args.includes('--json');
  const host = hostArg === undefined ? undefined : consoleUi.normalizeBindHost(hostArg);
  if (portArg !== undefined) {
    const port = Number(portArg);
    if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error(`无效端口: ${portArg}`);
  }

  if (args.includes('--foreground')) {
    const background = process.env.AG_CONSOLE_BACKGROUND === '1';
    const srv = await consoleUi.startCliAccountUiServer({
      port: portArg,
      host,
      noOpen,
      stateDir,
      agCliDir: dirFlag('--cli-dir'),
      agDir: dirFlag('--ag-dir'),
      handleSignals: true,
      onShutdown: () => process.exit(0)
    });
    if (background) {
      // stdout is the log file here; keep the access key out of it.
      console.log(`${srv.reused ? '复用已运行的管理台' : '管理台已启动'}: ${srv.baseUrl} (PID ${srv.pid})`);
      return;
    }
    printConsoleAccess(srv, {
      headline: srv.reused ? `agy 管理台已经在运行 (PID ${srv.pid})` : `agy 管理台已在前台启动 (PID ${srv.pid})，按 Ctrl+C 停止。`,
      opened: !noOpen
    });
    return;
  }

  if (sub === 'sessiondb') {
    const { inspectSessionDbs, formatSessionDbReport } = require('./meter-cli-diagnostics');
    const { resolveAgyCliDir } = require('./meter-cli-agy');
    const limitArg = flagValue(args, '--limit');
    let limit = 20;
    if (limitArg !== undefined) {
      limit = Number(limitArg);
      if (!Number.isInteger(limit) || limit <= 0) throw new Error(`无效数量: ${limitArg}`);
    }
    const report = inspectSessionDbs({
      agCliDir: dirFlag('--cli-dir') || resolveAgyCliDir(),
      limit
    });
    if (wantJson) console.log(JSON.stringify(report, null, 2));
    else process.stdout.write(formatSessionDbReport(report));
    return;
  }

  if (sub === 'status') {
    const status = await consoleUi.getConsoleStatus({ stateDir });
    if (wantJson) {
      const { accessToken, url, ...publicStatus } = status;
      console.log(JSON.stringify({ ...publicStatus, lanUrls: status.running ? (status.lanUrls || []).map(item => item.replace(/\?key=.*$/, '')) : undefined }, null, 2));
      return;
    }
    if (!status.running) {
      if (status.responding === false) {
        console.log(`agy 管理台没有响应: 锁文件记录 PID ${status.pid}，端口 ${status.port}。`);
        console.log('  执行 node cli.js console restart 会重新启动。');
      } else {
        console.log('agy 管理台没有在运行。启动: node cli.js console');
      }
      return;
    }
    const uptime = formatConsoleUptime(status.startedAt);
    printConsoleAccess({ ...status, lanUrls: (status.lanUrls || []).map(item => item.replace(/\?key=.*$/, '')) }, {
      headline: `agy 管理台正在运行 (PID ${status.pid}${status.version ? `，v${status.version}` : ''}${uptime ? `，${uptime}` : ''})`,
      showKey: false
    });
    console.log(`  日志:     ${status.logFile}`);
    return;
  }

  if (sub === 'key') {
    const rotate = args.includes('--rotate');
    const token = rotate ? consoleUi.rotateCliAccountUiToken(stateDir) : consoleUi.getOrCreateCliAccountUiToken(stateDir);
    const status = await consoleUi.getConsoleStatus({ stateDir });
    console.log(`${rotate ? '新的访问密钥' : '访问密钥'}: ${token}`);
    if (status.running) {
      console.log(`  带密钥地址: ${status.baseUrl}?key=${encodeURIComponent(token)}`);
      if (rotate) console.log('  已登录的浏览器需要重新输入新密钥，管理台会在几秒内生效。');
    } else if (rotate) {
      console.log('  管理台下次启动时使用新密钥。');
    }
    return;
  }

  if (sub === 'stop' || sub === 'restart') {
    const result = await consoleUi.stopRunningConsole({ stateDir });
    if (!result.ok) {
      throw new Error(result.responding === false
        ? `锁文件记录的管理台 (PID ${result.pid}，端口 ${result.port}) 没有响应，未结束该进程。请确认它是否为管理台后再手动结束。`
        : `管理台 (PID ${result.pid}) 没有在预期时间内退出。`);
    }
    if (sub === 'stop') {
      console.log(result.wasRunning ? `agy 管理台已停止 (PID ${result.pid})。` : 'agy 管理台没有在运行。');
      return;
    }
  }

  const existing = await consoleUi.getConsoleStatus({ stateDir });
  if (existing.running) {
    const hostDiffers = host !== undefined && host !== existing.host;
    const portDiffers = portArg !== undefined && Number(portArg) !== 0 && Number(portArg) !== existing.port;
    if (hostDiffers || portDiffers) {
      throw new Error(`管理台已在 ${existing.host}:${existing.port} 运行。要更换监听地址或端口，请执行 node cli.js console restart${hostArg !== undefined ? ` --host ${hostArg}` : ''}${portArg !== undefined ? ` --port ${portArg}` : ''}`);
    }
    const opened = !noOpen && consoleUi.openUrlInDefaultBrowser(existing.url);
    printConsoleAccess(existing, { headline: `agy 管理台已经在运行 (PID ${existing.pid})`, opened });
    return;
  }

  const childArgs = [__filename, 'console', '--foreground', '--no-open'];
  for (const flag of ['--host', '--port']) {
    const value = flagValue(args, flag);
    if (value !== undefined) childArgs.push(flag, value);
  }
  for (const flag of ['--state-dir', '--cli-dir', '--ag-dir']) {
    const value = dirFlag(flag);
    if (value !== undefined) childArgs.push(flag, value);
  }
  const info = await consoleUi.startConsoleInBackground({
    stateDir,
    args: childArgs,
    cwd: __dirname,
    env: { AG_CONSOLE_BACKGROUND: '1' }
  });
  const opened = !noOpen && consoleUi.openUrlInDefaultBrowser(info.url);
  printConsoleAccess(info, {
    headline: info.started ? `agy 管理台已在后台启动 (PID ${info.pid})，关闭终端不影响使用。` : `agy 管理台已经在运行 (PID ${info.pid})`,
    opened
  });
  console.log('  停止:     node cli.js console stop');
  console.log(`  日志:     ${info.logFile}`);
}

function terminalHint(platform = process.platform) {
  if (platform === 'win32') return '在 CMD / PowerShell 里直接输入 agy，窗口标题和状态行会显示上下文用量。';
  if (platform === 'darwin') return '在 macOS 终端（zsh / bash）里直接输入 agy，窗口标题和状态行会显示上下文用量。';
  return '在终端（bash / zsh）里直接输入 agy，窗口标题和状态行会显示上下文用量。';
}

function runAdapterCommand(cmd, args) {
  const adapter = require('./meter-cli-adapter');
  const proxyScript = flagValue(args, '--proxy-script');
  if (cmd === 'install-cli') {
    const res = adapter.installCliAdapter({ proxyScript });
    if (!res.ok) throw new Error(res.error || '终端适配安装失败');
    console.log('终端适配已安装:');
    console.log(`  agy 启动脚本: ${res.proxyScript}（原文件已备份为 ${path.basename(res.backupPath)}）`);
    console.log(`  状态行:       ${res.statusLineConfigured ? `已写入 ${res.settingsPath}` : '未配置'}`);
    console.log(`  使用:         ${terminalHint()}`);
    return;
  }
  if (cmd === 'restore-cli') {
    const res = adapter.restoreCliAdapter({ proxyScript });
    if (!res.ok) throw new Error(res.error || '终端适配还原失败');
    console.log('终端适配已还原:');
    console.log(`  agy 启动脚本: ${res.scriptRestored ? '已恢复原文件' : '无需改动'}`);
    console.log(`  状态行:       ${res.statusLineRestored ? '已从 settings.json 移除' : '未配置'}`);
    return;
  }
  const st = adapter.statusCliAdapter();
  console.log('终端适配状态:');
  console.log(`  agy 启动脚本: ${st.proxyScript || '未找到'}`);
  console.log(`  标题栏显示:   ${st.isAdapted ? '已启用' : '未启用'}`);
  console.log(`  原文件备份:   ${st.backupExists ? '有' : '无'}`);
  console.log(`  状态行:       ${st.statusLineConfigured ? '已启用' : '未启用'}`);
  if (st.chainInfo?.chain?.length) {
    console.log('  启动链路:');
    for (const p of st.chainInfo.chain) console.log(`    ${p}`);
  }
}

async function main(argv = process.argv.slice(2)) {
  const args = argv.slice();
  const [cmd = 'help'] = positionals(args);
  if (args.includes('--version') || cmd === 'version') {
    console.log(PROJECT_VERSION);
    return;
  }
  if (cmd === 'help' || args.includes('--help') || args.includes('-h')) {
    printUsage();
    return;
  }
  if (CONSOLE_COMMANDS.has(cmd)) return runConsoleCommand(args);
  if (cmd === 'statusline') {
    const { runStatusline } = require('./meter-cli-statusline');
    process.stdout.write(`${await runStatusline({ args })}\n`);
    return;
  }
  if (cmd === 'install-cli' || cmd === 'restore-cli' || cmd === 'status-cli') return runAdapterCommand(cmd, args);
  if ((cmd === 'install' || cmd === 'restore') && args.includes('--cli')) return runAdapterCommand(`${cmd}-cli`, args);
  if (REMOVED_COMMANDS.has(cmd)) {
    console.error(`这个版本只保留 agy 命令行管理台，不再包含桌面客户端功能（${cmd}）。`);
    console.error('桌面客户端的安装、汉化、上下文解锁等命令保留在提交 6c9b52b，需要时检出那个版本使用。');
    process.exitCode = 1;
    return;
  }
  console.error(`未知命令: ${cmd}`);
  printUsage();
  process.exitCode = 1;
}

if (require.main === module) {
  main().catch((error) => {
    console.error('执行失败:', error.message);
    process.exitCode = 1;
  });
}

module.exports = { main, positionals, formatConsoleUptime };
