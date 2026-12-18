// src/views/Home.jsx
//
// The home page: a galaxy you fly through (Earth.jsx draws it and moves the camera). Where you are is one of three levels:
//   galaxy     nothing open: Earth is small and far away among the planets and constellations
//   Earth      `earthOpen`: you flew in to the globe (the countries and pins come alive)
//   a place    `selectedKey`: a country (from Earth) or a constellation (from the galaxy) with work; the polaroids slide in
// "Back" (Esc, the ✕ in the badge) goes up one level at a time.
import React, { Suspense, useState, useRef, useEffect, useCallback } from 'react';
import { Canvas } from '@react-three/fiber';
import Earth from '../components/home/Earth.jsx';
import StripCarousel from '../components/home/StripCarousel.jsx';
import CameraIntro from '../components/home/CameraIntro.jsx';
import HomeHints from '../components/home/HomeHints.jsx';
import { globeProjects, constellationEntries, getSortedProjects, getSortedFotos } from '../constants/index.js';
import { uiState } from '../globe/uiState.js';
import { GLOBE_FOV } from '../globe/constants.js';
import { loadWorld } from '../globe/useWorld.js';
import { useLoadingGate } from '../components/loading/loadingGate.js';

// SHELVED: set SHOW_CAMERA_INTRO to true to bring the viewfinder intro back (src/components/home/CameraIntro.jsx).
const SHOW_CAMERA_INTRO = false;

// The four navigation stars that orbit the globe (a constant: it must not be rebuilt on every render).
const GLYPHS = { constellation: '✦', earth: '🌍', planet: '🪐' }; // for the hover tooltip, where there is no flag

const EARTH_TOTALS = {
  projects: globeProjects.reduce((n, c) => n + c.projects.length, 0),
  fotos: globeProjects.reduce((n, c) => n + c.fotos.length, 0),
};

const STAR_NAVIGATION_POINTS = [
  { title: 'Future Projects', lat:  45, lon: 120, link: '/projects/future'  },
  { title: 'Archive',         lat: -30, lon: -45, link: '/projects/archive' },
  { title: 'Research Lab',    lat:  60, lon: -90, link: '/projects/lab'     },
  { title: 'Collaborations',  lat:  10, lon:  60, link: '/projects/collabs' },
];

