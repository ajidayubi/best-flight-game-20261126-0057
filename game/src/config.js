// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Sea level is y = 0; the plane's altitude is metres above the sea. */
export const SEA_LEVEL = 0;

export const PLANE = {
  /** Metres above the sea where a sortie starts, over the water. */
  startAltitude: 90,
  /** Lateral offset where a sortie starts. */
  startX: 0,
  /** Speed (m/s) at the start of a sortie. */
  startSpeed: 70,
  /** Speed (m/s) at full throttle. */
  maxSpeed: 130,
  /** Speed (m/s) at idle throttle. */
  minSpeed: 40,
  /** Below this speed the wing stops flying: the plane sinks and cannot climb. */
  stallSpeed: 55,
  /** How fast speed eases toward the throttle target, per second. */
  speedEase: 0.55,
  /** Bank (deg) the plane rolls to at full steering input. */
  maxBank: 38,
  /** How fast bank eases toward its target, per second. */
  bankEase: 3.2,
  /** Pitch (deg) at full climb/descent input. */
  maxPitch: 16,
  /** How fast pitch eases toward its target, per second. */
  pitchEase: 2.6,
  /** Sideways speed from bank, as a fraction of forward speed. */
  turnFactor: 0.55,
  /** Extra speed (m/s) while the boost key is held. */
  boostSpeed: 26,
  /** Fuel (units/s) burned at full throttle; idle burns a quarter of this. */
  fuelBurn: 0.9,
  /** Fuel given back by each ring flown through. */
  ringFuel: 8,
  /** Fuel on respawn after a crash. */
  respawnFuel: 20,
  /** Crash when the plane is this close to the ground (m). */
  groundClearance: 1.5,
  /** Landing counts when vertical speed is under this (m/s). */
  maxLandingSink: 6,
  /** Landing counts when |bank| is under this (deg). */
  maxLandingBank: 20,
};

export const FUEL_START = 100;
export const LIVES = 3;

/** The mail run: ten rings, then the airstrip. Distances in metres along the course. */
export const COURSE = {
  /** Ring centres: z, lateral x, altitude y. */
  rings: [
    { z: 900, x: -40, y: 95 },
    { z: 1700, x: 60, y: 120 },
    { z: 2500, x: -90, y: 90 },
    { z: 3300, x: 30, y: 140 },
    { z: 4100, x: 110, y: 110 },
    { z: 4900, x: -60, y: 150 },
    { z: 5700, x: 80, y: 100 },
    { z: 6500, x: -110, y: 130 },
    { z: 7300, x: 40, y: 90 },
    { z: 8100, x: 0, y: 120 },
  ],
  /** Ring hoop radius in metres. */
  ringRadius: 14,
  /** The airstrip starts here (m along the course) and runs this far. */
  runwayStart: 9500,
  runwayLength: 520,
  runwayWidth: 30,
  /** The strip is flat at this height (m above the sea). */
  runwayHeight: 6,
};

export const SCORE = {
  ring: 100,
  landingBase: 500,
  landingPerRing: 25,
  landingPerFuel: 2,
  /** 1 point per this many metres flown. */
  distancePer: 10,
};

export const PALETTE = {
  skyTop: '#2b4a7a',
  skyMid: '#7fa8c9',
  skyHorizon: '#f7b267',
  dawnGlow: '#f4845f',
  sun: '#ffd97a',
  seaDeep: '#1d5f8a',
  seaShallow: '#3f9db5',
  sand: '#e8d29a',
  grass: '#5da24a',
  forest: '#2f7a3a',
  rock: '#8a8f98',
  snow: '#eef2f5',
  volcanoRock: '#6b4a3a',
  runway: '#3a3f46',
  runwayMark: '#f2f2e8',
  ring: '#ffc93c',
  ringNext: '#ffe27a',
  planeCream: '#f6ead2',
  planeRed: '#c0392b',
  planeDark: '#2c2f36',
  panel: '#141a24',
  panelEdge: '#2c3648',
  hudText: '#f4f7fa',
  hudAmber: '#ffb347',
  hudGreen: '#7ddb8a',
  hudRed: '#ff5a4e',
  text: '#eef1f5',
  muted: '#9aa5b5',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'kurir-langit.best';
