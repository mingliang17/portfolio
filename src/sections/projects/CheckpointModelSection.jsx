// src/sections/projects/CheckpointModelSection.jsx
//
// The shared body of the sections that fly a 3D model through a project's checkpoints as you scroll: ExplodeSection
// and AppearSection. As scroll progress goes 0 → 1 it
//   - moves the model (position, rotation, scale) and the camera between the checkpoints, smoothly,
//   - lets a per-mesh animation (`animate`, from src/projects/meshAnimations.js) move the model's parts, and
//   - fades each checkpoint's title and description in and out (CheckpointOverlay).
// The sections themselves only choose the animation, the accent colour and where the camera looks.
import React, { useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
import { Euler, Vector3 } from 'three';
import { createSample, frameFactor, sampleCheckpoints } from '@/projects/checkpointMath.js';
import { useClonedModel } from './useClonedModel.js';
import CheckpointOverlay from './CheckpointOverlay.jsx';

const SMOOTHING = 0.08; // how far (per 60 fps frame) the model and camera move towards where the scroll says they should be
const OPACITY_BLEND = 0.1; // …and how far a mesh's opacity moves towards its target

const CheckpointModel = ({ modelPath, scrollProgress, checkpoints, animate, animateParams, lookAt, startOpacity }) => {
  const groupRef = useRef();
  const { camera } = useThree();
  const model = useClonedModel(modelPath, { opacity: startOpacity });

  // Everything the frame loop needs, made once.
  const work = useMemo(
    () => ({
      sample: createSample(),
      position: new Vector3(),
      rotation: new Euler(),
      scale: 1,
      cameraPosition: new Vector3(0, 0, 30),
      target: new Vector3(),
      params: { blend: 0 },
    }),
    [],
  );
  const params = Object.assign(work.params, animateParams, { stages: checkpoints.length }); // (the same object every time: only its numbers change)

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group || !model.meshes.length) return;
    const dt = Math.min(delta, 0.1);

    params.blend = frameFactor(OPACITY_BLEND, dt);
    animate(model, scrollProgress, params);

    if (!sampleCheckpoints(checkpoints, scrollProgress, work.sample)) return;
    const k = frameFactor(SMOOTHING, dt);
    const { sample } = work;

    work.position.lerp(work.target.set(sample.position[0], sample.position[1], sample.position[2]), k);
    work.rotation.x += (sample.rotation[0] - work.rotation.x) * k;
    work.rotation.y += (sample.rotation[1] + scrollProgress * Math.PI * 4 - work.rotation.y) * k; // and a slow turn as you scroll
    work.rotation.z += (sample.rotation[2] - work.rotation.z) * k;
    work.scale += (sample.scale - work.scale) * k;
    work.cameraPosition.lerp(work.target.set(sample.cameraPosition[0], sample.cameraPosition[1], sample.cameraPosition[2]), k);

    group.position.copy(work.position);
    group.rotation.copy(work.rotation);
    group.scale.setScalar(work.scale);
    camera.position.copy(work.cameraPosition);
    if (lookAt === 'origin') camera.lookAt(0, 0, 0);
    else camera.lookAt(group.position);
  });

  return (
    <group ref={groupRef}>
      <primitive object={model.root} />
    </group>
  );
};

/**
 * @param {object} props
 * @param {string} props.modelPath     the .glb (see assetPath)
 * @param {object[]} props.checkpoints [{ title, description, position?, rotation?, scale?, cameraPosition? }]
 * @param {boolean} props.isVisible    off-screen sections stop rendering
 * @param {number} props.scrollProgress 0…1
 * @param {(model, progress, params) => void} props.animate  per-mesh animation (meshAnimations.js)
 * @param {object} [props.animateParams]  extra numbers for `animate` (explosionDistance, explosionIncrement)
 * @param {'cyan'|'magenta'} [props.accent]
 * @param {'model'|'origin'} [props.lookAt]  what the camera looks at
 * @param {number} [props.startOpacity]
 */
const CheckpointModelSection = ({ modelPath, checkpoints = [], isVisible = true, scrollProgress, animate, animateParams, accent = 'cyan', lookAt = 'model', startOpacity = 1 }) => {
  return (
    <section className={`cp-section cp-section--${accent}`}>
      <div className="cp-sticky">
        <div className="cp-canvas">
          <Canvas
            frameloop={isVisible ? 'always' : 'never'}
            camera={{ position: [0, 0, 30], fov: 45, near: 0.1, far: 1000 }}
            gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
            dpr={[1, 2]}
          >
            <ambientLight intensity={0.6} />
            <directionalLight position={[10, 10, 5]} intensity={1.2} />
            <directionalLight position={[-10, -10, -5]} intensity={0.5} />
            <React.Suspense fallback={null}>
              <CheckpointModel
                modelPath={modelPath}
                scrollProgress={scrollProgress}
                checkpoints={checkpoints}
                animate={animate}
                animateParams={animateParams}
                lookAt={lookAt}
                startOpacity={startOpacity}
              />
            </React.Suspense>
            <Environment preset="city" />
          </Canvas>
        </div>
        <CheckpointOverlay checkpoints={checkpoints} scrollProgress={scrollProgress} />
      </div>
    </section>
  );
};

export default CheckpointModelSection;
