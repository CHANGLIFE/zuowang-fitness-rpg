/* 坐忘诀 · 存档层（localStorage，数据归用户）
 * v2：境界体系扩为 30 阶，新增功法熟练度、周常、调息日 */
(function (global) {
  'use strict';

  var KEY = 'zuowang_save_v1';   /* key 不变，靠 s.v 判断版本 */
  var VER = 2;

  /* 可注入时钟：模拟与调试用。生产环境不调用，clock 保持 null */
  var clock = null;

  /* 调试用的日期偏移（毫秒）。只有天机阁会写它，正常游玩恒为 0。
   * 存进 localStorage，刷新后模拟日期不丢。 */
  var OFF_KEY = 'zuowang_dev_offset';
  var offset = 0;
  try { offset = +global.localStorage.getItem(OFF_KEY) || 0; } catch (e) { offset = 0; }

  function now() { return clock ? new Date(clock.getTime()) : new Date(Date.now() + offset); }

  function setOffset(ms) {
    offset = +ms || 0;
    try { global.localStorage.setItem(OFF_KEY, String(offset)); } catch (e) {}
    return offset;
  }
  function getOffset() { return offset; }
  function offsetDays() { return Math.round(offset / 86400000); }

  /* 快照：测试前存一份，随时回滚 */
  var SNAP_KEY = 'zuowang_snapshot_v1';
  function snap(s) {
    try { global.localStorage.setItem(SNAP_KEY, JSON.stringify({ at: Date.now(), s: s })); return true; }
    catch (e) { return false; }
  }
  function snapInfo() {
    try {
      var raw = global.localStorage.getItem(SNAP_KEY);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || !o.s) return null;
      return { at: o.at, stage: o.s.stage, name: (global.ZWData.STAGES[o.s.stage] || {}).name || '?', stones: o.s.stones, days: o.s.stats ? o.s.stats.totalDays : 0 };
    } catch (e) { return null; }
  }
  function snapLoad() {
    try {
      var raw = global.localStorage.getItem(SNAP_KEY);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || !o.s) return null;
      return normalize(migrate(o.s));
    } catch (e) { return null; }
  }
  function snapClear() { try { global.localStorage.removeItem(SNAP_KEY); } catch (e) {} }

  function todayStr(d) {
    d = d || now();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function yestStr() {
    var d = now();
    d.setDate(d.getDate() - 1);
    return todayStr(d);
  }

  /* 周一为一周之始，返回 'YYYY-Www' */
  function weekStr(d) {
    d = d ? new Date(d.getTime()) : now();
    var day = (d.getDay() + 6) % 7;           /* 周一=0 */
    d.setDate(d.getDate() - day);
    d.setHours(0, 0, 0, 0);
    return d.getFullYear() + '-W' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function newDaily() {
    return {
      date: todayStr(),
      qi: 0,
      stand: 0,
      clog: 0,
      sitSec: 0,
      maxSitSec: 0,
      sessions: 0,
      formalSec: 0,
      sec: 0,              /* 今日运动总时长（含不计入部分） */
      secCounted: 0,       /* 今日计入灵气的时长 */
      firstDone: false,    /* 首修奖励已发 */
      rest: false,         /* 今日为调息日 */
      restDone: false,     /* 调息已完成 */
      tasks: { morning: false, stand: false, main: false, night: false },
      taskPaid: {},
      quick: {},
      logs: [],
      did: {},
      review: '',
      feel: null,
      used: { tea: false, shield: false, array: false },
      dndCount: 0,
      dndUntil: 0,
      mad: false,
      cleared: 0
    };
  }

  function newWeekly() {
    return { key: weekStr(), stand: 0, formal: 0, rest: 0, sec: 0, paid: {} };
  }

  /* 初始就有的功法（minStage 0）直接记为已解锁。
   * 否则第一次修炼会把它们当成「新解锁」刷一屏，淹没真正的解锁时刻。 */
  function seedUnlocks() {
    var D = global.ZWData;
    var out = {};
    if (D && D.GONGFU) D.GONGFU.forEach(function (g) { if (g.minStage <= 0) out[g.id] = true; });
    return out;
  }

  function defaultState() {
    return {
      v: VER,
      createdAt: Date.now(),
      profile: null,
      stage: 0,
      qi: 0,
      totalQi: 0,
      attrs: { po: 0, hai: 0, jin: 0, shen: 0, fa: 0 },
      stones: 0,
      streak: { count: 0, last: null, best: 0 },
      daily: newDaily(),
      weekly: newWeekly(),
      history: {},
      stats: {
        sessions: 0, stands: 0, fullDays: 0, long45: 0, long30: 0,
        totalSec: 0, minSitDay: null, totalDays: 0,
        restDays: 0, weekDone: 0
      },
      achieves: {},
      unlocked: seedUnlocks(),   /* 已解锁功法表 */
      gf: {},              /* 功法熟练度：id -> 完成次数 */
      rest: { weekKey: weekStr(), used: 0 },
      items: { tea: 0, shield: 0, array: 0 },
      wish: [],
      story: { log: [], lastMorning: null, greeted: false },
      settings: {
        warn: 40, clog: 45, remind: true, sound: true, notify: false, night: true,
        dndStart: '12:00', dndEnd: '13:30', nightStart: '22:30',
        /* 大模型由后端代理。前端不再保存任何密钥、地址、模型名 */
        ai: { on: true }
      },
      /* AI 师尊：偏好、记忆、对话、今日安排、周复盘 */
      shifu: {
        prefs: { availMin: 0, goal: 'sit', preferTime: 'any' },
        mem: [],
        chat: [],
        plan: null,
        reports: [],
        analysis: null,
        backend: { ok: false, ai: false, model: '', at: 0, err: '' },
        cfg: { base: '', model: '', hasKey: false, keyLen: 0, loaded: false, err: '' }
      },
      sit: { startTs: Date.now(), lastActive: Date.now(), snoozeUsed: 0, snoozeUntil: 0, hideUntil: 0 },
      trial: { cooldownUntil: 0, tries: 0 },
      flown: false
    };
  }

  /* v1 → v2 迁移：境界索引含义变了，必须重映射，否则老存档会错位 */
  var V1_STAGE_MAP = {
    0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8,     /* 练气九层不变 */
    9: 9, 10: 10, 11: 11,                                      /* 筑基三层不变 */
    12: 12,                                                     /* 金丹 → 金丹初期 */
    13: 15,                                                     /* 元婴 → 元婴初期 */
    14: 18,                                                     /* 化神 → 化神初期 */
    15: 21,                                                     /* 返虚 → 返虚初期 */
    16: 24,                                                     /* 大乘 → 大乘初期 */
    17: 27                                                      /* 渡劫 → 渡劫初期 */
  };

  function migrate(s) {
    if (s.v === VER) return s;
    var d = defaultState();
    for (var k in d) { if (!(k in s)) s[k] = d[k]; }
    for (var k2 in d.settings) { if (!(k2 in s.settings)) s.settings[k2] = d.settings[k2]; }
    if (!s.settings.ai) s.settings.ai = d.settings.ai;
    if (!s.sit) s.sit = d.sit;
    for (var k3 in d.sit) { if (!(k3 in s.sit)) s.sit[k3] = d.sit[k3]; }
    if (!s.trial) s.trial = d.trial;
    if (!s.daily.logs) s.daily.logs = [];
    if (!s.daily.did) s.daily.did = {};
    if (!s.daily.taskPaid) s.daily.taskPaid = {};
    if (!s.daily.quick) s.daily.quick = {};
    if (!s.daily.used) s.daily.used = d.daily.used;
    if (!s.attrs) s.attrs = d.attrs;
    for (var k4 in d.attrs) { if (!(k4 in s.attrs)) s.attrs[k4] = 0; }
    for (var k5 in d.stats) { if (!(k5 in s.stats)) s.stats[k5] = d.stats[k5]; }
    if (!s.unlocked) s.unlocked = seedUnlocks();

    /* 境界重映射 */
    var old = s.stage || 0;
    var mapped = V1_STAGE_MAP[old];
    s.stage = (mapped === undefined) ? 0 : mapped;
    /* 属性按新上限截断 */
    var capPts = capPointsFor(s.stage);
    for (var a in s.attrs) { if (s.attrs[a] > capPts) s.attrs[a] = capPts; }

    s.v = VER;
    return s;
  }

  /* 该阶位对应的属性点数上限（迁移时用，避免依赖引擎） */
  function capPointsFor(stageIdx) {
    var D = global.ZWData;
    if (!D) return 240;
    var st = D.STAGES[stageIdx] || D.STAGES[0];
    var lv = D.ATTR_CAP_BY_REALM[st.realmKey] || 3;
    return lv * D.ATTR_PER_LEVEL;
  }

  /* 每次读档都过一遍：补齐新字段，抹掉不该留在前端的东西。
   * 不靠版本号升级，是为了不动 v1→v2 那套境界重映射。 */
  function normalize(s) {
    var d = defaultState();
    if (!s.settings) s.settings = d.settings;
    for (var k in d.settings) { if (!(k in s.settings)) s.settings[k] = d.settings[k]; }
    if (!s.settings.ai || typeof s.settings.ai !== 'object') s.settings.ai = { on: true };
    /* 密钥曾经存在浏览器里。现在一律走后台，这里直接抹掉 */
    if ('key' in s.settings.ai) delete s.settings.ai.key;
    if ('base' in s.settings.ai) delete s.settings.ai.base;
    if ('model' in s.settings.ai) delete s.settings.ai.model;
    if (typeof s.settings.ai.on !== 'boolean') s.settings.ai.on = true;

    if (!s.shifu || typeof s.shifu !== 'object') s.shifu = d.shifu;
    for (var k2 in d.shifu) { if (!(k2 in s.shifu)) s.shifu[k2] = d.shifu[k2]; }
    if (!s.shifu.prefs || typeof s.shifu.prefs !== 'object') s.shifu.prefs = d.shifu.prefs;
    for (var k3 in d.shifu.prefs) { if (!(k3 in s.shifu.prefs)) s.shifu.prefs[k3] = d.shifu.prefs[k3]; }
    ['mem', 'chat', 'reports'].forEach(function (a) { if (!Array.isArray(s.shifu[a])) s.shifu[a] = []; });
    if (!s.shifu.backend || typeof s.shifu.backend !== 'object') s.shifu.backend = d.shifu.backend;
    if (!s.shifu.cfg || typeof s.shifu.cfg !== 'object') s.shifu.cfg = d.shifu.cfg;
    for (var k4 in d.shifu.cfg) { if (!(k4 in s.shifu.cfg)) s.shifu.cfg[k4] = d.shifu.cfg[k4]; }
    /* 密钥永远不许落进浏览器存档 */
    if ('key' in s.shifu.cfg) delete s.shifu.cfg.key;
    return s;
  }

  function load() {
    try {
      var raw = global.localStorage.getItem(KEY);
      if (!raw) return null;
      var s = JSON.parse(raw);
      if (!s || typeof s !== 'object' || !('stage' in s)) return null;
      return normalize(migrate(s));
    } catch (e) {
      return null;
    }
  }

  function save(s) {
    try {
      global.localStorage.setItem(KEY, JSON.stringify(s));
      return true;
    } catch (e) {
      return false;
    }
  }

  function clear() {
    try { global.localStorage.removeItem(KEY); } catch (e) {}
  }

  function exportJSON(s) {
    return JSON.stringify(s, null, 2);
  }

  function importJSON(str) {
    var s = JSON.parse(str);
    if (!s || typeof s !== 'object' || !('stage' in s)) {
      throw new Error('不是有效的坐忘诀存档');
    }
    return normalize(migrate(s));
  }

  global.ZWStore = {
    KEY: KEY,
    VER: VER,
    todayStr: todayStr,
    yestStr: yestStr,
    weekStr: weekStr,
    pad: pad,
    now: now,
    setClock: function (d) { clock = d ? new Date(d.getTime()) : null; },
    setOffset: setOffset, getOffset: getOffset, offsetDays: offsetDays,
    snap: snap, snapInfo: snapInfo, snapLoad: snapLoad, snapClear: snapClear,
    newDaily: newDaily,
    newWeekly: newWeekly,
    defaultState: defaultState,
    normalize: normalize,
    load: load,
    save: save,
    clear: clear,
    exportJSON: exportJSON,
    importJSON: importJSON
  };
})(window);
