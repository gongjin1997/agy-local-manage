'use strict';

/**
 * Generates an isolated, offline dataset for the agy console demo and screenshots.
 * Nothing touches the real agy directory, state directory, processes or network.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { EventEmitter } = require('events');
const { buildAccountScopeKey } = require('../../meter-cli-agy');
const { loadSqlite } = require('../../meter-cli-convdb');

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const DEMO_MODELS = [
  { id: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro', modelEnum: 'MODEL_PLACEHOLDER_M310', pool: 'gemini', weight: 38, tps: 118, ttft: 1.55, ctxMax: 1048576 },
  { id: 'claude-sonnet-5.5', label: 'Claude Sonnet 5.5', modelEnum: 'MODEL_PLACEHOLDER_M403', pool: 'thirdParty', weight: 23, tps: 94, ttft: 1.9, ctxMax: 200000 },
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', modelEnum: 'MODEL_PLACEHOLDER_M318', pool: 'gemini', weight: 18, tps: 152, ttft: 0.85, ctxMax: 1048576 },
  { id: 'claude-opus-5.5', label: 'Claude Opus 5.5', modelEnum: 'MODEL_PLACEHOLDER_M400', pool: 'thirdParty', weight: 11, tps: 72, ttft: 2.65, ctxMax: 200000 },
  { id: 'gpt-5.2', label: 'GPT-5.2', modelEnum: 'MODEL_PLACEHOLDER_M900', pool: 'thirdParty', weight: 10, tps: 106, ttft: 1.4, ctxMax: 256000 }
];

const DEMO_SESSION_TITLES = [
  { title: '升级 Terraform provider 版本', folder: 'infra' },
  { title: '排查队列消费者内存泄漏', folder: 'api' },
  { title: '为导出接口添加流式分页', folder: 'api' },
  { title: '梳理 OpenAPI 鉴权文档', folder: 'docs' },
  { title: '修复深色模式下图表网格线对比度', folder: 'web' },
  { title: '优化商品搜索缓存失效策略', folder: 'api' },
  { title: '补充结算单对账脚本单测', folder: 'api' },
  { title: '重构前端表单校验提示组件', folder: 'web' },
  { title: '配置多区域健康检查探针', folder: 'infra' },
  { title: '迁移旧版定时任务到队列调度', folder: 'infra' },
  { title: '修复移动端抽屉菜单滚动穿透', folder: 'web' },
  { title: '整理发布清单与回滚手册', folder: 'docs' },
  { title: '优化报表 SQL 联合索引', folder: 'api' },
  { title: '实现 Webhook 签名轮换支持', folder: 'api' },
  { title: '更新国际化日期格式化工具', folder: 'web' },
  { title: '压缩静态资源并调整缓存头', folder: 'web' },
  { title: '排查日志采集器句柄未释放问题', folder: 'infra' },
  { title: '编写本地联调环境搭建指南', folder: 'docs' },
  { title: '拆分权限中间件和审计日志模块', folder: 'api' },
  { title: '调整通知弹窗队列和键盘焦点', folder: 'web' },
  { title: '补充数据库迁移脚本幂等检查', folder: 'infra' },
  { title: '为批量导入任务增加进度查询', folder: 'api' },
  { title: '清理过期的特性开关和配置项', folder: 'web' },
  { title: '整理性能压测基线与瓶颈记录', folder: 'docs' },
  { title: '优化图片上传并发限流参数', folder: 'api' },
  { title: '修复表格固定列在 Safari 错位', folder: 'web' },
  { title: '给网关熔断器增加指标上报', folder: 'infra' },
  { title: '重写发票 PDF 模板页眉排版', folder: 'web' },
  { title: '检查第三方 SDK 依赖升级说明', folder: 'docs' },
  { title: '修复时区切换导致日报跨天偏移', folder: 'api' },
  { title: '收敛容器启动环境变量校验', folder: 'infra' },
  { title: '补全账单详情页空态与错误提示', folder: 'web' },
  { title: '加速集成测试数据准备夹具', folder: 'api' },
  { title: '完善故障排查与告警响应手册', folder: 'docs' },
  { title: '优化 WebSocket 断线重连退避', folder: 'web' },
  { title: '给慢查询日志加上链路追踪标识', folder: 'infra' }
];

function createRng(seed = 20261211) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function demoUuid(index) {
  const hex = Number(index).toString(16).padStart(12, '0');
  return `de000000-0000-4000-8000-${hex}`;
}

function makeFakeJwt(email) {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ email, sub: `demo-${email.split('@')[0]}` })).toString('base64url');
  return `${header}.${payload}.demo`;
}

function makeFakeCredential(email) {
  return {
    token: {
      access_token: `demo_access_${email.split('@')[0]}`,
      token_type: 'Bearer',
      refresh_token: `demo_refresh_${email.split('@')[0]}`,
      expiry: '2030-01-01T00:00:00.000Z',
      expires_in: 3600
    },
    auth_method: 'consumer',
    id_token: makeFakeJwt(email),
    id_token_email: email
  };
}

function makeQuotaGroups(spec, nowMs) {
  const iso = offsetMs => new Date(nowMs + offsetMs).toISOString();
  return [
    {
      name: 'Gemini',
      description: 'Gemini models',
      buckets: [
        { id: 'gemini_5h', name: '5H', window: '5h', windowKey: '5h', remainingFraction: spec.gemini5h.frac, resetTime: iso(spec.gemini5h.resetMs) },
        { id: 'gemini_7d', name: '7D', window: '7d', windowKey: '7d', remainingFraction: spec.gemini7d.frac, resetTime: iso(spec.gemini7d.resetMs) }
      ]
    },
    {
      name: 'Claude / GPT',
      description: 'Third-party models',
      buckets: [
        { id: 'tp_5h', name: '5H', window: '5h', windowKey: '5h', remainingFraction: spec.tp5h.frac, resetTime: iso(spec.tp5h.resetMs) },
        { id: 'tp_7d', name: '7D', window: '7d', windowKey: '7d', remainingFraction: spec.tp7d.frac, resetTime: iso(spec.tp7d.resetMs) }
      ]
    }
  ];
}

// ----- minimal protobuf encoder for gen_metadata rows -----
function encodeVarint(n) {
  const out = [];
  let v = Math.max(0, Math.floor(Number(n) || 0));
  while (v >= 0x80) {
    out.push((v % 128) | 0x80);
    v = Math.floor(v / 128);
  }
  out.push(v);
  return Buffer.from(out);
}
const pbBytes = (field, buf) => Buffer.concat([encodeVarint(field * 8 + 2), encodeVarint(buf.length), buf]);
const pbVarint = (field, val) => Buffer.concat([encodeVarint(field * 8), encodeVarint(val)]);
const pbText = (field, str) => pbBytes(field, Buffer.from(String(str), 'utf8'));
function pbDuration(field, sec) {
  const whole = Math.floor(sec);
  const nanos = Math.round((sec - whole) * 1e9);
  const parts = [];
  if (whole > 0) parts.push(pbVarint(1, whole));
  if (nanos > 0) parts.push(pbVarint(2, nanos));
  return pbBytes(field, Buffer.concat(parts));
}

function encodeGenMetadataRow({ step, model, input, cache, output, thinking, ttftSec, streamSec, ctxUsed, ctxMax }) {
  const inner = [];
  inner.push(pbBytes(4, Buffer.concat([
    pbVarint(2, input),
    pbVarint(3, output),
    pbVarint(5, cache),
    pbVarint(9, thinking || 0),
    pbText(7, `demo-resp-${step}`)
  ])));
  inner.push(pbBytes(9, pbBytes(10, Buffer.concat([
    pbVarint(1, ctxUsed),
    pbVarint(4, ctxMax)
  ]))));
  inner.push(pbDuration(11, ttftSec));
  inner.push(pbDuration(12, streamSec));
  inner.push(pbText(19, model.id));
  inner.push(pbBytes(20, Buffer.concat([pbText(1, 'model_enum'), pbText(2, model.modelEnum)])));
  inner.push(pbText(21, model.label));
  return Buffer.concat([
    pbBytes(2, encodeVarint(step)),
    pbBytes(1, Buffer.concat(inner))
  ]);
}

function writeConvDb(agCliDir, sessionId, rows) {
  const sqlite = loadSqlite();
  if (!sqlite || !rows.length) return false;
  const dir = path.join(agCliDir, 'conversations');
  fs.mkdirSync(dir, { recursive: true });
  const db = new sqlite.DatabaseSync(path.join(dir, `${sessionId}.db`));
  try {
    db.exec('CREATE TABLE IF NOT EXISTS gen_metadata (idx INTEGER PRIMARY KEY, data BLOB, size INTEGER)');
    const insert = db.prepare('INSERT INTO gen_metadata (data, size) VALUES (?, ?)');
    db.exec('BEGIN');
    for (const row of rows) {
      const buf = encodeGenMetadataRow(row);
      insert.run(buf, buf.length);
    }
    db.exec('COMMIT');
  } finally {
    try { db.close(); } catch {}
  }
  return true;
}

function writeTranscript(agCliDir, sessionId, entries, mtimeMs) {
  const file = path.join(agCliDir, 'brain', sessionId, '.system_generated', 'logs', 'transcript.jsonl');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, entries.map(e => JSON.stringify(e)).join('\n') + '\n');
  if (mtimeMs) {
    const dt = new Date(mtimeMs);
    try { fs.utimesSync(file, dt, dt); } catch {}
  }
  return file;
}

function pickModel(rng, preferred = null) {
  if (preferred) return DEMO_MODELS.find(m => m.label === preferred) || DEMO_MODELS[0];
  let r = rng() * 100;
  for (const model of DEMO_MODELS) {
    r -= model.weight;
    if (r <= 0) return model;
  }
  return DEMO_MODELS[0];
}

function makeTiming(model, output, rng) {
  const speedFactor = 0.78 + rng() * 0.44;
  const tps = Math.max(20, model.tps * speedFactor);
  const streamSec = Math.max(0.35, Math.round((output / tps) * 100) / 100);
  const ttftSec = Math.max(0.35, Math.round((model.ttft * (0.72 + rng() * 0.56)) * 100) / 100);
  return { ttftSec, streamSec };
}

function buildActiveWebSession({ sessionId, workDir, nowMs, rng, useDb }) {
  const model = DEMO_MODELS[0]; // Gemini 3.1 Pro
  const cwd = path.join(workDir, 'web');
  const startMs = nowMs - 36 * MINUTE_MS;
  const iso = ms => new Date(ms).toISOString();
  const entries = [];
  const dbRows = [];
  let step = 1;

  entries.push({
    type: 'USER_INPUT',
    step_index: 0,
    created_at: iso(startMs),
    content: '登录页在 375px 宽的屏幕上按钮被挤出去了，修一下布局，然后跑一遍 npm test'
  });

  // 34 requests climbing to ~955K context (91% of 1M window -> triggers context warning + /compact hint).
  const totalSteps = 34;
  for (let i = 0; i < totalSteps; i++) {
    const atMs = startMs + Math.round(((i + 1) / (totalSteps + 2)) * 31 * MINUTE_MS);
    const cache = 36000 + Math.round((i / (totalSteps - 1)) * 876000);
    const input = 14000 + Math.round(rng() * 18000) + (i === 18 ? 22000 : 0);
    const output = 1400 + Math.round(rng() * 2400);
    const thinking = 300 + Math.round(rng() * 600);
    const { ttftSec, streamSec } = makeTiming(model, output, rng);
    const ctxUsed = input + cache + output;

    const recordStep = step++;
    if (useDb) {
      dbRows.push({ step: recordStep, model, input, cache, output, thinking, ttftSec, streamSec, ctxUsed, ctxMax: model.ctxMax });
    }

    const baseCall = {
      type: 'PLANNER_RESPONSE',
      step_index: recordStep,
      created_at: iso(atMs),
      input_tokens: input,
      cache_read_tokens: cache,
      output_tokens: output,
      ...(useDb ? {} : {
        chatModel: {
          modelDisplayName: model.label,
          usage: { inputTokens: input, cacheReadTokens: cache, outputTokens: output, thinkingOutputTokens: thinking },
          timeToFirstToken: `${ttftSec}s`,
          streamingDuration: `${streamSec}s`
        }
      })
    };

    // Sprinkle realistic file reads, edits and commands across the session.
    const fileOps = [
      { idx: 1, name: 'read_file', args: { Path: path.join(cwd, 'src/pages/login.tsx') } },
      { idx: 3, name: 'read_file', args: { Path: path.join(cwd, 'src/styles/auth.css') } },
      { idx: 5, name: 'read_file', args: { Path: path.join(cwd, 'src/components/FormCard.tsx') } },
      { idx: 7, name: 'read_file', args: { Path: path.join(cwd, 'src/components/PrimaryButton.tsx') } },
      { idx: 9, name: 'read_file', args: { Path: path.join(cwd, 'src/styles/tokens.css') } },
      { idx: 11, name: 'read_file', args: { Path: path.join(cwd, 'package.json') } },
      { idx: 13, name: 'edit_file', args: { Path: path.join(cwd, 'src/styles/auth.css'), TargetContent: '.auth-actions { display: flex; gap: 12px; }', ReplacementContent: '.auth-actions {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 10px;\n  width: 100%;\n}\n.auth-actions > button { flex: 1 1 140px; }' } },
      { idx: 15, name: 'edit_file', args: { Path: path.join(cwd, 'src/pages/login.tsx'), TargetContent: '<div className="login-footer"><Button>登录</Button></div>', ReplacementContent: '<div className="auth-actions">\n  <Button fullWidth>登录</Button>\n  <Button variant="ghost">切换方式</Button>\n</div>' } },
      { idx: 17, name: 'edit_file', args: { Path: path.join(cwd, 'src/components/FormCard.tsx'), TargetContent: 'padding: 32px;', ReplacementContent: 'padding: clamp(18px, 4vw, 32px);\nmax-width: 100%;' } },
      { idx: 19, name: 'read_file', args: { Path: path.join(cwd, 'src/pages/login.test.tsx') } },
      { idx: 21, name: 'edit_file', args: { Path: path.join(cwd, 'src/pages/login.test.tsx'), TargetContent: 'expect(btn).toBeVisible();', ReplacementContent: 'expect(btn).toBeVisible();\nexpect(card.scrollWidth).toBeLessThanOrEqual(375);' } },
      { idx: 23, name: 'read_file', args: { Path: path.join(cwd, 'src/styles/layout.css') } },
      { idx: 25, name: 'read_file', args: { Path: path.join(cwd, 'tsconfig.json') } },
      { idx: 27, name: 'read_file', args: { Path: path.join(cwd, 'vite.config.ts') } }
    ];
    const op = fileOps.find(o => o.idx === i);
    if (op) {
      baseCall.tool_calls = [{ name: op.name, args: op.args }];
      entries.push(baseCall);
      entries.push({
        type: 'GENERIC',
        step_index: step++,
        created_at: iso(atMs + 1200),
        content: `Created At: ${iso(atMs + 300)}\nCompleted At: ${iso(atMs + 1200)}\nOK`
      });
      continue;
    }

    if (i === 29) {
      // Failed lint command with realistic output
      const cmdStart = nowMs - 7 * MINUTE_MS;
      const cmdEnd = cmdStart + 27 * 1000;
      baseCall.created_at = iso(cmdStart);
      baseCall.content = '改完窄屏样式后先跑一遍 lint 检查。';
      baseCall.tool_calls = [{ name: 'run_command', args: { CommandLine: 'npm run lint -- --max-warnings 0', Cwd: cwd } }];
      entries.push(baseCall);
      entries.push({
        type: 'GENERIC',
        step_index: step++,
        created_at: iso(cmdEnd),
        content: [
          `Created At: ${iso(cmdStart)}`,
          `Completed At: ${iso(cmdEnd)}`,
          'src/pages/login.tsx',
          "  12:7  error  'unused' is assigned a value but never used  no-unused-vars",
          '',
          '1 problem (1 error, 0 warnings)',
          'Command exited with code 1.'
        ].join('\n')
      });
      continue;
    }

    if (i === 31) {
      // Completed curl command whose Bearer token gets masked by meter-cli-session-tools.js
      const cmdStart = nowMs - 5 * MINUTE_MS;
      const cmdEnd = cmdStart + 6 * 1000;
      baseCall.created_at = iso(cmdStart);
      baseCall.content = '移除未使用的变量后，顺手确认本地网关探活接口返回 200。';
      baseCall.tool_calls = [{
        name: 'run_command',
        args: { CommandLine: 'curl -s -H "Authorization: Bearer demo_secret_token_9876543210" https://example.invalid/api/ping', Cwd: cwd }
      }];
      entries.push(baseCall);
      entries.push({
        type: 'GENERIC',
        step_index: step++,
        created_at: iso(cmdEnd),
        content: `Created At: ${iso(cmdStart)}\nCompleted At: ${iso(cmdEnd)}\n{"ok":true,"status":"ready"}\nCommand exited with code 0.`
      });
      continue;
    }

    if (i === totalSteps - 1) {
      // Currently running command (no tool result yet -> shows as 运行中)
      const cmdStart = nowMs - 2 * MINUTE_MS;
      baseCall.created_at = iso(cmdStart);
      baseCall.content = '现在运行测试套件验证 375px 视口下的登录页布局回归。';
      baseCall.tool_calls = [{ name: 'run_command', args: { CommandLine: 'npm test', Cwd: cwd } }];
      entries.push(baseCall);
      continue;
    }

    entries.push(baseCall);
  }

  return {
    sessionId,
    title: '修复登录页在窄屏下的布局',
    cwd,
    runStatus: 'RUNNING',
    stepCount: step,
    lastActiveMs: nowMs - MINUTE_MS,
    entries,
    dbRows
  };
}

function buildActiveQuotaSession({ sessionId, workDir, nowMs, rng, useDb }) {
  const model = DEMO_MODELS[1]; // Claude Sonnet 5.5 (200K budget)
  const cwd = path.join(workDir, 'infra');
  const startMs = nowMs - 51 * MINUTE_MS;
  const iso = ms => new Date(ms).toISOString();
  const entries = [];
  const dbRows = [];
  let step = 1;

  entries.push({
    type: 'USER_INPUT',
    step_index: 0,
    created_at: iso(startMs),
    content: '支付回调失败时现在会无限重试，改成指数退避，最多 5 次'
  });

  const count = 18;
  for (let i = 0; i < count; i++) {
    const atMs = startMs + Math.round(((i + 1) / (count + 1)) * 43 * MINUTE_MS);
    const cache = 28000 + Math.round((i / (count - 1)) * 188000);
    const input = 9000 + Math.round(rng() * 11000);
    const output = 1200 + Math.round(rng() * 1800);
    const thinking = 260 + Math.round(rng() * 400);
    const { ttftSec, streamSec } = makeTiming(model, output, rng);
    const recStep = step++;
    if (useDb) dbRows.push({ step: recStep, model, input, cache, output, thinking, ttftSec, streamSec, ctxUsed: input + cache + output, ctxMax: model.ctxMax });
    entries.push({
      type: 'PLANNER_RESPONSE',
      step_index: recStep,
      created_at: iso(atMs),
      input_tokens: input,
      cache_read_tokens: cache,
      output_tokens: output,
      ...(useDb ? {} : {
        chatModel: {
          modelDisplayName: model.label,
          usage: { inputTokens: input, cacheReadTokens: cache, outputTokens: output, thinkingOutputTokens: thinking },
          timeToFirstToken: `${ttftSec}s`,
          streamingDuration: `${streamSec}s`
        }
      })
    });
  }

  entries.push({
    type: 'ERROR',
    step_index: step++,
    created_at: iso(nowMs - 6 * MINUTE_MS),
    error: 'RESOURCE_EXHAUSTED: You have exhausted your capacity on this model. Your quota will reset after 2h.'
  });

  return {
    sessionId,
    title: '重构支付回调的重试逻辑',
    cwd,
    runStatus: 'RUNNING',
    stepCount: step,
    lastActiveMs: nowMs - 6 * MINUTE_MS,
    entries,
    dbRows
  };
}

function buildActiveStalledSession({ sessionId, workDir, nowMs, rng, useDb }) {
  const model = DEMO_MODELS[0]; // Gemini 3.1 Pro
  const cwd = path.join(workDir, 'api');
  const startMs = nowMs - 181 * MINUTE_MS;
  const iso = ms => new Date(ms).toISOString();
  const entries = [];
  const dbRows = [];
  let step = 1;

  entries.push({
    type: 'USER_INPUT',
    step_index: 0,
    created_at: iso(startMs),
    content: '给 GET /orders 加上分页（page、pageSize），并补上单元测试'
  });

  const count = 16;
  for (let i = 0; i < count; i++) {
    const atMs = startMs + Math.round(((i + 1) / count) * 156 * MINUTE_MS);
    const cache = 24000 + Math.round((i / (count - 1)) * 310000);
    const input = 10000 + Math.round(rng() * 14000);
    const output = 1500 + Math.round(rng() * 2000);
    const thinking = 250 + Math.round(rng() * 400);
    const { ttftSec, streamSec } = makeTiming(model, output, rng);
    const recStep = step++;
    if (useDb) dbRows.push({ step: recStep, model, input, cache, output, thinking, ttftSec, streamSec, ctxUsed: input + cache + output, ctxMax: model.ctxMax });
    entries.push({
      type: 'PLANNER_RESPONSE',
      step_index: recStep,
      created_at: iso(atMs),
      input_tokens: input,
      cache_read_tokens: cache,
      output_tokens: output,
      ...(useDb ? {} : {
        chatModel: {
          modelDisplayName: model.label,
          usage: { inputTokens: input, cacheReadTokens: cache, outputTokens: output, thinkingOutputTokens: thinking },
          timeToFirstToken: `${ttftSec}s`,
          streamingDuration: `${streamSec}s`
        }
      })
    });
  }

  return {
    sessionId,
    title: '给订单接口补充分页和单元测试',
    cwd,
    runStatus: 'RUNNING',
    stepCount: step,
    lastActiveMs: nowMs - 24 * MINUTE_MS,
    entries,
    dbRows
  };
}

function buildActiveWaitingSession({ sessionId, workDir, nowMs, rng, useDb }) {
  const model = DEMO_MODELS[2]; // Gemini 3.8 Flash
  const cwd = path.join(workDir, 'docs');
  const startMs = nowMs - 21 * MINUTE_MS;
  const iso = ms => new Date(ms).toISOString();
  const entries = [];
  const dbRows = [];
  let step = 1;

  entries.push({
    type: 'USER_INPUT',
    step_index: 0,
    created_at: iso(startMs),
    content: '整理部署文档'
  });

  const count = 8;
  for (let i = 0; i < count; i++) {
    const atMs = startMs + Math.round(((i + 1) / count) * 18 * MINUTE_MS);
    const cache = 12000 + i * 7600;
    const input = 4500 + Math.round(rng() * 4500);
    const output = 900 + Math.round(rng() * 1400);
    const thinking = 120 + Math.round(rng() * 250);
    const { ttftSec, streamSec } = makeTiming(model, output, rng);
    const recStep = step++;
    if (useDb) dbRows.push({ step: recStep, model, input, cache, output, thinking, ttftSec, streamSec, ctxUsed: input + cache + output, ctxMax: model.ctxMax });
    entries.push({
      type: 'PLANNER_RESPONSE',
      step_index: recStep,
      created_at: iso(atMs),
      input_tokens: input,
      cache_read_tokens: cache,
      output_tokens: output,
      ...(i === count - 1 ? { content: '已经整理好环境准备、首次启动和回滚步骤，需要顺带加上反向代理示例吗？' } : {}),
      ...(useDb ? {} : {
        chatModel: {
          modelDisplayName: model.label,
          usage: { inputTokens: input, cacheReadTokens: cache, outputTokens: output, thinkingOutputTokens: thinking },
          timeToFirstToken: `${ttftSec}s`,
          streamingDuration: `${streamSec}s`
        }
      })
    });
  }

  return {
    sessionId,
    title: '整理部署文档',
    cwd,
    runStatus: 'IDLE',
    stepCount: step,
    lastActiveMs: nowMs - 3 * MINUTE_MS,
    entries,
    dbRows
  };
}

function buildHistoricalSession({ sessionId, title, cwd, endMs, reqCount, rng, useDb, preferredModel = null, parentSessionId = null }) {
  const iso = ms => new Date(ms).toISOString();
  const primaryModel = pickModel(rng, preferredModel);
  const spanMs = Math.min(4 * HOUR_MS, Math.max(12 * MINUTE_MS, reqCount * 90 * 1000));
  const startMs = endMs - spanMs;
  const entries = [];
  const dbRows = [];
  let step = 1;

  entries.push({
    type: 'USER_INPUT',
    step_index: 0,
    created_at: iso(startMs),
    content: title
  });

  let runningCache = 18000 + Math.round(rng() * 35000);
  for (let i = 0; i < reqCount; i++) {
    // Occasional secondary model call inside the same session.
    const model = rng() < 0.86 ? primaryModel : pickModel(rng);
    const atMs = startMs + Math.round(((i + 1) / (reqCount + 1)) * spanMs);
    const input = 9000 + Math.round(rng() * 24000);
    runningCache = Math.min(model.ctxMax - 20000, runningCache + Math.round(input * 0.45));
    // Simulate a context compaction in long sessions.
    if (i > 20 && runningCache > 180000 && i % 24 === 0) runningCache = 24000;
    const output = 900 + Math.round(rng() * 2800);
    const thinking = 150 + Math.round(rng() * 500);
    const { ttftSec, streamSec } = makeTiming(model, output, rng);
    const recStep = step++;
    const ctxUsed = input + runningCache + output;
    if (useDb) {
      dbRows.push({ step: recStep, model, input, cache: runningCache, output, thinking, ttftSec, streamSec, ctxUsed, ctxMax: model.ctxMax });
    }
    entries.push({
      type: 'PLANNER_RESPONSE',
      step_index: recStep,
      created_at: iso(atMs),
      input_tokens: input,
      cache_read_tokens: runningCache,
      output_tokens: output,
      ...(useDb ? {} : {
        chatModel: {
          modelDisplayName: model.label,
          usage: { inputTokens: input, cacheReadTokens: runningCache, outputTokens: output, thinkingOutputTokens: thinking },
          timeToFirstToken: `${ttftSec}s`,
          streamingDuration: `${streamSec}s`
        }
      })
    });
  }

  return {
    sessionId,
    title,
    cwd,
    runStatus: 'IDLE',
    stepCount: step,
    lastActiveMs: endMs,
    parentSessionId,
    entries,
    dbRows
  };
}

/** Creates an isolated temporary demo environment with accounts, sessions, transcripts, session DBs and fake processes. */
function createDemoFixtures(options = {}) {
  const nowMs = Number(options.nowMs) || Date.now();
  const root = options.rootDir
    ? path.resolve(options.rootDir)
    : fs.mkdtempSync(path.join(os.tmpdir(), 'agy-console-demo-'));
  const agCliDir = path.join(root, 'cli');
  const stateDir = path.join(root, 'state');
  const workDir = path.join(root, 'work');
  const binDir = path.join(root, 'bin');

  for (const dir of [
    agCliDir,
    path.join(agCliDir, 'brain'),
    path.join(agCliDir, 'cache'),
    path.join(agCliDir, 'presence'),
    stateDir,
    binDir,
    workDir,
    path.join(workDir, 'web'),
    path.join(workDir, 'api'),
    path.join(workDir, 'infra'),
    path.join(workDir, 'docs')
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }

  // Placeholder agy executable inside the temp dir so offline runs work without agy installed.
  const cliPath = path.join(binDir, process.platform === 'win32' ? 'agy.cmd' : 'agy');
  fs.writeFileSync(cliPath, process.platform === 'win32' ? '@echo agy 1.12.0-demo\r\n' : '#!/bin/sh\necho "agy 1.12.0-demo"\n', { mode: 0o755 });

  // 1. Accounts (4 saved accounts with distinct quotas & states; alice is active).
  const accountSpecs = [
    {
      email: 'alice@example.com',
      active: true,
      disabled: false,
      quota: {
        gemini5h: { frac: 0.04, resetMs: 2 * HOUR_MS + 24 * MINUTE_MS },
        gemini7d: { frac: 0.52, resetMs: 2 * DAY_MS + 13 * HOUR_MS },
        tp5h: { frac: 0.31, resetMs: 1 * HOUR_MS + 12 * MINUTE_MS },
        tp7d: { frac: 0.66, resetMs: 4 * DAY_MS + 2 * HOUR_MS }
      }
    },
    {
      email: 'bob@example.com',
      active: false,
      disabled: false,
      quota: {
        gemini5h: { frac: 0.91, resetMs: 4 * HOUR_MS + 18 * MINUTE_MS },
        gemini7d: { frac: 0.88, resetMs: 5 * DAY_MS + 9 * HOUR_MS },
        tp5h: { frac: 0.77, resetMs: 3 * HOUR_MS + 42 * MINUTE_MS },
        tp7d: { frac: 0.70, resetMs: 4 * DAY_MS + 14 * HOUR_MS }
      }
    },
    {
      email: 'dave@example.com',
      active: false,
      disabled: true,
      quota: {
        gemini5h: { frac: 0.62, resetMs: 3 * HOUR_MS + 5 * MINUTE_MS },
        gemini7d: { frac: 0.41, resetMs: 3 * DAY_MS + 18 * HOUR_MS },
        tp5h: { frac: 0.06, resetMs: 1 * HOUR_MS + 35 * MINUTE_MS },
        tp7d: { frac: 0.55, resetMs: 2 * DAY_MS + 20 * HOUR_MS }
      }
    },
    {
      email: 'carol@example.com',
      active: false,
      disabled: false,
      quota: null,
      quotaError: {
        code: 'AGY_LOGIN_REQUIRED',
        message: '这个账号的登录已失效，需要重新登录。',
        atMs: nowMs - 25 * MINUTE_MS
      }
    }
  ];

  const storeAccounts = {};
  const quotaByEmail = new Map();
  for (let i = 0; i < accountSpecs.length; i++) {
    const spec = accountSpecs[i];
    const credential = makeFakeCredential(spec.email);
    const groups = spec.quota ? makeQuotaGroups(spec.quota, nowMs) : null;
    if (groups) quotaByEmail.set(spec.email, groups);
    storeAccounts[spec.email] = {
      email: spec.email,
      credential,
      addedAtMs: nowMs - (60 - i * 8) * DAY_MS,
      lastUsedAtMs: spec.active ? nowMs - MINUTE_MS : nowMs - (i + 1) * 3 * DAY_MS,
      ...(spec.disabled ? { disabled: true } : {}),
      ...(groups ? { quota: { updatedAtMs: nowMs - 25 * 1000, groups } } : {}),
      ...(spec.quotaError ? { quotaError: spec.quotaError } : {})
    };
  }

  fs.writeFileSync(path.join(stateDir, 'cli-accounts-v1.json'), JSON.stringify({
    version: 1,
    accounts: storeAccounts
  }, null, 2) + '\n', { mode: 0o600 });

  // Active login credential file
  const tokenPath = path.join(agCliDir, 'antigravity-oauth-token');
  fs.writeFileSync(tokenPath, JSON.stringify(storeAccounts['alice@example.com'].credential, null, 2) + '\n', { mode: 0o600 });
  const tokenMtime = new Date(nowMs - 2 * DAY_MS);
  try { fs.utimesSync(tokenPath, tokenMtime, tokenMtime); } catch {}

  // agy settings & usage preferences
  fs.writeFileSync(path.join(agCliDir, 'settings.json'), JSON.stringify({
    model: 'Gemini 3.1 Pro',
    agentMode: 'accept-edits',
    contextWindow: '1M'
  }, null, 2) + '\n');

  fs.writeFileSync(path.join(stateDir, 'cli-console-usage.json'), JSON.stringify({
    version: 1,
    planMonthlyUsd: 20,
    contextBudgets: { 'Claude Sonnet 5.5': 200000 },
    contextAlertPct: 85
  }, null, 2) + '\n', { mode: 0o600 });

  // Login timeline attributing requests across alice, bob and dave over the last 65 days.
  const aliceId = buildAccountScopeKey('alice@example.com');
  const bobId = buildAccountScopeKey('bob@example.com');
  const daveId = buildAccountScopeKey('dave@example.com');
  fs.writeFileSync(path.join(stateDir, 'cli-account-timeline-v1.json'), JSON.stringify({
    version: 1,
    entries: [
      { accountId: daveId, email: 'dave@example.com', fromMs: nowMs - 65 * DAY_MS },
      { accountId: bobId, email: 'bob@example.com', fromMs: nowMs - 48 * DAY_MS },
      { accountId: aliceId, email: 'alice@example.com', fromMs: nowMs - 34 * DAY_MS },
      { accountId: bobId, email: 'bob@example.com', fromMs: nowMs - 18 * DAY_MS },
      { accountId: aliceId, email: 'alice@example.com', fromMs: nowMs - 11 * DAY_MS },
      { accountId: bobId, email: 'bob@example.com', fromMs: nowMs - 5 * DAY_MS },
      { accountId: aliceId, email: 'alice@example.com', fromMs: nowMs - 2 * DAY_MS - 4 * HOUR_MS }
    ]
  }, null, 2) + '\n', { mode: 0o600 });

  // 2. Sessions (~40 sessions, ~2,200+ requests; session DBs created when node:sqlite is available).
  const rng = createRng(20261211);
  const sqliteReady = Boolean(loadSqlite());
  const sessions = [];

  const sWeb = buildActiveWebSession({ sessionId: demoUuid(1), workDir, nowMs, rng, useDb: sqliteReady });
  const sApi = buildActiveStalledSession({ sessionId: demoUuid(2), workDir, nowMs, rng, useDb: sqliteReady });
  const sInfra = buildActiveQuotaSession({ sessionId: demoUuid(3), workDir, nowMs, rng, useDb: sqliteReady });
  const sDocs = buildActiveWaitingSession({ sessionId: demoUuid(4), workDir, nowMs, rng, useDb: sqliteReady });
  sessions.push(sWeb, sApi, sInfra, sDocs);

  // 36 historical sessions spanning 58 days (with denser recent 30 days and 1 subagent session).
  const dayOffsets = [
    0.22, 0.55, 1.1, 1.6, 2.2, 2.8, 3.3, 4.1, 4.9, 5.4,
    6.2, 7.1, 8.0, 9.2, 10.1, 11.4, 12.2, 13.5, 14.3, 15.6,
    17.1, 18.4, 19.8, 21.2, 22.6, 24.1, 25.5, 27.0, 28.4, 31.2,
    34.5, 38.0, 42.3, 46.7, 51.2, 56.4
  ];
  for (let i = 0; i < DEMO_SESSION_TITLES.length; i++) {
    const info = DEMO_SESSION_TITLES[i];
    const daysAgo = dayOffsets[i] ?? (i + 1);
    const endMs = Math.round(nowMs - daysAgo * DAY_MS);
    const reqCount = daysAgo < 15 ? 45 + Math.round(rng() * 45) : 35 + Math.round(rng() * 55);
    const useDb = sqliteReady && i < 18;
    const preferred = i % 5 === 0 ? 'Gemini 3.1 Pro'
      : i % 5 === 1 ? 'Claude Sonnet 5.5'
      : i % 5 === 2 ? 'Gemini 3.8 Flash'
      : i % 5 === 3 ? 'GPT-5.2'
      : 'Claude Opus 5.5';
    sessions.push(buildHistoricalSession({
      sessionId: demoUuid(10 + i),
      title: info.title,
      cwd: path.join(workDir, info.folder),
      endMs,
      reqCount,
      rng,
      useDb,
      preferredModel: preferred,
      parentSessionId: i === 2 ? sApi.sessionId : null
    }));
  }

  // Write transcripts, optional session DBs, presence locks, and conversation metadata.
  const conversationsMeta = {};
  let convDbCount = 0;
  let totalRequests = 0;
  for (const s of sessions) {
    writeTranscript(agCliDir, s.sessionId, s.entries, s.lastActiveMs);
    if (s.dbRows.length && writeConvDb(agCliDir, s.sessionId, s.dbRows)) convDbCount += 1;
    totalRequests += s.entries.filter(e => e.type === 'PLANNER_RESPONSE').length;
    conversationsMeta[s.sessionId] = {
      last_modified_time: new Date(s.lastActiveMs).toISOString(),
      summary: {
        Title: s.title,
        Preview: s.title,
        NumSteps: s.stepCount,
        WorkspaceURIs: [pathToFileURL(s.cwd).href],
        UpdatedAt: new Date(s.lastActiveMs).toISOString()
      }
    };
  }

  fs.writeFileSync(path.join(agCliDir, 'cache', 'conversation_metadata.json'), JSON.stringify({
    conversations: conversationsMeta
  }, null, 2) + '\n');

  // Optional conversation_summaries.db when node:sqlite is available (preserves status & parent subagent link).
  const sqlite = loadSqlite();
  if (sqlite) {
    const sumDb = new sqlite.DatabaseSync(path.join(agCliDir, 'conversation_summaries.db'));
    try {
      sumDb.exec(`
        CREATE TABLE IF NOT EXISTS conversation_summaries (
          conversation_id TEXT PRIMARY KEY,
          title TEXT,
          preview TEXT,
          step_count INTEGER,
          last_modified_time INTEGER,
          workspace_uris TEXT,
          status TEXT,
          parent_conversation_id TEXT
        )
      `);
      const ins = sumDb.prepare(
        'INSERT INTO conversation_summaries (conversation_id, title, preview, step_count, last_modified_time, workspace_uris, status, parent_conversation_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      );
      for (const s of sessions) {
        ins.run(s.sessionId, s.title, s.title, s.stepCount, s.lastActiveMs, JSON.stringify([pathToFileURL(s.cwd).href]), s.runStatus || 'IDLE', s.parentSessionId || '');
      }
    } finally {
      try { sumDb.close(); } catch {}
    }
  }

  // Presence locks for running sessions (PID 4104 intentionally has no lock pid so it shows as guessed).
  fs.writeFileSync(path.join(agCliDir, 'presence', `${sWeb.sessionId}.lock`), '4101\n');
  fs.writeFileSync(path.join(agCliDir, 'presence', `${sApi.sessionId}.lock`), '4102\n');
  fs.writeFileSync(path.join(agCliDir, 'presence', `${sInfra.sessionId}.lock`), '4103\n');

  // 3. Mutable fake agy processes (5 processes covering all major states).
  const liveProcesses = [
    { pid: 4101, ppid: 1, name: 'agy', cwd: path.join(workDir, 'web'), startedAtMs: nowMs - 36 * MINUTE_MS, argv: ['--conversation', sWeb.sessionId] },
    { pid: 4102, ppid: 1, name: 'agy', cwd: path.join(workDir, 'api'), startedAtMs: nowMs - 181 * MINUTE_MS, argv: ['--conversation', sApi.sessionId] },
    { pid: 4103, ppid: 1, name: 'agy', cwd: path.join(workDir, 'infra'), startedAtMs: nowMs - 51 * MINUTE_MS, argv: ['--conversation', sInfra.sessionId] },
    { pid: 4104, ppid: 1, name: 'agy', cwd: path.join(workDir, 'docs'), startedAtMs: nowMs - 21 * MINUTE_MS, argv: [] },
    { pid: 4105, ppid: 1, name: 'agy', cwd: workDir, startedAtMs: nowMs - (26 * HOUR_MS), argv: ['remote-control'] }
  ];

  // Offline mocks wired into createCliAccountsManager & startCliAccountUiServer.
  const modelsText = DEMO_MODELS.map(m => `${m.id}\t${m.label}`).join('\n') + '\n';
  const runAgy = async (args = []) => {
    const sub = String(args[0] || '');
    if (sub === 'models') return modelsText;
    if (sub === '--version' || sub === 'version') return 'agy 1.12.0-demo\n';
    return '';
  };

  const runUsage = async (profile = null) => {
    let email = 'alice@example.com';
    const file = profile?.tokenFile || tokenPath;
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (parsed?.id_token_email) email = parsed.id_token_email;
    } catch {}
    const groups = quotaByEmail.get(email);
    if (!groups) {
      const err = new Error('这个账号的登录已失效，需要重新登录。');
      err.code = 'AGY_LOGIN_REQUIRED';
      err.statusCode = 409;
      throw err;
    }
    return { status: 'SUCCESS', command: { name: 'usage', data: { groups } } };
  };

  const listProcesses = async () => liveProcesses.map(row => ({ ...row, argv: [...row.argv] }));

  const stopProcess = async (pid, opts = {}) => {
    const idx = liveProcesses.findIndex(p => p.pid === Number(pid));
    if (idx !== -1) liveProcesses.splice(idx, 1);
    return { pid: Number(pid), ok: true, method: opts.force ? 'kill' : 'term', children: 0 };
  };

  const launcher = {
    terminal: async () => ({ ok: true }),
    background: ({ logFile }) => {
      const child = new EventEmitter();
      child.pid = 9000 + Math.floor(Math.random() * 900);
      if (logFile) {
        try {
          fs.mkdirSync(path.dirname(logFile), { recursive: true });
          fs.writeFileSync(logFile, '[demo] 已在离线示例模式模拟执行后台任务。\n');
        } catch {}
      }
      setTimeout(() => child.emit('exit', 0, null), 120);
      return child;
    }
  };

  const cleanup = () => {
    try { fs.rmSync(root, { recursive: true, force: true }); } catch {}
  };

  return {
    root,
    agCliDir,
    stateDir,
    workDir,
    cliPath,
    nowMs,
    sessions: {
      web: sWeb.sessionId,
      api: sApi.sessionId,
      infra: sInfra.sessionId,
      docs: sDocs.sessionId,
      count: sessions.length,
      convDbCount,
      totalRequests
    },
    runAgy,
    runUsage,
    listProcesses,
    stopProcess,
    launcher,
    cleanup
  };
}

module.exports = {
  DEMO_MODELS,
  createDemoFixtures
};
