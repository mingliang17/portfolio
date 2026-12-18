// src/components/loading/LoadingOverlay.jsx
//
// The full-screen loading screen. Mounted once, in _app.jsx. It is up while anything holds it (see loadingGate.js),
// and when the last hold lets go the globe makes its spin and the screen fades away. The life cycle is in phases.js.
import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import GlobeLoader from './GlobeLoader.jsx';
import { getHolds, getServerHolds, subscribe } from './loadingGate.js';
import { FADE_MS, MAX_WAIT_MS, MIN_SHOWN_MS, READY_BEAT_MS, SHOW_DELAY_MS, isDone, isVisible, nextPhase } from './phases.js';

const LoadingOverlay = () => {
  const holds = useSyncExternalStore(subscribe, getHolds, getServerHolds);
  const [phase, setPhase] = useState('hidden');
  const send = useCallback((event) => setPhase((p) => nextPhase(p, event)), []);
  const shownAt = useRef(0);

  // holds going up and down
  useEffect(() => { send(holds > 0 ? 'up' : 'down'); }, [holds, send]);

  // the timers that move the phases on
  useEffect(() => {
    if (phase === 'pending') {
      const t = setTimeout(() => { shownAt.current = performance.now(); send('show'); }, SHOW_DELAY_MS);
      return () => clearTimeout(t);
    }
    if (phase === 'loading') {
      const t = setTimeout(() => send('down'), MAX_WAIT_MS); // the safety net: let go even if something is stuck
      return () => clearTimeout(t);
    }
    if (phase === 'ready') {
      const wait = Math.max(READY_BEAT_MS, MIN_SHOWN_MS - (performance.now() - shownAt.current));
      const t = setTimeout(() => send('spin'), wait);
      return () => clearTimeout(t);
    }
    if (phase === 'leaving') {
      const t = setTimeout(() => send('gone'), FADE_MS);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [phase, send]);

  if (!isVisible(phase)) return null;
  return (
    <div className={`gl-overlay${phase === 'leaving' ? ' gl-overlay--leaving' : ''}`} role="status" aria-live="polite">
      <div className="gl-stage">
        <GlobeLoader done={isDone(phase)} onSpun={() => send('spun')} />
      </div>
    </div>
  );
};

export default LoadingOverlay;
