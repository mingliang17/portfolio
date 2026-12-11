// src/components/home/Earth.jsx
//
// The home-page scene and its camera. It starts as a view of the galaxy: Earth (a vector globe) small and far away
// among the Sun and the other planets, with constellations and thousands of stars around it. You travel by
// selecting things, and the camera FLIES there through the stars (cameraRig.js):
//
//   galaxy ──click Earth──▶ Earth ──click a country with work──▶ that country (polaroids slide in)
//      └────click a constellation with work────▶ that constellation (polaroids slide in)
//   Esc, the ✕ in the badge, or a click on empty space goes back out, one step at a time (see Home.jsx).
//
// Things you can select stay where they are (Earth, the constellations with work). Everything else orbits and may
// drift off the screen: the planets, the constellations without work, and the ambient stars. The orbits are
// worked out in src/globe/galaxy.js; the planets and Sun are drawn by SolarSystem.jsx, the stars by Starfield.jsx
// and the constellations by Constellations.jsx.
//
// Once you are at Earth: drag to spin it (with inertia), it also idles round on its own, hover a country to
// highlight it, click one that has work to open it. On selection the globe turns to centre that country and the
// camera dollies in until the country fills the opening between the two polaroid columns (StripCarousel).
//
// Dragging: the pointer handler lives on the R3F root element, NOT on the canvas. The theme toggle (<Html fullscreen>)
// is laid over the canvas, so a handler on the canvas itself never receives the press.
//
// Everything on the globe is ours: country data is public/data/countries-50m.json (scripts/build-globe-data.mjs),
// drawn by src/globe/*. See docs/Globe.md.
import React, { useRef, useState, useEffect, useMemo, forwardRef, useImperativeHandle } from 'react';
import { withBase } from '@/utils/assetPath.js';
import { useFrame, useThree } from '@react-three/fiber';
import { Quaternion, Vector3 } from 'three';
import { Html } from '@react-three/drei';

import { useWorld } from '@/globe/useWorld.js';
import { findCountryAt } from '@/globe/topo.js';
import { dirToLonLat, lonLatToDir, focusOf, viewFor, distanceForRadius, fitDistance, DEG } from '@/globe/geo.js';
import { GLOBE_THEMES, DEFAULT_THEME } from '@/globe/themes.js';
import { GLOBE_RADIUS, GROUP_SCALE, WORLD_RADIUS, GLOBE_FOV, BASE_SILHOUETTE, GALAXY_SILHOUETTE } from '@/globe/constants.js';
import { uiState, inBands } from '@/globe/uiState.js';
import { constellationAnchors, constellationCamera, EARTH_POS, SUN, planetOrbits, clamp01, smoothstep, length3 } from '@/globe/galaxy.js';
import { frameMetrics } from '@/utils/stripFrame.js';
import { createRig, flyTo, stepRig, FLIGHT_SMOOTH_TIME } from './cameraRig.js';
import { setHittable } from './hit.js';
import Constellations from './Constellations.jsx';
import SolarSystem from './SolarSystem.jsx';
import Starfield from './Starfield.jsx';
import { GlobeBody, Atmosphere, CountryBorders, CountryOverlay } from './globe/GlobeParts.jsx';

const IDLE_SPEED = 0.11; // rad/s of idle spin
const IDLE_DELAY = 1.8; // seconds without interaction before the idle spin resumes
const REDUCED_FLIGHT_SMOOTH_TIME = 0.25; // `prefers-reduced-motion`: the same flights, much quicker, with no warp
const DRAG_SPEED = 0.0042; // rad per px at the default distance
const MAX_PITCH = 1.35;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const BODIES = new Map([SUN, ...planetOrbits].map((b) => [b.id, b])); // what the planets and the Sun are called, for the tooltip

