// Keyboard + mouse: held keys, pointer position in field coordinates, click queue.
// The world reads actions from here; nothing here knows the rules.

export function createInput() {
  return {
    keys: new Set(),
    /** Pointer in field coordinates, or null when the pointer never moved. */
    pointer: null,
    pointerDown: false,
    /** Clicks since the last drain, as {x, y} in field coordinates. */
    clicks: [],
    /** Keys pressed since the last drain, as code strings. */
    pressed: [],
  };
}

export function keyDown(input, code) {
  if (!input.keys.has(code)) input.pressed.push(code);
  input.keys.add(code);
}

export function keyUp(input, code) {
  input.keys.delete(code);
}

export function pointerMove(input, x, y) {
  input.pointer = { x, y };
}

export function pointerDown(input, x, y) {
  input.pointer = { x, y };
  input.pointerDown = true;
  input.clicks.push({ x, y });
}

export function pointerUp(input) {
  input.pointerDown = false;
}

/** Take the clicks and key presses queued since the last call; empties the queues. */
export function drain(input) {
  const out = { clicks: input.clicks, pressed: input.pressed };
  input.clicks = [];
  input.pressed = [];
  return out;
}
