// Pseudo-3D renderer and HUD. Everything is drawn with canvas vector shapes
// generated in code — no image files — so the game plays offline from its
// static files alone.

import {
  VIEW, SEG_LEN, ROAD_WIDTH, CAMERA_HEIGHT, CAMERA_DEPTH, DRAW_SEGMENTS,
  FOG_DENSITY, PLAYER_Z, MAX_SPEED, TOTAL_LAPS, COLORS, formatTime, clamp, lerp,
} from './config.js';
import { findSegment } from './track.js';
import { racePosition, playerDistance } from './world.js';

const W = VIEW.width;
const H = VIEW.height;

function project(p, cameraX, cameraY, cameraZ) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  p.screen.scale = CAMERA_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(W / 2 + (p.screen.scale * p.camera.x * W) / 2);
  p.screen.y = Math.round(H / 2 - (p.screen.scale * p.camera.y * H) / 2);
  p.screen.w = Math.round((p.screen.scale * ROAD_WIDTH * W) / 2);
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function fogAlpha(distance, density) {
  const d = distance / DRAW_SEGMENTS;
  return clamp(1 - Math.exp(-density * d * d), 0, 1);
}

function renderSegment(ctx, x1, y1, w1, x2, y2, w2, colorBand, fog) {
  const r1 = w1 / 6;
  const r2 = w2 / 6;
  const l1 = w1 / 32;
  const l2 = w2 / 32;
  ctx.fillStyle = colorBand ? COLORS.grassDark : COLORS.grassLight;
  ctx.fillRect(0, y2, W, y1 - y2);
  polygon(ctx, x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, colorBand ? COLORS.rumbleDark : COLORS.rumbleLight);
  polygon(ctx, x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2, colorBand ? COLORS.rumbleDark : COLORS.rumbleLight);
  polygon(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, colorBand ? COLORS.roadDark : COLORS.roadLight);
  if (colorBand) {
    const lanew1 = (w1 * 2) / 3;
    const lanew2 = (w2 * 2) / 3;
    const lanex1 = x1 - lanew1;
    const lanex2 = x2 - lanew2;
    polygon(ctx, lanex1 - l1 / 2, y1, lanex1 + l1 / 2, y1, lanex2 + l2 / 2, y2, lanex2 - l2 / 2, y2, COLORS.lane);
    polygon(ctx, lanex1 + lanew1 - l1 / 2, y1, lanex1 + lanew1 + l1 / 2, y1, lanex2 + lanew2 + l2 / 2, y2, lanex2 + lanew2 - l2 / 2, y2, COLORS.lane);
  }
  if (fog > 0) {
    ctx.globalAlpha = fog;
    ctx.fillStyle = COLORS.fog;
    ctx.fillRect(0, y2, W, y1 - y2);
    ctx.globalAlpha = 1;
  }
}

function renderFinishLine(ctx, x1, y1, w1, x2, y2, w2) {
  // Checkered band across the road at the start/finish segment.
  const cells = 8;
  for (let i = 0; i < cells; i += 1) {
    const t1 = i / cells;
    const t2 = (i + 1) / cells;
    const ax = x1 - w1 + 2 * w1 * t1;
    const bx = x1 - w1 + 2 * w1 * t2;
    const cx = x2 - w2 + 2 * w2 * t2;
    const dx = x2 - w2 + 2 * w2 * t1;
    polygon(ctx, ax, y1, bx, y1, cx, y2, dx, y2, i % 2 ? '#f8f8f8' : '#1c1c22');
  }
}

