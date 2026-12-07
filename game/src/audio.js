// All sound is synthesised with WebAudio: no audio files, no network. A kick is
// a short filtered thump, the whistle is two square tones, a goal is a swell of
// filtered noise (the crowd), and the stands hum quietly underneath while playing.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let hum = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      return ctx;
    } catch {
      return null;
    }
  }

  function noiseBuffer(seconds) {
    const c = ensure();
    if (!c) return null;
    const buf = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function playNoise(seconds, volume, filterFreq, when = 0) {
    const c = ensure();
    if (!c || muted) return;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer(seconds);
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = c.createGain();
    const t = c.currentTime + when;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    src.connect(filter).connect(gain).connect(c.destination);
    src.start(t);
    src.stop(t + seconds + 0.05);
  }

  function tone(freq, seconds, volume, type = 'sine') {
    const c = ensure();
    if (!c || muted) return;
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = c.createGain();
    const t = c.currentTime;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.05);
  }

  return {
    unlock() { const c = ensure(); if (c && c.state === 'suspended') c.resume().catch(() => {}); },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (muted && hum) { try { hum.stop(); } catch {} hum = null; }
      return muted;
    },
    kick(power = 0.5) {
      const c = ensure();
      if (!c || muted) return;
      const osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160 + power * 60, c.currentTime);
      osc.frequency.exponentialRampToValueAtTime(55, c.currentTime + 0.09);
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.5 + power * 0.4, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.12);
      osc.connect(gain).connect(c.destination);
      osc.start();
      osc.stop(c.currentTime + 0.14);
    },
    whistle(long = false) {
      tone(2350, long ? 0.9 : 0.35, 0.16, 'square');
      if (long) { tone(2350, 0.5, 0.16, 'square'); }
    },
    goalCheer() {
      playNoise(2.6, 0.5, 900);
      playNoise(2.2, 0.3, 1600, 0.1);
      tone(523, 0.5, 0.08);
      tone(659, 0.6, 0.08);
    },
    startHum() {
      const c = ensure();
      if (!c || muted || hum) return;
      const src = c.createBufferSource();
      src.buffer = noiseBuffer(2);
      src.loop = true;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      const gain = c.createGain();
      gain.gain.value = 0.035;
      src.connect(filter).connect(gain).connect(c.destination);
      src.start();
      hum = src;
    },
    stopHum() {
      if (hum) { try { hum.stop(); } catch {} hum = null; }
    },
  };
}
