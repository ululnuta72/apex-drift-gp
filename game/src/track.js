// Track construction: a closed loop of road segments with curves, hills and
// roadside dressing. The same segment list drives the simulation, the
// pseudo-3D renderer and the minimap outline, so all three always agree.

import { SEG_LEN, RUMBLE, makeRng } from './config.js';

const CURVE = { NONE: 0, EASY: 2, MEDIUM: 4, HARD: 6 };
const HILL = { NONE: 0, LOW: 20, MEDIUM: 40, HIGH: 60 };
const LENGTH = { SHORT: 25, MEDIUM: 50, LONG: 100 };

function lastY(segments) {
  return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
}

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    sprites: [],
    cars: [],
    p1: { world: { y: lastY(segments), z: n * SEG_LEN }, camera: {}, screen: {} },
    p2: { world: { y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
    fog: 0,
    clip: 0,
    looped: false,
    color: Math.floor(n / RUMBLE) % 2,
  });
}

function addRoad(segments, enter, hold, leave, curve, y) {
  const startY = lastY(segments);
  const endY = startY + y * SEG_LEN;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n += 1) addSegment(segments, curve * (n / enter), startY + (endY - startY) * (n / total));
  for (let n = 0; n < hold; n += 1) addSegment(segments, curve, startY + (endY - startY) * ((enter + n) / total));
  for (let n = 0; n < leave; n += 1) addSegment(segments, curve * (1 - n / leave), startY + (endY - startY) * ((enter + hold + n) / total));
}

function addStraight(segments, num = LENGTH.MEDIUM) {
  addRoad(segments, num, num, num, CURVE.NONE, HILL.NONE);
}

function addCurve(segments, num, curve, hill) {
  addRoad(segments, num, num, num, curve, hill);
}

function addHill(segments, num, hill) {
  addRoad(segments, num, num, num, CURVE.NONE, hill);
}

function addSCurves(segments) {
  addRoad(segments, LENGTH.MEDIUM, LENGTH.MEDIUM, LENGTH.MEDIUM, -CURVE.EASY, HILL.NONE);
  addRoad(segments, LENGTH.MEDIUM, LENGTH.MEDIUM, LENGTH.MEDIUM, CURVE.MEDIUM, HILL.MEDIUM);
  addRoad(segments, LENGTH.MEDIUM, LENGTH.MEDIUM, LENGTH.MEDIUM, CURVE.EASY, -HILL.LOW);
  addRoad(segments, LENGTH.MEDIUM, LENGTH.MEDIUM, LENGTH.MEDIUM, -CURVE.EASY, HILL.MEDIUM);
  addRoad(segments, LENGTH.MEDIUM, LENGTH.MEDIUM, LENGTH.MEDIUM, -CURVE.MEDIUM, -HILL.MEDIUM);
}

function addSprite(segments, index, kind, offset) {
  const segment = segments[((index % segments.length) + segments.length) % segments.length];
  segment.sprites.push({ kind, offset });
}

/**
 * Build the Apex Drift GP circuit. The layout is a hand-tuned sequence of
 * straights, sweepers, hairpins and crests; roadside sprites (trees, signs,
 * cones, grandstand, billboards) are scattered with the seeded generator so
 * a seed always dresses the same track.
 */
export function buildTrack(seed = 1) {
  const segments = [];
  addStraight(segments, LENGTH.SHORT);
  addCurve(segments, LENGTH.MEDIUM, CURVE.EASY, HILL.LOW);
  addCurve(segments, LENGTH.MEDIUM, -CURVE.MEDIUM, HILL.NONE);
  addStraight(segments, LENGTH.SHORT);
  addCurve(segments, LENGTH.LONG, CURVE.MEDIUM, HILL.MEDIUM);
  addHill(segments, LENGTH.MEDIUM, -HILL.MEDIUM);
  addSCurves(segments);
  addCurve(segments, LENGTH.MEDIUM, -CURVE.HARD, HILL.LOW);
  addStraight(segments, LENGTH.MEDIUM);
  addCurve(segments, LENGTH.MEDIUM, CURVE.HARD, -HILL.LOW);
  addHill(segments, LENGTH.LONG, HILL.HIGH);
  addCurve(segments, LENGTH.MEDIUM, -CURVE.EASY, -HILL.MEDIUM);
  addStraight(segments, LENGTH.SHORT);
  addCurve(segments, LENGTH.LONG, -CURVE.MEDIUM, HILL.NONE);
  addCurve(segments, LENGTH.MEDIUM, CURVE.EASY, HILL.LOW);
  addStraight(segments, LENGTH.SHORT);

  const rng = makeRng(seed);
  const kinds = ['tree', 'tree', 'pine', 'sign', 'cone', 'billboard', 'rock', 'lamp', 'banner'];
  for (let n = 8; n < segments.length; n += 2 + Math.floor(rng() * 3)) {
    const kind = kinds[Math.floor(rng() * kinds.length)];
    const side = rng() < 0.5 ? -1 : 1;
    addSprite(segments, n, kind, side * (2.1 + rng() * 3.2));
    if (rng() < 0.45) addSprite(segments, n + 1, 'tree', -side * (2.3 + rng() * 3));
  }
  // Dress the start/finish area: grandstands close to the line so the
  // finish straight reads as a circuit's main straight, not open road.
  addSprite(segments, segments.length - 4, 'grandstand', -2.9);
  addSprite(segments, segments.length - 3, 'grandstand', 2.9);
  addSprite(segments, 2, 'grandstand', -2.9);
  addSprite(segments, 3, 'grandstand', 2.9);
  addSprite(segments, segments.length - 6, 'banner', -2.4);
  addSprite(segments, segments.length - 6, 'banner', 2.4);

  // Close the loop in elevation too: spread the net height gain back over
  // the whole circuit so the last segment meets the first at the same y.
  const finalY = lastY(segments);
  segments.forEach((segment, i) => {
    segment.p1.world.y -= (i / segments.length) * finalY;
    segment.p2.world.y -= ((i + 1) / segments.length) * finalY;
  });

  const trackLength = segments.length * SEG_LEN;
  return { segments, trackLength, outline: buildOutline(segments) };
}

/** Top-down outline for the minimap: integrate heading from segment curves,
 * scaled so the whole loop turns exactly once. */
function buildOutline(segments) {
  const points = [];
  let x = 0;
  let y = 0;
  let heading = -Math.PI / 2;
  const totalCurve = segments.reduce((sum, s) => sum + s.curve, 0);
  const factor = totalCurve !== 0 ? (Math.PI * 2) / totalCurve : 0.001;
  for (const segment of segments) {
    points.push({ x, y });
    heading += segment.curve * factor;
    x += Math.cos(heading) * 10;
    y += Math.sin(heading) * 10;
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const scale = 1 / Math.max(maxX - minX, maxY - minY, 1);
  return points.map((p) => ({ x: (p.x - minX) * scale, y: (p.y - minY) * scale }));
}

export function findSegment(segments, z) {
  const wrapped = ((z % (segments.length * SEG_LEN)) + segments.length * SEG_LEN) % (segments.length * SEG_LEN);
  return segments[Math.floor(wrapped / SEG_LEN) % segments.length];
}
