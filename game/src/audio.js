// Emberlantern Grand Prix: all sound is synthesised with WebAudio, no audio files.
// A little pentatonic festival loop, an engine that follows your speed, and
// one-shot cues for pickups, drift boosts, hits, the gate and the finish.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
    this.musicTimer = 0;
    this.noteIndex = 0;
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 70;
    gain.gain.value = 0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 520;
    osc.connect(filter); filter.connect(gain); gain.connect(this.master);
    osc.start();
    this.engine = { osc, gain };
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur = 0.16, type = 'sine', vol = 0.22, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  pickup() { this.tone(880, 0.12, 'triangle', 0.2); this.tone(1318, 0.16, 'triangle', 0.2, null, 0.07); }
  token() { this.tone(1568, 0.1, 'sine', 0.14); }
  boost(tier = 0) { this.tone(320 + tier * 120, 0.42, 'sawtooth', 0.14, 980 + tier * 240); }
  spin() { this.tone(620, 0.5, 'square', 0.12, 140); }
  shieldPop() { this.tone(1046, 0.22, 'sine', 0.2, 1568); }
  gate() { [659, 880, 1174, 1568].forEach((f, i) => this.tone(f, 0.24, 'triangle', 0.2, null, i * 0.09)); }
  gateClosed() { this.tone(196, 0.2, 'square', 0.12); this.tone(185, 0.26, 'square', 0.12, null, 0.12); }
  countdown(final) { this.tone(final ? 1046 : 523, final ? 0.55 : 0.22, 'square', 0.18); }
  lap(finalLap) { this.tone(finalLap ? 1318 : 880, 0.3, 'triangle', 0.22); if (finalLap) this.tone(1568, 0.4, 'triangle', 0.22, null, 0.14); }
  finish(won) {
    const notes = won ? [523, 659, 784, 1046, 1318] : [659, 587, 523, 440];
    notes.forEach((f, i) => this.tone(f, 0.42, 'triangle', 0.24, null, i * 0.16));
  }
  click() { this.tone(740, 0.07, 'triangle', 0.14); }

  update(dt, state) {
    if (!this.ctx || this.muted) return;
    const player = state.karts.find((k) => k.isPlayer);
    const racing = state.phase === 'racing' || state.phase === 'countdown';
    if (this.engine && player) {
      const speed = Math.hypot(player.vx, player.vy);
      const target = racing ? 62 + speed * 0.52 + (player.drifting ? 26 : 0) : 0;
      this.engine.osc.frequency.value += (target - this.engine.osc.frequency.value) * 0.12;
      this.engine.gain.gain.value += ((racing ? 0.045 : 0) - this.engine.gain.gain.value) * 0.1;
    }
    this.musicTimer -= dt;
    if (this.musicTimer <= 0 && state.phase !== 'menu') {
      this.musicTimer = 0.42;
      const scale = [523, 587, 659, 784, 880, 1046, 880, 784];
      const note = scale[this.noteIndex % scale.length];
      this.noteIndex++;
      this.tone(note, 0.34, 'triangle', 0.045);
      if (this.noteIndex % 4 === 0) this.tone(262, 0.5, 'sine', 0.06);
    }
  }
}
