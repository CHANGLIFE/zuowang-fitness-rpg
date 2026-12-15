/* 坐忘诀 · 核心引擎 v2
 * 数字全部由代码计算：灵气换算、三层上限、属性成长与加成、功法熟练度、
 * 调息日、周常、解锁检测、久坐淤塞、渡劫判定 */
(function (global) {
  'use strict';

  var D = global.ZWData;
  var S = global.ZWStore;

  /* ---------- 境界查询 ---------- */
  function stage(s) { return D.STAGES[s.stage] || D.STAGES[0]; }
  function realmKey(s) { return stage(s).realmKey; }
  function realm(s) { return D.REALMS[realmKey(s)]; }
  function isRealmEnd(s) {
    var st = stage(s);
    var next = D.STAGES[s.stage + 1];
    return !next || next.realmKey !== st.realmKey;
  }
  function nextRealmKey(s) {
    var i = D.REALM_ORDER.indexOf(realmKey(s));
    return D.REALM_ORDER[i + 1] || null;
  }
  function isLastStage(s) { return s.stage >= D.STAGES.length - 1; }

  /* ---------- 属性 ---------- */
  function attrCapLevel(s) {
    return D.ATTR_CAP_BY_REALM[realmKey(s)] || 3;
  }
  function attrCapPoints(s) { return attrCapLevel(s) * D.ATTR_PER_LEVEL; }
  function attrLevel(v) { return Math.min(D.ATTR_MAX_LEVEL, Math.floor(v / D.ATTR_PER_LEVEL)); }
  function attrInto(v) { return v % D.ATTR_PER_LEVEL; }
  function attrTotal(s) {
    var t = 0;
    D.ATTRS.forEach(function (a) { t += s.attrs[a.key] || 0; });
    return t;
  }
  /* 五行均衡：最弱不得低于最强的四成。
   * 总点少于 120 时不判定——早期属性上限低（练气仅 60 点），
   * 硬判会把偏好某一类动作的用户永久卡在门外。 */
  var BALANCE_FREE = 120;
  function attrBalance(s) {
    var vals = D.ATTRS.map(function (a) { return s.attrs[a.key] || 0; });
    var max = Math.max.apply(null, vals), min = Math.min.apply(null, vals);
    var tot = vals.reduce(function (a, b) { return a + b; }, 0);
    var ok = tot < BALANCE_FREE ? true : min >= max * 0.4;
    return { max: max, min: min, tot: tot, ratio: max === 0 ? 1 : min / max, ok: ok, exempt: tot < BALANCE_FREE };
  }

  /* 属性加成：成长反哺修炼效率 */
  function attrFx(s, key) {
    var lv = attrLevel(s.attrs[key] || 0);
    var fx = D.ATTR_FX[key] || {};
    return {
      pct: fx.pct ? Math.min(0.6, lv * fx.pct) : 0,
      capAdd: fx.capAdd ? Math.min(60, lv * fx.capAdd) : 0,
      chance: fx.chance ? Math.min(0.3, lv * fx.chance) : 0,
      stand: fx.stand ? Math.min(10, lv * fx.stand) : 0
    };
  }
  /* 某类功法享受的属性加成比例 */
  function typeBonus(s, type) {
    var best = 0;
    D.ATTRS.forEach(function (a) {
      var fx = D.ATTR_FX[a.key];
      if (fx && fx.types && fx.types.indexOf(type) >= 0) {
        best = Math.max(best, attrFx(s, a.key).pct);
      }
    });
    return best;
  }

  /* 五行失衡时给出可操作建议：最弱哪一项、还差多少点、现实里练什么。
   * 只说"失衡"用户不知道该干嘛，必须落到具体动作上。 */
  var ATTR_TYPES = { po: ['strength'], hai: ['cardio'], jin: ['stretch'], shen: ['breath'], fa: ['balance', 'walk'] };
  function balanceAdvice(s) {
    var bal = attrBalance(s);
    if (bal.ok) return null;
    var weakKey = null;
    D.ATTRS.forEach(function (a) { if (!weakKey && (s.attrs[a.key] || 0) === bal.min) weakKey = a.key; });
    var attr = D.ATTRS.filter(function (a) { return a.key === weakKey; })[0];
    var types = ATTR_TYPES[weakKey] || [];
    var gongfu = D.GONGFU.filter(function (g) { return g.minStage <= s.stage && types.indexOf(g.type) >= 0; })
      .map(function (g) { return g.name; });
    return {
      key: weakKey, name: attr.name, min: bal.min, max: bal.max,
      need: Math.max(0, Math.ceil(bal.max * 0.4) - bal.min),
      feed: attr.feed, gongfu: gongfu
    };
  }

  /* 加属性点，受当前境界上限约束。返回实际加了多少 */
  function addAttrs(s, attrs) {
    var out = {};
    if (!attrs) return out;
    var cap = attrCapPoints(s);
    for (var k in attrs) {
      if (!(k in s.attrs)) continue;
      var before = s.attrs[k];
      var room = Math.max(0, cap - before);
      var add = Math.min(room, attrs[k]);
      s.attrs[k] = before + add;
      out[k] = add;
    }
    return out;
  }

  /* ---------- 功法熟练度 ---------- */
  function gfCount(s, id) { return (s.gf && s.gf[id]) || 0; }
  function gfLevel(s, id) {
    var n = gfCount(s, id), lv = 0;
    D.GF_LEVELS.forEach(function (l) { if (n >= l.need) lv = l.n; });
    return lv;
  }
  function gfInfo(s, id) {
    var n = gfCount(s, id), lv = gfLevel(s, id);
    var cur = D.GF_LEVELS[lv];
    var next = D.GF_LEVELS[lv + 1] || null;
    return {
      count: n, level: lv, name: cur.name, bonus: cur.bonus,
      next: next ? { name: next.name, need: next.need, left: next.need - n } : null
    };
  }
  /* 记一次功法完成，返回是否升级 */
  function gfAdd(s, id) {
    if (!s.gf) s.gf = {};
    var before = gfLevel(s, id);
    s.gf[id] = (s.gf[id] || 0) + 1;
    var after = gfLevel(s, id);
    return after > before ? D.GF_LEVELS[after] : null;
  }

  /* ---------- 每日上限（三层） ---------- */
  /* 一、灵气上限（气海）：随境界 + 气海属性 + 道具 + 强度档位，调息日减半
   * 强度档位给上限加成：选高强度的人上限更高，这是他选高强度的回报。
   * 否则每日上限会把所有强度压成同一速度，强度选择就没有意义。 */
  var MODE_CAP = { sanxiu: 1.0, kuxiu: 1.15, biguan: 1.3 };

  function capToday(s) {
    var mode = (s.profile && s.profile.mode) || 'sanxiu';
    var c = Math.round(stage(s).cap * (MODE_CAP[mode] || 1)) + attrFx(s, 'hai').capAdd;
    if (s.daily.used && s.daily.used.array) c = Math.round(c * 1.2);
    if (s.daily.rest) c = Math.round(c * D.LIMIT.restCapRatio);
    return c;
  }
  /* 二、每日时长上限 */
  function secCapToday(s) {
    return s.daily.rest ? D.LIMIT.restSec : D.LIMIT.dailySec;
  }
  /* 三、每周时长上限 */
  function secCapWeek(s) { return D.LIMIT.weeklySec; }

  function secLeftToday(s) { return Math.max(0, secCapToday(s) - (s.daily.secCounted || 0)); }
  function secLeftWeek(s) { return Math.max(0, secCapWeek(s) - (s.weekly ? s.weekly.sec || 0 : 0)); }

  /* 剩余可计入时长（取三层最紧的） */
  function secRoom(s) { return Math.min(secLeftToday(s), secLeftWeek(s)); }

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
  function isShield(s) { return !!(s.daily.used && s.daily.used.shield); }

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

  function sitTick(s) {
    var ev = [];
    var now = Date.now();
    var elapsed = Math.floor((now - (s.sit.lastTick || now)) / 1000);
    if (elapsed <= 0) return ev;
    s.sit.lastTick = now;
    if (elapsed > 600) elapsed = 600;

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

  /* 起身：重置久坐计时，给疏经奖励（受身法加成） */
  function standBonus(s) { return Math.round(D.SIT.standBonus + attrFx(s, 'fa').stand); }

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
    if (s.weekly) s.weekly.stand = (s.weekly.stand || 0) + 1;
    var res = { stand: true, bonus: 0, events: [] };
    if (opt.fromRemind) {
      var g = gainQi(s, standBonus(s), { noMult: true });
      res.bonus = g.gained;
      res.events.push({ type: 'cleared' });
    }
    return res;
  }

  /* ---------- 灵气获取 ---------- */
  /* 修为封顶：本阶修为满了就不再累积。
   * 大境界圆满时必须渡劫，多练不会让渡劫更容易，只会让身体更累。 */
  function qiRoom(s) {
    return Math.max(0, stage(s).cost - s.qi);
  }

  /* 境界灵气倍率：功法灵气随境界放大，否则后期每日上限形同虚设 */
  function realmMult(s) { return stage(s).qiMult || 1; }
  /* 一门功法或一次打卡在当前境界实际能得多少灵气（不含熟练度与属性加成） */
  function qiOf(s, base) { return Math.round(base * realmMult(s)); }

  function gainQi(s, base, opt) {
    opt = opt || {};
    var out = { base: base, raw: 0, gained: 0, capped: false, halved: false, mad: false, mult: 1, stageFull: false };
    if (s.daily.mad) { out.mad = true; return out; }
    var m = opt.noMult ? 1 : streakMult(s);
    out.mult = m;
    var factor = 1;
    if (!opt.noClog && sitState(s) === 'clog' && !isShield(s)) {
      factor *= 0.5;
      out.halved = true;
    }
    /* 境界倍率默认生效；调试类调用传 flat 跳过 */
    var raw = Math.max(0, Math.round(base * (opt.flat ? 1 : realmMult(s)) * m * factor));
    out.raw = raw;

    /* 一、每日灵气上限（气海） */
    var cap = capToday(s);
    var room = cap - s.daily.qi;
    if (room <= 0) { out.capped = true; return out; }

    /* 二、修为封顶：本阶修为满了，灵气不再进修为条。
     * 但仍计入今日灵气条——否则等试炼期间每天都是 0，没有任何正反馈。 */
    var sroom = qiRoom(s);
    if (sroom <= 0) out.stageFull = true;

    var gained = Math.min(raw, room);
    if (gained < raw) out.capped = true;
    s.daily.qi += gained;                       /* 今日灵气条照常走 */
    s.totalQi += gained;
    var into = Math.min(gained, sroom);
    s.qi += into;                               /* 修为条封顶 */
    out.gained = gained;
    out.intoStage = into;
    return out;
  }

  /* ---------- 每日功课 ---------- */
  function taskProgress(s) {
    var d = s.daily;
    var min = D.TIER_MODE[s.profile.mode].min;
    return [
      { id: 'morning', name: '晨间吐纳', desc: '完成一次龟息功（呼吸吐纳）', done: d.tasks.morning, p: d.did && d.did.breath ? '已完成' : '未完成' },
      { id: 'stand', name: '起身疏经', desc: '响应久坐提醒起身不少于 3 次', done: d.tasks.stand, p: d.stand + ' / 3 次' },
      { id: 'main', name: '今日主修', desc: '当日累计修炼满 ' + min + ' 分钟', done: d.tasks.main, p: Math.floor(d.sec / 60) + ' / ' + min + ' 分钟' },
      { id: 'night', name: '睡前收功', desc: '完成一次拉伸类功法，并写一句复盘', done: d.tasks.night, p: (d.did && d.did.stretch ? '已拉伸' : '未拉伸') + ' · ' + (d.review ? '已复盘' : '未复盘') }
    ];
  }

  function checkTasks(s) {
    var d = s.daily;
    var ev = [];

    /* 调息日：不考核功课，也不标记完成（否则界面会显示"已完成"却不给奖励） */
    if (d.rest) {
      d.tasks.morning = d.tasks.stand = d.tasks.main = d.tasks.night = false;
      d.doneCount = 0;
      return ev;
    }

    d.tasks.morning = !!(d.did && d.did.breath);
    d.tasks.stand = d.stand >= 3;
    d.tasks.main = d.sec >= D.TIER_MODE[s.profile.mode].min * 60;
    d.tasks.night = !!(d.did && d.did.stretch && d.review);
    var after = d.tasks;

    D.TASKS.forEach(function (t) {
      if (!d.taskPaid[t.id] && after[t.id]) {
        d.taskPaid[t.id] = true;
        var g = gainQi(s, t.qi, { noMult: true, noClog: true });
        var st = t.stones || 0;
        s.stones += st;
        ev.push({ type: 'task', id: t.id, name: t.name, gained: g.gained, stones: st });
      }
    });

    var doneCount = D.TASKS.filter(function (t) { return after[t.id]; }).length;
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
    if (doneCount === D.TASKS.length && !d.fullPaid) {
      d.fullPaid = true;
      s.stones += 15;
      s.stats.fullDays++;
      if (s.weekly) s.weekly.full = (s.weekly.full || 0) + 1;
      ev.push({ type: 'full', stones: 15 });
    }
    return ev;
  }

  /* ---------- 周常 ---------- */
  function weeklyProgress(s) {
    var w = s.weekly || { stand: 0, formal: 0, rest: 0, paid: {} };
    return D.WEEKLY.map(function (q) {
      var cur = w[q.metric] || 0;
      return {
        id: q.id, name: q.name, desc: q.desc, goal: q.goal, stones: q.stones,
        cur: Math.min(cur, q.goal), done: !!w.paid[q.id], ok: cur >= q.goal
      };
    });
  }
  function checkWeekly(s) {
    var w = s.weekly;
    if (!w) return [];
    var ev = [];
    D.WEEKLY.forEach(function (q) {
      if (w.paid[q.id]) return;
      if ((w[q.metric] || 0) >= q.goal) {
        w.paid[q.id] = true;
        s.stones += q.stones;
        s.stats.weekDone = (s.stats.weekDone || 0) + 1;
        ev.push({ type: 'weekly', id: q.id, name: q.name, stones: q.stones });
      }
    });
    return ev;
  }

  /* ---------- 调息日（休息日） ---------- */
  function restLeft(s) {
    if (!s.rest) s.rest = { weekKey: S.weekStr(), used: 0 };
    if (s.rest.weekKey !== S.weekStr()) { s.rest.weekKey = S.weekStr(); s.rest.used = 0; }
    return Math.max(0, D.LIMIT.restPerWeek - s.rest.used);
  }
  function isRest(s) { return !!s.daily.rest; }
  function canRest(s) { return !s.daily.rest && restLeft(s) > 0 && s.daily.sessions === 0; }
  /* 建议调息：连续修行满 N 天 */
  function suggestRest(s) {
    return !s.daily.rest && s.streak.count >= D.LIMIT.suggestAfter && s.streak.count % D.LIMIT.suggestAfter === 0;
  }
  function setRest(s) {
    if (s.daily.rest) return { ok: false, msg: '今日已是调息日' };
    if (restLeft(s) <= 0) return { ok: false, msg: '本周调息次数已用尽，下周一重置' };
    if (s.daily.sessions > 0) return { ok: false, msg: '今日已修炼过，明日再调息' };
    s.daily.rest = true;
    if (!s.rest) s.rest = { weekKey: S.weekStr(), used: 0 };
    s.rest.used = (s.rest.used || 0) + 1;
    if (s.weekly) s.weekly.rest = (s.weekly.rest || 0) + 1;
    return { ok: true };
  }
  function cancelRest(s) {
    if (!s.daily.rest) return { ok: false };
    if (s.daily.sessions > 0) return { ok: false, msg: '今日已修炼过，不能取消' };
    s.daily.rest = false;
    if (s.rest) s.rest.used = Math.max(0, (s.rest.used || 0) - 1);
    if (s.weekly) s.weekly.rest = Math.max(0, (s.weekly.rest || 0) - 1);
    return { ok: true };
  }

  /* ---------- 修炼完成 ---------- */
  function finishSession(s, o) {
    // o: {id, name, qi, attrs, sec, type, formal, fromRemind, gfId}
    var d = s.daily;
    var ev = [];

    /* 单次时长封顶 */
    var sec = Math.min(o.sec, D.LIMIT.singleSec);
    /* 时长上限：超出部分不计入灵气 */
    var room = secRoom(s);
    var counted = Math.min(sec, room);
    var ratio = sec > 0 ? counted / sec : 0;
    var overLimit = counted < sec;

    d.sec += sec;
    if (counted > 0) {
      d.secCounted = (d.secCounted || 0) + counted;
      if (s.weekly) s.weekly.sec = (s.weekly.sec || 0) + counted;
    }
    d.sessions++;
    s.stats.sessions++;
    s.stats.totalSec += sec;
    if (o.formal) {
      d.formalSec += sec;
      if (counted > 0 && s.weekly) s.weekly.formal = (s.weekly.formal || 0) + 1;
    }
    if (sec >= 2700) s.stats.long45++;
    if (sec >= 1800) s.stats.long30++;
    if (o.type) {
      if (!d.did) d.did = {};
      d.did[o.type] = true;
    }

    /* 灵气：功法熟练度加成 + 属性加成，按计入时长比例 */
    var bonus = 0;
    if (o.gfId) {
      bonus += gfInfo(s, o.gfId).bonus;
    }
    if (o.type) bonus += typeBonus(s, o.type);
    var base = Math.round(o.qi * (1 + bonus) * ratio);
    var g = gainQi(s, base, {});
    g.bonusPct = Math.round(bonus * 100);
    g.overLimit = overLimit;
    g.countedSec = counted;

    /* 属性：同样按比例，且受境界上限约束 */
    var attrsGiven = addAttrs(s, scaleAttrs(o.attrs, ratio));

    /* 功法熟练度 +1。只有计入时长的修炼才算，超上限的空转不涨熟练度 */
    var gfUp = null;
    if (o.gfId && counted > 0) {
      gfUp = gfAdd(s, o.gfId);
      if (gfUp) {
        s.stones += 10 * gfUp.n;
        ev.push({ type: 'gfup', id: o.gfId, name: o.name, level: gfUp.name, stones: 10 * gfUp.n });
      }
    }

    /* 首修奖励 */
    if (!d.firstDone && counted > 0) {
      d.firstDone = true;
      var fg = gainQi(s, D.LIMIT.firstQi, { noMult: true, noClog: true });
      ev.push({ type: 'first', gained: fg.gained });
    }

    /* 起身疏经 */
    var standBonusQi = 0;
    if (o.fromRemind) {
      var r = standUp(s, { fromRemind: true });
      standBonusQi = r.bonus;
    }

    ev = ev.concat(checkTasks(s));

    /* 调息完成 */
    if (d.rest && !d.restDone && counted > 0) {
      d.restDone = true;
      s.stats.restDays = (s.stats.restDays || 0) + 1;
      s.stones += D.LIMIT.restStones;
      if (s.streak.last !== d.date) {
        s.streak.last = d.date;   /* 调息日保连击：不加不减 */
      }
      ev.push({ type: 'restDone', stones: D.LIMIT.restStones });
    }

    ev = ev.concat(checkWeekly(s));

    /* 奇遇：基础 10% + 神识加成 */
    var chance = null;
    var p = 0.1 + attrFx(s, 'shen').chance;
    if (Math.random() < p && !g.mad && counted > 0) {
      var c = D.STORY.chance[Math.floor(Math.random() * D.STORY.chance.length)];
      var cg = gainQi(s, c.qi, { noMult: true, noClog: true });
      s.stones += c.stones;
      chance = { text: c.text, qi: cg.gained, stones: c.stones };
    }

    /* 解锁检测 */
    var unlocks = checkUnlocks(s);
    unlocks.forEach(function (u) { ev.push({ type: 'unlock', id: u.id, name: u.name, tier: u.tier }); });

    checkAchieves(s, ev);
    return {
      gain: g, events: ev, chance: chance, attrsGiven: attrsGiven,
      gfUp: gfUp, standBonus: standBonusQi, overLimit: overLimit,
      countedSec: counted, totalSec: sec
    };
  }

  function scaleAttrs(attrs, ratio) {
    var out = {};
    if (!attrs) return out;
    if (ratio <= 0) {
      Object.keys(attrs).forEach(function (k) { out[k] = 0; });
      return out;
    }
    Object.keys(attrs).forEach(function (k) { out[k] = Math.max(1, Math.round(attrs[k] * ratio)); });
    return out;
  }

  /* ---------- 功法解锁 ---------- */
  function unlockedGongfu(s) {
    return D.GONGFU.filter(function (g) { return g.minStage <= s.stage; });
  }
  /* 返回本次新解锁的功法（对比已记录的解锁表） */
  function checkUnlocks(s) {
    if (!s.unlocked) s.unlocked = {};
    var fresh = [];
    D.GONGFU.forEach(function (g) {
      if (g.minStage <= s.stage && !s.unlocked[g.id]) {
        s.unlocked[g.id] = true;
        fresh.push(g);
      }
    });
    return fresh;
  }
  function gongfuList(s) {
    var rm = realmMult(s);
    return D.GONGFU.map(function (g) {
      var locked = g.minStage > s.stage;
      var info = gfInfo(s, g.id);
      var bonus = info.bonus + (locked ? 0 : typeBonus(s, g.type));
      return {
        g: g, locked: locked, needName: D.STAGES[g.minStage].name,
        gf: info, bonusPct: Math.round(bonus * 100),
        realmMult: rm,
        realQi: locked ? 0 : Math.round(g.qi * rm * (1 + bonus))
      };
    });
  }

  /* ---------- 成就 ---------- */
  function checkAchieves(s, ev) {
    var all = D.STAGE_ACHIEVES.concat(D.ACHIEVES);
    all.forEach(function (a) {
      if (s.achieves[a.id]) return;
      var ok = false;
      try { ok = a.check(s); } catch (e) { ok = false; }
      if (ok) {
        s.achieves[a.id] = Date.now();
        var st = a.stones || 0;
        s.stones += st;
        if (ev) ev.push({ type: 'achieve', id: a.id, name: a.name, stones: st, stage: !!D.STAGE_ACHIEVES.filter(function (x) { return x.id === a.id; }).length });
      }
    });
  }
  function achieveList(s) {
    return {
      stage: D.STAGE_ACHIEVES.map(function (a) {
        var pr = [0, 1];
        try { pr = a.prog(s); } catch (e) {}
        return { a: a, on: !!s.achieves[a.id], cur: pr[0], goal: pr[1] };
      }),
      behavior: D.ACHIEVES.map(function (a) {
        var pr = [0, 1];
        try { pr = a.prog(s); } catch (e) {}
        return { a: a, on: !!s.achieves[a.id], cur: pr[0], goal: pr[1] };
      })
    };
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
    /* 「正式修炼」按当日累计达到主修时长判定。
     * 散修主修 20 分钟，但功法多是 1-3 分钟的短功，按单次 20 分钟判几乎无法达成。
     * 30 天窗口用「今天」推算，不用 Date.now()，避免改系统时间或跨时区出错。 */
    var need = modeMinSec(s);
    var n = s.daily.sec >= need ? 1 : 0;
    var today = new Date(S.todayStr() + 'T00:00:00').getTime();
    for (var k in s.history) {
      var t = new Date(k + 'T00:00:00').getTime();
      if (today - t <= 30 * 86400000 && (s.history[k].sec || 0) >= need) n++;
    }
    return n;
  }
  function totalDays(s) { return s.stats.totalDays + 1; }

  /* 试炼附加条件：按「当日累计时长」判定，且门槛跟随用户自选的修炼强度。
   * 散修主修 20 分钟，写死 30 分钟等于惩罚选了最低强度的人。 */
  function modeMinSec(s) { return D.TIER_MODE[s.profile.mode].min * 60; }
  function daysWithSec(s, need) {
    var n = 0;
    for (var k in s.history) { if ((s.history[k].sec || 0) >= need) n++; }
    if (s.daily.sec >= need) n++;
    return n;
  }

  function trialProgress(s) {
    var nk = nextRealmKey(s);
    if (!nk) return null;
    var r = D.REALMS[nk];
    var tr = r.trial;
    if (!tr) return null;
    var cur = 0, ok = true, extraOk = true, extraText = '', extraNeed = 0;
    if (tr.metric === 'standDays') cur = daysWithStand(s);
    else if (tr.metric === 'streak') cur = s.streak.best;
    else if (tr.metric === 'formal30') cur = formal30(s);
    else if (tr.metric === 'attr3') {
      cur = Math.min(attrLevel(s.attrs.po), attrLevel(s.attrs.hai), attrLevel(s.attrs.jin));
    } else if (tr.metric === 'totalDays') cur = totalDays(s);
    ok = cur >= tr.goal;

    if (tr.extra === 'day30' || tr.extra === 'day45') {
      /* 门槛跟随强度档位。化神劫只要求「主修时长 + 10 分钟」，
       * 且不超过每日时长上限，否则高强度用户反而做不到。 */
      var base = modeMinSec(s);
      var need = tr.extra === 'day45' ? Math.min(base + 600, D.LIMIT.dailySec) : base;
      extraNeed = need;
      var nd = daysWithSec(s, need);
      extraOk = nd >= 1;
      extraText = '单日累计 ' + Math.round(need / 60) + ' 分钟（' + D.TIER_MODE[s.profile.mode].name + '）' + (extraOk ? ' 已达成' : ' 未达成');
    }
    return { realmKey: nk, name: tr.name, desc: tr.desc, cur: cur, goal: tr.goal, ok: ok && extraOk, part: ok, extraOk: extraOk, extraText: extraText, extraNeed: extraNeed };
  }

  function breakStatus(s) {
    var st = stage(s);
    var res = { can: false, reasons: [], needTrial: false, qiOk: false, attrOk: true, balanceOk: true, trial: null, realmEnd: isRealmEnd(s), last: isLastStage(s) };
    if (s.flown) { res.reasons.push('你已飞升，道途圆满'); return res; }
    res.qiOk = s.qi >= st.cost;
    if (!res.qiOk) res.reasons.push('修为未满：' + s.qi + ' / ' + st.cost);
    if (!res.realmEnd) { res.can = res.qiOk; return res; }

    var nk = nextRealmKey(s);
    if (!nk) { res.can = res.qiOk; return res; }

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
    /* 冷却判定用存档时钟，这样天机阁推进日期后冷却会正常到期 */
    var nowMs = S.now().getTime();
    var cooling = !!(s.trial.cooldownUntil && nowMs < s.trial.cooldownUntil);
    if (cooling) res.reasons.push('渡劫冷却中，稍后再试');
    res.can = res.qiOk && res.attrOk && res.balanceOk && (!res.trial || res.trial.ok) && !cooling;
    return res;
  }

  function doBreak(s) {
    var b = breakStatus(s);
    if (!b.can) return { ok: false, status: b };
    var oldRealm = realmKey(s);
    var oldName = stage(s).name;
    s.qi -= stage(s).cost;
    var flown = false;
    if (!isRealmEnd(s) || nextRealmKey(s)) {
      s.stage += 1;
    } else {
      s.flown = true;
      flown = true;
      s.qi = 0;
    }
    var newRealm = realmKey(s);
    var crossed = newRealm !== oldRealm;
    var stones = crossed ? [20, 40, 80, 150, 260, 400, 600, 1000][D.REALM_ORDER.indexOf(newRealm)] || 20 : 0;
    s.stones += stones;
    s.trial.tries = 0;
    s.trial.cooldownUntil = 0;
    var ev = [];
    var unlocks = checkUnlocks(s);
    unlocks.forEach(function (u) { ev.push({ type: 'unlock', id: u.id, name: u.name, tier: u.tier }); });
    checkAchieves(s, ev);
    return {
      ok: true, oldName: oldName, newName: s.flown ? '飞升' : stage(s).name,
      crossed: crossed, stones: stones, realmKey: newRealm, flown: flown,
      unlocks: unlocks, events: ev
    };
  }

  function failBreak(s) {
    s.trial.tries++;
    s.trial.cooldownUntil = S.now().getTime() + 3 * 86400000;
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
      done: old.doneCount || 0, full: !!old.fullPaid, feel: old.feel, review: old.review || '',
      rest: !!old.rest, restDone: !!old.restDone
    };
    s.stats.totalDays++;
    var sitMin = Math.round(old.sitSec / 60);
    if (sitMin > 0 && (s.stats.minSitDay === null || sitMin < s.stats.minSitDay)) s.stats.minSitDay = sitMin;

    /* 连击：调息日不打断连击，无论当天有没有动 */
    var wasRest = !!old.rest;
    if (s.streak.last && s.streak.last !== S.yestStr() && s.streak.last !== today) {
      if (!wasRest) s.streak.count = 0;
    }
    /* 调息日把「上次修行」推到当天，否则次日 checkTasks 会重新判定为断档。
     * 这是休息日机制最容易漏的一环：rollDay 挡住了，checkTasks 又把连击清零。 */
    if (wasRest && s.streak.count > 0) s.streak.last = old.date;
    s.daily = S.newDaily();
    s.sit.startTs = Date.now();
    s.sit.lastTick = Date.now();
    s.sit.clogged = false;
    s.sit.warned = false;
    s.sit.snoozeUntil = 0;
    s.sit.hideUntil = 0;
    s.sit.snoozeUsed = 0;

    /* 周一重置周常与调息额度 */
    var wk = S.weekStr();
    if (!s.weekly || s.weekly.key !== wk) s.weekly = S.newWeekly();
    restLeft(s);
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
        rest: !!s.daily.rest, restDone: !!s.daily.restDone, today: true
      } : (s.history[key] || null);
      out.push({ key: key, d: t, h: h });
    }
    return out;
  }

  /* 成长曲线：整条道途的灵气总量与天数估算 */
  function curve(s) {
    var total = 0;
    D.STAGES.forEach(function (st) { total += st.cost; });
    var done = 0;
    for (var i = 0; i < s.stage; i++) done += D.STAGES[i].cost;
    done += s.qi;
    var cap = stage(s).cap;
    var daysLeft = Math.ceil((total - done) / Math.max(1, cap));
    return { total: total, done: done, pct: Math.round(done / total * 1000) / 10, daysLeft: daysLeft };
  }

  /* 修炼地图节点状态 */
  function mapNodes(s) {
    return D.MAP_NODES.map(function (n) {
      var r = D.REALMS[n.key];
      var start = D.REALM_START[n.key];
      var size = r.stageNames.length;
      var reached = s.stage >= start || s.flown;
      var cur = realmKey(s) === n.key && !s.flown;
      var inRealm = s.stage - start + 1;
      return {
        key: n.key, x: n.x, y: n.y, realm: r,
        reached: reached, cur: cur,
        steps: size, doneSteps: s.flown ? size : Math.max(0, Math.min(size, inRealm)),
        locked: !reached
      };
    });
  }

  /* ============================================================
   * 天机阁（测试台）专用：只在 debug 模式下被调用
   * 原则：只改数值，不绕过规则。跳境界后属性仍受上限约束，
   * 试炼条件仍要真的满足，渡劫仍走 doBreak。
   * ============================================================ */

  /* 跳到指定阶位。属性按新境界上限截断，修为清零 */
  function devJumpStage(s, idx) {
    idx = Math.max(0, Math.min(D.STAGES.length - 1, idx | 0));
    s.stage = idx;
    s.flown = false;
    s.qi = 0;
    var cap = attrCapPoints(s);
    D.ATTRS.forEach(function (a) { if ((s.attrs[a.key] || 0) > cap) s.attrs[a.key] = cap; });
    s.trial.cooldownUntil = 0;
    s.trial.tries = 0;
    return D.STAGES[idx].name;
  }

  /* 修为填满本阶（不自动晋升，留给用户看渡劫页） */
  function devFillQi(s) {
    var st = stage(s);
    var add = Math.max(0, st.cost - s.qi);
    s.qi = st.cost;
    s.totalQi += add;
    return add;
  }

  /* 五行拉到当前境界上限 */
  function devMaxAttrs(s) {
    var cap = attrCapPoints(s);
    D.ATTRS.forEach(function (a) { s.attrs[a.key] = cap; });
    return cap;
  }

  /* 五行拉到全局上限（1200 点），会突破当前境界上限，仅测试用 */
  function devMaxAttrsAll(s) {
    var cap = D.ATTR_MAX_LEVEL * D.ATTR_PER_LEVEL;
    D.ATTRS.forEach(function (a) { s.attrs[a.key] = cap; });
    return cap;
  }

  /* 解锁全部功法 */
  function devUnlockAll(s) {
    if (!s.unlocked) s.unlocked = {};
    D.GONGFU.forEach(function (g) { s.unlocked[g.id] = true; });
    return D.GONGFU.length;
  }

  /* 全部功法熟练度 +n 次，返回升级的功法 */
  function devGfAdd(s, n) {
    var ups = [];
    D.GONGFU.forEach(function (g) {
      for (var i = 0; i < n; i++) {
        var up = gfAdd(s, g.id);
        if (up) ups.push({ name: g.name, level: up.name });
      }
    });
    return ups;
  }

  /* 全部功法圆满 */
  function devGfMax(s) {
    if (!s.gf) s.gf = {};
    D.GONGFU.forEach(function (g) { s.gf[g.id] = D.GF_LEVELS[D.GF_LEVELS.length - 1].need; });
    return D.GONGFU.length;
  }

  /* 补齐下一个大境界的渡劫条件：属性门槛、五行均衡、试炼、修为 */
  function devReadyBreak(s) {
    var nk = nextRealmKey(s);
    var gate = nk ? (D.ATTR_GATE[nk] || 0) : 0;
    /* 属性：先按门槛均分，再受当前上限约束 */
    var cap = attrCapPoints(s);
    var each = Math.min(cap, Math.ceil(gate / D.ATTRS.length) + 20);
    D.ATTRS.forEach(function (a) { s.attrs[a.key] = Math.max(s.attrs[a.key] || 0, each); });
    /* 试炼：把历史补够 */
    var need = modeMinSec(s);
    var today = S.todayStr();
    for (var i = 1; i <= 40; i++) {
      var d = new Date(S.now().getTime() - i * 86400000);
      var k = S.todayStr(d);
      if (k === today) continue;
      s.history[k] = s.history[k] || {
        qi: 120, stand: 4, clog: 0, sitSec: 18000, maxSitSec: 3600,
        sessions: 2, sec: need, done: 3, full: false, feel: 'light', review: '', rest: false, restDone: false
      };
    }
    s.streak.best = Math.max(s.streak.best || 0, 200);
    s.stats.long30 = Math.max(s.stats.long30 || 0, 5);
    s.stats.long45 = Math.max(s.stats.long45 || 0, 5);
    s.stats.totalDays = Math.max(s.stats.totalDays || 0, 200);
    devFillQi(s);
    s.trial.cooldownUntil = 0;
    return breakStatus(s);
  }

  /* 走火入魔：今日灵气归零 */
  function devMad(s) {
    s.daily.mad = true;
    s.daily.madAck = false;
    s.daily.clog = Math.max(s.daily.clog || 0, D.SIT.madCount);
    return true;
  }

  /* 重置今日（保留境界、属性、灵石、成就） */
  function devResetToday(s) {
    s.daily = S.newDaily();
    s.sit.startTs = Date.now();
    s.sit.lastTick = Date.now();
    s.sit.clogged = false;
    s.sit.warned = false;
    s.sit.snoozeUntil = 0;
    s.sit.hideUntil = 0;
    return true;
  }

  /* 调息额度重置（每周 2 天的限制清掉，方便反复测） */
  function devResetRest(s) {
    s.rest = { weekKey: S.weekStr(), used: 0 };
    if (s.daily.rest) { s.daily.rest = false; }
    if (s.weekly) s.weekly.rest = 0;
    return D.LIMIT.restPerWeek;
  }

  /* 自动修行一天：按当前强度档位做满主修时长，做完功课。
   * 模拟「一个真实用户今天练了」，不是直接改数值。
   * 若本阶修为已满、卡在渡劫试炼上，会照渡劫页的要求多练一点，
   * 否则会永远卡在「主修时长 + 10 分钟」这类试炼上。 */
  function devAutoDay(s, opt) {
    opt = opt || {};
    var min = D.TIER_MODE[s.profile.mode].min;
    var target = opt.rest ? D.LIMIT.restSec : (opt.over ? D.LIMIT.dailySec : min * 60);
    if (!opt.rest && !opt.over) {
      var b = breakStatus(s);
      if (b.realmEnd && b.qiOk && b.trial && !b.trial.ok && b.trial.extraNeed) {
        target = Math.max(target, Math.min(b.trial.extraNeed, D.LIMIT.dailySec));
      }
    }
    var pool = D.GONGFU.filter(function (g) { return g.minStage <= s.stage; });
    var byType = {};
    pool.forEach(function (g) { (byType[g.type] = byType[g.type] || []).push(g); });
    var types = Object.keys(byType);
    var spent = 0, ti = 0, gi = 0, guard = 0;
    var gained = 0, sessions = 0;
    var guixi = D.GONGFU.filter(function (g) { return g.id === 'guixi'; })[0];
    if (guixi && guixi.minStage <= s.stage) {
      var r0 = finishSession(s, { id: guixi.id, gfId: guixi.id, name: guixi.name, qi: guixi.qi, attrs: guixi.attrs, sec: guixi.dur, type: guixi.type, formal: guixi.dur >= 1200 });
      gained += r0.gain.gained; spent += guixi.dur; sessions++;
    }
    while (spent < target && guard++ < 30) {
      var arr = byType[types[ti % types.length]]; ti++;
      var cands = arr.filter(function (g) { return g.dur <= Math.max(60, target - spent); });
      if (!cands.length) cands = pool.filter(function (g) { return g.dur <= Math.max(60, target - spent); });
      if (!cands.length) break;
      var g = cands[gi % cands.length]; gi++;
      var r = finishSession(s, { id: g.id, gfId: g.id, name: g.name, qi: g.qi, attrs: g.attrs, sec: g.dur, type: g.type, formal: g.dur >= 1200 });
      gained += r.gain.gained; spent += g.dur; sessions++;
    }
    var stands = opt.rest ? 1 : 3;
    for (var k = 0; k < stands; k++) standUp(s, { fromRemind: true });
    checkTasks(s);
    if (!opt.rest) { s.daily.review = '天机阁自动复盘'; checkTasks(s); }
    var moved = tryAutoAdvance(s);
    return { gained: gained, sec: spent, sessions: sessions, moved: moved };
  }

  /* 推进 n 天：逐天归档 + 自动修行，模拟真实节奏。
   * 依赖 store 的日期偏移。若外部注入了固定时钟（模拟脚本），偏移不生效，
   * 这里会检测到并直接返回错误，而不是静默卡在同一天。 */
  function devAdvanceDays(s, n, opt) {
    var out = { days: 0, gained: 0, moved: [], breaks: [], error: null };
    var startDay = S.todayStr();
    for (var i = 0; i < n; i++) {
      S.setOffset(S.getOffset() + 86400000);
      if (S.todayStr() === startDay) {
        out.error = '日期偏移未生效（外部注入了固定时钟），已中止';
        break;
      }
      startDay = S.todayStr();
      rollDay(s);
      out.days++;
      var r = devAutoDay(s, opt);
      out.gained += r.gained;
      out.moved = out.moved.concat(r.moved);
      /* 渡劫：条件齐了自动渡（测试台默认行为） */
      var bd = 0;
      while (breakStatus(s).can && bd++ < 3) {
        var b = doBreak(s);
        if (b.ok && b.crossed) out.breaks.push(b.newName);
      }
      if (s.flown) break;
    }
    return out;
  }

  /* 全部成就点亮 / 清空 */
  function devAchieveAll(s) {
    var all = D.STAGE_ACHIEVES.concat(D.ACHIEVES);
    all.forEach(function (a) { if (!s.achieves[a.id]) s.achieves[a.id] = Date.now(); });
    return all.length;
  }
  function devAchieveClear(s) { s.achieves = {}; return true; }

  global.ZWEngine = {
    REALM_START: D.REALM_START,
    REALM_ORDER: D.REALM_ORDER,
    stage: stage, realm: realm, realmKey: realmKey,
    isRealmEnd: isRealmEnd, isLastStage: isLastStage, nextRealmKey: nextRealmKey,
    capToday: capToday, secCapToday: secCapToday, secCapWeek: secCapWeek,
    secLeftToday: secLeftToday, secLeftWeek: secLeftWeek, secRoom: secRoom,
    streakMult: streakMult, nextMult: nextMult,
    attrLevel: attrLevel, attrInto: attrInto, attrTotal: attrTotal, attrBalance: attrBalance, balanceAdvice: balanceAdvice,
    attrCapLevel: attrCapLevel, attrCapPoints: attrCapPoints, attrFx: attrFx, typeBonus: typeBonus,
    addAttrs: addAttrs,
    gfCount: gfCount, gfLevel: gfLevel, gfInfo: gfInfo, gfAdd: gfAdd,
    realmMult: realmMult, qiOf: qiOf,
    sitSec: sitSec, sitState: sitState, clogVal: clogVal, dndState: dndState,
    sitTick: sitTick, standUp: standUp, standBonus: standBonus,
    gainQi: gainQi,
    taskProgress: taskProgress, checkTasks: checkTasks,
    weeklyProgress: weeklyProgress, checkWeekly: checkWeekly,
    isRest: isRest, canRest: canRest, restLeft: restLeft, suggestRest: suggestRest,
    setRest: setRest, cancelRest: cancelRest,
    finishSession: finishSession,
    checkAchieves: checkAchieves, achieveList: achieveList,
    checkUnlocks: checkUnlocks, unlockedGongfu: unlockedGongfu,
    tryAutoAdvance: tryAutoAdvance,
    daysWithStand: daysWithStand, formal30: formal30, totalDays: totalDays,
    trialProgress: trialProgress, breakStatus: breakStatus, doBreak: doBreak, failBreak: failBreak,
    rollDay: rollDay,
    buyItem: buyItem, addWish: addWish, redeemWish: redeemWish, delWish: delWish,
    gongfuList: gongfuList, quickLeft: quickLeft, historyList: historyList,
    isShield: isShield, curve: curve, mapNodes: mapNodes,
    modeMinSec: modeMinSec,
    /* 天机阁 */
    devJumpStage: devJumpStage, devFillQi: devFillQi,
    devMaxAttrs: devMaxAttrs, devMaxAttrsAll: devMaxAttrsAll,
    devUnlockAll: devUnlockAll, devGfAdd: devGfAdd, devGfMax: devGfMax,
    devReadyBreak: devReadyBreak, devMad: devMad,
    devResetToday: devResetToday, devResetRest: devResetRest,
    devAutoDay: devAutoDay, devAdvanceDays: devAdvanceDays,
    devAchieveAll: devAchieveAll, devAchieveClear: devAchieveClear
  };
})(window);
