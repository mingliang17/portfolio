// src/components/loading/phases.js
//
// The loading screen's life cycle as a tiny state machine (the timers that drive it are in LoadingOverlay.jsx):
//
//   hidden ──up──▶ pending ──show──▶ loading ──down──▶ ready ──spin──▶ spinning ──spun──▶ leaving ──gone──▶ hidden
//
//   pending   something started loading, but not yet for long enough to be worth showing a screen for
//   loading   the globe is up, waiting
//   ready     everything has loaded; a beat before the spin (something else may start loading straight away)
//   spinning  the globe makes its spin
//   leaving   the screen fades away
// A new hold arriving at any point after `loading` brings the globe back rather than leaving it half-gone.

/** @returns {'hidden'|'pending'|'loading'|'ready'|'spinning'|'leaving'} */
export function nextPhase(phase, event) {
  switch (event) {
    case 'up': return phase === 'hidden' ? 'pending' : phase === 'ready' || phase === 'spinning' || phase === 'leaving' ? 'loading' : phase;
    case 'down': return phase === 'pending' ? 'hidden' : phase === 'loading' ? 'ready' : phase;
    case 'show': return phase === 'pending' ? 'loading' : phase;
    case 'spin': return phase === 'ready' ? 'spinning' : phase;
    case 'spun': return phase === 'spinning' ? 'leaving' : phase;
    case 'gone': return phase === 'leaving' ? 'hidden' : phase;
    default: return phase;
  }
}

/** Is the screen on show in this phase? */
export const isVisible = (phase) => phase !== 'hidden' && phase !== 'pending';

/** Has everything loaded, so the globe should spin (or be spinning, or fading)? */
export const isDone = (phase) => phase === 'spinning' || phase === 'leaving';

export const SHOW_DELAY_MS = 120; // loads shorter than this never show a screen at all
export const MIN_SHOWN_MS = 600; // once shown, stay at least this long, so it never flashes
export const READY_BEAT_MS = 60; // wait this long after the last hold lets go, in case another starts
export const FADE_MS = 500;
export const MAX_WAIT_MS = 20000; // never keep a visitor behind the loading screen longer than this, whatever is still loading
