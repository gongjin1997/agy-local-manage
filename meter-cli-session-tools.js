'use strict';

/**
 * What a conversation did with its tools: the files it read and changed, what it
 * searched and looked up, and the commands it ran with their results.
 *
 * Read from the conversation's transcript when its details are opened, kept for a few
 * conversations and read further as agy appends to it. A planner step asks for tools and
 * each result step after it answers one call, in order. A step stays open until the next
 * planner or user step, so its calls can still get their results; open calls are shown
 * as running while the conversation's agy is alive.
 */

const fs = require('fs');

const READ_CHUNK_BYTES = 1 << 20;
const MAX_SESSIONS = 6;
const MAX_FILES = 500;
const MAX_COMMANDS = 300;
const MAX_LOOKUPS = 80;
const MAX_LINE_CHARS = 4 * 1024 * 1024;
const COMMAND_CHARS = 600;
const OUTPUT_CHARS = 900;
const SLOW_COMMAND_SEC = 10;
const MAX_TOOL_SEC = 6 * 3600;

const READ_TOOLS = new Set(['read_file', 'view_file', 'view_file_outline', 'view_code_item', 'read', 'read_image', 'view_image']);
const WRITE_TOOLS = new Set(['write_to_file', 'write_file', 'edit_file', 'replace_file_content', 'multi_replace_file_content', 'write', 'edit', 'str_replace_editor']);
const SEARCH_TOOLS = new Set(['grep_search', 'find_by_name', 'list_dir', 'codebase_search', 'grep', 'glob']);
const COMMAND_TOOLS = new Set(['run_command', 'execute_command', 'run_shell_command', 'bash', 'powershell', 'pwsh']);
const WEB_TOOLS = new Set(['search_web', 'read_url_content', 'web_search', 'fetch_url']);
const PATH_KEYS = ['AbsolutePath', 'TargetFile', 'File', 'FilePath', 'Path', 'file_path', 'filePath', 'path'];
const WHERE_KEYS = ['SearchPath', 'SearchDirectory', 'DirectoryPath', 'Directory', 'path', 'Path'];
const QUERY_KEYS = ['Query', 'query', 'Pattern', 'pattern', 'Url', 'url'];
const SEARCH_KINDS = {
  grep_search: '搜索内容',
  grep: '搜索内容',
  codebase_search: '搜索代码',
  find_by_name: '查找文件',
  glob: '查找文件',
  list_dir: '查看目录',
  search_web: '搜索网页',
  web_search: '搜索网页',
  read_url_content: '读取网页',
  fetch_url: '读取网页'
};
const SKIP_WORDS = new Set(['sudo', 'env', 'time', 'nohup', 'exec', 'command', 'call', 'start', '&', '(', '{']);
const SETUP_PROGRAMS = new Set(['cd', 'pushd', 'popd', 'export', 'set', 'setlocal', 'source', '.', 'unset', 'echo', 'true', 'clear', 'cls']);

