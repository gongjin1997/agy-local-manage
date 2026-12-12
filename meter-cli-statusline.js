'use strict';

/**
 * agy 终端状态栏与窗口标题。
 *
 * `node cli.js statusline` 由 agy 的 statusLine 设置调用：agy 通过 stdin 传入当前会话，
 * 这里读取该会话的 transcript，输出一行上下文用量。终端伴随程序用同一行刷新窗口标题。
 * 找不到当前会话时显示等待提示，不借用其他会话的数字。
 */

const fs = require('fs');
const path = require('path');
const agy = require('./meter-cli-agy');
const { readSessionUsageSync, readUsagePrefs, resolveContextLimit, formatBudget } = require('./meter-cli-usage');

const WAITING_LINE = '◔ 上下文: 未知 · 启动 agy 后自动实时显示';

/** 57.9K, 1.2M: two decimals at most, trailing zeros dropped. */
function compactTokens(n) {
  const num = Number(n);
  if (!Number.isFinite(num) || num < 0) return '0';
  const trim = text => (text.includes('.') ? text.replace(/0+$/, '').replace(/\.$/, '') : text);
  if (num >= 1e9) return `${trim((num / 1e9).toFixed(2))}B`;
  if (num >= 1e6) return `${trim((num / 1e6).toFixed(2))}M`;
  if (num >= 1e3) return `${trim((num / 1e3).toFixed(1))}K`;
  return String(Math.round(num));
}

/** Usage of one session and the context limit from agy's settings.json. */
/**
 * Context of one session, measured against the budget saved for its model in the console,
 * otherwise against the contextWindow in agy's settings.
 */
function sessionStatus({ agCliDir, sessionId, stateDir = null }) {
  const usage = readSessionUsageSync(agCliDir, sessionId);
  if (!usage) return null;
  const agyLimit = agy.parseContextWindow(agy.readAgySettingsFile(agCliDir).contextWindow);
  const prefs = readUsagePrefs(stateDir || agy.getStateDir());
  const { tokens: limit, source } = resolveContextLimit(prefs, usage.model, agyLimit, usage.ctxMax, usage.usedTokens);
  return {
    sessionId,
    ...usage,
    limitTokens: limit || null,
    limitSource: source,
    percent: limit && usage.usedTokens !== null ? Math.min(999, Math.round((usage.usedTokens / limit) * 1000) / 10) : null
  };
}

/** `◔ 上下文 45.2% (57.9K/128K(设置)) · 42 tok/s · 缓存命中 81.3% · 累计 1.2M tok · 3 轮 18 步`, shortened to fit. */
function formatStatusLine(status, { columns = null } = {}) {
  if (!status) return WAITING_LINE;
  const pct = status.percent !== null && status.percent !== undefined ? `${status.percent}%` : '--%';
  let used = '未知';
  if (status.usedTokens !== null && status.usedTokens !== undefined) used = compactTokens(status.usedTokens);
  else if (status.turns > 0) used = '暂无数据';
  // The limit is written the way agy's settings write it: 1M is 1,048,576 Token.
  const limitFrom = status.limitSource === 'model' ? '模型预算' : status.limitSource === 'recorded' ? 'agy 记录' : '设置';
  const limit = status.limitTokens ? `${formatBudget(status.limitTokens) || compactTokens(status.limitTokens)}(${limitFrom})` : '未设置';
  const hit = status.cacheHitRate !== null && status.cacheHitRate !== undefined ? `${Math.round(status.cacheHitRate * 1000) / 10}%` : '--%';
  const total = status.totalTokens > 0 ? `${compactTokens(status.totalTokens)} tok` : (status.turns > 0 ? '暂无数据' : '0 tok');
  const speed = Number.isFinite(Number(status.tokPerSec)) && status.tokPerSec !== null ? `${status.tokPerSec} tok/s` : '— tok/s';
  const turns = status.turns || 0;
  const steps = status.requests || 0;
  const maxCols = Number(columns) || process.stdout.columns || 120;
  const head = `◔ 上下文 ${pct} (${used}/${limit})`;
  for (const line of [
    `${head} · ${speed} · 缓存命中 ${hit} · 累计 ${total} · ${turns} 轮 ${steps} 步`,
    `${head} · ${speed} · 累计 ${total}`,
    `${head} · ${speed}`
  ]) {
    if (line.length <= maxCols) return line;
  }
  return head;
}

