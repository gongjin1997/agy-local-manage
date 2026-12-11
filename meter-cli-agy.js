'use strict';

/**
 * agy 本地环境的公共工具：状态目录、agy 目录与可执行文件、账号标识、会话元数据。
 * 管理台各模块都从这里取，不再依赖桌面端插件的模块。
 */

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { fileURLToPath } = require('url');

const PROJECT_VERSION = (() => {
  try {
    const version = require('./package.json').version;
    return typeof version === 'string' && version.trim() ? version.trim() : '0.0.0';
  } catch {
    return '0.0.0';
  }
})();

/** Where the console keeps its own files. Same location as before, so saved accounts carry over. */
function getStateDir() {
  if (process.env.AG_METER_STATE_DIR) {
    const custom = path.resolve(process.env.AG_METER_STATE_DIR);
    fs.mkdirSync(custom, { recursive: true });
    return custom;
  }
  const home = os.homedir();
  const base = process.platform === 'win32'
    ? (process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'))
    : process.platform === 'darwin'
      ? path.join(home, 'Library', 'Application Support')
      : (process.env.XDG_STATE_HOME || path.join(home, '.local', 'state'));
  const dir = path.join(base, 'AntigravityContextMeter');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function resolveAgyCliDir({ agCliDir = null, homeDir = null } = {}) {
  if (agCliDir) return path.resolve(agCliDir);
  if (process.env.AG_CLI_DIR) return path.resolve(process.env.AG_CLI_DIR);
  return path.join(homeDir || process.env.USERPROFILE || os.homedir(), '.gemini', 'antigravity-cli');
}

function normalizeEmail(email) {
  const s = typeof email === 'string' ? email.trim().toLowerCase() : '';
  return s && s.includes('@') ? s : '';
}

/** A stable id for an account that does not expose the address. */
function buildAccountScopeKey(emailOrId) {
  const raw = typeof emailOrId === 'string' ? emailOrId.trim().toLowerCase() : '';
  if (!raw) return 'unattributed';
  return 'acct_' + crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);
}

// ----- agy 可执行文件 -----

/** A .cmd/.bat launcher points at agy.exe; spawning the exe directly avoids an extra console. */
function unwrapCmdTargetExe(candidatePath) {
  if (!candidatePath) return candidatePath;
  const lower = candidatePath.toLowerCase();
  if (!lower.endsWith('.cmd') && !lower.endsWith('.bat')) return candidatePath;
  try {
    const content = fs.readFileSync(candidatePath, 'utf8');
    const match = content.match(/"([^"]*agy\.exe)"/i);
    if (match && match[1]) {
      const resolved = match[1].replace(/%~dp0/gi, path.dirname(candidatePath) + path.sep);
      if (fs.existsSync(resolved)) return path.resolve(resolved);
    } else {
      const sibling = path.join(path.dirname(candidatePath), 'agy.exe');
      if (fs.existsSync(sibling)) return sibling;
    }
  } catch {}
  return candidatePath;
}

