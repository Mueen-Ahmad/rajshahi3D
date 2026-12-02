import { riverSignedDistance, type SurfaceType } from './terrainMath';

/**
 * 100% procedural Web Audio API soundscape for the Padma riverbank & Lalon Shah Mukto Moncho:
 * - Continuous Padma river wave swell & shoreline lapping (spatialized by river proximity)
 * - Soft riverside wind through rain-tree foliage
 * - Periodic distant riverbank birdsong chirps
 * - Optional gentle Baul Ektara folk drone near the stage
 * - Surface-aware footsteps (brick/mosaic tap vs grass/sand step)
 */
export class RiversideAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private riverGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private ektaraGain: GainNode | null = null;

  private birdTimer: number | null = null;
  private ektaraTimer: number | null = null;
  private enabled = true;
  private ektaraActive = true;
  private paused = false;
  private stepDistAccum = 0;

  private ensureContext() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = this.enabled && !this.paused ? 0.85 : 0;
    master.connect(ctx.destination);
    this.masterGain = master;

    // Generate reusable 3-second seamless pink/brown noise buffer
    const bufLen = ctx.sampleRate * 3;
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.02) * 0.6;
    }

    // 1. Padma River Lapping Waves
    const riverSrc = ctx.createBufferSource();
    riverSrc.buffer = noiseBuf;
    riverSrc.loop = true;

    const riverFilter = ctx.createBiquadFilter();
    riverFilter.type = 'lowpass';
    riverFilter.frequency.value = 340;
    riverFilter.Q.value = 0.8;

    const riverGain = ctx.createGain();
    riverGain.gain.value = 0.22;
    this.riverGain = riverGain;

    // Slow wave swell LFO modulating filter & volume
    const waveLfo = ctx.createOscillator();
    waveLfo.type = 'sine';
    waveLfo.frequency.value = 0.16;
    const waveFilterMod = ctx.createGain();
    waveFilterMod.gain.value = 180;
    waveLfo.connect(waveFilterMod);
    waveFilterMod.connect(riverFilter.frequency);
    waveLfo.start();

    riverSrc.connect(riverFilter);
    riverFilter.connect(riverGain);
    riverGain.connect(master);
    riverSrc.start();

    // 2. Soft Riverside Wind through Rain Trees
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 620;
    windFilter.Q.value = 1.4;

    const windGain = ctx.createGain();
    windGain.gain.value = 0.07;
    this.windGain = windGain;

    const windLfo = ctx.createOscillator();
    windLfo.type = 'sine';
    windLfo.frequency.value = 0.09;
    const windMod = ctx.createGain();
    windMod.gain.value = 0.04;
    windLfo.connect(windMod);
    windMod.connect(windGain.gain);
    windLfo.start();

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windSrc.start();

    // 3. Ektara Folk Drone Gain Node
    const ektaraGain = ctx.createGain();
    ektaraGain.gain.value = this.ektaraActive ? 0.12 : 0;
    ektaraGain.connect(master);
    this.ektaraGain = ektaraGain;

    // Periodic gentle birdsong & subtle ektara plucks
    this.scheduleBird();
    this.scheduleEktara();
  }

  public unlock() {
    this.ensureContext();
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
    this.syncMaster();
  }

  public setPaused(paused: boolean) {
    this.paused = paused;
    this.syncMaster();
  }

  public setEktaraEnabled(active: boolean) {
    this.ektaraActive = active;
    if (this.ektaraGain && this.ctx) {
      this.ektaraGain.gain.setTargetAtTime(active ? 0.12 : 0, this.ctx.currentTime, 0.25);
    }
  }

  private syncMaster() {
    if (!this.masterGain || !this.ctx) return;
    const target = this.enabled && !this.paused ? 0.85 : 0;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.15);
  }

  /**
   * Adjusts river & ektara prominence dynamically based on player position.
   */
  public updateSpatial(x: number, z: number, distMoved: number, surface: SurfaceType) {
    if (!this.ctx || !this.riverGain || !this.ektaraGain) return;
    if (!this.enabled || this.paused) return;

    const sRiver = riverSignedDistance(x, z);
    // Closer to Padma riverbank -> louder water swell
    const riverProx = Math.max(0.15, Math.min(1.0, (sRiver + 20) / 36));
    this.riverGain.gain.setTargetAtTime(0.08 + riverProx * 0.28, this.ctx.currentTime, 0.2);

    // Ektara softly resonates when near the main stage & amphitheater plaza
    const stageDist = Math.hypot(x, z);
    const stageProx = Math.max(0.2, Math.min(1.0, 1 - stageDist / 38));
    if (this.ektaraActive) {
      this.ektaraGain.gain.setTargetAtTime(0.04 + stageProx * 0.11, this.ctx.currentTime, 0.25);
    }

    // Surface-aware footsteps synced to actual horizontal distance traveled
    if (distMoved > 0.001) {
      this.stepDistAccum += distMoved;
      if (this.stepDistAccum >= 1.55) {
        this.stepDistAccum = 0;
        this.triggerFootstep(surface);
      }
    }
  }

  private triggerFootstep(surface: SurfaceType) {
    if (!this.ctx || !this.masterGain || !this.enabled || this.paused) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const pitchJitter = 0.92 + Math.random() * 0.16;

    if (surface === 'grass' || surface === 'sand') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(110 * pitchJitter, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.07);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    } else if (surface === 'water') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240 * pitchJitter, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + 0.11);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    } else {
      // Crisp stone/brick/mosaic footstep
      osc.type = 'sine';
      osc.frequency.setValueAtTime(170 * pitchJitter, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.055);
      gain.gain.setValueAtTime(0.065, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    }

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  private scheduleBird() {
    const delay = 3500 + Math.random() * 5500;
    this.birdTimer = window.setTimeout(() => {
      if (this.ctx && this.masterGain && this.enabled && !this.paused && this.ctx.state === 'running') {
        const now = this.ctx.currentTime;
        const chirps = 2 + Math.floor(Math.random() * 2);
        const baseFreq = 2100 + Math.random() * 900;
        for (let i = 0; i < chirps; i++) {
          const t = now + i * 0.14;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(baseFreq, t);
          osc.frequency.exponentialRampToValueAtTime(baseFreq * (1.2 + Math.random() * 0.25), t + 0.06);
          osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.9, t + 0.11);
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.linearRampToValueAtTime(0.028, t + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
          osc.connect(gain);
          gain.connect(this.masterGain);
          osc.start(t);
          osc.stop(t + 0.12);
        }
      }
      this.scheduleBird();
    }, delay);
  }

  private scheduleEktara() {
    // Traditional meditative Baul scale intervals in D (D3, A3, F#3, E3)
    const notes = [146.83, 220.0, 185.0, 164.81, 146.83, 293.66];
    const delay = 1400 + Math.random() * 1600;
    this.ektaraTimer = window.setTimeout(() => {
      if (
        this.ctx &&
        this.ektaraGain &&
        this.enabled &&
        this.ektaraActive &&
        !this.paused &&
        this.ctx.state === 'running'
      ) {
        const now = this.ctx.currentTime;
        const freq = notes[Math.floor(Math.random() * notes.length)];
        const osc = this.ctx.createOscillator();
        const overtone = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        // Subtle characteristic ektara pitch bend upward
        osc.frequency.exponentialRampToValueAtTime(freq * 1.03, now + 0.18);
        osc.frequency.exponentialRampToValueAtTime(freq, now + 0.65);

        overtone.type = 'triangle';
        overtone.frequency.setValueAtTime(freq * 2, now);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1400, now);
        filter.frequency.exponentialRampToValueAtTime(420, now + 1.2);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.18, now + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);

        osc.connect(filter);
        overtone.connect(filter);
        filter.connect(gain);
        gain.connect(this.ektaraGain);

        osc.start(now);
        overtone.start(now);
        osc.stop(now + 1.4);
        overtone.stop(now + 1.4);
      }
      this.scheduleEktara();
    }, delay);
  }

  public dispose() {
    if (this.birdTimer !== null) clearTimeout(this.birdTimer);
    if (this.ektaraTimer !== null) clearTimeout(this.ektaraTimer);
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
