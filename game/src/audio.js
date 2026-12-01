// Emberfall — all sound is synthesized with WebAudio. No audio files, no network.
export function createAudio() {
  const audio = { ctx: null, muted: false, fireGain: null, fireSrc: null };
  audio.ensure = function () {
    if (audio.ctx) { if (audio.ctx.state === 'suspended') audio.ctx.resume(); return; }
    try {
      audio.ctx = new (window.AudioContext || window.webkitAudioContext)();
      // Fire crackle: looped filtered noise, gain follows distance to fire.
      const len = audio.ctx.sampleRate * 2;
      const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      audio.fireSrc = audio.ctx.createBufferSource();
      audio.fireSrc.buffer = buf; audio.fireSrc.loop = true;
      const filt = audio.ctx.createBiquadFilter();
      filt.type = 'lowpass'; filt.frequency.value = 420;
      audio.fireGain = audio.ctx.createGain(); audio.fireGain.gain.value = 0;
      audio.fireSrc.connect(filt).connect(audio.fireGain).connect(audio.ctx.destination);
      audio.fireSrc.start();
    } catch (e) { audio.ctx = null; }
  };
  audio.tone = function (freq, dur, type, vol, slideTo) {
    if (!audio.ctx || audio.muted) return;
    const t = audio.ctx.currentTime;
    const o = audio.ctx.createOscillator();
    const g = audio.ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(audio.ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  };
  audio.noise = function (dur, vol, freq) {
    if (!audio.ctx || audio.muted) return;
    const t = audio.ctx.currentTime;
    const len = Math.floor(audio.ctx.sampleRate * dur);
    const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = audio.ctx.createBufferSource(); src.buffer = buf;
    const filt = audio.ctx.createBiquadFilter(); filt.type = 'bandpass'; filt.frequency.value = freq || 800;
    const g = audio.ctx.createGain(); g.gain.value = vol || 0.15;
    src.connect(filt).connect(g).connect(audio.ctx.destination);
    src.start(t);
  };
  audio.play = function (name) {
    if (!audio.ctx || audio.muted) return;
    if (name === 'chop') { audio.noise(0.09, 0.25, 500); audio.tone(140, 0.08, 'triangle', 0.12, 70); }
    else if (name === 'gather') { audio.tone(660, 0.09, 'sine', 0.1, 880); }
    else if (name === 'swing') { audio.noise(0.12, 0.08, 1400); }
    else if (name === 'hit') { audio.tone(220, 0.1, 'square', 0.08, 110); audio.noise(0.06, 0.12, 900); }
    else if (name === 'hurt') { audio.tone(180, 0.25, 'sawtooth', 0.14, 70); }
    else if (name === 'craft') { audio.tone(523, 0.12, 'sine', 0.1); setTimeout(() => audio.tone(784, 0.16, 'sine', 0.1), 90); }
    else if (name === 'cook') { audio.noise(0.2, 0.12, 300); audio.tone(392, 0.2, 'sine', 0.08, 523); }
    else if (name === 'eat') { audio.tone(440, 0.08, 'sine', 0.09, 330); }
    else if (name === 'howl') { audio.tone(420, 0.9, 'sine', 0.05, 640); setTimeout(() => audio.tone(640, 0.7, 'sine', 0.04, 380), 500); }
    else if (name === 'day') { audio.tone(523, 0.2, 'sine', 0.08); setTimeout(() => audio.tone(659, 0.2, 'sine', 0.08), 140); setTimeout(() => audio.tone(784, 0.3, 'sine', 0.08), 280); }
    else if (name === 'die') { audio.tone(220, 0.8, 'sawtooth', 0.12, 55); }
  };
  audio.setFireLevel = function (level) {
    if (audio.fireGain && !audio.muted) audio.fireGain.gain.value = level * 0.05;
    else if (audio.fireGain) audio.fireGain.gain.value = 0;
  };
  audio.toggleMute = function () {
    audio.muted = !audio.muted;
    if (audio.fireGain) audio.fireGain.gain.value = 0;
    return audio.muted;
  };
  return audio;
}
