/*
 * Christmas scene renderer — a deterministic, time-based canvas animation.
 * render(ctx, W, H, t, state) draws the frame for time t (seconds), so the
 * live preview and the exported video are frame-for-frame identical.
 */
(function (global) {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const prog = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
  const easeInOutSine = (x) => -(Math.cos(Math.PI * x) - 1) / 2;
  const easeOutBack = (x) => { const c1 = 1.6, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
  const smooth = (a, b, x) => { const t = prog(x, a, b); return t * t * (3 - 2 * t); };

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  function hexToRgb(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const rgba = (hex, a) => { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; };
  function shade(hex, amt) {
    const [r, g, b] = hexToRgb(hex);
    const f = (c) => Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt);
    return `rgb(${f(r)},${f(g)},${f(b)})`;
  }

  /* ------------------------------------------------------------------ */
  /* Themes                                                               */
  /* ------------------------------------------------------------------ */
  const THEMES = {
    midnight: {
      name: 'Midnight Snow',
      sky: ['#040917', '#0d1f4c', '#2b4c8c'], horizon: '#7fa6ff',
      hillFar: '#16274d', hillMid: ['#7088b8', '#223660'], ground: ['#f2f7ff', '#aebfe0'],
      title: ['#fff7dc', '#f4cf6e', '#c08a2c'], titleGlow: 'rgba(255,196,90,0.55)',
      text: '#f7f0e2', accent: '#f4cf6e',
      lights: ['#ffd98a', '#ff6b6b', '#7fd1ff', '#9dff9d', '#ffb3f0'],
      ornaments: ['#d92b3a', '#f0c24b', '#2c7be5', '#d9dbe6'],
      tree: ['#36955a', '#1a5c3d', '#0b3324'],
      gifts: [['#c62a3a', '#f4cf6e'], ['#1f5fae', '#f4f4f4'], ['#f4cf6e', '#c62a3a'], ['#2f8a57', '#f4f4f4']],
      bokeh: ['#ffd98a', '#7fd1ff', '#ffffff'], aurora: null, moon: true,
      pt: { body: ['#6dffb0', '#2fd47f', '#c8ffe2', '#ffd98a'], ribbon: ['#ffe6a8', '#ffffff'], glow: '#3fe08f' },
    },
    crimson: {
      name: 'Crimson & Gold',
      sky: ['#14020a', '#430a17', '#80202c'], horizon: '#ffb070',
      hillFar: '#3a0c16', hillMid: ['#c39a9c', '#5a1d29'], ground: ['#fff5f0', '#e2c6c2'],
      title: ['#fff4d0', '#f2c95e', '#b27b1f'], titleGlow: 'rgba(255,190,80,0.6)',
      text: '#fff2e4', accent: '#f2c95e',
      lights: ['#ffd27a', '#fff0c2', '#ffb347', '#ffe39a'],
      ornaments: ['#f2c95e', '#f6f1ea', '#c9a227', '#e23b4a'],
      tree: ['#2f8250', '#175436', '#0a2e1f'],
      gifts: [['#f2c95e', '#8b0f22'], ['#f6f1ea', '#c62a3a'], ['#1e6b45', '#f2c95e'], ['#8b0f22', '#f2c95e']],
      bokeh: ['#ffd27a', '#ffb347', '#fff0c2'], aurora: null, moon: true,
      pt: { body: ['#ffc861', '#ff9a3c', '#fff0c8', '#ff5a5a'], ribbon: ['#fff6dc', '#ffd27a'], glow: '#ffb347' },
    },
    aurora: {
      name: 'Northern Lights',
      sky: ['#01040c', '#052234', '#0e4656'], horizon: '#59ffd0',
      hillFar: '#0a2230', hillMid: ['#79a9b8', '#1d4556'], ground: ['#f2fcff', '#b2d3df'],
      title: ['#ffffff', '#c6f8ff', '#6fd3e6'], titleGlow: 'rgba(120,240,255,0.55)',
      text: '#effbff', accent: '#a6f3ff',
      lights: ['#c6f8ff', '#ffffff', '#a6ffcf', '#c9b8ff'],
      ornaments: ['#c4ccdc', '#5fc8de', '#f2f6fb', '#7a5cff'],
      tree: ['#2f8267', '#165446', '#08302a'],
      gifts: [['#e9f3f7', '#5fc8de'], ['#3a5ba8', '#e9f3f7'], ['#7a5cff', '#ffffff'], ['#5fc8de', '#ffffff']],
      bokeh: ['#c6f8ff', '#a6ffcf', '#ffffff'], aurora: [[70, 255, 170], [130, 120, 255], [0, 220, 255]], moon: false,
      pt: { body: ['#5effd6', '#3fc8ff', '#dcfff6', '#a88bff'], ribbon: ['#ffffff', '#c9b8ff'], glow: '#3fe8d0' },
    },
    plum: {
      name: 'Sugarplum',
      sky: ['#10051a', '#3a1146', '#7e3665'], horizon: '#ff9bc8',
      hillFar: '#2c0f36', hillMid: ['#bb98bd', '#4a2051'], ground: ['#fff4fb', '#e2c4da'],
      title: ['#fff2ea', '#f7c4a9', '#cf877a'], titleGlow: 'rgba(255,165,160,0.55)',
      text: '#fff1f6', accent: '#f7c4a9',
      lights: ['#ffd1e8', '#ffe9b8', '#ffffff', '#f6a6c8'],
      ornaments: ['#f7c4a9', '#e85d9a', '#f6eef6', '#b48ae0'],
      tree: ['#328365', '#1a5245', '#0d2f2a'],
      gifts: [['#e85d9a', '#ffe9b8'], ['#f7c4a9', '#7e3665'], ['#f6eef6', '#e85d9a'], ['#b48ae0', '#ffe9b8']],
      bokeh: ['#ffd1e8', '#ffe9b8', '#f6a6c8'], aurora: null, moon: true,
      pt: { body: ['#ff8fca', '#ffb8dc', '#fff0f6', '#ffd89a'], ribbon: ['#ffffff', '#ffe2a8'], glow: '#ff7fbf' },
    },
  };

  /* ------------------------------------------------------------------ */
  /* Sprites                                                              */
  /* ------------------------------------------------------------------ */
  const sprites = new Map();
  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    return c;
  }
  function cached(key, fn) {
    let c = sprites.get(key);
    if (!c) { c = fn(); sprites.set(key, c); }
    return c;
  }
  function radialSprite(key, stops, S = 128) {
    return cached(key, () => {
      const c = makeCanvas(S, S), x = c.getContext('2d');
      const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
      for (const [o, col] of stops) g.addColorStop(o, col);
      x.fillStyle = g;
      x.fillRect(0, 0, S, S);
      return c;
    });
  }
  const lightSprite = (hex) => radialSprite('L' + hex, [[0, 'rgba(255,255,255,1)'], [0.06, rgba(hex, 1)], [0.16, rgba(hex, 0.55)], [0.42, rgba(hex, 0.13)], [1, rgba(hex, 0)]]);
  const softSprite = (hex) => radialSprite('S' + hex, [[0, rgba(hex, 1)], [0.4, rgba(hex, 0.45)], [1, rgba(hex, 0)]]);
  const snowSprite = () => radialSprite('snow', [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.85)'], [1, 'rgba(255,255,255,0)']], 64);
  const dotSprite = (hex) => radialSprite('D' + hex, [[0, 'rgba(255,255,255,1)'], [0.1, rgba(hex, 1)], [0.26, rgba(hex, 0.45)], [0.55, rgba(hex, 0.09)], [1, rgba(hex, 0)]], 64);
  const bokehSprite = (hex) => radialSprite('B' + hex, [[0, rgba(hex, 0.32)], [0.72, rgba(hex, 0.26)], [0.88, rgba(hex, 0.42)], [1, rgba(hex, 0)]]);
  function flareSprite() {
    return cached('flare', () => {
      const S = 128, c = makeCanvas(S, S), x = c.getContext('2d');
      const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.22);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, S, S);
      x.translate(S / 2, S / 2);
      for (let r = 0; r < 2; r++) {
        const lg = x.createLinearGradient(-S / 2, 0, S / 2, 0);
        lg.addColorStop(0, 'rgba(255,255,255,0)');
        lg.addColorStop(0.5, 'rgba(255,255,255,1)');
        lg.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = lg;
        x.beginPath();
        x.moveTo(-S / 2, 0); x.lineTo(0, -S * 0.03); x.lineTo(S / 2, 0); x.lineTo(0, S * 0.03);
        x.closePath();
        x.fill();
        x.rotate(Math.PI / 2);
      }
      return c;
    });
  }
  // Blurred cone silhouette (drawn at 1120 x 1190 tree units: top 120 above the tip, 80 below the base).
  function coneShadeSprite(hex) {
    return cached('C' + hex, () => {
      // Drawn tiny, then upscaled twice: bilinear smoothing gives soft edges
      // in every browser (ctx.filter blur isn't available everywhere).
      const Wd = 28, Ht = 30, small = makeCanvas(Wd, Ht), x = small.getContext('2d');
      const k = Wd / 1120, tipY = 120 * k, baseY = (120 + 990) * k;
      x.fillStyle = hex;
      x.beginPath();
      x.moveTo(Wd / 2, tipY);
      x.lineTo(Wd / 2 + 400 * k, baseY);
      x.quadraticCurveTo(Wd / 2, baseY + 40 * k, Wd / 2 - 400 * k, baseY);
      x.closePath();
      x.fill();
      const mid = makeCanvas(Wd * 3, Ht * 3), mx = mid.getContext('2d');
      mx.imageSmoothingQuality = 'high';
      mx.drawImage(small, 0, 0, Wd * 3, Ht * 3);
      const c = makeCanvas(Wd * 10, Ht * 10), cx = c.getContext('2d');
      cx.imageSmoothingQuality = 'high';
      cx.drawImage(mid, 0, 0, Wd * 10, Ht * 10);
      return c;
    });
  }
  function ornamentSprite(hex) {
    return cached('O' + hex, () => {
      const S = 128, c = makeCanvas(S, S), x = c.getContext('2d');
      const g = x.createRadialGradient(S * 0.36, S * 0.34, S * 0.02, S / 2, S / 2, S / 2);
      g.addColorStop(0, shade(hex, 0.75));
      g.addColorStop(0.22, shade(hex, 0.15));
      g.addColorStop(0.7, shade(hex, -0.35));
      g.addColorStop(1, shade(hex, -0.65));
      x.fillStyle = g;
      x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 1, 0, TAU); x.fill();
      // rim light
      x.strokeStyle = 'rgba(255,255,255,0.18)';
      x.lineWidth = S * 0.03;
      x.beginPath(); x.arc(S / 2, S / 2, S / 2 - S * 0.06, 0.15 * Math.PI, 0.65 * Math.PI); x.stroke();
      // specular
      const sg = x.createRadialGradient(S * 0.34, S * 0.3, 0, S * 0.34, S * 0.3, S * 0.16);
      sg.addColorStop(0, 'rgba(255,255,255,0.95)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = sg;
      x.fillRect(0, 0, S, S);
      return c;
    });
  }

  /* ------------------------------------------------------------------ */
  /* Layout & world                                                       */
  /* ------------------------------------------------------------------ */
  function computeLayout(W, H) {
    const ar = W / H, s = Math.min(W, H) / 1080;
    if (ar > 1.25) {
      return {
        kind: 'land', s, horizon: H * 0.72, groundBase: H * 0.875,
        tree: { x: W * 0.225, h: H * 0.64 },
        text: { x: W * 0.655, top: H * 0.08, bottom: H * 0.92, w: W * 0.52 },
        moon: { x: W * 0.075, y: H * 0.15, r: H * 0.042 },
        village: [[W * 0.42, W * 0.98]],
        shoot: { ax: W * 0.5, ay: H * 0.05, bx: W * 0.31, by: H * 0.15 },
      };
    }
    const port = ar < 0.8;
    return {
      kind: port ? 'port' : 'square', s,
      horizon: H * (port ? 0.79 : 0.8), groundBase: H * (port ? 0.915 : 0.935),
      tree: { x: W * 0.5, h: H * (port ? 0.37 : 0.4) },
      text: { x: W * 0.5, top: H * (port ? 0.065 : 0.055), bottom: H * (port ? 0.49 : 0.475), w: W * 0.86 },
      moon: { x: W * 0.84, y: H * (port ? 0.6 : 0.6), r: W * (port ? 0.04 : 0.035) },
      village: [[W * 0.01, W * 0.3], [W * 0.7, W * 0.99]],
      shoot: port ? { ax: W * 0.08, ay: H * 0.53, bx: W * 0.3, by: H * 0.6 } : { ax: W * 0.06, ay: H * 0.55, bx: W * 0.27, by: H * 0.64 },
    };
  }

  function buildTree(R) {
    const N = 5, tiers = [], lights = [], ornaments = [];
    for (let i = 0; i < N; i++) {
      const ay = -1000 + i * 150, by = -745 + i * 172, w = 150 + i * 66;
      const k = 3 + i, seg = (2 * w) / k, dip = seg * 0.26;
      const path = new Path2D(), edge = new Path2D();
      path.moveTo(0, ay);
      path.quadraticCurveTo(w * 0.34, ay + (by - ay) * 0.58, w, by);
      edge.moveTo(w, by);
      const tips = [];
      for (let j = 0; j < k; j++) {
        const x1 = w - seg * j, x2 = x1 - seg, cx = (x1 + x2) / 2;
        path.quadraticCurveTo(cx, by + dip, x2, by);
        edge.quadraticCurveTo(cx, by + dip, x2, by);
        tips.push({ x: cx, y: by + dip * 0.5 });
      }
      path.quadraticCurveTo(-w * 0.34, ay + (by - ay) * 0.58, 0, ay);
      path.closePath();
      tiers.push({ ay, by, w, path, edge, tips, dip });
    }
    const edgeAt = (tier, f) => tier.w * Math.pow(f, 1.35);
    // Lights: a swooping garland across each tier
    let idx = 0;
    const total = tiers.reduce((a, _, i) => a + 5 + 2 * i, 0);
    tiers.forEach((tier, i) => {
      const n = 5 + 2 * i, H = tier.by - tier.ay;
      const f0 = i === 0 ? 0.45 : 0.56;
      const e = edgeAt(tier, f0) * 1.02, y0 = tier.ay + H * f0, sag = H * 0.27;
      for (let m = 0; m < n; m++) {
        let u = (m + 0.5) / n;
        if (i % 2) u = 1 - u;
        const x = (-1 + 2 * u) * e * 0.94;
        const y = y0 + sag * (1 - Math.pow(x / e, 2));
        lights.push({ x, y, on: 3.6 + (idx / total) * 1.5, sp: 1.5 + R() * 2.5, ph: R() * TAU, idx, col: idx });
        idx++;
      }
    });
    // Ornaments: some hanging from branch tips, some nestled in the tree
    let oi = 0;
    tiers.forEach((tier, i) => {
      tier.tips.forEach((tip, j) => {
        if (i === N - 1) return; // bottom tier would dangle onto the snow
        if (i === 0 && (j === 0 || j === tier.tips.length - 1)) return;
        if (R() < 0.45) return;
        const r = 22 + R() * 9;
        ornaments.push({ x: tip.x, y: tip.y + tier.dip * 0.4 + r * 1.05, r, hang: true, anchorY: tip.y + tier.dip * 0.35, c: oi++ });
      });
      const nIn = 1 + Math.floor(i / 2);
      for (let q = 0; q < nIn; q++) {
        const f = 0.62 + R() * 0.22, H = tier.by - tier.ay;
        const x = (R() * 2 - 1) * edgeAt(tier, f) * 0.72;
        ornaments.push({ x, y: tier.ay + H * f, r: 20 + R() * 8, hang: false, c: oi++ });
      }
    });
    ornaments.forEach((o, n) => { o.on = 3.2 + (n / ornaments.length) * 1.3 + R() * 0.15; });
    return { tiers, lights, ornaments };
  }

  // A 3D cone of glowing particles: body dots, two spiral light ribbons,
  // twinkling bulbs, rising motes, a swirling base ring and a particle star.
  // Units match the classic tree (1000 = tree height, base at y = 0).
  function buildParticleTree(R) {
    const base = 50, ht = 940, R0 = 430;
    const coneR = (h) => R0 * Math.pow(Math.max(0, 1 - h), 1.08);
    const pick = () => { const x = R(); return x < 0.5 ? 0 : x < 0.78 ? 1 : x < 0.92 ? 2 : 3; };

    const body = [];
    for (let i = 0; i < 1350; i++) {
      const h = 1 - Math.sqrt(R()); // denser at the wide bottom, like the cone's surface
      const inner = R() < 0.16;
      body.push({
        h, a: R() * TAU,
        rr: inner ? 0.2 + R() * 0.65 : 0.9 + R() * 0.14,
        sz: inner ? 0.75 + R() * 0.4 : 0.8 + Math.pow(R(), 3) * 1.5,
        al: inner ? 0.5 : 0.65 + R() * 0.35,
        c: pick(), sp: 1 + R() * 3, ph: R() * TAU,
        d0: 0.8 + h * 1.6 + R() * 0.5, // assembles from the bottom up
        spin: 2.4 + R() * 2.8, fr: 280 + R() * 560, dy: 140 + R() * 420,
      });
    }

    const ribbon = [];
    const turns = 4.5, per = 430;
    for (let k = 0; k < 2; k++) {
      for (let i = 0; i < per; i++) {
        const u = i / (per - 1);
        ribbon.push({ k, u, h: u * 0.965, a: u * TAU * turns + k * Math.PI + (R() - 0.5) * 0.04, rr: 1.07 + (R() - 0.5) * 0.04, jy: (R() - 0.5) * 9, sz: 0.85 + R() * 0.45 });
      }
    }

    const lights = [];
    for (let i = 0; i < 110; i++) {
      const h = 0.03 + (1 - Math.sqrt(R())) * 0.9;
      lights.push({ h, a: R() * TAU, rr: 1.0 + R() * 0.05, c: i, sp: 1.5 + R() * 3, ph: R() * TAU, on: 3.6 + h * 1.5 + R() * 0.12 });
    }

    const motes = [];
    for (let i = 0; i < 70; i++) {
      motes.push({ h: R() * 0.85, a: R() * TAU, per: 3 + R() * 4, ph: R(), rise: 160 + R() * 260, drift: (R() - 0.5) * 1.4, sz: 0.6 + R() * 0.8, c: Math.floor(R() * 3) });
    }

    const ring = [];
    for (let i = 0; i < 170; i++) {
      ring.push({ a: R() * TAU, rr: 1.02 + Math.pow(R(), 1.6) * 0.34, sz: 0.5 + R() * 0.7, sp: 1 + R() * 2, ph: R() * TAU, c: Math.floor(R() * 3) });
    }

    const star = [];
    const SR = 64, sr = 27, V = [];
    for (let i = 0; i < 10; i++) { const r = i % 2 ? sr : SR, a = -Math.PI / 2 + (i * Math.PI) / 5; V.push([Math.cos(a) * r, Math.sin(a) * r]); }
    for (let i = 0; i < 10; i++) {
      const [x1, y1] = V[i], [x2, y2] = V[(i + 1) % 10];
      for (let j = 0; j < 9; j++) {
        const f = j / 9, fa = R() * TAU, fd = 160 + R() * 260;
        star.push({ x: x1 + (x2 - x1) * f, y: y1 + (y2 - y1) * f, fx: Math.cos(fa) * fd, fy: Math.sin(fa) * fd, ph: R() * TAU, inner: false });
      }
    }
    for (let i = 0; i < 34; i++) {
      const a = R() * TAU, r = Math.sqrt(R()) * sr * 0.95, fa = R() * TAU, fd = 160 + R() * 260;
      star.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, fx: Math.cos(fa) * fd, fy: Math.sin(fa) * fd, ph: R() * TAU, inner: true });
    }

    return { base, ht, R0, coneR, body, ribbon, lights, motes, ring, star, top: -(base + ht) };
  }

  const worlds = new Map();
  function getWorld(W, H, key) {
    const k = W + 'x' + H + ':' + key;
    let w = worlds.get(k);
    if (!w) {
      w = buildWorld(W, H, key);
      worlds.clear();
      worlds.set(k, w);
    }
    return w;
  }

  function buildWorld(W, H, key) {
    const th = THEMES[key];
    const L = computeLayout(W, H);
    const s = L.s;
    const R = rng(20261225);
    const w = { W, H, th, L, s, key };
    const area = (W * H) / (1920 * 1080);

    w.stars = [];
    const nStars = Math.round(260 * area);
    for (let i = 0; i < nStars; i++) {
      w.stars.push({
        x: R() * W, y: Math.pow(R(), 1.25) * L.horizon * 0.95,
        r: (0.7 + Math.pow(R(), 5) * 2.8) * s, a: 0.35 + R() * 0.65,
        sp: 0.6 + R() * 2.4, ph: R() * TAU, warm: R() < 0.15,
      });
    }

    const hill = (base, amp, f1, f2, p1, p2) => {
      const fn = (x) => base + amp * (0.62 * Math.sin((x / W) * f1 * TAU + p1) + 0.38 * Math.sin((x / W) * f2 * TAU + p2));
      const path = new Path2D();
      path.moveTo(-60, H + 10);
      for (let x = -60; x <= W + 60; x += 8 * s) path.lineTo(x, fn(x));
      path.lineTo(W + 60, H + 10);
      path.closePath();
      return { fn, path, base, amp };
    };
    w.far = hill(L.horizon - 0.055 * H, 0.035 * H, 1.4, 3.3, 0.6, 2.1);
    w.mid = hill(L.horizon + 0.012 * H, 0.022 * H, 0.8, 2.2, 2.4, 0.3);
    w.ground = hill(L.groundBase, 0.016 * H, 0.7, 1.9, 4.0, 1.2);
    w.treeX = L.tree.x;
    w.treeY = w.ground.fn(L.tree.x) + 6 * s;
    w.treeScale = L.tree.h / 1000;

    // distant pine silhouettes
    w.pines = new Path2D();
    const nP = Math.round(70 * (W / 1920));
    for (let i = 0; i < nP; i++) {
      const x = R() * W, y = w.far.fn(x) + 3 * s, h = (12 + R() * 30) * s * 1.3;
      w.pines.moveTo(x, y - h);
      w.pines.lineTo(x + h * 0.32, y);
      w.pines.lineTo(x - h * 0.32, y);
      w.pines.closePath();
    }

    // little village with lit windows
    w.houses = [];
    for (const [a, b] of L.village) {
      const n = Math.max(2, Math.round(((b - a) / W) * 10));
      for (let i = 0; i < n; i++) {
        const x = a + ((b - a) * (i + 0.2 + R() * 0.6)) / n;
        const hw = (26 + R() * 18) * s;
        w.houses.push({ x, y: w.mid.fn(x) + 4 * s, w: hw, h: hw * (0.68 + R() * 0.25), chim: R() < 0.55, ph: R() * TAU });
      }
    }

    w.tree = buildTree(R);
    w.ptree = buildParticleTree(rng(1225)); // own seed so the classic scene is unchanged

    w.snow = [[], [], []];
    const layers = [
      { n: 150, sz: [0.9, 2.0], sp: [26, 48], sw: 10, a: 0.55 },
      { n: 85, sz: [2.0, 3.6], sp: [52, 88], sw: 22, a: 0.85 },
      { n: 18, sz: [6, 11], sp: [105, 160], sw: 40, a: 0.5 },
    ];
    layers.forEach((Ly, li) => {
      const n = Math.round(Ly.n * area);
      for (let i = 0; i < n; i++) {
        w.snow[li].push({
          x: R() * W, y: R() * H, r: (Ly.sz[0] + R() * (Ly.sz[1] - Ly.sz[0])) * s,
          v: (Ly.sp[0] + R() * (Ly.sp[1] - Ly.sp[0])) * s, sw: Ly.sw * s * (0.5 + R()),
          f: 0.3 + R() * 0.9, ph: R() * TAU, a: Ly.a * (0.6 + R() * 0.4),
        });
      }
    });

    w.bokeh = [];
    for (let i = 0; i < 16; i++) {
      w.bokeh.push({ x: R() * W, y: R() * H, r: (22 + R() * 60) * s, v: (6 + R() * 14) * s, ph: R() * TAU, col: th.bokeh[i % th.bokeh.length], a: 0.35 + R() * 0.5 });
    }

    w.glints = [];
    for (let i = 0; i < Math.round(70 * area); i++) {
      const x = R() * W, gy = w.ground.fn(x);
      w.glints.push({ x, y: gy + 6 * s + R() * (H - gy), ph: R() * TAU, sp: 0.8 + R() * 1.8, r: (10 + R() * 14) * s });
    }
    return w;
  }

  function ensureGrads(ctx, w) {
    if (w.gctx === ctx) return;
    w.gctx = ctx;
    const { W, H, th, L } = w;
    const g = {};
    g.sky = ctx.createLinearGradient(0, 0, 0, L.horizon + H * 0.06);
    g.sky.addColorStop(0, th.sky[0]);
    g.sky.addColorStop(0.55, th.sky[1]);
    g.sky.addColorStop(1, th.sky[2]);
    g.horizon = ctx.createLinearGradient(0, L.horizon - H * 0.3, 0, L.horizon + H * 0.05);
    g.horizon.addColorStop(0, rgba(th.horizon, 0));
    g.horizon.addColorStop(0.8, rgba(th.horizon, 0.16));
    g.horizon.addColorStop(1, rgba(th.horizon, 0));
    g.far = ctx.createLinearGradient(0, w.far.base - w.far.amp, 0, L.horizon + H * 0.05);
    g.far.addColorStop(0, shade(th.hillFar, 0.12));
    g.far.addColorStop(1, shade(th.hillFar, -0.3));
    g.pine = shade(th.hillFar, -0.32);
    g.mist = ctx.createLinearGradient(0, L.horizon - H * 0.06, 0, L.horizon + H * 0.03);
    g.mist.addColorStop(0, 'rgba(255,255,255,0)');
    g.mist.addColorStop(0.6, 'rgba(255,255,255,0.07)');
    g.mist.addColorStop(1, 'rgba(255,255,255,0)');
    g.mid = ctx.createLinearGradient(0, w.mid.base - w.mid.amp, 0, L.groundBase);
    g.mid.addColorStop(0, th.hillMid[0]);
    g.mid.addColorStop(1, th.hillMid[1]);
    g.ground = ctx.createLinearGradient(0, w.ground.base - w.ground.amp, 0, H);
    g.ground.addColorStop(0, th.ground[0]);
    g.ground.addColorStop(1, th.ground[1]);
    g.house = shade(th.hillMid[1], -0.55);
    g.roof = shade(th.ground[0], -0.04);
    // moonlit night variant, so the glowing particle tree has a dark stage
    g.midN = ctx.createLinearGradient(0, w.mid.base - w.mid.amp, 0, L.groundBase);
    g.midN.addColorStop(0, shade(th.hillMid[0], -0.5));
    g.midN.addColorStop(1, shade(th.hillMid[1], -0.35));
    g.groundN = ctx.createLinearGradient(0, w.ground.base - w.ground.amp, 0, H);
    g.groundN.addColorStop(0, shade(th.ground[1], -0.55));
    g.groundN.addColorStop(1, shade(th.ground[1], -0.8));
    g.roofN = shade(th.ground[1], -0.38);
    g.vignette = ctx.createRadialGradient(W / 2, H * 0.48, Math.min(W, H) * 0.32, W / 2, H / 2, Math.hypot(W, H) * 0.62);
    g.vignette.addColorStop(0, 'rgba(0,0,0,0)');
    g.vignette.addColorStop(1, 'rgba(0,0,0,0.55)');
    g.tier = w.tree.tiers.map((t) => {
      const gr = ctx.createLinearGradient(-t.w, 0, t.w, 0);
      gr.addColorStop(0, th.tree[0]);
      gr.addColorStop(0.5, th.tree[1]);
      gr.addColorStop(1, th.tree[2]);
      return gr;
    });
    g.tierShade = w.tree.tiers.map((t) => {
      const gr = ctx.createLinearGradient(0, t.ay, 0, t.by + t.dip);
      gr.addColorStop(0, 'rgba(255,255,255,0.06)');
      gr.addColorStop(0.55, 'rgba(0,0,0,0)');
      gr.addColorStop(1, 'rgba(0,0,0,0.32)');
      return gr;
    });
    g.trunk = ctx.createLinearGradient(-40, 0, 40, 0);
    g.trunk.addColorStop(0, '#6b4226');
    g.trunk.addColorStop(1, '#2e1a0e');
    g.star = ctx.createLinearGradient(0, -70, 0, 70);
    g.star.addColorStop(0, '#fff8d6');
    g.star.addColorStop(0.5, '#f7c948');
    g.star.addColorStop(1, '#c4851c');
    g.ray = ctx.createLinearGradient(0, 0, 520, 0);
    g.ray.addColorStop(0, rgba(th.accent, 0.9));
    g.ray.addColorStop(1, rgba(th.accent, 0));
    g.mound = ctx.createRadialGradient(0, 0, 10, 0, 0, 560);
    g.mound.addColorStop(0, th.ground[0]);
    g.mound.addColorStop(0.7, th.ground[0]);
    g.mound.addColorStop(1, rgba(th.ground[0].length === 7 ? th.ground[0] : '#ffffff', 0));
    g.scrim = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.scrim.addColorStop(0, 'rgba(0,0,0,0.42)');
    g.scrim.addColorStop(0.6, 'rgba(0,0,0,0.25)');
    g.scrim.addColorStop(1, 'rgba(0,0,0,0)');
    w.g = g;
  }

  /* ------------------------------------------------------------------ */
  /* Scene layers                                                         */
  /* ------------------------------------------------------------------ */
  function drawStars(ctx, w, t) {
    const s = w.s, white = lightSprite('#ffffff'), warm = lightSprite(w.th.accent);
    for (const st of w.stars) {
      const tw = 0.55 + 0.45 * Math.sin(t * st.sp + st.ph);
      const a = st.a * tw;
      if (st.r > 1.9 * s) {
        const d = st.r * 9;
        ctx.globalAlpha = a;
        ctx.drawImage(st.warm ? warm : white, st.x - d / 2, st.y - d / 2, d, d);
      } else {
        ctx.globalAlpha = a * 0.9;
        ctx.fillStyle = st.warm ? w.th.accent : '#ffffff';
        ctx.fillRect(st.x - st.r / 2, st.y - st.r / 2, st.r, st.r);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawAurora(ctx, w, t) {
    const { W, H, s, th } = w;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const step = 5 * s;
    for (let b = 0; b < 3; b++) {
      const [r, g, bl] = th.aurora[b];
      const baseY = H * (0.2 + b * 0.075), amp = H * (0.05 + b * 0.012), hgt = H * (0.26 - b * 0.04);
      const gr = ctx.createLinearGradient(0, baseY - amp - hgt, 0, baseY + amp);
      gr.addColorStop(0, `rgba(${r},${g},${bl},0)`);
      gr.addColorStop(0.7, `rgba(${r},${g},${bl},0.14)`);
      gr.addColorStop(0.93, `rgba(${r},${g},${bl},0.34)`);
      gr.addColorStop(1, `rgba(${r},${g},${bl},0)`);
      ctx.fillStyle = gr;
      for (let x = 0; x < W; x += step) {
        const xf = x / W;
        const yb = baseY + amp * Math.sin(xf * TAU * (1.05 + b * 0.35) + t * (0.22 + b * 0.08) + b * 2) + amp * 0.4 * Math.sin(xf * TAU * 3.1 - t * 0.35 + b);
        const hh = hgt * (0.5 + 0.5 * Math.sin(xf * 23 + t * 0.6 + b * 1.7)) * (0.6 + 0.4 * Math.sin(xf * 7 - t * 0.2));
        const al = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(xf * 41 + t * 0.9 + b * 3), 2);
        const env = Math.sin(Math.PI * clamp((xf - 0.02 * b) / 0.98, 0, 1));
        ctx.globalAlpha = al * env;
        ctx.fillRect(x, yb - hh, step + 1, hh + amp);
      }
    }
    ctx.restore();
  }

  function drawMoon(ctx, w, t) {
    const m = w.L.moon;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.33 + 0.03 * Math.sin(t * 0.8);
    const d = m.r * 11;
    ctx.drawImage(softSprite('#fff1cf'), m.x - d / 2, m.y - d / 2, d, d);
    ctx.restore();
    const g = ctx.createRadialGradient(m.x - m.r * 0.35, m.y - m.r * 0.35, m.r * 0.1, m.x, m.y, m.r);
    g.addColorStop(0, '#fffdf4');
    g.addColorStop(0.7, '#f1e9cf');
    g.addColorStop(1, '#d8cfae');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(150,140,110,0.14)';
    [[0.3, -0.2, 0.22], [-0.25, 0.3, 0.16], [0.15, 0.45, 0.1], [-0.4, -0.25, 0.12]].forEach(([dx, dy, r]) => {
      ctx.beginPath(); ctx.arc(m.x + dx * m.r, m.y + dy * m.r, r * m.r, 0, TAU); ctx.fill();
    });
  }

  function drawShootingStar(ctx, w, p) {
    const a = prog(p, 8.7, 9.6);
    if (a <= 0 || a >= 1) return;
    const S = w.L.shoot, s = w.s;
    const e = easeInOutSine(a);
    const hx = lerp(S.ax, S.bx, e), hy = lerp(S.ay, S.by, e);
    const dx = S.bx - S.ax, dy = S.by - S.ay, len = Math.hypot(dx, dy);
    const tail = len * 0.55 * Math.sin(Math.PI * a);
    const tx = hx - (dx / len) * tail, ty = hy - (dy / len) * tail;
    const g = ctx.createLinearGradient(hx, hy, tx, ty);
    g.addColorStop(0, `rgba(255,255,255,${0.95 * Math.sin(Math.PI * a)})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save();
    ctx.strokeStyle = g;
    ctx.lineWidth = 2.6 * s;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.sin(Math.PI * a);
    const d = 46 * s;
    ctx.drawImage(flareSprite(), hx - d / 2, hy - d / 2, d, d);
    ctx.restore();
  }

  function drawLandscape(ctx, w, t, night) {
    const g = w.g, s = w.s, { W, H, L } = w;
    ctx.fillStyle = g.far; ctx.fill(w.far.path);
    ctx.fillStyle = g.pine; ctx.fill(w.pines);
    ctx.fillStyle = g.mist; ctx.fillRect(0, L.horizon - H * 0.08, W, H * 0.12);
    ctx.fillStyle = night ? g.midN : g.mid; ctx.fill(w.mid.path);

    // village
    for (const hs of w.houses) {
      const { x, y, w: hw, h } = hs;
      if (hs.chim) { ctx.fillStyle = g.house; ctx.fillRect(x + hw * 0.18, y - h - hw * 0.42, hw * 0.13, hw * 0.3); }
      ctx.fillStyle = g.house;
      ctx.fillRect(x - hw / 2, y - h, hw, h + 4 * s);
      ctx.fillStyle = night ? g.roofN : g.roof;
      ctx.beginPath();
      ctx.moveTo(x - hw * 0.64, y - h + 2 * s);
      ctx.lineTo(x, y - h - hw * 0.52);
      ctx.lineTo(x + hw * 0.64, y - h + 2 * s);
      ctx.closePath();
      ctx.fill();
      const ww = hw * 0.22, flick = 0.85 + 0.15 * Math.sin(t * 3 + hs.ph) * Math.sin(t * 1.7 + hs.ph * 2);
      ctx.fillStyle = `rgba(255,205,120,${flick})`;
      ctx.fillRect(x - hw * 0.28, y - h * 0.68, ww, ww);
      ctx.fillRect(x + hw * 0.06, y - h * 0.68, ww, ww);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.55 * flick;
      const d = hw * 1.6;
      ctx.drawImage(softSprite('#ffc46b'), x - d / 2, y - h * 0.6 - d / 2, d, d);
      ctx.restore();
    }

    ctx.fillStyle = night ? g.groundN : g.ground; ctx.fill(w.ground.path);

    // snow glints
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const fl = flareSprite();
    for (const gl of w.glints) {
      const a = Math.pow(Math.max(0, Math.sin(t * gl.sp + gl.ph)), 14);
      if (a < 0.02) continue;
      ctx.globalAlpha = a * 0.9;
      ctx.drawImage(fl, gl.x - gl.r, gl.y - gl.r, gl.r * 2, gl.r * 2);
    }
    ctx.restore();
  }

  function star5(ctx, R0, r0) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? r0 : R0, a = -Math.PI / 2 + (i * Math.PI) / 5;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
  }

  function drawGift(ctx, x, wd, ht, cols, k) {
    if (k <= 0) return;
    const [body, ribbon] = cols;
    ctx.save();
    ctx.translate(x, 0);
    ctx.scale(k, k);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(0, 2, wd * 0.62, wd * 0.09, 0, 0, TAU); ctx.fill();
    const gb = ctx.createLinearGradient(0, -ht, 0, 0);
    gb.addColorStop(0, shade(body, 0.12));
    gb.addColorStop(1, shade(body, -0.3));
    ctx.fillStyle = gb;
    ctx.fillRect(-wd / 2, -ht, wd, ht);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(wd * 0.18, -ht, wd * 0.32, ht);
    const lid = ht * 0.2;
    ctx.fillStyle = shade(body, 0.05);
    ctx.fillRect(-wd * 0.54, -ht - lid * 0.35, wd * 1.08, lid);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(-wd * 0.54, -ht + lid * 0.55, wd * 1.08, lid * 0.12);
    ctx.fillStyle = ribbon;
    ctx.fillRect(-wd * 0.07, -ht - lid * 0.35, wd * 0.14, ht + lid * 0.35);
    // bow
    ctx.save();
    ctx.translate(0, -ht - lid * 0.35);
    ctx.fillStyle = ribbon;
    ctx.strokeStyle = shade(ribbon, -0.25);
    ctx.lineWidth = 3;
    for (const sg of [-1, 1]) {
      ctx.save();
      ctx.rotate(sg * 0.55);
      ctx.beginPath(); ctx.ellipse(sg * wd * 0.15, -wd * 0.06, wd * 0.17, wd * 0.09, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath(); ctx.arc(0, -wd * 0.02, wd * 0.06, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  function drawTree(ctx, w, t, p) {
    const T = w.tree, th = w.th, g = w.g;
    ctx.save();
    ctx.translate(w.treeX, w.treeY);
    ctx.scale(w.treeScale, w.treeScale);

    const lightsOn = prog(p, 3.6, 5.2);
    if (lightsOn > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.22 * lightsOn;
      ctx.drawImage(softSprite(th.lights[0]), -700, -900, 1400, 1100);
      ctx.restore();
    }

    // trunk
    const ta = easeOutCubic(prog(p, 1.0, 1.5));
    if (ta > 0) {
      ctx.globalAlpha = ta;
      ctx.fillStyle = g.trunk;
      ctx.fillRect(-38, -110, 76, 112);
      ctx.globalAlpha = 1;
    }

    // tiers, bottom to top
    const N = T.tiers.length;
    for (let i = N - 1; i >= 0; i--) {
      const tier = T.tiers[i];
      const st = 1.2 + (N - 1 - i) * 0.32;
      const a = prog(p, st, st + 0.95);
      if (a <= 0) continue;
      const k = easeOutBack(a);
      ctx.save();
      ctx.translate(0, tier.by);
      ctx.scale(k, k);
      ctx.translate(0, -tier.by);
      ctx.globalAlpha = Math.min(1, a * 3);
      ctx.fillStyle = g.tier[i];
      ctx.fill(tier.path);
      ctx.fillStyle = g.tierShade[i];
      ctx.fill(tier.path);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(236,244,255,0.95)';
      ctx.lineWidth = 13;
      ctx.stroke(tier.edge);
      ctx.translate(0, -4);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 5;
      ctx.stroke(tier.edge);
      ctx.restore();
    }

    // snow mound at the base
    const ma = prog(p, 1.0, 1.6);
    if (ma > 0) {
      ctx.save();
      ctx.globalAlpha = ma;
      ctx.scale(1, 0.09);
      ctx.fillStyle = g.mound;
      ctx.beginPath(); ctx.arc(0, 120, 560, 0, TAU); ctx.fill();
      ctx.restore();
    }

    // ornaments
    for (const o of T.ornaments) {
      const a = prog(p, o.on, o.on + 0.45);
      if (a <= 0) continue;
      const k = easeOutBack(a);
      const col = th.ornaments[o.c % th.ornaments.length];
      const sway = o.hang ? Math.sin(t * 1.3 + o.c) * 0.06 : 0;
      ctx.save();
      ctx.translate(o.x, o.hang ? o.anchorY : o.y - o.r);
      ctx.rotate(sway);
      const oy = o.hang ? o.y - o.anchorY : o.r;
      if (o.hang) {
        ctx.strokeStyle = 'rgba(240,210,140,0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, (oy - o.r) * k); ctx.stroke();
      }
      ctx.translate(0, oy);
      ctx.scale(k, k);
      ctx.fillStyle = '#d8b25a';
      ctx.fillRect(-o.r * 0.25, -o.r * 1.12, o.r * 0.5, o.r * 0.26);
      ctx.drawImage(ornamentSprite(col), -o.r, -o.r, o.r * 2, o.r * 2);
      ctx.restore();
    }

    // lights
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const l of T.lights) {
      const on = prog(p, l.on, l.on + 0.28);
      if (on <= 0) continue;
      const pop = 1 + 1.4 * Math.sin(Math.PI * on) * (on < 1 ? 1 : 0);
      const tw = 0.6 + 0.22 * Math.sin(t * l.sp + l.ph) + 0.18 * Math.sin(t * 3.1 - l.idx * 0.55);
      const col = th.lights[l.col % th.lights.length];
      const d = 92 * pop;
      ctx.globalAlpha = Math.min(1, on * 1.5) * tw;
      ctx.drawImage(lightSprite(col), l.x - d / 2, l.y - d / 2, d, d);
    }
    ctx.restore();

    // gifts
    const gifts = [
      { x: 245, w: 135, h: 165, c: 1, at: 2.75 },
      { x: -265, w: 175, h: 122, c: 0, at: 2.9 },
      { x: -415, w: 98, h: 72, c: 3, at: 3.1 },
      { x: 378, w: 108, h: 86, c: 2, at: 3.25 },
    ];
    for (const gf of gifts) {
      const a = prog(p, gf.at, gf.at + 0.5);
      drawGift(ctx, gf.x, gf.w, gf.h, th.gifts[gf.c % th.gifts.length], a > 0 ? easeOutBack(a) : 0);
    }

    // star
    const appear = prog(p, 2.5, 3.1);
    if (appear > 0) {
      const ign = prog(p, 5.0, 5.45);
      ctx.save();
      ctx.translate(0, -1012);
      if (ign > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.rotate(t * 0.12);
        ctx.fillStyle = g.ray;
        for (let r = 0; r < 12; r++) {
          const len = 380 + 140 * Math.sin(t * 1.3 + r * 1.7);
          ctx.globalAlpha = ign * (r % 2 ? 0.07 : 0.13);
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, -9); ctx.lineTo(len, 9); ctx.closePath(); ctx.fill();
          ctx.rotate(TAU / 12);
        }
        ctx.restore();
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.85 * ign;
        const d = 430 * (1 + 0.07 * Math.sin(t * 2.2));
        ctx.drawImage(lightSprite(th.accent), -d / 2, -d / 2, d, d);
        const b = prog(p, 5.0, 6.4);
        if (b > 0 && b < 1) {
          ctx.globalAlpha = (1 - b) * 0.8;
          ctx.strokeStyle = th.accent;
          ctx.lineWidth = 10 * (1 - b) + 1;
          ctx.beginPath(); ctx.arc(0, 0, 60 + easeOutCubic(b) * 640, 0, TAU); ctx.stroke();
        }
        ctx.restore();
      }
      const k = easeOutBack(appear);
      ctx.rotate(Math.sin(t * 1.1) * 0.05);
      ctx.scale(k, k);
      ctx.fillStyle = g.star;
      star5(ctx, 66, 28);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,248,214,0.8)';
      ctx.lineWidth = 3;
      ctx.stroke();
      if (ign < 1) {
        ctx.fillStyle = `rgba(20,14,0,${0.5 * (1 - ign)})`;
        star5(ctx, 66, 28);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawParticleTree(ctx, w, t, p) {
    const T = w.ptree, th = w.th, pal = th.pt, g = w.g;
    const rot = t * 0.42, tilt = 0.17, kp = 0.00025;
    const build = smooth(1.0, 4.0, p);
    const lightsOn = prog(p, 3.6, 5.2);
    ctx.save();
    ctx.translate(w.treeX, w.treeY);
    ctx.scale(w.treeScale, w.treeScale);

    // soft dark silhouette so the hills don't show through the glowing cone
    const shadeA = smooth(2.3, 4.4, p);
    if (shadeA > 0) {
      ctx.globalAlpha = 0.62 * shadeA;
      ctx.drawImage(coneShadeSprite(th.sky[0]), -560, T.top - 120, 1120, -T.top + 200);
    }
    ctx.globalCompositeOperation = 'lighter';

    // ambient glow behind the tree and a pool of light on the snow
    const glow = softSprite(pal.glow);
    ctx.globalAlpha = 0.08 + 0.12 * build + 0.08 * lightsOn;
    ctx.drawImage(glow, -760, -1080, 1520, 1180);
    ctx.save();
    ctx.scale(1, 0.17);
    ctx.globalAlpha = 0.55 * build;
    ctx.drawImage(glow, -760, -760, 1520, 1520);
    ctx.restore();

    // swirling ring of dust at the base
    const ringA = smooth(1.0, 2.8, p);
    if (ringA > 0) {
      const spr = pal.body.map(dotSprite);
      for (const q of T.ring) {
        const ang = q.a + rot * 0.55, sn = Math.sin(ang);
        const r = T.R0 * q.rr * (0.55 + 0.45 * ringA);
        const x = Math.cos(ang) * r, z = sn * r, df = 0.5 + 0.5 * sn;
        ctx.globalAlpha = ringA * (0.25 + 0.55 * df) * (0.6 + 0.4 * Math.sin(t * q.sp + q.ph));
        const d = q.sz * 20 * (0.8 + 0.4 * df);
        ctx.drawImage(spr[q.c], x * (1 + z * kp) - d / 2, -6 + z * tilt - d / 2, d, d);
      }
    }

    // body: particles spiral in from a wide vortex and settle onto the cone
    const bodySpr = pal.body.map(dotSprite);
    for (const q of T.body) {
      const pr = prog(p, q.d0, q.d0 + 1.3);
      if (pr <= 0) continue;
      const e = easeOutCubic(pr), ie = 1 - e;
      const ang = q.a + rot - ie * q.spin, sn = Math.sin(ang);
      const r = T.coneR(q.h) * q.rr * e + q.fr * ie;
      const x = Math.cos(ang) * r, z = sn * r;
      const y = -(T.base + q.h * T.ht) + ie * q.dy;
      const df = 0.5 + 0.5 * sn;
      const tw = 0.62 + 0.38 * Math.sin(t * q.sp + q.ph);
      // in flight the particles burn a little brighter, like sparks being drawn in
      ctx.globalAlpha = Math.min(1, Math.min(1, pr * 3) * q.al * tw * (0.22 + 0.78 * df) * (1 + 0.9 * ie));
      const d = q.sz * 21 * (0.78 + 0.44 * df) * (1 + 0.5 * ie);
      ctx.drawImage(bodySpr[q.c], x * (1 + z * kp) - d / 2, y + z * tilt - d / 2, d, d);
    }

    // two spiral ribbons draw themselves upward, then carry pulses of light
    const hu = easeInOutSine(prog(p, 2.8, 4.6));
    if (hu > 0) {
      const rs = pal.ribbon.map(dotSprite);
      for (const q of T.ribbon) {
        if (q.u > hu) continue;
        const ang = q.a + rot, sn = Math.sin(ang);
        const r = T.coneR(q.h) * q.rr + 12;
        const x = Math.cos(ang) * r, z = sn * r;
        const y = -(T.base + q.h * T.ht) + q.jy;
        const df = 0.5 + 0.5 * sn;
        const flow = 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(q.u * TAU * 5 - t * 2.6 + q.k * Math.PI), 3);
        const head = hu < 1 ? Math.exp(-(hu - q.u) * 70) : 0;
        ctx.globalAlpha = Math.min(1, (0.18 + 0.82 * df) * flow + head);
        const d = (q.sz * 19 + head * 46) * (0.75 + 0.5 * df);
        ctx.drawImage(rs[q.k % rs.length], x * (1 + z * kp) - d / 2, y + z * tilt - d / 2, d, d);
      }
    }

    // twinkling bulbs pop on from the bottom up
    if (lightsOn > 0) {
      for (const l of T.lights) {
        const on = prog(p, l.on, l.on + 0.28);
        if (on <= 0) continue;
        const ang = l.a + rot, sn = Math.sin(ang);
        const r = T.coneR(l.h) * l.rr;
        const x = Math.cos(ang) * r, z = sn * r;
        const y = -(T.base + l.h * T.ht);
        const df = 0.5 + 0.5 * sn;
        const pop = 1 + 1.3 * Math.sin(Math.PI * on) * (on < 1 ? 1 : 0);
        const tw = 0.55 + 0.25 * Math.sin(t * l.sp + l.ph) + 0.2 * Math.sin(t * 3.1 - l.c * 0.55);
        ctx.globalAlpha = Math.min(1, on * 1.5) * tw * (0.2 + 0.8 * df);
        const d = 66 * pop * (0.7 + 0.5 * df);
        ctx.drawImage(lightSprite(th.lights[l.c % th.lights.length]), x * (1 + z * kp) - d / 2, y + z * tilt - d / 2, d, d);
      }
    }

    // motes drifting up and away
    if (build > 0) {
      const ms = [pal.body[2], pal.ribbon[0], pal.body[0]].map(dotSprite);
      for (const m of T.motes) {
        const cyc = (t / m.per + m.ph) % 1;
        const ang = m.a + rot * 0.7 + cyc * m.drift, sn = Math.sin(ang);
        const r = T.coneR(m.h) * 1.1 + 20 + cyc * 70;
        const x = Math.cos(ang) * r, z = sn * r;
        const y = -(T.base + m.h * T.ht) - cyc * m.rise;
        ctx.globalAlpha = build * Math.sin(Math.PI * cyc) * (0.35 + 0.65 * (0.5 + 0.5 * sn));
        const d = m.sz * 22;
        ctx.drawImage(ms[m.c], x * (1 + z * kp) - d / 2, y + z * tilt - d / 2, d, d);
      }
    }

    // particle star: gathers above the tip, then ignites with rays and a burst
    const sa = prog(p, 3.9, 4.9);
    if (sa > 0) {
      const ign = prog(p, 5.0, 5.45);
      ctx.save();
      ctx.translate(0, T.top - 38);
      if (ign > 0) {
        ctx.save();
        ctx.rotate(t * 0.12);
        ctx.fillStyle = g.ray;
        for (let r = 0; r < 12; r++) {
          const len = 380 + 140 * Math.sin(t * 1.3 + r * 1.7);
          ctx.globalAlpha = ign * (r % 2 ? 0.06 : 0.12);
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, -9); ctx.lineTo(len, 9); ctx.closePath(); ctx.fill();
          ctx.rotate(TAU / 12);
        }
        ctx.restore();
        const b = prog(p, 5.0, 6.4);
        if (b > 0 && b < 1) {
          ctx.globalAlpha = (1 - b) * 0.8;
          ctx.strokeStyle = th.accent;
          ctx.lineWidth = 10 * (1 - b) + 1;
          ctx.beginPath(); ctx.arc(0, 0, 60 + easeOutCubic(b) * 640, 0, TAU); ctx.stroke();
        }
      }
      const core = 0.35 + 0.65 * ign;
      ctx.globalAlpha = Math.min(1, sa * 2) * 0.85 * core;
      const gd = 380 * (0.45 + 0.55 * ign) * (1 + 0.07 * Math.sin(t * 2.2));
      ctx.drawImage(lightSprite(th.accent), -gd / 2, -gd / 2, gd, gd);
      const e = easeOutCubic(sa);
      const sx = Math.cos(Math.sin(t * 0.8) * 0.6); // gentle 3D sway
      const sAcc = dotSprite(th.accent), sW = dotSprite('#ffffff');
      for (const q of T.star) {
        const x = lerp(q.fx, q.x, e) * sx, y = lerp(q.fy, q.y, e);
        ctx.globalAlpha = Math.min(1, sa * 2) * (q.inner ? 0.55 : 1) * (0.5 + 0.5 * core) * (0.8 + 0.2 * Math.sin(t * 4 + q.ph));
        const d = (q.inner ? 18 : 24) * (1 + 0.25 * ign);
        ctx.drawImage(q.inner ? sAcc : sW, x - d / 2, y - d / 2, d, d);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawSnowLayer(ctx, w, t, li) {
    const flakes = w.snow[li], spr = snowSprite(), { W, H, s } = w;
    const m = 30 * s, span = H + 2 * m;
    const k = li === 2 ? 2.4 : 1.7;
    for (const f of flakes) {
      const y = ((f.y + f.v * t) % span) - m;
      let x = (f.x + Math.sin(t * f.f + f.ph) * f.sw + t * 9 * s * (li + 1)) % W;
      if (x < 0) x += W;
      ctx.globalAlpha = f.a;
      const d = f.r * 2 * k;
      ctx.drawImage(spr, x - d / 2, y - d / 2, d, d);
    }
    ctx.globalAlpha = 1;
  }

  function drawBokeh(ctx, w, t, fade) {
    const { W, H } = w;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of w.bokeh) {
      const span = H + 2 * b.r;
      let y = (b.y - b.v * t) % span;
      if (y < 0) y += span;
      y -= b.r;
      const x = b.x + Math.sin(t * 0.3 + b.ph) * 30 * w.s;
      ctx.globalAlpha = b.a * (0.6 + 0.4 * Math.sin(t * 0.7 + b.ph)) * fade;
      ctx.drawImage(bokehSprite(b.col), x - b.r, y - b.r, b.r * 2, b.r * 2);
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------------ */
  /* Typography                                                           */
  /* ------------------------------------------------------------------ */
  const SCRIPT = '"Great Vibes", "Snell Roundhand", "Brush Script MT", cursive';
  const SERIF = '"Cormorant Garamond", "Cormorant", Georgia, "Times New Roman", serif';
  const textCache = new Map();
  let fontEpoch = 0;
  const measureCtx = makeCanvas(4, 4).getContext('2d');

  function scriptCanvas(text, size, th, tag) {
    const key = tag + '|' + text + '|' + Math.round(size) + '|' + th.name + '|' + fontEpoch;
    let c = textCache.get(key);
    if (c) return c;
    if (textCache.size > 40) textCache.clear();
    const font = `${size}px ${SCRIPT}`;
    measureCtx.font = font;
    measureCtx.textAlign = 'left';
    const mt = measureCtx.measureText(text || ' ');
    const left = Math.max(0, mt.actualBoundingBoxLeft || 0);
    const right = mt.actualBoundingBoxRight || mt.width;
    const asc = mt.actualBoundingBoxAscent || size * 0.8;
    const desc = mt.actualBoundingBoxDescent || size * 0.3;
    const pad = Math.ceil(size * 0.32);
    const cw = Math.ceil(left + right + pad * 2), ch = Math.ceil(asc + desc + pad * 2);
    const cv = makeCanvas(cw, ch), x = cv.getContext('2d');
    x.font = font;
    x.textBaseline = 'alphabetic';
    const ox = pad + left, oy = pad + asc;
    const gr = x.createLinearGradient(0, oy - asc, 0, oy + desc);
    gr.addColorStop(0, th.title[0]);
    gr.addColorStop(0.45, th.title[1]);
    gr.addColorStop(1, th.title[2]);
    x.fillStyle = gr;
    x.shadowColor = th.titleGlow;
    x.shadowBlur = size * 0.2;
    x.fillText(text, ox, oy);
    x.shadowColor = 'rgba(0,0,0,0.35)';
    x.shadowBlur = size * 0.04;
    x.shadowOffsetY = size * 0.02;
    x.fillText(text, ox, oy);
    c = { cv, work: makeCanvas(cw, ch), ox, oy, inkL: ox - left, inkR: ox + right, cx: ox + (right - left) / 2 };
    textCache.set(key, c);
    return c;
  }

  // Draws cached script text with a soft left-to-right "writing" reveal and an optional shimmer sweep.
  function drawReveal(ctx, res, X, Y, reveal, shimmer, alpha) {
    const { cv, work } = res;
    const wx = work.getContext('2d');
    const cw = cv.width, ch = cv.height;
    wx.globalCompositeOperation = 'source-over';
    wx.clearRect(0, 0, cw, ch);
    wx.drawImage(cv, 0, 0);
    if (shimmer >= 0 && shimmer <= 1) {
      wx.globalCompositeOperation = 'source-atop';
      const bx = -ch + shimmer * (cw + ch * 2);
      const gr = wx.createLinearGradient(bx - ch * 0.5, 0, bx + ch * 0.5, ch);
      gr.addColorStop(0, 'rgba(255,255,255,0)');
      gr.addColorStop(0.5, 'rgba(255,255,255,0.7)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      wx.fillStyle = gr;
      wx.fillRect(0, 0, cw, ch);
    }
    const feather = ch * 0.45;
    const rx = res.inkL - 2 + reveal * (res.inkR - res.inkL + feather + 4);
    if (reveal < 1) {
      wx.globalCompositeOperation = 'destination-in';
      const gr = wx.createLinearGradient(rx - feather, 0, rx, 0);
      gr.addColorStop(0, 'rgba(0,0,0,1)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      wx.fillStyle = gr;
      wx.fillRect(0, 0, cw, ch);
    }
    wx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha;
    ctx.drawImage(work, X - res.cx, Y - res.oy);
    ctx.globalAlpha = 1;
  }

  function revealSparkles(ctx, res, X, Y, size, p, p0, p1, s) {
    const N = 34, life = 0.9, fl = flareSprite();
    const left = X - res.cx + res.inkL, width = res.inkR - res.inkL;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < N; k++) {
      const b = k / (N - 1);
      const tb = p0 + easeInOutSine(b) * 0 + b * (p1 - p0);
      if (p < tb || p > tb + life) continue;
      const age = (p - tb) / life;
      const ex = left + easeInOutSine(b) * width;
      const x = ex + (hash(k) - 0.5) * size * 0.25 + age * size * 0.15;
      const y = Y - size * 0.35 + (hash(k + 9) - 0.5) * size * 0.8 - age * size * 0.3;
      const d = (14 + hash(k + 3) * 26) * s * (1 - age * 0.6);
      ctx.globalAlpha = (1 - age) * 0.95;
      ctx.drawImage(fl, x - d / 2, y - d / 2, d, d);
    }
    ctx.restore();
  }

  function wrap(font, text, maxW) {
    measureCtx.font = font;
    const out = [];
    for (const para of String(text || '').split(/\n/)) {
      const words = para.split(/\s+/).filter(Boolean);
      if (!words.length) { if (out.length) out.push(''); continue; }
      let line = '';
      for (const wd of words) {
        const test = line ? line + ' ' + wd : wd;
        if (measureCtx.measureText(test).width > maxW && line) { out.push(line); line = wd; } else line = test;
      }
      out.push(line);
    }
    while (out.length && out[out.length - 1] === '') out.pop();
    return out;
  }

  function computeTextLayout(w, st) {
    const L = w.L, R = L.text, s = w.s;
    const key = [w.W, w.H, st.title, st.tagline, st.to, st.message, st.signoff, st.from, !!st.photo, fontEpoch].join('\u0001');
    if (w.textLayout && w.textLayout.key === key) return w.textLayout;
    const regionH = R.bottom - R.top;
    const title = st.title || 'Merry Christmas';
    measureCtx.font = `100px ${SCRIPT}`;
    const tw = measureCtx.measureText(title).width / 100;
    let titleSize = ({ land: 170, port: 160, square: 132 })[L.kind] * s;
    if (tw * titleSize > R.w * 0.96) titleSize = (R.w * 0.96) / tw;
    let msgSize = ({ land: 46, port: 48, square: 40 })[L.kind] * s;

    const build = (TS, MS) => {
      const tagSize = Math.max(TS * 0.24, 26 * s);
      const fonts = {
        tag: `italic 500 ${tagSize}px ${SERIF}`,
        greet: `italic 600 ${MS * 1.14}px ${SERIF}`,
        msg: `500 ${MS}px ${SERIF}`,
        pre: `italic 500 ${MS * 0.9}px ${SERIF}`,
      };
      const lines = wrap(fonts.msg, st.message, R.w * 0.9);
      const signSize = MS * 1.9;
      let y = TS * 0.8;
      const pos = { title: y };
      y += TS * 0.22;
      if (st.tagline) { y += tagSize * 1.0; pos.tag = y; y += tagSize * 0.25; }
      y += MS * 0.75; pos.div = y; y += MS * 0.6;
      if (st.to) { y += MS * 1.14; pos.greet = y; y += MS * 0.45; }
      pos.lines = lines.map(() => (y += MS * 1.36));
      y += MS * 0.95;
      y += MS * 0.9; pos.pre = y;
      if (st.from) { y += signSize * 0.95; pos.sign = y; }
      y += signSize * 0.32;
      return { TS, MS, tagSize, signSize, fonts, lines, pos, total: y };
    };
    let lay = build(titleSize, msgSize);
    for (let i = 0; i < 40 && lay.total > regionH; i++) {
      // shrink title and message together so the hierarchy stays balanced
      if (msgSize > 26 * s) msgSize *= 0.96;
      if (titleSize > 80 * s) titleSize *= 0.965;
      lay = build(titleSize, msgSize);
    }
    const off = R.top + Math.max(0, (regionH - lay.total) / 2);
    const P = lay.pos;
    for (const k of ['title', 'tag', 'div', 'greet', 'pre', 'sign']) if (P[k] != null) P[k] += off;
    P.lines = P.lines.map((v) => v + off);
    lay.top = off;
    lay.bottom = off + lay.total;

    // Photo ending: polaroid + signature below the divider. If that leaves the
    // photo too small (square/portrait), the headline bows out and the photo
    // gets the whole text area.
    const sigH = lay.MS * 1.25 + (st.from ? lay.signSize * 1.2 : 0);
    let areaTop = P.div + lay.MS * 0.8;
    let ph = Math.min(Math.max(0, R.bottom - areaTop - sigH), R.w * 0.62, regionH * 0.62);
    let full = false;
    let signSize = lay.signSize;
    if (ph < regionH * 0.45) {
      full = true;
      signSize = lay.signSize * 1.3;
      const sigH2 = lay.MS * 1.25 + (st.from ? signSize * 1.2 : 0);
      ph = Math.min(Math.max(0, regionH - sigH2) * 0.96, R.w * 0.62);
      areaTop = R.top + Math.max(0, (regionH - ph - sigH2) / 2);
    }
    lay.photo = {
      full, cx: R.x, top: areaTop, h: ph, w: ph / 1.18, signSize,
      pre: areaTop + ph + lay.MS * 1.25,
      sign: areaTop + ph + lay.MS * 1.25 + signSize * 0.95,
    };
    lay.key = key;
    w.textLayout = lay;
    return lay;
  }

  function drawPolaroid(ctx, w, img, lay, p, t) {
    const P = lay.photo, s = w.s;
    if (P.h < 40 * s) return;
    const a = prog(p, 10.4, 11.5);
    if (a <= 0) return;
    const e = easeOutCubic(a);
    const swing = (-3.5 + 11 * Math.exp(-4.5 * a) * Math.cos(10 * a)) * (Math.PI / 180);
    const pw = P.w, ph = P.h;
    ctx.save();
    ctx.globalAlpha = Math.min(1, a * 3);
    ctx.translate(P.cx, P.top + ph / 2 - (1 - e) * 140 * s);
    ctx.rotate(swing + Math.sin(t * 0.9) * 0.004);
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 34 * s;
    ctx.shadowOffsetY = 14 * s;
    ctx.fillStyle = '#fbf8f1';
    ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
    ctx.shadowColor = 'transparent';
    const bd = pw * 0.065, inner = pw - bd * 2;
    const ix = -pw / 2 + bd, iy = -ph / 2 + bd;
    const iw = img.width, ih = img.height, sc = Math.max(inner / iw, inner / ih);
    const sw = inner / sc, sh = inner / sc;
    ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, ix, iy, inner, inner);
    const gl = ctx.createLinearGradient(ix, iy, ix + inner, iy + inner);
    gl.addColorStop(0, 'rgba(255,255,255,0.16)');
    gl.addColorStop(0.45, 'rgba(255,255,255,0)');
    gl.addColorStop(1, 'rgba(0,0,0,0.12)');
    ctx.fillStyle = gl;
    ctx.fillRect(ix, iy, inner, inner);
    // caption
    const now = new Date();
    const yr = now.getMonth() < 6 ? now.getFullYear() - 1 : now.getFullYear();
    ctx.fillStyle = '#4a3a33';
    ctx.font = `${(ph - inner - bd) * 0.5}px ${SCRIPT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Christmas ' + yr, 0, iy + inner + (ph / 2 - (iy + inner)) * 0.5);
    // tape
    ctx.rotate(-0.06);
    ctx.fillStyle = 'rgba(255,250,235,0.55)';
    ctx.fillRect(-pw * 0.16, -ph / 2 - pw * 0.05, pw * 0.32, pw * 0.1);
    ctx.restore();
    ctx.textBaseline = 'alphabetic';
  }

  function drawText(ctx, w, t, p, st) {
    const th = w.th, R = w.L.text, s = w.s;
    const lay = computeTextLayout(w, st);
    const P = lay.pos;
    const photo = !!st.photo;

    // soft scrim behind the text for legibility
    const sa = smooth(0.2, 1.6, p);
    if (sa > 0) {
      const cy = (lay.top + lay.bottom) / 2, rx = R.w * 0.62, ry = Math.max(lay.bottom - lay.top, R.w * 0.3) * 0.68;
      ctx.save();
      ctx.globalAlpha = sa;
      ctx.translate(R.x, cy);
      ctx.scale(rx, ry);
      ctx.fillStyle = w.g.scrim;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const msgOut = photo ? 1 - smooth(9.9, 10.5, p) : 1;
    const headOut = photo && lay.photo.full ? msgOut : 1;

    // Title
    const tRes = scriptCanvas(st.title || 'Merry Christmas', lay.TS, th, 'title');
    const rv = prog(p, 0.6, 3.0);
    if (rv > 0 && headOut > 0) {
      const sh = p > 3.6 ? ((p - 3.6) % 4.6) / 1.5 : -1;
      drawReveal(ctx, tRes, R.x, P.title, easeInOutSine(rv), sh <= 1 ? sh : -1, headOut);
      revealSparkles(ctx, tRes, R.x, P.title, lay.TS, p, 0.6, 3.0, s);
    }

    // Tagline
    const ta = easeOutCubic(prog(p, 3.0, 4.3)) * headOut;
    if (ta > 0 && st.tagline && P.tag) {
      ctx.save();
      ctx.font = lay.fonts.tag;
      ctx.fillStyle = th.text;
      ctx.globalAlpha = ta * 0.92;
      if ('letterSpacing' in ctx) ctx.letterSpacing = `${(0.05 + 0.12 * (1 - ta)) * lay.tagSize}px`;
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 10 * s;
      ctx.fillText(st.tagline, R.x, P.tag + (1 - ta) * 10 * s);
      ctx.restore();
    }

    // Divider
    const dv = easeInOutSine(prog(p, 3.8, 5.0));
    if (dv > 0 && headOut > 0) {
      const half = Math.min(R.w * 0.3, 280 * s) * dv, y = P.div, gap = 16 * s;
      ctx.save();
      ctx.globalAlpha = headOut;
      for (const dir of [-1, 1]) {
        const g = ctx.createLinearGradient(R.x + dir * gap, y, R.x + dir * (gap + half), y);
        g.addColorStop(0, rgba(th.accent, 0.9));
        g.addColorStop(1, rgba(th.accent, 0));
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.6 * s;
        ctx.beginPath(); ctx.moveTo(R.x + dir * gap, y); ctx.lineTo(R.x + dir * (gap + half), y); ctx.stroke();
      }
      ctx.translate(R.x, y);
      ctx.rotate(Math.PI / 4 + (1 - dv) * Math.PI);
      ctx.fillStyle = th.accent;
      const d = 7 * s * dv;
      ctx.fillRect(-d, -d, d * 2, d * 2);
      ctx.restore();
    }

    // Greeting
    if (st.to && P.greet && msgOut > 0) {
      const ga = prog(p, 5.3, 6.1);
      if (ga > 0) {
        const e = easeOutCubic(ga);
        ctx.save();
        ctx.font = lay.fonts.greet;
        ctx.fillStyle = th.title[1];
        ctx.globalAlpha = e * msgOut;
        ctx.shadowColor = 'rgba(0,0,0,0.55)';
        ctx.shadowBlur = 12 * s;
        ctx.fillText(`Dear ${st.to},`, R.x, P.greet + (1 - e) * 16 * s);
        ctx.restore();
      }
    }

    // Message lines
    if (msgOut > 0 && lay.lines.length) {
      const m0 = 5.9, m1 = photo ? 9.3 : 10.6;
      const n = lay.lines.length;
      const stagger = n > 1 ? Math.min(0.6, (m1 - m0 - 0.9) / (n - 1)) : 0;
      ctx.save();
      ctx.font = lay.fonts.msg;
      ctx.fillStyle = th.text;
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 12 * s;
      lay.lines.forEach((line, j) => {
        const la = prog(p, m0 + j * stagger, m0 + j * stagger + 0.9);
        if (la <= 0) return;
        const e = easeOutCubic(la);
        ctx.globalAlpha = e * msgOut;
        ctx.fillText(line, R.x, P.lines[j] + (1 - e) * 16 * s);
      });
      ctx.restore();
    }

    // Photo ending
    if (photo) drawPolaroid(ctx, w, st.photo, lay, p, t);

    // Signature
    const sig0 = photo ? 11.5 : 11.0;
    const preY = photo ? lay.photo.pre : P.pre;
    const signY = photo ? lay.photo.sign : P.sign;
    const pa = prog(p, sig0, sig0 + 0.8);
    if (pa > 0 && st.signoff) {
      const e = easeOutCubic(pa);
      ctx.save();
      ctx.font = lay.fonts.pre;
      ctx.fillStyle = th.text;
      ctx.globalAlpha = e * 0.85;
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = 10 * s;
      ctx.fillText(st.signoff, R.x, preY + (1 - e) * 12 * s);
      ctx.restore();
    }
    if (st.from && signY) {
      const sr = prog(p, sig0 + 0.35, sig0 + 1.9);
      if (sr > 0) {
        const sz = photo ? lay.photo.signSize : lay.signSize;
        const res = scriptCanvas(st.from, sz, th, 'sign');
        drawReveal(ctx, res, R.x, signY, easeInOutSine(sr), -1, 1);
        revealSparkles(ctx, res, R.x, signY, sz, p, sig0 + 0.35, sig0 + 1.9, s);
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Frame                                                                */
  /* ------------------------------------------------------------------ */
  function render(ctx, W, H, t, st) {
    const key = THEMES[st.theme] ? st.theme : 'midnight';
    const w = getWorld(W, H, key);
    const D = Math.max(5, st.duration || 15);
    const p = (t * 15) / D;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ensureGrads(ctx, w);

    ctx.fillStyle = w.g.sky;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = w.g.horizon;
    ctx.fillRect(0, 0, W, H);

    const z = 1 + 0.045 * (t / D);
    ctx.save();
    ctx.translate(W / 2, H * 0.7);
    ctx.scale(z, z);
    ctx.translate(-W / 2, -H * 0.7);
    drawStars(ctx, w, t);
    if (w.th.aurora) drawAurora(ctx, w, t);
    if (w.th.moon && w.L.moon) drawMoon(ctx, w, t);
    drawShootingStar(ctx, w, p);
    const particle = st.tree !== 'classic';
    drawLandscape(ctx, w, t, particle);
    if (particle) drawParticleTree(ctx, w, t, p);
    else drawTree(ctx, w, t, p);
    ctx.restore();

    drawSnowLayer(ctx, w, t, 0);
    drawSnowLayer(ctx, w, t, 1);
    drawBokeh(ctx, w, t, smooth(0.5, 2.5, p));
    drawText(ctx, w, t, p, st);
    drawSnowLayer(ctx, w, t, 2);

    ctx.fillStyle = w.g.vignette;
    ctx.fillRect(0, 0, W, H);

    const fin = 1 - easeInOutSine(prog(p, 0, 1.1));
    const fout = smooth(D - 0.9, D - 0.05, t);
    const a = Math.max(fin, fout);
    if (a > 0.001) {
      ctx.globalAlpha = a;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }

  global.XmasScene = {
    render,
    THEMES,
    fontsChanged() { fontEpoch++; textCache.clear(); },
  };
})(window);
