/** All sound is synthesised in the browser, so there are no audio files to load. */
type Sfx = 'click' | 'right' | 'wrong' | 'join' | 'tick' | 'go' | 'boost' | 'win' | 'coin' | 'hit' | 'jump' | 'pass' | 'question' | 'hatch' | 'shoot';
const TUNES: Record<'menu' | 'game', { bpm: number; bass: number[]; lead: (number | null)[] }> = {
  menu: { bpm: 96, bass: [45, 45, 41, 41, 48, 48, 43, 43], lead: [69, null, 72, 76, null, 74, 72, null, 65, null, 69, 72, null, 76, 74, null, 67, null, 72, 76, 79, null, 76, null, 71, null, 74, 79, null, 78, 74, null] },
  game: { bpm: 138, bass: [40, 40, 43, 43, 45, 45, 47, 47], lead: [64, 67, 71, null, 76, null, 71, 67, 67, 71, 74, null, 79, null, 74, 71, 69, 72, 76, null, 81, null, 76, 72, 71, 74, 78, null, 83, 78, 74, null] },
};
const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);

class Audio {
  ctx: AudioContext | null = null; sfxG!: GainNode; musG!: GainNode; private cfg = { sound: true, music: 0.35, sfx: 0.7 }; private tune: 'menu' | 'game' | null = null; private step = 0; private next = 0; private timer = 0; private eng: { o: OscillatorNode; o2: OscillatorNode; g: GainNode; f: BiquadFilterNode } | null = null;
  constructor() { if (typeof window !== 'undefined') for (const e of ['pointerdown', 'keydown']) window.addEventListener(e, () => this.unlock(), { passive: true }); }
  private unlock() { if (!this.ctx) { this.ctx = new AudioContext(); this.sfxG = this.ctx.createGain(); this.musG = this.ctx.createGain(); this.sfxG.connect(this.ctx.destination); this.musG.connect(this.ctx.destination); this.levels(); } if (this.ctx.state === 'suspended') void this.ctx.resume(); if (!this.timer) this.timer = window.setInterval(() => this.sched(), 60); }
  configure(c: { sound: boolean; music: number; sfx: number }) { this.cfg = { sound: c.sound, music: c.music, sfx: c.sfx }; this.levels(); }
  private levels() { if (!this.ctx) return; this.sfxG.gain.value = this.cfg.sound ? this.cfg.sfx * 0.5 : 0; this.musG.gain.value = this.cfg.sound ? this.cfg.music * 0.22 : 0; }
  music(t: 'menu' | 'game' | null) { if (t !== this.tune) { this.tune = t; this.step = 0; this.next = 0; } }
  private note(f: number, at: number, len: number, type: OscillatorType, vol: number, out: AudioNode, slide = 0) { const c = this.ctx!, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, at); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), at + len); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + len); o.connect(g).connect(out); o.start(at); o.stop(at + len + 0.02); }
  private noise(at: number, len: number, vol: number, freq: number, out: AudioNode) { const c = this.ctx!, b = c.createBuffer(1, Math.ceil(c.sampleRate * len), c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol; s.connect(f).connect(g).connect(out); s.start(at); }
  private sched() { const c = this.ctx; if (!c || !this.tune || !this.cfg.sound || !this.cfg.music || document.hidden) { this.next = 0; return; } const t = TUNES[this.tune], d = 30 / t.bpm; if (!this.next || this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05; while (this.next < c.currentTime + 0.2) { const i = this.step++, b = t.bass[Math.floor(i / 4) % t.bass.length], l = t.lead[i % t.lead.length]; if (i % 2 === 0) this.note(hz(b), this.next, d * 1.6, 'triangle', 0.5, this.musG); if (l !== null) this.note(hz(l), this.next, d * 1.4, 'square', 0.09, this.musG); if (i % 4 === 2) this.noise(this.next, 0.08, 0.25, 2500, this.musG); this.next += d; } }
  sfx(k: Sfx) {
    const c = this.ctx; if (!c || !this.cfg.sound) return; const t = c.currentTime, n = (m: number, at: number, len: number, type: OscillatorType = 'triangle', v = 0.4, s = 0) => this.note(hz(m), t + at, len, type, v, this.sfxG, s);
    switch (k) {
      case 'click': n(76, 0, 0.07, 'sine', 0.3); break; case 'right': n(72, 0, 0.12); n(76, 0.08, 0.12); n(79, 0.16, 0.25); break; case 'wrong': n(52, 0, 0.18, 'sawtooth', 0.25); n(47, 0.14, 0.28, 'sawtooth', 0.25); break;
      case 'join': n(67, 0, 0.1, 'sine'); n(74, 0.09, 0.16, 'sine'); break; case 'tick': n(84, 0, 0.05, 'square', 0.12); break; case 'go': n(84, 0, 0.5, 'square', 0.22); n(72, 0, 0.5, 'triangle', 0.4); break;
      case 'boost': this.noise(t, 0.9, 0.7, 900, this.sfxG); n(45, 0, 0.8, 'sawtooth', 0.22, 4); break; case 'win': [72, 76, 79, 84, 79, 84, 88].forEach((m, i) => n(m, i * 0.11, 0.3)); break; case 'coin': n(88, 0, 0.07, 'square', 0.14); n(93, 0.07, 0.25, 'square', 0.14); break;
      case 'hit': this.noise(t, 0.25, 0.9, 500, this.sfxG); n(43, 0, 0.2, 'square', 0.25, 0.5); break; case 'jump': n(60, 0, 0.2, 'sine', 0.4, 2); break; case 'pass': n(79, 0, 0.08); n(86, 0.07, 0.16); break; case 'question': n(67, 0, 0.14, 'square', 0.16); n(67, 0.16, 0.14, 'square', 0.16); n(74, 0.32, 0.3, 'square', 0.16); break;
      case 'hatch': this.noise(t, 0.12, 0.6, 1800, this.sfxG); [79, 83, 86, 91].forEach((m, i) => n(m, 0.12 + i * 0.07, 0.2, 'sine')); break; case 'shoot': n(80, 0, 0.06, 'square', 0.05, 0.5); break;
    }
  }
  /** Engine hum; pass null to stop. */
  engine(v: number | null, boost = false) {
    const c = this.ctx; if (!c) return; if (v === null) { if (this.eng) { this.eng.o.stop(); this.eng.o2.stop(); this.eng.g.disconnect(); this.eng = null; } return; }
    if (!this.eng) { const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(); o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g).connect(this.sfxG); o.start(); o2.start(); this.eng = { o, o2, g, f }; }
    const r = 48 + Math.abs(v) * 2.6 + (boost ? 30 : 0), t = c.currentTime; this.eng.o.frequency.setTargetAtTime(r, t, 0.06); this.eng.o2.frequency.setTargetAtTime(r * 0.502, t, 0.06); this.eng.f.frequency.setTargetAtTime(260 + Math.abs(v) * 16, t, 0.08); this.eng.g.gain.setTargetAtTime(0.1 + Math.min(0.1, Math.abs(v) * 0.002), t, 0.1);
  }
}
export const audio = new Audio();
