/* feedback.js — Getar (Vibration API) dan suara singkat (Web Audio, disintesis; tanpa berkas audio).
 * Pengaturan getar dan suara terpisah, disimpan di perangkat (localStorage). Semua aman bila
 * API tidak tersedia (mis. iOS tidak mendukung getar) atau penyimpanan ditolak. */
(function (global) {
  'use strict';

  var KEY = 'dp-feedback-v1';
  var prefs = { vibrate: true, sound: true };
  try {
    var saved = JSON.parse(global.localStorage.getItem(KEY) || 'null');
    if (saved && typeof saved === 'object') {
      if (typeof saved.vibrate === 'boolean') prefs.vibrate = saved.vibrate;
      if (typeof saved.sound === 'boolean') prefs.sound = saved.sound;
    }
  } catch (e) { /* abaikan: pakai bawaan */ }

  function save() {
    try { global.localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) { /* abaikan */ }
  }

  var canVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  var AC = global.AudioContext || global.webkitAudioContext;
  var canSound = !!AC;

  var ctx = null;
  function audio() {
    if (!canSound) return null;
    try {
      if (!ctx) ctx = new AC();
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
      return ctx;
    } catch (e) { canSound = false; return null; }
  }

  // Browser hanya mengizinkan suara setelah interaksi pengguna: buka kuncinya pada sentuhan pertama.
  function unlock() {
    audio();
    ['pointerdown', 'keydown', 'touchstart'].forEach(function (t) { document.removeEventListener(t, unlock, true); });
  }
  if (typeof document !== 'undefined') {
    ['pointerdown', 'keydown', 'touchstart'].forEach(function (t) { document.addEventListener(t, unlock, true); });
  }

  /* notes: [{ f: Hz, t: mulai(detik), d: durasi(detik), v: volume 0..1, type }] */
  function play(notes) {
    if (!prefs.sound) return;
    var c = audio();
    if (!c) return;
    try {
      var now = c.currentTime;
      notes.forEach(function (n) {
        var o = c.createOscillator();
        var g = c.createGain();
        var t0 = now + (n.t || 0);
        o.type = n.type || 'sine';
        o.frequency.setValueAtTime(n.f, t0);
        if (n.f2) o.frequency.exponentialRampToValueAtTime(n.f2, t0 + n.d);
        var v = Math.max(0.0001, (n.v == null ? 0.12 : n.v) * 0.6);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(v, t0 + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.d);
        o.connect(g); g.connect(c.destination);
        o.start(t0);
        o.stop(t0 + n.d + 0.03);
      });
    } catch (e) { /* abaikan */ }
  }

  function buzz(pattern) {
    if (!prefs.vibrate || !canVibrate) return;
    try { navigator.vibrate(pattern); } catch (e) { /* abaikan */ }
  }

  var lastTap = 0;
  var FX = {
    get prefs() { return { vibrate: prefs.vibrate, sound: prefs.sound }; },
    supports: { vibrate: canVibrate, sound: canSound },
    set: function (name, on) {
      if (name !== 'vibrate' && name !== 'sound') return;
      prefs[name] = !!on;
      save();
    },
    /* Tombol ditekan: sangat singkat. Dibatasi agar tidak berulang cepat. */
    tap: function () {
      var t = Date.now();
      if (t - lastTap < 60) return;
      lastTap = t;
      buzz(8);
      play([{ f: 620, t: 0, d: 0.035, v: 0.07, type: 'triangle' }]);
    },
    success: function () {
      buzz([14, 40, 22]);
      play([{ f: 659, t: 0, d: 0.11, v: 0.12 }, { f: 988, t: 0.09, d: 0.17, v: 0.12 }]);
    },
    error: function () {
      buzz([70, 45, 70]);
      play([{ f: 220, f2: 150, t: 0, d: 0.2, v: 0.13, type: 'square' }, { f: 165, f2: 110, t: 0.16, d: 0.22, v: 0.13, type: 'square' }]);
    },
    notify: function () {
      buzz(28);
      play([{ f: 784, t: 0, d: 0.16, v: 0.1 }]);
    }
  };

  global.FX = FX;
})(window);
