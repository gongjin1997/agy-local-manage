'use strict';
/**
 * Wording and hygiene check for the agy console: scans the repository's source
 * files and documentation (tests excluded), the built console bundle included.
 *
 * Severity levels:
 *   - blocking: fails the check (exit code 1) when any non-whitelisted match is found
 *   - advisory: reports hit counts for absolute phrasing inside comments without failing
 */

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const WHITELIST_PATH = path.join(__dirname, 'check-clean-whitelist.json');

const SKIP_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'backups',
  'test-fixtures',
  '__pycache__',
  '.local',
  'releases',
  'docs'
]);

const TEXT_EXTENSIONS = new Set([
  '.js', '.mjs', '.cjs', '.json', '.md', '.bat', '.cmd', '.ps1', '.sh',
  '.py', '.css', '.html', '.cs', '.yml', '.yaml', '.txt'
]);

// Files whose console output people read in a terminal.
const CLI_OUTPUT_FILES = new Set([
  'cli.js',
  'meter-cli-adapter.js',
  'scripts/build-console.js'
]);

const BLOCKING_RULES = [
  {
    id: 'internal-ticket-id',
    label: '内部工单号 (ELV-xxx)',
    regex: /\bELV-\d+\b/gi,
    scope: 'all'
  },
  {
    id: 'internal-task-tag',
    label: '内部任务/补验/补充编号',
    regex: /(?:任务\s*\d+|补验\s*[A-Z0-9]*|补充\s*\d+)/g,
    scope: 'all'
  },
  {
    id: 'dev-process-phrase',
    label: '开发过程内部用语',
    regex: /(?:按用户要求|规格要求|@[a-z0-9_-]+-lead\b)/gi,
    scope: 'all'
  },
  {
    id: 'local-absolute-path',
    label: '本机个人绝对路径',
    regex: /(?:[A-Za-z]:\\(?:Users\\elvis|AI_plugin|AntigravityContextMeter|Downloads)|\/Users\/elvis)/gi,
    scope: 'all'
  },
  {
    id: 'personal-account-email',
    label: '个人真实邮箱或账号',
    regex: /(?:1213811112222elvis|elvisbeiyong123|elvisnanisbest|jpchen0319|qq2049323189)(?:@gmail\.com)?/gi,
    scope: 'all'
  },
  {
    id: 'cli-bracket-or-emoji-tag',
    label: '命令行诊断方括号标签或前缀 emoji',
    regex: /\[(?:ELV-\d+[^\]]*|[^\]]*诊断|自愈[^\]]*|Watch|Installation|Restore|Packaging|Failure-Rollback|Fatal Rollback Error|macOS 预检|构建成功)\]|(?:console\.(?:log|warn|error|info)\s*\(\s*['"`]\s*[🚀✅❌⚠️🔧🔍📦🛠🎉✨🔥💡⚡🛡️📌🔄🧹🎯👉🚨ℹ️🪟🇨🇳⚪🟢🟡🔴⏳⏸️🗑️🔎📁🌐💻👋🩹])/g,
    scope: 'cli'
  },
  {
    id: 'user-visible-exaggeration',
    label: '用户可见文案中的绝对化或夸张用语',
    regex: /(?:绝不|严禁|彻底|精准|完美|强力|一键搞定|零(?:遗漏|开销|回归|闪烁|阻塞|延迟|卡顿|误差|侵入|入侵|依赖|相依|感知|风险|冲突|损耗|失败|丢失|污染|泄漏|泄露|漂移|抖动|中断|报错|改盘|改\s*app\.asar|工具开销))/g,
    scope: 'visible'
  },
  {
    id: 'user-visible-self-narration',
    label: '用户可见文案中的自述型实现标语',
    regex: /(?:原生免改盘|免改二进制|双栖(?:模式|挂载|已挂载|待带参|主窗口|UI)|一键带参重启)/g,
    scope: 'visible'
  },
  {
    id: 'external-reference-trace',
    label: '外部同类项目或参考实现残留',
    regex: /(?:QuotaPoolsWidget|computeQuotaPaceInfo|antigravity-usage-monitor|Antigravity-Manager|沿用参考|参考实现|1:1\s*复刻|Codex\s*录屏)/gi,
    scope: 'all'
  },
];

const ADVISORY_RULES = [
  {
    id: 'comment-absolute-words',
    label: '注释中的绝对化或禁止类AI用语',
    regex: /(?:绝不|严禁|禁止|彻底|精准|全面|完美|强力|一键搞定|绝对(?!定位|路径|阈值|时间|值|时刻|坐|像素|偏移|宽度|高度|地址|URL|重置)|零(?:遗漏|开销|回归|闪烁|阻塞|延迟|卡顿|误差|侵入|依赖|感知|风险|冲突|损耗|失败|丢失|污染|泄漏|泄露|漂移|抖动|中断|报错|固定坐标|残留|裁切|重叠))/g
  }
];

function loadWhitelist() {
  const raw = JSON.parse(fs.readFileSync(WHITELIST_PATH, 'utf8'));
  const fileSet = new Set((raw.fileAllowlist || []).map(e => String(e.path || '').replace(/\\/g, '/')));
  const patterns = (raw.patternAllowlist || []).map(e => ({
    id: e.id,
    reason: e.reason,
    regex: new RegExp(e.regex, 'gi')
  }));
  return { fileSet, patterns, raw };
}

function stripWhitelistedSegments(line, patterns) {
  let masked = line;
  for (const p of patterns) {
    p.regex.lastIndex = 0;
    masked = masked.replace(p.regex, ' ');
  }
  return masked;
}

function isCommentOnlyLine(trimmed, ext) {
  if (ext === '.js' || ext === '.mjs' || ext === '.cjs' || ext === '.cs' || ext === '.css') {
    return trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*') || trimmed.startsWith('*/');
  }
  if (ext === '.py' || ext === '.sh') {
    return trimmed.startsWith('#');
  }
  if (ext === '.html') {
    return trimmed.startsWith('<!--');
  }
  return false;
}

function stripInlineJsComment(line) {
  let inStr = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inStr) {
      if (ch === '\\') { i++; continue; }
      if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      inStr = ch;
      continue;
    }
    if (ch === '/' && line[i + 1] === '/') {
      return line.slice(0, i);
    }
  }
  return line;
}

