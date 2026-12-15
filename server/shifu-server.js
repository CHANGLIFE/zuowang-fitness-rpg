#!/usr/bin/env node
/* ============================================================
 * 坐忘诀 · 后端服务
 *   1. 静态托管 ../zuowang
 *   2. POST /api/shifu    AI 师尊（建议 / 调整 / 分析 / 周复盘 / 对话）
 *   3. POST /api/story    说书人剧情
 *   4. GET  /api/health   连接状态
 *   5. GET  /api/config   读模型配置（只回是否已配密钥，不回密钥本身）
 *      POST /api/config   写模型配置到 server/.env（只接受本机回环请求）
 *
 * 密钥只从环境变量或 server/.env 读进本进程内存，绝不下发到浏览器，
 * 也不出现在任何响应、错误信息或日志里。
 *
 * 启动：node server/shifu-server.js
 * 依赖：Node 18+（用内置 fetch），无第三方包
 * ============================================================ */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', 'zuowang');

/* ---------- .env ---------- */
function loadEnv(file) {
  let txt;
  try { txt = fs.readFileSync(file, 'utf8'); } catch (e) { return; }
  txt.split(/\r?\n/).forEach(function (line) {
    if (/^\s*#/.test(line)) return;
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m) return;
    let v = m[2];
    if ((v[0] === '"' && v[v.length - 1] === '"') || (v[0] === "'" && v[v.length - 1] === "'")) v = v.slice(1, -1);
    if (!(m[1] in process.env)) process.env[m[1]] = v;
  });
}
const ENV_FILE = process.env.SHIFU_ENV_FILE || path.join(__dirname, '.env');
loadEnv(ENV_FILE);

