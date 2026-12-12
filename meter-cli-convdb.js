'use strict';

/**
 * agy 自己记录的每次模型请求：conversations/<会话>.db（SQLite）的 gen_metadata 表。
 * transcript 里常常只有 Token 数，模型、首字时间、生成时长和上下文窗口记在这里。
 *
 * 只读打开，不改动 agy 的文件：没有 -wal 时用 immutable=1（不加锁），有 -wal 和 -shm 时用 mode=ro
 * （读取一致的快照）；只有 -wal 没有 -shm 时等 agy 写完再读。Node.js 没有 node:sqlite 时跳过，
 * 其余功能照常。
 */

const fs = require('fs');
const path = require('path');

const SESSION_ID_RE = /^[A-Za-z0-9][A-Za-z0-9-]{0,127}$/;
const MAX_CACHED = 256;
const MIN_WINDOW = 8000;
const MAX_WINDOW = 16 * 1024 * 1024;

// ----- node:sqlite -----

let sqlite; // undefined until tried, then the module or null
let sqliteProblem = '';

/**
 * node:sqlite, or null. Node.js 22.13 and later have it; 22.5–22.12 only with --experimental-sqlite.
 * Its one-time ExperimentalWarning would only confuse a console user, so it is not printed.
 */
function loadSqlite() {
  if (sqlite !== undefined) return sqlite;
  const emit = process.emitWarning;
  process.emitWarning = function quietSqlite(warning, ...rest) {
    const type = typeof rest[0] === 'string' ? rest[0] : rest[0] && rest[0].type;
    if (type === 'ExperimentalWarning' && /sqlite/i.test(String((warning && warning.message) || warning))) return undefined;
    return emit.call(process, warning, ...rest);
  };
  try {
    const mod = require('node:sqlite');
    sqlite = mod && typeof mod.DatabaseSync === 'function' ? mod : null;
    if (!sqlite) sqliteProblem = '这个 Node.js 的 node:sqlite 不完整';
  } catch (err) {
    sqlite = null;
    sqliteProblem = err && err.code === 'ERR_UNKNOWN_BUILTIN_MODULE'
      ? `Node.js ${process.versions.node} 没有 node:sqlite（需要 22.13 或更高版本）`
      : `无法加载 node:sqlite：${(err && err.message) || err}`;
  } finally {
    process.emitWarning = emit;
  }
  return sqlite;
}

/** Whether agy's session databases can be read, and why not. */
function sqliteStatus() {
  const available = Boolean(loadSqlite());
  return { available, problem: available ? '' : sqliteProblem, node: process.versions.node };
}

// ----- protobuf -----

/** [value, next] of the varint at `pos`, or null. Values past 2^53 lose precision; none here get that big. */
function readVarint(buf, pos, end) {
  let value = 0;
  let scale = 1;
  for (let p = pos; p < end && p - pos < 10; p++) {
    const byte = buf[p];
    value += (byte & 0x7f) * scale;
    if (!(byte & 0x80)) return [value, p + 1];
    scale *= 128;
  }
  return null;
}

/** Calls fn(field, wireType, value, start, end) for each field between start and end; stops at the first malformed one. */
function walk(buf, start, end, fn) {
  let pos = start;
  while (pos < end) {
    const tag = readVarint(buf, pos, end);
    if (!tag) return;
    pos = tag[1];
    const field = Math.floor(tag[0] / 8);
    const wire = tag[0] % 8;
    if (field <= 0) return;
    if (wire === 0) {
      const v = readVarint(buf, pos, end);
      if (!v) return;
      pos = v[1];
      fn(field, 0, v[0], 0, 0);
    } else if (wire === 2) {
      const len = readVarint(buf, pos, end);
      if (!len || len[1] + len[0] > end) return;
      fn(field, 2, 0, len[1], len[1] + len[0]);
      pos = len[1] + len[0];
    } else if (wire === 1) {
      if (pos + 8 > end) return;
      pos += 8;
    } else if (wire === 5) {
      if (pos + 4 > end) return;
      pos += 4;
    } else {
      return;
    }
  }
}

/** A google.protobuf.Duration as seconds. */
function durationAt(buf, start, end) {
  let seconds = null;
  let nanos = 0;
  walk(buf, start, end, (f, w, v) => {
    if (w !== 0) return;
    if (f === 1) seconds = v;
    else if (f === 2) nanos = v;
  });
  if (seconds === null && !nanos) return null;
  const sec = (seconds || 0) + nanos / 1e9;
  return Number.isFinite(sec) && sec >= 0 && sec < 86400 ? Math.round(sec * 10000) / 10000 : null;
}

