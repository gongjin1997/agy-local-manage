'use strict';

/**
 * agy 进程与会话。
 *
 * - 识别正在运行的 agy、它们对应的会话和当前状态（运行中、等待输入、可能卡住、额度用尽……）；
 * - 停止进程，连同它启动的子进程；
 * - 停止前记下会话，之后可以在新终端里重新打开，或在后台接着执行。
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile, spawn } = require('child_process');
const { promisify } = require('util');
const { CliAccountError, atomicWritePrivateJson, readJsonStrict } = require('./meter-cli-accounts');
const { loadConversationMetadata, extractWorkspaceFromTranscriptFile } = require('./meter-cli-agy');
const { maskSecrets } = require('./meter-cli-session-tools');

const execFileAsync = promisify(execFile);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AGY_SUBCOMMANDS = new Set([
  'login', 'logout', 'models', 'usage', 'agent', 'agents', 'conversations', 'mcp', 'plugin', 'plugins',
  'remote-control', 'install', 'update', 'changelog', 'acp', 'mic-serve', 'help'
]);
const VALUE_FLAGS = new Set(['--model', '-m', '--conversation', '-p', '--prompt', '--print']);
const QUOTA_ERROR_RE = /RESOURCE_EXHAUSTED|quota|rate[ _-]?limit|\b429\b|usage limit|limit (?:reached|exceeded)|exhausted|额度/i;
const INTERRUPTED_STATES = new Set(['working', 'stalled', 'quota', 'error']);
const ATTENTION_STATES = new Set(['stalled', 'quota', 'error']);
const DEFAULT_CONTINUE_PROMPT = '继续完成之前被中断的任务。';
const RESUME_STORE_VERSION = 1;
const MAX_TICKETS = 40;
const MAX_TASKS = 20;
const TICKET_TTL_MS = 7 * 24 * 3600 * 1000;
const LINUX_CLK_TCK = 100;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function waitFor(check, timeoutMs, intervalMs = 100) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await check()) return true;
    if (Date.now() >= deadline) return false;
    await sleep(intervalMs);
  }
}

// ===== 进程识别 =====

function isAgyProcessName(rawName) {
  const name = path.basename(String(rawName || '').replace(/ \(deleted\)$/, '')).toLowerCase();
  return name === 'agy' || name === 'agy.exe' || name === 'agy.real';
}

/** Reads what an agy command line says about itself. Prompt text is never kept. */
function describeAgyArgs(argv = []) {
  const out = { subcommand: null, conversationId: null, headless: false, model: null };
  let positional = 0;
  for (let i = 0; i < argv.length; i++) {
    const arg = String(argv[i] ?? '');
    if (!arg) continue;
    if (arg.startsWith('-')) {
      const eq = arg.indexOf('=');
      const flag = eq > 0 ? arg.slice(0, eq) : arg;
      const takesValue = VALUE_FLAGS.has(flag);
      let value = eq > 0 ? arg.slice(eq + 1) : null;
      if (takesValue && value === null) value = String(argv[++i] ?? '');
      if (flag === '--conversation' && UUID_RE.test(value || '')) out.conversationId = value.toLowerCase();
      else if (flag === '-p' || flag === '--prompt' || flag === '--print') out.headless = true;
      else if ((flag === '--model' || flag === '-m') && /^[\w.:/-]{1,80}$/.test(value || '')) out.model = value;
      continue;
    }
    if (positional === 0 && AGY_SUBCOMMANDS.has(arg)) out.subcommand = arg;
    positional++;
  }
  return out;
}

function commandLabel(info) {
  if (info.subcommand) return `agy ${info.subcommand}`;
  const parts = ['agy'];
  if (info.conversationId) parts.push(`--conversation ${info.conversationId.slice(0, 8)}`);
  if (info.model) parts.push(`--model ${info.model}`);
  if (info.headless) parts.push('-p');
  return parts.join(' ');
}

/** Splits a Windows command line the way CommandLineToArgvW does, closely enough for agy flags. */
function splitWindowsCommandLine(text) {
  const args = [];
  let current = '';
  let quoted = false;
  let started = false;
  const s = String(text || '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\\') {
      let slashes = 0;
      while (s[i] === '\\') { slashes++; i++; }
      if (s[i] === '"') {
        current += '\\'.repeat(Math.floor(slashes / 2));
        if (slashes % 2) current += '"';
        else quoted = !quoted;
      } else {
        current += '\\'.repeat(slashes);
        i--;
      }
      started = true;
    } else if (ch === '"') {
      quoted = !quoted;
      started = true;
    } else if (/\s/.test(ch) && !quoted) {
      if (started) args.push(current);
      current = '';
      started = false;
    } else {
      current += ch;
      started = true;
    }
  }
  if (started) args.push(current);
  return args;
}

function parseEtime(text) {
  const match = String(text || '').trim().match(/^(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)$/);
  if (!match) return null;
  const [, days, hours, minutes, seconds] = match.map(v => Number(v || 0));
  return (((days * 24 + hours) * 60 + minutes) * 60 + seconds) * 1000;
}

function parseCimDate(value) {
  if (!value) return null;
  if (typeof value === 'object') value = value.value || value.DateTime || '';
  const legacy = String(value).match(/Date\((\d+)/);
  if (legacy) return Number(legacy[1]);
  const ms = Date.parse(String(value));
  return Number.isFinite(ms) ? ms : null;
}

let linuxBootMs = null;
function linuxBootTimeMs() {
  if (linuxBootMs !== null) return linuxBootMs;
  try {
    const match = fs.readFileSync('/proc/stat', 'utf8').match(/^btime\s+(\d+)/m);
    linuxBootMs = match ? Number(match[1]) * 1000 : 0;
  } catch {
    linuxBootMs = 0;
  }
  return linuxBootMs;
}

function readLinuxStat(pid) {
  const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
  // The command name is wrapped in parentheses and may contain spaces.
  const rest = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
  return { state: rest[0], ppid: Number(rest[1]) || 0, startTicks: Number(rest[19]) || 0 };
}

function linuxProcessTable() {
  const table = new Map();
  let entries = [];
  try { entries = fs.readdirSync('/proc'); } catch { return table; }
  for (const entry of entries) {
    if (!/^\d+$/.test(entry)) continue;
    try { table.set(Number(entry), readLinuxStat(entry)); } catch {}
  }
  return table;
}

function listLinux() {
  const uid = typeof process.getuid === 'function' ? process.getuid() : null;
  const table = linuxProcessTable();
  const boot = linuxBootTimeMs();
  const rows = [];
  for (const [pid, stat] of table) {
    if (pid === process.pid || stat.state === 'Z') continue;
    const dir = `/proc/${pid}`;
    try {
      if (uid !== null && fs.statSync(dir).uid !== uid) continue;
      const comm = fs.readFileSync(`${dir}/comm`, 'utf8').trim();
      let exe = '';
      try { exe = fs.readlinkSync(`${dir}/exe`); } catch {}
      if (!isAgyProcessName(comm) && !isAgyProcessName(exe)) continue;
      let cwd = null;
      let argv = [];
      try { cwd = fs.readlinkSync(`${dir}/cwd`); } catch {}
      try { argv = fs.readFileSync(`${dir}/cmdline`, 'utf8').split('\0').filter(Boolean).slice(1); } catch {}
      rows.push({
        pid,
        ppid: stat.ppid,
        name: isAgyProcessName(comm) ? comm : path.basename(exe),
        cwd,
        argv,
        startedAtMs: boot && stat.startTicks ? Math.round(boot + (stat.startTicks / LINUX_CLK_TCK) * 1000) : null
      });
    } catch (err) {
      if (!['ENOENT', 'ESRCH', 'EACCES'].includes(String(err?.code || ''))) throw err;
    }
  }
  return { rows, parentOf: pid => table.get(pid)?.ppid || null };
}

async function listDarwin(exec) {
  const { stdout } = await exec('ps', ['-axo', 'pid=,ppid=,etime=,stat=,comm='], { encoding: 'utf8', timeout: 4000, maxBuffer: 8 * 1024 * 1024 });
  const parents = new Map();
  const rows = [];
  const nowMs = Date.now();
  for (const line of String(stdout).split('\n')) {
    const match = line.trim().match(/^(\d+)\s+(\d+)\s+(\S+)\s+(\S+)\s+(.+)$/);
    if (!match) continue;
    const pid = Number(match[1]);
    parents.set(pid, Number(match[2]));
    if (pid === process.pid || match[4].startsWith('Z') || !isAgyProcessName(match[5])) continue;
    const age = parseEtime(match[3]);
    rows.push({ pid, ppid: Number(match[2]), name: path.basename(match[5]), cwd: null, argv: [], startedAtMs: age === null ? null : nowMs - age });
  }
  if (rows.length) {
    const pids = rows.map(row => row.pid).join(',');
    try {
      const { stdout: argsOut } = await exec('ps', ['-o', 'pid=,args=', '-p', pids], { encoding: 'utf8', timeout: 4000 });
      for (const line of String(argsOut).split('\n')) {
        const match = line.trim().match(/^(\d+)\s+(.*)$/);
        const row = match && rows.find(r => r.pid === Number(match[1]));
        if (row) row.argv = match[2].split(/\s+/).slice(1);
      }
    } catch {}
    try {
      const { stdout: lsofOut } = await exec('lsof', ['-a', '-d', 'cwd', '-Fn', '-p', pids], { encoding: 'utf8', timeout: 4000, windowsHide: true });
      let current = null;
      for (const line of String(lsofOut).split('\n')) {
        if (line.startsWith('p')) current = rows.find(r => r.pid === Number(line.slice(1))) || null;
        else if (line.startsWith('n') && current) current.cwd = line.slice(1);
      }
    } catch {}
  }
  return { rows, parentOf: pid => parents.get(pid) || null };
}

async function listWindows(exec) {
  const script = "Get-CimInstance Win32_Process -Filter \"Name='agy.exe'\" | Select-Object ProcessId,ParentProcessId,CommandLine,CreationDate | ConvertTo-Json -Compress";
  try {
    const { stdout } = await exec('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      encoding: 'utf8', timeout: 10000, windowsHide: true, maxBuffer: 4 * 1024 * 1024
    });
    const text = String(stdout || '').trim();
    const parsed = text ? JSON.parse(text) : [];
    const list = Array.isArray(parsed) ? parsed : [parsed];
    const rows = list.filter(row => Number(row?.ProcessId) > 0).map(row => ({
      pid: Number(row.ProcessId),
      ppid: Number(row.ParentProcessId) || 0,
      name: 'agy.exe',
      cwd: null,
      argv: splitWindowsCommandLine(row.CommandLine).slice(1),
      startedAtMs: parseCimDate(row.CreationDate)
    }));
    const parents = new Map(rows.map(row => [row.pid, row.ppid]));
    return { rows, parentOf: pid => parents.get(pid) || null };
  } catch {
    const { stdout } = await exec('tasklist.exe', ['/FO', 'CSV', '/NH', '/FI', 'IMAGENAME eq agy.exe'], {
      encoding: 'utf8', timeout: 5000, windowsHide: true, maxBuffer: 4 * 1024 * 1024
    });
    const rows = [];
    for (const line of String(stdout).split(/\r?\n/)) {
      const match = line.match(/^"([^"]+)","(\d+)"/);
      if (match && isAgyProcessName(match[1])) rows.push({ pid: Number(match[2]), ppid: 0, name: match[1], cwd: null, argv: [], startedAtMs: null });
    }
    return { rows, parentOf: () => null };
  }
}

