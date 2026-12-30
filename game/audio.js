/* audio.js — synthesized sound: slide noise, collisions, sweeping, scoring. */
/* ---------------- audio (all synthesized) ---------------- */
const AudioFX = (() => {
  let ac = null, master = null, slideGain = null, slideFilter = null;
  function ensure() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ac = new AC();
    master = ac.createGain(); master.gain.value = 0.9; master.connect(ac.destination);
    // looping filtered noise = stone sliding on ice
    const len = ac.sampleRate * 2;
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
    slideFilter = ac.createBiquadFilter(); slideFilter.type = 'bandpass';
    slideFilter.frequency.value = 900; slideFilter.Q.value = 0.7;
    slideGain = ac.createGain(); slideGain.gain.value = 0;
    src.connect(slideFilter).connect(slideGain).connect(master);
    src.start();
    return true;
  }
  function noiseBurst(dur, freq, gainVal, type) {
    if (!G.soundOn || !ensure()) return;
    const len = Math.max(1, (ac.sampleRate * dur) | 0);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource(); src.buffer = buf;
    const f = ac.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq;
    const g = ac.createGain(); g.gain.value = gainVal;
    src.connect(f).connect(g).connect(master); src.start();
  }
  function tone(freq, dur, gainVal, delay, type) {
    if (!G.soundOn || !ensure()) return;
    const t0 = ac.currentTime + (delay || 0);
    const osc = ac.createOscillator(); osc.type = type || 'sine'; osc.frequency.value = freq;
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gainVal, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(master); osc.start(t0); osc.stop(t0 + dur + 0.05);
  }
  return {
    unlock() { if (G.soundOn) ensure(); },
    setSlide(speed01, sweeping) {
      if (!ac || !slideGain) return;
      const target = G.soundOn ? Math.min(0.20, speed01 * 0.22) : 0;
      slideGain.gain.setTargetAtTime(target, ac.currentTime, 0.08);
      slideFilter.frequency.setTargetAtTime(650 + speed01 * 900 + (sweeping ? 500 : 0), ac.currentTime, 0.1);
    },
    throwStone() { noiseBurst(0.35, 500, 0.18, 'lowpass'); },
    collide(strength) {
      const s = Math.min(1, strength);
      noiseBurst(0.07, 2400, 0.10 + s * 0.30, 'highpass');
      tone(190 + s * 120, 0.12, 0.10 + s * 0.16, 0, 'triangle');
    },
    sweep() { noiseBurst(0.16, 3200, 0.05, 'highpass'); },
    score(good) {
      const notes = good ? [523, 659, 784, 1047] : [392, 330, 262];
      notes.forEach((n, i) => tone(n, 0.35, 0.14, i * 0.11, 'triangle'));
    },
    click() { tone(880, 0.06, 0.06, 0, 'sine'); },
  };
})();

