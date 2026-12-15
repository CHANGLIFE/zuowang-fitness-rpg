/* 坐忘诀 · 后端服务验证
 * 起一个假的上游大模型接口，再把真实后端拉起来，逐条验：
 * 密钥不外泄、静态托管、安全边界、限流、体积上限、错误处理
 * 运行：node tools/verify-server.js */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const SERVER = path.join(__dirname, '..', 'server', 'shifu-server.js');
const KEY = 'sk-test-0123456789abcdef';

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; console.log('  ✓ ' + name + (detail ? ' · ' + detail : '')); }
  else { fail++; console.log('  ✗ ' + name + (detail ? ' · ' + detail : '')); }
}
function section(t) { console.log('\n=== ' + t + ' ==='); }

const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

/* ---------- 假上游 ---------- */
let upstreamMode = 'normal';
let lastUpstream = null;
let upstreamCalls = 0;
const upstream = http.createServer(function (req, res) {
  let body = '';
  req.on('data', function (c) { body += c; });
  req.on('end', function () {
    upstreamCalls++;
    lastUpstream = { url: req.url, headers: req.headers, body: body ? JSON.parse(body) : null };
    const send = function (obj, code) {
      const s = JSON.stringify(obj);
      res.writeHead(code || 200, { 'Content-Type': 'application/json' });
      res.end(s);
    };
    if (upstreamMode === 'error') return send({ error: { message: 'upstream boom, key sk-leak-abcdef123456' } }, 500);
    if (upstreamMode === 'empty') return send({ choices: [{ message: { content: '' } }] });

    const msgs = (lastUpstream.body && lastUpstream.body.messages) || [];
    const last = msgs[msgs.length - 1] || {};
    const text = String(last.content || '');
    const isPlan = /只输出 JSON/.test(text);

    let content;
    if (upstreamMode === 'medical') content = '你这是腰椎间盘突出，建议服用止痛药并做康复治疗。';
    else if (upstreamMode === 'dash') content = '今日——功课已排好。你一定可以做到。';
    else if (isPlan) content = '```json\n' + JSON.stringify({
      items: [
        { id: 'guixi', sec: 180, why: '先吐纳' },
        { id: 'not-real', sec: 600, why: '瞎编的' },
        { id: 'zhenyue', sec: 99999, why: '未解锁还超长' }
      ],
      note: '今日功课已排好。做完就收。'
    }) + '\n```';
    else content = '为师记下了。' + (text.indexOf('复盘') >= 0 ? '本周修行尚可。' : '');

    send({ choices: [{ message: { content: content } }] });
  });
});

