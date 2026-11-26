// Tiny WebAudio blips: engine hum, wind, ring chime, landing thud, crash.
// Guarded so a missing AudioContext never breaks the game.

export function createAudio() {
  return { ctx: null, muted: false, engine: null, engineGain: null, windGain: null };
}

function ensure(audio) {
  if (audio.ctx) return audio.ctx;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audio.ctx = new Ctx();
    // Engine hum: a low sawtooth whose pitch follows the throttle.
    const osc = audio.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 55;
    const lp = audio.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    const gain = audio.ctx.createGain();
    gain.gain.value = 0;
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(audio.ctx.destination);
    osc.start();
    audio.engine = osc;
    audio.engineGain = gain;
    // Wind: looped noise through a bandpass, quiet at low speed.
    const len = audio.ctx.sampleRate;
    const buf = audio.ctx.createBuffer(1, len, len);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = audio.ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const bp = audio.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 500;
    const wg = audio.ctx.createGain();
    wg.gain.value = 0;
    noise.connect(bp);
    bp.connect(wg);
    wg.connect(audio.ctx.destination);
    noise.start();
    audio.windGain = wg;
  } catch {
    return null;
  }
  return audio.ctx;
}

/** Call once per frame with the plane state; the hum follows throttle and speed. */
export function updateEngine(audio, state) {
  if (audio.muted) {
    if (audio.engineGain) audio.engineGain.gain.value = 0;
    if (audio.windGain) audio.windGain.gain.value = 0;
    return;
  }
  const ctx = ensure(audio);
  if (!ctx || !audio.engine) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  const playing = state.phase === 'play';
  audio.engine.frequency.value = 42 + state.throttle * 46 + (state.boost ? 18 : 0);
  audio.engineGain.gain.value = playing && state.fuel > 0 ? 0.028 + state.throttle * 0.03 : 0;
  audio.windGain.gain.value = playing ? Math.min(0.05, state.speed * 0.00035) : 0;
}

function blip(audio, freq, dur, type, vol, when = 0) {
  if (audio.muted) return;
  const ctx = ensure(audio);
  if (!ctx) return;
  try {
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol || 0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  } catch {
    // Sound never breaks the game.
  }
}

export function playRing(audio) {
  blip(audio, 880, 0.18, 'sine', 0.14);
  blip(audio, 1318, 0.28, 'sine', 0.12, 0.09);
}

export function playLand(audio) {
  blip(audio, 180, 0.3, 'triangle', 0.16);
  blip(audio, 523, 0.4, 'sine', 0.1, 0.12);
  blip(audio, 784, 0.5, 'sine', 0.1, 0.24);
}

export function playCrash(audio) {
  blip(audio, 220, 0.5, 'sawtooth', 0.16);
  blip(audio, 90, 0.7, 'square', 0.12, 0.05);
}

export function playClick(audio) {
  blip(audio, 660, 0.07, 'sine', 0.08);
}