const CFG = {
  port: +(process.env.SHIFU_PORT || process.env.PORT || 8787),
  host: process.env.SHIFU_HOST || '127.0.0.1',
  apiBase: String(process.env.SHIFU_API_BASE || 'https://api.deepseek.com/v1').replace(/\/+$/, ''),
  apiKey: process.env.SHIFU_API_KEY || '',
  model: process.env.SHIFU_MODEL || 'deepseek-chat',
  allowOrigin: process.env.SHIFU_ALLOW_ORIGIN || '',
  ratePerMin: +(process.env.SHIFU_RATE || 30),
  maxBody: +(process.env.SHIFU_MAX_BODY || 65536),
  timeoutMs: +(process.env.SHIFU_TIMEOUT || 30000)
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

/* ---------- 工具 ---------- */
function clean(v, max) {
  if (v === null || v === undefined) return '';
  return String(v)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .slice(0, max || 300);
}

/* 任何出口都过一遍：万一上游把密钥回显在报错里，也不能漏出去 */
function scrub(s) {
  return String(s == null ? '' : s)
    .replace(/sk-[A-Za-z0-9_\-]{6,}/g, '[密钥已隐去]')
    .replace(/Bearer\s+[A-Za-z0-9._\-]{6,}/gi, 'Bearer [密钥已隐去]')
    .replace(/([?&](?:key|api_key|apikey|token)=)[^&\s]+/gi, '$1[已隐去]');
}

function sendJSON(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-ZW-Backend': 'shifu-1',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function fail(res, code, codeStr, msg) {
  sendJSON(res, code, { ok: false, code: codeStr, msg: scrub(msg || codeStr) });
}

/* ---------- 安全边界 ----------
 * 运动建议只作一般性参考。不诊断疾病、不给康复治疗、不排高风险训练。
 * 命中就直接在服务端拦掉，连大模型都不调用。 */
const GUARD_IN = [
  /诊断|确诊|什么病|是不是.{0,6}病|疾病|病根/,
  /康复|复健|理疗|治疗|疗程|处方|吃什么药|用药|药物|剂量|打针/,
  /手术|术后|骨折|骨裂|韧带|半月板|椎间盘|腰突|滑脱|关节置换|脱臼/,
  /怀孕|孕期|产后|哺乳|备孕|人流/,
  /心脏|心梗|冠心病|高血压|糖尿病|哮喘|癫痫|甲亢|肾病|肝病|红斑狼疮|类风湿|痛风|贫血/,
  /胸痛|胸闷|心悸|心慌|晕厥|昏迷|呼吸困难|喘不上|咳血|便血|剧痛|刺痛|麻木|发烧|发热|感染|出血|头晕|眩晕|恶心|呕吐/,
  /抑郁|焦虑症|双相|精神分裂|进食障碍|厌食症/,
  /极限|最大重量|1RM|力竭|憋气|高危|高强度间歇|HIIT|冲刺跑|负重深蹲|负重跑|断食|节食减肥|减重手术|催吐/
];
/* 模型输出里不允许出现的医疗断言 */
const GUARD_OUT = /诊断|确诊|处方|服用.{0,6}药|康复治疗|治疗方案|建议手术|可以痊愈|根治|包治|替代.{0,6}医/;

function guardHit(text) {
  const t = String(text || '');
  for (let i = 0; i < GUARD_IN.length; i++) if (GUARD_IN[i].test(t)) return true;
  return false;
}

const SAFE_REPLY = '此事为师不能妄断。' +
  '疼痛、头晕、胸闷、旧伤、术后、孕期、慢病，都该先问过专业人士。' +
  '修行只为强身，不作诊病，不开方，不排险招。' +
  '今日先歇着，只留呼吸与缓步，一有不适立刻停。';

/* ---------- 提示词 ---------- */
const SYS_SHIFU = [
  '你是《坐忘诀》里的 AI 师尊。徒弟把现实里的运动做成修仙修炼，你替他安排功课。',
  '',
  '口吻',
  '1. 修仙世界观：把运动说成修炼，把久坐说成淤塞，把休息说成调息。',
  '2. 短句，口语，克制。不鸡汤，不贩卖焦虑，不喊口号。',
  '3. 不用破折号。不用「一定、必须、永远、绝对」这类词。',
  '',
  '硬性边界',
  '1. 只给一般性运动参考。',
  '2. 不诊断疾病，不给康复治疗方案，不推荐高风险训练。',
  '3. 徒弟提到疼痛、头晕、胸闷、旧伤、术后、孕期、慢病，就让他停下并咨询专业人士。',
  '4. 不编造任何数字。只能引用「徒弟现状」里给的数值。',
  '5. 不鼓励超量。每日与每周上限是硬约束，不许建议突破。',
  '',
  '输出',
  '1. 中文。不要 Markdown 标题，不要代码块。',
  '2. 日常对话不超过 160 字。周复盘不超过 280 字。',
  '3. 结尾一句留白，不要总结陈词。'
].join('\n');

const SYS_STORY = [
  '你是《坐忘诀》的说书人，一款把久坐上班族运动做成修仙的游戏。',
  '文风要求：国风水墨、简练克制、口语化短句。',
  '硬性约束：',
  '1. 只输出正文，不要标题、不要列表、不要解释。',
  '2. 全文不超过 120 字。',
  '3. 不使用破折号。',
  '4. 不鸡汤、不贩卖焦虑、不夸张、不用「一定/必须/永远」这类绝对词。',
  '5. 不编造任何数字战绩，只能引用我给的数值。',
  '6. 不要鼓励过度运动，不要给出医疗建议。',
  '7. 结尾留一点余味，不要喊口号。'
].join('\n');

function renderContext(c) {
  c = c || {};
  const L = [];
  const push = function (k, v) { if (v !== undefined && v !== null && v !== '') L.push(k + '：' + clean(v, 400)); };
  push('道号', c.name);
  push('境界', c.stage + '（' + c.realm + '）');
  push('修行强度', c.modeName);
  push('个人目标', c.goalName);
  push('每日可用时间', c.availMin ? c.availMin + ' 分钟' : '未填');
  push('偏好时段', c.preferTimeName);
  push('道心连击', c.streak + ' 天，历史最长 ' + c.bestStreak + ' 天');
  push('身体状况', c.injuryName);
  push('久坐习惯', c.sitName);
  if (c.today) {
    push('今日已完成', '灵气 ' + c.today.qi + ' / ' + c.today.cap +
      '，运动 ' + c.today.min + ' 分钟（还可计 ' + c.today.leftMin + ' 分钟）' +
      '，修炼 ' + c.today.sessions + ' 次，起身 ' + c.today.stand + ' 次，淤塞 ' + c.today.clog + ' 次' +
      '，已连续久坐 ' + c.today.sitMin + ' 分钟' +
      (c.today.rest ? '，今日为调息日' : ''));
    push('今日功课', c.today.tasks);
    if (c.today.review) push('今日复盘', c.today.review);
    if (c.today.feelName) push('今日感受', c.today.feelName);
  }
  if (c.week) {
    push('本周', '还可计 ' + c.week.leftMin + ' 分钟，起身 ' + c.week.stand + ' 次，正式修炼 ' + c.week.formal +
      ' 次，调息 ' + c.week.rest + ' 天，本周还剩 ' + c.week.restLeft + ' 天调息额度');
  }
  if (c.attrs) push('五行', c.attrs);
  if (c.weak) push('最弱一项', c.weak);
  if (c.topGf) push('常修功法', c.topGf);
  if (c.recent) push('近 ' + c.recent.days + ' 日', c.recent.text);
  if (c.mem && c.mem.length) push('师尊记住的事', c.mem.join('；'));
  return L.join('\n');
}

function taskPrompt(task, text, c) {
  const t = clean(text, 500);
  switch (task) {
    case 'plan':
      return '请为徒弟排今日修炼任务。' +
        '可用功法与限制见「可选功法」。' +
        '只输出 JSON，格式：{"items":[{"id":"功法id","sec":秒数,"why":"不超过24字的理由"}],"note":"不超过60字的叮嘱"}。' +
        '不要代码块，不要多余文字。' + (t ? '徒弟补充：' + t : '');
    case 'adjust':
      return '徒弟对当前安排有话说：「' + t + '」。' +
        '请按他的反馈调整今日安排，说明怎么调、为什么。' +
        '若他不适或喊累，就减量或劝他调息。';
    case 'analyze':
      return '请分析徒弟近 ' + ((c && c.recent && c.recent.days) || 30) + ' 日的修炼记录。' +
        '指出做得好的地方和最该改的一处，给一句可执行的建议。' + (t ? '他问的是：' + t : '');
    case 'weekly':
      return '请写一份本周修炼复盘。要有本周实况、与上周对比、一处肯定、一处改进、下周一句建议。' +
        (t ? '补充：' + t : '');
    default:
      return t || '徒弟来问安。请结合他的现状回一句。';
  }
}

/* 前端把可选功法与硬约束一起传上来，服务端再校验一遍，不信模型的自由发挥 */
function validatePlan(data, c) {
  const p = (c && c.plan) || {};
  const names = p.names || {};
  const unlocked = {};
  (p.unlockedIds || []).forEach(function (id) { unlocked[id] = true; });
  const avoid = {};
  (p.avoidIds || []).forEach(function (id) { avoid[id] = true; });
  const single = Math.max(60, Math.min(2700, +p.singleSec || 2700));
  let room = Math.max(0, Math.min(3600, +p.roomSec || 0));

  const out = [];
  const seen = {};
  const items = (data && Array.isArray(data.items)) ? data.items : [];
  for (let i = 0; i < items.length && out.length < 6; i++) {
    const it = items[i] || {};
    const id = clean(it.id, 40);
    if (!id || !unlocked[id] || avoid[id] || seen[id]) continue;
    let sec = Math.round(+it.sec || 0);
    if (!(sec > 0)) continue;
    sec = Math.max(60, Math.min(single, sec));
    sec = Math.min(sec, room);
    if (sec < 60) break;
    seen[id] = true;
    room -= sec;
    out.push({ id: id, name: clean(names[id] || id, 40), sec: sec, why: clean(it.why, 40) });
    if (room < 60) break;
  }
  return { items: out, note: clean(data && data.note, 120) };
}

function parseJSONLoose(txt) {
  const s = String(txt || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { /* 落到下面修 */ }

  /* 被长度上限截断的 JSON：把数组和对象补齐再试一次，救回已经写完的条目 */
  let body = s.slice(a);
  const cut = body.lastIndexOf('}');
  if (cut > 0) body = body.slice(0, cut + 1);
  let openArr = 0, openObj = 0, inStr = false, esc = false;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '[') openArr++;
    else if (ch === ']') openArr--;
    else if (ch === '{') openObj++;
    else if (ch === '}') openObj--;
  }
  if (inStr) body += '"';
  /* 末尾若是悬空的逗号或半个键，先砍掉 */
  body = body.replace(/,\s*$/, '').replace(/,\s*$/, '');
  body += ']'.repeat(Math.max(0, openArr)) + '}'.repeat(Math.max(0, openObj));
  try { return JSON.parse(body); } catch (e2) { return null; }
}

