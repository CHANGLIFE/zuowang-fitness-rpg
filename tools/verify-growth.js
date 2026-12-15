/* 坐忘诀 · 成长机制全量验证
 * 逐条断言：映射关系、属性成长、境界突破、任务奖励、功法解锁、修炼地图、
 * 阶段成就、成长曲线、每日上限、休息日、过度训练、存档往返
 * 运行：node tools/verify-growth.js */
global.window = { localStorage: (function () {
  var m = {};
  return { getItem: function (k) { return k in m ? m[k] : null; }, setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; } };
})() };
require('../zuowang/js/data.js');
require('../zuowang/js/store.js');
require('../zuowang/js/engine.js');
require('../zuowang/js/ui.js');
var D = window.ZWData, S = window.ZWStore, E = window.ZWEngine, U = window.ZWUI;

var NOW = new Date(2026, 0, 1, 9, 0, 0);
S.setClock(NOW);
function setDay(n) { NOW = new Date(2026, 0, n, 9, 0, 0); S.setClock(NOW); }

var pass = 0, fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name + (detail ? ' · ' + detail : '')); }
  else { fail++; console.log('  ✗ ' + name + (detail ? ' · ' + detail : '')); }
}
function section(t) { console.log('\n=== ' + t + ' ==='); }

function fresh(mode) {
  var s = S.defaultState();
  s.profile = { name: '验证', sit: '6to9', injury: 'none', mode: mode || 'sanxiu' };
  return s;
}
function gf(id) { return D.GONGFU.filter(function (g) { return g.id === id; })[0]; }
function sess(s, g, sec) {
  return E.finishSession(s, {
    id: g.id, gfId: g.id, name: g.name, qi: g.qi, attrs: g.attrs,
    sec: sec === undefined ? g.dur : sec, type: g.type, formal: (sec === undefined ? g.dur : sec) >= 1200
  });
}

/* ============================================================
 * 1. 现实运动 ↔ 修仙修炼 映射
 * ============================================================ */
section('1. 现实运动 ↔ 修仙修炼 映射');
(function () {
  var attrNames = D.ATTRS.map(function (a) { return a.name; });
  var gfIds = D.GONGFU.map(function (g) { return g.id; });
  ok(D.MAPPING.length >= 12, '映射表条数', D.MAPPING.length + ' 条');
  var badAttr = D.MAPPING.filter(function (m) { return m.attr && attrNames.indexOf(m.attr) < 0; });
  ok(badAttr.length === 0, '映射的属性名都存在', badAttr.length ? JSON.stringify(badAttr.map(function (m) { return m.attr; })) : '');
  var badGf = D.MAPPING.filter(function (m) { return m.gf && gfIds.indexOf(m.gf) < 0; });
  ok(badGf.length === 0, '映射的功法都存在', badGf.length ? JSON.stringify(badGf) : '');
  ok(D.MAPPING.every(function (m) { return m.real && m.xian && m.why; }), '每条映射都有现实动作 / 修仙说法 / 理由');
  var linked = D.MAPPING.filter(function (m) { return m.attr && m.gf; });
  ok(linked.length >= 12, '至少 12 条映射同时挂到属性和功法', linked.length + ' 条');
  var types = {};
  D.GONGFU.forEach(function (g) { types[g.type] = 1; });
  var covered = Object.keys(types).filter(function (t) {
    return D.MAPPING.some(function (m) { var g = gf(m.gf); return g && g.type === t; });
  });
  ok(covered.length === Object.keys(types).length, '每类功法都有现实对应', covered.length + ' / ' + Object.keys(types).length + ' 类');
})();

/* ============================================================
 * 2. 角色属性成长
 * ============================================================ */
section('2. 角色属性成长');
(function () {
  var s = fresh();
  ok(E.attrCapPoints(s) === D.ATTR_CAP_BY_REALM.lianqi * D.ATTR_PER_LEVEL, '练气期属性上限', E.attrCapPoints(s) + ' 点/项');

  /* 上限约束 */
  var given = E.addAttrs(s, { po: 999 });
  ok(given.po === E.attrCapPoints(s) && s.attrs.po === E.attrCapPoints(s), '属性受境界上限约束', '给了 999，实得 ' + given.po);

  /* 境界提升后上限放开 */
  s.stage = D.REALM_START.zhuji;
  ok(E.attrCapPoints(s) > D.ATTR_CAP_BY_REALM.lianqi * D.ATTR_PER_LEVEL, '破境后属性上限放开', E.attrCapPoints(s) + ' 点/项');
  var g2 = E.addAttrs(s, { po: 10 });
  ok(g2.po === 10, '放开后可以继续涨', '实得 ' + g2.po);

  /* 属性加成闭环 */
  var s2 = fresh();
  var cap0 = E.capToday(s2);
  s2.attrs.hai = D.ATTR_PER_LEVEL * 3;                     /* 气海三重 */
  ok(E.capToday(s2) === cap0 + 6, '气海 → 每日气海上限 +2/重', cap0 + ' → ' + E.capToday(s2));
  s2.attrs.po = D.ATTR_PER_LEVEL * 4;                      /* 体魄四重 */
  ok(Math.abs(E.typeBonus(s2, 'strength') - 0.04) < 1e-9, '体魄 → 力量类灵气 +1%/重', '+' + Math.round(E.typeBonus(s2, 'strength') * 100) + '%');
  s2.attrs.jin = D.ATTR_PER_LEVEL * 2;
  ok(Math.abs(E.typeBonus(s2, 'stretch') - 0.02) < 1e-9, '筋骨 → 拉伸类灵气 +1%/重', '+' + Math.round(E.typeBonus(s2, 'stretch') * 100) + '%');
  s2.attrs.shen = D.ATTR_PER_LEVEL * 5;
  ok(Math.abs(E.attrFx(s2, 'shen').chance - 0.05) < 1e-9, '神识 → 奇遇概率 +1%/重', '+' + Math.round(E.attrFx(s2, 'shen').chance * 100) + '%');
  s2.attrs.fa = D.ATTR_PER_LEVEL * 6;
  ok(E.standBonus(s2) === D.SIT.standBonus + 3, '身法 → 起身疏经奖励 +0.5/重', D.SIT.standBonus + ' → ' + E.standBonus(s2));

  /* 加成有封顶，不会无限膨胀 */
  var s3 = fresh();
  s3.attrs.po = D.ATTR_PER_LEVEL * 12;
  ok(E.attrFx(s3, 'po').pct <= 0.6, '属性加成有封顶', '体魄满重 +' + Math.round(E.attrFx(s3, 'po').pct * 100) + '%');

  /* 五行均衡：早期豁免 */
  var s4 = fresh();
  s4.attrs.jin = 60; s4.attrs.po = 5;
  ok(E.attrBalance(s4).exempt && E.attrBalance(s4).ok, '总点 < 120 时不判失衡（早期不卡人）', '总点 ' + E.attrBalance(s4).tot);
  var s5 = fresh();
  s5.attrs.jin = 200; s5.attrs.po = 40; s5.attrs.hai = 40; s5.attrs.shen = 40; s5.attrs.fa = 40;
  ok(!E.attrBalance(s5).ok, '总点够了且严重偏科时判失衡', '最弱 ' + E.attrBalance(s5).min + ' / 最强 ' + E.attrBalance(s5).max);
})();

