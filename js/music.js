/*
 * Holiday music engine — traditional, public-domain carols synthesized live
 * with the Web Audio API (celesta-style bells, warm pad, bass, sleigh bells,
 * and a generated reverb). No audio files are downloaded.
 */
(function (global) {
  'use strict';

  const NOTE = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
  function hz(n) {
    const m = /^([A-G][#b]?)(-?\d)$/.exec(n);
    const midi = 12 * (+m[2] + 1) + NOTE[m[1]];
    return 440 * Math.pow(2, (midi - 69) / 12);
  }
  function seq(str) {
    return str.replace(/\|/g, ' ').trim().split(/\s+/).map((tok) => {
      const [n, d] = tok.split(':');
      return [n, parseFloat(d)];
    });
  }

  const CHORDS = {
    C: { bass: ['C3', 'G2'], pad: ['C4', 'E4', 'G4'] },
    F: { bass: ['F2', 'C3'], pad: ['C4', 'F4', 'A4'] },
    G: { bass: ['G2', 'D3'], pad: ['B3', 'D4', 'G4'] },
    G7: { bass: ['G2', 'D3'], pad: ['B3', 'F4', 'G4'] },
    D: { bass: ['D3', 'A2'], pad: ['A3', 'D4', 'F#4'] },
    D7: { bass: ['D3', 'A2'], pad: ['A3', 'C4', 'F#4'] },
    A: { bass: ['A2', 'E3'], pad: ['A3', 'C#4', 'E4'] },
    Em: { bass: ['E3', 'B2'], pad: ['G3', 'B3', 'E4'] },
    Am: { bass: ['A2', 'E3'], pad: ['A3', 'C4', 'E4'] },
  };

  const SONGS = {
    jingle: {
      title: 'Jingle Bells', bpm: 176, beatsPerBar: 4, pickup: 0, sleigh: true,
      melody: seq(`E5:1 E5:1 E5:2 | E5:1 E5:1 E5:2 | E5:1 G5:1 C5:1.5 D5:.5 | E5:4 |
        F5:1 F5:1 F5:1.5 F5:.5 | F5:1 E5:1 E5:1 E5:.5 E5:.5 | E5:1 D5:1 D5:1 E5:1 | D5:2 G5:2 |
        E5:1 E5:1 E5:2 | E5:1 E5:1 E5:2 | E5:1 G5:1 C5:1.5 D5:.5 | E5:4 |
        F5:1 F5:1 F5:1 F5:1 | F5:1 E5:1 E5:1 E5:.5 E5:.5 | G5:1 G5:1 F5:1 D5:1 | C5:4`),
      chords: 'C C C C F C D7 G7 C C C C F C G7 C'.split(' '),
    },
    wish: {
      title: 'We Wish You a Merry Christmas', bpm: 150, beatsPerBar: 3, pickup: 1, sleigh: false,
      melody: seq(`D5:1 | G5:1 G5:.5 A5:.5 G5:.5 F#5:.5 | E5:1 E5:1 E5:1 | A5:1 A5:.5 B5:.5 A5:.5 G5:.5 | F#5:1 D5:1 D5:1 |
        B5:1 B5:.5 C6:.5 B5:.5 A5:.5 | G5:1 E5:1 D5:.5 D5:.5 | E5:1 A5:1 F#5:1 | G5:2`),
      chords: 'G C A D Em C D7 G'.split(' '),
    },
    deck: {
      title: 'Deck the Halls', bpm: 132, beatsPerBar: 4, pickup: 0, sleigh: false,
      melody: seq(`G5:1.5 F5:.5 E5:1 D5:1 | C5:1 D5:1 E5:1 C5:1 | D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 | C5:1 B4:1 C5:2 |
        G5:1.5 F5:.5 E5:1 D5:1 | C5:1 D5:1 E5:1 C5:1 | D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 | C5:1 B4:1 C5:2 |
        D5:1.5 E5:.5 F5:1 D5:1 | E5:1.5 F5:.5 G5:1 D5:1 | E5:.5 F#5:.5 G5:1 A5:.5 B5:.5 C6:1 | B5:1 A5:1 G5:2 |
        G5:1.5 F5:.5 E5:1 D5:1 | C5:1 D5:1 E5:1 C5:1 | A5:.5 A5:.5 A5:.5 A5:.5 G5:1.5 F5:.5 | E5:1 D5:1 C5:2`),
      chords: 'C C G7 C C C G7 C G C D G C F F C'.split(' '),
    },
  };

  function buildEvents(song, duration) {
    const spb = 60 / song.bpm;
    const len = song.melody.reduce((a, [, d]) => a + d, 0);
    const ev = [];
    for (let loop = 0; loop * len * spb < duration; loop++) {
      const base = loop * len;
      let beat = base;
      for (const [n, d] of song.melody) {
        if (n !== 'R') {
          const inBar = (beat - base - song.pickup) % song.beatsPerBar;
          ev.push({ type: 'mel', t: beat * spb, f: hz(n), dur: d * spb, vel: Math.abs(inBar) < 1e-6 ? 1 : 0.82 });
        }
        beat += d;
      }
      song.chords.forEach((c, i) => {
        const b = base + song.pickup + i * song.beatsPerBar;
        ev.push({ type: 'chord', t: b * spb, chord: CHORDS[c], dur: song.beatsPerBar * spb, spb, bpb: song.beatsPerBar });
      });
      if (song.sleigh) {
        for (let b = 0; b < len; b += 0.5) ev.push({ type: 'sleigh', t: (base + b) * spb, acc: b % 1 === 0 ? 1 : 0.55 });
      }
    }
    return ev.filter((e) => e.t < duration - 0.25).sort((a, b) => a.t - b.t);
  }

  class XmasMusic {
    constructor() {
      this.ctx = null;
      this.session = null;
    }

    init() {
      if (this.ctx) return this.ctx;
      const AC = global.AudioContext || global.webkitAudioContext;
      const ctx = (this.ctx = new AC({ latencyHint: 'interactive' }));
      this.master = ctx.createGain();
      this.master.gain.value = 0.85;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3;
      comp.attack.value = 0.004; comp.release.value = 0.25;
      this.master.connect(comp);
      this.out = ctx.createGain();
      comp.connect(this.out);
      this.monitor = ctx.createGain();
      this.out.connect(this.monitor);
      this.monitor.connect(ctx.destination);
      this.streamDest = ctx.createMediaStreamDestination ? ctx.createMediaStreamDestination() : null;
      if (this.streamDest) this.out.connect(this.streamDest);

      this.reverb = ctx.createConvolver();
      this.reverb.buffer = this._impulse(2.6, 2.4);
      const wet = ctx.createGain();
      wet.gain.value = 0.34;
      this.reverb.connect(wet);
      wet.connect(this.master);

      const len = ctx.sampleRate;
      this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return ctx;
    }

    _impulse(sec, decay) {
      const ctx = this.ctx;
      const len = Math.floor(ctx.sampleRate * sec);
      const buf = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const ch = buf.getChannelData(c);
        for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
      return buf;
    }

    async resume() {
      this.init();
      if (this.ctx.state !== 'running') {
        try { await this.ctx.resume(); } catch (e) { /* ignore */ }
      }
      return this.ctx.state === 'running';
    }

    setMonitor(on) {
      if (!this.ctx) return;
      this.monitor.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.02);
    }

    /** Current song position in seconds (video time) or null when silent. */
    songTime() {
      const s = this.session;
      if (!s) return null;
      return Math.max(0, s.offset + (this.ctx.currentTime - s.startAt));
    }

    play(songId, offset, duration) {
      this.stop();
      const song = SONGS[songId];
      if (!song) return null;
      const ctx = this.init();
      const startAt = ctx.currentTime + 0.06;
      const bus = ctx.createGain();
      bus.connect(this.master);
      bus.connect(this.reverb);
      const sess = { bus, nodes: [], startAt, offset, duration };
      const endAt = startAt + (duration - offset);
      bus.gain.setValueAtTime(0, ctx.currentTime);
      bus.gain.linearRampToValueAtTime(1, startAt + 0.04);
      const fadeFrom = Math.max(startAt + 0.05, endAt - 1.6);
      bus.gain.setValueAtTime(1, fadeFrom);
      bus.gain.linearRampToValueAtTime(0.0001, endAt);

      for (const e of buildEvents(song, duration)) {
        if (e.t < offset - 0.01) continue;
        const when = startAt + (e.t - offset);
        if (e.type === 'mel') this._bell(sess, when, e.f, e.dur, e.vel);
        else if (e.type === 'chord') this._chord(sess, when, e);
        else if (e.type === 'sleigh') this._sleigh(sess, when, e.acc);
      }
      this.session = sess;
      return sess;
    }

    stop() {
      const s = this.session;
      if (!s) return;
      this.session = null;
      const now = this.ctx.currentTime;
      try {
        s.bus.gain.cancelScheduledValues(now);
        s.bus.gain.setValueAtTime(s.bus.gain.value, now);
        s.bus.gain.linearRampToValueAtTime(0, now + 0.08);
      } catch (e) { /* ignore */ }
      setTimeout(() => {
        for (const n of s.nodes) { try { n.stop(); } catch (e) { /* ignore */ } }
        try { s.bus.disconnect(); } catch (e) { /* ignore */ }
      }, 160);
    }

    _osc(sess, type, freq, when, stop, dest) {
      const o = this.ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      o.connect(dest);
      o.start(when);
      o.stop(stop);
      sess.nodes.push(o);
      return o;
    }

    _bell(sess, when, f, dur, vel) {
      const ctx = this.ctx;
      const v = 0.16 * vel;
      // Celesta / glockenspiel partials
      const partials = [[1, 1, 1.7], [2, 0.42, 0.9], [3.01, 0.2, 0.55], [4.18, 0.09, 0.35], [5.43, 0.05, 0.22]];
      for (const [ratio, amp, decay] of partials) {
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, when);
        g.gain.linearRampToValueAtTime(v * amp, when + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, when + decay);
        g.connect(sess.bus);
        this._osc(sess, 'sine', f * ratio, when, when + decay + 0.05, g);
      }
      // Soft sustained body so the tune reads clearly
      const body = ctx.createGain();
      const len = Math.max(0.12, dur * 0.92);
      body.gain.setValueAtTime(0, when);
      body.gain.linearRampToValueAtTime(0.05 * vel, when + 0.025);
      body.gain.setValueAtTime(0.05 * vel, when + len * 0.6);
      body.gain.linearRampToValueAtTime(0, when + len + 0.12);
      body.connect(sess.bus);
      this._osc(sess, 'triangle', f, when, when + len + 0.2, body);
    }

    _chord(sess, when, e) {
      const ctx = this.ctx;
      const { chord, dur, spb, bpb } = e;
      // Bass: root on beat one, fifth mid-bar
      const hits = bpb === 3 ? [[0, chord.bass[0]], [1, chord.bass[1]], [2, chord.bass[1]]] : [[0, chord.bass[0]], [2, chord.bass[1]]];
      hits.forEach(([beat, note], i) => {
        const t0 = when + beat * spb;
        const g = ctx.createGain();
        const amp = i === 0 ? 0.3 : 0.2;
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(amp, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + spb * 1.9);
        g.connect(sess.bus);
        this._osc(sess, 'sine', hz(note), t0, t0 + spb * 2, g);
        const g2 = ctx.createGain();
        g2.gain.setValueAtTime(0, t0);
        g2.gain.linearRampToValueAtTime(amp * 0.18, t0 + 0.01);
        g2.gain.exponentialRampToValueAtTime(0.0001, t0 + spb);
        g2.connect(sess.bus);
        this._osc(sess, 'triangle', hz(note) * 2, t0, t0 + spb * 1.1, g2);
      });
      // Warm pad
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1300;
      lp.Q.value = 0.4;
      const pg = ctx.createGain();
      pg.gain.setValueAtTime(0, when);
      pg.gain.linearRampToValueAtTime(0.03, when + 0.3);
      pg.gain.setValueAtTime(0.03, when + dur - 0.05);
      pg.gain.linearRampToValueAtTime(0, when + dur + 0.45);
      lp.connect(pg);
      pg.connect(sess.bus);
      for (const n of chord.pad) {
        for (const det of [-7, 7]) {
          const o = this._osc(sess, 'sawtooth', hz(n), when, when + dur + 0.5, lp);
          o.detune.value = det;
        }
      }
    }

    _sleigh(sess, when, acc) {
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 6500;
      const bp = ctx.createBiquadFilter();
      bp.type = 'peaking';
      bp.frequency.value = 9500;
      bp.gain.value = 8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(0.11 * acc, when + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.13);
      src.connect(hp); hp.connect(bp); bp.connect(g); g.connect(sess.bus);
      const off = Math.random() * 0.8;
      src.start(when, off, 0.16);
      sess.nodes.push(src);
    }
  }

  XmasMusic.SONGS = SONGS;
  global.XmasMusic = XmasMusic;
})(window);
