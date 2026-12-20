(function () {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  const FORMATS = { '16:9': [1920, 1080], '9:16': [1080, 1920], '1:1': [1080, 1080] };
  const MUSIC = ['jingle', 'wish', 'deck', 'none'];
  const DURATIONS = [12, 15, 20];
  const TREES = ['particle', 'classic'];
  const MESSAGES = [
    'Wishing you a season filled with warm lights, cozy nights, and the people who make your heart feel at home. Thank you for being such a bright part of my year.',
    'May your days be merry, your cocoa extra warm, and your holidays wrapped in joy. Here\'s to laughter, love, and a sparkling new year ahead!',
    'Sending you peace, comfort, and a little extra magic this Christmas. May every moment of the season give you something to smile about.',
    'To snowy mornings, twinkling lights, and memories we haven\'t made yet. Merry Christmas — I\'m so grateful for you.',
    'Here\'s to good food, great company, and a new year full of fresh starts. Wishing you and your family the happiest of holidays!',
    'Thank you for a wonderful year of teamwork and kindness. Wishing you a restful holiday season and every success in the year ahead.',
    'Distance can\'t dim the lights of Christmas. Thinking of you, missing you, and sending a big warm hug your way.',
    'May your home be filled with love, your table with good things, and your heart with the quiet joy of the season.',
  ];
  const DEFAULTS = {
    to: 'Emma', from: 'Alex', message: MESSAGES[0], signoff: 'With love,',
    title: 'Merry Christmas', tagline: '& a Happy New Year', theme: 'midnight', tree: 'particle',
    format: '16:9', music: 'jingle', duration: 15,
  };
  const STORE_KEY = 'xmas-video-maker:v1';

  /* ---------------- state ---------------- */
  function sanitize(o) {
    const d = { ...DEFAULTS };
    if (!o || typeof o !== 'object') return d;
    const str = (v, max, fallback) => (typeof v === 'string' ? v.slice(0, max) : fallback);
    d.to = str(o.to, 40, d.to);
    d.from = str(o.from, 40, d.from);
    d.message = str(o.message, 280, d.message);
    d.signoff = str(o.signoff, 30, d.signoff);
    d.title = str(o.title, 40, d.title);
    d.tagline = str(o.tagline, 48, d.tagline);
    if (XmasScene.THEMES[o.theme]) d.theme = o.theme;
    if (TREES.includes(o.tree)) d.tree = o.tree;
    if (FORMATS[o.format]) d.format = o.format;
    if (MUSIC.includes(o.music)) d.music = o.music;
    if (DURATIONS.includes(+o.duration)) d.duration = +o.duration;
    return d;
  }
  function loadSaved() {
    try { return sanitize(JSON.parse(localStorage.getItem(STORE_KEY) || 'null')); } catch (e) { return { ...DEFAULTS }; }
  }
  function save() {
    try {
      const { photo, ...rest } = state;
      localStorage.setItem(STORE_KEY, JSON.stringify(rest));
    } catch (e) { /* ignore */ }
  }

  const b64url = {
    enc(obj) {
      const bytes = new TextEncoder().encode(JSON.stringify(obj));
      let bin = '';
      bytes.forEach((b) => { bin += String.fromCharCode(b); });
      return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    },
    dec(s) {
      s = s.replace(/-/g, '+').replace(/_/g, '/');
      while (s.length % 4) s += '=';
      const bin = atob(s);
      return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    },
  };

  const hashCard = (() => {
    const m = /^#card=([A-Za-z0-9_-]+)/.exec(location.hash);
    if (!m) return null;
    try { return sanitize(b64url.dec(m[1])); } catch (e) { return null; }
  })();
  const viewerMode = !!hashCard;

  const state = viewerMode ? { ...hashCard, photo: null } : { ...loadSaved(), photo: null };

  /* ---------------- canvas & player ---------------- */
  const canvas = $('#scene');
  const ctx = canvas.getContext('2d', { alpha: false });
  const music = new XmasMusic();
  const player = { playing: true, t: 0, last: performance.now(), sound: false };
  let rec = null; // active recording

  function applyFormat() {
    const [W, H] = FORMATS[state.format];
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    document.documentElement.style.setProperty('--arw', W);
    document.documentElement.style.setProperty('--arh', H);
  }

  function frame(now) {
    const dt = Math.min(0.1, (now - player.last) / 1000);
    player.last = now;
    const D = state.duration;
    if (player.playing) {
      const st = music.session ? music.songTime() : null;
      if (st != null && (player.sound || rec)) player.t = st;
      else player.t += dt;
      if (player.t >= D) {
        if (rec) { player.t = D; finishRecording(); }
        else if (viewerMode && viewerOpened) { endViewer(); }
        else {
          player.t = 0;
          if (player.sound) startMusicAt(0);
        }
      }
    }
    XmasScene.render(ctx, canvas.width, canvas.height, Math.min(player.t, D), state);
    if (rec) updateRecProgress(player.t / D);
    if (!viewerMode) updateTransport();
    requestAnimationFrame(frame);
  }

  function startMusicAt(t) {
    if (state.music === 'none') { music.stop(); return; }
    music.play(state.music, t, state.duration);
  }

  async function setSound(on) {
    player.sound = on;
    const btn = $('#soundBtn');
    if (btn) {
      btn.setAttribute('aria-pressed', String(on));
      btn.querySelector('span').textContent = on ? 'Music on' : 'Play with music';
    }
    if (on) {
      await music.resume();
      music.setMonitor(true);
      if (!player.playing) setPlaying(true);
      if (state.music === 'none') toast('No music selected — pick a carol under “Music & length”.');
      startMusicAt(player.t);
    } else {
      music.stop();
    }
  }

  function setPlaying(on) {
    player.playing = on;
    const b = $('#playBtn');
    if (b) { b.classList.toggle('paused', !on); b.setAttribute('aria-label', on ? 'Pause' : 'Play'); }
    if (!on) music.stop();
    else if (player.sound) startMusicAt(player.t);
  }

  const fmtTime = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  let scrubbing = false;
  function updateTransport() {
    const sc = $('#scrub');
    if (!scrubbing) sc.value = player.t;
    $('#time').textContent = `${fmtTime(player.t)} / ${fmtTime(state.duration)}`;
  }

  /* ---------------- toast ---------------- */
  let toastTimer;
  function toast(msg, ms = 3600) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  }

  /* ---------------- recording ---------------- */
  function pickMime() {
    if (!window.MediaRecorder) return null;
    const list = [
      'video/mp4;codecs="avc1.640028,mp4a.40.2"',
      'video/mp4;codecs="avc1.4d0028,mp4a.40.2"',
      'video/mp4;codecs="avc1.42E01E,mp4a.40.2"',
      'video/mp4;codecs=avc1,mp4a.40.2',
      'video/mp4',
      'video/webm;codecs="vp9,opus"',
      'video/webm;codecs="vp8,opus"',
      'video/webm',
    ];
    for (const m of list) { try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (e) { /* ignore */ } }
    return '';
  }

  async function generate() {
    if (rec) return;
    const mime = pickMime();
    if (mime === null || !canvas.captureStream) {
      toast('Sorry — this browser can\'t record video. Please try the latest Chrome, Edge, Safari or Firefox.', 6000);
      return;
    }
    $('#result').hidden = true;
    const stream = canvas.captureStream(30);
    const withAudio = state.music !== 'none' && music.init() && music.streamDest;
    if (withAudio) {
      await music.resume();
      music.setMonitor(true);
      const at = music.streamDest.stream.getAudioTracks()[0];
      if (at) stream.addTrack(at);
    }
    let recorder;
    try {
      recorder = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 12_000_000, audioBitsPerSecond: 192_000 });
    } catch (e) {
      try { recorder = new MediaRecorder(stream); } catch (e2) {
        toast('Recording failed to start in this browser.', 5000);
        return;
      }
    }
    const chunks = [];
    const job = { recorder, stream, chunks, cancelled: false, mime: recorder.mimeType || mime || 'video/webm', started: performance.now() };
    recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    recorder.onstop = () => {
      stream.getVideoTracks().forEach((t) => t.stop());
      if (job.cancelled) return;
      const type = job.mime.split(';')[0] || 'video/webm';
      showResult(new Blob(chunks, { type }), type);
    };

    rec = job;
    lockUI(true);
    music.stop();
    player.t = 0;
    player.playing = true;
    player.last = performance.now();
    if (withAudio) startMusicAt(0);
    recorder.start(1000);
  }

  function finishRecording() {
    const job = rec;
    if (!job) return;
    rec = null;
    // let the final black frame land in the stream before stopping
    setTimeout(() => { try { job.recorder.stop(); } catch (e) { /* ignore */ } }, 150);
    lockUI(false);
    player.t = 0;
    if (!player.sound) music.stop();
    else startMusicAt(0);
  }

  function cancelRecording(reason) {
    const job = rec;
    if (!job) return;
    job.cancelled = true;
    rec = null;
    try { job.recorder.stop(); } catch (e) { /* ignore */ }
    music.stop();
    lockUI(false);
    player.t = 0;
    if (reason) toast(reason, 5000);
  }

  function lockUI(on) {
    $('#rec').hidden = !on;
    $('#badge').textContent = on ? 'Recording' : 'Live preview';
    $('#badge').classList.toggle('live', on);
    $('.controls').style.pointerEvents = on ? 'none' : '';
    $('.controls').style.opacity = on ? '0.55' : '';
    ['#generateBtn', '#linkBtn', '#playBtn', '#restartBtn', '#scrub', '#soundBtn'].forEach((s) => { $(s).disabled = on; });
    if (on) updateRecProgress(0);
  }

  function updateRecProgress(f) {
    const pct = Math.max(0, Math.min(1, f));
    $('#ringFg').style.strokeDashoffset = String(326.7 * (1 - pct));
    $('#recPct').textContent = Math.round(pct * 100) + '%';
  }

  let lastUrl = null;
  function slug(s) { return (s || 'friend').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 30) || 'friend'; }
  function showResult(blob, type) {
    if (lastUrl) URL.revokeObjectURL(lastUrl);
    lastUrl = URL.createObjectURL(blob);
    const ext = type.includes('mp4') ? 'mp4' : 'webm';
    const name = `christmas-card-${slug(state.to)}.${ext}`;
    const [W, H] = FORMATS[state.format];
    const v = $('#resultVideo');
    v.src = lastUrl;
    const dl = $('#downloadBtn');
    dl.href = lastUrl;
    dl.download = name;
    $('#resultMeta').textContent = `${W}×${H} · ${state.duration}s · ${ext.toUpperCase()} · ${(blob.size / 1048576).toFixed(1)} MB`;
    $('#resultHint').textContent = ext === 'mp4'
      ? 'Tip: on a phone, save it to Photos, then share it to WhatsApp, Instagram, TikTok or Messages.'
      : 'Saved as WebM (this browser can\'t record MP4). It plays in Chrome, Firefox and VLC. For iPhone or Instagram, open this page in Safari or the latest Chrome to get an MP4.';
    const shareBtn = $('#shareBtn');
    let file = null;
    try { file = new File([blob], name, { type }); } catch (e) { /* ignore */ }
    const canShare = file && navigator.canShare && navigator.canShare({ files: [file] });
    shareBtn.hidden = !canShare;
    shareBtn.onclick = async () => {
      try { await navigator.share({ files: [file], title: state.title, text: `${state.title}${state.to ? ', ' + state.to : ''}!` }); } catch (e) { /* cancelled */ }
    };
    $('#result').hidden = false;
    $('#result').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    toast('Your Christmas video is ready! 🎄');
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && rec) cancelRecording('Recording stopped because the tab was hidden. Keep the tab visible and try again.');
  });

  /* ---------------- photo ---------------- */
  function loadPhoto(file) {
    if (!file || !/^image\//.test(file.type)) { toast('Please choose an image file.'); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const S = 900, c = document.createElement('canvas');
      c.width = S; c.height = S;
      const x = c.getContext('2d');
      const sc = Math.max(S / img.naturalWidth, S / img.naturalHeight);
      const w = img.naturalWidth * sc, h = img.naturalHeight * sc;
      x.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
      URL.revokeObjectURL(url);
      state.photo = c;
      $('#photoThumb').src = c.toDataURL('image/jpeg', 0.7);
      $('.drop-empty').hidden = true;
      $('.drop-full').hidden = false;
      toast('Photo added — it appears as a polaroid near the end.');
      if (player.t < state.duration * 0.6) { player.t = state.duration * 0.6; if (player.sound) startMusicAt(player.t); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('That image couldn\'t be opened.'); };
    img.src = url;
  }
  function clearPhoto() {
    state.photo = null;
    $('#photo').value = '';
    $('.drop-empty').hidden = false;
    $('.drop-full').hidden = true;
  }

  /* ---------------- editor bindings ---------------- */
  function setRadio(groupSel, attr, value) {
    $$(groupSel + ' [data-' + attr + ']').forEach((b) => b.setAttribute('aria-checked', String(b.dataset[attr] === String(value))));
  }

  function initEditor() {
    const fields = ['to', 'from', 'message', 'tagline'];
    fields.forEach((id) => {
      const el = $('#' + id);
      el.value = state[id];
      el.addEventListener('input', () => {
        state[id] = el.value;
        if (id === 'message') $('#counter').textContent = `${el.value.length} / 280`;
        save();
      });
    });
    $('#counter').textContent = `${state.message.length} / 280`;
    ['signoff', 'title'].forEach((id) => {
      const el = $('#' + id);
      if (![...el.options].some((o) => o.value === state[id])) el.add(new Option(state[id], state[id]));
      el.value = state[id];
      el.addEventListener('change', () => { state[id] = el.value; save(); });
    });

    let mi = Math.max(0, MESSAGES.indexOf(state.message));
    $('#inspire').addEventListener('click', () => {
      mi = (mi + 1) % MESSAGES.length;
      state.message = MESSAGES[mi];
      $('#message').value = state.message;
      $('#counter').textContent = `${state.message.length} / 280`;
      save();
      if (player.t > state.duration * 0.75 || player.t < state.duration * 0.35) { player.t = state.duration * 0.4; if (player.sound) startMusicAt(player.t); }
    });

    const radios = [
      ['#themes', 'theme', (v) => { state.theme = v; }],
      ['#trees', 'tree', (v) => { state.tree = v; if (player.t < state.duration * 0.12 || player.t > state.duration * 0.8) { player.t = state.duration * 0.4; if (player.sound && player.playing) startMusicAt(player.t); } }],
      ['#formats', 'format', (v) => { state.format = v; applyFormat(); }],
      ['#musics', 'music', (v) => { state.music = v; if (player.sound && player.playing) startMusicAt(player.t); }],
      ['#durations', 'duration', (v) => {
        const old = state.duration; state.duration = +v;
        player.t = (player.t / old) * state.duration;
        $('#scrub').max = state.duration;
        if (player.sound && player.playing) startMusicAt(player.t);
      }],
    ];
    for (const [sel, attr, fn] of radios) {
      setRadio(sel, attr, state[attr]);
      $(sel).addEventListener('click', (e) => {
        const b = e.target.closest('[data-' + attr + ']');
        if (!b) return;
        fn(b.dataset[attr]);
        setRadio(sel, attr, b.dataset[attr]);
        updateFormatNote();
        save();
      });
    }

    // photo
    const drop = $('#drop');
    $('#photo').addEventListener('change', (e) => loadPhoto(e.target.files[0]));
    $('#removePhoto').addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); clearPhoto(); });
    ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('drag'); }));
    ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('drag'); }));
    drop.addEventListener('drop', (e) => loadPhoto(e.dataTransfer.files[0]));

    // transport
    $('#playBtn').addEventListener('click', () => setPlaying(!player.playing));
    $('#restartBtn').addEventListener('click', () => { player.t = 0; if (!player.playing) setPlaying(true); else if (player.sound) startMusicAt(0); });
    $('#soundBtn').addEventListener('click', () => setSound(!player.sound));
    const sc = $('#scrub');
    sc.max = state.duration;
    sc.addEventListener('input', () => { scrubbing = true; player.t = +sc.value; music.stop(); });
    sc.addEventListener('change', () => { scrubbing = false; player.t = +sc.value; if (player.sound && player.playing) startMusicAt(player.t); });

    $('#generateBtn').addEventListener('click', generate);
    $('#cancelRec').addEventListener('click', () => cancelRecording('Recording cancelled.'));
    $('#linkBtn').addEventListener('click', copyLink);

    document.addEventListener('keydown', (e) => {
      if (e.code !== 'Space' || rec) return;
      const tag = (e.target.tagName || '').toLowerCase();
      if (['input', 'textarea', 'select', 'button'].includes(tag)) return;
      e.preventDefault();
      setPlaying(!player.playing);
    });

    updateFormatNote();
  }

  function updateFormatNote() {
    const mimeNow = pickMime();
    if (mimeNow == null) return;
    const ext = /mp4/.test(mimeNow) ? 'MP4' : 'WebM';
    $('#formatNote').textContent = `Full HD ${ext} · ${state.music === 'none' ? 'no music' : 'with music'} · takes about ${state.duration} seconds to render`;
  }

  async function copyLink() {
    const { photo, ...card } = state;
    const url = `${location.origin}${location.pathname}#card=${b64url.enc(card)}`;
    let ok = false;
    try { await navigator.clipboard.writeText(url); ok = true; } catch (e) { /* fall through */ }
    if (!ok) {
      const ta = document.createElement('textarea');
      ta.value = url; document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e) { /* ignore */ }
      ta.remove();
    }
    toast(ok
      ? (state.photo ? 'Link copied! It plays your animated card with music (photos stay private and aren\'t included).' : 'Link copied! Anyone who opens it sees your animated card with music.')
      : 'Couldn\'t copy automatically — here it is: ' + url, 6000);
  }

  /* ---------------- recipient viewer ---------------- */
  let viewerOpened = false;
  function initViewer() {
    document.body.classList.add('viewing');
    $('#viewer').hidden = false;
    $('#viewerStage').appendChild(canvas);
    $('#gateTitle').textContent = state.to ? `For ${state.to}` : state.title;
    $('#gateFrom').textContent = state.from ? `A Christmas card from ${state.from}` : 'You\'ve received a Christmas card';
    document.title = `${state.title}${state.to ? ', ' + state.to : ''}! 🎄`;
    player.t = state.duration * 0.62;
    player.playing = false;
    $('#openCard').addEventListener('click', openCard);
    $('#replayCard').addEventListener('click', openCard);
  }
  async function openCard() {
    $('#viewerGate').hidden = true;
    $('#viewerEnd').hidden = true;
    viewerOpened = true;
    await music.resume();
    music.setMonitor(true);
    player.sound = true;
    player.t = 0;
    player.last = performance.now();
    player.playing = true;
    startMusicAt(0);
  }
  function endViewer() {
    player.playing = false;
    player.t = state.duration * (13.6 / 15);
    music.stop();
    $('#viewerEnd').hidden = false;
  }

  /* ---------------- background snow ---------------- */
  function initBgSnow() {
    const c = $('#bgSnow'), x = c.getContext('2d');
    let flakes = [], W = 0, H = 0;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = c.width = innerWidth * dpr; H = c.height = innerHeight * dpr;
      flakes = Array.from({ length: Math.round(Math.min(90, innerWidth / 14)) }, () => ({
        x: Math.random() * W, y: Math.random() * H, r: (0.6 + Math.random() * 1.8) * dpr,
        v: (12 + Math.random() * 30) * dpr, s: Math.random() * 6.28, a: 0.25 + Math.random() * 0.5,
      }));
    };
    resize();
    addEventListener('resize', resize);
    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!rec && !viewerMode) {
        x.clearRect(0, 0, W, H);
        x.fillStyle = '#fff';
        for (const f of flakes) {
          f.y += f.v * dt; f.s += dt * 0.8;
          if (f.y > H + 5) { f.y = -5; f.x = Math.random() * W; }
          x.globalAlpha = f.a;
          x.beginPath(); x.arc(f.x + Math.sin(f.s) * 12, f.y, f.r, 0, 6.283); x.fill();
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ---------------- boot ---------------- */
  async function boot() {
    applyFormat();
    if (viewerMode) initViewer();
    else { initEditor(); initBgSnow(); }
    requestAnimationFrame((n) => { player.last = n; requestAnimationFrame(frame); });
    if (document.fonts) {
      const loads = ['400 64px "Great Vibes"', '500 40px "Cormorant Garamond"', 'italic 500 40px "Cormorant Garamond"', 'italic 600 40px "Cormorant Garamond"']
        .map((f) => document.fonts.load(f).catch(() => null));
      Promise.all(loads).then(() => XmasScene.fontsChanged());
      document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', () => XmasScene.fontsChanged());
    }
  }
  boot();
})();