/* ============================================================
 * 3. 境界突破
 * ============================================================ */
section('3. 境界突破');
(function () {
  /* 同境之内：修为满自动晋升 */
  var s = fresh();
  s.qi = D.STAGES[0].cost;
  var moved = E.tryAutoAdvance(s);
  ok(moved.length === 1 && s.stage === 1, '同境之内修为满自动晋升', moved.join(','));
  ok(s.qi === 0, '晋升后修为清零结转', '剩 ' + s.qi);

  /* 跨大境界：必须渡劫 */
  var s2 = fresh();
  s2.stage = D.REALM_START.zhuji - 1;             /* 练气九层 */
  s2.qi = D.STAGES[s2.stage].cost;
  ok(E.isRealmEnd(s2), '练气九层是大境界尽头');
  var b = E.breakStatus(s2);
  ok(b.realmEnd && b.qiOk && !b.can, '修为满但属性不够，不能渡劫', '需总点 ' + D.ATTR_GATE.zhuji + '，现有 ' + E.attrTotal(s2));
  var before = s2.stage;
  E.tryAutoAdvance(s2);
  ok(s2.stage === before, '大境界尽头不会自动晋升', '仍在 ' + E.stage(s2).name);

  /* 补齐属性后渡劫 */
  var need = Math.ceil(D.ATTR_GATE.zhuji / 5) + 1;
  D.ATTRS.forEach(function (a) { s2.attrs[a.key] = Math.min(need, E.attrCapPoints(s2)); });
  ok(!E.breakStatus(s2).can, '属性够了但试炼未成，仍不能渡劫',
    E.breakStatus(s2).trial ? E.breakStatus(s2).trial.name + ' ' + E.breakStatus(s2).trial.cur + ' / ' + E.breakStatus(s2).trial.goal : '');
  /* 补齐筑基劫：累计 7 天每日起身疏经不少于 3 次 */
  for (var d = 1; d <= 7; d++) {
    s2.history['2025-12-' + (d < 10 ? '0' + d : d)] = { qi: 100, stand: 3, clog: 0, sitSec: 18000, maxSitSec: 3600, sessions: 2, sec: 1200, done: 3, full: false, feel: 'light', review: '' };
  }
  var b2 = E.breakStatus(s2);
  ok(b2.can, '属性与试炼都达标后可渡劫', '总点 ' + E.attrTotal(s2) + ' / ' + D.ATTR_GATE.zhuji + ' · 试炼 ' + b2.trial.cur + ' / ' + b2.trial.goal);
  var r = E.doBreak(s2);
  ok(r.ok && r.crossed && s2.stage === D.REALM_START.zhuji, '渡劫成功进入筑基期', r.oldName + ' → ' + r.newName);
  ok(r.stones > 0 && s2.stones >= r.stones, '渡劫给灵石', '+' + r.stones);
  ok(r.unlocks.length > 0, '渡劫后解锁新功法', r.unlocks.map(function (u) { return u.name; }).join('、'));

  /* 渡劫失败有冷却，不损修为 */
  var s3 = fresh();
  s3.stage = D.REALM_START.zhuji - 1;
  s3.qi = D.STAGES[s3.stage].cost;
  var qiBefore = s3.qi;
  ok(!E.breakStatus(s3).can, '条件不齐');
  var f = E.failBreak(s3);
  ok(f.cooldownDays === 3 && s3.qi === qiBefore, '渡劫失败不损修为，冷却 3 天', '修为仍 ' + s3.qi);
  ok(!E.breakStatus(s3).can, '冷却期内不能再次渡劫');

  /* 飞升 */
  var s4 = fresh();
  s4.stage = D.STAGES.length - 1;
  s4.qi = D.STAGES[s4.stage].cost;
  D.ATTRS.forEach(function (a) { s4.attrs[a.key] = E.attrCapPoints(s4); });
  s4.streak.best = 999; s4.stats.totalDays = 999;
  var rr = E.doBreak(s4);
  ok(rr.ok && rr.flown && s4.flown, '渡劫后期可飞升', rr.newName);
})();

/* ============================================================
 * 4. 任务奖励（每日 + 周常）
 * ============================================================ */
