// Synthesized sound: engine hum, countdown beeps, lap chimes and bumps, all
// generated with WebAudio so the game needs no audio files. Sound starts on
// the first user gesture; the screenshot scenes stay silent.

let ctx = null;
let engineOsc = null;
let engineGain = null;

export function initAudio() {
  if (ctx) return;
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return;
  ctx = new AudioCtor();
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
  engineOsc.start();
}

function blip(freq, seconds, type = 'square', volume = 0.12, when = 0) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const start = ctx.currentTime + when;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.02);
}

export function setEngine(speedPercent, racing) {
  if (!ctx || !engineOsc) return;
  engineOsc.frequency.value = 55 + speedPercent * 165;
  engineGain.gain.value = racing ? 0.035 + speedPercent * 0.05 : 0;
}

export function playEvent(type) {
  if (!ctx) return;
  switch (type) {
    case 'countdown': blip(440, 0.14); break;
    case 'go': blip(880, 0.3); break;
    case 'lap': blip(660, 0.12); blip(880, 0.16, 'square', 0.12, 0.12); break;
    case 'final_lap': blip(660, 0.12); blip(880, 0.12, 'square', 0.12, 0.12); blip(1100, 0.2, 'square', 0.12, 0.24); break;
    case 'finish':
      [523, 659, 784, 1046].forEach((f, i) => blip(f, 0.22, 'triangle', 0.16, i * 0.14));
      break;
    case 'bump': blip(90, 0.16, 'sawtooth', 0.2); break;
    case 'drift': blip(520, 0.1, 'triangle', 0.12); blip(780, 0.14, 'triangle', 0.12, 0.08); break;
    default: break;
  }
}