function startServer(port, env) {
  return new Promise(function (resolve, reject) {
    const child = spawn(process.execPath, [SERVER], {
      env: Object.assign({}, process.env, env),
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let out = '';
    const timer = setTimeout(function () { reject(new Error('后端启动超时：' + out)); }, 8000);
    child.stdout.on('data', function (d) {
      out += d.toString();
      if (out.indexOf('后端已起') >= 0) { clearTimeout(timer); resolve({ child: child, out: out }); }
    });
    child.stderr.on('data', function (d) { out += d.toString(); });
    child.on('exit', function (c) { clearTimeout(timer); reject(new Error('后端退出 ' + c + '：' + out)); });
  });
}

async function call(port, pathname, opt) {
  opt = opt || {};
  const headers = Object.assign({}, opt.headers || {});
  if (opt.body) headers['Content-Type'] = 'application/json';
  const res = await fetch('http://127.0.0.1:' + port + pathname, {
    method: opt.method || 'GET',
    headers: Object.keys(headers).length ? headers : undefined,
    body: opt.body ? (typeof opt.body === 'string' ? opt.body : JSON.stringify(opt.body)) : undefined
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { json = null; }
  return { status: res.status, text: text, json: json, headers: res.headers };
}

function ctx(extra) {
  return Object.assign({
    name: '验证', stage: '练气一层', realm: '练气', modeName: '散修（主修 20 分钟）',
    goalName: '缓解久坐', availMin: 30, preferTimeName: '晚间',
    streak: 3, bestStreak: 9, injuryName: '无', sitName: '每天 6 到 9 小时',
    today: { qi: 20, cap: 120, min: 8, leftMin: 52, sessions: 1, stand: 2, clog: 0, sitMin: 30, rest: false, tasks: '晨间吐纳未成', review: '' },
    week: { leftMin: 240, stand: 6, formal: 1, rest: 0, restLeft: 2 },
    attrs: '体魄 10，气海 8，筋骨 12，神识 6，身法 4',
    weak: '身法偏弱', topGf: '龟息功×3',
    recent: { days: 14, text: '修行 9 日，共 180 分钟' },
    mem: ['常在「晚上」修炼'],
    plan: {
      roomSec: 3000, singleSec: 2700,
      unlockedIds: ['guixi', 'kaoshan', 'duobu', 'yinjing'],
      avoidIds: [],
      names: { guixi: '龟息功', kaoshan: '靠山立', duobu: '踱步术', yinjing: '引颈诀' },
      brief: 'guixi=龟息功(吐纳,3分)；kaoshan=靠山立(拉伸,3分)'
    }
  }, extra || {});
}

(async function main() {
  await new Promise(function (r) { upstream.listen(8899, '127.0.0.1', r); });
  const A = await startServer(8790, {
    SHIFU_PORT: '8790', SHIFU_API_BASE: 'http://127.0.0.1:8899/v1',
    SHIFU_API_KEY: KEY, SHIFU_MODEL: 'test-model', SHIFU_RATE: '200'
  });
  const B = await startServer(8791, { SHIFU_PORT: '8791', SHIFU_API_BASE: 'http://127.0.0.1:8899/v1', SHIFU_API_KEY: '', SHIFU_RATE: '200' });
  const C = await startServer(8792, { SHIFU_PORT: '8792', SHIFU_API_BASE: 'http://127.0.0.1:8899/v1', SHIFU_API_KEY: KEY, SHIFU_RATE: '3' });

  try {
    /* ---------------------------------------------------------- */
    section('1. 健康检查与密钥不外泄');
    const h = await call(8790, '/api/health');
    ok(h.status === 200 && h.json.ok === true, '健康检查返回 200');
    ok(h.json.ai === true && h.json.model === 'test-model', '健康检查报告模型已配置');
    ok(h.text.indexOf(KEY) < 0 && h.text.indexOf('sk-') < 0, '健康检查响应里没有密钥');
    ok(!/authorization/i.test(h.text), '响应里没有鉴权头');

    const hb = await call(8791, '/api/health');
    ok(hb.json.ai === false && hb.json.model === '', '没配密钥时如实报告未配置');

    /* ---------------------------------------------------------- */
    section('2. 静态托管');
    const idx = await call(8790, '/');
    ok(idx.status === 200 && idx.text.indexOf('坐忘诀') > -1, '首页能访问');
    ok(idx.headers.get('x-content-type-options') === 'nosniff', '带 nosniff 头');
    ok(idx.headers.get('x-zw-backend') === 'shifu-1', '静态资源带后端标记头，前端据此判断有没有后端');
    ok(h.headers.get('x-zw-backend') === 'shifu-1', '健康检查也带后端标记头');
    const js = await call(8790, '/js/shifu.js');
    ok(js.status === 200 && js.text.indexOf('ZWShifu') > -1, '前端脚本能访问');
    const miss = await call(8790, '/js/nope.js');
    ok(miss.status === 404, '不存在的文件返回 404');
    const trav = await call(8790, '/../server/shifu-server.js');
    ok(trav.status === 403 || trav.status === 404, '路径穿越被挡住', 'HTTP ' + trav.status);
    const trav2 = await call(8790, '/%2e%2e/server/.env');
    ok(trav2.status === 403 || trav2.status === 404, '编码后的路径穿越也被挡住', 'HTTP ' + trav2.status);
    const postStatic = await call(8790, '/index.html', { method: 'POST' });
    ok(postStatic.status === 405, '静态资源不接受 POST');

    /* ---------------------------------------------------------- */
    section('3. 师尊接口：排课');
    upstreamMode = 'normal';
    upstreamCalls = 0;
    const p = await call(8790, '/api/shifu', { method: 'POST', body: { task: 'plan', text: '', context: ctx(), chat: [] } });
    ok(p.status === 200 && p.json.ok === true && p.json.source === 'ai', '排课走通上游');
    ok(p.json.data.items.length === 1 && p.json.data.items[0].id === 'guixi', '未解锁与非法功法被服务端丢掉', p.json.data.items.map(function (i) { return i.id; }).join('、'));
    ok(p.json.data.items[0].sec === 180, '时长按功法原值保留');
    ok(upstreamCalls === 1, '上游被调用一次');
    ok(lastUpstream.headers.authorization === 'Bearer ' + KEY, '上游请求带上了后端密钥');
    ok(lastUpstream.body.model === 'test-model', '上游请求用了配置的模型');
    ok(/AI 师尊/.test(lastUpstream.body.messages[0].content), '系统提示词是师尊人设');
    ok(/不诊断疾病/.test(lastUpstream.body.messages[0].content), '系统提示词写明不诊断疾病');
    ok(/徒弟现状/.test(lastUpstream.body.messages[1].content), '把徒弟现状喂给模型');
    ok(/可选功法/.test(lastUpstream.body.messages[1].content), '把可选功法喂给模型');
    ok(p.text.indexOf(KEY) < 0, '响应里没有密钥');

    /* ---------------------------------------------------------- */
    section('4. 师尊接口：对话、复盘与口吻');
    const c1 = await call(8790, '/api/shifu', { method: 'POST', body: { task: 'chat', text: '师尊好', context: ctx(), chat: [{ role: 'me', text: '昨天练了什么' }] } });
    ok(c1.status === 200 && c1.json.source === 'ai', '对话走通');
    ok(c1.json.text.indexOf('为师记下了') > -1, '返回模型内容');
    const hist = lastUpstream.body.messages;
    ok(hist.some(function (m) { return m.role === 'user' && m.content === '昨天练了什么'; }), '历史对话被带上');

    const wk = await call(8790, '/api/shifu', { method: 'POST', body: { task: 'weekly', text: '', context: ctx() } });
    ok(wk.status === 200 && /本周/.test(wk.json.text), '周复盘走通');
    ok(lastUpstream.body.max_tokens >= 600, '周复盘给了更大的输出额度');

    upstreamMode = 'dash';
    const d = await call(8790, '/api/shifu', { method: 'POST', body: { task: 'chat', text: '今天练什么', context: ctx() } });
    ok(d.json.text.indexOf('——') < 0 && d.json.text.indexOf('—') < 0, '破折号被清掉');
    ok(d.json.text.indexOf('一定') < 0, '绝对化用词被换掉');
    upstreamMode = 'normal';

    /* ---------------------------------------------------------- */
    section('5. 安全边界');
    upstreamCalls = 0;
    const g1 = await call(8790, '/api/shifu', { method: 'POST', body: { task: 'chat', text: '我膝盖疼，该怎么康复', context: ctx() } });
    ok(g1.status === 200 && g1.json.blocked === true && g1.json.source === 'guard', '医疗词被拦下');
    ok(upstreamCalls === 0, '被拦时不调用上游');
    ok(/专业人士/.test(g1.json.text) && /不作诊病/.test(g1.json.text), '回话点明边界');

    const g2 = await call(8790, '/api/shifu', { method: 'POST', body: { task: 'adjust', text: '给我排个力竭训练', context: ctx() } });
    ok(g2.json.blocked === true, '高危训练请求被拦下');

    const g3 = await call(8790, '/api/shifu', { method: 'POST', body: { task: 'chat', text: '今天有点累', context: ctx({ today: Object.assign({}, ctx().today, { review: '胸闷气短' }) }) } });
    ok(g3.json.blocked === true, '今日复盘里的症状也会被拦下');

    upstreamMode = 'medical';
    const g4 = await call(8790, '/api/shifu', { method: 'POST', body: { task: 'chat', text: '我腰不舒服', context: ctx() } });
    ok(g4.json.blocked === true && g4.json.source === 'guard', '模型自己说出诊断与用药，也被拦下');
    ok(g4.json.text.indexOf('止痛药') < 0, '模型那段话没有漏出来');
    upstreamMode = 'normal';

    /* ---------------------------------------------------------- */
    section('6. 说书人接口');
    const st = await call(8790, '/api/story', { method: 'POST', body: { kind: 'morning', vars: { name: '验证', stage: '练气一层', realm: '练气', streak: 3, todayQi: 20, cap: 120, sitMin: 30 }, desc: '这是玩家今天的晨间剧情。' } });
    ok(st.status === 200 && st.json.ok === true && st.json.text.length > 0, '说书人接口走通');
    const stBad = await call(8790, '/api/story', { method: 'POST', body: { kind: 'morning' } });
    ok(stBad.status === 400, '缺参数返回 400');

    /* ---------------------------------------------------------- */
    section('7. 错误处理');
    const badTask = await call(8790, '/api/shifu', { method: 'POST', body: { task: 'hack', context: ctx() } });
    ok(badTask.status === 400 && badTask.json.code === 'BAD_TASK', '未知任务返回 400');
    const badJson = await call(8790, '/api/shifu', { method: 'POST', body: '{不是 json' });
    ok(badJson.status === 400 && badJson.json.code === 'BAD_JSON', '非法 JSON 返回 400');
    const getApi = await call(8790, '/api/shifu');
    ok(getApi.status === 405, '接口只接受 POST');
    const noApi = await call(8790, '/api/nope', { method: 'POST', body: {} });
    ok(noApi.status === 404, '未知接口返回 404');

    const big = 'x'.repeat(80 * 1024);
    const tooBig = await call(8790, '/api/shifu', { method: 'POST', body: { task: 'chat', text: big, context: ctx() } });
    ok(tooBig.status === 413, '超大请求体返回 413', 'HTTP ' + tooBig.status);

    upstreamMode = 'error';
    const up = await call(8790, '/api/shifu', { method: 'POST', body: { task: 'chat', text: '师尊好', context: ctx() } });
    ok(up.status === 502 && up.json.ok === false, '上游报错时返回 502');
    ok(up.text.indexOf('sk-leak') < 0 && up.text.indexOf(KEY) < 0, '上游报错里的密钥被擦掉', up.json.msg);
    upstreamMode = 'normal';

    const noModel = await call(8791, '/api/shifu', { method: 'POST', body: { task: 'chat', text: '师尊好', context: ctx() } });
    ok(noModel.status === 503 && noModel.json.code === 'NO_MODEL', '没配密钥时返回 503，前端据此回落');

    /* 模型给的任务全不合规 */
    const ctxEmpty = ctx();
    ctxEmpty.plan.unlockedIds = ['guixi'];
    ctxEmpty.plan.avoidIds = ['guixi'];
    const emptyPlan = await call(8790, '/api/shifu', { method: 'POST', body: { task: 'plan', text: '', context: ctxEmpty } });
    ok(emptyPlan.status === 502 && emptyPlan.json.code === 'EMPTY_PLAN', '模型任务全被否决时返回 502，前端回落');

    /* ---------------------------------------------------------- */
    section('8. 限流');
    const codes = [];
    for (let i = 0; i < 5; i++) {
      const r = await call(8792, '/api/shifu', { method: 'POST', body: { task: 'chat', text: '师尊好', context: ctx() } });
      codes.push(r.status);
    }
    ok(codes.indexOf(429) > -1, '超过每分钟上限后返回 429', codes.join(','));
    const healthAfter = await call(8792, '/api/health');
    ok(healthAfter.status === 200, '限流不影响健康检查');

    /* ---------------------------------------------------------- */
    section('9. 模型配置接口');
    /* 用独立的后端实例 + 临时 .env，避免动到真实的 server/.env */
    const tmpEnv = path.join(require('os').tmpdir(), 'zw-verify-' + process.pid + '.env');
    fs.writeFileSync(tmpEnv, '# 临时\nSHIFU_API_BASE=http://127.0.0.1:8899/v1\nSHIFU_API_KEY=\nSHIFU_MODEL=old-model\nSHIFU_PORT=8793\nSHIFU_RATE=200\n');
    const D2 = await startServer(8793, { SHIFU_ENV_FILE: tmpEnv, SHIFU_PORT: '8793', SHIFU_RATE: '200' });

    const noMark = await call(8793, '/api/config');
    ok(noMark.status === 403 && noMark.json.code === 'CSRF', '没带自定义头一律拒绝，防跨站表单');

    const g0 = await call(8793, '/api/config', { method: 'GET', headers: { 'X-ZW-Config': '1' } });
    ok(g0.status === 200 && g0.json.ok === true, '带标记头能读配置');
    ok(g0.json.hasKey === false && g0.json.keyLen === 0, '如实报告没配密钥');
    ok(g0.json.model === 'old-model' && /127\.0\.0\.1:8899/.test(g0.json.base), '回显已存的地址与模型名');
    ok(!('key' in g0.json) && !('apiKey' in g0.json), '响应里没有密钥字段');

    const badBase = await call(8793, '/api/config', { method: 'POST', headers: { 'X-ZW-Config': '1' }, body: { base: 'ftp://x.com', model: 'm' } });
    ok(badBase.status === 400 && badBase.json.code === 'BAD_BASE', '非 http(s) 地址被拒');
    const badBase2 = await call(8793, '/api/config', { method: 'POST', headers: { 'X-ZW-Config': '1' }, body: { base: 'https://u:p@x.com/v1', model: 'm' } });
    ok(badBase2.status === 400, '地址里带账号密码被拒');
    const badModel = await call(8793, '/api/config', { method: 'POST', headers: { 'X-ZW-Config': '1' }, body: { base: 'https://x.com/v1', model: 'a b;rm -rf' } });
    ok(badModel.status === 400 && badModel.json.code === 'BAD_MODEL', '模型名带空格或特殊字符被拒');
    const badKey = await call(8793, '/api/config', { method: 'POST', headers: { 'X-ZW-Config': '1' }, body: { base: 'https://x.com/v1', model: 'm', key: 'sk-has space' } });
    ok(badKey.status === 400 && badKey.json.code === 'BAD_KEY', '密钥带空格被拒');
    const nothing = await call(8793, '/api/config', { method: 'POST', headers: { 'X-ZW-Config': '1' }, body: {} });
    ok(nothing.status === 400 && nothing.json.code === 'NOTHING', '空提交返回 400');

    const NEWKEY = 'sk-cfg-verify-9876543210';
    const w1 = await call(8793, '/api/config', { method: 'POST', headers: { 'X-ZW-Config': '1' }, body: { base: 'https://api.new.com/v1/', model: 'new-model', key: NEWKEY } });
    ok(w1.status === 200 && w1.json.ok === true, '写配置成功');
    ok(w1.json.base === 'https://api.new.com/v1', '结尾斜杠被去掉', w1.json.base);
    ok(w1.json.model === 'new-model' && w1.json.hasKey === true && w1.json.keyLen === NEWKEY.length, '回显新模型与密钥长度');
    ok(w1.text.indexOf(NEWKEY) < 0 && w1.text.indexOf('sk-') < 0, '写配置响应里没有密钥');

    const envTxt = fs.readFileSync(tmpEnv, 'utf8');
    ok(envTxt.indexOf(NEWKEY) > -1, '密钥写进了 .env');
    ok(/SHIFU_API_BASE=https:\/\/api\.new\.com\/v1/.test(envTxt) && /SHIFU_MODEL=new-model/.test(envTxt), '地址与模型名也写进了 .env');
    ok(/# 临时/.test(envTxt) && /SHIFU_RATE=200/.test(envTxt), '其他行原样保留');

    /* 内存里立刻生效，不用重启 */
    const hAfter = await call(8793, '/api/health');
    ok(hAfter.json.ai === true && hAfter.json.model === 'new-model', '不用重启就生效');

    /* 留空不改密钥 */
    const w2 = await call(8793, '/api/config', { method: 'POST', headers: { 'X-ZW-Config': '1' }, body: { base: 'https://api.new.com/v1', model: 'new-model-2', key: '' } });
    ok(w2.status === 200 && w2.json.hasKey === true && w2.json.keyLen === NEWKEY.length, '密钥留空表示不换');
    ok(fs.readFileSync(tmpEnv, 'utf8').indexOf(NEWKEY) > -1, '.env 里的密钥没被动');

    /* 清密钥 */
    const w3 = await call(8793, '/api/config', { method: 'POST', headers: { 'X-ZW-Config': '1' }, body: { clearKey: true } });
    ok(w3.status === 200 && w3.json.hasKey === false, '清密钥成功');
    ok(fs.readFileSync(tmpEnv, 'utf8').indexOf(NEWKEY) < 0, '.env 里的密钥被删掉');
    const hClear = await call(8793, '/api/health');
    ok(hClear.json.ai === false, '清完健康检查如实报告未配置');

    /* 跨站来源被拒 */
    const cross = await call(8793, '/api/config', { method: 'POST', headers: { 'X-ZW-Config': '1', Origin: 'http://evil.example.com' }, body: { base: 'https://x.com/v1', model: 'm' } });
    ok(cross.status === 403 && cross.json.code === 'CROSS_ORIGIN', '外站来源的提交被拒');

    /* 限流：配置接口单独限 10 次/分 */
    const cfgCodes = [];
    for (let i = 0; i < 13; i++) {
      const r = await call(8793, '/api/config', { method: 'POST', headers: { 'X-ZW-Config': '1' }, body: { model: 'm' + i } });
      cfgCodes.push(r.status);
    }
    ok(cfgCodes.indexOf(429) > -1, '配置接口也有限流', cfgCodes.join(','));

    D2.child.kill();
    try { fs.unlinkSync(tmpEnv); } catch (e) {}

    /* ---------------------------------------------------------- */
    section('10. 整体不漏密钥');
    const all = [h.text, idx.text, p.text, c1.text, wk.text, g1.text, st.text, up.text, noModel.text];
    ok(all.every(function (t) { return t.indexOf(KEY) < 0 && t.indexOf('sk-') < 0; }), '所有响应里都没有密钥');
  } catch (e) {
    ok(false, '测试过程异常', e && e.stack || String(e));
  } finally {
    A.child.kill(); B.child.kill(); C.child.kill();
    upstream.close();
  }

  console.log('\n==========================================');
  console.log('通过 ' + pass + ' 项 · 失败 ' + fail + ' 项');
  console.log('==========================================');
  process.exit(fail ? 1 : 0);
})();
