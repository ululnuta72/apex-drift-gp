// Race simulation: player physics, rival cars, lap timing and race events.
// Rendering reads this state; input and the screenshot autopilot both drive
// it through the same `control` object, so a screenshot scene is a real race.

import {
  STEP, SEG_LEN, PLAYER_Z, MAX_SPEED, ACCEL, BRAKING, DECEL,
  OFFROAD_DECEL, OFFROAD_LIMIT, CENTRIFUGAL, NITRO_BOOST, TOTAL_LAPS,
  clamp, overlap, makeRng,
} from './config.js';
import { findSegment } from './track.js';

export const EVENT_COUNTDOWN = 'countdown';
export const EVENT_GO = 'go';
export const EVENT_LAP = 'lap';
export const EVENT_FINAL_LAP = 'final_lap';
export const EVENT_FINISH = 'finish';
export const EVENT_BUMP = 'bump';
export const EVENT_OFFROAD = 'offroad';
export const EVENT_DRIFT = 'drift';

const RIVAL_NAMES = ['VEX', 'MIRA', 'ORIN', 'KODA', 'JUNO'];
const RIVAL_COLORS = ['#3fa7d6', '#f2c14e', '#7bc96f', '#b388eb', '#f28bb4'];
const PLAYER_WIDTH = 0.62; // in road-half-width units, for overlap tests
const RIVAL_WIDTH = 0.62;

function makeRival(rng, index) {
  return {
    name: RIVAL_NAMES[index % RIVAL_NAMES.length],
    color: RIVAL_COLORS[index % RIVAL_COLORS.length],
    offset: (rng() * 1.2 - 0.6),
    distance: (index + 1) * SEG_LEN * 6 + rng() * SEG_LEN * 3,
    speed: 0,
    topSpeed: MAX_SPEED * (0.8 + rng() * 0.09),
    skill: 0.88 + rng() * 0.1,
    wobble: rng() * Math.PI * 2,
    finished: false,
    finishTime: Infinity,
  };
}

export function createRace(track, seed = 1) {
  const rng = makeRng(seed * 7919 + 13);
  return {
    track,
    time: 0,
    countdown: 3.999,
    countdownShown: 4,
    started: false,
    finished: false,
    position: 0, // player distance along the track, wraps each lap
    playerX: 0,
    speed: 0,
    steer: 0, // smoothed steering for the car sprite lean
    nitro: 0.6,
    nitroOn: false,
    cleanTime: 0,
    driftCharge: 0,
    lap: 1,
    lapTime: 0,
    lastLap: Infinity,
    bestLap: Infinity,
    totalTime: 0,
    passedCheckpoint: false,
    rivals: RIVAL_NAMES.map((_, i) => makeRival(rng, i)),
    events: [],
    shake: 0,
    smoke: [],
    banner: '',
    bannerUntil: 0,
    finishPosition: 0,
  };
}

export function playerDistance(race) {
  return (race.lap - 1) * race.track.trackLength + race.position;
}

export function racePosition(race) {
  const mine = playerDistance(race);
  let ahead = 0;
  for (const rival of race.rivals) {
    if (rival.distance > mine) ahead += 1;
  }
  return ahead + 1;
}

function emit(race, type) {
  race.events.push(type);
}

function updateRivals(race, dt) {
  const { segments, trackLength } = race.track;
  const mine = playerDistance(race);
  for (const rival of race.rivals) {
    if (rival.finished) {
      rival.speed = Math.max(0, rival.speed + DECEL * dt);
      rival.distance += rival.speed * dt;
      continue;
    }
    const segment = findSegment(segments, rival.distance);
    const curveAhead = Math.abs(findSegment(segments, rival.distance + SEG_LEN * 8).curve);
    let target = rival.topSpeed * rival.skill * (1 - Math.min(0.5, curveAhead * 0.075));
    // Gentle rubber-banding keeps the pack in sight without gifting places.
    const gap = rival.distance - mine;
    if (gap > trackLength * 0.25) target *= 0.94;
    if (gap < -trackLength * 0.25) target *= 1.05;
    rival.speed += clamp(target - rival.speed, BRAKING * dt, ACCEL * 0.8 * dt);
    rival.distance += rival.speed * dt;
    rival.wobble += dt * 0.7;
    const laneTarget = clamp(-segment.curve * 0.09 + Math.sin(rival.wobble) * 0.25, -0.75, 0.75);
    rival.offset += clamp(laneTarget - rival.offset, -dt * 0.6, dt * 0.6);
    if (rival.distance >= TOTAL_LAPS * trackLength) {
      rival.finished = true;
      rival.finishTime = race.totalTime;
    }
  }
}

function spawnSmoke(race, amount) {
  for (let i = 0; i < amount; i += 1) {
    race.smoke.push({
      x: race.playerX + (Math.random() - 0.5) * 0.3,
      age: 0,
      life: 0.5 + Math.random() * 0.4,
      drift: (Math.random() - 0.5) * 0.6,
    });
  }
  if (race.smoke.length > 90) race.smoke.splice(0, race.smoke.length - 90);
}

/**
 * Advance the race one fixed step. `control` is {left, right, up, down,
 * nitro} booleans from the keyboard, the mouse, or the screenshot autopilot.
 */
