// src/sections/projects/AppearSection.jsx
// REVERSE EXPLOSION: the meshes start hidden below their place and rise into it, fading in, one group per checkpoint,
// while the model and camera move through the checkpoints. Shared body: CheckpointModelSection.jsx; motion: meshAnimations.js.
import React from 'react';
import CheckpointModelSection from './CheckpointModelSection.jsx';
import { appearMeshes } from '@/projects/meshAnimations.js';

const AppearSection = ({
  explosionDistance = 5, // how far below its place the first mesh starts
  explosionIncrement = 2, // how much further below each later mesh starts
  ...section
}) => (
  <CheckpointModelSection
    {...section}
    animate={appearMeshes}
    animateParams={{ explosionDistance, explosionIncrement }}
    accent="magenta"
    lookAt="origin"
    startOpacity={0}
  />
);

export default AppearSection;