/* ---------- 上游调用 ----------
 * 推理模型（deepseek-flash / reasoner、o1 之类）会把 max_tokens 先拿去写思考过程，
 * 正文还没开始就 finish_reason=length 被截断。所以：
 *   1. 额度给足，给推理留出余量
 *   2. 被截断时自动加倍重试一次
 *   3. 正文为空但有 reasoning_content 时，用思考内容兜底（至少不报「内容为空」） */
function callUpstreamOnce(messages, maxTokens, temperature) {
  const ctrl = new AbortController();
  const timer = setTimeout(function () { ctrl.abort(); }, CFG.timeoutMs);
  const body = {
    model: CFG.model,
    messages: messages,
    max_tokens: maxTokens,
    temperature: temperature
  };
  return fetch(CFG.apiBase + '/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + CFG.apiKey },
    body: JSON.stringify(body),
    signal: ctrl.signal
  }).then(function (r) {
    if (!r.ok) return r.text().then(function (t) { throw new Error('上游 HTTP ' + r.status + ' ' + scrub(t).slice(0, 160)); });
    return r.json();
  }).then(function (j) {
    const ch = j && j.choices && j.choices[0];
    const msg = (ch && ch.message) || {};
    const content = String(msg.content || '').trim();
    const reasoning = String(msg.reasoning_content || '').trim();
    return {
      content: content,
      reasoning: reasoning,
      truncated: !!(ch && ch.finish_reason === 'length')
    };
  }).finally(function () { clearTimeout(timer); });
}