// Credentials that commands carry on the command line, masked before they leave the server.
const SECRET_PATTERNS = [
  [/\b(Bearer|Basic|token)(\s+)[A-Za-z0-9._~+/=-]{12,}/gi, '$1$2***'],
  [/([?&](?:access_token|token|key|api_key|apikey|password|secret|sig|signature)=)[^&\s'"]+/gi, '$1***'],
  [/\b([A-Za-z_][A-Za-z0-9_]*(?:TOKEN|SECRET|PASSWORD|PASSWD|API_KEY|APIKEY|ACCESS_KEY|PRIVATE_KEY|CREDENTIALS?)[A-Za-z0-9_]*\s*=\s*)("[^"]*"|'[^']*'|\S+)/gi, '$1***'],
  [/(--?(?:password|passwd|token|api-key|apikey|secret|auth)[= ])("[^"]*"|'[^']*'|\S+)/gi, '$1***'],
  [/(\/\/[^/\s:@'"]+:)[^@\s/'"]+@/g, '$1***@'],
  [/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{30,}|xox[abpr]-[A-Za-z0-9-]{10,}|ya29\.[A-Za-z0-9._-]{20,})/g, '***']
];

function maskSecrets(text) {
  let out = String(text || '');
  for (const [re, replacement] of SECRET_PATTERNS) out = out.replace(re, replacement);
  return out;
}

/** agy writes some string arguments JSON-encoded a second time ("\"src/a.ts\""). */
function unwrap(value) {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (trimmed.length >= 2 && trimmed[0] === '"' && trimmed[trimmed.length - 1] === '"') {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === 'string') return parsed;
    } catch {}
    return trimmed.slice(1, -1);
  }
  return value;
}

function toolArgs(call) {
  let args = call?.args ?? call?.arguments ?? call?.function?.arguments ?? {};
  if (typeof args === 'string') {
    try { args = JSON.parse(args); } catch { args = {}; }
  }
  return args && typeof args === 'object' && !Array.isArray(args) ? args : {};
}

function pick(args, keys) {
  for (const key of keys) {
    const value = unwrap(args[key]);
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function lineCount(raw) {
  const text = String(unwrap(raw) ?? '');
  if (!text) return 0;
  let n = 0;
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) n++;
  return text.endsWith('\n') ? n : n + 1;
}

/** Lines an edit adds and removes, from its arguments. */
function editLines(name, args) {
  if (name === 'write_to_file' || name === 'write_file' || name === 'write') {
    return { added: lineCount(args.CodeContent ?? args.Content ?? args.content), removed: 0 };
  }
  let chunks = unwrap(args.ReplacementChunks);
  if (typeof chunks === 'string') {
    try { chunks = JSON.parse(chunks); } catch { chunks = null; }
  }
  if (Array.isArray(chunks)) {
    let added = 0;
    let removed = 0;
    for (const chunk of chunks) {
      added += lineCount(chunk?.ReplacementContent ?? chunk?.replacement);
      removed += lineCount(chunk?.TargetContent ?? chunk?.target);
    }
    return { added, removed };
  }
  return {
    added: lineCount(args.ReplacementContent ?? args.Replacement ?? args.new_string ?? args.CodeEdit ?? args.Content),
    removed: lineCount(args.TargetContent ?? args.Target ?? args.old_string)
  };
}

/** The program a command runs, past `cd dir &&`, environment assignments and `sudo`. */
function programOf(command) {
  const segments = String(command || '').split(/&&|\|\||;|\r?\n/);
  let fallback = '';
  for (const segment of segments) {
    const first = segment.split('|')[0];
    for (const word of first.trim().split(/\s+/)) {
      if (!word || SKIP_WORDS.has(word) || /^[A-Za-z_][A-Za-z0-9_]*=/.test(word)) continue;
      const base = word.replace(/^["'(]+|["');]+$/g, '').split(/[\\/]/).pop() || word;
      const name = base.replace(/\.(?:exe|cmd|bat|ps1)$/i, '').toLowerCase().slice(0, 32);
      if (!fallback) fallback = name;
      if (!SETUP_PROGRAMS.has(name)) return name;
      break;
    }
  }
  return fallback;
}

function contentText(value) {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(part => (typeof part === 'string' ? part : part?.text || '')).filter(Boolean).join('\n');
  if (value && typeof value === 'object' && typeof value.text === 'string') return value.text;
  return '';
}

function tidy(text, max) {
  const clean = String(text || '')
    .replace(/data:[\w/+.-]+;base64,[A-Za-z0-9+/=]{16,}/g, '[图片]')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

function errorText(obj) {
  const pickText = (value) => {
    if (!value) return '';
    if (typeof value === 'string') return value;
    if (typeof value === 'object') return String(value.message || value.status || value.code || JSON.stringify(value));
    return '';
  };
  const direct = pickText(obj.error) || pickText(obj.error_message) || pickText(obj.errorMessage);
  if (direct) return direct;
  const status = String(obj.status || '').toUpperCase();
  if (status === 'ERROR' || status === 'FAILED') return pickText(obj.message) || '出错';
  if (status === 'CANCELED' || status === 'CANCELLED') return '已取消';
  return '';
}

function timeOf(obj) {
  const ms = Date.parse(obj.created_at || obj.timestamp || '');
  return Number.isFinite(ms) ? ms : null;
}

function stepOf(obj) {
  const raw = obj.step_index ?? obj.stepIndex;
  const n = Number(raw);
  return raw !== undefined && raw !== null && raw !== '' && Number.isInteger(n) && n >= 0 ? n : null;
}

function lineKind(obj) {
  const type = String(obj.type || '');
  if (type === 'USER_INPUT' || type === 'user_input' || obj.role === 'user') return 'user';
  if (Array.isArray(obj.tool_calls)) return 'calls';
  if (type === 'PLANNER_RESPONSE' || type === 'MODEL_RESPONSE') return 'reply';
  if (type === 'GENERIC' || type === 'TOOL_RESULT' || obj.source === 'TOOL_RESULT') return 'result';
  return null;
}

/** Times, exit code and output of one tool result step. */
function resultOf(obj) {
  const text = contentText(obj.content ?? obj.output);
  const created = text.match(/^Created At:\s*(\S+)/m);
  const completed = text.match(/^Completed At:\s*(\S+)/m);
  const body = text.replace(/^(?:Created|Completed) At:.*(?:\n|$)/gm, '');
  const exit = body.match(/exited with (?:exit )?code[:\s]+(-?\d+)|exit (?:code|status)[:\s]+(-?\d+)/i);
  const createdMs = created ? Date.parse(created[1]) : NaN;
  const completedMs = completed ? Date.parse(completed[1]) : NaN;
  return {
    atMs: timeOf(obj),
    createdMs: Number.isFinite(createdMs) ? createdMs : null,
    completedMs: Number.isFinite(completedMs) ? completedMs : null,
    exitCode: exit ? Number(exit[1] ?? exit[2]) : null,
    error: tidy(errorText(obj), 300),
    background: /background command|running in (?:the )?background|still running/i.test(body.slice(0, 2000)),
    output: tidy(body, OUTPUT_CHARS * 2)
  };
}

function durationSec(call, result) {
  if (!result) return null;
  let ms = null;
  if (result.createdMs !== null && result.completedMs !== null) ms = result.completedMs - result.createdMs;
  else if (call.atMs !== null && (result.completedMs ?? result.atMs) !== null) ms = (result.completedMs ?? result.atMs) - call.atMs;
  if (ms === null || !Number.isFinite(ms) || ms < 0 || ms > MAX_TOOL_SEC * 1000) return null;
  return Math.round(ms / 100) / 10;
}

function emptyTotals() {
  return { tools: 0, toolSec: 0, reads: 0, writes: 0, searches: 0, web: 0, commands: 0, failed: 0, slow: 0, background: 0, added: 0, removed: 0 };
}

function fileKey(filePath) {
  const norm = filePath.replace(/\\/g, '/');
  return /^[A-Za-z]:\//.test(norm) ? norm.toLowerCase() : norm;
}

/** Adds one tool call and its result, if it has one, to a summary. */
function addCall(sink, call, result, { open = false } = {}) {
  const { name, args, atMs, step } = call;
  const totals = sink.totals;
  totals.tools += 1;
  const sec = durationSec(call, result);
  if (sec !== null) totals.toolSec += sec;
  const failed = Boolean(result && (result.error || (result.exitCode !== null && result.exitCode !== 0)));

  if (COMMAND_TOOLS.has(name)) {
    const raw = pick(args, ['CommandLine', 'command', 'cmd', 'Command']);
    if (!raw) return;
    const waitMs = Number(unwrap(args.WaitMsBeforeAsync));
    const daemon = unwrap(args.IsDaemon ?? args.run_in_background);
    const background = Boolean(result?.background) || daemon === true || daemon === 'true';
    const status = result
      ? (failed ? 'failed' : (background ? 'background' : 'ok'))
      : (open ? 'open' : 'noresult');
    const command = {
      step,
      atMs,
      command: tidy(maskSecrets(raw), COMMAND_CHARS),
      program: programOf(raw),
      cwd: pick(args, ['Cwd', 'cwd', 'WorkingDirectory', 'workdir']) || null,
      durationSec: sec,
      exitCode: result ? result.exitCode : null,
      status,
      slow: sec !== null && sec >= SLOW_COMMAND_SEC,
      quickAsync: Number.isFinite(waitMs) && waitMs > 0 && waitMs <= 600,
      error: result?.error ? maskSecrets(result.error) : '',
      output: result?.output ? tidy(maskSecrets(result.output), OUTPUT_CHARS) : ''
    };
    sink.commands.push(command);
    if (sink.commands.length > MAX_COMMANDS) sink.commands.splice(0, sink.commands.length - MAX_COMMANDS);
    totals.commands += 1;
    if (status === 'failed') totals.failed += 1;
    if (status === 'background') totals.background += 1;
    if (command.slow) totals.slow += 1;
    return;
  }

  if (SEARCH_TOOLS.has(name) || WEB_TOOLS.has(name)) {
    const web = WEB_TOOLS.has(name);
    if (web) totals.web += 1;
    else totals.searches += 1;
    const query = pick(args, QUERY_KEYS);
    const where = web ? '' : pick(args, WHERE_KEYS);
    if (!query && !where) return;
    sink.lookups.push({ step, atMs, kind: SEARCH_KINDS[name] || name, web, query: tidy(maskSecrets(query), 200), where: where.slice(0, 400), failed });
    if (sink.lookups.length > MAX_LOOKUPS) sink.lookups.splice(0, sink.lookups.length - MAX_LOOKUPS);
    return;
  }

  const write = WRITE_TOOLS.has(name);
  if (!write && !READ_TOOLS.has(name)) return;
  const filePath = pick(args, PATH_KEYS);
  if (!filePath) return;
  const key = fileKey(filePath);
  let rec = sink.files.get(key);
  if (!rec) {
    rec = { path: filePath.slice(0, 600), reads: 0, writes: 0, added: 0, removed: 0, failed: 0, firstAtMs: atMs, lastAtMs: atMs, lastStep: step, created: false };
  } else if (sink.copyOnWrite) {
    rec = { ...rec };
  }
  sink.files.delete(key);
  sink.files.set(key, rec);
  if (write) {
    const lines = editLines(name, args);
    rec.writes += 1;
    rec.added += lines.added;
    rec.removed += lines.removed;
    if ((name === 'write_to_file' || name === 'write_file' || name === 'write') && rec.reads === 0 && rec.writes === 1) rec.created = true;
    totals.writes += 1;
    totals.added += lines.added;
    totals.removed += lines.removed;
  } else {
    rec.reads += 1;
    totals.reads += 1;
  }
  if (failed) rec.failed += 1;
  if (atMs !== null && (rec.lastAtMs === null || atMs >= rec.lastAtMs)) {
    rec.lastAtMs = atMs;
    rec.lastStep = step;
  }
  if (sink.files.size > MAX_FILES) sink.files.delete(sink.files.keys().next().value);
}

function addStep(sink, open, options) {
  open.calls.forEach((call, i) => addCall(sink, call, open.results[i] || null, options));
}

function createState(file) {
  return { file, size: 0, mtimeMs: 0, offset: 0, open: null, files: new Map(), commands: [], lookups: [], totals: emptyTotals(), lastAtMs: null };
}

function closeOpen(st) {
  if (!st.open) return;
  addStep(st, st.open, { open: false });
  st.open = null;
}

function takeLine(st, line) {
  if (!line || line.length > MAX_LINE_CHARS) return;
  // Only steps that ask for tools, answer them or start a new turn matter here.
  if (!line.includes('"tool_calls"') && !line.includes('GENERIC') && !line.includes('TOOL_RESULT') && !line.includes('USER_INPUT') && !line.includes('user_input')) return;
  let obj;
  try {
    obj = JSON.parse(line.charCodeAt(0) === 0xFEFF ? line.slice(1) : line);
  } catch {
    return;
  }
  if (!obj || typeof obj !== 'object') return;
  const kind = lineKind(obj);
  if (!kind) return;
  const atMs = timeOf(obj);
  if (atMs !== null) st.lastAtMs = atMs;
  if (kind === 'user') {
    closeOpen(st);
    return;
  }
  if (kind === 'calls') {
    const step = stepOf(obj);
    const calls = obj.tool_calls
      .filter(call => call && (call.name || call.function?.name))
      .slice(0, 64)
      .map(call => ({ name: String(call.name || call.function.name).slice(0, 80), args: toolArgs(call), atMs, step }));
    // agy can write a step again when it finishes streaming: the later copy replaces the earlier one.
    if (st.open && step !== null && st.open.step === step) {
      st.open.calls = calls;
      return;
    }
    closeOpen(st);
    if (calls.length) st.open = { step, atMs, calls, results: [] };
    return;
  }
  if (kind === 'reply') {
    closeOpen(st);
    return;
  }
  if (kind === 'result' && st.open && st.open.results.length < st.open.calls.length) {
    st.open.results.push(resultOf(obj));
  }
}

async function readAppended(st, size) {
  const handle = await fs.promises.open(st.file, 'r');
  try {
    if (st.offset > 0) {
      // The file must still end a line where the last read stopped; otherwise it was rewritten.
      const probe = Buffer.alloc(1);
      const { bytesRead } = await handle.read(probe, 0, 1, st.offset - 1);
      if (bytesRead !== 1 || probe[0] !== 0x0a) Object.assign(st, createState(st.file));
    }
    const buf = Buffer.alloc(Math.min(READ_CHUNK_BYTES, Math.max(1, size - st.offset)));
    let pos = st.offset;
    let parts = [];
    let lastNewlineAt = st.offset;
    while (pos < size) {
      const { bytesRead } = await handle.read(buf, 0, Math.min(buf.length, size - pos), pos);
      if (bytesRead <= 0) break;
      const chunk = buf.subarray(0, bytesRead);
      let start = 0;
      let nl = chunk.indexOf(0x0a, start);
      while (nl !== -1) {
        parts.push(Buffer.from(chunk.subarray(start, nl)));
        takeLine(st, Buffer.concat(parts).toString('utf8').replace(/\r$/, ''));
        parts = [];
        start = nl + 1;
        lastNewlineAt = pos + nl + 1;
        nl = chunk.indexOf(0x0a, start);
      }
      if (start < bytesRead) parts.push(Buffer.from(chunk.subarray(start)));
      pos += bytesRead;
    }
    // The unfinished last line is read again next time, when agy has finished writing it.
    st.offset = lastNewlineAt;
  } finally {
    await handle.close();
  }
}

function publicView(st, { live = false, commandLimit = 150 } = {}) {
  let sink = st;
  if (st.open) {
    // The open step is added to a copy, so later results can still complete it.
    sink = { files: new Map(st.files), commands: st.commands.slice(), lookups: st.lookups.slice(), totals: { ...st.totals }, copyOnWrite: true };
    addStep(sink, st.open, { open: live });
  }
  const files = [...sink.files.values()].sort((a, b) => (b.lastAtMs ?? 0) - (a.lastAtMs ?? 0));
  const commands = sink.commands.slice(-Math.max(1, commandLimit)).reverse();
  const totals = { ...sink.totals, toolSec: Math.round(sink.totals.toolSec * 10) / 10, files: sink.files.size, changedFiles: files.filter(f => f.writes > 0).length };
  const programs = new Map();
  for (const c of sink.commands) if (c.program) programs.set(c.program, (programs.get(c.program) || 0) + 1);
  return {
    totals,
    files,
    commands,
    commandsShown: commands.length,
    lookups: sink.lookups.slice().reverse(),
    programs: [...programs].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([program, count]) => ({ program, count })),
    lastAtMs: st.lastAtMs
  };
}

/**
 * Keeps the tool summaries of the conversations opened last.
 * `transcriptPath(id)` gives the transcript of a conversation.
 */
function createSessionTools(options = {}) {
  const transcriptPath = options.transcriptPath;
  const maxSessions = options.maxSessions || MAX_SESSIONS;
  const states = new Map();
  const inFlight = new Map();

  async function refresh(id) {
    const file = transcriptPath(id);
    let stat;
    try {
      stat = await fs.promises.stat(file);
    } catch {
      states.delete(id);
      return null;
    }
    let st = states.get(id);
    if (!st || st.file !== file || stat.size < st.size) st = createState(file);
    states.delete(id);
    states.set(id, st);
    while (states.size > maxSessions) states.delete(states.keys().next().value);
    if (stat.size !== st.size || stat.mtimeMs !== st.mtimeMs) {
      await readAppended(st, stat.size);
      st.size = stat.size;
      st.mtimeMs = stat.mtimeMs;
    }
    return st;
  }

  /** Reads what agy added since the last call; calls for the same conversation share one read. */
  function load(id) {
    const key = String(id || '').toLowerCase();
    if (inFlight.has(key)) return inFlight.get(key);
    const task = refresh(key).finally(() => inFlight.delete(key));
    inFlight.set(key, task);
    return task;
  }

  return {
    /** Files, searches and commands of one conversation; null when it has no transcript. */
    async get(id, { live = false, commandLimit = 150 } = {}) {
      const st = await load(id);
      if (!st) return null;
      return { version: `${st.size}:${st.open ? st.open.results.length : '-'}:${live ? 1 : 0}`, ...publicView(st, { live, commandLimit }) };
    },
    /** Just the totals, for the tab labels of a conversation's details. */
    async counts(id, { live = false } = {}) {
      const st = await load(id);
      if (!st) return null;
      return publicView(st, { live, commandLimit: 1 }).totals;
    },
    forget(id) {
      states.delete(String(id || '').toLowerCase());
    }
  };
}

module.exports = {
  createSessionTools,
  maskSecrets,
  programOf,
  editLines,
  resultOf
};
