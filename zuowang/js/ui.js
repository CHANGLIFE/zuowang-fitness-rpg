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

  var REALM_COLOR = {    lianqi: '#6f8078', zhuji: '#2f6b62', jindan: '#b88a2a', yuanying: '#6a4a7a',
    huashen: '#3a5a7a', fanxu: '#b23a2e', dacheng: '#b88a2a', dujie: '#8a5a2a'
  };

  /* ---------- 角色形象：打坐修士，随境界变化 ---------- */
  function figure(s, cls) {
    var rk = E.realmKey(s);
    var col = REALM_COLOR[rk] || '#6f8078';
    var tier = E.stage(s).tier;
    var halo = '';
    for (var i = 0; i < tier; i++) {
      halo += '<circle cx="120" cy="120" r="' + (58 + i * 13) + '" fill="none" stroke="' + col + '" stroke-width="' + (1.6 - i * 0.12) + '" opacity="' + (0.42 - i * 0.035) + '"/>';
    }
    var ribbon = tier >= 5 ? '<path d="M62 150 C 30 120, 36 78, 70 66" fill="none" stroke="' + col + '" stroke-width="2.4" opacity=".55"/><path d="M178 150 C 210 120, 204 78, 170 66" fill="none" stroke="' + col + '" stroke-width="2.4" opacity=".55"/>' : '';
    var lotus = tier >= 4 ? '<g opacity=".9"><ellipse cx="120" cy="222" rx="26" ry="8" fill="' + col + '" opacity=".35"/><ellipse cx="90" cy="218" rx="20" ry="7" fill="' + col + '" opacity=".25"/><ellipse cx="150" cy="218" rx="20" ry="7" fill="' + col + '" opacity=".25"/></g>' : '';
    return '' +
      '<svg viewBox="0 0 240 250" class="' + (cls || '') + '" role="img" aria-label="打坐中的修士">' +
      '<defs><radialGradient id="glow' + rk + '"><stop offset="0" stop-color="' + col + '" stop-opacity="' + (0.16 + tier * 0.045) + '"/><stop offset="1" stop-color="' + col + '" stop-opacity="0"/></radialGradient></defs>' +
      '<circle cx="120" cy="120" r="118" fill="url(#glow' + rk + ')"/>' +
      halo + ribbon +
      '<ellipse cx="120" cy="222" rx="82" ry="12" fill="#1e1b18" opacity=".12"/>' +
      lotus +
      /* 腿 */
      '<path d="M66 196 C 52 218, 92 226, 120 224 C 148 226, 188 218, 174 196 C 160 184, 80 184, 66 196 Z" fill="#25221e"/>' +
      /* 袍 */
      '<path d="M120 116 C 92 118, 76 146, 72 192 C 72 206, 92 210, 120 210 C 148 210, 168 206, 168 192 C 164 146, 148 118, 120 116 Z" fill="#33302a"/>' +
      /* 交领 */
      '<path d="M104 122 L120 152 L136 122" fill="none" stroke="#e9dfc8" stroke-width="4.5" stroke-linejoin="round"/>' +
      /* 袖与手 */
      '<path d="M84 168 C 96 186, 144 186, 156 168 C 150 156, 90 156, 84 168 Z" fill="#403b34"/>' +
      '<circle cx="120" cy="172" r="8" fill="#e8c9a8"/>' +
      /* 头 */
      '<circle cx="120" cy="94" r="27" fill="#e8c9a8"/>' +
      '<path d="M93 92 C 92 62, 148 62, 147 92 C 140 76, 100 76, 93 92 Z" fill="#1e1b18"/>' +
      '<circle cx="120" cy="60" r="10" fill="#1e1b18"/>' +
      '<rect x="106" y="57" width="28" height="4.5" rx="2" fill="' + col + '"/>' +
      /* 闭目 */
      '<path d="M107 97 q5 4 10 0" stroke="#1e1b18" stroke-width="2" fill="none" stroke-linecap="round"/>' +
      '<path d="M123 97 q5 4 10 0" stroke="#1e1b18" stroke-width="2" fill="none" stroke-linecap="round"/>' +
      '<path d="M116 108 q4 3 8 0" stroke="#a8705c" stroke-width="1.6" fill="none" stroke-linecap="round"/>' +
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
      grid += '<polygon points="' + p.join(' ') + '" fill="none" stroke="rgba(30,27,24,.14)" stroke-width="1"/>';
    });
    var axis = '';
    for (var i2 = 0; i2 < n; i2++) {
      var e = pt(i2, R);
      axis += '<line x1="' + cx + '" y1="' + cy + '" x2="' + e[0].toFixed(1) + '" y2="' + e[1].toFixed(1) + '" stroke="rgba(30,27,24,.1)" stroke-width="1"/>';
    }
    var pts = [], dots = '', labels = '';
    D.ATTRS.forEach(function (a, i) {
      var v = Math.min(1, (s.attrs[a.key] || 0) / maxV);
      var p = pt(i, R * Math.max(0.06, v));
      pts.push(p[0].toFixed(1) + ',' + p[1].toFixed(1));
      dots += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3.5" fill="' + a.color + '"/>';
      var lp = pt(i, R + 22);
      labels += '<text x="' + lp[0].toFixed(1) + '" y="' + lp[1].toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="14" fill="' + a.color + '" font-family="var(--f-title)">' + a.name + '</text>';
    });
    return '<svg viewBox="0 0 220 220" role="img" aria-label="五行属性雷达">' + grid + axis +
      '<polygon points="' + pts.join(' ') + '" fill="rgba(47,107,98,.18)" stroke="#2f6b62" stroke-width="1.6"/>' + dots + labels + '</svg>';
  }

  function ring(pctVal, color, size) {
    size = size || 200;
    var r = 86, c = 2 * Math.PI * r;
    var off = c * (1 - Math.max(0, Math.min(100, pctVal)) / 100);
    return '<svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="' + r + '" fill="none" stroke="rgba(30,27,24,.09)" stroke-width="12"/>' +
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
      '<span class="chip chip-sit ' + state + '" data-act="go" data-view="guard" style="cursor:pointer">' + stateText + ' <b>' + Math.floor(E.sitSec(s) / 60) + '</b> 分</span>' +
      '<span class="chip">道心 <b>' + s.streak.count + '</b> 天</span>' +
      '<span class="chip">灵石 <b>' + s.stones + '</b></span>' +
      '</div>';
  }

  var NAV = [
    { id: 'cave', name: '洞府', ic: '府' },
    { id: 'practice', name: '修行', ic: '修' },
    { id: 'gongfu', name: '功法', ic: '诀' },
    { id: 'guard', name: '久坐守护', ic: '守' },
    { id: 'dujie', name: '渡劫', ic: '劫' },
    { id: 'path', name: '道途', ic: '途' },
    { id: 'treasure', name: '藏宝阁', ic: '藏' },
    { id: 'settings', name: '设置', ic: '设' }
  ];

  function nav(s, cur) {
    var b = E.breakStatus(s);
    return NAV.map(function (n) {
      var badge = '';
      if (n.id === 'dujie' && b.can) badge = '<span class="nav-badge">可渡</span>';
      if (n.id === 'guard' && E.sitState(s) === 'clog') badge = '<span class="nav-badge">淤塞</span>';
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

    var h = '';
    h += '<div class="card"><div class="hero">';
    h += '<div class="hero-figure">' + figure(s) + '</div>';
    h += '<div>';
    h += '<h1 class="hero-name">' + esc(s.profile.name) + '<span class="hero-realm">' + esc(st.name) + '</span></h1>';
    h += '<p class="hero-motto">' + esc(r.motto) + '</p>';
    h += '<div class="hero-body">' + esc(r.body) + '</div>';
    h += '<div class="hero-qi"><div class="hero-qi-n"><span class="big">' + s.qi + '</span><span class="of">/ ' + st.cost + ' 灵气</span>' +
      '<span class="small muted" style="margin-left:auto">' + (s.qi >= st.cost ? '修为已满，可渡劫' : '距突破还差 ' + (st.cost - s.qi)) + '</span></div>' +
      '<div class="qi-bar mt8"><div class="qi-fill ' + fillCls + '" style="width:' + p + '%"></div></div></div>';
    h += '<div class="hero-stats">' +
      '<div class="stat"><div class="stat-n">' + s.daily.qi + '<span class="small muted">/' + E.capToday(s) + '</span></div><div class="stat-l">今日灵气</div></div>' +
      '<div class="stat"><div class="stat-n">' + s.daily.stand + '</div><div class="stat-l">今日起身</div></div>' +
      '<div class="stat"><div class="stat-n">' + Math.floor(s.daily.sitSec / 60) + '<span class="small muted"> 分</span></div><div class="stat-l">今日久坐</div></div>' +
      '<div class="stat"><div class="stat-n">' + s.streak.count + '<span class="small muted"> 天</span></div><div class="stat-l">道心连击</div></div>' +
      '</div>';
    h += '<div class="row mt16">' +
      '<button class="btn btn-main" data-act="go" data-view="practice">开始今日修炼</button>' +
      '<button class="btn" data-act="go" data-view="gongfu">翻阅功法</button>' +
      (E.breakStatus(s).can ? '<button class="btn btn-jade" data-act="go" data-view="dujie">前往渡劫</button>' : '') +
      '</div>';
    h += '</div></div></div>';

    /* 剧情 */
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
    h += '</div>';

    /* 功课 + 五行 */
    h += '<div class="grid g2">';
    h += '<div class="card"><div class="card-h"><h2 class="card-t">今日功课</h2><span class="card-sub">' + doneCount + ' / 4 · 完成 2 门即算修行</span></div>';
    h += '<div class="grid" style="gap:9px">' + tasks.map(function (t) {
      return '<div class="task' + (t.done ? ' done' : '') + '"><div class="task-ic">' + (t.done ? '成' : t.name.charAt(0)) + '</div>' +
        '<div class="task-b"><div class="task-n">' + t.name + '</div><div class="task-d">' + t.desc + '</div></div>' +
        '<div class="task-p">' + t.p + '</div></div>';
    }).join('') + '</div>';
    if (next) {
      h += '<div class="small muted mt12">道心再连 ' + (next.d - s.streak.count) + ' 天，灵气加成升至 ' + next.m + ' 倍</div>';
    } else if (s.streak.count >= 30) {
      h += '<div class="small muted mt12">道心已至圆满，灵气加成 1.5 倍</div>';
    }
    h += '</div>';

    h += '<div class="card"><div class="card-h"><h2 class="card-t">五行</h2><span class="card-sub">总点 ' + E.attrTotal(s) + '</span></div>';
    h += '<div class="grid" style="grid-template-columns:168px 1fr;gap:12px;align-items:center"><div>' + radar(s) + '</div><div>' +
      D.ATTRS.map(function (a) {
        var v = s.attrs[a.key] || 0, lv = E.attrLevel(v);
        return '<div class="attr"><div class="attr-wx" style="background:' + a.color + '">' + a.wx + '</div>' +
          '<div class="attr-b"><div class="attr-n">' + a.name + '<span class="lv">' + (lv + 1) + ' 重</span></div>' +
          '<div class="attr-bar"><i style="width:' + pct(v, D.ATTR_PER_LEVEL * D.ATTR_MAX_LEVEL) + '%;background:' + a.color + '"></i></div></div>' +
          '<div class="attr-p">' + v + ' 点</div></div>';
      }).join('') + '</div></div>';
    h += '<div class="small ' + (bal.ok ? 'muted' : '') + ' mt12" style="' + (bal.ok ? '' : 'color:var(--cin)') + '">' +
      (bal.ok ? '五行均衡，可以冲击更高境界。' : '五行失衡：最弱 ' + bal.min + ' 点，最强 ' + bal.max + ' 点。渡劫需最弱不低于最强四成。') + '</div>';
    h += '</div>';
    h += '</div>';
    return h;
  }

  /* ---------- 修行 ---------- */
  function practice(s) {
    var tasks = E.taskProgress(s);
    var doneCount = tasks.filter(function (t) { return t.done; }).length;
    var h = '';
    h += '<div class="card"><div class="card-h"><h2 class="card-t">四门功课</h2><span class="card-sub">已完成 ' + doneCount + ' / 4 · 完成 2 门即算今日修行</span></div>';
    h += '<div class="grid g2" style="gap:9px">' + tasks.map(function (t) {
      return '<div class="task' + (t.done ? ' done' : '') + '"><div class="task-ic">' + (t.done ? '成' : t.name.charAt(0)) + '</div>' +
        '<div class="task-b"><div class="task-n">' + t.name + '</div><div class="task-d">' + t.desc + '</div></div>' +
        '<div class="task-p">' + t.p + '</div></div>';
    }).join('') + '</div>';
    h += '<div class="row mt16"><span class="small muted">修炼强度</span>' +
      Object.keys(D.TIER_MODE).map(function (k) {
        return '<button class="btn btn-sm' + (s.profile.mode === k ? ' btn-main' : '') + '" data-act="set-mode" data-mode="' + k + '">' + D.TIER_MODE[k].name + '</button>';
      }).join('') +
      '<span class="small muted">' + esc(D.TIER_MODE[s.profile.mode].desc) + '</span></div>';
    h += '</div>';

    h += '<div class="card"><div class="card-h"><h2 class="card-t">快捷打卡</h2><span class="card-sub">已经做完了，直接记一笔</span>' +
      '<div class="right"><button class="btn btn-sm" data-act="go" data-view="gongfu">跟练功法</button></div></div>';
    h += '<div class="grid g2" style="gap:9px">' + D.QUICK.map(function (q) {
      var left = E.quickLeft(s, q);
      var dis = left !== null && left <= 0;
      return '<div class="q" data-act="quick" data-id="' + q.id + '"' + (dis ? ' disabled' : '') + '>' +
        '<div class="q-ic">' + q.icon + '</div><div class="q-b">' + q.name +
        (left !== null ? ' <span class="small muted">今日剩 ' + Math.max(0, left) + ' 次</span>' : '') + '</div>' +
        '<div class="q-qi">+' + q.qi + '</div></div>';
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
    var h = '<div class="card"><div class="card-h"><h2 class="card-t">功法阁</h2><span class="card-sub">境界越深，可修功法越多</span></div>';
    for (var t = 1; t <= 4; t++) {
      var arr = list.filter(function (x) { return x.g.tier === t; });
      if (!arr.length) continue;
      h += '<div class="tier-h" style="color:' + D.TIER_COLOR[t] + '">' + D.TIER_NAME[t] + '<span class="line"></span>' +
        '<span class="small muted" style="font-family:var(--f-body)">' + arr.filter(function (x) { return !x.locked; }).length + ' / ' + arr.length + ' 已解锁</span></div>';
      h += '<div class="grid g2">' + arr.map(function (x) {
        var g = x.g;
        return '<div class="gf' + (x.locked ? ' locked' : '') + '" data-act="gf" data-id="' + g.id + '">' +
          '<div class="gf-seal" style="background:' + D.TIER_COLOR[g.tier] + '">' + g.seal + '</div>' +
          '<div class="gf-b"><div class="gf-n">' + g.name + '<span class="gf-tier" style="color:' + D.TIER_COLOR[g.tier] + '">' + D.TIER_NAME[g.tier] + '</span></div>' +
          '<div class="gf-meta">' + D.TYPE_NAME[g.type] + ' · ' + fmtMin(g.dur) + ' · 灵气 +' + g.qi + ' · ' +
          Object.keys(g.attrs).map(function (k) { return attrName(k) + '+' + g.attrs[k]; }).join(' ') + '</div>' +
          '<div class="gf-desc">' + (x.locked ? '需修至「' + x.needName + '」方可解锁。' : esc(g.desc)) + '</div></div></div>';
      }).join('') + '</div>';
    }
    h += '</div>';
    return h;
  }

  /* ---------- 久坐守护 ---------- */
  function guard(s) {
    var st = E.sitState(s);
    var sec = E.sitSec(s);
    var cv = E.clogVal(s);
    var color = st === 'clog' ? '#b23a2e' : (st === 'warn' ? '#b88a2a' : '#2f6b62');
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
        h += '<div class="cond ' + (b.balanceOk ? 'ok' : 'no') + '"><div class="cond-i">' + (b.balanceOk ? '成' : '缺') + '</div><div class="cond-b"><div class="cond-t">五行均衡</div><div class="cond-d">最弱 ' + bal.min + ' 点，最强 ' + bal.max + ' 点。最弱不得低于最强四成。</div></div></div>';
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

    h += '<div class="card"><div class="card-h"><h2 class="card-t">境界一览</h2><span class="card-sub">共 9 境 · 约 3.5 年</span></div>';
    h += '<div class="grid" style="gap:8px">' + E.REALM_ORDER.map(function (k, i) {
      var r = D.REALMS[k];
      var start = E.REALM_START[k];
      var reached = s.stage >= start || s.flown;
      var cur = E.realmKey(s) === k && !s.flown;
      return '<div class="cond' + (reached ? ' ok' : '') + '" style="' + (cur ? 'background:rgba(178,58,46,.05);margin:0 -8px;padding:10px 8px;border-radius:4px' : '') + '">' +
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
        '<div class="bar-fill' + (v ? '' : ' none') + '" style="height:' + hp + '%;background:linear-gradient(180deg,#c96a5c,#8f2c22)"></div>' +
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
    h += '<div class="card"><div class="card-h"><h2 class="card-t">成就</h2><span class="card-sub">只记你做过的事</span></div><div class="ach">' +
      D.ACHIEVES.map(function (a) {
        return '<div class="ach-i' + (s.achieves[a.id] ? ' on' : '') + '"><div class="ach-n">' + a.name + '</div><div class="ach-d">' + a.desc + '</div></div>';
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
  function settings(s, debug) {
    var ai = s.settings.ai || {};
    var h = '<div class="card"><div class="card-h"><h2 class="card-t">偏好</h2></div>' +
      '<div class="switch"><div><div>提示音</div></div><div class="tog' + (s.settings.sound ? ' on' : '') + '" data-act="toggle" data-key="sound"></div></div>' +
      '<div class="switch"><div><div>久坐提醒</div></div><div class="tog' + (s.settings.remind ? ' on' : '') + '" data-act="toggle" data-key="remind"></div></div>' +
      '<div class="switch"><div><div>系统通知</div><div class="small muted">需要浏览器授权，页面在后台时提醒</div></div><div class="tog' + (s.settings.notify ? ' on' : '') + '" data-act="toggle" data-key="notify"></div></div>' +
      '</div>';

    h += '<div class="card"><div class="card-h"><h2 class="card-t">AI 剧情</h2><span class="card-sub">' +
      (ai.on && ai.key ? '已接入模型' : '未接入，使用内置文案') + '</span></div>' +
      '<div class="switch"><div><div>启用大模型生成剧情</div><div class="small muted">需自备 OpenAI 兼容接口的密钥。不启用也能完整游玩</div></div><div class="tog' + (ai.on ? ' on' : '') + '" data-act="toggle" data-key="ai"></div></div>' +
      '<div class="field mt12"><label>接口地址（Base URL）</label><input class="input" id="aiBase" placeholder="https://api.deepseek.com/v1" value="' + esc(ai.base || '') + '"></div>' +
      '<div class="field"><label>密钥</label><input class="input" id="aiKey" type="password" placeholder="sk-..." value="' + esc(ai.key || '') + '"></div>' +
      '<div class="field"><label>模型名</label><input class="input" id="aiModel" placeholder="deepseek-chat" value="' + esc(ai.model || '') + '"></div>' +
      '<div class="row"><button class="btn btn-main" data-act="ai-save">保存</button>' +
      '<button class="btn" data-act="ai-test">试一段</button>' +
      '<span class="small muted">密钥只存在本机浏览器，不上传任何第三方。</span></div>' +
      '<div id="aiMsg" class="small mt8"></div></div>';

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
      h += '<div class="card" style="border-color:var(--cin)"><div class="card-h"><h2 class="card-t">天机（调试）</h2><span class="card-sub">仅在网址带 ?debug=1 时显示</span></div>' +
        '<div class="row">' +
        '<button class="btn btn-sm" data-act="dbg" data-op="qi">灵气 +500</button>' +
        '<button class="btn btn-sm" data-act="dbg" data-op="attr">五行各 +30</button>' +
        '<button class="btn btn-sm" data-act="dbg" data-op="stones">灵石 +200</button>' +
        '<button class="btn btn-sm" data-act="dbg" data-op="sit40">久坐跳到 40 分</button>' +
        '<button class="btn btn-sm" data-act="dbg" data-op="sit50">久坐跳到 50 分</button>' +
        '<button class="btn btn-sm" data-act="dbg" data-op="stand">起身一次</button>' +
        '<button class="btn btn-sm" data-act="dbg" data-op="streak">道心 +7</button>' +
        '<button class="btn btn-sm" data-act="dbg" data-op="trial">试炼条件全满</button>' +
        '<button class="btn btn-sm" data-act="dbg" data-op="nextday">模拟跨天</button>' +
        '</div></div>';
    }
    return h;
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
    var h = '<div class="modal-box"><div class="modal-t center">' + esc(o.title) + '</div>';
    if (o.sub) h += '<div class="modal-s center">' + esc(o.sub) + '</div>';
    h += '<div class="center"><div class="settle-qi">+' + o.qi + '</div><div class="small muted">灵气</div></div>';
    if (o.tags && o.tags.length) h += '<div class="settle-row">' + o.tags.join('') + '</div>';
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
    top: top, nav: nav, cave: cave, practice: practice, gongfu: gongfu, guard: guard,
    dujie: dujie, path: path, treasure: treasure, settings: settings,
    sitcard: sitcard, boot: boot, settle: settle, modal: modal, NAV: NAV,
    REALM_COLOR: REALM_COLOR, S_pad: S_pad
  };
})(window);