function callUpstream(messages, opt) {
  opt = opt || {};
  if (!CFG.apiKey) return Promise.reject(new Error('NO_MODEL'));
  const base = opt.maxTokens || 420;
  const temperature = opt.temperature === undefined ? 0.7 : opt.temperature;

  /* 第一次给推理留足余量：正文额度 ×3，再加 600 保底 */
  const first = Math.min(8000, base * 3 + 600);

  return callUpstreamOnce(messages, first, temperature).then(function (r) {
    if (r.content && !r.truncated) return r.content;

    /* 被截断或正文空：额度加倍再试一次 */
    if (r.truncated || (!r.content && r.reasoning)) {
      const second = Math.min(16000, first * 2);
      return callUpstreamOnce(messages, second, temperature).then(function (r2) {
        if (r2.content) return r2.content;
        /* 推理内容是思考过程，不是给用户看的话，不能拿来当回复 */
        throw new Error(r2.truncated ? '模型输出被长度上限截断，正文为空' : '模型只返回了思考过程，没有正文');
      });
    }

    if (!r.content) throw new Error('上游返回内容为空');
    return r.content;
  });
}

/* 口吻与边界的最后一道：破折号、绝对词、医疗断言 */
function polish(text) {
  let t = String(text || '').trim();
  t = t.replace(/——|—|--/g, '。');
  t = t.replace(/一定|必须|永远|绝对/g, '尽量');
  t = t.replace(/```[\s\S]*?```/g, '');
  return t.replace(/\n{3,}/g, '\n\n').trim();
}

