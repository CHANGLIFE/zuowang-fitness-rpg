/* 坐忘诀 · 存档层（localStorage，数据归用户） */
(function (global) {
  'use strict';

  var KEY = 'zuowang_save_v1';

  function todayStr(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
  }

  function yestStr() {
    var d = new Date();
    d.setDate(d.getDate() - 1);
    return todayStr(d);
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
      sec: 0,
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

  function defaultState() {
    return {
      v: 1,
      createdAt: Date.now(),
      profile: null,
      stage: 0,
      qi: 0,
      totalQi: 0,
      attrs: { po: 0, hai: 0, jin: 0, shen: 0, fa: 0 },
      stones: 0,
      streak: { count: 0, last: null, best: 0 },
      daily: newDaily(),
      history: {},
      stats: { sessions: 0, stands: 0, fullDays: 0, long45: 0, long30: 0, totalSec: 0, minSitDay: null, totalDays: 0 },
      achieves: {},
      items: { tea: 0, shield: 0, array: 0 },
      wish: [],
      story: { log: [], lastMorning: null, greeted: false },
      settings: {
        warn: 40, clog: 45, remind: true, sound: true, notify: false, night: true,
        dndStart: '12:00', dndEnd: '13:30', nightStart: '22:30',
        ai: { on: false, base: '', key: '', model: '' }
      },
      sit: { startTs: Date.now(), lastActive: Date.now(), snoozeUsed: 0, snoozeUntil: 0 },
      trial: { cooldownUntil: 0, tries: 0 },
      flown: false
    };
  }

  function load() {
    try {
      var raw = global.localStorage.getItem(KEY);
      if (!raw) return null;
      var s = JSON.parse(raw);
      if (!s || s.v !== 1) return null;
      // 补齐缺失字段（旧存档兼容）
      var d = defaultState();
      for (var k in d) {
        if (!(k in s)) s[k] = d[k];
      }
      for (var k2 in d.settings) {
        if (!(k2 in s.settings)) s.settings[k2] = d.settings[k2];
      }
      if (!s.settings.ai) s.settings.ai = d.settings.ai;
      if (!s.sit) s.sit = d.sit;
      for (var k3 in d.sit) { if (!(k3 in s.sit)) s.sit[k3] = d.sit[k3]; }
      if (!s.trial) s.trial = d.trial;
      if (!s.daily.logs) s.daily.logs = [];
      if (!s.daily.did) s.daily.did = {};
      return s;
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
    var d = defaultState();
    for (var k in d) { if (!(k in s)) s[k] = d[k]; }
    s.v = 1;
    return s;
  }

  global.ZWStore = {
    KEY: KEY,
    todayStr: todayStr,
    yestStr: yestStr,
    pad: pad,
    newDaily: newDaily,
    defaultState: defaultState,
    load: load,
    save: save,
    clear: clear,
    exportJSON: exportJSON,
    importJSON: importJSON
  };
})(window);