function scanTextContent(relPath, content, whitelist) {
  const normRel = relPath.replace(/\\/g, '/');
  if (whitelist.fileSet.has(normRel)) {
    return { blocking: [], advisory: {} };
  }

  const ext = path.extname(normRel).toLowerCase();
  const isCli = CLI_OUTPUT_FILES.has(normRel);
  const isDocOrScript = ext === '.md' || ext === '.bat' || ext === '.sh' || ext === '.html';
  const isJsLike = ext === '.js' || ext === '.mjs' || ext === '.cjs' || ext === '.cs';
  const lines = content.split(/\r?\n/);

  const blocking = [];
  const advisory = {};
  for (const r of ADVISORY_RULES) advisory[r.id] = 0;

  let inBlockComment = false;

  for (let idx = 0; idx < lines.length; idx++) {
    const rawLine = lines[idx];
    const trimmed = rawLine.trim();
    const maskedLine = stripWhitelistedSegments(rawLine, whitelist.patterns);

    let lineIsComment = isCommentOnlyLine(trimmed, ext);
    if (isJsLike || ext === '.css') {
      if (inBlockComment) {
        lineIsComment = true;
        if (trimmed.includes('*/')) inBlockComment = false;
      } else if (trimmed.startsWith('/*') && !trimmed.includes('*/')) {
        lineIsComment = true;
        inBlockComment = true;
      }
    }

    const codeOnly = isJsLike ? stripInlineJsComment(maskedLine) : maskedLine;

    for (const rule of BLOCKING_RULES) {
      if (rule.scope === 'cli' && !isCli) continue;
      if (rule.scope === 'visible') {
        if (lineIsComment) continue;
        // Skip internal JS files unless inside string literals or docs/CLI/i18n
        if (isJsLike) {
          const strs = codeOnly.match(/(['"`])(?:\\.|(?!\1).)*\1/g);
          if (!strs || !strs.length) continue;
          const joinedStrs = strs.join(' ');
          // Skip embedded CSS comment lines inside template literals
          if (/^\s*\/\*[\s\S]*\*\/\s*$/.test(trimmed)) continue;
          rule.regex.lastIndex = 0;
          const m = joinedStrs.match(rule.regex);
          if (m && m.length) {
            blocking.push({
              file: normRel,
              line: idx + 1,
              rule: rule.id,
              label: rule.label,
              match: m[0],
              preview: trimmed.slice(0, 140)
            });
          }
          continue;
        }
        if (!isDocOrScript) continue;
      }

      const targetText = rule.scope === 'cli' ? codeOnly : maskedLine;
      rule.regex.lastIndex = 0;
      const m = targetText.match(rule.regex);
      if (m && m.length) {
        blocking.push({
          file: normRel,
          line: idx + 1,
          rule: rule.id,
          label: rule.label,
          match: m[0],
          preview: trimmed.slice(0, 140)
        });
      }
    }

    if (lineIsComment) {
      for (const rule of ADVISORY_RULES) {
        rule.regex.lastIndex = 0;
        const m = maskedLine.match(rule.regex);
        if (m && m.length) advisory[rule.id] += m.length;
      }
    }
  }

  return { blocking, advisory };
}

function walkSourceFiles(dir, relBase = '') {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(ent.name)) continue;
    const full = path.join(dir, ent.name);
    const rel = relBase ? `${relBase}/${ent.name}` : ent.name;
    if (ent.isDirectory()) {
      out.push(...walkSourceFiles(full, rel));
    } else {
      const ext = path.extname(ent.name).toLowerCase();
      if (!TEXT_EXTENSIONS.has(ext)) continue;
      if (rel.endsWith('.test.js')) continue;
      out.push({ rel, full });
    }
  }
  return out;
}

function aggregateScan(entries, whitelist) {
  const blocking = [];
  const advisory = {};
  for (const r of ADVISORY_RULES) advisory[r.id] = 0;
  let scannedFiles = 0;

  for (const item of entries) {
    const ext = path.extname(item.rel).toLowerCase();
    if (!TEXT_EXTENSIONS.has(ext)) continue;
    const content = item.content !== undefined ? item.content : fs.readFileSync(item.full, 'utf8');
    const res = scanTextContent(item.rel, content, whitelist);
    blocking.push(...res.blocking);
    for (const [k, v] of Object.entries(res.advisory)) {
      advisory[k] = (advisory[k] || 0) + v;
    }
    scannedFiles++;
  }
  return { scannedFiles, blocking, advisory };
}

function runCheckClean(options = {}) {
  const rootDir = options.rootDir ? path.resolve(options.rootDir) : ROOT_DIR;
  const whitelist = loadWhitelist();
  const source = aggregateScan(walkSourceFiles(rootDir), whitelist);
  return {
    ok: source.blocking.length === 0,
    totalBlocking: source.blocking.length,
    source,
    whitelistFileCount: whitelist.fileSet.size,
    whitelistPatternCount: whitelist.patterns.length
  };
}

function formatReport(report) {
  const lines = [];
  lines.push('Clean Check Summary');
  lines.push(`- Whitelist loaded: ${report.whitelistFileCount} file rules, ${report.whitelistPatternCount} pattern rules`);
  lines.push(`- Source files scanned: ${report.source.scannedFiles} | blocking: ${report.source.blocking.length} | advisory (comment absolute words): ${report.source.advisory['comment-absolute-words'] || 0}`);
  const hits = report.source.blocking;
  if (hits.length > 0) {
    lines.push('');
    lines.push(`Blocking hits (${hits.length}):`);
    for (const h of hits.slice(0, 60)) {
      lines.push(`  ${h.file}:${h.line} (${h.rule}: "${h.match}") -> ${h.preview}`);
    }
    if (hits.length > 60) lines.push(`  ... and ${hits.length - 60} more blocking hits.`);
  } else {
    lines.push('Result: PASS (0 blocking hits)');
  }
  return lines.join('\n');
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf('--out');
  const outPath = (outIdx !== -1 && args[outIdx + 1]) ? path.resolve(args[outIdx + 1]) : null;
  const report = runCheckClean();
  const formatted = formatReport(report);
  console.log(formatted);
  if (outPath) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, `${formatted}\n`, 'utf8');
  }
  if (!report.ok) process.exit(1);
}

module.exports = { runCheckClean, formatReport, scanTextContent };