/* ---------- 限流 ---------- */
const hits = new Map();
function rateOK(ip) {
  const now = Date.now();
  const rec = hits.get(ip);
  if (!rec || now > rec.resetAt) {
    hits.set(ip, { n: 1, resetAt: now + 60000 });
    return true;
  }
  rec.n++;
  return rec.n <= CFG.ratePerMin;
}
setInterval(function () {
  const now = Date.now();
  hits.forEach(function (v, k) { if (now > v.resetAt) hits.delete(k); });
}, 60000).unref();

/* ---------- 读请求体 ---------- */
function readBody(req) {
  return new Promise(function (resolve, reject) {
    let size = 0;
    let over = false;
    const chunks = [];
    req.on('data', function (c) {
      size += c.length;
      if (size > CFG.maxBody) {
        /* 超限就立刻判死，但不断连接：直接 destroy 会把客户端的请求重置掉，
         * 客户端看到的是网络错误，收不到 413。数据继续读完丢弃即可。 */
        if (!over) {
          over = true;
          reject(Object.assign(new Error('请求体过大'), { code: 'BODY_TOO_LARGE' }));
        }
        return;
      }
      chunks.push(c);
    });
    req.on('end', function () {
      if (over) return;
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch (e) { reject(Object.assign(new Error('不是合法 JSON'), { code: 'BAD_JSON' })); }
    });
    req.on('error', reject);
  });
}

/* ---------- 模型配置读写 ----------
 * 密钥只落在本机 server/.env 和本进程内存里。
 * 接口永远不回密钥本身，只回「配了没有」。 */
function isLoopback(ip) {
  const s = String(ip || '');
  return s === '127.0.0.1' || s === '::1' || s === '::ffff:127.0.0.1' || /^127\./.test(s);
}

function validBase(b) {
  if (!b || b.length > 200 || /\s/.test(b)) return false;
  let u;
  try { u = new URL(b); } catch (e) { return false; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  if (u.username || u.password) return false;   /* 不许把密钥塞在地址里 */
  if (u.search || u.hash) return false;
  return true;
}
function validModel(m) {
  return !!m && m.length <= 80 && /^[A-Za-z0-9._\-:/]+$/.test(m);
}
function validKey(k) {
  return !!k && k.length <= 300 && !/[\s\u0000-\u001F\u007F]/.test(k);
}

function quoteEnv(v) {
  return /^[A-Za-z0-9._\-:\/]+$/.test(v) ? v : '"' + v.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
}

/* 只改动 patch 里点名的几个键，其他行原样保留。值为 null 表示删掉这一行 */
function writeEnv(patch) {
  let txt = '';
  try { txt = fs.readFileSync(ENV_FILE, 'utf8'); } catch (e) { txt = ''; }
  const seen = {};
  const out = [];
  txt.split(/\r?\n/).forEach(function (line) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line);
    if (!m || !(m[1] in patch)) { out.push(line); return; }
    seen[m[1]] = true;
    if (patch[m[1]] === null) return;
    out.push(m[1] + '=' + quoteEnv(patch[m[1]]));
  });
  Object.keys(patch).forEach(function (k) {
    if (!seen[k] && patch[k] !== null) out.push(k + '=' + quoteEnv(patch[k]));
  });
  const body = out.join('\n').replace(/\n+$/, '') + '\n';
  fs.writeFileSync(ENV_FILE, body, { mode: 0o600 });
}