function drawTree(ctx, x, y, s, pine) {
  ctx.fillStyle = '#6d4c2f';
  ctx.fillRect(x - 3 * s, y - 26 * s, 6 * s, 26 * s);
  ctx.fillStyle = pine ? '#2f6b3a' : '#3f8f4f';
  if (pine) {
    for (let i = 0; i < 3; i += 1) {
      const w = (26 - i * 6) * s;
      const top = y - (30 + i * 16) * s;
      ctx.beginPath();
      ctx.moveTo(x - w, top + 22 * s);
      ctx.lineTo(x + w, top + 22 * s);
      ctx.lineTo(x, top);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    ctx.beginPath();
    ctx.arc(x, y - 44 * s, 20 * s, 0, Math.PI * 2);
    ctx.arc(x - 14 * s, y - 32 * s, 13 * s, 0, Math.PI * 2);
    ctx.arc(x + 14 * s, y - 32 * s, 13 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSprite(ctx, kind, x, y, s) {
  if (s <= 0.01) return;
  switch (kind) {
    case 'tree': drawTree(ctx, x, y, s, false); break;
    case 'pine': drawTree(ctx, x, y, s, true); break;
    case 'sign': {
      ctx.fillStyle = '#5a5a5a';
      ctx.fillRect(x - 2 * s, y - 30 * s, 4 * s, 30 * s);
      ctx.fillStyle = '#f2c14e';
      ctx.fillRect(x - 13 * s, y - 46 * s, 26 * s, 17 * s);
      ctx.fillStyle = '#1c1c22';
      ctx.beginPath();
      ctx.moveTo(x - 7 * s, y - 42 * s);
      ctx.lineTo(x + 3 * s, y - 37.5 * s);
      ctx.lineTo(x - 7 * s, y - 33 * s);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'cone': {
      ctx.fillStyle = '#e86a2a';
      ctx.beginPath();
      ctx.moveTo(x - 7 * s, y);
      ctx.lineTo(x + 7 * s, y);
      ctx.lineTo(x + 2.5 * s, y - 14 * s);
      ctx.lineTo(x - 2.5 * s, y - 14 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 4.6 * s, y - 8 * s, 9.2 * s, 3 * s);
      break;
    }
    case 'rock': {
      ctx.fillStyle = '#8a8f98';
      ctx.beginPath();
      ctx.moveTo(x - 14 * s, y);
      ctx.lineTo(x - 8 * s, y - 11 * s);
      ctx.lineTo(x + 3 * s, y - 15 * s);
      ctx.lineTo(x + 13 * s, y - 6 * s);
      ctx.lineTo(x + 14 * s, y);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'lamp': {
      ctx.fillStyle = '#3a3f47';
      ctx.fillRect(x - 2 * s, y - 44 * s, 4 * s, 44 * s);
      ctx.fillRect(x - 2 * s, y - 44 * s, 14 * s, 3.5 * s);
      ctx.fillStyle = '#ffe9a3';
      ctx.beginPath();
      ctx.arc(x + 13 * s, y - 39 * s, 3.4 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'billboard': {
      ctx.fillStyle = '#4a4f57';
      ctx.fillRect(x - 16 * s, y - 26 * s, 5 * s, 26 * s);
      ctx.fillRect(x + 11 * s, y - 26 * s, 5 * s, 26 * s);
      ctx.fillStyle = '#20304d';
      ctx.fillRect(x - 34 * s, y - 58 * s, 68 * s, 34 * s);
      ctx.fillStyle = '#f2c14e';
      ctx.font = `bold ${Math.max(6, 11 * s)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('APEX GP', x, y - 37 * s);
      break;
    }
    case 'banner': {
      ctx.fillStyle = '#3a3f47';
      ctx.fillRect(x - 18 * s, y - 34 * s, 3.5 * s, 34 * s);
      ctx.fillRect(x + 14.5 * s, y - 34 * s, 3.5 * s, 34 * s);
      ctx.fillStyle = '#d63c3c';
      ctx.fillRect(x - 18 * s, y - 34 * s, 36 * s, 11 * s);
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.max(5, 8 * s)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('DRIFT', x, y - 26 * s);
      break;
    }
    case 'grandstand': {
      ctx.fillStyle = '#d8dde3';
      ctx.fillRect(x - 46 * s, y - 30 * s, 92 * s, 30 * s);
      ctx.fillStyle = '#b8c0ca';
      for (let r = 0; r < 3; r += 1) ctx.fillRect(x - 46 * s, y - (10 + r * 8) * s, 92 * s, 3 * s);
      ctx.fillStyle = '#c73e3e';
      ctx.beginPath();
      ctx.moveTo(x - 50 * s, y - 30 * s);
      ctx.lineTo(x + 50 * s, y - 30 * s);
      ctx.lineTo(x + 40 * s, y - 40 * s);
      ctx.lineTo(x - 40 * s, y - 40 * s);
      ctx.closePath();
      ctx.fill();
      break;
    }
    default: break;
  }
}

function drawCar(ctx, x, y, w, color, opts = {}) {
  const h = w * 0.52;
  const lean = opts.lean || 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean * 0.03);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.04, w * 0.52, h * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  // rear wing
  ctx.fillStyle = '#23262d';
  ctx.fillRect(-w * 0.44, -h * 0.92, w * 0.88, h * 0.09);
  ctx.fillRect(-w * 0.06, -h * 0.84, w * 0.12, h * 0.16);
  // body
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, -h * 0.08);
  ctx.lineTo(-w * 0.48, -h * 0.42);
  ctx.quadraticCurveTo(-w * 0.46, -h * 0.62, -w * 0.3, -h * 0.66);
  ctx.lineTo(-w * 0.2, -h * 0.84);
  ctx.quadraticCurveTo(0, -h * 0.92, w * 0.2, -h * 0.84);
  ctx.lineTo(w * 0.3, -h * 0.66);
  ctx.quadraticCurveTo(w * 0.46, -h * 0.62, w * 0.48, -h * 0.42);
  ctx.lineTo(w * 0.5, -h * 0.08);
  ctx.closePath();
  ctx.fill();
  // cabin glass
  ctx.fillStyle = '#18222e';
  ctx.beginPath();
  ctx.moveTo(-w * 0.17, -h * 0.68);
  ctx.lineTo(-w * 0.11, -h * 0.82);
  ctx.quadraticCurveTo(0, -h * 0.87, w * 0.11, -h * 0.82);
  ctx.lineTo(w * 0.17, -h * 0.68);
  ctx.closePath();
  ctx.fill();
  // stripe
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-w * 0.05, -h * 0.66, w * 0.1, h * 0.3);
  // tail lights
  ctx.fillStyle = opts.braking ? '#ff5a4e' : '#c73e3e';
  ctx.fillRect(-w * 0.42, -h * 0.34, w * 0.2, h * 0.09);
  ctx.fillRect(w * 0.22, -h * 0.34, w * 0.2, h * 0.09);
  // wheels
  ctx.fillStyle = '#14161a';
  ctx.fillRect(-w * 0.52, -h * 0.2, w * 0.12, h * 0.2);
  ctx.fillRect(w * 0.4, -h * 0.2, w * 0.12, h * 0.2);
  // exhaust flame on nitro
  if (opts.nitro) {
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(-w * 0.08, 0);
    ctx.lineTo(0, h * 0.22);
    ctx.lineTo(w * 0.08, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function renderSky(ctx, race) {
  const gradient = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  gradient.addColorStop(0, COLORS.skyTop);
  gradient.addColorStop(0.55, COLORS.skyMid);
  gradient.addColorStop(1, COLORS.skyLow);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);
  // sun
  ctx.fillStyle = COLORS.sun;
  ctx.beginPath();
  ctx.arc(W * 0.6, H * 0.15, 34, 0, Math.PI * 2);
  ctx.fill();
  // drifting clouds, parallaxed with the mountains
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  const cloudOffset = (race.position * 0.002) % 320;
  for (let i = 0; i < 5; i += 1) {
    const cx = ((i * 230 + 90 - cloudOffset) % (W + 240) + W + 240) % (W + 240) - 120;
    const cy = 46 + (i % 3) * 34;
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.arc(cx + 24, cy + 4, 16, 0, Math.PI * 2);
    ctx.arc(cx - 24, cy + 5, 15, 0, Math.PI * 2);
    ctx.fill();
  }
  // ground base so no sky colour ever shows below the horizon
  ctx.fillStyle = COLORS.grassDark;
  ctx.fillRect(0, H * 0.52, W, H * 0.48);
  // parallax mountains, offset by accumulated curve
  const offset = (race.position * 0.004) % 240;
  for (const [color, base, amp] of [[COLORS.mountainFar, H * 0.46, 46], [COLORS.mountainNear, H * 0.52, 30]]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, base);
    for (let x = 0; x <= W; x += 40) {
      const y = base - Math.abs(Math.sin((x + offset) * 0.011)) * amp - Math.sin((x + offset) * 0.004) * 12;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, base);
    ctx.closePath();
    ctx.fill();
  }
}

function renderRoad(ctx, race) {
  const { segments, trackLength } = race.track;
  const baseSegment = findSegment(segments, race.position);
  const basePercent = ((race.position % SEG_LEN) + SEG_LEN) % SEG_LEN / SEG_LEN;
  const playerSegment = findSegment(segments, race.position + PLAYER_Z);
  const playerPercent = (((race.position + PLAYER_Z) % SEG_LEN) + SEG_LEN) % SEG_LEN / SEG_LEN;
  const playerY = lerp(playerSegment.p1.world.y, playerSegment.p2.world.y, playerPercent);
  const maxy = H;
  let x = 0;
  let dx = -(baseSegment.curve * basePercent);

  for (let n = 0; n < DRAW_SEGMENTS; n += 1) {
    const segment = segments[(baseSegment.index + n) % segments.length];
    segment.looped = segment.index < baseSegment.index;
    segment.fog = fogAlpha(n, FOG_DENSITY);
    segment.clip = maxy;
    const cameraZ = race.position - (segment.looped ? trackLength : 0);
    project(segment.p1, race.playerX * ROAD_WIDTH - x, playerY + CAMERA_HEIGHT, cameraZ);
    project(segment.p2, race.playerX * ROAD_WIDTH - x - dx, playerY + CAMERA_HEIGHT, cameraZ);
    x += dx;
    dx += segment.curve;
    if (segment.p1.camera.z <= CAMERA_DEPTH || segment.p2.screen.y >= segment.p1.screen.y || segment.p2.screen.y >= maxy) {
      segment.skip = true;
      continue;
    }
    segment.skip = false;
    renderSegment(ctx, segment.p1.screen.x, segment.p1.screen.y, segment.p1.screen.w, segment.p2.screen.x, segment.p2.screen.y, segment.p2.screen.w, segment.color, segment.fog);
    if (segment.index === 0) {
      renderFinishLine(ctx, segment.p1.screen.x, segment.p1.screen.y, segment.p1.screen.w, segment.p2.screen.x, segment.p2.screen.y, segment.p2.screen.w);
    }
  }

  // Sprites and rival cars, far to near.
  for (let n = DRAW_SEGMENTS - 1; n > 0; n -= 1) {
    const segment = segments[(baseSegment.index + n) % segments.length];
    if (segment.skip) continue;
    for (const sprite of segment.sprites) {
      const scale = segment.p1.screen.scale;
      const destX = segment.p1.screen.x + (scale * sprite.offset * ROAD_WIDTH * W) / 2;
      const destY = segment.p1.screen.y;
      drawSprite(ctx, sprite.kind, destX, destY, scale * 1400);
    }
    for (const rival of race.rivals) {
      const rivalSegment = findSegment(segments, rival.distance);
      if (rivalSegment !== segment) continue;
      // Only rivals ahead of the camera draw; one just behind the player
      // wraps to a far segment index and must not loom over the screen.
      let dz = rival.distance - playerDistance(race);
      if (dz < 0) continue;
      const scale = segment.p1.screen.scale;
      const destX = segment.p1.screen.x + (scale * rival.offset * ROAD_WIDTH * W) / 2;
      const destY = segment.p1.screen.y;
      const carW = Math.min(240, segment.p1.screen.w * 0.52);
      if (carW > 4) {
        drawCar(ctx, destX, destY, carW, rival.color, {});
        if (carW > 70) {
          ctx.font = `bold ${Math.max(8, carW * 0.065)}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(10,16,28,0.55)';
          ctx.fillText(rival.name, destX + 1, destY - carW * 0.56 + 1);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(rival.name, destX, destY - carW * 0.56);
        }
      }
    }
    if (segment.index === 0) {
      // Start/finish gantry over the line.
      const s = segment.p1.screen.scale * 1400;
      const cx = segment.p1.screen.x;
      const cy = segment.p1.screen.y;
      const half = segment.p1.screen.w * 1.25;
      ctx.fillStyle = '#2b2f36';
      ctx.fillRect(cx - half - 4 * s, cy - 120 * s, 8 * s, 120 * s);
      ctx.fillRect(cx + half - 4 * s, cy - 120 * s, 8 * s, 120 * s);
      ctx.fillStyle = '#20304d';
      ctx.fillRect(cx - half - 8 * s, cy - 138 * s, half * 2 + 16 * s, 20 * s);
      ctx.fillStyle = '#f2c14e';
      ctx.font = `bold ${Math.max(7, 13 * s)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('APEX DRIFT GP', cx, cy - 123 * s);
    }
  }
}

function renderPlayer(ctx, race, control) {
  const speedPercent = race.speed / MAX_SPEED;
  const bounce = Math.sin(race.time * 22) * speedPercent * 2.2;
  const shakeX = race.shake > 0 ? (Math.random() - 0.5) * race.shake * 10 : 0;
  const shakeY = race.shake > 0 ? (Math.random() - 0.5) * race.shake * 6 : 0;
  const carW = 210;
  const x = W / 2 + shakeX;
  const y = H - 26 + bounce + shakeY;
  // drift smoke behind the car
  for (const puff of race.smoke) {
    const t = puff.age / puff.life;
    ctx.globalAlpha = 0.35 * (1 - t);
    ctx.fillStyle = '#e8e8e8';
    ctx.beginPath();
    ctx.arc(x + puff.drift * 60 * t - race.steer * 30, y - 8 - t * 26, 10 + t * 26, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawCar(ctx, x, y, carW, '#d63c3c', { lean: race.steer, braking: control.down, nitro: race.nitroOn });
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10, 16, 28, 0.62)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
}

function renderHud(ctx, race) {
  const kmh = Math.round((race.speed / MAX_SPEED) * 312);
  ctx.textAlign = 'left';
  // lap + position panel, top left
  panel(ctx, 16, 14, 218, 86);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(race.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 30, 50);
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillStyle = '#f2c14e';
  ctx.fillText(`POS ${racePosition(race)}/${race.rivals.length + 1}`, 30, 80);
  // clocks, top right
  panel(ctx, W - 234, 14, 218, 86);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillText(`TIME ${formatTime(race.totalTime)}`, W - 220, 44);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#cfe3f5';
  ctx.fillText(`LAP  ${formatTime(race.lapTime)}`, W - 220, 68);
  ctx.fillText(`BEST ${formatTime(race.bestLap)}`, W - 220, 90);
  // speed readout, bottom right
  panel(ctx, W - 216, H - 108, 200, 92);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText(String(kmh), W - 76, H - 56);
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillStyle = '#f2c14e';
  ctx.fillText('km/h', W - 28, H - 56);
  // nitro meter
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(W - 200, H - 42, 168, 10);
  ctx.fillStyle = race.nitroOn ? '#ffb347' : '#57c7e8';
  ctx.fillRect(W - 200, H - 42, 168 * race.nitro, 10);
  ctx.textAlign = 'left';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillStyle = '#cfe3f5';
  ctx.fillText('NITRO', W - 200, H - 48);
  renderMinimap(ctx, race);
  if (race.banner && race.time < race.bannerUntil) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(10,16,28,0.55)';
    ctx.fillText(race.banner, W / 2 + 3, H * 0.34 + 3);
    ctx.fillStyle = '#f2c14e';
    ctx.fillText(race.banner, W / 2, H * 0.34);
  }
}

function renderMinimap(ctx, race) {
  const box = { x: 16, y: H - 150, w: 150, h: 134 };
  panel(ctx, box.x, box.y, box.w, box.h);
  const outline = race.track.outline;
  const pad = 12;
  const toX = (p) => box.x + pad + p.x * (box.w - pad * 2);
  const toY = (p) => box.y + pad + p.y * (box.h - pad * 2);
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  outline.forEach((p, i) => (i === 0 ? ctx.moveTo(toX(p), toY(p)) : ctx.lineTo(toX(p), toY(p))));
  ctx.closePath();
  ctx.stroke();
  const dot = (distance, color, r) => {
    const idx = Math.floor(((distance % race.track.trackLength) / race.track.trackLength) * outline.length) % outline.length;
    const p = outline[idx];
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(toX(p), toY(p), r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const rival of race.rivals) dot(rival.distance, rival.color, 3);
  dot(playerDistance(race), '#ff5a4e', 4.5);
}

function renderTitle(ctx, race) {
  renderSky(ctx, race);
  renderRoad(ctx, race);
  renderPlayer(ctx, race, {});
  ctx.fillStyle = 'rgba(8, 12, 24, 0.45)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2c14e';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('APEX DRIFT GP', W / 2, 128);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('Three laps. Five rivals. One finish line.', W / 2, 164);
  // start button
  const bx = W / 2 - 110;
  const by = 196;
  ctx.fillStyle = '#d63c3c';
  ctx.beginPath();
  ctx.roundRect(bx, by, 220, 54, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('START RACE', W / 2, by + 36);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#cfe3f5';
  ctx.fillText('Arrows / WASD drive · Space nitro · P pause · mouse steers too', W / 2, 292);
  ctx.fillText('Drift through corners to charge a boost. Grass is slow.', W / 2, 318);
  return { startButton: { x: bx, y: by, w: 220, h: 54 } };
}

function renderFinish(ctx, race) {
  renderSky(ctx, race);
  renderRoad(ctx, race);
  renderPlayer(ctx, race, {});
  ctx.fillStyle = 'rgba(8, 12, 24, 0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2c14e';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText('FINISH', W / 2, 140);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(`You placed ${race.finishPosition} of ${race.rivals.length + 1}`, W / 2, 196);
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillText(`Total time  ${formatTime(race.totalTime)}`, W / 2, 244);
  ctx.fillText(`Best lap  ${formatTime(race.bestLap)}`, W / 2, 278);
  const bx = W / 2 - 110;
  const by = 312;
  ctx.fillStyle = '#d63c3c';
  ctx.beginPath();
  ctx.roundRect(bx, by, 220, 54, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('RACE AGAIN', W / 2, by + 35);
  return { startButton: { x: bx, y: by, w: 220, h: 54 } };
}

export function render(ctx, race, screen, control) {
  if (screen === 'title') return renderTitle(ctx, race);
  if (screen === 'finish') return renderFinish(ctx, race);
  renderSky(ctx, race);
  renderRoad(ctx, race);
  renderPlayer(ctx, race, control);
  renderHud(ctx, race);
  if (screen === 'countdown') renderCountdownOverlay(ctx, race);
  if (screen === 'pause') {
    ctx.fillStyle = 'rgba(8, 12, 24, 0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText('PAUSED', W / 2, H / 2);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('P or Esc to resume', W / 2, H / 2 + 36);
  }
  return {};
}

function renderCountdownOverlay(ctx, race) {
  const n = Math.ceil(race.countdown);
  ctx.textAlign = 'center';
  ctx.font = 'bold 120px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(10,16,28,0.5)';
  ctx.fillText(n > 0 ? String(n) : 'GO', W / 2 + 4, H * 0.42 + 4);
  ctx.fillStyle = n > 0 ? '#ffffff' : '#7bc96f';
  ctx.fillText(n > 0 ? String(n) : 'GO', W / 2, H * 0.42);
}
