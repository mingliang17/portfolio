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
scripts/build-land-mask.mjs        regenerates src/globe/landMask.js (the loading screen's dotted map) from the country data
src/globe/                         pure modules, unit-tested in Node
  topo.js                          TopoJSON → countries, borders; antimeridian + pole handling; point-in-polygon
  geo.js                           lon/lat ↔ 3D, "turn to face a country", camera distance, densified lines
  tessellate.js                    triangle mesh of one country (for the hover / selection highlight)
  galaxy.js                        where everything is (fixed slots, orbits) and how the camera travels (spring, banking, warp)
  placement.js                     puts real projects on the globe: a project's `location` → its card and its pin
  gores.js, landMask.js            the loading screen's globe: panel geometry, and the 2.5° land/sea grid it draws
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
src/components/loading/            the loading screen: GlobeLoader (canvas), LoadingOverlay, PageLoading, loadingGate, phases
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

## Putting a project on the globe

Give a project in `src/constants/projectsData.js` a `location` and it appears on the globe, under its country, with
a polaroid in the strip, and the country's pin is planted **on the city**, not in the middle of the country:

```js
export const PROJECT_MH1 = {
  id: 'mh1',
  …
  location: { country: 'Sri Lanka', iso: 'lk', city: 'Colombo', lat: 6.9271, lon: 79.8612 },
};
```

* `country` is the name the globe groups by; `iso` is the lower-case 2-letter code that matches
  `public/data/countries-50m.json` (so the country lights up and can be opened); `lat`/`lon` are the pin.
* A country the globe does not list yet (Sri Lanka) is added automatically. For a country that is listed, the pin
  moves to the first located project's city. Several projects in one country share one pin and one strip.
* The polaroid shows the project's cover image and links to `/projects/<id>`. A project **without** a `location`
  is simply not on the globe.
* `npm test` checks that every `location` is valid and that its `iso` is a real country on the globe.
* The 20 other projects and snaps on the globe are **placeholders** (`PLACEHOLDER_PROJECTS` and `PLACEHOLDER_FOTOS`
  in `src/constants/index.js`, with `picsum.photos` images and links to pages that do not exist). Replace them as you go.

## The glow

Two things make Earth glow, both set by constants at the top of `src/components/home/globe/GlobeParts.jsx`:
`RIM_STRENGTH` (a thin fresnel rim painted on the globe, 0.22) and `ATMOSPHERE_STRENGTH` / `ATMOSPHERE_SCALE` (a soft
shell of light just outside it, 0.4 and 1.1). `ATMOSPHERE_HOVER_BOOST` is how much the shell swells when you hover
Earth from the galaxy view. The old values are in the comments beside each constant.

## The loading screen

`src/components/loading/`. A globe cut into gores: six translucent panels with seven blanks between and around them
(the front of a sphere cut into 26 strips shows 13: blank, panel, blank, …), each panel carrying its slice of a dotted
world map. It waits with a slow drift, and when everything has loaded it makes one full spin and fades away.

* **It is up whenever something is loading.** Anything that makes the visitor wait calls `useLoadingGate(active)`
  (or `holdLoading()`), from `loadingGate.js`. `PageLoading` does it for pages loaded with `next/dynamic`; the home
  page holds it until the country data has arrived (or failed). When the last hold lets go, the globe spins.
* **It never nags.** A load shorter than 120 ms shows nothing; once shown it stays at least 600 ms; and it lets go
  after 20 s whatever is still loading. The life cycle is a small state machine (`phases.js`, tested).
* **The same graphic is the small spinner** inside a section that is still fetching its model (`<GlobeLoader className="gl-inline" />`).
* The map is generated, not drawn: `node scripts/build-land-mask.mjs` rasterises `countries-50m.json` into
  `src/globe/landMask.js` (2 KB). The geometry (strips, panel outlines, projection) is in `src/globe/gores.js`.
* `prefers-reduced-motion`: no drift, and no spin, just a fade.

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
shape, fly-to projection, the camera spring), the constellation data (valid shapes, some with work and some
without, real images and links), real projects on the globe (MH1 is in Colombo, and on land), the loading screen's
geometry, land mask and life cycle.
