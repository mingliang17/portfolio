// src/sections/projects/useClonedModel.js
//
// Loads a model and gives this section its OWN copy to animate. The loaded model is cached and shared by everything
// that asks for the same file, so it must not be touched: we clone the scene once, give every mesh its own material
// (so changing one mesh's opacity does not change the shared one), and let go of those materials when the section
// goes away. Geometry and textures stay shared with the cache and are never disposed here.
//
//   const { root, meshes, origins } = useClonedModel('/assets/projects/mh1/mh1.glb', { opacity: 0 });
//   <primitive object={root} />
//
// `origins[i]` is where `meshes[i]` rests. Meshes are expected to have a single material each.
import { useEffect, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { assetPath } from '@/utils/assetPath.js';

export function useClonedModel(modelPath, { opacity = 1 } = {}) {
  const { scene } = useGLTF(assetPath(modelPath));

  const model = useMemo(() => {
    const root = scene.clone(true);
    const meshes = [];
    const origins = [];
    root.traverse((child) => {
      if (!child.isMesh) return;
      child.material = child.material.clone();
      child.material.transparent = true;
      child.material.opacity = opacity;
      meshes.push(child);
      origins.push(child.position.clone());
    });
    return { root, meshes, origins };
  }, [scene, opacity]);

  useEffect(() => () => model.meshes.forEach((m) => m.material.dispose()), [model]);

  return model;
}
