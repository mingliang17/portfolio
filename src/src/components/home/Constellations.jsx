// src/components/home/Constellations.jsx
//
// The constellations scattered through the galaxy. Each lies flat (facing the starting camera) in 3D space and is:
//   - stars: soft round points that glow (additive), a little brighter for brighter stars, gently twinkling
//   - lines: thin, glowing links between stars
//   - a faint halo of light around the whole figure
//   - an invisible hit disc, so it can be hovered and clicked
// Those with projects / snaps glow warm, STAY WHERE THEY ARE, and can be opened (the camera flies to them). The
// others glow cool, ORBIT, and can only be hovered; they drift across the screen and off it.
//
// Where each one is comes from src/globe/galaxy.js (constellationAnchors); the shapes from src/constants/constellations.js.

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, LineBasicMaterial, MeshBasicMaterial, ShaderMaterial, Vector3 } from 'three';
import { uiState } from '@/globe/uiState.js';
import { anchorPoint, nearFade } from '@/globe/galaxy.js';
import { getGlowTexture } from './glow.js';
import { setHittable } from './hit.js';

const STAR_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  uniform float uPx;
  uniform float uBoost;
  uniform float uTime;
  varying float vTwinkle;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    vTwinkle = 0.86 + 0.14 * sin(uTime * 1.4 + aPhase);
    gl_PointSize = (22.0 + aSize * 24.0) * uPx * uBoost * vTwinkle;
  }
`;
const STAR_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  varying float vTwinkle;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float core = smoothstep(0.1, 0.0, d);          // the bright point
    float halo = exp(-d * d * 24.0) * 0.55;         // the light around it
    gl_FragColor = vec4(uColor, clamp(core + halo, 0.0, 1.0) * uAlpha * vTwinkle);
  }
`;

const WARM = new Color('#ffe3a8');
const COOL = new Color('#b4cdff');
const GOLD = new Color('#fff1c2');
const HALO_WARM = new Color('#ffc766');
const HALO_COOL = new Color('#6f9bff');
const _c = new Color();
const _p = new Vector3();

/** Largest distance of a star from the figure's centre, in the figure's own units. */
const localRadius = (c) => c.stars.reduce((m, s) => Math.max(m, Math.hypot(s[0], s[1])), 0.001);

