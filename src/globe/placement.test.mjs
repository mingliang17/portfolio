// Tests for putting real projects on the globe (src/globe/placement.js + how constants/index.js uses it).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { placedCard, placedCards, mergeCountries, locationProblems } from './placement.js';
import { buildCountries, findCountryAt } from './topo.js';
import { ALL_PROJECTS } from '../constants/projectsData.js';
import { globeProjects, getSortedProjects } from '../constants/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const topology = JSON.parse(fs.readFileSync(path.resolve(here, '../../public/data/countries-50m.json'), 'utf8'));
const world = buildCountries(topology).map((c) => ({ ...c, key: c.iso ?? c.name }));

const helpers = { title: (p) => `T:${p.id}`, cover: (p) => `/img/${p.id}.jpg`, link: (id) => `/projects/${id}` };
const sample = { id: 'x1', location: { country: 'Sri Lanka', iso: 'lk', city: 'Colombo', lat: 6.9271, lon: 79.8612 } };

test('a located project becomes a globe card; one without a location is left off', () => {
  const card = placedCard(sample, helpers);
  assert.deepEqual(card, { id: 'x1', title: 'T:x1', country: 'Sri Lanka', city: 'Colombo', heroImage: '/img/x1.jpg', link: '/projects/x1', pinColor: '#4ECDC4' });
  assert.deepEqual(placedCards([sample, { id: 'nowhere' }], helpers).map((c) => c.id), ['x1']);
});

test('a new country is added; an existing one keeps its place in the list but its pin moves to the project’s city', () => {
  const base = [{ country: 'Australia', iso: 'au', lat: -25.27, lon: 133.78 }];
  const sydney = { id: 's', location: { country: 'Australia', iso: 'au', city: 'Sydney', lat: -33.87, lon: 151.21 } };
  const perth = { id: 'p', location: { country: 'Australia', iso: 'au', city: 'Perth', lat: -31.95, lon: 115.86 } };
  const merged = mergeCountries(base, [sample, sydney, perth]);
  assert.deepEqual(merged.map((c) => c.country), ['Australia', 'Sri Lanka']);
  assert.deepEqual([merged[0].lat, merged[0].lon], [-33.87, 151.21]); // the first located project wins
  assert.deepEqual([merged[1].lat, merged[1].lon], [6.9271, 79.8612]);
  assert.deepEqual(base[0], { country: 'Australia', iso: 'au', lat: -25.27, lon: 133.78 }, 'the input is not changed');
});

test('locationProblems explains what is wrong', () => {
  assert.deepEqual(locationProblems(sample.location), []);
  assert.ok(locationProblems(null).length);
  assert.equal(locationProblems({ ...sample.location, iso: 'LK' }).length, 1);
  assert.equal(locationProblems({ ...sample.location, lat: 91 }).length, 1);
  assert.equal(locationProblems({ ...sample.location, lon: NaN }).length, 1);
  assert.equal(locationProblems({ ...sample.location, country: '' }).length, 1);
});

test('every project in the data that has a location has a valid one, in a country the globe knows', () => {
  const known = new Set(world.map((c) => c.iso));
  for (const p of Object.values(ALL_PROJECTS)) {
    if (!p.location) continue;
    assert.deepEqual(locationProblems(p.location), [], `${p.id}`);
    assert.ok(known.has(p.location.iso), `${p.id}: "${p.location.iso}" is not a country in countries-50m.json`);
  }
});

test('Project MH1 is pinned in Colombo, Sri Lanka', () => {
  assert.deepEqual(ALL_PROJECTS.mh1.location, { country: 'Sri Lanka', iso: 'lk', city: 'Colombo', lat: 6.9271, lon: 79.8612 });
  const lk = globeProjects.find((c) => c.iso === 'lk');
  assert.ok(lk, 'Sri Lanka is on the globe');
  assert.deepEqual([lk.lat, lk.lon], [6.9271, 79.8612]); // the pin is on Colombo
  assert.deepEqual(lk.projects.map((p) => p.id), ['mh1']);
  assert.equal(lk.projects[0].link, '/projects/mh1');
  assert.ok(lk.projects[0].heroImage.endsWith('assets/projects/mh1/images/render1.jpg'));
  assert.equal(getSortedProjects('Sri Lanka')[0].id, 'mh1'); // first in the polaroid strip when you open Sri Lanka
});

test('the Colombo pin is on Sri Lanka (not in the sea), and the globe country exists for it', () => {
  const lk = world.find((c) => c.iso === 'lk');
  assert.ok(lk && lk.name === 'Sri Lanka');
  const hit = findCountryAt(world, 79.8612, 6.9271);
  // Colombo is on the coast: allow the 50m coastline to be a hair off, but it must be Sri Lanka or within ~0.1° of it.
  if (hit) assert.equal(hit.iso, 'lk');
  else {
    const near = [[0.1, 0], [-0.1, 0], [0, 0.1], [0, -0.1], [0.1, 0.1], [-0.1, -0.1]].some(([dx, dy]) => findCountryAt(world, 79.8612 + dx, 6.9271 + dy)?.iso === 'lk');
    assert.ok(near, 'Colombo is more than ~0.1° from Sri Lanka in the country data');
  }
});

test('the placeholder globe countries are unchanged', () => {
  const placeholders = ['au', 'cn', 'us', 'gb', 'jp', 'br', 'de', 'za'];
  assert.deepEqual(globeProjects.map((c) => c.iso), [...placeholders, 'lk']);
  const au = globeProjects.find((c) => c.iso === 'au');
  assert.deepEqual([au.lat, au.lon], [-25.27, 133.78]);
  assert.equal(au.projects.length, 3);
});
