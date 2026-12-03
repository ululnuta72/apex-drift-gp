// Apex Drift GP — shared constants for the simulation and the renderer.

export const VIEW = { width: 960, height: 540 };
export const STEP = 1 / 60;

export const SEG_LEN = 200; // world units per road segment
export const RUMBLE = 3; // segments per rumble-strip colour band
export const ROAD_WIDTH = 2000; // half-width of the road in world units
export const LANES = 3;
export const CAMERA_HEIGHT = 1150;
export const CAMERA_DEPTH = 0.84; // 1 / tan(fov/2), tuned for a 100 degree field of view
export const DRAW_SEGMENTS = 140; // how far ahead the road is drawn
export const FOG_DENSITY = 5;
export const PLAYER_Z = CAMERA_HEIGHT * CAMERA_DEPTH;

export const MAX_SPEED = SEG_LEN * 60; // one segment per step at full speed
export const ACCEL = MAX_SPEED / 3.6;
export const BRAKING = -MAX_SPEED / 1.1;
export const DECEL = -MAX_SPEED / 7;
export const OFFROAD_DECEL = -MAX_SPEED / 1.4;
export const OFFROAD_LIMIT = MAX_SPEED / 4;
export const CENTRIFUGAL = 0.22;
export const NITRO_BOOST = 1.28; // top-speed multiplier while nitro burns
export const TOTAL_LAPS = 3;

export const COLORS = {
  skyTop: '#2b6cb0',
  skyMid: '#7db9e8',
  skyLow: '#f6d9a0',
  sun: '#fff3c4',
  mountainFar: '#5b7fa6',
  mountainNear: '#3f6185',
  grassLight: '#57a64b',
  grassDark: '#4c9842',
  rumbleLight: '#e8e8e8',
  rumbleDark: '#c73e3e',
  roadLight: '#6b6f76',
  roadDark: '#63676e',
  lane: '#f4f4f4',
  fog: '#f6d9a0',
};

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_FINISH = 'finish';

/** Milliseconds -> m:ss.t for lap and race clocks. */
export function formatTime(ms) {
  if (!Number.isFinite(ms)) return '--:--.-';
  const total = Math.max(0, ms);
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const tenths = Math.floor((total % 1000) / 100);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${tenths}`;
}

/** Small seeded generator so a seed always builds the same track dressing. */
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function overlap(x1, w1, x2, w2, percent = 1) {
  const half1 = (w1 * percent) / 2;
  const half2 = (w2 * percent) / 2;
  return x1 - half1 < x2 + half2 && x1 + half1 > x2 - half2;
}
