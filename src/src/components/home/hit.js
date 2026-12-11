// src/components/home/hit.js — switch a mesh's pointer hit-testing on and off.
// (three.js raycasts invisible objects too, so a faded-out invisible hit area would still catch the pointer.)
import { Mesh } from 'three';

const NO_RAYCAST = () => {};

export const setHittable = (mesh, on) => {
  if (mesh) mesh.raycast = on ? Mesh.prototype.raycast : NO_RAYCAST;
};
