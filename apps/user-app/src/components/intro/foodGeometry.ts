import * as THREE from 'three';
import { noise, smooth } from './chickenGeometry';

// The other two foods in the opening, built from code like the chicken so the app needs no model files:
//   a mutton curry cut: a chunky, irregular piece of deep red meat with creamy fat marbling
//   a fish steak: a round salmon cut with growth rings, a dark spine and silver skin on the edge
// Both are painted per vertex and share the grainy bump texture from chickenGeometry.

const MUTTON = new THREE.Color('#B03A36');
const MUTTON_DEEP = new THREE.Color('#8A2326');
const FAT = new THREE.Color('#F1E0C8');
const SALMON = new THREE.Color('#F28C6B');
const SALMON_PALE = new THREE.Color('#F9BFA2');
const SPINE = new THREE.Color('#F2E7DA');
const SKIN_BACK = new THREE.Color('#566879');
const SKIN_SILVER = new THREE.Color('#B7C4CE');

/** One chunk of mutton: a rounded block, pushed into an uneven shape with noise, marbled with fat. */
export function makeMutton(seed = 1) {
  const geo = new THREE.IcosahedronGeometry(0.26, 4);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color(), v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    // square it up a little, like a knife-cut piece, then roughen it
    const m = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z));
    const box = v.clone().multiplyScalar(1 / m);
    v.lerp(box, 0.32).normalize();
    const swell = noise(v.x * 2.1 + seed, v.y * 2.1 + seed * 1.3, v.z * 2.1) - 0.5;
    const fine = noise(v.x * 9 + seed, v.y * 9, v.z * 9 + seed) - 0.5;
    const r = 0.25 * (1 + swell * 0.5) + fine * 0.02;
    pos.setXYZ(i, v.x * r * 1.18, v.y * r * 0.86, v.z * r * 0.98);

    const marble = noise(v.x * 3.4 + 12, v.y * 3.4 + seed, v.z * 3.4);
    const streak = noise(v.x * 9 + seed, v.y * 2 + 5, v.z * 9);
    c.copy(MUTTON).lerp(MUTTON_DEEP, noise(v.x * 5, v.y * 5 + seed, v.z * 5) * 0.8);
    c.lerp(FAT, smooth(0.6, 0.72, marble) * 0.85 + smooth(0.74, 0.8, streak) * 0.5);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/** A fish steak lying flat, axis along y: oval, with a rounded rim. */
export function makeFishSteak(seed = 1) {
  const geo = new THREE.CylinderGeometry(0.3, 0.3, 0.15, 40, 5, false);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const nor = geo.getAttribute('normal') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const cap = Math.abs(nor.getY(i)) > 0.5;
    const rad = Math.hypot(x, z);
    const ang = Math.atan2(z, x);
    // oval outline with a slightly wavy edge, and the rim rounded off toward the faces
    const wob = 1 + (noise(Math.cos(ang) * 1.6 + seed, Math.sin(ang) * 1.6, seed) - 0.5) * 0.16;
    const round = 1 - 0.1 * smooth(0.45, 1, Math.abs(y) / 0.075) * (cap ? 1 : 0.6);
    x *= 1.12 * wob * round; z *= 0.88 * wob * round;
    // the faces bulge a touch in the middle and carry a little relief
    if (cap) y += Math.sign(y) * (0.012 * (1 - rad / 0.3) + (noise(x * 14 + seed, z * 14, 3) - 0.5) * 0.008);
    pos.setXYZ(i, x, y, z);

    if (cap) {
      // growth rings, a pale flake pattern and the dark spine slightly off centre
      const n = rad / 0.3;
      const ring = 0.5 + 0.5 * Math.sin(n * 20 + noise(x * 5 + seed, z * 5, 1) * 3);
      c.copy(SALMON).lerp(SALMON_PALE, ring * 0.65);
      const sp = Math.hypot(x * 0.9, z + 0.05) / 0.045;
      c.lerp(SPINE, 1 - smooth(0.7, 1.3, sp));
    } else {
      // the edge is skin: darker on the back (+z), silvery on the belly
      c.copy(SKIN_SILVER).lerp(SKIN_BACK, smooth(-0.1, 0.22, z) * 0.9);
    }
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

export function muttonMaterial(bump: THREE.Texture) {
  return new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.42, metalness: 0, bumpMap: bump, bumpScale: 0.7,
    emissive: '#4A1210', emissiveIntensity: 0.28,
  });
}

export function fishMaterial(bump: THREE.Texture) {
  return new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.24, metalness: 0.05, bumpMap: bump, bumpScale: 0.3,
    emissive: '#5A2A1E', emissiveIntensity: 0.2,
  });
}

