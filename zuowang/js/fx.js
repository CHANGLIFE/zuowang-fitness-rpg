/* 坐忘诀 · 视觉特效层（纯表现，不参与任何数值逻辑）
 * 金色浮尘背景 / 数字滚动 / 粒子迸发 / 灵气条脉冲 / 飘字 */
(function (global) {
  'use strict';

  var reduce = false;
  try { reduce = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  /* ---------- 背景金色浮尘 ---------- */
  var dustCtx = null, dustW = 0, dustH = 0, motes = [], raf = 0;

  function initDust() {
    var cv = document.getElementById('dust');
    if (!cv) return;
    dustCtx = cv.getContext('2d');
    resizeDust();
    var n = reduce ? 26 : 54;
    motes = [];
    for (var i = 0; i < n; i++) motes.push(newMote(true));
    global.addEventListener('resize', resizeDust);
    if (reduce) { drawDust(); return; }
    raf = global.requestAnimationFrame(loopDust);
  }

  function resizeDust() {
    var cv = document.getElementById('dust');
    if (!cv || !dustCtx) return;
    var dpr = Math.min(2, global.devicePixelRatio || 1);
    dustW = cv.clientWidth || global.innerWidth;
    dustH = cv.clientHeight || global.innerHeight;
    cv.width = Math.round(dustW * dpr);
    cv.height = Math.round(dustH * dpr);
    dustCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function newMote(anywhere) {
    var gold = Math.random() < 0.72;
    return {
      x: Math.random() * (dustW || 1200),
      y: anywhere ? Math.random() * (dustH || 800) : (dustH || 800) + 10,
      r: Math.random() * 1.9 + 0.6,
      vx: (Math.random() - 0.5) * 0.26,
      vy: -(Math.random() * 0.34 + 0.1),
      a: Math.random() * 0.6 + 0.25,
      ph: Math.random() * Math.PI * 2,
      sp: Math.random() * 0.02 + 0.008,
      gold: gold
    };
  }

  function loopDust() {
    drawDust();
    raf = global.requestAnimationFrame(loopDust);
  }

  function drawDust() {
    if (!dustCtx) return;
    dustCtx.clearRect(0, 0, dustW, dustH);
    for (var i = 0; i < motes.length; i++) {
      var m = motes[i];
      m.x += m.vx;
      m.y += m.vy;
      m.ph += m.sp;
      if (m.y < -12 || m.x < -12 || m.x > dustW + 12) { motes[i] = newMote(false); continue; }
      var tw = 0.55 + 0.45 * Math.sin(m.ph);
      var alpha = m.a * tw;
      dustCtx.beginPath();
      dustCtx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      dustCtx.fillStyle = m.gold
        ? 'rgba(241,219,160,' + alpha.toFixed(3) + ')'
        : 'rgba(165,230,204,' + (alpha * 0.85).toFixed(3) + ')';
      dustCtx.fill();
      if (m.r > 1.7) {
        dustCtx.beginPath();
        dustCtx.arc(m.x, m.y, m.r * 3.4, 0, Math.PI * 2);
        dustCtx.fillStyle = m.gold ? 'rgba(217,181,108,' + (alpha * 0.12).toFixed(3) + ')'
          : 'rgba(111,199,168,' + (alpha * 0.1).toFixed(3) + ')';
        dustCtx.fill();
      }
    }
  }

  /* ---------- 数字滚动 ---------- */
  function countUp(el, to, ms) {
    if (!el) return;
    to = Math.max(0, Math.round(+to || 0));
    if (reduce || to === 0) { el.textContent = '+' + to; return; }
    var dur = ms || 900, t0 = Date.now();
    var prefix = el.textContent.charAt(0) === '+' ? '+' : '';
    (function step() {
      var k = Math.min(1, (Date.now() - t0) / dur);
      var e = 1 - Math.pow(1 - k, 3);
      el.textContent = prefix + Math.round(to * e);
      if (k < 1) global.requestAnimationFrame(step);
      else el.textContent = prefix + to;
    })();
  }

  /* ---------- 粒子迸发 ---------- */
  function burst(host, n, gold) {
    if (!host || reduce) return;
    n = n || 18;
    for (var i = 0; i < n; i++) {
      var p = document.createElement('i');
      var ang = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.5;
      var dist = 70 + Math.random() * 120;
      p.className = 'fx-p' + (gold || Math.random() < 0.4 ? ' g' : '');
      p.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(1) + 'px');
      p.style.setProperty('--dy', (Math.sin(ang) * dist - 20).toFixed(1) + 'px');
      p.style.animationDelay = (Math.random() * 0.12).toFixed(2) + 's';
      host.appendChild(p);
      (function (el) {
        setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1200);
      })(p);
    }
  }

  /* ---------- 飘字 ---------- */
  function floatText(text, x, y, cls) {
    if (reduce) return;
    var el = document.createElement('div');
    el.className = 'fx-float' + (cls ? ' ' + cls : '');
    el.textContent = text;
    el.style.left = (x || global.innerWidth / 2) + 'px';
    el.style.top = (y || 90) + 'px';
    document.body.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1350);
  }

  /* ---------- 灵气条脉冲 + 飘字 ---------- */
  function qiPulse(n) {
    var bar = document.querySelector('.top-qi .qi-bar') || document.querySelector('.hero-qi .qi-bar');
    if (!bar) return;
    bar.classList.remove('pulse');
    void bar.offsetWidth;
    bar.classList.add('pulse');
    if (n > 0) {
      var r = bar.getBoundingClientRect();
      floatText('+' + n, r.left + r.width * 0.5, r.bottom + 22);
    }
  }

  global.ZWFx = {
    init: initDust,
    countUp: countUp,
    burst: burst,
    floatText: floatText,
    qiPulse: qiPulse,
    reduce: reduce
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initDust);
  else initDust();
})(window);
