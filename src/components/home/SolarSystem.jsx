// src/components/home/SolarSystem.jsx
//
// The Sun and the other planets (Earth is the globe itself, see Earth.jsx). Everything here orbits the Sun on the
// clock Earth.jsx keeps (`orbitRef`), so it drifts across the screen and out of it: none of it can be opened.
// Hover one to see what it is. Data is in src/constants/planets.js; orbits are worked out in src/globe/galaxy.js.
//
// Planets are shaded by hand (no textures to load): bands of two colours with a little turbulence, lit from the
// direction of the Sun with a soft terminator, and a thin atmosphere-coloured rim. Saturn has rings.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, LineBasicMaterial, Vector3, ShaderMaterial } from 'three';
import { SUN, planetOrbits, earthOrbit, orbitPoint, nearFade } from '@/globe/galaxy.js';
import { getGlowTexture } from './glow.js';
import { setHittable } from './hit.js';

const NOISE = /* glsl */ `
  float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise3(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
`;

const PLANET_VERT = /* glsl */ `
  varying vec3 vObj;
  varying vec3 vWorldNormal;
  varying vec3 vToCamera;
  void main() {
    vObj = normalize(position);
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vec4 world = modelMatrix * vec4(position, 1.0);
    vToCamera = normalize(cameraPosition - world.xyz);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const PLANET_FRAG = /* glsl */ `
  ${NOISE}
  uniform vec3 uLight;      // colour at the light end of the bands
  uniform vec3 uDark;
  uniform vec3 uRim;
  uniform vec3 uSunDir;     // world space, towards the Sun
  uniform float uBands;
  uniform float uTurbulence;
  uniform float uSpin;      // radians turned so far
  uniform float uAlpha;
  varying vec3 vObj;
  varying vec3 vWorldNormal;
  varying vec3 vToCamera;
  void main() {
    // Turn the surface about its axis (rotating the lookup, not the sphere, keeps the lighting steady).
    float c = cos(uSpin); float s = sin(uSpin);
    vec3 p = vec3(c * vObj.x + s * vObj.z, vObj.y, -s * vObj.x + c * vObj.z);
    float n = noise3(p * 5.0) * 0.6 + noise3(p * 13.0) * 0.4;
    float band = uBands > 0.0 ? 0.5 + 0.5 * sin(p.y * uBands * 3.14159 + (n - 0.5) * uTurbulence * 6.0) : 0.5;
    vec3 base = mix(uDark, uLight, clamp(mix(n, band, step(0.5, uBands)) * 0.85 + n * 0.15, 0.0, 1.0));
    vec3 N = normalize(vWorldNormal);
    float lit = clamp(dot(N, uSunDir) * 0.85 + 0.15, 0.0, 1.0);
    float rim = pow(1.0 - clamp(dot(N, normalize(vToCamera)), 0.0, 1.0), 3.0);
    vec3 col = base * (0.07 + 0.93 * lit) + uRim * rim * (0.15 + 0.85 * lit) * 0.7;
    gl_FragColor = vec4(col, uAlpha);
  }
