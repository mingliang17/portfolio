// src/components/home/Starfield.jsx
//
// The ambient stars: thousands of tiny points scattered through the space the camera travels. They are what makes a
// flight feel like a flight: as the camera moves they stream past with real parallax, and at speed each one is
// stretched into a streak along the direction of travel (the same star, drawn again with its tail trailing back
// along where the camera has just been).
//
// They are not selectable, so they are not fixed: the whole field turns slowly round a point behind Earth (the same
// clock as the planets and the constellations without work), and stars drift off the edges of the screen.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Quaternion, ShaderMaterial, Vector3 } from 'three';

const CENTER = [0, 0, -40]; // the field turns about the vertical axis through here
const FIELD_SPIN = 0.012; // rad/s
const TRAIL_SECONDS = 0.09; // how far back along its path a streak reaches, in seconds of camera travel

// Two layers: a dense one around the routes the camera flies, and a sparse far one for depth.
const LAYERS = [
  { n: 4200, x: 90, y: 55, z0: -45, z1: 85 }, // positions relative to CENTER
  { n: 2600, x: 280, y: 170, z0: -280, z1: 30 },
];

/** Small deterministic PRNG, so the sky is the same every visit. */
const mulberry32 = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const COMMON = /* glsl */ `
  attribute float aSize;   // 0.3 … 1.2: brighter and bigger
  attribute float aTint;   // 0 cool white … 1 warm
  attribute float aPhase;
  uniform float uPx;
  uniform float uTime;
  varying float vAlpha;
  varying vec3 vColor;
  float twinkle() { return 0.86 + 0.14 * sin(uTime * 1.3 + aPhase); }
  vec3 tint() { return mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.9, 0.74), aTint); }
`;

const POINT_VERT = /* glsl */ `${COMMON}
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float z = -mv.z;
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(uPx * (1.0 + aSize * (20.0 / max(z, 6.0))), uPx, 6.0 * uPx);
    vAlpha = (0.3 + 0.55 * aSize) * twinkle() * smoothstep(1.5, 6.0, z);
    vColor = tint();
  }
`;
const POINT_FRAG = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(vColor, a * a * vAlpha);
  }
`;

const STREAK_VERT = /* glsl */ `${COMMON}
  attribute float aEnd;    // 0 at the star, 1 at the tail
  uniform vec3 uTrail;     // view-space vector from a star to its tail
  uniform float uWarp;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float z = -mv.z;
    mv.xyz += uTrail * aEnd;
    mv.z = min(mv.z, -0.2); // never let a tail swing round behind the camera
    gl_Position = projectionMatrix * mv;
    vAlpha = (1.0 - aEnd) * uWarp * (0.25 + 0.5 * aSize) * smoothstep(1.5, 6.0, z);
    vColor = tint();
  }
`;
const STREAK_FRAG = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;
  void main() { gl_FragColor = vec4(vColor, vAlpha); }
`;

const makeStars = () => {
  const rand = mulberry32(20260601);
  const total = LAYERS.reduce((s, l) => s + l.n, 0);
  const pos = new Float32Array(total * 3);
  const size = new Float32Array(total);
  const tint = new Float32Array(total);
  const phase = new Float32Array(total);
  let i = 0;
  for (const l of LAYERS) {
    for (let k = 0; k < l.n; k++, i++) {
      pos[i * 3] = (rand() * 2 - 1) * l.x;
      pos[i * 3 + 1] = (rand() * 2 - 1) * l.y;
      pos[i * 3 + 2] = l.z0 + rand() * (l.z1 - l.z0);
      size[i] = 0.3 + 0.9 * Math.pow(rand(), 3); // mostly faint, a few bright
      tint[i] = rand() < 0.25 ? 0.6 + rand() * 0.4 : rand() * 0.35;
      phase[i] = rand() * 6.283;
    }
  }
  return { pos, size, tint, phase, total };
};