section('4. 任务奖励');
(function () {
  var s = fresh('kuxiu');
  var stones0 = s.stones;
  sess(s, gf('guixi'));                                   /* 晨间吐纳 */
  ok(s.daily.tasks.morning, '完成一次吐纳 → 晨间吐纳功课成');
  for (var i = 0; i < 3; i++) E.standUp(s, { fromRemind: true });
  var ev = E.checkTasks(s);
  ok(s.daily.tasks.stand, '起身 3 次 → 起身疏经功课成');
  ok(s.stones > stones0, '功课给灵石', '+' + (s.stones - stones0));
  ok(ev.some(function (e) { return e.type === 'practice'; }), '完成 2 门即算今日修行，道心 +1', '连击 ' + s.streak.count);

  /* 全部功课圆满 */
  var s2 = fresh('kuxiu');
  sess(s2, gf('guixi'));
  for (var k = 0; k < 3; k++) E.standUp(s2, { fromRemind: true });
  var st = s2.stones;
  sess(s2, gf('songgu') || D.GONGFU.filter(function (g) { return g.type === 'stretch'; })[0]);  /* 拉伸 */
  s2.daily.sec = Math.max(s2.daily.sec, D.TIER_MODE.kuxiu.min * 60);
  s2.daily.review = '今天动了';
  var ev2 = E.checkTasks(s2);
  ok(ev2.some(function (e) { return e.type === 'full'; }), '四门功课全成 → 功课圆满', '灵石 +' + (s2.stones - st));

  /* 周常 */
  var s3 = fresh('kuxiu');
  var st3 = s3.stones;
  s3.weekly.stand = 20;
  var wev = E.checkWeekly(s3);
  ok(wev.length === 1 && s3.stones === st3 + 30, '周常达成给灵石', wev.map(function (e) { return e.name + ' +' + e.stones; }).join('、'));
  ok(E.checkWeekly(s3).length === 0, '周常奖励不重复发');
  ok(E.weeklyProgress(s3).filter(function (q) { return q.done; }).length === 1, '周常进度显示为已完成');

  /* 周一重置 */
  var s4 = fresh();
  s4.weekly.stand = 20; s4.weekly.paid.w_stand = true;
  setDay(8);                                              /* 2026-01-08 是周四，跨到下一周 */
  s4.daily.date = '2026-01-01';
  E.rollDay(s4);
  ok(s4.weekly.stand === 0 && !s4.weekly.paid.w_stand, '跨周后周常重置');
  setDay(1);
})();

/* ============================================================
 * 5. 功法解锁
 * ============================================================ */
section('5. 功法解锁');
(function () {
  var s = fresh();
  var u0 = E.checkUnlocks(s);
  ok(u0.length === 0, '初始功法不报「新解锁」（避免第一次修炼刷屏）');
  ok(Object.keys(s.unlocked).length === E.unlockedGongfu(s).length && E.unlockedGongfu(s).length > 0,
    '解锁表与已解锁功法一致', E.unlockedGongfu(s).length + ' 门');
  ok(E.checkUnlocks(s).length === 0, '重复检测不会重复上报');

  /* 境界提升解锁更多 */
  s.stage = D.REALM_START.zhuji;
  var u1 = E.checkUnlocks(s);
  ok(u1.length > 0, '破境解锁新功法', u1.map(function (g) { return g.name; }).join('、'));
  ok(u1.every(function (g) { return g.minStage > 0 && g.minStage <= s.stage; }), '解锁的都是本阶新开放的功法');
  var tiers = {};
  D.GONGFU.forEach(function (g) { tiers[g.tier] = 1; });
  ok(Object.keys(tiers).length === 5, '功法分 5 阶', Object.keys(tiers).length + ' 阶');

  /* 每阶都有功法，且全部可达 */
  for (var t = 1; t <= 5; t++) {
    var arr = D.GONGFU.filter(function (g) { return g.tier === t; });
    var minSt = Math.min.apply(null, arr.map(function (g) { return g.minStage; }));
    ok(arr.length > 0 && minSt <= D.STAGES.length - 1, D.TIER_NAME[t] + '功法可解锁', arr.length + ' 门，最早 ' + D.STAGES[minSt].name);
  }

  /* 列表带熟练度 */
  var list = E.gongfuList(s);
  ok(list.every(function (x) { return x.gf && typeof x.bonusPct === 'number'; }), '功法列表带熟练度与加成');
})();

/* ============================================================
 * 6. 功法熟练度
 * ============================================================ */
section('6. 功法熟练度');
(function () {
  var s = fresh();
  var g = gf('guixi');
  ok(E.gfInfo(s, 'guixi').name === '入门', '初始熟练度：入门');
  var up1 = null, up2 = null, up3 = null;
  for (var i = 1; i <= 25; i++) {
    var u = E.gfAdd(s, 'guixi');
    if (i === 3) up1 = u; if (i === 10) up2 = u; if (i === 25) up3 = u;
  }
  ok(up1 && up1.name === '小成', '修 3 次 → 小成');
  ok(up2 && up2.name === '大成', '修 10 次 → 大成');
  ok(up3 && up3.name === '圆满', '修 25 次 → 圆满');
  ok(E.gfInfo(s, 'guixi').bonus === 0.3 && E.gfInfo(s, 'guixi').next === null, '圆满加成 +30%，无下一级');
  ok(D.GF_LEVELS.length === 4, '熟练度共 4 阶');

  /* 熟练度加成进结算 */
  var s2 = fresh();
  s2.gf.guixi = 25;
  var before = E.capToday(s2);
  var r = sess(s2, g);
  ok(r.gain.bonusPct >= 30, '结算计入熟练度加成', '+' + r.gain.bonusPct + '%');
})();

/* ============================================================
 * 7. 修炼地图
 * ============================================================ */
section('7. 修炼地图');
(function () {
  var s = fresh();
  var nodes = E.mapNodes(s);
  ok(nodes.length === E.REALM_ORDER.length, '地图节点数 = 境界数', nodes.length + ' 个');
  ok(nodes[0].reached && nodes[0].cur && !nodes[0].locked, '起点境界已到达且为当前');
  ok(nodes.slice(1).every(function (n) { return n.locked && !n.reached; }), '后续境界初始未解锁');
  ok(nodes.every(function (n) { return n.steps === D.REALMS[n.key].stageNames.length; }), '每境阶数正确',
    nodes.map(function (n) { return n.realm.name + n.steps; }).join(' '));

  s.stage = D.REALM_START.jindan + 1;
  var n2 = E.mapNodes(s);
  ok(n2[0].doneSteps === 9 && n2[1].doneSteps === 3, '已修完的境界显示满阶', '练气 9/9 · 筑基 3/3');
  ok(n2[2].cur && n2[2].doneSteps === 2, '当前境界显示已修阶数', '金丹 2/3');

  var cv = E.curve(s);
  ok(cv.total === D.STAGES.reduce(function (a, b) { return a + b.cost; }, 0), '成长曲线总灵气正确', cv.total + ' 点');
  ok(cv.pct > 0 && cv.daysLeft > 0, '成长曲线给出进度与剩余天数', cv.pct + '% · 约 ' + cv.daysLeft + ' 天');
})();

