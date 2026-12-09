// Tests for the galaxy layout and the camera's travel. Run with `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONSTELLATIONS } from '../constants/constellations.js';
import { PLANETS, SUN } from '../constants/planets.js';
import {
  EARTH_POS, ecliptic, planetOrbits, earthOrbit, orbitPoint, planeBasis, CONSTELLATION_ORBITS, constellationAnchors, anchorPoint,
  slotWorld, FIXED_SLOTS, FIXED_NDC, constellationCamera, smoothDamp, smoothDamp3, lookWeight, warpAmount, nearFade, length3,
} from './galaxy.js';
import { fitDistance, DEG } from './geo.js';
import { WORLD_RADIUS, GLOBE_FOV, BASE_SILHOUETTE, GALAXY_SILHOUETTE } from './constants.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b} (±${eps})`);
const tanH = Math.tan((GLOBE_FOV * DEG) / 2);
const dist = (a, b) => length3([a[0] - b[0], a[1] - b[1], a[2] - b[2]]);
const entries = CONSTELLATIONS.map((c) => ({ ...c, key: `const:${c.id}`, projects: [], fotos: [] }));
// the four with work in the real data
const withWork = new Set(['const:orion', 'const:ursa-major', 'const:cassiopeia', 'const:cygnus']);
const real = entries.map((e) => (withWork.has(e.key) ? { ...e, projects: [{}] } : e));
const viewOf = (aspect) => ({ aspect, fovDeg: GLOBE_FOV, camDist: fitDistance({ globeRadius: WORLD_RADIUS, fovDeg: GLOBE_FOV, ndcRadius: Math.min(GALAXY_SILHOUETTE, 0.4 * aspect) }) });

test('from the galaxy view Earth is small, and flying in makes it the size it always was', () => {
  const far = fitDistance({ globeRadius: WORLD_RADIUS, fovDeg: GLOBE_FOV, ndcRadius: GALAXY_SILHOUETTE });
  const close = fitDistance({ globeRadius: WORLD_RADIUS, fovDeg: GLOBE_FOV, ndcRadius: BASE_SILHOUETTE });
  assert.ok(far > 2.5 * close, `${far} vs ${close}`);
  // apparent radius from far is about GALAXY_SILHOUETTE, from close BASE_SILHOUETTE
  near(WORLD_RADIUS / Math.sqrt(far * far - WORLD_RADIUS * WORLD_RADIUS) / tanH, GALAXY_SILHOUETTE, 1e-9);
});

test('planets: Earth is on its own orbit and stays put; every other planet keeps its radius and moves', () => {
  const frame = ecliptic();
  near(dist(orbitPoint(earthOrbit, 0), EARTH_POS), 0, 1e-9);
  near(dist(orbitPoint(earthOrbit, 5000), EARTH_POS), 0, 1e-9); // omega 0: it never leaves
  near(frame.earthR, dist(SUN.pos, EARTH_POS), 1e-9);
  assert.equal(planetOrbits.length, PLANETS.length);
  for (const p of planetOrbits) {
    for (const t of [0, 13, 400]) near(dist(orbitPoint(p, t), SUN.pos), p.r, 1e-9);
    assert.ok(dist(orbitPoint(p, 0), orbitPoint(p, 30)) > 1, `${p.id} moves`);
  }
  // inner planets are faster than outer ones, and nothing sits on top of another's orbit
  const byOrbit = [...planetOrbits].sort((a, b) => a.r - b.r);
  byOrbit.slice(1).forEach((p, i) => { assert.ok(p.omega < byOrbit[i].omega); assert.ok(p.r > byOrbit[i].r + 1); });
});

test('the plane of the planets is a proper orthonormal frame', () => {
  const f = ecliptic();
  near(length3(f.u), 1, 1e-9);
  near(length3(f.v), 1, 1e-9);
  near(f.u[0] * f.v[0] + f.u[1] * f.v[1] + f.u[2] * f.v[2], 0, 1e-9);
  for (const [yaw, tilt] of [[0, 0], [30, 12], [-70, 25]]) {
    const { u, v } = planeBasis(yaw, tilt);
    near(length3(u), 1, 1e-9);
    near(length3(v), 1, 1e-9);
    near(u[0] * v[0] + u[1] * v[1] + u[2] * v[2], 0, 1e-9);
  }
});

test('no planet or orbiting constellation can sweep through the starting camera', () => {
  const camera = [0, 0, viewOf(1.6).camDist];
  const orbits = [...planetOrbits, ...CONSTELLATION_ORBITS];
  let closest = Infinity;
  for (const o of orbits) for (let t = 0; t < 4000; t += 3) closest = Math.min(closest, dist(orbitPoint(o, t), camera));
  assert.ok(closest > 15, `closest approach ${closest.toFixed(1)}`);
});

test('constellations with work are FIXED; the rest ORBIT', () => {
  const v = viewOf(1.6);
  const anchors = constellationAnchors(real, v);
  assert.equal(anchors.length, real.length);
  assert.deepEqual(anchors.filter((a) => a.selectable).map((a) => a.key).sort(), [...withWork].sort());
  for (const a of anchors) {
    if (a.selectable) {
      assert.ok(a.pos && !a.orbit);
      assert.deepEqual(anchorPoint(a, 0), anchorPoint(a, 999), `${a.key} never moves`);
    } else {
      assert.ok(a.orbit && !a.pos);
      assert.ok(dist(anchorPoint(a, 0), anchorPoint(a, 40)) > 1, `${a.key} orbits`);
    }
  }
});

