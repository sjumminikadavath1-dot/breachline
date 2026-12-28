import type { WeaponId } from './types';

/**
 * Cinematic multi-layer Web Audio FPS foley synthesizer with procedural
 * Mediterranean courtyard convolution reverb, bolt-cycle clicks, bouncing brass
 * shell casings, 4-stage reload foley, and crisp escalating elimination chimes.
 */
export class TacticalAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private windStarted = false;
  private externalBuffers = new Map<string, AudioBuffer>();
  private muted = false;

  /** Optional hook: drop exported Higgsfield SFX .mp3/.wav clips in /sfx/ to override synth cues. */
  async loadExternalSfx(key: string, url: string) {
    if (!this.ctx) return;
    try {
      const res = await fetch(url);
      if (!res.ok) return;
      const arr = await res.arrayBuffer();
      const buf = await this.ctx.decodeAudioData(arr);
      this.externalBuffers.set(key, buf);
    } catch {
      // keep built-in procedural foley fallback
    }
  }

  private playExternal(key: string, volume = 1): boolean {
    const ctx = this.ready();
    const buf = this.externalBuffers.get(key);
    if (!ctx || !buf || !this.masterGain) return false;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = volume;
    src.connect(g);
    this.route(g, 0.25);
    src.start();
    return true;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.92;
      this.masterGain.connect(this.ctx.destination);

      this.buildNoiseBuffer();
      this.buildCourtyardReverb();
      this.startCourtyardWind();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  /** Soft filtered golden-hour desert breeze through the sandstone courtyard. */
  private startCourtyardWind() {
    if (!this.ctx || !this.masterGain || this.windStarted) return;
    this.windStarted = true;
    const sr = this.ctx.sampleRate;
    const len = sr * 3.0;
    const buf = this.ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      d[i] = last * 2.8;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 0.7;

    const g = this.ctx.createGain();
    g.gain.value = 0.032;

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain) this.masterGain.gain.value = muted ? 0 : 0.92;
  }

  private buildNoiseBuffer() {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 0.9;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  /** Build a realistic sunlit stone courtyard impulse response for gun echoes & footsteps. */
  private buildCourtyardReverb() {
    if (!this.ctx || !this.masterGain) return;
    const sr = this.ctx.sampleRate;
    const dur = 0.72;
    const len = Math.floor(sr * dur);
    const ir = this.ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const decay = Math.pow(1 - t, 3.2);
        // Discrete sandstone early wall slapbacks + diffuse tail
        const early =
          i === Math.floor(sr * 0.042) || i === Math.floor(sr * 0.088) || i === Math.floor(sr * 0.145)
            ? 0.55
            : 0;
        d[i] = ((Math.random() * 2 - 1) * decay * 0.42 + early) * (ch === 0 ? 1 : 0.96);
      }
    }
    this.reverbNode = this.ctx.createConvolver();
    this.reverbNode.buffer = ir;
    this.reverbSend = this.ctx.createGain();
    this.reverbSend.gain.value = 0.34;
    this.reverbNode.connect(this.reverbSend);
    this.reverbSend.connect(this.masterGain);
  }

  private ready(): AudioContext | null {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  private route(node: AudioNode, sendReverb = 0.25) {
    if (!this.masterGain) return;
    node.connect(this.masterGain);
    if (this.reverbNode && sendReverb > 0 && this.ctx) {
      const g = this.ctx.createGain();
      g.gain.value = sendReverb;
      node.connect(g);
      g.connect(this.reverbNode);
    }
  }

  private burstNoise(
    dur: number,
    freq: number,
    q: number,
    gainPeak: number,
    type: BiquadFilterType = 'bandpass',
    delay = 0,
    reverbAmt = 0.28
  ) {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t);
    filter.Q.setValueAtTime(q, t);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainPeak, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(filter);
    filter.connect(g);
    this.route(g, reverbAmt);
    src.start(t);
    src.stop(t + dur + 0.03);
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    dur: number,
    gainPeak: number,
    wave: OscillatorType = 'triangle',
    delay = 0,
    reverbAmt = 0.1
  ) {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(freqStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainPeak, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(g);
    this.route(g, reverbAmt);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  /** Metallic brass shell casing bouncing twice onto sandstone floor! */
  private playShellDrop(delay: number, v: number) {
    const base = 4200 + Math.random() * 900;
    this.tone(base, base * 0.96, 0.035, 0.024 * v, 'sine', delay, 0.18);
    this.tone(base * 1.07, base * 1.02, 0.028, 0.015 * v, 'triangle', delay + 0.11 + Math.random() * 0.04, 0.18);
  }

  playShot(weaponId: WeaponId, volume = 1) {
    const v = Math.min(1, Math.max(0.08, volume));
    if (this.playExternal(weaponId, v)) return;
    switch (weaponId) {
      case 'blade':
        this.burstNoise(0.12, 2600, 1.4, 0.16 * v, 'highpass', 0, 0.08);
        this.tone(320, 110, 0.07, 0.05 * v, 'sine', 0.01, 0);
        return;
      case 'pulse':
        this.burstNoise(0.09, 2100, 1.1, 0.24 * v, 'bandpass', 0, 0.42);
        this.tone(240, 58, 0.08, 0.18 * v, 'triangle', 0, 0.12);
        this.tone(920, 420, 0.026, 0.08 * v, 'square', 0.032, 0); // slide snap
        if (v > 0.7) this.playShellDrop(0.28 + Math.random() * 0.1, v);
        return;
      case 'sting':
        // Heavy cinematic hand-cannon crack + courtyard slapback
        this.burstNoise(0.22, 1150, 0.75, 0.42 * v, 'lowpass', 0, 0.72);
        this.burstNoise(0.06, 3800, 1.1, 0.22 * v, 'highpass', 0, 0.35);
        this.tone(185, 36, 0.18, 0.34 * v, 'sawtooth', 0, 0.25);
        this.tone(780, 210, 0.095, 0.11 * v, 'sine', 0.008, 0.2);
        return;
      case 'viper':
        this.burstNoise(0.055, 2900, 1.3, 0.16 * v, 'bandpass', 0, 0.26);
        this.tone(195, 72, 0.045, 0.1 * v, 'triangle', 0, 0.08);
        this.tone(1400, 620, 0.018, 0.045 * v, 'square', 0.026, 0);
        if (v > 0.7 && Math.random() < 0.38) this.playShellDrop(0.26, v * 0.6);
        return;
      case 'shade':
        // Tactical baffle-suppressed hiss + mechanical bolt carrier clack
        this.burstNoise(0.072, 3400, 0.95, 0.18 * v, 'bandpass', 0, 0.14);
        this.tone(165, 58, 0.055, 0.13 * v, 'sine', 0, 0.05);
        this.tone(1100, 520, 0.024, 0.065 * v, 'triangle', 0.028, 0);
        if (v > 0.7) this.playShellDrop(0.29 + Math.random() * 0.08, v * 0.75);
        return;
      case 'guardian':
        this.burstNoise(0.18, 1520, 0.85, 0.34 * v, 'bandpass', 0, 0.62);
        this.burstNoise(0.045, 4200, 1.4, 0.18 * v, 'highpass', 0, 0.25);
        this.tone(215, 44, 0.15, 0.28 * v, 'sawtooth', 0, 0.18);
        this.tone(980, 410, 0.032, 0.08 * v, 'square', 0.04, 0);
        if (v > 0.7) this.playShellDrop(0.32, v);
        return;
      case 'razor':
        // Punchy AAA tactical rifle: supersonic whip + chest sub + bolt cycle + stone echo + shell!
        this.burstNoise(0.135, 1680, 0.78, 0.34 * v, 'bandpass', 0, 0.58);
        this.burstNoise(0.035, 4600, 1.1, 0.2 * v, 'highpass', 0, 0.25);
        this.tone(168, 38, 0.115, 0.29 * v, 'sawtooth', 0, 0.15);
        this.tone(640, 190, 0.042, 0.09 * v, 'square', 0.008, 0);
        this.tone(1180, 540, 0.022, 0.06 * v, 'triangle', 0.042, 0); // bolt cycle
        if (v > 0.7) this.playShellDrop(0.28 + Math.random() * 0.1, v * 0.85);
        return;
      case 'titan':
        // Thunderous .50 caliber anti-materiel cannon + canyon tail + bolt action cycle!
        this.burstNoise(0.46, 860, 0.45, 0.54 * v, 'lowpass', 0, 0.92);
        this.burstNoise(0.09, 3400, 0.8, 0.3 * v, 'highpass', 0, 0.48);
        this.tone(142, 24, 0.38, 0.44 * v, 'sawtooth', 0, 0.32);
        // Mechanical bolt pull & slam
        this.tone(640, 420, 0.06, 0.09 * v, 'square', 0.42, 0.1);
        this.tone(420, 880, 0.07, 0.11 * v, 'triangle', 0.58, 0.12);
        if (v > 0.7) this.playShellDrop(0.72, v * 1.1);
        return;
    }
  }

  playHit(headshot: boolean) {
    if (headshot) {
      // Iconic ultra-crisp helmet crack + harmonic metallic headshot dink!
      this.tone(2240, 2980, 0.11, 0.26, 'sine', 0, 0.25);
      this.tone(3480, 2920, 0.085, 0.16, 'triangle', 0.008, 0.2);
      this.burstNoise(0.042, 5200, 2.2, 0.19, 'highpass', 0, 0.12);
    } else {
      this.tone(420, 190, 0.055, 0.13, 'triangle', 0, 0.06);
      this.burstNoise(0.03, 1400, 1.5, 0.09, 'bandpass', 0, 0.05);
    }
  }

  playKill(streak: number) {
    const notes = [440, 523.25, 659.25, 783.99, 1046.5];
    const base = notes[Math.min(Math.max(0, streak - 1), notes.length - 1)];
    this.tone(base, base * 1.015, 0.28, 0.18, 'triangle', 0, 0.45);
    this.tone(base * 1.5, base * 1.52, 0.36, 0.13, 'sine', 0.025, 0.48);
    this.tone(110, 52, 0.18, 0.16, 'sine', 0, 0.22); // low cinematic impact thump
    if (streak >= 3) {
      this.tone(base * 2.0, base * 2.01, 0.48, 0.11, 'sine', 0.06, 0.55);
    }
  }

  playReload() {
    // 4-stage crisp tactical reload foley
    this.tone(540, 320, 0.045, 0.09, 'square', 0, 0.05); // mag release click
    this.burstNoise(0.09, 1100, 1.8, 0.08, 'bandpass', 0.14, 0.08); // mag slide out
    this.tone(240, 110, 0.06, 0.14, 'triangle', 0.48, 0.1); // mag lock thud
    this.tone(680, 1040, 0.075, 0.12, 'triangle', 0.72, 0.12); // bolt rack clack
  }

  playFootstep(volume = 0.065) {
    const grit = 520 + Math.random() * 240;
    this.burstNoise(0.05, grit, 1.4, volume, 'lowpass', 0, 0.22);
    this.burstNoise(0.032, 2600 + Math.random() * 600, 1.8, volume * 0.35, 'highpass', 0.012, 0.1);
  }

  playBuy() {
    this.tone(680, 1020, 0.09, 0.13, 'triangle', 0, 0.2);
    this.tone(1020, 1360, 0.11, 0.09, 'sine', 0.045, 0.25);
  }

  playBarrierDrop() {
    this.tone(180, 520, 0.42, 0.18, 'sawtooth', 0, 0.55);
    this.tone(480, 720, 0.48, 0.14, 'sine', 0.09, 0.6);
    this.burstNoise(0.32, 650, 0.9, 0.12, 'lowpass', 0, 0.45);
  }

  playSpikeTick(urgency: number) {
    const freq = 1040 + urgency * 940;
    this.tone(freq, freq * 0.97, 0.065, 0.15 + urgency * 0.09, 'sine', 0, 0.38);
    if (urgency > 0.65) {
      this.tone(freq * 1.5, freq * 1.5, 0.042, 0.08, 'square', 0.02, 0.25);
    }
  }

  playSpikePlant() {
    this.tone(280, 620, 0.28, 0.17, 'triangle', 0, 0.45);
    this.tone(620, 930, 0.26, 0.14, 'sine', 0.18, 0.48);
  }

  playSpikeDefuse() {
    this.tone(523.25, 523.25, 0.16, 0.15, 'triangle', 0, 0.45);
    this.tone(659.25, 659.25, 0.16, 0.15, 'triangle', 0.12, 0.45);
    this.tone(783.99, 1046.5, 0.42, 0.2, 'sine', 0.24, 0.6);
  }

  playSpikeExplode() {
    this.burstNoise(0.82, 210, 0.42, 0.62, 'lowpass', 0, 0.95);
    this.tone(118, 22, 0.78, 0.48, 'sawtooth', 0, 0.55);
  }

  playRoundWin(won: boolean) {
    if (won) {
      this.tone(392, 392, 0.2, 0.15, 'triangle', 0, 0.48);
      this.tone(523.25, 523.25, 0.24, 0.15, 'triangle', 0.12, 0.48);
      this.tone(659.25, 659.25, 0.52, 0.18, 'sine', 0.24, 0.62);
    } else {
      this.tone(293.66, 261.63, 0.24, 0.15, 'sawtooth', 0, 0.45);
      this.tone(220, 174.61, 0.54, 0.18, 'triangle', 0.18, 0.55);
    }
  }

  playAbility(kind: 'dash' | 'smoke' | 'flash' | 'heal' | 'wall' | 'recon' | 'frag' | 'ult') {
    switch (kind) {
      case 'dash':
        this.burstNoise(0.24, 1400, 0.85, 0.25, 'bandpass', 0, 0.35);
        this.tone(720, 210, 0.2, 0.16, 'sine', 0, 0.2);
        break;
      case 'smoke':
        this.burstNoise(0.38, 860, 0.65, 0.24, 'lowpass', 0, 0.45);
        break;
      case 'flash':
        this.tone(1680, 4400, 0.14, 0.2, 'sine', 0, 0.55);
        this.burstNoise(0.2, 4200, 1.4, 0.24, 'highpass', 0.08, 0.65);
        break;
      case 'heal':
        this.tone(440, 880, 0.38, 0.16, 'sine', 0, 0.42);
        this.tone(660, 1100, 0.32, 0.12, 'triangle', 0.09, 0.42);
        break;
      case 'wall':
        this.tone(160, 520, 0.32, 0.22, 'sawtooth', 0, 0.45);
        break;
      case 'recon':
        this.tone(920, 1480, 0.24, 0.18, 'sine', 0, 0.55);
        this.tone(1480, 920, 0.34, 0.12, 'sine', 0.18, 0.6);
        break;
      case 'frag':
        this.burstNoise(0.48, 460, 0.45, 0.48, 'lowpass', 0, 0.85);
        this.tone(145, 30, 0.42, 0.36, 'sawtooth', 0, 0.4);
        break;
      case 'ult':
        this.tone(196, 880, 0.52, 0.24, 'sawtooth', 0, 0.65);
        this.tone(440, 1320, 0.58, 0.16, 'sine', 0.08, 0.7);
        break;
    }
  }
}