/* ============================================================
 * 8. 阶段成就
 * ============================================================ */
section('8. 阶段成就');
(function () {
  ok(D.STAGE_ACHIEVES.length === 26, '阶段成就 26 个', D.STAGE_ACHIEVES.length + ' 个');
  var realms = {};
  D.STAGE_ACHIEVES.forEach(function (a) { realms[a.realm] = 1; });
  ok(Object.keys(realms).length === E.REALM_ORDER.length, '每个境界都有阶段成就');
  ok(D.STAGE_ACHIEVES.every(function (a) { return typeof a.prog === 'function' && a.stones > 0; }), '每个成就都有进度函数和灵石奖励');

  var s = fresh();
  var al = E.achieveList(s);
  ok(al.stage.length === 26 && al.behavior.length === D.ACHIEVES.length, '成就列表分阶段 / 行为两组',
    al.stage.length + ' + ' + al.behavior.length);
  ok(al.stage.concat(al.behavior).every(function (x) { return typeof x.cur === 'number' && x.goal > 0; }), '每个成就都能算出进度');

  /* 第一次修炼触发「初醒」 */
  var ev = [];
  var r1 = sess(s, gf('guixi'));
  ev = r1.events;
  ok(!!s.achieves.sa_1 && s.stones >= 5, '完成第一次修炼 → 「初醒」成就', '灵石 ' + s.stones);
  ok(ev.some(function (e) { return e.type === 'achieve' && e.stage; }), '成就事件带「阶段」标记');
})();

/* ============================================================
 * 9. 每日经验上限（三层）
 * ============================================================ */
section('9. 每日经验上限');
(function () {
  /* 一、每日灵气上限 */
  var s = fresh('sanxiu');
  var cap = E.capToday(s);
  ok(cap === D.STAGES[0].cap, '练气一层气海上限', cap + ' 点');
  var guard = 0;
  while (s.daily.qi < cap && guard++ < 60) sess(s, gf('guixi'));
  ok(s.daily.qi === cap, '灵气打到上限就停', s.daily.qi + ' / ' + cap);
  var r = sess(s, gf('guixi'));
  ok(r.gain.gained === 0 && r.gain.capped, '超上限后修炼不再给灵气', '实得 ' + r.gain.gained);

  /* 二、每日运动时长上限 */
  var s2 = fresh('sanxiu');
  ok(E.secCapToday(s2) === D.LIMIT.dailySec, '每日时长上限', Math.floor(D.LIMIT.dailySec / 60) + ' 分钟');
  s2.daily.secCounted = D.LIMIT.dailySec;
  var r2 = sess(s2, gf('guixi'));
  ok(r2.countedSec === 0 && r2.overLimit, '今日时长用尽后不计入灵气', '计入 ' + r2.countedSec + ' 秒');
  ok(r2.gain.gained === 0, '超时长部分灵气为 0');

  /* 三、每周运动时长上限 */
  var s3 = fresh('sanxiu');
  ok(E.secCapWeek(s3) === D.LIMIT.weeklySec, '每周时长上限', Math.floor(D.LIMIT.weeklySec / 60) + ' 分钟');
  s3.weekly.sec = D.LIMIT.weeklySec;
  var r3 = sess(s3, gf('guixi'));
  ok(r3.countedSec === 0 && r3.overLimit, '本周时长用尽后不计入灵气');

  /* 单次封顶 */
  var s4 = fresh('sanxiu');
  var r4 = sess(s4, gf('guixi'), 99999);
  ok(r4.totalSec === D.LIMIT.singleSec, '单次时长封顶', Math.floor(D.LIMIT.singleSec / 60) + ' 分钟');

  /* 上限随境界提升 */
  var s5 = fresh('sanxiu');
  s5.stage = D.REALM_START.zhuji;
  ok(E.capToday(s5) > cap, '境界越高气海上限越高', cap + ' → ' + E.capToday(s5));

  /* 修为封顶但仍有正反馈 */
  var s6 = fresh('sanxiu');
  s6.stage = D.REALM_START.zhuji - 1;
  s6.qi = D.STAGES[s6.stage].cost;
  var r6 = sess(s6, gf('guixi'));
  ok(r6.gain.gained > 0 && r6.gain.stageFull && r6.gain.intoStage === 0,
    '修为已满时灵气仍计入今日气海（等渡劫也有反馈）', '今日 +' + r6.gain.gained + '，进修为条 ' + r6.gain.intoStage);
})();

/* ============================================================
 * 10. 休息日（调息日）机制
 * ============================================================ */
