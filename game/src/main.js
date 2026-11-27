// Skylark Valley Run — game loop, screens and sound. Wires input, world and
// render together; the rules live in world.js, the drawing in render.js.
import { VIEW, STEP } from './config.js';
import { createWorld, resetWorld, stepWorld, EVENT_RING, EVENT_LANDED, EVENT_CRASH } from './world.js';
import { createInput } from './input.js';
import { render } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || '1') || 1;
const shot = params.get('shot');
const world = createWorld(seed);
const input = createInput(canvas);

let screen = 'title'; // title | play | paused | over
let cockpit = false;
let audioCtx = null;

function beep(freq, dur, type = 'sine', gain = 0.08) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.value = gain;
    osc.connect(g); g.connect(audioCtx.destination);
    osc.start();
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    osc.stop(audioCtx.currentTime + dur);
  } catch (e) { /* sound is decoration; silence never blocks play */ }
}

function announce(text) { statusEl.textContent = text; }

function startFlight() {
  resetWorld(world);
  screen = 'play';
  announce('Flying. Thread the rings and land on Valley End 27.');
}

function handleEvents(events) {
  if (events & EVENT_RING) { beep(880, 0.12); setTimeout(() => beep(1320, 0.18), 90); }
  if (events & EVENT_LANDED) { beep(523, 0.15); setTimeout(() => beep(659, 0.15), 140); setTimeout(() => beep(784, 0.3), 280); }
  if (events & EVENT_CRASH) { beep(110, 0.5, 'sawtooth', 0.12); }
}

if (shot) {
  // Screenshot mode: stage one deterministic scene and paint it once.
  screen = stageShot(shot, world);
  render(ctx, world, screen, false);
  document.title = `Skylark Valley Run — ${shot}`;
  announce(`Screenshot scene: ${shot}.`);
} else {
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    input.update();
    if (input.consume('Enter') || input.consume('click')) {
      if (screen === 'title' || screen === 'over') startFlight();
    }
    if (input.consume('r') && screen !== 'title') startFlight();
    if (input.consume('p') && (screen === 'play' || screen === 'paused')) {
      screen = screen === 'play' ? 'paused' : 'play';
      announce(screen === 'paused' ? 'Paused.' : 'Flying.');
    }
    if (input.consume('c')) { cockpit = !cockpit; announce(cockpit ? 'Cockpit view.' : 'Chase view.'); }
    if (screen === 'play') {
      acc += dt;
      while (acc >= STEP) {
        const events = stepWorld(world, STEP, input);
        handleEvents(events);
        acc -= STEP;
        if (world.state.phase === 'landed' || world.state.phase === 'crashed') {
          screen = 'over';
          announce(world.state.phase === 'landed'
            ? `Landed. Score ${world.state.score}.`
            : `Crashed: ${world.state.crashReason} Score ${world.state.score}.`);
          break;
        }
      }
    }
    render(ctx, world, screen, cockpit);
    requestAnimationFrame(frame);
  }
  render(ctx, world, screen, false);
  requestAnimationFrame(frame);
}
