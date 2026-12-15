/* 坐忘诀 · 视图渲染（纯函数，返回 HTML 字符串） */
(function (global) {
  'use strict';

  var D = global.ZWData;
  var E = global.ZWEngine;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pct(a, b) { return b <= 0 ? 0 : Math.max(0, Math.min(100, Math.round(a / b * 100))); }
  function fmtSec(sec) {
    var m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    if (m >= 60) return Math.floor(m / 60) + ' 时 ' + (m % 60) + ' 分';
    return m + ' 分 ' + (s < 10 ? '0' : '') + s + ' 秒';
  }
  function fmtMin(sec) { return Math.floor(sec / 60) + ' 分'; }
  function attrName(k) {
    for (var i = 0; i < D.ATTRS.length; i++) if (D.ATTRS[i].key === k) return D.ATTRS[i].name;
    return k;
  }
  function attrTags(attrs) {
    if (!attrs) return '';
    return Object.keys(attrs).map(function (k) {
      return '<span class="tag good">' + attrName(k) + ' +' + attrs[k] + '</span>';
    }).join('');
  }

  function Story_aiLabel(s) {
    return !!(global.ZWStory && global.ZWStory.llmReady(s));
  }

  var REALM_COLOR = {
    lianqi: '#7fd4bc', zhuji: '#6fc7a8', jindan: '#f1dba0', yuanying: '#c79be8',
    huashen: '#7db4e6', fanxu: '#e2725b', dacheng: '#f6e6b4', dujie: '#e8b06a'
  };

  /* ---------- 角色形象：打坐修士（墨绿道袍 / 金饰 / 玉石莲台） ---------- */
  var FIG_SEQ = 0;
  function petal(x, y, w, h, fill, op) {
    return '<path d="M' + (x - w) + ' ' + y +
      ' C' + (x - w * 0.62).toFixed(1) + ' ' + (y - h).toFixed(1) + ', ' + (x + w * 0.62).toFixed(1) + ' ' + (y - h).toFixed(1) + ', ' + (x + w) + ' ' + y +
      ' C' + (x + w * 0.5).toFixed(1) + ' ' + (y + h * 0.42).toFixed(1) + ', ' + (x - w * 0.5).toFixed(1) + ' ' + (y + h * 0.42).toFixed(1) + ', ' + (x - w) + ' ' + y +
      ' Z" fill="' + fill + '" opacity="' + op + '" stroke="#d9b56c" stroke-width=".9" stroke-opacity=".45"/>';
  }

  function figure(s, cls) {
    var rk = E.realmKey(s);
    var col = REALM_COLOR[rk] || '#7fd4bc';
    var tier = Math.max(1, Math.min(8, E.stage(s).tier || 1));
    var id = 'fg' + (++FIG_SEQ);
    var cx = 130, cy = 138;

    /* 背光法阵：金环随境界递增 */
    var rings = '';
    for (var i = 0; i < tier; i++) {
      var rr = 58 + i * 9;
      rings += '<circle class="fg-ring' + (i % 2 ? ' rev' : '') + '" cx="' + cx + '" cy="' + cy + '" r="' + rr +
        '" fill="none" stroke="#d9b56c" stroke-width="' + (1.5 - i * 0.08).toFixed(2) + '"' +
        (i % 2 ? ' stroke-dasharray="2 9"' : '') + ' opacity="' + (0.5 - i * 0.04).toFixed(2) + '"/>';
    }
    rings += '<circle cx="' + cx + '" cy="' + cy + '" r="126" fill="none" stroke="#d9b56c" stroke-width="1" opacity=".22"/>';

    /* 光芒 */
    var rays = '';
    if (tier >= 4) {
      rays = '<g class="fg-rays" opacity=".24">';
      for (var k = 0; k < 18; k++) {
        var a = (Math.PI * 2 * k) / 18;
        rays += '<line x1="' + (cx + Math.cos(a) * 62).toFixed(1) + '" y1="' + (cy + Math.sin(a) * 62).toFixed(1) +
          '" x2="' + (cx + Math.cos(a) * 118).toFixed(1) + '" y2="' + (cy + Math.sin(a) * 118).toFixed(1) +
          '" stroke="#f1dba0" stroke-width="2.2" stroke-linecap="round"/>';
      }
      rays += '</g>';
    }

    /* 飞剑 */
    var sword = '';
    if (tier >= 6) {
      sword = '<g transform="rotate(-20 130 140)" opacity=".9">' +
        '<rect x="127" y="34" width="6" height="152" rx="3" fill="url(#' + id + 'blade)"/>' +
        '<rect x="114" y="184" width="32" height="6" rx="2" fill="#d9b56c"/>' +
        '<rect x="128" y="190" width="4" height="24" rx="2" fill="#3a2c14"/>' +
        '<circle cx="130" cy="218" r="4" fill="#6fc7a8"/>' +
        '</g>';
    }

    /* 飘带 */
    var ribbon = '';
    if (tier >= 4) {
      ribbon = '<path d="M88 152 C 42 140, 26 98, 56 68" fill="none" stroke="' + col + '" stroke-width="2.6" opacity=".6" stroke-linecap="round"/>' +
        '<path d="M172 152 C 218 140, 234 98, 204 68" fill="none" stroke="' + col + '" stroke-width="2.6" opacity=".6" stroke-linecap="round"/>';
    }

    /* 玉石莲台 */
    var lotus = '<ellipse cx="130" cy="264" rx="100" ry="13" fill="#173b33" stroke="#d9b56c" stroke-width="1" stroke-opacity=".45"/>';
    [-66, -22, 22, 66].forEach(function (o) { lotus += petal(130 + o, 252, 30, 24, '#2f7a66', 0.5); });
    if (tier >= 3) [-52, 0, 52].forEach(function (o) { lotus += petal(130 + o, 248, 26, 22, '#5fb89c', 0.55); });
    [-74, -37, 0, 37, 74].forEach(function (o) { lotus += petal(130 + o, 258, 22, 19, '#9be0c4', 0.88); });

    /* 灵气珠 */
    var orbs = '<circle class="fg-orb" cx="50" cy="98" r="4" fill="#f1dba0"/>' +
      '<circle class="fg-orb o2" cx="210" cy="106" r="3.4" fill="#a5e6cc"/>' +
      '<circle class="fg-orb o3" cx="62" cy="196" r="3" fill="#a5e6cc"/>' +
      '<circle class="fg-orb o4" cx="200" cy="192" r="3.8" fill="#f1dba0"/>';

    return '' +
      '<svg viewBox="0 0 260 300" class="' + (cls || '') + '" role="img" aria-label="打坐中的修士">' +
      '<defs>' +
      '<radialGradient id="' + id + 'aura"><stop offset="0" stop-color="' + col + '" stop-opacity="' + (0.26 + tier * 0.035).toFixed(2) + '"/><stop offset=".62" stop-color="' + col + '" stop-opacity=".07"/><stop offset="1" stop-color="' + col + '" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="' + id + 'robe" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#458a78"/><stop offset="1" stop-color="#1b3c35"/></linearGradient>' +
      '<linearGradient id="' + id + 'cloak" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#214840"/><stop offset="1" stop-color="#0f231f"/></linearGradient>' +
      '<radialGradient id="' + id + 'skin" cx=".4" cy=".35"><stop offset="0" stop-color="#f8e2cc"/><stop offset="1" stop-color="#e0b896"/></radialGradient>' +
      '<linearGradient id="' + id + 'blade" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#a5e6cc"/></linearGradient>' +
      '</defs>' +
      '<circle class="fg-aura" cx="' + cx + '" cy="' + cy + '" r="128" fill="url(#' + id + 'aura)"/>' +
      rays + rings + sword + ribbon +
      '<ellipse cx="130" cy="268" rx="92" ry="9" fill="#030908" opacity=".55"/>' +
      lotus +
      '<g class="fg-float">' +
      /* 外袍 */
      '<path d="M130 124 C 92 130, 68 170, 62 216 C 66 232, 96 244, 130 244 C 164 244, 194 232, 198 216 C 192 170, 168 130, 130 124 Z" fill="url(#' + id + 'cloak)"/>' +
      /* 盘腿 */
      '<path d="M58 214 C 42 240, 92 252, 130 250 C 168 252, 218 240, 202 214 C 186 198, 74 198, 58 214 Z" fill="#234a41"/>' +
      /* 道袍 */
      '<path d="M130 128 C 102 132, 84 166, 80 212 C 80 230, 102 240, 130 240 C 158 240, 180 230, 180 212 C 176 166, 158 132, 130 128 Z" fill="url(#' + id + 'robe)"/>' +
      /* 交领 */
      '<path d="M112 134 L130 170 L148 134" fill="none" stroke="#eadfc6" stroke-width="5" stroke-linejoin="round"/>' +
      '<path d="M117 136 L130 163 L143 136" fill="none" stroke="#d9b56c" stroke-width="1.4" stroke-linejoin="round"/>' +
      /* 腰带与玉佩 */
      '<path d="M84 196 C 110 208, 150 208, 176 196" fill="none" stroke="#d9b56c" stroke-width="3" opacity=".85"/>' +
      '<line x1="130" y1="206" x2="130" y2="222" stroke="#d9b56c" stroke-width="1.2"/>' +
      '<circle cx="130" cy="226" r="5" fill="#6fc7a8" stroke="#a5e6cc" stroke-width="1"/>' +
      /* 袖 */
      '<path d="M78 184 C 96 210, 164 210, 182 184 C 174 166, 86 166, 78 184 Z" fill="#2f6156" stroke="#d9b56c" stroke-width="1" stroke-opacity=".5"/>' +
      /* 手 */
      '<ellipse cx="130" cy="192" rx="15" ry="8" fill="url(#' + id + 'skin)"/>' +
      '<path d="M120 190 q5 -6 10 -1 M130 189 q5 -6 10 0" stroke="#c99a78" stroke-width="1.2" fill="none"/>' +
      /* 颈 */
      '<rect x="122" y="120" width="16" height="18" rx="4" fill="#dcae8c"/>' +
      /* 头 */
      '<circle cx="130" cy="104" r="25" fill="url(#' + id + 'skin)"/>' +
      /* 发 */
      '<path d="M105 106 C 100 70, 160 70, 155 106 C 150 86, 110 86, 105 106 Z" fill="#0f1513"/>' +
      '<path d="M105 104 C 101 116, 102 126, 106 132" stroke="#0f1513" stroke-width="4" fill="none" stroke-linecap="round"/>' +
      '<path d="M155 104 C 159 116, 158 126, 154 132" stroke="#0f1513" stroke-width="4" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="130" cy="70" rx="11" ry="12" fill="#0f1513"/>' +
      /* 发簪 */
      '<line x1="112" y1="66" x2="148" y2="74" stroke="#d9b56c" stroke-width="2.6" stroke-linecap="round"/>' +
      '<circle cx="150" cy="75" r="3.2" fill="#6fc7a8"/>' +
      /* 眉眼 */
      '<path d="M114 100 q7 -3 13 -1" stroke="#2a2018" stroke-width="1.3" fill="none" opacity=".7"/>' +
      '<path d="M133 99 q6 -2 13 1" stroke="#2a2018" stroke-width="1.3" fill="none" opacity=".7"/>' +
      '<path d="M116 108 q6 4 12 0" stroke="#2a2018" stroke-width="2" fill="none" stroke-linecap="round"/>' +
      '<path d="M132 108 q6 4 12 0" stroke="#2a2018" stroke-width="2" fill="none" stroke-linecap="round"/>' +
      '<path d="M125 119 q5 3 10 0" stroke="#b0604c" stroke-width="1.6" fill="none" stroke-linecap="round"/>' +
      (tier >= 3 ? '<circle cx="130" cy="93" r="2.2" fill="#dd6a53"/>' : '') +
      '</g>' +
      orbs +
      '</svg>';
  }

  /* ---------- 五行雷达 ---------- */
  function radar(s) {
    var n = D.ATTRS.length, R = 66, cx = 110, cy = 110;
    var maxV = 180;
    function pt(i, r) {
      var a = -Math.PI / 2 + i * 2 * Math.PI / n;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    }
    var grid = '';
    [0.33, 0.66, 1].forEach(function (k) {
      var p = [];
      for (var i = 0; i < n; i++) { var q = pt(i, R * k); p.push(q[0].toFixed(1) + ',' + q[1].toFixed(1)); }
      grid += '<polygon points="' + p.join(' ') + '" fill="' + (k === 1 ? 'rgba(4,12,10,.35)' : 'none') + '" stroke="rgba(217,181,108,.2)" stroke-width="1"/>';
    });
    var axis = '';
    for (var i2 = 0; i2 < n; i2++) {
      var e = pt(i2, R);
      axis += '<line x1="' + cx + '" y1="' + cy + '" x2="' + e[0].toFixed(1) + '" y2="' + e[1].toFixed(1) + '" stroke="rgba(217,181,108,.14)" stroke-width="1"/>';
    }
    var pts = [], dots = '', labels = '';
    D.ATTRS.forEach(function (a, i) {
      var v = Math.min(1, (s.attrs[a.key] || 0) / maxV);
      var p = pt(i, R * Math.max(0.06, v));
      pts.push(p[0].toFixed(1) + ',' + p[1].toFixed(1));
      dots += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="6" fill="' + a.color + '" opacity=".25"/>' +
        '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3.6" fill="' + a.color + '"/>';
      var lp = pt(i, R + 22);
      labels += '<text x="' + lp[0].toFixed(1) + '" y="' + lp[1].toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="14" fill="' + a.color + '" font-family="var(--f-title)">' + a.name + '</text>';
    });
    return '<svg viewBox="0 0 220 220" role="img" aria-label="五行属性雷达">' + grid + axis +
      '<polygon points="' + pts.join(' ') + '" fill="rgba(111,199,168,.24)" stroke="#6fc7a8" stroke-width="1.8" stroke-linejoin="round"/>' + dots + labels + '</svg>';
  }

  function ring(pctVal, color, size) {
    size = size || 200;
    var r = 86, c = 2 * Math.PI * r;
    var off = c * (1 - Math.max(0, Math.min(100, pctVal)) / 100);
    return '<svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="' + r + '" fill="none" stroke="rgba(217,181,108,.13)" stroke-width="12"/>' +
      '<circle cx="100" cy="100" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="12" stroke-linecap="round" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '" style="transition:stroke-dashoffset .6s ease"/></svg>';
  }

  /* ---------- 顶栏与导航 ---------- */
  function top(s) {
    var st = E.stage(s);
    var state = E.sitState(s);
    var p = pct(s.qi, st.cost);
    var fillCls = state === 'clog' && !E.isShield(s) ? 'clog' : (s.qi >= st.cost ? 'full' : '');
    var stateText = { clear: '畅通', warn: '预警', clog: '淤塞' }[state];
    return '' +
      '<div class="top-stage">' + esc(st.name) + '</div>' +
      '<div class="top-qi"><div class="qi-bar"><div class="qi-fill ' + fillCls + '" style="width:' + p + '%"></div></div>' +
      '<div class="top-qi-t">修为 ' + s.qi + ' / ' + st.cost + ' · 今日灵气 ' + s.daily.qi + ' / ' + E.capToday(s) + '</div></div>' +
      '<div class="top-r">' +
      '<span class="chip' + (s.daily.rest ? ' chip-rest' : '') + '" title="今日计入灵气的运动时长">' +
      (s.daily.rest ? '调息 ' : '运动 ') + '<b>' + Math.floor((s.daily.secCounted || 0) / 60) + '</b>/' + Math.floor(E.secCapToday(s) / 60) + ' 分</span>' +
      '<span class="chip chip-sit ' + state + '" data-act="go" data-view="guard" style="cursor:pointer">' + stateText + ' <b>' + Math.floor(E.sitSec(s) / 60) + '</b> 分</span>' +
      '<span class="chip">道心 <b>' + s.streak.count + '</b> 天</span>' +
      '<span class="chip">灵石 <b>' + s.stones + '</b></span>' +
      '</div>';
  }

  var NAV = [
    { id: 'cave', name: '洞府', ic: '府' },
    { id: 'practice', name: '修行', ic: '修' },
    { id: 'gongfu', name: '功法', ic: '诀' },
    { id: 'map', name: '修炼地图', ic: '图' },
    { id: 'shifu', name: '师尊', ic: '师' },
    { id: 'guard', name: '久坐守护', ic: '守' },
    { id: 'dujie', name: '渡劫', ic: '劫' },
    { id: 'path', name: '道途', ic: '途' },
    { id: 'treasure', name: '藏宝阁', ic: '藏' },
    { id: 'settings', name: '设置', ic: '设' }
  ];

  function nav(s, cur, debug) {
    var b = E.breakStatus(s);
    var list = NAV.slice();
    if (debug) list.push({ id: 'dev', name: '天机阁', ic: '机' });
    var sf = global.ZWShifu ? global.ZWShifu.ensure(s) : null;
    var today = global.ZWStore ? global.ZWStore.todayStr() : '';
    return list.map(function (n) {
      var badge = '';
      if (n.id === 'dujie' && b.can) badge = '<span class="nav-badge">可渡</span>';
      if (n.id === 'guard' && E.sitState(s) === 'clog') badge = '<span class="nav-badge">淤塞</span>';
      if (n.id === 'practice' && E.suggestRest(s)) badge = '<span class="nav-badge">宜调息</span>';
      if (n.id === 'shifu' && sf && (!sf.plan || sf.plan.date !== today)) badge = '<span class="nav-badge">待排</span>';
      return '<div class="nav-item' + (cur === n.id ? ' on' : '') + '" data-act="go" data-view="' + n.id + '"><span class="nav-ic">' + n.ic + '</span>' + n.name + badge + '</div>';
    }).join('');
  }

  /* ---------- 洞府 ---------- */
  function cave(s) {
    var st = E.stage(s), r = E.realm(s);
    var p = pct(s.qi, st.cost);
    var fillCls = E.sitState(s) === 'clog' && !E.isShield(s) ? 'clog' : (s.qi >= st.cost ? 'full' : '');
    var latest = s.story.log[0];
    var tasks = E.taskProgress(s);
    var doneCount = tasks.filter(function (t) { return t.done; }).length;
    var bal = E.attrBalance(s);
    var next = E.nextMult(s);
    var brk = E.breakStatus(s);
    var cap = E.capToday(s);
    var secCap = E.secCapToday(s);
    var secCounted = s.daily.secCounted || 0;
    var weekLeft = E.secLeftWeek(s);
    var nextUnlock = nextUnlockInfo(s);

    var h = '';

    /* 调息日横幅 */
    if (s.daily.rest) {
      h += '<div class="banner rest"><div class="banner-t">今日调息</div>' +
        '<div class="banner-b">' + (s.daily.restDone
          ? '调息已完成。身体在恢复，今天不必再练。'
          : '今天不考核功课，连击不会断。做一次呼吸或拉伸就算完成调息。') + '</div>' +
        (s.daily.restDone ? '' : '<button class="btn btn-sm btn-jade" data-act="go" data-view="practice">去调息</button>') + '</div>';
    } else if (E.suggestRest(s)) {
      h += '<div class="banner"><div class="banner-t">今日宜调息</div>' +
        '<div class="banner-b">已连续修行 ' + s.streak.count + ' 天。身体需要恢复，本周还可调息 ' + E.restLeft(s) + ' 天。调息不断连击。</div>' +
        '<button class="btn btn-sm" data-act="rest-set">今日调息</button></div>';
    }

    /* 一、舞台：我是谁 + 修为进度 + 境界阶梯 */
    h += '<div class="card"><div class="stage">';
    h += '<div class="stage-art">' + figure(s) + '</div>';
    h += '<div>';
    h += '<h1 class="hero-name">' + esc(s.profile.name) + '<span class="hero-realm">' + esc(st.name) + '</span></h1>';
    h += '<p class="hero-motto">' + esc(r.motto) + '</p>';
    h += '<div class="hero-body">' + esc(r.body) + '</div>';
    h += '<div class="hero-qi"><div class="hero-qi-n"><span class="big">' + s.qi + '</span><span class="of">/ ' + st.cost + ' 灵气</span>' +
      '<span class="small muted" style="margin-left:auto">' + (s.qi >= st.cost ? (brk.can ? '修为已满，可渡劫' : '修为已满') : '距突破还差 ' + (st.cost - s.qi)) + '</span></div>' +
      '<div class="qi-bar mt8"><div class="qi-fill ' + fillCls + '" style="width:' + p + '%"></div></div></div>';
    /* 境界阶梯 */
    h += '<div class="ladder">' + E.REALM_ORDER.map(function (k) {
      var start = E.REALM_START[k];
      var cur = E.realmKey(s) === k && !s.flown;
      var past = !cur && (s.stage > start || s.flown);
      return '<div class="ladder-i' + (cur ? ' on' : (past ? ' past' : '')) + '"><div class="ladder-dot"></div>' +
        '<div class="ladder-n">' + D.REALMS[k].name.replace('期', '') + '</div></div>';
    }).join('') + '</div>';
    h += '<div class="hero-stats">' +
      '<div class="stat"><div class="stat-n">' + s.daily.qi + '<span class="small muted">/' + cap + '</span></div><div class="stat-l">今日灵气</div></div>' +
      '<div class="stat"><div class="stat-n">' + Math.floor(secCounted / 60) + '<span class="small muted">/' + Math.floor(secCap / 60) + ' 分</span></div><div class="stat-l">今日运动</div></div>' +
      '<div class="stat"><div class="stat-n">' + s.daily.stand + '</div><div class="stat-l">今日起身</div></div>' +
      '<div class="stat"><div class="stat-n">' + s.streak.count + '<span class="small muted"> 天</span></div><div class="stat-l">道心连击</div></div>' +
      '</div>';
    h += '<div class="row mt16">' +
      '<button class="btn btn-main btn-lg" data-act="go" data-view="practice">' + (s.daily.rest ? '去调息' : '开始今日修炼') + '</button>' +
      '<button class="btn" data-act="go" data-view="gongfu">翻阅功法</button>' +
      (brk.can ? '<button class="btn btn-jade" data-act="go" data-view="dujie">前往渡劫</button>' : '') +
      '</div>';
    h += '</div></div></div>';

    /* 二、今日目标：三维进度，看得见"今天还差什么" */
    h += '<div class="card"><div class="card-h"><h2 class="card-t">今日目标</h2>' +
      '<span class="card-sub">' + (s.daily.rest ? '调息日只求动一动' : '修满即止，不必过量') + '</span>' +
      '<div class="right"><button class="btn btn-sm" data-act="go" data-view="practice">去修行</button></div></div>';
    h += '<div class="goals">';
    h += goalItem('灵气', s.daily.qi, cap, s.daily.qi >= cap, '气海已满');
    h += goalItem('运动时长', Math.floor(secCounted / 60), Math.floor(secCap / 60), secCounted >= secCap, '已达上限', ' 分');
    h += goalItem('功课', doneCount, D.TASKS.length, doneCount >= D.TASKS.length, '功课圆满', ' 门');
    h += '</div>';
    if (secCounted >= secCap) {
      h += '<div class="small mt12" style="color:var(--jade)">今日运动量已达标。多练不会多给灵气，身体需要恢复。</div>';
    } else if (weekLeft < 3600) {
      h += '<div class="small mt12" style="color:var(--ochre)">本周运动时长还剩 ' + Math.floor(weekLeft / 60) + ' 分钟。接近上限时该安排调息了。</div>';
    } else if (next) {
      h += '<div class="small muted mt12">道心再连 ' + (next.d - s.streak.count) + ' 天，灵气加成升至 ' + next.m + ' 倍</div>';
    } else if (s.streak.count >= 30) {
      h += '<div class="small muted mt12">道心已至圆满，灵气加成 1.5 倍</div>';
    }
    h += '</div>';

    /* 三、今日功课 */
    h += '<div class="card"><div class="card-h"><h2 class="card-t">今日功课</h2><span class="card-sub">' +
      (s.daily.rest ? '调息日不考核' : doneCount + ' / ' + D.TASKS.length + ' · 完成 2 门即算修行') + '</span></div>';
    h += '<div class="tasks4">' + tasks.map(function (t) {
      return '<div class="task' + (t.done ? ' done' : '') + (s.daily.rest ? ' restdim' : '') + '"><div class="task-ic">' + (t.done ? '成' : t.name.charAt(0)) + '</div>' +
        '<div class="task-b"><div class="task-n">' + t.name + '</div><div class="task-d">' + t.desc + '</div></div>' +
        '<div class="task-p">' + t.p + '</div></div>';
    }).join('') + '</div>';
    h += '</div>';

    /* 四、下一步解锁预告：给一个"再往前一点"的盼头 */
    if (nextUnlock) {
      h += '<div class="card"><div class="card-h"><h2 class="card-t">前路</h2><span class="card-sub">下一个解锁</span></div>';
      h += '<div class="nextunlock"><div class="nu-seal" style="background:' + D.TIER_COLOR[nextUnlock.tier] + '">' + nextUnlock.seal + '</div>' +
        '<div class="nu-b"><div class="nu-n">' + esc(nextUnlock.name) + '<span class="gf-tier" style="color:' + D.TIER_COLOR[nextUnlock.tier] + '">' + D.TIER_NAME[nextUnlock.tier] + '</span></div>' +
        '<div class="nu-d">修至「' + esc(nextUnlock.needName) + '」解锁 · ' + esc(nextUnlock.desc) + '</div>' +
        '<div class="progress"><i style="width:' + pct(s.stage, nextUnlock.minStage) + '%"></i></div>' +
        '<div class="small muted mt8">当前 ' + esc(st.name) + ' → 还差 ' + (nextUnlock.minStage - s.stage) + ' 阶</div></div></div>';
      h += '</div>';
    }

    /* 五、说书人 + 五行 */
    h += '<div class="grid g2">';
    h += '<div class="card"><div class="card-h"><h2 class="card-t">说书人</h2><span class="card-sub">' +
      (Story_aiLabel(s) ? '已接入大模型' : '内置文案') + '</span><div class="right">' +
      '<button class="btn btn-sm" data-act="story-ask">再讲一段</button>' +
      '<button class="btn btn-sm btn-ghost" data-act="go" data-view="path">全部记录</button></div></div>';
    if (latest) {
      h += '<div class="story"><div class="story-tag">' + esc(latest.tag) +
        (latest.meta && latest.meta.src === 'ai' ? '<span class="src">· AI 生成</span>' : '') +
        (latest.meta && latest.meta.err ? '<span class="src">· AI 未接通，已用本地文案</span>' : '') +
        '</div><p class="story-text">' + esc(latest.text) + '</p></div>';
    } else {
      h += '<div class="story"><p class="story-text">今日尚无记载。完成一次修炼，说书人会为你记上一笔。</p></div>';
    }
    h += '<div class="row mt12"><button class="btn btn-sm btn-ghost" data-act="go" data-view="map">看修炼地图</button>' +
      '<button class="btn btn-sm btn-ghost" data-act="go" data-view="map">运动 ↔ 修炼对照</button></div>';
    h += '</div>';

    h += '<div class="card"><div class="card-h"><h2 class="card-t">五行</h2><span class="card-sub">总点 ' + E.attrTotal(s) + ' / ' + (E.attrCapPoints(s) * 5) + '</span></div>';
    h += '<div class="grid" style="grid-template-columns:168px 1fr;gap:12px;align-items:center"><div>' + radar(s) + '</div><div>' +
      D.ATTRS.map(function (a) {
        var v = s.attrs[a.key] || 0, lv = E.attrLevel(v);
        var fx = E.attrFx(s, a.key);
        return '<div class="attr"><div class="attr-wx" style="background:' + a.color + '">' + a.wx + '</div>' +
          '<div class="attr-b"><div class="attr-n">' + a.name + '<span class="lv">' + (lv + 1) + ' 重</span>' +
          '<span class="lv">' + attrFxText(a.key, fx) + '</span></div>' +
          '<div class="attr-bar"><i style="width:' + pct(v, E.attrCapPoints(s)) + '%;background:' + a.color + '"></i></div></div>' +
          '<div class="attr-p">' + v + ' 点</div></div>';
      }).join('') + '</div></div>';
    h += '<div class="small ' + (bal.ok ? 'muted' : '') + ' mt12" style="' + (bal.ok ? '' : 'color:var(--cin)') + '">' +
      (bal.exempt ? '五行尚浅，暂不考核均衡。' : bal.ok ? '五行均衡，可以冲击更高境界。' : '五行失衡：最弱 ' + bal.min + ' 点，最强 ' + bal.max + ' 点。渡劫需最弱不低于最强四成。') + '</div>';
    h += '</div>';
    h += '</div>';
    return h;
  }

  function goalItem(name, cur, goal, done, doneText, unit) {
    var p = pct(cur, goal);
    return '<div class="goal' + (done ? ' done' : '') + '">' +
      '<div class="goal-h"><span class="goal-n">' + name + '</span>' +
      '<span class="goal-v">' + cur + '<span class="small muted">/' + goal + (unit || '') + '</span></span></div>' +
      '<div class="progress"><i style="width:' + p + '%"></i></div>' +
      '<div class="goal-s">' + (done ? doneText : '还差 ' + Math.max(0, goal - cur) + (unit || '')) + '</div></div>';
  }

  function attrFxText(key, fx) {
    if (key === 'po' || key === 'jin') return fx.pct > 0 ? '+' + Math.round(fx.pct * 100) + '% 灵气' : '';
    if (key === 'hai') return fx.capAdd > 0 ? '上限 +' + fx.capAdd : '';
    if (key === 'shen') return fx.chance > 0 ? '奇遇 +' + Math.round(fx.chance * 100) + '%' : '';
    if (key === 'fa') return fx.stand > 0 ? '起身 +' + fx.stand : '';
    return '';
  }

  /* 下一个将解锁的功法 */
  function nextUnlockInfo(s) {
    var list = D.GONGFU.filter(function (g) { return g.minStage > s.stage; });
    if (!list.length) return null;
    list.sort(function (a, b) { return a.minStage - b.minStage; });
    var g = list[0];
    return { name: g.name, seal: g.seal, tier: g.tier, minStage: g.minStage, needName: D.STAGES[g.minStage].name, desc: g.desc };
  }

  /* ---------- 修行 ---------- */
  function practice(s) {
    var tasks = E.taskProgress(s);
    var doneCount = tasks.filter(function (t) { return t.done; }).length;
    var cap = E.capToday(s), secCap = E.secCapToday(s);
    var secCounted = s.daily.secCounted || 0;
    var weekLeft = E.secLeftWeek(s);
    var h = '';

    /* 调息日状态 */
    if (s.daily.rest) {
      h += '<div class="banner rest"><div class="banner-t">今日调息</div>' +
        '<div class="banner-b">' + (s.daily.restDone
          ? '调息已完成，灵石 +' + D.LIMIT.restStones + '。今天不必再练。'
          : '做一次呼吸或拉伸就算完成调息。气海上限减半，时长上限 ' + Math.floor(D.LIMIT.restSec / 60) + ' 分钟。') + '</div>' +
        (s.daily.sessions === 0 ? '<button class="btn btn-sm" data-act="rest-cancel">取消调息</button>' : '') + '</div>';
    }

    /* 一、强度与上限 */
    h += '<div class="card"><div class="card-h"><h2 class="card-t">修炼强度</h2><span class="card-sub">强度决定主修时长与气海上限</span></div>';
    h += '<div class="grid g3" style="gap:9px">' + Object.keys(D.TIER_MODE).map(function (k) {
      var m = D.TIER_MODE[k];
      var on = s.profile.mode === k;
      var c = Math.round(E.stage(s).cap * ({ sanxiu: 1, kuxiu: 1.15, biguan: 1.3 })[k]);
      return '<div class="opt' + (on ? ' on' : '') + '" data-act="set-mode" data-mode="' + k + '">' +
        '<div class="opt-t">' + m.name + '<span class="small muted"> · ' + m.min + ' 分</span></div>' +
        '<div class="opt-d">' + esc(m.desc) + '</div>' +
        '<div class="opt-d" style="color:var(--ochre)">气海上限 ' + c + '</div></div>';
    }).join('') + '</div>';
    h += '<div class="goals mt16">' +
      goalItem('今日灵气', s.daily.qi, cap, s.daily.qi >= cap, '气海已满') +
      goalItem('今日运动', Math.floor(secCounted / 60), Math.floor(secCap / 60), secCounted >= secCap, '已达上限', ' 分') +
      goalItem('本周运动', Math.floor((s.weekly.sec || 0) / 60), Math.floor(D.LIMIT.weeklySec / 60), (s.weekly.sec || 0) >= D.LIMIT.weeklySec, '本周已满', ' 分') +
      '</div>';
    h += '<div class="small muted mt12">三层上限：每日灵气、每日 ' + Math.floor(D.LIMIT.dailySec / 60) + ' 分钟、每周 ' + Math.floor(D.LIMIT.weeklySec / 60) + ' 分钟。' +
      '到达上限后多练不再给灵气，这是保护，不是限制。' +
      (weekLeft < 3600 ? '<br><span style="color:var(--ochre)">本周还剩 ' + Math.floor(weekLeft / 60) + ' 分钟，该安排调息了。</span>' : '') + '</div>';
    h += '</div>';

    /* 二、调息日 */
    h += '<div class="card"><div class="card-h"><h2 class="card-t">调息日</h2><span class="card-sub">休息也是修行</span></div>';
    h += '<div class="row"><div style="flex:1;min-width:200px">' +
      '<div class="small">每周可调息 ' + D.LIMIT.restPerWeek + ' 天，本周还剩 <b class="num" style="color:var(--gold2)">' + E.restLeft(s) + '</b> 天。</div>' +
      '<div class="small muted mt8">调息日不考核功课、连击不断、气海上限减半。做一次呼吸或拉伸即完成调息，灵石 +' + D.LIMIT.restStones + '。</div>' +
      '</div>';
    if (s.daily.rest) {
      h += '<button class="btn" data-act="rest-cancel"' + (s.daily.sessions > 0 ? ' disabled' : '') + '>取消调息</button>';
    } else {
      h += '<button class="btn btn-jade" data-act="rest-set"' + (!E.canRest(s) ? ' disabled' : '') + '>今日调息</button>';
    }
    h += '</div>';
    if (!s.daily.rest && s.daily.sessions > 0) h += '<div class="small muted mt8">今日已修炼过，明日再调息。</div>';
    if (!s.daily.rest && s.daily.sessions === 0 && E.restLeft(s) <= 0) h += '<div class="small muted mt8">本周调息次数已用尽，下周一重置。</div>';
    h += '</div>';

    /* 三、四门功课 */
    h += '<div class="card"><div class="card-h"><h2 class="card-t">四门功课</h2><span class="card-sub">' +
      (s.daily.rest ? '调息日不考核' : '已完成 ' + doneCount + ' / ' + D.TASKS.length + ' · 完成 2 门即算今日修行') + '</span></div>';
    h += '<div class="grid g2" style="gap:9px">' + tasks.map(function (t) {
      var tk = D.TASKS.filter(function (x) { return x.id === t.id; })[0] || {};
      return '<div class="task' + (t.done ? ' done' : '') + (s.daily.rest ? ' restdim' : '') + '"><div class="task-ic">' + (t.done ? '成' : t.name.charAt(0)) + '</div>' +
        '<div class="task-b"><div class="task-n">' + t.name + '<span class="small muted"> · 灵气 +' + E.qiOf(s, tk.qi) + ' · 灵石 +' + (tk.stones || 0) + '</span></div><div class="task-d">' + t.desc + '</div></div>' +
        '<div class="task-p">' + t.p + '</div></div>';
    }).join('') + '</div>';
    h += '</div>';

    /* 四、周常功课 */
    var wk = E.weeklyProgress(s);
    h += '<div class="card"><div class="card-h"><h2 class="card-t">周常功课</h2><span class="card-sub">每周一重置 · 完成给灵石</span></div>';
    h += '<div class="grid" style="gap:9px">' + wk.map(function (q) {
      return '<div class="task' + (q.done ? ' done' : '') + '"><div class="task-ic">' + (q.done ? '成' : '周') + '</div>' +
        '<div class="task-b"><div class="task-n">' + q.name + '<span class="small muted"> · 灵石 +' + q.stones + '</span></div><div class="task-d">' + q.desc + '</div>' +
        '<div class="progress mt8"><i style="width:' + pct(q.cur, q.goal) + '%"></i></div></div>' +
        '<div class="task-p">' + q.cur + ' / ' + q.goal + '</div></div>';
    }).join('') + '</div>';
    h += '</div>';

    h += '<div class="card"><div class="card-h"><h2 class="card-t">快捷打卡</h2><span class="card-sub">已经做完了，直接记一笔</span>' +
      '<div class="right"><button class="btn btn-sm" data-act="go" data-view="gongfu">跟练功法</button></div></div>';
    h += '<div class="grid g2" style="gap:9px">' + D.QUICK.map(function (q) {
      var left = E.quickLeft(s, q);
      var dis = left !== null && left <= 0;
      return '<div class="q" data-act="quick" data-id="' + q.id + '"' + (dis ? ' disabled' : '') + '>' +
        '<div class="q-ic">' + q.icon + '</div><div class="q-b">' + q.name +
        (left !== null ? ' <span class="small muted">今日剩 ' + Math.max(0, left) + ' 次</span>' : '') + '</div>' +
        '<div class="q-qi">+' + E.qiOf(s, q.qi) + '</div></div>';
    }).join('') + '</div>';
    h += '<div class="small muted mt12">灵气按时长与组数计价，不按重量和速度。硬撑不会多给一分。</div>';
    h += '</div>';

    h += '<div class="card"><div class="card-h"><h2 class="card-t">睡前收功</h2><span class="card-sub">一句复盘，功课才圆满</span></div>';
    h += '<div class="field"><label>今天身体的感觉</label><div class="opts" style="grid-template-columns:repeat(4,1fr)">' +
      D.FEELS.map(function (f) {
        return '<div class="opt' + (s.daily.feel === f.id ? ' on' : '') + '" data-act="set-feel" data-feel="' + f.id + '"><div class="opt-t center">' + f.name + '</div></div>';
      }).join('') + '</div></div>';
    h += '<div class="field mb0"><label>一句话复盘</label>' +
      '<textarea class="input" id="reviewInput" maxlength="80" placeholder="今天久坐有没有变少？明天最想做什么？">' + esc(s.daily.review || '') + '</textarea>' +
      '<div class="row mt8"><button class="btn btn-main btn-sm" data-act="save-review">记下</button>' +
      '<span class="small muted">写完即完成「睡前收功」（还需完成一次拉伸类功法）</span></div></div>';
    h += '</div>';

    var logs = s.daily.logs || [];
    h += '<div class="card"><div class="card-h"><h2 class="card-t">今日所修</h2><span class="card-sub">' + logs.length + ' 次 · 共 ' + fmtSec(s.daily.sec) + '</span></div>';
    if (!logs.length) {
      h += '<div class="muted small">今日尚未修炼。起身走一分钟，也算。</div>';
    } else {
      h += '<div class="grid" style="gap:8px">' + logs.slice().reverse().map(function (l) {
        var d = new Date(l.t);
        return '<div class="row" style="justify-content:space-between;border-bottom:1px dashed var(--line);padding-bottom:6px">' +
          '<div><span class="small muted">' + S_pad(d) + '</span> ' + esc(l.name) + '</div>' +
          '<div class="small"><span class="num" style="color:var(--jade)">+' + l.qi + ' 灵气</span>' +
          (l.attrs ? ' · ' + Object.keys(l.attrs).map(function (k) { return attrName(k) + '+' + l.attrs[k]; }).join(' ') : '') + '</div></div>';
      }).join('') + '</div>';
    }
    h += '</div>';
    return h;
  }
  function S_pad(d) { return (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes(); }

  /* ---------- 功法 ---------- */
  function gongfu(s) {
    var list = E.gongfuList(s);
    var unlocked = list.filter(function (x) { return !x.locked; }).length;
    var full = list.filter(function (x) { return !x.locked && x.gf.level >= 3; }).length;
    var h = '<div class="card"><div class="card-h"><h2 class="card-t">功法阁</h2>' +
      '<span class="card-sub">已解锁 ' + unlocked + ' / ' + list.length + ' · 圆满 ' + full + ' 门</span></div>';
    h += '<div class="small muted">每门功法修满次数可晋熟练度：入门 → 小成（3 次）→ 大成（10 次）→ 圆满（25 次），每级灵气加成 +10%。' +
      '当前境界灵气倍率 ×' + E.realmMult(s) + '，倍率随境界提升。</div>';
    for (var t = 1; t <= 5; t++) {
      var arr = list.filter(function (x) { return x.g.tier === t; });
      if (!arr.length) continue;
      var got = arr.filter(function (x) { return !x.locked; }).length;
      h += '<div class="tier-h" style="color:' + D.TIER_COLOR[t] + '">' + D.TIER_NAME[t] + '<span class="line"></span>' +
        '<span class="small muted" style="font-family:var(--f-body)">' + got + ' / ' + arr.length + ' 已解锁</span></div>';
      h += '<div class="grid g2">' + arr.map(function (x) {
        var g = x.g, gf = x.gf;
        var lv = gf.level;
        var pips = D.GF_LEVELS.map(function (l) {
          return '<i class="gf-pip' + (lv >= l.n ? ' on' : '') + '"></i>';
        }).join('');
        var prog = gf.next
          ? '<div class="gf-prog"><div class="progress"><i style="width:' + pct(gf.count, gf.next.need) + '%"></i></div>' +
            '<span class="small muted">' + gf.count + ' / ' + gf.next.need + ' 次 → ' + gf.next.name + '</span></div>'
          : '<div class="gf-prog"><span class="small" style="color:var(--gold2)">已圆满 · 修习 ' + gf.count + ' 次</span></div>';
        return '<div class="gf' + (x.locked ? ' locked' : '') + '" data-act="gf" data-id="' + g.id + '">' +
          '<div class="gf-seal" style="background:' + D.TIER_COLOR[g.tier] + '">' + g.seal + '</div>' +
          '<div class="gf-b"><div class="gf-n">' + g.name + '<span class="gf-tier" style="color:' + D.TIER_COLOR[g.tier] + '">' + D.TIER_NAME[g.tier] + '</span>' +
          (x.locked ? '' : '<span class="gf-lv">' + gf.name + '</span>') + '</div>' +
          '<div class="gf-meta">' + D.TYPE_NAME[g.type] + ' · ' + fmtMin(g.dur) + ' · 灵气 +' + g.qi +
          (x.locked ? '' : ' <span style="color:var(--jade)">（当前境界实得 +' + x.realQi + '）</span>') + ' · ' +
          Object.keys(g.attrs).map(function (k) { return attrName(k) + '+' + g.attrs[k]; }).join(' ') + '</div>' +
          (x.locked
            ? '<div class="gf-desc">需修至「' + esc(x.needName) + '」方可解锁。</div>'
            : '<div class="gf-pips">' + pips + '<span class="small muted">熟练 +' + Math.round(gf.bonus * 100) + '% · 属性 +' + Math.max(0, x.bonusPct - Math.round(gf.bonus * 100)) + '%</span></div>' + prog +
              '<div class="gf-desc">' + esc(g.desc) + '</div>') +
          '</div></div>';
      }).join('') + '</div>';
    }
    h += '</div>';
    return h;
  }

  /* ---------- 修炼地图 ---------- */
  function map(s) {
    var nodes = E.mapNodes(s);
    var cv = E.curve(s);
    var st = E.stage(s);
    var h = '';

    /* 一、成长曲线总览 */
    h += '<div class="card"><div class="card-h"><h2 class="card-t">道途总览</h2>' +
      '<span class="card-sub">共 ' + D.STAGES.length + ' 阶 · ' + E.REALM_ORDER.length + ' 境</span></div>';
    h += '<div class="hero-qi-n"><span class="big">' + cv.pct + '</span><span class="of">% 已走完</span>' +
      '<span class="small muted" style="margin-left:auto">已修 ' + cv.done + ' / ' + cv.total + ' 灵气</span></div>' +
      '<div class="qi-bar mt8"><div class="qi-fill" style="width:' + Math.min(100, cv.pct) + '%"></div></div>';
    h += '<div class="small muted mt12">按当前每日气海上限估算，距飞升约 <b class="num" style="color:var(--gold2)">' + cv.daysLeft + '</b> 天。' +
      '每天修满气海就够，不必加练。境界越深，每阶越久，这是正常的。</div>';
    h += '</div>';

    /* 二、地图 */
    h += '<div class="card"><div class="card-h"><h2 class="card-t">修炼地图</h2><span class="card-sub">已至 ' + esc(st.name) + '</span></div>';
    h += '<div class="mapwrap">' + mapSvg(nodes) + '</div>';
    h += '<div class="grid g2 mt16" style="gap:9px">' + nodes.map(function (n) {
      var r = n.realm;
      return '<div class="mapnode' + (n.cur ? ' on' : (n.reached ? ' past' : ' locked')) + '">' +
        '<div class="mapnode-h"><span class="mapnode-n" style="color:' + (n.reached ? D.TIER_COLOR[r.tier] : 'var(--ink3)') + '">' + r.name + '</span>' +
        '<span class="small muted">' + n.doneSteps + ' / ' + n.steps + ' 阶</span></div>' +
        '<div class="progress"><i style="width:' + pct(n.doneSteps, n.steps) + '%"></i></div>' +
        '<div class="small muted mt8">' + esc(r.place) + ' · ' + esc(r.motto) + '</div>' +
        '<div class="small muted mt4">解锁：' + esc(r.unlock) + '</div></div>';
    }).join('') + '</div>';
    h += '</div>';

    /* 三、现实 ↔ 修仙 映射 */
    h += '<div class="card"><div class="card-h"><h2 class="card-t">修行对照</h2>' +
      '<span class="card-sub">你在现实里做的每件事，在道途里叫什么</span></div>';
    h += '<div class="map-tbl">' +
      '<div class="map-th"><span>现实里的动作</span><span>道途里的说法</span><span>养哪一项</span><span>为什么值得做</span></div>' +
      D.MAPPING.map(function (m) {
        return '<div class="map-tr"><span class="map-real">' + esc(m.real) + '</span>' +
          '<span class="map-xian">' + esc(m.xian) + '</span>' +
          '<span><span class="tag-mini">' + esc(m.attr) + '</span></span>' +
          '<span class="small muted">' + esc(m.why) + '</span></div>';
      }).join('') + '</div>';
    h += '</div>';
    return h;
  }

  function mapSvg(nodes) {
    var W = 1000, H = 420;
    var path = '';
    for (var i = 0; i < nodes.length - 1; i++) {
      var a = nodes[i], b = nodes[i + 1];
      var mx = (a.x + b.x) / 2;
      path += '<path d="M' + a.x + ' ' + a.y + ' C' + mx + ' ' + a.y + ' ' + mx + ' ' + b.y + ' ' + b.x + ' ' + b.y + '" ' +
        'class="map-line' + (b.reached ? ' on' : '') + '"/>';
    }
    var dots = nodes.map(function (n) {
      var r = n.realm;
      var cls = 'map-dot' + (n.cur ? ' cur' : (n.reached ? ' on' : ''));
      var col = n.reached ? D.TIER_COLOR[r.tier] : '#5d6b66';
      var up = n.y > 210;
      return '<g class="' + cls + '" data-act="go" data-view="dujie" style="cursor:pointer">' +
        (n.cur ? '<circle cx="' + n.x + '" cy="' + n.y + '" r="30" class="map-halo"/>' : '') +
        '<circle cx="' + n.x + '" cy="' + n.y + '" r="' + (n.cur ? 17 : 13) + '" fill="' + col + '" stroke="#07110f" stroke-width="3"/>' +
        '<text x="' + n.x + '" y="' + n.y + '" class="map-seal">' + r.name.charAt(0) + '</text>' +
        '<text x="' + n.x + '" y="' + (up ? n.y + 44 : n.y - 26) + '" class="map-label' + (n.reached ? ' on' : '') + '">' + r.name + '</text>' +
        '<text x="' + n.x + '" y="' + (up ? n.y + 60 : n.y - 42) + '" class="map-sub">' + n.doneSteps + '/' + n.steps + '</text>' +
        '</g>';
    }).join('');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="map-svg" preserveAspectRatio="xMidYMid meet">' +
      '<defs><linearGradient id="mapSky" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#0d1f1b"/><stop offset="1" stop-color="#07110f"/></linearGradient></defs>' +
      '<rect width="' + W + '" height="' + H + '" fill="url(#mapSky)"/>' +
      '<path d="M0 380 Q120 330 250 360 T520 345 T790 365 T1000 340 L1000 420 L0 420 Z" fill="rgba(111,199,168,.05)"/>' +
      '<path d="M0 400 Q180 365 360 390 T720 375 T1000 395 L1000 420 L0 420 Z" fill="rgba(217,181,108,.05)"/>' +
      path + dots + '</svg>';
  }

  /* ---------- 久坐守护 ---------- */
  function guard(s) {
    var st = E.sitState(s);
    var sec = E.sitSec(s);
    var cv = E.clogVal(s);
    var color = st === 'clog' ? '#dd6a53' : (st === 'warn' ? '#dcae57' : '#6fc7a8');
    var stateName = { clear: '经脉畅通', warn: '坐魔逼近', clog: '经脉淤塞' }[st];
    var dnd = E.dndState(s);
    var h = '';
    h += '<div class="card"><div class="ring-wrap"><div class="ring">' + ring(cv, color) +
      '<div class="ring-c"><div><div class="ring-n">' + Math.floor(sec / 60) + '<span class="small muted"> 分</span></div>' +
      '<div class="ring-l">连续久坐</div><div class="ring-state" style="color:' + color + '">' + stateName + '</div></div></div></div>';
    h += '<div><div class="guard-state ' + st + '">' + stateName + '</div>';
    h += '<p class="muted small" style="margin:8px 0 0">' + (st === 'clear'
      ? '起身一次，淤塞清零。连续久坐 ' + s.settings.warn + ' 分钟开始预警，' + s.settings.clog + ' 分钟开始淤塞。'
      : st === 'warn'
        ? '还有 ' + Math.max(0, Math.floor((s.settings.clog * 60 - sec) / 60)) + ' 分钟就会淤塞，起身走两步就好。'
        : '淤塞中，灵气收益减半。' + (E.isShield(s) ? '护体金光生效，本次不减半。' : '起身即可疏通。')) + '</p>';
    h += '<div class="row mt16"><button class="btn btn-main" data-act="stand">我已起身</button>' +
      '<button class="btn btn-jade" data-act="stand-practice">起身修炼</button>' +
      '<button class="btn" data-act="dnd">闭关免打扰 30 分</button></div>';
    h += '<ul class="guard-list">' +
      '<li><span>今日久坐累计</span><b>' + fmtSec(s.daily.sitSec) + '</b></li>' +
      '<li><span>今日最长连续</span><b>' + fmtSec(s.daily.maxSitSec) + '</b></li>' +
      '<li><span>今日起身次数</span><b>' + s.daily.stand + ' 次</b></li>' +
      '<li><span>今日淤塞次数</span><b>' + s.daily.clog + ' / ' + D.SIT.madCount + '</b></li>' +
      '<li><span>免打扰状态</span><b>' + (dnd.on ? dnd.why : '未开启') + '</b></li>' +
      '</ul></div></div></div>';

    h += '<div class="card"><div class="card-h"><h2 class="card-t">提醒设置</h2><span class="card-sub">少打扰，才长久</span></div>';
    h += '<div class="switch"><div><div>久坐提醒</div><div class="small muted">到点提醒起身，淤塞时不弹窗</div></div><div class="tog' + (s.settings.remind ? ' on' : '') + '" data-act="toggle" data-key="remind"></div></div>';
    h += '<div class="switch"><div><div>提示音</div><div class="small muted">预警与获得灵气时的声音</div></div><div class="tog' + (s.settings.sound ? ' on' : '') + '" data-act="toggle" data-key="sound"></div></div>';
    h += '<div class="switch"><div><div>系统通知</div><div class="small muted">页面在后台时也能收到提醒</div></div><div class="tog' + (s.settings.notify ? ' on' : '') + '" data-act="toggle" data-key="notify"></div></div>';
    h += '<div class="switch"><div><div>夜间静默</div><div class="small muted">深夜加班时关掉它，提醒照常</div></div><div class="tog' + (s.settings.night !== false ? ' on' : '') + '" data-act="toggle" data-key="night"></div></div>';
    h += '<div class="field mt16"><label>预警时间：<b class="num">' + s.settings.warn + '</b> 分钟</label>' +
      '<input type="range" min="15" max="90" step="5" value="' + s.settings.warn + '" data-act="range" data-key="warn"></div>';
    h += '<div class="field"><label>淤塞时间：<b class="num">' + s.settings.clog + '</b> 分钟（收益减半）</label>' +
      '<input type="range" min="20" max="120" step="5" value="' + s.settings.clog + '" data-act="range" data-key="clog"></div>';
    h += '<div class="grid g3">' +
      '<div class="field mb0"><label>免打扰开始</label><input class="input" type="time" value="' + s.settings.dndStart + '" data-act="time" data-key="dndStart"></div>' +
      '<div class="field mb0"><label>免打扰结束</label><input class="input" type="time" value="' + s.settings.dndEnd + '" data-act="time" data-key="dndEnd"></div>' +
      '<div class="field mb0"><label>夜间静默开始</label><input class="input" type="time" value="' + s.settings.nightStart + '" data-act="time" data-key="nightStart"></div>' +
      '</div>';
    h += '<div class="small muted mt12">会议、全屏演示、夜间都会自动静默。每日闭关免打扰最多 ' + D.SIT.dndMax + ' 次，今日已用 ' + s.daily.dndCount + ' 次。</div>';
    h += '</div>';
    return h;
  }

  /* ---------- 渡劫 ---------- */
  function dujie(s) {
    var st = E.stage(s);
    var b = E.breakStatus(s);
    var nk = E.nextRealmKey(s);
    var h = '';

    h += '<div class="card"><div class="card-h"><h2 class="card-t">' + (s.flown ? '飞升' : esc(st.name)) + '</h2>' +
      '<span class="card-sub">' + (b.realmEnd ? '大境界圆满' : '同境之内，修为满即自动晋升') + '</span></div>';
    h += '<div class="hero-qi-n"><span class="big">' + s.qi + '</span><span class="of">/ ' + st.cost + ' 灵气</span></div>' +
      '<div class="qi-bar mt8"><div class="qi-fill' + (s.qi >= st.cost ? ' full' : '') + '" style="width:' + pct(s.qi, st.cost) + '%"></div></div>';

    if (s.flown) {
      h += '<div class="hero-body mt16">你已飞升，道途圆满。修行不再有终点，继续动下去就好。</div>';
    } else if (!b.realmEnd) {
      var nxt = D.STAGES[s.stage + 1];
      h += '<div class="hero-body mt16">修为修满 ' + st.cost + ' 后自动晋升至「' + esc(nxt.name) + '」，无需渡劫。</div>';
    } else if (nk) {
      var r = D.REALMS[nk];
      h += '<div class="hero-body mt16">下一境：<b>' + r.name + '</b> · ' + esc(r.motto) + '<br>解锁：' + esc(r.unlock) + '</div>';
    } else {
      h += '<div class="hero-body mt16">修为修满即可飞升。</div>';
    }
    h += '</div>';

    if (!s.flown && b.realmEnd) {
      h += '<div class="card"><div class="card-h"><h2 class="card-t">渡劫条件</h2><span class="card-sub">缺一不可</span></div>';
      h += '<div class="cond ' + (b.qiOk ? 'ok' : 'no') + '"><div class="cond-i">' + (b.qiOk ? '成' : '缺') + '</div><div class="cond-b"><div class="cond-t">修为修满</div><div class="cond-d">' + s.qi + ' / ' + st.cost + '</div><div class="progress"><i style="width:' + pct(s.qi, st.cost) + '%"></i></div></div></div>';
      if (b.needTrial) {
        var gate = D.ATTR_GATE[nk] || 0, tot = E.attrTotal(s);
        var bal = E.attrBalance(s);
        h += '<div class="cond ' + (b.attrOk ? 'ok' : 'no') + '"><div class="cond-i">' + (b.attrOk ? '成' : '缺') + '</div><div class="cond-b"><div class="cond-t">五行总点达标</div><div class="cond-d">' + tot + ' / ' + gate + ' 点</div><div class="progress"><i style="width:' + pct(tot, gate) + '%"></i></div></div></div>';
        h += '<div class="cond ' + (b.balanceOk ? 'ok' : 'no') + '"><div class="cond-i">' + (b.balanceOk ? '成' : '缺') + '</div><div class="cond-b"><div class="cond-t">五行均衡</div><div class="cond-d">最弱 ' + bal.min + ' 点，最强 ' + bal.max + ' 点。最弱不得低于最强四成。</div>';
        var adv = E.balanceAdvice(s);
        if (adv) {
          h += '<div class="advice"><b>' + adv.name + '</b>最弱，还差 <b class="num">' + adv.need + '</b> 点。' +
            '现实里做：' + esc(adv.feed) + '。' +
            (adv.gongfu.length ? '道途里修：' + esc(adv.gongfu.slice(0, 4).join('、')) + '。' : '') + '</div>';
        }
        h += '</div></div>';
        if (b.trial) {
          var t = b.trial;
          h += '<div class="cond ' + (t.ok ? 'ok' : 'no') + '"><div class="cond-i">' + (t.ok ? '成' : '缺') + '</div><div class="cond-b"><div class="cond-t">' + esc(t.name) + '</div><div class="cond-d">' + esc(t.desc) + '（' + t.cur + ' / ' + t.goal + '）' + (t.extraText ? ' · ' + t.extraText : '') + '</div><div class="progress"><i style="width:' + pct(t.cur, t.goal) + '%"></i></div></div></div>';
        }
      }
      h += '<div class="row mt16">';
      if (b.can) {
        h += '<button class="btn btn-main btn-lg" data-act="break">开始渡劫</button>';
      } else if (b.qiOk) {
        h += '<button class="btn btn-lg" data-act="break-force">强行渡劫</button><span class="small muted">条件未齐，强行渡劫必败。失败不损修为，冷却 3 天。</span>';
      } else {
        h += '<button class="btn btn-lg" disabled>开始渡劫</button><span class="small muted">修为未满，先去修炼。</span>';
      }
      h += '</div></div>';
    }

    var cv = E.curve(s);
    h += '<div class="card"><div class="card-h"><h2 class="card-t">境界一览</h2><span class="card-sub">共 ' + E.REALM_ORDER.length + ' 境 · ' + D.STAGES.length + ' 阶 · 已走完 ' + cv.pct + '%</span></div>';
    h += '<div class="grid" style="gap:8px">' + E.REALM_ORDER.map(function (k, i) {
      var r = D.REALMS[k];
      var start = E.REALM_START[k];
      var reached = s.stage >= start || s.flown;
      var cur = E.realmKey(s) === k && !s.flown;
      return '<div class="cond' + (reached ? ' ok' : '') + '" style="' + (cur ? 'background:rgba(221,106,83,.1);margin:0 -8px;padding:10px 8px;border-radius:5px' : '') + '">' +
        '<div class="cond-i">' + (reached ? '成' : (i + 1)) + '</div><div class="cond-b"><div class="cond-t">' + r.name + (cur ? ' · 当前' : '') + '</div>' +
        '<div class="cond-d">' + esc(r.body) + ' · 解锁：' + esc(r.unlock) + '</div></div></div>';
    }).join('') + '</div></div>';
    return h;
  }

  /* ---------- 道途 ---------- */
  function path(s) {
    var days = E.historyList(s, 14);
    var h = '';
    h += '<div class="card"><div class="card-h"><h2 class="card-t">灵气</h2><span class="card-sub">近 14 天</span></div><div class="bars">';
    days.forEach(function (d) {
      var v = d.h ? d.h.qi : 0;
      var hp = Math.max(2, Math.round(v / 400 * 100));
      h += '<div class="bar" title="' + d.key + ' 灵气 ' + v + '"><div class="bar-v">' + (v || '') + '</div>' +
        '<div class="bar-fill' + (v ? '' : ' none') + (d.h && d.h.full ? ' full' : '') + '" style="height:' + hp + '%"></div>' +
        '<div class="bar-d">' + (d.d.getMonth() + 1) + '/' + d.d.getDate() + '</div></div>';
    });
    h += '</div><div class="small muted mt8">金色为当日功课圆满。纵轴按 400 灵气封顶。</div></div>';

    h += '<div class="card"><div class="card-h"><h2 class="card-t">久坐</h2><span class="card-sub">近 14 天 · 分钟</span></div><div class="bars">';
    days.forEach(function (d) {
      var v = d.h ? Math.round(d.h.sitSec / 60) : 0;
      var hp = Math.max(2, Math.round(v / 600 * 100));
      h += '<div class="bar" title="' + d.key + ' 久坐 ' + v + ' 分"><div class="bar-v">' + (v || '') + '</div>' +
        '<div class="bar-fill' + (v ? ' sit' : ' none') + '" style="height:' + hp + '%"></div>' +
        '<div class="bar-d">' + (d.d.getMonth() + 1) + '/' + d.d.getDate() + '</div></div>';
    });
    h += '</div><div class="small muted mt8">纵轴按 600 分钟封顶。久坐时间降下来，比什么都实在。</div></div>';

    /* 日历 */
    var now = new Date();
    var y = now.getFullYear(), m = now.getMonth();
    var first = new Date(y, m, 1).getDay();
    var dim = new Date(y, m + 1, 0).getDate();
    h += '<div class="card"><div class="card-h"><h2 class="card-t">' + y + ' 年 ' + (m + 1) + ' 月</h2><span class="card-sub">青为已修行，金为圆满</span></div><div class="cal">';
    ['日', '一', '二', '三', '四', '五', '六'].forEach(function (w) { h += '<div class="cal-h">' + w + '</div>'; });
    for (var i = 0; i < first; i++) h += '<div class="cal-c empty"></div>';
    for (var dd = 1; dd <= dim; dd++) {
      var key = y + '-' + (m + 1 < 10 ? '0' : '') + (m + 1) + '-' + (dd < 10 ? '0' : '') + dd;
      var rec = key === s.daily.date ? { done: s.daily.doneCount || 0, full: !!s.daily.fullPaid, stand: s.daily.stand } : s.history[key];
      var cls = 'cal-c';
      if (rec && rec.full) cls += ' full'; else if (rec && rec.done >= 2) cls += ' done';
      if (key === s.daily.date) cls += ' today';
      h += '<div class="' + cls + '">' + dd + (rec ? '<i>' + (rec.stand || 0) + '起</i>' : '') + '</div>';
    }
    h += '</div></div>';

    /* 复盘 */
    var revs = [];
    if (s.daily.review) revs.push({ key: s.daily.date, feel: s.daily.feel, review: s.daily.review });
    Object.keys(s.history).sort().reverse().forEach(function (k) {
      if (s.history[k].review) revs.push({ key: k, feel: s.history[k].feel, review: s.history[k].review });
    });
    h += '<div class="card"><div class="card-h"><h2 class="card-t">复盘</h2><span class="card-sub">最近 ' + Math.min(8, revs.length) + ' 条</span></div>';
    if (!revs.length) h += '<div class="muted small">还没有复盘。睡前写一句，功课才算圆满。</div>';
    else {
      h += '<div class="grid" style="gap:9px">' + revs.slice(0, 8).map(function (r) {
        var f = D.FEELS.filter(function (x) { return x.id === r.feel; })[0];
        return '<div style="border-bottom:1px dashed var(--line);padding-bottom:7px"><div class="small muted">' + r.key + (f ? ' · ' + f.name : '') + '</div><div>' + esc(r.review) + '</div></div>';
      }).join('') + '</div>';
    }
    h += '</div>';

    /* 成就 */
    var al = E.achieveList(s);
    var onStage = al.stage.filter(function (x) { return x.on; }).length;
    var onBeh = al.behavior.filter(function (x) { return x.on; }).length;
    h += '<div class="card"><div class="card-h"><h2 class="card-t">阶段成就</h2>' +
      '<span class="card-sub">' + onStage + ' / ' + al.stage.length + ' · 走过的每一步都算数</span></div>';
    var groups = {};
    al.stage.forEach(function (x) {
      var k = x.a.realm;
      if (!groups[k]) groups[k] = [];
      groups[k].push(x);
    });
    E.REALM_ORDER.forEach(function (k) {
      var arr = groups[k];
      if (!arr) return;
      var got = arr.filter(function (x) { return x.on; }).length;
      h += '<div class="tier-h" style="color:' + D.TIER_COLOR[D.REALMS[k].tier] + '">' + D.REALMS[k].name + '<span class="line"></span>' +
        '<span class="small muted" style="font-family:var(--f-body)">' + got + ' / ' + arr.length + '</span></div>';
      h += '<div class="grid g2" style="gap:8px">' + arr.map(function (x) {
        return '<div class="ach-i' + (x.on ? ' on' : '') + '"><div class="ach-n">' + esc(x.a.name) +
          '<span class="small muted"> · 灵石 +' + (x.a.stones || 0) + '</span></div>' +
          '<div class="ach-d">' + esc(x.a.desc) + '</div>' +
          (x.on ? '' : '<div class="progress mt8"><i style="width:' + pct(x.cur, x.goal) + '%"></i></div>' +
            '<div class="small muted mt4">' + Math.min(x.cur, x.goal) + ' / ' + x.goal + '</div>') + '</div>';
      }).join('') + '</div>';
    });
    h += '</div>';

    h += '<div class="card"><div class="card-h"><h2 class="card-t">行为成就</h2>' +
      '<span class="card-sub">' + onBeh + ' / ' + al.behavior.length + ' · 只记你做过的事</span></div><div class="grid g2" style="gap:8px">' +
      al.behavior.map(function (x) {
        return '<div class="ach-i' + (x.on ? ' on' : '') + '"><div class="ach-n">' + esc(x.a.name) +
          '<span class="small muted"> · 灵石 +' + (x.a.stones || 0) + '</span></div>' +
          '<div class="ach-d">' + esc(x.a.desc) + '</div>' +
          (x.on ? '' : '<div class="progress mt8"><i style="width:' + pct(x.cur, x.goal) + '%"></i></div>' +
            '<div class="small muted mt4">' + Math.min(x.cur, x.goal) + ' / ' + x.goal + '</div>') + '</div>';
      }).join('') + '</div></div>';

    /* 剧情日志 */
    h += '<div class="card"><div class="card-h"><h2 class="card-t">道途记事</h2><span class="card-sub">' + s.story.log.length + ' 条</span></div>';
    if (!s.story.log.length) h += '<div class="muted small">尚无记事。</div>';
    else {
      h += '<div class="story-list">' + s.story.log.slice(0, 20).map(function (l, i) {
        var d = new Date(l.t);
        return '<div class="story' + (i ? ' old' : '') + '"><div class="story-tag">' + esc(l.tag) +
          '<span class="src">' + (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + S_pad(d) + '</span>' +
          (l.meta && l.meta.src === 'ai' ? '<span class="src">· AI</span>' : '') + '</div>' +
          '<p class="story-text">' + esc(l.text) + '</p></div>';
      }).join('') + '</div>';
    }
    h += '</div>';
    return h;
  }

  /* ---------- 藏宝阁 ---------- */
  function treasure(s) {
    var h = '<div class="card"><div class="card-h"><h2 class="card-t">灵石</h2><span class="card-sub">完成功课、周常与突破获得</span></div>' +
      '<div class="hero-qi-n"><span class="big">' + s.stones + '</span><span class="of">枚</span></div>' +
      '<div class="small muted mt8">灵石不能加速修行，只能减少打扰或兑换你给自己设的奖励。</div></div>';

    h += '<div class="card"><div class="card-h"><h2 class="card-t">法宝</h2></div><div class="grid g3">' +
      D.ITEMS.map(function (it) {
        var used = it.id !== 'tea' && s.daily.used[it.id];
        var cnt = s.items[it.id] || 0;
        return '<div class="item"><div class="item-ic">' + it.icon + '</div><div class="item-b"><div>' + it.name + (cnt ? ' <span class="small muted">×' + cnt + '</span>' : '') + '</div><div class="small muted">' + it.desc + '</div></div>' +
          '<button class="btn btn-sm" data-act="buy" data-id="' + it.id + '"' + (used || s.stones < it.cost ? ' disabled' : '') + '>' + (used ? '今日已用' : it.cost + ' 灵石') + '</button></div>';
      }).join('') + '</div></div>';

    h += '<div class="card"><div class="card-h"><h2 class="card-t">心愿单</h2><span class="card-sub">给自己设的真实奖励</span></div>' +
      '<div class="row" style="margin-bottom:12px"><input class="input" id="wishName" maxlength="24" placeholder="例如：一杯奶茶 / 一场电影 / 一个休息日" style="flex:2;min-width:160px">' +
      '<input class="input" id="wishCost" type="number" min="1" max="9999" value="50" style="flex:0 0 96px" title="所需灵石">' +
      '<button class="btn btn-main" data-act="wish-add">添一笔</button></div>';
    if (!s.wish.length) {
      h += '<div class="muted small">还没有心愿。写下你真的想要的东西，用灵石换。</div>';
    } else {
      h += '<div class="grid" style="gap:8px">' + s.wish.map(function (w) {
        return '<div class="wish"><div class="wish-b"><div class="wish-n">' + esc(w.name) + '</div>' +
          '<div class="wish-m">' + w.cost + ' 灵石' + (w.done ? ' · 已兑换 ' + w.done + ' 次' : '') + '</div></div>' +
          '<button class="btn btn-sm btn-jade" data-act="wish-redeem" data-id="' + w.id + '"' + (s.stones < w.cost ? ' disabled' : '') + '>兑换</button>' +
          '<button class="btn btn-sm btn-ghost" data-act="wish-del" data-id="' + w.id + '">删</button></div>';
      }).join('') + '</div>';
    }
    h += '</div>';
    return h;
  }

  /* ---------- 设置 ---------- */
  /* ---------- AI 师尊 ---------- */
  function shifuItem(it) {
    var g = D.GONGFU.filter(function (x) { return x.id === it.id; })[0];
    return '<div class="sf-item">' +
      '<div class="gf-seal" style="background:' + (g ? D.TIER_COLOR[g.tier] : '#6fc7a8') + '">' + (g ? g.seal : '修') + '</div>' +
      '<div class="sf-item-b"><div class="sf-item-n">' + esc(it.name) +
      (it.reps > 1 ? '<span class="sf-rep">×' + it.reps + '</span>' : '') +
      '<span class="small muted">　' + fmtMin(it.sec) + '</span></div>' +
      '<div class="small muted">' + esc(it.why || '') + '</div></div>' +
      '<button class="btn btn-sm btn-main" data-act="practice-confirm" data-id="' + esc(it.id) + '">开始</button></div>';
  }

  function shifuMsg(m) {
    var me = m.role === 'me';
    return '<div class="sf-msg ' + (me ? 'me' : 'sf') + '">' +
      '<div class="sf-who">' + (me ? '你' : '师尊') +
      (m.src === 'ai' ? '<span class="src">· 大模型</span>' : (m.src === 'guard' ? '<span class="src">· 守界</span>' : '')) +
      '</div><div class="sf-text">' + esc(m.text) + '</div></div>';
  }

  function shifu(s) {
    var F = global.ZWShifu;
    if (!F) {
      return '<div class="card"><div class="card-h"><h2 class="card-t">师尊</h2></div>' +
        '<div class="small">师尊模块没有加载。刷新一下试试。</div></div>';
    }
    var sf = F.ensure(s);
    var today = global.ZWStore.todayStr();
    var b = sf.backend || {};
    var h = '';

    var status = b.ok && b.ai ? '已接通大模型 · ' + esc(b.model)
      : (b.ok ? '后端在线，没配模型密钥，用内置推演' : '没接后端，用内置推演');

    h += '<div class="card sf-hero">' +
      '<div class="sf-av">师</div>' +
      '<div class="sf-meta"><h2 class="card-t">AI 师尊</h2>' +
      '<div class="small muted">' + status + '</div>' +
      '<div class="small muted mt4">为师只给一般性参考。不诊病，不开方，不排险招。</div></div>' +
      '<div class="sf-acts"><button class="btn btn-sm" data-act="shifu-ping">检测连接</button></div></div>';

    /* 今日修炼建议 */
    var plan = sf.plan;
    var stale = !plan || plan.date !== today;
    h += '<div class="card"><div class="card-h"><h2 class="card-t">今日修炼建议</h2>' +
      '<span class="card-sub">' + (plan ? esc(plan.date) + (stale ? ' · 已过期' : '') + ' · ' + (plan.src === 'ai' ? '大模型排课' : '内置推演') : '还没排') + '</span></div>';
    if (!plan) {
      h += '<div class="small muted">今日功课还没排。点一下，师尊按你的境界、目标、可用时间和今日额度来排。</div>';
    } else if (!plan.items.length) {
      h += '<div class="hero-body">' + esc(plan.note) + '</div>';
    } else {
      h += '<div class="sf-list">' + plan.items.map(shifuItem).join('') + '</div>' +
        '<div class="small muted mt8">合计 ' + fmtMin(plan.totalSec) + '。' + esc(plan.note) + '</div>';
      if (plan.basis && plan.basis.length) {
        h += '<div class="row mt8">' + plan.basis.map(function (x) { return '<span class="tag">' + esc(x) + '</span>'; }).join('') + '</div>';
      }
    }
    h += '<div class="row mt12">' +
      '<button class="btn btn-main" data-act="shifu-plan">' + (plan && !stale ? '重新推演' : '排今日功课') + '</button>' +
      (plan && !stale && plan.items.length && !plan.accepted ? '<button class="btn" data-act="shifu-accept">照此修行</button>' : '') +
      (plan && !stale && plan.accepted ? '<span class="tag good">已采纳</span>' : '') +
      (plan && !stale && plan.restSuggest && !s.daily.rest ? '<button class="btn btn-sm btn-ghost" data-act="rest-set">设为调息日</button>' : '') +
      '</div></div>';

    /* 对话 */
    var chat = sf.chat.slice(-20);
    h += '<div class="card"><div class="card-h"><h2 class="card-t">与师尊对话</h2>' +
      '<span class="card-sub">说人话就行，师尊听得懂</span></div>' +
      '<div class="sf-chat" id="sfChat">' +
      (chat.length ? chat.map(shifuMsg).join('') : '<div class="small muted">还没开口。问一句「今天练什么」试试。</div>') +
      '</div>' +
      '<div class="row mt8">' + [
        '今天练什么', '我有点累', '今天只有 15 分钟', '太简单了', '分析我的历史', '生成本周复盘'
      ].map(function (t) {
        return '<button class="btn btn-sm btn-ghost" data-act="shifu-quick" data-text="' + esc(t) + '">' + esc(t) + '</button>';
      }).join('') + '</div>' +
      '<div class="row mt8"><input class="input" id="sfInput" maxlength="200" placeholder="例如：今天只有 20 分钟，不想练腿">' +
      '<button class="btn btn-main" data-act="shifu-send">问师尊</button>' +
      (sf.chat.length ? '<button class="btn btn-sm btn-ghost" data-act="shifu-chat-clear">清空对话</button>' : '') +
      '</div></div>';

    /* 历史分析 */
    h += '<div class="card"><div class="card-h"><h2 class="card-t">历史推演</h2><span class="card-sub">近 30 日</span></div>';
    if (sf.analysis) {
      h += '<div class="hero-body">' + esc(sf.analysis.text) + '</div>' +
        '<div class="small muted mt8">' + (sf.analysis.src === 'ai' ? '大模型推演' : '内置推演') + '</div>';
    } else {
      h += '<div class="small muted">把近一个月的账翻出来看看，哪里做得好，哪里该改。</div>';
    }
    h += '<div class="row mt12"><button class="btn" data-act="shifu-analyze">推演近 30 日</button></div></div>';

    /* 每周复盘 */
    h += '<div class="card"><div class="card-h"><h2 class="card-t">每周复盘</h2><span class="card-sub">最多留 8 份</span></div>';
    if (sf.reports.length) {
      sf.reports.slice(0, 2).forEach(function (r) {
        h += '<div class="sf-report"><div class="sf-report-h">' + esc(r.week) + ' · ' +
          (r.src === 'ai' ? '大模型' : '内置推演') + '</div>' +
          '<div class="hero-body">' + esc(r.text) + '</div></div>';
      });
      if (sf.reports.length > 2) {
        h += '<div class="small muted mt8">更早的复盘：' +
          sf.reports.slice(2).map(function (r) { return esc(r.week); }).join('、') + '</div>';
      }
    } else {
      h += '<div class="small muted">本周还没复盘。写完就知道下周该改哪一处。</div>';
    }
    h += '<div class="row mt12"><button class="btn" data-act="shifu-weekly">生成本周复盘</button></div></div>';

    /* 偏好与记忆 */
    var p = sf.prefs;
    h += '<div class="card"><div class="card-h"><h2 class="card-t">师尊记住的事</h2>' +
      '<span class="card-sub">' + sf.mem.length + ' 条</span></div>' +
      '<div class="grid g2" style="gap:10px">' +
      '<div class="field"><label>每日可用时长（分钟，0 为按强度档）</label>' +
      '<input class="input" id="sfAvail" type="number" min="0" max="120" value="' + (+p.availMin || 0) + '"></div>' +
      '<div class="field"><label>修行目标</label><select class="input" id="sfGoal">' +
      F.GOAL_KEYS.map(function (k) {
        return '<option value="' + k + '"' + (p.goal === k ? ' selected' : '') + '>' + esc(F.GOALS[k].name) + '</option>';
      }).join('') + '</select></div>' +
      '<div class="field"><label>偏好时段</label><select class="input" id="sfTime">' +
      F.TIME_KEYS.map(function (k) {
        return '<option value="' + k + '"' + (p.preferTime === k ? ' selected' : '') + '>' + esc(F.TIMES[k]) + '</option>';
      }).join('') + '</select></div>' +
      '</div>' +
      '<div class="row"><button class="btn btn-main" data-act="shifu-pref-save">记下</button>' +
      (sf.mem.length ? '<button class="btn btn-sm btn-ghost" data-act="shifu-mem-clear">清空记忆</button>' : '') +
      '</div>';
    if (sf.mem.length) {
      h += '<div class="sf-mem mt12">' + sf.mem.map(function (m) {
        return '<div class="sf-mem-i"><span>' + esc(m.text) + '</span>' +
          '<button class="btn btn-sm btn-ghost" data-act="shifu-mem-del" data-id="' + esc(m.id) + '">忘了</button></div>';
      }).join('') + '</div>';
    } else {
      h += '<div class="small muted mt12">还没记住什么。跟师尊聊两句，比如「我晚上才有空」「我不想练跳绳」，他会记下。</div>';
    }
    h += '</div>';

    h += '<div class="card"><div class="card-h"><h2 class="card-t">边界</h2></div>' +
      '<div class="small muted">师尊给的是一般性运动参考，不提供疾病诊断、康复治疗或高风险训练方案。' +
      '有疼痛、头晕、胸闷请立即停止并就医。孕期、慢性病、术后人群请先咨询医生。</div></div>';

    return h;
  }

  function settings(s, debug) {
    var ai = s.settings.ai || {};
    var sb = (global.ZWShifu && s.shifu && s.shifu.backend) || {};
    var h = '<div class="card"><div class="card-h"><h2 class="card-t">偏好</h2></div>' +
      '<div class="switch"><div><div>提示音</div></div><div class="tog' + (s.settings.sound ? ' on' : '') + '" data-act="toggle" data-key="sound"></div></div>' +
      '<div class="switch"><div><div>久坐提醒</div></div><div class="tog' + (s.settings.remind ? ' on' : '') + '" data-act="toggle" data-key="remind"></div></div>' +
      '<div class="switch"><div><div>系统通知</div><div class="small muted">需要浏览器授权，页面在后台时提醒</div></div><div class="tog' + (s.settings.notify ? ' on' : '') + '" data-act="toggle" data-key="notify"></div></div>' +
      '</div>';

    /* 大模型一律由本机后端代理。密钥只写进后端的 server/.env，前端不保存、不回显。 */
    h += '<div class="card"><div class="card-h"><h2 class="card-t">AI 说书人</h2><span class="card-sub">' +
      (sb.ok && sb.ai ? '后端已接通 · ' + esc(sb.model) : (sb.ok ? '后端在线，未配模型' : '未接后端，用内置文案')) + '</span></div>' +
      '<div class="switch"><div><div>让大模型写剧情</div><div class="small muted">由本机后端服务调用。不开也能完整游玩</div></div><div class="tog' + (ai.on ? ' on' : '') + '" data-act="toggle" data-key="ai"></div></div>' +
      '<div class="row mt12"><button class="btn btn-sm" data-act="shifu-ping">检测后端</button>' +
      '<button class="btn btn-sm" data-act="ai-test">试一段</button>' +
      '<button class="btn btn-sm btn-ghost" data-act="go" data-view="shifu">找师尊</button></div>' +
      '<div id="aiMsg" class="small mt8"></div></div>';

    /* 模型接入：填好的内容直接写进后端 server/.env。密钥提交后立刻清空输入框，后端也不会回显。 */
    var cfg = (s.shifu && s.shifu.cfg) || {};
    var keyState = cfg.hasKey
      ? '已配置（' + (cfg.keyLen ? cfg.keyLen + ' 位' : '已设置') + '）'
      : '还没配';
    h += '<div class="card"><div class="card-h"><h2 class="card-t">模型接入</h2><span class="card-sub">' +
      (sb.ok ? '密钥存在后端，不进浏览器' : '需要先起后端服务') + '</span></div>';

    if (!sb.ok) {
      h += '<div class="small muted" style="line-height:1.8">当前页面不是后端托管的，所以改不了模型配置。<br>' +
        '在项目目录执行 <code class="num">node server/shifu-server.js</code>，然后打开 <code class="num">http://127.0.0.1:8787/</code>，就能在这里填接口和密钥。<br>' +
        '不配也能玩，师尊和说书人会用内置文案。</div>' +
        '<div class="row mt12"><a class="btn btn-main" href="http://127.0.0.1:8787/" target="_blank" rel="noopener">打开后端地址</a>' +
        '<button class="btn" data-act="shifu-ping">再检测一次</button></div>';
    } else {
      h += '<div class="field"><label>接口地址（OpenAI 兼容，结尾不带斜杠）</label>' +
        '<input class="input" id="cfgBase" placeholder="https://api.deepseek.com/v1" value="' + esc(cfg.base || '') + '"></div>' +
        '<div class="field"><label>密钥　<span class="muted">' + esc(keyState) + '</span></label>' +
        '<input class="input" id="cfgKey" type="password" autocomplete="off" spellcheck="false" placeholder="' +
        (cfg.hasKey ? '留空表示不换密钥，要换就重新粘一遍' : '把密钥粘进来') + '"></div>' +
        '<div class="field"><label>模型名</label>' +
        '<input class="input" id="cfgModel" placeholder="deepseek-chat" value="' + esc(cfg.model || '') + '"></div>' +
        '<div class="row"><button class="btn btn-main" data-act="cfg-save">保存到后端</button>' +
        '<button class="btn" data-act="cfg-clear">清掉密钥</button>' +
        '<button class="btn btn-ghost" data-act="cfg-load">重新读取</button></div>' +
        '<div class="small muted mt8">保存后密钥写进本机的 <code class="num">server/.env</code>，只被后端进程读取。' +
        '浏览器里不存、不回显、不进存档，也不发给任何第三方页面。<br>' +
        '这个接口只接受本机访问，局域网里别的设备改不了。</div>';
    }
    h += '<div id="cfgMsg" class="small mt8"></div></div>';

    h += '<div class="card"><div class="card-h"><h2 class="card-t">存档</h2><span class="card-sub">数据在本机浏览器里</span></div>' +
      '<div class="row"><button class="btn" data-act="export">导出存档</button>' +
      '<button class="btn" data-act="import">导入存档</button>' +
      '<button class="btn" data-act="reset">清空重来</button></div>' +
      '<div class="small muted mt8">导出的 JSON 可以在另一台电脑导入。清空会删除所有进度，不可恢复。</div>' +
      '<input type="file" id="importFile" accept="application/json,.json" hidden></div>';

    h += '<div class="card"><div class="card-h"><h2 class="card-t">关于</h2></div>' +
      '<div class="small muted">《坐忘诀》v1.0 · 久坐修仙运动系统<br>' +
      '运动建议不构成医疗建议。有疼痛、头晕、胸闷请立即停止并就医。<br>' +
      '孕期、慢性病、术后人群请先咨询医生。</div></div>';

    if (debug) {
      h += '<div class="card" style="border-color:var(--cin)"><div class="card-h"><h2 class="card-t">天机阁</h2>' +
        '<span class="card-sub">测试台已开启</span></div>' +
        '<div class="small muted">跳境界、跨多天、回放动画、快照回滚都在这里。' +
        (S_offsetDays() ? '当前模拟日期已偏移 <b class="num">' + S_offsetDays() + '</b> 天。' : '') + '</div>' +
        '<div class="row mt12"><button class="btn btn-main" data-act="go" data-view="dev">进入天机阁</button>' +
        '<button class="btn btn-sm btn-ghost" data-act="dev-exit">关闭测试台</button></div></div>';
    }
    return h;
  }

  /* ---------- 天机阁：测试台 ----------
   * 只在 ?debug=1 时可达。所有按钮都走真实引擎逻辑，不改规则。 */
  function S_offsetDays() { return global.ZWStore ? global.ZWStore.offsetDays() : 0; }

  function devBtn(op, label, cls, extra) {
    return '<button class="btn btn-sm ' + (cls || '') + '" data-act="dev" data-op="' + op + '"' + (extra || '') + '>' + label + '</button>';
  }

  function dev(s) {
    var st = E.stage(s), r = E.realm(s);
    var b = E.breakStatus(s);
    var cap = E.attrCapPoints(s);
    var days = S_offsetDays();
    var today = global.ZWStore.todayStr();
    var h = '';

    /* 顶部警示 */
    h += '<div class="banner" style="border-color:var(--cin);background:linear-gradient(90deg,rgba(221,106,83,.14),rgba(221,106,83,.02))">' +
      '<div class="banner-t" style="color:#f3b8a8">天机阁</div>' +
      '<div class="banner-b">测试台。这里改的是真实存档，不是沙盒。测完记得「回到今天」或回滚快照。<br>' +
      '所有按钮都走真实引擎：跳境界后属性仍受上限约束，渡劫仍要条件齐备。</div></div>';

    /* 当前状态速览 */
    h += '<div class="card"><div class="card-h"><h2 class="card-t">当前状态</h2>' +
      '<span class="card-sub">模拟日期 ' + today + (days ? '（偏移 ' + (days > 0 ? '+' : '') + days + ' 天）' : '（真实日期）') + '</span></div>' +
      '<div class="devstat">' +
      devCell('境界', st.name + '（' + (s.stage + 1) + ' / ' + D.STAGES.length + '）') +
      devCell('修为', s.qi + ' / ' + st.cost) +
      devCell('今日灵气', s.daily.qi + ' / ' + E.capToday(s)) +
      devCell('今日时长', Math.floor((s.daily.secCounted || 0) / 60) + ' / ' + Math.floor(E.secCapToday(s) / 60) + ' 分') +
      devCell('本周时长', Math.floor((s.weekly ? s.weekly.sec || 0 : 0) / 60) + ' / ' + Math.floor(E.secCapWeek(s) / 60) + ' 分') +
      devCell('道心', s.streak.count + ' 天（最高 ' + s.streak.best + '）') +
      devCell('灵石', String(s.stones)) +
      devCell('五行总点', E.attrTotal(s) + ' / ' + cap * 5 + '（单属性上限 ' + cap + '）') +
      devCell('功法', E.unlockedGongfu(s).length + ' / ' + D.GONGFU.length + ' 门') +
      devCell('成就', Object.keys(s.achieves).length + ' / ' + (D.STAGE_ACHIEVES.length + D.ACHIEVES.length)) +
      devCell('调息额度', '本周剩 ' + E.restLeft(s) + ' 天' + (s.daily.rest ? ' · 今日调息中' : '')) +
      devCell('渡劫', s.flown ? '已飞升' : (b.can ? '可渡' : (b.realmEnd ? '缺条件' : '同境自动晋升'))) +
      '</div></div>';

    /* 一、时间 */
    h += '<div class="card"><div class="card-h"><h2 class="card-t">时间</h2><span class="card-sub">推进日期看跨天、连击、周常、调息额度重置</span></div>' +
      '<div class="row">' +
      devBtn('day1', '跨 1 天') +
      devBtn('day7', '跨 7 天') +
      devBtn('day30', '跨 30 天') +
      devBtn('day90', '跨 90 天') +
      devBtn('day365', '跨 1 年') +
      devBtn('autoday', '自动修行今天', 'btn-jade') +
      devBtn('autoweek', '自动修行 7 天', 'btn-jade') +
      devBtn('automonth', '自动修行 30 天', 'btn-jade') +
      devBtn('today', '回到今天', 'btn-ghost') +
      '</div>' +
      '<div class="small muted mt8">「跨 N 天」只推进日期不修炼（会断连击）。「自动修行 N 天」每天做满主修时长并渡劫，用来快进看后期内容。</div>' +
      '</div>';

    /* 二、境界 */
    h += '<div class="card"><div class="card-h"><h2 class="card-t">境界</h2><span class="card-sub">30 阶任跳，属性自动按新上限截断</span></div>' +
      '<div class="field"><label>直接跳到</label>' +
      '<div class="row"><select class="input" id="devStage" style="flex:0 0 220px">' +
      D.STAGES.map(function (x) {
        return '<option value="' + x.idx + '"' + (x.idx === s.stage ? ' selected' : '') + '>' +
          (x.idx + 1) + '. ' + x.name + '（' + x.cost + ' 灵气）</option>';
      }).join('') + '</select>' +
      devBtn('jump', '跳转', 'btn-main') +
      devBtn('jumpready', '跳转并补齐渡劫条件') +
      '</div></div>' +
      '<div class="row">' +
      devBtn('fillqi', '修为填满本阶') +
      devBtn('ready', '补齐渡劫条件', 'btn-jade') +
      devBtn('break', '直接渡劫', 'btn-main') +
      devBtn('breakfail', '渡劫失败一次') +
      devBtn('nextstage', '同境晋升一阶') +
      '</div>' +
      '<div class="small muted mt8">「补齐渡劫条件」会补属性门槛、五行均衡、试炼历史和修为，然后你去渡劫页点「开始渡劫」看完整动画。</div>' +
      '</div>';

    /* 三、角色成长 */
    h += '<div class="card"><div class="card-h"><h2 class="card-t">角色成长</h2><span class="card-sub">属性、灵石、功法、成就</span></div>' +
      '<div class="row">' +
      devBtn('attr30', '五行各 +30') +
      devBtn('attrmax', '五行拉满当前上限') +
      devBtn('attrall', '五行拉满 1200（破上限）') +
      devBtn('attrzero', '五行清零', 'btn-ghost') +
      '</div><div class="row mt8">' +
      devBtn('stones200', '灵石 +200') +
      devBtn('stones5000', '灵石 +5000') +
      devBtn('gf1', '全部功法 +1 次') +
      devBtn('gf10', '全部功法 +10 次') +
      devBtn('gfmax', '全部功法圆满') +
      devBtn('unlockall', '解锁全部功法') +
      '</div><div class="row mt8">' +
      devBtn('achall', '点亮全部成就') +
      devBtn('achclear', '清空成就', 'btn-ghost') +
      devBtn('streak7', '道心 +7') +
      devBtn('streak0', '道心清零', 'btn-ghost') +
      '</div></div>';

    /* 四、上限与休息日 */
    h += '<div class="card"><div class="card-h"><h2 class="card-t">上限与休息日</h2><span class="card-sub">验证防过度运动的三层上限</span></div>' +
      '<div class="row">' +
      devBtn('capfill', '今日气海填满') +
      devBtn('secday', '今日时长用尽') +
      devBtn('secweek', '本周时长用尽') +
      devBtn('over', '超量修炼 60 分钟（看是否被拦）') +
      '</div><div class="row mt8">' +
      devBtn('rest', '设为调息日') +
      devBtn('restcancel', '取消调息') +
      devBtn('restreset', '调息额度重置') +
      devBtn('restdone', '完成今日调息') +
      '</div><div class="row mt8">' +
      devBtn('resettoday', '重置今日（保留境界属性）', 'btn-ghost') +
      devBtn('weeklyreset', '重置周常') +
      '</div>' +
      '<div class="small muted mt8">每日上限：灵气 ' + E.capToday(s) + '、运动 ' + Math.floor(E.secCapToday(s) / 60) + ' 分钟、单次 ' + Math.floor(D.LIMIT.singleSec / 60) + ' 分钟；每周 ' + Math.floor(E.secCapWeek(s) / 60) + ' 分钟。</div>' +
      '</div>';

    /* 五、久坐与惩罚 */
    h += '<div class="card"><div class="card-h"><h2 class="card-t">久坐与惩罚</h2><span class="card-sub">预警、淤塞、走火入魔</span></div>' +
      '<div class="row">' +
      devBtn('sitwarn', '久坐跳到预警（' + s.settings.warn + ' 分）') +
      devBtn('sitclog', '久坐跳到淤塞（' + s.settings.clog + ' 分）') +
      devBtn('sitmad', '久坐跳到走火入魔') +
      devBtn('mad', '直接走火入魔') +
      devBtn('stand', '起身一次') +
      devBtn('shield', '开护体金光') +
      devBtn('array', '开聚灵阵') +
      '</div></div>';

    /* 六、体验回放 */
    h += '<div class="card"><div class="card-h"><h2 class="card-t">体验回放</h2><span class="card-sub">不改动存档，只看动画和弹窗</span></div>' +
      '<div class="row">' +
      devBtn('fx-settle', '完成修炼结算') +
      devBtn('fx-reward', '获得奖励（满屏收获）') +
      devBtn('fx-unlock', '解锁新功法') +
      devBtn('fx-promote', '同境晋升') +
      devBtn('fx-break', '突破境界（完整渡劫动画）') +
      devBtn('fx-breakfail', '渡劫失败') +
      devBtn('fx-chance', '奇遇') +
      devBtn('fx-achieve', '成就达成') +
      '</div>' +
      '<div class="small muted mt8">这排是纯演示：造一份假结算数据走真实渲染管线，不写存档。用来看视觉反馈和层次，不看数值。</div>' +
      '</div>';

    /* 七、快照 */
    var snap = global.ZWStore.snapInfo();
    h += '<div class="card"><div class="card-h"><h2 class="card-t">快照</h2><span class="card-sub">测之前存一份，随时回滚</span></div>' +
      '<div class="row">' +
      devBtn('snap', '存快照', 'btn-main') +
      devBtn('rollback', '回滚快照', '', snap ? '' : ' disabled') +
      devBtn('snapclear', '删快照', 'btn-ghost', snap ? '' : ' disabled') +
      '</div>' +
      '<div class="small muted mt8">' + (snap
        ? '快照：' + snap.name + ' · 灵石 ' + snap.stones + ' · 已修行 ' + snap.days + ' 天 · 存于 ' + new Date(snap.at).toLocaleString('zh-CN')
        : '还没有快照。') + '</div></div>';

    /* 八、危险区 */
    h += '<div class="card" style="border-color:var(--cin)"><div class="card-h"><h2 class="card-t">危险区</h2><span class="card-sub">不可撤销</span></div>' +
      '<div class="row">' +
      devBtn('wipe', '清空存档重来', 'btn-ghost') +
      devBtn('dev-exit', '关闭测试台', 'btn-ghost') +
      '</div></div>';

    return h;
  }

  function devCell(k, v) {
    return '<div class="devcell"><div class="devcell-k">' + k + '</div><div class="devcell-v">' + esc(v) + '</div></div>';
  }

  /* ---------- 久坐提醒卡 ---------- */
  function sitcard(s, mode) {
    var st = E.sitState(s);
    var sec = E.sitSec(s);
    var left = Math.max(0, s.settings.clog * 60 - sec);
    var cls = 'sitcard ' + (mode === 'mad' ? 'mad' : st);
    var title = mode === 'mad' ? '走火入魔' : (st === 'clog' ? '经脉淤塞' : '坐魔逼近');
    var body = mode === 'mad'
      ? '今日灵气收益已归零，道基未损，明日再来。起身走走，别让坐魔得逞。'
      : st === 'clog'
        ? '已连续久坐 ' + Math.floor(sec / 60) + ' 分钟，灵气收益减半。起身一次即可疏通。'
        : '已连续久坐 ' + Math.floor(sec / 60) + ' 分钟，' + Math.ceil(left / 60) + ' 分钟后经脉淤塞。';
    var snoozeLeft = 2 - (s.sit.snoozeUsed || 0);
    return '<div class="sitcard-h"><span class="dot"></span>' + title + '<span class="sitcard-close" data-act="sit-hide">稍后再说</span></div>' +
      '<div class="sitcard-b">' + body + '</div>' +
      '<div class="sitcard-btns">' +
      '<button class="btn btn-sm btn-main" data-act="stand-practice">起身修炼</button>' +
      '<button class="btn btn-sm" data-act="stand">我已起身</button>' +
      '<button class="btn btn-sm btn-ghost" data-act="sit-snooze"' + (snoozeLeft <= 0 ? ' disabled' : '') + '>再坐 ' + snoozeLeft + '</button>' +
      '</div>';
  }

  /* ---------- 创角向导 ---------- */
  function boot(step, d) {
    var h = '<div class="boot-box"><div class="boot-brand"><h1 class="boot-title">坐忘诀</h1><div class="boot-sub">久坐修仙 · 运动成道</div></div>';
    h += '<div class="boot-prog">' + [1, 2, 3, 4].map(function (i) { return '<i class="' + (i <= step ? 'on' : '') + '"></i>'; }).join('') + '</div>';
    h += '<div class="card">';
    if (step === 1) {
      h += '<div class="boot-step">第一步 · 立道号</div><h2 class="boot-q">你叫什么？</h2>';
      h += '<div class="field"><label>道号（昵称，随时可改）</label><input class="input" id="bootName" maxlength="10" placeholder="例如：行云" value="' + esc(d.name || '') + '"></div>';
      h += '<div class="small muted">这个名字会出现在你的境界、剧情和成就里。</div>';
      h += '<div class="boot-nav"><span></span><button class="btn btn-main btn-lg" data-act="boot-next">下一步</button></div>';
    } else if (step === 2) {
      h += '<div class="boot-step">第二步 · 摸底</div><h2 class="boot-q">你每天大概坐多久？</h2>';
      h += '<div class="opts">' + [
        { id: 'lt6', t: '6 小时以内', d: '还算克制' },
        { id: '6to9', t: '6 到 9 小时', d: '多数办公族的常态' },
        { id: 'gt9', t: '9 小时以上', d: '椅子快长在身上了' }
      ].map(function (o) {
        return '<div class="opt' + (d.sit === o.id ? ' on' : '') + '" data-act="boot-pick" data-key="sit" data-val="' + o.id + '"><div class="opt-t">' + o.t + '</div><div class="opt-d">' + o.d + '</div></div>';
      }).join('') + '</div>';
      h += '<div class="boot-nav"><button class="btn" data-act="boot-prev">上一步</button><button class="btn btn-main btn-lg" data-act="boot-next">下一步</button></div>';
    } else if (step === 3) {
      h += '<div class="boot-step">第三步 · 身体状况</div><h2 class="boot-q">有没有旧伤或不适？</h2>';
      h += '<div class="opts">' + [
        { id: 'none', t: '没有', d: '可以直接开始' },
        { id: 'neck', t: '颈椎或肩背不适', d: '会多给拉伸类功法' },
        { id: 'waist', t: '腰背不适', d: '会少给负重类功法' },
        { id: 'knee', t: '膝盖不适', d: '会少给跳跃与深蹲' },
        { id: 'other', t: '其他或慢病', d: '建议先咨询医生，从最低强度开始' }
      ].map(function (o) {
        return '<div class="opt' + (d.injury === o.id ? ' on' : '') + '" data-act="boot-pick" data-key="injury" data-val="' + o.id + '"><div class="opt-t">' + o.t + '</div><div class="opt-d">' + o.d + '</div></div>';
      }).join('') + '</div>';
      h += '<div class="boot-nav"><button class="btn" data-act="boot-prev">上一步</button><button class="btn btn-main btn-lg" data-act="boot-next">下一步</button></div>';
    } else {
      h += '<div class="boot-step">第四步 · 定强度</div><h2 class="boot-q">想修到什么程度？</h2>';
      h += '<div class="opts">' + Object.keys(D.TIER_MODE).map(function (k) {
        var m = D.TIER_MODE[k];
        return '<div class="opt' + (d.mode === k ? ' on' : '') + '" data-act="boot-pick" data-key="mode" data-val="' + k + '"><div class="opt-t">' + m.name + '</div><div class="opt-d">' + m.desc + '</div></div>';
      }).join('') + '</div>';
      h += '<div class="hero-body mt16">入门第一课只有一件事：完成一次龟息功，三分钟。<br>不用出汗，不用换衣服，坐着就能做。</div>';
      h += '<div class="boot-nav"><button class="btn" data-act="boot-prev">上一步</button><button class="btn btn-main btn-lg" data-act="boot-finish">入道</button></div>';
    }
    h += '</div>';
    h += '<div class="small muted center">运动建议不构成医疗建议。有疼痛、头晕、胸闷请立即停止并就医。</div>';
    h += '</div>';
    return h;
  }

  /* ---------- 结算弹窗 ---------- */
  function settle(o) {
    var h = '<div class="modal-box"><div class="fx-burst" id="settleBurst"></div><div class="modal-t center">' + esc(o.title) + '</div>';
    if (o.sub) h += '<div class="modal-s center">' + esc(o.sub) + '</div>';
    h += '<div class="center"><div class="settle-qi" id="settleQi" data-to="' + (o.qi || 0) + '">+' + (o.qi || 0) + '</div><div class="small muted">灵气</div></div>';
    if (o.tags && o.tags.length) h += '<div class="settle-row">' + o.tags.join('') + '</div>';

    /* 晋升区：同境之内修为满即自动晋升，也要有个交代 */
    if (o.promote) {
      h += '<div class="promote"><div class="promote-h">境界晋升</div>' +
        '<div class="promote-n">' + (o.promoteFrom ? esc(o.promoteFrom) + ' → ' : '') + esc(o.promote) + '</div>' +
        '<div class="small muted">同境之内，修为满即自动晋升。每日气海上限升至 ' + o.promoteCap + '。</div></div>';
    }

    /* 奖励区：一行一条，让人看清"这一趟挣到了什么" */
    if (o.rewards && o.rewards.length) {
      h += '<div class="rewards"><div class="rewards-h">这一趟的收获</div>';
      o.rewards.forEach(function (r, i) {
        h += '<div class="rw ' + (r.cls || '') + '" style="animation-delay:' + (i * 90) + 'ms">' +
          '<span class="rw-i">' + (r.icon || '得') + '</span>' +
          '<span class="rw-n">' + esc(r.name) + '</span>' +
          '<span class="rw-v">' + esc(r.value || '') + '</span></div>';
      });
      h += '</div>';
    }

    /* 解锁区：新功法单独亮相，这是"再往前一点"的回报 */
    if (o.unlocks && o.unlocks.length) {
      h += '<div class="unlocks"><div class="unlocks-h">新功法解锁</div><div class="grid" style="gap:8px">' +
        o.unlocks.map(function (u) {
          return '<div class="unlock-i"><div class="gf-seal" style="background:' + D.TIER_COLOR[u.tier] + '">' + u.seal + '</div>' +
            '<div><div class="unlock-n">' + esc(u.name) + '<span class="gf-tier" style="color:' + D.TIER_COLOR[u.tier] + '">' + D.TIER_NAME[u.tier] + '</span></div>' +
            '<div class="small muted">' + esc(u.desc || '') + '</div></div></div>';
        }).join('') + '</div></div>';
    }

    if (o.story) h += '<div class="story mt16"><div class="story-tag">' + esc(o.storyTag || '复盘') + '</div><p class="story-text">' + esc(o.story) + '</p></div>';
    if (o.note) h += '<div class="small muted mt12 center">' + esc(o.note) + '</div>';
    h += '<div class="modal-f" style="justify-content:center"><button class="btn btn-main" data-act="modal-close">收下</button></div></div>';
    return h;
  }

  function modal(title, sub, body, foot) {
    return '<div class="modal-box">' + (title ? '<h3 class="modal-t">' + esc(title) + '</h3>' : '') +
      (sub ? '<div class="modal-s">' + esc(sub) + '</div>' : '') + body +
      (foot ? '<div class="modal-f">' + foot + '</div>' : '') + '</div>';
  }

  global.ZWUI = {
    esc: esc, pct: pct, fmtSec: fmtSec, fmtMin: fmtMin, attrName: attrName, attrTags: attrTags,
    figure: figure, radar: radar, ring: ring,
    top: top, nav: nav, cave: cave, practice: practice, gongfu: gongfu, map: map, guard: guard,
    dujie: dujie, path: path, treasure: treasure, settings: settings, dev: dev, shifu: shifu,
    sitcard: sitcard, boot: boot, settle: settle, modal: modal, NAV: NAV,
    REALM_COLOR: REALM_COLOR, S_pad: S_pad
  };
})(window);
