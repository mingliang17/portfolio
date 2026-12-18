// Tests for the checkpoint maths and the Explode / Appear mesh animations.
import test from 'node:test';
import assert from 'node:assert/strict';
import { segmentAt, sampleCheckpoints, createSample, easeInOutQuad, frameFactor, textOpacity, clamp01, DEFAULT_CAMERA_POSITION } from './checkpointMath.js';
import { explodeMeshes, appearMeshes } from './meshAnimations.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);
const nearArr = (a, b) => a.forEach((v, i) => near(v, b[i]));

const cps = [
  { position: [0, 0, 0], rotation: [0, 0, 0], scale: 1, cameraPosition: [0, 0, 30] },
  { position: [10, 20, 30], rotation: [1, 2, 3], scale: 3, cameraPosition: [0, 10, 20] },
  { position: [20, 20, 20], rotation: [1, 2, 3], scale: 2 },
];

test('segmentAt finds the two checkpoints around the scroll position', () => {
  assert.deepEqual(segmentAt(0, 3), { lower: 0, upper: 0, ratio: 0 });
  assert.deepEqual(segmentAt(1, 3), { lower: 2, upper: 2, ratio: 0 });
  assert.deepEqual(segmentAt(0.25, 3), { lower: 0, upper: 1, ratio: 0.5 });
  assert.deepEqual(segmentAt(0.75, 3), { lower: 1, upper: 2, ratio: 0.5 });
  assert.deepEqual(segmentAt(0.5, 1), { lower: 0, upper: 0, ratio: 0 }, 'one checkpoint: nothing to blend');
  assert.deepEqual(segmentAt(0.5, 0), { lower: 0, upper: 0, ratio: 0 });
});

test('sampleCheckpoints blends position, rotation, scale and camera between checkpoints', () => {
  const out = createSample();
  assert.equal(sampleCheckpoints(cps, 0.25, out), true);
  nearArr(out.position, [5, 10, 15]);
  nearArr(out.rotation, [0.5, 1, 1.5]);
  near(out.scale, 2);
  nearArr(out.cameraPosition, [0, 5, 25]);
  sampleCheckpoints(cps, 1, out);
  nearArr(out.position, [20, 20, 20]);
  nearArr(out.cameraPosition, DEFAULT_CAMERA_POSITION, 'a checkpoint with no camera uses the default');
  sampleCheckpoints(cps, 0.75, out); // between the 2nd (camera [0,10,20]) and the 3rd (default camera)
  nearArr(out.cameraPosition, [0, 5, 25]);
});

test('sampleCheckpoints: no checkpoints leaves the result alone; sparse checkpoints take defaults; out-of-range stays finite', () => {
  const out = createSample();
  out.scale = 7;
  assert.equal(sampleCheckpoints([], 0.5, out), false);
  assert.equal(out.scale, 7);
  sampleCheckpoints([{ title: 'a' }, { title: 'b' }], 0.5, out);
  nearArr(out.position, [0, 0, 0]); nearArr(out.rotation, [0, 0, 0]); near(out.scale, 1); nearArr(out.cameraPosition, DEFAULT_CAMERA_POSITION);
  sampleCheckpoints(cps, 1.6, out); // scrolled past the end (the stage clamps to 0…1, so this is only a guard): no throw, nothing NaN
  assert.ok([...out.position, ...out.rotation, ...out.cameraPosition, out.scale].every(Number.isFinite));
});

test('sampleCheckpoints allocates nothing: it writes into the arrays it was given', () => {
  const out = createSample();
  const refs = [out.position, out.rotation, out.cameraPosition];
  sampleCheckpoints(cps, 0.4, out);
  assert.deepEqual([out.position, out.rotation, out.cameraPosition].map((a, i) => a === refs[i]), [true, true, true]);
});