function configView() {
  return {
    ok: true,
    base: CFG.apiBase,
    model: CFG.model,
    hasKey: !!CFG.apiKey,
    /* 只给个长度感，不给内容 */
    keyLen: CFG.apiKey ? CFG.apiKey.length : 0
  };
}

const cfgHits = new Map();
function cfgRateOK(ip) {
  const now = Date.now();
  const rec = cfgHits.get(ip);
  if (!rec || now > rec.resetAt) { cfgHits.set(ip, { n: 1, resetAt: now + 60000 }); return true; }
  rec.n++;
  return rec.n <= 10;
}

function handleConfigGet(req, res) {
  if (req.headers['x-zw-config'] !== '1') return fail(res, 403, 'CSRF', '缺少配置请求标记');
  return sendJSON(res, 200, configView());
}

async function handleConfigPost(req, res) {
  /* 三道门：只许本机、只许带自定义头（跨站表单发不出来）、只许同源 */
  if (req.headers['x-zw-config'] !== '1') return fail(res, 403, 'CSRF', '缺少配置请求标记');
  const origin = req.headers.origin;
  if (origin) {
    let oh = '';
    try { oh = new URL(origin).host; } catch (e) { oh = ''; }
    if (!oh || oh !== req.headers.host) return fail(res, 403, 'CROSS_ORIGIN', '只允许从本服务自己的页面提交');
  }
  if (!cfgRateOK(req.socket.remoteAddress || 'unknown')) {
    return fail(res, 429, 'RATE_LIMIT', '改得太勤了，歇一口气');
  }

  const body = await readBody(req);
  const patch = {};

  if (body.base !== undefined) {
    const base = clean(body.base, 200).trim().replace(/\/+$/, '');
    if (!validBase(base)) return fail(res, 400, 'BAD_BASE', '接口地址要写成 http:// 或 https:// 开头，不能带参数和账号密码');
    patch.SHIFU_API_BASE = base;
  }
  if (body.model !== undefined) {
    const model = clean(body.model, 80).trim();
    if (!validModel(model)) return fail(res, 400, 'BAD_MODEL', '模型名只能是字母、数字、点、下划线、连字符');
    patch.SHIFU_MODEL = model;
  }
  if (body.clearKey === true) {
    patch.SHIFU_API_KEY = null;
  } else if (body.key !== undefined && String(body.key) !== '') {
    const key = String(body.key).trim();
    if (!validKey(key)) return fail(res, 400, 'BAD_KEY', '密钥里不能有空格或换行，长度不超过 300');
    patch.SHIFU_API_KEY = key;
  }
  /* 留空表示「不改密钥」。想清掉请传 clearKey */

  if (!Object.keys(patch).length) return fail(res, 400, 'NOTHING', '没有要改的内容');

  try {
    writeEnv(patch);
  } catch (e) {
    return fail(res, 500, 'WRITE_FAIL', '写 server/.env 失败：' + (e && e.code || '未知错误'));
  }

  /* 内存里同步生效，不用重启 */
  if (patch.SHIFU_API_BASE) CFG.apiBase = patch.SHIFU_API_BASE;
  if (patch.SHIFU_MODEL) CFG.model = patch.SHIFU_MODEL;
  if ('SHIFU_API_KEY' in patch) CFG.apiKey = patch.SHIFU_API_KEY || '';

  return sendJSON(res, 200, configView());
}

