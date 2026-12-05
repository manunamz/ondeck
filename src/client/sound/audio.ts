// All sound is synthesized: no assets to load, nothing to license. A low hum for the deck, a
// slower pulse on red alert, and small bridge-computer blips for what the crew does.

import type { AudioSettings } from '../../shared/types';

export type Ambience = 'deck' | 'alert';

interface NoiseOpts { dur?: number; type?: BiquadFilterType; freq?: number; q?: number; vol?: number; attack?: number; at?: number }
interface ToneOpts { freq?: number; to?: number | null; dur?: number; type?: OscillatorType; vol?: number; attack?: number; at?: number; release?: number | null }

export class Audio {
  ctx: AudioContext | null = null;
  settings: AudioSettings = { master: 0.7, sfx: 0.8, ambience: 0.5, music: 0.3 };
  ambienceNodes: AudioNode[] = [];
  timers: ReturnType<typeof setTimeout>[] = [];
  kind: Ambience | null = null;
  muted?: boolean;
  master!: GainNode;
  sfxBus!: GainNode;
  ambBus!: GainNode;
  musicBus!: GainNode;
  noiseBuf!: AudioBuffer;

  unlock() {
    if (!this.ctx) {
      const C: typeof AudioContext | undefined = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!C) return;
      this.ctx = new C();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.sfxBus = this.gain(this.master); this.ambBus = this.gain(this.master); this.musicBus = this.gain(this.master);
      this.noiseBuf = this.makeNoise();
      this.apply();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  gain(to: AudioNode, v = 1) { const g = this.ctx!.createGain(); g.gain.value = v; g.connect(to); return g; }
  configure(s: Partial<AudioSettings>) { Object.assign(this.settings, s); this.apply(); }

  apply() {
    if (!this.ctx) return;
    const s = this.settings, t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : s.master, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(s.sfx, t, 0.05);
    this.ambBus.gain.setTargetAtTime(s.ambience * 0.6, t, 0.05);
    this.musicBus.gain.setTargetAtTime(s.music * 0.5, t, 0.2);
  }

  setMuted(m: boolean) { this.muted = m; this.apply(); }

  makeNoise() {
    const ctx = this.ctx!, len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = w * 0.5 + last * 3; }
    return buf;
  }

  noise(dest: AudioNode, { dur = 0.2, type = 'bandpass', freq = 1000, q = 1, vol = 0.3, attack = 0.005, at = 0 }: NoiseOpts = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + at;
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain(); g.gain.value = 0;
    g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t, Math.random()); src.stop(t + dur + 0.05);
  }

  tone(dest: AudioNode, { freq = 440, to = null, dur = 0.15, type = 'sine', vol = 0.2, attack = 0.005, at = 0, release = null }: ToneOpts) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = this.ctx.createGain(); g.gain.value = 0;
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (release ?? dur));
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + (release ?? dur) + 0.05);
  }

  // --- the bridge computer's voice: little blips -------------------------------
  /** A tap on a console. */
  blip() { this.tone(this.sfxBus, { freq: 1320, dur: 0.05, vol: 0.05, type: 'square' }); }
  /** Engaged: the two-note chirp. */
  chirp() { this.tone(this.sfxBus, { freq: 880, dur: 0.08, vol: 0.08 }); this.tone(this.sfxBus, { freq: 1320, dur: 0.12, vol: 0.08, at: 0.09 }); }
  /** Someone needs you. */
  hail() { for (let i = 0; i < 2; i++) { this.tone(this.sfxBus, { freq: 1760, dur: 0.07, vol: 0.07, at: i * 0.18 }); this.tone(this.sfxBus, { freq: 1175, dur: 0.07, vol: 0.05, at: i * 0.18 + 0.08 }); } }
  /** A job finished. */
  done() { for (const [i, f] of [660, 880, 1320].entries()) this.tone(this.sfxBus, { freq: f, dur: 0.14, vol: 0.06, at: i * 0.1, type: 'triangle' }); }
  /** Something went wrong. */
  fail() { this.tone(this.sfxBus, { freq: 330, to: 220, dur: 0.3, vol: 0.08, type: 'sawtooth' }); }
  /** A subagent spawned: a soft whoosh. */
  spawn() { this.noise(this.sfxBus, { dur: 0.35, type: 'bandpass', freq: 1800, q: 3, vol: 0.06, attack: 0.08 }); }

  // --- ambience ------------------------------------------------------------------
  setAmbience(kind: Ambience) {
    if (!this.ctx || this.kind === kind) return;
    const ctx = this.ctx;
    this.stopAmbience();
    this.kind = kind;
    const bed = (freq: number, vol: number, type: BiquadFilterType = 'lowpass') => {
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
      const g = ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(vol, ctx.currentTime, 1.5);
      src.connect(f); f.connect(g); g.connect(this.ambBus); src.start();
      this.ambienceNodes.push(src, g);
    };
    const hum = (freq: number, vol: number) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq;
      const g = ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(vol, ctx.currentTime, 2);
      o.connect(g); g.connect(this.ambBus); o.start();
      this.ambienceNodes.push(o, g);
    };
    const every = (min: number, max: number, fn: () => void) => {
      const loop = () => { fn(); this.timers.push(setTimeout(loop, (min + Math.random() * (max - min)) * 1000)); };
      this.timers.push(setTimeout(loop, (min + Math.random() * (max - min)) * 1000));
    };
    // the engine hum: a low drone and a whisper of air through the fins
    bed(110, 0.16);
    hum(55, 0.05); hum(110.5, 0.02);
    bed(2400, 0.006, 'bandpass');
    every(4, 12, () => this.tone(this.ambBus, { freq: 1980 + Math.random() * 600, dur: 0.05, vol: 0.012, type: 'square' }));
    if (kind === 'alert') every(1.6, 1.6, () => { this.tone(this.ambBus, { freq: 392, to: 294, dur: 0.7, vol: 0.05, type: 'triangle', attack: 0.05 }); });
    this.startMusic(kind);
  }

  stopAmbience() {
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
    for (const n of this.ambienceNodes) { try { n instanceof AudioScheduledSourceNode ? n.stop() : n.disconnect(); } catch { /* already stopped */ } }
    this.ambienceNodes = [];
    this.kind = null;
  }

  /** Slow, spacious pads: a chord every few bars and a glassy arpeggio over it. */
  startMusic(kind: Ambience) {
    if (!this.ctx) return;
    const beat = 60 / (kind === 'alert' ? 92 : 64);
    const prog = kind === 'alert' ? [[57, 60, 64], [56, 59, 64], [57, 60, 64], [55, 59, 62]] : [[57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 66], [52, 55, 59, 62]];
    const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1600; lp.connect(this.musicBus);
    this.ambienceNodes.push(lp);
    let bar = 0;
    const playBar = () => {
      if (this.kind !== kind) return;
      const chord = prog[bar % prog.length];
      for (const n of chord) this.tone(lp, { freq: hz(n), dur: beat * 3.8, vol: 0.03, attack: 0.6, type: 'triangle', release: beat * 4 });
      this.tone(lp, { freq: hz(chord[0] - 24), dur: beat * 3.5, vol: 0.06, attack: 0.3, release: beat * 3.8 });
      for (let i = 0; i < 8; i++) if (Math.random() < 0.55) this.tone(this.musicBus, { freq: hz(chord[(i * 2) % chord.length] + 24), dur: beat * 0.6, vol: 0.012, at: i * beat * 0.5, type: 'sine', release: beat * 0.9 });
      bar++;
      this.timers.push(setTimeout(playBar, beat * 4 * 1000));
    };
    playBar();
  }
}