const textAt = (buf, start, end) => buf.toString('utf8', start, end).trim();

function toBuffer(raw) {
  if (!raw) return null;
  if (Buffer.isBuffer(raw)) return raw;
  if (raw instanceof Uint8Array) return Buffer.from(raw.buffer, raw.byteOffset, raw.byteLength);
  if (typeof raw === 'string') return Buffer.from(raw, 'latin1');
  return null;
}

/**
 * One gen_metadata row: the steps it covers and what agy recorded for that model request.
 * Field numbers follow agy's own messages: 2 lists the steps; inside 1, 4 holds the usage,
 * 9 > 10 the context, 11 and 12 the time to first token and the generation time, 19 the model,
 * 20 key/value pairs and 21 the model's display name.
 */
function decodeGenMetadata(raw) {
  const buf = toBuffer(raw);
  if (!buf || !buf.length) return null;
  const steps = [];
  const meta = {
    steps,
    label: '',
    rawModel: '',
    modelEnum: '',
    requestedModel: '',
    responseId: '',
    ttftSec: null,
    streamSec: null,
    usage: null,
    ctxUsed: null,
    ctxMax: null
  };
  walk(buf, 0, buf.length, (field, wire, value, start, end) => {
    if (field === 2) {
      if (wire === 0) steps.push(value);
      else if (wire === 2) {
        for (let p = start; p < end;) {
          const item = readVarint(buf, p, end);
          if (!item) break;
          steps.push(item[0]);
          p = item[1];
        }
      }
      return;
    }
    if (field !== 1 || wire !== 2) return;
    walk(buf, start, end, (f, w, _v, s, e) => {
      if (w !== 2) return;
      if (f === 4) {
        const usage = { input: 0, output: 0, cache: 0, thinking: 0 };
        let seen = false;
        walk(buf, s, e, (uf, uw, uv, us, ue) => {
          if (uw === 0) {
            if (uf === 2) { usage.input = uv; seen = true; }
            else if (uf === 3) { usage.output = uv; seen = true; }
            else if (uf === 5) { usage.cache = uv; seen = true; }
            else if (uf === 9) { usage.thinking = uv; seen = true; }
          } else if (uf === 7) {
            meta.responseId = textAt(buf, us, ue).slice(0, 200);
          }
        });
        if (seen) meta.usage = usage;
      } else if (f === 9) {
        walk(buf, s, e, (cf, cw, _cv, cs, ce) => {
          if (cf !== 10 || cw !== 2) return;
          walk(buf, cs, ce, (mf, mw, mv) => {
            if (mw !== 0) return;
            if (mf === 1) meta.ctxUsed = mv;
            else if (mf === 4 || (mf === 2 && meta.ctxMax === null)) meta.ctxMax = mv;
          });
        });
      } else if (f === 11) {
        meta.ttftSec = durationAt(buf, s, e);
      } else if (f === 12) {
        meta.streamSec = durationAt(buf, s, e);
      } else if (f === 19) {
        meta.rawModel = textAt(buf, s, e).slice(0, 160);
      } else if (f === 20) {
        let key = '';
        let val = '';
        walk(buf, s, e, (kf, kw, _kv, ks, ke) => {
          if (kw !== 2) return;
          if (kf === 1) key = textAt(buf, ks, ke);
          else if (kf === 2) val = textAt(buf, ks, ke).slice(0, 160);
        });
        if (!val) return;
        if (key === 'model_enum') meta.modelEnum = val;
        else if (key === 'requested_model' || key === 'requested_model_id') meta.requestedModel = val;
      } else if (f === 21) {
        meta.label = textAt(buf, s, e).slice(0, 160);
      }
    });
  });
  if (!steps.length) return null;
  if (!(meta.ctxMax >= MIN_WINDOW && meta.ctxMax <= MAX_WINDOW)) meta.ctxMax = null;
  if (!(meta.ctxUsed >= 0)) meta.ctxUsed = null;
  const useful = meta.label || meta.rawModel || meta.modelEnum || meta.ttftSec !== null || meta.streamSec !== null || meta.usage || meta.ctxMax;
  return useful ? meta : null;
}

// ----- 数据库文件 -----

