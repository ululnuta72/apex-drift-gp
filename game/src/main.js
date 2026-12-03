// Apex Drift GP — entry point. Wires the track, race simulation, renderer,
// input and sound together, and serves the deterministic screenshot scenes
// when the page is opened with ?shot=title|race|battle|finish&seed=N.

import { VIEW, STEP, SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_PAUSE, SCREEN_FINISH } from './config.js';
import { buildTrack } from './track.js';
import { createRace, updateRace } from './world.js';
import { render } from './render.js';
import { createInput } from './input.js';
import { initAudio, setEngine, playEvent } from './audio.js';
import { shotScene } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');

function resize() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
  canvas.style.left = `${Math.floor((window.innerWidth - VIEW.width * scale) / 2)}px`;
  canvas.style.top = `${Math.floor((window.innerHeight - VIEW.height * scale) / 2)}px`;
  canvas.style.position = 'fixed';
}
window.addEventListener('resize', resize);
resize();

const params = new URLSearchParams(window.location.search);
const seed = Number.parseInt(params.get('seed') || '1', 10) || 1;
const track = buildTrack(seed);
const shot = params.get('shot');

if (shot) {
  const scene = shotScene(shot, track, seed);
  render(ctx, scene.race, scene.screen, {});
  status.textContent = `Apex Drift GP screenshot scene: ${shot}`;
} else {
  const input = createInput(canvas);
  let race = createRace(track, seed);
  let screen = SCREEN_TITLE;
  let buttons = {};
  let last = performance.now();
  let accumulator = 0;

  function startRace() {
    initAudio();
    race = createRace(track, seed);
    screen = SCREEN_COUNTDOWN;
    status.textContent = 'Race starting. Three laps against five rivals.';
  }

  input.onPress((code) => {
    if (code === 'Enter' && (screen === SCREEN_TITLE || screen === SCREEN_FINISH)) startRace();
    if (code === 'KeyP' || code === 'Escape') {
      if (screen === SCREEN_RACE) screen = SCREEN_PAUSE;
      else if (screen === SCREEN_PAUSE) screen = SCREEN_RACE;
    }
  });

  input.onClick((pos) => {
    if (screen !== SCREEN_TITLE && screen !== SCREEN_FINISH) return;
    const b = buttons.startButton;
    if (!b) return;
    const x = pos.x * VIEW.width;
    const y = pos.y * VIEW.height;
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) startRace();
  });

  function frame(now) {
    requestAnimationFrame(frame);
    let elapsed = (now - last) / 1000;
    last = now;
    if (elapsed > 0.25) elapsed = 0.25;
    accumulator += elapsed;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      if (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE) {
        updateRace(race, input.control, STEP);
        for (const event of race.events) playEvent(event);
        if (race.started && screen === SCREEN_COUNTDOWN) screen = SCREEN_RACE;
        if (race.finished) {
          screen = SCREEN_FINISH;
          status.textContent = `Finished ${race.finishPosition} of ${race.rivals.length + 1}.`;
        }
      }
    }
    setEngine(race.speed / 12000, screen === SCREEN_RACE);
    buttons = render(ctx, race, screen, input.control) || {};
  }
  requestAnimationFrame(frame);
}
