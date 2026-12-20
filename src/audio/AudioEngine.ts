export type Sfx = 'click' | 'open' | 'place' | 'road' | 'complete' | 'coin' | 'error' | 'demolish' | 'upgrade' | 'stage' | 'event' | 'good' | 'research' | 'combo' | 'request' | 'firework' | 'thunder' | 'launch';

const midi = (n: number): number => 440 * 2 ** ((n - 69) / 12);
/** Four gentle chords (bass, then voices), eight beats each. */
const CHORDS = [[41, 57, 60, 64], [38, 57, 60, 65], [43, 58, 62, 65], [36, 55, 60, 64]] as const;
const SCALE = [65, 67, 69, 72, 74, 77, 79, 81] as const;
const BEAT = 0.62;

/**
 * Every sound is synthesised, so there are no audio files to load.
 * The context starts on the first user gesture, as browsers require.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextBeat = 0;
  private beat = 0;
  private seed = 7;
  private melody = 3;
  private hostEnabled: boolean;
  private suspended = false;
  private rain: { gain: GainNode; src: AudioBufferSourceNode } | null = null;
  private rainLevel = 0;
  private music = 0.5;
  private sound = 0.7;

  constructor(hostEnabled: boolean) { this.hostEnabled = hostEnabled; }

  /** Call from a user gesture. */
  unlock(): void {
    if (this.ctx || this.suspended) { if (!this.suspended) this.resumeContext(); return; }
    if (typeof AudioContext === 'undefined') return;
    try {
      const ctx = new AudioContext();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.musicBus = ctx.createGain();
      this.sfxBus = ctx.createGain();
      const soften = ctx.createBiquadFilter();
      soften.type = 'lowpass';
      soften.frequency.value = 2600;
      this.musicBus.connect(soften).connect(this.master);
      this.sfxBus.connect(this.master);
      const limiter = ctx.createDynamicsCompressor();
      this.master.connect(limiter).connect(ctx.destination);
      this.applyLevels();
      this.startMusic();
    } catch { this.ctx = null; }
  }
  private resumeContext(): void { if (this.ctx?.state === 'suspended' && this.hostEnabled) void this.ctx.resume(); }

  setHostEnabled(on: boolean): void { this.hostEnabled = on; this.applyLevels(); }
  /** Volumes run from 0 to 1. */
  setMusic(level: number): void { this.music = level; this.applyLevels(); if (level > 0) this.startMusic(); else this.stopMusic(); }
  setSound(level: number): void { this.sound = level; this.applyLevels(); }

  /** The host paused the game: no audio work at all until it resumes. */
  suspend(): void { this.suspended = true; this.stopMusic(); void this.ctx?.suspend(); }
  resume(): void { this.suspended = false; if (!this.ctx) return; this.resumeContext(); this.startMusic(); }

  private applyLevels(): void {
    if (!this.ctx || !this.master || !this.musicBus || !this.sfxBus) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.hostEnabled ? 0.8 : 0, t, 0.02);
    this.musicBus.gain.setTargetAtTime(this.music * 0.68, t, 0.1);
    this.sfxBus.gain.setTargetAtTime(this.sound * 0.8, t, 0.02);
    if (!this.hostEnabled) void this.ctx.suspend(); else if (!this.suspended) void this.ctx.resume();
  }

  private voice(bus: GainNode | null, type: OscillatorType, freq: number, at: number, length: number, level: number, attack = 0.005, slideTo?: number): void {
    const ctx = this.ctx;
    if (!ctx || !bus) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(level, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(bus);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }
  private noise(at: number, length: number, level: number, cutoff: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus) return;
    const n = Math.floor(ctx.sampleRate * length);
    const buffer = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buffer.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    src.buffer = buffer;
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    gain.gain.value = level;
    src.connect(filter).connect(gain).connect(this.sfxBus);
    src.start(at);
  }

  /** A soft hiss while it rains. 0 = dry, 1 = pouring. */
  setRain(level: number): void {
    const want = Math.round(level * 20) / 20;
    if (want === this.rainLevel || !this.ctx || !this.sfxBus) return;
    this.rainLevel = want;
    const t = this.ctx.currentTime;
    if (!this.rain && want > 0) {
      const n = this.ctx.sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const d = buffer.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const band = this.ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1500;
      band.Q.value = 0.4;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      src.connect(band).connect(gain).connect(this.sfxBus);
      src.start();
      this.rain = { gain, src };
    }
    this.rain?.gain.gain.setTargetAtTime(want * 0.07, t, 0.4);
    if (want === 0 && this.rain) { this.rain.src.stop(t + 2); this.rain = null; }
  }

  play(name: Sfx): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this.sound === 0 || !this.hostEnabled) return;
    const t = ctx.currentTime + 0.005;
    const s = (type: OscillatorType, note: number, delay: number, length: number, level: number, slide?: number): void =>
      this.voice(this.sfxBus, type, midi(note), t + delay, length, level, 0.004, slide ? midi(slide) : undefined);
    switch (name) {
      case 'click': s('square', 76, 0, 0.05, 0.1); break;
      case 'open': s('triangle', 67, 0, 0.07, 0.25); s('triangle', 74, 0.05, 0.09, 0.22); break;
      case 'place': this.noise(t, 0.16, 0.55, 700); s('triangle', 48, 0, 0.14, 0.5, 40); s('square', 64, 0.05, 0.06, 0.08); break;
      case 'road': this.noise(t, 0.09, 0.35, 1200); s('triangle', 52, 0, 0.07, 0.3); break;
      case 'complete': [72, 76, 79].forEach((n, i) => s('triangle', n, i * 0.07, 0.22, 0.28)); break;
      case 'coin': s('square', 83, 0, 0.07, 0.11); s('square', 88, 0.07, 0.22, 0.11); break;
      case 'error': s('square', 50, 0, 0.1, 0.12); s('square', 46, 0.1, 0.14, 0.12); break;
      case 'demolish': this.noise(t, 0.4, 0.7, 480); s('triangle', 45, 0, 0.3, 0.45, 28); break;
      case 'upgrade': [67, 71, 74, 79].forEach((n, i) => s('square', n, i * 0.06, 0.14, 0.09)); break;
      case 'research': [69, 76, 81, 88].forEach((n, i) => s('sine', n, i * 0.09, 0.4, 0.22)); break;
      case 'event': s('triangle', 64, 0, 0.18, 0.3); s('triangle', 69, 0.16, 0.3, 0.3); break;
      case 'combo': [67, 72, 76, 79, 84].forEach((n, i) => { s('triangle', n, i * 0.065, 0.3, 0.24); s('square', n + 12, i * 0.065, 0.1, 0.04); }); break;
      case 'request': s('sine', 76, 0, 0.12, 0.24); s('sine', 81, 0.12, 0.24, 0.24); break;
      case 'firework': this.noise(t, 0.5, 0.2, 500 + Math.random() * 500); s('sine', 46, 0, 0.25, 0.2, 34); break;
      case 'launch': this.noise(t, 4, 0.5, 260); this.noise(t + 0.2, 3, 0.25, 900); break;
      case 'thunder': this.noise(t + 0.9, 2.4, 0.35, 170); break;
      case 'good': [72, 79].forEach((n, i) => s('triangle', n, i * 0.1, 0.25, 0.26)); break;
      case 'stage': [60, 64, 67, 72, 67, 72, 76, 79].forEach((n, i) => { s('square', n, i * 0.13, 0.3, 0.09); s('triangle', n - 12, i * 0.13, 0.35, 0.25); }); break;
    }
  }

  private random(): number { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }

  private startMusic(): void {
    if (!this.ctx || this.timer || this.music === 0 || this.suspended) return;
    this.nextBeat = this.ctx.currentTime + 0.15;
    this.timer = setInterval(() => this.schedule(), 120);
  }
  private stopMusic(): void { if (this.timer) clearInterval(this.timer); this.timer = null; }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (this.nextBeat < ctx.currentTime) this.nextBeat = ctx.currentTime + 0.05;
    while (this.nextBeat < ctx.currentTime + 0.4) {
      this.playBeat(this.beat++, this.nextBeat);
      this.nextBeat += BEAT;
    }
  }
  private playBeat(beat: number, at: number): void {
    const chord = CHORDS[Math.floor(beat / 8) % CHORDS.length] as readonly number[];
    const b = beat % 8;
    if (b === 0) chord.slice(1).forEach((n) => this.voice(this.musicBus, 'triangle', midi(n), at, BEAT * 8, 0.12, 1.2));
    if (b === 0 || b === 5) this.voice(this.musicBus, 'sine', midi(chord[0] as number), at, BEAT * 3, 0.38, 0.03);
    if (b % 2 === 1) this.voice(this.musicBus, 'sine', midi((chord[1 + (beat % 3)] as number) + 12), at, 0.7, 0.1);
    // A wandering melody that rests for half of every 32 beats.
    if (beat % 32 < 18 && this.random() < 0.55) {
      this.melody = Math.max(0, Math.min(SCALE.length - 1, this.melody + Math.round(this.random() * 4 - 2)));
      this.voice(this.musicBus, 'triangle', midi(SCALE[this.melody] as number), at + (this.random() < 0.3 ? BEAT / 2 : 0), 1.1, 0.17, 0.01);
    }
  }
}
