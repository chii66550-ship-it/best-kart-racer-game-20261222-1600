// Fully synthesized WebAudio: engine hum, countdown beeps, pickups,
// boosts, thuds, jingles and a little original dusk-pop music loop.
// No audio files. The context is created on the first user gesture.

export class KartAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.musicTimer = 0;
    this.noteIx = 0;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.55;
      this.master.connect(this.ctx.destination);
      // Engine: two detuned saws through a lowpass, pitch follows speed.
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 900;
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = "sawtooth";
      this.engineOsc.frequency.value = 55;
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = "square";
      this.engineOsc2.frequency.value = 28;
      const g2 = this.ctx.createGain();
      g2.gain.value = 0.5;
      this.engineOsc.connect(filter);
      this.engineOsc2.connect(g2).connect(filter);
      filter.connect(this.engineGain).connect(this.master);
      this.engineOsc.start();
      this.engineOsc2.start();
    } catch (e) {
      this.ctx = null;
    }
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.55;
  }

  engine(speedPct, racing) {
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    const freq = 52 + speedPct * 215;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(freq / 2 + 2, t, 0.06);
    this.engineGain.gain.setTargetAtTime(racing ? 0.028 + speedPct * 0.05 : 0, t, 0.12);
  }

  tone(freq, dur, { type = "sine", vol = 0.16, slide = 0, delay = 0 } = {}) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, { vol = 0.14, freq = 1200, delay = 0 } = {}) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }

  beep(final) {
    this.tone(final ? 880 : 440, final ? 0.42 : 0.18, { type: "square", vol: 0.12 });
  }
  pickup() {
    this.tone(987, 0.09, { type: "triangle", vol: 0.16 });
    this.tone(1318, 0.14, { type: "triangle", vol: 0.16, delay: 0.07 });
  }
  coin() {
    this.tone(1567, 0.07, { type: "square", vol: 0.07 });
    this.tone(2093, 0.16, { type: "square", vol: 0.07, delay: 0.06 });
  }
  rouletteTick() { this.tone(660 + Math.random() * 220, 0.045, { type: "square", vol: 0.05 }); }
  boost() {
    this.noise(0.55, { vol: 0.16, freq: 900 });
    this.tone(220, 0.5, { type: "sawtooth", vol: 0.07, slide: 660 });
  }
  fire() { this.tone(520, 0.28, { type: "sine", vol: 0.14, slide: 720 }); this.noise(0.2, { vol: 0.06, freq: 2200 }); }
  drop() { this.tone(300, 0.18, { type: "sine", vol: 0.12, slide: -170 }); }
  shieldUp() { this.tone(740, 0.3, { type: "sine", vol: 0.12, slide: 420 }); }
  thud() { this.noise(0.16, { vol: 0.2, freq: 220 }); this.tone(90, 0.18, { type: "sine", vol: 0.2, slide: -40 }); }
  spin() { this.tone(880, 0.6, { type: "triangle", vol: 0.14, slide: -620 }); }
  bump() { this.noise(0.1, { vol: 0.12, freq: 420 }); }
  lapJingle(finalLap) {
    const notes = finalLap ? [659, 784, 987, 1318] : [659, 784, 987];
    notes.forEach((f, i) => this.tone(f, 0.16, { type: "triangle", vol: 0.15, delay: i * 0.11 }));
  }
  fanfare(win) {
    const notes = win ? [523, 659, 784, 1046, 784, 1046] : [392, 523, 659, 784];
    notes.forEach((f, i) => this.tone(f, 0.34, { type: "triangle", vol: 0.16, delay: i * 0.17 }));
    if (win) this.noise(0.8, { vol: 0.05, freq: 3600, delay: 0.5 });
  }

  // A breezy original pentatonic loop over a soft bass pulse.
  music(dt, racing) {
    if (!this.ctx || !racing) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer = 0.24;
    const melody = [523, 0, 659, 784, 0, 659, 880, 784, 659, 0, 587, 659, 523, 0, 440, 523,
                    523, 0, 659, 784, 1046, 0, 880, 784, 659, 784, 587, 0, 523, 0, 0, 0];
    const bass = [131, 196, 165, 196, 147, 196, 131, 196];
    const f = melody[this.noteIx % melody.length];
    if (f) this.tone(f, 0.2, { type: "triangle", vol: 0.055 });
    if (this.noteIx % 4 === 0) this.tone(bass[(this.noteIx / 4) % bass.length | 0], 0.5, { type: "sine", vol: 0.09 });
    if (this.noteIx % 2 === 1) this.noise(0.03, { vol: 0.018, freq: 6000 });
    this.noteIx++;
  }
}
