/* 坐忘诀 · 主控制器：状态、路由、交互、久坐提醒、跟练、渡劫 */
(function (global) {
  'use strict';

  var D = global.ZWData, S = global.ZWStore, E = global.ZWEngine, U = global.ZWUI, A = global.ZWAudio, Story = global.ZWStory, FX = global.ZWFx;
  var F = global.ZWShifu;   /* AI 师尊 */
  var shifuBusy = false;

  var s = null;
  var cur = 'cave';
  var debug = /[?&]debug=1/.test(global.location.search);
  var bootDraft = { name: '', sit: '6to9', injury: 'none', mode: 'sanxiu' };
  var bootStep = 1;
  var prac = null;      /* 跟练状态 */
  var sitCardOn = false;
  var sitCardMode = '';
  var storyBudget = {}; /* 每日剧情次数限制，避免刷屏 */
  var brkTimer = null;

  var $ = function (id) { return document.getElementById(id); };

  function save() { S.save(s); }

  /* ---------- 错误可见化 ----------
   * 以前出错是静默的：render 里任何一处抛异常，后面的 DOM 就不写了，
   * 表现就是「点了没反应」。现在任何异常都会在屏幕上显示出来。 */
  var errSeen = {};
  function reportErr(msg, where) {
    var key = String(msg) + '|' + (where || '');
    if (errSeen[key]) return;
    errSeen[key] = true;
    var box = $('fatal');
    if (!box) return;
    var item = document.createElement('div');
    item.className = 'fatal-item';
    item.textContent = (where ? where + '：' : '') + msg;
    box.appendChild(item);
    box.hidden = false;
    if (box._t) clearTimeout(box._t);
    box._t = setTimeout(function () { box.hidden = true; box.innerHTML = ''; }, 20000);
    try { console.error('[坐忘诀] ' + (where ? where + '：' : '') + msg); } catch (e) {}
  }
  function errText(e) {
    if (!e) return '未知错误';
    return (e.message || String(e)) + (e.stack ? '\n' + String(e.stack).split('\n').slice(0, 3).join('\n') : '');
  }

  /* 内容没变就不动 DOM。
   * 关键：每秒 tick 会重画顶栏，重画会把按钮节点换掉，
   * 人的鼠标按下和抬起落在不同节点上，click 就不触发了。 */
  function setHTML(id, html) {
    var el = $(id);
    if (!el) return false;
    if (el._h === html) return false;
    el._h = html;
    el.innerHTML = html;
    return true;
  }

  /* ---------- 提示与弹窗 ---------- */
  function toast(msg, cls, ms) {
    var wrap = $('toast');
    var el = document.createElement('div');
    el.className = 'toast ' + (cls || '');
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(function () {
      el.style.transition = 'opacity .3s'; el.style.opacity = '0';
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 320);
    }, ms || 2600);
  }

  function showModal(html, onClose) {
    var m = $('modal');
    m.innerHTML = html;
    m.hidden = false;
    m._onClose = onClose || null;
  }
  function closeModal() {
    var m = $('modal');
    if (m.hidden) return;
    m.hidden = true;
    m.innerHTML = '';
    if (m._onClose) { var f = m._onClose; m._onClose = null; f(); }
  }

  /* ---------- 渲染 ---------- */
  function render() {
    if (!s || !s.profile) return;
    try { setHTML('top', U.top(s)); } catch (e) { reportErr(errText(e), '顶栏'); }
    try { setHTML('nav', U.nav(s, cur, debug)); } catch (e) { reportErr(errText(e), '导航'); }
    var html = '';
    try {
      switch (cur) {
        case 'cave': html = U.cave(s); break;
        case 'practice': html = U.practice(s); break;
        case 'gongfu': html = U.gongfu(s); break;
        case 'map': html = U.map(s); break;
        case 'guard': html = U.guard(s); break;
        case 'dujie': html = U.dujie(s); break;
        case 'path': html = U.path(s); break;
        case 'treasure': html = U.treasure(s); break;
        case 'shifu': html = U.shifu(s); break;
        case 'settings': html = U.settings(s, debug); break;
        case 'dev': html = debug ? U.dev(s) : U.cave(s); break;
      }
    } catch (e) {
      /* 一页出错不能连累别页：把错误摆在这一页里，别的页还能点 */
      reportErr(errText(e), '页面「' + cur + '」');
      html = '<div class="card" style="border-color:var(--cin)">' +
        '<div class="card-h"><h2 class="card-t">这一页渲染出错</h2><span class="card-sub">其他页面仍可使用</span></div>' +
        '<div class="small" style="color:var(--cin);white-space:pre-wrap;line-height:1.7">' + U.esc(errText(e)) + '</div>' +
        '<div class="row mt12"><button class="btn btn-sm" data-act="go" data-view="cave">回洞府</button>' +
        '<button class="btn btn-sm btn-ghost" data-act="fatal-clear">关掉错误提示</button></div></div>';
    }
    setHTML('view', html);
    try { $('sideQuote').textContent = E.realm(s).motto; } catch (e) {}
  }

  function renderTop() {
    if (!s || !s.profile) return;
    try { setHTML('top', U.top(s)); } catch (e) { reportErr(errText(e), '顶栏'); }
  }

  function go(view) {
    if (view) cur = view;
    A.play('click');
    render();
    global.scrollTo({ top: 0, behavior: 'smooth' });
    /* 第一次进师尊页：探一下后端在不在 */
    if (cur === 'shifu' && F && s && s.profile) {
      F.probe(s).then(function () { save(); if (cur === 'shifu') render(); });
    }
    /* 进设置页：先探后端，在的话把已存的接口地址和模型名读回来（密钥只回「配了没有」） */
    if (cur === 'settings' && F && s && s.profile) {
      F.probe(s).then(function (b) {
        if (!b.ok) { save(); if (cur === 'settings') render(); return; }
        if (s.shifu.cfg && s.shifu.cfg.loaded) { save(); if (cur === 'settings') render(); return; }
        return F.cfgLoad(s).then(function () { save(); if (cur === 'settings') render(); });
      }).catch(function () {});
    }
  }

  /* ---------- 剧情 ---------- */
  function budget(key, max) {
    var today = S.todayStr();
    if (storyBudget.day !== today) { storyBudget = { day: today }; }
    storyBudget[key] = storyBudget[key] || 0;
    if (storyBudget[key] >= max) return false;
    storyBudget[key]++;
    return true;
  }

  function tell(kind, ctx) {
    return Story.tell(s, kind, ctx).then(function (r) {
      save();
      if (cur === 'cave' || cur === 'path') render();
      return r;
    });
  }

  /* ---------- 修炼结算 ---------- */
  function settleSession(o, res, moved) {
    var g = res.gain;
    var tags = [];
    var rewards = [];
    var unlocks = [];

    /* 属性：按实际到账显示，被境界上限卡住的说清楚 */
    Object.keys(res.attrsGiven || {}).forEach(function (k) {
      if (res.attrsGiven[k] > 0) tags.push('<span class="tag good">' + U.attrName(k) + ' +' + res.attrsGiven[k] + '</span>');
    });
    if (g.bonusPct > 0) tags.push('<span class="tag gold">熟练与属性 +' + g.bonusPct + '%</span>');
    if (g.mult > 1) tags.push('<span class="tag gold">道心 ×' + g.mult + '</span>');
    if (g.halved) tags.push('<span class="tag bad">淤塞减半</span>');
    if (g.capped) tags.push('<span class="tag gold">气海已满</span>');
    if (g.stageFull) tags.push('<span class="tag gold">修为已满，待渡劫</span>');
    if (g.mad) tags.push('<span class="tag bad">走火入魔，今日无收益</span>');
    if (res.standBonus > 0) tags.push('<span class="tag good">疏通经脉 +' + res.standBonus + '</span>');

    res.events.forEach(function (e) {
      switch (e.type) {
        case 'first':
          rewards.push({ icon: '晨', name: '今日首修', value: '灵气 +' + e.gained, cls: 'qi' });
          break;
        case 'task':
          rewards.push({ icon: '课', name: '功课「' + e.name + '」成', value: '灵气 +' + e.gained + (e.stones ? ' · 灵石 +' + e.stones : ''), cls: 'qi' });
          break;
        case 'practice':
          rewards.push({ icon: '心', name: '今日修行达成 · 道心 ' + e.streak + ' 天', value: '灵石 +' + e.stones, cls: 'gold' });
          break;
        case 'full':
          rewards.push({ icon: '满', name: '四门功课圆满', value: '灵石 +' + e.stones, cls: 'gold' });
          break;
        case 'gfup':
          rewards.push({ icon: '熟', name: '「' + e.name + '」晋至' + e.level, value: '灵石 +' + e.stones, cls: 'gold' });
          break;
        case 'restDone':
          rewards.push({ icon: '息', name: '今日调息完成 · 连击未断', value: '灵石 +' + e.stones, cls: 'jade' });
          break;
        case 'weekly':
          rewards.push({ icon: '周', name: '周常「' + e.name + '」成', value: '灵石 +' + e.stones, cls: 'gold' });
          break;
        case 'achieve':
          rewards.push({ icon: e.stage ? '境' : '成', name: (e.stage ? '阶段成就「' : '成就「') + e.name + '」', value: e.stones ? '灵石 +' + e.stones : '', cls: e.stage ? 'gold' : '' });
          break;
        case 'unlock': {
          var ug = D.GONGFU.filter(function (x) { return x.id === e.id; })[0];
          if (ug) unlocks.push({ name: ug.name, seal: ug.seal, tier: ug.tier, desc: ug.desc });
          break;
        }
      }
    });

    var note = '';
    if (g.mad) note = '今日淤塞过多，走火入魔，灵气收益已归零。明日重新开始。';    else if (res.overLimit) note = '本次有 ' + U.fmtSec(res.totalSec - res.countedSec) + ' 超出今日运动上限，未计入灵气。' + (E.secLeftToday(s) <= 0 ? '今日运动量已达标，该歇了。' : '本周还剩 ' + Math.floor(E.secLeftWeek(s) / 60) + ' 分钟。');
    else if (g.capped) note = '今日气海已满（' + E.capToday(s) + '）。上限随境界提升，明日再来。';
    else if (g.stageFull) note = '本阶修为已满，灵气暂存不入修为条。去渡劫页看看还差什么。';

    var total = g.gained;
    var body = U.settle({
      title: o.name, sub: '修炼完成 · ' + U.fmtSec(res.totalSec) + (res.countedSec < res.totalSec ? '（计入 ' + U.fmtSec(res.countedSec) + '）' : ''),
      qi: total, tags: tags, rewards: rewards, unlocks: unlocks, note: note,
      promote: moved && moved.length ? moved[moved.length - 1] : null,
      promoteFrom: moved && moved.length > 1 ? moved[0] : null,
      promoteCap: E.capToday(s),
      story: null
    });

    var extra = '';
    if (res.chance) {
      extra += '<div class="story mt12" style="border-left-color:var(--gold);background:rgba(217,181,108,.08)"><div class="story-tag" style="color:var(--ochre)">奇遇</div><p class="story-text">' + U.esc(res.chance.text) + '</p><div class="small mt8">灵气 +' + res.chance.qi + (res.chance.stones ? ' · 灵石 +' + res.chance.stones : '') + '</div></div>';
    }

    showModal(body.replace('<div class="modal-f"', extra + '<div class="modal-f"'), function () {
      render();
    });

    /* 视觉反馈：数字滚动 + 粒子迸发 + 灵气条脉冲（纯表现，不动数值） */
    var qiEl = document.querySelector('#modal .settle-qi');
    if (qiEl) FX.countUp(qiEl, total, 950);
    if (total > 0) {
      FX.burst(document.getElementById('settleBurst'), 22);
      FX.qiPulse(total);
    }
    /* 有解锁时再放一次，表示"新东西到手" */
    if (unlocks.length) {
      setTimeout(function () { FX.burst(document.getElementById('settleBurst'), 30); A.play('levelup'); }, 500);
    }

    /* 剧情：完成后异步生成，插入到结算弹窗 */
    tell('after', { type: o.type }).then(function (r) {
      var box = document.querySelector('#modal .modal-box');
      if (!box) return;
      var foot = box.querySelector('.modal-f');
      var div = document.createElement('div');
      div.className = 'story mt16';
      div.innerHTML = '<div class="story-tag">' + U.esc(r.tag) + (r.source === 'ai' ? '<span class="src">· AI 生成</span>' : '') + '</div><p class="story-text">' + U.esc(r.text) + '</p>';
      if (foot) box.insertBefore(div, foot); else box.appendChild(div);
    });
  }

  function logSession(o, gained) {
    if (!s.daily.logs) s.daily.logs = [];
    s.daily.logs.push({ t: Date.now(), name: o.name, qi: gained, sec: o.sec, attrs: o.attrs || null });
    if (s.daily.logs.length > 40) s.daily.logs.shift();
  }

  /* 一次修炼的完整收尾：结算 → 自动晋升 → 补查解锁与成就 → 存档 → 弹窗 */
  function afterSession(o) {
    var res = E.finishSession(s, o);
    logSession(o, res.gain.gained);
    var moved = E.tryAutoAdvance(s);
    if (moved.length) {
      /* 晋升后才解锁的功法、成就，finishSession 里查不到，这里补一次 */
      E.checkUnlocks(s).forEach(function (u) { res.events.push({ type: 'unlock', id: u.id, name: u.name, tier: u.tier }); });
      var ev2 = [];
      E.checkAchieves(s, ev2);
      res.events = res.events.concat(ev2);
    }
    save();
    A.play(res.gain.gained > 0 ? 'gain' : 'done');
    settleSession(o, res, moved);
  }

  /* ---------- 跟练 ---------- */
  function startPractice(gid, fromRemind) {
    var g = D.GONGFU.filter(function (x) { return x.id === gid; })[0];
    if (!g) return;
    if (g.minStage > s.stage) { toast('此功法尚未解锁', 'bad'); return; }
    var warn = injuryWarn(g);
    if (warn) {
      showModal(U.modal('慎修', warn,
        '<div class="small">身体不适时，请以不痛为界。出现疼痛立即停止。</div>',
        '<button class="btn" data-act="modal-close">不修了</button><button class="btn btn-main" data-act="practice-confirm" data-id="' + g.id + '">无碍，继续</button>'));
      return;
    }
    openPractice(g, fromRemind);
  }

  function injuryWarn(g) {
    var inj = s.profile.injury;
    if (inj === 'knee' && (g.id === 'zhenyue' || g.id === 'qingyuan' || g.id === 'hubu')) return '你标记了膝盖不适，「' + g.name + '」含屈膝或跳跃动作。';
    if (inj === 'waist' && (g.id === 'tieban' || g.id === 'zhenyue' || g.id === 'jingang')) return '你标记了腰背不适，「' + g.name + '」对腰腹压力较大。';
    if (inj === 'neck' && (g.id === 'fuan' || g.id === 'fuhu')) return '你标记了颈椎不适，「' + g.name + '」需保持颈部中立，不要仰头。';
    if (inj === 'other' && g.type === 'strength') return '你标记了其他不适或慢病。建议从最低强度开始。';
    return '';
  }

  function openPractice(g, fromRemind) {
    closeModal();
    A.ensure();
    prac = { g: g, total: g.dur, left: g.dur, paused: false, fromRemind: !!fromRemind, t0: Date.now(), elapsed: 0 };
    var el = $('practice');
    el.innerHTML = '<div class="prac">' +
      '<div class="prac-seal" style="background:' + D.TIER_COLOR[g.tier] + '">' + g.seal + '</div>' +
      '<div class="prac-name">' + g.name + '</div>' +
      '<div class="prac-type">' + D.TYPE_NAME[g.type] + ' · ' + D.TIER_NAME[g.tier] + '</div>' +
      '<div class="prac-ring" id="pracRing"></div>' +
      '<div class="prac-step" id="pracStep"></div>' +
      '<div class="prac-next" id="pracNext"></div>' +
      (g.breath ? '<div class="breath" id="breath">吸</div>' : '') +
      '<div class="prac-btns">' +
      '<button class="btn" data-act="practice-pause" id="pracPause">暂停</button>' +
      '<button class="btn" data-act="practice-early">提前结束</button>' +
      '<button class="btn btn-ghost" data-act="practice-abort">放弃</button>' +
      '</div>' +
      '<div class="small muted mt16">做完有灵气。提前结束按完成比例结算，至少三成。</div>' +
      '</div>';
    el.hidden = false;
    pracTimer = setInterval(pracTick, 1000);
    pracTick();
    A.play('click');
  }

  var pracTimer = null;

  function pracTick() {
    if (!prac) return;
    var now = Date.now();
    if (!prac.paused) {
      var dt = Math.floor((now - (prac.lastT || now)) / 1000);
      if (dt > 5) dt = 5; /* 页面在后台被节流时，最多补 5 秒，不给挂机刷灵气 */
      if (dt > 0) { prac.left -= dt; prac.elapsed += dt; }
      prac.lastT = now;
    } else {
      prac.lastT = now;
    }
    var g = prac.g;
    var done = prac.total - prac.left;
    var p = U.pct(done, prac.total);
    var ring = $('pracRing');
    if (ring && !prac.ringInit) {
      ring.innerHTML = U.ring(0, D.TIER_COLOR[g.tier]) + '<div class="prac-ring-c"><div class="prac-time" id="pracTime"></div></div>';
      prac.ringInit = true;
    }
    if (ring) {
      var circles = ring.querySelectorAll('circle');
      if (circles[1]) {
        var C = 2 * Math.PI * 86;
        circles[1].setAttribute('stroke-dashoffset', (C * (1 - p / 100)).toFixed(1));
      }
    }
    var tm = $('pracTime');
    if (tm) tm.textContent = fmtClock(prac.left);
    var step = null, next = null;
    for (var i = 0; i < g.steps.length; i++) {
      if (done >= g.steps[i].t) step = g.steps[i];
      else if (!next) next = g.steps[i];
    }
    var se = $('pracStep');
    if (se) se.textContent = step ? step.text : '';
    var ne = $('pracNext');
    if (ne) ne.textContent = next ? '下一步：' + next.text : '最后一步，做完就收功';
    if (g.breath && $('breath')) {
      var period = g.breath.in + g.breath.hold + g.breath.out;
      var ph = done % period;
      var b = $('breath');
      var cls = ph < g.breath.in ? 'in' : (ph < g.breath.in + g.breath.hold ? 'hold' : 'out');
      var label = cls === 'in' ? '吸' : (cls === 'hold' ? '屏' : '呼');
      var dur = cls === 'in' ? g.breath.in : (cls === 'hold' ? g.breath.hold : g.breath.out);
      b.style.transitionDuration = dur + 's';
      b.className = 'breath ' + cls;
      b.textContent = label;
    }
    if (prac.left <= 0) finishPractice(false);
  }

  function fmtClock(sec) {
    var m = Math.floor(sec / 60), x = Math.floor(sec % 60);
    return m + ':' + (x < 10 ? '0' : '') + x;
  }

  function finishPractice(early) {
    if (!prac) return;
    clearInterval(pracTimer);
    var g = prac.g;
    var ratio = early ? Math.max(0.3, prac.elapsed / prac.total) : 1;
    var sec = Math.round(prac.total * ratio);
    var o = { id: g.id, name: g.name, qi: Math.round(g.qi * ratio), attrs: scaleAttrs(g.attrs, ratio), sec: sec, type: g.type, formal: sec >= 1200, fromRemind: prac.fromRemind, gfId: g.id };
    $('practice').hidden = true;
    $('practice').innerHTML = '';
    prac = null;
    afterSession(o);
  }

  var pracFromStand = false;
  function scaleAttrs(attrs, ratio) {    var out = {};
    Object.keys(attrs).forEach(function (k) { out[k] = Math.max(1, Math.round(attrs[k] * ratio)); });
    return out;
  }

  /* ---------- 快捷打卡 ---------- */
  function quick(id) {
    var q = D.QUICK.filter(function (x) { return x.id === id; })[0];
    if (!q) return;
    var left = E.quickLeft(s, q);
    if (left !== null && left <= 0) { toast('今日次数已用尽', 'bad'); return; }
    s.daily.quick[q.id] = (s.daily.quick[q.id] || 0) + 1;
    var o = { id: q.id, name: q.name, qi: q.qi, attrs: q.attrs, sec: q.sec, type: q.type || 'cardio', formal: q.formal };
    afterSession(o);
  }

  /* ---------- 渡劫 ----------
   * force=true 强行渡劫（必败）；'demo-ok' / 'demo-fail' 只播动画不改存档 */
  function runBreak(force) {
    var demo = force === 'demo-ok' || force === 'demo-fail';
    var b = E.breakStatus(s);
    if (!demo && !b.can && !force) { toast('条件未齐', 'bad'); return; }
    if (!demo && force && b.can) force = false;
    var ok = demo ? force === 'demo-ok' : !force;
    var el = $('brk');
    var nk = E.nextRealmKey(s);
    var realmName = ok ? (nk ? D.REALMS[nk].name : '飞升') : '';
    if (demo) realmName = ok ? (nk ? D.REALMS[nk].name : '飞升') : '';
    el.innerHTML = '<div class="brk-anim' + (ok ? '' : ' brk-fail') + ' shake">' +
      '<div class="brk-cloud c2"></div><div class="brk-cloud c1"></div><div class="brk-cloud c3"></div>' +
      '<div class="brk-cloud c4"></div><div class="brk-cloud c5"></div>' +
      '<div class="brk-flash"></div>' +
      '<svg class="brk-bolts" viewBox="0 0 680 460" preserveAspectRatio="none">' +
      '<polyline class="brk-bolt b1" points="150,0 182,74 142,138 188,206 160,276"/>' +
      '<polyline class="brk-bolt b2" points="530,0 496,82 540,146 494,214 520,286"/>' +
      '<polyline class="brk-bolt b3" points="340,0 316,92 368,152 328,224 344,312"/>' +
      '</svg>' +
      '<div class="brk-array"></div>' +
      '<div class="brk-rays"></div>' +
      '<div class="brk-ringw"><div class="brk-ring"></div><div class="brk-ring r2"></div><div class="brk-ring r3"></div></div>' +
      '<div class="brk-sun"></div>' +
      '<div class="brk-figure">' + U.figure(s) + '</div>' +
      '<div class="brk-title" id="brkTitle"></div>' +
      '<div class="brk-sub" id="brkSub"></div>' +
      '</div>';
    el.hidden = false;
    A.play('brk');
    setTimeout(function () {
      var t = $('brkTitle'), sb = $('brkSub');
      if (t) t.textContent = ok ? realmName : '渡劫未成';
      if (sb) sb.textContent = ok ? '道心弥坚' : '道基未损';
    }, 3400);

    clearTimeout(brkTimer);
    brkTimer = setTimeout(function () {
      el.hidden = true;
      el.innerHTML = '';

      /* 演示模式：动画播完就结束，存档一点不动 */
      if (demo) {
        if (ok) {
          A.play('levelup');
          var dn = nk ? D.REALMS[nk] : null;
          showModal('<div class="modal-box"><div class="fx-burst" id="settleBurst"></div>' +
            '<div class="modal-t center">突破 · ' + (dn ? dn.name : '飞升') + '</div>' +
            '<div class="modal-s center">' + U.esc(E.stage(s).name) + ' → ' + (dn ? dn.name : '飞升') + '</div>' +
            '<div class="center" style="font-family:var(--f-title);font-size:22px;color:var(--ochre);margin:6px 0 4px">' +
            (dn ? U.esc(dn.motto) : '道途圆满') + '</div>' +
            '<div class="settle-row"><span class="tag gold">灵石 +150</span><span class="tag good">气海上限 ' + E.capToday(s) + '</span>' +
            '<span class="tag good">属性上限 ' + E.attrCapPoints(s) + ' 点</span></div>' +
            (dn ? '<div class="hero-body mt16">现实里你会感觉到：' + U.esc(dn.body) + '</div>' +
              '<div class="small muted mt8">解锁：' + U.esc(dn.unlock) + '</div>' : '') +
            '<div class="unlocks"><div class="unlocks-h">此劫所得</div><div class="grid" style="gap:8px">' +
            '<div class="unlock-i"><div class="gf-seal" style="background:' + D.TIER_COLOR[2] + '">示</div>' +
            '<div><div class="unlock-n">演示功法<span class="gf-tier" style="color:' + D.TIER_COLOR[2] + '">玄阶</span></div>' +
            '<div class="small muted">这是天机阁的体验回放，存档没动。</div></div></div></div></div>' +
            '<div class="modal-f" style="justify-content:center"><button class="btn btn-main" data-act="modal-close">收下</button></div></div>',
            function () { render(); });
          FX.burst(document.getElementById('settleBurst'), 40);
        } else {
          A.play('fail');
          showModal(U.modal('渡劫未成', '天劫未过，道心尚需磨砺',
            '<div>修为未损，已保留全部灵气。</div><div class="small muted mt8">冷却 3 天后可再试。（演示，存档没动）</div>',
            '<button class="btn btn-main" data-act="modal-close">知道了</button>'), function () { render(); });
        }
        return;
      }

      if (ok) {
        var r = E.doBreak(s);
        save();
        A.play('levelup');
        var tags = [];
        if (r.stones) tags.push('<span class="tag gold">灵石 +' + r.stones + '</span>');
        var nr = D.REALMS[r.realmKey];
        if (r.crossed) {
          tags.push('<span class="tag good">气海上限 ' + E.capToday(s) + '</span>');
          tags.push('<span class="tag good">属性上限 ' + E.attrCapPoints(s) + ' 点</span>');
        }
        /* 新解锁的功法、成就，逐条列出来 */
        var gains = '';
        (r.events || []).forEach(function (e) {
          if (e.type === 'unlock') {
            var ug = D.GONGFU.filter(function (x) { return x.id === e.id; })[0];
            if (!ug) return;
            gains += '<div class="unlock-i"><div class="gf-seal" style="background:' + D.TIER_COLOR[ug.tier] + '">' + ug.seal + '</div>' +
              '<div><div class="unlock-n">' + U.esc(ug.name) + '<span class="gf-tier" style="color:' + D.TIER_COLOR[ug.tier] + '">' + D.TIER_NAME[ug.tier] + '</span></div>' +
              '<div class="small muted">' + U.esc(ug.desc) + '</div></div></div>';
          }
          if (e.type === 'achieve') {
            gains += '<div class="rw gold"><span class="rw-i">' + (e.stage ? '境' : '成') + '</span><span class="rw-n">' +
              (e.stage ? '阶段成就「' : '成就「') + U.esc(e.name) + '」</span><span class="rw-v">' + (e.stones ? '灵石 +' + e.stones : '') + '</span></div>';
          }
        });
        if (gains) gains = '<div class="unlocks"><div class="unlocks-h">此劫所得</div><div class="grid" style="gap:8px">' + gains + '</div></div>';
        var head = '<div class="modal-t center">' + (r.crossed ? '突破 · ' + (r.flown ? '飞升' : nr.name) : '晋升 · ' + U.esc(r.newName)) + '</div>' +
          '<div class="modal-s center">' + U.esc(r.oldName) + ' → ' + U.esc(r.newName) + '</div>' +
          '<div class="center" style="font-family:var(--f-title);font-size:22px;color:var(--ochre);margin:6px 0 4px">' +
          (r.crossed ? U.esc(nr.motto) : '道心弥坚') + '</div>' +
          (tags.length ? '<div class="settle-row">' + tags.join('') + '</div>' : '') +
          (r.crossed ? '<div class="hero-body mt16">现实里你会感觉到：' + U.esc(nr.body) + '</div>' +
            '<div class="small muted mt8">解锁：' + U.esc(nr.unlock) + '</div>' : '') +
          gains;
        var foot = '<div class="modal-f" style="justify-content:center"><button class="btn btn-main" data-act="modal-close">收下</button></div>';
        showModal('<div class="modal-box"><div class="fx-burst" id="settleBurst"></div>' + head + foot + '</div>', function () { render(); });
        FX.burst(document.getElementById('settleBurst'), 40);
        if (r.crossed) {
          Story.tell(s, 'break', { realmKey: r.realmKey, realmName: nr.name }).then(function (x) {
            var box = document.querySelector('#modal .modal-box');
            if (!box) return;
            var foot = box.querySelector('.modal-f');
            var div = document.createElement('div');
            div.className = 'story mt16';
            div.innerHTML = '<div class="story-tag">渡劫' + (x.source === 'ai' ? '<span class="src">· AI 生成</span>' : '') + '</div><p class="story-text">' + U.esc(x.text) + '</p>';
            if (foot) box.insertBefore(div, foot);
          });
        }
      } else {
        var f = E.failBreak(s);
        save();
        A.play('fail');
        showModal(U.modal('渡劫未成', '天劫未过，道心尚需磨砺',
          '<div>修为未损，已保留全部灵气。</div><div class="small muted mt8">冷却 ' + f.cooldownDays + ' 天后可再试。缺哪个条件，渡劫页都写着。</div>',
          '<button class="btn btn-main" data-act="modal-close">知道了</button>'), function () { render(); });
      }
    }, 5200);
  }

  /* ---------- 久坐提醒 ---------- */
  function updateSitCard() {
    var el = $('sitcard');
    if (!s || !s.profile) { el.hidden = true; return; }
    var st = E.sitState(s);
    var dnd = E.dndState(s);
    var should = s.settings.remind && (st === 'warn' || st === 'clog' || (s.daily.mad && !s.daily.madAck)) && !dnd.on &&
      !(s.sit.snoozeUntil && Date.now() < s.sit.snoozeUntil) &&
      !(s.sit.hideUntil && Date.now() < s.sit.hideUntil);
    if (!should) {
      if (sitCardOn) { el.hidden = true; sitCardOn = false; }
      return;
    }
    var mode = s.daily.mad && !s.daily.madAck ? 'mad' : '';
    if (sitCardOn && sitCardMode === mode && st === sitCardState) { return; }
    sitCardState = st;
    sitCardMode = mode;
    sitCardOn = true;
    el.className = 'sitcard ' + (mode === 'mad' ? 'mad' : st);
    el.innerHTML = U.sitcard(s, mode);
    el.hidden = false;
  }
  var sitCardState = '';
  var guardState = '';   /* 守护页上次渲染时的久坐状态 */

  function tick() {
    if (!s || !s.profile) return;
    try { tickBody(); } catch (e) { reportErr(errText(e), '每秒刷新'); }
  }

  function tickBody() {
    if (E.rollDay(s)) {
      save();
      render();
      toast('新的一天，功课已重置', 'good');
      Story.greet(s).then(function () { save(); if (cur === 'cave') render(); });
    }
    var idle = Date.now() - (s.sit.lastActive || Date.now());
    if (idle > 600000) {
      // 人不在电脑前，这段时间不算久坐
      s.sit.startTs += 1000;
    }
    var ev = E.sitTick(s);
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e.type === 'warn') {
        A.play('warn');
        if (budget('clogWarn', 3)) tell('clogWarn');
        notify('坐魔逼近', '你已经坐了 ' + s.settings.warn + ' 分钟，起身走两步。');
      } else if (e.type === 'clog') {
        A.play('clog');
        if (budget('clogged', 2)) tell('clogged');
        notify('经脉淤塞', '灵气收益减半。起身一次即可疏通。');
      } else if (e.type === 'mad') {
        A.play('clog');
        tell('mad');
        toast('走火入魔：今日灵气收益归零', 'bad', 4000);
      }
    }
    updateSitCard();
    if (cur === 'guard') {
      var sec = E.sitSec(s);
      var rn = document.querySelector('.ring-n');
      if (rn && rn.firstChild) rn.firstChild.nodeValue = Math.floor(sec / 60);
      /* 状态记在变量里。原来记在 DOM 节点上，render 会把节点换掉，
       * 新节点没有 _lastState，于是每秒都判定「状态变了」→ 每秒整页重绘，
       * 人在这一页上点什么都点不动。 */
      var st = E.sitState(s);
      if (guardState !== st) { guardState = st; render(); }
    } else {
      guardState = '';
    }
    renderTop();
    if (cur === 'dujie' || cur === 'treasure') {
      // 低频重绘，避免打断输入
      if (Date.now() - (tick.lastFull || 0) > 5000) { tick.lastFull = Date.now(); render(); }
    }
  }

  function notify(title, body) {
    if (!s.settings.notify) return;
    if (document.visibilityState === 'visible') return;
    try {
      if (global.Notification && Notification.permission === 'granted') {
        new Notification(title, { body: body });
      }
    } catch (e) {}
  }

  /* ---------- 动作分发 ---------- */
  function act(name, el) {
    var d = el.dataset || {};
    switch (name) {
      case 'go': go(d.view); break;

      /* 创角 */
      case 'boot-pick': bootDraft[d.key] = d.val; A.play('click'); renderBoot(); break;
      case 'boot-prev': bootStep = Math.max(1, bootStep - 1); A.play('click'); renderBoot(); break;
      case 'boot-next': {
        if (bootStep === 1) {
          var v = ($('bootName').value || '').trim();
          if (!v) { toast('先立一个道号', 'bad'); return; }
          bootDraft.name = v;
        }
        bootStep = Math.min(4, bootStep + 1);
        A.play('click');
        renderBoot();
        break;
      }
      case 'boot-finish': {
        if (!bootDraft.name) { toast('先立一个道号', 'bad'); return; }
        s = S.defaultState();
        s.profile = { name: bootDraft.name, sit: bootDraft.sit, injury: bootDraft.injury, mode: bootDraft.mode };
        save();
        $('boot').hidden = true;
        $('app').hidden = false;
        A.setEnabled(s.settings.sound);
        cur = 'cave';
        render();
        Story.tell(s, 'welcome').then(function () { save(); render(); });
        showModal(U.modal('入门第一课', '龟息功 · 三分钟',
          '<div class="small">不用出汗，不用换衣服，坐着就能做。<br>一吸四秒，屏七秒，呼八秒。做完就有灵气。</div>',
          '<button class="btn" data-act="modal-close">稍后</button><button class="btn btn-main" data-act="practice-confirm" data-id="guixi">现在开始</button>'));
        break;
      }

      /* 功课与复盘 */
      case 'set-mode': s.profile.mode = d.mode; save(); toast('已设为' + D.TIER_MODE[d.mode].name, 'good'); render(); break;
      case 'set-feel': s.daily.feel = d.feel; save(); E.checkTasks(s); save(); A.play('click'); render(); break;
      case 'save-review': {
        var txt = ($('reviewInput').value || '').trim();
        s.daily.review = txt;
        var ev = E.checkTasks(s);
        save();
        A.play('click');
        toast(txt ? '复盘已记下' : '已清空复盘', 'good');
        ev.forEach(function (e) {
          if (e.type === 'task') toast('功课「' + e.name + '」成，灵气 +' + e.gained, 'good');
          if (e.type === 'practice') toast('今日修行达成，道心 ' + e.streak + ' 天', 'gold', 3200);
          if (e.type === 'full') toast('功课圆满，灵石 +' + e.stones, 'gold', 3200);
        });
        render();
        break;
      }
      case 'quick': quick(d.id); break;

      /* 调息日 */
      case 'rest-set': {
        var rr = E.setRest(s);
        save();
        if (rr.ok) {
          A.play('clear');
          toast('今日调息。功课不考核，连击不断。', 'good', 3200);
        } else toast(rr.msg, 'bad');
        render();
        break;
      }
      case 'rest-cancel': {
        var rc = E.cancelRest(s);
        save();
        if (rc.ok) toast('已取消调息，今日照常修行', 'good');
        else toast(rc.msg || '无法取消', 'bad');
        render();
        break;
      }

      /* 功法 */
      case 'gf': {
        var g = D.GONGFU.filter(function (x) { return x.id === d.id; })[0];
        if (!g) return;
        var locked = g.minStage > s.stage;
        if (locked) { toast('需修至「' + D.STAGES[g.minStage].name + '」方可解锁', 'bad'); return; }
        var warn = injuryWarn(g);
        var steps = g.steps.map(function (x, i) { return '<div class="small" style="padding:3px 0"><span class="muted">' + U.fmtMin(x.t) + '</span>　' + U.esc(x.text) + '</div>'; }).join('');
        showModal(U.modal(g.name, D.TIER_NAME[g.tier] + ' · ' + D.TYPE_NAME[g.type] + ' · ' + U.fmtMin(g.dur),
          '<div>' + U.esc(g.desc) + '</div>' +
          '<div class="row mt12"><span class="tag good">灵气 +' + E.qiOf(s, g.qi) + '</span>' +
          '<span class="tag gold">境界 ×' + E.realmMult(s) + '</span>' + U.attrTags(g.attrs) + '</div>' +
          '<div class="mt12">' + steps + '</div>' +
          (warn ? '<div class="hero-body mt12" style="border-left-color:var(--cin);background:rgba(221,106,83,.1)">' + warn + '</div>' : ''),
          '<button class="btn" data-act="modal-close">不修了</button><button class="btn btn-main" data-act="practice-confirm" data-id="' + g.id + '">开始修炼</button>'));
        A.play('click');
        break;
      }
      case 'practice-confirm': startPractice(d.id, false); break;
      case 'practice-pause': {
        if (!prac) return;
        prac.paused = !prac.paused;
        $('pracPause').textContent = prac.paused ? '继续' : '暂停';
        break;
      }
      case 'practice-early': finishPractice(true); break;
      case 'practice-abort': {
        clearInterval(pracTimer);
        prac = null;
        $('practice').hidden = true;
        $('practice').innerHTML = '';
        toast('已放弃，本次不计灵气');
        break;
      }

      /* 久坐 */
      case 'stand': {
        var wasClog = E.sitState(s) === 'clog';
        var fromRemind = sitCardOn || wasClog;
        if (s.daily.mad) s.daily.madAck = true;
        var r = E.standUp(s, { fromRemind: fromRemind });
        var evs = E.checkTasks(s);
        save();
        A.play('clear');
        hideSitCard();
        if (fromRemind && r.bonus) toast('经脉已通，灵气 +' + r.bonus, 'good');
        else toast('起身一次，久坐计时清零', 'good');
        if (wasClog && budget('cleared', 3)) tell('cleared');
        evs.forEach(function (e) {
          if (e.type === 'task') toast('功课「' + e.name + '」成，灵气 +' + e.gained, 'good');
          if (e.type === 'practice') toast('今日修行达成，道心 ' + e.streak + ' 天', 'gold', 3200);
        });
        render();
        break;
      }
      case 'stand-practice': {
        pracFromStand = true;
        hideSitCard();
        var list = D.GONGFU.filter(function (g) { return g.minStage <= s.stage && g.dur <= 180; });
        var pick = list.length ? list : D.GONGFU.slice(0, 3);
        showModal(U.modal('起身修炼', '选一门，两分钟内做完',
          '<div class="grid" style="gap:8px">' + pick.map(function (g) {
            return '<div class="q" data-act="practice-stand" data-id="' + g.id + '"><div class="q-ic">' + g.seal + '</div>' +
              '<div class="q-b">' + g.name + ' <span class="small muted">' + D.TYPE_NAME[g.type] + ' · ' + U.fmtMin(g.dur) + '</span></div>' +
              '<div class="q-qi">+' + E.qiOf(s, g.qi) + '</div></div>';
          }).join('') + '</div>',
          '<button class="btn" data-act="modal-close">不修了</button>'));
        break;
      }
      case 'practice-stand': {
        var g2 = D.GONGFU.filter(function (x) { return x.id === d.id; })[0];
        if (!g2) return;
        openPractice(g2, true);
        break;
      }
      case 'sit-snooze': {
        s.sit.snoozeUsed = (s.sit.snoozeUsed || 0) + 1;
        s.sit.snoozeUntil = Date.now() + 10 * 60000;
        if (s.daily.mad) s.daily.madAck = true;
        save();
        hideSitCard();
        toast('十分钟后再提醒');
        break;
      }
      case 'sit-hide': s.sit.hideUntil = Date.now() + 10 * 60000; if (s.daily.mad) s.daily.madAck = true; save(); hideSitCard(); break;
      case 'dnd': {
        if (s.daily.dndCount >= D.SIT.dndMax) { toast('今日闭关次数已用尽', 'bad'); return; }
        s.daily.dndCount++;
        s.daily.dndUntil = Date.now() + 30 * 60000;
        if (s.daily.mad) s.daily.madAck = true;
        save();
        hideSitCard();
        toast('闭关中，30 分钟内不提醒', 'good');
        render();
        break;
      }

      /* 设置 */
      case 'toggle': {
        var k = d.key;
        if (k === 'ai') {
          s.settings.ai.on = !s.settings.ai.on;
        } else if (k === 'notify') {
          if (!s.settings.notify) {
            if (!global.Notification) { toast('此浏览器不支持系统通知', 'bad'); return; }
            Notification.requestPermission().then(function (p) {
              s.settings.notify = p === 'granted';
              save(); render();
              toast(s.settings.notify ? '已开启系统通知' : '未获得授权', s.settings.notify ? 'good' : 'bad');
            });
            return;
          }
          s.settings.notify = false;
        } else {
          s.settings[k] = !s.settings[k];
        }
        if (k === 'sound') A.setEnabled(s.settings.sound);
        save();
        A.play('click');
        render();
        break;
      }
      case 'range': break;
      case 'time': break;
      case 'ai-test': {
        var msg = $('aiMsg');
        if (msg) msg.textContent = '正在请说书人开口……';
        Story.tell(s, 'morning').then(function (r) {
          save();
          render();
          var m2 = $('aiMsg');
          if (m2) {
            m2.innerHTML = (r.source === 'ai' ? '模型已接通：' : '未接通（' + U.esc(r.error || '后端没配模型') + '），已回落内置文案：') +
              '<br>' + U.esc(r.text);
          }
        });
        break;
      }

      /* ---------- AI 师尊 ---------- */
      case 'shifu-ping': {
        if (!F) { toast('师尊模块没有加载', 'bad'); return; }
        toast('正在探后端……');
        F.resetProbe();
        F.probe(s).then(function (b) {
          save();
          if (cur === 'shifu' || cur === 'settings') render();
          if (b.ok && b.ai) toast('后端已接通：' + b.model, 'good', 3200);
          else if (b.ok) toast('后端在线，但没配模型密钥。用内置推演', 'bad', 3600);
          else toast('没接上后端，用内置推演', 'bad', 3600);
          /* 顺手把配置读回来，设置页的输入框才有值 */
          if (b.ok && cur === 'settings') {
            return F.cfgLoad(s).then(function () { save(); if (cur === 'settings') render(); });
          }
        });
        break;
      }

      /* 模型接入：写后端，不写浏览器 */
      case 'cfg-load': {
        if (!F) { toast('师尊模块没有加载', 'bad'); return; }
        var lm = $('cfgMsg');
        if (lm) lm.textContent = '正在读后端配置……';
        F.cfgLoad(s).then(function (c) {
          save();
          render();
          var m = $('cfgMsg');
          if (m) {
            m.innerHTML = c.err
              ? '<span style="color:var(--cin)">读取失败：' + U.esc(c.err) + '</span>'
              : '已读取。接口 ' + U.esc(c.base || '未设') + '，模型 ' + U.esc(c.model || '未设') + '，密钥' + (c.hasKey ? '已配置' : '未配置');
          }
        });
        break;
      }
      case 'cfg-save': {
        if (!F) { toast('师尊模块没有加载', 'bad'); return; }
        var base = (($('cfgBase') || {}).value || '').trim();
        var key = (($('cfgKey') || {}).value || '').trim();
        var model = (($('cfgModel') || {}).value || '').trim();
        if (!base) { toast('接口地址不能为空', 'bad'); return; }
        if (!model) { toast('模型名不能为空', 'bad'); return; }
        var patch = { base: base, model: model };
        if (key) patch.key = key;   /* 留空就是不改密钥 */
        var sm = $('cfgMsg');
        if (sm) sm.textContent = '正在写进后端……';
        /* 先把输入框清掉，密钥不在页面上多留一秒 */
        var kin = $('cfgKey');
        if (kin) kin.value = '';
        F.cfgSave(s, patch).then(function (c) {
          save();
          render();
          var m2 = $('cfgMsg');
          if (m2) {
            m2.innerHTML = '<span style="color:var(--jade)">已写入后端。</span>接口 ' + U.esc(c.base) +
              '，模型 ' + U.esc(c.model) + '，密钥' + (c.hasKey ? '已配置' : '未配置') +
              (c.hasKey ? '。点「试一段」验证一下' : '');
          }
          toast(c.hasKey ? '模型配置已保存' : '已保存，但还没有密钥', c.hasKey ? 'good' : 'bad', 3200);
        }).catch(function (err) {
          render();
          var m3 = $('cfgMsg');
          var why = (err && err.message) || String(err);
          if (m3) m3.innerHTML = '<span style="color:var(--cin)">保存失败：' + U.esc(why) + '</span>';
          toast('保存失败：' + why, 'bad', 4000);
        });
        break;
      }
      case 'cfg-clear': {
        if (!F) { toast('师尊模块没有加载', 'bad'); return; }
        var cm = $('cfgMsg');
        if (cm) cm.textContent = '正在清掉后端密钥……';
        F.cfgSave(s, { clearKey: true }).then(function (c) {
          save();
          render();
          var m = $('cfgMsg');
          if (m) m.innerHTML = '<span style="color:var(--ochre)">后端密钥已清空。</span>师尊和说书人会用内置文案。';
          toast('密钥已清空', 'good');
        }).catch(function (err) {
          render();
          var m2 = $('cfgMsg');
          var why2 = (err && err.message) || String(err);
          if (m2) m2.innerHTML = '<span style="color:var(--cin)">清空失败：' + U.esc(why2) + '</span>';
          toast('清空失败：' + why2, 'bad', 4000);
        });
        break;
      }
      case 'shifu-plan': shifuRun('plan', ''); break;
      case 'shifu-analyze': shifuRun('analyze', ''); break;
      case 'shifu-weekly': shifuRun('weekly', ''); break;
      case 'shifu-accept': {
        if (!F || !s.shifu || !s.shifu.plan) return;
        s.shifu.plan.accepted = true;
        save();
        A.play('click');
        toast('照此修行。做完一门点一门。', 'good');
        render();
        break;
      }
      case 'shifu-send': {
        var inp = $('sfInput');
        var txt = inp ? (inp.value || '').trim() : '';
        if (!txt) { toast('先说一句话', 'bad'); return; }
        shifuSay(txt);
        break;
      }
      case 'shifu-quick': shifuSay(d.text || ''); break;
      case 'shifu-mem-del': {
        if (!F) return;
        if (F.forget(s, d.id)) { save(); A.play('click'); toast('师尊已忘掉这一条', 'good'); }
        render();
        break;
      }
      case 'shifu-mem-clear': {
        if (!F) return;
        F.memClear(s);
        save();
        toast('记忆已清空', 'good');
        render();
        break;
      }
      case 'shifu-chat-clear': {
        if (!s.shifu) return;
        s.shifu.chat = [];
        save();
        toast('对话已清空', 'good');
        render();
        break;
      }
      case 'shifu-pref-save': {
        if (!F) return;
        var sf = F.ensure(s);
        var av = $('sfAvail'), gl = $('sfGoal'), tm = $('sfTime');
        sf.prefs.availMin = Math.max(0, Math.min(120, parseInt(av && av.value, 10) || 0));
        if (gl && F.GOALS[gl.value]) sf.prefs.goal = gl.value;
        if (tm && F.TIMES[tm.value]) sf.prefs.preferTime = tm.value;
        save();
        A.play('click');
        toast('师尊记下了', 'good');
        render();
        break;
      }
      case 'story-ask': {
        if (!budget('ask', 5)) { toast('今日说书人已讲够了，明日再来', 'bad'); return; }
        toast('说书人正在开口……');
        tell('morning').then(function (r) {
          toast(r.source === 'ai' ? 'AI 已生成一段' : '说书人讲了一段', 'good');
        });
        break;
      }

      /* 藏宝阁 */
      case 'buy': {
        var r2 = E.buyItem(s, d.id);
        save();
        if (r2.ok) { A.play('gain'); toast('已得「' + r2.item.name + '」', 'good'); }
        else toast(r2.msg, 'bad');
        render();
        break;
      }
      case 'wish-add': {
        var n = $('wishName').value, c = $('wishCost').value;
        var r3 = E.addWish(s, n, c);
        save();
        if (r3.ok) { toast('心愿已添', 'good'); A.play('click'); } else toast(r3.msg, 'bad');
        render();
        break;
      }
      case 'wish-redeem': {
        var r4 = E.redeemWish(s, d.id);
        save();
        if (r4.ok) {
          A.play('levelup');
          showModal(U.modal('兑现', '去把奖励给自己吧', '<div class="center" style="font-family:var(--f-title);font-size:24px">' + U.esc(r4.wish.name) + '</div><div class="small muted center mt8">修行是你挣的，奖励也是。</div>', '<button class="btn btn-main" data-act="modal-close">好</button>'));
        } else toast(r4.msg, 'bad');
        render();
        break;
      }
      case 'wish-del': E.delWish(s, d.id); save(); A.play('click'); render(); break;

      /* 渡劫 */
      case 'break': runBreak(false); break;
      case 'break-force': runBreak(true); break;

      /* 存档 */
      case 'export': {
        var blob = new Blob([S.exportJSON(s)], { type: 'application/json' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'zuowang-' + S.todayStr() + '.json';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        toast('存档已导出', 'good');
        break;
      }
      case 'import': $('importFile').click(); break;
      case 'reset': {
        showModal(U.modal('清空重来', '所有进度都会删除，不可恢复',
          '<div class="small">建议先导出存档备份。</div>',
          '<button class="btn" data-act="modal-close">算了</button><button class="btn btn-main" data-act="reset-confirm">确认清空</button>'));
        break;
      }
      case 'reset-confirm': {
        S.clear();
        global.location.reload();
        break;
      }

      /* 天机阁 */
      case 'dev': dev(d.op); break;
      case 'dev-exit': {
        global.location.href = global.location.pathname;
        break;
      }

      case 'modal-close': closeModal(); break;
      case 'fatal-clear': {
        var fb = $('fatal');
        if (fb) { fb.hidden = true; fb.innerHTML = ''; }
        errSeen = {};
        break;
      }
    }
  }

  /* ============================================================
   * AI 师尊：一次请求的完整收尾
   * 无论走大模型还是内置推演，结果都落到同一处
   * ============================================================ */
  function shifuTaskOf(text) {
    var t = String(text || '');
    if (/今天练什么|今日练什么|排.{0,3}(课|任务)|安排|练什么好|练什么/.test(t)) return 'plan';
    if (/周报|复盘|总结|本周|这一周|这周/.test(t)) return 'weekly';
    if (/历史|记录|分析|统计|近.{0,4}日|看看我/.test(t)) return 'analyze';
    if (/累|疲惫|没劲|困|没时间|只有\s*\d+\s*分钟|太简单|太难|不想动|想歇|吃力|轻松|今天算了|不练了/.test(t)) return 'adjust';
    return 'chat';
  }

  function shifuRun(task, text) {
    if (!F) { toast('师尊模块没有加载', 'bad'); return; }
    if (shifuBusy) { toast('师尊正在想，稍等', 'bad'); return; }
    shifuBusy = true;
    toast('师尊正在推演……');
    F.ask(s, task, { text: text }).then(function (r) {
      shifuBusy = false;
      if (task === 'plan' || (task === 'adjust' && r.data && r.data.items && r.data.items.length)) {
        F.savePlan(s, r);
      }
      if (task === 'analyze') F.saveAnalysis(s, r);
      if (task === 'weekly') F.saveReport(s, r);
      if (text) F.pushChat(s, 'shifu', r.text, { src: r.src, task: task });
      save();
      A.play(r.blocked ? 'warn' : 'gain');
      if (cur === 'shifu') render();
      if (r.blocked) toast('此事师尊不能妄断', 'bad', 3600);
      else if (r.src === 'local' && r.error) {
        /* 说清楚为什么回落，别让人以为「没连上」 */
        var why = String(r.error);
        var tip = /未配置模型|没接上后端|当前不是后端托管/.test(why)
          ? '没接上大模型，已用内置推演'
          : '大模型这次没调通（' + why.slice(0, 40) + '），已用内置推演';
        toast(tip, 'bad', 4200);
      }
      else toast(task === 'plan' ? '今日功课已排好' : (task === 'weekly' ? '本周复盘已写好' : (task === 'analyze' ? '历史推演完成' : '师尊回话了')), 'good');
      var c = $('sfChat');
      if (c) c.scrollTop = c.scrollHeight;
    }).catch(function (e) {
      shifuBusy = false;
      reportErr(errText(e), '师尊');
    });
  }

  function shifuSay(text) {
    if (!F) { toast('师尊模块没有加载', 'bad'); return; }
    text = String(text || '').trim();
    if (!text) return;
    F.ensure(s);
    F.pushChat(s, 'me', text);
    var picked = F.extractMemory(s, text);
    save();
    render();
    if (picked.length) toast('师尊记住了：' + picked[0].text, 'good', 3000);
    shifuRun(shifuTaskOf(text), text);
  }

  function hideSitCard() {
    var el = $('sitcard');
    el.hidden = true;
    sitCardOn = false;
  }

  /* ============================================================
   * 天机阁：测试台操作
   * 数值类操作走真实引擎；fx- 前缀的是纯演示，不写存档
   * ============================================================ */
  function dev(op) {
    if (!debug) return;
    var msg = '', cls = 'good';

    switch (op) {
      /* ---- 时间 ---- */
      case 'day1': case 'day7': case 'day30': case 'day90': case 'day365': {
        var n = +op.slice(3);
        S.setOffset(S.getOffset() + n * 86400000);
        E.rollDay(s);
        msg = '已推进 ' + n + ' 天，现在是 ' + S.todayStr();
        break;
      }
      case 'autoday': {
        var r0 = E.devAutoDay(s);
        msg = '今日自动修行：灵气 +' + r0.gained + '，' + r0.sessions + ' 次修炼' + (r0.moved.length ? '，晋升至' + r0.moved[r0.moved.length - 1] : '');
        break;
      }
      case 'autoweek': case 'automonth': {
        var n2 = op === 'autoweek' ? 7 : 30;
        var r1 = E.devAdvanceDays(s, n2);
        msg = '自动修行 ' + r1.days + ' 天：灵气 +' + r1.gained +
          (r1.breaks.length ? '，破境 ' + r1.breaks.join('、') : '') +
          (r1.moved.length ? '，晋升 ' + r1.moved.length + ' 次' : '') +
          '。现在 ' + E.stage(s).name;
        break;
      }
      case 'today': {
        S.setOffset(0);
        E.rollDay(s);
        msg = '已回到真实日期 ' + S.todayStr();
        break;
      }

      /* ---- 境界 ---- */
      case 'jump': case 'jumpready': {
        var sel = $('devStage');
        var idx = sel ? +sel.value : s.stage;
        var nm = E.devJumpStage(s, idx);
        E.checkUnlocks(s);
        if (op === 'jumpready') E.devReadyBreak(s);
        msg = '已跳到「' + nm + '」' + (op === 'jumpready' ? '，渡劫条件已补齐' : '');
        break;
      }
      case 'fillqi': {
        var add = E.devFillQi(s);
        msg = add > 0 ? '修为 +' + add + '，本阶已满' : '本阶修为已满';
        break;
      }
      case 'ready': {
        var b = E.devReadyBreak(s);
        msg = b.can ? '渡劫条件已齐，可以去渡劫页' : '已补齐，仍缺：' + b.reasons.join('；');
        cls = b.can ? 'good' : 'bad';
        break;
      }
      case 'break': {
        E.devReadyBreak(s);
        var b2 = E.breakStatus(s);
        if (!b2.can) { msg = '条件未齐：' + b2.reasons.join('；'); cls = 'bad'; break; }
        var rr = E.doBreak(s);
        E.checkUnlocks(s);
        A.play('levelup');
        msg = rr.crossed ? '已突破：' + rr.oldName + ' → ' + rr.newName : '已晋升：' + rr.oldName + ' → ' + rr.newName;
        break;
      }
      case 'breakfail': {
        var f = E.failBreak(s);
        A.play('fail');
        msg = '已记一次渡劫失败，冷却 ' + f.cooldownDays + ' 天';
        cls = 'bad';
        break;
      }
      case 'nextstage': {
        if (E.isLastStage(s)) { msg = '已是最后一阶'; cls = 'bad'; break; }
        if (E.isRealmEnd(s)) { msg = '本境已圆满，需要渡劫'; cls = 'bad'; break; }
        s.stage += 1; s.qi = 0;
        E.checkUnlocks(s);
        msg = '已晋升至「' + E.stage(s).name + '」';
        break;
      }

      /* ---- 角色成长 ---- */
      case 'attr30': {
        D.ATTRS.forEach(function (a) { s.attrs[a.key] = Math.min(E.attrCapPoints(s), (s.attrs[a.key] || 0) + 30); });
        msg = '五行各 +30（受当前上限 ' + E.attrCapPoints(s) + ' 约束）';
        break;
      }
      case 'attrmax': { msg = '五行已拉满当前上限 ' + E.devMaxAttrs(s) + ' 点'; break; }
      case 'attrall': { msg = '五行已拉满 ' + E.devMaxAttrsAll(s) + ' 点（突破境界上限）'; break; }
      case 'attrzero': { D.ATTRS.forEach(function (a) { s.attrs[a.key] = 0; }); msg = '五行已清零'; break; }
      case 'stones200': { s.stones += 200; msg = '灵石 +200'; break; }
      case 'stones5000': { s.stones += 5000; msg = '灵石 +5000'; break; }
      case 'gf1': case 'gf10': {
        var ups = E.devGfAdd(s, op === 'gf1' ? 1 : 10);
        msg = ups.length ? '熟练度升级 ' + ups.length + ' 次：' + ups.slice(0, 3).map(function (u) { return u.name + '→' + u.level; }).join('、') : '全部功法熟练度 +' + (op === 'gf1' ? 1 : 10) + ' 次';
        break;
      }
      case 'gfmax': { msg = E.devGfMax(s) + ' 门功法全部圆满'; break; }
      case 'unlockall': { msg = '已解锁 ' + E.devUnlockAll(s) + ' 门功法'; break; }
      case 'achall': { msg = '已点亮 ' + E.devAchieveAll(s) + ' 个成就'; break; }
      case 'achclear': { E.devAchieveClear(s); msg = '成就已清空'; break; }
      case 'streak7': { s.streak.count += 7; s.streak.best = Math.max(s.streak.best, s.streak.count); msg = '道心 +7，现在 ' + s.streak.count + ' 天'; break; }
      case 'streak0': { s.streak.count = 0; s.streak.last = null; msg = '道心已清零'; break; }

      /* ---- 上限与休息日 ---- */
      case 'capfill': {
        var room = E.capToday(s) - s.daily.qi;
        if (room <= 0) { msg = '今日气海已满'; cls = 'bad'; break; }
        E.gainQi(s, room, { noMult: true, noClog: true, flat: true });
        E.tryAutoAdvance(s);
        msg = '今日灵气 +' + room + '，气海已满';
        break;
      }
      case 'secday': { s.daily.secCounted = E.secCapToday(s); msg = '今日运动时长已用尽'; break; }
      case 'secweek': {
        s.daily.secCounted = E.secCapToday(s);
        if (s.weekly) s.weekly.sec = Math.max(s.weekly.sec || 0, D.LIMIT.weeklySec);
        msg = '本周运动时长已用尽';
        break;
      }
      case 'over': {
        var before = s.daily.qi;
        var r2 = E.devAutoDay(s, { over: true });
        msg = '硬练 ' + Math.floor(r2.sec / 60) + ' 分钟，灵气只 +' + (s.daily.qi - before) + '（上限在拦人）';
        break;
      }
      case 'rest': {
        var rs = E.setRest(s);
        msg = rs.ok ? '今日已设为调息日' : rs.msg;
        cls = rs.ok ? 'good' : 'bad';
        break;
      }
      case 'restcancel': {
        var rc = E.cancelRest(s);
        msg = rc.ok ? '已取消调息' : (rc.msg || '无法取消');
        cls = rc.ok ? 'good' : 'bad';
        break;
      }
      case 'restreset': { E.devResetRest(s); msg = '调息额度已重置，本周剩 ' + E.restLeft(s) + ' 天'; break; }
      case 'restdone': {
        if (!s.daily.rest) { msg = '今日不是调息日，先设为调息日'; cls = 'bad'; break; }
        var g0 = D.GONGFU.filter(function (x) { return x.minStage <= s.stage; })[0];
        var r3 = E.finishSession(s, { id: g0.id, gfId: g0.id, name: g0.name, qi: g0.qi, attrs: g0.attrs, sec: g0.dur, type: g0.type, formal: false });
        msg = '调息完成：灵气 +' + r3.gain.gained + '，灵石 +' + D.LIMIT.restStones + '，连击 ' + s.streak.count + ' 天未断';
        break;
      }
      case 'resettoday': { E.devResetToday(s); msg = '今日已重置（境界、属性、灵石、成就保留）'; break; }
      case 'weeklyreset': { s.weekly = S.newWeekly(); msg = '周常已重置'; break; }

      /* ---- 久坐与惩罚 ---- */
      case 'sitwarn': { s.sit.startTs = Date.now() - s.settings.warn * 60000; s.sit.lastTick = Date.now(); msg = '久坐跳到 ' + s.settings.warn + ' 分钟（预警）'; break; }
      case 'sitclog': { s.sit.startTs = Date.now() - s.settings.clog * 60000; s.sit.lastTick = Date.now(); msg = '久坐跳到 ' + s.settings.clog + ' 分钟（淤塞）'; break; }
      case 'sitmad': {
        s.sit.startTs = Date.now() - s.settings.clog * 60000;
        s.sit.lastTick = Date.now();
        s.daily.clog = D.SIT.madCount;
        E.devMad(s);
        msg = '已走火入魔，今日灵气收益归零';
        cls = 'bad';
        break;
      }
      case 'mad': { E.devMad(s); msg = '已走火入魔'; cls = 'bad'; break; }
      case 'stand': { E.standUp(s, { fromRemind: true }); E.checkTasks(s); msg = '起身一次'; break; }
      case 'shield': { s.daily.used.shield = true; msg = '护体金光已开（今日淤塞不降收益）'; break; }
      case 'array': { s.daily.used.array = true; msg = '聚灵阵已开（今日气海上限 +20%），现在 ' + E.capToday(s); break; }

      /* ---- 体验回放（不改存档） ---- */
      case 'fx-settle': case 'fx-reward': case 'fx-unlock': case 'fx-promote':
      case 'fx-chance': case 'fx-achieve': {
        save();
        devFx(op);
        return;
      }
      case 'fx-break': case 'fx-breakfail': {
        save();
        runBreak(op === 'fx-break' ? 'demo-ok' : 'demo-fail');
        return;
      }

      /* ---- 快照 ---- */
      case 'snap': {
        msg = S.snap(s) ? '快照已存' : '快照失败';
        cls = msg === '快照已存' ? 'good' : 'bad';
        break;
      }
      case 'rollback': {
        var back = S.snapLoad();
        if (!back) { msg = '没有快照'; cls = 'bad'; break; }
        if (!back.profile) { msg = '快照里没有角色'; cls = 'bad'; break; }
        s = back;
        save();
        msg = '已回滚到快照：' + E.stage(s).name;
        break;
      }
      case 'snapclear': { S.snapClear(); msg = '快照已删'; break; }

      /* ---- 危险区 ---- */
      case 'wipe': {
        S.clear();
        S.snapClear();
        S.setOffset(0);
        global.location.href = global.location.pathname;
        return;
      }
      default: msg = '未知操作：' + op; cls = 'bad';
    }

    save();
    render();
    if (msg) toast(msg, cls, 3200);
  }

  /* 体验回放：造假数据走真实渲染管线，不写存档 */
  function devFx(op) {
    var g = D.GONGFU.filter(function (x) { return x.minStage <= s.stage; }).slice(-1)[0] || D.GONGFU[0];
    var next = D.GONGFU.filter(function (x) { return x.minStage > s.stage; })[0] || D.GONGFU[D.GONGFU.length - 1];
    var res = {
      gain: { gained: 86, mult: 1, capped: false, halved: false, mad: false, stageFull: false, bonusPct: 20 },
      events: [], chance: null, attrsGiven: { po: 3, hai: 2, jin: 1 }, gfUp: null,
      standBonus: 5, overLimit: false, countedSec: g.dur, totalSec: g.dur
    };
    var tags = ['<span class="tag good">体魄 +3</span>', '<span class="tag good">气海 +2</span>', '<span class="tag gold">熟练与属性 +20%</span>'];
    var rewards = [];
    var unlocks = [];
    var promote = null;

    if (op === 'fx-settle') {
      rewards.push({ icon: '晨', name: '今日首修', value: '灵气 +10', cls: 'qi' });
    }
    if (op === 'fx-reward') {
      res.gain.mult = 1.2;
      tags.push('<span class="tag gold">道心 ×1.2</span>');
      rewards.push({ icon: '晨', name: '今日首修', value: '灵气 +10', cls: 'qi' });
      rewards.push({ icon: '课', name: '功课「晨间吐纳」成', value: '灵气 +9 · 灵石 +2', cls: 'qi' });
      rewards.push({ icon: '课', name: '功课「今日主修」成', value: '灵气 +30 · 灵石 +3', cls: 'qi' });
      rewards.push({ icon: '心', name: '今日修行达成 · 道心 12 天', value: '灵石 +5', cls: 'gold' });
      rewards.push({ icon: '满', name: '四门功课圆满', value: '灵石 +10', cls: 'gold' });
      rewards.push({ icon: '熟', name: '「' + g.name + '」晋至小成', value: '灵石 +10', cls: 'gold' });
      rewards.push({ icon: '周', name: '周常「本周起身 20 次」成', value: '灵石 +30', cls: 'gold' });
      rewards.push({ icon: '境', name: '阶段成就「初入筑基」', value: '灵石 +50', cls: 'gold' });
    }
    if (op === 'fx-unlock') {
      unlocks.push({ name: next.name, seal: next.seal, tier: next.tier, desc: next.desc });
      var n2 = D.GONGFU.filter(function (x) { return x.minStage > s.stage; })[1];
      if (n2) unlocks.push({ name: n2.name, seal: n2.seal, tier: n2.tier, desc: n2.desc });
    }
    if (op === 'fx-promote') {
      var nx = D.STAGES[Math.min(D.STAGES.length - 1, s.stage + 1)];
      promote = nx.name;
      res.gain.gained = 120;
    }
    if (op === 'fx-chance') {
      res.chance = { text: D.STORY.chance[0].text, qi: D.STORY.chance[0].qi, stones: D.STORY.chance[0].stones };
    }
    if (op === 'fx-achieve') {
      rewards.push({ icon: '成', name: '成就「久坐克星」', value: '灵石 +30', cls: '' });
      rewards.push({ icon: '境', name: '阶段成就「金丹初成」', value: '灵石 +80', cls: 'gold' });
    }

    var body = U.settle({
      title: g.name, sub: '修炼完成 · ' + U.fmtSec(g.dur) + '（演示，不计存档）',
      qi: res.gain.gained, tags: tags, rewards: rewards, unlocks: unlocks,
      promote: promote, promoteFrom: promote ? E.stage(s).name : null, promoteCap: E.capToday(s),
      note: '这是天机阁的体验回放，数据是假的，存档没动。'
    });
    var extra = '';
    if (res.chance) {
      extra = '<div class="story mt12" style="border-left-color:var(--gold);background:rgba(217,181,108,.08)"><div class="story-tag" style="color:var(--ochre)">奇遇</div><p class="story-text">' + U.esc(res.chance.text) + '</p><div class="small mt8">灵气 +' + res.chance.qi + ' · 灵石 +' + res.chance.stones + '</div></div>';
    }
    showModal(body.replace('<div class="modal-f"', extra + '<div class="modal-f"'), function () { render(); });

    var qiEl = document.querySelector('#modal .settle-qi');
    if (qiEl) FX.countUp(qiEl, res.gain.gained, 950);
    FX.burst(document.getElementById('settleBurst'), 22);
    FX.qiPulse(res.gain.gained);
    if (unlocks.length) {
      setTimeout(function () { FX.burst(document.getElementById('settleBurst'), 30); A.play('levelup'); }, 500);
    }
    A.play('gain');
  }

  /* ---------- 创角渲染 ---------- */
  function renderBoot() {
    $('boot').innerHTML = U.boot(bootStep, bootDraft);
  }

  /* ---------- 一次性重置入口 ----------
   * 带 ?reset=zw1212 打开时按顺序做三件事：
   * 1. 把当前存档存成快照，留一条后悔路
   * 2. 清空存档（境界、修为、属性、功法、成就、历史、灵石全归零）
   * 3. 跳回干净地址，进创角界面
   * 参数执行后会被去掉，刷新不会重复触发。 */
  function oneShotReset() {
    var q = null;
    try { q = new URLSearchParams(global.location.search); } catch (e) {}
    if (!q || q.get('reset') !== 'zw1212') return false;
    var old = null;
    try { old = S.load(); } catch (e) {}
    if (old && old.profile) S.snap(old);
    S.clear();
    S.setOffset(0);
    global.location.replace(global.location.pathname + '?debug=1');
    return true;
  }

  /* ---------- 启动 ---------- */
  function boot() {
    if (oneShotReset()) return;
    s = S.load();
    if (!s || !s.profile) {
      s = null;
      $('app').hidden = true;
      $('boot').hidden = false;
      renderBoot();
    } else {
      $('boot').hidden = true;
      $('app').hidden = false;
      A.setEnabled(s.settings.sound);
      if (!s.daily.logs) s.daily.logs = [];
      render();
      /* 开机就探一次后端，说书人和师尊都靠这份状态决定走不走模型 */
      if (F) F.probe(s).then(function () { save(); if (cur === 'shifu' || cur === 'settings') render(); });
      Story.greet(s).then(function () { save(); if (cur === 'cave') render(); });
    }
    setInterval(tick, 1000);

    /* 全局错误捕获：任何异常都摆到屏幕上，不再静默 */
    global.addEventListener('error', function (e) {
      reportErr((e.message || '脚本错误') + (e.filename ? ' @ ' + String(e.filename).split('/').pop() + ':' + e.lineno : ''), '脚本');
    });
    global.addEventListener('unhandledrejection', function (e) {
      var r = e.reason;
      reportErr('异步出错：' + ((r && r.message) || String(r)), 'Promise');
    });

    /* 记住按下的那个按钮。
     * 如果按下到抬起之间页面被重绘，原节点会被换掉，click 事件就落到祖先上，
     * closest 找不到按钮 → 表现为「点了没反应」。这里回退到按下的那个。 */
    var downEl = null;
    document.addEventListener('pointerdown', function (e) {
      downEl = (e.target && e.target.closest) ? e.target.closest('[data-act]') : null;
    }, true);

    document.addEventListener('click', function (e) {
      var el = (e.target && e.target.closest) ? e.target.closest('[data-act]') : null;
      if (downEl && !document.body.contains(downEl)) el = downEl;
      downEl = null;
      if (!el) {
        if (e.target && e.target.id === 'modal') closeModal();
        return;
      }
      if (el.disabled) return;
      if (el.getAttribute('disabled') !== null) return;
      try {
        act(el.dataset.act, el);
      } catch (err) {
        reportErr(errText(err), '操作「' + el.dataset.act + '」');
        try { render(); } catch (e2) {}
      }
    });

    document.addEventListener('input', function (e) {
      var el = e.target;
      if (el.dataset && el.dataset.act === 'range') {
        var k = el.dataset.key;
        s.settings[k] = +el.value;
        if (k === 'warn' && s.settings.clog <= s.settings.warn) s.settings.clog = s.settings.warn + 5;
        save();
        var lab = el.parentNode.querySelector('label b');
        if (lab) lab.textContent = el.value;
      }
    });
    document.addEventListener('change', function (e) {
      var el = e.target;
      if (el.dataset && el.dataset.act === 'range') { render(); return; }
      if (el.dataset && el.dataset.act === 'time') {
        s.settings[el.dataset.key] = el.value;
        save();
        toast('已保存', 'good');
      }
      if (el.id === 'importFile' && el.files && el.files[0]) {
        var fr = new FileReader();
        fr.onload = function () {
          try {
            s = S.importJSON(String(fr.result));
            save();
            A.setEnabled(s.settings.sound);
            toast('存档已导入', 'good');
            cur = 'cave';
            render();
          } catch (err) {
            toast('导入失败：' + err.message, 'bad');
          }
        };
        fr.readAsText(el.files[0]);
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!$('modal').hidden) closeModal();
      }
      if (e.key === 'Enter' && e.target && e.target.id === 'sfInput') {
        e.preventDefault();
        shifuSay(e.target.value || '');
        return;
      }
      s && (s.sit.lastActive = Date.now());
    });
    ['mousemove', 'mousedown', 'wheel', 'touchstart'].forEach(function (ev) {
      document.addEventListener(ev, function () { if (s) s.sit.lastActive = Date.now(); }, { passive: true });
    });

    global.addEventListener('beforeunload', function () { if (s) save(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  global.ZWApp = { act: act, go: go, render: render, state: function () { return s; } };
})(window);
