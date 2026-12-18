// Tests for the loading screen's globe geometry (src/globe/gores.js) and its land mask.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PANELS, VISIBLE_STRIPS, STRIPS, STRIP, wrapAngle, stripIndex, isPanel, visiblePanels, project, panelOutline, decodeLand, easeInOutCubic } from './gores.js';
import { LAND_MASK } from './landMask.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);
const DEG = Math.PI / 180;

test('six panels with seven blanks: 13 strips in view, 26 round the sphere', () => {
  assert.equal(PANELS, 6);
  assert.equal(VISIBLE_STRIPS, 13);
  assert.equal(STRIPS, 26);
  near(STRIP * STRIPS, 2 * Math.PI);
  // unturned, the front is blank, panel, blank, … , blank
  const front = Array.from({ length: VISIBLE_STRIPS }, (_, k) => (isPanel(k) ? 'P' : '.')).join('');
  assert.equal(front, '.P.P.P.P.P.P.');
  assert.equal(front.split('P').length - 1, 6);
  assert.equal(front.split('.').length - 1, 7);
});

test('the front of an unturned sphere shows exactly six whole panels, evenly spaced', () => {
  const panels = visiblePanels(0);
  assert.equal(panels.length, 6);
  panels.forEach((p, i) => {
    near(p.hi - p.lo, STRIP); // none clipped
    near(p.lo, -Math.PI / 2 + (2 * i + 1) * STRIP);
    if (i) near(p.lo - panels[i - 1].hi, STRIP); // a blank, exactly one panel wide, between neighbours
  });
  near(panels[0].lo + Math.PI / 2, STRIP); // a blank at each edge too
  near(Math.PI / 2 - panels[5].hi, STRIP);
});

test('turning the sphere slides the panels across and never shows more than 7, or any outside the disc', () => {
  for (let deg = 0; deg < 360; deg += 3.7) {
    const panels = visiblePanels(deg * DEG);
    assert.ok(panels.length >= 6 && panels.length <= 7, `${deg}°: ${panels.length}`);
    for (const p of panels) {
      assert.ok(p.lo >= -Math.PI / 2 - 1e-9 && p.hi <= Math.PI / 2 + 1e-9 && p.hi > p.lo);
    }
    for (let i = 1; i < panels.length; i++) assert.ok(panels[i].lo >= panels[i - 1].hi - 1e-9, 'no overlaps');
  }
  // a quarter-strip turn moves every panel a quarter-strip to the left
  const a = visiblePanels(0)[2];
  const b = visiblePanels(STRIP / 4).find((p) => Math.abs(p.lo - (a.lo - STRIP / 4)) < 1e-9);
  assert.ok(b);
  // turning by two strips gives the same picture again
  const c = visiblePanels(2 * STRIP);
  visiblePanels(0).forEach((p, i) => { near(p.lo, c[i].lo); near(p.hi, c[i].hi); });
});

test('stripIndex agrees with the panels: a point inside a visible panel is in a panel strip', () => {
  for (const rot of [0, 0.3, 1.7, 4.0, 6.0]) {
    for (const { lo, hi } of visiblePanels(rot)) {
      const mid = (lo + hi) / 2 + rot; // sphere longitude of the panel's middle
      assert.ok(isPanel(stripIndex(mid)), `rot ${rot}`);
      assert.ok(!isPanel(stripIndex(mid + STRIP)), 'the next strip over is blank');
    }
  }
  assert.equal(stripIndex(-Math.PI / 2 + 1e-6), 0);
  assert.equal(stripIndex(Math.PI / 2 - 1e-6), 12);
  assert.equal(stripIndex(-Math.PI / 2 - 1e-6), 25); // wraps round the back
});

test('wrapAngle and project behave like a globe', () => {
  near(wrapAngle(3 * Math.PI), -Math.PI);
  near(wrapAngle(-0.2), -0.2);
  const centre = project(0, 0);
  near(centre.x, 0); near(centre.y, 0); near(centre.z, 1);
  const east = project(Math.PI / 2, 0);
  near(east.x, 1); near(east.z, 0, 1e-12);
  assert.ok(project(Math.PI, 0).z < 0, 'the far side faces away');
  near(project(0, Math.PI / 2).y, -1); // north is up on screen (y points down)
  const p = project(0.7, 0.4);
  near(p.x * p.x + p.y * p.y + p.z * p.z, 1);
});

test('a panel outline hugs the unit disc: meridians are ellipses that meet at the poles', () => {
  const R = 100;
  const pts = panelOutline(-0.3, 0.3, R, 12);
  assert.equal(pts.length, 2 * 2 * 13);
  for (let i = 0; i < pts.length; i += 2) assert.ok(Math.hypot(pts[i], pts[i + 1]) <= R + 1e-9);
  near(pts[0], 0, 1e-9); near(pts[1], -R); // starts at the north pole (top)
  near(pts[12 * 2 + 1], R); // reaches the south pole (bottom)
  near(Math.abs(pts[6 * 2]), R * Math.sin(0.3)); // widest at the equator
  // a panel centred on the view is mirror-symmetrical: the point at the same latitude on the other meridian has the opposite x
  for (let i = 0; i <= 12; i++) {
    const right = pts[i * 2]; // northwards → southwards down the right-hand meridian
    const left = pts[(13 + (12 - i)) * 2]; // the left-hand meridian runs south → north, so the same latitude is at 12 - i
    near(left, -right, 1e-9);
    near(pts[(13 + (12 - i)) * 2 + 1], pts[i * 2 + 1], 1e-9);
  }
});

test('the land mask decodes to real land: right count, in range, and recognisable places are land', () => {
  const dots = decodeLand(LAND_MASK);
  assert.equal(dots.length % 2, 0);
  const n = dots.length / 2;
  assert.ok(n > 3000 && n < 4000, `${n} land cells`);
  const HALF_CELL = 1.25 + 1e-3; // half a 2.5° cell (the dots are Float32, hence the hair of slack)
  const isLand = (lonDeg, latDeg) => { // is the grid cell this point falls in land?
    for (let i = 0; i < dots.length; i += 2) if (Math.abs(dots[i] / DEG - lonDeg) <= HALF_CELL && Math.abs(dots[i + 1] / DEG - latDeg) <= HALF_CELL) return true;
    return false;
  };
  for (const [name, lon, lat] of [['Sahara', 15, 23], ['Amazon', -60, -5], ['Siberia', 100, 62], ['Australia', 134, -25], ['India', 78, 22]]) assert.ok(isLand(lon, lat), name);
  for (const [name, lon, lat] of [['mid-Pacific', -150, 0], ['mid-Atlantic', -30, 25], ['Indian Ocean', 75, -30]]) assert.ok(!isLand(lon, lat), name);
  for (let i = 0; i < dots.length; i += 2) assert.ok(Math.abs(dots[i]) <= Math.PI && Math.abs(dots[i + 1]) <= Math.PI / 2);
});

test('easeInOutCubic runs 0 → 1, slow at both ends', () => {
  near(easeInOutCubic(0), 0); near(easeInOutCubic(1), 1); near(easeInOutCubic(0.5), 0.5);
  assert.ok(easeInOutCubic(0.1) < 0.1 && easeInOutCubic(0.9) > 0.9);
  let prev = -1;
  for (let t = 0; t <= 1; t += 0.05) { const v = easeInOutCubic(t); assert.ok(v >= prev); prev = v; }
});
