// Drawing only: dawn sky, sea, terrain mesh, rings, runway, the mail plane,
// HUD, lit instruments, panels. Nothing here changes the rules.

import { FIELD, PALETTE, COURSE, FONT } from './config.js';
import { groundHeight, terrainColour, VOLCANO } from './terrain.js';
import { createRandom } from './random.js';
import { nextRingTarget, headingDeg } from './world.js';

const FOCAL = 820;
const DEG = Math.PI / 180;

/** Fixed cloud puffs in the world, seeded once. */
const CLOUDS = (() => {
  const rnd = createRandom(77);
  const out = [];
  for (let i = 0; i < 26; i += 1) {
    out.push({
      x: (rnd() - 0.5) * 2600,
      y: 200 + rnd() * 130,
      z: 300 + i * 380 + rnd() * 220,
      r: 55 + rnd() * 70,
    });
  }
  return out;
})();

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function horizonY(state) {
  return 360 + state.pitch * 5;
}

/** Project a world point to screen space (before the roll rotation). */
function project(state, wx, wy, wz) {
  const camX = state.x;
  const camY = state.y + 4.5;
  const camZ = state.z - 15;
  const cosH = Math.cos(state.heading);
  const sinH = Math.sin(state.heading);
  const dx = wx - camX;
  const dy = wy - camY;
  const dz = wz - camZ;
  const rx = dx * cosH - dz * sinH;
  const rz = dx * sinH + dz * cosH;
  if (rz < 2) return null;
  const sx = 640 + (rx * FOCAL) / rz;
  const sy = horizonY(state) - (dy * FOCAL) / rz;
  return { x: sx, y: sy, scale: FOCAL / rz, rz };
}

/** The same projection, for shot staging (pure math, no canvas). */
export { project as projectPoint };

function drawSky(ctx, state) {
  const hy = horizonY(state);
  const g = ctx.createLinearGradient(0, -200, 0, hy + 60);
  g.addColorStop(0, PALETTE.skyTop);
  g.addColorStop(0.55, PALETTE.skyMid);
  g.addColorStop(0.85, PALETTE.skyHorizon);
  g.addColorStop(1, PALETTE.dawnGlow);
  ctx.fillStyle = g;
  ctx.fillRect(-300, -300, 1880, hy + 360);
  // Sea below the horizon.
  const sea = ctx.createLinearGradient(0, hy, 0, 760);
  sea.addColorStop(0, PALETTE.seaShallow);
  sea.addColorStop(0.25, PALETTE.seaDeep);
  sea.addColorStop(1, '#0d3a5c');
  ctx.fillStyle = sea;
  ctx.fillRect(-300, hy, 1880, 760 - hy);
}

