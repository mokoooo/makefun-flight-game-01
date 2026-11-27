// The screenshot scenes behind ?shot=start|play|end. Each one flies the real
// rules forward from a fresh world for a fixed time, steered by a simple
// autopilot, so the frame is what a real sortie looks like and the same seed
// always gives the same frame.
import { STEP } from './config.js';
import { resetWorld, stepWorld, terrainHeight } from './world.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 38;
const END_LIMIT_SECONDS = 420;
const SAMPLE = STEP;

/** Pitch the autopilot wants: climb toward the next ring, descend for landing. */
function autopilot(world) {
  const s = world.state;
  if (s.x > 5600) {
    // On final over the runway: a steady glide, flared under 8 m above ground.
    const agl = s.alt - terrainHeight(s.x);
    return { pitch: agl < 8 ? -0.05 : -0.25, throttle: 0.2, boost: false };
  }
  const next = world.rings.find((r) => !r.passed);
  let targetAlt = 180;
  let throttle = 0.85;
  if (next && next.x - s.x < 900) targetAlt = next.alt;
  if (s.x > 4000) {
    // Line up for the runway, staying above the hills.
    targetAlt = Math.max(0, (6100 - s.x) * 0.06);
    targetAlt = Math.max(targetAlt, terrainHeight(s.x + 150) + 30);
    throttle = s.speed > 40 ? 0.3 : 0.6;
  } else if (s.alt < 40 && s.speed < 30) {
    throttle = 1; // spool up on the takeoff roll
  }
  const gain = s.x > 4000 ? 80 : 45;
  const pitch = Math.max(s.x > 4000 ? -0.5 : -1, Math.min(1, (targetAlt - s.alt) / gain));
  return { pitch, throttle, boost: false };
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: on the runway, engine spooling, title up. play: mid-flight through
 * the valley rings. end: the landing (or the crash, if the pilot botches it).
 */
export function stageShot(name, world) {
  resetWorld(world);
  if (name !== 'play' && name !== 'end') {
    // Title: spool up and lift off the home runway on autopilot.
    for (let t = 0; t < START_SECONDS; t += SAMPLE) {
      stepWorld(world, SAMPLE, autopilot(world));
    }
    return 'title';
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  for (let t = 0; t < limit; t += SAMPLE) {
    const ev = stepWorld(world, SAMPLE, autopilot(world));
    if (ev & 4 || ev & 2) break; // crashed or landed
    if (name === 'play' && t >= PLAY_SECONDS) break;
  }
  const s = world.state;
  if (s.phase === 'landed' || s.phase === 'crashed') return 'over';
  return 'play';
}
