// src/projects/checkpointMath.js
//
// The maths shared by the sections that move a 3D model through a project's `checkpoints` as you scroll
// (Explode, Appear; see CheckpointModelSection.jsx). Pure (no three.js, no DOM): unit-tested in Node.
//
// A checkpoint is { title, description, position?, rotation?, scale?, cameraPosition? }. Scroll progress 0…1 runs
// from the first checkpoint to the last, and the model's pose and the camera are blended between the two it is between.

export const DEFAULT_CAMERA_POSITION = [0, 0, 30];
const ZERO = [0, 0, 0];

export const clamp01 = (v) => Math.min(Math.max(v, 0), 1);

/** Which two checkpoints `progress` (0…1) is between, and how far from the first to the second (0…1). */
export function segmentAt(progress, count) {
  const total = count - 1;
  if (total <= 0) return { lower: 0, upper: 0, ratio: 0 };
  const at = progress * total;
  const lower = Math.floor(at);
  return { lower, upper: Math.min(Math.ceil(at), total), ratio: at - lower };
}

/** A reusable result for sampleCheckpoints (so the render loop allocates nothing). */
export const createSample = () => ({ position: [0, 0, 0], rotation: [0, 0, 0], scale: 1, cameraPosition: [...DEFAULT_CAMERA_POSITION] });

const mix = (a, b, t, out) => {
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t;
};

/**
 * The model's position, rotation and scale, and the camera's position, at `progress`, written into `out`
 * (from createSample()). Missing fields default to the origin, no rotation, scale 1 and a camera at z = 30.
 * @returns {boolean} false when there are no checkpoints (and `out` is left alone)
 */
export function sampleCheckpoints(checkpoints, progress, out) {
  if (!checkpoints.length) return false;
  const { lower, upper, ratio } = segmentAt(progress, checkpoints.length);
  const a = checkpoints[lower] || checkpoints[0]; // beyond the last checkpoint falls back to the first
  const b = checkpoints[upper] || checkpoints[0];
  mix(a.position || ZERO, b.position || ZERO, ratio, out.position);
  mix(a.rotation || ZERO, b.rotation || ZERO, ratio, out.rotation);
  mix(a.cameraPosition || DEFAULT_CAMERA_POSITION, b.cameraPosition || DEFAULT_CAMERA_POSITION, ratio, out.cameraPosition);
  const sa = a.scale ?? 1;
  out.scale = sa + ((b.scale ?? 1) - sa) * ratio;
  return true;
}

/** Ease in and out (quadratic): 0 → 1. */
export const easeInOutQuad = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/**
 * How much of `factor` to move towards a target in a frame lasting `dt` seconds, so that smoothing feels the same at
 * any refresh rate: exactly `factor` at 60 fps, more per frame when frames are slower, less when faster.
 */
export const frameFactor = (factor, dt) => 1 - Math.pow(1 - factor, dt * 60);

/**
 * How visible checkpoint number `index` is when the scroll position is `progressIdx` (in checkpoint units):
 * fully at its own checkpoint, fading smoothly to nothing 0.6 of a checkpoint either side.
 */
export function textOpacity(progressIdx, index, reach = 0.6) {
  const distance = Math.abs(progressIdx - index);
  if (distance > reach) return 0;
  const n = 1 - distance / reach;
  return n * n * (3 - 2 * n);
}
