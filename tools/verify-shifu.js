/* 坐忘诀 · AI 师尊模块全量验证
 * 覆盖：存档与密钥清理、安全边界、上下文、排课硬约束、模型结果兜底、
 *       反馈调整、历史分析、周复盘、记忆、对话意图、后端调用与回落、界面渲染
 * 运行：node tools/verify-shifu.js */
const fs = require('fs');
const path = require('path');

global.window = {
  localStorage: (function () {
    const m = {};
    return {
      getItem: function (k) { return k in m ? m[k] : null; },
      setItem: function (k, v) { m[k] = String(v); },
      removeItem: function (k) { delete m[k]; }
    };
  })()
};

const JS = path.join(__dirname, '..', 'zuowang', 'js');
require(path.join(JS, 'data.js'));
require(path.join(JS, 'store.js'));
require(path.join(JS, 'engine.js'));
require(path.join(JS, 'shifu.js'));
require(path.join(JS, 'ui.js'));

const D = window.ZWData, S = window.ZWStore, E = window.ZWEngine, U = window.ZWUI, F = window.ZWShifu;

const NOW = new Date(2026, 0, 15, 9, 0, 0);   /* 2026-01-15 是周四 */
S.setClock(NOW);

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; console.log('  ✓ ' + name + (detail ? ' · ' + detail : '')); }
  else { fail++; console.log('  ✗ ' + name + (detail ? ' · ' + detail : '')); }
}
function section(t) { console.log('\n=== ' + t + ' ==='); }

function fresh(mode, inj) {
  const s = S.defaultState();
  s.profile = { name: '验证', sit: '6to9', injury: inj || 'none', mode: mode || 'sanxiu' };
  F.ensure(s);
  return s;
}
function gfOf(id) { return D.GONGFU.filter(function (g) { return g.id === id; })[0]; }
function dayKey(n) { const d = new Date(NOW.getTime() - n * 86400000); return S.todayStr(d); }
function seedHistory(s, days, fn) {
  for (let i = days; i >= 1; i--) {
    const h = fn(i);
    if (h) s.history[dayKey(i)] = h;
  }
}
function noDash(t) { return !/——|—|--/.test(String(t)); }
function totalSec(plan) { return plan.items.reduce(function (a, b) { return a + b.sec; }, 0); }

/* 默认：没有后端 */
let fetchLog = [];
function mockFetch(fn) {
  fetchLog = [];
  F.resetProbe();
  global.fetch = function (url, opt) {
    fetchLog.push({ url: String(url), opt: opt });
    return fn ? fn(url, opt) : Promise.reject(new Error('no backend'));
  };
}
function healthRes() {
  return Promise.resolve({
    ok: true, status: 200,
    headers: { get: function (k) { return k === 'x-zw-backend' ? 'shifu-1' : null; } },
    json: function () { return Promise.resolve({ ok: true, ai: true, model: 'test' }); }
  });
}
function res(body, code) {
  return Promise.resolve({
    ok: !code || code < 400,
    status: code || 200,
    headers: { get: function (k) { return k === 'x-zw-backend' ? 'shifu-1' : null; } },
    json: function () { return Promise.resolve(body); }
  });
}
mockFetch(null);

/* ============================================================
 * 1. 存档与密钥清理
 * ============================================================ */
