# The home-page globe

A galaxy you fly through. You start far back, looking at a small vector globe (Earth) among the Sun and the other
planets, constellations and thousands of stars. Click Earth, or a constellation with work, and the camera flies
there through the stars. At Earth you can open countries; a polaroid menu opens down both sides when you pick a place.

```
public/data/countries-50m.json     country shapes (TopoJSON, Natural Earth 1:50m, 240 countries)
scripts/build-globe-data.mjs       regenerates that file (only needed to update the data)
public/assets/constellations/      placeholder images for the constellations' test projects and snaps
src/constants/constellations.js    the constellation shapes + their PLACEHOLDER projects and snaps
src/constants/planets.js           the Sun and planets: size, colour, orbit, speed
src/globe/                         pure modules, unit-tested in Node
  topo.js                          TopoJSON → countries, borders; antimeridian + pole handling; point-in-polygon
  geo.js                           lon/lat ↔ 3D, "turn to face a country", camera distance, densified lines
  tessellate.js                    triangle mesh of one country (for the hover / selection highlight)
  galaxy.js                        where everything is (fixed slots, orbits) and how the camera travels (spring, banking, warp)
  themes.js, constants.js          Day / Neutral / Night palettes; globe size and field of view
  landCanvas.js, useWorld.js       paints the country-fill texture; loads and decodes the data
  uiState.js                       tiny shared flags (pointer over a polaroid? where are the columns?)
src/components/home/
  Earth.jsx                        the scene and its camera: levels, drag, auto-rotate, hover, select, pins, nav stars
  cameraRig.js                     the camera as a body with momentum: flyTo / stepRig (banking, lens widening)
  Starfield.jsx                    ambient stars: they orbit, and streak at speed
  SolarSystem.jsx                  the Sun, planets (hand-shaded, Saturn has rings) and orbit lines
  Constellations.jsx               draws the constellations (glowing stars, lines, halo, hit area); fixed or orbiting
  glow.js, hit.js                  shared glow texture; switch a mesh's hit-testing on and off
  globe/GlobeParts.jsx             ocean + land shader, atmosphere, borders, highlight
  StripCarousel.jsx                the polaroid menu (its own canvas, over the globe)
src/utils/stripFrame.js            the polaroid columns' layout and hand-made wobble (pure, tested)
```

## How it behaves

There are three levels, and **back** (`Esc`, or the ✕ in the badge) goes up one at a time:

```
galaxy ──click Earth──▶ Earth ──click a country with work──▶ that country (polaroids slide in)
   └──click a constellation with work──▶ that constellation (polaroids slide in)
```

* **The galaxy view** (where you start): Earth is small, among the Sun and seven other planets on faint orbit rings,
  with constellations round it. Hover Earth (it glows) and click to **fly in** until it is the size the globe
  used to be. Hover a planet or the Sun for its name. Drag still spins Earth.
* **Selectable things stay put; everything else orbits.** Earth and the constellations that have work are fixed.
  The planets (round the Sun), the constellations without work (round a point behind Earth) and the ambient stars
  all orbit, and may drift off the screen. They slow to a stop while you point at one, so it can be read.
* **Flying.** The camera is a body with momentum (`smoothDamp` in `galaxy.js`): it eases out of rest and into the
  target, and can be redirected mid-flight without a jolt. On the way the view banks towards the destination and
  straightens up on arrival, the lens widens a little, and the stars streak past. With `prefers-reduced-motion` the
  same flights happen quickly, with no banking, widening or streaks.
* **At Earth:** drag with the mouse or a finger (with inertia), or use the arrow keys. It also turns slowly on its
  own after a couple of seconds without interaction, and pauses while the pointer is over a country or something is
  open. North always stays up.
* **Hover** any country: it lights up and a tooltip follows the pointer (flag, name, and how much work there is).
* **Only places with work can be opened.** A country (or constellation) with projects or snaps shows a pointer cursor
  and "n projects · n snaps"; one without says "no projects or snaps yet" and is hover-only.
* **Open a country** by clicking it (or a pin): the globe turns to face you and the camera moves in until it fits the
  gap between the two polaroid columns. A **constellation** is flown to and framed the same way, face-on.
  The polaroids slide in.
* Day / Neutral / Night switch the palette.

Countries are matched to `globeProjects` in `constants/index.js` by their **ISO 3166-1 alpha-2 code** (`iso`, lower
case). To add a country with work, give it an `iso` and a `lat`/`lon` for its pin.

## The polaroid menu

Two **endless** vertical strips, one either side of the globe: **projects on the left, snaps on the right**. Each
strip runs off the top and bottom of the page and loops (the list simply comes round again), so there is no end
to reach. Each card is a little crooked (a small rotation, a little drift sideways and up or down, a hair of size
change), always the same for the same card, so the line reads as pinned up by hand. A thin string runs through the
pins. A card straightens up and grows when you point at it.

* **Colour.** When a country or constellation is open, its own work comes first in each list
  (`getSortedProjects` / `getSortedFotos`) and is scrolled to the **middle of the screen in full colour**. Everything
  that belongs elsewhere stays in the strip but its **photo** is fully desaturated and half see-through.
