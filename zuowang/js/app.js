/* 坐忘诀 · 主控制器：状态、路由、交互、久坐提醒、跟练、渡劫 */
(function (global) {
  'use strict';

  var D = global.ZWData, S = global.ZWStore, E = global.ZWEngine, U = global.ZWUI, A = global.ZWAudio, Story = global.ZWStory;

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
    $('top').innerHTML = U.top(s);
    $('nav').innerHTML = U.nav(s, cur);
    var html = '';
    switch (cur) {
      case 'cave': html = U.cave(s); break;
      case 'practice': html = U.practice(s); break;
      case 'gongfu': html = U.gongfu(s); break;
      case 'guard': html = U.guard(s); break;
      case 'dujie': html = U.dujie(s); break;
      case 'path': html = U.path(s); break;
      case 'treasure': html = U.treasure(s); break;
      case 'settings': html = U.settings(s, debug); break;
    }
    $('view').innerHTML = html;
    $('sideQuote').textContent = E.realm(s).motto;
  }

  function renderTop() {
    if (s && s.profile) $('top').innerHTML = U.top(s);
  }

  function go(view) {
    if (view) cur = view;
    A.play('click');
    render();
    global.scrollTo({ top: 0, behavior: 'smooth' });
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
  function settleSession(o, res) {
    var g = res.gain;
    var tags = [];
    Object.keys(o.attrs || {}).forEach(function (k) { tags.push('<span class="tag good">' + U.attrName(k) + ' +' + o.attrs[k] + '</span>'); });
    if (g.mult > 1) tags.push('<span class="tag gold">道心 ×' + g.mult + '</span>');
    if (g.halved) tags.push('<span class="tag bad">淤塞减半</span>');
    if (g.capped) tags.push('<span class="tag gold">气海已满</span>');
    if (g.mad) tags.push('<span class="tag bad">走火入魔，今日无收益</span>');
    if (o.fromRemind) tags.push('<span class="tag good">疏通经脉 +' + D.SIT.standBonus + '</span>');
    res.events.forEach(function (e) {
      if (e.type === 'task') tags.push('<span class="tag good">功课「' + e.name + '」成</span>');
      if (e.type === 'practice') tags.push('<span class="tag gold">今日修行 · 道心 ' + e.streak + ' 天 · 灵石 +' + e.stones + '</span>');
      if (e.type === 'full') tags.push('<span class="tag gold">功课圆满 · 灵石 +' + e.stones + '</span>');
      if (e.type === 'achieve') tags.push('<span class="tag gold">成就「' + e.name + '」</span>');
    });

    var note = '';
    if (g.capped) note = '今日气海已满（' + E.capToday(s) + '）。上限随境界提升，明日再来。';
    if (g.mad) note = '今日淤塞过多，走火入魔，灵气收益已归零。明日重新开始。';

    var total = g.gained;
    var body = U.settle({
      title: o.name, sub: '修炼完成 · ' + U.fmtSec(o.sec), qi: total, tags: tags, note: note,
      story: null
    });

    var extra = '';
    if (res.chance) {
      extra += '<div class="story mt12" style="border-left-color:var(--gold);background:rgba(184,138,42,.06)"><div class="story-tag" style="color:var(--ochre)">奇遇</div><p class="story-text">' + U.esc(res.chance.text) + '</p><div class="small mt8">灵气 +' + res.chance.qi + (res.chance.stones ? ' · 灵石 +' + res.chance.stones : '') + '</div></div>';
    }

    showModal(body.replace('<div class="modal-f"', extra + '<div class="modal-f"'), function () {
      render();
    });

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
    var o = { id: g.id, name: g.name, qi: Math.round(g.qi * ratio), attrs: scaleAttrs(g.attrs, ratio), sec: sec, type: g.type, formal: sec >= 1200, fromRemind: prac.fromRemind };
    $('practice').hidden = true;
    $('practice').innerHTML = '';
    prac = null;
    var res = E.finishSession(s, o);
    logSession(o, res.gain.gained);
    E.tryAutoAdvance(s);
    save();
    A.play(res.gain.gained > 0 ? 'gain' : 'done');
    settleSession(o, res);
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
    var o = { id: q.id, name: q.name, qi: q.qi, attrs: q.attrs, sec: q.sec, type: q.id === 'water' ? 'walk' : (q.id === 'stand30' ? 'stretch' : 'cardio'), formal: q.formal };
    var res = E.finishSession(s, o);
    logSession(o, res.gain.gained);
    var moved = E.tryAutoAdvance(s);
    save();
    A.play(res.gain.gained > 0 ? 'gain' : 'done');
    settleSession(o, res);
    if (moved.length) toast('晋升：' + moved[moved.length - 1], 'good', 3200);
  }

  /* ---------- 渡劫 ---------- */
  function runBreak(force) {
    var b = E.breakStatus(s);
    if (!b.can && !force) { toast('条件未齐', 'bad'); return; }
    if (force && b.can) force = false;
    var ok = !force;
    var el = $('brk');
    var nk = E.nextRealmKey(s);
    var realmName = ok ? (nk ? D.REALMS[nk].name : '飞升') : '';
    el.innerHTML = '<div class="brk-anim' + (ok ? '' : ' brk-fail') + '">' +
      '<div class="brk-cloud"></div>' +
      '<div class="brk-bolt b1"></div><div class="brk-bolt b2"></div><div class="brk-bolt b3"></div>' +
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
      if (ok) {
        var r = E.doBreak(s);
        save();
        A.play('levelup');
        var tags = [];
        if (r.stones) tags.push('<span class="tag gold">灵石 +' + r.stones + '</span>');
        var nr = D.REALMS[r.realmKey];
        if (r.crossed) {
          tags.push('<span class="tag good">气海上限 ' + E.capToday(s) + '</span>');
          tags.push('<span class="tag good">解锁：' + U.esc(nr.unlock) + '</span>');
        }
        var head = '<div class="modal-t center">' + (r.crossed ? '突破 · ' + (r.flown ? '飞升' : nr.name) : '晋升 · ' + U.esc(r.newName)) + '</div>' +
          '<div class="modal-s center">' + U.esc(r.oldName) + ' → ' + U.esc(r.newName) + '</div>' +
          '<div class="center" style="font-family:var(--f-title);font-size:22px;color:var(--ochre);margin:6px 0 4px">' +
          (r.crossed ? U.esc(nr.motto) : '道心弥坚') + '</div>' +
          (tags.length ? '<div class="settle-row">' + tags.join('') + '</div>' : '') +
          (r.crossed ? '<div class="hero-body mt16">现实里你会感觉到：' + U.esc(nr.body) + '</div>' : '');
        var foot = '<div class="modal-f" style="justify-content:center"><button class="btn btn-main" data-act="modal-close">收下</button></div>';
        showModal('<div class="modal-box">' + head + foot + '</div>', function () { render(); });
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

  function tick() {
    if (!s || !s.profile) return;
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
      if (rn) rn.firstChild.nodeValue = Math.floor(sec / 60);
      var ringEl = document.querySelector('.ring svg');
      var st = E.sitState(s);
      if (ringEl && ringEl._lastState !== st) { ringEl._lastState = st; render(); }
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
          '<div class="row mt12"><span class="tag good">灵气 +' + g.qi + '</span>' + U.attrTags(g.attrs) + '</div>' +
          '<div class="mt12">' + steps + '</div>' +
          (warn ? '<div class="hero-body mt12" style="border-left-color:var(--cin);background:rgba(178,58,46,.06)">' + warn + '</div>' : ''),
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
              '<div class="q-qi">+' + g.qi + '</div></div>';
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
      case 'ai-save': {
        s.settings.ai.base = ($('aiBase').value || '').trim();
        s.settings.ai.key = ($('aiKey').value || '').trim();
        s.settings.ai.model = ($('aiModel').value || '').trim();
        if (s.settings.ai.on && (!s.settings.ai.base || !s.settings.ai.key)) {
          s.settings.ai.on = false;
          toast('地址或密钥为空，已改用内置文案', 'bad');
        } else {
          toast('已保存', 'good');
        }
        save();
        render();
        break;
      }
      case 'ai-test': {
        s.settings.ai.base = ($('aiBase').value || '').trim();
        s.settings.ai.key = ($('aiKey').value || '').trim();
        s.settings.ai.model = ($('aiModel').value || '').trim();
        s.settings.ai.on = !!(s.settings.ai.base && s.settings.ai.key);
        save();
        var msg = $('aiMsg');
        if (msg) msg.textContent = s.settings.ai.on ? '正在请说书人开口……' : '请先填地址和密钥';
        if (!s.settings.ai.on) return;
        Story.tell(s, 'morning').then(function (r) {
          if (msg) msg.innerHTML = (r.source === 'ai' ? '模型已接通：' : '未接通（' + U.esc(r.error || '') + '），已回落内置文案：') + '<br>' + U.esc(r.text);
          render();
          var m2 = $('aiMsg');
          if (m2) m2.innerHTML = (r.source === 'ai' ? '模型已接通：' : '未接通（' + U.esc(r.error || '') + '），已回落内置文案：') + '<br>' + U.esc(r.text);
        });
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

      /* 调试 */
      case 'dbg': dbg(d.op); break;

      case 'modal-close': closeModal(); break;
    }
  }

  function hideSitCard() {
    var el = $('sitcard');
    el.hidden = true;
    sitCardOn = false;
  }

  function dbg(op) {
    if (op === 'qi') { s.qi += 500; s.totalQi += 500; E.tryAutoAdvance(s); toast('修为 +500', 'good'); }
    if (op === 'attr') { D.ATTRS.forEach(function (a) { s.attrs[a.key] += 30; }); toast('五行各 +30', 'good'); }
    if (op === 'stones') { s.stones += 200; toast('灵石 +200', 'good'); }
    if (op === 'sit40') { s.sit.startTs = Date.now() - 40 * 60000; s.sit.lastTick = Date.now(); toast('久坐跳到 40 分', 'good'); }
    if (op === 'sit50') { s.sit.startTs = Date.now() - 50 * 60000; s.sit.lastTick = Date.now(); toast('久坐跳到 50 分', 'good'); }
    if (op === 'stand') { E.standUp(s, { fromRemind: true }); toast('起身一次', 'good'); }
    if (op === 'streak') { s.streak.count += 7; s.streak.best = Math.max(s.streak.best, s.streak.count); toast('道心 +7', 'good'); }
    if (op === 'trial') {
      s.stats.long30 = Math.max(1, s.stats.long30);
      s.stats.long45 = Math.max(1, s.stats.long45);
      s.streak.best = Math.max(s.streak.best, 100);
      D.ATTRS.forEach(function (a) { s.attrs[a.key] = Math.max(s.attrs[a.key], 130); });
      s.stats.totalDays = Math.max(s.stats.totalDays, 200);
      var hist = S.todayStr(new Date(Date.now() - 86400000));
      for (var i = 1; i <= 12; i++) {
        var k = S.todayStr(new Date(Date.now() - i * 86400000));
        s.history[k] = s.history[k] || { qi: 120, stand: 4, clog: 0, sitSec: 18000, maxSitSec: 3600, sessions: 2, sec: 1800, done: 3, full: false, feel: 'light', review: '' };
      }
      toast('试炼条件已补齐', 'good');
    }
    if (op === 'nextday') {
      s.daily.date = S.yestStr();
      E.rollDay(s);
      toast('已模拟跨天', 'good');
    }
    save();
    render();
  }

  /* ---------- 创角渲染 ---------- */
  function renderBoot() {
    $('boot').innerHTML = U.boot(bootStep, bootDraft);
  }

  /* ---------- 启动 ---------- */
  function boot() {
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
      Story.greet(s).then(function () { save(); if (cur === 'cave') render(); });
    }
    setInterval(tick, 1000);

    document.addEventListener('click', function (e) {
      var el = e.target.closest('[data-act]');
      if (!el) {
        if (e.target.id === 'modal') closeModal();
        return;
      }
      if (el.disabled) return;
      if (el.getAttribute('disabled') !== null) return;
      act(el.dataset.act, el);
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
