// The archipelago: a seeded height field over the sea, one volcano island,
// and a flat airstrip island at the end of the course. Pure functions of (x, z),
// so the world is the same every time for a given seed.

import { valueNoise } from './random.js';
import { COURSE } from './config.js';

const NOISE_SEED = 20261126;
const CELL = 260;

/** Island centres along the course: lateral x, distance z, radius, peak height. */
const ISLANDS = [
  { x: -260, z: 1200, r: 420, h: 70 },
  { x: 300, z: 2100, r: 480, h: 95 },
  { x: -180, z: 3100, r: 380, h: 60 },
  { x: 240, z: 4300, r: 520, h: 110 },
  { x: -300, z: 5400, r: 440, h: 80 },
  { x: 180, z: 6500, r: 500, h: 120 },
  { x: -220, z: 7600, r: 420, h: 75 },
  { x: 260, z: 8600, r: 460, h: 90 },
];

/** The volcano island, off the course to the right, seen from most of the run. */
export const VOLCANO = { x: 620, z: 4800, r: 560, h: 235 };

/** The airstrip island: flat ground under the runway. */
const AIRFIELD = {
  x: 0,
  z: COURSE.runwayStart + COURSE.runwayLength / 2,
  r: 420,
  h: COURSE.runwayHeight,
};

function bump(x, z, island) {
  const dx = x - island.x;
  const dz = z - island.z;
  const d = Math.sqrt(dx * dx + dz * dz) / island.r;
  if (d >= 1) return 0;
  const fall = (1 - d * d) * (1 - d * d);
  return island.h * fall;
}

/** Ground height in metres above the sea at world (x, z). Negative = under water. */
export function groundHeight(x, z) {
  // Rolling hills from noise, strongest where islands rise.
  let h = (valueNoise(x, z, CELL, NOISE_SEED) - 0.5) * 26;
  h += (valueNoise(x + 900, z - 400, CELL * 0.45, NOISE_SEED + 7) - 0.5) * 12;
  for (const island of ISLANDS) h += bump(x, z, island);
  h += bump(x, z, VOLCANO);
  h += bump(x, z, AIRFIELD);
  // Flatten the runway strip so the airstrip is level: a hard-flat core
  // over the strip itself, feathered out to the island beyond it.
  const dzRun = z - (COURSE.runwayStart + COURSE.runwayLength / 2);
  const coreAlong = Math.abs(dzRun) < COURSE.runwayLength / 2 + 30;
  const coreAcross = Math.abs(x) < COURSE.runwayWidth / 2 + 30;
  if (coreAlong && coreAcross) {
    h = COURSE.runwayHeight;
  } else {
    const along = Math.abs(dzRun) < COURSE.runwayLength / 2 + 120;
    const across = Math.abs(x) < COURSE.runwayWidth / 2 + 150;
    if (along && across) {
      const t = Math.min(1, Math.max(0, 1 - Math.abs(x) / (COURSE.runwayWidth / 2 + 150)));
      const s = Math.min(1, Math.max(0, 1 - Math.abs(dzRun) / (COURSE.runwayLength / 2 + 120)));
      const w = t * s;
      h = h * (1 - w) + COURSE.runwayHeight * w;
    }
  }
  // Sea floor: keep the sea flat just below the waterline.
  return Math.max(h, -6);
}

/** True when (x, z) is dry land. */
export function isLand(x, z) {
  return groundHeight(x, z) > 0.5;
}

/** Colour for a terrain sample at height h with the given slope (0 flat, 1 steep). */
export function terrainColour(h, slope) {
  if (h < 1.5) return '#e8d29a'; // sand at the waterline
  if (h < 45) return slope > 0.55 ? '#4a7a3d' : '#5da24a'; // grass, steep = darker
  if (h < 100) return '#2f7a3a'; // forest
  if (h < 170) return '#8a8f98'; // rock
  return '#eef2f5'; // snow on the volcano peak
}
