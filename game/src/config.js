// Skylark Valley Run — tuning constants. One clear job: every number the game
// balances on lives here, so a tweak never hunts through the physics or drawing.
export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const COURSE = {
  startRunway: { from: 0, to: 420 },
  endRunway: { from: 5600, to: 6400 },
  courseEnd: 6500,
};
export const PLANE = {
  maxSpeed: 92, // m/s at full throttle, level
  minFlySpeed: 20, // below this the wing stops lifting and the plane sinks
  accel: 26, // m/s^2 at full throttle
  drag: 0.16, // quadratic-ish drag coefficient
  climbRate: 0.9, // pitch authority
  maxPitch: 32, // degrees
  fuelCapacity: 100,
  fuelBurn: 1.15, // per second at full throttle
  ringFuel: 6, // fuel refunded per ring
};
export const RINGS = [
  { x: 900, alt: 150, r: 34 },
  { x: 1500, alt: 230, r: 34 },
  { x: 2150, alt: 170, r: 32 },
  { x: 2800, alt: 260, r: 34 },
  { x: 3450, alt: 190, r: 32 },
  { x: 4100, alt: 280, r: 34 },
  { x: 4750, alt: 200, r: 32 },
  { x: 5300, alt: 160, r: 36 },
];
export const SCORE = { ring: 100, landing: 500, perfectLanding: 250 };
