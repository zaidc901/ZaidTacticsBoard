/* Breakthrough — arcade match engine.
   Top-down 11-a-side football on a canvas. Two action buttons (pass, shoot) plus sprint.
   The home side always attacks to the right. Units are metres; the pitch is 105 x 68. */
(function () {
  'use strict';
  const L = 105, W = 68, CY = W / 2, GHW = 3.66, GH = 2.44;
  const G = 12, GROUND_K = 0.8, ROLL_DECEL = 1.2;
  const rnd = Math.random;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const hyp = Math.hypot;
  const lerp = (a, b, t) => a + (b - a) * t;
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const norm = (x, y) => { const d = hyp(x, y) || 1; return [x / d, y / d]; };

  // ---------- sound (tiny WebAudio synth, no files) ----------
  const Sound = {
    ctx: null, muted: localStorage.getItem('bt:mute') === '1', crowd: null, crowdGain: null,
    init() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
      const len = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = rnd() * 2 - 1;
      this.noise = buf;
      const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.6;
      this.crowdGain = this.ctx.createGain(); this.crowdGain.gain.value = 0;
      src.connect(f).connect(this.crowdGain).connect(this.ctx.destination); src.start();
      this.crowd = src;
    },
    setCrowd(level) { if (!this.ctx || !this.crowdGain) return; this.crowdGain.gain.setTargetAtTime(this.muted ? 0 : level, this.ctx.currentTime, 0.4); },
    burst(freq, dur, vol, type = 'lowpass') {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime, src = this.ctx.createBufferSource(); src.buffer = this.noise;
      const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
      const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(f).connect(g).connect(this.ctx.destination); src.start(t); src.stop(t + dur + 0.05);
    },
    kick(power = 0.5) { this.burst(500 + power * 900, 0.09 + power * 0.05, 0.35 + power * 0.4); },
    whistle(n = 1, long = false) {
      if (!this.ctx || this.muted) return;
      for (let i = 0; i < n; i++) {
        const t = this.ctx.currentTime + i * 0.32, o = this.ctx.createOscillator(), lfo = this.ctx.createOscillator(), lg = this.ctx.createGain(), g = this.ctx.createGain();
        o.frequency.value = 2900; lfo.frequency.value = 38; lg.gain.value = 160; lfo.connect(lg).connect(o.frequency);
        const d = long && i === n - 1 ? 0.75 : 0.22;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.02); g.gain.setValueAtTime(0.09, t + d - 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g).connect(this.ctx.destination); o.start(t); lfo.start(t); o.stop(t + d + 0.02); lfo.stop(t + d + 0.02);
      }
    },
    roar() { this.burst(900, 2.6, 0.5, 'bandpass'); this.burst(300, 2.2, 0.4); },
    groan() { this.burst(400, 1.1, 0.25, 'bandpass'); },
    toggle() { this.muted = !this.muted; localStorage.setItem('bt:mute', this.muted ? '1' : '0'); if (this.muted) this.setCrowd(0); return this.muted; },
  };

  // ---------- helpers ----------
  const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
  const colorDist = (a, b) => { const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16); return Math.abs((x >> 16) - (y >> 16)) + Math.abs(((x >> 8) & 255) - ((y >> 8) & 255)) + Math.abs((x & 255) - (y & 255)); };
  const SKINS = ['#f1c7a6', '#e0ac85', '#c68a62', '#9c6644', '#6f4630', '#4a2f22'];
  const HAIRS = ['#1b1410', '#3b2516', '#6b4423', '#b07a3b', '#d9b26a', '#8c2f1c', '#d7d7d7'];
  const LINES = { DF: 0.7, MF: 0.47 };

  function classify(slot) {
    if (slot.y >= 0.85) return 'GK';
    if (slot.y >= 0.66) return 'DF';
    if (slot.y >= 0.43) return 'MF';
    return 'FW';
  }

  function buildAttrs(q, role) {
    const j = () => (rnd() - 0.5) * 10;
    const a = { pace: q + j(), shoot: q + j(), pass: q + j(), tack: q + j(), drib: q + j(), keep: q + j() };
    if (role === 'DF') { a.tack += 7; a.shoot -= 12; a.drib -= 5; }
    if (role === 'MF') { a.pass += 6; a.tack -= 2; }
    if (role === 'FW') { a.shoot += 7; a.tack -= 14; a.pace += 3; a.drib += 4; }
    if (role === 'GK') { a.keep += 4; a.pace -= 8; }
    for (const k in a) a[k] = clamp(a[k], 25, 99);
    return a;
  }

  // ---------- the match ----------
  class Match {
    constructor(host, opts) {
      this.host = host; this.o = opts;
      this.canvas = document.createElement('canvas'); this.canvas.className = 'bt-canvas';
      this.ctx = this.canvas.getContext('2d');
      host.innerHTML = ''; host.appendChild(this.canvas);
      this.demo = !!opts.demo;
      this.control = opts.control || 'team';
      this.secs = opts.seconds || 300;
      this.minute = opts.startMinute || 0;
      this.startMinute = this.minute;
      this.score = [...(opts.startScore || [0, 0])];
      this.events = []; this.particles = []; this.banner = null; this.shake = 0; this.netShake = [0, 0];
      this.keys = new Set(); this.btn = { pass: false, shoot: false, sprint: false }; this.prevBtn = { pass: false, shoot: false };
      this.passHold = 0; this.shootHold = 0; this.charging = false; this.passCharging = false;
      this.switchCd = 0; this.half = this.minute >= 45 ? 2 : 1; this.paused = false; this.over = false;
      this.stats = { shots: [0, 0], onTarget: [0, 0], poss: [0, 0], passes: [0, 0], passOk: [0, 0] };
      this.star = { goals: 0, assists: 0, shots: 0, onTarget: 0, passes: 0, passOk: 0, tackles: 0, interceptions: 0, keyPasses: 0, mistakes: 0, touches: 0 };
      this.callForBall = 0;
      this.teams = [this.makeTeam(opts.home, 0), this.makeTeam(opts.away, 1)];
      this.fixKitClash();
      this.players = [...this.teams[0].players, ...this.teams[1].players];
      this.ball = { x: L / 2, y: CY, z: 0, vx: 0, vy: 0, vz: 0, owner: null, last: null, shot: null, pass: null, rot: 0, out: false };
      this.cam = { x: L / 2, y: CY };
      this.pitchCache = null;
      this.kickoff(this.minute >= 45 ? 1 : 0);
      this.bind();
      this.resize();
      this.last = performance.now(); this.acc = 0;
      this.raf = requestAnimationFrame((t) => this.frame(t));
    }

    makeTeam(t, side) {
      const formation = t.formation;
      const team = { side, dir: side === 0 ? 1 : -1, name: t.name, short: t.short, p: t.p, s: t.s, q: t.q, players: [], kit: { shirt: t.p, trim: t.s, shorts: lum(t.p) > 0.85 ? '#111827' : (lum(t.s) > 0.8 ? '#f8fafc' : t.s) } };
      formation.forEach((slot, i) => {
        const role = classify(slot);
        const isStar = !!(t.star && t.star.slot === i);
        const attrs = isStar ? { ...t.star.attrs } : buildAttrs(t.q, role);
        const p = {
          team, side, i, slot, role, wide: Math.abs(slot.x - 0.5) > 0.24, isStar,
          name: isStar ? t.star.name : (t.names ? t.names[i] : ''), num: isStar ? t.star.num : [1, 2, 5, 4, 3, 8, 6, 10, 7, 9, 11][i] || i + 1,
          x: 0, y: 0, vx: 0, vy: 0, fx: team.dir, fy: 0, tx: 0, ty: 0, urg: 0, attrs,
          speed: 5.5 + (attrs.pace - 50) / 50 * 1.5, kickCd: 0, slideT: 0, stunT: 0, diveT: 0, diveDir: 0, phase: rnd() * 6, runPhase: rnd() * 9,
          skin: isStar ? t.star.skin : SKINS[(rnd() * SKINS.length) | 0], hair: isStar ? t.star.hair : HAIRS[(rnd() * HAIRS.length) | 0], boots: isStar ? t.star.boots : '#111',
          stamina: 1, decideT: rnd() * 0.3, passer: null, passerT: 0,
        };
        team.players.push(p);
      });
      return team;
    }

    fixKitClash() {
      const [a, b] = this.teams;
      if (colorDist(a.kit.shirt, b.kit.shirt) < 150) {
        // away side switches to a change kit built from its secondary colour, or a neutral one
        const alt = colorDist(b.s, a.kit.shirt) > 200 ? b.s : (lum(a.kit.shirt) > 0.5 ? '#1e293b' : '#f1f5f9');
        b.kit = { shirt: alt, trim: b.p, shorts: lum(alt) > 0.6 ? '#1e293b' : '#e2e8f0' };
      }
      a.gk = '#a3e635'; b.gk = colorDist('#a3e635', b.kit.shirt) < 200 ? '#f472b6' : '#c084fc';
      if (colorDist(a.gk, a.kit.shirt) < 200) a.gk = '#fb923c';
    }

    // ---------- geometry ----------
    goalX(side) { return side === 0 ? L : 0; } // goal a side attacks
    ownGoalX(side) { return side === 0 ? 0 : L; }
    attackX(p) { return p.team.dir === 1 ? p.x : L - p.x; } // distance travelled towards attack

    homePos(p, inPoss) {
      const b = this.ball, dir = p.team.dir;
      const bAtt = dir === 1 ? b.x : L - b.x; // ball position in the team's attacking frame
      if (p.role === 'GK') return null;
      const depth = (0.9 - p.slot.y) / 0.68; // 0 = deep, 1 = most advanced
      let cx, span;
      if (inPoss) { cx = clamp(bAtt + 4, 34, 74); span = 52; } else { cx = clamp(bAtt - 9, 26, 62); span = 36; }
      let ax = cx + (depth - 0.55) * span;
      ax = clamp(ax, 6, inPoss ? 99 : 90);
      let y = W * (0.06 + p.slot.x * 0.88);
      y = lerp(y, b.y, inPoss ? 0.12 : 0.28);
      if (inPoss && p.role !== 'DF') { ax += Math.sin(this.clock * 0.6 + p.phase) * 3; y += Math.cos(this.clock * 0.45 + p.phase) * 3.5; }
      return { x: dir === 1 ? ax : L - ax, y: clamp(y, 2, W - 2) };
    }

    // ---------- setup & restarts ----------
    kickoff(side) {
      const b = this.ball;
      Object.assign(b, { x: L / 2, y: CY, z: 0, vx: 0, vy: 0, vz: 0, owner: null, shot: null, pass: null, last: null });
      for (const p of this.players) {
        const dir = p.team.dir;
        const depth = (0.9 - p.slot.y) / 0.68;
        let ax = p.role === 'GK' ? 2.5 : 8 + depth * 40;
        ax = Math.min(ax, 49);
        p.x = dir === 1 ? ax : L - ax; p.y = W * (0.06 + p.slot.x * 0.88);
        if (p.role !== 'GK' && hyp(p.x - L / 2, p.y - CY) < 10 && p.team.side !== side) { p.x = dir === 1 ? L / 2 - 10 : L / 2 + 10; }
        p.vx = p.vy = 0; p.fx = dir; p.fy = 0; p.slideT = p.stunT = p.diveT = 0;
      }
      const team = this.teams[side];
      const fws = team.players.filter((p) => p.role !== 'GK').sort((a, b) => this.attackX(b) - this.attackX(a));
      const taker = fws[0], mate = fws[1];
      taker.x = L / 2 - team.dir * 0.6; taker.y = CY;
      mate.x = L / 2 - team.dir * 2.5; mate.y = CY + 5;
      this.setRestart('kickoff', taker, L / 2, CY);
    }

    setRestart(type, taker, x, y) {
      const b = this.ball;
      Object.assign(b, { x, y, z: 0, vx: 0, vy: 0, vz: 0, shot: null, pass: null });
      taker.x = x - (type === 'throw' ? 0 : taker.team.dir * 0.6); taker.y = y + (type === 'throw' ? (y < 1 ? -0.4 : 0.4) : 0);
      taker.vx = taker.vy = 0;
      b.owner = taker; b.last = taker;
      const userTakes = taker.team.side === 0 && !this.demo && taker.role !== 'GK' && (this.control === 'team' || taker.isStar);
      this.restart = { type, taker, t: 0, auto: userTakes ? 4.5 : (type === 'kickoff' ? 0.9 : 1.1) };
      if (taker.team.side === 0 && taker.role !== 'GK' && !this.demo && (this.control === 'team' || taker.isStar)) this.ctrl = taker;
      if (type !== 'hold') {
        // opponents give the taker room
        for (const p of this.players) if (p.team !== taker.team) {
          const d = hyp(p.x - x, p.y - y);
          if (d < 7) { const [nx, ny] = norm(p.x - x, p.y - y); p.x = x + nx * 7; p.y = clamp(y + ny * 7, 1, W - 1); }
        }
      }
    }

    // ---------- input ----------
    bind() {
      this.onKey = (e) => {
        const down = e.type === 'keydown';
        const k = e.key.toLowerCase();
        const map = { arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right' };
        if (map[k]) { down ? this.keys.add(map[k]) : this.keys.delete(map[k]); e.preventDefault(); }
        if (k === ' ' || k === 'j' || k === 'z') { this.btn.pass = down; e.preventDefault(); }
        if (k === 'k' || k === 'x') { this.btn.shoot = down; e.preventDefault(); }
        if (k === 'shift' || k === 'l') this.btn.sprint = down;
        if (down && (k === 'escape' || k === 'p') && !this.demo) { this.togglePause(); e.preventDefault(); }
        if (down) Sound.init();
      };
      if (!this.demo) { window.addEventListener('keydown', this.onKey); window.addEventListener('keyup', this.onKey); }
      this.onResize = () => this.resize();
      window.addEventListener('resize', this.onResize);
      this.onBlur = () => { this.keys.clear(); this.btn.pass = this.btn.shoot = this.btn.sprint = false; if (!this.demo && !this.over && !this.paused) this.togglePause(); };
      if (!this.demo) window.addEventListener('blur', this.onBlur);
      if (!this.demo && ('ontouchstart' in window || navigator.maxTouchPoints > 0)) this.buildTouch();
    }

    buildTouch() {
      const pad = document.createElement('div'); pad.className = 'bt-touch';
      pad.innerHTML = '<div class="bt-stick"><span></span></div><div class="bt-btns"><button data-b="sprint">SPRINT</button><button data-b="pass">PASS</button><button data-b="shoot">SHOOT</button></div>';
      this.host.appendChild(pad);
      const stick = pad.querySelector('.bt-stick'), nub = stick.querySelector('span');
      let id = null;
      const move = (t) => {
        const r = stick.getBoundingClientRect(); const dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2);
        const d = Math.min(hyp(dx, dy), r.width / 2); const a = Math.atan2(dy, dx);
        nub.style.transform = `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d}px)`;
        this.touchDir = d > 10 ? [Math.cos(a), Math.sin(a)] : null;
      };
      stick.addEventListener('touchstart', (e) => { Sound.init(); id = e.changedTouches[0].identifier; move(e.changedTouches[0]); e.preventDefault(); }, { passive: false });
      stick.addEventListener('touchmove', (e) => { for (const t of e.changedTouches) if (t.identifier === id) move(t); e.preventDefault(); }, { passive: false });
      const end = (e) => { for (const t of e.changedTouches) if (t.identifier === id) { id = null; this.touchDir = null; nub.style.transform = ''; } };
      stick.addEventListener('touchend', end); stick.addEventListener('touchcancel', end);
      pad.querySelectorAll('button').forEach((b) => {
        const k = b.dataset.b;
        b.addEventListener('touchstart', (e) => { Sound.init(); this.btn[k] = true; b.classList.add('on'); e.preventDefault(); }, { passive: false });
        b.addEventListener('touchend', (e) => { this.btn[k] = false; b.classList.remove('on'); e.preventDefault(); }, { passive: false });
      });
    }

    inputDir() {
      if (this.touchDir) return this.touchDir;
      let x = 0, y = 0;
      if (this.keys.has('left')) x -= 1; if (this.keys.has('right')) x += 1;
      if (this.keys.has('up')) y -= 1; if (this.keys.has('down')) y += 1;
      return x || y ? norm(x, y) : null;
    }

    togglePause(force) {
      this.paused = force ?? !this.paused;
      if (this.o.onPause) this.o.onPause(this.paused);
      Sound.setCrowd(this.paused ? 0 : 0.05);
    }

    destroy() {
      cancelAnimationFrame(this.raf); this.dead = true;
      window.removeEventListener('keydown', this.onKey); window.removeEventListener('keyup', this.onKey);
      window.removeEventListener('resize', this.onResize); window.removeEventListener('blur', this.onBlur);
      Sound.setCrowd(0);
    }

    resize() {
      const r = this.host.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.cw = Math.max(320, r.width); this.ch = Math.max(200, r.height);
      this.canvas.width = this.cw * dpr; this.canvas.height = this.ch * dpr;
      this.canvas.style.width = this.cw + 'px'; this.canvas.style.height = this.ch + 'px';
      this.dpr = dpr;
      const viewW = this.demo ? 46 : (this.cw < 640 ? 34 : 50);
      this.scale = this.cw / viewW;
      this.pitchCache = null;
    }

    // ---------- main loop ----------
    frame(t) {
      if (this.dead) return;
      const dt = Math.min(0.1, (t - this.last) / 1000); this.last = t;
      if (!this.paused) {
        this.acc += dt;
        const step = 1 / 60;
        while (this.acc >= step) { this.update(step); this.acc -= step; }
      }
      this.render();
      this.raf = requestAnimationFrame((tt) => this.frame(tt));
    }

    update(dt) {
      this.clock = (this.clock || 0) + dt;
      if (this.over) return;
      this.updateParticles(dt);
      if (this.banner) { this.banner.t -= dt; if (this.banner.t <= 0) { const cb = this.banner.then; this.banner = null; if (cb) cb(); } }
      if (this.freeze > 0) { this.freeze -= dt; this.moveAll(dt, true); return; }

      // clock
      const running = !this.restart || this.restart.type !== 'kickoff';
      if (running) this.minute += dt * 90 / this.secs;
      if (this.half === 1 && this.minute >= 45 && this.safeToStop()) { this.half = 2; this.minute = 45; this.whistle('HALF TIME', () => this.kickoff(1)); return; }
      if (this.minute >= 90 && this.safeToStop()) { this.minute = 90; this.finish(); return; }
      if (this.ball.owner) this.stats.poss[this.ball.owner.team.side] += dt;

      this.switchCd -= dt; this.callForBall -= dt;
      for (const p of this.players) { p.kickCd -= dt; p.stunT -= dt; p.slideT -= dt; p.diveT -= dt; p.decideT -= dt; }
      this.handleUser(dt);
      this.ai(dt);
      this.moveAll(dt);
      this.ballPhysics(dt);
      this.contests(dt);
      this.checkBounds();
      if (this.restart) { this.restart.t += dt; if (this.restart.t > this.restart.auto && this.ball.owner === this.restart.taker) this.autoRestart(); }
      this.camera(dt);
      const b = this.ball, danger = Math.min(Math.abs(b.x - 0), Math.abs(b.x - L));
      Sound.setCrowd(this.demo ? 0 : 0.03 + (danger < 20 ? (20 - danger) / 20 * 0.08 : 0));
    }

    safeToStop() { const b = this.ball; return this.restart || this.minute > (this.half === 1 ? 47 : 93) || (b.x > 30 && b.x < L - 30 && !b.shot); }

    whistle(text, then) {
      Sound.whistle(text === 'FULL TIME' ? 3 : 2, true);
      this.banner = { text, sub: `${this.teams[0].short} ${this.score[0]}–${this.score[1]} ${this.teams[1].short}`, t: 2.2, then };
      this.freeze = 2.2;
    }

    finish() {
      this.whistle('FULL TIME', () => { this.over = true; if (this.o.onEnd) this.o.onEnd(this.result()); });
    }

    result(simmed = false) {
      const s = this.star, g = this.score, starSide = 0;
      const win = g[0] > g[1], draw = g[0] === g[1];
      const starP = this.players.find((p) => p.isStar);
      let r = 6.2 + s.goals * 1.05 + s.assists * 0.7 + s.keyPasses * 0.12 + s.onTarget * 0.12 + s.tackles * 0.14 + s.interceptions * 0.1 + Math.min(s.touches, 40) * 0.01 - s.mistakes * 0.25;
      if (s.passes >= 4) r += (s.passOk / s.passes - 0.72) * 1.5;
      r += win ? 0.35 : draw ? 0 : -0.3;
      if (starP && (starP.role === 'DF')) r += g[1] === 0 ? 0.5 : -0.15 * g[1];
      const mins = 90 - this.startMinute;
      if (mins < 45) r = 6 + (r - 6) * 0.85;
      return { score: [...g], star: { ...s, rating: Math.round(clamp(r, 3.5, 10) * 10) / 10, minutes: mins }, simmed, stats: this.stats };
    }

    // Statistical finish for "sim the rest". Uses team strengths and the star's attributes.
    simRest() {
      const [h, a] = this.teams, left = Math.max(0, 90 - this.minute) / 90;
      const lam = (q1, q2) => 1.35 * Math.exp((q1 - q2) / 16) * left;
      const pois = (l) => { let k = 0, p = Math.exp(-l), s = p, u = rnd(); while (u > s && k < 9) { k++; p *= l / k; s += p; } return k; };
      const gh = pois(lam(h.q + 3, a.q)), ga = pois(lam(a.q, h.q + 3));
      const star = this.players.find((p) => p.isStar);
      const share = star ? ({ FW: 0.32, MF: 0.14, DF: 0.05 }[star.role] || 0.05) * (star.attrs.shoot / 75) : 0;
      for (let i = 0; i < gh; i++) { if (rnd() < share) this.star.goals++; else if (rnd() < share * 0.8) this.star.assists++; }
      this.star.touches += Math.round(20 * left); this.star.passes += Math.round(12 * left); this.star.passOk += Math.round(10 * left);
      this.score[0] += gh; this.score[1] += ga; this.minute = 90; this.over = true;
      return this.result(true);
    }

    // ---------- user control ----------
    pickControl() {
      if (this.demo) return;
      const b = this.ball;
      if (this.control === 'pro') { this.ctrl = this.teams[0].players.find((p) => p.isStar); return; }
      if (b.owner && b.owner.team.side === 0 && b.owner.role !== 'GK') { this.ctrl = b.owner; return; }
      if (this.switchCd > 0 && this.ctrl) return;
      // pass in flight to a teammate: take the receiver
      if (!b.owner && b.pass && b.pass.to.team.side === 0 && b.pass.to.role !== 'GK') { if (this.ctrl !== b.pass.to) { this.ctrl = b.pass.to; } return; }
      const target = b.owner ? b.owner : b;
      let best = null, bd = 1e9;
      for (const p of this.teams[0].players) { if (p.role === 'GK') continue; const d = hyp(p.x - target.x, p.y - target.y); if (d < bd) { bd = d; best = p; } }
      if (!this.ctrl || this.ctrl.role === 'GK') { this.ctrl = best; return; }
      const cd = hyp(this.ctrl.x - target.x, this.ctrl.y - target.y);
      if (best !== this.ctrl && cd - bd > 5) { this.ctrl = best; this.switchCd = 0.5; }
    }

    handleUser(dt) {
      if (this.demo) return;
      this.pickControl();
      const p = this.ctrl, b = this.ball;
      if (!p) return;
      const dir = this.inputDir();
      const hasBall = b.owner === p;
      const inRestart = this.restart && this.restart.taker === p;
      // movement
      if (inRestart) { p.tx = p.x; p.ty = p.y; p.urg = 0; if (dir) { p.fx = dir[0]; p.fy = dir[1]; } }
      else if (p.slideT > 0 || p.stunT > 0) { /* committed */ }
      else if (dir) { p.tx = p.x + dir[0] * 5; p.ty = p.y + dir[1] * 5; p.urg = this.btn.sprint && p.stamina > 0.05 ? 1.22 : 1; p.user = true; }
      else { p.tx = p.x; p.ty = p.y; p.urg = 0; p.user = true; }
      if (this.btn.sprint && dir && !inRestart) p.stamina = Math.max(0, p.stamina - dt * 0.18); else p.stamina = Math.min(1, p.stamina + dt * 0.1);

      const passDown = this.btn.pass && !this.prevBtn.pass, passUp = !this.btn.pass && this.prevBtn.pass;
      const shootDown = this.btn.shoot && !this.prevBtn.shoot, shootUp = !this.btn.shoot && this.prevBtn.shoot;
      this.prevBtn.pass = this.btn.pass; this.prevBtn.shoot = this.btn.shoot;

      if (hasBall) {
        if (passDown) { this.passCharging = true; this.passHold = 0; }
        if (this.passCharging) this.passHold += dt;
        if (passUp && this.passCharging) { this.passCharging = false; this.userPass(p, dir, this.passHold > 0.24); }
        if (shootDown) { this.charging = true; this.shootHold = 0; }
        if (this.charging) { this.shootHold += dt; if (this.shootHold > 1.15) shootUpForce.call(this); }
        if (shootUp && this.charging) shootUpForce.call(this);
        function shootUpForce() {
          this.charging = false;
          const pow = clamp(this.shootHold / 0.95, 0.15, 1.2);
          if (inRestart && this.restart.type !== 'free') { this.userPass(p, dir, true); return; }
          this.shoot(p, pow, dir);
        }
      } else {
        this.charging = false; this.passCharging = false;
        if (passDown) {
          if (this.control === 'pro') { this.callForBall = 1.2; p.shout = 0.8; }
          else { this.switchToBest(); }
        }
        if (shootDown && p.slideT <= -0.6 && p.stunT <= 0 && !this.restart) this.slide(p, dir);
      }
    }

    switchToBest() {
      const b = this.ball, target = b.owner || b;
      let best = null, bd = 1e9;
      for (const p of this.teams[0].players) { if (p.role === 'GK' || p === this.ctrl) continue; const d = hyp(p.x - target.x, p.y - target.y); if (d < bd) { bd = d; best = p; } }
      if (best) { this.ctrl = best; this.switchCd = 0.8; }
    }

    userPass(p, dir, lofted) {
      const d = dir || [p.fx, p.fy];
      let best = null, bs = -1e9;
      for (const m of p.team.players) {
        if (m === p) continue;
        const vx = m.x - p.x, vy = m.y - p.y, dist = hyp(vx, vy);
        if (dist < 3 || dist > (lofted ? 60 : 42)) continue;
        const cos = (vx * d[0] + vy * d[1]) / dist;
        let s = cos * 2.4 - dist / (lofted ? 70 : 38) + this.openness(m) * 0.25;
        if (m.role === 'GK') s -= 1.5;
        if (s > bs) { bs = s; best = m; }
      }
      if (!best || bs < 0.4) {
        // no one there: play it into space along the direction
        const dist = lofted ? 26 : 14;
        this.passToPoint(p, p.x + d[0] * dist, p.y + d[1] * dist, lofted, null);
        return;
      }
      this.passTo(p, best, lofted);
    }

    openness(m) {
      let md = 12;
      for (const o of this.players) if (o.team !== m.team) { const dd = hyp(o.x - m.x, o.y - m.y); if (dd < md) md = dd; }
      return md / 12;
    }

    passTo(p, m, lofted) {
      const dist = hyp(m.x - p.x, m.y - p.y);
      const T = lofted ? 0.7 + dist / 32 : dist / 17;
      const fwd = m.team.dir;
      // lead the runner, and nudge passes to forwards into space ahead of them
      let tx = m.x + m.vx * T * 0.9, ty = m.y + m.vy * T * 0.9;
      if (m.role !== 'DF' && this.attackX(m) > this.attackX(p) + 4) tx += fwd * 2.5;
      tx = clamp(tx, 1, L - 1); ty = clamp(ty, 1, W - 1);
      this.passToPoint(p, tx, ty, lofted, m);
    }

    passToPoint(p, tx, ty, lofted, m) {
      const b = this.ball;
      const err = (1 - p.attrs.pass / 100) * (lofted ? 0.13 : 0.08) + (p.slideT > 0 ? 0.1 : 0);
      let dx = tx - b.x, dy = ty - b.y; const dist = hyp(dx, dy);
      const a = Math.atan2(dy, dx) + gauss() * err;
      const distErr = dist * (1 + gauss() * err * 0.8);
      let vx, vy, vz;
      if (lofted) {
        const T = 0.55 + distErr / 30;
        const h = distErr / T; vx = Math.cos(a) * h; vy = Math.sin(a) * h; vz = G * T / 2;
      } else {
        const v0 = Math.min(30, GROUND_K * distErr + 7 + ROLL_DECEL * 1.2);
        vx = Math.cos(a) * v0; vy = Math.sin(a) * v0; vz = 0;
      }
      this.kick(p, vx, vy, vz, lofted ? 0.6 : 0.35);
      b.pass = m ? { from: p, to: m, t: 0 } : null;
      this.stats.passes[p.team.side]++;
      if (p.isStar && p.team.side === 0) this.star.passes++;
      if (m && m.team.side === 0 && this.control === 'team' && !this.demo && m.role !== 'GK') { this.ctrl = m; this.switchCd = 0.3; }
    }

    shoot(p, pow, dir) {
      const gx = this.goalX(p.team.side), b = this.ball;
      // aim: vertical input picks a corner, otherwise far post-ish
      let aimY;
      const side = dir ? dir[1] : 0;
      if (Math.abs(side) > 0.3) aimY = CY + Math.sign(side) * (GHW - 0.7);
      else aimY = CY + (p.y < CY ? 1 : -1) * (GHW - 1.2) * 0.8;
      const dist = hyp(gx - b.x, aimY - b.y);
      const err = (1 - p.attrs.shoot / 100) * 0.09 + Math.max(0, pow - 0.95) * 0.12 + (dist > 25 ? 0.03 : 0) + (p.slideT > 0 ? 0.05 : 0);
      const a = Math.atan2(aimY - b.y, gx - b.x) + gauss() * err;
      const sp = 15 + Math.min(pow, 1.1) * 15 + (p.attrs.shoot - 70) * 0.06;
      const T = dist / sp;
      let vz = Math.max(0.8, G * T / 2 * 0.45 + pow * 2.2 + gauss() * 0.7 + (pow > 1 ? (pow - 1) * 18 : 0));
      if (pow < 0.35) vz = 0.5;
      this.kick(p, Math.cos(a) * sp, Math.sin(a) * sp, vz, 0.8 + pow * 0.2);
      b.shot = { by: p, side: p.team.side, from: [b.x, b.y], speed: sp, t: 0 };
      this.stats.shots[p.team.side]++;
      if (p.isStar && p.team.side === 0) this.star.shots++;
      for (let i = 0; i < 10; i++) this.particles.push({ x: b.x, y: b.y, z: 0.1, vx: gauss() * 3, vy: gauss() * 3, vz: 2 + rnd() * 3, life: 0.6, c: '#3f9142' });
    }

    slide(p, dir) {
      const d = dir || [p.fx, p.fy];
      p.slideT = 0.45; p.fx = d[0]; p.fy = d[1];
      p.vx = d[0] * (p.speed + 3.5); p.vy = d[1] * (p.speed + 3.5);
      p.slideHit = false;
    }

    kick(p, vx, vy, vz, power) {
      const b = this.ball;
      b.owner = null; b.vx = vx; b.vy = vy; b.vz = vz; b.z = Math.max(b.z, 0.05);
      b.last = p; b.shot = null; b.pass = null; p.kickCd = 0.28;
      if (this.restart) this.restart = null;
      if (!this.demo) Sound.kick(power);
    }

    // ---------- AI ----------
    ai(dt) {
      const b = this.ball;
      const possSide = b.owner ? b.owner.team.side : (b.pass ? b.pass.to.team.side : (b.last ? b.last.team.side : -1));
      // who chases a loose ball
      const chasers = [null, null];
      if (!b.owner) {
        for (const team of this.teams) {
          let best = null, bt = 1e9;
          for (const p of team.players) {
            if (p.role === 'GK' && !this.inOwnBox(p, b.x, b.y)) continue;
            if (b.pass && b.pass.to.team === team && p !== b.pass.to) continue;
            const t = this.interceptTime(p);
            if (t < bt) { bt = t; best = p; }
          }
          chasers[team.side] = best;
        }
      }
      for (const team of this.teams) {
        const inPoss = possSide === team.side;
        // pressers when the other side has it
        let press = [];
        const carrierNow = b.owner;
        if (b.owner && b.owner.team !== team && !this.restart) {
          const c = b.owner;
          press = team.players.filter((p) => p.role !== 'GK').sort((a, z) => hyp(a.x - c.x, a.y - c.y) - hyp(z.x - c.x, z.y - c.y));
          const deep = Math.abs(c.x - this.ownGoalX(team.side)) < 40;
          press = press.slice(0, deep ? 2 : 1);
        }
        for (const p of team.players) {
          if (p === this.ctrl && !this.demo) continue;
          p.user = false;
          if (p.slideT > 0 || p.stunT > 0) continue;
          if (p.role === 'GK') { this.keeper(p, dt); continue; }
          if (b.owner === p) { this.carrier(p, dt); continue; }
          if (chasers[team.side] === p) { const pt = this.interceptPoint(p); p.tx = pt[0]; p.ty = pt[1]; p.urg = 1.1; continue; }
          if (b.pass && b.pass.to === p) { const pt = this.interceptPoint(p); p.tx = pt[0]; p.ty = pt[1]; p.urg = 1; continue; }
          const pi = press.indexOf(p);
          if (pi >= 0) {
            const c = carrierNow, og = this.ownGoalX(team.side);
            const [gx, gy] = norm(og - c.x, CY - c.y);
            const off = pi === 0 ? 0.9 : 3.5;
            p.tx = c.x + gx * off; p.ty = c.y + gy * off; p.urg = pi === 0 ? 1.05 : 0.85;
            // AI standing tackle
            if (pi === 0 && b.owner === c && hyp(p.x - c.x, p.y - c.y) < 1.4 && p.decideT <= 0 && !this.restart) {
              p.decideT = 0.45 + rnd() * 0.3 - (team.q - 60) / 300;
              this.tryTackle(p, c, false);
            }
            continue;
          }
          const h = this.homePos(p, inPoss);
          let tx = h.x, ty = h.y;
          if (!inPoss && p.role === 'DF') {
            // mark the nearest attacker in our zone
            let m = null, md = 12;
            for (const o of this.players) if (o.team !== team && o.role !== 'GK') { const d = hyp(o.x - h.x, o.y - h.y); if (d < md) { md = d; m = o; } }
            if (m) { const og = this.ownGoalX(team.side); const [gx, gy] = norm(og - m.x, CY - m.y); tx = lerp(h.x, m.x + gx * 1.8, 0.6); ty = lerp(h.y, m.y + gy * 1.8, 0.6); }
          }
          if (this.control === 'pro' && team.side === 0 && p.isStar) { /* never reached: star is user */ }
          if (this.restart && this.restart.taker.team !== team) {
            // give the taker room, and stay in our half at kick-offs
            const dd = hyp(tx - b.x, ty - b.y);
            if (dd < 9.5) { const [nx, ny] = norm(tx - b.x || -team.dir, ty - b.y); tx = b.x + nx * 9.5; ty = b.y + ny * 9.5; }
            if (this.restart.type === 'kickoff') tx = team.dir === 1 ? Math.min(tx, L / 2 - 1) : Math.max(tx, L / 2 + 1);
          }
          p.tx = tx; p.ty = ty;
          const d = hyp(tx - p.x, ty - p.y);
          p.urg = d > 10 ? 0.95 : d > 3 ? 0.7 : 0.4;
        }
      }
    }

    inOwnBox(p, x, y) {
      const og = this.ownGoalX(p.team.side);
      return Math.abs(x - og) < 16.5 && Math.abs(y - CY) < 20.15;
    }

    // ball position after t seconds (ignoring players)
    predictBall(t) {
      const b = this.ball;
      if (b.owner) return [b.x, b.y];
      if (b.z > 0.3 && b.vz !== 0) {
        // airborne: land then roll
        const tl = Math.max(0, (b.vz + Math.sqrt(b.vz * b.vz + 2 * G * b.z)) / G);
        if (t <= tl) return [b.x + b.vx * t, b.y + b.vy * t];
        const lx = b.x + b.vx * tl, ly = b.y + b.vy * tl, rt = t - tl, f = (1 - Math.exp(-GROUND_K * rt)) / GROUND_K * 0.7;
        return [lx + b.vx * f, ly + b.vy * f];
      }
      const f = (1 - Math.exp(-GROUND_K * t)) / GROUND_K;
      return [b.x + b.vx * f, b.y + b.vy * f];
    }

    interceptTime(p) {
      for (let t = 0; t <= 3; t += 0.1) {
        const [x, y] = this.predictBall(t);
        if (hyp(x - p.x, y - p.y) / (p.speed * 1.05) <= t + 0.15) return t;
      }
      return 3 + hyp(this.ball.x - p.x, this.ball.y - p.y) / p.speed;
    }

    interceptPoint(p) {
      const t = Math.min(this.interceptTime(p), 3);
      const [x, y] = this.predictBall(t);
      return [clamp(x, -1, L + 1), clamp(y, -1, W + 1)];
    }

    carrier(p, dt) {
      const b = this.ball, team = p.team, gx = this.goalX(team.side);
      if (this.restart && this.restart.taker === p) { p.tx = p.x; p.ty = p.y; p.urg = 0; return; }
      // pressure
      let near = null, nd = 99;
      for (const o of this.players) if (o.team !== team) { const d = hyp(o.x - p.x, o.y - p.y); if (d < nd) { nd = d; near = o; } }
      const pressured = nd < 2.8;
      // keep dribbling towards goal, steering away from the nearest opponent
      let [dx, dy] = norm(gx - p.x, CY + (p.y - CY) * 0.55 - p.y);
      if (near && nd < 6) { const [ax, ay] = norm(p.x - near.x, p.y - near.y); const w = (6 - nd) / 6 * 0.9; dx += ax * w; dy += ay * w; [dx, dy] = norm(dx, dy); }
      if (p.y < 3) dy = Math.abs(dy); if (p.y > W - 3) dy = -Math.abs(dy);
      p.tx = p.x + dx * 6; p.ty = p.y + dy * 6; p.urg = 0.92;
      if (p.decideT > 0) return;
      const q = team.q;
      p.decideT = 0.22 + rnd() * 0.25 + (80 - q) / 400;
      const goalDist = hyp(gx - p.x, CY - p.y);
      const angleOk = Math.abs(p.y - CY) < goalDist * 0.9 + 2;
      // shoot?
      if (goalDist < 27 && angleOk) {
        const ps = goalDist < 12 ? 0.9 : goalDist < 18 ? 0.5 + (pressured ? 0.2 : 0) : 0.2 + (pressured ? 0.15 : 0);
        if (rnd() < ps) {
          const aimDir = [0, rnd() < 0.5 ? -1 : 1];
          this.shoot(p, 0.55 + rnd() * 0.42, rnd() < 0.7 ? aimDir : null);
          return;
        }
      }
      // pass?
      let best = null, bs = -1e9;
      for (const m of team.players) {
        if (m === p) continue;
        const dist = hyp(m.x - p.x, m.y - p.y);
        if (dist < 4 || dist > 40) continue;
        const gain = (this.attackX(m) - this.attackX(p));
        let s = gain * 0.05 + this.openness(m) * 1.3 + this.laneClear(p, m) * 1.2 - (dist > 30 ? 0.6 : 0);
        if (m.role === 'GK') s -= 2;
        if (m.isStar && team.side === 0) s += this.callForBall > 0 ? 3 : 0.35;
        if (s > bs) { bs = s; best = m; }
      }
      const forwardSpace = !near || nd > 5 || (this.attackX(near) < this.attackX(p));
      let passP = pressured ? 0.75 : forwardSpace ? 0.12 : 0.4;
      if (this.callForBall > 0 && best && best.isStar) passP = 0.95;
      if (best && bs > 0.9 && rnd() < passP) {
        const lofted = hyp(best.x - p.x, best.y - p.y) > 26 || this.laneClear(p, best) < 0.5;
        this.passTo(p, best, lofted);
        if (team.side === 0 && best.isStar) this.callForBall = 0;
      } else if (pressured && rnd() < 0.15 && this.attackX(p) < 35) {
        // hoof it clear
        this.passToPoint(p, p.x + team.dir * 35, CY + gauss() * 15, true, null);
      }
    }

    laneClear(a, m) {
      const vx = m.x - a.x, vy = m.y - a.y, len2 = vx * vx + vy * vy;
      let worst = 1;
      for (const o of this.players) {
        if (o.team === a.team) continue;
        const t = clamp(((o.x - a.x) * vx + (o.y - a.y) * vy) / len2, 0, 1);
        const d = hyp(a.x + vx * t - o.x, a.y + vy * t - o.y);
        if (d < 2.2 && t > 0.05 && t < 0.95) worst = Math.min(worst, d / 2.2);
      }
      return worst;
    }

    keeper(p, dt) {
      const b = this.ball, og = this.ownGoalX(p.team.side), dir = p.team.dir;
      if (b.owner === p) {
        p.tx = p.x; p.ty = p.y; p.urg = 0;
        if (!this.restart) this.setRestart('hold', p, b.x, b.y);
        return;
      }
      if (p.diveT > 0) return;
      // shot coming?
      if (b.shot && b.shot.side !== p.team.side && Math.sign(b.vx) === -dir) {
        const t = (p.x - b.x) / b.vx;
        if (t > 0 && t < 1.5) {
          const yAt = b.y + b.vy * t;
          p.tx = p.x; p.ty = clamp(yAt, CY - GHW - 1, CY + GHW + 1); p.urg = 1.6;
          if (Math.abs(yAt - p.y) > 1.1 && t < 0.45 && p.diveT < -0.5) { p.diveT = 0.7; p.diveDir = Math.sign(yAt - p.y); p.vy = p.diveDir * 7.5; p.vx = 0; }
          return;
        }
      }
      // loose ball in the box: come and claim it
      if (!b.owner && this.inOwnBox(p, b.x, b.y) && b.z < 2.5) {
        const mine = this.interceptTime(p);
        let theirs = 9; for (const o of this.players) if (o.team !== p.team) theirs = Math.min(theirs, this.interceptTime(o));
        if (mine < theirs + 0.3) { const pt = this.interceptPoint(p); p.tx = pt[0]; p.ty = pt[1]; p.urg = 1.1; return; }
      }
      // position on the line between goal and ball
      const [nx, ny] = norm(b.x - og, b.y - CY);
      const dist = hyp(b.x - og, b.y - CY);
      const off = clamp(dist * 0.1, 1.2, 5.5);
      p.tx = og + nx * off; p.ty = clamp(CY + ny * off, CY - GHW - 0.3, CY + GHW + 0.3); p.urg = 0.8;
      // rush a one-on-one
      if (b.owner && b.owner.team !== p.team && dist < 14) {
        const near = this.players.some((o) => o.team === p.team && o.role !== 'GK' && hyp(o.x - b.x, o.y - b.y) < 3);
        if (!near) { p.tx = lerp(p.tx, b.x, 0.5); p.ty = lerp(p.ty, b.y, 0.5); p.urg = 1; }
        if (hyp(p.x - b.x, p.y - b.y) < 1.5 && p.decideT <= 0) { p.decideT = 0.4; this.tryTackle(p, b.owner, false, 0.25); }
      }
    }

    autoRestart() {
      const r = this.restart, p = r.taker, team = p.team;
      if (r.type === 'free') {
        const gx = this.goalX(team.side), gd = hyp(gx - p.x, CY - p.y);
        if (r.penalty || (gd < 27 && Math.abs(p.y - CY) < 16 && rnd() < 0.6)) { this.shoot(p, r.penalty ? 0.75 + rnd() * 0.2 : 0.8 + rnd() * 0.15, [0, rnd() < 0.5 ? -1 : 1]); return; }
      }
      if (r.type === 'kickoff') {
        const mate = team.players.filter((m) => m !== p && m.role !== 'GK').sort((a, z) => hyp(a.x - p.x, a.y - p.y) - hyp(z.x - p.x, z.y - p.y))[0];
        this.passTo(p, mate, false); return;
      }
      if (r.type === 'corner') {
        const gx = this.goalX(team.side);
        const tgt = team.players.filter((m) => m.role !== 'GK').sort((a, z) => hyp(a.x - (gx - team.dir * 11), a.y - CY) - hyp(z.x - (gx - team.dir * 11), z.y - CY))[0];
        this.passToPoint(p, gx - team.dir * (6 + rnd() * 6), CY + gauss() * 4, true, tgt); return;
      }
      // choose an open teammate; goal kicks and keeper holds go long
      let best = null, bs = -1e9;
      for (const m of team.players) {
        if (m === p || m.role === 'GK') continue;
        const dist = hyp(m.x - p.x, m.y - p.y);
        if (r.type === 'throw' && dist > 22) continue;
        let s = this.openness(m) * 2 + (this.attackX(m) - this.attackX(p)) * 0.02 - (dist < 6 ? 1 : 0);
        if (m.isStar && team.side === 0) s += 0.4;
        if (s > bs) { bs = s; best = m; }
      }
      if (!best) best = team.players[5];
      const lofted = r.type === 'throw' || r.type === 'goalkick' || hyp(best.x - p.x, best.y - p.y) > 24;
      this.passTo(p, best, lofted);
    }

    // ---------- movement & physics ----------
    moveAll(dt, frozen) {
      for (const p of this.players) {
        let ax = 0, ay = 0;
        if (frozen) { p.vx *= 0.9; p.vy *= 0.9; }
        else if (p.diveT > 0) { p.vx *= 0.92; p.vy *= 0.95; }
        else if (p.slideT > 0) { p.vx *= 0.975; p.vy *= 0.975; }
        else if (p.stunT > 0) { p.vx *= 0.85; p.vy *= 0.85; }
        else {
          const dx = p.tx - p.x, dy = p.ty - p.y, d = hyp(dx, dy);
          let max = p.speed * (p.urg || 0) * (this.ball.owner === p ? 0.9 : 1) * (0.88 + 0.12 * p.stamina);
          if (!p.user && d < 1.5) max *= d / 1.5;
          const dvx = d > 0.01 ? dx / d * max - p.vx : -p.vx, dvy = d > 0.01 ? dy / d * max - p.vy : -p.vy;
          const acc = p.user ? 30 : 20, dv = hyp(dvx, dvy), lim = acc * dt;
          ax = dv > lim ? dvx / dv * lim : dvx; ay = dv > lim ? dvy / dv * lim : dvy;
          p.vx += ax; p.vy += ay;
        }
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.x = clamp(p.x, -3, L + 3); p.y = clamp(p.y, -2.5, W + 2.5);
        const sp = hyp(p.vx, p.vy);
        if (sp > 0.6 && p.slideT <= 0 && p.diveT <= 0) { const k = Math.min(1, dt * 12); p.fx = lerp(p.fx, p.vx / sp, k); p.fy = lerp(p.fy, p.vy / sp, k); const n = hyp(p.fx, p.fy) || 1; p.fx /= n; p.fy /= n; }
        p.runPhase += sp * dt * 2.6;
        p.shout = (p.shout || 0) - dt;
      }
      // keep teammates from stacking
      const ps = this.players;
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i], c = ps[j]; const dx = c.x - a.x, dy = c.y - a.y, d = hyp(dx, dy);
        const min = a.team === c.team ? 1.6 : 0.7;
        if (d < min && d > 0.001) { const push = (min - d) / 2 * (a.team === c.team ? 0.3 : 0.6); const nx = dx / d, ny = dy / d; if (!a.user) { a.x -= nx * push; a.y -= ny * push; } if (!c.user) { c.x += nx * push; c.y += ny * push; } }
      }
    }

    ballPhysics(dt) {
      const b = this.ball;
      if (b.owner) {
        const p = b.owner;
        const reach = p.role === 'GK' && (this.restart && this.restart.type === 'hold') ? 0.3 : 0.75;
        const tx = p.x + p.fx * reach, ty = p.y + p.fy * reach;
        b.x = lerp(b.x, tx, Math.min(1, dt * 22)); b.y = lerp(b.y, ty, Math.min(1, dt * 22)); b.z = p.role === 'GK' && this.restart && this.restart.type === 'hold' ? 1 : 0;
        b.vx = p.vx; b.vy = p.vy; b.vz = 0;
        b.rot += hyp(p.vx, p.vy) * dt * 3;
        return;
      }
      const px = b.x, py = b.y;
      if (b.z > 0 || b.vz > 0) {
        b.vz -= G * dt; b.z += b.vz * dt;
        b.vx *= Math.exp(-0.12 * dt); b.vy *= Math.exp(-0.12 * dt);
        if (b.z <= 0) {
          b.z = 0;
          if (b.vz < -2.5) { b.vz = -b.vz * 0.42; b.vx *= 0.78; b.vy *= 0.78; } else b.vz = 0;
        }
      } else {
        const f = Math.exp(-GROUND_K * dt); b.vx *= f; b.vy *= f;
        const sp = hyp(b.vx, b.vy);
        if (sp > 0) { const ns = Math.max(0, sp - ROLL_DECEL * dt); b.vx *= ns / sp; b.vy *= ns / sp; }
      }
      b.x += b.vx * dt; b.y += b.vy * dt;
      b.rot += hyp(b.vx, b.vy) * dt * 3;
      if (b.pass) { b.pass.t += dt; if (b.pass.t > 4 || hyp(b.vx, b.vy) < 1) b.pass = null; }
      if (b.shot) { b.shot.t += dt; this.checkSave(px, py); if (b.shot && (b.shot.t > 3 || hyp(b.vx, b.vy) < 6)) b.shot = null; }
      this.prevBall = [px, py];
    }

    checkSave(px, py) {
      const b = this.ball;
      const def = this.teams[1 - b.shot.side];
      const k = def.players[0];
      if (k.role !== 'GK') return;
      // crossing the keeper's plane this frame?
      if ((px - k.x) * (b.x - k.x) > 0) return;
      const reach = k.diveT > 0 ? 2.1 : 1.05;
      const off = Math.abs(b.y - k.y);
      if (off > reach || b.z > 2.7) return;
      const sp = hyp(b.vx, b.vy);
      const fromDist = hyp(b.shot.from[0] - this.ownGoalX(def.side), b.shot.from[1] - CY);
      const pSave = clamp(0.56 + (k.attrs.keep - 70) / 90 - (sp - 20) * 0.025 - (off / reach) * 0.4 + (fromDist > 20 ? 0.18 : 0) - (b.shot.by.attrs.shoot - 70) / 200 + (b.z > 1.8 ? -0.12 : 0), 0.07, 0.95);
      if (this.shotOnTargetPending(b)) { this.stats.onTarget[b.shot.side]++; if (b.shot.by.isStar && b.shot.side === 0) this.star.onTarget++; b.shot.counted = true; }
      if (rnd() < pSave) {
        if (sp < 19 && off < 0.8 && b.z < 1.9) {
          b.owner = k; b.last = k; b.shot = null; b.pass = null; k.vx = k.vy = 0; this.say(k, 'SAVE');
          Sound.kick(0.2);
        } else {
          const dir = def.dir;
          b.vx = dir * (4 + rnd() * 7); b.vy = (rnd() < 0.5 ? -1 : 1) * (4 + rnd() * 8); b.vz = 2 + rnd() * 3;
          b.last = k; b.shot = null; this.say(k, 'SAVE!'); Sound.kick(0.6);
        }
        if (!this.demo) Sound.groan();
      }
    }

    shotOnTargetPending(b) {
      if (b.shot.counted) return false;
      const gx = this.goalX(b.shot.side);
      const t = (gx - b.x) / b.vx; if (t < 0) return false;
      const y = b.y + b.vy * t;
      return Math.abs(y - CY) < GHW;
    }

    say(p, text) { this.events.push({ p, text, t: 1.2 }); }

    contests(dt) {
      const b = this.ball;
      if (b.owner) {
        // slide tackles from user/AI
        for (const p of this.players) {
          if (p.slideT > 0 && !p.slideHit && p.team !== b.owner.team) {
            const db = hyp(p.x + p.fx * 0.6 - b.x, p.y + p.fy * 0.6 - b.y), dp = hyp(p.x - b.owner.x, p.y - b.owner.y);
            if (db < 1.25) { p.slideHit = true; this.winBall(p, b.owner, true); return; }
            if (dp < 0.9) { p.slideHit = true; this.foul(p, b.owner); return; }
          }
        }
        // user-controlled defender running into the carrier makes a standing tackle
        const c = this.ctrl;
        if (c && !this.demo && c.team !== b.owner.team && c.slideT <= 0 && hyp(c.x - b.owner.x, c.y - b.owner.y) < 1.15 && c.decideT <= 0 && !this.restart) {
          c.decideT = 0.5; this.tryTackle(c, b.owner, true);
        }
        return;
      }
      // loose ball: who touches it first
      let best = null, bd = 1e9;
      for (const p of this.players) {
        if (p.kickCd > 0 || p.stunT > 0) continue;
        const gk = p.role === 'GK' && this.inOwnBox(p, b.x, b.y);
        const r = gk ? (p.diveT > 0 ? 1.9 : 1.15) : (p.slideT > 0 ? 1.3 : 0.95);
        const zmax = gk ? 2.7 : 1.15;
        const d = hyp(p.x - b.x, p.y - b.y);
        if (d < r && b.z < zmax && d < bd) { bd = d; best = p; }
        // headers
        if (!gk && b.z >= 1.15 && b.z < 2.5 && d < 1.0 && b.vz < 2 && p.kickCd <= 0) { this.header(p); return; }
      }
      if (!best) return;
      const sp = hyp(b.vx, b.vy);
      if (best.role !== 'GK' && sp > 24 && rnd() < 0.5) { // deflection
        b.vx *= -0.3; b.vy = b.vy * 0.4 + gauss() * 5; b.last = best; best.kickCd = 0.3; b.shot = null; return;
      }
      this.gain(best);
    }

    gain(p) {
      const b = this.ball, prev = b.last, pass = b.pass;
      b.owner = p; b.vz = 0; b.z = 0; b.shot = null;
      if (pass && pass.from.team === p.team && pass.from !== p) {
        this.stats.passOk[p.team.side]++;
        if (pass.from.isStar && p.team.side === 0) this.star.passOk++;
        p.passer = pass.from; p.passerT = this.clock;
      } else if (prev && prev.team === p.team && prev !== p && !pass) { p.passer = prev; p.passerT = this.clock; }
      else p.passer = null;
      if (prev && prev.team !== p.team && p.role !== 'GK') {
        if (p.isStar && p.team.side === 0) this.star.interceptions++;
        if (prev.isStar && prev.team.side === 0 && pass) this.star.mistakes += 0.5;
      }
      if (p.isStar && p.team.side === 0) this.star.touches++;
      b.pass = null; b.last = p;
      if (p.role === 'GK') { p.vx = p.vy = 0; }
    }

    header(p) {
      const b = this.ball, gx = this.goalX(p.team.side);
      const gd = hyp(gx - p.x, CY - p.y);
      p.kickCd = 0.4;
      if (gd < 15 && Math.abs(p.y - CY) < 12) {
        const aimY = CY + (rnd() < 0.5 ? -1 : 1) * (1 + rnd() * 2.4);
        const err = (1 - p.attrs.shoot / 100) * 0.14;
        const a = Math.atan2(aimY - p.y, gx - p.x) + gauss() * err;
        const sp = 13 + p.attrs.shoot / 100 * 6;
        b.owner = null; b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp; b.vz = 0.5 + rnd() * 2; b.last = p; b.pass = null;
        b.shot = { by: p, side: p.team.side, from: [p.x, p.y], speed: sp, t: 0 };
        this.stats.shots[p.team.side]++; if (p.isStar && p.team.side === 0) this.star.shots++;
        Sound.kick(0.5); this.say(p, 'HEADER');
      } else {
        const dir = p.team.dir; const [dx, dy] = norm(dir * 1, gauss() * 0.5);
        b.owner = null; b.vx = dx * 11; b.vy = dy * 11; b.vz = 3.5; b.last = p; b.pass = null; b.shot = null; Sound.kick(0.3);
      }
    }

    tryTackle(p, c, user, bonus = 0) {
      const chance = clamp(0.38 + (p.attrs.tack - c.attrs.drib) / 120 + bonus + (user ? 0.08 : 0) + (c.team.side === 0 && !this.demo ? -0.05 : 0), 0.12, 0.85);
      if (rnd() < chance) this.winBall(p, c, false);
      else if (rnd() < 0.15) { p.stunT = 0.35; }
    }

    winBall(p, c, slide) {
      const b = this.ball;
      b.owner = null; b.last = p; b.pass = null; b.shot = null;
      c.stunT = 0.45; c.kickCd = 0.5;
      if (slide || p.role === 'GK') {
        const [dx, dy] = norm(p.fx, p.fy); b.vx = dx * 7 + c.vx * 0.3; b.vy = dy * 7 + c.vy * 0.3; b.vz = 0.4;
      } else { b.owner = p; p.kickCd = 0; }
      if (p.isStar && p.team.side === 0) this.star.tackles++;
      if (c.isStar && c.team.side === 0) this.star.mistakes += 0.3;
      if (!this.demo) Sound.kick(0.25);
      for (let i = 0; i < 6; i++) this.particles.push({ x: b.x, y: b.y, z: 0.1, vx: gauss() * 2, vy: gauss() * 2, vz: 1.5 + rnd() * 2, life: 0.5, c: '#4a9c4d' });
    }

    foul(p, victim) {
      victim.stunT = 0.9;
      const fx = victim.x, fy = victim.y;
      const box = this.inOwnBox(p, fx, fy);
      this.say(p, box ? 'PENALTY!' : 'FOUL');
      if (p.isStar && p.team.side === 0) this.star.mistakes += 1;
      Sound.whistle(1);
      this.freeze = 0.8;
      const team = victim.team;
      setTimeout(() => {
        if (this.dead || this.over) return;
        if (box) {
          const gx = this.goalX(team.side);
          const taker = team.players.filter((m) => m.role !== 'GK').sort((a, z) => z.attrs.shoot - a.attrs.shoot)[0];
          const t = team.side === 0 && !this.demo && this.control === 'pro' ? team.players.find((m) => m.isStar) : taker;
          for (const m of this.players) if (m !== t && m.role !== 'GK' && Math.abs(m.x - gx) < 18) m.x = gx - team.dir * 20;
          this.setRestart('free', t, gx - team.dir * 11, CY);
          const k = this.teams[1 - team.side].players[0]; k.x = gx - team.dir * 0.3; k.y = CY;
          this.restart.auto = team.side === 0 && !this.demo ? 6 : 1.2;
          if (!(team.side === 0 && !this.demo)) this.restart.penalty = true;
        } else this.setRestart('free', victim, clamp(fx, 1, L - 1), clamp(fy, 1, W - 1));
      }, 800);
    }

    checkBounds() {
      const b = this.ball;
      if (b.owner && b.owner.role !== 'GK' && !(this.restart)) {
        // carriers can't run the ball out: they lose it at the line
        if (b.x < -0.3 || b.x > L + 0.3 || b.y < -0.3 || b.y > W + 0.3) { const o = b.owner; b.owner = null; b.last = o; }
        else return;
      }
      if (b.owner) return;
      // goal frame
      for (const side of [0, 1]) {
        const gx = side === 0 ? L : 0;
        const crossed = side === 0 ? b.x > L : b.x < 0;
        if (!crossed) continue;
        const inMouth = Math.abs(b.y - CY) < GHW && b.z < GH;
        const postHit = Math.abs(Math.abs(b.y - CY) - GHW) < 0.22 && b.z < GH;
        const barHit = Math.abs(b.y - CY) < GHW && Math.abs(b.z - GH) < 0.2;
        if ((postHit || barHit) && Math.abs(b.x - gx) < 0.6) {
          b.x = gx - (side === 0 ? 0.25 : -0.25); b.vx = -b.vx * 0.55; b.vy += gauss() * 3; if (barHit) b.vz = -Math.abs(b.vz) * 0.5 - 1;
          b.shot = null; Sound.kick(0.9); this.say(b.last || this.players[0], postHit ? 'POST!' : 'BAR!'); this.shake = 0.25; return;
        }
        if (inMouth) { this.goal(side); return; }
        if (Math.abs(b.x - gx) > 0.4) { this.outEnd(side); return; }
      }
      if (b.y < -0.4 || b.y > W + 0.4) {
        const team = this.teams[b.last ? 1 - b.last.team.side : 0];
        const x = clamp(b.x, 1, L - 1), y = b.y < 0 ? 0 : W;
        const taker = this.nearest(team, x, y, true);
        this.setRestart('throw', taker, x, y);
      }
    }

    nearest(team, x, y, outfield) {
      let best = null, bd = 1e9;
      for (const p of team.players) { if (outfield && p.role === 'GK') continue; const d = hyp(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } }
      return best;
    }

    outEnd(endSide) {
      // endSide = the side whose attacking goal is at this end
      const b = this.ball, att = this.teams[endSide], def = this.teams[1 - endSide];
      const lastAtt = b.last && b.last.team === att;
      if (lastAtt) {
        const gx = this.ownGoalX(def.side), x = gx === 0 ? 5.5 : L - 5.5;
        const k = def.players[0];
        this.setRestart('goalkick', k, x, CY + (b.y > CY ? 5 : -5));
      } else {
        const x = endSide === 0 ? L - 0.4 : 0.4, y = b.y < CY ? 0.4 : W - 0.4;
        const taker = att.players.filter((p) => p.role !== 'GK').sort((a, z) => hyp(a.x - x, a.y - y) - hyp(z.x - x, z.y - y))[0];
        // pack the box
        const gx = this.goalX(att.side);
        att.players.filter((p) => p.role !== 'GK' && p !== taker).slice(-5).forEach((p, i) => { p.x = gx - att.dir * (7 + (i % 3) * 3); p.y = CY - 6 + i * 3; });
        this.setRestart('corner', taker, x, y);
        this.say(taker, 'CORNER');
      }
    }

    goal(side) {
      const b = this.ball, team = this.teams[side];
      this.score[side]++;
      const scorer = b.last;
      const own = scorer && scorer.team !== team;
      let assist = null;
      if (!own && scorer && scorer.passer && this.clock - scorer.passerT < 9 && scorer.passer.team === team) assist = scorer.passer;
      if (side === 0 && scorer && scorer.isStar && !own) this.star.goals++;
      if (side === 0 && assist && assist.isStar) { this.star.assists++; }
      if (side === 1 && scorer && scorer.isStar && own) this.star.mistakes += 2;
      if (scorer && !own && !(b.shot && b.shot.counted)) { this.stats.onTarget[side]++; if (side === 0 && scorer.isStar) this.star.onTarget++; }
      const minute = Math.ceil(this.minute);
      const name = own ? `${scorer.name || '#' + scorer.num} (OG)` : (scorer ? (scorer.name || `#${scorer.num}`) : '');
      this.events.length = 0;
      this.log = this.log || []; this.log.push({ side, minute, name, star: scorer && scorer.isStar && !own, assist: assist && assist.isStar });
      this.netShake[side] = 1; this.shake = 0.5;
      b.vx *= 0.15; b.vy *= 0.15; b.shot = null;
      if (!this.demo) { if (side === 0) Sound.roar(); else Sound.groan(); }
      Sound.whistle(1);
      for (let i = 0; i < 70; i++) this.particles.push({ x: b.x, y: b.y, z: 1 + rnd() * 2, vx: gauss() * 6, vy: gauss() * 6, vz: 3 + rnd() * 6, life: 1.6 + rnd(), c: rnd() < 0.5 ? team.kit.shirt : team.kit.trim, confetti: true });
      this.banner = { text: 'GOAL!', sub: `${name} ${minute}'${assist && !own ? '  ·  assist ' + (assist.name || '#' + assist.num) : ''}`, t: 2.6, side, then: () => this.kickoff(1 - side) };
      this.freeze = 2.6;
      if (this.o.onGoal) this.o.onGoal(side, this.score);
    }

    camera(dt) {
      const b = this.ball, c = this.cam;
      const lead = b.owner ? [b.owner.vx * 0.5, b.owner.vy * 0.4] : [b.vx * 0.25, b.vy * 0.2];
      const tx = b.x + lead[0], ty = b.y - b.z + lead[1];
      c.x = lerp(c.x, tx, Math.min(1, dt * 3.2)); c.y = lerp(c.y, ty, Math.min(1, dt * 3.2));
      const vw = this.cw / this.scale / 2, vh = this.ch / this.scale / 2;
      c.x = clamp(c.x, -6 + vw, L + 6 - vw); c.y = clamp(c.y, -7 + vh, W + 5 - vh);
      if (vw * 2 > L + 12) c.x = L / 2; if (vh * 2 > W + 12) c.y = CY;
      this.shake = Math.max(0, this.shake - dt);
      this.netShake = this.netShake.map((v) => Math.max(0, v - dt * 0.8));
    }

    updateParticles(dt) {
      for (const q of this.particles) { q.vz -= G * 0.6 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z = Math.max(0, q.z + q.vz * dt); if (q.z === 0) { q.vx *= 0.8; q.vy *= 0.8; } q.life -= dt; }
      this.particles = this.particles.filter((q) => q.life > 0);
      for (const e of this.events) e.t -= dt;
      this.events = this.events.filter((e) => e.t > 0);
    }

    // ---------- rendering ----------
    buildPitch() {
      const s = Math.min(this.scale * this.dpr, 22), m = 12;
      const c = document.createElement('canvas'); c.width = (L + m * 2) * s; c.height = (W + m * 2) * s;
      const g = c.getContext('2d');
      g.translate(m * s, m * s); g.scale(s, s);
      // stands
      g.fillStyle = '#0b1220'; g.fillRect(-m, -m, L + m * 2, W + m * 2);
      const crowd = ['#334155', '#475569', '#1e293b', '#64748b', this.teams[0].kit.shirt, this.teams[0].kit.trim, this.teams[1].kit.shirt];
      for (let i = 0; i < 2600; i++) {
        const side = rnd();
        let x, y;
        if (side < 0.42) { x = -m + rnd() * (L + m * 2); y = -m + rnd() * (m - 5.5); }
        else if (side < 0.84) { x = -m + rnd() * (L + m * 2); y = W + 5.5 + rnd() * (m - 5.5); }
        else { x = rnd() < 0.5 ? -m + rnd() * (m - 6) : L + 6 + rnd() * (m - 6); y = -m + rnd() * (W + m * 2); }
        g.fillStyle = crowd[(rnd() * crowd.length) | 0]; g.globalAlpha = 0.35 + rnd() * 0.45;
        g.beginPath(); g.arc(x, y, 0.32, 0, 7); g.fill();
      }
      g.globalAlpha = 1;
      // apron
      g.fillStyle = '#23602a'; g.fillRect(-6, -5.5, L + 12, W + 11);
      // ad boards
      const boards = ['BREAKTHROUGH', 'ZAIDTACTICSBOARD', 'THE DUGOUT', 'STRETFORD GAUNTLET', 'TACTIC RATER'];
      const bh = 1.1;
      g.font = `900 0.75px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let x = -6, i = 0; x < L + 6; x += 14, i++) {
        const col = i % 2 ? '#0f172a' : '#1d4ed8';
        g.fillStyle = col; g.fillRect(x, -5.5 - bh, 13.8, bh); g.fillRect(x, W + 5.5, 13.8, bh);
        g.fillStyle = i % 2 ? '#5eead4' : '#e0f2fe'; g.fillText(boards[i % boards.length], x + 6.9, -5.5 - bh / 2); g.fillText(boards[(i + 2) % boards.length], x + 6.9, W + 5.5 + bh / 2);
      }
      // grass stripes
      for (let i = 0; i < 18; i++) { g.fillStyle = i % 2 ? '#2f7a34' : '#348239'; g.fillRect(i * (L / 18), 0, L / 18 + 0.02, W); }
      // subtle checker mowing
      g.globalAlpha = 0.05; g.fillStyle = '#000';
      for (let j = 0; j < 8; j++) if (j % 2) g.fillRect(0, j * (W / 8), L, W / 8);
      g.globalAlpha = 1;
      // lines
      g.strokeStyle = 'rgba(255,255,255,.88)'; g.lineWidth = 0.14;
      g.strokeRect(0, 0, L, W);
      g.beginPath(); g.moveTo(L / 2, 0); g.lineTo(L / 2, W); g.stroke();
      g.beginPath(); g.arc(L / 2, CY, 9.15, 0, 7); g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(L / 2, CY, 0.25, 0, 7); g.fill();
      for (const gx of [0, L]) {
        const d = gx === 0 ? 1 : -1;
        g.strokeRect(gx === 0 ? 0 : L - 16.5, CY - 20.16, 16.5, 40.32);
        g.strokeRect(gx === 0 ? 0 : L - 5.5, CY - 9.16, 5.5, 18.32);
        g.beginPath(); g.arc(gx + d * 11, CY, 0.25, 0, 7); g.fill();
        g.beginPath(); const a0 = Math.acos(5.5 / 9.15); if (d === 1) g.arc(11, CY, 9.15, -a0, a0); else g.arc(L - 11, CY, 9.15, Math.PI - a0, Math.PI + a0); g.stroke();
      }
      for (const [x, y, a] of [[0, 0, 0], [L, 0, Math.PI / 2], [L, W, Math.PI], [0, W, -Math.PI / 2]]) { g.beginPath(); g.arc(x, y, 1, a, a + Math.PI / 2); g.stroke(); }
      this.pitchCache = { c, s, m };
    }

    w2s(x, y, z = 0) {
      const s = this.scale;
      return [(x - this.cam.x) * s + this.cw / 2, (y - this.cam.y) * s + this.ch / 2 - z * s * 0.82];
    }

    render() {
      const g = this.ctx, s = this.scale, dpr = this.dpr;
      if (!this.pitchCache) this.buildPitch();
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sh = this.shake > 0 ? [gauss() * this.shake * 6, gauss() * this.shake * 6] : [0, 0];
      g.save(); g.translate(sh[0], sh[1]);
      g.fillStyle = '#0b1220'; g.fillRect(-10, -10, this.cw + 20, this.ch + 20);
      const pc = this.pitchCache; const [ox, oy] = this.w2s(-pc.m, -pc.m);
      g.drawImage(pc.c, ox, oy, pc.c.width / pc.s * s, pc.c.height / pc.s * s);
      this.drawGoal(g, 0, 'back'); this.drawGoal(g, L, 'back');
      // shadows + sprites sorted by depth
      const b = this.ball;
      const items = this.players.map((p) => ({ y: p.y, p }));
      items.push({ y: b.y + 0.01, ball: true });
      items.sort((a, z) => a.y - z.y);
      // controlled marker under feet
      if (this.ctrl && !this.demo) {
        const [cx, cy] = this.w2s(this.ctrl.x, this.ctrl.y);
        g.strokeStyle = '#facc15'; g.lineWidth = 2.5; g.beginPath(); g.ellipse(cx, cy, 0.75 * s, 0.32 * s, 0, 0, 7); g.stroke();
        g.fillStyle = 'rgba(250,204,21,.15)'; g.fill();
      }
      for (const p of this.players) { const [x, y] = this.w2s(p.x, p.y); g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(x + 0.15 * s, y, 0.42 * s, 0.17 * s, 0, 0, 7); g.fill(); }
      { const [x, y] = this.w2s(b.x, b.y); const r = Math.max(0.12, 0.26 - b.z * 0.02) * s; g.fillStyle = `rgba(0,0,0,${Math.max(0.1, 0.35 - b.z * 0.04)})`; g.beginPath(); g.ellipse(x + b.z * 0.25 * s, y, r * 1.1, r * 0.55, 0, 0, 7); g.fill(); }
      for (const it of items) it.ball ? this.drawBall(g) : this.drawPlayer(g, it.p);
      for (const q of this.particles) { const [x, y] = this.w2s(q.x, q.y, q.z); g.fillStyle = q.c; g.globalAlpha = Math.min(1, q.life * 2); const r = (q.confetti ? 0.14 : 0.08) * s; g.fillRect(x - r, y - r, r * 2, r * (q.confetti ? 1.2 : 2)); }
      g.globalAlpha = 1;
      this.drawGoal(g, 0, 'front'); this.drawGoal(g, L, 'front');
      // labels
      for (const p of this.players) {
        const show = (!this.demo && (p === this.ctrl || p.isStar)) || this.events.some((e) => e.p === p);
        if (!show) continue;
        const [x, y] = this.w2s(p.x, p.y, 2.25);
        const ev = this.events.find((e) => e.p === p);
        const label = ev ? ev.text : (p.isStar ? '★ ' : '') + (p.name ? p.name.split(' ').slice(-1)[0].toUpperCase() : '#' + p.num);
        g.font = `800 ${ev ? 12 : 11}px Inter, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'bottom';
        const w = g.measureText(label).width + 10;
        g.fillStyle = ev ? 'rgba(250,204,21,.95)' : p.isStar ? 'rgba(15,23,42,.85)' : 'rgba(15,23,42,.6)';
        this.round(g, x - w / 2, y - 17, w, 16, 5); g.fill();
        g.fillStyle = ev ? '#111827' : p.isStar ? '#fde68a' : '#f1f5f9'; g.fillText(label, x, y - 2);
        if (p.shout > 0) { g.fillStyle = '#facc15'; g.fillText('HERE!', x, y - 20); }
      }
      // power bar
      if ((this.charging || this.passCharging) && this.ctrl) {
        const [x, y] = this.w2s(this.ctrl.x, this.ctrl.y, -0.9);
        const v = this.charging ? clamp(this.shootHold / 0.95, 0, 1.2) : clamp(this.passHold / 0.24, 0, 1);
        g.fillStyle = 'rgba(15,23,42,.8)'; this.round(g, x - 26, y, 52, 7, 3); g.fill();
        g.fillStyle = this.charging ? (v > 1 ? '#ef4444' : v > 0.75 ? '#facc15' : '#5eead4') : '#93c5fd'; this.round(g, x - 25, y + 1, 50 * Math.min(1, v), 5, 2); g.fill();
      }
      g.restore();
      if (!this.demo) { this.drawHUD(g); this.drawRadar(g); }
      if (this.banner) this.drawBanner(g);
    }

    round(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

    drawGoal(g, gx, layer) {
      const s = this.scale, d = gx === 0 ? -1 : 1, depth = 2, side = gx === 0 ? 1 : 0;
      const shake = this.netShake[side] * Math.sin(this.clock * 40) * 0.25;
      const P = (x, y, z) => this.w2s(x, y, z);
      if (layer === 'back') {
        // net: back plane + sides + roof, drawn as a mesh
        g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1;
        const bx = gx + d * (depth + shake);
        g.fillStyle = 'rgba(15,23,42,.28)';
        const a = P(gx, CY - GHW, GH), b2 = P(bx, CY - GHW, GH * 0.8), c = P(bx, CY + GHW, GH * 0.8), e = P(gx, CY + GHW, GH);
        const f = P(bx, CY + GHW, 0), h = P(bx, CY - GHW, 0);
        g.beginPath(); g.moveTo(...a); g.lineTo(...b2); g.lineTo(...c); g.lineTo(...e); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(...b2); g.lineTo(...h); g.lineTo(...f); g.lineTo(...c); g.closePath(); g.fill();
        for (let i = 0; i <= 14; i++) { const y = CY - GHW + (i / 14) * GHW * 2; const t = P(bx, y, GH * 0.8), u = P(bx, y, 0), v = P(gx, y, GH); g.beginPath(); g.moveTo(...v); g.lineTo(...t); g.lineTo(...u); g.stroke(); }
        for (let j = 0; j <= 4; j++) { const z = (j / 4) * GH * 0.8; g.beginPath(); g.moveTo(...P(bx, CY - GHW, z)); g.lineTo(...P(bx, CY + GHW, z)); g.stroke(); }
        for (let j = 0; j <= 3; j++) { const x = gx + d * (j / 3) * (depth + shake); g.beginPath(); g.moveTo(...P(x, CY - GHW, lerp(GH, GH * 0.8, j / 3))); g.lineTo(...P(x, CY + GHW, lerp(GH, GH * 0.8, j / 3))); g.stroke(); }
        // back posts of side netting at the far (top) side
        g.beginPath(); g.moveTo(...P(gx, CY - GHW, 0)); g.lineTo(...h); g.lineTo(...b2); g.stroke();
        // near post (top of screen) behind players
        g.strokeStyle = '#f8fafc'; g.lineWidth = 0.13 * s; g.lineCap = 'round';
        g.beginPath(); g.moveTo(...P(gx, CY - GHW, 0)); g.lineTo(...P(gx, CY - GHW, GH)); g.lineTo(...P(gx, CY + GHW, GH)); g.stroke();
      } else {
        g.strokeStyle = '#f8fafc'; g.lineWidth = 0.13 * s; g.lineCap = 'round';
        g.beginPath(); g.moveTo(...P(gx, CY + GHW, 0)); g.lineTo(...P(gx, CY + GHW, GH)); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1;
        const bx = gx + d * depth;
        g.beginPath(); g.moveTo(...P(gx, CY + GHW, 0)); g.lineTo(...P(bx, CY + GHW, 0)); g.lineTo(...P(bx, CY + GHW, GH * 0.8)); g.lineTo(...P(gx, CY + GHW, GH)); g.stroke();
      }
    }

    drawPlayer(g, p) {
      const s = this.scale, [x, y] = this.w2s(p.x, p.y);
      if (x < -60 || x > this.cw + 60 || y < -80 || y > this.ch + 60) return;
      const kit = p.role === 'GK' ? { shirt: p.team.gk, trim: '#0f172a', shorts: '#0f172a' } : p.team.kit;
      const H = 1.85 * s * 0.82, sp = hyp(p.vx, p.vy);
      const swing = sp > 0.4 ? Math.sin(p.runPhase) : 0;
      g.save(); g.translate(x, y);
      let rot = 0;
      if (p.diveT > 0) rot = p.diveDir * (p.team.dir === 1 ? -1 : 1) * Math.PI / 2 * 0.9;
      if (p.slideT > 0) rot = (p.fx >= 0 ? 1 : -1) * Math.PI / 2.6;
      if (p.stunT > 0.2) rot = 0.25 * Math.sin(this.clock * 20);
      if (rot) { g.translate(0, -H * 0.25); g.rotate(rot); g.translate(0, H * 0.25); }
      const flip = p.fx < -0.2 ? -1 : 1; g.scale(flip, 1);
      const back = p.fy < -0.5; // running up the screen, we see their back
      const lw = 0.13 * s, legLen = H * 0.42;
      // legs
      g.lineCap = 'round';
      for (const k of [-1, 1]) {
        const off = k * swing * 0.26 * s;
        g.strokeStyle = p.skin; g.lineWidth = lw; g.beginPath(); g.moveTo(k * 0.11 * s, -legLen); g.lineTo(k * 0.11 * s + off, -legLen * 0.45); g.stroke();
        g.strokeStyle = kit.trim === '#ffffff' || lum(kit.trim) > 0.9 ? '#f8fafc' : kit.trim; g.lineWidth = lw * 1.15; g.beginPath(); g.moveTo(k * 0.11 * s + off, -legLen * 0.5); g.lineTo(k * 0.11 * s + off, -lw * 0.6); g.stroke();
        g.fillStyle = p.boots; g.beginPath(); g.ellipse(k * 0.11 * s + off + 0.05 * s, -lw * 0.3, lw * 0.85, lw * 0.5, 0, 0, 7); g.fill();
      }
      // shorts
      g.fillStyle = kit.shorts; this.round(g, -0.24 * s, -H * 0.56, 0.48 * s, H * 0.16, 0.06 * s); g.fill();
      // arms
      for (const k of [-1, 1]) {
        const off = -k * swing * 0.18 * s;
        g.strokeStyle = kit.shirt; g.lineWidth = lw * 1.2; g.beginPath(); g.moveTo(k * 0.27 * s, -H * 0.82); g.lineTo(k * 0.31 * s + off * 0.5, -H * 0.72); g.stroke();
        g.strokeStyle = p.role === 'GK' ? '#e2e8f0' : p.skin; g.lineWidth = lw; g.beginPath(); g.moveTo(k * 0.31 * s + off * 0.5, -H * 0.72); g.lineTo(k * 0.31 * s + off, -H * 0.6); g.stroke();
      }
      // torso
      g.fillStyle = kit.shirt; this.round(g, -0.29 * s, -H * 0.88, 0.58 * s, H * 0.35, 0.12 * s); g.fill();
      g.fillStyle = kit.trim; g.globalAlpha = 0.9;
      g.fillRect(-0.29 * s, -H * 0.88 + 0.02 * s, 0.58 * s, 0.06 * s); // collar band
      if (back && s > 12) { g.font = `900 ${Math.round(0.34 * s)}px Inter, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.scale(flip, 1); g.fillText(String(p.num), 0, -H * 0.71); g.scale(flip, 1); }
      g.globalAlpha = 1;
      // head
      const hr = 0.19 * s, hy = -H * 0.88 - hr * 0.75;
      g.fillStyle = p.skin; g.beginPath(); g.arc(0, hy, hr, 0, 7); g.fill();
      g.fillStyle = p.hair; g.beginPath();
      if (back) g.arc(0, hy, hr, Math.PI * 0.85, Math.PI * 2.15);
      else g.arc(0, hy - hr * 0.1, hr * 1.02, Math.PI * 1.05, Math.PI * 1.95);
      g.fill();
      if (!back && s > 10) { g.fillStyle = '#1f2937'; g.fillRect(hr * 0.25, hy - hr * 0.05, hr * 0.18, hr * 0.22); }
      g.restore();
    }

    drawBall(g) {
      const b = this.ball, s = this.scale;
      const r = Math.max(3.5, 0.24 * s);
      const [x, y] = this.w2s(b.x, b.y, b.z);
      g.save(); g.translate(x, y - r * 0.9);
      g.fillStyle = '#f8fafc'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
      g.save(); g.beginPath(); g.arc(0, 0, r, 0, 7); g.clip();
      g.fillStyle = '#1e293b';
      for (let i = 0; i < 3; i++) { const a = b.rot + i * 2.1; g.beginPath(); g.arc(Math.cos(a) * r * 0.55, Math.sin(a * 0.7) * r * 0.5, r * 0.32, 0, 7); g.fill(); }
      g.restore();
      g.strokeStyle = 'rgba(15,23,42,.5)'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(-r * 0.35, -r * 0.35, r * 0.25, 0, 7); g.fill();
      g.restore();
    }

    drawHUD(g) {
      const [h, a] = this.teams;
      const x = 14, y = 12;
      g.font = '800 13px Inter, system-ui, sans-serif'; g.textBaseline = 'middle';
      const wTeam = 54, wScore = 64, wClock = 56;
      g.fillStyle = 'rgba(7,11,20,.86)'; this.round(g, x, y, wTeam * 2 + wScore + wClock, 30, 8); g.fill();
      const chip = (cx, team) => { g.fillStyle = team.kit.shirt; g.fillRect(cx + 4, y + 7, 4, 16); g.fillStyle = '#f1f5f9'; g.textAlign = 'left'; g.fillText(team.short, cx + 13, y + 15.5); };
      chip(x, h);
      g.fillStyle = '#1d4ed8'; g.fillRect(x + wTeam, y, wScore, 30);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '900 16px Inter, system-ui, sans-serif'; g.fillText(`${this.score[0]} – ${this.score[1]}`, x + wTeam + wScore / 2, y + 15.5);
      g.font = '800 13px Inter, system-ui, sans-serif';
      chip(x + wTeam + wScore, a);
      g.fillStyle = '#5eead4'; g.textAlign = 'center'; g.fillText(`${Math.min(90, Math.floor(this.minute))}'`, x + wTeam * 2 + wScore + wClock / 2, y + 15.5);
      // stamina for sprint
      if (this.ctrl) {
        g.fillStyle = 'rgba(7,11,20,.7)'; this.round(g, x, y + 36, 120, 6, 3); g.fill();
        g.fillStyle = this.ctrl.stamina > 0.3 ? '#5eead4' : '#f87171'; this.round(g, x, y + 36, 120 * this.ctrl.stamina, 6, 3); g.fill();
      }
    }

    drawRadar(g) {
      const w = Math.min(170, this.cw * 0.28), h = w * W / L, x = this.cw / 2 - w / 2, y = this.ch - h - 10;
      g.fillStyle = 'rgba(7,11,20,.6)'; this.round(g, x - 4, y - 4, w + 8, h + 8, 6); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 1; g.strokeRect(x, y, w, h); g.beginPath(); g.moveTo(x + w / 2, y); g.lineTo(x + w / 2, y + h); g.stroke();
      for (const p of this.players) {
        g.fillStyle = p === this.ctrl ? '#facc15' : p.isStar ? '#fde68a' : p.team.kit.shirt;
        g.beginPath(); g.arc(x + p.x / L * w, y + p.y / W * h, p === this.ctrl || p.isStar ? 3 : 2.2, 0, 7); g.fill();
        if (lum(p.team.kit.shirt) > 0.85 || lum(p.team.kit.shirt) < 0.12) { g.strokeStyle = 'rgba(148,163,184,.8)'; g.stroke(); }
      }
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x + this.ball.x / L * w, y + this.ball.y / W * h, 2, 0, 7); g.fill();
    }

    drawBanner(g) {
      const bn = this.banner, w = this.cw, h = this.ch;
      const t = 1 - bn.t / 2.6, k = Math.min(1, t * 6);
      g.save();
      g.globalAlpha = Math.min(1, bn.t * 3);
      g.fillStyle = 'rgba(7,11,20,.55)'; g.fillRect(0, h / 2 - 50 * k, w, 100 * k);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const big = bn.text === 'GOAL!';
      g.font = `900 ${big ? 64 : 42}px "Segoe UI Variable Display", Inter, system-ui, sans-serif`;
      const grad = g.createLinearGradient(w / 2 - 150, 0, w / 2 + 150, 0); grad.addColorStop(0, '#a3e635'); grad.addColorStop(1, '#5eead4');
      g.fillStyle = big ? grad : '#f1f5f9';
      g.fillText(bn.text, w / 2 + (1 - k) * -80, h / 2 - 12);
      g.font = '700 14px Inter, system-ui, sans-serif'; g.fillStyle = '#e2e8f0'; g.fillText(bn.sub, w / 2, h / 2 + 28);
      g.restore();
    }
  }

  window.Breakthrough = window.Breakthrough || {};
  Object.assign(window.Breakthrough, { Match, Sound, classify, SKINS, HAIRS, PITCH: { L, W } });
})();