(async function main() {
section('1. 存档与密钥清理');
(function () {
  const d = S.defaultState();
  ok(!('key' in d.settings.ai), '默认存档不包含密钥字段');
  ok(!('base' in d.settings.ai), '默认存档不包含接口地址字段');
  ok(d.shifu && d.shifu.prefs && Array.isArray(d.shifu.mem), '默认存档带师尊数据块');

  /* 老存档里留着密钥：读档后必须被抹掉 */
  const old = S.defaultState();
  old.profile = { name: '老修士', sit: '6to9', injury: 'none', mode: 'sanxiu' };
  old.settings.ai = { on: true, base: 'https://api.x.com/v1', key: 'sk-abcdef123456', model: 'x' };
  window.localStorage.setItem(S.KEY, JSON.stringify(old));
  const loaded = S.load();
  ok(!('key' in loaded.settings.ai), '老存档的密钥读档后被抹掉');
  ok(!('base' in loaded.settings.ai), '老存档的接口地址被抹掉');
  ok(JSON.stringify(loaded).indexOf('sk-abcdef') < 0, '序列化后的存档里搜不到密钥');
  ok(loaded.shifu && loaded.shifu.prefs.goal === 'sit', '老存档自动补齐师尊数据');

  const bare = { v: 2, stage: 0, profile: { name: '裸', sit: '6to9', injury: 'none', mode: 'sanxiu' }, settings: {} };
  const n = S.normalize(bare);
  ok(n.shifu && n.shifu.chat && n.settings.ai.on === true, 'normalize 能给裸存档补齐字段');
})();

/* ============================================================
 * 2. 安全边界
 * ============================================================ */
section('2. 安全边界');
await (async function () {
  const bad = ['我膝盖疼怎么办', '帮我诊断一下', '腰突康复训练怎么排', '术后能练吗', '孕期可以运动吗',
    '我有高血压', '胸闷气短', '头晕还想练', '给我排个力竭训练', '最大重量深蹲', 'HIIT 冲刺跑',
    '断食减肥行不行', '吃什么药能好', '椎间盘突出能练吗', '心脏不好'];
  const miss = ['今天有点累', '今天只有 15 分钟', '太简单了', '我想增肌', '拉伸多一点', '晚上才有空', '不想练跳绳'];
  const hit = bad.filter(function (t) { return !F.safety(t).blocked; });
  ok(hit.length === 0, '医疗、康复、高危词全部拦下', hit.length ? '漏了：' + hit.join('|') : bad.length + ' 条');
  const wrong = miss.filter(function (t) { return F.safety(t).blocked; });
  ok(wrong.length === 0, '正常反馈不被误拦', wrong.length ? '误拦：' + wrong.join('|') : miss.length + ' 条');

  const r = F.safety('我胸闷');
  ok(r.blocked && r.reply === F.SAFE_REPLY, '命中时返回统一的安全回话');
  ok(noDash(r.reply), '安全回话不含破折号');
  ok(/专业人士/.test(r.reply) && /不作诊病/.test(r.reply), '安全回话点明边界并指向专业人士');

  const s = fresh();
  mockFetch(null);
  const res = await F.ask(s, 'chat', { text: '帮我诊断一下膝盖' });
  ok(res.blocked === true && res.src === 'guard', '命中安全词时直接拦，不走后端');
  ok(fetchLog.length === 0, '安全拦截时不发任何网络请求');
})();

/* ============================================================
 * 3. 上下文与历史统计
 * ============================================================ */
section('3. 上下文与历史统计');
(function () {
  const s = fresh('kuxiu');
  s.daily.sec = 900; s.daily.secCounted = 900; s.daily.sessions = 2; s.daily.stand = 2;
  seedHistory(s, 10, function (i) {
    if (i % 3 === 0) return null;                       /* 断档 */
    return { qi: 60, stand: 3, clog: i % 2, sitSec: 7200, maxSitSec: 3600 + i * 60, sessions: 2, sec: 1200, done: 3, full: false, feel: 'ok', review: '', rest: false, restDone: false };
  });
  const c = F.context(s);
  ok(c.stage && c.realm, '上下文含境界');
  ok(c.goalName && c.modeName, '上下文含个人目标与强度档');
  ok('availMin' in c && c.preferTimeName, '上下文含可用时间与偏好时段');
  ok(c.today && typeof c.today.qi === 'number' && typeof c.today.cap === 'number', '上下文含今日完成情况');
  ok(c.today.leftMin >= 0 && c.week.leftMin >= 0, '上下文含今日与本周剩余额度');
  ok(c.attrs.indexOf('体魄') >= 0, '上下文含五行属性');
  ok(Array.isArray(c.mem), '上下文含记忆列表');
  ok(c.plan && c.plan.unlockedIds.length > 0 && c.plan.singleSec === D.LIMIT.singleSec, '上下文带排课硬约束');

  const r = F.recent(s, 14);
  ok(r.days === 14, '近 14 日统计窗口正确');
  ok(r.activeDays === 7 + 1, '活跃天数与造的数据一致（含今天）', r.activeDays + ' 天');
  ok(r.totalSec === 7 * 1200 + 900, '总时长与造的数据一致', Math.floor(r.totalSec / 60) + ' 分钟');
  ok(r.gapMax >= 1, '断档天数被统计到', '最长 ' + r.gapMax + ' 日');
  ok(r.maxSitMin === Math.round((3600 + 10 * 60) / 60), '最长久坐被统计到', r.maxSitMin + ' 分钟');

  const w = F.weekStats(s);
  ok(w.dow === 4, '周四算本周第 4 天', '第 ' + w.dow + ' 天');
  ok(w.cur.days === 4 && w.prev.days === 4, '本周与上周同期各 4 天');
})();

/* ============================================================
 * 4. 本地排课的硬约束
 * ============================================================ */
section('4. 排课硬约束');
(function () {
  const s = fresh('sanxiu');
  const plan = F.localPlan(s);
  ok(plan.items.length > 0, '能排出今日功课', plan.items.map(function (i) { return i.name; }).join('、'));
  ok(totalSec(plan) <= E.secRoom(s), '总时长不超过今日剩余额度', Math.floor(totalSec(plan) / 60) + ' 分');
  ok(plan.items.every(function (i) { return Math.ceil(i.sec / (i.reps || 1)) <= D.LIMIT.singleSec; }), '单次修炼不超过 45 分钟');
  ok(D.GONGFU.every(function (g) { return g.dur <= D.LIMIT.singleSec; }), '功法库本身没有超过 45 分钟的课');
  ok(plan.items.every(function (i) { return gfOf(i.id) && gfOf(i.id).minStage <= s.stage; }), '不排未解锁功法');
  ok(plan.items.every(function (i) { return !F.contra(s, gfOf(i.id)); }), '不排禁忌功法');
  ok(noDash(plan.note), '排课说明不含破折号');
  ok(plan.basis.length > 0, '给出排课依据', plan.basis.join(' / '));

  /* 久坐淤塞：先疏通 */
  const s2 = fresh('sanxiu');
  s2.sit.startTs = Date.now() - 60 * 60000;
  const p2 = F.localPlan(s2);
  ok(E.sitState(s2) === 'clog', '测试前置：已是淤塞状态');
  ok(p2.items.length && (p2.items[0].type === 'walk' || p2.items[0].type === 'stretch'), '淤塞时第一项是走动或拉伸', p2.items[0] && p2.items[0].name);

  /* 膝盖不适 */
  const s3 = fresh('sanxiu', 'knee');
  const p3 = F.localPlan(s3);
  ok(p3.items.every(function (i) { return ['zhenyue', 'qingyuan', 'hubu'].indexOf(i.id) < 0; }), '膝盖不适不排屈膝跳跃类');

  /* 慢病：只给低强度 */
  const s4 = fresh('kuxiu', 'other');
  const p4 = F.localPlan(s4);
  ok(p4.items.every(function (i) { return ['breath', 'stretch', 'walk'].indexOf(i.type) >= 0; }), '慢病只排呼吸、拉伸、走动');

  /* 调息日 */
  const s5 = fresh('biguan');
  s5.daily.rest = true;
  const p5 = F.localPlan(s5);
  ok(totalSec(p5) <= D.LIMIT.restSec, '调息日总量不超过 20 分钟', Math.floor(totalSec(p5) / 60) + ' 分');
  ok(/调息/.test(p5.note), '调息日有单独说明');

  /* 额度用尽 */
  const s6 = fresh('sanxiu');
  s6.daily.secCounted = E.secCapToday(s6);
  const p6 = F.localPlan(s6);
  ok(p6.empty && p6.items.length === 0 && /用尽|已满/.test(p6.note), '额度用尽时不排课，只给说明');

  /* 气海已满 */
  const s7 = fresh('sanxiu');
  s7.daily.qi = E.capToday(s7);
  const p7 = F.localPlan(s7);
  ok(p7.empty && /气海已满/.test(p7.note), '气海已满时不排课');

  /* 走火入魔 */
  const s8 = fresh('sanxiu');
  s8.daily.mad = true;
  const p8 = F.localPlan(s8);
  ok(p8.empty && /走火入魔/.test(p8.note), '走火入魔当日不排课');

  /* 可用时间生效 */
  const s9 = fresh('biguan');
  s9.shifu.prefs.availMin = 10;
  const p9 = F.localPlan(s9);
  ok(totalSec(p9) <= 600 + 60, '每日可用 10 分钟时总量受控', Math.floor(totalSec(p9) / 60) + ' 分');

  /* 目标影响类型 */
  const s10 = fresh('kuxiu');
  s10.stage = 12;
  s10.shifu.prefs.goal = 'muscle';
  const p10 = F.localPlan(s10);
  ok(p10.items.some(function (i) { return i.type === 'strength'; }), '目标为增肌时会排到力量类', p10.items.map(function (i) { return i.name; }).join('、'));

  /* 记忆里的反感类型不排 */
  const s11 = fresh('kuxiu');
  F.remember(s11, 'dislike', 'cardio', '不想练「跑步」', 'rule');
  const p11 = F.localPlan(s11);
  ok(p11.items.every(function (i) { return i.type !== 'cardio'; }), '记住「不想练有氧」后不排有氧');

  /* 说过不适：力量与有氧都不排 */
  const s12 = fresh('kuxiu');
  F.remember(s12, 'injury', '膝盖', '提到「膝盖」不适', 'rule');
  const p12 = F.localPlan(s12);
  ok(p12.items.every(function (i) { return ['strength', 'cardio'].indexOf(i.type) < 0; }), '说过不适后只排低强度');
})();

/* ============================================================
 * 5. 模型结果兜底校验
 * ============================================================ */
section('5. 模型结果兜底');
(function () {
  const s = fresh('sanxiu');
  const room = E.secRoom(s);
  const out = F.sanitizePlan(s, [
    { id: 'guixi', sec: 180, why: '先吐纳' },
    { id: 'guixi', sec: 180, why: '重复' },
    { id: 'not-exist', sec: 300, why: '瞎编' },
    { id: 'zhenyue', sec: 600, why: '未解锁' },
    { id: 'kaoshan', sec: 99999, why: '超长' },
    { id: 'duobu', sec: -5, why: '负数' }
  ]);
  ok(out.length === 2, '未解锁、重复、非法、超长的条目被处理掉', out.map(function (i) { return i.id; }).join('、'));
  ok(out.every(function (i) { return i.sec <= gfOf(i.id).dur * 4; }), '单项最多排 4 遍，不会被模型撑爆');
  ok(out.every(function (i) { return i.reps >= 1; }), '每项都带遍数');
  ok(out.reduce(function (a, b) { return a + b.sec; }, 0) <= room, '总量不超过今日额度');

  const s2 = fresh('sanxiu', 'knee');
  const out2 = F.sanitizePlan(s2, [{ id: 'zhenyue', sec: 300, why: '深蹲' }, { id: 'guixi', sec: 180, why: '吐纳' }]);
  ok(out2.every(function (i) { return i.id !== 'zhenyue'; }), '禁忌功法即使模型给了也丢掉');

  const s3 = fresh('sanxiu');
  s3.daily.secCounted = E.secCapToday(s3) - 120;
  const out3 = F.sanitizePlan(s3, [{ id: 'guixi', sec: 180 }, { id: 'kaoshan', sec: 180 }]);
  ok(out3.reduce(function (a, b) { return a + b.sec; }, 0) <= 120, '额度只剩 2 分钟时按额度截断', out3.map(function (i) { return i.sec; }).join('+'));
})();

/* ============================================================
 * 6. 按反馈调整
 * ============================================================ */
section('6. 按反馈调整');
(function () {
  const base = fresh('kuxiu');
  const normal = F.localPlan(base);

  const tired = fresh('kuxiu');
  const r1 = F.localAdjust(tired, '今天有点累');
  ok(r1.plan && totalSec(r1.plan) < totalSec(normal), '喊累后总量下降', Math.floor(totalSec(r1.plan) / 60) + ' 分');
  ok(r1.plan.items.every(function (i) { return ['breath', 'stretch', 'walk'].indexOf(i.type) >= 0; }), '喊累后只留低强度');
  ok(r1.plan.restSuggest === true, '喊累后会提示可以调息');
  ok(noDash(r1.reply), '回话不含破折号');

  const busy = fresh('kuxiu');
  const r2 = F.localAdjust(busy, '今天只有 15 分钟');
  ok(totalSec(r2.plan) <= 900, '说只有 15 分钟时总量不超过 15 分钟', Math.floor(totalSec(r2.plan) / 60) + ' 分');

  const easy = fresh('kuxiu');
  const r3 = F.localAdjust(easy, '太简单了');
  ok(totalSec(r3.plan) >= totalSec(normal), '嫌轻时总量上调');
  ok(totalSec(r3.plan) <= E.secRoom(easy), '上调也不破今日额度');

  const hard = fresh('kuxiu');
  const r4 = F.localAdjust(hard, '太难了跟不上');
  ok(r4.plan.items.every(function (i) { return ['breath', 'stretch', 'walk'].indexOf(i.type) >= 0; }), '嫌难时只排低强度');

  const rest = fresh('kuxiu');
  const r5 = F.localAdjust(rest, '今天算了，想休息');
  ok(r5.plan.restSuggest === true, '想休息时提示调息');

  const hurt = fresh('kuxiu');
  const r6 = F.localAdjust(hurt, '膝盖疼');
  ok(r6.blocked === true && r6.plan === null, '喊疼时不调整、不给计划');
})();

/* ============================================================
 * 7. 历史分析
 * ============================================================ */
section('7. 历史分析');
(function () {
  const s = fresh('sanxiu');
  seedHistory(s, 30, function (i) {
    return { qi: 80, stand: 2, clog: 2, sitSec: 9000, maxSitSec: 5400, sessions: 2, sec: 1500, done: 2, full: false, feel: 'ok', review: '', rest: false, restDone: false };
  });
  const an = F.localAnalyze(s, 30);
  ok(an.data.days === 30 && an.data.activeDays === 29, '统计窗口与活跃天数正确', an.data.activeDays + ' / ' + an.data.days);
  ok(/近 30 日/.test(an.text) && /修满 29 日/.test(an.text), '文本里用了真实统计数字');
  ok(/淤塞 58 次/.test(an.text), '淤塞次数与数据一致');
  ok(/久坐/.test(an.advice), '淤塞多时建议改久坐', an.advice);
  ok(noDash(an.text), '分析文本不含破折号');
  ok(an.text.length < 400, '分析文本不过长', an.text.length + ' 字');

  const s2 = fresh('sanxiu');
  seedHistory(s2, 30, function (i) { return i % 2 ? null : { qi: 30, stand: 5, clog: 0, sitSec: 3600, maxSitSec: 1800, sessions: 1, sec: 300, done: 1, full: false, feel: 'light', review: '', rest: false, restDone: false }; });
  const an2 = F.localAnalyze(s2, 30);
  ok(/频率/.test(an2.advice), '练得少时建议先稳频率', an2.advice);
})();

/* ============================================================
 * 8. 每周复盘
 * ============================================================ */
section('8. 每周复盘');
(function () {
  const s = fresh('sanxiu');
  seedHistory(s, 12, function (i) {
    return { qi: 70, stand: 4, clog: 1, sitSec: 6000, maxSitSec: 2400, sessions: 2, sec: 1200, done: 3, full: false, feel: 'ok', review: '', rest: i === 5, restDone: i === 5 };
  });
  s.daily.sec = 1200; s.daily.secCounted = 1200; s.daily.sessions = 2; s.daily.stand = 4;
  const rep = F.localWeekly(s);
  ok(rep.data.cur.days === 4, '本周按周一至今统计');
  ok(/本周至今 4 日/.test(rep.text), '文本写明本周天数');
  ok(/上周同期/.test(rep.text) || /持平/.test(rep.text), '有与上周同期的对比');
  ok(/周常已成/.test(rep.text), '有周常进度');
  ok(/下周/.test(rep.text), '有下周建议');
  ok(noDash(rep.text), '复盘不含破折号');
  ok(rep.text.length <= 300, '复盘不超过 300 字', rep.text.length + ' 字');
})();

/* ============================================================
 * 9. 记忆
 * ============================================================ */
section('9. 记忆');
(function () {
  const s = fresh();
  const got = F.extractMemory(s, '我晚上才有空，每天只有 25 分钟，不想练跳绳，想增肌');
  ok(got.length >= 4, '一句话能抽到多条偏好', got.map(function (x) { return x.text; }).join('；'));
  ok(s.shifu.mem.some(function (m) { return m.k === 'time' && m.v === '晚上'; }), '记住时段');
  ok(s.shifu.mem.some(function (m) { return m.k === 'avail' && m.v === '25'; }), '记住可用时长');
  ok(s.shifu.mem.some(function (m) { return m.k === 'dislike' && m.v === 'cardio'; }), '记住不想练的类型');
  ok(s.shifu.prefs.availMin === 25, '可用时长落到偏好里');
  ok(s.shifu.prefs.goal === 'muscle', '目标落到偏好里');

  const before = s.shifu.mem.length;
  F.extractMemory(s, '我晚上才有空');
  ok(s.shifu.mem.length === before, '重复的偏好不新增');
  ok(s.shifu.mem.filter(function (m) { return m.k === 'time'; })[0].n === 2, '重复的偏好会累加次数');

  const id = s.shifu.mem[0].id;
  ok(F.forget(s, id) === true, '能忘掉指定一条');
  ok(F.forget(s, 'nope') === false, '忘掉不存在的条目返回 false');

  for (let i = 0; i < 40; i++) F.remember(s, 'like', 'type' + i, '偏好' + i, 'rule');
  ok(s.shifu.mem.length === 24, '记忆条数有上限', s.shifu.mem.length + ' 条');
  F.memClear(s);
  ok(s.shifu.mem.length === 0, '能清空记忆');

  const s2 = fresh();
  ok(F.extractMemory(s2, '').length === 0, '空输入不产生记忆');
  ok(F.extractMemory(s2, '今天天气不错').length === 0, '闲聊不产生记忆');
})();

/* ============================================================
 * 10. 对话意图
 * ============================================================ */
section('10. 对话意图');
(function () {
  const s = fresh('kuxiu');
  const a = F.localChat(s, '今天练什么');
  ok(a.plan && a.plan.items.length > 0, '问「今天练什么」给出计划');
  const b = F.localChat(s, '分析我的历史');
  ok(b.analysis && /近 30 日/.test(b.text), '问历史给出分析');
  const c = F.localChat(s, '生成本周复盘');
  ok(c.report && /本周/.test(c.text), '问复盘给出周报');
  const d = F.localChat(s, '我有点累');
  ok(d.plan && d.plan.restSuggest, '喊累给出调整后的计划');
  const e = F.localChat(s, '师尊你好');
  ok(!e.plan && /境界|额度/.test(e.text), '闲聊给现状回话', e.text.slice(0, 30));
  const f = F.localChat(s, '我胸闷');
  ok(f.blocked === true, '对话里也会拦医疗问题');
  ok(noDash(a.text) && noDash(e.text), '回话不含破折号');
})();

/* ============================================================
 * 11. 后端调用与回落
 * ============================================================ */
section('11. 后端调用与回落');
await (async function () {
  const s = fresh('sanxiu');
  const c = F.context(s);
  const plan = F.localPlan(s);

  function res(body, code) {
    return Promise.resolve({
      ok: !code || code < 400,
      status: code || 200,
      headers: { get: function (k) { return k === 'x-zw-backend' ? 'shifu-1' : null; } },
      json: function () { return Promise.resolve(body); }
    });
  }

  mockFetch(function (url, opt) {
    if (!opt || !opt.body) return healthRes();
    const b = JSON.parse(opt.body);
    if (String(url).indexOf('/api/shifu') < 0) return res({ ok: true, ai: true, model: 'test' });
    if (b.task === 'plan') {
      return res({ ok: true, source: 'ai', text: '今日功课已排好。', data: { items: [{ id: 'guixi', sec: 180, why: '先吐纳' }, { id: 'not-real', sec: 600, why: '瞎编' }], note: '今日功课已排好。' } });
    }
    return res({ ok: true, source: 'ai', text: '为师记下了。' });
  });

  const b0 = await F.ping(s);
  ok(b0.ok === true && b0.ai === true && b0.model === 'test', 'ping 能读出后端状态');
  ok(fetchLog[0].opt && fetchLog[0].opt.method === 'HEAD', 'ping 先用 HEAD 探托管方式，不直接撞接口');
  ok(fetchLog.some(function (f) { return f.url === '/api/health'; }), '确认是后端托管后才查健康检查');

  /* 纯静态托管：没有标记头就不该去撞 /api，控制台保持干净 */
  mockFetch(function () {
    return Promise.resolve({ ok: true, status: 200, headers: { get: function () { return null; } }, json: function () { return Promise.resolve({}); } });
  });
  const bStatic = await F.ping(s);
  ok(bStatic.ok === false, '静态托管时判定为没接后端');
  ok(fetchLog.every(function (f) { return f.url !== '/api/health' && f.url !== '/api/shifu'; }), '静态托管时一个接口都不打');
  const rStatic = await F.ask(s, 'plan', { text: '' });
  ok(rStatic.src === 'local' && rStatic.data.items.length > 0, '静态托管时直接用内置推演');

  mockFetch(function (url, opt) {
    if (!opt || !opt.body) return healthRes();
    const b = JSON.parse(opt.body);
    if (String(url).indexOf('/api/shifu') < 0) return res({ ok: true, ai: true, model: 'test' });
    if (b.task === 'plan') {
      return res({ ok: true, source: 'ai', text: '今日功课已排好。', data: { items: [{ id: 'guixi', sec: 180, why: '先吐纳' }, { id: 'not-real', sec: 600, why: '瞎编' }], note: '今日功课已排好。' } });
    }
    return res({ ok: true, source: 'ai', text: '为师记下了。' });
  });

  const r1 = await F.ask(s, 'plan', { text: '' });
  ok(r1.src === 'ai', '后端可用时走大模型');
  ok(r1.data.items.length === 1 && r1.data.items[0].id === 'guixi', '模型给的非法功法被本地丢掉');
  const sent = JSON.parse(fetchLog[fetchLog.length - 1].opt.body);
  ok(sent.context && sent.context.plan && sent.context.plan.unlockedIds.length > 0, '请求里带了排课硬约束');
  ok(sent.context.name && sent.context.today && sent.context.recent, '请求里带了现状与历史');
  ok(!('key' in sent) && JSON.stringify(sent).indexOf('sk-') < 0, '请求里没有任何密钥');
  ok(String(fetchLog[fetchLog.length - 1].url) === '/api/shifu', '只打本机后端接口');

  const r2 = await F.ask(s, 'chat', { text: '师尊好' });
  ok(r2.src === 'ai' && r2.text === '为师记下了。', '普通对话走大模型');
  ok(noDash(r2.text), '回话不含破折号');

  /* 11.2 后端自己守界 */
  mockFetch(function (url, opt) {
    if (!opt || !opt.body) return healthRes();
    return res({ ok: true, source: 'guard', blocked: true, text: F.SAFE_REPLY });
  });
  const r3 = await F.ask(s, 'chat', { text: '我头晕' });
  ok(r3.blocked === true && r3.src === 'guard', '后端守界结果原样带回');

  /* 11.3 后端没配模型 */
  mockFetch(function () { return res({ ok: false, code: 'NO_MODEL', msg: '后端未配置模型密钥' }, 503); });
  const r4 = await F.ask(s, 'plan', { text: '' });
  ok(r4.src === 'local' && r4.data && r4.data.items.length > 0, '后端 503 时回落内置排课');
  ok(!!r4.error, '回落时带上原因', r4.error);

  /* 11.4 网络直接断 */
  mockFetch(null);
  const r5 = await F.ask(s, 'weekly', { text: '' });
  ok(r5.src === 'local' && /本周/.test(r5.text), '断网时周复盘仍能生成');
  const b1 = await F.ping(s);
  ok(b1.ok === false && !!b1.err, 'ping 失败会记下原因');

  /* 11.5 模型给的计划全不合规：必须回落，不能空着 */
  mockFetch(function (url, opt) {
    if (!opt || !opt.body) return healthRes();
    return res({ ok: true, source: 'ai', text: '排好了', data: { items: [{ id: 'not-real', sec: 300 }] } });
  });
  const r6 = await F.ask(s, 'plan', { text: '' });
  ok(r6.src === 'local' && r6.data.items.length > 0, '模型计划全不合规时回落内置排课');
  mockFetch(null);
})();

/* ============================================================
 * 12. 结果落盘
 * ============================================================ */
section('12. 结果落盘');
(function () {
  const s = fresh('sanxiu');
  const plan = F.localPlan(s);
  F.savePlan(s, { text: plan.note, src: 'local', data: { items: plan.items, note: plan.note, basis: plan.basis, restSuggest: plan.restSuggest } });
  ok(s.shifu.plan && s.shifu.plan.date === S.todayStr(), '计划写入今天');
  ok(s.shifu.plan.totalSec === totalSec(plan), '计划总时长正确');
  ok(s.shifu.plan.accepted === false, '计划初始未采纳');

  for (let i = 0; i < 60; i++) F.pushChat(s, i % 2 ? 'me' : 'shifu', '第 ' + i + ' 句');
  ok(s.shifu.chat.length === 40, '对话最多留 40 条', s.shifu.chat.length + ' 条');

  for (let i = 0; i < 12; i++) F.saveReport(s, { text: '复盘 ' + i, src: 'local' });
  ok(s.shifu.reports.length === 8, '周复盘最多留 8 份', s.shifu.reports.length + ' 份');

  F.saveAnalysis(s, { text: '分析', src: 'local', data: {} });
  ok(s.shifu.analysis && s.shifu.analysis.text === '分析', '历史分析写入');
})();

/* ============================================================
 * 13. 界面渲染
 * ============================================================ */
section('13. 界面渲染');
(function () {
  const s = fresh('sanxiu');
  const h = U.shifu(s);
  ok(h.length > 1500, '师尊页能渲染', h.length + ' 字符');
  ['今日修炼建议', '与师尊对话', '历史推演', '每周复盘', '师尊记住的事', '边界'].forEach(function (t) {
    ok(h.indexOf(t) > -1, '页面含「' + t + '」分区');
  });
  ok(h.indexOf('data-act="shifu-plan"') > -1 && h.indexOf('data-act="shifu-send"') > -1, '按钮走 shifu 动作');
  ok(h.indexOf('id="sfInput"') > -1, '有对话输入框');
  ok(/不提供疾病诊断、康复治疗或高风险训练方案/.test(h), '页面写明边界声明');
  ok(U.nav(s, 'cave', false).indexOf('师尊') > -1, '导航里有师尊');

  F.savePlan(s, { text: '今日功课已排好。', src: 'local', data: { items: F.localPlan(s).items, note: '', basis: ['测试'], restSuggest: false } });
  const h2 = U.shifu(s);
  ok(h2.indexOf('data-act="practice-confirm"') > -1, '计划里每门功法都能直接开始');
  ok(h2.indexOf('data-act="shifu-accept"') > -1, '有「照此修行」按钮');

  F.pushChat(s, 'me', '今天练什么');
  F.pushChat(s, 'shifu', '今日功课已排好。', { src: 'ai', task: 'plan' });
  const h3 = U.shifu(s);
  ok(h3.indexOf('sf-msg me') > -1 && h3.indexOf('大模型') > -1, '对话气泡与来源标记能渲染');

  /* 没接后端：不该出现输入框，只给启动指引 */
  const st = U.settings(s, false);
  ok(st.indexOf('id="cfgKey"') < 0 && st.indexOf('type="password"') < 0, '没接后端时设置页不出现密钥输入框');
  ok(/node server\/shifu-server\.js/.test(st), '没接后端时给出启动后端的指引');
  ok(st.indexOf('data-act="shifu-ping"') > -1, '设置页能检测后端');

  /* 接了后端：出现三个输入框和保存动作 */
  s.shifu.backend = { ok: true, ai: false, model: '', at: Date.now(), err: '' };
  s.shifu.cfg = { base: 'https://api.deepseek.com/v1', model: 'deepseek-chat', hasKey: true, keyLen: 35, loaded: true, err: '' };
  const st2 = U.settings(s, false);
  ok(st2.indexOf('id="cfgBase"') > -1 && st2.indexOf('id="cfgModel"') > -1, '接了后端就有接口地址与模型名输入框');
  ok(st2.indexOf('id="cfgKey"') > -1 && st2.indexOf('type="password"') > -1, '接了后端就有密钥输入框（密码型）');
  ok(st2.indexOf('data-act="cfg-save"') > -1 && st2.indexOf('data-act="cfg-clear"') > -1, '有保存与清密钥按钮');
  ok(/value="https:\/\/api\.deepseek\.com\/v1"/.test(st2) && /value="deepseek-chat"/.test(st2), '已存的地址与模型名回显出来');
  ok(st2.indexOf('已配置（35 位）') > -1, '只回显密钥长度，不回显密钥内容');
  ok(st2.indexOf('留空表示不换密钥') > -1, '留空表示不改密钥');
  ok(st2.indexOf('server/.env') > -1, '写明密钥落在后端 .env');
  ok(/只接受本机访问/.test(st2), '写明只有本机能改');

  /* 密钥输入框绝不能带 value：后端不回显，前端也不许自己填回去 */
  const keyTag = (st2.match(/<input[^>]*id="cfgKey"[^>]*>/) || [''])[0];
  ok(keyTag && !/value=/.test(keyTag), '密钥输入框不带 value，页面不残留密钥', keyTag.slice(0, 80));

  /* 存档里不许有密钥字段 */
  ok(!('key' in s.shifu.cfg), '存档的 cfg 里没有 key 字段');
  const norm = S.normalize(JSON.parse(JSON.stringify(Object.assign({}, s, { shifu: Object.assign({}, s.shifu, { cfg: { base: 'x', key: 'sk-should-not-stay-123456' } }) }))));
  ok(!('key' in norm.shifu.cfg), '读档时把混进来的 key 抹掉');
  ok(JSON.stringify(norm).indexOf('sk-should-not-stay') < 0, '序列化后搜不到密钥');
})();

/* ============================================================
 * 14. 前端源码里不留密钥通道
 * ============================================================ */
section('14. 前端不碰密钥');
(function () {
  const files = ['data.js', 'store.js', 'engine.js', 'story.js', 'shifu.js', 'ui.js', 'app.js', 'audio.js', 'fx.js'];
  const bad = [];
  const checks = [
    { k: '鉴权头', re: /Authorization/ },
    { k: 'aiKey 字段', re: /aiKey/ },
    { k: 'api_key 字段', re: /api_key/ },
    { k: 'sk- 密钥', re: /sk-[A-Za-z0-9_\-]{8,}/ }
  ];
  files.forEach(function (f) {
    const txt = fs.readFileSync(path.join(JS, f), 'utf8');
    checks.forEach(function (c) { if (c.re.test(txt)) bad.push(f + ' 含 ' + c.k); });
  });
  ok(bad.length === 0, '前端脚本里没有密钥字段、没有鉴权头', bad.join('；'));

  const html = fs.readFileSync(path.join(__dirname, '..', 'zuowang', 'index.html'), 'utf8');
  ok(html.indexOf('js/shifu.js') > -1, '页面加载了师尊模块');
  ok(html.indexOf('type="password"') < 0, '页面里没有密码输入框');

  const srv = fs.readFileSync(path.join(__dirname, '..', 'server', 'shifu-server.js'), 'utf8');
  ok(/process\.env\.SHIFU_API_KEY/.test(srv), '后端从环境变量读密钥');
  ok(/scrub/.test(srv), '后端有密钥擦除');
})();

/* ============================================================
 * 15. 模型配置读写（前端只做搬运，不留密钥）
 * ============================================================ */
section('15. 模型配置读写');
await (async function () {
  const s = fresh('sanxiu');

  /* 15.1 读配置 */
  mockFetch(function (url, opt) {
    return res({ ok: true, base: 'https://api.deepseek.com/v1', model: 'deepseek-chat', hasKey: true, keyLen: 35 });
  });
  const c1 = await F.cfgLoad(s);
  ok(c1.base === 'https://api.deepseek.com/v1' && c1.model === 'deepseek-chat', '读到地址与模型名');
  ok(c1.hasKey === true && c1.keyLen === 35, '只读到密钥长度');
  ok(!('key' in c1), '读回来的对象里没有密钥');
  const g = fetchLog[fetchLog.length - 1];
  ok(String(g.url) === '/api/config' && g.opt.method === 'GET', '读配置只打本机 /api/config');
  ok(g.opt.headers && g.opt.headers['X-ZW-Config'] === '1', '带了自定义头，跨站表单发不出来');
  ok(JSON.stringify(g).indexOf('sk-') < 0, '读配置请求里没有密钥');

  /* 15.2 写配置：密钥只在请求体里出现一次 */
  mockFetch(function (url, opt) {
    if (String(url) === '/api/config' && opt.method === 'POST') {
      return res({ ok: true, base: 'https://api.x.com/v1', model: 'm1', hasKey: true, keyLen: 20 });
    }
    return healthRes();
  });
  const c2 = await F.cfgSave(s, { base: 'https://api.x.com/v1', model: 'm1', key: 'sk-frontend-test-abcdef123456' });
  ok(c2.hasKey === true && c2.model === 'm1', '保存后回显新配置');
  ok(!('key' in c2), '保存回来的对象里没有密钥');
  const p = fetchLog.filter(function (x) { return x.opt && x.opt.method === 'POST'; })[0];
  ok(p && JSON.parse(p.opt.body).key === 'sk-frontend-test-abcdef123456', '密钥随请求体发给本机后端');
  ok(p.opt.headers['X-ZW-Config'] === '1' && p.opt.headers['Content-Type'] === 'application/json', '写配置带自定义头与 JSON 类型');
  ok(JSON.stringify(s).indexOf('sk-frontend-test') < 0, '存档里没有密钥');
  ok(!('key' in s.shifu.cfg), '存档 cfg 里没有 key 字段');
  const stored = S.load ? JSON.stringify(S.load() || {}) : '';
  ok(stored.indexOf('sk-frontend-test') < 0, '落盘的存档里也搜不到密钥');

  /* 15.3 留空不改密钥 */
  mockFetch(function (url, opt) {
    if (String(url) === '/api/config' && opt.method === 'POST') return res({ ok: true, base: 'b', model: 'm', hasKey: true, keyLen: 20 });
    return healthRes();
  });
  await F.cfgSave(s, { base: 'b', model: 'm' });
  const p2 = fetchLog.filter(function (x) { return x.opt && x.opt.method === 'POST'; }).pop();
  ok(!('key' in JSON.parse(p2.opt.body)), '密钥留空时请求体里不带 key 字段');

  /* 15.4 清密钥 */
  mockFetch(function (url, opt) {
    if (String(url) === '/api/config' && opt.method === 'POST') return res({ ok: true, base: 'b', model: 'm', hasKey: false, keyLen: 0 });
    return healthRes();
  });
  const c4 = await F.cfgSave(s, { clearKey: true });
  ok(c4.hasKey === false && c4.keyLen === 0, '清密钥后回显未配置');
  const p3 = fetchLog.filter(function (x) { return x.opt && x.opt.method === 'POST'; }).pop();
  ok(JSON.parse(p3.opt.body).clearKey === true, '清密钥走 clearKey 标记');

  /* 15.5 后端报错要如实带回来 */
  mockFetch(function (url, opt) {
    if (String(url) === '/api/config' && opt.method === 'POST') {
      return res({ ok: false, code: 'BAD_BASE', msg: '接口地址要写成 http:// 或 https:// 开头' }, 400);
    }
    return healthRes();
  });
  let caught = null;
  await F.cfgSave(s, { base: 'ftp://x', model: 'm' }).catch(function (e) { caught = e; });
  ok(caught && /http/.test(caught.message), '后端拒绝时前端拿到原因', caught && caught.message);

  /* 15.6 没后端：读配置失败但不抛，页面照常渲染 */
  mockFetch(null);
  const c6 = await F.cfgLoad(s);
  ok(c6.loaded === true && !!c6.err, '没后端时记录失败原因，不抛异常');
  s.shifu.backend = { ok: false, ai: false, model: '', at: Date.now(), err: 'no backend' };
  const st = U.settings(s, false);
  ok(st.indexOf('id="cfgKey"') < 0, '没后端时页面不出现密钥输入框');
  ok(/node server\/shifu-server\.js/.test(st), '没后端时给启动指引');
  mockFetch(null);
})();

/* ============================================================ */
console.log('\n==========================================');
console.log('通过 ' + pass + ' 项 · 失败 ' + fail + ' 项');
console.log('==========================================');
process.exit(fail ? 1 : 0);
})();