function isFile(p) {
  try {
    return Boolean(p) && fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

/**
 * Finds agy: an explicit path, AG_CLI_PATH, the usual install locations, then PATH.
 * Returns { ok, cliPath, exePath, source } or { ok: false, code, error }.
 */
function resolveAgyExecutable(customPath, options = {}) {
  const env = options.env || process.env;
  const platform = options.platform || process.platform;
  if (customPath !== undefined && customPath !== null && String(customPath).trim() !== '') {
    const explicit = path.resolve(String(customPath).trim());
    if (isFile(explicit)) {
      return { ok: true, cliPath: explicit, exePath: explicit.toLowerCase().endsWith('.exe') ? explicit : unwrapCmdTargetExe(explicit), source: 'explicit' };
    }
    return { ok: false, code: 'CLI_NOT_FOUND', cliPath: explicit, error: `指定的 agy 路径不存在: ${explicit}` };
  }

  const home = options.homeDir || env.USERPROFILE || os.homedir();
  const candidates = [];
  if (env.AG_CLI_PATH) candidates.push({ p: env.AG_CLI_PATH, src: 'env_AG_CLI_PATH' });
  if (platform === 'win32') {
    const localAppData = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    const appData = env.APPDATA || path.join(home, 'AppData', 'Roaming');
    for (const dir of [
      path.join(home, '.gemini', 'antigravity', 'bin'),
      path.join(home, '.gemini', 'bin'),
      path.join(appData, 'Antigravity', 'bin'),
      path.join(localAppData, 'Programs', 'Antigravity', 'bin'),
      path.join(localAppData, 'Programs', 'Antigravity', 'resources', 'app', 'bin'),
      path.join(localAppData, 'Programs', 'Antigravity IDE', 'bin'),
      path.join(home, '.local', 'bin')
    ]) {
      candidates.push({ p: path.join(dir, 'agy.exe'), src: 'install_dir' }, { p: path.join(dir, 'agy.cmd'), src: 'install_dir' });
    }
  } else if (platform === 'darwin') {
    const appRoots = Array.isArray(options.macAppRoots) ? options.macAppRoots : [
      '/Applications/Antigravity.app',
      path.join(home, 'Applications', 'Antigravity.app'),
      '/Applications/Antigravity IDE.app',
      path.join(home, 'Applications', 'Antigravity IDE.app'),
      '/Applications/Google Antigravity.app',
      path.join(home, 'Applications', 'Google Antigravity.app')
    ];
    for (const root of appRoots) {
      candidates.push(
        { p: path.join(root, 'Contents', 'Resources', 'app', 'bin', 'agy'), src: 'mac_app' },
        { p: path.join(root, 'Contents', 'Resources', 'bin', 'agy'), src: 'mac_app' }
      );
    }
    for (const p of [
      path.join(home, '.gemini', 'antigravity', 'bin', 'agy'),
      path.join(home, '.gemini', 'bin', 'agy'),
      path.join(home, '.local', 'bin', 'agy'),
      '/opt/homebrew/bin/agy',
      '/usr/local/bin/agy'
    ]) candidates.push({ p, src: 'install_dir' });
  } else {
    for (const p of [
      path.join(home, '.gemini', 'antigravity', 'bin', 'agy'),
      path.join(home, '.gemini', 'bin', 'agy'),
      path.join(home, '.local', 'bin', 'agy'),
      '/usr/local/bin/agy'
    ]) candidates.push({ p, src: 'install_dir' });
  }
  for (const item of candidates) {
    if (isFile(item.p)) return { ok: true, cliPath: item.p, exePath: unwrapCmdTargetExe(item.p), source: item.src };
  }

  const names = platform === 'win32' ? ['agy.exe', 'agy.cmd', 'agy.bat'] : ['agy'];
  for (const dir of String(env.PATH || '').split(path.delimiter).filter(Boolean)) {
    for (const name of names) {
      const full = path.join(dir, name);
      if (isFile(full)) return { ok: true, cliPath: full, exePath: unwrapCmdTargetExe(full), source: 'PATH' };
    }
  }
  return { ok: false, code: 'CLI_NOT_FOUND', cliPath: null, error: '没有找到 agy。请把 agy 加入 PATH，或用 AG_CLI_PATH 指定可执行文件。' };
}

// ----- agy settings.json -----

/** "512K", "1M" or a plain number of tokens, as agy's contextWindow setting takes it. */
function parseContextWindow(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return Math.round(raw);
  const s = String(raw || '').trim();
  const m = s.match(/^(\d+(?:\.\d+)?)\s*([km])?$/i);
  if (!m) return null;
  const num = Number(m[1]);
  if (!Number.isFinite(num) || num <= 0) return null;
  const unit = (m[2] || '').toLowerCase();
  if (unit === 'm') return Math.round(num * 1024 * 1024);
  if (unit === 'k') return Math.round(num * 1000);
  return Math.round(num);
}

function readAgySettingsFile(agCliDir) {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(agCliDir, 'settings.json'), 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

// ----- 会话文件与元数据 -----

/** The transcript of a session: brain/<id>/.system_generated/logs/transcript.jsonl, or the older brain/<id>/transcript.jsonl. */
function transcriptPathFor(agCliDir, sessionId) {
  const dir = path.join(agCliDir, 'brain', String(sessionId || ''));
  const standard = path.join(dir, '.system_generated', 'logs', 'transcript.jsonl');
  if (isFile(standard)) return standard;
  const direct = path.join(dir, 'transcript.jsonl');
  return isFile(direct) ? direct : standard;
}

function workspaceUriToPath(rawUri) {
  const s = typeof rawUri === 'string' ? rawUri.trim() : '';
  if (!s) return null;
  if (/^file:\/\//i.test(s)) {
    try {
      return fileURLToPath(s);
    } catch {
      try { return decodeURIComponent(s.replace(/^file:\/\//i, '')); } catch { return s.replace(/^file:\/\//i, ''); }
    }
  }
  return s;
}

function firstWorkspaceFromList(list) {
  let arr = list;
  if (typeof arr === 'string') {
    const trimmed = arr.trim();
    if (!trimmed) return null;
    try { arr = JSON.parse(trimmed); } catch { arr = [trimmed]; }
  }
  if (!Array.isArray(arr)) return null;
  for (const item of arr) {
    const p = workspaceUriToPath(item);
    if (p) return p;
  }
  return null;
}

/**
 * Titles, folders, step counts and parent sessions that agy keeps outside the transcripts:
 * cache/conversation_metadata.json and conversation_summaries.db (read-only, through node:sqlite).
 */
function loadConversationMetadata(agCliDir) {
  const metaMap = new Map();
  if (!agCliDir || typeof agCliDir !== 'string') return metaMap;
  const ensure = (id) => {
    const cleanId = String(id || '').trim();
    if (!cleanId) return null;
    if (!metaMap.has(cleanId)) {
      metaMap.set(cleanId, {
        title: '', preview: '', cwd: null, stepCount: 0, parentSessionId: null,
        isSubagent: false, isInternal: false, runStatus: null, lastModifiedMs: 0
      });
    }
    return metaMap.get(cleanId);
  };

  try {
    const jsonPath = path.join(agCliDir, 'cache', 'conversation_metadata.json');
    if (fs.existsSync(jsonPath)) {
      const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      const entries = parsed?.conversations && typeof parsed.conversations === 'object' ? parsed.conversations : {};
      for (const [id, entry] of Object.entries(entries)) {
        if (!entry || typeof entry !== 'object') continue;
        const m = ensure(id);
        if (!m) continue;
        const sum = entry.summary && typeof entry.summary === 'object' ? entry.summary : {};
        if (typeof sum.Title === 'string' && sum.Title.trim()) m.title = sum.Title.trim();
        if (typeof sum.Preview === 'string' && sum.Preview.trim()) m.preview = sum.Preview.trim();
        const cwd = firstWorkspaceFromList(sum.WorkspaceURIs);
        if (cwd) m.cwd = cwd;
        const steps = Number(sum.NumSteps || 0);
        if (Number.isFinite(steps) && steps > m.stepCount) m.stepCount = steps;
        if (entry.is_internal === true || sum.Internal === true) m.isInternal = true;
        const ts = Date.parse(entry.last_modified_time || sum.UpdatedAt || '');
        if (Number.isFinite(ts) && ts > m.lastModifiedMs) m.lastModifiedMs = ts;
      }
    }
  } catch {}

  try {
    const dbPath = path.join(agCliDir, 'conversation_summaries.db');
    if (fs.existsSync(dbPath)) {
      const sqlite = require('node:sqlite');
      if (sqlite && typeof sqlite.DatabaseSync === 'function') {
        const db = new sqlite.DatabaseSync(dbPath, { readOnly: true });
        try {
          const rows = db.prepare(
            'SELECT conversation_id, title, preview, step_count, last_modified_time, workspace_uris, status, parent_conversation_id FROM conversation_summaries'
          ).all();
          for (const row of rows) {
            const m = ensure(row?.conversation_id);
            if (!m) continue;
            if (typeof row.title === 'string' && row.title.trim()) m.title = row.title.trim();
            if (typeof row.preview === 'string' && row.preview.trim() && !m.preview) m.preview = row.preview.trim();
            const cwd = firstWorkspaceFromList(row.workspace_uris);
            if (cwd) m.cwd = cwd;
            const steps = Number(row.step_count || 0);
            if (Number.isFinite(steps) && steps > m.stepCount) m.stepCount = steps;
            const parentId = typeof row.parent_conversation_id === 'string' ? row.parent_conversation_id.trim() : '';
            if (parentId) {
              m.parentSessionId = parentId;
              m.isSubagent = true;
            }
            if (typeof row.status === 'string' && row.status.trim()) m.runStatus = row.status.trim();
            const ts = typeof row.last_modified_time === 'number'
              ? (row.last_modified_time < 1e12 ? row.last_modified_time * 1000 : row.last_modified_time)
              : Date.parse(row.last_modified_time || '');
            if (Number.isFinite(ts) && ts > m.lastModifiedMs) m.lastModifiedMs = ts;
          }
        } finally {
          try { db.close(); } catch {}
        }
      }
    }
  } catch {}

  for (const m of metaMap.values()) {
    if (m.parentSessionId && !m.parentTitle) {
      const parent = metaMap.get(m.parentSessionId);
      if (parent && (parent.title || parent.preview)) m.parentTitle = (parent.title || parent.preview).slice(0, 140);
    }
  }
  return metaMap;
}

/** The folder a session works in, read from the first lines of its transcript. */
function extractWorkspaceFromTranscriptFile(transcriptPath) {
  const existingDir = (raw) => {
    const cand = String(raw || '').trim();
    try {
      return cand && fs.statSync(cand).isDirectory() ? path.resolve(cand) : null;
    } catch {
      return null;
    }
  };
  try {
    if (!fs.existsSync(transcriptPath)) return null;
    const fd = fs.openSync(transcriptPath, 'r');
    try {
      const buf = Buffer.alloc(16384);
      const bytes = fs.readSync(fd, buf, 0, buf.length, 0);
      const head = buf.subarray(0, bytes).toString('utf8');
      // Parse JSON lines first so Windows paths keep their backslashes.
      for (const rawLine of head.split(/\r?\n/)) {
        const trimmed = rawLine.trim();
        if (!trimmed.startsWith('{')) continue;
        try {
          const text = JSON.parse(trimmed)?.content;
          if (typeof text !== 'string' || !text) continue;
          const cwd = text.match(/Command Working Directory:\s*([^\r\n"]+)/i);
          if (cwd && existingDir(cwd[1])) return existingDir(cwd[1]);
          const ws = text.match(/Active Workspaces:\s*\r?\n\s*-\s*([^\r\n"]+)/i);
          if (ws && existingDir(ws[1])) return existingDir(ws[1]);
        } catch {}
      }
      const cwd = head.match(/Command Working Directory:\s*([^\r\n"]+)/i);
      if (cwd && existingDir(cwd[1].replace(/\\\\/g, '\\'))) return existingDir(cwd[1].replace(/\\\\/g, '\\'));
      const ws = head.match(/Active Workspaces:\s*(?:\\n|\r?\n)\s*-\s*([^\r\n"]+)/i);
      if (ws && existingDir(ws[1].replace(/\\\\/g, '\\'))) return existingDir(ws[1].replace(/\\\\/g, '\\'));
    } finally {
      fs.closeSync(fd);
    }
  } catch {}
  return null;
}

// ----- 进程与会话绑定（终端伴随程序写入，管理台读取） -----

function processRegistryPath(stateDir = null) {
  return path.join(stateDir || getStateDir(), '.cli-process-sessions.json');
}

function readProcessRegistry(stateDir = null) {
  try {
    const parsed = JSON.parse(fs.readFileSync(processRegistryPath(stateDir), 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function isPidAlive(pid) {
  const n = Number(pid);
  if (!Number.isInteger(n) || n <= 0) return false;
  try {
    process.kill(n, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

function writeProcessRegistry(reg, stateDir = null) {
  const file = processRegistryPath(stateDir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(reg, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, file);
}

function recordProcessSessionBinding({ pid, sessionId, cwd = null, stateDir = null }) {
  if (!pid || !sessionId) return;
  try {
    const reg = readProcessRegistry(stateDir);
    for (const key of Object.keys(reg)) if (!isPidAlive(key)) delete reg[key];
    reg[String(pid)] = { pid: Number(pid), sessionId: String(sessionId).trim(), cwd: cwd ? path.resolve(cwd) : null, updatedAt: Date.now() };
    writeProcessRegistry(reg, stateDir);
  } catch {}
}

function getProcessSessionBinding(pid, { stateDir = null } = {}) {
  if (!pid) return null;
  return readProcessRegistry(stateDir)[String(pid)] || null;
}

function removeProcessSessionBinding(pid, { stateDir = null } = {}) {
  if (!pid) return;
  try {
    const reg = readProcessRegistry(stateDir);
    if (!reg[String(pid)]) return;
    delete reg[String(pid)];
    writeProcessRegistry(reg, stateDir);
  } catch {}
}

module.exports = {
  PROJECT_VERSION,
  getStateDir,
  resolveAgyCliDir,
  normalizeEmail,
  buildAccountScopeKey,
  unwrapCmdTargetExe,
  resolveAgyExecutable,
  parseContextWindow,
  readAgySettingsFile,
  transcriptPathFor,
  workspaceUriToPath,
  firstWorkspaceFromList,
  loadConversationMetadata,
  extractWorkspaceFromTranscriptFile,
  isPidAlive,
  recordProcessSessionBinding,
  getProcessSessionBinding,
  removeProcessSessionBinding
};