test('easing, frame factor and text opacity', () => {
  near(easeInOutQuad(0), 0); near(easeInOutQuad(0.5), 0.5); near(easeInOutQuad(1), 1);
  assert.ok(easeInOutQuad(0.25) < 0.25 && easeInOutQuad(0.75) > 0.75);
  near(frameFactor(0.08, 1 / 60), 0.08); // exactly the old per-frame factor at 60 fps
  near(frameFactor(0.1, 1 / 60), 0.1);
  assert.ok(frameFactor(0.08, 1 / 144) < 0.08 && frameFactor(0.08, 1 / 30) > 0.08);
  near(1 - (1 - frameFactor(0.08, 1 / 120)) ** 2, 0.08); // two 120 fps frames = one 60 fps frame
  near(textOpacity(1, 1), 1); near(textOpacity(1.6, 1), 0); near(textOpacity(2, 1), 0);
  assert.ok(textOpacity(1.3, 1) > 0 && textOpacity(1.3, 1) < 1);
  near(textOpacity(0.7, 1), textOpacity(1.3, 1)); // symmetrical
  assert.deepEqual([clamp01(-1), clamp01(0.3), clamp01(4)], [0, 0.3, 1]);
});

// A stand-in for a THREE.Mesh: all the animations touch is position.set and material.opacity.
const fakeMesh = (opacity = 1) => ({ position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }, material: { opacity } });
const model = (n, opacity) => ({ meshes: Array.from({ length: n }, () => fakeMesh(opacity)), origins: Array.from({ length: n }, (_, i) => ({ x: i, y: 10, z: -i })) });
const params = { explosionDistance: 5, explosionIncrement: 2, blend: 1, stages: 3 };

test('explode: meshes sit at home at 0, and fall further the later they are, all the way at 1', () => {
  const m = model(4);
  explodeMeshes(m, 0, params);
  m.meshes.forEach((mesh, i) => { near(mesh.position.x, i); near(mesh.position.y, 10); near(mesh.position.z, -i); });
  explodeMeshes(m, 1, params);
  m.meshes.forEach((mesh, i) => near(mesh.position.y, 10 - (5 + 2 * i))); // exactly distance + index × increment
  explodeMeshes(m, 0.5, params); // halfway: eased 0.5
  near(m.meshes[2].position.y, 10 - (5 + 4) * 0.5);
  explodeMeshes(m, 7, params); // beyond the end is the same as the end
  near(m.meshes[0].position.y, 5);
});

test('explode: opacity dips to 0.85 mid-explosion and eases there at the blend rate', () => {
  const m = model(1, 1);
  explodeMeshes(m, 0.5, { ...params, blend: 1 });
  near(m.meshes[0].material.opacity, 0.85);
  explodeMeshes(m, 0, { ...params, blend: 0.1 });
  near(m.meshes[0].material.opacity, 0.85 + (1 - 0.85) * 0.1);
});

test('appear: starts hidden and low, ends in place and solid, one group of meshes per checkpoint', () => {
  const m = model(6, 0);
  appearMeshes(m, 0, params);
  m.meshes.forEach((mesh, i) => { near(mesh.position.y, 10 - (5 + 2 * i)); near(mesh.material.opacity, 0); });
  appearMeshes(m, 1, params);
  m.meshes.forEach((mesh) => { near(mesh.position.y, 10); near(mesh.material.opacity, 1); });
  // 6 meshes in 3 stages = pairs. At progress 1/3 stage 0 (meshes 0,1) is done and the rest not started.
  const n = model(6, 0);
  appearMeshes(n, 1 / 3, params);
  assert.deepEqual(n.meshes.map((x) => x.material.opacity), [1, 1, 0, 0, 0, 0]);
  appearMeshes(n, 0.5, params); // 1.5 stages: stage 1 half way (eased 0.5)
  near(n.meshes[2].material.opacity, 0.5);
  near(n.meshes[3].material.opacity, 0.5);
  assert.equal(n.meshes[4].material.opacity, 0);
  // no checkpoints at all still works (one stage)
  const o = model(3, 0);
  appearMeshes(o, 1, { ...params, stages: 0 });
  assert.deepEqual(o.meshes.map((x) => x.material.opacity), [1, 1, 1]);
});

test('appear: opacity only moves towards its target at the blend rate', () => {
  const m = model(1, 0);
  appearMeshes(m, 1, { ...params, blend: 0.1 });
  near(m.meshes[0].material.opacity, 0.1);
  appearMeshes(m, 1, { ...params, blend: 0.1 });
  near(m.meshes[0].material.opacity, 0.19);
});
