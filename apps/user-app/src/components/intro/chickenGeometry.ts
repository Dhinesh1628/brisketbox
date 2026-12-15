import * as THREE from 'three';

// Builds raw chicken pieces from code, so the app needs no 3D model files.
// Each piece is one mesh: a lathe-turned profile (meaty body, tendon, bone shaft, knuckle) that is then made lumpy with
// noise, bent a little, and painted per vertex (pink meat, pale skin near the joint, cream bone).
// The long axis runs along +x, with the bone end at +x.

export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };

/** Smooth 3D value noise, 0..1. */
export function noise(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const fx = smooth(0, 1, x - xi), fy = smooth(0, 1, y - yi), fz = smooth(0, 1, z - zi);
  const c = (dx: number, dy: number, dz: number) => hash(xi + dx, yi + dy, zi + dz);
  return mix(
    mix(mix(c(0, 0, 0), c(1, 0, 0), fx), mix(c(0, 1, 0), c(1, 1, 0), fx), fy),
    mix(mix(c(0, 0, 1), c(1, 0, 1), fx), mix(c(0, 1, 1), c(1, 1, 1), fx), fy),
    fz,
  );
}

const MEAT = new THREE.Color('#E3A090');
const MEAT_DEEP = new THREE.Color('#D78776');
const SKIN = new THREE.Color('#EFCDBB');
const BONE = new THREE.Color('#F3EBDD');
const BONE_SHADE = new THREE.Color('#E2D6C2');

interface Shape {
  y0: number; y1: number;
  /** Radius of the whole piece at height y. */
  radius: (y: number) => number;
  /** Below this height the surface is meat and is made lumpy. */
  meatTop: number;
  lump: number;
  /** Squash the piece in z so thighs are flat-ish. */
  flat: number;
  bend: number;
}

const boneRadius = (y: number, from: number, to: number) => {
  const v = (y - from) / (to - from);
  const shaft = 0.034 + 0.03 * Math.exp(-(((v - 0.86) / 0.14) ** 2));
  const cap = Math.sqrt(Math.max(0, 1 - smooth(0.9, 1, v) ** 2));
  return v < 0 ? 0 : shaft * cap;
};

const DRUMSTICK: Shape = {
  y0: -0.3, y1: 0.4, meatTop: 0.1, lump: 0.016, flat: 0.95, bend: 0.22,
  radius: (y) => {
    const u = Math.min(1, Math.max(0, (y + 0.3) / 0.44));
    const cap = Math.sin(Math.min(1, u / 0.28) * Math.PI / 2) ** 0.55;
    const meat = 0.205 * cap * (1 - 0.7 * smooth(0.28, 1, u));
    const bone = boneRadius(y, 0.1, 0.4);
    return mix(meat, bone, smooth(0.09, 0.19, y));
  },
};

const THIGH: Shape = {
  y0: -0.26, y1: 0.31, meatTop: 0.12, lump: 0.024, flat: 0.7, bend: 0.1,
  radius: (y) => {
    const k = (y + 0.05) / 0.21;
    const oval = Math.abs(k) >= 1 ? 0 : 0.225 * Math.sqrt(1 - k * k) * (1 - 0.12 * k);
    return Math.max(oval, boneRadius(y, 0.1, 0.31));
  },
};

function build(shape: Shape, seed: number) {
  const N = 72;
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= N; i++) {
    const y = mix(shape.y0, shape.y1, i / N);
    pts.push(new THREE.Vector2(Math.max(0.0005, shape.radius(y)), y));
  }
  const geo = new THREE.LatheGeometry(pts, 30);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const meat = 1 - smooth(shape.meatTop - 0.04, shape.meatTop + 0.05, y);
    const r = Math.hypot(x, z) || 1;
    // lumpy muscle: a broad swell plus fine wrinkles, pushed along the surface normal
    const n = noise(x * 7 + seed, y * 7 + seed * 1.7, z * 7) - 0.5;
    const fine = noise(x * 23, y * 23 + seed, z * 23) - 0.5;
    const d = (n * shape.lump * 2 + fine * shape.lump * 0.5) * meat;
    x += (x / r) * d; z += (z / r) * d;
    z *= shape.flat;
    // a gentle curve along the length, like a real leg
    z += shape.bend * y * y;
    pos.setXYZ(i, x, y, z);

    // paint: meat pink with patches, pale skin toward the joint, cream bone with a darker shaft
    const patch = noise(x * 9 + 40, y * 9, z * 9 + seed);
    if (y < shape.meatTop + 0.02) {
      c.copy(MEAT).lerp(MEAT_DEEP, patch * 0.7);
      c.lerp(SKIN, smooth(shape.meatTop - 0.13, shape.meatTop + 0.02, y) * 0.8);
      // paler skin on the upper face, richer meat below
      c.lerp(SKIN, 0.25 * smooth(-0.02, 0.18, z));
    } else {
      c.copy(BONE).lerp(BONE_SHADE, smooth(shape.meatTop, shape.y1 - 0.08, y) * 0.25 + patch * 0.12);
    }
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  // long axis to +x, centred so the piece tumbles around the middle of its meat
  geo.translate(0, 0.06, 0);
  geo.rotateZ(-Math.PI / 2);
  return geo;
}

export const makeDrumstick = (seed = 1) => build(DRUMSTICK, seed);
export const makeThigh = (seed = 1) => build(THIGH, seed);

/** A fine, grainy bump texture so the skin catches the light like real poultry skin. */
export function skinBumpTexture() {
  const size = 64, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = 0.5 * noise(x / 5, y / 5, 3) + 0.35 * noise(x / 2.2, y / 2.2, 9) + 0.15 * hash(x, y, 1);
      const i = (y * size + x) * 4, g = Math.round(v * 255);
      data[i] = data[i + 1] = data[i + 2] = g; data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.needsUpdate = true;
  return tex;
}

/** Glossy raw-skin look: vertex colours, soft sheen from low roughness, a faint warm glow so it never goes grey in the dark scene. */
export function chickenMaterial(bump: THREE.Texture) {
  return new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.36, metalness: 0.0, bumpMap: bump, bumpScale: 0.55,
    emissive: '#5A2420', emissiveIntensity: 0.22,
  });
}
