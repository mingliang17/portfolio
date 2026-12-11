// src/components/home/cameraRig.js
//
// The home page's camera. It is a body with momentum: pick a destination (`flyTo`) and `stepRig` carries it there with
// a smooth start and a soft landing (src/globe/galaxy.js → smoothDamp), so it can be redirected mid-flight without a
// jolt. On the way the view banks towards the destination and straightens up on arrival, and at speed the lens
// widens a little (the warp the Starfield's streaks go with). It ends every flight looking straight down -Z.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { smoothDamp3, lookWeight, warpAmount, length3 } from '@/globe/galaxy.js';

const UP = new Vector3(0, 1, 0);
const IDENTITY = new Quaternion();
const _m = new Matrix4();
const _eye = new Vector3();
const _look = new Vector3();
const _q = new Quaternion();

export const FLIGHT_SMOOTH_TIME = 0.7; // seconds: bigger = a slower, longer flight
export const FOV_KICK = 12; // degrees the lens widens at full speed

export const createRig = (pos) => ({ pos: [...pos], vel: [0, 0, 0], target: [...pos], look: [0, 0, 0], total: 0, speed: 0 });

/** Head for `target`, turning towards `look` (a point in space) on the way. */
export function flyTo(rig, target, look) {
  rig.target = [...target];
  rig.look = [...look];
  rig.total = length3([target[0] - rig.pos[0], target[1] - rig.pos[1], target[2] - rig.pos[2]]);
}

/**
 * Move the rig and write it into the three.js camera.
 * @returns {number} 0…1: how fast it is going (for the warp streaks)
 */
export function stepRig(rig, camera, dt, { baseFov, smoothTime = FLIGHT_SMOOTH_TIME, fovKick = FOV_KICK, bank = true }) {
  rig.speed = smoothDamp3(rig.pos, rig.vel, rig.target, smoothTime, dt);
  camera.position.set(rig.pos[0], rig.pos[1], rig.pos[2]);

  const remaining = length3([rig.target[0] - rig.pos[0], rig.target[1] - rig.pos[1], rig.target[2] - rig.pos[2]]);
  const w = bank ? lookWeight(remaining, rig.total) : 0;
  if (w > 0.001) {
    _m.lookAt(_eye.set(rig.pos[0], rig.pos[1], rig.pos[2]), _look.set(rig.look[0], rig.look[1], rig.look[2]), UP);
    _q.setFromRotationMatrix(_m);
    camera.quaternion.slerpQuaternions(IDENTITY, _q, w);
  } else {
    camera.quaternion.identity();
  }

  const warp = warpAmount(rig.speed);
  const fov = baseFov + fovKick * warp;
  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  return warp;
}