const Constellation = ({ entry, anchor, orbitRef, viewRef, hovered, selected, onHover, onSelect }) => {
  const hasContent = anchor.selectable;
  const groupRef = useRef();
  const hitRef = useRef();
  const gl = useThree((s) => s.gl);
  const lr = useMemo(() => localRadius(entry), [entry]);
  const motion = useRef({ h: 0, s: 0 });
  const scale = anchor.radius / lr;

  const { starGeo, lineGeo, starMat, lineMat, glowMat } = useMemo(() => {
    const n = entry.stars.length;
    const pos = new Float32Array(n * 3);
    const size = new Float32Array(n);
    const phase = new Float32Array(n);
    entry.stars.forEach((s, i) => {
      pos.set([s[0], s[1], 0], i * 3);
      size[i] = s[2];
      phase[i] = i * 1.7 + entry.id.length;
    });
    const starGeo = new BufferGeometry();
    starGeo.setAttribute('position', new Float32BufferAttribute(pos, 3));
    starGeo.setAttribute('aSize', new Float32BufferAttribute(size, 1));
    starGeo.setAttribute('aPhase', new Float32BufferAttribute(phase, 1));

    const seg = [];
    for (const [a, b] of entry.lines) seg.push(entry.stars[a][0], entry.stars[a][1], 0, entry.stars[b][0], entry.stars[b][1], 0);
    const lineGeo = new BufferGeometry();
    lineGeo.setAttribute('position', new Float32BufferAttribute(seg, 3));

    return {
      starGeo,
      lineGeo,
      starMat: new ShaderMaterial({
        vertexShader: STAR_VERT,
        fragmentShader: STAR_FRAG,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uColor: { value: new Color() }, uBoost: { value: 1 }, uAlpha: { value: 1 }, uPx: { value: gl.getPixelRatio() }, uTime: { value: 0 } },
      }),
      lineMat: new LineBasicMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending }),
      glowMat: new MeshBasicMaterial({ map: getGlowTexture(), transparent: true, depthWrite: false, blending: AdditiveBlending }),
    };
  }, [entry, gl]);

  useEffect(() => () => { starGeo.dispose(); lineGeo.dispose(); starMat.dispose(); lineMat.dispose(); glowMat.dispose(); }, [starGeo, lineGeo, starMat, lineMat, glowMat]);

  useFrame((state, delta) => {
    // Where it is: fixed if it has work, else somewhere on its orbit. Fades out as the camera comes close, and
    // while a country is open.
    const g = groupRef.current;
    _p.set(...anchorPoint(anchor, orbitRef.current.t));
    g.position.copy(_p);
    const dist = state.camera.position.distanceTo(_p);
    const fade = (selected ? 1 : nearFade(dist, 12, 26)) * (1 - viewRef.current.focus); // the one you flew to never fades
    g.visible = fade > 0.01;
    setHittable(hitRef.current, fade > 0.5);
    if (!g.visible) return;

    const m = motion.current;
    const k = 1 - Math.exp(-Math.min(delta, 0.05) * 6);
    m.h += ((hovered ? 1 : 0) - m.h) * k;
    m.s += ((selected ? 1 : 0) - m.s) * k;
    const lift = Math.max(m.h * 0.6, m.s);

    _c.copy(hasContent ? WARM : COOL).lerp(GOLD, lift);
    starMat.uniforms.uColor.value.copy(_c);
    // The stars' size in pixels follows how big the figure looks (a far-off orbiter is a small figure of small stars).
    const figurePx = (anchor.radius / (dist * Math.tan((state.camera.fov * Math.PI) / 360))) * (state.size.height / 2);
    const sizeScale = Math.min(1.15, Math.max(0.4, figurePx / 80));
    starMat.uniforms.uBoost.value = ((hasContent ? 1.08 : 0.95) + 0.3 * m.h + 0.45 * m.s) * sizeScale;
    starMat.uniforms.uAlpha.value = ((hasContent ? 0.95 : 0.7) + 0.25 * lift) * fade;
    starMat.uniforms.uTime.value = state.clock.elapsedTime;

    lineMat.color.copy(_c);
    lineMat.opacity = ((hasContent ? 0.5 : 0.3) + 0.3 * m.h + 0.3 * m.s) * fade;

    glowMat.color.copy(hasContent ? HALO_WARM : HALO_COOL).lerp(GOLD, m.s * 0.5);
    glowMat.opacity = ((hasContent ? 0.2 : 0.11) + 0.2 * m.h + 0.25 * m.s) * fade;
  });

  return (
    <group ref={groupRef} visible={false}>
      <group scale={scale}>
        <mesh material={glowMat} renderOrder={-2}>
          <planeGeometry args={[lr * 3.6, lr * 3.6]} />
        </mesh>
        <lineSegments geometry={lineGeo} material={lineMat} frustumCulled={false} />
        <points geometry={starGeo} material={starMat} frustumCulled={false} />
        {/* The invisible hit disc. */}
        <mesh
          ref={hitRef}
          onPointerOver={(e) => { e.stopPropagation(); onHover(entry.key); }}
          onPointerOut={(e) => { e.stopPropagation(); onHover(null); }}
          onClick={(e) => {
            e.stopPropagation();
            if (uiState.cardHover || e.delta > 6 || uiState.dragMoved > 6) return;
            onSelect(entry);
          }}
        >
          <circleGeometry args={[lr * 1.2, 28]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>
    </group>
  );
};

/**
 * @param {{entries: object[], anchors: object[], orbitRef: {current:{t:number}}, viewRef: {current:{focus:number}},
 *          hoverKey: string|null, selectedKey: string|null, onHover: Function, onSelect: Function}} props
 *   `anchors[i]` places `entries[i]` (see constellationAnchors in src/globe/galaxy.js).
 */
const Constellations = ({ entries, anchors, orbitRef, viewRef, hoverKey, selectedKey, onHover, onSelect }) => (
  <>
    {anchors.map((anchor, i) => (
      <Constellation
        key={anchor.key}
        entry={entries[i]}
        anchor={anchor}
        orbitRef={orbitRef}
        viewRef={viewRef}
        hovered={hoverKey === anchor.key}
        selected={selectedKey === anchor.key}
        onHover={onHover}
        onSelect={onSelect}
      />
    ))}
  </>
);

export default Constellations;