`;

const RING_VERT = /* glsl */ `
  varying vec2 vLocal;
  void main() { vLocal = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const RING_FRAG = /* glsl */ `
  uniform float uInner; uniform float uOuter; uniform vec3 uTint; uniform float uAlpha;
  varying vec2 vLocal;
  void main() {
    float t = clamp((length(vLocal) - uInner) / (uOuter - uInner), 0.0, 1.0);
    float bands = 0.55 + 0.25 * sin(t * 38.0) + 0.2 * sin(t * 97.0 + 1.3);
    float gap = smoothstep(0.58, 0.6, t) * (1.0 - smoothstep(0.64, 0.66, t)); // the Cassini division
    float edge = smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.94, 1.0, t));
    gl_FragColor = vec4(uTint * (0.75 + 0.25 * bands), bands * (1.0 - 0.9 * gap) * edge * 0.85 * uAlpha);
  }
`;

const makePlanetMaterial = (p) =>
  new ShaderMaterial({
    vertexShader: PLANET_VERT,
    fragmentShader: PLANET_FRAG,
    transparent: true,
    uniforms: {
      uLight: { value: new Color(p.colors[0]) },
      uDark: { value: new Color(p.colors[1]) },
      uRim: { value: new Color(p.rim) },
      uSunDir: { value: new Vector3(1, 0, 0) },
      uBands: { value: p.bands },
      uTurbulence: { value: p.turbulence },
      uSpin: { value: 0 },
      uAlpha: { value: 1 },
    },
  });

// The camera should never fly into a planet: fade out anything the camera is close to.
const fadeOf = (camera, pos, view) => nearFade(camera.position.distanceTo(pos), 7, 18) * (1 - view.focus);

// ── One planet (`planet` is an entry of planetOrbits: its look and its orbit) ──────────────────────
const Planet = ({ planet, orbitRef, viewRef, onHover }) => {
  const groupRef = useRef();
  const hitRef = useRef();
  const material = useMemo(() => makePlanetMaterial(planet), [planet]);
  const ringMaterial = useMemo(
    () => planet.ring && new ShaderMaterial({
      vertexShader: RING_VERT,
      fragmentShader: RING_FRAG,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      uniforms: { uInner: { value: planet.ring.inner * planet.radius }, uOuter: { value: planet.ring.outer * planet.radius }, uTint: { value: new Color(planet.colors[0]) }, uAlpha: { value: 1 } },
    }),
    [planet],
  );
  const pos = useMemo(() => new Vector3(), []);
  const sun = useMemo(() => new Vector3(...SUN.pos), []);

  useEffect(() => () => { material.dispose(); ringMaterial?.dispose(); }, [material, ringMaterial]);

  useFrame((state) => {
    const g = groupRef.current;
    if (!g) return;
    pos.set(...orbitPoint(planet, orbitRef.current.t));
    g.position.copy(pos);
    const fade = fadeOf(state.camera, pos, viewRef.current);
    g.visible = fade > 0.01;
    setHittable(hitRef.current, fade > 0.5);
    if (!g.visible) return;
    const u = material.uniforms;
    u.uAlpha.value = fade;
    u.uSpin.value = planet.spin * orbitRef.current.t;
    u.uSunDir.value.subVectors(sun, pos).normalize();
    if (ringMaterial) ringMaterial.uniforms.uAlpha.value = fade;
  });

  return (
    <group ref={groupRef}>
      <mesh material={material}>
        <sphereGeometry args={[planet.radius, 48, 32]} />
      </mesh>
      {planet.ring && (
        <group rotation={[0, 0, planet.ring.tilt]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} material={ringMaterial}>
            <ringGeometry args={[planet.ring.inner * planet.radius, planet.ring.outer * planet.radius, 96, 1]} />
          </mesh>
        </group>
      )}
      <mesh
        ref={hitRef}
        onPointerOver={(e) => { e.stopPropagation(); onHover(planet); }}
        onPointerOut={(e) => { e.stopPropagation(); onHover(null); }}
      >
        <sphereGeometry args={[Math.max(planet.radius * (planet.ring ? 2.4 : 1.5), 1.2), 12, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
};

// ── The Sun: a bright disc with two soft glows (billboards, so they always face the camera) ──────
const Sun = ({ viewRef, onHover }) => {
  const groupRef = useRef();
  const discRef = useRef();
  const glowRef = useRef();
  const haloRef = useRef();
  const hitRef = useRef();
  const pos = useMemo(() => new Vector3(...SUN.pos), []);
  const map = useMemo(() => getGlowTexture(), []);

  useFrame((state) => {
    const fade = fadeOf(state.camera, pos, viewRef.current);
    if (groupRef.current) groupRef.current.visible = fade > 0.01;
    setHittable(hitRef.current, fade > 0.5);
    if (discRef.current) discRef.current.opacity = fade;
    if (glowRef.current) glowRef.current.opacity = 0.9 * fade;
    if (haloRef.current) haloRef.current.opacity = 0.35 * fade;
  });

  return (
    <group ref={groupRef} position={SUN.pos}>
      <mesh>
        <sphereGeometry args={[SUN.radius, 48, 32]} />
        <meshBasicMaterial ref={discRef} color={SUN.color} transparent toneMapped={false} />
      </mesh>
      <sprite scale={[SUN.radius * 6, SUN.radius * 6, 1]} raycast={() => null}>
        <spriteMaterial ref={glowRef} map={map} color={SUN.glow} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </sprite>
      <sprite scale={[SUN.radius * 13, SUN.radius * 13, 1]} raycast={() => null}>
        <spriteMaterial ref={haloRef} map={map} color={SUN.glow} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </sprite>
      <mesh
        ref={hitRef}
        onPointerOver={(e) => { e.stopPropagation(); onHover(SUN); }}
        onPointerOut={(e) => { e.stopPropagation(); onHover(null); }}
      >
        <sphereGeometry args={[SUN.radius * 1.5, 12, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
};

// ── Orbit lines: a faint ring for each planet (and Earth's, through the globe) ────────────────────
const SEGMENTS = 192;
const OrbitLines = ({ viewRef }) => {
  const material = useMemo(() => new LineBasicMaterial({ color: '#9db8e8', transparent: true, opacity: 0.11, depthWrite: false, blending: AdditiveBlending }), []);
  const geometries = useMemo(
    () => [earthOrbit, ...planetOrbits].map((o) => {
      const pts = [];
      for (let i = 0; i < SEGMENTS; i++) pts.push(...orbitPoint({ ...o, omega: 0, phase: (i / SEGMENTS) * Math.PI * 2 }, 0));
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(pts, 3));
      return g;
    }),
    [],
  );
  useEffect(() => () => { geometries.forEach((g) => g.dispose()); material.dispose(); }, [geometries, material]);
  useFrame(() => { material.opacity = 0.11 * (1 - viewRef.current.focus); });
  return (
    <group>
      {geometries.map((g, i) => <lineLoop key={i} geometry={g} material={material} frustumCulled={false} raycast={() => null} />)}
    </group>
  );
};

/**
 * @param {{orbitRef: {current:{t:number}}, viewRef: {current:{focus:number}}, onHover: (body: {id:string,name:string}|null) => void}} props
 */
const SolarSystem = ({ orbitRef, viewRef, onHover }) => (
  <>
    <OrbitLines viewRef={viewRef} />
    <Sun viewRef={viewRef} onHover={onHover} />
    {planetOrbits.map((p) => <Planet key={p.id} planet={p} orbitRef={orbitRef} viewRef={viewRef} onHover={onHover} />)}
  </>
);

export default SolarSystem;