function drawSun(ctx, state) {
  // Dawn sun fixed to the left of the course.
  const p = project(state, state.x - 900, state.y + 260, state.z + 2600);
  if (!p || p.x < -120 || p.x > 1400 || p.y < -120) return;
  const r = 46 * Math.max(0.6, Math.min(1.4, p.scale * 2.4));
  const glow = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, r * 3.2);
  glow.addColorStop(0, 'rgba(255, 217, 122, 0.95)');
  glow.addColorStop(0.35, 'rgba(255, 180, 110, 0.45)');
  glow.addColorStop(1, 'rgba(255, 180, 110, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.sun;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawClouds(ctx, state) {
  ctx.fillStyle = 'rgba(255, 250, 244, 0.85)';
  for (const c of CLOUDS) {
    const p = project(state, c.x, c.y, c.z);
    if (!p || p.rz < 150 || p.rz > 1200) continue;
    const r = Math.min(90, c.r * p.scale);
    if (r < 2) continue;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * 1.7, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTerrain(ctx, state) {
  const rows = 24;
  const cols = 27;
  const zStep = 28;
  const xStep = 28;
  const z0 = state.z + 40;
  const x0 = state.x - (cols - 1) * xStep * 0.5;
  // Heights for the whole window, then quads far to near.
  const h = [];
  for (let iz = 0; iz <= rows; iz += 1) {
    h[iz] = [];
    for (let ix = 0; ix <= cols; ix += 1) {
      h[iz][ix] = groundHeight(x0 + ix * xStep, z0 + iz * zStep);
    }
  }
  for (let iz = rows - 1; iz >= 0; iz -= 1) {
    const zA = z0 + iz * zStep;
    const zB = z0 + (iz + 1) * zStep;
    for (let ix = 0; ix < cols; ix += 1) {
      const xA = x0 + ix * xStep;
      const xB = x0 + (ix + 1) * xStep;
      const hA = h[iz][ix];
      const hB = h[iz][ix + 1];
      const hC = h[iz + 1][ix + 1];
      const hD = h[iz + 1][ix];
      const hMax = Math.max(hA, hB, hC, hD);
      if (hMax <= 0.4) continue; // open sea: the sea gradient already shows
      const pA = project(state, xA, hA, zA);
      const pB = project(state, xB, hB, zA);
      const pC = project(state, xB, hC, zB);
      const pD = project(state, xA, hD, zB);
      if (!pA || !pB || !pC || !pD) continue;
      // Runway strip: dark asphalt with a pale edge.
      const midX = (xA + xB) / 2;
      const midZ = (zA + zB) / 2;
      const onStrip = midZ >= COURSE.runwayStart && midZ <= COURSE.runwayStart + COURSE.runwayLength
        && Math.abs(midX) <= COURSE.runwayWidth / 2;
      const onEdge = midZ >= COURSE.runwayStart && midZ <= COURSE.runwayStart + COURSE.runwayLength
        && Math.abs(midX) > COURSE.runwayWidth / 2 && Math.abs(midX) <= COURSE.runwayWidth / 2 + 3;
      let colour;
      if (onStrip) {
        const dash = Math.floor(midZ / 40) % 2 === 0 && Math.abs(midX) < 1.6;
        colour = dash ? PALETTE.runwayMark : PALETTE.runway;
      } else if (onEdge) {
        colour = '#f2f2e8';
      } else {
        const slope = Math.abs(hC - hA) / (zStep * 1.4);
        colour = terrainColour((hA + hB + hC + hD) / 4, slope);
      }
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(pA.x, pA.y);
      ctx.lineTo(pB.x, pB.y);
      ctx.lineTo(pC.x, pC.y);
      ctx.lineTo(pD.x, pD.y);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Volcano smoke, drifting with the clock.
  const peak = project(state, VOLCANO.x, VOLCANO.h + 26, VOLCANO.z);
  if (peak && peak.rz > 10 && peak.rz < 1400) {
    ctx.fillStyle = 'rgba(220, 220, 220, 0.5)';
    for (let i = 0; i < 3; i += 1) {
      const drift = ((state.time * 6 + i * 26) % 90) - 10;
      const r = (10 + i * 9) * peak.scale * 2.2;
      ctx.beginPath();
      ctx.arc(peak.x + drift * peak.scale * 2, peak.y - (18 + i * 16) * peak.scale * 2, Math.max(2, r), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawRings(ctx, state) {
  const ring = nextRingTarget(state);
  for (let i = COURSE.rings.length - 1; i >= 0; i -= 1) {
    const r = COURSE.rings[i];
    if (i < state.nextRing) continue; // already flown
    if (r.z < state.z - 20 || r.z > state.z + 800) continue;
    const isNext = ring === r;
    const pts = [];
    let ok = true;
    for (let k = 0; k < 12; k += 1) {
      const a = (k / 12) * Math.PI * 2;
      const p = project(state, r.x + Math.cos(a) * COURSE.ringRadius, r.y + Math.sin(a) * COURSE.ringRadius, r.z);
      if (!p) { ok = false; break; }
      pts.push(p);
    }
    if (!ok) continue;
    const dist = Math.max(0, Math.round(r.z - state.z));
    ctx.save();
    ctx.strokeStyle = isNext ? PALETTE.ringNext : 'rgba(255, 201, 60, 0.55)';
    ctx.lineWidth = clamp(2 + 500 / Math.max(40, r.z - state.z), 2.5, 9);
    ctx.shadowColor = isNext ? '#ffcf4d' : 'rgba(255, 201, 60, 0.6)';
    ctx.shadowBlur = isNext ? 22 : 8;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
    if (isNext) {
      const c = project(state, r.x, r.y, r.z);
      if (c) {
        ctx.fillStyle = PALETTE.hudAmber;
        ctx.font = `bold 17px ${FONT}`;
        ctx.textAlign = 'center';
        const labelY = Math.max(70, c.y - COURSE.ringRadius * c.scale - 14);
        ctx.fillText(`CINCIN ${state.nextRing + 1} · ${dist} m`, c.x, labelY);
      }
    }
  }
}

function drawAirfieldProps(ctx, state) {
  // Hangars and tower beside the strip, set back from the landing zone so
  // they never loom over the plane at touchdown.
  const props = [
    { x: -72, y: COURSE.runwayHeight, z: COURSE.runwayStart + 300, w: 18, h: 10, d: 16, c: '#b8452f' },
    { x: -72, y: COURSE.runwayHeight, z: COURSE.runwayStart + 350, w: 18, h: 10, d: 16, c: '#c98a2e' },
    { x: 68, y: COURSE.runwayHeight, z: COURSE.runwayStart + 320, w: 8, h: 20, d: 8, c: '#d8dee6' },
  ];
  for (const b of props) {
    const base = project(state, b.x, b.y, b.z);
    const top = project(state, b.x, b.y + b.h, b.z);
    if (!base || !top) continue;
    const w = Math.abs(b.w * base.scale);
    ctx.fillStyle = b.c;
    ctx.fillRect(base.x - w / 2, top.y, w, base.y - top.y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(base.x - w / 2, top.y, w, 3);
  }
  // Runway edge lights: small, capped so the nearest ones never balloon.
  ctx.fillStyle = 'rgba(155, 232, 255, 0.9)';
  for (let z = COURSE.runwayStart; z <= COURSE.runwayStart + COURSE.runwayLength; z += 65) {
    for (const sx of [-COURSE.runwayWidth / 2 - 2, COURSE.runwayWidth / 2 + 2]) {
      const p = project(state, sx, COURSE.runwayHeight + 1, z);
      if (p && p.rz > 10 && p.rz < 900) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.min(5, Math.max(1.5, 3 * p.scale)), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawPlane(ctx, state, time) {
  const cx = 640;
  const cy = 478 + state.pitch * 1.2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.bank * DEG);
  const S = 1; // sprite scale
  // Wings (seen from behind): long tapered shape across the frame.
  ctx.fillStyle = PALETTE.planeCream;
  ctx.beginPath();
  ctx.moveTo(-150 * S, 6);
  ctx.quadraticCurveTo(-60 * S, -14 * S, -8 * S, -6 * S);
  ctx.lineTo(8 * S, -6 * S);
  ctx.quadraticCurveTo(60 * S, -14 * S, 150 * S, 6);
  ctx.lineTo(138 * S, 16 * S);
  ctx.lineTo(0, 12 * S);
  ctx.lineTo(-138 * S, 16 * S);
  ctx.closePath();
  ctx.fill();
  // Red wingtips.
  ctx.fillStyle = PALETTE.planeRed;
  ctx.beginPath();
  ctx.moveTo(-150 * S, 6);
  ctx.lineTo(-122 * S, -4 * S);
  ctx.lineTo(-118 * S, 12 * S);
  ctx.lineTo(-138 * S, 16 * S);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(150 * S, 6);
  ctx.lineTo(122 * S, -4 * S);
  ctx.lineTo(118 * S, 12 * S);
  ctx.lineTo(138 * S, 16 * S);
  ctx.closePath();
  ctx.fill();
  // Fuselage, foreshortened, pointing away from the viewer.
  ctx.fillStyle = PALETTE.planeCream;
  ctx.beginPath();
  ctx.moveTo(-16, 14);
  ctx.quadraticCurveTo(-20, -38, -9, -72);
  ctx.lineTo(9, -72);
  ctx.quadraticCurveTo(20, -38, 16, 14);
  ctx.closePath();
  ctx.fill();
  // Red cheatline down the fuselage.
  ctx.fillStyle = PALETTE.planeRed;
  ctx.beginPath();
  ctx.moveTo(-15, -6);
  ctx.lineTo(15, -6);
  ctx.lineTo(13, 12);
  ctx.lineTo(-13, 12);
  ctx.closePath();
  ctx.fill();
  // Tail fin (near end, at the bottom of the sprite) with the mail mark.
  ctx.fillStyle = PALETTE.planeRed;
  ctx.beginPath();
  ctx.moveTo(-13, 14);
  ctx.lineTo(-20, 52);
  ctx.lineTo(20, 52);
  ctx.lineTo(13, 14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 15px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('KL', 0, 44);
  // Horizontal stabiliser.
  ctx.fillStyle = PALETTE.planeCream;
  ctx.beginPath();
  ctx.moveTo(-52, 40);
  ctx.lineTo(52, 40);
  ctx.lineTo(44, 52);
  ctx.lineTo(-44, 52);
  ctx.closePath();
  ctx.fill();
  // Navigation lights: red left, green right, white strobe blinking.
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath(); ctx.arc(-146, 10, 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#34d17b';
  ctx.beginPath(); ctx.arc(146, 10, 4, 0, Math.PI * 2); ctx.fill();
  if (Math.floor(time * 2) % 2 === 0) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, 54, 3.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawBeacon(ctx, state) {
  const ring = nextRingTarget(state);
  if (!ring) return;
  const p = project(state, ring.x, ring.y, ring.z);
  if (!p) return;
  if (p.x > 90 && p.x < 1190 && p.y > 70 && p.y < 560) return; // in view already
  const cx = 640;
  const cy = 330;
  const dx = p.x - cx;
  const dy = p.y - cy;
  const len = Math.hypot(dx, dy) || 1;
  const ax = cx + (dx / len) * 250;
  const ay = cy + (dy / len) * 250;
  const ang = Math.atan2(dy, dx);
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(ang);
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-10, -11);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-10, 11);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.font = `bold 15px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.max(0, Math.round(ring.z - state.z))} m`, ax, ay + 30);
}

function bar(ctx, x, y, w, h, frac, colour, bg) {
  ctx.fillStyle = bg || 'rgba(0,0,0,0.45)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
}

function drawHUD(ctx, state) {
  // Top bar.
  ctx.fillStyle = 'rgba(10, 16, 26, 0.62)';
  ctx.fillRect(0, 0, 1280, 52);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 20px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(`ALT ${Math.max(0, Math.round(state.y))} m`, 18, 33);
  ctx.fillText(`SPD ${Math.round(state.speed * 3.6)} km/h`, 190, 33);
  ctx.fillText(`HDG ${String(Math.round(headingDeg(state))).padStart(3, '0')}°`, 400, 33);
  // Compass strip.
  ctx.save();
  ctx.beginPath();
  ctx.rect(560, 8, 200, 36);
  ctx.clip();
  ctx.strokeStyle = 'rgba(244,247,250,0.5)';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '13px ' + FONT;
  ctx.textAlign = 'center';
  const hd = headingDeg(state);
  for (let d = -90; d <= 90; d += 15) {
    const deg = Math.round((hd + d + 360) % 360);
    const x = 660 + d * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, 18);
    ctx.lineTo(x, deg % 45 === 0 ? 34 : 27);
    ctx.stroke();
    if (deg % 45 === 0) {
      const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg);
      ctx.fillText(label, x, 44);
    }
  }
  ctx.restore();
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.beginPath();
  ctx.moveTo(660, 8);
  ctx.lineTo(654, 2);
  ctx.lineTo(666, 2);
  ctx.closePath();
  ctx.fill();
  // Right side: score, rings, fuel.
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillText(`SKOR ${Math.floor(state.score)}`, 1262, 33);
  ctx.font = '15px ' + FONT;
  ctx.fillStyle = state.fuel < 25 ? PALETTE.hudRed : PALETTE.hudText;
  ctx.fillText(`CINCIN ${state.rings}/10`, 1000, 31);
  bar(ctx, 1020, 20, 110, 12, state.fuel / 100, state.fuel < 25 ? PALETTE.hudRed : PALETTE.hudGreen);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '12px ' + FONT;
  ctx.fillText('BAHAN BAKAR', 1020, 46);

  // Bottom instrument panel.
  ctx.fillStyle = 'rgba(10, 16, 26, 0.78)';
  ctx.fillRect(0, 606, 1280, 114);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.beginPath();
  ctx.moveTo(0, 606);
  ctx.lineTo(1280, 606);
  ctx.stroke();
  // Artificial horizon.
  const hx = 90;
  const hy = 663;
  const hr = 42;
  ctx.save();
  ctx.beginPath();
  ctx.arc(hx, hy, hr, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(hx, hy);
  ctx.rotate(-state.bank * DEG);
  const pitchPx = clamp(state.pitch * 2.2, -hr, hr);
  ctx.fillStyle = '#3f7fb5';
  ctx.fillRect(-hr - 4, -hr - 4 - pitchPx, hr * 2 + 8, hr + 4 + pitchPx);
  ctx.fillStyle = '#7a5a34';
  ctx.fillRect(-hr - 4, pitchPx, hr * 2 + 8, hr + 4 - pitchPx);
  ctx.fillStyle = '#f2f2e8';
  ctx.fillRect(-hr, -1, hr * 2, 2);
  ctx.restore();
  ctx.strokeStyle = PALETTE.hudAmber;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(hx, hy, hr, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 12px ' + FONT;
  ctx.textAlign = 'center';
  ctx.fillText('HORIZON', hx, hy + hr + 14);
  // Vertical speed.
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 18px ${FONT}`;
  ctx.textAlign = 'left';
  const vs = state.verticalSpeed;
  ctx.fillText(`VS ${vs >= 0 ? '+' : ''}${vs.toFixed(1)} m/s`, 170, 652);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '13px ' + FONT;
  ctx.fillText(`THROTTLE ${Math.round(state.throttle * 100)}%${state.boost ? ' · BOOST' : ''}${state.engineOut ? ' · MESIN MATI' : ''}`, 170, 676);
  ctx.fillText(`JARAK ${Math.round(state.z)} m · HIDUP ${state.lives}`, 170, 700);
  // Throttle bar.
  bar(ctx, 560, 640, 180, 14, state.throttle, PALETTE.hudAmber);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '12px ' + FONT;
  ctx.fillText('GAS', 560, 632);
  // Fuel bar, big.
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('BAHAN BAKAR', 780, 632);
  bar(ctx, 780, 640, 220, 14, state.fuel / 100, state.fuel < 25 ? PALETTE.hudRed : PALETTE.hudGreen);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 15px ${FONT}`;
  ctx.fillText(`${Math.round(state.fuel)}%`, 1010, 654);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '13px ' + FONT;
  ctx.textAlign = 'right';
  ctx.fillText('KURIR LANGIT · PK-KLG', 1262, 652);
  ctx.fillText('← → belok · ↑ ↓ naik/turun · Shift gas · Spasi boost · P jeda', 1262, 676);
}

function drawPanel(ctx, title, lines, accent) {
  ctx.fillStyle = 'rgba(8, 12, 20, 0.55)';
  ctx.fillRect(0, 0, 1280, 720);
  const w = 640;
  const h = 120 + lines.length * 34;
  const x = (1280 - w) / 2;
  const y = (720 - h) / 2;
  ctx.fillStyle = 'rgba(16, 22, 34, 0.96)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = accent || PALETTE.hudAmber;
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = accent || PALETTE.hudAmber;
  ctx.font = `bold 34px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(title, 640, y + 58);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '19px ' + FONT;
  lines.forEach((line, i) => {
    ctx.fillText(line, 640, y + 104 + i * 34);
  });
}

export function render(ctx, world, ui) {
  const s = world.state;
  const time = ui.time;
  ctx.clearRect(0, 0, FIELD.width, FIELD.height);
  // World frame, rolled with the plane.
  ctx.save();
  ctx.translate(640, horizonY(s));
  ctx.rotate(-s.bank * DEG);
  ctx.translate(-640, -horizonY(s));
  drawSky(ctx, s);
  drawSun(ctx, s);
  drawClouds(ctx, s);
  drawTerrain(ctx, s);
  drawAirfieldProps(ctx, s);
  drawRings(ctx, s);
  ctx.restore();

  if (s.phase === 'play' || s.phase === 'paused' || s.phase === 'landed' || s.phase === 'over' || s.phase === 'title') {
    drawPlane(ctx, s, time);
  }
  drawBeacon(ctx, s);
  drawHUD(ctx, s);

  if (ui.flash > 0) {
    ctx.fillStyle = `rgba(255, 40, 30, ${ui.flash * 0.45})`;
    ctx.fillRect(0, 0, 1280, 720);
  }

  if (s.phase === 'title') {
    ctx.fillStyle = 'rgba(8, 12, 20, 0.45)';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudAmber;
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText('KURIR LANGIT', 640, 210);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '24px ' + FONT;
    ctx.fillText('Penerbangan pos fajar melintasi Nusantara', 640, 256);
    ctx.font = '19px ' + FONT;
    ctx.fillStyle = '#d7dee8';
    ctx.fillText('Terbang melewati 10 cincin emas, hemat bahan bakar,', 640, 300);
    ctx.fillText('lalu mendaratkan pesawat di landasan pulau.', 640, 328);
    ctx.fillStyle = PALETTE.hudAmber;
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('TEKAN SPASI / KLIK UNTUK TERBANG', 640, 400);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '16px ' + FONT;
    ctx.fillText('← → belok · ↑ ↓ naik / turun · Shift gas · Spasi boost · P jeda · M suara', 640, 440);
    if (ui.best > 0) {
      ctx.fillStyle = PALETTE.hudText;
      ctx.fillText(`Skor terbaik: ${ui.best}`, 640, 472);
    }
  } else if (s.phase === 'paused') {
    drawPanel(ctx, 'JEDA', ['Tekan P untuk melanjutkan terbang.'], PALETTE.hudAmber);
  } else if (s.phase === 'landed') {
    drawPanel(ctx, 'PENERBANGAN SELESAI!', [
      `Cincin: ${s.rings}/10 · Bahan bakar tersisa: ${Math.round(s.fuel)}%`,
      `Bonus mendarat: ${s.landingBonus}`,
      `SKOR AKHIR: ${Math.floor(s.score)}${ui.best > 0 ? ` · Terbaik: ${ui.best}` : ''}`,
      'Tekan R untuk terbang lagi.',
    ], PALETTE.hudGreen);
  } else if (s.phase === 'over') {
    drawPanel(ctx, 'PENERBANGAN GAGAL', [
      `Pesawat jatuh — ${s.crashReason || 'kecelakaan'}.`,
      `Skor: ${Math.floor(s.score)}${ui.best > 0 ? ` · Terbaik: ${ui.best}` : ''}`,
      'Tekan R untuk terbang lagi.',
    ], PALETTE.hudRed);
  }
}
