'use strict';

/**
 * 诊断：逐项检查 Node.js、agy、登录、设置文件、会话记录、数据目录、额度、代理、进程和管理台自身，
 * 并生成一份可以直接复制的文字报告。报告不含令牌、密钥和代理密码，邮箱只保留首字母，
 * 用户目录写成 ~。
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { redactProxyUrl } = require('./meter-cli-network');

const MIN_NODE = [22, 4];
const QUOTA_STALE_MS = 60 * 60000;
const STATUS_ORDER = { error: 0, warn: 1, info: 2, ok: 3 };
const STATUS_TEXT = { ok: '正常', info: '提示', warn: '注意', error: '异常' };
const ENV_PROXY_KEYS = ['HTTPS_PROXY', 'https_proxy', 'ALL_PROXY', 'all_proxy', 'HTTP_PROXY', 'http_proxy'];

function nodeVersionOk(version) {
  const [major, minor] = String(version || '').split('.').map(n => Number(n) || 0);
  return major > MIN_NODE[0] || (major === MIN_NODE[0] && minor >= MIN_NODE[1]);
}

function ago(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '';
  const minutes = Math.floor(ms / 60000);
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} 小时前`;
  return `${Math.floor(hours / 24)} 天前`;
}

function duration(ms) {
  const minutes = Math.max(0, Math.floor(ms / 60000));
  if (minutes < 60) return `${minutes} 分钟`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} 小时 ${minutes % 60} 分钟`;
  return `${Math.floor(hours / 24)} 天`;
}

/** Writes and removes a small file to see whether the directory accepts writes. */
function dirWritable(dir) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const probe = path.join(dir, `.write-check-${process.pid}-${Date.now()}`);
    fs.writeFileSync(probe, 'ok', { mode: 0o600 });
    fs.rmSync(probe, { force: true });
    return true;
  } catch {
    return false;
  }
}

