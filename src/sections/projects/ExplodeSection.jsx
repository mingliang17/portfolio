// src/sections/projects/ExplodeSection.jsx
// VERTICAL EXPLOSION: the model's meshes fall away downwards in sequence as you scroll, while the model and camera
// move through the checkpoints. The shared body is in CheckpointModelSection.jsx; the motion is in meshAnimations.js.
import React from 'react';
import CheckpointModelSection from './CheckpointModelSection.jsx';
import { explodeMeshes } from '@/projects/meshAnimations.js';

const ExplodeSection = ({
  explosionDistance = 5, // how far the first mesh falls
  explosionIncrement = 2, // how much further each later mesh falls
  ...section
}) => (
  <CheckpointModelSection
    {...section}
    animate={explodeMeshes}
    animateParams={{ explosionDistance, explosionIncrement }}
    accent="cyan"
    lookAt="model"
  />
);

export default ExplodeSection;