test('fixed constellations are on screen, clear of Earth and of each other, at any screen shape', () => {
  for (const aspect of [0.46, 0.75, 1, 1.6, 1.78, 2.4]) {
    const v = viewOf(aspect);
    const anchors = constellationAnchors(real, v).filter((a) => a.selectable);
    const cam = [0, 0, v.camDist];
    const ndc = anchors.map((a) => {
      const d = cam[2] - a.pos[2];
      return { x: a.pos[0] / (d * tanH), y: a.pos[1] / (d * tanH), r: a.radius / (d * tanH), key: a.key }; // in half-screen-heights
    });
    for (const n of ndc) {
      near(n.r, FIXED_NDC, 1e-9); // the same apparent size whatever the depth
      assert.ok(Math.abs(n.x) + n.r <= aspect + 1e-9 && Math.abs(n.y) + n.r <= 1 + 1e-9, `aspect ${aspect}: ${n.key} on screen`);
      assert.ok(Math.hypot(n.x, n.y) - n.r > GALAXY_SILHOUETTE * 1.05, `aspect ${aspect}: ${n.key} clear of Earth`);
    }
    for (let i = 0; i < ndc.length; i++) for (let j = i + 1; j < ndc.length; j++) {
      assert.ok(Math.hypot(ndc[i].x - ndc[j].x, ndc[i].y - ndc[j].y) > (ndc[i].r + ndc[j].r) * 1.02, `aspect ${aspect}: ${ndc[i].key} / ${ndc[j].key}`);
    }
  }
  assert.ok(FIXED_SLOTS.length >= 4);
  assert.ok(slotWorld(FIXED_SLOTS[0], viewOf(1.6)).radius > 0);
});

test('flying to a constellation ends dead centre and filling the opening, projected exactly', () => {
  const v = viewOf(1.6);
  const anchors = constellationAnchors(real, v).filter((a) => a.selectable);
  const H = 900;
  for (const a of anchors) {
    for (const openingPx of [200, 316]) {
      const cam = constellationCamera(a, { openingPx, H, fovDeg: GLOBE_FOV });
      near(cam[0], a.pos[0], 1e-9); // dead centre
      near(cam[1], a.pos[1], 1e-9);
      assert.ok(cam[2] > a.pos[2]); // in front of it, looking down -Z at its face
      near(a.radius / ((cam[2] - a.pos[2]) * tanH), (0.9 * openingPx) / (H / 2), 1e-9);
    }
  }
});

test('smoothDamp: starts and ends gently, never overshoots, and survives a change of mind', () => {
  let x = 0;
  let vel = 0;
  const speeds = [];
  for (let i = 0; i < 400; i++) { [x, vel] = smoothDamp(x, 100, vel, 0.7, 1 / 60); speeds.push(vel); assert.ok(x <= 100 + 1e-9, 'no overshoot'); }
  near(x, 100, 0.01);
  assert.ok(speeds[0] < speeds[20] && speeds[20] > speeds[200], 'eases in, then out'); // speeds up from rest, then slows
  // redirect mid-flight: the velocity carries over (no jolt) and it still arrives
  let y = 0; let vy = 0;
  for (let i = 0; i < 40; i++) [y, vy] = smoothDamp(y, 100, vy, 0.7, 1 / 60);
  const [y0, before] = [y, vy];
  [y, vy] = smoothDamp(y, -50, vy, 0.7, 1 / 60);
  assert.ok(vy > 0 && vy < before, 'momentum carries on, braking, rather than reversing at once');
  assert.ok(Math.abs(y - y0) < (before / 60) * 1.5, 'and the position does not jump');
  for (let i = 0; i < 600; i++) [y, vy] = smoothDamp(y, -50, vy, 0.7, 1 / 60);
  near(y, -50, 0.01);
});

test('smoothDamp3 moves a vector along a straight line and reports its speed', () => {
  const pos = [0, 0, 30];
  const vel = [0, 0, 0];
  const target = [-20, 10, 0];
  let topSpeed = 0;
  for (let i = 0; i < 400; i++) topSpeed = Math.max(topSpeed, smoothDamp3(pos, vel, target, 0.7, 1 / 60));
  assert.ok(dist(pos, target) < 0.01);
  assert.ok(topSpeed > 10);
});

test('the view banks towards the destination on the way, and straightens up on arrival; warp follows speed', () => {
  assert.equal(lookWeight(0, 40), 0); // arrived
  assert.equal(lookWeight(40, 40), 1); // just left
  assert.ok(lookWeight(20, 40) > 0 && lookWeight(20, 40) < 1);
  assert.equal(lookWeight(0.2, 0.3), 0); // a hop too short to bother turning for
  assert.equal(warpAmount(0), 0);
  assert.equal(warpAmount(100), 1);
  assert.equal(nearFade(2), 0);
  assert.equal(nearFade(50), 1);
});
