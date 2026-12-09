/* Breakthrough — moments engine.
   A match is a handful of chances. Each chance is a one-button skill moment in a floodlit, behind-the-shooter view:
   aim with the mouse / finger / arrow keys, then time the strike with a click, a tap or Space.
   World units are metres: x across the goal (+right), y up, z towards the goal. The ball starts at z = 0. */
(function () {
  'use strict';
  const rnd = Math.random, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const seeded = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  let grassCache = null, grain = null;
  // The retro look: the scene is drawn small and scaled up soft, graded like an old broadcast, with weather.
  // Each mood is a palette for one kind of fixture.
  const MOODS = {
    day: { name: '3pm Saturday', sky: ['#98a2a9', '#cbd0d1'], tone: [128, 168], win: 'rgba(60,70,80,.18)', fascia: ['#b4b8ba', '#7e8386'], stand: ['#4c5155', '#7a7e80'], dim: 0,
      grass: ['#41782f', '#4a8536', '#3c722a'], tex: 0.85, wear: 1, mud: 0, frost: 0, haze: 'rgba(196,204,200,.26)', grade: 'saturate(.8) contrast(1.07) sepia(.07)', ball: 'white' },
    night: { name: 'Tuesday night, floodlights', sky: ['#05070d', '#182030'], tone: [24, 44], win: 'rgba(255,214,140,.5)', fascia: ['#2b2f34', '#16191c'], stand: ['#1e2126', '#33373c'], dim: 0.25,
      grass: ['#2e6a26', '#37772f', '#2a6223'], tex: 0.7, wear: 1, mud: 0.2, frost: 0, haze: 'rgba(150,170,205,.14)', grade: 'saturate(.86) contrast(1.13)', ball: 'white', pylons: true, rain: true },
    winter: { name: 'January cup tie, frozen', sky: ['#b5bbbf', '#e2e3df'], tone: [150, 190], win: 'rgba(70,75,80,.16)', fascia: ['#a9adae', '#73787a'], stand: ['#555a5c', '#86898a'], dim: 0.05,
      grass: ['#5a7440', '#617d47', '#536c3a'], tex: 0.9, wear: 1.5, mud: 1, frost: 0.2, haze: 'rgba(226,230,232,.34)', grade: 'saturate(.68) contrast(1.06) sepia(.12)', ball: 'orange', hats: true },
  };
  const GW = 3.66, GH = 2.44, R = 0.11;

  // ---------------- sound ----------------
  const Sound = {
    ctx: null, muted: localStorage.getItem('bt:mute') === '1', crowdG: null,
    init() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
      const n = this.ctx.sampleRate * 2, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = rnd() * 2 - 1;
      this.noise = b;
      const src = this.ctx.createBufferSource(); src.buffer = b; src.loop = true;
      const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 650; f.Q.value = 0.5;
      this.crowdG = this.ctx.createGain(); this.crowdG.gain.value = 0;
      src.connect(f).connect(this.crowdG).connect(this.ctx.destination); src.start();
    },
    crowd(v) { if (this.crowdG) this.crowdG.gain.setTargetAtTime(this.muted ? 0 : v, this.ctx.currentTime, 0.5); },
    burst(freq, dur, vol, type = 'lowpass', q = 1) {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime, s = this.ctx.createBufferSource(); s.buffer = this.noise;
      const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      s.connect(f).connect(g).connect(this.ctx.destination); s.start(t); s.stop(t + dur + 0.05);
    },
    tone(freq, dur, vol = 0.1, type = 'sine', slide = 0) {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + dur + 0.02);
    },
    kick(p = 0.6) { this.burst(380 + p * 700, 0.12, 0.5 + p * 0.4); this.tone(110, 0.09, 0.25, 'sine', 0.5); },
    whistle(n = 1) {
      if (!this.ctx || this.muted) return;
      for (let i = 0; i < n; i++) {
        const t = this.ctx.currentTime + i * 0.3, o = this.ctx.createOscillator(), l = this.ctx.createOscillator(), lg = this.ctx.createGain(), g = this.ctx.createGain();
        o.frequency.value = 2900; l.frequency.value = 36; lg.gain.value = 170; l.connect(lg).connect(o.frequency);
        const d = i === n - 1 && n > 1 ? 0.7 : 0.2;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.02); g.gain.setValueAtTime(0.08, t + d - 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g).connect(this.ctx.destination); o.start(t); l.start(t); o.stop(t + d + 0.02); l.stop(t + d + 0.02);
      }
    },
    roar() { this.burst(800, 3, 0.55, 'bandpass', 0.4); this.burst(260, 2.6, 0.4); },
    groan() { this.burst(420, 1.3, 0.3, 'bandpass', 0.6); },
    net() { this.burst(2200, 0.35, 0.18, 'highpass'); },
    post() { this.tone(1250, 0.5, 0.14, 'triangle'); this.tone(1870, 0.35, 0.06, 'sine'); },
    coin() { this.tone(988, 0.08, 0.08, 'square'); setTimeout(() => this.tone(1319, 0.2, 0.08, 'square'), 80); },
    click() { this.tone(660, 0.05, 0.05, 'triangle'); },
    toggle() { this.muted = !this.muted; localStorage.setItem('bt:mute', this.muted ? '1' : '0'); this.crowd(0); return this.muted; },
  };

  // ---------------- chance definitions ----------------
  const TYPES = {
    penalty: { name: 'Penalty', dist: 11, hint: 'Click to lock the arrow, then click again to set the power.', skill: 'comp' },
    volley: { name: 'Volley', dist: 14, hint: 'Click the ball as it drops to you. Hit its left side to send it right.', skill: 'volley' },
    snap: { name: 'Snap-shot', dist: 10.5, hint: 'Click the ball as it rolls to you, before the defender gets there.', skill: 'finish' },
    oneonone: { name: 'One-on-one', dist: 20, hint: 'You\'re through. Aim with the mouse, click to shoot before the keeper closes you down.', skill: 'finish' },
    freekick: { name: 'Free kick', dist: 23, hint: 'Click to lock the arrow, then set the power: lower dips over the wall, higher drives it.', skill: 'power' },
    header: { name: 'Header', dist: 9, hint: 'Click the ball as it reaches your head. Hit its left side to send it right.', skill: 'volley' },
  };

  // ---------------- the chance scene ----------------
  class Chance {
    constructor(host, o) {
      this.host = host; this.o = o; this.type = o.type; this.def = TYPES[o.type];
      this.canvas = document.createElement('canvas'); this.canvas.className = 'mo-canvas';
      host.appendChild(this.canvas); this.g = this.canvas.getContext('2d');
      this.retro = !!(o.retro ?? window.Moments.retro); this.mood = MOODS[o.mood] ? o.mood : 'day'; this.M = MOODS[this.mood];
      if (this.retro) {
        // the scene renders small and soft; text and markers go on a sharp layer above it
        this.canvas.style.filter = this.M.grade;
        this.uiC = document.createElement('canvas'); this.uiC.className = 'mo-canvas'; this.uiC.style.pointerEvents = 'none';
        host.appendChild(this.uiC); this.ug = this.uiC.getContext('2d'); this.acc = 0;
        if (this.M.rain) this.drops = Array.from({ length: 170 }, () => ({ x: rnd(), y: rnd(), l: 0.6 + rnd() * 0.8, s: 0.8 + rnd() * 0.5 }));
      }
      const sk = o.skills; this.sk = sk;
      this.energy = clamp(o.energy ?? 1, 0.2, 1);
      this.G = this.def.dist + (o.type === 'volley' || o.type === 'snap' ? (rnd() - 0.5) * 3 : 0);
      this.bx = o.type === 'penalty' || o.type === 'freekick' ? (o.type === 'freekick' ? (rnd() - 0.5) * 8 : 0) : (rnd() - 0.5) * 7;
      this.ball = { x: this.bx, y: R, z: 0, vis: true, spin: 0 };
      this.ret = { x: 0, y: 1.2 }; this.aimTarget = { x: 0, y: 1.2 };
      this.state = 'aim'; this.t = 0; this.phaseT = 0;
      this.power = 0; this.powerDir = 1;
      this.kq = o.keeperQ || 70;
      this.keeper = { x: clamp(this.bx * 0.35, -1.6, 1.6), y: 0, z: this.G - 0.35, pose: 0, dive: 0, diveY: 0, side: 0, rot: 0, ready: 0 };
      this.netPulse = null; this.parts = []; this.flash = 0; this.shake = 0; this.slow = 1;
      this.shooter = { x: this.bx - 1.5, z: -1.7, kick: 0, run: 0 };
      this.text = null;
      this.seed = (o.seed ?? (rnd() * 1e9)) | 0;
      { const r2 = seeded(this.seed + 7); this.patches = Array.from({ length: 7 }, () => ({ x: (r2() - 0.5) * 30, z: this.G - 2 - r2() * 22, w: 2 + r2() * 5, d: 1.5 + r2() * 3, a: 0.35 + r2() * 0.4 })); }
      this.setupType();
      this.bind(); this.resize();
      this.last = performance.now();
      this.raf = requestAnimationFrame((t) => this.frame(t));
      Sound.init(); Sound.crowd(0.06);
    }

    setupType() {
      const t = this.type, sk = this.sk;
      if (t === 'volley' || t === 'header') {
        // a cross arrives from one wing; the ring marks the moment to strike
        const side = rnd() < 0.5 ? -1 : 1, T = 1.25 + rnd() * 0.35;
        const strikeY = t === 'header' ? 1.85 : 0.45 + rnd() * 0.5;
        this.cross = { from: { x: this.bx + side * 22, y: 0.6, z: 5 + rnd() * 4 }, to: { x: this.bx, y: strikeY, z: 0 }, T, h: 5 + rnd() * 2.5, t0: 1.9 };
        this.ball.vis = false;
        this.window = 0.1 + (t === 'header' ? sk.volley : sk.volley) / 100 * 0.12;
        this.shooter.x = this.bx - (t === 'header' ? 0.05 : 0.32); this.shooter.z = t === 'header' ? 0.05 : -0.25;
      }
      if (t === 'snap') {
        // a lay-off rolls in from behind you; a defender slides across
        this.lay = { from: { x: this.bx + (rnd() < 0.5 ? -6 : 6), y: R, z: -5 }, to: { x: this.bx, y: R + 0.3, z: 0 }, T: 0.9, t0: 1.6 };
        this.ball.vis = false;
        this.defender = { x: this.bx + (rnd() < 0.5 ? -4.5 : 4.5), z: 3.2, vx: 0, slide: 0 };
        this.window = 0.08 + sk.finish / 100 * 0.09;
        this.shooter.x = this.bx - 1.4; this.shooter.z = -0.7;
      }
      if (t === 'oneonone') {
        this.run = { speed: 5.2 + sk.pace / 100 * 2.6, keeperSpeed: 3.8 + this.kq / 100 * 2.2, start: 0.6 };
        this.keeper.z = this.G - 0.6; this.keeper.x = this.bx * 0.4;
        this.defender = { x: this.bx - 3, z: -2.5, chase: true, vx: 0, slide: 0 };
      }
      if (t === 'freekick') {
        const n = 4 + (Math.abs(this.bx) < 2 ? 1 : 0);
        // the wall lines up between ball and near post
        const aimX = this.bx > 0 ? GW * 0.55 : -GW * 0.55;
        const wz = 9.15, wx = lerp(this.bx, aimX, wz / this.G);
        this.wall = { z: wz, x: wx, n, jump: 0, width: n * 0.55 };
        this.keeper.x = clamp(-Math.sign(this.bx || 1) * 0.6, -1.5, 1.5);
        this.shooter.x = this.bx - 0.55; this.shooter.z = -0.9;
      }
      if (t === 'penalty') { this.keeper.x = 0; this.shooter.x = this.bx - 1.2; this.shooter.z = -2.6; }
      // more bodies in the box: defenders between you and the goal who close the gaps and can block a shot
      this.extra = [];
      const line = (z) => lerp(this.bx, 0, clamp(z / this.G, 0, 1)), sgn = () => (rnd() < 0.5 ? -1 : 1);
      const add = (z, off, o2 = {}) => this.extra.push({ x: line(z) + off, z, home: off, lift: 0, ...o2 });
      if (t === 'volley') { add(3.2 + rnd() * 2, sgn() * (0.9 + rnd()), { rush: true }); add(this.G - 3.5, sgn() * (1.5 + rnd() * 1.2)); }
      if (t === 'snap') add(this.G - 3, sgn() * (1.2 + rnd()));
      if (t === 'header') { add(0.35, 0.6, { jump: true, noBlock: true }); const ps = Math.sign(this.bx || sgn()); this.extra.push({ x: ps * GW * 0.8, z: this.G - 0.45, home: 0, lift: 0, post: true }); }
      if (t === 'oneonone') add(-3.6, 2.4, { chase: true, noBlock: true });
      if (t === 'freekick') { add(this.G - 5, sgn() * (1 + rnd() * 1.4)); add(this.G - 3.6, sgn() * (2 + rnd())); }
    }

    // ---------- input ----------
    bind() {
      const toGoal = (cx, cy) => {
        const r = this.canvas.getBoundingClientRect();
        const sx = (cx - r.left), sy = (cy - r.top);
        // inverse projection onto the goal plane
        const cam = this.cam || this.camera(); const d = this.G - cam.z; const s = cam.f / d;
        return { x: cam.x + (sx - this.W / 2) / s, y: cam.y - (sy - this.horY) / s };
      };
      this.onMove = (e) => { const p = e.touches ? e.touches[0] : e; const r = this.canvas.getBoundingClientRect(); this.mouse = { x: p.clientX - r.left, y: p.clientY - r.top }; const g = toGoal(p.clientX, p.clientY); this.aimTarget.x = clamp(g.x, -6, 6); this.aimTarget.y = clamp(g.y, -0.2, 4.2); this.pointer = true; };
      this.onDown = (e) => { Sound.init(); this.onMove(e); if (e.touches && this.type === 'oneonone') { this.ret.x = this.aimTarget.x; this.ret.y = this.aimTarget.y; } this.act(); if (e.cancelable) e.preventDefault(); };
      this.onUp = () => {};
      this.onKey = (e) => {
        const k = e.key.toLowerCase();
        if (k === ' ' || k === 'enter' || k === 'k' || k === 'j') { if (e.type === 'keydown' && !e.repeat) this.act(true); e.preventDefault(); }
        const m = { arrowleft: 'l', a: 'l', arrowright: 'r', d: 'r', arrowup: 'u', w: 'u', arrowdown: 'd', s: 'd' }[k];
        if (m) { this.keys = this.keys || {}; this.keys[m] = e.type === 'keydown'; e.preventDefault(); }
      };
      this.canvas.addEventListener('mousemove', this.onMove);
      this.canvas.addEventListener('mousedown', this.onDown);
      this.canvas.addEventListener('touchstart', this.onDown, { passive: false });
      this.canvas.addEventListener('touchmove', (e) => { this.onMove(e); e.preventDefault(); }, { passive: false });
      this.canvas.addEventListener('touchend', this.onUp);
      window.addEventListener('keydown', this.onKey); window.addEventListener('keyup', this.onKey);
      this.onResize = () => this.resize(); window.addEventListener('resize', this.onResize);
    }

    destroy() {
      this.dead = true; cancelAnimationFrame(this.raf);
      window.removeEventListener('keydown', this.onKey); window.removeEventListener('keyup', this.onKey); window.removeEventListener('resize', this.onResize);
      this.canvas.remove(); if (this.uiC) this.uiC.remove();
    }

    resize() {
      const r = this.host.getBoundingClientRect(), sharp = Math.min(2, window.devicePixelRatio || 1);
      this.W = Math.max(320, r.width); this.H = Math.max(240, r.height);
      // retro: about 700 pixels across whatever the screen, scaled up soft like an old flash game
      const dpr = this.retro ? Math.min(1, 700 / this.W) : sharp; this.dpr = dpr;
      this.canvas.width = Math.round(this.W * dpr); this.canvas.height = Math.round(this.H * dpr);
      this.canvas.style.width = this.W + 'px'; this.canvas.style.height = this.H + 'px';
      if (this.uiC) { this.uiC.width = this.W * sharp; this.uiC.height = this.H * sharp; this.uiC.style.width = this.W + 'px'; this.uiC.style.height = this.H + 'px'; this.uiDpr = sharp; }
      this.camS = null; this.vig = null;
      this.horY = this.H * 0.34; this.bd = null;
    }

    // camera sits behind the ball and frames the goal at ~40% of the screen width
    camera() {
      const c = 12, ballZ = this.type === 'oneonone' ? this.ball.z : 0;
      const d = this.G - ballZ + c;
      const frac = this.W < 640 ? 0.72 : 0.55;
      const f = frac * this.W * d / (GW * 2);
      const y = clamp(0.5 * this.H * c / f, 1.2, 3.4);
      return { x: this.bx * 0.55 + (this.type === 'oneonone' ? (this.ball.x - this.bx) * 0.5 : 0), y, z: ballZ - c, f };
    }
    P(x, y, z) {
      const cam = this.cam; const d = Math.max(0.4, z - cam.z), s = cam.f / d;
      return [this.W / 2 + (x - cam.x) * s, this.horY - (y - cam.y) * s, s];
    }

    // ---------- actions ----------
    // where the pointer is on the incoming ball: null when it's off the ball
    ballHit() {
      const c = this.cross || this.lay; if (!c || this.t < c.t0) return null;
      if (!this.cam) this.cam = this.camera();
      const p = this.ballAt(this.t), [bx, by, bs] = this.P(p.x, p.y, p.z);
      const r = Math.max(5, R * bs), hitR = Math.max(26, r * 3.4);
      let dx = 0, dy = 0;
      if (this.mouse && !this.keyAim) { dx = this.mouse.x - bx; dy = this.mouse.y - by; }
      else if (this.keys) { dx = (this.keys.r ? 1 : this.keys.l ? -1 : 0) * hitR * 0.6; dy = (this.keys.d ? 1 : this.keys.u ? -1 : 0) * hitR * 0.6; }
      if (Math.hypot(dx, dy) > hitR) return null;
      const nx = clamp(dx / (hitR * 0.75), -1, 1), ny = clamp(dy / (hitR * 0.75), -1, 1);
      // physics: strike the left of the ball and it goes right; under it and it rises
      const tx = -nx * (GW + 0.5), ty = this.type === 'header' ? clamp(0.9 + ny * 1.5, 0.1, 3.2) : clamp(1.0 + ny * 1.9, 0.1, 3.6);
      return { bx, by, r, hitR, tx, ty };
    }

    act(fromKey) {
      if (this.state === 'aim') {
        if (this.type === 'penalty' || this.type === 'freekick') {
          this.ret.x = (this.arrow || 0) * (GW + 0.45); this.ret.y = 1.2;
          this.state = 'power'; this.phaseT = 0; Sound.click(); return;
        }
        if (this.type === 'oneonone') { this.strike(1, 0.8); return; }
        // click the ball itself
        this.keyAim = !!fromKey;
        const h = this.ballHit(); if (!h) return;
        const dt = this.t - this.arrivalT();
        const q = clamp(1 - Math.abs(dt) / (this.window * 2.6), 0, 1);
        this.ret.x = h.tx; this.ret.y = h.ty;
        this.strike(q, 0.6 + q * 0.25);
        return;
      }
      if (this.state === 'power') {
        const v = this.power;
        this.ret.y = this.type === 'penalty' ? clamp(0.2 + (v - 0.4) / 0.48 * 2.0, 0.12, 2.25) : clamp(1.25 + (v - 0.35) * 1.9, 1.15, 2.4);
        this.strike(1, v);
      }
    }

    arrivalT() { const c = this.cross || this.lay; return c ? c.t0 + c.T : 0; }

    strike(q, power) {
      const sk = this.sk, t = this.type;
      const skill = (t === 'penalty' ? sk.comp : t === 'volley' || t === 'header' ? sk.volley : t === 'freekick' ? (sk.power + sk.comp) / 2 : sk.finish) / 100;
      this.state = 'flight'; this.phaseT = 0; this.shooter.kick = 0.001;
      this.keeper.x0 = this.keeper.x;
      // where the ball actually is when struck
      if (this.cross || this.lay) { const p = this.ballAt(this.t); this.ball.x = p.x; this.ball.y = p.y; this.ball.z = p.z; this.ball.vis = true; }
      const sway = t === 'oneonone' ? this.swayVec() : { x: 0, y: 0 };
      let ax = this.ret.x, ay = this.ret.y;
      // error: skill, timing, tiredness, and over/under-hit power
      let sd = 0.16 + (1 - skill) * 0.75 + Math.pow(1 - q, 1.4) * 2.0 + (1 - this.energy) * 0.45;
      if (t === 'penalty' || t === 'freekick') sd += Math.abs(power - 0.72) * 1.1;
      const ex = gauss() * sd, ey = gauss() * sd * 0.6;
      let tx = ax + ex + sway.x * 0.2, ty = ay + ey + sway.y * 0.2;
      if (power > 0.9) ty += (power - 0.9) * 9;
      if (q < 0.25 && (t === 'volley' || t === 'snap')) ty += 0.8 + rnd() * 1.8; // skied
      ty = Math.max(0.05, ty);
      const pw = (sk.power / 100);
      let speed = 15 + power * (9 + pw * 9);
      if (t === 'header') speed = 15 + q * 5 + pw * 3;
      if (t === 'freekick') speed = 17 + power * (8 + pw * 8);
      const from = { x: this.ball.x, y: this.ball.y, z: this.ball.z };
      const dist = Math.hypot(tx - from.x, this.G - from.z);
      // chip over an onrushing keeper
      let arc = 0.25 + (ty > 1.5 ? 0.3 : 0);
      if (t === 'freekick') arc = 3.0 - power * 2.2;
      this.chip = false;
      if (t === 'oneonone' && this.G - this.ball.z - (this.G - this.keeper.z) < 5 && this.keeper.z - this.ball.z < 6) { arc = 2.2; speed *= 0.62; this.chip = true; }
      const curl = t === 'freekick' ? -Math.sign(tx - from.x || 1) * (0.6 + pw * 1.1) : (t === 'volley' ? gauss() * 0.3 : 0);
      this.flight = { from, tx, ty, T: dist / speed, arc, curl, speed, q, power };
      this.shot = { q, power, tx, ty, speed };
      Sound.kick(Math.min(1, power));
      this.decide();
      for (let i = 0; i < 14; i++) this.parts.push({ x: from.x, y: 0.05, z: from.z, vx: gauss() * 1.5, vy: 1 + rnd() * 2.5, vz: gauss() * 1.5 + 1, life: 0.6, c: '#4ade80', s: 0.05 });
    }

    flightPos(s) {
      const f = this.flight;
      return {
        x: lerp(f.from.x, f.tx, s) + f.curl * Math.sin(Math.PI * s),
        y: lerp(f.from.y, f.ty, s) + f.arc * Math.sin(Math.PI * s) * (1 - s * 0.3),
        z: lerp(f.from.z, this.G, s),
      };
    }

    // decide what happens: block, miss, post, save or goal; and plan the keeper's dive
    decide() {
      const f = this.flight, k = this.keeper, kq = this.kq;
      let out = 'goal';
      // wall / defender blocks
      if (this.wall) {
        const s = this.wall.z / (this.G - f.from.z), p = this.flightPos(s);
        if (Math.abs(p.x - this.wall.x) < this.wall.width / 2 + 0.15 && p.y < 2.15) out = 'blocked';
        this.blockAt = s;
      }
      if (this.defender && out === 'goal' && this.type === 'snap') {
        const late = clamp((this.t - this.arrivalT() + 0.3) / 0.6, 0, 1);
        const s = this.defender.z / (this.G - f.from.z), p = this.flightPos(s);
        const dx = Math.abs(p.x - this.defenderXAt(this.t + f.T * s));
        if (dx < 0.9 && p.y < 1.4 && rnd() < 0.5 + late * 0.4) { out = 'blocked'; this.blockAt = s; }
      }
      if (out === 'goal') for (const e of this.extra) {
        if (e.noBlock || e.z <= f.from.z + 0.5) continue;
        const s = (e.z - f.from.z) / (this.G - f.from.z), p = this.flightPos(s);
        if (Math.abs(p.x - e.x) < (e.post ? 0.5 : 0.42) && p.y < (e.post ? 1.9 : 1.75) && rnd() < 0.8) { out = 'blocked'; this.blockAt = s; this.blocker = e; break; }
      }
      const ax = Math.abs(f.tx);
      if (out === 'goal') {
        if (f.ty > GH + 0.12 || ax > GW + 0.12) out = 'miss';
        else if (ax > GW - 0.13 || f.ty > GH - 0.11) out = 'post';
      }
      // keeper
      const react = 0.33 - (kq - 60) / 380;
      const vd = 5.0 + (kq - 55) / 16;
      const T = f.T;
      let reach = clamp(vd * (T - react), 0, 3.0) + 0.8;
      if (f.speed < 19) reach += 0.5;
      if (this.chip) reach = f.ty > 1.6 ? 0.4 : 1.2;
      let need = Math.abs(f.tx - k.x) + Math.max(0, f.ty - 1.85) * 1.25 + (f.ty < 0.35 && Math.abs(f.tx - k.x) > 1.2 ? 0.25 : 0);
      let guess = 1;
      if (this.type === 'penalty') {
        // the keeper commits early: right side or wrong side
        const centre = Math.abs(f.tx) < 1.1;
        const right = rnd() < (centre ? 0.42 : 0.3 + (kq - 60) / 220);
        guess = right ? 1 : 0;
        this.penSide = right ? Math.sign(f.tx) || 1 : -(Math.sign(f.tx) || 1);
        if (centre && rnd() < 0.3) this.penSide = 0;
        if (this.penSide === 0) { reach = 0.9; need = Math.abs(f.tx) + Math.max(0, f.ty - 1.8); }
        else if (!right) { reach = 0.55; }
      }
      if (this.type === 'freekick') reach -= 1.05; // the wall screens the keeper's view
      let saved = false;
      if (out === 'goal' || out === 'post') {
        saved = need < reach * (0.82 + rnd() * 0.3);
        if (out === 'post' && saved) out = 'save';
        if (out === 'goal' && saved) out = 'save';
      }
      if (out === 'post' && rnd() < 0.32) out = 'postin';
      this.outcome = out;
      // keeper animation plan
      let diveX = f.tx, diveY = f.ty;
      if (this.type === 'penalty') diveX = this.penSide === 0 ? 0 : this.penSide * Math.min(3.3, Math.abs(f.tx) + (guess ? 0 : 0.4) + 0.3);
      if (out !== 'save') {
        // keeper goes but comes up short
        const dir = Math.sign(diveX - k.x) || 1, maxR = Math.min(reach - 0.15, Math.abs(diveX - k.x) - 0.35);
        if (this.type !== 'penalty') diveX = k.x + dir * Math.max(0.3, maxR);
        if (out === 'miss' || out === 'blocked') { diveX = k.x + dir * Math.min(1.6, Math.abs(f.tx - k.x)); diveY = Math.min(diveY, 1.6); }
      }
      this.diveTo = { x: clamp(diveX, -2.7, 2.7), y: clamp(diveY, 0.2, 2.5), react: this.type === 'penalty' ? 0.05 : react };
      this.catch = out === 'save' && f.speed < 21 && Math.abs(f.tx - k.x) < 0.9;
    }

    defenderXAt() { return this.defender ? this.defender.x : 99; }

    ballAt(t) {
      const c = this.cross || this.lay; if (!c) return this.ball;
      const s = clamp((t - c.t0) / c.T, 0, 1.4);
      const h = c.h || 0.6;
      return { x: lerp(c.from.x, c.to.x, s), y: lerp(c.from.y, c.to.y, s) + h * Math.sin(Math.PI * Math.min(s, 1)) * (this.cross ? 1 : 0.3), z: lerp(c.from.z, c.to.z, s) };
    }

    swayVec() {
      const amp = (0.12 + (1 - this.sk.comp / 100) * 0.5 + (1 - this.energy) * 0.35) * (this.state === 'power' ? 1.3 : 1);
      return { x: Math.sin(this.t * 1.7) * amp + Math.sin(this.t * 3.1) * amp * 0.4, y: Math.cos(this.t * 2.3) * amp * 0.6 };
    }

    // ---------- loop ----------
    frame(now) {
      if (this.dead) return;
      let dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
      if (this.retro) {
        // a steady 120 Hz game clock, however uneven the frames are
        this.realDt = dt; this.acc += dt * this.slow; const h = 1 / 120; let n = 0;
        while (this.acc >= h && n < 14) { this.update(h); this.acc -= h; n++; }
        this.render(); this.raf = requestAnimationFrame((t) => this.frame(t)); return;
      }
      dt *= this.slow;
      this.update(dt); this.render();
      this.raf = requestAnimationFrame((t) => this.frame(t));
    }

    update(dt) {
      this.t += dt; this.phaseT += dt;
      if (this.retro) {
        const tg = this.camera();
        if (this.state === 'flight' && this.flight) tg.f *= 1 + 0.07 * ease(clamp(this.phaseT / this.flight.T, 0, 1));
        else if (this.state === 'after' && this.camS) tg.f = this.camS.f;
        if (!this.camS) this.camS = { ...tg };
        const a = 1 - Math.exp(-dt * 6); for (const k of ['x', 'y', 'z', 'f']) this.camS[k] = lerp(this.camS[k], tg[k], a);
      }
      const k = this.keeper;
      // aim follows pointer / keys with a little lag, plus sway
      if (this.keys) { const sp = 4 * dt; if (this.keys.l) this.aimTarget.x -= sp; if (this.keys.r) this.aimTarget.x += sp; if (this.keys.u) this.aimTarget.y += sp; if (this.keys.d) this.aimTarget.y -= sp; this.aimTarget.x = clamp(this.aimTarget.x, -6, 6); this.aimTarget.y = clamp(this.aimTarget.y, -0.2, 4.2); }
      if (this.state === 'aim' && (this.type === 'penalty' || this.type === 'freekick')) {
        const sp = 1.5 + (1 - this.sk.comp / 100) * 1.6 + (1 - this.energy) * 0.8;
        this.arrow = Math.sin(this.t * sp);
      }
      if (this.state === 'aim' || this.state === 'power') {
        const sw = this.type === 'oneonone' ? this.swayVec() : { x: 0, y: 0 };
        if (this.type === 'oneonone') {
          this.ret.x = lerp(this.ret.x, this.aimTarget.x + sw.x, Math.min(1, dt * 10));
          this.ret.y = lerp(this.ret.y, this.aimTarget.y + sw.y, Math.min(1, dt * 10));
        }
        k.ready += dt;
        // keeper sets himself, shuffling with the ball
        k.x = lerp(k.x, clamp(this.ball.x * 0.25, -1.4, 1.4), dt * 2) + Math.sin(this.t * 3) * 0.004;
      }
      if (this.state === 'power') {
        const sp = 1.15 + (1 - this.sk.comp / 100) * 0.9 + (1 - this.energy) * 0.5;
        this.power += this.powerDir * sp * dt;
        if (this.power >= 1) { this.power = 1; this.powerDir = -1; } if (this.power <= 0) { this.power = 0; this.powerDir = 1; }
      }
      // incoming balls
      if ((this.cross || this.lay) && this.state === 'aim') {
        const p = this.ballAt(this.t);
        const c = this.cross || this.lay;
        this.ball.vis = this.t > c.t0 - 0.05;
        Object.assign(this.ball, p);
        this.ball.spin += dt * 8;
        if (this.t > this.arrivalT() + this.window * 3) { this.missedBall = true; this.state = 'done'; this.outcome = 'whiff'; this.finishSoon('MISSED IT', 'The chance has gone.'); }
      }
      if (this.extra.length && this.state !== 'done' && this.state !== 'flight') {
        const bx = this.type === 'oneonone' ? this.ball.x : this.bx, bz = this.type === 'oneonone' ? this.ball.z : 0, lineAt = (z) => lerp(bx, 0, clamp((z - bz) / Math.max(1, this.G - bz), 0, 1));
        for (const e of this.extra) {
          if (e.post) continue;
          if (e.chase && this.type === 'oneonone' && this.state === 'aim') { e.z += this.run.speed * 0.9 * dt; e.x = lerp(e.x, this.ball.x + 0.9, dt * 0.7); continue; }
          if (e.rush) e.z = Math.max(2, e.z - dt * 1.2);
          if (!e.jump) e.x = lerp(e.x, lineAt(e.z) + e.home * 0.55, dt * 0.6);
        }
      }
      if (this.state === 'flight') for (const e of this.extra) if (e.jump || e.post) e.lift = Math.sin(Math.min(1, this.phaseT / 0.5) * Math.PI) * (e.jump ? 0.35 : 0.15);
      if (this.defender && this.state !== 'done') {
        const d = this.defender;
        if (this.type === 'snap') { const tx = this.ball.x + Math.sign(d.x - this.ball.x) * 0.4; d.x = lerp(d.x, tx, dt * 1.1); d.z = lerp(d.z, 1.2, dt * 0.6); }
        if (this.type === 'oneonone' && this.state === 'aim') { d.z += (this.run.speed * 0.93) * dt; d.x = lerp(d.x, this.ball.x - 0.7, dt * 0.8); }
      }
      if (this.type === 'oneonone' && this.state === 'aim') {
        if (this.t > this.run.start) {
          this.ball.z += this.run.speed * dt; this.ball.spin += dt * 14;
          this.shooter.run += dt;
          // keeper rushes out
          k.z -= this.run.keeperSpeed * dt; k.x = lerp(k.x, this.ball.x, dt * 1.5);
          if (k.z - this.ball.z < 1.1) { this.state = 'done'; this.outcome = 'smothered'; this.keeper.dive = 0.6; this.keeper.side = 0; Sound.groan(); this.finishSoon('SMOTHERED', 'The keeper got there first.'); }
          if (this.ball.z > this.G - 4) { this.strike(0.6, 0.7); }
        }
      }
      // flight
      if (this.state === 'flight') {
        const f = this.flight;
        const s = clamp(this.phaseT / f.T, 0, 1);
        if (this.shooter.kick > 0) this.shooter.kick = Math.min(1, this.shooter.kick + dt * 5);
        if (this.wall) this.wall.jump = Math.sin(Math.min(1, this.phaseT / 0.55) * Math.PI) * 0.4;
        // keeper dive
        if (this.phaseT > this.diveTo.react) {
          const kt = clamp((this.phaseT - this.diveTo.react) / Math.max(0.18, f.T - this.diveTo.react), 0, 1);
          const e = ease(kt);
          k.dive = e; k.side = Math.sign(this.diveTo.x - k.x0) || 0;
          k.dx = lerp(k.x0, this.diveTo.x, e); k.diveY = lerp(0, this.diveTo.y, e);
        }
        if (k.x0 === undefined) k.x0 = k.x;
        // slow-mo as it nears the goal
        this.slow = s > 0.6 && (this.outcome === 'goal' || this.outcome === 'save' || this.outcome.startsWith('post')) ? 0.45 : 1;
        const stopAt = this.outcome === 'blocked' ? this.blockAt : this.outcome === 'save' ? 0.97 : 1;
        if (s < stopAt) { Object.assign(this.ball, this.flightPos(s)); this.ball.spin += dt * 30; }
        else this.resolve();
      }
      if (this.state === 'after') {
        const b = this.ball;
        b.vy -= 14 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.spin += dt * 10;
        if (b.y < R) { b.y = R; b.vy = Math.abs(b.vy) * 0.45; b.vx *= 0.75; b.vz *= 0.75; }
        if (this.inNet) { b.z = Math.min(b.z, this.G + 1.85); b.x = clamp(b.x, -GW + 0.15, GW - 0.15); if (b.z >= this.G + 1.84) { b.vz = -Math.abs(b.vz) * 0.2; } b.y = Math.min(b.y, GH - 0.15); }
        if (this.catch) { b.x = k.dx ?? k.x; b.y = Math.max(R, (k.diveY || 1) * 0.9); b.z = k.z - 0.3; b.vx = b.vy = b.vz = 0; }
      }
      if (this.netPulse) { this.netPulse.t += dt; if (this.netPulse.t > 1.6) this.netPulse = null; }
      for (const p of this.parts) { p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0) { p.y = 0; p.vy *= -0.3; p.vx *= 0.7; p.vz *= 0.7; } p.life -= dt; }
      this.parts = this.parts.filter((p) => p.life > 0);
      this.flash = Math.max(0, this.flash - dt * 2); this.shake = Math.max(0, this.shake - dt);
      if (this.text) this.text.t += dt;
      if (this.endAt && this.t > this.endAt) { const r = this.result(); this.endAt = null; this.o.onDone && this.o.onDone(r); }
    }

    resolve() {
      const out = this.outcome, b = this.ball, f = this.flight;
      this.state = 'after'; this.slow = 1;
      const p = this.flightPos(this.outcome === 'blocked' ? this.blockAt : 1);
      Object.assign(b, p);
      if (out === 'goal' || out === 'postin') {
        if (out === 'postin') Sound.post();
        b.vx = (f.tx - f.from.x) / f.T * 0.25; b.vy = 0.5; b.vz = f.speed * 0.35; this.inNet = true;
        this.netPulse = { x: f.tx, y: f.ty, t: 0 };
        Sound.net(); Sound.roar(); Sound.crowd(0.18); setTimeout(() => Sound.crowd(0.06), 2500);
        this.flash = 0.5; this.shake = 0.25;
        this.finishSoon(out === 'postin' ? 'IN OFF THE POST!' : this.goalWord(), this.goalLine(), 'goal');
      } else if (out === 'save') {
        if (this.catch) { b.vx = b.vy = b.vz = 0; this.finishSoon('SAVED', 'Held by the keeper.'); }
        else { b.vx = (rnd() < 0.5 ? -1 : 1) * (4 + rnd() * 5); b.vy = 3 + rnd() * 3; b.vz = -3 - rnd() * 3; this.finishSoon('SAVED!', this.diveTo.y > 1.7 ? 'Tipped over.' : 'Pushed wide.'); }
        Sound.kick(0.4); Sound.groan();
      } else if (out === 'post') {
        b.vx = -Math.sign(f.tx) * (3 + rnd() * 3); b.vy = 1 + rnd() * 2; b.vz = -4 - rnd() * 4; Sound.post(); Sound.groan(); this.shake = 0.3;
        this.finishSoon(f.ty > GH - 0.2 ? 'OFF THE BAR!' : 'OFF THE POST!', 'So close.');
      } else if (out === 'blocked') {
        b.vx = gauss() * 4; b.vy = 2 + rnd() * 2; b.vz = -6 - rnd() * 4; Sound.kick(0.5); Sound.groan();
        this.finishSoon('BLOCKED', this.wall && !this.blocker ? 'Into the wall.' : this.blocker && this.blocker.post ? 'Cleared off the line.' : 'The defender got a body on it.');
      } else {
        b.vx = (f.tx - f.from.x) / f.T; b.vy = (f.ty > GH ? 3 : 0.5); b.vz = f.speed * 0.8; Sound.groan();
        this.finishSoon(f.ty > GH + 0.12 ? 'OVER THE BAR' : 'WIDE', f.ty > 4 || Math.abs(f.tx) > 6 ? 'Way off target.' : 'Just off target.');
      }
    }

    goalWord() { const s = this.shot; if (!s) return 'GOAL!'; if (this.chip) return 'WHAT A CHIP!'; if (s.ty > 1.9 && Math.abs(s.tx) > 2.6) return 'TOP BINS!'; if (s.speed > 30) return 'ROCKET!'; return 'GOAL!'; }
    goalLine() { return ({ penalty: 'Sent the keeper the wrong way.', volley: 'Struck it sweetly first time.', snap: 'A sharp finish on the turn.', oneonone: 'Kept your nerve.', freekick: 'Over the wall and in.', header: 'Powered home.' })[this.type]; }

    finishSoon(title, sub, kind) { this.text = { title, sub, kind: kind || 'no', t: 0 }; this.endAt = this.t + (kind === 'goal' ? 2.8 : 1.9); this.state = this.state === 'flight' ? 'after' : this.state; }

    result() {
      const goal = this.outcome === 'goal' || this.outcome === 'postin';
      const q = this.shot ? this.shot.q : 0;
      const onTarget = goal || this.outcome === 'save';
      return { goal, outcome: this.outcome, onTarget, quality: goal ? 1 : onTarget ? 0.6 + q * 0.2 : this.outcome === 'post' ? 0.55 : q * 0.4, type: this.type };
    }

    // ---------- rendering ----------
    render() {
      const g = this.g, W = this.W, H = this.H, dpr = this.dpr;
      if (this.retro && this.camS) {
        // a cameraman's hands: the frame breathes a little
        const t = this.t; this.cam = { ...this.camS, x: this.camS.x + Math.sin(t * 0.55) * 0.05 + Math.sin(t * 1.9) * 0.012, y: this.camS.y + Math.sin(t * 0.8) * 0.035 };
      } else this.cam = this.camera();
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.save();
      if (this.shake > 0) g.translate(gauss() * this.shake * 10, gauss() * this.shake * 10);
      this.drawBackdrop(g); this.drawPitch(g); this.drawGoal(g, 'back');
      // depth-sorted actors
      const actors = [];
      actors.push({ z: this.keeper.z, f: (c) => this.drawKeeper(c) });
      if (this.wall) for (let i = 0; i < this.wall.n; i++) { const x = this.wall.x + (i - (this.wall.n - 1) / 2) * 0.55; actors.push({ z: this.wall.z, f: (c) => this.drawPerson(c, x, this.wall.jump, this.wall.z, this.o.oppKit, { arms: 'wall', seed: i }) }); }
      this.extra.forEach((e, i) => actors.push({ z: e.z, f: (c) => this.drawPerson(c, e.x, e.lift, e.z, this.o.oppKit, { arms: e.post ? 'wall' : 'run', seed: 11 + i, lean: Math.sign(this.ball.x - e.x) * 0.15, back: !!e.chase }) }));
      if (this.defender) { const d = this.defender; actors.push({ z: d.z, f: (c) => this.drawPerson(c, d.x, 0, d.z, this.o.oppKit, { arms: 'run', seed: 7, lean: Math.sign(this.ball.x - d.x) * 0.2, back: this.type === 'oneonone' }) }); }
      actors.push({ z: this.ball.z, f: (c) => this.drawBall(c) });
      actors.push({ z: this.shooterZ(), f: (c) => this.drawShooter(c) });
      for (const p of this.parts) actors.push({ z: p.z, f: (c) => this.drawPart(c, p) });
      // the frame sits on the goal line: the keeper and everyone in front of it cover it, a ball in the net doesn't
      actors.push({ z: this.G, f: (c) => { if (this.pass !== 'shadow') this.drawGoal(c, 'front'); } });
      actors.sort((a, b) => b.z - a.z);
      if (this.retro) this.inked(g, actors); else for (const a of actors) a.f(g);
      g.restore();
      // flash
      if (this.flash > 0) { g.fillStyle = `rgba(255,255,255,${this.flash * 0.35})`; g.fillRect(0, 0, W, H); }
      if (this.retro) {
        this.post(g);
        const u = this.ug; u.setTransform(this.uiDpr, 0, 0, this.uiDpr, 0, 0); u.clearRect(0, 0, W, H); this.drawUI(u);
      } else this.drawUI(g);
    }

    // Shadows go straight on the pitch; the people and the ball are drawn on their own layer,
    // which gets a dark outline before it goes down, like hand-inked flash characters.
    inked(g, actors) {
      this.pass = 'shadow'; for (const a of actors) a.f(g);
      const cw = this.canvas.width, chh = this.canvas.height;
      if (!this.layer || this.layer.width !== cw || this.layer.height !== chh) {
        this.layer = document.createElement('canvas'); this.layer.width = cw; this.layer.height = chh;
        this.tint = document.createElement('canvas'); this.tint.width = cw; this.tint.height = chh;
      }
      const L = this.layer.getContext('2d'), T = this.tint.getContext('2d');
      L.setTransform(1, 0, 0, 1, 0, 0); L.clearRect(0, 0, cw, chh); L.setTransform(g.getTransform());
      this.pass = 'body'; for (const a of actors) a.f(L); this.pass = null;
      T.globalCompositeOperation = 'source-over'; T.clearRect(0, 0, cw, chh); T.drawImage(this.layer, 0, 0);
      T.globalCompositeOperation = 'source-in'; T.fillStyle = '#120e0a'; T.fillRect(0, 0, cw, chh);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.drawImage(this.tint, dx, dy);
      g.drawImage(this.layer, 0, 0); g.restore();
    }

    // weather, grain and vignette over the finished scene
    post(g) {
      const W = this.W, H = this.H, dt = this.realDt || 1 / 60;
      if (this.mood === 'night') {
        // floodlit: the whole picture drops into the dark, then the lamps light it back up from the corners
        g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(118,126,152)'; g.fillRect(0, 0, W, H);
        g.globalCompositeOperation = 'lighter';
        for (const fx of [0.03, 0.97]) {
          const gl = g.createRadialGradient(W * fx, H * 0.02, 0, W * fx, H * 0.02, H * 1.05); gl.addColorStop(0, 'rgba(255,240,205,.42)'); gl.addColorStop(0.3, 'rgba(255,232,190,.12)'); gl.addColorStop(1, 'rgba(255,232,190,0)');
          g.fillStyle = gl; g.fillRect(0, 0, W, H);
        }
        g.globalCompositeOperation = 'source-over';
        for (const fx of [0.03, 0.97]) {
          const lw = W * 0.11, lh = H * 0.07, x0 = W * fx - lw / 2, y0 = -lh * 0.35;
          g.fillStyle = '#0c0d10'; g.fillRect(x0 - 3, y0 - 3, lw + 6, lh + 6);
          for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) { g.fillStyle = 'rgba(255,250,232,.97)'; g.fillRect(x0 + (c + 0.15) * lw / 6, y0 + (r + 0.15) * lh / 2, lw / 6 * 0.7, lh / 2 * 0.7); }
        }
        g.restore();
      }
      if (this.drops) {
        g.strokeStyle = 'rgba(205,218,236,.32)'; g.lineWidth = 1; g.beginPath();
        for (const d of this.drops) {
          d.y += dt * d.s * 1.5; d.x -= dt * d.s * 0.12; if (d.y > 1) { d.y -= 1.05; d.x = rnd() * 1.1; } if (d.x < -0.05) d.x += 1.1;
          const x = d.x * W, y = d.y * H, l = d.l * H * 0.045; g.moveTo(x, y); g.lineTo(x - l * 0.12, y + l);
        }
        g.stroke();
        g.fillStyle = 'rgba(150,165,190,.07)'; g.fillRect(0, 0, W, H);
      }
      if (!grain) { grain = document.createElement('canvas'); grain.width = grain.height = 128; const q = grain.getContext('2d'), id = q.createImageData(128, 128); for (let i = 0; i < id.data.length; i += 4) { const v = rnd() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; } q.putImageData(id, 0, 0); }
      g.save(); g.globalAlpha = 0.13; g.globalCompositeOperation = 'overlay';
      const ox = (rnd() * 128) | 0, oy = (rnd() * 128) | 0; g.translate(-ox, -oy); g.fillStyle = g.createPattern(grain, 'repeat'); g.fillRect(0, 0, W + 128, H + 128); g.restore();
      if (!this.vig) { const v = g.createRadialGradient(W / 2, H * 0.48, Math.min(W, H) * 0.35, W / 2, H * 0.5, Math.max(W, H) * 0.75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(10,8,4,${this.mood === 'night' ? 0.55 : 0.38})`); this.vig = v; }
      g.fillStyle = this.vig; g.fillRect(0, 0, W, H);
    }

    // ---------- environment: daylight ground, wooden hoarding, packed stand ----------
    backdrop() {
      // everything behind the hoarding, drawn once into an offscreen canvas
      const key = `${this.W}x${this.H}`;
      if (this.bd && this.bd.key === key) return this.bd;
      const W = this.W, dpr = this.dpr, G = this.G, rs = seeded(this.seed);
      const [, fy, fs] = this.P(0, 0, G + 3.2);
      const top = 0, Hc = Math.ceil(fy) + 2;
      const c = document.createElement('canvas'); c.width = Math.ceil(W * dpr); c.height = Math.ceil(Hc * dpr);
      const g = c.getContext('2d'); g.scale(dpr, dpr);
      // hazy sky and a city skyline peeking over the roof
      const Mo = this.retro ? this.M : { sky: ['#a9b9c6', '#d9dfe2'], tone: [150, 200], win: 'rgba(60,70,80,.18)', fascia: ['#c9ccce', '#8f9497'], stand: ['#5a5f63', '#8b8f90'], dim: 0 };
      const sky = g.createLinearGradient(0, 0, 0, Hc); sky.addColorStop(0, Mo.sky[0]); sky.addColorStop(1, Mo.sky[1]);
      g.fillStyle = sky; g.fillRect(0, top, W, Hc);
      const standTop = fy - fs * 6.2, roofY = standTop - fs * 0.8;
      for (let x = -20; x < W + 20;) {
        const w = 30 + rs() * 70, h = 20 + rs() * fs * 3.5, y = roofY - h;
        const tone = Mo.tone[0] + rs() * (Mo.tone[1] - Mo.tone[0]) | 0; g.fillStyle = `rgb(${tone - 6},${tone},${tone + 8})`; g.fillRect(x, y, w, h + 4);
        g.fillStyle = Mo.win; for (let wy = y + 5; wy < roofY - 3; wy += 7) for (let wx = x + 4; wx < x + w - 4; wx += 7) if (rs() < (this.retro && this.mood === 'night' ? 0.22 : 0.7)) g.fillRect(wx, wy, 3, 3);
        x += w + rs() * 6;
      }
      // roof fascia
      g.fillStyle = Mo.fascia[0]; g.fillRect(0, roofY, W, fs * 0.45); g.fillStyle = Mo.fascia[1]; g.fillRect(0, roofY + fs * 0.45, W, fs * 0.25);
      // the stand: concrete tiers with a packed, muted crowd
      const st = g.createLinearGradient(0, standTop - fs, 0, fy); st.addColorStop(0, Mo.stand[0]); st.addColorStop(1, Mo.stand[1]);
      g.fillStyle = st; g.fillRect(0, roofY + fs * 0.7, W, fy - roofY);
      const rows = 20, rowH = (fy - fs * 1.6 - (roofY + fs * 0.9)) / rows;
      const tops = ['#e8e6e1', '#d4d2cc', '#b9b7b1', '#8d8c88', '#5f6062', '#3f4144', '#2c2d30', '#9b2c2c', '#c7c3b8', '#6d7378'];
      const team = this.o.crowdColors || [];
      for (let r = 0; r < rows; r++) {
        const y = roofY + fs * 0.9 + r * rowH, sz = rowH * (0.62 + r / rows * 0.18);
        g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, y + rowH * 0.82, W, rowH * 0.18);
        for (let x = -4 + rs() * 4; x < W + 4; x += sz * (0.78 + rs() * 0.35)) {
          if (rs() < 0.06) continue; // empty seat
          const col = rs() < 0.18 && team.length ? team[(rs() * team.length) | 0] : tops[(rs() * tops.length) | 0];
          const bx = x + (rs() - 0.5) * 2, by = y + rowH * 0.35 + (rs() - 0.5) * 2;
          g.fillStyle = col; g.beginPath(); g.ellipse(bx, by + sz * 0.42, sz * 0.42, sz * 0.38, 0, Math.PI, 0); g.fill(); g.fillRect(bx - sz * 0.42, by + sz * 0.42, sz * 0.84, sz * 0.3);
          g.fillStyle = ['#e9c2a2', '#d7a27c', '#a8704d', '#6e4631', '#f0d0b5'][(rs() * 5) | 0]; g.beginPath(); g.arc(bx, by + sz * 0.08, sz * 0.22, 0, 7); g.fill();
          if (this.retro && this.M.hats && rs() < 0.45) { g.fillStyle = rs() < 0.5 && team.length ? team[(rs() * team.length) | 0] : ['#2a2d33', '#7a1f1f', '#1f3a5f', '#d8d4c8'][(rs() * 4) | 0]; g.beginPath(); g.arc(bx, by + sz * 0.0, sz * 0.24, Math.PI, 0); g.fill(); g.fillStyle = '#efeae0'; g.beginPath(); g.arc(bx, by - sz * 0.24, sz * 0.07, 0, 7); g.fill(); }
          else if (rs() < 0.7) { g.fillStyle = ['#2b2018', '#4a3526', '#8c6a43', '#1a1a1a', '#b9a58a'][(rs() * 5) | 0]; g.beginPath(); g.arc(bx, by + sz * 0.02, sz * 0.22, Math.PI, 0); g.fill(); }
        }
      }
      { const cc = document.createElement('canvas'); cc.width = c.width; cc.height = c.height; const q = cc.getContext('2d'); q.filter = 'blur(0.35px)'; q.drawImage(c, 0, 0); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.drawImage(cc, 0, 0); g.restore(); }
      // shade under the roof, haze over the far rows
      const sh = g.createLinearGradient(0, roofY, 0, roofY + fs * 4); sh.addColorStop(0, 'rgba(20,22,25,.55)'); sh.addColorStop(1, 'rgba(20,22,25,0)');
      g.fillStyle = sh; g.fillRect(0, roofY + fs * 0.7, W, fs * 4);
      g.fillStyle = 'rgba(200,205,208,.16)'; g.fillRect(0, roofY, W, fy - roofY);
      if (Mo.dim) { g.fillStyle = `rgba(6,9,16,${Mo.dim})`; g.fillRect(0, roofY, W, fy - roofY); }
      if (this.retro && this.M.pylons) {
        // floodlight pylons over the roof corners, lamps burning
        for (const px of [W * 0.07, W * 0.93]) {
          const top = Math.max(fs * 1.2, roofY - fs * 7.5), lw = fs * 2.2, lh = fs * 1.1;
          g.strokeStyle = '#0b0d11'; g.lineWidth = Math.max(1.5, fs * 0.09);
          g.beginPath(); g.moveTo(px - fs * 0.35, roofY + fs * 0.2); g.lineTo(px, top + lh); g.lineTo(px + fs * 0.35, roofY + fs * 0.2); g.stroke();
          for (let y = top + lh; y < roofY; y += fs * 0.6) { g.beginPath(); g.moveTo(px - fs * 0.3, y + fs * 0.3); g.lineTo(px + fs * 0.3, y); g.stroke(); }
          g.fillStyle = '#111317'; g.fillRect(px - lw / 2 - 2, top - 2, lw + 4, lh + 4);
          g.save(); g.globalCompositeOperation = 'lighter';
          const gl = g.createRadialGradient(px, top + lh / 2, 0, px, top + lh / 2, fs * 9); gl.addColorStop(0, 'rgba(255,240,205,.55)'); gl.addColorStop(0.25, 'rgba(255,230,180,.16)'); gl.addColorStop(1, 'rgba(255,230,180,0)');
          g.fillStyle = gl; g.fillRect(px - fs * 9, top + lh / 2 - fs * 9, fs * 18, fs * 18);
          g.restore();
          for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) { g.fillStyle = 'rgba(255,248,225,.95)'; g.fillRect(px - lw / 2 + (c + 0.2) * lw / 6, top + (r + 0.2) * lh / 3, lw / 6 * 0.6, lh / 3 * 0.6); }
        }
      }
      // wooden hoarding behind the goal
      const hy = fy - fs * 1.25;
      g.fillStyle = '#7d5b3d'; g.fillRect(0, hy, W, fy - hy + 2);
      for (let x = 0; x < W; x += fs * 0.32) {
        const t = rs(); g.fillStyle = `rgba(${t < 0.5 ? '40,25,12' : '210,170,120'},${0.08 + rs() * 0.14})`; g.fillRect(x, hy, fs * 0.32, fy - hy);
        g.fillStyle = 'rgba(30,18,8,.55)'; g.fillRect(x, hy, Math.max(1, fs * 0.02), fy - hy);
      }
      for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(40,24,10,${rs() * 0.25})`; g.fillRect(rs() * W, hy + rs() * (fy - hy), 1 + rs() * 6, 1); }
      g.fillStyle = '#9b7652'; g.fillRect(0, hy - fs * 0.08, W, fs * 0.1);
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, fy - fs * 0.12, W, fs * 0.12);
      this.bd = { key, c, fy, fs, W, Hc };
      return this.bd;
    }

    drawBackdrop(g) {
      const b = this.backdrop();
      const [, fy, fs] = this.P(0, 0, this.G + 3.2);
      const k = fs / b.fs, w = b.W * k, h = b.Hc * k;
      g.drawImage(b.c, this.W / 2 - w / 2, fy - b.fy * k, w, h);
      if (k > 1) { g.fillStyle = this.retro ? this.M.sky[0] : '#a9b9c6'; g.fillRect(0, 0, this.W, Math.max(0, fy - b.fy * k)); }
    }

    grassTex() {
      if (grassCache) return grassCache;
      const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d');
      for (let i = 0; i < 26000; i++) {
        const l = rnd();
        g.fillStyle = l < 0.5 ? `rgba(18,60,14,${0.1 + rnd() * 0.25})` : `rgba(150,200,90,${0.06 + rnd() * 0.16})`;
        g.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 1.6, 1 + rnd() * 3.5);
      }
      const wear = document.createElement('canvas'); wear.width = 256; wear.height = 256; const w = wear.getContext('2d');
      for (let i = 0; i < 1800; i++) {
        const a = rnd() * 7, r = Math.abs(gauss()) * 50;
        const x = 128 + Math.cos(a) * r * 1.4, y = 128 + Math.sin(a) * r;
        w.fillStyle = rnd() < 0.65 ? `rgba(58,52,28,${0.05 + rnd() * 0.12})` : `rgba(30,48,18,${0.05 + rnd() * 0.15})`;
        w.beginPath(); w.ellipse(x, y, 2 + rnd() * 7, 1 + rnd() * 4, rnd() * 3, 0, 7); w.fill();
      }
      grassCache = { c, wear };
      return grassCache;
    }

    mudTex() {
      if (this.mudC) return this.mudC;
      const c = document.createElement('canvas'); c.width = c.height = 256; const w = c.getContext('2d');
      for (let i = 0; i < 3400; i++) {
        const a = rnd() * 7, r = Math.abs(gauss()) * 46, x = 128 + Math.cos(a) * r * 1.5, y = 128 + Math.sin(a) * r;
        w.fillStyle = rnd() < 0.7 ? `rgba(${88 + rnd() * 30 | 0},${66 + rnd() * 20 | 0},${40 + rnd() * 14 | 0},${0.18 + rnd() * 0.3})` : `rgba(40,30,18,${0.14 + rnd() * 0.22})`;
        w.beginPath(); w.ellipse(x, y, 2 + rnd() * 9, 1 + rnd() * 4, rnd() * 3, 0, 7); w.fill();
      }
      for (let i = 0; i < 160; i++) { w.strokeStyle = `rgba(60,44,26,${0.15 + rnd() * 0.2})`; w.lineWidth = 1 + rnd() * 2; const x = 60 + rnd() * 136, y = 80 + rnd() * 96; w.beginPath(); w.moveTo(x, y); w.lineTo(x + (rnd() - 0.5) * 30, y + (rnd() - 0.5) * 8); w.stroke(); }
      return (this.mudC = c);
    }

    decal(g, img, x, z, w, d, a = 1) {
      const [x0, y0, s0] = this.P(x, 0, z - d / 2), [, y1, s1] = this.P(x, 0, z + d / 2);
      if (z - d / 2 < this.cam.z + 0.5) return;
      const sw = w * (s0 + s1) / 2;
      g.globalAlpha = a; g.drawImage(img, x0 - sw / 2, y1, sw, y0 - y1); g.globalAlpha = 1;
    }

    drawPitch(g) {
      const W = this.W, H = this.H, G = this.G, tex = this.grassTex();
      const [, hy] = this.P(0, 0, G + 3.2);
      const Gc = this.retro ? this.M.grass : ['#3e7d2c', '#478a33', '#3b7a2a'];
      g.fillStyle = Gc[0]; g.fillRect(0, hy, W, H - hy);
      // mown bands
      const z0 = this.cam.z + 0.8;
      for (let z = Math.floor(z0 / 4) * 4 - 4; z < G + 3.2; z += 4) {
        const [, ya] = this.P(0, 0, Math.max(z, z0)), [, yb] = this.P(0, 0, Math.min(z + 4, G + 3.2));
        if (ya <= yb) continue;
        g.fillStyle = (Math.floor(z / 4) & 1) ? Gc[1] : Gc[2];
        g.fillRect(0, yb, W, ya - yb + 1);
      }
      // grass texture, finer in the distance
      g.globalAlpha = this.retro ? this.M.tex : 0.9;
      const midY = hy + (H - hy) * 0.35;
      g.drawImage(tex.c, 0, 0, 512, 512, 0, hy, W, midY - hy);
      g.drawImage(tex.c, 0, 0, 512, 512, 0, midY, W, H - midY);
      g.drawImage(tex.c, 128, 64, 256, 256, -W * 0.1, midY, W * 1.2, H - midY);
      g.globalAlpha = 1;
      // lines
      g.strokeStyle = 'rgba(240,242,235,.78)'; g.lineCap = 'butt';
      const line = (pts, w = 0.11) => { g.beginPath(); pts.forEach(([x, z], i) => { const [sx, sy, s] = this.P(x, 0, z); g.lineWidth = Math.max(1, w * s); i ? g.lineTo(sx, sy) : g.moveTo(sx, sy); }); g.stroke(); };
      line([[-60, G], [60, G]]);
      line([[-20.16, G], [-20.16, G - 16.5], [20.16, G - 16.5], [20.16, G]]);
      line([[-9.16, G], [-9.16, G - 5.5], [9.16, G - 5.5], [9.16, G]]);
      const arc = []; for (let a = -0.93; a <= 0.93; a += 0.06) arc.push([Math.sin(a) * 9.15, G - 11 - Math.cos(a) * 9.15]);
      line(arc.filter(([, z]) => z < G - 16.5));
      const [px, py, ps] = this.P(0, 0, G - 11); g.fillStyle = 'rgba(240,242,235,.85)'; g.beginPath(); g.ellipse(px, py, 0.13 * ps, 0.045 * ps, 0, 0, 7); g.fill();
      // wear: goalmouth, the spot, and the odd patch
      this.decal(g, tex.wear, 0, G - 1.6, 8, 3.6, 0.95);
      this.decal(g, tex.wear, 0, G - 0.6, 3.5, 1.6, 0.8);
      this.decal(g, tex.wear, 0, G - 11, 2.6, 1.6, 0.85);
      for (const p of this.patches) this.decal(g, tex.wear, p.x, p.z, p.w, p.d, p.a);
      if (this.retro && this.M.mud) {
        // a churned goalmouth and a bald centre strip: winter pitches were mud by January
        const mud = this.mudTex(), a = this.M.mud;
        this.decal(g, mud, 0, G - 2.2, 11, 5, 0.85 * a); this.decal(g, mud, 0, G - 0.8, 6, 2.2, 0.9 * a);
        this.decal(g, mud, 0, G - 11, 4, 2.6, 0.6 * a); this.decal(g, mud, this.bx * 0.6, 0.2, 5, 4, 0.55 * a);
        for (let i = 0; i < 3; i++) this.decal(g, mud, 0, G - 16 - i * 7, 6, 5, 0.45 * a);
      }
      if (this.retro && this.M.frost) { const fr = g.createLinearGradient(0, hy, 0, H); fr.addColorStop(0, `rgba(232,238,242,${this.M.frost * 1.6})`); fr.addColorStop(1, `rgba(232,238,242,${this.M.frost * 0.5})`); g.fillStyle = fr; g.fillRect(0, hy, W, H - hy); }
      if (this.retro && this.mood === 'night') {
        g.save(); g.globalCompositeOperation = 'lighter';
        for (const fx of [-0.15, 1.15]) { const gl = g.createRadialGradient(W * fx, hy, 0, W * fx, hy, W * 0.9); gl.addColorStop(0, 'rgba(255,245,215,.16)'); gl.addColorStop(1, 'rgba(255,245,215,0)'); g.fillStyle = gl; g.fillRect(0, hy, W, H - hy); }
        g.restore();
      }
      // soft haze toward the far end
      const hzc = this.retro ? this.M.haze : 'rgba(200,215,205,.22)';
      const hz = g.createLinearGradient(0, hy, 0, hy + (H - hy) * 0.3); hz.addColorStop(0, hzc); hz.addColorStop(1, hzc.replace(/[\d.]+\)$/, '0)'));
      g.fillStyle = hz; g.fillRect(0, hy, W, (H - hy) * 0.3);
      if (this.type === 'freekick') { g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 1.5; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(...this.P(this.wall.x - 2, 0, this.wall.z).slice(0, 2)); g.lineTo(...this.P(this.wall.x + 2, 0, this.wall.z).slice(0, 2)); g.stroke(); g.setLineDash([]); }
    }

    netPoint(x, y, z) {
      const n = this.netPulse;
      if (!n) return this.P(x, y, z);
      const d = Math.hypot(x - n.x, y - n.y);
      const amp = Math.exp(-d * d / 1.2) * 0.9 * Math.exp(-n.t * 2.2) * (1 + Math.sin(n.t * 18) * 0.25);
      return this.P(x, y, z + amp);
    }

    drawGoal(g, layer) {
      const G = this.G, D = 2.0, top = GH, back = 1.75;
      if (layer === 'back') {
        // net: back plane, sides, roof
        g.strokeStyle = 'rgba(235,240,255,.38)'; g.lineWidth = 1;
        const nx = 22, ny = 8;
        for (let i = 0; i <= nx; i++) { const x = -GW + (i / nx) * GW * 2; g.beginPath(); for (let j = 0; j <= ny; j++) { const y = (j / ny) * back; const [sx, sy] = this.netPoint(x, y, G + D); j ? g.lineTo(sx, sy) : g.moveTo(sx, sy); } const [rx, ry] = this.netPoint(x, top, G); g.lineTo(rx, ry); g.stroke(); }
        for (let j = 0; j <= ny; j++) { const y = (j / ny) * back; g.beginPath(); for (let i = 0; i <= nx; i++) { const x = -GW + (i / nx) * GW * 2; const [sx, sy] = this.netPoint(x, y, G + D); i ? g.lineTo(sx, sy) : g.moveTo(sx, sy); } g.stroke(); }
        for (let k = 1; k < 4; k++) { const z = G + (k / 4) * D, y = lerp(top, back, k / 4); g.beginPath(); for (let i = 0; i <= nx; i++) { const x = -GW + (i / nx) * GW * 2; const [sx, sy] = this.netPoint(x, y, z); i ? g.lineTo(sx, sy) : g.moveTo(sx, sy); } g.stroke(); }
        for (const sx0 of [-GW, GW]) for (let j = 0; j <= 6; j++) { const y = (j / 6) * top; g.beginPath(); g.moveTo(...this.P(sx0, y, G).slice(0, 2)); g.lineTo(...this.P(sx0, Math.min(y, back), G + D).slice(0, 2)); g.stroke(); }
        // shadow of the frame on the grass
        g.fillStyle = 'rgba(0,0,0,.25)'; const [a1, a2] = this.P(-GW, 0, G), [b1] = this.P(GW, 0, G), [, c2] = this.P(0, 0, G + D);
        g.fillRect(a1, c2, b1 - a1, a2 - c2);
      } else {
        // frame
        const post = (x) => { const [x0, y0, s] = this.P(x, 0, G), [, y1] = this.P(x, top, G); const w = Math.max(3, 0.12 * s); const gr = g.createLinearGradient(x0 - w / 2, 0, x0 + w / 2, 0); gr.addColorStop(0, '#cbd5e1'); gr.addColorStop(0.45, '#ffffff'); gr.addColorStop(1, '#94a3b8'); g.fillStyle = gr; g.fillRect(x0 - w / 2, y1 - w / 2, w, y0 - y1 + w / 2); };
        post(-GW); post(GW);
        const [lx, ly, ls] = this.P(-GW, top, G), [rx] = this.P(GW, top, G); const w = Math.max(3, 0.12 * ls);
        const gr = g.createLinearGradient(0, ly - w / 2, 0, ly + w / 2); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#94a3b8'); g.fillStyle = gr; g.fillRect(lx - w / 2, ly - w / 2, rx - lx + w, w);
      }
    }

    shooterZ() { return this.shooter.z + (this.shooter.kick > 0 ? 0.8 * Math.min(1, this.shooter.kick) : 0); }

    // ---------- people: one shaded, realistically proportioned figure for everyone ----------
    limb(g, ax, ay, bx, by, wa, wb, col) {
      const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
      g.fillStyle = col; g.beginPath();
      g.moveTo(ax + nx * wa / 2, ay + ny * wa / 2); g.lineTo(bx + nx * wb / 2, by + ny * wb / 2);
      g.lineTo(bx - nx * wb / 2, by - ny * wb / 2); g.lineTo(ax - nx * wa / 2, ay - ny * wa / 2); g.closePath(); g.fill();
      g.beginPath(); g.arc(ax, ay, wa / 2, 0, 7); g.arc(bx, by, wb / 2, 0, 7); g.fill();
    }
    lit(g, col, x0, x1, amt = 1) {
      const gr = g.createLinearGradient(x0, 0, x1, 0);
      gr.addColorStop(0, this.shade(col, 0.16 * amt)); gr.addColorStop(0.45, col); gr.addColorStop(1, this.shade(col, -0.34 * amt));
      return gr;
    }

    // f: { kit, skin, hair, boots, facing, pose: { run, kick, arms, lift }, name, num, seed, mud }
    drawFigure(g, s, f) {
      const k = f.kit, skin = f.skin || '#d7a27c', facing = f.facing || 'front', P = f.pose || {};
      const m = (v) => v * s, Y = (v) => -v * s;
      const run = P.run || 0, kick = P.kick || 0;
      const skinD = this.shade(skin, -0.22), sock = k.socks || k.shorts || k.shirt;
      // legs
      const leg = (side, swing, lift) => {
        const hx = m(side * 0.095), hy = Y(0.92);
        const kx = m(side * 0.11 + swing * 0.09), ky = Y(0.5 + lift * 0.16);
        const ax = m(side * 0.105 + swing * 0.16), ay = Y(0.09 + lift * 0.3);
        this.limb(g, hx, hy, kx, ky, m(0.17), m(0.12), side < 0 ? skin : skinD);
        this.limb(g, kx, ky + m(0.03), ax, ay, m(0.115), m(0.085), side < 0 ? sock : this.shade(sock, -0.2));
        g.fillStyle = k.sockTop || this.shade(sock, -0.3); g.fillRect(kx - m(0.06), ky + m(0.02), m(0.12), m(0.035));
        g.fillStyle = f.boots || '#151515'; g.beginPath(); g.ellipse(ax + m(facing === 'front' ? 0 : 0), ay + m(0.02), m(0.07), m(0.045), 0, 0, 7); g.fill();
        if (f.mud) { g.fillStyle = 'rgba(70,52,30,.55)'; g.beginPath(); g.ellipse(ax, ay - m(0.05), m(0.05), m(0.03), 0, 0, 7); g.fill(); }
      };
      leg(-1, run * 0.7, Math.max(0, -run) * 0.6);
      leg(1, -run * 0.7 + kick * 0.6, Math.max(0, run) * 0.6 + kick * 1.1);
      // shorts
      g.fillStyle = this.lit(g, k.shorts, m(-0.2), m(0.2));
      g.beginPath(); g.moveTo(m(-0.17), Y(1.0)); g.lineTo(m(0.17), Y(1.0)); g.lineTo(m(0.215), Y(0.73)); g.lineTo(m(0.02), Y(0.75)); g.lineTo(0, Y(0.82)); g.lineTo(m(-0.02), Y(0.75)); g.lineTo(m(-0.215), Y(0.73)); g.closePath(); g.fill();
      // arms (drawn before torso when hanging behind)
      const armPose = P.arms || 'ready';
      const arm = (side) => {
        const sx = m(side * 0.215), sy = Y(1.42);
        let ex, ey, hx, hy;
        if (armPose === 'wall') { ex = side * 0.2; ey = 1.12; hx = side * 0.05; hy = 0.95; }
        else if (armPose === 'keeper') { ex = side * 0.36; ey = 1.22; hx = side * 0.42; hy = 1.06; }
        else if (armPose === 'up') { ex = side * 0.27; ey = 1.72; hx = side * 0.3; hy = 1.98; }
        else if (armPose === 'head') { ex = side * 0.3; ey = 1.66; hx = side * 0.07; hy = 1.8; }
        else if (armPose === 'run') { const sw = side * run; ex = side * 0.27; ey = 1.15 + sw * 0.05; hx = side * 0.2 + sw * 0.08; hy = 1.0 + sw * 0.12; }
        else { ex = side * 0.29; ey = 1.16; hx = side * (0.3 + kick * 0.15); hy = 0.97 + kick * 0.25; }
        const shade = side < 0 ? 0 : -0.2;
        this.limb(g, sx, sy, m(ex), Y(ey), m(0.1), m(0.075), this.shade(skin, shade));
        this.limb(g, sx, sy, lerp(sx, m(ex), 0.55), lerp(sy, Y(ey), 0.55), m(0.13), m(0.115), this.shade(k.shirt, shade - 0.04));
        this.limb(g, m(ex), Y(ey), m(hx), Y(hy), m(0.075), m(0.06), this.shade(skin, shade));
        if (f.gloves) { g.fillStyle = f.gloves; g.beginPath(); g.ellipse(m(hx), Y(hy), m(0.065), m(0.075), 0, 0, 7); g.fill(); }
        else { g.fillStyle = this.shade(skin, shade); g.beginPath(); g.arc(m(hx), Y(hy), m(0.042), 0, 7); g.fill(); }
      };
      arm(-1); arm(1);
      // torso
      g.fillStyle = this.lit(g, k.shirt, m(-0.24), m(0.24));
      g.beginPath();
      g.moveTo(m(-0.07), Y(1.5)); g.quadraticCurveTo(m(-0.2), Y(1.49), m(-0.235), Y(1.42));
      g.lineTo(m(-0.205), Y(1.3)); g.quadraticCurveTo(m(-0.175), Y(1.12), m(-0.18), Y(0.97));
      g.lineTo(m(0.18), Y(0.97)); g.quadraticCurveTo(m(0.175), Y(1.12), m(0.205), Y(1.3));
      g.lineTo(m(0.235), Y(1.42)); g.quadraticCurveTo(m(0.2), Y(1.49), m(0.07), Y(1.5)); g.closePath(); g.fill();
      // creases
      g.strokeStyle = 'rgba(0,0,0,.12)'; g.lineWidth = Math.max(1, m(0.012));
      g.beginPath(); g.moveTo(m(-0.12), Y(1.12)); g.quadraticCurveTo(m(-0.02), Y(1.08), m(0.06), Y(1.14)); g.moveTo(m(0.13), Y(1.3)); g.quadraticCurveTo(m(0.1), Y(1.2), m(0.15), Y(1.05)); g.stroke();
      if (k.trim) { g.fillStyle = k.trim; g.fillRect(m(-0.18), Y(0.995), m(0.36), m(0.025)); }
      // neck and head
      g.fillStyle = skinD; g.fillRect(m(-0.045), Y(1.56), m(0.09), m(0.08));
      if (facing === 'front') { g.fillStyle = k.trim || this.shade(k.shirt, -0.3); g.beginPath(); g.moveTo(m(-0.07), Y(1.5)); g.lineTo(0, Y(1.43)); g.lineTo(m(0.07), Y(1.5)); g.lineTo(m(0.045), Y(1.5)); g.lineTo(0, Y(1.46)); g.lineTo(m(-0.045), Y(1.5)); g.fill(); }
      else {
        g.fillStyle = k.trim || '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
        if (f.name && s > 40) { g.font = `700 ${Math.max(6, m(0.055))}px Arial, sans-serif`; g.fillText(f.name.toUpperCase(), 0, Y(1.37)); }
        if (f.num != null) { g.font = `700 ${Math.max(8, m(0.17))}px "Arial Narrow", Arial, sans-serif`; g.fillText(String(f.num), 0, Y(1.22)); }
      }
      const hx = 0, hy = Y(1.66), hw = m(0.098), hh = m(0.125);
      g.fillStyle = this.lit(g, skin, -hw, hw, 0.8); g.beginPath(); g.ellipse(hx, hy, hw, hh, 0, 0, 7); g.fill();
      g.fillStyle = skinD; g.beginPath(); g.ellipse(-hw * 0.98, hy + m(0.005), m(0.018), m(0.032), 0, 0, 7); g.ellipse(hw * 0.98, hy + m(0.005), m(0.018), m(0.032), 0, 0, 7); g.fill();
      const hair = f.hair || '#2b2018', style = (f.seed || 0) % 4;
      g.fillStyle = hair;
      if (facing === 'front') {
        g.beginPath(); g.ellipse(hx, hy - hh * 0.32, hw * 1.04, hh * (style === 2 ? 0.55 : 0.72), 0, Math.PI, 0); g.fill();
        if (style !== 3) { g.beginPath(); g.ellipse(hx - hw * 0.15, hy - hh * 0.42, hw * 0.85, hh * 0.22, -0.15, 0, 7); g.fill(); }
        if (s > 26) {
          g.fillStyle = 'rgba(30,20,15,.85)'; g.fillRect(hx - hw * 0.55, hy - hh * 0.12, hw * 0.36, hh * 0.08); g.fillRect(hx + hw * 0.19, hy - hh * 0.12, hw * 0.36, hh * 0.08);
          g.fillStyle = '#1c140f'; g.beginPath(); g.ellipse(hx - hw * 0.37, hy + hh * 0.02, hw * 0.1, hh * 0.06, 0, 0, 7); g.ellipse(hx + hw * 0.37, hy + hh * 0.02, hw * 0.1, hh * 0.06, 0, 0, 7); g.fill();
          g.fillStyle = 'rgba(80,40,25,.35)'; g.beginPath(); g.moveTo(hx, hy + hh * 0.02); g.lineTo(hx + hw * 0.12, hy + hh * 0.32); g.lineTo(hx - hw * 0.05, hy + hh * 0.34); g.fill();
          g.strokeStyle = 'rgba(90,40,30,.7)'; g.lineWidth = Math.max(1, m(0.008)); g.beginPath(); g.moveTo(hx - hw * 0.3, hy + hh * 0.55); g.lineTo(hx + hw * 0.3, hy + hh * 0.55); g.stroke();
        }
      } else {
        g.beginPath(); g.ellipse(hx, hy - hh * 0.08, hw * 1.04, hh * (style === 2 ? 0.86 : 0.95), 0, Math.PI * 0.95, Math.PI * 2.05); g.fill();
        g.beginPath(); g.ellipse(hx, hy + hh * 0.1, hw * 0.92, hh * 0.55, 0, 0, Math.PI); g.fill();
      }
    }

    // a figure placed in the world, with its ground shadow
    placeFigure(g, x, z, f, lift = 0, rot = 0) {
      const [sx, sy, s] = this.P(x, 0, z);
      if (s > this.H * 0.75 || z < this.cam.z + 0.4) return;
      if (this.pass !== 'body') this.shadowAt(g, sx, sy, s, rot);
      if (this.pass === 'shadow') return;
      g.save(); g.translate(sx, sy - lift * s);
      if (rot) { g.translate(0, -0.9 * s); g.rotate(rot); g.translate(0, 0.9 * s); }
      this.drawFigure(g, s, f); g.restore();
    }

    shadowAt(g, sx, sy, s, rot) {
      if (this.retro && this.mood === 'night') {
        // four faint shadows, one for each floodlight
        g.fillStyle = 'rgba(5,15,8,.2)';
        for (const a of [0.55, -0.55, 2.55, -2.55]) { g.beginPath(); g.ellipse(sx + Math.cos(a) * 0.45 * s, sy + Math.sin(a) * 0.05 * s, 0.55 * s, 0.06 * s, Math.sin(a) * 0.12, 0, 7); g.fill(); }
      } else { g.fillStyle = 'rgba(15,35,10,.35)'; g.beginPath(); g.ellipse(sx, sy, 0.34 * s * (1 + Math.abs(rot) * 0.7), 0.07 * s, 0, 0, 7); g.fill(); }
    }

    drawShooter(g) {
      const sh = this.shooter, o = this.o, kit = o.kit || { shirt: '#b91c1c', trim: '#ffffff', shorts: '#ffffff' };
      if (this.type === 'oneonone') { sh.x = this.ball.x - 0.45; sh.z = this.ball.z - 0.9; }
      let x = sh.x, z = sh.z;
      const kp = sh.kick > 0 ? Math.min(1, sh.kick) : 0;
      if (kp > 0 && this.flight) { x = lerp(sh.x, this.flight.from.x - 0.35, Math.min(1, kp * 1.6)); z = lerp(sh.z, this.flight.from.z - 0.45, Math.min(1, kp * 1.6)); }
      const approach = this.retro && kp > 0 && kp < 0.5 ? Math.sin(kp * 34) * (1 - kp / 0.5) : 0;
      const run = this.type === 'oneonone' && this.state === 'aim' ? Math.sin(this.t * 13) : approach;
      const kickLeg = kp > 0 ? Math.sin(Math.min(1, kp * 1.4) * Math.PI) : 0;
      const lift = (this.type === 'header' && kp > 0) ? Math.sin(Math.min(1, kp * 1.3) * Math.PI) * 0.45 : 0;
      this.placeFigure(g, x, z, { kit, skin: o.look?.skin, hair: o.look?.hair, boots: o.look?.boots, facing: 'back', name: o.surname, num: o.num ?? 9, seed: 1, mud: true,
        pose: { run, kick: this.type === 'header' ? 0 : kickLeg, arms: this.celebrate() || (run ? 'run' : lift ? 'up' : 'ready') } }, lift);
    }

    celebrate() {
      if (!this.text || this.text.t < 0.25) return null;
      return this.text.kind === 'goal' ? 'up' : 'head';
    }

    drawPerson(g, x, lift, z, kit, opt = {}) {
      kit = kit || { shirt: '#ffffff', trim: '#111', shorts: '#ffffff' };
      const seed = opt.seed || 0;
      const skin = ['#efc8a8', '#d7a27c', '#a8704d', '#6e4631', '#e3b48e'][seed % 5], hair = ['#2b2018', '#5a3d26', '#9c7448', '#141414'][seed % 4];
      const run = opt.arms === 'run' ? Math.sin(this.t * 12 + seed) : 0;
      this.placeFigure(g, x, z, { kit, skin, hair, facing: opt.back ? 'back' : 'front', seed, pose: { run, arms: opt.arms === 'wall' ? 'wall' : run ? 'run' : 'ready' } }, lift, opt.lean || 0);
    }

    drawKeeper(g) {
      const k = this.keeper, kit = this.o.keeperKit || { shirt: '#be185d', trim: '#111827', shorts: '#ffffff' };
      const x = k.dx ?? k.x, dive = k.dive || 0, side = k.side || 0;
      const lift = (k.diveY || 0) * 0.55 * dive;
      let rot = side ? side * dive * 1.3 : 0;
      const pose = { arms: dive ? 'up' : 'keeper', run: 0 };
      if (!side && dive) { this.placeFigure(g, x, k.z, { kit, skin: '#e3b48e', hair: '#5a3d26', gloves: '#f1f5f9', facing: 'front', seed: 2, pose: { arms: 'keeper' } }, -0.35 * dive); return; }
      this.placeFigure(g, x, k.z, { kit, skin: '#e3b48e', hair: '#5a3d26', gloves: '#f1f5f9', facing: 'front', seed: 2, pose }, lift, rot);
    }

    drawBall(g) {
      const b = this.ball; if (!b.vis) return;
      const [gx, gy, gs] = this.P(b.x, 0, b.z);
      if (this.pass !== 'body') { g.fillStyle = `rgba(0,0,0,${clamp(0.4 - b.y * 0.05, 0.08, 0.4)})`; g.beginPath(); g.ellipse(gx, gy, R * gs * 1.3, R * gs * 0.4, 0, 0, 7); g.fill(); }
      if (this.pass === 'shadow') return;
      const [x, y, s] = this.P(b.x, b.y, b.z), r = Math.max(2.5, R * s);
      // motion trail
      if (this.state === 'flight' && this.flight) { for (let i = 1; i <= 5; i++) { const p = this.flightPos(clamp(this.phaseT / this.flight.T - i * 0.025, 0, 1)); const [tx, ty, ts] = this.P(p.x, p.y, p.z); g.fillStyle = `rgba(255,255,255,${0.16 - i * 0.025})`; g.beginPath(); g.arc(tx, ty, Math.max(2, R * ts * (1 - i * 0.1)), 0, 7); g.fill(); } }
      g.save(); g.translate(x, y);
      const rg = g.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r); if (this.retro && this.M.ball === 'orange') { rg.addColorStop(0, '#ffd08a'); rg.addColorStop(0.7, '#f08a1c'); rg.addColorStop(1, '#a4520c'); } else { rg.addColorStop(0, '#ffffff'); rg.addColorStop(0.7, '#e2e8f0'); rg.addColorStop(1, '#94a3b8'); }
      g.fillStyle = rg; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
      g.save(); g.beginPath(); g.arc(0, 0, r, 0, 7); g.clip(); g.rotate(b.spin);
      g.fillStyle = '#1e293b'; for (let i = 0; i < 5; i++) { const a = i * 1.257; g.beginPath(); g.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.24, 0, 7); g.fill(); } g.beginPath(); g.arc(0, 0, r * 0.26, 0, 7); g.fill();
      g.restore(); g.restore();
    }

    drawPart(g, p) { if (this.pass === 'shadow') return; const [x, y, s] = this.P(p.x, p.y, p.z); g.globalAlpha = clamp(p.life, 0, 1); g.fillStyle = p.c; const r = Math.max(1.2, p.s * s); if (p.conf) { g.save(); g.translate(x, y); g.rotate(p.life * 9); g.fillRect(-r, -r * 0.5, r * 2, r); g.restore(); } else g.fillRect(x - r / 2, y - r / 2, r, r); g.globalAlpha = 1; }

    commentary() {
      if (this.comm) return this.comm;
      const n = this.o.surname || 'You', yd = Math.round(this.G * 1.094);
      const pick = (a) => a[(this.seed >>> 3) % a.length];
      this.comm = ({
        penalty: pick([`${n} places the ball on the spot.......`, `Penalty! ${n} steps up.......`]),
        volley: pick([`${n} lurks on the edge of the box.......ball floated in`, `It's cleared, but only as far as ${n}.......`]),
        snap: pick([`${n} picks up the loose ball.......defender closing`, `It breaks to ${n} in the box.......`]),
        oneonone: pick([`${n} is clean through.......only the keeper to beat`, `${n} races onto the through ball.......`]),
        freekick: `Free kick, ${yd} yards out.......${n} stands over it`,
        header: pick([`${n} is free in the box.......ball drilled`, `${n} attacks the near post.......cross whipped in`]),
      })[this.type];
      return this.comm;
    }

    textS(g, txt, x, y, font, col = '#ffffff', sh = 2) {
      g.font = font; g.fillStyle = 'rgba(0,0,0,.65)'; g.fillText(txt, x + sh, y + sh); g.fillStyle = col; g.fillText(txt, x, y);
    }

    drawUI(g) {
      const W = this.W, H = this.H, small = W < 640;
      g.textBaseline = 'middle';
      // aim marker (one-on-ones): a plain white sight
      if (this.type === 'oneonone' && this.state === 'aim') {
        const [rx, ry, rs] = this.P(this.ret.x, this.ret.y, this.G);
        const rr = Math.max(9, 0.26 * rs);
        for (const [col, lw] of [['rgba(0,0,0,.45)', 4], ['rgba(255,255,255,.95)', 2]]) {
          g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.arc(rx, ry, rr, 0, 7); g.stroke();
          g.beginPath(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(rx + dx * rr * 0.4, ry + dy * rr * 0.4); g.lineTo(rx + dx * rr * 1.35, ry + dy * rr * 1.35); } g.stroke();
        }
      }
      // ground arrow: sweeps for set pieces, shows where the pass comes from on a snap-shot
      const groundArrow = (x0, z0, x1, z1, col) => {
        const a = this.P(x0, 0.02, z0), b = this.P(x1, 0.02, z1);
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), L = Math.hypot(b[0] - a[0], b[1] - a[1]), w = Math.max(6, 0.32 * (a[2] + b[2]) / 2);
        g.save(); g.translate(a[0], a[1]); g.rotate(ang);
        g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.moveTo(2, -w / 2 + 2); g.lineTo(L - w * 1.4 + 2, -w / 2 + 2); g.lineTo(L - w * 1.4 + 2, -w + 2); g.lineTo(L + 2, 2); g.lineTo(L - w * 1.4 + 2, w + 2); g.lineTo(L - w * 1.4 + 2, w / 2 + 2); g.lineTo(2, w / 2 + 2); g.fill();
        g.fillStyle = col; g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(0, -w / 2); g.lineTo(L - w * 1.4, -w / 2); g.lineTo(L - w * 1.4, -w); g.lineTo(L, 0); g.lineTo(L - w * 1.4, w); g.lineTo(L - w * 1.4, w / 2); g.lineTo(0, w / 2); g.closePath(); g.fill(); g.stroke();
        g.restore();
      };
      if (this.state === 'aim' && (this.type === 'penalty' || this.type === 'freekick')) {
        const ax = this.bx + (this.arrow || 0) * 2.2, len = this.type === 'penalty' ? 3.2 : 3.6;
        const dx = (this.arrow || 0) * (GW + 0.45) - this.bx, L = Math.hypot(dx, this.G);
        groundArrow(this.bx + dx / L * 0.5, 0.5 * this.G / L, this.bx + dx / L * len, len * this.G / L, 'rgba(255,255,255,.92)'); void ax;
      }
      if (this.state === 'aim' && this.lay && this.t < this.lay.t0 + 0.3) {
        const f = this.lay.from, t2 = this.lay.to, k = 0.55;
        groundArrow(lerp(f.x, t2.x, 0.15), Math.max(lerp(f.z, t2.z, 0.15), this.cam.z + 2.5), lerp(f.x, t2.x, k), Math.max(lerp(f.z, t2.z, k), this.cam.z + 3.5), 'rgba(253,224,71,.9)');
      }
      // incoming ball: a ring that turns gold in the sweet spot, and where your touch will send it
      if (this.state === 'aim' && (this.cross || this.lay) && this.t >= (this.cross || this.lay).t0) {
        const p = this.ballAt(this.t), [bx, by, bs] = this.P(p.x, p.y, p.z), r = Math.max(5, R * bs);
        const tt = Math.abs(this.arrivalT() - this.t), hot = tt < this.window, warm = tt < this.window * 2.6;
        for (const [col, lw] of [['rgba(0,0,0,.4)', 4], [hot ? '#fde047' : warm ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.5)', 2]]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.arc(bx, by, r * 2.2, 0, 7); g.stroke(); }
        const h = this.ballHit();
        if (h) {
          const [gx, gy] = this.P(h.tx, h.ty, this.G);
          g.setLineDash([5, 6]); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(bx, by); g.lineTo(gx, gy); g.stroke(); g.setLineDash([]);
          g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(gx, gy, 4, 0, 7); g.fill();
        }
      }
      // power bar: plain and old-school
      if (this.type === 'penalty' || this.type === 'freekick') {
        const bw = 16, bh = Math.min(200, H * 0.38), bx = W - 38, by = H * 0.5 - bh / 2;
        g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(bx - 3, by - 3, bw + 6, bh + 6);
        const zLo = this.type === 'freekick' ? 0.35 : 0.55, zHi = this.type === 'freekick' ? 0.82 : 0.86;
        g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(bx, by, bw, bh);
        g.fillStyle = 'rgba(120,220,90,.35)'; g.fillRect(bx, by + bh * (1 - zHi), bw, bh * (zHi - zLo));
        const v = this.state === 'power' ? this.power : this.shot ? this.shot.power : 0;
        g.fillStyle = v > 0.9 ? '#ef4444' : v > zLo && v < zHi ? '#86efac' : '#fde047'; g.fillRect(bx + 2, by + bh * (1 - v), bw - 4, bh * v);
        g.strokeStyle = '#ffffff'; g.lineWidth = 1.5; g.strokeRect(bx, by, bw, bh);
        g.textAlign = 'center'; this.textS(g, 'Power', bx + bw / 2, by - 14, '700 12px Arial, sans-serif', '#ffffff', 1);
      }
      // commentary line along the bottom, like an old flash game
      g.textAlign = 'left';
      const line = this.text ? this.text.sub : this.commentary();
      if (line) this.textS(g, line, small ? 12 : 22, H - (small ? 70 : 88), `700 ${small ? 16 : 26}px Arial, Helvetica, sans-serif`);
      // instruction
      if (this.state === 'aim' || this.state === 'power') {
        const c = this.cross || this.lay;
        const msg = this.state === 'power' ? 'Click again to strike' : c && this.t < c.t0 ? 'Get ready…' : (c || this.type !== 'oneonone' || this.pointer || this.keys ? this.def.hint : (('ontouchstart' in window) ? 'Drag to aim, release to strike' : 'Move the mouse to aim'));
        g.textAlign = 'center'; this.textS(g, msg, W / 2, H - (small ? 34 : 44), `700 ${small ? 12 : 14}px Arial, Helvetica, sans-serif`, '#f1f5f9', 1.5);
      }
      // big result word
      if (this.text) {
        const t = this.text, k = Math.min(1, t.t * 5), goal = t.kind === 'goal';
        g.save(); g.translate(W / 2, H * 0.3); g.scale(0.7 + ease(k) * 0.3, 0.7 + ease(k) * 0.3); g.globalAlpha = Math.min(1, t.t * 4);
        g.textAlign = 'center';
        const fs = (goal ? 96 : 64) * (small ? 0.65 : 1);
        g.font = `900 ${fs}px "Arial Black", Arial, sans-serif`;
        g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.75)'; g.lineWidth = fs * 0.12; g.strokeText(t.title, 0, 0);
        g.fillStyle = goal ? '#fde047' : '#ffffff'; g.fillText(t.title, 0, 0);
        g.restore();
      }
    }

    rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
    shade(hex, amt) { const n = parseInt(hex.slice(1), 16); let r = n >> 16, gg = (n >> 8) & 255, b = n & 255; const f = (c) => clamp(Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt), 0, 255); return `rgb(${f(r)},${f(gg)},${f(b)})`; }
  }

  // ---------------- matchday: a timeline of simulated events and your chances ----------------
  class Matchday {
    constructor(host, o) {
      this.host = host; this.o = o; this.i = 0; this.minute = 0; this.score = [0, 0]; this.mine = [];
      host.innerHTML = `<div class="md"><div class="md-bug"><span class="md-team" style="--c:${o.home.kit.shirt}">${o.home.short}</span><b class="md-score">0 – 0</b><span class="md-team" style="--c:${o.away.kit.shirt}">${o.away.short}</span><em class="md-min">0'</em></div><div class="md-stage"></div><div class="md-ticker"></div></div>`;
      this.stage = host.querySelector('.md-stage'); this.ticker = host.querySelector('.md-ticker');
      this.timeline = [...o.events.map((e) => ({ ...e, kind: 'event' })), ...o.chances.map((c, i) => ({ ...c, kind: 'chance', idx: i }))].sort((a, b) => a.min - b.min);
      Sound.init(); Sound.crowd(0.05);
      this.intro();
    }
    us() { return this.o.us === 'home' ? 0 : 1; }
    setBug() { this.host.querySelector('.md-score').textContent = `${this.score[0]} – ${this.score[1]}`; this.host.querySelector('.md-min').textContent = `${Math.min(90, Math.round(this.minute))}'`; }
    log(html, cls = '') { const d = document.createElement('div'); d.className = 'md-line ' + cls; d.innerHTML = html; this.ticker.prepend(d); }
    intro() {
      const o = this.o;
      this.stage.innerHTML = `<div class="md-card md-intro"><small>${o.comp}</small><div class="md-vs"><div>${o.home.badge}<b>${o.home.name}</b></div><span>VS</span><div>${o.away.badge}<b>${o.away.name}</b></div></div><p>${o.role === 'bench' ? 'You start on the bench. Be ready.' : 'You\'re in the starting XI.'}</p><button class="btn-neon" data-go>Kick off</button></div>`;
      this.stage.querySelector('[data-go]').onclick = () => { Sound.init(); Sound.whistle(1); this.next(); };
    }
    next() {
      if (this.i >= this.timeline.length) return this.tick(90, () => this.fullTime());
      const e = this.timeline[this.i++];
      this.tick(e.min, () => (e.kind === 'event' ? this.event(e) : this.chance(e)));
    }
    tick(to, then) {
      this.stage.innerHTML = `<div class="md-clock"><b>${Math.round(this.minute)}'</b><span>${this.minute < 1 ? 'Kick-off' : 'Play goes on…'}</span></div>`;
      const clock = this.stage.querySelector('b');
      const from = this.minute, dur = Math.min(1100, 120 + (to - from) * 22), t0 = performance.now();
      const step = (t) => { if (this.dead) return; const k = Math.min(1, (t - t0) / dur); this.minute = from + (to - from) * k; clock.textContent = `${Math.round(this.minute)}'`; this.setBug(); if (k < 1) requestAnimationFrame(step); else then(); };
      requestAnimationFrame(step);
    }
    event(e) {
      this.score[e.side]++; this.setBug();
      const ours = e.side === this.us();
      this.log(`<b>${e.min}'</b> ⚽ ${e.text}`, ours ? 'good' : 'bad');
      if (ours) Sound.roar(); else Sound.groan();
      this.stage.innerHTML = `<div class="md-card md-goal ${ours ? 'good' : 'bad'}"><small>${e.min}'</small><h3>${ours ? 'Goal!' : 'Goal for ' + (e.side === 0 ? this.o.home.name : this.o.away.name)}</h3><p>${e.text}</p></div>`;
      setTimeout(() => !this.dead && this.next(), 1300);
    }
    chance(c) {
      const o = this.o;
      this.stage.innerHTML = `<div class="md-card md-pre"><small>${c.min}' · ${TYPES[c.type].name}</small><h3>${c.desc}</h3><button class="btn-neon" data-go>Take it</button><button class="btn-ghost sm" data-sim>Auto</button></div>`;
      const go = () => {
        this.stage.innerHTML = '';
        this.current = new Chance(this.stage, { mood: o.mood, retro: o.retro, type: c.type, skills: o.skills, energy: o.energy, keeperQ: o.keeperQ, kit: o.kit, oppKit: o.oppKit, keeperKit: o.keeperKit, look: o.look, num: o.num, surname: o.surname, crowdColors: [o.kit.shirt, o.kit.trim, o.oppKit.shirt, '#ffffff'],
          onDone: (r) => { this.current.destroy(); this.current = null; this.after(c, r); } });
      };
      this.stage.querySelector('[data-go]').onclick = go;
      this.stage.querySelector('[data-sim]').onclick = () => this.after(c, autoChance(c.type, o.skills, o.keeperQ, o.energy));
      this.keyGo = (e) => { if ((e.key === ' ' || e.key === 'Enter') && this.stage.querySelector('[data-go]')) { e.preventDefault(); go(); } };
      window.addEventListener('keydown', this.keyGo, { once: true });
    }
    after(c, r) {
      window.removeEventListener('keydown', this.keyGo);
      this.mine.push({ ...r, min: c.min });
      const label = r.goal ? `<b>${c.min}'</b> ⚽ <strong>${this.o.surname}</strong>, ${TYPES[c.type].name.toLowerCase()}` : `<b>${c.min}'</b> ${({ save: 'Saved', post: 'Off the woodwork', miss: 'Off target', blocked: 'Blocked', whiff: 'Missed the ball', smothered: 'Keeper smothers it' })[r.outcome] || 'Chance gone'}: your ${TYPES[c.type].name.toLowerCase()}`;
      if (r.goal) { this.score[this.us()]++; this.setBug(); }
      this.log(label, r.goal ? 'mine' : '');
      this.next();
    }
    fullTime() {
      Sound.whistle(3); Sound.crowd(0.03);
      this.stage.innerHTML = '';
      this.o.onEnd && this.o.onEnd({ score: [...this.score], chances: this.mine });
    }
    destroy() { this.dead = true; if (this.current) this.current.destroy(); window.removeEventListener('keydown', this.keyGo); Sound.crowd(0); }
  }

  // statistical chance for "auto" and for simulated matches
  function autoChance(type, sk, kq, energy = 1) {
    const s = ({ penalty: sk.comp, volley: sk.volley, snap: sk.finish, oneonone: sk.finish, freekick: (sk.power + sk.comp) / 2, header: sk.volley })[type] / 100;
    const base = ({ penalty: 0.62, volley: 0.2, snap: 0.24, oneonone: 0.36, freekick: 0.1, header: 0.22 })[type];
    const p = clamp(base * (0.3 + Math.pow(s, 1.6)) * (1 - (kq - 70) / 160) * (0.85 + energy * 0.15), 0.02, 0.92);
    const goal = rnd() < p;
    const outcome = goal ? 'goal' : type !== 'penalty' && rnd() < 0.2 ? 'blocked' : rnd() < 0.45 ? 'save' : rnd() < 0.15 ? 'post' : 'miss';
    return { goal, outcome, onTarget: goal || outcome === 'save', quality: goal ? 1 : 0.4, type, auto: true };
  }

  window.Moments = { Chance, Matchday, Sound, TYPES, MOODS, autoChance, retro: false };
})();