// ── A pin: a thin stem + glowing tip standing on the surface, taller for countries with more work ──
const Pin = ({ country, viewRef, isSelected, isHovered, onHover, onSelect }) => {
  const stemRef = useRef();
  const tipRef = useRef();
  const hitRef = useRef();
  const total = (country.projects?.length || 0) + (country.fotos?.length || 0);
  const stemHeight = 0.2 + total * 0.15; // above the surface
  const stemRadius = 0.006 + total * 0.004;
  const tipRadius = 0.022 + total * 0.009;

  const dir = useMemo(() => new Vector3(...lonLatToDir(country.lon, country.lat)), [country.lon, country.lat]);
  const quat = useMemo(() => new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir), [dir]);
  const base = useMemo(() => dir.clone().multiplyScalar(GLOBE_RADIUS), [dir]);

  const active = isSelected || isHovered;
  const colour = isSelected ? '#4d9eff' : isHovered ? '#ffffff' : '#4ECDC4';

  // The pin sinks into the globe as the camera comes in, so it never fills the screen, and is gone while Earth is a
  // distant dot in the galaxy.
  useFrame(() => {
    const { focus: f, earthness: e } = viewRef.current;
    const s = (isSelected ? 1 - f : 1 - 0.7 * f) * e;
    const h = stemHeight * Math.max(0.001, s);
    if (stemRef.current) {
      stemRef.current.scale.y = Math.max(0.001, s);
      stemRef.current.position.y = h / 2;
    }
    for (const r of [tipRef, hitRef]) if (r.current) r.current.position.y = h;
    // The tip shrinks too (the chosen country's disappears entirely), or it would fill the screen at close range.
    if (tipRef.current) tipRef.current.scale.setScalar(Math.max(0.001, (isSelected ? 1 - f : 1 - 0.55 * f) * e) * (active ? 1.4 : 1));
  });

  return (
    <group position={base.toArray()} quaternion={quat}>
      <mesh ref={stemRef}>
        <cylinderGeometry args={[stemRadius, stemRadius, stemHeight, 8]} />
        <meshStandardMaterial color={colour} emissive={colour} emissiveIntensity={active ? 2 : 0.8} />
      </mesh>
      <mesh ref={tipRef}>
        <sphereGeometry args={[tipRadius, 12, 12]} />
        <meshStandardMaterial color={colour} emissive={colour} emissiveIntensity={active ? 5 : 2.5} />
      </mesh>
      <mesh
        ref={hitRef}
        onPointerOver={(e) => { e.stopPropagation(); if (viewRef.current.entered) onHover(country.iso); }}
        onPointerOut={(e) => { e.stopPropagation(); onHover(null); }}
        onClick={(e) => { e.stopPropagation(); if (!viewRef.current.entered || uiState.cardHover || uiState.dragMoved > 6) return; onSelect(country); }}
      >
        <sphereGeometry args={[tipRadius * 4, 6, 6]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
};

// ═══════════════════════════════════════════════════════════════════════════
const Earth = forwardRef(({
  countries = [], // countries with content: { country, iso, lat, lon, projects, fotos }
  stars = [],
  constellations = [], // { key, name, stars, lines, projects, fotos } (constants/index.js → constellationEntries)
  globeTheme = DEFAULT_THEME,
  onThemeChange,
  onCountrySelect, // ({ country, iso, key, lat, lon, hasContent, kind? })
  onDeselect,
  onEarthOpen, // the globe itself was clicked from the galaxy view: fly in
  onHover, // ({ name, iso, key, projects, fotos, hasContent, kind? } | null); kind: 'constellation' | 'earth' | 'planet'
  selectedKey = null,
  earthOpen = false, // have we flown in to Earth? (set by the page: see Home.jsx)
  showPins = true,
  showStars = true,
  autoRotate = true,
}, ref) => {
  const { camera, gl, size } = useThree();
  // The element R3F listens on. It contains the canvas AND the <Html> overlay, so a press on the overlay bubbles through it.
  // (canvas.parentElement is NOT enough: the overlay is a sibling of the canvas's own container, not inside it.)
  const eventRoot = useThree((st) => st.events.connected);
  const world = useWorld();
  const groupRef = useRef();
  const starsRef = useRef();
  const earthHitRef = useRef();
  const [hoverKey, setHoverKey] = useState(null);
  const [hoverConstKey, setHoverConstKey] = useState(null);
  const [hoverBody, setHoverBody] = useState(null); // 'earth' (from the galaxy), or the id of a planet or 'sun'
  const [hoveredStar, setHoveredStar] = useState(null);

  useImperativeHandle(ref, () => ({ getGlobe: () => groupRef.current }));

  const contentByKey = useMemo(() => new Map(countries.map((c) => [c.iso, c])), [countries]);
  const contentKeys = useMemo(() => new Set(countries.map((c) => c.iso)), [countries]);
  const totals = useMemo(() => ({ projects: countries.reduce((n, c) => n + c.projects.length, 0), fotos: countries.reduce((n, c) => n + c.fotos.length, 0) }), [countries]);
  const worldByKey = useMemo(() => new Map((world?.countries ?? []).map((c) => [c.key, c])), [world]);
  const reducedMotion = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);

  // Where things are: the camera's two resting distances from Earth (flown in / the galaxy view), and the constellations.
  const aspect = size.width / size.height;
  const earthDist = useMemo(
    () => fitDistance({ globeRadius: WORLD_RADIUS, fovDeg: GLOBE_FOV, ndcRadius: Math.min(BASE_SILHOUETTE, 0.8 * aspect) }),
    [aspect],
  );
  const galaxyDist = useMemo(
    () => fitDistance({ globeRadius: WORLD_RADIUS, fovDeg: GLOBE_FOV, ndcRadius: Math.min(GALAXY_SILHOUETTE, 0.4 * aspect) }),
    [aspect],
  );
  const anchors = useMemo(
    () => constellationAnchors(constellations, { aspect, camDist: galaxyDist, fovDeg: GLOBE_FOV }),
    [constellations, aspect, galaxyDist],
  );
  const selectableConst = useMemo(() => new Set(anchors.filter((a) => a.selectable).map((a) => a.key)), [anchors]);
  const selectableConstRef = useRef(selectableConst);
  selectableConstRef.current = selectableConst;

  // Are we at Earth (flown in, or somewhere inside it)? Until then the globe is one thing to click, not 200 countries.
  const entered = earthOpen || (!!selectedKey && !selectedKey.startsWith('const:'));

  // ── Motion state (refs: it changes every frame and must not re-render React) ──
  const initial = useMemo(() => viewFor(15, 22), []);
  const view = useRef({
    yaw: initial.yaw, pitch: initial.pitch, vYaw: 0, vPitch: 0, targetView: null,
    dragging: false, lastInteract: -10, now: 0,
    focus: 0, // 0 → 1 while a country is open: the planets, constellations and stars step aside
    earthness: 0, // 0 → 1 as the camera closes in on Earth: pins and country picking come alive
    warp: 0, // 0 → 1 with the camera's speed: the star streaks
    entered, // mirrors `entered` for the pins
  });
  const rig = useRef(createRig([0, 0, galaxyDist]));
  const orbit = useRef({ t: 0, rate: 1 }); // the one clock the planets, orbiting constellations and star field share
  const selectedRef = useRef(selectedKey);
  const hoverRef = useRef(hoverKey);
  const hoverConstRef = useRef(hoverConstKey);
  const hoverBodyRef = useRef(hoverBody);
  selectedRef.current = selectedKey;
  hoverRef.current = hoverKey;
  hoverConstRef.current = hoverConstKey;
  hoverBodyRef.current = hoverBody;
  view.current.entered = entered;

  // ── Where to fly ──
  // A constellation: fly to it and stop face-on, filling the opening between the polaroid columns.
  // A country: turn the globe to it and dolly in to fill the same opening.
  // Nothing selected: Earth's own resting view if we have flown in, else back out to the galaxy.
  useEffect(() => {
    const v = view.current;
    const r = rig.current;
    if (!selectedKey) {
      v.targetView = null;
      v.lastInteract = v.now;
      flyTo(r, [0, 0, earthOpen ? earthDist : galaxyDist], EARTH_POS);
      return;
    }
    const m = frameMetrics(size.width, size.height);
    if (selectedKey.startsWith('const:')) {
      const anchor = anchors.find((a) => a.key === selectedKey);
      if (!anchor?.pos) return;
      flyTo(r, constellationCamera(anchor, { openingPx: m.openingRadius, H: size.height, fovDeg: GLOBE_FOV }), anchor.pos);
      v.targetView = null;
      v.vYaw = 0;
      v.vPitch = 0;
      return;
    }
    const wc = worldByKey.get(selectedKey);
    const content = contentByKey.get(selectedKey);
    const focus = wc ? focusOf(wc) : content ? { lon: content.lon, lat: content.lat, radius: 8 * DEG } : null;
    if (!focus) return;
    v.targetView = viewFor(focus.lon, focus.lat, v.yaw);
    const dist = distanceForRadius(Math.max(focus.radius, 4 * DEG), {
      globeRadius: WORLD_RADIUS,
      fovDeg: GLOBE_FOV,
      targetNdc: (0.94 * m.openingRadius) / (size.height / 2), // fill the opening the polaroids frame
      min: WORLD_RADIUS + 0.55,
      max: 9.5,
    });
    flyTo(r, [0, 0, dist], EARTH_POS);
    v.vYaw = 0;
    v.vPitch = 0;
  }, [selectedKey, earthOpen, worldByKey, contentByKey, anchors, earthDist, galaxyDist, size.width, size.height]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const v = view.current;
    v.now = state.clock.elapsedTime;

    // The globe: drag inertia, turning to a country, and the idle spin.
    if (v.dragging) v.lastInteract = v.now;
    else {
      if (v.targetView) {
        const k = 1 - Math.exp(-dt * 3.4);
        v.yaw += (v.targetView.yaw - v.yaw) * k;
        v.pitch += (v.targetView.pitch - v.pitch) * k;
        if (Math.abs(v.targetView.yaw - v.yaw) < 0.0008 && Math.abs(v.targetView.pitch - v.pitch) < 0.0008) v.targetView = null;
      } else {
        v.yaw += v.vYaw * dt;
        v.pitch = clamp(v.pitch + v.vPitch * dt, -MAX_PITCH, MAX_PITCH);
        const decay = Math.exp(-dt * 3.2);
        v.vYaw *= decay;
        v.vPitch *= decay;
        // Idle spin: only when nothing is selected, nobody is hovering or dragging, and it has been quiet a while.
        if (autoRotate && !selectedRef.current && hoverRef.current == null && v.now - v.lastInteract > IDLE_DELAY) {
          v.yaw += IDLE_SPEED * dt;
        }
      }
    }

    // The camera flies (cameraRig.js). `warp` drives the star streaks.
    v.warp = stepRig(rig.current, camera, dt, {
      baseFov: GLOBE_FOV,
      smoothTime: reducedMotion ? REDUCED_FLIGHT_SMOOTH_TIME : FLIGHT_SMOOTH_TIME,
      fovKick: reducedMotion ? 0 : undefined,
      bank: !reducedMotion,
    });

    // How "at Earth" the camera is (0 in the galaxy view → 1 flown in), by how far it is from Earth along the way in.
    const [cx, cy, cz] = rig.current.pos;
    const along = clamp01((galaxyDist - cz) / (galaxyDist - earthDist));
    v.earthness = along * (1 - smoothstep(3, 12, Math.hypot(cx, cy)));
    // Zoomed on a country: everything but Earth and the stars steps aside.
    const countryOpen = !!selectedRef.current && !selectedRef.current.startsWith('const:');
    v.focus += ((countryOpen ? 1 : 0) - v.focus) * (1 - Math.exp(-dt * 3));

    // The shared orbit clock. It slows to a stop while something that orbits is pointed at, so it can be read and clicked.
    const pause = hoverConstRef.current != null || (hoverBodyRef.current != null && hoverBodyRef.current !== 'earth');
    orbit.current.rate += ((pause ? 0 : 1) - orbit.current.rate) * (1 - Math.exp(-dt * 4));
    orbit.current.t += dt * orbit.current.rate;

    // Earth's own hit area (a little larger than the globe) only catches the pointer from the galaxy view.
    setHittable(earthHitRef.current, !v.entered);

    if (groupRef.current) groupRef.current.rotation.set(v.pitch, v.yaw, 0);
    if (starsRef.current) {
      starsRef.current.rotation.y += IDLE_SPEED * 0.35 * dt;
      starsRef.current.visible = v.focus < 0.05;
    }
  });

  // ── Dragging ──
  // Listen on the R3F root element, not the canvas: the theme toggle's <Html fullscreen> sits over the canvas, so
  // presses land on that overlay and never reach the canvas (hover still works because R3F listens on the root).
  const cursorFor = () => {
    if (hoverBodyRef.current === 'earth') return 'pointer'; // click to fly in
    if (hoverRef.current != null && contentKeys.has(hoverRef.current)) return 'pointer';
    if (hoverConstRef.current != null && selectableConstRef.current.has(hoverConstRef.current)) return 'pointer';
    return 'grab';
  };
  useEffect(() => {
    const root = eventRoot ?? gl.domElement.parentElement ?? gl.domElement;
    const v = view.current;
    root.style.touchAction = 'none'; // let a finger turn the globe instead of scrolling the page
    let lastX = 0;
    let lastY = 0;
    let startX = 0;
    let startY = 0;
    let lastT = 0;

    const down = (e) => {
      if (e.button !== 0 || uiState.cardHover) return;
      if (e.target?.closest?.('button, a, input')) return; // the theme toggle etc.
      if (inBands(e.clientX, e.clientY)) return; // a press on a polaroid strip scrolls the strip, not the globe
      v.dragging = true;
      v.targetView = null;
      v.vYaw = 0;
      v.vPitch = 0;
      lastX = startX = e.clientX;
      lastY = startY = e.clientY;
      lastT = performance.now();
      uiState.dragMoved = 0;
      root.style.cursor = 'grabbing';
    };
    const move = (e) => {
      if (!v.dragging) return;
      const k = DRAG_SPEED * (Math.min(length3(rig.current.pos), 30) / 6);
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      const t = performance.now();
      const sec = Math.max(0.001, (t - lastT) / 1000);
      v.yaw += dx * k;
      v.pitch = clamp(v.pitch + dy * k, -MAX_PITCH, MAX_PITCH);
      // smoothed release velocity
      v.vYaw = v.vYaw * 0.6 + ((dx * k) / sec) * 0.4;
      v.vPitch = v.vPitch * 0.6 + ((dy * k) / sec) * 0.4;
      lastX = e.clientX;
      lastY = e.clientY;
      lastT = t;
      uiState.dragMoved = Math.hypot(e.clientX - startX, e.clientY - startY);
    };
    const up = () => {
      if (!v.dragging) return;
      v.dragging = false;
      v.lastInteract = v.now; // restart the idle timer
      if (performance.now() - lastT > 90) { v.vYaw = 0; v.vPitch = 0; } // a held pause is not a fling
      root.style.cursor = cursorFor();
    };
    // Arrow keys nudge the globe too (an alternative to dragging; ignored while a country is open or a field has focus).
    const KEY_KICK = { ArrowLeft: [-0.9, 0], ArrowRight: [0.9, 0], ArrowUp: [0, -0.9], ArrowDown: [0, 0.9] };
    const key = (e) => {
      const kick = KEY_KICK[e.key];
      if (!kick || e.metaKey || e.ctrlKey || e.altKey || selectedRef.current) return;
      if (e.target?.closest?.('input, textarea, select, [contenteditable]')) return;
      v.targetView = null;
      v.vYaw += kick[0];
      v.vPitch += kick[1];
      v.lastInteract = v.now;
    };
    window.addEventListener('keydown', key);

    root.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('keydown', key);
      root.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, eventRoot]);

  // Pointer over something you can open, a grabbing hand otherwise (the cursor belongs on the root: see above).
  useEffect(() => {
    if (!view.current.dragging) (eventRoot ?? gl.domElement.parentElement ?? gl.domElement).style.cursor = cursorFor();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, eventRoot, hoverKey, hoverConstKey, hoverBody, contentKeys]);

  // Flown back out to the galaxy: the countries are no longer individually hoverable.
  useEffect(() => { if (!entered) setHoverKey(null); }, [entered]);

  // ── Picking ──
  const pick = (e) => {
    if (!world || !groupRef.current) return null;
    const p = groupRef.current.worldToLocal(e.point.clone());
    const { lon, lat } = dirToLonLat(p.x, p.y, p.z);
    return findCountryAt(world.countries, lon, lat);
  };

  const select = (c) => {
    const content = contentByKey.get(c.key);
    const focus = c.polygons?.length ? focusOf(c) : { lat: 0, lon: 0 };
    onCountrySelect?.({
      country: content?.country ?? c.name,
      iso: c.iso,
      key: c.key,
      lat: content?.lat ?? focus.lat,
      lon: content?.lon ?? focus.lon,
      hasContent: !!content,
    });
  };

  const handleMove = (e) => {
    e.stopPropagation();
    if (uiState.cardHover || view.current.dragging) return;
    if (!view.current.entered) { if (hoverBodyRef.current !== 'earth') setHoverBody('earth'); return; } // from afar, Earth is one thing
    const c = pick(e);
    const key = c?.key ?? null;
    if (key !== hoverRef.current) setHoverKey(key);
  };
  const handleOut = () => {
    if (view.current.dragging) return;
    if (hoverRef.current != null) setHoverKey(null);
    if (hoverBodyRef.current === 'earth') setHoverBody(null);
  };
  const handleClick = (e) => {
    e.stopPropagation();
    if (uiState.cardHover || e.delta > 6 || uiState.dragMoved > 6) return;
    if (!view.current.entered) { setHoverBody(null); onEarthOpen?.(); return; } // click Earth in the galaxy: fly in
    const c = pick(e);
    if (c) {
      if (contentKeys.has(c.key)) select(c); // a country without work can be hovered but not opened
    } else if (selectedRef.current) onDeselect?.();
  };

  const selectConstellation = (entry) => {
    if (!selectableConst.has(entry.key)) return; // same rule: no work, no menu
    onCountrySelect?.({ country: entry.name, iso: null, key: entry.key, hasContent: true, kind: 'constellation' });
  };

  const onBodyHover = (b) => setHoverBody(b ? b.id : null);

  // Tell the page what is under the pointer (for its tooltip).
  useEffect(() => {
    if (!onHover) return;
    if (hoverConstKey) {
      const c = constellations.find((x) => x.key === hoverConstKey);
      onHover(c ? { name: c.name, key: c.key, iso: null, kind: 'constellation', projects: c.projects?.length ?? 0, fotos: c.fotos?.length ?? 0, hasContent: selectableConst.has(c.key) } : null);
      return;
    }
    if (hoverBody) {
      if (hoverBody === 'earth') onHover({ name: 'Earth', key: 'earth', iso: null, kind: 'earth', projects: totals.projects, fotos: totals.fotos, hasContent: true });
      else onHover({ name: BODIES.get(hoverBody).name, key: hoverBody, iso: null, kind: 'planet', projects: 0, fotos: 0, hasContent: false });
      return;
    }
    if (!hoverKey) { onHover(null); return; }
    const wc = worldByKey.get(hoverKey);
    const content = contentByKey.get(hoverKey);
    onHover({
      name: content?.country ?? wc?.name ?? hoverKey,
      iso: wc?.iso ?? content?.iso ?? null,
      projects: content?.projects?.length ?? 0,
      fotos: content?.fotos?.length ?? 0,
      hasContent: !!content,
    });
  }, [hoverKey, hoverConstKey, hoverBody, worldByKey, contentByKey, constellations, selectableConst, totals, onHover]);

  const palette = GLOBE_THEMES[globeTheme] ?? GLOBE_THEMES[DEFAULT_THEME];
  const hoverCountry = hoverKey && hoverKey !== selectedKey ? worldByKey.get(hoverKey) : null;
  const selectedCountryObj = selectedKey ? worldByKey.get(selectedKey) : null;

  return (
    <>
      <group ref={groupRef} scale={GROUP_SCALE}>
        <Atmosphere theme={globeTheme} hovered={hoverBody === 'earth'} />
        {/* From the galaxy view the whole globe (a little generously) is one button: fly in. Off once you are at Earth. */}
        <mesh ref={earthHitRef} scale={1.3} onPointerMove={handleMove} onPointerOut={handleOut} onClick={handleClick}>
          <sphereGeometry args={[GLOBE_RADIUS, 24, 16]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        <GlobeBody
          world={world}
          theme={globeTheme}
          contentKeys={contentKeys}
          onPointerMove={handleMove}
          onPointerOut={handleOut}
          onClick={handleClick}
        />
        {world && <CountryBorders lines={world.lines} theme={globeTheme} />}
        <CountryOverlay country={hoverCountry} color={palette.hover} fillOpacity={0.22} lineWidth={1.8} />
        <CountryOverlay country={selectedCountryObj} color={palette.select} fillOpacity={0.5} lineWidth={2.4} />

        {showPins && countries.map((country) => {
          if ((country.projects?.length || 0) + (country.fotos?.length || 0) === 0) return null;
          return (
            <Pin
              key={`pin-${country.iso}`}
              country={country}
              viewRef={view}
              isSelected={selectedKey === country.iso}
              isHovered={hoverKey === country.iso}
              onHover={setHoverKey}
              onSelect={() => select(worldByKey.get(country.iso) ?? { key: country.iso, name: country.country, iso: country.iso, polygons: [] })}
            />
          );
        })}
      </group>

      {/* Stars orbit — a separate group, not inside the globe group. They step aside while zoomed in. */}
      <group ref={starsRef}>
        {showStars && stars.map((star, idx) => {
          const r = 3.2 + (idx % 5) * 0.5;
          const phi = ((star.lat || 30) + 90) * (Math.PI / 180);
          const theta = ((star.lon || 0) + 180) * (Math.PI / 180);
          const pos = new Vector3(r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
          const hov = hoveredStar === idx;
          const col = hov ? '#00eeff' : '#88ccff';
          const sizeFactor = 0.55 + ((r - 3.2) / 2.5) * 0.9;
          const dotSize = 0.048 * sizeFactor * (hov ? 1.9 : 1);
          return (
            <group key={`star-${idx}`} position={pos.toArray()}>
              <mesh>
                <sphereGeometry args={[dotSize, 10, 10]} />
                <meshStandardMaterial color={col} emissive={col} emissiveIntensity={hov ? 5 : 2.5} transparent opacity={0.92} />
              </mesh>
              <mesh
                onPointerOver={(e) => { e.stopPropagation(); setHoveredStar(idx); }}
                onPointerOut={(e) => { e.stopPropagation(); setHoveredStar(null); }}
                onClick={(e) => { e.stopPropagation(); if (star.link) window.location.href = withBase(star.link); }}
              >
                <sphereGeometry args={[0.28, 6, 6]} />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} />
              </mesh>
              {hov && star.title && (
                <Html center distanceFactor={7}>
                  <div className="star-tooltip" style={{ fontSize: `${(0.52 + sizeFactor * 0.26).toFixed(2)}rem` }}>
                    <span className="star-tooltip-title">{star.title}</span>
                  </div>
                </Html>
              )}
            </group>
          );
        })}
      </group>

      {/* The galaxy: stars, the Sun and planets, and the constellations (fixed if they have work, orbiting if not). */}
      <Starfield orbitRef={orbit} rigRef={rig} viewRef={view} reducedMotion={reducedMotion} />
      <SolarSystem orbitRef={orbit} viewRef={view} onHover={onBodyHover} />
      <Constellations
        entries={constellations}
        anchors={anchors}
        orbitRef={orbit}
        viewRef={view}
        hoverKey={hoverConstKey}
        selectedKey={selectedKey}
        onHover={setHoverConstKey}
        onSelect={selectConstellation}
      />

      {/* Day / Neutral / Night */}
      <Html fullscreen>
        <div className="earth-theme-toggle">
          <div className="theme-toggle-container">
            <button className={`theme-btn ${globeTheme === 'day' ? 'active' : ''}`} onClick={() => onThemeChange?.('day')}>☀️ Day</button>
            <button className={`theme-btn ${globeTheme === 'neutral' ? 'active' : ''}`} onClick={() => onThemeChange?.('neutral')}>🌗 Neutral</button>
            <button className={`theme-btn ${globeTheme === 'night' ? 'active' : ''}`} onClick={() => onThemeChange?.('night')}>🌙 Night</button>
          </div>
        </div>
      </Html>
    </>
  );
});

Earth.displayName = 'Earth';
export default Earth;
