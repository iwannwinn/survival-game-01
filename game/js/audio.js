// audio.js — tiny synthesized sounds (WebAudio, no audio files): chops,
// pickups, crafts, wolf growls and the dawn chime. Silent until the first
// click or keypress, as browsers require.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    } catch {
      this.ctx = null;
    }
  }

  tone(freq, dur, type = 'sine', gain = 0.12, slide = 0) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slide !== 0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t0 + dur);
      g.gain.setValueAtTime(gain, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      // Sound is garnish; a game that cannot beep still plays.
    }
  }

  noise(dur = 0.08, gain = 0.1, low = 800) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = low;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gain, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.ctx.destination);
      src.start(t0);
    } catch {
      // Ignore.
    }
  }

  chop() {
    this.noise(0.07, 0.14, 900);
    this.tone(140, 0.08, 'square', 0.05, -60);
  }

  pickup() {
    this.tone(660, 0.09, 'sine', 0.09, 220);
  }

  craft() {
    this.tone(440, 0.1, 'triangle', 0.1);
    setTimeout(() => this.tone(660, 0.12, 'triangle', 0.1), 90);
  }

  hit() {
    this.noise(0.1, 0.16, 500);
    this.tone(90, 0.12, 'square', 0.08, -30);
  }

  hurt() {
    this.tone(220, 0.18, 'sawtooth', 0.09, -120);
  }

  growl() {
    this.tone(70, 0.5, 'sawtooth', 0.07, 25);
  }

  eat() {
    this.tone(520, 0.07, 'sine', 0.1, 160);
    setTimeout(() => this.tone(700, 0.08, 'sine', 0.08, 120), 70);
  }

  chime() {
    [523, 659, 784].forEach((f, i) => setTimeout(() => this.tone(f, 0.22, 'triangle', 0.09), i * 110));
  }

  gameover() {
    [392, 330, 262].forEach((f, i) => setTimeout(() => this.tone(f, 0.3, 'triangle', 0.1), i * 160));
  }

  click() {
    this.tone(880, 0.05, 'sine', 0.06);
  }
}
