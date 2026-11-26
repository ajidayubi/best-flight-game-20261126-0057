// Pure rules, no drawing, no browser: the plane, the rings, the runway, fuel,
// crashes, lives, score, phases. step(dt, actions) returns events.

import { STEP, PLANE, FUEL_START, LIVES, COURSE, SCORE } from './config.js';
import { groundHeight } from './terrain.js';

export const EVENT_RING = 'ring';
export const EVENT_RING_MISSED = 'ringMissed';
export const EVENT_CRASH = 'crash';
export const EVENT_LANDED = 'landed';
export const EVENT_OVER = 'over';
export const EVENT_ENGINE_OUT = 'engineOut';
export const EVENT_FUEL_LOW = 'fuelLow';

const DEG = Math.PI / 180;

export function createWorld() {
  const state = {
    phase: 'title',
    time: 0,
    x: PLANE.startX,
    y: PLANE.startAltitude,
    z: 0,
    speed: PLANE.startSpeed,
    throttle: 0.55,
    bank: 0,
    pitch: 0,
    heading: 0, // radians, 0 = straight down the course
    verticalSpeed: 0,
    fuel: FUEL_START,
    lives: LIVES,
    score: 0,
    rings: 0,
    nextRing: 0,
    boost: false,
    engineOut: false,
    fuelLowWarned: false,
    /** Where a crash respawns: the last ring passed (or the start). */
    checkpoint: { z: 0, x: PLANE.startX, y: PLANE.startAltitude },
    landingBonus: 0,
    crashReason: '',
  };
  const api = { state };
  api.step = (dt, actions) => step(api, dt, actions);
  return api;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function easeToward(v, target, rate, dt) {
  const d = target - v;
  const step = rate * dt;
  if (Math.abs(d) <= step) return target;
  return v + Math.sign(d) * step;
}

/** The ring the pilot is flying toward, or null once all ten are passed. */
export function nextRingTarget(state) {
  return state.nextRing < COURSE.rings.length ? COURSE.rings[state.nextRing] : null;
}

/** Heading as a compass bearing in degrees (0 = north, down the course). */
export function headingDeg(state) {
  let deg = (state.heading / DEG) % 360;
  if (deg < 0) deg += 360;
  return deg;
}

function crash(world, reason) {
  const s = world.state;
  s.lives -= 1;
  s.crashReason = reason;
  const events = [{ type: EVENT_CRASH, reason, lives: s.lives }];
  if (s.lives <= 0) {
    s.phase = 'over';
    events.push({ type: EVENT_OVER, score: Math.floor(s.score) });
    return events;
  }
  // Respawn at the last ring passed, gentle and slow, with a little fuel.
  s.x = s.checkpoint.x;
  s.y = s.checkpoint.y;
  s.z = s.checkpoint.z;
  s.speed = 60;
  s.throttle = 0.5;
  s.bank = 0;
  s.pitch = 0;
  s.heading = 0;
  s.verticalSpeed = 0;
  s.fuel = Math.min(100, s.fuel + PLANE.respawnFuel);
  s.engineOut = false;
  s.fuelLowWarned = false;
  return events;
}

function land(world) {
  const s = world.state;
  const bonus = SCORE.landingBase
    + s.rings * SCORE.landingPerRing
    + Math.floor(s.fuel) * SCORE.landingPerFuel;
  s.landingBonus = bonus;
  s.score += bonus;
  s.phase = 'landed';
  return [{ type: EVENT_LANDED, bonus, score: Math.floor(s.score) }];
}

function step(world, dt, actions) {
  const s = world.state;
  const events = [];
  if (s.phase !== 'play') return events;
  s.time += dt;

  // --- Throttle ------------------------------------------------------------
  if (actions.throttleUp) s.throttle = clamp(s.throttle + 0.8 * dt, 0, 1);
  if (actions.throttleDown) s.throttle = clamp(s.throttle - 0.8 * dt, 0, 1);
  if (actions.pointerDown) s.throttle = clamp(s.throttle + 0.5 * dt, 0, 1);
  const boosting = !!actions.boost && s.fuel > 0;
  s.boost = boosting;

  // --- Speed ---------------------------------------------------------------
  let target = PLANE.minSpeed + s.throttle * (PLANE.maxSpeed - PLANE.minSpeed);
  if (boosting) target += PLANE.boostSpeed;
  if (s.fuel <= 0) target = PLANE.minSpeed; // engine out: glide at idle
  s.speed += (target - s.speed) * Math.min(1, PLANE.speedEase * dt);

  // --- Bank and pitch ------------------------------------------------------
  let steer = actions.steer || 0;
  let pitchIn = actions.pitch || 0;
  if (actions.pointer) {
    // Pointer steers: left/right of centre banks, above/below centre pitches.
    steer = clamp((actions.pointer.x - 640) / 420, -1, 1);
    pitchIn = clamp((360 - actions.pointer.y) / 260, -1, 1);
  }
  const bankTarget = steer * PLANE.maxBank;
  const pitchTarget = pitchIn * PLANE.maxPitch;
  s.bank = easeToward(s.bank, bankTarget, PLANE.bankEase * PLANE.maxBank, dt);
  s.pitch = easeToward(s.pitch, pitchTarget, PLANE.pitchEase * PLANE.maxPitch, dt);

  // --- Heading and position ------------------------------------------------
  const bankRad = s.bank * DEG;
  s.heading += Math.sin(bankRad) * s.speed * 0.006 * dt;
  const prevZ = s.z;
  s.z += Math.cos(s.heading) * s.speed * dt;
  s.x += Math.sin(s.heading) * s.speed * dt + Math.sin(bankRad) * s.speed * PLANE.turnFactor * dt;

  // --- Vertical ------------------------------------------------------------
  let climb = Math.sin(s.pitch * DEG) * s.speed;
  if (s.speed < PLANE.stallSpeed) {
    climb -= (PLANE.stallSpeed - s.speed) * 0.35; // stalled: the wing sinks
  }
  s.verticalSpeed = climb;
  s.y += climb * dt;
  if (s.y < 0.5) s.y = 0.5;

  // --- Fuel ----------------------------------------------------------------
  const burn = PLANE.fuelBurn * (0.25 + 0.75 * s.throttle) + (boosting ? 0.6 : 0);
  s.fuel = Math.max(0, s.fuel - burn * dt);
  if (s.fuel <= 0 && !s.engineOut) {
    s.engineOut = true;
    events.push({ type: EVENT_ENGINE_OUT });
  }
  if (s.fuel < 25 && !s.fuelLowWarned) {
    s.fuelLowWarned = true;
    events.push({ type: EVENT_FUEL_LOW, fuel: s.fuel });
  }

  // --- Distance score ------------------------------------------------------
  s.score += (s.speed * dt) / SCORE.distancePer;

  // --- Rings ---------------------------------------------------------------
  const ring = nextRingTarget(s);
  if (ring && prevZ < ring.z && s.z >= ring.z) {
    const dx = s.x - ring.x;
    const dy = s.y - ring.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist <= COURSE.ringRadius) {
      s.rings += 1;
      s.score += SCORE.ring;
      s.fuel = Math.min(100, s.fuel + PLANE.ringFuel);
      s.checkpoint = { z: ring.z, x: ring.x, y: ring.y };
      s.nextRing += 1;
      events.push({ type: EVENT_RING, ring: s.rings, score: Math.floor(s.score) });
    } else {
      s.nextRing += 1;
      events.push({ type: EVENT_RING_MISSED, ring: s.rings + 1, dist: Math.round(dist) });
    }
  }

  // --- Runway / ground -----------------------------------------------------
  const ground = groundHeight(s.x, s.z);
  const onStrip = s.z >= COURSE.runwayStart
    && s.z <= COURSE.runwayStart + COURSE.runwayLength
    && Math.abs(s.x) <= COURSE.runwayWidth / 2 + 2;
  if (onStrip && s.y <= ground + PLANE.groundClearance) {
    // Touching down on the strip: a gentle, level touchdown lands the plane.
    // (The strip check uses the same clearance as the crash check, so a
    // touchdown is judged as a landing instead of a terrain crash.)
    if (s.verticalSpeed > -PLANE.maxLandingSink && Math.abs(s.bank) < PLANE.maxLandingBank) {
      events.push(...land(world));
      return events;
    }
    events.push(...crash(world, 'hard landing'));
    return events;
  }
  if (s.y <= ground + PLANE.groundClearance) {
    events.push(...crash(world, ground > 0.5 ? 'terrain' : 'ditching'));
    return events;
  }

  return events;
}

export { STEP };