/** A file: URI for SQLite, for Windows drive letters, UNC paths (\\wsl.localhost\...) and POSIX paths. */
function sqliteUri(file, query) {
  const normalized = String(file).replace(/\\/g, '/');
  const encoded = encodeURI(normalized).replace(/#/g, '%23').replace(/\?/g, '%3F');
  if (encoded.startsWith('//')) return `file://${encoded}?${query}`;
  return `file:///${encoded.replace(/^\/+/, '')}?${query}`;
}

/** Size and change times of the database and its write-ahead log, or null when there is no database. */
function fileSignature(file) {
  let main;
  try {
    main = fs.statSync(file);
    if (!main.isFile() || !main.size) return null;
  } catch {
    return null;
  }
  let walSize = 0;
  let walMtime = 0;
  let hasWal = false;
  let hasShm = false;
  try {
    const wal = fs.statSync(`${file}-wal`);
    hasWal = wal.isFile();
    walSize = wal.size;
    walMtime = wal.mtimeMs;
  } catch {}
  try { hasShm = fs.statSync(`${file}-shm`).isFile(); } catch {}
  return { key: `${main.size}:${main.mtimeMs}:${walSize}:${walMtime}:${hasShm ? 1 : 0}`, hasWal, walSize, hasShm };
}

/** Steps of one database file: Map(step -> meta). Later rows win, as agy rewrites a step's row when it finishes. */
function readStepsFrom(file, mode) {
  const mod = loadSqlite();
  if (!mod) return null;
  let db = null;
  try {
    db = new mod.DatabaseSync(sqliteUri(file, mode), { readOnly: true });
    let rows;
    try {
      rows = db.prepare('SELECT data FROM gen_metadata ORDER BY rowid').all();
    } catch (err) {
      if (/no such table/i.test(String(err && err.message))) return new Map();
      rows = db.prepare('SELECT data FROM gen_metadata').all();
    }
    const steps = new Map();
    for (const row of rows) {
      const meta = decodeGenMetadata(row && row.data);
      if (!meta) continue;
      for (const step of meta.steps) steps.set(step, meta);
    }
    return steps;
  } finally {
    if (db) {
      try { db.close(); } catch {}
    }
  }
}

/**
 * Reader for <agCliDir>/conversations/<id>.db, one cached read per change of the file.
 * stepsFor(id) gives Map(step -> meta) or null; signatureOf(id) is a cheap change check.
 */
function createConversationDb({ agCliDir = null, dir = null, maxCached = MAX_CACHED } = {}) {
  const base = dir || (agCliDir ? path.join(agCliDir, 'conversations') : null);
  const cache = new Map();
  const counters = { reads: 0, failures: 0, lastProblem: '' };

  const fileOf = (id) => (base && SESSION_ID_RE.test(String(id || '')) ? path.join(base, `${id}.db`) : null);

  function remember(id, entry) {
    cache.delete(id);
    cache.set(id, entry);
    while (cache.size > maxCached) cache.delete(cache.keys().next().value);
  }

  /** A string that changes whenever agy writes to the session's database; '' when it has none. */
  function signatureOf(id) {
    const file = fileOf(id);
    if (!file) return '';
    const sig = fileSignature(file);
    return sig ? sig.key : '';
  }

  function stepsFor(id) {
    const file = fileOf(id);
    if (!file) return null;
    const sig = fileSignature(file);
    if (!sig) {
      cache.delete(id);
      return null;
    }
    const hit = cache.get(id);
    if (hit && hit.sig === sig.key) {
      remember(id, hit);
      return hit.steps;
    }
    if (!loadSqlite()) return null;
    let mode;
    if (!sig.hasWal || !sig.walSize) mode = 'immutable=1';
    else if (sig.hasShm) mode = 'mode=ro';
    else return hit ? hit.steps : null; // a log without its index: agy is mid-write, read next time
    try {
      const steps = readStepsFrom(file, mode);
      if (!steps) return null;
      counters.reads += 1;
      remember(id, { sig: sig.key, steps });
      return steps;
    } catch (err) {
      // Busy or locked while agy writes: keep the last good read and try again on the next change.
      counters.failures += 1;
      counters.lastProblem = String((err && (err.code || err.message)) || err).slice(0, 160);
      return hit ? hit.steps : null;
    }
  }

  function forget(id) {
    cache.delete(id);
  }

  function stats() {
    const status = sqliteStatus();
    return { dir: base, available: status.available, problem: status.problem, cached: cache.size, reads: counters.reads, failures: counters.failures, lastProblem: counters.lastProblem };
  }

  const available = () => Boolean(loadSqlite());

  return { dir: base, available, stepsFor, signatureOf, forget, stats };
}

module.exports = {
  createConversationDb,
  decodeGenMetadata,
  fileSignature,
  readVarint,
  toBuffer,
  sqliteStatus,
  sqliteUri,
  loadSqlite
};
