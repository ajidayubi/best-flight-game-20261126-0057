// Boot, the loop, screens, ?shot= handling, best-score storage.

import { FIELD, STEP, BEST_KEY } from './config.js';
import { createWorld, EVENT_RING, EVENT_CRASH, EVENT_LANDED, EVENT_OVER, EVENT_ENGINE_OUT } from './world.js';
import { render } from './render.js';
import { createInput, keyDown, keyUp, pointerMove, pointerDown, pointerUp, drain } from './input.js';
import { stageShot } from './shots.js';
import { createAudio, updateEngine, playRing, playLand, playCrash, playClick } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const input = createInput();
const audio = createAudio();
const world = createWorld();
const s = world.state;

let best = 0;
try {
  best = Number(localStorage.getItem(BEST_KEY) || 0) || 0;
} catch {
  best = 0;
}

let flash = 0;
let time = 0;
let last = performance.now();
let acc = 0;

/** Read the live controls into one actions object for the world. */
function readActions() {
  const k = input.keys;
  const steer = (k.has('ArrowLeft') || k.has('KeyA') ? -1 : 0) + (k.has('ArrowRight') || k.has('KeyD') ? 1 : 0);
  const pitch = (k.has('ArrowUp') || k.has('KeyW') ? 1 : 0) + (k.has('ArrowDown') || k.has('KeyS') ? -1 : 0);
  return {
    steer,
    pitch,
    throttleUp: k.has('ShiftLeft') || k.has('ShiftRight'),
    throttleDown: k.has('ControlLeft') || k.has('ControlRight'),
    boost: k.has('Space'),
    pointer: input.pointer,
    pointerDown: input.pointerDown,
  };
}

function handleEvents(events) {
  for (const e of events) {
    if (e.type === EVENT_RING) playRing(audio);
    if (e.type === EVENT_LANDED) {
      playLand(audio);
      saveBest();
    }
    if (e.type === EVENT_CRASH) {
      playCrash(audio);
      flash = 1;
    }
    if (e.type === EVENT_OVER) saveBest();
    if (e.type === EVENT_ENGINE_OUT) {
      // No sound of its own; the engine hum simply stops.
    }
  }
}

function saveBest() {
  const score = Math.floor(s.score);
  if (score > best) {
    best = score;
    try {
      localStorage.setItem(BEST_KEY, String(best));
    } catch {
      // Best score is a nicety, never a failure.
    }
  }
}

function startFlight() {
  s.phase = 'play';
  s.time = 0;
  s.x = 0;
  s.y = 90;
  s.z = 0;
  s.speed = 70;
  s.throttle = 0.55;
  s.bank = 0;
  s.pitch = 0;
  s.heading = 0;
  s.verticalSpeed = 0;
  s.fuel = 100;
  s.lives = 3;
  s.score = 0;
  s.rings = 0;
  s.nextRing = 0;
  s.boost = false;
  s.engineOut = false;
  s.fuelLowWarned = false;
  s.checkpoint = { z: 0, x: 0, y: 90 };
  s.landingBonus = 0;
  s.crashReason = '';
  playClick(audio);
}

function handlePressed() {
  const { pressed, clicks } = drain(input);
  for (const code of pressed) {
    if (code === 'KeyP' && (s.phase === 'play' || s.phase === 'paused')) {
      s.phase = s.phase === 'play' ? 'paused' : 'play';
      playClick(audio);
    }
    if (code === 'KeyM') {
      audio.muted = !audio.muted;
    }
    if (code === 'KeyR' && (s.phase === 'landed' || s.phase === 'over')) {
      startFlight();
    }
    if (code === 'Space' || code === 'Enter') {
      if (s.phase === 'title') startFlight();
      else if (s.phase === 'landed' || s.phase === 'over') startFlight();
    }
  }
  for (const click of clicks) {
    if (click.y < 606) {
      if (s.phase === 'title') startFlight();
      else if (s.phase === 'landed' || s.phase === 'over') startFlight();
    }
  }
}

function resize() {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  canvas.width = Math.round(FIELD.width * scale);
  canvas.height = Math.round(FIELD.height * scale);
  canvas.style.width = canvas.width + 'px';
  canvas.style.height = canvas.height + 'px';
  canvas.style.left = Math.round((window.innerWidth - canvas.width) / 2) + 'px';
  canvas.style.top = Math.round((window.innerHeight - canvas.height) / 2) + 'px';
}

function toField(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * FIELD.width,
    y: ((e.clientY - rect.top) / rect.height) * FIELD.height,
  };
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  time += dt;
  handlePressed();
  if (s.phase === 'play') {
    acc += dt;
    while (acc >= STEP) {
      const events = world.step(STEP, readActions());
      handleEvents(events);
      acc -= STEP;
    }
  }
  if (flash > 0) flash = Math.max(0, flash - dt * 1.4);
  updateEngine(audio, s);
  ctx.setTransform(canvas.width / FIELD.width, 0, 0, canvas.height / FIELD.height, 0, 0);
  render(ctx, world, { time, flash, best });
  const phaseText = s.phase === 'play'
    ? `Terbang: cincin ${s.rings} dari 10, skor ${Math.floor(s.score)}, bahan bakar ${Math.round(s.fuel)} persen`
    : s.phase;
  if (statusEl.textContent !== phaseText) statusEl.textContent = phaseText;
  requestAnimationFrame(frame);
}

function initShot() {
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  if (!shot) return false;
  const staged = stageShot(shot);
  // Replace the live world state with the staged one, in place.
  Object.assign(s, staged.world.state);
  ctx.setTransform(canvas.width / FIELD.width, 0, 0, canvas.height / FIELD.height, 0, 0);
  render(ctx, world, { time: 0, flash: 0, best });
  window.__shotReady = true;
  return true;
}

window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  keyDown(input, e.code);
});
window.addEventListener('keyup', (e) => keyUp(input, e.code));
canvas.addEventListener('pointermove', (e) => {
  const p = toField(e);
  pointerMove(input, p.x, p.y);
});
canvas.addEventListener('pointerdown', (e) => {
  const p = toField(e);
  pointerDown(input, p.x, p.y);
});
window.addEventListener('pointerup', () => pointerUp(input));
window.addEventListener('resize', resize);

resize();
if (!initShot()) {
  requestAnimationFrame(frame);
}