function isUnder(pid, ancestors, parentOf, maxDepth = 12) {
  let current = pid;
  for (let depth = 0; depth < maxDepth && current; depth++) {
    if (ancestors.has(current)) return true;
    const parent = parentOf(current);
    if (!parent || parent === current) return false;
    current = parent;
  }
  return false;
}

/**
 * Running agy processes of this user. Processes started by this console for
 * its own short commands (excludePids and their children) are left out.
 */
async function listAgyProcesses(options = {}) {
  const platform = options.platform || process.platform;
  const exec = options.exec || execFileAsync;
  let listing;
  try {
    if (platform === 'linux') listing = listLinux();
    else if (platform === 'darwin') listing = await listDarwin(exec);
    else if (platform === 'win32') listing = await listWindows(exec);
    else listing = { rows: [], parentOf: () => null };
  } catch {
    listing = { rows: [], parentOf: () => null };
  }
  const exclude = options.excludePids instanceof Set ? options.excludePids : new Set();
  const rows = listing.rows.filter(row => !exclude.size || !isUnder(row.pid, exclude, listing.parentOf));
  const agyPids = new Set(rows.map(row => row.pid));
  return rows.map((row) => {
    const info = describeAgyArgs(row.argv);
    const parent = listing.parentOf(row.pid);
    return {
      pid: row.pid,
      ppid: row.ppid || parent || 0,
      name: row.name,
      cwd: row.cwd || null,
      startedAtMs: row.startedAtMs || null,
      info,
      label: commandLabel(info),
      // An agy started by another agy belongs to its parent's session.
      parentAgyPid: parent && isUnder(parent, agyPids, listing.parentOf) ? nearestAgyAncestor(parent, agyPids, listing.parentOf) : null
    };
  });
}

function nearestAgyAncestor(pid, agyPids, parentOf) {
  let current = pid;
  for (let depth = 0; depth < 12 && current; depth++) {
    if (agyPids.has(current)) return current;
    const parent = parentOf(current);
    if (!parent || parent === current) return null;
    current = parent;
  }
  return null;
}

/** Rows given by a caller (tests, other platforms) in the same shape listAgyProcesses returns. */
function normalizeProcessRows(rows) {
  return (Array.isArray(rows) ? rows : []).map((row) => {
    const argv = Array.isArray(row.argv) ? row.argv : String(row.command || '').split(/\s+/).slice(1);
    const info = row.info || describeAgyArgs(argv);
    return {
      pid: Number(row.pid),
      ppid: Number(row.ppid) || 0,
      name: String(row.name || 'agy'),
      cwd: row.cwd ? String(row.cwd) : null,
      startedAtMs: Number(row.startedAtMs) || null,
      info,
      label: row.label || commandLabel(info),
      parentAgyPid: Number(row.parentAgyPid) || null
    };
  }).filter(row => row.pid > 0);
}

// ===== 会话识别 =====

function readPresence(agCliDir) {
  const out = new Map();
  const dir = path.join(agCliDir, 'presence');
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.lock')) continue;
    const id = entry.name.slice(0, -5).toLowerCase();
    if (!UUID_RE.test(id)) continue;
    const file = path.join(dir, entry.name);
    let mtimeMs = 0;
    let pid = null;
    try {
      const stat = fs.statSync(file);
      mtimeMs = stat.mtimeMs;
      if (stat.size > 0 && stat.size < 4096) {
        const text = fs.readFileSync(file, 'utf8').trim();
        if (/^\d+$/.test(text)) pid = Number(text);
        else if (text.startsWith('{')) {
          const parsed = JSON.parse(text);
          pid = Number(parsed?.pid ?? parsed?.processId ?? parsed?.PID) || null;
        }
      }
    } catch {}
    // A lock holding "1" carries no process id.
    out.set(id, { mtimeMs, pid: pid && pid > 1 ? pid : null });
  }
  return out;
}

function stepError(obj) {
  const pick = (value) => {
    if (!value) return null;
    if (typeof value === 'string') return value;
    if (typeof value === 'object') return String(value.message || value.status || value.code || JSON.stringify(value)).slice(0, 400);
    return null;
  };
  const direct = pick(obj.error) || pick(obj.error_message) || pick(obj.errorMessage);
  if (direct) return direct;
  if (/ERROR/i.test(String(obj.type || '')) || String(obj.status || '').toUpperCase() === 'ERROR') {
    return pick(obj.message) || pick(obj.content) || pick(obj.text) || String(obj.type || 'ERROR');
  }
  return null;
}

// ===== 会话记录 =====

const USER_STEP_TYPES = new Set(['USER_INPUT', 'user_input']);
const ASSISTANT_STEP_TYPES = new Set(['PLANNER_RESPONSE', 'MODEL_RESPONSE']);
const TOOL_LABELS = {
  run_command: '执行命令',
  send_command_input: '向命令输入',
  command_status: '查看命令输出',
  read_file: '读取文件',
  view_file: '读取文件',
  view_file_outline: '查看文件结构',
  view_code_item: '查看代码',
  edit_file: '修改文件',
  write_to_file: '写入文件',
  replace_file_content: '修改文件',
  multi_replace_file_content: '修改文件',
  list_dir: '查看目录',
  find_by_name: '查找文件',
  grep_search: '搜索代码',
  codebase_search: '搜索代码',
  search_web: '搜索网页',
  read_url_content: '读取网页'
};
// The concrete command or path first: it tells more than agy's own summary of the call.
const TOOL_SUMMARY_KEYS = ['CommandLine', 'command', 'TargetFile', 'AbsolutePath', 'Path', 'File', 'DirectoryPath', 'Query', 'query', 'Pattern', 'SearchPath', 'Url', 'url', 'toolSummary'];

function stepText(value) {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(part => (typeof part === 'string' ? part : part?.text || '')).filter(Boolean).join('\n');
  if (value && typeof value === 'object' && typeof value.text === 'string') return value.text;
  return '';
}

function tidyText(text, max) {
  const clean = String(text || '')
    .replace(/data:[\w/+.-]+;base64,[A-Za-z0-9+/=]{16,}/g, '[图片]')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

/** What the user typed, without the metadata blocks agy wraps around it. */
function userRequestText(content, max = 4000) {
  const raw = stepText(content);
  const match = raw.match(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/);
  const body = match ? match[1] : raw.replace(/<([A-Z][A-Z_]+)>[\s\S]*?<\/\1>/g, '').replace(/<\/?[A-Z][A-Z_]+>/g, '');
  return tidyText(body, max);
}

/** agy writes some string arguments JSON-encoded a second time ("\"src/a.ts\""). */
function unwrapArg(value) {
  const trimmed = String(value || '').trim();
  if (trimmed.length >= 2 && trimmed[0] === '"' && trimmed[trimmed.length - 1] === '"') {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === 'string') return parsed;
    } catch {}
    return trimmed.slice(1, -1);
  }
  return String(value || '');
}

function toolSummary(call) {
  const name = String(call?.name || call?.function?.name || '工具').slice(0, 60);
  let args = call?.args ?? call?.arguments ?? call?.function?.arguments ?? {};
  if (typeof args === 'string') {
    try { args = JSON.parse(args); } catch { args = { value: args }; }
  }
  let summary = '';
  if (args && typeof args === 'object') {
    for (const key of TOOL_SUMMARY_KEYS) {
      if (typeof args[key] === 'string' && args[key].trim()) { summary = args[key]; break; }
    }
    if (!summary) summary = Object.values(args).find(value => typeof value === 'string' && value.trim()) || '';
  }
  return { name, label: TOOL_LABELS[name] || name, summary: tidyText(maskSecrets(unwrapArg(summary)), 200).replace(/\s+/g, ' ') };
}

