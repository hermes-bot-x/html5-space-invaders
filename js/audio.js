// ============================================================
// audio.js — 100% procedural retro SFX via Web Audio API.
// No external audio files; everything is oscillators + noise.
// ============================================================

/** March bass line: four descending blips cycling with fleet steps. */
const MARCH_FREQS = [98.0, 92.5, 87.31, 82.41]; // G2 F#2 F2 E2

export class AudioFX {
  constructor() {
    /** @type {AudioContext|null} lazily created on first user gesture */
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.marchIndex = 0;
    this._ufoNodes = null;
  }

  /** Create the AudioContext (must be called from a user gesture). Idempotent. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.35;
      this.master.connect(this.ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.35;
    return this.muted;
  }

  // ---------- primitive helpers ----------

  _osc({ type = 'square', freq = 440, endFreq = null, dur = 0.1, vol = 0.5, when = 0 }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  _noise({ dur = 0.25, vol = 0.6, startHz = 1200, endHz = 120, when = 0 }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(startHz, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endHz), t0 + dur);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  // ---------- game SFX ----------

  /** Player laser: fast descending square zap. */
  laser() {
    this._osc({ type: 'square', freq: 950, endFreq: 320, dur: 0.12, vol: 0.32 });
  }

  /** One fleet step = one marching bass note (cycles through 4 tones). */
  march() {
    const f = MARCH_FREQS[this.marchIndex % MARCH_FREQS.length];
    this.marchIndex++;
    this._osc({ type: 'square', freq: f, dur: 0.09, vol: 0.55 });
  }

  /** Invader destroyed: crunchy noise pop + pitch drop. */
  invaderHit() {
    this._noise({ dur: 0.18, vol: 0.5, startHz: 1600, endHz: 200 });
    this._osc({ type: 'sawtooth', freq: 420, endFreq: 60, dur: 0.15, vol: 0.22 });
  }

  /** UFO destroyed: double pop. */
  ufoHit() {
    this._noise({ dur: 0.3, vol: 0.55, startHz: 2000, endHz: 120 });
    this._osc({ type: 'square', freq: 620, endFreq: 90, dur: 0.28, vol: 0.3 });
    this._osc({ type: 'square', freq: 310, endFreq: 60, dur: 0.28, vol: 0.25, when: 0.05 });
  }

  /** Player loses a ship: long descending roar. */
  playerDeath() {
    this._noise({ dur: 0.7, vol: 0.6, startHz: 900, endHz: 60 });
    this._osc({ type: 'sawtooth', freq: 320, endFreq: 30, dur: 0.7, vol: 0.35 });
  }

  /** Wave cleared: ascending 3-note fanfare. */
  waveClear() {
    this._osc({ type: 'square', freq: 392, dur: 0.12, vol: 0.3, when: 0 });
    this._osc({ type: 'square', freq: 523.25, dur: 0.12, vol: 0.3, when: 0.13 });
    this._osc({ type: 'square', freq: 659.25, dur: 0.2, vol: 0.3, when: 0.26 });
  }

  /** Game over: slow sad descent. */
  gameOver() {
    this._osc({ type: 'triangle', freq: 392, endFreq: 65, dur: 1.1, vol: 0.4 });
  }

  // ---------- UFO siren (looping) ----------

  ufoSirenStart() {
    if (!this.ctx || this.muted || this._ufoNodes) return;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.value = 380;           // siren carrier
    lfo.type = 'sine';
    lfo.frequency.value = 12;            // wobble rate
    lfoGain.gain.value = 110;            // wobble depth
    lfo.connect(lfoGain).connect(osc.frequency);

    gain.gain.value = 0.0;
    gain.gain.linearRampToValueAtTime(0.12, this.ctx.currentTime + 0.08);

    osc.connect(gain).connect(this.master);
    osc.start();
    lfo.start();
    this._ufoNodes = { osc, lfo, gain };
  }

  ufoSirenStop() {
    if (!this._ufoNodes || !this.ctx) return;
    const { osc, lfo, gain } = this._ufoNodes;
    const t = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0.0001, t + 0.1);
    osc.stop(t + 0.15);
    lfo.stop(t + 0.15);
    this._ufoNodes = null;
  }
}