export function updateRace(race, control, dt = STEP) {
  race.events.length = 0;
  race.time += dt;
  race.shake = Math.max(0, race.shake - dt * 2.2);
  for (const puff of race.smoke) puff.age += dt;
  race.smoke = race.smoke.filter((puff) => puff.age < puff.life);

  if (!race.started) {
    race.countdown -= dt;
    const shown = Math.ceil(race.countdown);
    if (shown !== race.countdownShown && shown >= 0) {
      race.countdownShown = shown;
      emit(race, shown === 0 ? EVENT_GO : EVENT_COUNTDOWN);
    }
    if (race.countdown <= 0) {
      race.started = true;
      race.banner = 'GO!';
      race.bannerUntil = race.time + 1.2;
    }
    return;
  }
  if (race.finished) {
    race.speed = Math.max(0, race.speed + DECEL * dt);
    race.position = (race.position + race.speed * dt) % race.track.trackLength;
    updateRivals(race, dt);
    return;
  }

  race.totalTime += dt * 1000;
  race.lapTime += dt * 1000;
  const { segments, trackLength } = race.track;
  const playerSegment = findSegment(segments, race.position + PLAYER_Z);
  const speedPercent = race.speed / MAX_SPEED;
  const dx = dt * 2.1 * speedPercent;

  const startPosition = race.position;
  race.position = (race.position + race.speed * dt) % trackLength;

  // Steering: direct input plus the centrifugal push of the curve.
  let steerInput = 0;
  if (control.left) steerInput -= 1;
  if (control.right) steerInput += 1;
  race.steer += clamp(steerInput - race.steer, -dt * 8, dt * 8);
  race.playerX += dx * steerInput;
  race.playerX -= dx * speedPercent * playerSegment.curve * CENTRIFUGAL;
  race.playerX = clamp(race.playerX, -2.4, 2.4);

  // Nitro: burns the meter for a higher top speed; clean driving refills it.
  race.nitroOn = Boolean(control.nitro) && race.nitro > 0.02 && race.speed > MAX_SPEED * 0.3;
  if (race.nitroOn) race.nitro = Math.max(0, race.nitro - dt * 0.35);
  const offroad = Math.abs(race.playerX) > 1;
  if (!offroad && race.speed > MAX_SPEED * 0.55) {
    race.cleanTime += dt;
    if (race.cleanTime > 1.2) race.nitro = Math.min(1, race.nitro + dt * 0.06);
  } else {
    race.cleanTime = 0;
  }

  const topSpeed = MAX_SPEED * (race.nitroOn ? NITRO_BOOST : 1);
  if (control.up) race.speed += ACCEL * (race.nitroOn ? 1.5 : 1) * dt;
  else if (control.down) race.speed += BRAKING * dt;
  else race.speed += DECEL * dt;
  if (offroad) {
    if (race.speed > OFFROAD_LIMIT) race.speed += OFFROAD_DECEL * dt;
    if (speedPercent > 0.25) {
      race.shake = Math.min(1, race.shake + dt * 3);
      emit(race, EVENT_OFFROAD);
    }
  }
  race.speed = clamp(race.speed, 0, topSpeed);

  // Drift: steering hard at speed charges a boost and throws smoke;
  // straightening up releases it as a burst of speed and nitro.
  if (Math.abs(steerInput) > 0 && speedPercent > 0.6 && !offroad) {
    spawnSmoke(race, 2);
    race.driftCharge = Math.min(1, race.driftCharge + dt * 0.55);
  } else if (race.driftCharge > 0) {
    if (race.driftCharge > 0.35 && !offroad) {
      race.speed = Math.min(MAX_SPEED * NITRO_BOOST, race.speed + MAX_SPEED * 0.07 * race.driftCharge);
      race.nitro = Math.min(1, race.nitro + race.driftCharge * 0.18);
      emit(race, EVENT_DRIFT);
    }
    race.driftCharge = 0;
  }

  // Rival collisions: overlapping a rival in the player's segment scrubs speed.
  for (const rival of race.rivals) {
    const rivalZ = ((rival.distance % trackLength) + trackLength) % trackLength;
    const playerZ = (race.position + PLAYER_Z) % trackLength;
    let dz = rivalZ - playerZ;
    if (dz < -trackLength / 2) dz += trackLength;
    if (dz > trackLength / 2) dz -= trackLength;
    if (Math.abs(dz) < SEG_LEN * 0.9 && overlap(race.playerX, PLAYER_WIDTH, rival.offset, RIVAL_WIDTH, 0.85)) {
      if (race.speed > rival.speed) {
        race.speed = rival.speed * 0.92;
        rival.speed *= 0.97;
        race.shake = Math.min(1, race.shake + 0.45);
        emit(race, EVENT_BUMP);
      }
      race.playerX += (race.playerX < rival.offset ? -1 : 1) * dt * 1.4;
    }
  }

  // Lap crossing: the checkpoint at half distance stops reverse-line tricks.
  const halfway = trackLength / 2;
  if (startPosition < halfway && race.position >= halfway) {
    race.passedCheckpoint = true;
    if (Number.isFinite(race.bestLap)) {
      const split = (race.lapTime - race.bestLap / 2) / 1000;
      race.banner = `SPLIT ${split < 0 ? '-' : '+'}${Math.abs(split).toFixed(1)}s`;
      race.bannerUntil = race.time + 1.6;
    }
  }
  if (race.position < startPosition && race.passedCheckpoint) {
    race.passedCheckpoint = false;
    race.lastLap = race.lapTime;
    race.bestLap = Math.min(race.bestLap, race.lapTime);
    race.lapTime = 0;
    race.lap += 1;
    if (race.lap > TOTAL_LAPS) {
      race.finished = true;
      race.finishPosition = racePosition(race);
      race.banner = 'FINISH!';
      race.bannerUntil = race.time + 3;
      emit(race, EVENT_FINISH);
    } else if (race.lap === TOTAL_LAPS) {
      race.banner = 'FINAL LAP';
      race.bannerUntil = race.time + 2.2;
      emit(race, EVENT_FINAL_LAP);
    } else {
      race.banner = `LAP ${race.lap}`;
      race.bannerUntil = race.time + 2;
      emit(race, EVENT_LAP);
    }
  }

  updateRivals(race, dt);
}
