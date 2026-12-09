// src/constants/planets.js
//
// The Sun and the other planets of the home-page "solar system". Earth is the globe itself (it sits at the origin and
// never moves: it is a selectable thing, and selectable things stay put), so it only appears here as the orbit that
// the others are measured against. Everything else is decoration that orbits the Sun, and may drift off the screen.
//
// Not to scale: sizes are in world units (Earth's globe is 1.6), orbit radii are multiples of Earth's distance from
// the Sun, and angular speed falls off gently with radius so the outer planets are never frozen.
//
//   orbit   orbit radius as a multiple of Earth's orbit        radius  planet radius, world units
//   phase   where on its orbit it starts (radians)             spin    how fast its surface turns (rad/s)
//   bands   latitude bands (0 = none)   turbulence   how wobbly the bands are
//   colors  [light, dark] surface colours      rim   atmosphere tint      ring   Saturn-style ring, in planet radii

export const SUN = { id: 'sun', name: 'Sun', pos: [17, 4, -5], radius: 2.2, color: '#ffd27a', glow: '#ffb347' };

/** Angular speed (rad/s) of a planet on an orbit of `ratio` × Earth's: slower further out, but never a crawl. */
export const ORBIT_SPEED = 0.04;

export const PLANETS = [
  { id: 'mercury', name: 'Mercury', orbit: 0.24, radius: 0.5, phase: 2.2, spin: 0.2, bands: 0, turbulence: 0, colors: ['#b5aca3', '#7d766f'], rim: '#cfc6bc' },
  { id: 'venus', name: 'Venus', orbit: 0.45, radius: 1.2, phase: 4.1, spin: 0.05, bands: 5, turbulence: 0.6, colors: ['#f0dba5', '#c99f55'], rim: '#ffe7b0' },
  { id: 'mars', name: 'Mars', orbit: 1.3, radius: 0.8, phase: 5.2, spin: 0.15, bands: 0, turbulence: 0, colors: ['#d4824f', '#9c3d17'], rim: '#ffb088' },
  { id: 'jupiter', name: 'Jupiter', orbit: 1.75, radius: 2.2, phase: 1.15, spin: 0.35, bands: 9, turbulence: 0.7, colors: ['#ead2ae', '#a8643a'], rim: '#ffd9a8' },
  { id: 'saturn', name: 'Saturn', orbit: 2.15, radius: 1.9, phase: 3.3, spin: 0.3, bands: 7, turbulence: 0.35, colors: ['#ecd9a6', '#c4a368'], rim: '#fff0c4', ring: { inner: 1.4, outer: 2.35, tilt: 0.47 } },
  { id: 'uranus', name: 'Uranus', orbit: 2.5, radius: 1.4, phase: 0.2, spin: 0.2, bands: 3, turbulence: 0.15, colors: ['#b2ecef', '#7cc3cf'], rim: '#c8fbff' },
  { id: 'neptune', name: 'Neptune', orbit: 2.85, radius: 1.35, phase: 2.7, spin: 0.22, bands: 4, turbulence: 0.3, colors: ['#5b7cf0', '#2a3fa6'], rim: '#8fb0ff' },
];