const Starfield = ({ orbitRef, rigRef, viewRef, reducedMotion }) => {
  const gl = useThree((s) => s.gl);
  const groupRef = useRef();
  const streaksRef = useRef();
  const trail = useMemo(() => new Vector3(), []);
  const camInverse = useMemo(() => new Quaternion(), []);

  const { pointGeo, streakGeo, pointMat, streakMat } = useMemo(() => {
    const s = makeStars();
    const pointGeo = new BufferGeometry();
    pointGeo.setAttribute('position', new Float32BufferAttribute(s.pos, 3));
    pointGeo.setAttribute('aSize', new Float32BufferAttribute(s.size, 1));
    pointGeo.setAttribute('aTint', new Float32BufferAttribute(s.tint, 1));
    pointGeo.setAttribute('aPhase', new Float32BufferAttribute(s.phase, 1));

    // Each star twice: once at the star (aEnd 0), once for its tail (aEnd 1).
    const sp = new Float32Array(s.total * 6);
    const ss = new Float32Array(s.total * 2);
    const st = new Float32Array(s.total * 2);
    const sph = new Float32Array(s.total * 2);
    const se = new Float32Array(s.total * 2);
    for (let i = 0; i < s.total; i++) {
      for (let e = 0; e < 2; e++) {
        const o = i * 2 + e;
        sp.set(s.pos.subarray(i * 3, i * 3 + 3), o * 3);
        ss[o] = s.size[i];
        st[o] = s.tint[i];
        sph[o] = s.phase[i];
        se[o] = e;
      }
    }
    const streakGeo = new BufferGeometry();
    streakGeo.setAttribute('position', new Float32BufferAttribute(sp, 3));
    streakGeo.setAttribute('aSize', new Float32BufferAttribute(ss, 1));
    streakGeo.setAttribute('aTint', new Float32BufferAttribute(st, 1));
    streakGeo.setAttribute('aPhase', new Float32BufferAttribute(sph, 1));
    streakGeo.setAttribute('aEnd', new Float32BufferAttribute(se, 1));

    const base = { transparent: true, depthWrite: false, blending: AdditiveBlending };
    const shared = () => ({ uPx: { value: gl.getPixelRatio() }, uTime: { value: 0 } });
    return {
      pointGeo,
      streakGeo,
      pointMat: new ShaderMaterial({ ...base, vertexShader: POINT_VERT, fragmentShader: POINT_FRAG, uniforms: shared() }),
      streakMat: new ShaderMaterial({ ...base, vertexShader: STREAK_VERT, fragmentShader: STREAK_FRAG, uniforms: { ...shared(), uTrail: { value: trail }, uWarp: { value: 0 } } }),
    };
  }, [gl, trail]);

  useEffect(() => () => { pointGeo.dispose(); streakGeo.dispose(); pointMat.dispose(); streakMat.dispose(); }, [pointGeo, streakGeo, pointMat, streakMat]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    pointMat.uniforms.uTime.value = t;
    if (groupRef.current) groupRef.current.rotation.y = orbitRef.current.t * FIELD_SPIN; // the field orbits (slowly, and pauses with the rest)

    // Streaks: along the camera's velocity, in view space. Only while it is really moving.
    const warp = reducedMotion ? 0 : viewRef.current.warp;
    const streaks = streaksRef.current;
    if (!streaks) return;
    streaks.visible = warp > 0.02;
    if (!streaks.visible) return;
    const [vx, vy, vz] = rigRef.current.vel;
    camInverse.copy(state.camera.quaternion).invert();
    trail.set(vx, vy, vz).applyQuaternion(camInverse).multiplyScalar(TRAIL_SECONDS);
    streakMat.uniforms.uWarp.value = warp;
    streakMat.uniforms.uTime.value = t;
  });

  return (
    <group ref={groupRef} position={CENTER}>
      <points geometry={pointGeo} material={pointMat} frustumCulled={false} renderOrder={-10} />
      <lineSegments ref={streaksRef} geometry={streakGeo} material={streakMat} frustumCulled={false} renderOrder={-9} visible={false} />
    </group>
  );
};

export default Starfield;
