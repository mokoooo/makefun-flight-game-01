// Keyboard + mouse input. One clear job: turn keys and the pointer into the
// stick the world steps with. Arrow keys / WASD pitch and throttle, mouse
// steers by height and click holds boost, Enter starts, R restarts, C camera.
export function createInput(canvas) {
  const keys = new Set();
  const input = {
    pitch: 0, // -1..1, positive = pull up
    throttle: 0,
    boost: false,
    mouseY: null,
    usingMouse: false,
    pressed: new Set(),
  };

  function key(e) { return e.key.length === 1 ? e.key.toLowerCase() : e.key; }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    const k = key(e);
    if (!e.repeat) input.pressed.add(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(key(e)));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseY = (e.clientY - r.top) / r.height;
    input.usingMouse = true;
  });
  canvas.addEventListener('pointerdown', (e) => {
    input.boost = true;
    input.pressed.add('click');
    const r = canvas.getBoundingClientRect();
    input.mouseY = (e.clientY - r.top) / r.height;
    input.usingMouse = true;
  });
  window.addEventListener('pointerup', () => { input.boost = false; });

  /** Recompute pitch/throttle from the current keys and pointer. */
  input.update = function update() {
    let pitch = 0;
    if (keys.has('ArrowUp') || keys.has('w')) pitch += 1;
    if (keys.has('ArrowDown') || keys.has('s')) pitch -= 1;
    if (pitch === 0 && input.usingMouse && input.mouseY !== null) {
      // Pointer above the plane pulls up, below it pushes down.
      pitch = Math.max(-1, Math.min(1, (0.42 - input.mouseY) * 2.4));
    }
    input.pitch = pitch;
    let throttle = 0.55; // cruise default when hands off the throttle keys
    if (keys.has('ArrowRight') || keys.has('d')) throttle = 1;
    if (keys.has('ArrowLeft') || keys.has('a')) throttle = 0.15;
    if (keys.has('Shift')) throttle = 1;
    input.throttle = throttle;
    if (keys.has(' ')) input.boost = true;
  };

  /** True once for a key pressed since the last call; also clears it. */
  input.consume = function consume(name) {
    if (input.pressed.has(name)) {
      input.pressed.delete(name);
      return true;
    }
    return false;
  };

  return input;
}
