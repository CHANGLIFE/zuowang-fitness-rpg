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

  /* ---------- LLM 生成 ---------- */
  var SYS = [
    '你是《坐忘诀》的说书人，一款把久坐上班族运动做成修仙的游戏。',
    '文风要求：国风水墨、简练克制、口语化短句。',
    '硬性约束：',
    '1. 只输出正文，不要标题、不要列表、不要解释。',
    '2. 全文不超过 120 字。',
    '3. 不使用破折号。',
    '4. 不鸡汤、不贩卖焦虑、不夸张、不用"一定/必须/永远"这类绝对词。',
    '5. 不编造任何数字战绩，只能引用我给的数值。',
    '6. 不要鼓励过度运动，不要给出医疗建议。',
    '7. 结尾留一点余味，不要喊口号。'
  ].join('\n');

  function buildPrompt(s, kind, ctx) {
    var v = vars(s);
    var desc = {
      welcome: '这是玩家第一次进入游戏，请写一段开篇，把久坐写成被封印的灵根。',
      morning: '这是玩家今天的晨间剧情，请结合他的境界和连击天数。',
      after: '玩家刚完成一次修炼，类型是「' + (D.TYPE_NAME[ctx.type] || '运动') + '」，请写一段战后复盘。',
      clogWarn: '玩家已经连续久坐很久，快要淤塞了，请写一句提醒，带一点压迫感但不羞辱人。',
      clogged: '玩家久坐太久，经脉已经淤塞，收益减半，请写一段。',
      mad: '玩家今天淤塞太多次，走火入魔，今日灵气收益归零，但道基未损，请写一段。',
      cleared: '玩家刚起身疏通了经脉，请写一句鼓励，克制一点。',
      'return': '玩家断更好几天后回来了，请写一段迎接，不要责备。',
      'break': '玩家正在突破大境界，境界是「' + (ctx.realmName || '') + '」，请写一段渡劫的描写。'
    }[kind] || '请写一段日常剧情。';
    return [
      '玩家道号：' + v.name,
      '当前境界：' + v.stage + '（' + v.realm + '）',
      '道心连击：' + v.streak + ' 天',
      '今日灵气：' + v.todayQi + ' / ' + v.cap,
      '已连续久坐：' + v.sitMin + ' 分钟',
      '任务：' + desc
    ].join('\n');
  }

  function llmReady(s) {
    var a = s.settings.ai || {};
    return !!(a.on && a.key && a.base);
  }

  function callLLM(s, kind, ctx) {
    var a = s.settings.ai;
    var url = String(a.base).replace(/\/+$/, '') + '/chat/completions';
    var body = {
      model: a.model || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: SYS },
        { role: 'user', content: buildPrompt(s, kind, ctx) }
      ],
      max_tokens: 400,
      temperature: 0.85
    };
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + a.key },
      body: JSON.stringify(body)
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (j) {
      var c = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
      if (!c) throw new Error('返回内容为空');
      return String(c).trim().replace(/——/g, '。');
    });
  }

  /* 生成并写入日志。返回 Promise<{text, source, tag}> */
  function tell(s, kind, ctx) {
    var tagMap = {
      welcome: '开篇', morning: '晨课', after: '复盘', clogWarn: '警兆',
      clogged: '淤塞', mad: '走火入魔', cleared: '疏通', 'return': '重修', 'break': '渡劫'
    };
    var tag = tagMap[kind] || '道途';
    if (!llmReady(s)) {
      var t = local(s, kind, ctx);
      push(s, tag, t);
      return Promise.resolve({ text: t, source: 'local', tag: tag });
    }
    return callLLM(s, kind, ctx).then(function (text) {
      push(s, tag, text, { src: 'ai' });
      return { text: text, source: 'ai', tag: tag };
    }).catch(function (err) {
      var t2 = local(s, kind, ctx);
      push(s, tag, t2, { src: 'local', err: String(err && err.message || err) });
      return { text: t2, source: 'local', tag: tag, error: String(err && err.message || err) };
    });
  }

  function greet(s) {
    var today = global.ZWStore.todayStr();
    if (s.story.lastMorning === today) return null;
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
    llmReady: llmReady
  };
})(window);
