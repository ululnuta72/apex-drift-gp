// Screenshot scenes behind ?shot=title|race|battle|finish. Each scene plays
// the real simulation forward from a fresh race with a simple autopilot —
// steer toward the racing line, lift off for the sharpest curves, burn nitro
// on straights — so every frame is what a real race looks like, and the same
// seed always gives the same frame.

import { STEP, SEG_LEN, MAX_SPEED, clamp } from './config.js';
import { findSegment } from './track.js';
import { createRace, updateRace, playerDistance } from './world.js';

const MAX_STEPS = 60 * 60 * 8;

function autopilot(race) {
  const ahead = findSegment(race.track.segments, race.position + SEG_LEN * 10);
  const farAhead = findSegment(race.track.segments, race.position + SEG_LEN * 26);
  let target = clamp(-ahead.curve * 0.1 - farAhead.curve * 0.04, -0.72, 0.72);
  // Overtake instead of rear-ending: swing wide of any rival just ahead.
  const mine = playerDistance(race);
  for (const rival of race.rivals) {
    const dz = rival.distance - mine;
    if (dz > 0 && dz < SEG_LEN * 16 && Math.abs(rival.offset - race.playerX) < 0.55) {
      target = clamp(rival.offset + (race.playerX < rival.offset ? -0.6 : 0.6), -0.8, 0.8);
    }
  }
  const control = { left: false, right: false, up: true, down: false, nitro: false };
  if (race.playerX < target - 0.04) control.right = true;
  if (race.playerX > target + 0.04) control.left = true;
  // Carry a target speed for the curve ahead: brake early for hairpins,
  // stay flat through sweepers, burn nitro on the straights.
  const curve = Math.max(Math.abs(ahead.curve), Math.abs(farAhead.curve));
  const targetSpeed = MAX_SPEED * (1 - Math.min(0.42, curve * 0.06));
  if (race.speed > targetSpeed * 1.1) {
    control.up = false;
    control.down = true;
  } else if (race.speed > targetSpeed) {
    control.up = false;
  }
  if (curve <= 2 && race.nitro > 0.4) control.nitro = true;
  return control;
}

function runUntil(race, done) {
  let steps = 0;
  while (!done(race) && steps < MAX_STEPS) {
    updateRace(race, autopilot(race), STEP);
    steps += 1;
  }
  return race;
}

export function shotScene(name, track, seed) {
  const race = createRace(track, seed);
  if (name === 'title') {
    return { race, screen: 'title' };
  }
  if (name === 'race') {
    // Lap 2, closing on the start/finish gantry at speed: track, car, lap
    // counter, speed readout and the finish line all in one frame.
    runUntil(race, (r) => r.lap === 2 && r.position > r.track.trackLength - SEG_LEN * 13);
    return { race, screen: 'race' };
  }
  if (name === 'battle') {
    // Mid-race, in the pack through a curve.
    runUntil(race, (r) => {
      if (!r.started || r.finished || r.totalTime < 6000 || r.speed < MAX_SPEED * 0.4) return false;
      const mine = playerDistance(r);
      return r.rivals.some((rival) => {
        const dz = rival.distance - mine;
        return dz > SEG_LEN * 3 && dz < SEG_LEN * 20;
      });
    });
    return { race, screen: 'race' };
  }
  if (name === 'finish') {
    runUntil(race, (r) => r.finished);
    return { race, screen: 'finish' };
  }
  return { race, screen: 'title' };
}
