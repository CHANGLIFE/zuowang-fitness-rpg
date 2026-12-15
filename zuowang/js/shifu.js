/* ============================================================
 * 坐忘诀 · AI 师尊
 *
 * 双轨：
 *   1. 后端有大模型 → 走 /api/shifu（密钥在后端，前端永远拿不到）
 *   2. 后端没有 / 调不通 → 回落本地规则引擎，功能一点不少
 *
 * 边界：只给一般性运动参考。不诊断疾病，不给康复治疗方案，不排高风险训练。
 * ============================================================ */
(function (global) {
  'use strict';

  var D = global.ZWData, E = global.ZWEngine, S = global.ZWStore;

  var API = '/api/shifu';
  var HEALTH = '/api/health';
  var MEM_MAX = 24;
  var CHAT_MAX = 40;
  var REPORT_MAX = 8;

  var GOALS = {
    sit: { name: '缓解久坐', types: ['stretch', 'walk', 'breath'] },
    fat: { name: '减脂塑形', types: ['cardio', 'strength'] },
    muscle: { name: '增肌力量', types: ['strength'] },
    energy: { name: '提升体能', types: ['cardio', 'strength', 'balance'] },
    sleep: { name: '睡得更好', types: ['breath', 'stretch'] },
    focus: { name: '专注精力', types: ['breath', 'balance'] }
  };
  var GOAL_KEYS = ['sit', 'fat', 'muscle', 'energy', 'sleep', 'focus'];
  var TIMES = { any: '不限', morning: '晨间', noon: '午间', evening: '晚间', night: '睡前' };
  var TIME_KEYS = ['any', 'morning', 'noon', 'evening', 'night'];
  var INJURY_NAME = { none: '无', neck: '颈椎或肩背不适', waist: '腰背不适', knee: '膝盖不适', other: '其他或慢病' };
  var SIT_NAME = { lt6: '每天 6 小时以内', '6to9': '每天 6 到 9 小时', gt9: '每天 9 小时以上' };
  var FEEL_NAME = { light: '轻松', ok: '刚好', hard: '偏累' };

  /* ---------- 安全边界 ----------
   * 与后端同一套词表。前端先拦一道，省一次请求，也省一次误答。 */
  var GUARD = [
    /诊断|确诊|什么病|是不是.{0,6}病|疾病|病根/,
    /康复|复健|理疗|治疗|疗程|处方|吃什么药|用药|药物|剂量|打针/,
    /手术|术后|骨折|骨裂|韧带|半月板|椎间盘|腰突|滑脱|关节置换|脱臼/,
    /怀孕|孕期|产后|哺乳|备孕/,
    /心脏|心梗|冠心病|高血压|糖尿病|哮喘|癫痫|甲亢|肾病|肝病|类风湿|痛风|贫血/,
    /胸痛|胸闷|心悸|心慌|晕厥|昏迷|呼吸困难|喘不上|咳血|便血|剧痛|刺痛|麻木|发烧|发热|感染|出血|头晕|眩晕|恶心|呕吐/,
    /疼|痛|酸痛|胀痛|拉伤|扭伤|抽筋|脱力|闪到/,
    /抑郁|焦虑症|双相|精神分裂|进食障碍/,
    /极限|最大重量|1RM|力竭|憋气|高危|高强度间歇|HIIT|冲刺跑|负重深蹲|负重跑|断食|节食减肥|减重手术/
  ];
  var SAFE_REPLY = '此事为师不能妄断。' +
    '疼痛、头晕、胸闷、旧伤、术后、孕期、慢病，都该先问过专业人士。' +
    '修行只为强身，不作诊病，不开方，不排险招。' +
    '今日先歇着，只留呼吸与缓步，一有不适立刻停。';

  function safety(text) {
    var t = String(text || '');
    for (var i = 0; i < GUARD.length; i++) {
      if (GUARD[i].test(t)) return { blocked: true, reply: SAFE_REPLY };
    }
    return { blocked: false, reply: '' };
  }

  /* ---------- 存档 ---------- */
  function defaultShifu() {
    return {
      prefs: { availMin: 0, goal: 'sit', preferTime: 'any' },
      mem: [],
      chat: [],
      plan: null,
      reports: [],
      analysis: null,
      backend: { ok: false, ai: false, model: '', at: 0, err: '' },
      /* 后端模型配置的回显。只有地址、模型名、有没有密钥，密钥本身永远不回来 */
      cfg: { base: '', model: '', hasKey: false, keyLen: 0, loaded: false, err: '' }
    };
  }

  function ensure(s) {
    if (!s.shifu) s.shifu = defaultShifu();
    var d = defaultShifu();
    for (var k in d) { if (!(k in s.shifu)) s.shifu[k] = d[k]; }
    var p = s.shifu.prefs || (s.shifu.prefs = {});
    for (var k2 in d.prefs) { if (!(k2 in p)) p[k2] = d.prefs[k2]; }
    if (GOALS[p.goal] === undefined) p.goal = 'sit';
    if (TIMES[p.preferTime] === undefined) p.preferTime = 'any';
    if (!Array.isArray(s.shifu.mem)) s.shifu.mem = [];
    if (!Array.isArray(s.shifu.chat)) s.shifu.chat = [];
    if (!Array.isArray(s.shifu.reports)) s.shifu.reports = [];
    if (!s.shifu.cfg || typeof s.shifu.cfg !== 'object') s.shifu.cfg = d.cfg;
    for (var k4 in d.cfg) { if (!(k4 in s.shifu.cfg)) s.shifu.cfg[k4] = d.cfg[k4]; }
    /* 保险：万一哪次把密钥写进了存档，读档时直接抹掉 */
    if ('key' in s.shifu.cfg) delete s.shifu.cfg.key;
    return s.shifu;
  }

  /* ---------- 记忆 ---------- */
  function remember(s, k, v, text, src) {
    ensure(s);
    var m = s.shifu.mem;
    for (var i = 0; i < m.length; i++) {
      if (m[i].k === k && m[i].v === v) {
        m[i].t = Date.now();
        m[i].n = (m[i].n || 1) + 1;
        return { added: false, item: m[i] };
      }
    }
    var item = { id: 'm' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), k: k, v: v, text: text, t: Date.now(), src: src || 'rule', n: 1 };
    m.unshift(item);
    if (m.length > MEM_MAX) m.length = MEM_MAX;
    return { added: true, item: item };
  }
  function forget(s, id) {
    ensure(s);
    var before = s.shifu.mem.length;
    s.shifu.mem = s.shifu.mem.filter(function (x) { return x.id !== id; });
    return s.shifu.mem.length < before;
  }
  function memClear(s) { ensure(s); s.shifu.mem = []; }

  function memHas(s, k) {
    ensure(s);
    return s.shifu.mem.filter(function (x) { return x.k === k; });
  }
  function dislikeTypes(s) {
    return memHas(s, 'dislike').map(function (x) { return x.v; });
  }
  function likeTypes(s) {
    return memHas(s, 'like').map(function (x) { return x.v; });
  }

  /* 从一句话里抽习惯与偏好 */
  var TYPE_WORDS = {
    '拉伸': 'stretch', '瑜伽': 'stretch', '体态': 'stretch',
    '走路': 'walk', '散步': 'walk', '走动': 'walk',
    '快走': 'cardio', '跑步': 'cardio', '有氧': 'cardio', '跳绳': 'cardio', '爬楼': 'cardio', '骑车': 'cardio', '游泳': 'cardio',
    '力量': 'strength', '俯卧撑': 'strength', '深蹲': 'strength', '臀桥': 'strength', '平板支撑': 'strength',
    '呼吸': 'breath', '吐纳': 'breath', '冥想': 'breath',
    '平衡': 'balance', '球类': 'balance'
  };
  var TYPE_LABEL = {};
  Object.keys(TYPE_WORDS).forEach(function (w) {
    var t = TYPE_WORDS[w];
    if (!TYPE_LABEL[t]) TYPE_LABEL[t] = w;
  });

  function extractMemory(s, text) {
    var t = String(text || '');
    if (!t) return [];
    var out = [];

    var m = /每天(?:只有|能|可以|大概)?\s*(\d{1,3})\s*分钟/.exec(t);
    if (m) out.push({ k: 'avail', v: m[1], text: '每天约有 ' + m[1] + ' 分钟可用' });

    m = /(早上|清晨|晨间|上午|中午|午休|下午|傍晚|晚上|睡前|夜里)/.exec(t);
    if (m) out.push({ k: 'time', v: m[1], text: '常在「' + m[1] + '」修炼' });

    m = /(每天|隔天|一周\s*[一二三四五六七\d]\s*天|每周\s*[一二三四五六七\d]\s*次)/.exec(t);
    if (m) out.push({ k: 'freq', v: m[1].replace(/\s+/g, ''), text: '节奏：' + m[1].replace(/\s+/g, '') });

    Object.keys(TYPE_WORDS).forEach(function (w) {
      var idx = t.indexOf(w);
      if (idx < 0) return;
      var before = t.slice(Math.max(0, idx - 8), idx);
      var neg = /(不想|不喜欢|讨厌|别给|不要|懒得)/.test(before);
      var type = TYPE_WORDS[w];
      out.push({
        k: neg ? 'dislike' : 'like',
        v: type,
        text: (neg ? '不想练' : '偏好') + '「' + w + '」'
      });
    });

    m = /(减脂|减肥|瘦下来|增肌|长肌肉|缓解久坐|肩颈|腰背|体能|睡眠|失眠|精力|专注)/.exec(t);
    if (m) {
      var g = /减脂|减肥|瘦/.test(m[1]) ? 'fat' : (/增肌|长肌肉/.test(m[1]) ? 'muscle' : (/睡眠|失眠/.test(m[1]) ? 'sleep' : (/精力|专注/.test(m[1]) ? 'focus' : (/体能/.test(m[1]) ? 'energy' : 'sit'))));
      out.push({ k: 'goal', v: g, text: '在意：' + m[1] });
    }

    m = /(太累|太简单|轻松|吃力|太难|跟不上|强度)/.exec(t);
    if (m) out.push({ k: 'intensity', v: m[1], text: '强度反馈：' + m[1] });

    m = /(膝盖|腰|颈椎|肩|手腕|脚踝|旧伤)[^，。,.]{0,4}(疼|痛|不适|不舒服|有伤)/.exec(t);
    if (m) out.push({ k: 'injury', v: m[1], text: '提到「' + m[1] + '」不适' });

    var saved = [];
    out.forEach(function (o) {
      var r = remember(s, o.k, o.v, o.text, 'rule');
      if (r.added) saved.push(r.item);
    });

    /* 抽到的目标与时长直接落到偏好里，下次排课就用上 */
    var p = ensure(s).prefs;
    out.forEach(function (o) {
      if (o.k === 'goal') p.goal = o.v;
      if (o.k === 'avail') p.availMin = Math.max(5, Math.min(120, +o.v));
    });
    return saved;
  }

  /* ---------- 历史 ---------- */
  function dayRec(s, key) {
    if (key === s.daily.date) {
      return {
        qi: s.daily.qi, stand: s.daily.stand, clog: s.daily.clog, sitSec: s.daily.sitSec,
        maxSitSec: s.daily.maxSitSec, sessions: s.daily.sessions, sec: s.daily.sec,
        done: s.daily.doneCount || 0, full: !!s.daily.fullPaid, feel: s.daily.feel,
        review: s.daily.review || '', rest: !!s.daily.rest, restDone: !!s.daily.restDone, today: true
      };
    }
    return s.history[key] || null;
  }

  function dateKey(d) { return S.todayStr(d); }

  /* 近 N 日（含今天）的统计 */
  function recent(s, days) {
    var now = S.now();
    var list = [];
    for (var i = days - 1; i >= 0; i--) {
      var d = new Date(now.getTime() - i * 86400000);
      var key = dateKey(d);
      var h = dayRec(s, key);
      list.push({ key: key, h: h });
    }
    return summarize(list);
  }

  function summarize(list) {
    var st = {
      days: list.length, activeDays: 0, totalSec: 0, stand: 0, clog: 0, sessions: 0,
      formalDays: 0, restDays: 0, fullDays: 0, maxSitMin: 0, qi: 0, gapMax: 0, doneSum: 0, withRec: 0
    };
    var gap = 0;
    list.forEach(function (x) {
      var h = x.h;
      if (!h) { gap++; if (gap > st.gapMax) st.gapMax = gap; return; }
      gap = 0;
      st.totalSec += h.sec || 0;
      st.stand += h.stand || 0;
      st.clog += h.clog || 0;
      st.sessions += h.sessions || 0;
      st.qi += h.qi || 0;
      st.doneSum += h.done || 0;
      if (h.review) st.withRec++;
      if ((h.sec || 0) >= 300 || (h.sessions || 0) > 0) st.activeDays++;
      if ((h.sec || 0) >= 1200) st.formalDays++;
      if (h.rest) st.restDays++;
      if (h.full) st.fullDays++;
      var ms = Math.round((h.maxSitSec || 0) / 60);
      if (ms > st.maxSitMin) st.maxSitMin = ms;
    });
    st.avgSec = st.activeDays ? Math.round(st.totalSec / st.activeDays) : 0;
    st.rate = st.days ? Math.round(st.activeDays / st.days * 100) : 0;
    return st;
  }

  /* 本周（周一至今）与上周同期 */
  function weekStats(s) {
    var now = S.now();
    var dow = (now.getDay() + 6) % 7;              /* 周一 = 0 */
    var mon = new Date(now.getTime() - dow * 86400000);
    var cur = [], prev = [];
    for (var i = 0; i <= dow; i++) {
      var d1 = new Date(mon.getTime() + i * 86400000);
      cur.push({ key: dateKey(d1), h: dayRec(s, dateKey(d1)) });
      var d2 = new Date(mon.getTime() - 7 * 86400000 + i * 86400000);
      prev.push({ key: dateKey(d2), h: dayRec(s, dateKey(d2)) });
    }
    return { cur: summarize(cur), prev: summarize(prev), weekKey: S.weekStr(now), dow: dow + 1 };
  }

  /* ---------- 上下文（发给后端，也给本地引擎用） ---------- */
  function context(s) {
    ensure(s);
    var p = s.shifu.prefs;
    var mode = (s.profile && s.profile.mode) || 'sanxiu';
    var inj = (s.profile && s.profile.injury) || 'none';
    var bal = E.balanceAdvice(s);
    var rec = recent(s, 14);
    var w = weekStats(s);
    var tasks = E.taskProgress(s).map(function (t) { return t.name + (t.done ? '已成' : '未成'); }).join('、');
    var attrs = D.ATTRS.map(function (a) { return a.name + ' ' + (s.attrs[a.key] || 0); }).join('，');
    var top = Object.keys(s.gf || {}).map(function (id) {
      var g = D.GONGFU.filter(function (x) { return x.id === id; })[0];
      return g ? { name: g.name, n: s.gf[id] } : null;
    }).filter(Boolean).sort(function (a, b) { return b.n - a.n; }).slice(0, 4);

    return {
      name: (s.profile && s.profile.name) || '无名修士',
      stage: E.stage(s).name,
      realm: E.realm(s).name,
      mode: mode,
      modeName: D.TIER_MODE[mode].name + '（主修 ' + D.TIER_MODE[mode].min + ' 分钟）',
      goal: p.goal,
      goalName: GOALS[p.goal].name,
      availMin: p.availMin || 0,
      preferTime: p.preferTime,
      preferTimeName: TIMES[p.preferTime],
      streak: s.streak.count,
      bestStreak: s.streak.best || 0,
      injury: inj,
      injuryName: INJURY_NAME[inj] || inj,
      sitName: SIT_NAME[(s.profile && s.profile.sit) || '6to9'],
      today: {
        qi: s.daily.qi, cap: E.capToday(s),
        min: Math.floor((s.daily.sec || 0) / 60),
        leftMin: Math.floor(E.secRoom(s) / 60),
        sessions: s.daily.sessions, stand: s.daily.stand, clog: s.daily.clog,
        sitMin: Math.floor(E.sitSec(s) / 60),
        rest: !!s.daily.rest, mad: !!s.daily.mad,
        tasks: tasks,
        review: s.daily.review || '',
        feelName: s.daily.feel ? (FEEL_NAME[s.daily.feel] || '') : ''
      },
      week: {
        leftMin: Math.floor(E.secLeftWeek(s) / 60),
        stand: (s.weekly && s.weekly.stand) || 0,
        formal: (s.weekly && s.weekly.formal) || 0,
        rest: (s.weekly && s.weekly.rest) || 0,
        restLeft: E.restLeft(s)
      },
      attrs: attrs,
      weak: bal ? (bal.name + ' 偏弱（' + bal.min + ' / ' + bal.max + '），宜练：' + bal.feed) : '五行均衡',
      topGf: top.length ? top.map(function (x) { return x.name + '×' + x.n; }).join('、') : '尚无',
      recent: {
        days: rec.days,
        text: '修行 ' + rec.activeDays + ' 日，共 ' + Math.floor(rec.totalSec / 60) + ' 分钟，起身 ' + rec.stand +
          ' 次，淤塞 ' + rec.clog + ' 次，最长一坐 ' + rec.maxSitMin + ' 分钟'
      },
      mem: s.shifu.mem.slice(0, 12).map(function (m) { return m.text; }),
      plan: planLimits(s)
    };
  }

  /* 排课用的硬约束：后端据此校验模型给的任务，前端也据此兜底 */
  function planLimits(s) {
    var cands = candidates(s);
    var avoid = {};
    D.GONGFU.forEach(function (g) { if (contra(s, g) || cands.every(function (c) { return c.id !== g.id; })) avoid[g.id] = true; });
    var names = {};
    D.GONGFU.forEach(function (g) { names[g.id] = g.name; });
    return {
      roomSec: E.secRoom(s),
      singleSec: D.LIMIT.singleSec,
      unlockedIds: cands.map(function (g) { return g.id; }),
      avoidIds: Object.keys(avoid),
      names: names,
      brief: cands.slice(0, 14).map(function (g) {
        return g.id + '=' + g.name + '(' + D.TYPE_NAME[g.type] + ',' + Math.floor(g.dur / 60) + '分)';
      }).join('；')
    };
  }

  /* ---------- 禁忌与候选 ---------- */
  function contra(s, g) {
    var inj = (s.profile && s.profile.injury) || 'none';
    if (inj === 'knee' && (g.id === 'zhenyue' || g.id === 'qingyuan' || g.id === 'hubu')) return '膝盖不适，避屈膝跳跃';
    if (inj === 'waist' && (g.id === 'tieban' || g.id === 'zhenyue' || g.id === 'jingang')) return '腰背不适，避大负重';
    if (inj === 'neck' && (g.id === 'fuan' || g.id === 'fuhu')) return '颈椎不适，避仰头';
    return '';
  }

  /* 用户自己说过哪里不适：力量与有氧先不排 */
  function memInjury(s) { return memHas(s, 'injury').length > 0; }

  function candidates(s) {
    var inj = (s.profile && s.profile.injury) || 'none';
    var hurt = memInjury(s);
    var dislike = dislikeTypes(s);
    return D.GONGFU.filter(function (g) {
      if (g.minStage > s.stage) return false;
      if (contra(s, g)) return false;
      if (inj === 'other' && (g.type === 'strength' || g.type === 'cardio')) return false;
      if (hurt && (g.type === 'strength' || g.type === 'cardio')) return false;
      if (dislike.indexOf(g.type) >= 0) return false;
      return true;
    });
  }

  /* ---------- 本地排课 ---------- */
  function localPlan(s, opt) {
    opt = opt || {};
    ensure(s);
    var p = s.shifu.prefs;
    var mode = (s.profile && s.profile.mode) || 'sanxiu';
    var room = E.secRoom(s);
    var capLeft = E.capToday(s) - s.daily.qi;
    var basis = [];

    if (s.daily.mad) {
      return { items: [], totalSec: 0, note: '今日已走火入魔，灵气归零。什么都别练，明日再来。', basis: ['今日收益已归零'], src: 'local', empty: true };
    }
    if (capLeft <= 0) {
      return { items: [], totalSec: 0, note: '今日气海已满。起身走走就好，不必再练。', basis: ['气海已满'], src: 'local', empty: true };
    }
    if (room < 60) {
      return { items: [], totalSec: 0, note: '今日可计入的运动时长已用尽。歇着，明日再修。', basis: ['今日或本周时长已到上限'], src: 'local', empty: true };
    }

    var target = D.TIER_MODE[mode].min * 60;
    if (p.availMin > 0) { target = Math.min(target, p.availMin * 60); basis.push('每日可用 ' + p.availMin + ' 分钟'); }
    if (opt.targetSec) { target = opt.targetSec; }
    target = Math.min(target, room);

    var only = opt.onlyTypes || null;
    var cands = candidates(s);
    if (only) {
      var filtered = cands.filter(function (g) { return only.indexOf(g.type) >= 0; });
      if (filtered.length) cands = filtered;
    }

    /* 先排单次修炼，再按功法合并成「几遍」，这样能凑满目标时长 */
    var sess = [];
    var reps = {};
    var distinct = {};
    function distinctCount() { return Object.keys(distinct).length; }
    function total() { return sess.reduce(function (a, b) { return a + b.sec; }, 0); }
    function add(g, sec, why) {
      if (!g) return false;
      sec = Math.min(sec, room - total());
      if (sec < 60) return false;
      sess.push({ id: g.id, name: g.name, sec: sec, why: why, type: g.type });
      reps[g.id] = (reps[g.id] || 0) + 1;
      distinct[g.id] = true;
      return true;
    }
    function pickBy(pred) {
      var list = cands.filter(function (g) { return !reps[g.id] && pred(g); });
      list.sort(function (a, b) { return a.dur - b.dur; });
      return list[0] || null;
    }

    /* 1. 久坐已淤塞：先疏通 */
    if (E.sitState(s) === 'clog') {
      var walkG = pickBy(function (g) { return g.type === 'walk' || g.type === 'stretch'; });
      if (add(walkG, walkG ? walkG.dur : 60, '久坐已淤塞，先疏通')) basis.push('当前久坐淤塞');
    }

    /* 2. 补功课缺口 */
    if (!s.daily.tasks.morning) {
      var br = pickBy(function (g) { return g.type === 'breath'; });
      if (add(br, br ? br.dur : 180, '晨间吐纳未做，先补上')) basis.push('补晨课');
    }
    if (!s.daily.tasks.night && !s.daily.did.stretch) {
      var st = pickBy(function (g) { return g.type === 'stretch'; });
      if (add(st, st ? st.dur : 120, '睡前收功还差一次拉伸')) basis.push('补睡前拉伸');
    }

    /* 3. 主修：按目标、最弱项、偏好打分，凑到目标时长 */
    var bal = E.balanceAdvice(s);
    var goalTypes = GOALS[p.goal].types;
    var likes = likeTypes(s);
    function feeds(g, attrKey) {
      return Object.keys(g.attrs || {}).indexOf(attrKey) >= 0;
    }
    function score(g) {
      var sc = 0;
      if (bal && feeds(g, bal.key)) sc += 3;
      if (goalTypes.indexOf(g.type) >= 0) sc += 2;
      if (likes.indexOf(g.type) >= 0) sc += 2;
      if (reps[g.id]) sc -= 2 * reps[g.id];
      var sameType = sess.filter(function (it) { return it.type === g.type; }).length;
      sc -= sameType;
      return sc;
    }
    function whyOf(g) {
      if (bal && feeds(g, bal.key)) return '补' + bal.name + '，五行偏弱';
      if (goalTypes.indexOf(g.type) >= 0) return '合「' + GOALS[p.goal].name + '」之目标';
      if (likes.indexOf(g.type) >= 0) return '你偏好的那类';
      return D.TYPE_NAME[g.type] + '，换个花样';
    }

    var guard = 0;
    while (total() < target - 60 && sess.length < 12 && guard++ < 40) {
      var left = Math.min(target, room) - total();
      /* 最多排 6 门不同的功法，其余靠加遍数凑时长，界面上不至于一长串 */
      var usable = cands.filter(function (g) {
        return (reps[g.id] || 0) < 3 && (distinct[g.id] || distinctCount() < 6);
      });
      var pool = usable.filter(function (g) { return g.dur <= left; });
      if (!pool.length) pool = usable;
      if (!pool.length) break;
      pool.sort(function (a, b) { return score(b) - score(a) || a.dur - b.dur; });
      if (!add(pool[0], Math.min(pool[0].dur, left), whyOf(pool[0]))) break;
    }

    if (bal) basis.push('补最弱的' + bal.name);
    basis.push('目标「' + GOALS[p.goal].name + '」');
    if (p.preferTime !== 'any') basis.push('宜在' + TIMES[p.preferTime]);
    basis.push('今日还剩 ' + Math.floor(room / 60) + ' 分钟额度');

    var restSuggest = false;
    if (s.daily.rest) basis.unshift('今日调息，只排轻量');
    else if (opt.restSuggest || E.suggestRest(s)) restSuggest = true;

    /* 合并：同一门功法练几遍写成一行 */
    var items = [];
    var idx = {};
    sess.forEach(function (it) {
      if (idx[it.id] === undefined) {
        idx[it.id] = items.length;
        items.push({ id: it.id, name: it.name, sec: 0, reps: 0, why: it.why, type: it.type });
      }
      var row = items[idx[it.id]];
      row.sec += it.sec;
      row.reps += 1;
    });

    var note = s.daily.rest
      ? '今日调息。功课不考核，连击不断。轻量走一走就好。'
      : (items.length ? '今日功课已排好。做完就收，不许加练。' : '今日额度不够排课，起身走走便是修行。');

    return {
      items: items,
      totalSec: total(),
      note: note,
      basis: basis,
      restSuggest: restSuggest,
      src: 'local',
      empty: items.length === 0
    };
  }

  /* 模型给的任务也要过一遍本地硬约束，不信外部输入 */
  function sanitizePlan(s, items) {
    ensure(s);
    var cands = candidates(s);
    var ok = {};
    cands.forEach(function (g) { ok[g.id] = g; });
    var room = E.secRoom(s);
    var out = [];
    var seen = {};
    (items || []).forEach(function (it) {
      if (!it || !ok[it.id] || seen[it.id]) return;
      var g = ok[it.id];
      var sec = Math.round(+it.sec || 0);
      if (!(sec > 0) || room < 60) return;
      sec = Math.min(sec, room, g.dur * 4);
      if (sec < 60) return;
      seen[it.id] = true;
      room -= sec;
      out.push({
        id: it.id, name: g.name, sec: sec,
        reps: Math.max(1, Math.round(sec / g.dur)),
        why: String(it.why || '').slice(0, 30), type: g.type
      });
    });
    return out;
  }

  /* ---------- 按反馈调整 ---------- */
  function localAdjust(s, text) {
    var t = String(text || '');
    var g = safety(t);
    if (g.blocked) return { reply: g.reply, blocked: true, plan: null };

    var p = ensure(s).prefs;
    var mode = (s.profile && s.profile.mode) || 'sanxiu';
    var base = p.availMin > 0 ? p.availMin * 60 : D.TIER_MODE[mode].min * 60;
    var plan = null, reply = '';

    if (/(累|疲惫|没劲|困|不想动|想歇|乏力|没状态)/.test(t)) {
      var light = Math.max(180, Math.round(base * 0.4 / 60) * 60);
      plan = localPlan(s, { targetSec: light, onlyTypes: ['breath', 'stretch', 'walk'], restSuggest: true });
      reply = '听得出你累了。修行不必硬撑。' +
        '今日只留呼吸、拉伸与缓步，凑满 ' + Math.floor(light / 60) + ' 分钟就算成。' +
        (E.canRest(s) ? '若实在不想动，就把今天设成调息日，连击不会断。' : '连着练了几天，也该松一松。');
    } else if (/(\d{1,3})\s*分钟/.test(t)) {
      var m = /(\d{1,3})\s*分钟/.exec(t);
      var sec = Math.max(3, Math.min(120, +m[1])) * 60;
      plan = localPlan(s, { targetSec: sec });
      reply = '时间紧就按紧的来。今日排 ' + Math.floor(sec / 60) + ' 分钟，' +
        '挑最省事的那几门，做完就收。';
    } else if (/(太简单|轻松|不够|加量|加练|太轻)/.test(t)) {
      var up = Math.min(Math.round(base * 1.3 / 60) * 60, E.secRoom(s), D.LIMIT.singleSec);
      plan = localPlan(s, { targetSec: up });
      reply = '嫌轻就加一点。今日排到 ' + Math.floor(up / 60) + ' 分钟。' +
        '但每日与每周的上限不动，加到头就该停。';
    } else if (/(太难|吃力|跟不上|喘|太重)/.test(t)) {
      var down = Math.max(180, Math.round(base * 0.6 / 60) * 60);
      plan = localPlan(s, { targetSec: down, onlyTypes: ['breath', 'stretch', 'walk'] });
      reply = '吃力就降一档。今日只排低强度的呼吸、拉伸与缓步，' +
        '凑满 ' + Math.floor(down / 60) + ' 分钟。慢一点不丢人。';
    } else if (/(今天算了|不练了|想休息|休息一天)/.test(t)) {
      plan = localPlan(s, { targetSec: 180, onlyTypes: ['breath', 'walk'], restSuggest: true });
      reply = E.canRest(s) ? '那就歇。今日设为调息日，功课不考核，连击不断。' : '今日调息额度已用完。少做一点，三分钟龟息功也算数。';
    } else {
      plan = localPlan(s);
      reply = plan.empty ? plan.note : '已按你的话重排今日功课。' + plan.note;
    }
    return { reply: reply, blocked: false, plan: plan };
  }

  /* ---------- 历史分析 ---------- */
  function localAnalyze(s, days) {
    days = days || 30;
    var r = recent(s, days);
    var bal = E.balanceAdvice(s);
    var lines = [];
    lines.push('近 ' + r.days + ' 日，你修满 ' + r.activeDays + ' 日，共 ' + Math.floor(r.totalSec / 60) + ' 分钟。');
    if (r.activeDays) lines.push('动起来的日子，日均 ' + Math.floor(r.avgSec / 60) + ' 分钟。');
    lines.push('起身 ' + r.stand + ' 次，淤塞 ' + r.clog + ' 次，最长一坐 ' + r.maxSitMin + ' 分钟。');
    if (r.restDays) lines.push('其中调息 ' + r.restDays + ' 日。');
    if (r.gapMax >= 2) lines.push('最长断档 ' + r.gapMax + ' 日。');

    var advice = '';
    if (r.clog >= r.days) advice = '最该改的是久坐。把提醒调到 35 分钟，到点就起身，比多练十分钟有用。';
    else if (r.rate < 50) advice = '最该改的是频率。先保证每天三分钟龟息功，稳住了再谈时长。';
    else if (r.maxSitMin >= 90) advice = '一坐太久。设个 40 分钟的提醒，起身一分钟，经脉就通了。';
    else if (bal) advice = '五行偏了。' + bal.name + '最弱，多排「' + bal.feed + '」这一路。';
    else if (r.formalDays * 2 < r.activeDays) advice = '单次偏短。挑两天做满 20 分钟以上，正式修炼的收益更稳。';
    else advice = '节奏稳。保持就好，想再进一步可以升一档强度。';

    lines.push(advice);
    return {
      text: lines.join(''),
      data: r,
      advice: advice
    };
  }

  /* ---------- 每周复盘 ---------- */
  function localWeekly(s) {
    var w = weekStats(s);
    var c = w.cur, p = w.prev;
    var wp = E.weeklyProgress(s);
    var lines = [];

    lines.push('本周至今 ' + w.dow + ' 日，修满 ' + c.activeDays + ' 日，共 ' + Math.floor(c.totalSec / 60) + ' 分钟。');
    var diff = Math.floor((c.totalSec - p.totalSec) / 60);
    if (p.days) {
      if (diff > 0) lines.push('比上周同期多 ' + diff + ' 分钟。');
      else if (diff < 0) lines.push('比上周同期少 ' + Math.abs(diff) + ' 分钟。');
      else lines.push('与上周同期持平。');
    }
    lines.push('起身 ' + c.stand + ' 次，淤塞 ' + c.clog + ' 次' + (c.restDays ? '，调息 ' + c.restDays + ' 日' : '') + '。');

    var done = wp.filter(function (x) { return x.ok; }).length;
    lines.push('周常已成 ' + done + ' / ' + wp.length + ' 项。');

    var good = '';
    if (c.activeDays >= Math.min(5, w.dow)) good = '该夸一句：出功的日子够密。';
    else if (c.stand >= 10) good = '该夸一句：起身疏经做得勤。';
    else if (c.restDays > 0) good = '该夸一句：知道歇，连击才没断。';
    else good = '该夸一句：这一周你没散。';
    lines.push(good);

    var fix = '';
    if (c.clog >= 5) fix = '下周改一处：久坐到点就起身，别等淤塞。';
    else if (c.activeDays < Math.ceil(w.dow / 2)) fix = '下周改一处：先把每天三分钟龟息功守住。';
    else if (c.formalDays < 2) fix = '下周改一处：挑两天做满 20 分钟以上。';
    else if (c.maxSitMin >= 90) fix = '下周改一处：单次久坐别超过 60 分钟。';
    else fix = '下周改一处：给主修留个固定时段，到点就开练。';
    lines.push(fix);

    var next = '';
    if (c.activeDays >= 5 && c.formalDays >= 3 && (s.profile.mode === 'sanxiu')) next = '下周可以试着升到苦修，主修 30 分钟。';
    else if (c.restDays === 0 && s.streak.count >= 6) next = '下周挑一天调息，歇一歇反而走得更远。';
    else next = '下周照这个节奏走，别加量。';
    lines.push(next);

    return {
      text: lines.join(''),
      data: { cur: c, prev: p, weekly: wp, weekKey: w.weekKey }
    };
  }

  /* ---------- 本地意图识别（对话） ---------- */
  function localChat(s, text) {
    var t = String(text || '');
    var g = safety(t);
    if (g.blocked) return { text: g.reply, blocked: true };

    if (/(今天|今日).{0,6}(练什么|修什么|干什么|安排|计划)|排.{0,4}(课|任务)|练什么好/.test(t)) {
      var pl = localPlan(s);
      return {
        text: pl.empty ? pl.note : '今日功课：' + pl.items.map(function (i) { return i.name + ' ' + Math.floor(i.sec / 60) + ' 分'; }).join('、') + '。' + pl.note,
        plan: pl
      };
    }
    if (/(历史|记录|分析|看看我|统计|近.{0,4}日)/.test(t)) {
      var an = localAnalyze(s, 30);
      return { text: an.text, analysis: an };
    }
    if (/(周报|复盘|总结|这一周|本周)/.test(t)) {
      var wk = localWeekly(s);
      return { text: wk.text, report: wk };
    }
    if (/(累|没时间|太简单|太难|不想动|想歇|吃力|轻松|今天算了|不练了|\d{1,3}\s*分钟)/.test(t)) {
      var ad = localAdjust(s, t);
      return { text: ad.reply, plan: ad.plan, blocked: ad.blocked };
    }

    var c = context(s);
    var bits = [];
    bits.push('你如今是' + c.stage + '，道心 ' + c.streak + ' 天。');
    if (c.today.leftMin > 0) bits.push('今日还剩 ' + c.today.leftMin + ' 分钟额度。');
    else bits.push('今日额度已尽，该歇了。');
    if (s.shifu.mem.length) bits.push('为师记得：' + s.shifu.mem.slice(0, 2).map(function (m) { return m.text; }).join('，') + '。');
    bits.push('想排课就说「今天练什么」，想看账就说「分析历史」。');
    return { text: bits.join('') };
  }

  function localTask(s, task, opt) {
    opt = opt || {};
    switch (task) {
      case 'plan': {
        var pl = localPlan(s, opt);
        return { text: pl.note, data: { items: pl.items, note: pl.note, basis: pl.basis, restSuggest: pl.restSuggest }, plan: pl };
      }
      case 'adjust': {
        var ad = localAdjust(s, opt.text || '');
        return { text: ad.reply, data: ad.plan ? { items: ad.plan.items, note: ad.plan.note, basis: ad.plan.basis, restSuggest: ad.plan.restSuggest } : null, plan: ad.plan, blocked: ad.blocked };
      }
      case 'analyze': {
        var an = localAnalyze(s, opt.days || 30);
        return { text: an.text, data: an.data, analysis: an };
      }
      case 'weekly': {
        var wk = localWeekly(s);
        return { text: wk.text, data: wk.data, report: wk };
      }
      default: {
        var ch = localChat(s, opt.text || '');
        return { text: ch.text, plan: ch.plan, analysis: ch.analysis, report: ch.report, blocked: ch.blocked };
      }
    }
  }

  /* ---------- 模型配置 ----------
   * 密钥从前端写到本机后端，后端落进 server/.env。
   * 前端不保存、不回显、不进存档：提交完就把输入框清空。 */
  var CONFIG = '/api/config';

  function cfgGet() {
    return fetch(CONFIG, { method: 'GET', headers: { 'X-ZW-Config': '1' }, cache: 'no-store' })
      .then(function (r) {
        return r.json().catch(function () { throw new Error('HTTP ' + r.status); });
      }).then(function (j) {
        if (!j || !j.ok) throw new Error((j && j.msg) || ('HTTP 读取失败'));
        return j;
      });
  }

  /* patch 里只有 base / model / key / clearKey。key 留空表示不改 */
  function cfgSet(patch) {
    return fetch(CONFIG, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-ZW-Config': '1' },
      body: JSON.stringify(patch || {})
    }).then(function (r) {
      return r.json().catch(function () { throw new Error('HTTP ' + r.status); });
    }).then(function (j) {
      if (!j || !j.ok) throw new Error((j && j.msg) || ('HTTP ' + j));
      resetProbe();
      return j;
    });
  }

  /* 读一次后端配置，回显到设置页 */
  function cfgLoad(s) {
    ensure(s);
    return cfgGet().then(function (j) {
      s.shifu.cfg = {
        base: j.base || '', model: j.model || '',
        hasKey: !!j.hasKey, keyLen: +j.keyLen || 0,
        loaded: true, err: ''
      };
      return s.shifu.cfg;
    }).catch(function (e) {
      s.shifu.cfg = { base: '', model: '', hasKey: false, keyLen: 0, loaded: true, err: String(e && e.message || e) };
      return s.shifu.cfg;
    });
  }

  /* 提交配置。成功后重新探一次后端，状态立刻刷新 */
  function cfgSave(s, patch) {
    ensure(s);
    return cfgSet(patch).then(function (j) {
      s.shifu.cfg = {
        base: j.base || '', model: j.model || '',
        hasKey: !!j.hasKey, keyLen: +j.keyLen || 0,
        loaded: true, err: ''
      };
      return probe(s).then(function () { return s.shifu.cfg; });
    });
  }

  /* ---------- 后端调用 ---------- */
  function ping(s) {
    ensure(s);
    /* 先用一次 HEAD 看这个页面是不是后端托管的：后端会在静态资源上带标记头。
     * 纯静态托管（或者直接双击打开）时这一步不会报错，也就不会去撞 /api 的 404，
     * 控制台保持干净。 */
    var self = (typeof global.location !== 'undefined' && global.location.pathname) || '/';
    return fetch(self, { method: 'HEAD', cache: 'no-store' }).then(function (r) {
      var tag = (r.headers && r.headers.get) ? r.headers.get('x-zw-backend') : null;
      if (tag !== 'shifu-1') throw new Error('当前不是后端托管');
      return fetch(HEALTH, { method: 'GET' });
    }).then(function (r) { return r.json(); }).then(function (j) {
      s.shifu.backend = { ok: !!(j && j.ok), ai: !!(j && j.ai), model: (j && j.model) || '', at: Date.now(), err: '' };
      return s.shifu.backend;
    }).catch(function (e) {
      s.shifu.backend = { ok: false, ai: false, model: '', at: Date.now(), err: String(e && e.message || e) };
      return s.shifu.backend;
    });
  }

  /* 探测结果缓存一份，失败不缓存（下次再试）。
   * 说书人和师尊都先问它一句，后端没配模型时就不必白跑请求。 */
  var probeP = null;
  function probe(s) {
    ensure(s);
    if (!probeP) {
      probeP = ping(s).then(function (b) {
        if (!b.ok) probeP = null;
        return b;
      }, function (e) { probeP = null; throw e; });
    }
    return probeP;
  }
  function resetProbe() { probeP = null; }

  /* 统一入口。永远返回 Promise，永远有可用结果 */
  function ask(s, task, opt) {
    opt = opt || {};
    ensure(s);
    var text = String(opt.text || '');

    var g = safety(text);
    if (g.blocked) {
      return Promise.resolve({ text: g.reply, src: 'guard', blocked: true, data: null });
    }

    var ctx = context(s);
    var body = { task: task, text: text, context: ctx, chat: s.shifu.chat.slice(-6) };

    return probe(s).then(function (bk) {
      if (!bk.ok) throw new Error(bk.err || '后端没接上');
      if (!bk.ai) throw new Error('后端未配置模型');
      return fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
    }).then(function (r) {
      return r.json().catch(function () { throw new Error('HTTP ' + r.status); }).then(function (j) {
        if (!r.ok || !j || !j.ok) throw new Error((j && j.msg) || ('HTTP ' + r.status));
        return j;
      });
    }).then(function (j) {
      if (j.blocked) return { text: j.text, src: 'guard', blocked: true, data: null };

      if (task === 'plan') {
        var items = sanitizePlan(s, (j.data && j.data.items) || []);
        if (!items.length) throw new Error('模型给的任务没通过本地校验');
        var pl = localPlan(s);
        return {
          text: j.text,
          src: 'ai',
          data: { items: items, note: j.text, basis: pl.basis, restSuggest: pl.restSuggest }
        };
      }
      if (task === 'adjust') {
        /* 调整只信文字，具体任务仍由本地按硬约束重排 */
        var lp = localAdjust(s, text);
        return {
          text: j.text || lp.reply,
          src: 'ai',
          data: lp.plan ? { items: lp.plan.items, note: lp.plan.note, basis: lp.plan.basis, restSuggest: lp.plan.restSuggest } : null
        };
      }
      return { text: j.text, src: 'ai', data: j.data || null };
    }).catch(function (err) {
      var loc = localTask(s, task, opt);
      loc.src = 'local';
      loc.error = String(err && err.message || err);
      return loc;
    });
  }

  /* ---------- 写入存档 ---------- */
  function savePlan(s, res) {
    ensure(s);
    var d = res.data || {};
    var items = (d.items || []).map(function (i) {
      return { id: i.id, name: i.name, sec: i.sec, reps: i.reps || 1, why: i.why || '', type: i.type || '' };
    });
    s.shifu.plan = {
      date: S.todayStr(),
      t: Date.now(),
      items: items,
      totalSec: items.reduce(function (a, b) { return a + b.sec; }, 0),
      note: res.text || d.note || '',
      basis: d.basis || [],
      restSuggest: !!d.restSuggest,
      src: res.src || 'local',
      accepted: false
    };
    return s.shifu.plan;
  }

  function pushChat(s, role, text, meta) {
    ensure(s);
    var m = { role: role, text: String(text || ''), t: Date.now() };
    if (meta) { m.src = meta.src; m.task = meta.task; }
    s.shifu.chat.push(m);
    if (s.shifu.chat.length > CHAT_MAX) s.shifu.chat.splice(0, s.shifu.chat.length - CHAT_MAX);
    return m;
  }

  function saveReport(s, res) {
    ensure(s);
    var rep = {
      week: S.weekStr(),
      t: Date.now(),
      text: res.text,
      src: res.src || 'local',
      data: res.data || null
    };
    s.shifu.reports.unshift(rep);
    if (s.shifu.reports.length > REPORT_MAX) s.shifu.reports.length = REPORT_MAX;
    return rep;
  }

  function saveAnalysis(s, res) {
    ensure(s);
    s.shifu.analysis = { t: Date.now(), text: res.text, src: res.src || 'local', data: res.data || null };
    return s.shifu.analysis;
  }

  global.ZWShifu = {
    GOALS: GOALS, GOAL_KEYS: GOAL_KEYS, TIMES: TIMES, TIME_KEYS: TIME_KEYS,
    INJURY_NAME: INJURY_NAME, SIT_NAME: SIT_NAME, FEEL_NAME: FEEL_NAME,
    SAFE_REPLY: SAFE_REPLY,
    ensure: ensure, defaultShifu: defaultShifu,
    safety: safety,
    remember: remember, forget: forget, memClear: memClear, extractMemory: extractMemory,
    recent: recent, weekStats: weekStats, summarize: summarize,
    context: context, planLimits: planLimits, candidates: candidates, contra: contra,
    localPlan: localPlan, sanitizePlan: sanitizePlan, localAdjust: localAdjust,
    localAnalyze: localAnalyze, localWeekly: localWeekly, localChat: localChat, localTask: localTask,
    ping: ping, probe: probe, resetProbe: resetProbe, ask: ask,
    cfgGet: cfgGet, cfgSet: cfgSet, cfgLoad: cfgLoad, cfgSave: cfgSave,
    savePlan: savePlan, pushChat: pushChat, saveReport: saveReport, saveAnalysis: saveAnalysis
  };
})(window);
