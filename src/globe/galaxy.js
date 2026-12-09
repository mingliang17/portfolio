// src/globe/galaxy.js
//
// Where everything is in the home-page galaxy, and how the camera travels between things. Pure (no three.js, no DOM):
// unit-tested in Node.
//
// THE PICTURE. Earth (the globe) sits at the origin and the camera starts far back on +Z looking down -Z, so it
// is small. The Sun, the other planets and the constellations are spread through the space behind it.
//   - Things you can SELECT stay where they are: Earth, and every constellation that has work to open.
//   - Everything else ORBITS and may drift off the screen: the planets (round the Sun), the constellations without
//     work (round a point far behind Earth), and the field of ambient stars (Starfield.jsx).
// Selecting something FLIES the camera there through the stars: `smoothDamp` gives the acceleration and braking,
// and `lookWeight` banks the view towards the destination on the way and straightens it up on arrival.

import { DEG } from './geo.js';
import { SUN, PLANETS, ORBIT_SPEED } from '../constants/planets.js';

export const EARTH_POS = [0, 0, 0];
export const ORBIT_CENTER = [0, 0, -62]; // the constellations without work go round this point

// ── Tiny vector helpers (arrays of 3) ──────────────────────────────────────────────────────────────
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length3 = (a) => Math.hypot(a[0], a[1], a[2]);
const normalize = (a) => { const l = length3(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export const clamp01 = (v) => Math.max(0, Math.min(1, v));
export const smoothstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ── Orbits ─────────────────────────────────────────────────────────────────────────────────────────
// An orbit is a circle: { center, u, v, r, omega, phase }. u and v are the two perpendicular unit vectors of its plane.

/** The point of an orbit at time `t` (seconds). */
export function orbitPoint(o, t) {
  const a = o.phase + o.omega * t;
  const c = Math.cos(a) * o.r;
  const s = Math.sin(a) * o.r;
  return [o.center[0] + o.u[0] * c + o.v[0] * s, o.center[1] + o.u[1] * c + o.v[1] * s, o.center[2] + o.u[2] * c + o.v[2] * s];
}

/** Plane basis from a turn about the vertical axis (yaw) and a tilt about the screen's horizontal axis, in degrees. */
export function planeBasis(yawDeg, tiltDeg) {
  const t = tiltDeg * DEG;
  const y = yawDeg * DEG;
  // start flat (u along X, v along -Z), tilt about X, then turn about Y
  const u0 = [1, 0, 0];
  const v0 = [0, Math.sin(t), -Math.cos(t)];
  const turn = ([x, yy, z]) => [x * Math.cos(y) + z * Math.sin(y), yy, -x * Math.sin(y) + z * Math.cos(y)];
  return { u: turn(u0), v: turn(v0) };
}

/**
 * The plane of the planets: it holds the Sun and Earth, faces the camera, and is tipped ~18° so the orbits are ellipses.
 * u points from the Sun to Earth, so Earth sits at phase 0 on a circle of radius `earthR`.
 */
export function ecliptic(sunPos = SUN.pos, earthPos = EARTH_POS, up = [0, 0.31, 0.95]) {
  const toEarth = sub(earthPos, sunPos);
  const earthR = length3(toEarth);
  const u = mul(toEarth, 1 / earthR);
  const n = normalize(sub(up, mul(u, dot(up, u)))); // the part of `up` that is square to u: the plane's normal
  return { center: sunPos, u, v: cross(n, u), earthR };
}

const FRAME = ecliptic();

/** The orbit of every planet (Earth excluded: it does not move). */
export const planetOrbits = PLANETS.map((p) => ({
  ...p,
  center: FRAME.center,
  u: FRAME.u,
  v: FRAME.v,
  r: FRAME.earthR * p.orbit,
  omega: ORBIT_SPEED / p.orbit,
}));

/** Earth's own orbit (drawn as a faint ring through the globe; the globe itself stays put). */
export const earthOrbit = { center: FRAME.center, u: FRAME.u, v: FRAME.v, r: FRAME.earthR, omega: 0, phase: 0 };

// The orbits of the constellations that have no work (assigned in order). `ndc` is how big each looks from the start.
export const CONSTELLATION_ORBITS = [
  { r: 40, yaw: 20, tilt: 12, omega: 0.024, phase: 0.9 },
  { r: 50, yaw: -30, tilt: -18, omega: -0.019, phase: 2.6 },
  { r: 56, yaw: 60, tilt: 25, omega: 0.015, phase: 4.1 },
  { r: 46, yaw: -70, tilt: -8, omega: -0.022, phase: 5.2 },
].map((o) => ({ ...o, center: ORBIT_CENTER, ...planeBasis(o.yaw, o.tilt) }));

/** Radius (world units) of an orbiting constellation's figure. */
export const ORBITER_RADIUS = 4.5;

// ── Fixed constellations ───────────────────────────────────────────────────────────────────────────
// Where the constellations that have work hang, as a fraction of the half-width/half-height of the screen at their
// depth, seen from the starting camera. That keeps all of them on screen, round Earth, at any screen shape.
export const FIXED_SLOTS = [
  { fx: -0.64, fy: 0.46, z: -18 },
  { fx: 0.68, fy: 0.5, z: -34 },
  { fx: -0.56, fy: -0.5, z: -30 },
  { fx: 0.6, fy: -0.44, z: -14 },
  { fx: 0.0, fy: 0.78, z: -44 },
  { fx: 0.0, fy: -0.8, z: -40 },
];
export const FIXED_NDC = 0.14; // apparent radius of a fixed constellation from the starting camera, in half-screen-heights

/** World position and figure radius of a fixed slot, for a screen of this `aspect` seen from `camDist`. */
export function slotWorld(slot, { aspect, camDist, fovDeg }) {
  const halfH = (camDist - slot.z) * Math.tan((fovDeg * DEG) / 2);
  return { pos: [slot.fx * halfH * aspect, slot.fy * halfH, slot.z], radius: FIXED_NDC * halfH };
}

/**
 * One anchor per constellation. Those with work are FIXED (`pos`), the others ORBIT (`orbit`). `radius` is the
 * figure's radius in world units.
 * @param {{key:string, projects?:unknown[], fotos?:unknown[]}[]} entries
 */
export function constellationAnchors(entries, view) {
  let fixedN = 0;
  let orbitN = 0;
  return entries.map((e) => {
    const selectable = (e.projects?.length || 0) + (e.fotos?.length || 0) > 0;
    if (selectable) {
      const w = slotWorld(FIXED_SLOTS[fixedN++ % FIXED_SLOTS.length], view);
      return { key: e.key, selectable, pos: w.pos, radius: w.radius, orbit: null };
    }
    return { key: e.key, selectable, pos: null, radius: ORBITER_RADIUS, orbit: CONSTELLATION_ORBITS[orbitN++ % CONSTELLATION_ORBITS.length] };
  });
}

/** Where an anchor is at time `t`: fixed ones never move. */
export const anchorPoint = (a, t) => (a.orbit ? orbitPoint(a.orbit, t) : a.pos);

// ── Where the camera goes ──────────────────────────────────────────────────────────────────────────

/** Camera position that has a constellation dead centre, face-on, filling a circle of `openingPx` radius. */
export function constellationCamera(anchor, { openingPx, H, fovDeg, minDist = 5, maxDist = 80 }) {
  const targetNdc = (0.9 * openingPx) / (H / 2);
  const d = Math.min(maxDist, Math.max(minDist, anchor.radius / (targetNdc * Math.tan((fovDeg * DEG) / 2))));
  return [anchor.pos[0], anchor.pos[1], anchor.pos[2] + d];
}

// ── Travelling ─────────────────────────────────────────────────────────────────────────────────────

/**
 * Critically damped spring (the "smooth damp" of game engines): eases out of rest, eases into the target, and
 * stays smooth if the target moves mid-flight. Returns [value, velocity].
 */
export function smoothDamp(current, target, velocity, smoothTime, dt) {
  const omega = 2 / Math.max(1e-4, smoothTime);
  const x = omega * dt;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = current - target;
  const temp = (velocity + omega * change) * dt;
  return [target + (change + temp) * decay, (velocity - omega * temp) * decay];
}

/** `smoothDamp` on a 3-vector, in place: `pos` and `vel` are updated. Returns the speed afterwards. */
export function smoothDamp3(pos, vel, target, smoothTime, dt) {
  for (let i = 0; i < 3; i++) [pos[i], vel[i]] = smoothDamp(pos[i], target[i], vel[i], smoothTime, dt);
  return length3(vel);
}

/**
 * How far the view is turned towards the destination (1) rather than looking straight ahead (0): all the way at the
 * start of a flight, none on arrival. `total` is the length of the flight, `remaining` what is left of it.
 */
export const lookWeight = (remaining, total) => (total < 0.5 ? 0 : smoothstep(0, 1, remaining / total));

/** 0 → 1 as the camera speeds up: how much of the warp effect (streaks, wider lens) to show. */
export const warpAmount = (speed) => smoothstep(5, 38, speed);

/** Fade for things the camera is about to fly through: 0 when closer than `near`, 1 beyond `far`. */
export const nearFade = (dist, near = 8, far = 18) => smoothstep(near, far, dist);

export { SUN };
