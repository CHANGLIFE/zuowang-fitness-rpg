/* 坐忘诀 · 音效（WebAudio 合成，无外部资源） */
(function (global) {
  'use strict';

  var ctx = null;
  var enabled = true;

  function ensure() {
    if (!enabled) return null;
    if (!ctx) {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }

  /* 拨弦：古筝感 */
  function pluck(freq, when, dur, vol, type) {
    var c = ensure();
    if (!c) return;
    var t = c.currentTime + (when || 0);
    var o = c.createOscillator();
    var g = c.createGain();
    o.type = type || 'triangle';
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.18, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.9));
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + (dur || 0.9) + 0.05);
  }

  /* 磬：长尾正弦 */
  function bell(freq, when, dur, vol) {
    var c = ensure();
    if (!c) return;
    var t = c.currentTime + (when || 0);
    [1, 2.01, 2.98].forEach(function (m, i) {
      var o = c.createOscillator();
      var g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq * m, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime((vol || 0.12) / (i + 1), t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 1.6) / (i * 0.6 + 1));
      o.connect(g); g.connect(c.destination);
      o.start(t); o.stop(t + (dur || 1.6) + 0.1);
    });
  }

  var PENTA = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

  var SOUNDS = {
    click: function () { pluck(659.25, 0, 0.18, 0.06); },
    gain: function () {
      pluck(PENTA[2], 0, 0.5, 0.14);
      pluck(PENTA[4], 0.09, 0.6, 0.12);
      pluck(PENTA[5], 0.18, 0.9, 0.12);
    },
    warn: function () {
      pluck(196.0, 0, 0.5, 0.16, 'sine');
      pluck(196.0, 0.42, 0.5, 0.14, 'sine');
    },
    clog: function () {
      pluck(146.83, 0, 0.9, 0.2, 'sine');
      pluck(138.59, 0.3, 1.1, 0.16, 'sine');
    },
    clear: function () { bell(783.99, 0, 1.4, 0.1); },
    levelup: function () {
      [0, 1, 2, 4, 5].forEach(function (i, n) { pluck(PENTA[i + 1], n * 0.1, 0.8, 0.13); });
    },
    brk: function () {
      // 渡劫：低鼓 + 上升琶音 + 钟
      pluck(98, 0, 0.6, 0.3, 'sine');
      pluck(98, 0.5, 0.6, 0.28, 'sine');
      pluck(98, 1.0, 0.6, 0.26, 'sine');
      [1, 2, 3, 4, 5, 6, 7].forEach(function (i, n) { pluck(PENTA[i], 1.5 + n * 0.11, 1.0, 0.12); });
      bell(523.25, 2.4, 2.6, 0.14);
    },
    fail: function () {
      pluck(220, 0, 0.7, 0.16, 'sine');
      pluck(207.65, 0.25, 0.9, 0.14, 'sine');
      pluck(185, 0.5, 1.2, 0.12, 'sine');
    },
    tick: function () { pluck(880, 0, 0.12, 0.05); },
    done: function () { bell(659.25, 0, 1.2, 0.12); bell(880, 0.12, 1.4, 0.1); }
  };

  function play(name) {
    if (!enabled) return;
    var f = SOUNDS[name];
    if (!f) return;
    try { f(); } catch (e) {}
  }

  function setEnabled(v) { enabled = !!v; }

  global.ZWAudio = { play: play, setEnabled: setEnabled, ensure: ensure };
})(window);
