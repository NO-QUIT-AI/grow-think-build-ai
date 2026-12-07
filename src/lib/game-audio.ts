// Free procedural game sound effects made with the browser's Web Audio API; no files or network calls.
export type Sfx = 'jump' | 'slide' | 'lane' | 'coin' | 'rescue' | 'hit' | 'over' | 'shoot' | 'boom' | 'step';

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambient: AudioNode[] = [];
  muted = false;

  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor(); this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : .6; this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }
  setMuted(muted: boolean) { this.muted = muted; if (this.master && this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : .6, this.ctx.currentTime, .03); }
  private tone(freq: number, end: number, dur: number, type: OscillatorType, vol: number, delay = 0) {
    const c = this.ctx, m = this.master; if (!c || !m) return;
    const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(g).connect(m); o.start(t); o.stop(t + dur + .02);
  }
  private noise(dur: number, vol: number, freq: number) {
    const c = this.ctx, m = this.master; if (!c || !m) return;
    const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
    s.connect(f).connect(g).connect(m); s.start();
  }
  play(kind: Sfx) {
    if (!this.ctx || this.muted) return;
    switch (kind) {
      case 'jump': this.tone(220, 660, .22, 'square', .12); break;
      case 'slide': this.noise(.25, .25, 900); break;
      case 'lane': this.noise(.08, .12, 2500); break;
      case 'coin': this.tone(988, 988, .07, 'square', .1); this.tone(1319, 1319, .18, 'square', .1, .07); break;
      case 'rescue': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, .16, 'triangle', .16, i * .09)); break;
      case 'hit': this.tone(180, 50, .3, 'sawtooth', .2); this.noise(.2, .3, 600); break;
      case 'over': [392, 330, 262, 196].forEach((f, i) => this.tone(f, f * .97, .25, 'triangle', .16, i * .18)); break;
      case 'shoot': this.tone(900, 120, .09, 'square', .08); this.noise(.06, .15, 3000); break;
      case 'boom': this.tone(120, 30, .45, 'sine', .35); this.noise(.45, .4, 400); break;
      case 'step': this.noise(.04, .08, 500); break;
    }
  }
  /** Looping low drone + wind/rumble per mode. */
  startAmbient(flavor: 'fire' | 'flood' | 'war' | 'earthquake' | 'shooter') {
    const c = this.ctx, m = this.master; if (!c || !m) return;
    this.stopAmbient();
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = flavor === 'flood' ? 'bandpass' : 'lowpass'; f.frequency.value = { fire: 700, flood: 500, war: 220, earthquake: 120, shooter: 300 }[flavor];
    const g = c.createGain(); g.gain.value = flavor === 'shooter' ? .05 : .12;
    src.connect(f).connect(g).connect(m); src.start();
    const o = c.createOscillator(), og = c.createGain(); o.type = 'triangle'; o.frequency.value = flavor === 'shooter' ? 110 : 55; og.gain.value = .05;
    o.connect(og).connect(m); o.start();
    this.ambient = [src, o];
  }
  stopAmbient() { for (const n of this.ambient) { try { (n as AudioScheduledSourceNode).stop(); } catch { /* already stopped */ } } this.ambient = []; }
  dispose() { this.stopAmbient(); void this.ctx?.close(); this.ctx = null; this.master = null; }
}
