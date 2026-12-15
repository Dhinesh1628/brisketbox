/* eslint-disable react/no-unknown-property -- three.js element props (args, attach, ...) */
import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { fishMaterial, makeFishSteak, makeMutton, muttonMaterial } from './foodGeometry';
import { LOGO_POINTS, LOGO_POINT_COUNT } from './logoPoints';
import { chickenMaterial, makeDrumstick, makeThigh, skinBumpTexture } from './chickenGeometry';
import { useFrame, useLogoTexture } from './r3f';

// The insulated delivery box, built from simple shapes so it stays light on phones:
// about 15 rounded boxes, 26 mist puffs and 70 ice specks. `t` below is seconds since the intro began.

import { SCENE_COLOR } from './colors';
export { SCENE_COLOR };
const RED = '#E31845';

// Size of the box: width, height of the body, depth.
const W = 2.2, H = 1.3, D = 1.5, WALL = 0.14, FOAM = 0.09;

const ease = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));
const out = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;
const span = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const rand = (seed: number) => { const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

const slab = (w: number, h: number, d: number, r = 0.05) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.2, h / 2.2, d / 2.2));

/** A soft round blob, used for mist, ice specks and the red glow. No canvas needed, so it works on phones. */
function blobTexture(hard: number) {
  const size = 64, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - size / 2 + 0.5, y - size / 2 + 0.5) / (size / 2);
      const a = Math.max(0, 1 - d) ** hard;
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(a * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

// Chicken pieces thrown out of the opened box, which then fly together and turn into the logo.
const PIECES = 12;
const THROW_AT = 1.8;       // first piece leaves the box
const GRAVITY = -4.2;       // gentle, so the pieces float up and turn slowly
const BURST = 3.2;          // the airborne chicken bursts into particles...
const STREAM = 0.7;         // ...which each take this long to stream into the letters of the logo
const DUST_FADE = [4.15, 4.45]; // the particles give way to the real logo
export interface LogoRect { cx: number; cy: number; w: number }  // where the logo sits on screen, as fractions of the screen

const MIST = 26;
const ICE = 70;

/** `hold` keeps the opened box on screen with mist that keeps rising (used on the onboarding cold-chain screen). */
export function BoxScene({ aspect, onReady, hold = false, logoRect }: { aspect: number; onReady: () => void; hold?: boolean; logoRect?: LogoRect }) {
  const clock = useRef<number | null>(null);
  const logo = useLogoTexture() as THREE.Texture;
  const lid = useRef<THREE.Group>(null);
  const box = useRef<THREE.Group>(null);
  const glow = useRef<THREE.MeshBasicMaterial>(null);
  const redLight = useRef<THREE.PointLight>(null);
  const keyLight = useRef<THREE.SpotLight>(null);
  const coldLight = useRef<THREE.PointLight>(null);
  const iceMat = useRef<THREE.PointsMaterial>(null);
  const ice = useRef<THREE.Points>(null);
  const mist = useRef<THREE.Group>(null);
  const told = useRef(false);
  const dust = useRef<THREE.Points>(null);
  const dustMat = useRef<THREE.PointsMaterial>(null);
  const scrim = useRef<THREE.Mesh>(null);
  const scrimMat = useRef<THREE.MeshBasicMaterial>(null);
  const basis = useMemo(() => ({ right: new THREE.Vector3(), up: new THREE.Vector3(), back: new THREE.Vector3(), centre: new THREE.Vector3() }), []);

  const soft = useMemo(() => blobTexture(1.6), []);
  const dot = useMemo(() => blobTexture(0.7), []);
  const g = useMemo(() => ({
    wallSide: slab(WALL, H, D), wallEnd: slab(W, H, WALL), floor: slab(W, WALL, D),
    foamSide: slab(FOAM, H - WALL, D - 2 * WALL - 0.02, 0.03), foamEnd: slab(W - 2 * WALL - 0.02, H - WALL, FOAM, 0.03),
    foamFloor: slab(W - 2 * WALL - 0.02, FOAM, D - 2 * WALL - 0.02, 0.03),
    lidTop: slab(W + 0.06, 0.2, D + 0.06, 0.08), lidFoam: slab(W - 2 * WALL, 0.14, D - 2 * WALL, 0.03),
    band: slab(0.16, 0.215, D + 0.075, 0.03), handle: slab(0.07, 0.14, 0.5, 0.03),
    pack: slab(0.62, 0.17, 0.46, 0.05), hinge: new THREE.CylinderGeometry(0.05, 0.05, 0.22, 10),
    drumA: makeDrumstick(1), drumB: makeDrumstick(7), thighA: makeThigh(3), thighB: makeThigh(11),
    muttonA: makeMutton(2), muttonB: makeMutton(9), muttonC: makeMutton(17), fishA: makeFishSteak(4), fishB: makeFishSteak(13),
  }), []);
  const bump = useMemo(() => skinBumpTexture(), []);
  const mat = useMemo(() => ({
    shell: new THREE.MeshStandardMaterial({ color: '#2A2D33', roughness: 0.82, metalness: 0.04 }),
    foam: new THREE.MeshStandardMaterial({ color: '#C6CDD4', roughness: 0.95 }),
    lidUnder: new THREE.MeshStandardMaterial({ color: '#8C959E', roughness: 0.95 }),
    red: new THREE.MeshStandardMaterial({ color: RED, roughness: 0.55, metalness: 0.05, emissive: RED, emissiveIntensity: 0.12 }),
    pack: new THREE.MeshStandardMaterial({ color: '#8E1230', roughness: 0.35 }),
    metal: new THREE.MeshStandardMaterial({ color: '#8A9099', roughness: 0.4, metalness: 0.8 }),
    chicken: chickenMaterial(bump), mutton: muttonMaterial(bump), fish: fishMaterial(bump),
    logo: new THREE.MeshBasicMaterial({ map: logo, transparent: true, toneMapped: false, depthWrite: false }),
  }), [logo, bump]);

  // Where each mist puff and ice speck starts.
  const puffs = useMemo(() => Array.from({ length: MIST }, (_, i) => ({
    x: (rand(i + 1) - 0.5) * (W - 0.5), z: (rand(i + 50) - 0.5) * (D - 0.4), delay: rand(i + 99) * 0.9,
    drift: (rand(i + 7) - 0.3) * 0.7, size: 0.7 + rand(i + 31) * 0.7,
    sprite: new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: '#EAF6FF', transparent: true, depthWrite: false, opacity: 0 })),
  })), [soft]);
  // Twelve cuts, a mix of chicken, mutton and fish, each thrown on its own slow arc. `tint` is the colour its particles start with.
  const pieces = useMemo(() => {
    const CHICKEN = [0.93, 0.62, 0.55], MUTTON = [0.85, 0.2, 0.2], FISH = [0.98, 0.5, 0.36];
    const kinds = [
      { geo: g.drumA, mat: mat.chicken, tint: CHICKEN, base: 0.82 }, { geo: g.muttonA, mat: mat.mutton, tint: MUTTON, base: 0.85 },
      { geo: g.fishA, mat: mat.fish, tint: FISH, base: 0.8 }, { geo: g.thighA, mat: mat.chicken, tint: CHICKEN, base: 0.82 },
      { geo: g.muttonB, mat: mat.mutton, tint: MUTTON, base: 0.8 }, { geo: g.fishB, mat: mat.fish, tint: FISH, base: 0.78 },
      { geo: g.drumB, mat: mat.chicken, tint: CHICKEN, base: 0.82 }, { geo: g.muttonC, mat: mat.mutton, tint: MUTTON, base: 0.88 },
      { geo: g.fishA, mat: mat.fish, tint: FISH, base: 0.74 }, { geo: g.thighB, mat: mat.chicken, tint: CHICKEN, base: 0.8 },
      { geo: g.muttonA, mat: mat.mutton, tint: MUTTON, base: 0.78 }, { geo: g.fishB, mat: mat.fish, tint: FISH, base: 0.8 },
    ];
    return kinds.map((kind, i) => {
      const grp = new THREE.Group();
      const size = kind.base * (0.88 + rand(i + 61) * 0.24);
      grp.add(new THREE.Mesh(kind.geo, kind.mat));
      grp.scale.setScalar(0);
      return {
        grp, size, tint: kind.tint, delay: THROW_AT + i * 0.075 + rand(i + 71) * 0.05,
        start: new THREE.Vector3((rand(i + 5) - 0.5) * 1.1, H / 2 - 0.05, (rand(i + 13) - 0.5) * 0.5),
        vel: new THREE.Vector3((rand(i + 21) - 0.5) * 2.4, 3.9 + rand(i + 33) * 0.8, 0.2 + rand(i + 43) * 0.8),
        spin: new THREE.Vector3((rand(i + 81) - 0.5) * 4.2, (rand(i + 91) - 0.5) * 4.2, (rand(i + 101) - 0.5) * 4.2),
      };
    });
  }, [g, mat]);
  // The particles the chicken bursts into. Each starts around a piece and ends on a point of the logo (see scripts/make-logo-points.js).
  const cloud = useMemo(() => {
    const n = LOGO_POINT_COUNT;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const start = new Float32Array(n * 3), tint = new Float32Array(n * 3), swirl = new Float32Array(n * 3), delay = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      const p = pieces[k % PIECES];
      const tb = BURST - p.delay;
      const r = 0.07 + rand(k + 301) * 0.12, a = rand(k + 401) * Math.PI * 2, b = (rand(k + 501) - 0.5) * Math.PI;
      start[k * 3] = p.start.x + p.vel.x * tb + Math.cos(a) * Math.cos(b) * r;
      start[k * 3 + 1] = p.start.y + p.vel.y * tb + 0.5 * GRAVITY * tb * tb + Math.sin(b) * r;
      start[k * 3 + 2] = p.start.z + p.vel.z * tb + Math.sin(a) * Math.cos(b) * r;
      tint[k * 3] = p.tint[0]; tint[k * 3 + 1] = p.tint[1]; tint[k * 3 + 2] = p.tint[2];
      swirl[k * 3] = (rand(k + 601) - 0.5) * 1.7; swirl[k * 3 + 1] = (rand(k + 701) - 0.5) * 1.7; swirl[k * 3 + 2] = (rand(k + 801) - 0.5) * 1.2;
      // letters on the left arrive a touch before those on the right, so the word seems to write itself
      delay[k] = rand(k + 901) * 0.2 + (LOGO_POINTS[k * 3] + 0.5) * 0.15;
    }
    return { geo, start, tint, swirl, delay };
  }, [pieces]);
  const iceGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(ICE * 3);
    for (let i = 0; i < ICE; i++) {
      pos[i * 3] = (rand(i + 3) - 0.5) * 7; pos[i * 3 + 1] = (rand(i + 11) - 0.5) * 4.5; pos[i * 3 + 2] = (rand(i + 23) - 0.5) * 6;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return geo;
  }, []);

  useEffect(() => () => {
    Object.values(g).forEach((x) => x.dispose());
    Object.values(mat).forEach((x) => x.dispose());
    puffs.forEach((p) => p.sprite.material.dispose());
    iceGeo.dispose(); cloud.geo.dispose(); soft.dispose(); dot.dispose(); bump.dispose();
  }, [g, mat, puffs, iceGeo, cloud, soft, dot, bump]);

  useFrame((state) => {
    // The clock starts with the first drawn frame, so a slow start never skips the opening.
    if (clock.current === null) clock.current = Date.now();
    const t = (Date.now() - clock.current) / 1000;
    if (!told.current) { told.current = true; onReady(); }

    // The camera moves in and settles, looking slightly down into the box. A narrow phone screen needs it further back.
    // (about 3.4 units must fit across the screen at the end; fov is 32 degrees)
    const endDist = Math.max(5.6, 3.4 / (0.5734 * Math.min(aspect, 1.2))) * (hold ? 1.18 : 1);
    const push = ease(span(t, 0.2, 2.4));
    const dist = endDist * (1.5 - 0.5 * push);
    const cam = state.camera;
    const lift = ease(span(t, 1.5, 3.2)); // the camera rises a little to follow the food up
    cam.position.set((0.9 * (1 - push) + 0.15) * (dist / endDist), dist * (0.27 - 0.02 * push + 0.05 * lift), dist * 0.96);
    cam.lookAt(0, 0.45 + 0.5 * lift, 0);

    if (box.current) {
      const rise = out(span(t, 0, 1.1));
      box.current.position.y = -0.5 * (1 - rise);
      box.current.rotation.y = -0.5 + 0.42 * ease(span(t, 0, 2.8));
      // After the logo lands the box shrinks away.
      const away = hold ? 0 : ease(span(t, 3.9, 4.5));
      box.current.scale.setScalar(1 - 0.35 * away);
    }
    if (lid.current) {
      const open = hold ? ease(span(t, 0.5, 1.7)) : ease(span(t, 1.15, 2.05));
      const settle = Math.sin(span(t, 2.05, 2.6) * Math.PI) * 0.035 * (1 - span(t, 2.05, 2.6));
      lid.current.rotation.x = -(open * 1.95 - settle);
    }

    const lights = ease(span(t, 0.1, 1.2));
    if (keyLight.current) keyLight.current.intensity = 95 * lights;
    if (redLight.current) redLight.current.intensity = 55 * ease(span(t, 0.2, 1.8)) + 18 * ease(span(t, 2.2, 2.8));
    if (coldLight.current) coldLight.current.intensity = 8 * ease(span(t, 1.4, 2.3));
    if (glow.current) glow.current.opacity = 0.5 * ease(span(t, 0.2, 2.0));
    if (iceMat.current) iceMat.current.opacity = 0.85 * ease(span(t, 0.1, 0.9)) * (hold ? 1 : 1 - 0.7 * ease(span(t, 3.9, 4.4)));

    if (ice.current) {
      const pos = ice.current.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < ICE; i++) {
        const y = pos.getY(i) + 0.003 + rand(i) * 0.004;
        pos.setY(i, y > 2.3 ? -2.3 : y);
        pos.setX(i, pos.getX(i) + Math.sin(t * 0.8 + i) * 0.0015);
      }
      pos.needsUpdate = true;
    }

    // The chicken is thrown up and out of the box, tumbling, then every piece flies to the spot where the logo appears.
    if (!hold) {
      const vanish = ease(span(t, BURST, BURST + 0.25));
      pieces.forEach((p) => {
        const tau = t - p.delay;
        if (tau <= 0) { p.grp.scale.setScalar(0); return; }
        p.grp.position.set(p.start.x + p.vel.x * tau, p.start.y + p.vel.y * tau + 0.5 * GRAVITY * tau * tau, p.start.z + p.vel.z * tau);
        p.grp.rotation.set(p.spin.x * tau, p.spin.y * tau, p.spin.z * tau);
        p.grp.scale.setScalar(p.size * out(tau / 0.12) * (1 - vanish));
      });
    }

    // The burst: particles leave the chicken and stream into the letters of the logo, turning from meat pink to white and red.
    if (!hold && logoRect && dust.current && dustMat.current && t > BURST - 0.1) {
      const posAttr = dust.current.geometry.getAttribute('position') as THREE.BufferAttribute;
      const colAttr = dust.current.geometry.getAttribute('color') as THREE.BufferAttribute;
      const cam2 = state.camera as THREE.PerspectiveCamera;
      cam2.updateMatrixWorld();
      cam2.matrixWorld.extractBasis(basis.right, basis.up, basis.back);
      const D = 4, tanH = Math.tan(THREE.MathUtils.degToRad(cam2.fov / 2));
      basis.centre.copy(cam2.position).addScaledVector(basis.back, -D);
      const { right, up, centre } = basis;
      const { start, tint, swirl, delay } = cloud;
      for (let k = 0; k < LOGO_POINT_COUNT; k++) {
        const u = LOGO_POINTS[k * 3], v = LOGO_POINTS[k * 3 + 1], isRed = LOGO_POINTS[k * 3 + 2];
        const nx = (logoRect.cx + u * logoRect.w) * 2 - 1, ny = 1 - (logoRect.cy + v * logoRect.w * aspect) * 2;
        const ox = nx * D * tanH * aspect, oy = ny * D * tanH;
        const tx = centre.x + right.x * ox + up.x * oy, ty = centre.y + right.y * ox + up.y * oy, tz = centre.z + right.z * ox + up.z * oy;
        const e = ease(span(t, BURST + delay[k], BURST + delay[k] + STREAM));
        const arc = Math.sin(e * Math.PI), shimmer = (1 - e) * 0.012 * Math.sin(t * 18 + k);
        posAttr.setXYZ(k,
          start[k * 3] + (tx - start[k * 3]) * e + swirl[k * 3] * arc + shimmer,
          start[k * 3 + 1] + (ty - start[k * 3 + 1]) * e + swirl[k * 3 + 1] * arc + shimmer,
          start[k * 3 + 2] + (tz - start[k * 3 + 2]) * e + swirl[k * 3 + 2] * arc);
        const c = ease(span(e, 0.2, 0.95));
        // from the food's own colour to the logo's white or red
        const tr = isRed ? 0.89 : 1, tg = isRed ? 0.09 : 1, tb2 = isRed ? 0.27 : 1;
        colAttr.setXYZ(k, tint[k * 3] + (tr - tint[k * 3]) * c, tint[k * 3 + 1] + (tg - tint[k * 3 + 1]) * c, tint[k * 3 + 2] + (tb2 - tint[k * 3 + 2]) * c);
      }
      posAttr.needsUpdate = true; colAttr.needsUpdate = true;
      // everything behind the particles, the box included, fades to the empty dark stage the logo forms on
      if (scrim.current && scrimMat.current) {
        scrim.current.position.copy(cam2.position).addScaledVector(basis.back, -(D + 0.6));
        scrim.current.quaternion.copy(cam2.quaternion);
        scrimMat.current.opacity = ease(span(t, BURST, BURST + 0.5));
      }
      dustMat.current.opacity = ease(span(t, BURST - 0.05, BURST + 0.1)) * (1 - ease(span(t, DUST_FADE[0], DUST_FADE[1])));
      dustMat.current.size = (2 + 2.6 * (1 - ease(span(t, BURST, BURST + 0.9)))) * state.gl.getPixelRatio();
    }

    // Cold mist: it climbs out of the opened box, then spills over the front edge and sinks.
    puffs.forEach((p) => {
      const k = hold ? (t < 1.0 + p.delay ? 0 : ((t - 1.0 - p.delay) % 3) / 3) : span(t, 1.5 + p.delay, 3.5 + p.delay);
      const s = p.sprite;
      if (k <= 0) { s.material.opacity = 0; return; }
      const rise = out(k * 1.4);
      s.position.set(p.x + p.drift * k, H / 2 + 0.15 + 1.25 * rise - 0.6 * ease(span(k, 0.55, 1)), p.z + 1.1 * ease(span(k, 0.3, 1)));
      const size = p.size * (0.9 + 1.8 * k);
      s.scale.set(size, size, 1);
      s.material.opacity = 0.55 * Math.sin(Math.min(1, k) * Math.PI) * (hold ? 1 : 1 - ease(span(t, 3.55, 4.05)));
    });
  });

  return (
    <>
      <color attach="background" args={[hold ? '#111318' : SCENE_COLOR]} />
      <hemisphereLight args={['#9FB4C8', '#1B1D22', 0.55]} />
      <spotLight ref={keyLight} position={[2.6, 5.2, 4.2]} angle={0.55} penumbra={0.9} intensity={0} decay={2} />
      <pointLight ref={redLight} position={[-2.2, 1.6, -2.6]} color={RED} intensity={0} decay={2} />
      <pointLight ref={coldLight} position={[0, 0.2, 0]} color="#BFE3FF" intensity={0} decay={2} distance={4} />

      {/* the red glow behind the box */}
      <mesh position={[0, 0.5, -3.2]}>
        <planeGeometry args={[11, 11]} />
        <meshBasicMaterial ref={glow} map={soft} color={RED} transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* a soft contact shadow under the box. (Real shadow maps need render targets, which fail on the phone's GL layer.) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -H / 2 - 0.002, 0.05]}>
        <planeGeometry args={[W * 2.3, D * 2.7]} />
        <meshBasicMaterial map={soft} color="#000000" transparent opacity={0.6} depthWrite={false} />
      </mesh>

      <group ref={box}>
        {/* shell */}
        <mesh geometry={g.floor} material={mat.shell} position={[0, -H / 2 + WALL / 2, 0]} />
        <mesh geometry={g.wallSide} material={mat.shell} position={[-W / 2 + WALL / 2, 0, 0]} />
        <mesh geometry={g.wallSide} material={mat.shell} position={[W / 2 - WALL / 2, 0, 0]} />
        <mesh geometry={g.wallEnd} material={mat.shell} position={[0, 0, D / 2 - WALL / 2]} />
        <mesh geometry={g.wallEnd} material={mat.shell} position={[0, 0, -D / 2 + WALL / 2]} />
        {/* foam lining and the packs inside */}
        <mesh geometry={g.foamFloor} material={mat.foam} position={[0, -H / 2 + WALL + FOAM / 2, 0]} />
        <mesh geometry={g.foamSide} material={mat.foam} position={[-W / 2 + WALL + FOAM / 2, WALL / 2, 0]} />
        <mesh geometry={g.foamSide} material={mat.foam} position={[W / 2 - WALL - FOAM / 2, WALL / 2, 0]} />
        <mesh geometry={g.foamEnd} material={mat.foam} position={[0, WALL / 2, D / 2 - WALL - FOAM / 2]} />
        <mesh geometry={g.foamEnd} material={mat.foam} position={[0, WALL / 2, -D / 2 + WALL + FOAM / 2]} />
        <mesh geometry={g.pack} material={mat.pack} position={[-0.52, -H / 2 + WALL + FOAM + 0.1, 0.1]} rotation={[0, 0.08, 0]} />
        <mesh geometry={g.pack} material={mat.pack} position={[0.5, -H / 2 + WALL + FOAM + 0.1, -0.05]} rotation={[0, -0.1, 0]} />
        <mesh geometry={g.pack} material={mat.foam} position={[0, -H / 2 + WALL + FOAM + 0.27, 0.05]} />
        {/* side handles and the logo printed on the front */}
        <mesh geometry={g.handle} material={mat.shell} position={[-W / 2 - 0.02, 0.1, 0]} />
        <mesh geometry={g.handle} material={mat.shell} position={[W / 2 + 0.02, 0.1, 0]} />
        <mesh material={mat.logo} position={[0, -0.12, D / 2 + 0.003]}>
          <planeGeometry args={[1.62, 1.62 * (160 / 920)]} />
        </mesh>
        <mesh geometry={g.hinge} material={mat.metal} position={[-W / 2 + 0.3, H / 2 + 0.01, -D / 2 - 0.02]} rotation={[0, 0, Math.PI / 2]} />
        <mesh geometry={g.hinge} material={mat.metal} position={[W / 2 - 0.3, H / 2 + 0.01, -D / 2 - 0.02]} rotation={[0, 0, Math.PI / 2]} />

        {/* lid, hinged along the back edge */}
        <group ref={lid} position={[0, H / 2 + 0.01, -D / 2 - 0.02]}>
          <mesh geometry={g.lidTop} material={mat.shell} position={[0, 0.1, (D + 0.06) / 2]} />
          <mesh geometry={g.lidFoam} material={mat.lidUnder} position={[0, -0.02, (D + 0.06) / 2]} />
          <mesh geometry={g.band} material={mat.red} position={[0, 0.1, (D + 0.06) / 2]} />
        </group>

        <group ref={mist} />
        {puffs.map((p, i) => <primitive key={i} object={p.sprite} />)}
      </group>

      {pieces.map((p, i) => <primitive key={i} object={p.grp} />)}

      <mesh ref={scrim} renderOrder={5} frustumCulled={false}>
        <planeGeometry args={[40, 40]} />
        <meshBasicMaterial ref={scrimMat} color={SCENE_COLOR} transparent opacity={0} depthTest={false} depthWrite={false} />
      </mesh>

      <points ref={dust} geometry={cloud.geo} frustumCulled={false} renderOrder={6}>
        <pointsMaterial ref={dustMat} map={dot} vertexColors size={4} sizeAttenuation={false} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>

      <points ref={ice} geometry={iceGeo}>
        <pointsMaterial ref={iceMat} map={dot} color="#DDF1FF" size={0.07} sizeAttenuation transparent opacity={0} depthWrite={false} />
      </points>
    </>
  );
}