function stepTime(obj, fallback) {
  const ts = Date.parse(obj.created_at || obj.timestamp || '');
  if (Number.isFinite(ts)) return ts;
  // Tool results carry their times in a header; the completion time is when the result arrived.
  const content = stepText(obj.content);
  const header = content.match(/^Completed At:\s*(\S+)/m) || content.match(/^Created At:\s*(\S+)/m);
  const parsed = header ? Date.parse(header[1]) : NaN;
  return Number.isFinite(parsed) ? parsed : fallback;
}

function stepKind(obj) {
  const type = String(obj.type || '');
  if (USER_STEP_TYPES.has(type) || obj.role === 'user' || obj.source === 'USER_EXPLICIT') return 'user';
  if (ASSISTANT_STEP_TYPES.has(type) || Array.isArray(obj.tool_calls)) return 'assistant';
  if (type === 'GENERIC' || type === 'TOOL_RESULT' || obj.source === 'TOOL_RESULT') return 'tool';
  if (type === 'CHECKPOINT') return 'checkpoint';
  return 'other';
}

/**
 * Tracks tool calls through a transcript: a planner step asks for tools and
 * each GENERIC step after it is one result. A call without a result is running.
 */
function createToolTracker() {
  let calls = null;
  let results = 0;
  let since = 0;
  return {
    step(kind, obj, at) {
      if (kind === 'assistant') {
        const list = Array.isArray(obj.tool_calls) ? obj.tool_calls : [];
        calls = list.length ? list : null;
        results = 0;
        since = at;
      } else if (kind === 'tool' && calls) {
        results++;
        since = at;
      } else if (kind === 'user') {
        calls = null;
      }
    },
    pending() {
      if (!calls || results >= calls.length) return null;
      return { ...toolSummary(calls[results]), sinceMs: since || null };
    }
  };
}

function readFileTail(filePath, maxBytes) {
  const stat = fs.statSync(filePath);
  const length = Math.min(stat.size, maxBytes);
  const fd = fs.openSync(filePath, 'r');
  try {
    const buffer = Buffer.alloc(length);
    fs.readSync(fd, buffer, 0, length, stat.size - length);
    const lines = buffer.toString('utf8').split(/\r?\n/).filter(Boolean);
    if (stat.size > length && lines.length > 1) lines.shift();
    return { stat, lines };
  } finally {
    fs.closeSync(fd);
  }
}

/** The last steps of a conversation, ready to show: user requests, replies, tool calls and their results. */
function readTranscriptSteps(filePath, { maxBytes = 512 * 1024, limit = 60 } = {}) {
  let tail;
  try { tail = readFileTail(filePath, maxBytes); } catch { return { exists: false, steps: [], pendingTool: null, truncated: false }; }
  const tracker = createToolTracker();
  const steps = [];
  for (const line of tail.lines) {
    let obj;
    try { obj = JSON.parse(line); } catch { continue; }
    if (!obj || typeof obj !== 'object') continue;
    const kind = stepKind(obj);
    const at = stepTime(obj, null);
    tracker.step(kind, obj, at);
    const error = stepError(obj);
    const step = { index: Number(obj.step_index) || null, kind, atMs: at, text: '', tools: [], error: error ? tidyText(error, 600) : null };
    if (kind === 'user') step.text = userRequestText(obj.content);
    else if (kind === 'assistant') {
      step.text = tidyText(stepText(obj.content), 4000);
      step.tools = (Array.isArray(obj.tool_calls) ? obj.tool_calls : []).slice(0, 20).map(toolSummary);
      const model = obj.model || obj.chatModel?.model;
      if (typeof model === 'string' && model.trim()) step.model = model.trim().slice(0, 80);
    } else if (kind === 'tool') {
      step.text = tidyText(stepText(obj.content).replace(/^(?:Created|Completed) At:.*\n?/gm, ''), 800);
    } else if (kind === 'checkpoint') {
      step.text = tidyText(stepText(obj.content), 1200);
    } else {
      step.text = tidyText(stepText(obj.content), 400);
      step.type = String(obj.type || '').slice(0, 40);
    }
    if (!step.text && !step.tools.length && !step.error) continue;
    steps.push(step);
  }
  return {
    exists: true,
    truncated: tail.stat.size > maxBytes || steps.length > limit,
    sizeBytes: tail.stat.size,
    steps: steps.slice(-limit),
    pendingTool: tracker.pending()
  };
}

/** The end of a transcript: when it last moved, what the user last asked, a tool still running and an error it stopped on. */
function readTranscriptTail(filePath, maxBytes = 49152) {
  const out = { exists: false, lastStepAtMs: 0, lastUserAtMs: 0, lastError: null, model: null, lastRequest: null, pendingTool: null };
  let tail;
  try { tail = readFileTail(filePath, maxBytes); } catch (err) {
    if (err?.code !== 'ENOENT') {
      try { out.lastStepAtMs = fs.statSync(filePath).mtimeMs; out.exists = true; } catch {}
    }
    return out;
  }
  const { stat, lines } = tail;
  out.exists = true;
  out.lastStepAtMs = stat.mtimeMs;
  const tracker = createToolTracker();
  for (const line of lines) {
    let obj;
    try { obj = JSON.parse(line); } catch { continue; }
    if (!obj || typeof obj !== 'object') continue;
    const ts = Date.parse(obj.created_at || obj.timestamp || '');
    const at = Number.isFinite(ts) ? ts : stat.mtimeMs;
    if (Number.isFinite(ts) && ts > out.lastStepAtMs) out.lastStepAtMs = ts;
    const kind = stepKind(obj);
    tracker.step(kind, obj, stepTime(obj, at));
    if (kind === 'user') {
      out.lastUserAtMs = at;
      out.lastError = null;
      const request = userRequestText(obj.content, 160).replace(/\s+/g, ' ');
      if (request) out.lastRequest = request;
      continue;
    }
    const model = obj.model || obj.chatModel?.model;
    if (typeof model === 'string' && model.trim()) out.model = model.trim().slice(0, 80);
    const error = stepError(obj);
    if (error) out.lastError = { text: error.replace(/\s+/g, ' ').trim().slice(0, 240), atMs: at, quota: QUOTA_ERROR_RE.test(error) };
    else if (obj.usage || obj.type === 'MODEL_RESPONSE' || Array.isArray(obj.tool_calls)) out.lastError = null;
  }
  out.pendingTool = tracker.pending();
  return out;
}

function normalizeRunStatus(raw) {
  const text = String(raw || '').toUpperCase();
  if (!text) return null;
  if (text.endsWith('RUNNING')) return 'running';
  if (text.endsWith('IDLE')) return 'idle';
  return text.replace(/^CASCADE_RUN_STATUS_/, '').toLowerCase().slice(0, 24) || null;
}

/**
 * Sessions worth matching against processes: those with a presence lock and
 * the most recent ones. Transcripts are read from the end only.
 */
