// src/components/home/glow.js — one soft round glow texture, shared by the constellations' halos and the Sun.
import { CanvasTexture } from 'three';

let glowTexture = null;

/** A white radial falloff (opaque centre → clear edge). Colour it with the material. Client only. */
export const getGlowTexture = () => {
  if (glowTexture || typeof document === 'undefined') return glowTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.22)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  glowTexture = new CanvasTexture(c);
  return glowTexture;
};
