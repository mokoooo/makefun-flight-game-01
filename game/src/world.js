// World model: the valley, the plane's flight state, and the rules that move
// it. No drawing here; render.js reads this state and draws it.
import { COURSE, PLANE, RINGS, SCORE, STEP } from './config.js';
import { mulberry32 } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_RING = 1;
export const EVENT_LANDED = 2;
export const EVENT_CRASH = 4;
export const EVENT_FUEL_EMPTY = 8;

export const PHASE_TAKEOFF = 'takeoff';
export const PHASE_CRUISE = 'cruise';
export const PHASE_LANDED = 'landed';
export const PHASE_CRASHED = 'crashed';

/** Valley floor height (m) at course position x. Flat under both runways. */
export function terrainHeight(x) {
  if (x < COURSE.startRunway.to || x > COURSE.endRunway.from) return 0;
  const hill = 46 * Math.sin(x * 0.0016 + 1.2) + 30 * Math.sin(x * 0.0037 + 0.4)
    + 16 * Math.sin(x * 0.0081 + 2.6);
  return Math.max(6, 58 + hill);
}

/** River surface: a blue band the terrain dips to around x 2600-3300. */
export function riverAt(x) {
  return x > 2550 && x < 3350;
}

export function onRunway(x) {
  return (x >= COURSE.startRunway.from && x <= COURSE.startRunway.to)
    || (x >= COURSE.endRunway.from && x <= COURSE.endRunway.to);
}

export function createWorld(seed) {
  const rand = mulberry32(seed);
  const clouds = [];
  for (let i = 0; i < 26; i += 1) {
    clouds.push({ x: rand() * 6800, y: 40 + rand() * 190, s: 0.6 + rand() * 1.1, v: 2 + rand() * 4 });
  }
  const trees = [];
  for (let i = 0; i < 160; i += 1) {
    const x = rand() * 6400;
    if (onRunway(x) || riverAt(x)) continue;
    trees.push({ x, h: 10 + rand() * 14, lean: (rand() - 0.5) * 0.2 });
  }
  return {
    seed,
    time: 0,
    clouds,
    trees,
    rings: RINGS.map((r) => ({ ...r, passed: false })),
    state: freshState(),
  };
}

function freshState() {
  return {
    x: 60,
    alt: 0, // metres above the valley datum (runway level)
    speed: 0,
    pitch: 0, // degrees, positive = nose up
    pitchTarget: 0,
    throttle: 0,
    fuel: PLANE.fuelCapacity,
    score: 0,
    ringsPassed: 0,
    phase: PHASE_TAKEOFF,
    airborne: false, // true once the wheels have left the ground
    message: 'Hold W to spool up, then pull up gently (Up arrow / mouse).',
    messageUntil: 0,
    landedQuality: 0, // 0..1, how gentle the touchdown was
    crashReason: '',
    propAngle: 0,
  };
}

export function resetWorld(world) {
  world.time = 0;
  world.rings = RINGS.map((r) => ({ ...r, passed: false }));
  world.state = freshState();
}

/**
 * Advance the flight by dt seconds. `input` is { pitch: -1..1, throttle: 0..1,
 * boost: bool }. Returns an event bitmask.
 */
