/* 坐忘诀 · 剧情引擎
 * 双轨：默认本地规则引擎（离线、零配置）；可在设置中填入 OpenAI 兼容接口开启真模型生成，
 * 调用失败自动回落本地模板，核心体验不押注模型可用性 */
(function (global) {
  'use strict';

  var D = global.ZWData;
  var E = global.ZWEngine;

  function vars(s) {
    return {
      name: (s.profile && s.profile.name) || '无名修士',
      realm: E.realm(s).name,
      stage: E.stage(s).name,
      streak: s.streak.count,
      todayQi: s.daily.qi,
      cap: E.capToday(s),
      sitMin: Math.floor(E.sitSec(s) / 60)
    };
  }

  function fill(tpl, s) {
    var v = vars(s);
    return String(tpl).replace(/\{(\w+)\}/g, function (m, k) {
      return k in v ? v[k] : m;
    });
  }

  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function push(s, tag, text, meta) {
    var item = { t: Date.now(), tag: tag, text: text };
    if (meta) item.meta = meta;
    s.story.log.unshift(item);
    if (s.story.log.length > 60) s.story.log.length = 60;
    return item;
  }

  /* ---------- 本地生成 ---------- */
  function local(s, kind, ctx) {
    var P = D.STORY;
    ctx = ctx || {};
    switch (kind) {
      case 'welcome': return fill(P.welcome[0], s);
      case 'morning': return fill(pick(P.morning), s);
      case 'after': return fill(pick(P[D.TYPE_STORY[ctx.type] || 'afterWalk']), s);
      case 'clogWarn': return fill(pick(P.clogWarn), s);
      case 'clogged': return fill(pick(P.clogged), s);
      case 'mad': return fill(pick(P.mad), s);
      case 'cleared': return fill(pick(P.cleared), s);
      case 'return': return fill(pick(P.return), s);
      case 'break': return fill(P.break[ctx.realmKey] || P.break.lianqi, s);
      default: return fill(pick(P.morning), s);
    }
  }

  /* ---------- 大模型生成 ----------
   * 一律走本机后端 /api/story。密钥只在后端进程里，前端不保存、不上传、不透传。 */
  var DESC = {
    welcome: '这是玩家第一次进入游戏，请写一段开篇，把久坐写成被封印的灵根。',
    morning: '这是玩家今天的晨间剧情，请结合他的境界和连击天数。',
    after: '玩家刚完成一次修炼，类型是「{type}」，请写一段战后复盘。',
    clogWarn: '玩家已经连续久坐很久，快要淤塞了，请写一句提醒，带一点压迫感但不羞辱人。',
    clogged: '玩家久坐太久，经脉已经淤塞，收益减半，请写一段。',
    mad: '玩家今天淤塞太多次，走火入魔，今日灵气收益归零，但道基未损，请写一段。',
    cleared: '玩家刚起身疏通了经脉，请写一句鼓励，克制一点。',
    'return': '玩家断更好几天后回来了，请写一段迎接，不要责备。',
    'break': '玩家正在突破大境界，境界是「{realm}」，请写一段渡劫的描写。'
  };

  function descOf(kind, ctx) {
    ctx = ctx || {};
    var t = DESC[kind] || '请写一段日常剧情。';
    return t.replace('{type}', D.TYPE_NAME[ctx.type] || '运动').replace('{realm}', ctx.realmName || '');
  }

  function aiOn(s) { return !!(s.settings && s.settings.ai && s.settings.ai.on); }

  /* 兼容旧调用：现在只表示「允许用后端模型」 */
  function llmReady(s) { return aiOn(s); }

  function callBackend(s, kind, ctx) {
    return fetch('/api/story', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: kind, vars: vars(s), desc: descOf(kind, ctx) })
    }).then(function (r) {
      return r.json().catch(function () { throw new Error('HTTP ' + r.status); }).then(function (j) {
        if (!r.ok || !j || !j.ok) throw new Error((j && j.msg) || ('HTTP ' + r.status));
        return j;
      });
    }).then(function (j) {
      if (!j.text) throw new Error('返回内容为空');
      return String(j.text).trim().replace(/——/g, '。');
    });
  }

  /* 生成并写入日志。返回 Promise<{text, source, tag}> */
  function tell(s, kind, ctx) {
    var tagMap = {
      welcome: '开篇', morning: '晨课', after: '复盘', clogWarn: '警兆',
      clogged: '淤塞', mad: '走火入魔', cleared: '疏通', 'return': '重修', 'break': '渡劫'
    };
    var tag = tagMap[kind] || '道途';
    if (!aiOn(s)) {
      var t = local(s, kind, ctx);
      push(s, tag, t);
      return Promise.resolve({ text: t, source: 'local', tag: tag });
    }
    /* 先问一句后端在不在、有没有配模型，没有就不必白跑请求 */
    var F = global.ZWShifu;
    return (F ? F.probe(s) : Promise.resolve({ ok: false, ai: false, err: '师尊模块未加载' }))
      .then(function (b) {
        if (!b.ok) throw new Error(b.err || '后端没接上');
        if (!b.ai) throw new Error('后端未配置模型');
        return callBackend(s, kind, ctx);
      })
      .then(function (text) {
        push(s, tag, text, { src: 'ai' });
        return { text: text, source: 'ai', tag: tag };
      }).catch(function (err) {
        var t2 = local(s, kind, ctx);
        push(s, tag, t2, { src: 'local', err: String(err && err.message || err) });
        return { text: t2, source: 'local', tag: tag, error: String(err && err.message || err) };
      });
  }

  /* 晨课问候。当天已问候过返回已完成的 Promise，不返回 null——
   * 调用方一律 .then()，返回 null 会直接抛「Cannot read properties of null」。 */
  function greet(s) {
    var today = global.ZWStore.todayStr();
    if (s.story.lastMorning === today) return Promise.resolve(null);
    s.story.lastMorning = today;
    var gap = s.streak.last && s.streak.last !== global.ZWStore.yestStr() && s.streak.last !== today && s.stats.totalDays > 0;
    return tell(s, gap ? 'return' : 'morning');
  }

  global.ZWStory = {
    vars: vars,
    fill: fill,
    pick: pick,
    push: push,
    local: local,
    tell: tell,
    greet: greet,
    llmReady: llmReady,
    aiOn: aiOn,
    descOf: descOf
  };
})(window);
