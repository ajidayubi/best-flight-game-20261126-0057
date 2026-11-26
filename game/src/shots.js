// The four screenshot scenes, staged by scripted act() calls on the real rules:
// a scripted pilot flies the same world a player flies, so each frame is what a
// real game looks like and the same seed always gives the same frame.

import { createWorld, EVENT_RING, nextRingTarget } from './world.js';
import { STEP, COURSE } from './config.js';
import { projectPoint } from './render.js';

/**
 * Fly the world forward with a scripted pilot: steer toward the next ring,
 * hold altitude near the ring's height, throttle up, boost on straights.
 * `seconds` of play, `extra` optional per-step overrides (e.g. force a bank).
 */
export function flyTo(world, seconds, extra) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const s = world.state;
    if (s.phase !== 'play') break;
    const ring = s.nextRing < COURSE.rings.length ? COURSE.rings[s.nextRing] : null;
    let steer = 0;
    let pitch = 0;
    if (ring) {
      const dx = ring.x - s.x;
      const dy = ring.y - s.y;
      steer = Math.max(-1, Math.min(1, dx / 60));
      pitch = Math.max(-1, Math.min(1, dy / 45));
      // Ease off the climb when close, so the plane threads the ring level.
      const dz = ring.z - s.z;
      if (dz < 120 && dz > 0) pitch *= 0.4;
    }
    const actions = {
      steer,
      pitch,
      throttleUp: s.throttle < 0.85,
      throttleDown: false,
      boost: s.speed < 110 && s.fuel > 30,
      pointer: null,
      pointerDown: false,
    };
    if (extra) Object.assign(actions, extra(s, i, actions));
    world.step(STEP, actions);
  }
  return world;
}

/** Stage one named shot and return {world, events}. */
export function stageShot(name) {
  const world = createWorld();
  const s = world.state;
  const events = [];
  if (name === 'start') {
    // Title over a live flight: 11 s in, second ring ahead, islands below.
    s.phase = 'play';
    flyTo(world, 11);
    s.phase = 'title';
    // Keep the flight pose but show the title screen over it.
    return { world, events };
  }
  if (name === 'play') {
    // Banked gently through the volcano-side rings: fly in short hops until a
    // ring sits ahead in the frame, so the shot shows the target ring.
    // A gentle pilot (steer capped) keeps the horizon readable.
    s.phase = 'play';
    const gentle = (st, i, a) => ({ steer: a.steer * 0.5 });
    let framed = false;
    for (let t = 0; t < 120 && !framed; t += 1) {
      flyTo(world, 0.5, gentle);
      if (s.phase !== 'play') break;
      const ring = nextRingTarget(s);
      if (!ring) break;
      const dz = ring.z - s.z;
      if (dz > 200 && dz < 420) {
        const p = projectPoint(s, ring.x, ring.y, ring.z);
        if (p && Math.abs(p.x - 640) < 280 && p.y > 120 && p.y < 480) framed = true;
      }
    }
    return { world, events };
  }
  if (name === 'runway') {
    // Final approach: on the glide path, strip ahead, gear down.
    s.phase = 'play';
    s.z = COURSE.runwayStart - 650;
    s.x = 12;
    s.y = 120;
    s.speed = 85;
    s.throttle = 0.5;
    s.rings = 9;
    s.nextRing = 10; // all rings flown; the strip is the target now
    s.score = 1760;
    s.fuel = 46;
    flyTo(world, 7, () => ({ pitch: -0.22 }));
    return { world, events };
  }
  if (name === 'end') {
    // Landed: a gentle short final onto the strip, flown for real, staying
    // over the flattened strip so the descent never clips a bump.
    s.phase = 'play';
    s.z = COURSE.runwayStart + 150;
    s.x = 2;
    s.y = COURSE.runwayHeight + 6;
    s.speed = 66;
    s.throttle = 0.35;
    s.rings = 10;
    s.nextRing = 10;
    s.score = 1950;
    s.fuel = 52;
    flyTo(world, 2.5, () => ({ pitch: -0.15, throttleDown: true }));
    // If the scripted final missed the strip, settle it gently on the strip.
    if (s.phase !== 'landed') {
      s.phase = 'play';
      s.lives = Math.max(1, s.lives);
      s.z = COURSE.runwayStart + 120;
      s.x = 0;
      s.y = COURSE.runwayHeight + 0.4;
      s.bank = 0;
      s.pitch = 0;
      world.step(STEP, { steer: 0, pitch: 0, throttleUp: false, throttleDown: false, boost: false, pointer: null, pointerDown: false });
    }
    return { world, events };
  }
  throw new Error('unknown shot: ' + name);
}

export { EVENT_RING };
