// src/sections/projects/CheckpointOverlay.jsx
//
// The text that fades in and out over a checkpoint section, the progress dots, and the % readout.
// Styles are in src/styles/projects/checkpoints.css; only what changes with scroll is set here.
import React from 'react';
import { textOpacity } from '@/projects/checkpointMath.js';

const CheckpointOverlay = ({ checkpoints, scrollProgress }) => {
  const progressIdx = scrollProgress * Math.max(checkpoints.length - 1, 0);

  return (
    <>
      {checkpoints.map((cp, idx) => {
        const opacity = textOpacity(progressIdx, idx);
        if (opacity < 0.02) return null;
        const left = idx % 2 === 0;
        return (
          <div
            key={idx}
            className={`cp-text ${left ? 'cp-text--left' : 'cp-text--right'}`}
            style={{ opacity, transform: `translateY(calc(-50% + ${(progressIdx - idx) * 30}vh)) scale(${0.95 + opacity * 0.05})` }}
          >
            <h2 style={{ textShadow: `0 0 ${20 + opacity * 20}px rgba(var(--cp-rgb), ${0.3 + opacity * 0.4})` }}>{cp.title}</h2>
            <p style={{ opacity: opacity * 0.9, textShadow: `0 0 ${10 + opacity * 15}px rgba(var(--cp-rgb), ${0.2 + opacity * 0.3})` }}>{cp.description}</p>
          </div>
        );
      })}

      <div className="cp-dots">
        {checkpoints.map((_, idx) => {
          const distance = Math.abs(progressIdx - idx);
          const active = distance < 0.5;
          return (
            <div
              key={idx}
              className={`cp-dot${active ? ' cp-dot--active' : ''}`}
              style={active ? undefined : { background: `rgba(255, 255, 255, ${Math.max(0.3, 1 - distance * 0.5) * 0.5})` }}
            />
          );
        })}
      </div>

      <div className="cp-percent">{Math.floor(scrollProgress * 100)}%</div>
    </>
  );
};

export default CheckpointOverlay;