// ── Home ──────────────────────────────────────────────────────────────────────
const Home = () => {
  // Hold the loading screen until the country data has arrived (or has failed: the globe still works without it).
  const [worldSettled, setWorldSettled] = useState(false);
  useEffect(() => {
    let alive = true;
    const settle = () => alive && setWorldSettled(true);
    loadWorld().then(settle, settle);
    return () => { alive = false; };
  }, []);
  useLoadingGate(!worldSettled);

  const [introComplete,   setIntroComplete]   = useState(!SHOW_CAMERA_INTRO);
  const [globeTheme,      setGlobeTheme]      = useState('neutral');
  const [selectedCountry, setSelectedCountry] = useState(null); // name, as the project/photo data knows it
  const [selectedKey,     setSelectedKey]     = useState(null); // globe identity of the country (ISO code, else name), or `const:…`
  const [earthOpen,       setEarthOpen]       = useState(false); // flown in to Earth from the galaxy
  const [stripsMounted,   setStripsMounted]   = useState(false); // the polaroid canvas is created on first selection
  const [sortedProjects,  setSortedProjects]  = useState([]);
  const [sortedFotos,     setSortedFotos]     = useState([]);
  const [hoverInfo,       setHoverInfo]       = useState(null);
  const mainRef = useRef(null);
  const tipRef  = useRef(null);

  // Only a country or constellation WITH work can be selected (Earth enforces it); its own work comes first in the columns.
  const handleCountrySelect = useCallback((info) => {
    setSelectedCountry(info.country);
    setSelectedKey(info.key);
    if (info.kind === 'constellation') setEarthOpen(false); // you reach a constellation from the galaxy, and come back to it
    setSortedProjects(getSortedProjects(info.country));
    setSortedFotos(getSortedFotos(info.country));
    setStripsMounted(true);
  }, []);

  // Close the open place. The polaroids keep their content while they fly out.
  const handleDeselect = useCallback(() => {
    setSelectedCountry(null);
    setSelectedKey(null);
  }, []);

  // Back one level: out of a place, else out of Earth into the galaxy.
  const handleBack = useCallback(() => {
    if (selectedKey) handleDeselect();
    else setEarthOpen(false);
  }, [selectedKey, handleDeselect]);

  // A click that hit nothing on the globe canvas (empty space around it) also zooms out.
  const handlePointerMissed = useCallback(() => {
    if (selectedKey && !uiState.cardHover && uiState.dragMoved < 6) handleDeselect();
  }, [selectedKey, handleDeselect]);

  const level = selectedKey ? 'place' : earthOpen ? 'earth' : 'galaxy';
  useEffect(() => {
    if (level === 'galaxy') return undefined;
    const onKey = (e) => { if (e.key === 'Escape') handleBack(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [level, handleBack]);

  // The hover tooltip follows the pointer by writing a transform straight to the DOM (no re-render per move).
  const handlePointerMove = useCallback((e) => {
    if (tipRef.current) tipRef.current.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 18}px)`;
  }, []);

  // No tooltip over the country that is already open (the badge says it), nor over a polaroid.
  const hoverCountryInfo = hoverInfo && !uiState.cardHover && (hoverInfo.key ?? hoverInfo.iso ?? hoverInfo.name) !== selectedKey ? hoverInfo : null;
  const columnsVisible = !!selectedKey; // the polaroid columns are out exactly while a place is open
  const selectedInfo = selectedKey ? globeProjects.find((c) => c.iso === selectedKey) ?? constellationEntries.find((c) => c.key === selectedKey) : null;
  const badgeCounts = selectedInfo ? { projects: selectedInfo.projects.length, fotos: selectedInfo.fotos.length } : earthOpen && !selectedKey ? EARTH_TOTALS : null;
  const backLabel = level === 'place' && selectedKey.startsWith('const:') ? 'Back to the galaxy' : level === 'place' ? 'Back to the globe' : 'Back to the galaxy';

  return (
    <main className="hp-main" ref={mainRef} onPointerMove={handlePointerMove}>
      {/* Viewfinder intro */}
      {SHOW_CAMERA_INTRO && !introComplete && <CameraIntro onComplete={() => setIntroComplete(true)} />}

      {/* Globe — always full-screen, z-index 1 */}
      <div className={`hp-globe-layer ${introComplete ? 'hp-globe-visible' : ''}`}>
        <Canvas
          className="hp-canvas"
          style={{ background: 'transparent' }}
          camera={{ fov: GLOBE_FOV, near: 0.3, far: 600, position: [0, 0, 30] }}
          dpr={[1, 2]}
          onPointerMissed={handlePointerMissed}
        >
          <ambientLight intensity={0.25} />
          <directionalLight position={[5, 3, 5]} intensity={0.4} />
          <Suspense fallback={null}>
            <Earth
              countries={globeProjects}
              constellations={constellationEntries}
              stars={STAR_NAVIGATION_POINTS}
              globeTheme={globeTheme}
              onThemeChange={setGlobeTheme}
              onCountrySelect={handleCountrySelect}
              onDeselect={handleDeselect}
              onEarthOpen={() => setEarthOpen(true)}
              onHover={setHoverInfo}
              selectedKey={selectedKey}
              earthOpen={earthOpen}
              showPins
              showStars
              autoRotate
            />
          </Suspense>
        </Canvas>
      </div>

      {/* Hover tooltip: follows the pointer (see handlePointerMove) */}
      <div ref={tipRef} className={`hp-hover-tip ${hoverCountryInfo ? 'hp-hover-tip--on' : ''}`}>
        {hoverCountryInfo && (
          <div className="country-tooltip">
            {hoverCountryInfo.iso && (
              <img className="country-flag" src={`https://flagcdn.com/w80/${hoverCountryInfo.iso}.png`} alt="" onError={(e) => { e.target.style.display = 'none'; }} />
            )}
            {GLYPHS[hoverCountryInfo.kind] && <span className="country-flag country-flag--star" aria-hidden="true">{GLYPHS[hoverCountryInfo.kind]}</span>}
            <div className="country-tooltip-body">
              <span className="country-tooltip-name">{hoverCountryInfo.name}</span>
              {hoverCountryInfo.hasContent ? (
                <>
                  <span className="country-tooltip-stat" style={{ color: '#FF6B6B' }}>📐 {hoverCountryInfo.projects} {hoverCountryInfo.projects === 1 ? 'project' : 'projects'}</span>
                  <span className="country-tooltip-stat" style={{ color: '#4ECDC4' }}>📷 {hoverCountryInfo.fotos} {hoverCountryInfo.fotos === 1 ? 'snap' : 'snaps'}</span>
                </>
              ) : (
                <span className="country-tooltip-stat country-tooltip-stat--muted">{hoverCountryInfo.kind === 'planet' ? 'just passing through' : 'no projects or snaps yet'}</span>
              )}
              {hoverCountryInfo.kind === 'earth' && <span className="country-tooltip-stat country-tooltip-stat--muted">click to fly there</span>}
            </div>
          </div>
        )}
      </div>

      {/* ── Polaroid menu — two columns of pinned-up polaroids either side of the globe, full 100vw × 100vh ── */}
      <div className={`hp-overlay-layout ${columnsVisible ? 'hp-overlay-visible' : ''}`}>
        {stripsMounted && (
          <StripCarousel
            projects={sortedProjects}
            fotos={sortedFotos}
            visible={columnsVisible}
            selectedCountry={selectedCountry}
            eventSource={mainRef}
          />
        )}
      </div>

      {/* The badge sits ABOVE the polaroid strips (they run through the top-left corner). */}
      {(selectedCountry || earthOpen) && (
        <div className="hp-country-badge hp-country-badge--interactive">
          <span className="hp-country-badge-name">{selectedCountry ?? 'Earth'}</span>
          {badgeCounts ? (
            <span className="hp-country-badge-count">
              {badgeCounts.projects} {badgeCounts.projects === 1 ? 'project' : 'projects'} · {badgeCounts.fotos} {badgeCounts.fotos === 1 ? 'snap' : 'snaps'}
            </span>
          ) : (
            <span className="hp-country-badge-count">nothing here yet</span>
          )}
          <button className="hp-country-badge-close" onClick={handleBack} aria-label={backLabel} title={`${backLabel} (Esc)`}>✕</button>
        </div>
      )}

      {/* How to use the page: changes with whether a place is open */}
      {introComplete && <HomeHints mode={level} />}
    </main>
  );
};

export default Home;