function scanSessions(options = {}) {
  const agCliDir = options.agCliDir;
  const nowMs = options.nowMs || Date.now();
  const recentMs = options.recentMs || 3 * 24 * 3600 * 1000;
  const limit = options.limit || 40;
  const meta = loadConversationMetadata(agCliDir);
  const presence = readPresence(agCliDir);
  const brainDir = path.join(agCliDir, 'brain');
  const transcriptOf = id => path.join(brainDir, id, '.system_generated', 'logs', 'transcript.jsonl');
  const transcriptMtime = new Map();
  try {
    for (const entry of fs.readdirSync(brainDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      try { transcriptMtime.set(entry.name.toLowerCase(), fs.statSync(transcriptOf(entry.name)).mtimeMs); } catch {}
    }
  } catch {}
  const recency = id => Math.max(Number(meta.get(id)?.lastModifiedMs) || 0, transcriptMtime.get(id) || 0);
  const ids = new Set(presence.keys());
  [...new Set([...meta.keys(), ...transcriptMtime.keys()])]
    .filter(id => recency(id) >= nowMs - recentMs)
    .sort((a, b) => recency(b) - recency(a))
    .slice(0, limit)
    .forEach(id => ids.add(id));

  const sessions = [];
  for (const rawId of ids) {
    const id = String(rawId).toLowerCase();
    if (!UUID_RE.test(id)) continue;
    const m = meta.get(id) || meta.get(rawId) || {};
    if (m.isInternal) continue;
    const tail = readTranscriptTail(transcriptOf(id));
    const lock = presence.get(id) || null;
    let cwd = m.cwd || null;
    if (!cwd && tail.exists) {
      try { cwd = extractWorkspaceFromTranscriptFile(transcriptOf(id)) || null; } catch {}
    }
    sessions.push({
      sessionId: id,
      title: String(m.title || m.preview || '').replace(/\s+/g, ' ').trim().slice(0, 160),
      cwd,
      runStatus: normalizeRunStatus(m.runStatus),
      isSubagent: Boolean(m.isSubagent),
      parentSessionId: m.parentSessionId || null,
      presence: Boolean(lock),
      presenceMtimeMs: lock?.mtimeMs || null,
      presencePid: lock?.pid || null,
      lastActiveMs: Math.max(Number(m.lastModifiedMs) || 0, tail.exists ? tail.lastStepAtMs : 0) || null,
      lastUserAtMs: tail.lastUserAtMs || null,
      lastError: tail.lastError,
      model: tail.model,
      lastRequest: tail.lastRequest,
      pendingTool: tail.pendingTool,
      stepCount: Number(m.stepCount) || null
    });
  }
  sessions.sort((a, b) => (b.lastActiveMs || 0) - (a.lastActiveMs || 0));
  return sessions;
}

function transcriptPathOf(agCliDir, id) {
  return path.join(agCliDir, 'brain', id, '.system_generated', 'logs', 'transcript.jsonl');
}

/** Every conversation on disk, newest first, from metadata and transcript times only (no transcript reads). */
function buildSessionIndex(agCliDir) {
  const meta = new Map();
  for (const [rawId, entry] of loadConversationMetadata(agCliDir)) meta.set(String(rawId).toLowerCase(), entry);
  const mtimes = new Map();
  try {
    for (const entry of fs.readdirSync(path.join(agCliDir, 'brain'), { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      try { mtimes.set(entry.name.toLowerCase(), fs.statSync(transcriptPathOf(agCliDir, entry.name)).mtimeMs); } catch {}
    }
  } catch {}
  const rows = [];
  for (const id of new Set([...meta.keys(), ...mtimes.keys()])) {
    if (!UUID_RE.test(id)) continue;
    const m = meta.get(id) || {};
    if (m.isInternal) continue;
    rows.push({
      sessionId: id,
      title: String(m.title || m.preview || '').replace(/\s+/g, ' ').trim().slice(0, 160),
      cwd: m.cwd || null,
      runStatus: normalizeRunStatus(m.runStatus),
      isSubagent: Boolean(m.isSubagent),
      parentSessionId: m.parentSessionId || null,
      stepCount: Number(m.stepCount) || null,
      lastActiveMs: Math.max(Number(m.lastModifiedMs) || 0, mtimes.get(id) || 0) || null,
      hasTranscript: mtimes.has(id)
    });
  }
  rows.sort((a, b) => (b.lastActiveMs || 0) - (a.lastActiveMs || 0));
  return rows;
}

function samePath(a, b, platform = process.platform) {
  if (!a || !b) return false;
  const clean = p => {
    const resolved = path.resolve(String(p)).replace(/[\\/]+$/, '');
    return platform === 'win32' || platform === 'darwin' ? resolved.toLowerCase() : resolved;
  };
  return clean(a) === clean(b);
}

function readProcessRegistry(stateDir) {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(stateDir, '.cli-process-sessions.json'), 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Matches each process with its session: the --conversation argument first,
 * then the terminal companion's record and a lock that names the process, and
 * last the most likely session in the same directory (marked as a guess).
 */
function attachSessions(processes, sessions, { registry = {}, platform = process.platform } = {}) {
  const byId = new Map(sessions.map(s => [s.sessionId, s]));
  const claimed = new Set();
  const out = new Map();
  const claim = (proc, session, mapping) => {
    out.set(proc.pid, { session, mapping });
    claimed.add(session.sessionId);
  };
  for (const proc of processes) {
    const id = proc.info?.conversationId;
    if (!id) continue;
    claim(proc, byId.get(id) || { sessionId: id, title: '', cwd: proc.cwd, runStatus: null, lastActiveMs: null }, 'exact');
  }
  for (const proc of processes) {
    if (out.has(proc.pid) || proc.info?.subcommand) continue;
    const bound = registry[String(proc.pid)] || registry[String(proc.ppid)];
    const boundId = String(bound?.sessionId || '').toLowerCase();
    if (boundId && byId.has(boundId) && !claimed.has(boundId)) {
      claim(proc, byId.get(boundId), 'registry');
      continue;
    }
    const locked = sessions.find(s => s.presencePid && (s.presencePid === proc.pid || s.presencePid === proc.ppid) && !claimed.has(s.sessionId));
    if (locked) claim(proc, locked, 'presence');
  }
  const topLevel = sessions.filter(s => !s.isSubagent);
  for (const proc of processes) {
    if (out.has(proc.pid) || proc.info?.subcommand || proc.parentAgyPid) continue;
    const since = proc.startedAtMs ? proc.startedAtMs - 5000 : 0;
    const candidates = topLevel.filter((s) => {
      if (claimed.has(s.sessionId)) return false;
      if (proc.cwd && !samePath(s.cwd, proc.cwd, platform)) return false;
      const freshLock = s.presence && (!since || (s.presenceMtimeMs || 0) >= since);
      const activeSince = since && (s.lastActiveMs || 0) >= since;
      return freshLock || activeSince || (!since && proc.cwd && s.runStatus === 'running');
    });
    candidates.sort((a, b) =>
      Number(b.presence) - Number(a.presence)
      || Number(b.runStatus === 'running') - Number(a.runStatus === 'running')
      || (b.lastActiveMs || 0) - (a.lastActiveMs || 0));
    if (candidates[0]) claim(proc, candidates[0], 'guess');
  }
  return out;
}

/** What a process is doing, judged from its session. */
// Steps logged before a process started belong to an earlier run of the conversation:
// a resumed session still carries the old quota error and run status until it moves.
const START_SLACK_MS = 5000;

function toolActivity(tool) {
  if (!tool) return null;
  return { text: tool.summary ? `${tool.label}：${tool.summary}` : tool.label, tool: tool.name, sinceMs: tool.sinceMs || null };
}

function classifyProcess(proc, session, { nowMs = Date.now(), stalledMs = 10 * 60000 } = {}) {
  if (proc.info?.subcommand) return { state: 'command', label: '命令', detail: '', activity: null };
  if (!session) return { state: 'unknown', label: '未识别会话', detail: '找不到这个进程对应的会话。', activity: null };
  const startedAtMs = Number(proc.startedAtMs) || 0;
  const sinceStart = atMs => !startedAtMs || (Number(atMs) || 0) >= startedAtMs - START_SLACK_MS;
  const lastActiveMs = Math.max(Number(session.lastActiveMs) || 0, startedAtMs) || null;
  const idleMs = lastActiveMs ? Math.max(0, nowMs - lastActiveMs) : null;
  const minutes = idleMs === null ? null : Math.floor(idleMs / 60000);
  // A tool call without a result, logged by this run: usually a command that is still going.
  const pending = session.pendingTool && sinceStart(session.pendingTool.sinceMs) ? session.pendingTool : null;
  const activity = toolActivity(pending);
  const result = (state, label, detail = '') => ({ state, label, detail, activity: state === 'working' || state === 'stalled' ? activity : null });
  const stalled = () => result('stalled', '可能卡住', pending
    ? `${activity.text}，${minutes} 分钟没有结果。可能是命令耗时较长，也可能在等待输入。`
    : `已经 ${minutes} 分钟没有新进展。`);
  const error = session.lastError;
  const errorIsCurrent = Boolean(error) && sinceStart(error.atMs) && (!session.lastUserAtMs || error.atMs >= session.lastUserAtMs);
  if (errorIsCurrent && error.quota) return result('quota', '额度用尽', error.text);
  if (!sinceStart(session.lastActiveMs)) {
    // Opened again and nothing logged yet: an interactive agy waits for input,
    // a headless run is still loading the conversation.
    if (!proc.info?.headless) return result('waiting', '等待输入');
    if (idleMs !== null && idleMs >= stalledMs) return stalled();
    return result('working', '运行中');
  }
  if (session.runStatus === 'running' || pending) {
    if (idleMs !== null && idleMs >= stalledMs) return stalled();
    return result('working', '运行中');
  }
  if (errorIsCurrent) return result('error', '出错停下', error.text);
  if (session.runStatus === 'idle') return result('waiting', '等待输入');
  if (idleMs !== null && idleMs < 3 * 60000) return result('working', '运行中');
  return result('idle', '空闲', minutes ? `${minutes} 分钟没有活动。` : '');
}

// ===== 停止进程 =====

function isAliveLinux(pid) {
  try {
    return readLinuxStat(pid).state !== 'Z';
  } catch {
    return false;
  }
}

function isAliveGeneric(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

async function childrenTable(platform, exec) {
  const children = new Map();
  const add = (pid, ppid) => {
    if (!children.has(ppid)) children.set(ppid, []);
    children.get(ppid).push(pid);
  };
  if (platform === 'linux') {
    for (const [pid, stat] of linuxProcessTable()) add(pid, stat.ppid);
  } else if (platform === 'darwin') {
    try {
      const { stdout } = await exec('ps', ['-axo', 'pid=,ppid='], { encoding: 'utf8', timeout: 4000, maxBuffer: 8 * 1024 * 1024 });
      for (const line of String(stdout).split('\n')) {
        const match = line.trim().match(/^(\d+)\s+(\d+)$/);
        if (match) add(Number(match[1]), Number(match[2]));
      }
    } catch {}
  }
  return children;
}

function descendantsOf(pid, children, maxCount = 256) {
  const out = [];
  const queue = [pid];
  while (queue.length && out.length < maxCount) {
    const current = queue.shift();
    for (const child of children.get(current) || []) {
      if (child === process.pid || out.includes(child)) continue;
      out.push(child);
      queue.push(child);
    }
  }
  return out;
}

/**
 * Stops one agy process and the processes it started. Without force, agy gets
 * SIGTERM first and graceMs to exit; on Windows the tree is ended directly.
 */
async function stopProcessTree(pid, options = {}) {
  const platform = options.platform || process.platform;
  const exec = options.exec || execFileAsync;
  const kill = options.kill || ((target, signal) => process.kill(target, signal));
  const isAlive = options.isAlive || (platform === 'linux' ? isAliveLinux : isAliveGeneric);
  const graceMs = options.graceMs ?? 5000;
  if (platform === 'win32') {
    try {
      await exec('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { timeout: 10000, windowsHide: true });
    } catch {}
    const gone = await waitFor(() => !isAlive(pid), 4000);
    return { pid, ok: gone, method: 'taskkill' };
  }
  const tree = descendantsOf(pid, options.children || await childrenTable(platform, exec));
  const signal = (target, name) => {
    try { kill(target, name); } catch (err) { if (err?.code !== 'ESRCH') throw err; }
  };
  let method = 'term';
  if (!options.force) {
    signal(pid, 'SIGTERM');
    if (!(await waitFor(() => !isAlive(pid), graceMs))) method = 'kill';
  } else {
    method = 'kill';
  }
  if (method === 'kill') {
    for (const target of [pid, ...tree]) signal(target, 'SIGKILL');
  }
  // Commands agy left running (builds, servers) end with it.
  const leftovers = tree.filter(isAlive);
  if (leftovers.length) {
    leftovers.forEach(target => signal(target, 'SIGTERM'));
    await waitFor(() => leftovers.every(target => !isAlive(target)), 1500);
    leftovers.filter(isAlive).forEach(target => signal(target, 'SIGKILL'));
  }
  const gone = await waitFor(() => !isAlive(pid), 3000);
  return { pid, ok: gone, method, children: tree.length };
}

// ===== 续跑：新终端或后台 =====

function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`;
}

/** A command the user can paste into their own terminal, run from `cwd`. */
function agyCommandText(command, cwd, platform = process.platform) {
  if (!command) return '';
  if (!cwd) return command;
  if (platform === 'win32') return `Set-Location -LiteralPath '${String(cwd).replace(/'/g, "''")}'; ${command}`;
  return `cd ${shellQuote(cwd)} && ${command}`;
}

function resumeCommandText(sessionId, cwd, platform = process.platform) {
  return sessionId ? agyCommandText(`agy --conversation ${sessionId}`, cwd, platform) : '';
}

function findOnPath(binary, env = process.env) {
  for (const dir of String(env.PATH || '').split(path.delimiter).filter(Boolean)) {
    const full = path.join(dir, binary);
    try {
      if (fs.statSync(full).isFile()) return full;
    } catch {}
  }
  return null;
}

const LINUX_TERMINALS = [
  { bin: 'x-terminal-emulator', args: cmd => ['-e', 'bash', '-lc', cmd] },
  { bin: 'gnome-terminal', args: cmd => ['--', 'bash', '-lc', cmd] },
  { bin: 'konsole', args: cmd => ['-e', 'bash', '-lc', cmd] },
  { bin: 'xfce4-terminal', args: cmd => ['-x', 'bash', '-lc', cmd] },
  { bin: 'kitty', args: cmd => ['bash', '-lc', cmd] },
  { bin: 'alacritty', args: cmd => ['-e', 'bash', '-lc', cmd] },
  { bin: 'xterm', args: cmd => ['-e', 'bash', '-lc', cmd] }
];

/**
 * Opens a new terminal window that runs agy with the given arguments in cwd.
 * Returns how it was opened; with dryRun, only what it would run.
 */
async function openTerminal({ platform = process.platform, exe, args, cwd, env = process.env, exportEnv = null, stateDir, dryRun = false, spawnFn = spawn, exec = execFileAsync }) {
  if (platform === 'win32') {
    const comspec = env.ComSpec || env.COMSPEC || 'C:\\Windows\\System32\\cmd.exe';
    const runner = path.join(stateDir, 'resume', `open-${crypto.randomBytes(6).toString('hex')}.cmd`);
    const wrapper = /\.(cmd|bat)$/i.test(exe) ? 'call ' : '';
    // Values are read with delayed expansion, so & | % ^ in paths are never parsed.
    const script = [
      '@echo off',
      'chcp 65001 >nul',
      'setlocal EnableDelayedExpansion',
      'title agy',
      'cd /d "!AGY_RESUME_CWD!"',
      `${wrapper}"!AGY_RESUME_EXE!" ${args.map(a => (/^[\w.:=/-]+$/.test(a) ? a : '')).filter(Boolean).join(' ')}`,
      `del "%~f0" >nul 2>&1`
    ].join('\r\n') + '\r\n';
    const commandLine = `/d /s /c "start "agy" "${comspec}" /d /k "${runner}""`;
    if (dryRun) return { ok: true, terminal: 'cmd', runner, script, commandLine };
    fs.mkdirSync(path.dirname(runner), { recursive: true });
    fs.writeFileSync(runner, script, 'utf8');
    const child = spawnFn(comspec, [commandLine], {
      cwd,
      env: { ...env, AGY_RESUME_CWD: cwd, AGY_RESUME_EXE: exe },
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      windowsVerbatimArguments: true
    });
    child.on?.('error', () => {});
    child.unref?.();
    return { ok: true, terminal: 'cmd' };
  }
  // A new Terminal window starts from the login shell, not from this environment, so the
  // console's proxy is set again in the command itself.
  const exports = Object.entries(exportEnv || {})
    .filter(([key, value]) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(key) && typeof value === 'string' && value)
    .map(([key, value]) => `${key}=${shellQuote(value)}`);
  const command = `${exports.length ? `export ${exports.join(' ')}; ` : ''}cd ${shellQuote(cwd)} && ${[exe, ...args].map(shellQuote).join(' ')}`;
  if (platform === 'darwin') {
    const appleScript = `tell application "Terminal"\n  do script "${command.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"\n  activate\nend tell`;
    if (dryRun) return { ok: true, terminal: 'Terminal.app', command, appleScript };
    try {
      await exec('osascript', ['-e', appleScript], { timeout: 15000, env });
    } catch (err) {
      throw new CliAccountError('TERMINAL_FAILED', `无法打开 Terminal：${String(err?.stderr || err?.message || '').trim().slice(0, 160) || '请在系统设置里允许管理台控制 Terminal'}`, 502);
    }
    return { ok: true, terminal: 'Terminal.app' };
  }
  if (!env.DISPLAY && !env.WAYLAND_DISPLAY) {
    throw new CliAccountError('NO_TERMINAL', '当前环境没有图形桌面，无法打开新终端。请复制命令到终端里运行。', 409);
  }
  const shellCommand = `${command}; exec bash`;
  for (const candidate of LINUX_TERMINALS) {
    const full = findOnPath(candidate.bin, env);
    if (!full) continue;
    const termArgs = candidate.args(shellCommand);
    if (dryRun) return { ok: true, terminal: candidate.bin, command, args: termArgs };
    const child = spawnFn(full, termArgs, { cwd, env, detached: true, stdio: 'ignore' });
    child.on?.('error', () => {});
    child.unref?.();
    return { ok: true, terminal: candidate.bin };
  }
  throw new CliAccountError('NO_TERMINAL', '没有找到可用的终端程序。请复制命令到终端里运行。', 409);
}

/** Starts agy in the background with its output in logFile. */
function startBackground({ platform = process.platform, exe, args, cwd, env = process.env, logFile, spawnFn = spawn }) {
  if (platform === 'win32' && /\.(cmd|bat)$/i.test(exe)) {
    throw new CliAccountError('BACKGROUND_UNSUPPORTED', '没有找到 agy.exe，暂时只能在新终端里继续。', 409);
  }
  fs.mkdirSync(path.dirname(logFile), { recursive: true });
  const fd = fs.openSync(logFile, 'a', 0o600);
  try { fs.chmodSync(logFile, 0o600); } catch {}
  try {
    fs.writeSync(fd, `---- ${new Date().toISOString()} agy ${args.filter(a => !/\s/.test(a)).join(' ')} ----\n`);
    const child = spawnFn(exe, args, { cwd, env, detached: true, stdio: ['ignore', fd, fd], windowsHide: true });
    child.unref?.();
    return child;
  } finally {
    fs.closeSync(fd);
  }
}

// ===== 待续跑记录 =====

function createResumeStore(filePath, now) {
  function load() {
    let raw = null;
    try { raw = readJsonStrict(filePath, null); } catch { raw = null; }
    const data = raw && raw.version === RESUME_STORE_VERSION ? raw : { version: RESUME_STORE_VERSION, tickets: [], tasks: [] };
    data.tickets = Array.isArray(data.tickets) ? data.tickets : [];
    data.tasks = Array.isArray(data.tasks) ? data.tasks : [];
    return data;
  }
  function save(data) {
    const cutoff = now() - TICKET_TTL_MS;
    data.tickets = data.tickets.filter(t => (t.updatedAtMs || t.stoppedAtMs || 0) >= cutoff).slice(-MAX_TICKETS);
    const dropped = data.tasks.slice(0, Math.max(0, data.tasks.length - MAX_TASKS));
    data.tasks = data.tasks.slice(-MAX_TASKS);
    for (const task of dropped) {
      if (task.logFile) try { fs.unlinkSync(task.logFile); } catch {}
    }
    atomicWritePrivateJson(filePath, data);
    return data;
  }
  function update(mutator) {
    const data = load();
    const result = mutator(data);
    save(data);
    return result;
  }
  return { load, update };
}

// ===== 控制器 =====

function createProcessController(options = {}) {
  const manager = options.manager;
  const stateDir = options.stateDir || manager.stateDir;
  const agCliDir = options.agCliDir || manager.agCliDir;
  const platform = options.platform || process.platform;
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const log = typeof options.log === 'function' ? options.log : () => {};
  const notify = typeof options.notify === 'function' ? options.notify : () => {};
  const getSettings = typeof options.getSettings === 'function' ? options.getSettings : () => ({});
  const launcher = { terminal: openTerminal, background: startBackground, ...(options.launcher || {}) };
  const stopper = options.stopProcess || ((pid, opts) => stopProcessTree(pid, { ...opts, platform }));
  const store = createResumeStore(path.join(stateDir, 'cli-console-resume.json'), now);
  const logDir = path.join(stateDir, 'resume-logs');
  const cacheTtlMs = platform === 'win32' ? 4000 : 1500;
  const liveTasks = new Map();
  const workspaceOf = new Map();
  let cache = null;
  let collecting = null;
  let indexCache = null;
  let titleMap = null;

  const settings = () => {
    const raw = getSettings() || {};
    const minutes = Number(raw.stalledMinutes);
    return {
      stalledMs: (Number.isFinite(minutes) && minutes >= 1 ? minutes : 10) * 60000,
      prompt: typeof raw.continuePrompt === 'string' && raw.continuePrompt.trim() ? raw.continuePrompt.trim() : DEFAULT_CONTINUE_PROMPT
    };
  };

  async function listRaw() {
    if (typeof options.listProcesses === 'function') return normalizeProcessRows(await options.listProcesses());
    return listAgyProcesses({ platform, excludePids: manager.ownChildPids });
  }

  function readSessions() {
    if (typeof options.scanSessions === 'function') return options.scanSessions();
    try {
      return scanSessions({ agCliDir, nowMs: now() });
    } catch {
      return [];
    }
  }

  async function collect({ fresh = false } = {}) {
    if (!fresh && cache && now() - cache.at < cacheTtlMs) return cache.value;
    if (collecting) return collecting;
    collecting = (async () => {
      const [rows, sessions] = await Promise.all([listRaw(), Promise.resolve().then(readSessions)]);
      const registry = readProcessRegistry(stateDir);
      const matches = attachSessions(rows, sessions, { registry, platform });
      const { stalledMs } = settings();
      const nowMs = now();
      const tasks = store.load().tasks;
      const taskByPid = new Map(tasks.filter(t => t.status === 'running' && t.pid).map(t => [t.pid, t]));
      const childCount = new Map();
      for (const row of rows) if (row.parentAgyPid) childCount.set(row.parentAgyPid, (childCount.get(row.parentAgyPid) || 0) + 1);
      const processes = rows.filter(row => !row.parentAgyPid).map((row) => {
        const match = matches.get(row.pid) || null;
        const session = match?.session || null;
        const status = classifyProcess(row, session, { nowMs, stalledMs });
        const task = taskByPid.get(row.pid) || null;
        return {
          pid: row.pid,
          name: row.name,
          label: row.label,
          cwd: row.cwd || session?.cwd || null,
          startedAtMs: row.startedAtMs,
          kind: row.info.subcommand ? 'command' : (task ? 'background' : 'session'),
          taskId: task?.id || null,
          children: childCount.get(row.pid) || 0,
          state: status.state,
          stateLabel: status.label,
          detail: status.detail,
          activity: status.activity || null,
          mapping: match?.mapping || null,
          command: session && !row.info.subcommand ? resumeCommandText(session.sessionId, row.cwd || session.cwd, platform) : null,
          session: session ? {
            sessionId: session.sessionId,
            title: session.title || '',
            cwd: session.cwd || null,
            model: session.model || row.info.model || null,
            runStatus: session.runStatus || null,
            lastActiveMs: session.lastActiveMs || null,
            lastRequest: session.lastRequest || null
          } : null
        };
      });
      const value = { at: nowMs, processes, sessions };
      cache = { at: now(), value };
      return value;
    })().finally(() => { collecting = null; });
    return collecting;
  }

  function counts(processes) {
    const out = { total: processes.length, attention: 0 };
    for (const proc of processes) {
      out[proc.state] = (out[proc.state] || 0) + 1;
      if (ATTENTION_STATES.has(proc.state)) out.attention++;
    }
    return out;
  }

  function publicTicket(ticket) {
    return {
      id: ticket.id,
      sessionId: ticket.sessionId,
      title: ticket.title || '',
      cwd: ticket.cwd || null,
      state: ticket.state,
      interrupted: INTERRUPTED_STATES.has(ticket.state),
      reason: ticket.reason || '',
      stoppedAtMs: ticket.stoppedAtMs,
      command: resumeCommandText(ticket.sessionId, ticket.cwd, platform)
    };
  }

  function refreshTaskStatuses() {
    const running = store.load().tasks.filter(t => t.status === 'running' && !liveTasks.has(t.id));
    const ended = running.filter(t => !t.pid || !(platform === 'linux' ? isAliveLinux(t.pid) : isAliveGeneric(t.pid)));
    if (!ended.length) return;
    store.update((data) => {
      for (const task of data.tasks) {
        if (ended.some(t => t.id === task.id)) Object.assign(task, { status: 'done', endedAtMs: now(), exitCode: null });
      }
    });
  }

  async function snapshot({ fresh = false } = {}) {
    refreshTaskStatuses();
    const { processes, sessions } = await collect({ fresh });
    const data = store.load();
    const running = new Set(processes.map(p => p.session?.sessionId).filter(Boolean));
    const pending = data.tickets.filter(t => t.status === 'pending');
    const pendingIds = new Set(pending.map(t => t.sessionId).filter(Boolean));
    return {
      ok: true,
      checkedAt: now(),
      platform,
      processes,
      counts: counts(processes),
      tickets: pending.filter(t => !running.has(t.sessionId)).reverse().map(publicTicket),
      tasks: data.tasks.slice(-10).reverse().map(task => ({
        id: task.id,
        kind: task.kind || 'resume',
        sessionId: task.sessionId,
        title: task.title || '',
        cwd: task.cwd || null,
        status: task.status,
        startedAtMs: task.startedAtMs,
        endedAtMs: task.endedAtMs || null,
        exitCode: task.exitCode ?? null,
        pid: task.pid || null
      })),
      recent: sessions
        .filter(s => !s.isSubagent && !running.has(s.sessionId) && !pendingIds.has(s.sessionId))
        .slice(0, 8)
        .map(s => ({
          sessionId: s.sessionId,
          title: s.title,
          cwd: s.cwd,
          model: s.model,
          lastActiveMs: s.lastActiveMs,
          command: resumeCommandText(s.sessionId, s.cwd, platform)
        }))
    };
  }

  /**
   * Process counts for the sidebar, plus the processes that need attention so
   * the page can notify about each one once. A slightly old reading is fine.
   */
  /** Counts and the processes that need attention; `extraAlerts` adds alerts the caller knows about, such as a full context. */
  async function summary({ extraAlerts = null } = {}) {
    const { processes } = cache && now() - cache.at < 10000 ? cache.value : await collect();
    const alerts = processes
      .filter(proc => ATTENTION_STATES.has(proc.state))
      .slice(0, 6)
      .map(proc => ({
        pid: proc.pid,
        state: proc.state,
        sessionId: proc.session?.sessionId || null,
        title: proc.session?.title || (proc.cwd ? path.basename(proc.cwd) : '') || `PID ${proc.pid}`
      }));
    if (typeof extraAlerts === 'function') {
      try {
        for (const alert of extraAlerts(processes) || []) {
          if (alerts.length >= 8) break;
          if (!alerts.some(a => a.pid === alert.pid && a.state === alert.state)) alerts.push(alert);
        }
      } catch {}
    }
    return { ...counts(processes), alerts };
  }

  /**
   * Stops the given agy processes (all when pids is omitted). Each process with
   * a known session leaves a resume ticket behind.
   */
  async function stop({ pids = null, force = false, reason = '', graceMs } = {}) {
    const { processes } = await collect({ fresh: true });
    const wanted = pids === null ? processes : processes.filter(p => pids.map(Number).includes(p.pid));
    if (pids !== null && wanted.length !== new Set(pids.map(Number)).size) {
      const missing = pids.map(Number).filter(pid => !processes.some(p => p.pid === pid));
      if (missing.length && !wanted.length) throw new CliAccountError('PROCESS_NOT_FOUND', '这个进程已经不在运行了。', 404);
    }
    const stoppedAtMs = now();
    const results = await Promise.all(wanted.map(async (proc) => {
      try {
        const result = await stopper(proc.pid, { force, graceMs });
        return { ...result, proc };
      } catch (err) {
        return { pid: proc.pid, ok: false, error: err?.message || String(err), proc };
      }
    }));
    const tickets = store.update((data) => {
      const created = [];
      for (const result of results) {
        const proc = result.proc;
        if (!result.ok || !proc.session?.sessionId || proc.kind === 'command') continue;
        for (const old of data.tickets) {
          if (old.sessionId === proc.session.sessionId && old.status === 'pending') old.status = 'replaced';
        }
        const ticket = {
          id: crypto.randomUUID(),
          sessionId: proc.session.sessionId,
          title: proc.session.title || '',
          cwd: proc.cwd || proc.session.cwd || null,
          model: proc.session.model || null,
          state: proc.state,
          reason: String(reason || '').slice(0, 120),
          pid: proc.pid,
          stoppedAtMs,
          updatedAtMs: stoppedAtMs,
          status: 'pending'
        };
        data.tickets.push(ticket);
        created.push(ticket);
      }
      for (const result of results) {
        if (!result.ok) continue;
        for (const task of data.tasks) {
          if (task.status === 'running' && task.pid === result.pid) Object.assign(task, { status: 'stopped', endedAtMs: stoppedAtMs });
        }
      }
      return created;
    });
    cache = null;
    for (const result of results) {
      const name = result.proc.session?.title || result.proc.label;
      log({
        level: result.ok ? 'audit' : 'error',
        category: 'processes',
        action: force ? 'kill' : 'stop',
        message: result.ok ? `已停止 agy 进程 ${result.pid}（${name}）` : `未能停止 agy 进程 ${result.pid}（${name}）`,
        detail: result.error || reason || ''
      });
    }
    notify();
    return {
      ok: results.every(r => r.ok),
      stopped: results.filter(r => r.ok).map(r => ({ pid: r.pid, method: r.method, kind: r.proc.kind, label: r.proc.label, cwd: r.proc.cwd || null, command: r.proc.kind === 'command' ? agyCommandText(r.proc.label, r.proc.cwd, platform) : '' })),
      failed: results.filter(r => !r.ok).map(r => ({ pid: r.pid, error: r.error || '进程没有退出。' })),
      tickets: tickets.map(publicTicket)
    };
  }

  // Only a pending ticket can be resumed, so a second click does not open the session twice.
  function findTicket(data, { ticketId, sessionId }) {
    if (ticketId) return data.tickets.find(t => t.id === ticketId && t.status === 'pending') || null;
    return [...data.tickets].reverse().find(t => t.sessionId === sessionId && t.status === 'pending') || null;
  }

  function cwdFor(target) {
    const dir = target.cwd;
    try {
      if (dir && fs.statSync(dir).isDirectory()) return dir;
    } catch {}
    throw new CliAccountError('CWD_MISSING', `会话的工作目录不存在：${dir || '未知'}`, 409);
  }

  function agyEnv() {
    const env = { ...manager.agyEnv(), TERM: 'xterm-256color', COLORTERM: 'truecolor' };
    delete env.NO_COLOR;
    return env;
  }

  /** The console's proxy variables, repeated in commands that run in a new terminal window. */
  function networkExports() {
    try { return typeof manager.networkEnv === 'function' ? manager.networkEnv() || {} : {}; } catch { return {}; }
  }

  /** Starts `agy <args>` in the background with its output in a log file, and keeps a task row for it. */
  function startTask({ args, cwd, env = agyEnv(), title = '', sessionId = null, ticketId = null, kind = 'resume' }) {
    const taskId = crypto.randomUUID();
    const logFile = path.join(logDir, `${taskId}.log`);
    const child = launcher.background({ platform, exe: manager.agyPaths().real, args, cwd, env, logFile });
    const task = { id: taskId, kind, ticketId, sessionId, title, cwd, pid: child.pid || null, startedAtMs: now(), status: 'running', logFile };
    const name = title || (sessionId ? sessionId.slice(0, 8) : '后台任务');
    liveTasks.set(taskId, child);
    child.once?.('exit', (code, signal) => {
      liveTasks.delete(taskId);
      store.update((latest) => {
        const row = latest.tasks.find(t => t.id === taskId);
        if (row && row.status === 'running') Object.assign(row, { status: code === 0 ? 'done' : 'failed', exitCode: code, signal: signal || null, endedAtMs: now() });
      });
      log({ level: code === 0 ? 'info' : 'warn', category: 'processes', action: 'background_exit', message: `${kind === 'launch' ? '后台任务' : '后台续跑'}结束（${name}）：${code === 0 ? '已完成' : `退出码 ${code ?? signal}`}` });
      cache = null;
      notify();
    });
    child.once?.('error', () => {});
    return task;
  }

  /**
   * Continues a session: `terminal` reopens it in a new window, `background`
   * runs `agy --conversation <id> -p <prompt>` with its output in a log file.
   */
  async function resume({ ticketId = null, sessionId = null, mode = 'terminal', prompt = null } = {}) {
    if (!['terminal', 'background'].includes(mode)) throw new CliAccountError('INVALID_OPERATION', '续跑方式只能是 terminal 或 background。', 400);
    const data = store.load();
    let target = findTicket(data, { ticketId, sessionId });
    if (ticketId && !target) throw new CliAccountError('TICKET_NOT_FOUND', '这条待续跑记录已不存在。', 404);
    if (!target) {
      const id = String(sessionId || '').toLowerCase();
      if (!UUID_RE.test(id)) throw new CliAccountError('INVALID_SESSION_ID', '会话 ID 无效。', 400);
      // Any conversation on disk can be reopened, not only the recent ones.
      const session = (await collect()).sessions.find(s => s.sessionId === id) || sessionIndex().find(s => s.sessionId === id);
      if (!session) throw new CliAccountError('SESSION_NOT_FOUND', '找不到这个会话。', 404);
      target = { id: null, sessionId: id, title: session.title, cwd: session.cwd || workspaceFor(session), state: 'idle' };
    }
    if (!target.sessionId) throw new CliAccountError('SESSION_UNKNOWN', '这个进程没有对应的会话，无法续跑。', 409);
    const { processes } = await collect({ fresh: true });
    if (processes.some(p => p.session?.sessionId === target.sessionId && p.session && p.mapping !== 'guess')) {
      throw new CliAccountError('SESSION_RUNNING', '这个会话已经在运行。', 409);
    }
    const cwd = cwdFor(target);
    const env = agyEnv();
    let task = null;
    if (mode === 'terminal') {
      await launcher.terminal({ platform, exe: manager.agyPaths().launch, args: ['--conversation', target.sessionId], cwd, env, exportEnv: networkExports(), stateDir });
    } else {
      const text = typeof prompt === 'string' && prompt.trim() ? prompt.trim().slice(0, 2000) : settings().prompt;
      task = startTask({ args: ['--conversation', target.sessionId, '-p', text], cwd, env, title: target.title || '', sessionId: target.sessionId, ticketId: target.id, kind: 'resume' });
    }
    store.update((latest) => {
      if (task) latest.tasks.push(task);
      for (const row of latest.tickets) {
        if (row.status === 'pending' && row.sessionId === target.sessionId) Object.assign(row, { status: 'resumed', mode, updatedAtMs: now(), taskId: task?.id || null });
      }
    });
    cache = null;
    log({
      level: 'audit',
      category: 'processes',
      action: `resume_${mode}`,
      message: `${mode === 'terminal' ? '已在新终端打开' : '已在后台继续'}会话 ${target.title || target.sessionId.slice(0, 8)}`
    });
    notify();
    return { ok: true, mode, sessionId: target.sessionId, taskId: task?.id || null, command: resumeCommandText(target.sessionId, cwd, platform) };
  }

  /** Resumes tickets one after another; failures are reported, not thrown. */
  async function resumeMany(tickets, mode) {
    const results = [];
    for (const ticket of tickets) {
      if (mode === 'background' && !INTERRUPTED_STATES.has(ticket.state)) {
        results.push({ ticketId: ticket.id, ok: false, skipped: true, reason: '这个会话当时在等待输入，没有需要接着做的任务。', command: ticket.command });
        continue;
      }
      try {
        const out = await resume({ ticketId: ticket.id, mode });
        results.push({ ticketId: ticket.id, ok: true, taskId: out.taskId, command: out.command });
      } catch (err) {
        results.push({ ticketId: ticket.id, ok: false, reason: err?.message || '续跑没有成功。', command: ticket.command });
      }
      if (mode === 'terminal') await sleep(250);
    }
    return results;
  }

  function dismiss(ticketId) {
    const found = store.update((data) => {
      const ticket = data.tickets.find(t => t.id === ticketId && t.status === 'pending');
      if (ticket) Object.assign(ticket, { status: 'dismissed', updatedAtMs: now() });
      return Boolean(ticket);
    });
    if (!found) throw new CliAccountError('TICKET_NOT_FOUND', '这条待续跑记录已不存在。', 404);
    notify();
    return { ok: true };
  }

  function taskLog(taskId, maxBytes = 64 * 1024) {
    const task = store.load().tasks.find(t => t.id === taskId);
    if (!task) throw new CliAccountError('TASK_NOT_FOUND', '找不到这个后台任务。', 404);
    let text = '';
    try {
      const stat = fs.statSync(task.logFile);
      const length = Math.min(stat.size, maxBytes);
      const fd = fs.openSync(task.logFile, 'r');
      try {
        const buffer = Buffer.alloc(length);
        fs.readSync(fd, buffer, 0, length, stat.size - length);
        text = buffer.toString('utf8');
      } finally {
        fs.closeSync(fd);
      }
    } catch {}
    return { ok: true, id: task.id, status: task.status, exitCode: task.exitCode ?? null, text: text.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '') };
  }

  async function stopTask(taskId) {
    const task = store.load().tasks.find(t => t.id === taskId);
    if (!task) throw new CliAccountError('TASK_NOT_FOUND', '找不到这个后台任务。', 404);
    if (task.status !== 'running' || !task.pid) return { ok: true, status: task.status };
    const result = await stopper(task.pid, { force: false });
    store.update((data) => {
      const row = data.tasks.find(t => t.id === taskId);
      if (row && row.status === 'running') Object.assign(row, { status: 'stopped', endedAtMs: now() });
    });
    cache = null;
    log({ level: 'audit', category: 'processes', action: 'background_stop', message: `已停止${task.kind === 'launch' ? '后台任务' : '后台续跑'}（${task.title || String(task.sessionId || '').slice(0, 8) || '后台任务'}）` });
    notify();
    return { ok: result.ok, status: 'stopped' };
  }

  // ----- 会话列表与详情 -----

  function sessionIndex() {
    if (indexCache && now() - indexCache.at < 5000) return indexCache.rows;
    let rows = [];
    try {
      rows = typeof options.sessionIndex === 'function' ? options.sessionIndex() : buildSessionIndex(agCliDir);
    } catch {
      rows = [];
    }
    indexCache = { at: now(), rows };
    return rows;
  }

  /** A session's title from agy's metadata, for usage rows. */
  function sessionTitle(id) {
    const rows = sessionIndex();
    if (!titleMap || titleMap.rows !== rows) titleMap = { rows, map: new Map(rows.map(r => [r.sessionId, r.title])) };
    return titleMap.map.get(String(id || '').toLowerCase()) || '';
  }

  function transcriptOf(id) {
    return typeof options.transcriptPath === 'function' ? options.transcriptPath(id) : transcriptPathOf(agCliDir, id);
  }

  function workspaceFor(row) {
    if (row.cwd) return row.cwd;
    if (workspaceOf.has(row.sessionId)) return workspaceOf.get(row.sessionId);
    let dir = null;
    try { dir = extractWorkspaceFromTranscriptFile(transcriptOf(row.sessionId)) || null; } catch {}
    workspaceOf.set(row.sessionId, dir);
    return dir;
  }

  function liveProcessView(proc) {
    return proc ? { pid: proc.pid, state: proc.state, stateLabel: proc.stateLabel, detail: proc.detail, activity: proc.activity, mapping: proc.mapping } : null;
  }

  /** Conversations for the sessions page: filtered, one page at a time, with their transcript ends read for that page only. */
  async function listSessions({ query = '', filter = 'all', cwd = '', offset = 0, limit = 50, subagents = false } = {}) {
    const { processes } = await collect();
    const live = new Map();
    for (const proc of processes) if (proc.session?.sessionId && proc.mapping !== 'guess') live.set(proc.session.sessionId, proc);
    for (const proc of processes) if (proc.session?.sessionId && !live.has(proc.session.sessionId)) live.set(proc.session.sessionId, proc);
    const pending = new Map(store.load().tickets.filter(t => t.status === 'pending').map(t => [t.sessionId, t]));
    let rows = sessionIndex();
    if (!subagents) rows = rows.filter(row => !row.isSubagent);
    const folderCounts = new Map();
    for (const row of rows) if (row.cwd) folderCounts.set(row.cwd, (folderCounts.get(row.cwd) || 0) + 1);
    const text = String(query || '').trim().toLowerCase().slice(0, 200);
    if (text) rows = rows.filter(row => row.sessionId.startsWith(text) || row.title.toLowerCase().includes(text) || String(row.cwd || '').toLowerCase().includes(text));
    if (cwd) rows = rows.filter(row => samePath(row.cwd, cwd, platform));
    if (filter === 'running') rows = rows.filter(row => live.has(row.sessionId));
    else if (filter === 'pending') rows = rows.filter(row => pending.has(row.sessionId));
    const start = Math.max(0, Number.parseInt(offset, 10) || 0);
    const size = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 50));
    const items = rows.slice(start, start + size).map((row) => {
      const tail = readTranscriptTail(transcriptOf(row.sessionId));
      const dir = workspaceFor(row);
      const ticket = pending.get(row.sessionId) || null;
      return {
        sessionId: row.sessionId,
        title: row.title,
        cwd: dir,
        runStatus: row.runStatus,
        isSubagent: row.isSubagent,
        stepCount: row.stepCount,
        lastActiveMs: Math.max(row.lastActiveMs || 0, tail.exists ? tail.lastStepAtMs : 0) || null,
        model: tail.model,
        lastRequest: tail.lastRequest,
        lastError: tail.lastError,
        process: liveProcessView(live.get(row.sessionId)),
        ticketId: ticket?.id || null,
        command: resumeCommandText(row.sessionId, dir, platform)
      };
    });
    return {
      ok: true,
      total: rows.length,
      offset: start,
      limit: size,
      items,
      folders: [...folderCounts].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([dir, count]) => ({ cwd: dir, count })),
      counts: { running: live.size, pending: pending.size }
    };
  }

  /** One conversation: its details, the steps at its end, and what can be done with it. */
  async function sessionDetail(sessionId, { limit = 80 } = {}) {
    const id = String(sessionId || '').toLowerCase();
    if (!UUID_RE.test(id)) throw new CliAccountError('INVALID_SESSION_ID', '会话 ID 无效。', 400);
    const row = sessionIndex().find(r => r.sessionId === id) || null;
    const file = transcriptOf(id);
    const records = readTranscriptSteps(file, { limit: Math.min(200, Math.max(10, Number(limit) || 80)) });
    if (!row && !records.exists) throw new CliAccountError('SESSION_NOT_FOUND', '找不到这个会话。', 404);
    const tail = readTranscriptTail(file);
    const dir = workspaceFor(row || { sessionId: id, cwd: null });
    const { processes } = await collect();
    const proc = processes.find(p => p.session?.sessionId === id) || null;
    const ticket = store.load().tickets.find(t => t.status === 'pending' && t.sessionId === id) || null;
    return {
      ok: true,
      session: {
        sessionId: id,
        title: row?.title || '',
        cwd: dir,
        cwdExists: Boolean(dir) && (() => { try { return fs.statSync(dir).isDirectory(); } catch { return false; } })(),
        runStatus: row?.runStatus || null,
        isSubagent: Boolean(row?.isSubagent),
        parentSessionId: row?.parentSessionId || null,
        stepCount: row?.stepCount || null,
        lastActiveMs: Math.max(row?.lastActiveMs || 0, tail.exists ? tail.lastStepAtMs : 0) || null,
        model: tail.model,
        lastRequest: tail.lastRequest,
        lastError: tail.lastError
      },
      process: liveProcessView(proc),
      ticket: ticket ? publicTicket(ticket) : null,
      steps: records.steps,
      truncated: records.truncated,
      pendingTool: records.pendingTool,
      command: resumeCommandText(id, dir, platform)
    };
  }

  /** Folders agy worked in recently and that still exist: suggestions for a new task. */
  function recentFolders(max = 12) {
    const out = [];
    const seen = new Set();
    for (const row of sessionIndex()) {
      const dir = row.cwd;
      const key = dir && (platform === 'win32' || platform === 'darwin' ? dir.toLowerCase() : dir);
      if (!dir || seen.has(key)) continue;
      seen.add(key);
      try { if (!fs.statSync(dir).isDirectory()) continue; } catch { continue; }
      out.push({ cwd: dir, lastActiveMs: row.lastActiveMs || null });
      if (out.length >= max) break;
    }
    return { ok: true, folders: out, home: os.homedir() };
  }

  function launchDir(raw) {
    let dir = typeof raw === 'string' ? raw.trim() : '';
    if (dir === '~' || dir.startsWith('~/') || dir.startsWith('~\\')) dir = path.join(os.homedir(), dir.slice(1));
    if (!dir || !path.isAbsolute(dir)) throw new CliAccountError('CWD_INVALID', '请填写完整的目录路径，例如 /home/me/project 或 D:\\work\\project。', 400);
    try {
      if (fs.statSync(dir).isDirectory()) return path.resolve(dir);
    } catch {}
    throw new CliAccountError('CWD_MISSING', `目录不存在：${dir}`, 400);
  }

  /**
   * Starts agy in a folder: `terminal` opens an interactive agy in a new window,
   * `background` runs `agy -p <prompt>` with its output in a log file.
   */
  async function launch({ cwd: rawDir, prompt = '', mode = 'terminal' } = {}) {
    if (!['terminal', 'background'].includes(mode)) throw new CliAccountError('INVALID_OPERATION', '运行方式只能是 terminal 或 background。', 400);
    const dir = launchDir(rawDir);
    const text = typeof prompt === 'string' ? prompt.trim() : '';
    if (text.length > 4000) throw new CliAccountError('INVALID_OPERATION', '要做的事不能超过 4000 个字符。', 400);
    if (mode === 'background' && !text) throw new CliAccountError('INVALID_OPERATION', '在后台运行需要写明要做的事。', 400);
    const env = agyEnv();
    let task = null;
    if (mode === 'terminal') {
      await launcher.terminal({ platform, exe: manager.agyPaths().launch, args: [], cwd: dir, env, exportEnv: networkExports(), stateDir });
    } else {
      task = startTask({ args: ['-p', text], cwd: dir, env, title: text.replace(/\s+/g, ' ').slice(0, 60), kind: 'launch' });
      store.update((latest) => { latest.tasks.push(task); });
    }
    cache = null;
    log({
      level: 'audit',
      category: 'processes',
      action: `launch_${mode}`,
      message: mode === 'terminal' ? `已在新终端打开 agy（${dir}）` : `已在后台开始任务：${task.title}`,
      detail: dir
    });
    notify();
    return { ok: true, mode, cwd: dir, taskId: task?.id || null, command: agyCommandText('agy', dir, platform) };
  }

  return {
    snapshot,
    summary,
    stop,
    resume,
    resumeMany,
    dismiss,
    taskLog,
    stopTask,
    listSessions,
    sessionDetail,
    recentFolders,
    launch,
    sessionTitle,
    transcriptOf,
    invalidate() { cache = null; indexCache = null; }
  };
}

module.exports = {
  DEFAULT_CONTINUE_PROMPT,
  INTERRUPTED_STATES,
  isAgyProcessName,
  describeAgyArgs,
  splitWindowsCommandLine,
  parseEtime,
  listAgyProcesses,
  normalizeProcessRows,
  readPresence,
  readTranscriptTail,
  readTranscriptSteps,
  scanSessions,
  buildSessionIndex,
  attachSessions,
  classifyProcess,
  descendantsOf,
  stopProcessTree,
  agyCommandText,
  resumeCommandText,
  openTerminal,
  startBackground,
  createProcessController
};