section('10. 休息日机制');
(function () {
  var s = fresh('kuxiu');
  setDay(1); E.rollDay(s);
  sess(s, gf('guixi'));
  for (var i = 0; i < 3; i++) E.standUp(s, { fromRemind: true });
  E.checkTasks(s);
  ok(s.streak.count === 1, '第 1 天修行，连击 1');

  /* 第 2 天调息 */
  setDay(2); E.rollDay(s);
  ok(E.canRest(s), '新的一天可以调息');
  var capNormal = E.capToday(s);
  var sr = E.setRest(s);
  ok(sr.ok && s.daily.rest, '设为调息日成功');
  ok(E.capToday(s) === Math.round(capNormal * D.LIMIT.restCapRatio), '调息日气海上限减半', capNormal + ' → ' + E.capToday(s));
  ok(E.secCapToday(s) === D.LIMIT.restSec, '调息日时长上限 20 分钟');
  ok(!E.canRest(s), '已是调息日不能再设');

  var st = s.stones;
  var r = sess(s, gf('guixi'));
  var restEv = r.events.filter(function (e) { return e.type === 'restDone'; })[0];
  ok(!!restEv, '调息日动一动即完成调息');
  ok(restEv && restEv.stones === D.LIMIT.restStones && s.stones - st >= D.LIMIT.restStones,
    '完成调息给灵石', '调息 +' + D.LIMIT.restStones + '，本次共 +' + (s.stones - st));
  ok(!s.daily.tasks.morning && !s.daily.taskPaid.morning && s.daily.doneCount === 0, '调息日不考核功课（不标记完成、不发奖励）');
  ok(s.streak.count === 1, '调息不加连击', '连击仍 ' + s.streak.count);

  /* 第 3 天照常修行，连击不断 */
  setDay(3); E.rollDay(s);
  ok(!s.daily.rest, '跨天后调息状态清空');
  sess(s, gf('guixi'));
  for (var k = 0; k < 3; k++) E.standUp(s, { fromRemind: true });
  E.checkTasks(s);
  ok(s.streak.count === 2, '调息日保连击：第 3 天连击 2', '连击 ' + s.streak.count);

  /* 调息日完全不练也不断连击 */
  var s2 = fresh('kuxiu');
  setDay(1); E.rollDay(s2);
  sess(s2, gf('guixi'));
  for (var a = 0; a < 3; a++) E.standUp(s2, { fromRemind: true });
  E.checkTasks(s2);
  setDay(2); E.rollDay(s2);
  E.setRest(s2);                                          /* 调息但什么都不做 */
  setDay(3); E.rollDay(s2);
  sess(s2, gf('guixi'));
  for (var b = 0; b < 3; b++) E.standUp(s2, { fromRemind: true });
  E.checkTasks(s2);
  ok(s2.streak.count === 2, '调息日完全不动也不断连击', '连击 ' + s2.streak.count);

  /* 每周最多 2 天 */
  var s3 = fresh();
  ok(E.restLeft(s3) === D.LIMIT.restPerWeek, '每周可调息 2 天');
  s3.daily.sessions = 1;
  ok(!E.canRest(s3), '当天已修炼过不能调息');
  var s4 = fresh();
  E.setRest(s4);
  E.cancelRest(s4);
  ok(!s4.daily.rest && E.restLeft(s4) === D.LIMIT.restPerWeek, '取消调息后额度退回');
  var s5 = fresh();
  s5.rest.used = D.LIMIT.restPerWeek;
  ok(!E.canRest(s5), '额度用尽后不能再调息');

  /* 连续修行 6 天后建议调息 */
  var s6 = fresh();
  s6.streak.count = 6;
  ok(E.suggestRest(s6), '连续 6 天后建议调息');
  s6.streak.count = 5;
  ok(!E.suggestRest(s6), '不足 6 天不建议');
  setDay(1);
})();

/* ============================================================
 * 11. 成长曲线（每天适量运动就能走完）
 * ============================================================ */
section('11. 成长曲线');
/* 模拟一个「会看渡劫页并照做」的用户：
 *  - 每天只做满主修时长，不加练
 *  - 功法按类型轮换，单门不超过当日剩余时长
 *  - 渡劫页提示五行失衡时，会补最弱那一项
 *  - 渡劫页提示「单日累计 X 分钟」未达成时，那天会多练到 X */