/**
 * The session a terminal belongs to: a binding recorded for one of its process ids, or else the
 * only session in its folder that became active after it started. Null when that is not certain.
 */
function resolveSessionId({ stateDir = null, agCliDir, pids = [], cwd = null, startTime = 0 }) {
  for (const pid of pids) {
    const binding = agy.getProcessSessionBinding(pid, { stateDir });
    if (binding?.sessionId) return binding.sessionId;
  }
  if (!cwd || !startTime) return null;
  const target = path.resolve(cwd);
  const same = (a) => {
    const x = path.resolve(a);
    return process.platform === 'win32' || process.platform === 'darwin' ? x.toLowerCase() === target.toLowerCase() : x === target;
  };
  const candidates = [];
  let names = [];
  try { names = fs.readdirSync(path.join(agCliDir, 'brain'), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name); } catch {}
  for (const id of names) {
    const file = agy.transcriptPathFor(agCliDir, id);
    let mtimeMs = 0;
    try { mtimeMs = fs.statSync(file).mtimeMs; } catch { continue; }
    if (mtimeMs < startTime - 3000) continue;
    const dir = agy.extractWorkspaceFromTranscriptFile(file);
    if (dir && same(dir)) candidates.push(id);
  }
  return candidates.length === 1 ? candidates[0] : null;
}

function bindSession({ sessionId, pids = [], cwd = null, stateDir = null }) {
  if (!sessionId) return;
  for (const pid of new Set(pids.filter(p => Number.isInteger(p) && p > 0))) {
    agy.recordProcessSessionBinding({ pid, sessionId, cwd, stateDir });
  }
}

/** Reads what agy pipes to the status line command, without waiting long when nothing comes. */
function readStdinJson(stream = process.stdin, waitMs = 80) {
  if (!stream || stream.isTTY) return Promise.resolve(null);
  return new Promise((resolve) => {
    let text = '';
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { stream.pause(); } catch {}
      const trimmed = text.trim();
      if (!trimmed.startsWith('{')) return resolve(null);
      try { resolve(JSON.parse(trimmed)); } catch { resolve(null); }
    };
    const timer = setTimeout(finish, waitMs);
    stream.setEncoding?.('utf8');
    stream.on('data', (chunk) => {
      text += chunk;
      if (text.length > 65536) finish();
      else {
        try { JSON.parse(text.trim()); finish(); } catch {}
      }
    });
    stream.on('end', finish);
    stream.on('error', finish);
    stream.resume?.();
  });
}

/** The status line command: `node cli.js statusline [--session <id>] [--target-pid <pid>] [--cli-dir <dir>] [--state-dir <dir>]`. */
async function runStatusline({ args = [], env = process.env, stdin = process.stdin, ppid = process.ppid } = {}) {
  const value = flag => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
  const stateDir = value('--state-dir') || null;
  const agCliDir = agy.resolveAgyCliDir({ agCliDir: value('--cli-dir') || null });
  const targetPid = value('--target-pid') ? Number(value('--target-pid')) : ppid;
  const companionPid = Number(env.AG_METER_COMPANION_PID || 0);
  const pids = [targetPid, companionPid].filter(p => Number.isInteger(p) && p > 0);
  const input = await readStdinJson(stdin);
  const fromInput = input ? String(input.session_id || input.sessionId || input.conversation_id || '').trim() : '';
  const cwd = input ? (input.cwd || input.workspace?.current_dir || input.workspace?.project_dir || null) : null;
  const explicit = String(value('--session') || '').trim();
  if (explicit || fromInput) bindSession({ sessionId: explicit || fromInput, pids, cwd, stateDir });
  const sessionId = explicit || fromInput || resolveSessionId({ stateDir, agCliDir, pids });
  const status = sessionId ? sessionStatus({ agCliDir, sessionId, stateDir }) : null;
  return formatStatusLine(status);
}

module.exports = {
  WAITING_LINE,
  compactTokens,
  sessionStatus,
  formatStatusLine,
  resolveSessionId,
  bindSession,
  readStdinJson,
  runStatusline
};
