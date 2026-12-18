// src/globe/placement.js
//
// Puts REAL projects on the globe. A project in src/constants/projectsData.js that has a `location`
//
//   location: { country: 'Sri Lanka', iso: 'lk', city: 'Colombo', lat: 6.9271, lon: 79.8612 }
//
// gets a polaroid on the globe (under its country), and its country's pin is planted at those coordinates, so the
// pin sits on the city, not in the middle of the country. A project with no `location` simply is not on the globe.
// Pure (no React, no DOM): unit-tested in Node.

/** One polaroid-strip card for a located project (the same shape the placeholder work uses). */
export function placedCard(project, { title, cover, link, pinColor = '#4ECDC4' }) {
  const { country, city } = project.location;
  return { id: project.id, title: title(project), country, city, heroImage: cover(project), link: link(project.id), pinColor };
}

/** Cards for every project that has a `location`. */
export const placedCards = (projects, helpers) => projects.filter((p) => p.location).map((p) => placedCard(p, helpers));

/**
 * The globe's countries: `base` (country, iso, lat, lon), plus any country a located project is in. A country's
 * pin goes to the first located project in it (its city), else stays where `base` has it.
 * @returns {{country: string, iso: string, lat: number, lon: number}[]}
 */
export function mergeCountries(base, projects) {
  const out = base.map((c) => ({ ...c }));
  const pinned = new Set();
  for (const { location: loc } of projects) {
    if (!loc) continue;
    const existing = out.find((c) => c.country === loc.country);
    if (!existing) {
      out.push({ country: loc.country, iso: loc.iso, lat: loc.lat, lon: loc.lon });
      pinned.add(loc.country);
    } else if (!pinned.has(loc.country)) {
      existing.lat = loc.lat;
      existing.lon = loc.lon;
      pinned.add(loc.country);
    }
  }
  return out;
}

/** What is wrong with a `location`, as a list of messages (empty when it is fine). */
export function locationProblems(loc) {
  if (!loc || typeof loc !== 'object') return ['location must be an object'];
  const problems = [];
  if (!loc.country || typeof loc.country !== 'string') problems.push('country (e.g. "Sri Lanka") is required');
  if (!/^[a-z]{2}$/.test(loc.iso ?? '')) problems.push('iso must be a lower-case 2-letter code (e.g. "lk")');
  if (!(Number.isFinite(loc.lat) && Math.abs(loc.lat) <= 90)) problems.push('lat must be a number from -90 to 90');
  if (!(Number.isFinite(loc.lon) && Math.abs(loc.lon) <= 180)) problems.push('lon must be a number from -180 to 180');
  return problems;
}