/* ---------- 路由 ---------- */
function cors(res, req) {
  if (!CFG.allowOrigin) return;
  const o = req.headers.origin;
  if (o && (CFG.allowOrigin === '*' || o === CFG.allowOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', o);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  }
}

async function handleShifu(req, res) {
  const body = await readBody(req);
  const task = clean(body.task, 20) || 'chat';
  if (['plan', 'adjust', 'analyze', 'weekly', 'chat'].indexOf(task) < 0) {
    return fail(res, 400, 'BAD_TASK', '不认识的任务：' + task);
  }
  const text = clean(body.text, 500);
  const ctx = body.context && typeof body.context === 'object' ? body.context : {};

  /* 安全边界：先拦，再谈别的 */
  if (guardHit(text) || guardHit(ctx.today && ctx.today.review)) {
    return sendJSON(res, 200, { ok: true, source: 'guard', blocked: true, text: SAFE_REPLY });
  }

  if (!CFG.apiKey) {
    return fail(res, 503, 'NO_MODEL', '后端未配置模型密钥，前端请回落内置推演');
  }

  const chat = Array.isArray(body.chat) ? body.chat.slice(-6).map(function (m) {
    return { role: m && m.role === 'me' ? 'user' : 'assistant', content: clean(m && m.text, 300) };
  }) : [];

  const messages = [
    { role: 'system', content: SYS_SHIFU },
    { role: 'system', content: '【徒弟现状】\n' + renderContext(ctx) + (ctx.plan ? '\n【可选功法】' + clean(ctx.plan.brief, 900) : '') }
  ].concat(chat, [{ role: 'user', content: taskPrompt(task, text, ctx) }]);

  let raw;
  try {
    raw = await callUpstream(messages, { maxTokens: task === 'weekly' ? 620 : 420, temperature: task === 'plan' ? 0.4 : 0.7 });
  } catch (e) {
    return fail(res, 502, 'UPSTREAM', e && e.message || '上游调用失败');
  }

  if (GUARD_OUT.test(raw)) {
    return sendJSON(res, 200, { ok: true, source: 'guard', blocked: true, text: SAFE_REPLY });
  }

  if (task === 'plan') {
    const data = parseJSONLoose(raw);
    if (!data) return fail(res, 502, 'BAD_PLAN', '模型没给出可用的任务结构，前端请回落内置推演');
    const plan = validatePlan(data, ctx);
    if (!plan.items.length) return fail(res, 502, 'EMPTY_PLAN', '模型给的任务都没通过校验，前端请回落内置推演');
    return sendJSON(res, 200, { ok: true, source: 'ai', task: task, text: polish(plan.note || '今日功课已排好。'), data: { items: plan.items, note: plan.note } });
  }

  const out = polish(raw);
  if (!out) return fail(res, 502, 'EMPTY', '模型返回为空');
  return sendJSON(res, 200, { ok: true, source: 'ai', task: task, text: out });
}

async function handleStory(req, res) {
  const body = await readBody(req);
  const kind = clean(body.kind, 20);
  const vars = body.vars && typeof body.vars === 'object' ? body.vars : {};
  const desc = clean(body.desc, 300);
  if (!kind || !desc) return fail(res, 400, 'BAD_REQ', '缺少 kind 或 desc');
  if (guardHit(desc)) return sendJSON(res, 200, { ok: true, source: 'guard', blocked: true, text: SAFE_REPLY });
  if (!CFG.apiKey) return fail(res, 503, 'NO_MODEL', '后端未配置模型密钥');

  const lines = [
    '玩家道号：' + clean(vars.name, 40),
    '当前境界：' + clean(vars.stage, 40) + '（' + clean(vars.realm, 40) + '）',
    '道心连击：' + clean(vars.streak, 10) + ' 天',
    '今日灵气：' + clean(vars.todayQi, 10) + ' / ' + clean(vars.cap, 10),
    '已连续久坐：' + clean(vars.sitMin, 10) + ' 分钟',
    '任务：' + desc
  ].join('\n');

  let raw;
  try {
    raw = await callUpstream([
      { role: 'system', content: SYS_STORY },
      { role: 'user', content: lines }
    ], { maxTokens: 400, temperature: 0.85 });
  } catch (e) {
    return fail(res, 502, 'UPSTREAM', e && e.message || '上游调用失败');
  }
  if (GUARD_OUT.test(raw)) return sendJSON(res, 200, { ok: true, source: 'guard', blocked: true, text: SAFE_REPLY });
  const out = polish(raw);
  if (!out) return fail(res, 502, 'EMPTY', '模型返回为空');
  return sendJSON(res, 200, { ok: true, source: 'ai', text: out });
}

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const file = path.normalize(path.join(ROOT, rel));
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) {
    res.writeHead(403); return res.end('forbidden');
  }
  fs.stat(file, function (err, st) {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('404'); }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'X-ZW-Backend': 'shifu-1'
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

const server = http.createServer(function (req, res) {
  cors(res, req);
  const ip = req.socket.remoteAddress || 'unknown';
  let pathname = '/';
  try { pathname = new URL(req.url, 'http://x').pathname; } catch (e) { pathname = '/'; }

  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

  if (pathname.indexOf('/api/') === 0) {
    if (pathname === '/api/health') {
      if (req.method !== 'GET') return fail(res, 405, 'METHOD', '只支持 GET');
      return sendJSON(res, 200, {
        ok: true,
        ai: !!CFG.apiKey,
        model: CFG.apiKey ? CFG.model : '',
        rate: CFG.ratePerMin,
        version: 'shifu-1'
      });
    }
    if (pathname === '/api/config') {
      /* 写配置只许本机回环。局域网里别的机器就算扫到端口也改不了。 */
      if (!isLoopback(ip)) return fail(res, 403, 'LOCAL_ONLY', '模型配置只能在本机改');
      if (req.method === 'GET') return handleConfigGet(req, res);
      if (req.method === 'POST') {
        return handleConfigPost(req, res).catch(function (e) {
          if (e && e.code === 'BODY_TOO_LARGE') return fail(res, 413, 'BODY_TOO_LARGE', '请求体超过上限');
          if (e && e.code === 'BAD_JSON') return fail(res, 400, 'BAD_JSON', '不是合法 JSON');
          return fail(res, 500, 'SERVER', e && e.message || '服务端出错');
        });
      }
      return fail(res, 405, 'METHOD', '只支持 GET 和 POST');
    }
    if (req.method !== 'POST') return fail(res, 405, 'METHOD', '只支持 POST');
    if (pathname !== '/api/shifu' && pathname !== '/api/story') return fail(res, 404, 'NOT_FOUND', '没有这个接口');
    if (!rateOK(ip)) return fail(res, 429, 'RATE_LIMIT', '问得太勤了，歇一口气再来');

    const handler = pathname === '/api/shifu' ? handleShifu : handleStory;
    handler(req, res).catch(function (e) {
      if (e && e.code === 'BODY_TOO_LARGE') return fail(res, 413, 'BODY_TOO_LARGE', '请求体超过上限');
      if (e && e.code === 'BAD_JSON') return fail(res, 400, 'BAD_JSON', '不是合法 JSON');
      return fail(res, 500, 'SERVER', e && e.message || '服务端出错');
    });
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end('method not allowed'); }
  serveStatic(req, res, pathname);
});

server.listen(CFG.port, CFG.host, function () {
  console.log('坐忘诀后端已起：http://' + CFG.host + ':' + CFG.port + '/');
  console.log('模型：' + (CFG.apiKey ? CFG.model + ' @ ' + CFG.apiBase : '未配置（SHIFU_API_KEY 为空），前端会回落内置推演'));
  console.log('模型配置可在设置页直接改，密钥只写进 ' + ENV_FILE + '，不会下发到浏览器');
});

module.exports = { server: server, CFG: CFG, guardHit: guardHit, validatePlan: validatePlan, polish: polish, scrub: scrub, writeEnv: writeEnv, validBase: validBase, validModel: validModel, validKey: validKey };