var ATTR_TYPES = { po: ['strength'], hai: ['cardio'], jin: ['stretch'], shen: ['breath'], fa: ['balance', 'walk'] };
function weakestType(s) {
  var adv = E.balanceAdvice(s);
  return adv ? ATTR_TYPES[adv.key][0] : null;
}
function sim(mode, opts) {
  opts = opts || {};
  var s = fresh(mode);
  var min = D.TIER_MODE[mode].min;
  var day = 0, ms = {}, rot = 0;
  while (!s.flown && day < 4000) {
    day++; setDay(day); E.rollDay(s);
    var isRest = opts.restEvery && day % opts.restEvery === 0;
    if (isRest && E.canRest(s)) E.setRest(s);

    var budget = isRest ? 180 : (opts.overTrain ? 3600 : min * 60);
    if (!isRest) {
      var tp = E.trialProgress(s);
      if (tp && !tp.extraOk && tp.extraNeed) budget = Math.max(budget, tp.extraNeed);
    }
    var pool = D.GONGFU.filter(function (g) { return g.minStage <= s.stage; });
    var types = [];
    pool.forEach(function (g) { if (types.indexOf(g.type) < 0) types.push(g.type); });
    var weak = weakestType(s);

    var spent = 0, ti = 0, guard = 0;
    sess(s, gf('guixi')); spent += gf('guixi').dur;
    while (spent < budget && guard++ < 40) {
      var want = (weak && ti % 2 === 0) ? weak : types[ti % types.length];
      var arr = pool.filter(function (g) { return g.type === want && g.dur <= budget - spent; });
      if (!arr.length) arr = pool.filter(function (g) { return g.dur <= budget - spent; });
      if (!arr.length) break;
      var g = arr[rot % arr.length]; rot++;
      sess(s, g); spent += g.dur; ti++;
    }
    var stands = isRest ? 1 : 3;
    for (var k = 0; k < stands; k++) E.standUp(s, { fromRemind: true });
    E.checkTasks(s);
    if (!isRest) { s.daily.review = 'ok'; E.checkTasks(s); }
    E.tryAutoAdvance(s);
    var bd = 0;
    while (E.breakStatus(s).can && bd++ < 5) {
      var r = E.doBreak(s);
      if (r.crossed) ms[r.newName] = day;
    }
  }
  return { day: day, s: s, ms: ms };
}
(function () {
  var base = null;
  ['sanxiu', 'kuxiu', 'biguan'].forEach(function (m) {
    var r = sim(m);
    var nm = D.TIER_MODE[m].name;
    ok(r.s.flown, nm + '（' + D.TIER_MODE[m].min + ' 分/天）能走完道途', r.day + ' 天 ≈ ' + (r.day / 365).toFixed(1) + ' 年');
    ok(r.day >= 300 && r.day <= 1500, nm + ' 总时长在 1 到 4 年之间', r.day + ' 天');
    if (m === 'kuxiu') base = r.day;
    console.log('      破境节奏：' + Object.keys(r.ms).map(function (k) { return k + ' ' + r.ms[k] + '天'; }).join(' → '));
  });

  /* 强度越高越快，但收益被上限压平，不会快过时间投入比例 */
  var a = sim('sanxiu').day, b = sim('biguan').day;
  ok(b < a, '高强度比低强度快', '闭关 ' + b + ' 天 < 散修 ' + a + ' 天');
  ok(b > a * 0.4, '但快不过时间投入比例（45 分 vs 20 分 = 2.25 倍）', '实际只快 ' + (a / b).toFixed(2) + ' 倍');

  /* 调息不惩罚 */
  var rr = sim('kuxiu', { restEvery: 4 });
  ok(rr.s.flown, '每周调息也能走完道途', rr.day + ' 天');
  ok(rr.day < base * 1.4, '调息只慢不到 40%（休息不惩罚）', base + ' → ' + rr.day + ' 天，慢 ' + Math.round((rr.day / base - 1) * 100) + '%');
  ok(rr.s.stats.restDays > 100, '调息天数被记录', rr.s.stats.restDays + ' 天');

  /* 过度训练：每天硬练到 60 分钟上限，不会更快。
   * 上限把收益压平，剩下的时间只换来属性与熟练度的提前饱和。 */
  var ot = sim('kuxiu', { overTrain: true });
  ok(ot.day >= base * 0.75, '每天硬练 60 分钟不会明显更快',
    '正常 ' + base + ' 天 vs 硬练 ' + ot.day + ' 天（' + (ot.day >= base ? '反而慢 ' + Math.round((ot.day / base - 1) * 100) + '%' : '只快 ' + Math.round((1 - ot.day / base) * 100) + '%') + '）');

  /* 破境节奏平滑递增，无断层 */
  var r2 = sim('kuxiu');
  var ks = Object.keys(r2.ms);
  var days = ks.map(function (k) { return r2.ms[k]; });
  var gaps = [];
  for (var i = 1; i < days.length; i++) gaps.push(days[i] - days[i - 1]);
  var mono = gaps.every(function (g, i) { return i === 0 || g >= gaps[i - 1] * 0.8; });
  ok(mono, '破境间隔递增无断层', gaps.join(' / ') + ' 天');
  ok(gaps[0] <= 20, '第一个大境界 20 天内可达（早期反馈快）', gaps[0] + ' 天');
  ok(Math.max.apply(null, gaps) <= 180, '最长一次破境间隔不超过半年', Math.max.apply(null, gaps) + ' 天');

  /* 境界倍率让「做满主修时长」在每个境界都占上限五到九成。
   * 功法每分钟产出不同，所以换 5 种轮换起点取平均，避免单次抽样误导。 */
  var ratioOk = true, detail = [];
  [0, 9, 12, 15, 18, 21, 24, 27].forEach(function (st) {
    var sum = 0, n = 0;
    for (var rot0 = 0; rot0 < 5; rot0++) {
      var t = fresh('sanxiu'); t.stage = st;
      var pool = D.GONGFU.filter(function (g) { return g.minStage <= st; });
      var types = []; pool.forEach(function (g) { if (types.indexOf(g.type) < 0) types.push(g.type); });
      var spent = 0, ti = 0, rot = rot0, guard = 0, total = 0;
      while (spent < 1200 && guard++ < 60) {
        var want = types[ti % types.length]; ti++;
        var arr = pool.filter(function (g) { return g.type === want && g.dur <= 1200 - spent; });
        if (!arr.length) arr = pool.filter(function (g) { return g.dur <= 1200 - spent; });
        if (!arr.length) break;
        var g = arr[rot % arr.length]; rot++;
        total += sess(t, g).gain.gained; spent += g.dur;
      }
      sum += total / E.capToday(t); n++;
    }
    var avg = sum / n;
    detail.push(D.STAGES[st].realmName.replace('期', '') + ' ' + Math.round(avg * 100) + '%');
    if (avg < 0.5 || avg > 0.9) ratioOk = false;
  });
  ok(ratioOk, '散修 20 分钟产出在每个境界平均占上限 50% 到 90%', detail.join(' · '));

  /* 属性门槛全部可达 */
  var gateOk = true;
  E.REALM_ORDER.forEach(function (k, i) {
    if (i === 0) return;
    var gate = D.ATTR_GATE[k];
    var capTotal = D.ATTR_CAP_BY_REALM[E.REALM_ORDER[i - 1]] * D.ATTR_PER_LEVEL * 5;
    if (gate > capTotal * 0.85) gateOk = false;
  });
  ok(gateOk, '每个渡劫的属性门槛都可达（≤ 上一境上限 85%）');
  setDay(1);
})();

/* ============================================================
 * 12. 存档往返（刷新保留进度）
 * ============================================================ */
section('12. 存档往返');
(function () {
  var s = fresh('kuxiu');
  sess(s, gf('guixi'));
  s.gf.guixi = 7;
  S.save(s);
  var s2 = S.load();
  ok(s2 && s2.v === S.VER, '存档能读回，版本一致', 'v' + s2.v);
  ok(s2.stage === s.stage && s2.qi === s.qi && s2.stones === s.stones, '境界 / 修为 / 灵石保留');
  ok(s2.gf.guixi === 7, '功法熟练度保留');
  ok(JSON.stringify(s2.attrs) === JSON.stringify(s.attrs), '属性保留');
  ok(s2.weekly && typeof s2.weekly.sec === 'number', '周常进度保留');
  var sRest = fresh('kuxiu');
  E.setRest(sRest);
  S.save(sRest);
  ok(S.load().daily.rest === true, '调息状态保留');

  /* v1 旧存档迁移 */
  var old = { v: 1, stage: 13, qi: 100, attrs: { po: 999, hai: 10, jin: 10, shen: 10, fa: 10 }, stones: 5,
    streak: { count: 3, last: null, best: 3 }, daily: { date: '2026-01-01', qi: 0, stand: 0, clog: 0, sitSec: 0, maxSitSec: 0,
      sessions: 0, sec: 0, tasks: {}, taskPaid: {}, quick: {}, logs: [], review: '', feel: null, used: {}, dndCount: 0, mad: false },
    history: {}, stats: { sessions: 1, stands: 0, fullDays: 0, long45: 0, long30: 0, totalSec: 0, minSitDay: null, totalDays: 1 },
    achieves: {}, items: {}, wish: [], story: { log: [] }, settings: { warn: 40, clog: 45, remind: true, sound: true },
    sit: { startTs: Date.now() }, trial: {}, profile: { name: '老玩家', sit: '6to9', injury: 'none', mode: 'sanxiu' } };
  var m = S.importJSON(JSON.stringify(old));
  ok(m.v === S.VER, 'v1 存档能迁移到 v2');
  ok(m.stage === 15, '旧 13 阶（元婴）映射到新 15 阶（元婴初期）', 'stage ' + m.stage + ' = ' + D.STAGES[m.stage].name);
  ok(m.attrs.po === D.ATTR_CAP_BY_REALM.yuanying * D.ATTR_PER_LEVEL, '迁移时属性按新上限截断', '体魄 ' + m.attrs.po);
  ok(m.gf && m.weekly && m.rest, '迁移后补齐新字段');
})();

