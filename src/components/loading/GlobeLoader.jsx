// src/components/loading/GlobeLoader.jsx
//
// The loading graphic: a globe cut into gores, with six translucent panels (and seven blanks around and between
// them) each carrying its slice of a dotted world map. While `done` is false it drifts slowly; when `done` turns true
// it makes one full spin, then calls `onSpun`. The geometry is in src/globe/gores.js, the map in landMask.js.
//
// It fills its container (give the container a size and a square aspect: see loading.css), so the same component is
// the full-screen loading screen and the small spinner inside a section.
import React, { useEffect, useMemo, useRef } from 'react';
import { PANELS, decodeLand, easeInOutCubic, isPanel, panelOutline, project, stripIndex, visiblePanels } from '@/globe/gores.js';
import { LAND_MASK } from '@/globe/landMask.js';

const DRIFT = 0.1; // rad/s while waiting
const SPIN_MS = 1500;
const REVEAL_MS = 900; // the panels fade in over this long
const TAU = Math.PI * 2;

const PANEL_FILL = '110, 165, 235';
const LINE = '170, 212, 255';
const DOT = '178, 224, 255';

/** Draw one frame. `size` is the canvas's CSS size; `reveal` 0 → 1 fades the panels in. */
function draw(ctx, size, rot, reveal, land) {
  const c = size / 2;
  const R = size * 0.42;
  ctx.clearRect(0, 0, size, size);

  // the globe's disc and its outline
  const disc = ctx.createRadialGradient(c, c, R * 0.2, c, c, R);
  disc.addColorStop(0, `rgba(${PANEL_FILL}, ${0.05 * reveal})`);
  disc.addColorStop(1, `rgba(${PANEL_FILL}, ${0.015 * reveal})`);
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(c, c, R, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = `rgba(${LINE}, ${0.22 * reveal})`;
  ctx.lineWidth = 1;
  ctx.stroke();

  // the panels (the blanks between them are simply left empty)
  ctx.save();
  ctx.translate(c, c);
  ctx.fillStyle = `rgba(${PANEL_FILL}, ${0.11 * reveal})`;
  ctx.strokeStyle = `rgba(${LINE}, ${0.34 * reveal})`;
  for (const { lo, hi } of visiblePanels(rot)) {
    const pts = panelOutline(lo, hi, R);
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // the map: a dot for each land cell that is in a panel and faces us, fainter towards the edge
  const dotR = Math.max(0.75, size * 0.0049);
  const buckets = [[], [], [], []];
  for (let i = 0; i < land.length; i += 2) {
    const lon = land[i];
    if (!isPanel(stripIndex(lon))) continue;
    const p = project(lon - rot, land[i + 1]);
    if (p.z <= 0.03) continue;
    buckets[Math.min(3, Math.floor(p.z * 4))].push(c + R * p.x, c + R * p.y, dotR * (0.55 + 0.45 * p.z));
  }
  buckets.forEach((b, level) => {
    if (!b.length) return;
    ctx.fillStyle = `rgba(${DOT}, ${(0.28 + 0.2 * level) * reveal})`;
    ctx.beginPath();
    for (let i = 0; i < b.length; i += 3) {
      ctx.moveTo(b[i] + b[i + 2], b[i + 1]);
      ctx.arc(b[i], b[i + 1], b[i + 2], 0, TAU);
    }
    ctx.fill();
  });
}

/**
 * @param {{done?: boolean, onSpun?: () => void, className?: string, label?: string}} props
 *   `done`: everything has loaded: do the spin. `onSpun`: called once, when the spin has finished.
 */
const GlobeLoader = ({ done = false, onSpun, className = '', label = 'Loading' }) => {
  const canvasRef = useRef(null);
  const land = useMemo(() => decodeLand(LAND_MASK), []);
  const doneRef = useRef(done);
  const onSpunRef = useRef(onSpun);
  doneRef.current = done;
  onSpunRef.current = onSpun;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const s = { rot: 0.35, last: 0, born: 0, spinStart: null, spinFrom: 0, spun: false, size: 0 };
    let raf = 0;

    const fit = () => {
      const size = canvas.clientWidth;
      if (!size || size === s.size) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      s.size = size;
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const observer = new ResizeObserver(fit);
    observer.observe(canvas);
    fit();

    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      if (!s.born) { s.born = now; s.last = now; }
      const dt = Math.min(0.05, (now - s.last) / 1000);
      s.last = now;

      if (!doneRef.current) {
        s.spinStart = null;
        s.spun = false;
        if (!reduced) s.rot += DRIFT * dt;
      } else {
        if (s.spinStart === null) { s.spinStart = now; s.spinFrom = s.rot; }
        const t = reduced ? 1 : Math.min(1, (now - s.spinStart) / SPIN_MS);
        s.rot = s.spinFrom + easeInOutCubic(t) * TAU;
        if (t >= 1 && !s.spun) { s.spun = true; onSpunRef.current?.(); }
      }
      const reveal = reduced ? 1 : Math.min(1, (now - s.born) / REVEAL_MS);
      draw(ctx, s.size, s.rot, reveal * reveal * (3 - 2 * reveal), land);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); observer.disconnect(); };
  }, [land]);

  return <canvas ref={canvasRef} className={`gl-canvas ${className}`} role="img" aria-label={label} data-panels={PANELS} />;
};

export default GlobeLoader;
