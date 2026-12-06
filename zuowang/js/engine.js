/* 坐忘诀 · 核心引擎
 * 数字全部由代码计算：灵气换算、气海上限、连击倍数、属性成长、久坐淤塞、渡劫判定 */
(function (global) {
  'use strict';

  var D = global.ZWData;
  var S = global.ZWStore;

  var REALM_START = {};
  D.STAGES.forEach(function (st) {
    if (!(st.realmKey in REALM_START)) REALM_START[st.realmKey] = st.idx;
  });
  var REALM_ORDER = ['lianqi', 'zhuji', 'jindan', 'yuanying', 'huashen', 'fanxu', 'dacheng', 'dujie'];

  function stage(s) { return D.STAGES[s.stage] || D.STAGES[0]; }
  function realmKey(s) { return stage(s).realmKey; }
  function realm(s) { return D.REALMS[realmKey(s)]; }
  function isRealmEnd(s) {
    var st = stage(s);
    var next = D.STAGES[s.stage + 1];
    return !next || next.realmKey !== st.realmKey;
  }
  function nextRealmKey(s) {
    var i = REALM_ORDER.indexOf(realmKey(s));
    return REALM_ORDER[i + 1] || null;
  }

  /* ---------- 每日上限与倍数 ---------- */
  function capToday(s) {
    var c = stage(s).cap;
    if (s.daily.used.array) c = Math.round(c * 1.2);
    return c;
  }

  function streakMult(s) {
    for (var i = 0; i < D.STREAK_MULT.length; i++) {
      if (s.streak.count >= D.STREAK_MULT[i].d) return D.STREAK_MULT[i].m;
    }
    return 1;
  }

  function nextMult(s) {
    var cur = streakMult(s);
    for (var i = D.STREAK_MULT.length - 1; i >= 0; i--) {
      if (D.STREAK_MULT[i].m > cur) return { d: D.STREAK_MULT[i].d, m: D.STREAK_MULT[i].m };
    }
    return null;
  }

  /* ---------- 属性 ---------- */
  function attrLevel(v) { return Math.min(D.ATTR_MAX_LEVEL, Math.floor(v / D.ATTR_PER_LEVEL)); }
  function attrInto(v) { return v % D.ATTR_PER_LEVEL; }
  function attrTotal(s) {
    var t = 0;
    D.ATTRS.forEach(function (a) { t += s.attrs[a.key] || 0; });
    return t;
  }
  function attrBalance(s) {
    var vals = D.ATTRS.map(function (a) { return s.attrs[a.key] || 0; });
    var max = Math.max.apply(null, vals), min = Math.min.apply(null, vals);
    var ok = max < 10 ? true : min >= max * 0.4;
    return { max: max, min: min, ratio: max === 0 ? 1 : min / max, ok: ok };
  }

  /* ---------- 久坐状态 ---------- */
  function sitSec(s) { return Math.max(0, Math.floor((Date.now() - s.sit.startTs) / 1000)); }
  function clogSec(s) { return s.settings.clog * 60; }
  function sitState(s) {
    var sec = sitSec(s);
    if (sec >= clogSec(s)) return 'clog';
    if (sec >= s.settings.warn * 60) return 'warn';
    return 'clear';
  }
  function clogVal(s) { return Math.min(100, Math.round(sitSec(s) / clogSec(s) * 100)); }
  function isShield(s) { return !!s.daily.used.shield; }

  function inRange(hhmm, now) {
    var p = hhmm.split(':'), h = +p[0], m = +p[1];
    return now.getHours() * 60 + now.getMinutes() >= h * 60 + m;
  }
  function dndState(s) {
    var now = new Date();
    if (s.daily.dndUntil && Date.now() < s.daily.dndUntil) {
      return { on: true, why: '清心茶生效中' };
    }
    if (document.fullscreenElement) return { on: true, why: '全屏中' };
    var st = s.settings.dndStart, ed = s.settings.dndEnd;
    var cur = now.getHours() * 60 + now.getMinutes();
    var a = +st.split(':')[0] * 60 + +st.split(':')[1];
    var b = +ed.split(':')[0] * 60 + +ed.split(':')[1];
    if (a <= b) { if (cur >= a && cur < b) return { on: true, why: '免打扰时段' }; }
    else { if (cur >= a || cur < b) return { on: true, why: '免打扰时段' }; }
    var ns = +s.settings.nightStart.split(':')[0] * 60 + +s.settings.nightStart.split(':')[1];
    if (s.settings.night !== false && (cur >= ns || cur < 7 * 60)) return { on: true, why: '夜间静默' };
    return { on: false, why: '' };
  }

  /* 久坐 tick：累计时长、判定淤塞与走火入魔。返回事件列表供 UI 播放 */
  function sitTick(s) {
    var ev = [];
    var now = Date.now();
    var elapsed = Math.floor((now - (s.sit.lastTick || now)) / 1000);
    if (elapsed <= 0) return ev;
    s.sit.lastTick = now;
    if (elapsed > 600) elapsed = 600; /* 页面休眠后不追债 */

    var cur = sitSec(s);
    s.daily.sitSec += elapsed;
    if (cur > s.daily.maxSitSec) s.daily.maxSitSec = cur;

    if (!s.sit.clogged && cur >= clogSec(s)) {
      s.sit.clogged = true;
      s.daily.clog++;
      ev.push({ type: 'clog', count: s.daily.clog });
      if (s.daily.clog >= D.SIT.madCount && !s.daily.mad) {
        s.daily.mad = true;
        ev.push({ type: 'mad' });
      }
    }
    if (!s.sit.warned && cur >= s.settings.warn * 60) {
      s.sit.warned = true;
      ev.push({ type: 'warn' });
    }
    return ev;
  }

  /* 起身：重置久坐计时，按类型给疏经奖励 */
  function standUp(s, opt) {
    opt = opt || {};
    s.sit.startTs = Date.now();
    s.sit.lastTick = Date.now();
    s.sit.clogged = false;
    s.sit.warned = false;
    s.sit.snoozeUntil = 0;
    s.sit.hideUntil = 0;
    s.daily.stand++;
    s.stats.stands++;
    var res = { stand: true, bonus: 0, events: [] };
    if (opt.fromRemind) {
      res.bonus = D.SIT.standBonus;
      var g = gainQi(s, D.SIT.standBonus, { noMult: true });
      res.bonus = g.gained;
      res.events.push({ type: 'cleared' });
    }
    return res;
  }

  /* ---------- 灵气获取 ---------- */
  function gainQi(s, base, opt) {
    opt = opt || {};
    var out = { base: base, raw: 0, gained: 0, capped: false, halved: false, mad: false, mult: 1 };
    if (s.daily.mad) { out.mad = true; return out; }
    var m = opt.noMult ? 1 : streakMult(s);
    out.mult = m;
    var factor = 1;
    if (!opt.noClog && sitState(s) === 'clog' && !isShield(s)) {
      factor *= 0.5;
      out.halved = true;
    }
    var raw = Math.round(base * m * factor);
    out.raw = raw;
    var cap = capToday(s);
    var room = cap - s.daily.qi;
    if (room <= 0) { out.capped = true; return out; }
    var gained = Math.min(raw, room);
    if (gained < raw) out.capped = true;
    s.daily.qi += gained;
    s.totalQi += gained;
    s.qi += gained;
    out.gained = gained;
    return out;
  }

  function addAttrs(s, attrs) {
    if (!attrs) return;
    for (var k in attrs) {
      if (k in s.attrs) s.attrs[k] += attrs[k];
    }
  }

  /* ---------- 每日功课 ---------- */
  function taskProgress(s) {
    var d = s.daily;
    return [
      { id: 'morning', name: '晨间吐纳', desc: '完成一次龟息功（呼吸吐纳）', done: d.tasks.morning, p: d.did && d.did.breath ? '已完成' : '未完成' },
      { id: 'stand', name: '起身疏经', desc: '响应久坐提醒起身不少于 3 次', done: d.tasks.stand, p: d.stand + ' / 3 次' },
      { id: 'main', name: '今日主修', desc: '当日累计修炼满 ' + D.TIER_MODE[s.profile.mode].min + ' 分钟', done: d.tasks.main, p: Math.floor(d.sec / 60) + ' / ' + D.TIER_MODE[s.profile.mode].min + ' 分钟' },
      { id: 'night', name: '睡前收功', desc: '完成一次拉伸类功法，并写一句复盘', done: d.tasks.night, p: (d.did && d.did.stretch ? '已拉伸' : '未拉伸') + ' · ' + (d.review ? '已复盘' : '未复盘') }
    ];
  }

  function checkTasks(s) {
    var d = s.daily;
    var ev = [];
    var before = d.tasks.morning, bs = d.tasks.stand, bm = d.tasks.main, bn = d.tasks.night;
    d.tasks.morning = !!(d.did && d.did.breath);
    d.tasks.stand = d.stand >= 3;
    d.tasks.main = d.sec >= D.TIER_MODE[s.profile.mode].min * 60;
    d.tasks.night = !!(d.did && d.did.stretch && d.review);
    var after = d.tasks;

    ['morning', 'stand', 'main', 'night'].forEach(function (id) {
      if (!d.taskPaid[id] && after[id]) {
        d.taskPaid[id] = true;
        var t = D.TASKS.filter(function (x) { return x.id === id; })[0];
        var g = gainQi(s, t.qi, { noMult: true });
        ev.push({ type: 'task', id: id, name: t.name, gained: g.gained, capped: g.capped });
      }
    });

    var doneCount = ['morning', 'stand', 'main', 'night'].filter(function (id) { return after[id]; }).length;
    d.doneCount = doneCount;

    if (doneCount >= 2 && s.streak.last !== d.date) {
      if (s.streak.last && s.streak.last !== S.yestStr() && s.streak.last !== d.date) {
        s.streak.count = 0;
      }
      s.streak.count += 1;
      s.streak.last = d.date;
      if (s.streak.count > s.streak.best) s.streak.best = s.streak.count;
      s.stones += 5;
      ev.push({ type: 'practice', streak: s.streak.count, stones: 5 });
    }
    if (doneCount === 4 && !d.fullPaid) {
      d.fullPaid = true;
      s.stones += 15;
      s.stats.fullDays++;
      ev.push({ type: 'full', stones: 15 });
    }
    if (!before && !bs && !bm && !bn) { /* 占位，避免 lint 提示 */ }
    return ev;
  }

  /* ---------- 修炼完成 ---------- */
  function finishSession(s, o) {
    // o: {id, name, qi, attrs, sec, type, formal, fromRemind}
    var d = s.daily;
    var ev = [];
    var g = gainQi(s, o.qi, {});
    addAttrs(s, o.attrs);
    d.sessions++;
    d.sec += o.sec;
    s.stats.sessions++;
    s.stats.totalSec += o.sec;
    if (o.formal) d.formalSec += o.sec;
    if (o.sec >= 2700) s.stats.long45++;
    if (o.sec >= 1800) s.stats.long30++;
    if (o.type) {
      if (!d.did) d.did = {};
      d.did[o.type] = true;
    }
    if (o.fromRemind) {
      var r = standUp(s, { fromRemind: true });
      g.gained += r.bonus;
    }
    var te = checkTasks(s);
    ev = ev.concat(te);

    // 奇遇：10% 概率
    var chance = null;
    if (Math.random() < 0.1 && !g.mad) {
      chance = D.STORY.chance[Math.floor(Math.random() * D.STORY.chance.length)];
      var cg = gainQi(s, chance.qi, { noMult: true, noClog: true });
      s.stones += chance.stones;
      chance = { text: chance.text, qi: cg.gained, stones: chance.stones };
    }
    checkAchieves(s, ev);
    return { gain: g, events: ev, chance: chance };
  }

  /* ---------- 成就 ---------- */
  function checkAchieves(s, ev) {
    D.ACHIEVES.forEach(function (a) {
      if (s.achieves[a.id]) return;
      var ok = false;
      try { ok = a.check(s); } catch (e) { ok = false; }
      if (ok) {
        s.achieves[a.id] = Date.now();
        if (ev) ev.push({ type: 'achieve', id: a.id, name: a.name });
      }
    });
  }

  /* ---------- 境界晋升 ---------- */
  function tryAutoAdvance(s) {
    var moved = [];
    while (!isRealmEnd(s) && s.qi >= stage(s).cost) {
      s.qi -= stage(s).cost;
      s.stage += 1;
      moved.push(D.STAGES[s.stage].name);
    }
    return moved;
  }

  function daysWithStand(s) {
    var n = 0;
    for (var k in s.history) { if (s.history[k].stand >= 3) n++; }
    if (s.daily.stand >= 3) n++;
    return n;
  }
  function formal30(s) {
    var n = s.daily.sessions;
    var now = Date.now();
    for (var k in s.history) {
      var t = new Date(k + 'T00:00:00').getTime();
      if (now - t <= 30 * 86400000) n += s.history[k].sessions || 0;
    }
    return n;
  }
  function totalDays(s) { return s.stats.totalDays + 1; }

  function trialProgress(s) {
    var nk = nextRealmKey(s);
    if (!nk) return null;
    var r = D.REALMS[nk];
    var tr = r.trial;
    if (!tr) return null;
    var cur = 0, ok = true, extraOk = true, extraText = '';
    if (tr.metric === 'standDays') cur = daysWithStand(s);
    else if (tr.metric === 'streak') cur = s.streak.best;
    else if (tr.metric === 'formal30') cur = formal30(s);
    else if (tr.metric === 'attr3') {
      cur = Math.min(attrLevel(s.attrs.po), attrLevel(s.attrs.hai), attrLevel(s.attrs.jin));
    } else if (tr.metric === 'totalDays') cur = totalDays(s);
    ok = cur >= tr.goal;
    if (tr.extra === 'longSession30') { extraOk = s.stats.long30 >= 1; extraText = '30 分钟以上修炼 ' + (s.stats.long30 >= 1 ? '已达成' : '未达成'); }
    if (tr.extra === 'longSession45') { extraOk = s.stats.long45 >= 1; extraText = '45 分钟以上修炼 ' + (s.stats.long45 >= 1 ? '已达成' : '未达成'); }
    return { realmKey: nk, name: tr.name, desc: tr.desc, cur: cur, goal: tr.goal, ok: ok && extraOk, part: ok, extraOk: extraOk, extraText: extraText };
  }

  function breakStatus(s) {
    var st = stage(s);
    var res = { can: false, reasons: [], needTrial: false, qiOk: false, attrOk: true, balanceOk: true, trial: null, realmEnd: isRealmEnd(s) };
    if (s.flown) { res.reasons.push('你已飞升，道途圆满'); return res; }
    res.qiOk = s.qi >= st.cost;
    if (!res.qiOk) res.reasons.push('修为未满：' + s.qi + ' / ' + st.cost);
    if (!res.realmEnd) { res.can = res.qiOk; return res; }

    var nk = nextRealmKey(s);
    if (!nk) {
      // 渡劫期满，飞升
      res.can = res.qiOk;
      if (!res.can) res.reasons.push('修为未满：' + s.qi + ' / ' + st.cost);
      return res;
    }
    res.needTrial = true;
    var gate = D.ATTR_GATE[nk] || 0;
    var tot = attrTotal(s);
    if (tot < gate) { res.attrOk = false; res.reasons.push('五行总点不足：' + tot + ' / ' + gate); }
    var bal = attrBalance(s);
    if (!bal.ok) {
      res.balanceOk = false;
      res.reasons.push('五行失衡：最弱 ' + bal.min + ' 点，最强 ' + bal.max + ' 点，需最弱不低于最强四成');
    }
    res.trial = trialProgress(s);
    if (res.trial && !res.trial.ok) res.reasons.push('试炼未成：' + res.trial.name + '（' + res.trial.cur + ' / ' + res.trial.goal + '）');
    if (s.trial.cooldownUntil && Date.now() < s.trial.cooldownUntil) {
      res.reasons.push('渡劫冷却中，稍后再试');
    }
    res.can = res.qiOk && res.attrOk && res.balanceOk && (!res.trial || res.trial.ok) && !(s.trial.cooldownUntil && Date.now() < s.trial.cooldownUntil);
    return res;
  }

  function doBreak(s) {
    var b = breakStatus(s);
    if (!b.can) return { ok: false, status: b };
    var oldRealm = realmKey(s);
    var oldName = stage(s).name;
    s.qi -= stage(s).cost;
    if (!isRealmEnd(s)) {
      s.stage += 1;
    } else if (nextRealmKey(s)) {
      s.stage += 1;
    } else {
      s.flown = true;
      s.qi = 0;
    }
    var newRealm = realmKey(s);
    var crossed = newRealm !== oldRealm;
    var stones = crossed ? [20, 40, 80, 150, 260, 400, 600, 1000][REALM_ORDER.indexOf(newRealm)] || 20 : 0;
    s.stones += stones;
    s.trial.tries = 0;
    s.trial.cooldownUntil = 0;
    return { ok: true, oldName: oldName, newName: s.flown ? '飞升' : stage(s).name, crossed: crossed, stones: stones, realmKey: newRealm, flown: s.flown };
  }

  function failBreak(s) {
    s.trial.tries++;
    s.trial.cooldownUntil = Date.now() + 3 * 86400000;
    return { cooldownDays: 3 };
  }

  /* ---------- 跨天归档 ---------- */
  function rollDay(s) {
    var today = S.todayStr();
    if (s.daily.date === today) return false;
    var old = s.daily;
    s.history[old.date] = {
      qi: old.qi, stand: old.stand, clog: old.clog, sitSec: old.sitSec,
      maxSitSec: old.maxSitSec, sessions: old.sessions, sec: old.sec,
      done: old.doneCount || 0, full: !!old.fullPaid, feel: old.feel, review: old.review || ''
    };
    s.stats.totalDays++;
    var sitMin = Math.round(old.sitSec / 60);
    if (sitMin > 0 && (s.stats.minSitDay === null || sitMin < s.stats.minSitDay)) s.stats.minSitDay = sitMin;
    if (s.streak.last && s.streak.last !== S.yestStr() && s.streak.last !== today) {
      s.streak.count = 0;
    }
    s.daily = S.newDaily();
    s.sit.startTs = Date.now();
    s.sit.lastTick = Date.now();
    s.sit.clogged = false;
    s.sit.warned = false;
    s.sit.snoozeUntil = 0;
    s.sit.snoozeUsed = 0;
    return true;
  }

  /* ---------- 灵石、道具、心愿单 ---------- */
  function buyItem(s, id) {
    var it = D.ITEMS.filter(function (x) { return x.id === id; })[0];
    if (!it) return { ok: false, msg: '没有这件宝物' };
    if (s.stones < it.cost) return { ok: false, msg: '灵石不足，还差 ' + (it.cost - s.stones) + ' 枚' };
    if (id === 'tea' && s.daily.dndCount >= D.SIT.dndMax) return { ok: false, msg: '今日闭关次数已用尽' };
    if (id !== 'tea' && s.daily.used[id]) return { ok: false, msg: '今日已用过此宝' };
    s.stones -= it.cost;
    if (id === 'tea') {
      s.items.tea += 1;
      s.daily.dndCount++;
      s.daily.dndUntil = Date.now() + 2 * 3600000;
    } else {
      s.items[id] += 1;
      s.daily.used[id] = true;
    }
    return { ok: true, item: it };
  }

  function addWish(s, name, cost) {
    name = String(name || '').trim();
    cost = Math.max(1, Math.floor(+cost || 10));
    if (!name) return { ok: false, msg: '先写下奖励的名字' };
    if (name.length > 24) name = name.slice(0, 24);
    s.wish.push({ id: 'w' + Date.now() + Math.floor(Math.random() * 1000), name: name, cost: cost, done: 0 });
    return { ok: true };
  }
  function redeemWish(s, id) {
    var w = s.wish.filter(function (x) { return x.id === id; })[0];
    if (!w) return { ok: false, msg: '找不到这个心愿' };
    if (s.stones < w.cost) return { ok: false, msg: '灵石不足，还差 ' + (w.cost - s.stones) + ' 枚' };
    s.stones -= w.cost;
    w.done = (w.done || 0) + 1;
    w.lastAt = Date.now();
    return { ok: true, wish: w };
  }
  function delWish(s, id) {
    s.wish = s.wish.filter(function (x) { return x.id !== id; });
  }

  /* ---------- 查询 ---------- */
  function gongfuList(s) {
    return D.GONGFU.map(function (g) {
      var locked = g.minStage > s.stage;
      return { g: g, locked: locked, needName: D.STAGES[g.minStage].name };
    });
  }
  function quickLeft(s, q) {
    if (!q.dailyMax) return null;
    return q.dailyMax - (s.daily.quick[q.id] || 0);
  }

  function historyList(s, days) {
    var out = [];
    var d = new Date();
    for (var i = days - 1; i >= 0; i--) {
      var t = new Date(d.getTime() - i * 86400000);
      var key = S.todayStr(t);
      var h = key === s.daily.date ? {
        qi: s.daily.qi, stand: s.daily.stand, clog: s.daily.clog, sitSec: s.daily.sitSec,
        maxSitSec: s.daily.maxSitSec, sessions: s.daily.sessions, sec: s.daily.sec,
        done: s.daily.doneCount || 0, full: !!s.daily.fullPaid, feel: s.daily.feel, review: s.daily.review || '',
        today: true
      } : (s.history[key] || null);
      out.push({ key: key, d: t, h: h });
    }
    return out;
  }

  global.ZWEngine = {
    REALM_START: REALM_START,
    REALM_ORDER: REALM_ORDER,
    stage: stage,
    realm: realm,
    realmKey: realmKey,
    isRealmEnd: isRealmEnd,
    nextRealmKey: nextRealmKey,
    capToday: capToday,
    streakMult: streakMult,
    nextMult: nextMult,
    attrLevel: attrLevel,
    attrInto: attrInto,
    attrTotal: attrTotal,
    attrBalance: attrBalance,
    sitSec: sitSec,
    sitState: sitState,
    clogVal: clogVal,
    dndState: dndState,
    sitTick: sitTick,
    standUp: standUp,
    gainQi: gainQi,
    addAttrs: addAttrs,
    taskProgress: taskProgress,
    checkTasks: checkTasks,
    finishSession: finishSession,
    checkAchieves: checkAchieves,
    tryAutoAdvance: tryAutoAdvance,
    daysWithStand: daysWithStand,
    formal30: formal30,
    totalDays: totalDays,
    trialProgress: trialProgress,
    breakStatus: breakStatus,
    doBreak: doBreak,
    failBreak: failBreak,
    rollDay: rollDay,
    buyItem: buyItem,
    addWish: addWish,
    redeemWish: redeemWish,
    delWish: delWish,
    gongfuList: gongfuList,
    quickLeft: quickLeft,
    historyList: historyList,
    isShield: isShield
  };
})(window);