* **Solid frames.** The polaroid itself (the white frame and its pin) is always solid white; only the photo within is
  ever translucent. Cards slide in from the side instead of fading in.
* **Scrolling.** Wheel while the pointer is over a strip; drag a strip with the mouse or a finger; or rest the pointer
  near the top or bottom of a strip to glide it (nothing happens in the middle 40%). Pressing on a strip never turns
  the globe.

Tuned by constants at the top of `src/utils/stripFrame.js`:

| constant | default | meaning |
|---|---|---|
| `FRAME_MARGIN` | `0.1` | empty border at each SIDE of the screen outside the strips |
| `CARD_HEIGHT_FRAC` | `0.225` | card height as a fraction of the screen's shorter side |
| `CARD_GAP` | `0.03` | how close neighbours sit (pitch = height × (1 + gap)) |
| `OVERSCAN` | `0.7` | how far past the screen edge the strips run, in card heights |
| `MAX_ROTATION` / `MIN_ROTATION` | `6°` / `1.2°` | how crooked the cards are |
| `EDGE_DEAD_ZONE` / `EDGE_MAX_SPEED` | `0.4` / `2.2` | edge gliding: still zone, and top speed in cards per second |

How much another place's photo is faded: `OTHER_GRAY` (1 = no colour left) and `OTHER_PHOTO_OPACITY` (0.5) in
`StripCarousel.jsx`. A short list is repeated to fill the strip, so it is never bare.

## The galaxy

Everything is placed in `src/globe/galaxy.js` (pure, unit-tested) and the numbers are meant to be tuned there:

* **Earth** is at the origin and never moves. The camera starts `GALAXY_SILHOUETTE` (`src/globe/constants.js`, 0.13)
  away and flies in to `BASE_SILHOUETTE` (0.4), the globe's old size.
* **Sun and planets** (`src/constants/planets.js`): not to scale. The planets circle the Sun in a plane that holds
  Earth, tipped to the camera so the orbits are ellipses; Earth's own ring runs through the globe. Orbit radii are
  multiples of Earth's, angular speed falls with radius (`ORBIT_SPEED`). The outer planets sweep off the screen; anything
  the camera gets close to fades out rather than being flown through.
* **Constellations with work** hang in `FIXED_SLOTS`: positions given as a fraction of the screen at their depth, so
  all of them are on screen, round Earth, at any screen shape, each looking `FIXED_NDC` big from the start. **Those
  without** take an entry of `CONSTELLATION_ORBITS` in turn (radius, tilt, speed).
* **Stars** (`Starfield.jsx`): about 6,800 points in two layers, a dense one round the routes the camera flies and a
  sparse far one. The field turns slowly (`FIELD_SPIN`). Stretching them into streaks is done by drawing each star a
  second time with its tail pulled back along the camera's velocity.
* **Flying** (`cameraRig.js`): `FLIGHT_SMOOTH_TIME` (0.7 s) sets how long flights take, `FOV_KICK` (12°) how much the
  lens widens at full speed.

The shapes and the PLACEHOLDER work are in `src/constants/constellations.js`: Orion (2 projects, 3 snaps), Ursa Major
(1, 2), Cassiopeia (0, 2), and Cygnus (1 project) have some and so are fixed and golden; Scorpius, Lyra, Crux and Gemini
have none, so they orbit and are cool blue. To give a constellation real work, add items whose `country` is the
constellation's `name` (the same field the real projects and photos use), then delete the placeholders. To add a
constellation, add an entry with star coordinates (x right, y up, about −1…1) and `lines` (pairs of star indices).
Which of them is fixed and which orbits follows from whether it has work: nothing else to set.

## The data

`public/data/countries-50m.json` is Natural Earth's 1:50m admin-0 countries (public domain) in the `world-atlas`
TopoJSON, with an ISO code and a short name added, and duplicate entries merged. Borders follow Natural Earth's
conventions for disputed areas. To regenerate:

```
npm i --no-save world-atlas i18n-iso-countries
node scripts/build-globe-data.mjs
```

Two quirks of the source are handled in `topo.js`: polygons that cross the antimeridian (Russia's far east, Fiji)
are unwrapped, and Antarctica's coastline, which encloses the pole, is closed through it. Both are covered by tests
(`src/globe/globe.test.mjs` checks that every country's area on the sphere matches reality).

## A note on dragging

The pointer handler listens on the element R3F itself listens on (`events.connected` in `Earth.jsx`), not on the
`<canvas>` and not on `canvas.parentElement`. The theme toggle (`<Html fullscreen>`) is laid over the whole canvas in
a container that is a *sibling* of the canvas's own container, so a press lands on that overlay and never reaches the
canvas or its parent; only the outer R3F element sees it bubble. (Hover still worked either way, because R3F listens
there too, which is why a broken drag is easy to miss.) The cursor is set on the same element so the overlay inherits it.

## Tests

`npm test` covers the globe maths (conventions agree with three.js `SphereGeometry`, picking, framing, tessellation
area, border densifying), the polaroid layout (10% buffer, columns, scrolling, the seeded wobble), the galaxy
(Earth small at first, planet orbits, fixed vs orbiting constellations, no overlaps or off-screen anchors at any screen
shape, fly-to projection, the camera spring) and the constellation data (valid shapes, some with work and some
without, real images and links).
