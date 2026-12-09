// src/globe/constants.js — sizes shared by the globe pieces.
export const GLOBE_RADIUS = 2; // geometry radius of the globe sphere
export const GROUP_SCALE = 0.8; // the globe group is scaled by this, so the world radius is 1.6
export const WORLD_RADIUS = GLOBE_RADIUS * GROUP_SCALE;
export const GLOBE_FOV = 50; // degrees, vertical
export const BASE_SILHOUETTE = 0.4; // globe radius as a fraction of half the screen height once you have flown in to Earth
export const GALAXY_SILHOUETTE = 0.13; // …and as first seen, from far away among the planets and constellations
