// src/projects/meshAnimations.js
//
// What happens to a model's individual meshes as you scroll, for the Explode and Appear sections. Each function is
// called every frame with the cloned model (see useClonedModel.js): `meshes`, and `origins`, each mesh's resting position.
// They only touch `mesh.position.set(x, y, z)` and `mesh.material.opacity`, so they are tested with plain objects.
//
// `blend` (in `params`) is how far opacity moves towards its target this frame (see frameFactor in checkpointMath.js).
import { clamp01, easeInOutQuad } from './checkpointMath.js';

/** Meshes fall away downwards one after another as scroll progress goes 0 → 1; the later the mesh, the further it falls. */
export function explodeMeshes({ meshes, origins }, progress, { explosionDistance, explosionIncrement, blend }) {
  const eased = easeInOutQuad(clamp01(progress));
  const targetOpacity = eased > 0.3 && eased < 0.7 ? 0.85 : 1; // dips a little mid-explosion
  for (let i = 0; i < meshes.length; i++) {
    const o = origins[i];
    const mesh = meshes[i];
    mesh.position.set(o.x, o.y - (explosionDistance + i * explosionIncrement) * eased, o.z);
    mesh.material.opacity += (targetOpacity - mesh.material.opacity) * blend;
  }
}

/**
 * The reverse: meshes start hidden below their place and rise into it, fading in. The meshes are divided into one
 * group per checkpoint (so `stages` is the number of checkpoints), and each group appears during its own checkpoint.
 */
export function appearMeshes({ meshes, origins }, progress, { explosionDistance, explosionIncrement, blend, stages }) {
  const total = Math.max(stages, 1);
  const perStage = Math.ceil(meshes.length / total);
  for (let i = 0; i < meshes.length; i++) {
    const appear = easeInOutQuad(clamp01(progress * total - Math.floor(i / perStage))); // 0 hidden → 1 in place
    const o = origins[i];
    const mesh = meshes[i];
    mesh.position.set(o.x, o.y - (explosionDistance + i * explosionIncrement) * (1 - appear), o.z);
    mesh.material.opacity += (appear - mesh.material.opacity) * blend;
  }
}
