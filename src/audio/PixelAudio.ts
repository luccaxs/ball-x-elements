import { ElementId } from '../core/types';

/**
 * Motor de Áudio Souls-like (Web Audio API 100% offline):
 * - Reverb de catedral gerado proceduralmente (ConvolverNode)
 * - Trilha Sonora Dark Fantasy (Órgão/Coral gótico em Ré menor/Frígio + Harpa sombria + Tímpanos de guerra)
 * - Efeitos sonoros encorpados com impacto sub-grave, brilho metálico e sino de bronze
 */
export class PixelAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  public muted = false;
  public musicMuted = false;
  public masterVolume = 0.85;
  public musicVolume = 0.7;
  public sfxVolume = 0.9;
  public intenseMode = false; // Ativa tímpanos mais fortes em Chefes e Coliseu!

  private static readonly STORAGE_KEY = 'ball_x_elements_audio_v1';

  constructor() {
    this.loadSettings();
  }

  private loadSettings(): void {
    try {
      const raw = window.localStorage.getItem(PixelAudio.STORAGE_KEY);
      if (!raw) return;
      const p = JSON.parse(raw) as Partial<{
        muted: boolean;
        masterVolume: number;
        musicVolume: number;
        sfxVolume: number;
      }>;
      if (typeof p.muted === 'boolean') this.muted = p.muted;
      if (typeof p.masterVolume === 'number') this.masterVolume = Math.max(0, Math.min(1, p.masterVolume));
      if (typeof p.musicVolume === 'number') this.musicVolume = Math.max(0, Math.min(1, p.musicVolume));
      if (typeof p.sfxVolume === 'number') this.sfxVolume = Math.max(0, Math.min(1, p.sfxVolume));
    } catch {
      // ignore
    }
  }

  private saveSettings(): void {
    try {
      window.localStorage.setItem(
        PixelAudio.STORAGE_KEY,
        JSON.stringify({
          muted: this.muted,
          masterVolume: this.masterVolume,
          musicVolume: this.musicVolume,
          sfxVolume: this.sfxVolume,
        })
      );
    } catch {
      // ignore
    }
  }

  private musicTimer: number | null = null;
  private stepIdx = 0;
  private musicStarted = false;

  // Progressão sombria em Ré menor / Frígio (estilo Dark Souls / Bloodborne)
  // Frequências em Hz: [baixo, quinta, terça/tensão, oitava]
  private readonly chords: number[][] = [
    [73.42, 146.83, 174.61, 220.0], // Dm
    [58.27, 116.54, 174.61, 233.08], // Bb
    [98.0, 146.83, 196.0, 233.08], // Gm
    [55.0, 110.0, 164.81, 220.0], // A5 / A
    [73.42, 146.83, 174.61, 261.63], // Dm7
    [65.41, 130.81, 196.0, 261.63], // C
    [58.27, 116.54, 155.56, 233.08], // Bb(b5) / tensão frígia
    [55.0, 110.0, 138.59, 220.0], // A7 (resolução gótica)
  ];

  private readonly bellNotes = [587.33, 523.25, 440.0, 392.0, 349.23, 329.63, 440.0, 554.37];

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume;
      this.sfxGain.connect(this.masterGain);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicMuted ? 0 : this.musicVolume * 0.62;
      this.musicGain.connect(this.masterGain);

      // Reverb sintético de catedral (2.2s de cauda quente)
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.buildCathedralImpulse(this.ctx, 2.2, 2.6);
      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 0.45;
      this.reverbNode.connect(this.reverbSend);
      this.reverbSend.connect(this.masterGain);

      // Barramento de música que respeita musicVolume inclusive no reverb
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 1;
      this.musicBus.connect(this.musicGain);
      const musicRevTap = this.ctx.createGain();
      musicRevTap.gain.value = 0.7;
      this.musicGain.connect(musicRevTap);
      musicRevTap.connect(this.reverbNode);

      // Buffer de ruído branco para explosões, vento, gelo e pratos
      this.noiseBuffer = this.buildNoiseBuffer(this.ctx, 1.0);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private buildCathedralImpulse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * duration);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.45;
      }
    }
    return buf;
  }

  private buildNoiseBuffer(ctx: AudioContext, duration: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && !this.musicStarted) {
      this.startSoundtrack();
    }
  }

  private applyGains(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, now, 0.04);
    }
    if (this.musicGain) {
      this.musicGain.gain.setTargetAtTime(this.musicMuted ? 0 : this.musicVolume * 0.62, now, 0.04);
    }
    if (this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.04);
    }
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    this.saveSettings();
    if (!mute) this.unlock();
    this.applyGains();
  }

  public setMasterVolume(val: number): void {
    this.masterVolume = Math.max(0, Math.min(1, val));
    if (this.masterVolume > 0 && this.muted) this.muted = false;
    this.saveSettings();
    this.unlock();
    this.applyGains();
  }

  public setMusicVolume(val: number): void {
    this.musicVolume = Math.max(0, Math.min(1, val));
    this.musicMuted = this.musicVolume <= 0.001;
    this.saveSettings();
    this.unlock();
    this.applyGains();
  }

  public setSfxVolume(val: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, val));
    this.saveSettings();
    this.unlock();
    this.applyGains();
  }

  public setIntenseMode(intense: boolean): void {
    this.intenseMode = intense;
  }

  // === TRILHA SONORA SOULS-LIKE (ÓRGÃO + CORAL + TÍMPANOS + SINOS) ===

  public startSoundtrack(): void {
    if (this.musicStarted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.musicStarted = true;
    this.stepIdx = 0;

    const beatMs = 1500; // Tempo solene e épico (40 BPM por pulso / compasso lento)
    const tick = () => {
      if (!this.muted && !this.musicMuted && this.ctx && this.ctx.state === 'running') {
        this.playMusicBar(this.stepIdx);
        this.stepIdx += 1;
      }
      this.musicTimer = window.setTimeout(tick, beatMs);
    };
    tick();
  }

  private playMusicBar(step: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain || !this.reverbNode) return;

    const now = ctx.currentTime;
    const chord = this.chords[Math.floor(step / 2) % this.chords.length];

    // A cada 2 pulsos, sustenta o acorde de Órgão/Coral sombrio
    if (step % 2 === 0) {
      chord.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = i === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        // Leve desafinação orgânica de coral/órgão
        osc.detune.setValueAtTime(i % 2 === 0 ? -5 : 6, now);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(i === 0 ? 280 : 620, now);
        filter.Q.value = 1.4;

        const peak = i === 0 ? 0.11 : 0.065;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(peak, now + 0.55);
        gain.gain.setValueAtTime(peak * 0.85, now + 2.2);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 3.15);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.musicBus ?? this.musicGain!);

        osc.start(now);
        osc.stop(now + 3.25);
      });
    }

    // Tímpano de guerra grave (mais forte em Chefes e Coliseu)
    const drumVol = this.intenseMode ? 0.24 : 0.12;
    this.playTimpani(now, chord[0], drumVol);
    if (this.intenseMode) {
      this.playTimpani(now + 0.75, chord[0] * 1.25, drumVol * 0.65);
      this.playTimpani(now + 1.12, chord[0], drumVol * 0.5);
    }

    // Harpa/Sino melancólico em eco de catedral
    const note = this.bellNotes[step % this.bellNotes.length];
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(note, now + 0.18);
    g.gain.setValueAtTime(0.001, now + 0.18);
    g.gain.linearRampToValueAtTime(0.045, now + 0.22);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 1.45);
    osc.connect(g);
    g.connect(this.musicBus ?? this.musicGain!);
    osc.start(now + 0.18);
    osc.stop(now + 1.5);
  }

  private playTimpani(when: number, baseFreq: number, volume: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(Math.max(48, baseFreq * 1.4), when);
    osc.frequency.exponentialRampToValueAtTime(Math.max(36, baseFreq * 0.78), when + 0.28);

    gain.gain.setValueAtTime(0.001, when);
    gain.gain.linearRampToValueAtTime(volume, when + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, when + 0.55);

    osc.connect(gain);
    gain.connect(this.musicBus ?? this.musicGain);
    osc.start(when);
    osc.stop(when + 0.6);
  }

  // === SFX ROBUSTOS SOULS-LIKE ===

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume = 0.1,
    delay = 0,
    withReverb = true
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(28, endFreq), now + duration);
    }

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(type === 'sawtooth' ? 1800 : 2800, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    if (withReverb && this.reverbNode) gain.connect(this.reverbNode);

    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  private noiseBurst(duration: number, filterFreq: number, volume: number, delay = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || !this.noiseBuffer) return;

    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.value = 1.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    if (this.reverbNode) gain.connect(this.reverbNode);

    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public playBounce(): void {
    this.tone(140, 72, 0.08, 'triangle', 0.085, 0, false);
  }

  public playPillar(): void {
    this.tone(310, 180, 0.1, 'triangle', 0.08, 0, true);
  }

  public playCast(el: ElementId): void {
    switch (el) {
      case 'fogo':
        this.tone(180, 68, 0.18, 'sawtooth', 0.09);
        this.noiseBurst(0.16, 650, 0.09);
        break;
      case 'agua':
        this.tone(240, 440, 0.15, 'triangle', 0.08);
        this.noiseBurst(0.15, 1100, 0.06);
        break;
      case 'terra':
        this.tone(110, 44, 0.2, 'sawtooth', 0.12);
        this.noiseBurst(0.14, 320, 0.1);
        break;
      case 'vento':
        this.noiseBurst(0.14, 1650, 0.08);
        this.tone(520, 260, 0.11, 'triangle', 0.06);
        break;
      case 'raio':
        this.noiseBurst(0.12, 2600, 0.11);
        this.tone(920, 190, 0.16, 'sawtooth', 0.09);
        break;
      case 'luz':
        this.tone(587, 1174, 0.18, 'sine', 0.08);
        this.tone(880, 1320, 0.16, 'triangle', 0.05, 0.02);
        break;
      case 'sombra':
        this.tone(150, 58, 0.22, 'sawtooth', 0.1);
        this.tone(220, 110, 0.2, 'sine', 0.06, 0.03);
        break;
      case 'veneno':
        this.tone(260, 140, 0.16, 'triangle', 0.08);
        this.noiseBurst(0.14, 900, 0.06);
        break;
    }
  }

  /** Sino solene de bronze + acorde épico para Supremo, Level Up e Baús */
  public playUltimate(): void {
    this.tone(146.83, 146.83, 0.65, 'sawtooth', 0.11, 0, true);
    this.tone(293.66, 293.66, 0.6, 'triangle', 0.09, 0.04, true);
    this.tone(440.0, 440.0, 0.7, 'sine', 0.09, 0.08, true);
    this.tone(587.33, 587.33, 0.85, 'sine', 0.07, 0.12, true);
    this.noiseBurst(0.22, 500, 0.08, 0);
  }

  public playSpellClash(): void {
    this.tone(680, 240, 0.12, 'sawtooth', 0.08);
    this.noiseBurst(0.1, 2200, 0.09);
  }

  public playHit(crit = false): void {
    if (crit) {
      // Impacto pesado estilo Souls parry/riposte!
      this.tone(110, 42, 0.22, 'sawtooth', 0.15);
      this.tone(520, 180, 0.16, 'triangle', 0.1, 0.02);
      this.noiseBurst(0.15, 1400, 0.11);
    } else {
      this.tone(160, 62, 0.12, 'triangle', 0.1);
      this.noiseBurst(0.08, 900, 0.06);
    }
  }

  public playFreeze(): void {
    this.tone(1180, 1760, 0.18, 'sine', 0.08);
    this.noiseBurst(0.14, 3200, 0.07);
  }

  public playHeal(): void {
    this.tone(293.66, 440, 0.22, 'sine', 0.08);
    this.tone(440, 587.33, 0.28, 'triangle', 0.07, 0.08);
  }

  public playKO(): void {
    // Grande sino fúnebre Souls-like ("HEIR OF FIRE DESTROYED")
    this.tone(98, 46, 0.85, 'sawtooth', 0.15, 0, true);
    this.tone(196, 196, 1.1, 'triangle', 0.11, 0.05, true);
    this.tone(293.66, 293.66, 1.2, 'sine', 0.1, 0.14, true);
    this.tone(440, 440, 1.3, 'sine', 0.08, 0.22, true);
    this.noiseBurst(0.35, 380, 0.12, 0);
  }

  public playClick(): void {
    this.tone(360, 520, 0.06, 'triangle', 0.065, 0, false);
  }
}