/* ============================================================
 * 13. 界面层渲染（纯函数，不依赖 DOM 事件）
 * ============================================================ */
section('13. 界面层渲染');
(function () {
  global.document = { fullscreenElement: null };
  require('../zuowang/js/ui.js');
  var s = fresh('kuxiu');
  sess(s, gf('guixi'));
  ['cave', 'practice', 'gongfu', 'map', 'guard', 'dujie', 'path', 'treasure'].forEach(function (v) {
    var html = '';
    try { html = U[v](s); } catch (e) { html = 'ERR:' + e.message; }
    ok(typeof html === 'string' && html.length > 200 && html.indexOf('ERR:') !== 0, v + ' 页能渲染', html.length + ' 字符');
  });
  ok(U.map(s).indexOf('修行对照') > 0, '地图页含现实 ↔ 修仙映射表');
  ok(U.gongfu(s).indexOf('熟练度') > 0, '功法页含熟练度说明');
  ok(U.path(s).indexOf('阶段成就') > 0 && U.path(s).indexOf('行为成就') > 0, '道途页成就分两组');
  ok(U.cave(s).indexOf('今日目标') > 0 && U.cave(s).indexOf('前路') > 0, '洞府页含今日目标与解锁预告');
  ok(U.nav(s, 'cave').indexOf('修炼地图') > 0, '导航含修炼地图');
  ok(U.top(s).indexOf('运动') > 0, '顶栏显示运动时长');
  var body = U.settle({ title: '测试', qi: 20, tags: ['<span class="tag good">体魄 +1</span>'],
    rewards: [{ icon: '课', name: '功课成', value: '灵石 +5' }], unlocks: [{ name: '轻身术', seal: '轻', tier: 1, desc: 'x' }], promote: '练气二层', promoteCap: 200 });
  ok(body.indexOf('这一趟的收获') > 0 && body.indexOf('新功法解锁') > 0 && body.indexOf('境界晋升') > 0, '结算弹窗含奖励 / 解锁 / 晋升三分区');
  /* 调息日渲染 */
  var s2 = fresh('kuxiu');
  E.setRest(s2);
  ok(U.cave(s2).indexOf('今日调息') > 0 && U.practice(s2).indexOf('取消调息') > 0, '调息日有专属界面');
})();

/* ============================================================
 * 12. 天机阁（测试台）
 * ============================================================ */