function maskEmail(text) {
  return String(text).replace(/([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, '$1***@$2');
}

/**
 * Runs every check. Each dependency is optional, so a missing piece shows as a failed check
 * instead of failing the whole report.
 */
async function collectDiagnostics({
  manager,
  usage = null,
  processes = null,
  network = null,
  stateDir = null,
  server = null,
  env = process.env,
  homeDir = os.homedir(),
  now = () => Date.now(),
  refresh = false
} = {}) {
  const tilde = value => {
    const text = String(value ?? '');
    return homeDir && text.startsWith(homeDir) ? `~${text.slice(homeDir.length)}` : text;
  };
  const checks = [];
  const add = (id, label, status, value, hint = '') => checks.push({ id, label, status, value: String(value ?? ''), hint });

  // Node.js
  const nodeVersion = process.versions.node;
  if (nodeVersionOk(nodeVersion)) add('node', 'Node.js', 'ok', `v${nodeVersion}`);
  else add('node', 'Node.js', 'warn', `v${nodeVersion}`, `建议升级到 Node.js ${MIN_NODE.join('.')} 或更新的版本。`);

  // agy
  let runtime = null;
  try { runtime = await manager.getRuntime({ refresh }); } catch {}
  if (!runtime?.executable) {
    add('agy', 'agy 命令', 'error', '没有找到 agy', '确认 agy 已安装；装在别处时，可以设置环境变量 AG_CLI_PATH 指向 agy。');
  } else if (!runtime.version) {
    add('agy', 'agy 命令', 'warn', `读取版本失败 · ${tilde(runtime.executable)}`, '在终端运行 agy --version 看看报错。');
  } else {
    add('agy', 'agy 命令', 'ok', `${runtime.version} · ${tilde(runtime.executable)}`);
  }

  // 登录和账号
  let overview = null;
  try { overview = manager.getOverview(); } catch (err) {
    add('login', '当前登录', 'error', err?.message || '读取账号失败', '检查管理台数据目录是否可读。');
  }
  const active = overview?.accounts?.find(account => account.isActive) || null;
  if (overview) {
    if (active) add('login', '当前登录', 'ok', active.email);
    else add('login', '当前登录', 'warn', '没有登录', '在终端运行 agy login，或在账号页添加账号。');
    const saved = overview.accounts.filter(account => account.saved);
    const broken = saved.filter(account => account.quotaError?.code === 'AGY_LOGIN_REQUIRED');
    if (broken.length) {
      add('accounts', '已保存账号', 'warn', `${saved.length} 个，其中 ${broken.length} 个需要重新登录`, `需要重新登录：${broken.map(account => account.email).join('、')}`);
    } else {
      add('accounts', '已保存账号', saved.length ? 'ok' : 'info', saved.length ? `${saved.length} 个` : '还没有保存账号', saved.length ? '' : '在账号页保存当前登录，之后才能一键切换。');
    }
  }

  // agy 设置文件
  try {
    const settings = manager.getAgySettings();
    const exists = fs.existsSync(settings.settingsPath || manager.cliSettingsPath || '');
    const parts = [`模型 ${settings.model || '默认'}`, `模式 ${settings.agentMode || '默认'}`, `上下文 ${settings.contextWindow || '默认'}`];
    add('settings', 'agy 设置', exists ? 'ok' : 'info', exists ? parts.join(' · ') : '还没有设置文件，agy 使用默认设置');
  } catch (err) {
    add('settings', 'agy 设置', 'error', err?.message || 'settings.json 无法读取', '检查 settings.json 是不是合法的 JSON。');
  }

  // 会话记录
  const brainDir = manager.agCliDir ? path.join(manager.agCliDir, 'brain') : null;
  const brainExists = Boolean(brainDir && fs.existsSync(brainDir));
  if (!brainExists) {
    add('transcripts', '会话记录', 'warn', `没有找到 ${tilde(brainDir || 'brain')}`, '用 agy 对话一次后再看；数据目录不在默认位置时，启动管理台时加 --cli-dir。');
  } else {
    let stats = null;
    try {
      await usage?.scan?.();
      stats = usage?.stats?.() || null;
    } catch {}
    add('transcripts', '会话记录', 'ok', stats ? `${stats.sessions} 个会话 · ${stats.requests} 次请求 · ${tilde(brainDir)}` : tilde(brainDir));
    // agy's session databases hold the model, first-token wait and generation time the transcripts leave out.
    const db = stats?.sessionDb;
    if (db) {
      const share = stats.requests ? Math.round((stats.timedRequests / stats.requests) * 100) : 0;
      if (!db.available) {
        add('sessiondb', '会话库（首字与速度）', 'warn', db.problem || 'Node.js 不能读取 SQLite',
          '升级到 Node.js 22.13 或更高版本后重启管理台；在这之前，模型名、首字时间、生成速度和部分费用会缺失。');
      } else if (db.failures && !db.sessions) {
        add('sessiondb', '会话库（首字与速度）', 'warn', `读取失败：${db.lastProblem || '未知原因'}`, `检查 ${tilde(db.dir)} 是否可读。`);
      } else {
        add('sessiondb', '会话库（首字与速度）', db.sessions ? 'ok' : 'info',
          db.sessions ? `${db.sessions} 个会话 · ${share}% 的请求有首字或速度记录` : `没有找到 ${tilde(db.dir)} 下的会话库`,
          db.sessions ? '' : 'agy 的这个版本可能不写会话库；首字时间和生成速度只能取 transcript 里有的部分。');
      }
    }
  }

  // 管理台数据目录
  if (stateDir) {
    if (dirWritable(stateDir)) add('state', '管理台数据目录', 'ok', tilde(stateDir));
    else add('state', '管理台数据目录', 'error', `无法写入 ${tilde(stateDir)}`, '检查目录权限，或启动时用 --state-dir 换一个目录。');
  }

  // 额度
  if (active) {
    const updated = Number(active.quotaUpdatedAtMs) || 0;
    if (active.quotaError) {
      add('quota', '当前账号额度', active.quotaError.code === 'AGY_LOGIN_REQUIRED' ? 'error' : 'warn', active.quotaError.message || active.quotaError.code || '读取失败',
        active.quotaError.code === 'AGY_LOGIN_REQUIRED' ? '这个账号需要重新登录。' : '检查网络或代理设置，再到账号页刷新。');
    } else if (!updated) {
      add('quota', '当前账号额度', 'info', '还没有读取过', '在账号页点刷新，或在设置里开启定时刷新。');
    } else if (now() - updated > QUOTA_STALE_MS) {
      add('quota', '当前账号额度', 'warn', `${ago(now() - updated)}读取`, '在设置里开启定时刷新，额度会按间隔自动更新。');
    } else {
      add('quota', '当前账号额度', 'ok', `${ago(now() - updated)}读取`);
    }
  }

  // 网络
  const proxy = network?.get?.() || null;
  if (proxy?.enabled) {
    add('network', '网络代理', 'ok', `管理台代理 ${proxy.display || redactProxyUrl(proxy.url)}`);
  } else {
    const key = ENV_PROXY_KEYS.find(name => env[name]);
    if (key) add('network', '网络代理', 'info', `沿用环境变量 ${key}=${redactProxyUrl(env[key])}`);
    else add('network', '网络代理', 'info', '直连', '连不上 Google 服务时，在设置的网络与代理里填写代理地址。');
  }

  // 进程
  if (processes?.snapshot) {
    try {
      const snap = await processes.snapshot({ fresh: true });
      const list = snap.processes || [];
      const stuck = list.filter(p => p.state === 'stalled' || p.state === 'quota' || p.state === 'error');
      add('processes', 'agy 进程', stuck.length ? 'warn' : 'ok',
        list.length ? `${list.length} 个运行中${stuck.length ? `，${stuck.length} 个需要处理` : ''}` : '没有运行中的 agy',
        stuck.length ? '到进程页查看，可以停止后切号续跑。' : '');
    } catch (err) {
      add('processes', 'agy 进程', 'warn', err?.message || '读取进程列表失败');
    }
  }

  // 管理台
  if (server) {
    const started = Date.parse(server.startedAt || '');
    const parts = [`v${server.version}`, `${server.host}:${server.port}`, `PID ${server.pid}`];
    if (Number.isFinite(started)) parts.push(`已运行 ${duration(now() - started)}`);
    add('server', '管理台', 'ok', parts.join(' · '));
  }

  const counts = { ok: 0, info: 0, warn: 0, error: 0 };
  for (const item of checks) counts[item.status] += 1;
  return {
    ok: true,
    generatedAt: now(),
    system: { platform: process.platform, arch: process.arch, release: os.release(), node: nodeVersion },
    counts,
    checks
  };
}

/** Plain text for pasting into a chat or an issue. */
function formatDiagnosticsReport(result) {
  const lines = [
    'agy 控制台诊断报告',
    `时间：${new Date(result.generatedAt).toISOString()}`,
    `系统：${result.system.platform} ${result.system.arch} ${result.system.release} · Node.js v${result.system.node}`,
    `结果：${result.counts.error} 项异常，${result.counts.warn} 项需要注意`,
    ''
  ];
  const sorted = [...result.checks].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);
  for (const item of sorted) {
    lines.push(`[${STATUS_TEXT[item.status]}] ${item.label}：${item.value}`);
    if (item.hint) lines.push(`        ${item.hint}`);
  }
  return maskEmail(lines.join('\n')) + '\n';
}

module.exports = {
  collectDiagnostics,
  formatDiagnosticsReport,
  maskEmail,
  nodeVersionOk
};
