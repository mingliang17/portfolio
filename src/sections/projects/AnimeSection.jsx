// src/sections/projects/AnimeSection.jsx
import React, { useRef, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
import { createTimeline } from 'animejs';
import { useClonedModel } from './useClonedModel.js';

const ReconstructingModel = ({ modelPath, scrollProgress = 0 }) => {
  const groupRef = useRef();
  const model = useClonedModel(modelPath);
  const stateRef = useRef({ rotation: 0, meshes: [] }); // what the timeline animates; the frame loop applies it
  const timelineRef = useRef(null);

  // One timeline per model, paused: scroll position is what moves it. It is made longer than the scroll range so
  // the playhead can "park" at the end, and undone (reverted) if the model changes or the section goes away.
  useEffect(() => {
    const state = { rotation: 0, meshes: model.meshes.map(() => ({ offset: { x: 0, y: 0, z: 0 }, opacity: 1 })) };
    stateRef.current = state;

    const tl = createTimeline({ autoplay: false, loop: false });
    const phase = 1000;

    tl.add(state, { rotation: Math.PI * 8, duration: phase * 10, ease: 'linear' }, 0); // global rotation

    state.meshes.forEach((mState, i) => {
      const delay = (i / state.meshes.length) * 1000;
      // explode
      tl.add(mState.offset, { x: (Math.random() - 0.5) * 60, y: (Math.random() - 0.5) * 60, z: (Math.random() - 0.5) * 60, duration: phase, ease: 'outExpo' }, phase + delay);
      tl.add(mState, { opacity: 0.3, duration: phase * 0.5 }, phase + delay);
      // reconstruct (ends at phase * 6)
      tl.add(mState.offset, { x: 0, y: 0, z: 0, duration: phase, ease: 'outElastic(1, .8)' }, phase * 4 + delay);
      tl.add(mState, { opacity: 1, duration: phase * 0.5 }, phase * 4 + delay);
    });

    timelineRef.current = tl;
    return () => { tl.revert(); timelineRef.current = null; };
  }, [model]);

  // Scroll → playhead. Only the first 95% of the timeline is used: the model is fully rebuilt by 80%, so it stays
  // parked in the assembled state for the last part of the scroll.
  useEffect(() => {
    const tl = timelineRef.current;
    if (tl) tl.seek(Math.min(Math.max(scrollProgress, 0), 1) * (tl.duration * 0.95));
  }, [scrollProgress, model]);

  useFrame(() => {
    const group = groupRef.current;
    const { meshes, origins } = model;
    const state = stateRef.current;
    if (!group || !meshes.length) return;
    group.rotation.y = state.rotation;
    for (let i = 0; i < meshes.length; i++) {
      const m = state.meshes[i];
      if (!m) continue;
      const o = origins[i];
      meshes[i].position.set(o.x + m.offset.x, o.y + m.offset.y, o.z + m.offset.z);
      meshes[i].material.opacity = m.opacity;
    }
  });

  return (
    <group ref={groupRef} scale={0.06} position={[0, -1, 0]}>
      <primitive object={model.root} />
    </group>
  );
};

// Fills its stage layer. Height/sticky/pinning are owned by <ScrollStage>, so this
// component only maps `scrollProgress` (0..1) to what is drawn.
const AnimeSection = ({ modelPath, checkpoints = [], isVisible = true, scrollProgress = 0 }) => {
  const activeIdx = Math.min(
    Math.floor(scrollProgress * checkpoints.length),
    checkpoints.length - 1
  );

  return (
    <div style={{
      position: 'relative', width: '100%', height: '100%', backgroundColor: 'transparent',
      overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center'
    }}>
      <div style={{ position: 'absolute', inset: 0 }}>
        {/* Pause the render loop whenever this section is off screen. */}
        <Canvas frameloop={isVisible ? 'always' : 'never'} camera={{ position: [0, 5, 30], fov: 45 }}>
          <ambientLight intensity={0.5} />
          <ReconstructingModel modelPath={modelPath} scrollProgress={scrollProgress} />
          <Environment preset="city" />
        </Canvas>
      </div>

      <div style={{ position: 'relative', zIndex: 10, textAlign: 'center', pointerEvents: 'none', color: 'white' }}>
        <h2 style={{ fontSize: 'clamp(2rem, 6vw, 5rem)', fontWeight: 900 }}>{checkpoints[activeIdx]?.title}</h2>
        <p style={{ color: '#00ffcc' }}>{checkpoints[activeIdx]?.description}</p>
      </div>
    </div>
  );
};

export default AnimeSection;