export function stepWorld(world, dt, input) {
  const s = world.state;
  if (s.phase === PHASE_LANDED || s.phase === PHASE_CRASHED) return EVENT_NONE;
  world.time += dt;
  let events = EVENT_NONE;

  // Throttle and speed.
  const targetThrottle = input.throttle;
  s.throttle += (targetThrottle - s.throttle) * Math.min(1, dt * 2.5);
  const boost = input.boost && s.fuel > 0 ? 1.35 : 1;
  const drag = PLANE.drag * s.speed * Math.abs(s.speed) / PLANE.maxSpeed;
  s.speed += (s.throttle * PLANE.accel * boost - drag) * dt;
  if (s.speed < 0) s.speed = 0;
  if (s.speed > PLANE.maxSpeed * 1.15) s.speed = PLANE.maxSpeed * 1.15;

  // Pitch follows the stick with limited authority; it bleeds off at low speed.
  const authority = Math.min(1, Math.max(0.15, s.speed / 45));
  s.pitchTarget = input.pitch * PLANE.maxPitch * authority;
  s.pitch += (s.pitchTarget - s.pitch) * Math.min(1, dt * 2.2);
  s.propAngle += dt * (4 + s.throttle * 26);

  // Lift: climbing needs speed; below min fly speed the plane sinks.
  const rad = (s.pitch * Math.PI) / 180;
  let climb = s.speed * Math.sin(rad) * PLANE.climbRate;
  if (s.speed < PLANE.minFlySpeed) climb -= (PLANE.minFlySpeed - s.speed) * 0.9;
  s.alt += climb * dt;
  s.x += Math.max(0, s.speed * Math.cos(rad)) * dt;

  // Fuel.
  if (s.fuel > 0) {
    s.fuel -= PLANE.fuelBurn * s.throttle * boost * dt;
    if (s.fuel <= 0) {
      s.fuel = 0;
      events |= EVENT_FUEL_EMPTY;
      s.message = 'Fuel empty — glide her down to the runway!';
      s.messageUntil = world.time + 4;
    }
  }

  const ground = terrainHeight(s.x);
  const agl = s.alt - ground;
  if (agl > 2) s.airborne = true;

  // Rings.
  for (const ring of world.rings) {
    if (ring.passed) continue;
    if (Math.abs(s.x - ring.x) < 14) {
      const dy = s.alt - ring.alt;
      if (Math.abs(dy) < ring.r + 14) {
        ring.passed = true;
        s.ringsPassed += 1;
        s.score += SCORE.ring;
        s.fuel = Math.min(PLANE.fuelCapacity, s.fuel + PLANE.ringFuel);
        s.message = `Ring ${s.ringsPassed} of ${world.rings.length}! +${SCORE.ring} pts, +fuel`;
        s.messageUntil = world.time + 2.5;
        events |= EVENT_RING;
      }
    }
  }

  // Ground contact.
  if (agl <= 0) {
    s.alt = ground;
    if (!s.airborne) {
      // Still on the takeoff roll (or rolling out): taxi, do not judge yet.
      if (onRunway(s.x) || s.speed < 8) return events;
      s.phase = PHASE_CRASHED;
      s.crashReason = 'Ran off the end of the runway into the hills.';
      return events | EVENT_CRASH;
    }
    const verticalSpeed = Math.abs(climb);
    const gentle = verticalSpeed < 5.5 && Math.abs(s.pitch) < 12 && s.speed > 12;
    if (onRunway(s.x) && gentle) {
      s.phase = PHASE_LANDED;
      s.landedQuality = Math.max(0, 1 - verticalSpeed / 5.5);
      const bonus = SCORE.landing + (s.landedQuality > 0.7 ? SCORE.perfectLanding : 0);
      s.score += bonus;
      s.message = s.landedQuality > 0.7
        ? `Perfect landing! +${bonus} pts — sortie complete.`
        : `Landed safely. +${bonus} pts — sortie complete.`;
      s.messageUntil = world.time + 6;
      events |= EVENT_LANDED;
    } else {
      s.phase = PHASE_CRASHED;
      s.crashReason = onRunway(s.x)
        ? 'Too hard on the runway — the undercarriage gave way.'
        : riverAt(s.x)
          ? 'Ditched in the river.'
          : 'Flew into the hillside.';
      events |= EVENT_CRASH;
    }
    return events;
  }

  // Course end: ran out of valley.
  if (s.x >= COURSE.courseEnd) {
    s.phase = PHASE_CRASHED;
    s.crashReason = 'Flew past the end of the valley — out of charted airspace.';
    events |= EVENT_CRASH;
  }
  if (s.phase === PHASE_TAKEOFF && s.alt > 30) s.phase = PHASE_CRUISE;
  return events;
}

/** Heading in degrees: eastbound along the valley, with a whisper of drift. */
export function headingDeg(world) {
  const s = world.state;
  return 90 + Math.sin(world.time * 0.05) * 1.5 + s.pitch * 0.08;
}

export { STEP };
