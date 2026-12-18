// src/globe/gores.js
//
// The geometry of the loading screen's globe. A "gore" is one of the lens-shaped strips a globe is cut into (the
// shape of one segment of a peeled orange). Here the sphere is cut into 26 equal strips of longitude, alternately
// PANEL and BLANK. From the front you see half the sphere, which is 13 strips: blank, panel, blank, … blank,
// so 6 panels with 7 blanks between and around them. Spinning the sphere slides the panels across.
//
// Pure (no canvas, no DOM): the drawing is in src/components/loading/GlobeLoader.jsx, the tests in gores.test.mjs.
//
// Conventions: longitudes and latitudes in radians. A sphere turned by `rot` shows longitude `rot` at its centre.
// Screen coordinates are for a unit sphere centred on (0, 0), x to the right, y DOWN (canvas style).

export const PANELS = 6; // panels in view at once
export const VISIBLE_STRIPS = 2 * PANELS + 1; // 13: blank, panel, … , blank
export const STRIPS = 2 * VISIBLE_STRIPS; // 26 round the whole sphere
export const STRIP = (2 * Math.PI) / STRIPS; // each strip's width, radians
const HALF_PI = Math.PI / 2;
const TWO_PI = 2 * Math.PI;

/** Wrap an angle into [-π, π). */
export const wrapAngle = (a) => a - TWO_PI * Math.floor((a + Math.PI) / TWO_PI);

/** Which strip (0…25) a sphere longitude is in. Strip 0 starts at -90°, so with the sphere unturned the front shows strips 0…12. */
export const stripIndex = (lon) => {
  const turns = (lon + HALF_PI) / TWO_PI;
  return Math.floor((turns - Math.floor(turns)) * STRIPS) % STRIPS; // the fraction of a full turn since -90°, in strips
};

/** Odd strips are panels, even strips are blank. */
export const isPanel = (k) => k % 2 === 1;

/**
 * The panels that can be seen with the sphere turned by `rot`: each as the longitudes of its edges relative to the
 * centre of the view, clipped to the front half [-90°, 90°]. A panel at the edge of the disc is only partly visible.
 * @returns {{lo: number, hi: number}[]} sorted left to right
 */
export function visiblePanels(rot) {
  const out = [];
  for (let k = 1; k < STRIPS; k += 2) {
    const a = wrapAngle(-HALF_PI + k * STRIP - rot);
    for (const shift of [0, -TWO_PI]) {
      const lo = Math.max(a + shift, -HALF_PI);
      const hi = Math.min(a + STRIP + shift, HALF_PI);
      if (hi > lo + 1e-9) out.push({ lo, hi });
    }
  }
  return out.sort((p, q) => p.lo - q.lo);
}

/** A point on the unit sphere at (relative longitude, latitude), as screen x, y and depth z (z > 0 faces us). */
export const project = (lon, lat) => ({ x: Math.cos(lat) * Math.sin(lon), y: -Math.sin(lat), z: Math.cos(lat) * Math.cos(lon) });

/**
 * The outline of a panel between two meridians: down the right-hand one, up the left-hand one. A flat list
 * [x0, y0, x1, y1, …] for a sphere of radius `radius`, with `steps` segments per side.
 */
export function panelOutline(lo, hi, radius, steps = 14) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const lat = HALF_PI - (i / steps) * Math.PI; // north pole → south pole
    pts.push(radius * Math.cos(lat) * Math.sin(hi), -radius * Math.sin(lat));
  }
  for (let i = 0; i <= steps; i++) {
    const lat = -HALF_PI + (i / steps) * Math.PI; // south pole → north pole
    pts.push(radius * Math.cos(lat) * Math.sin(lo), -radius * Math.sin(lat));
  }
  return pts;
}

/** The land cells of a mask (see landMask.js) as a flat Float32Array [lon0, lat0, lon1, lat1, …], radians. */
export function decodeLand({ cols, rows, bits }) {
  const bytes = Uint8Array.from(atob(bits), (c) => c.charCodeAt(0));
  const dots = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (bytes[i >> 3] & (128 >> (i & 7))) dots.push(((-180 + ((c + 0.5) * 360) / cols) * Math.PI) / 180, ((90 - ((r + 0.5) * 180) / rows) * Math.PI) / 180);
    }
  }
  return Float32Array.from(dots);
}

/** Smooth start and finish: 0 → 1. */
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
