'use strict';

/**
 * 管理台的操作记录：内存保留最近 500 条，同时写入状态目录，重启后仍可查看。
 * 写入前去掉令牌、密码一类的内容。
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ACTIVITY_LOG_FILE = 'cli-console-activity.jsonl';
const MAX_ENTRIES = 500;
const ROTATE_BYTES = 512 * 1024;
const LEVELS = new Set(['info', 'warn', 'error', 'audit']);

function redact(raw) {
  return String(raw || '')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1[redacted]')
    .replace(/(refresh_?token|access_?token|id_?token|password|secret|api_?key)["']?\s*[:=]\s*["']?[^\s"',}]+/gi, '$1=[redacted]')
    .replace(/\bya29\.[A-Za-z0-9._-]{10,}/g, '[redacted]')
    .replace(/\b1\/\/[A-Za-z0-9._-]{20,}/g, '[redacted]')
    .slice(0, 400);
}

function cleanEntry(row, seq) {
  return {
    seq,
    timestamp: typeof row.timestamp === 'string' ? row.timestamp : new Date().toISOString(),
    level: LEVELS.has(row.level) ? row.level : 'info',
    category: String(row.category || 'system').slice(0, 40),
    action: String(row.action || '').slice(0, 64),
    message: redact(row.message),
    detail: row.detail ? redact(row.detail) : ''
  };
}

function createActivityLog(options = {}) {
  const filePath = options.stateDir && options.persist !== false ? path.join(options.stateDir, ACTIVITY_LOG_FILE) : null;
  const entries = [];
  const listeners = new Set();
  let seq = 0;
  let appendsSinceCheck = 0;

  if (filePath) {
    let raw = '';
    try { raw = fs.readFileSync(filePath, 'utf8'); } catch {}
    for (const line of raw.split('\n').slice(-MAX_ENTRIES - 1)) {
      if (!line.trim()) continue;
      try {
        const row = JSON.parse(line);
        if (row && typeof row.message === 'string') entries.push(cleanEntry(row, ++seq));
      } catch {}
    }
    entries.splice(0, Math.max(0, entries.length - MAX_ENTRIES));
  }

  function rewrite() {
    if (!filePath) return;
    const temporary = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(temporary, entries.map(row => JSON.stringify(row)).join('\n') + (entries.length ? '\n' : ''), { mode: 0o600 });
      fs.renameSync(temporary, filePath);
    } catch {
      try { fs.unlinkSync(temporary); } catch {}
    }
  }

  function append(input = {}) {
    const entry = cleanEntry({ ...input, timestamp: new Date().toISOString() }, ++seq);
    entries.push(entry);
    if (entries.length > MAX_ENTRIES) entries.splice(0, entries.length - MAX_ENTRIES);
    if (filePath) {
      try {
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.appendFileSync(filePath, JSON.stringify(entry) + '\n', { mode: 0o600 });
        if (++appendsSinceCheck >= 50) {
          appendsSinceCheck = 0;
          if (fs.statSync(filePath).size > ROTATE_BYTES) rewrite();
        }
      } catch {}
    }
    for (const listener of listeners) {
      try { listener(entry); } catch {}
    }
    return entry;
  }

  function list({ afterSeq = 0, level = '', query = '', category = '', limit = 200 } = {}) {
    const minSeq = Number(afterSeq) || 0;
    const wantLevel = String(level || '').toLowerCase();
    const wantCategory = String(category || '').toLowerCase();
    const q = String(query || '').trim().toLowerCase();
    const max = Math.max(1, Math.min(MAX_ENTRIES, Number(limit) || 200));
    const items = entries.filter((row) => {
      if (row.seq <= minSeq) return false;
      if (wantLevel && wantLevel !== 'all' && row.level !== wantLevel) return false;
      if (wantCategory && wantCategory !== 'all' && row.category !== wantCategory) return false;
      if (q && !`${row.message} ${row.detail} ${row.category} ${row.action}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return { ok: true, latestSeq: seq, total: entries.length, items: items.slice(-max) };
  }

  function clear() {
    entries.length = 0;
    rewrite();
    append({ level: 'audit', category: 'logs', action: 'clear', message: '已清空操作记录。' });
    return { ok: true, latestSeq: seq };
  }

  function onAppend(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  return { append, list, clear, onAppend, get latestSeq() { return seq; } };
}

module.exports = { ACTIVITY_LOG_FILE, createActivityLog, redact };