section('12. 天机阁测试台');
(function () {
  setDay(1);
  var s = fresh('kuxiu');

  /* 时间偏移。store 的注入时钟优先级高于偏移，测偏移必须先关掉注入 */
  S.setClock(null);
  S.setOffset(0);
  var d0 = S.todayStr();
  S.setOffset(S.getOffset() + 86400000);
  ok(S.todayStr() !== d0, '推进日期后 todayStr 变化', d0 + ' → ' + S.todayStr());
  ok(S.offsetDays() === 1, 'offsetDays 正确', S.offsetDays() + ' 天');
  E.rollDay(s);
  ok(s.daily.date === S.todayStr(), 'rollDay 跟随偏移后的日期');
  S.setOffset(0);
  ok(S.offsetDays() === 0, '偏移归零');
  ok(S.todayStr() === S.todayStr(new Date()), '偏移归零后回到真实日期', S.todayStr());
  /* 注入时钟时偏移不生效，devAdvanceDays 要报错而不是静默卡住 */
  S.setClock(NOW);
  var blocked = E.devAdvanceDays(fresh('kuxiu'), 3);
  ok(blocked.error && blocked.days === 0, '注入时钟时推进日期会明确报错', blocked.error || '未报错');
  S.setClock(null);
  S.setOffset(0);

  /* 跳境界：属性受新上限约束 */
  var s2 = fresh('kuxiu');
  s2.attrs.po = 999;
  var nm = E.devJumpStage(s2, D.REALM_START.zhuji);
  ok(nm === D.STAGES[D.REALM_START.zhuji].name, '能跳到指定阶位', nm);
  ok(s2.attrs.po <= E.attrCapPoints(s2), '跳境界后属性被新上限截断', s2.attrs.po + ' ≤ ' + E.attrCapPoints(s2));
  ok(s2.qi === 0, '跳境界后修为清零');

  /* 跳到不存在的阶位要夹住 */
  E.devJumpStage(s2, 9999);
  ok(s2.stage === D.STAGES.length - 1, '越界跳转被夹到最后一阶');
  E.devJumpStage(s2, -5);
  ok(s2.stage === 0, '负数跳转被夹到第一阶');

  /* 修为填满 */
  var s3 = fresh('kuxiu');
  var add = E.devFillQi(s3);
  ok(s3.qi === D.STAGES[0].cost && add === D.STAGES[0].cost, '修为填满本阶', s3.qi + ' / ' + D.STAGES[0].cost);

  /* 五行上限 */
  var s4 = fresh('kuxiu');
  ok(E.devMaxAttrs(s4) === E.attrCapPoints(s4), '五行拉满到当前上限');
  ok(E.attrTotal(s4) === E.attrCapPoints(s4) * 5, '拉满后总点等于上限 × 5');
  E.devMaxAttrsAll(s4);
  ok(E.attrTotal(s4) === D.ATTR_MAX_LEVEL * D.ATTR_PER_LEVEL * 5, '突破上限拉满到 1200', E.attrTotal(s4));

  /* 功法 */
  var s5 = fresh('kuxiu');
  ok(E.devUnlockAll(s5) === D.GONGFU.length, '解锁全部功法');
  ok(Object.keys(s5.unlocked).length === D.GONGFU.length, '解锁表写满');
  var ups = E.devGfAdd(s5, 3);
  ok(ups.length > 0, '批量加熟练度会触发升级', ups.length + ' 次');
  E.devGfMax(s5);
  ok(D.GONGFU.every(function (g) { return E.gfLevel(s5, g.id) === D.GF_LEVELS.length - 1; }), '全部功法圆满');

  /* 补齐渡劫条件：跳到境界末阶后应该可渡 */
  var s6 = fresh('kuxiu');
  E.devJumpStage(s6, D.REALM_START.zhuji + 2);   /* 筑基后期 */
  var b6 = E.devReadyBreak(s6);
  ok(b6.can, '补齐后渡劫条件齐备', b6.can ? '可渡' : b6.reasons.join('；'));
  var r6 = E.doBreak(s6);
  ok(r6.ok && r6.crossed, '补齐后能真的渡劫成功', r6.oldName + ' → ' + r6.newName);

  /* 走火入魔 */
  var s7 = fresh('kuxiu');
  E.devMad(s7);
  var g7 = E.finishSession(s7, { id: 'guixi', gfId: 'guixi', name: '龟息功', qi: 10, attrs: {}, sec: 180, type: 'breath', formal: false });
  ok(g7.gain.gained === 0 && g7.gain.mad, '走火入魔后灵气归零');

  /* 重置今日 */
  var s8 = fresh('kuxiu');
  sess(s8, gf('guixi'));
  var st8 = s8.stage, stones8 = s8.stones;
  E.devResetToday(s8);
  ok(s8.daily.qi === 0 && s8.daily.sessions === 0, '重置今日清空当日数据');
  ok(s8.stage === st8 && s8.stones === stones8, '重置今日保留境界与灵石');

  /* 调息额度重置 */
  var s9 = fresh('kuxiu');
  E.setRest(s9);
  ok(E.restLeft(s9) === D.LIMIT.restPerWeek - 1, '设调息后额度减一');
  E.devResetRest(s9);
  ok(E.restLeft(s9) === D.LIMIT.restPerWeek && !s9.daily.rest, '重置调息额度');

  /* 自动修行一天 */
  var s10 = fresh('kuxiu');
  var r10 = E.devAutoDay(s10);
  ok(r10.gained > 0 && r10.sec >= D.TIER_MODE.kuxiu.min * 60, '自动修行一天做满主修时长', Math.floor(r10.sec / 60) + ' 分，灵气 +' + r10.gained);
  ok(s10.daily.tasks.morning && s10.daily.tasks.stand && s10.daily.tasks.main, '自动修行做完功课');

  /* 自动修行多天会破境 */
  S.setClock(null); S.setOffset(0);
  var s11 = fresh('kuxiu');
  var r11 = E.devAdvanceDays(s11, 60);
  ok(!r11.error, '推进日期正常生效', r11.error || 'ok');
  ok(r11.days === 60, '推进 60 天', r11.days + ' 天');
  ok(r11.breaks.length > 0, '60 天内自动破境', r11.breaks.join('、') || '无');
  ok(s11.stage > 0, '境界有提升', E.stage(s11).name);

  /* 推进到飞升不会崩。三种强度都要能走完，否则测试台快进没意义 */
  ['sanxiu', 'kuxiu', 'biguan'].forEach(function (m) {
    var t = fresh(m);
    var rt = E.devAdvanceDays(t, 1500);
    ok(t.flown, D.TIER_MODE[m].name + '自动修行能跑到飞升', t.flown ? '第 ' + rt.days + ' 天' : '卡在 ' + E.stage(t).name);
  });

  /* 成就 */
  var s13 = fresh('kuxiu');
  ok(E.devAchieveAll(s13) === D.STAGE_ACHIEVES.length + D.ACHIEVES.length, '点亮全部成就');
  E.devAchieveClear(s13);
  ok(Object.keys(s13.achieves).length === 0, '清空成就');

  /* 快照往返 */
  var s14 = fresh('kuxiu');
  sess(s14, gf('guixi'));
  var stage14 = s14.stage, stones14 = s14.stones;
  ok(S.snap(s14), '存快照');
  var info = S.snapInfo();
  ok(info && info.name === D.STAGES[stage14].name, '快照信息可读', info ? info.name : 'null');
  var back = S.snapLoad();
  ok(back && back.stage === stage14 && back.stones === stones14, '快照能读回');
  S.snapClear();
  ok(S.snapInfo() === null, '快照能删');
  setDay(1);
})();

/* ============================================================
 * 13. 天机阁页面渲染
 * ============================================================ */
section('13. 天机阁页面');
(function () {
  S.setClock(null); S.setOffset(0);
  var s = fresh('kuxiu');
  var h = U.dev(s);
  ok(h.length > 3000, '天机阁页能渲染', h.length + ' 字符');
  ['时间', '境界', '角色成长', '上限与休息日', '久坐与惩罚', '体验回放', '快照', '危险区'].forEach(function (t) {
    ok(h.indexOf(t) > -1, '天机阁含「' + t + '」分区');
  });
  ok(h.indexOf('data-act="dev"') > -1, '按钮走 dev 动作');
  ok(h.indexOf('devStage') > -1, '有境界下拉框');
  ok(h.indexOf('30 阶') > -1 || h.indexOf(D.STAGES.length + '. ') > -1, '下拉框列出全部阶位');
  /* 不带 debug 时导航不该出现天机阁 */
  ok(U.nav(s, 'cave', false).indexOf('天机阁') < 0, '非调试模式导航不显示天机阁');
  ok(U.nav(s, 'cave', true).indexOf('天机阁') > -1, '调试模式导航显示天机阁');
})();

/* ============================================================ */
console.log('\n==========================================');
console.log('通过 ' + pass + ' 项 · 失败 ' + fail + ' 项');
console.log('==========================================');
process.exit(fail ? 1 : 0);
