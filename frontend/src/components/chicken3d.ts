import * as THREE from 'three';

function createPoultrySkinTexture(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  // Base warm fresh poultry tone
  const grad = cctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#f3c6b6');
  grad.addColorStop(0.55, '#eab3a2');
  grad.addColorStop(1, '#dfa08e');
  cctx.fillStyle = grad;
  cctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Subtle muscle fiber striations & natural pores
  for (let i = 0; i < 2200; i++) {
    const x = (i * 97) % size;
    const y = (i * 173) % size;
    const w = 10 + (i % 24);
    const h = 2 + (i % 3);
    cctx.fillStyle = i % 3 === 0 ? 'rgba(255, 232, 224, 0.22)' : 'rgba(198, 120, 104, 0.16)';
    cctx.fillRect(x, y, w, h);

    bctx.fillStyle = i % 2 === 0 ? 'rgba(210, 210, 210, 0.28)' : 'rgba(70, 70, 70, 0.24)';
    bctx.beginPath();
    bctx.arc(x, y, 1.4 + (i % 2) * 0.6, 0, Math.PI * 2);
    bctx.fill();
  }

  // Soft natural fat marbling highlights
  for (let i = 0; i < 45; i++) {
    const x = (i * 131) % size;
    const y = (i * 211) % size;
    const r = 12 + (i % 18);
    const g = cctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, 'rgba(255, 244, 235, 0.28)');
    g.addColorStop(1, 'rgba(255, 244, 235, 0)');
    cctx.fillStyle = g;
    cctx.beginPath();
    cctx.arc(x, y, r, 0, Math.PI * 2);
    cctx.fill();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
}

/**
 * Builds an anatomical, glossy 3D Chicken Drumstick + Fillet centerpiece
 * with procedural poultry texture, clearcoat moisture sheen, bone knuckle,
 * and subtle black peppercorns on the pedestal.
 */
export function createChickenPiece3D(): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const { map, bumpMap } = createPoultrySkinTexture();

  const meatMat = new THREE.MeshPhysicalMaterial({
    map,
    bumpMap,
    bumpScale: 0.018,
    roughness: 0.26,
    metalness: 0.02,
    clearcoat: 0.68,
    clearcoatRoughness: 0.16,
  });

  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xefe7da,
    roughness: 0.42,
    metalness: 0.05,
  });

  // 1. Primary sculpted drumstick (Lathe profile along Y, then laid at a natural angle)
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -1.05),
    new THREE.Vector2(0.16, -1.02),
    new THREE.Vector2(0.14, -0.78), // narrow tendon end
    new THREE.Vector2(0.24, -0.45),
    new THREE.Vector2(0.46, -0.1),
    new THREE.Vector2(0.58, 0.25),  // plump meat belly
    new THREE.Vector2(0.55, 0.62),
    new THREE.Vector2(0.39, 0.9),
    new THREE.Vector2(0.18, 1.04),
    new THREE.Vector2(0.0, 1.07),
  ];

  const drumGeo = new THREE.LatheGeometry(profile, 48);
  // Subtle organic asymmetry so it doesn't look lathe-perfect
  const pos = drumGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const wave = 1 + 0.06 * Math.sin(y * 3.1 + x * 2.2) + 0.04 * Math.cos(z * 4.0);
    pos.setXYZ(i, x * wave, y, z * (0.9 + 0.12 * Math.sin(y * 2.0)));
  }
  drumGeo.computeVertexNormals();

  const drumstick = new THREE.Group();
  const meatMesh = new THREE.Mesh(drumGeo, meatMat);
  drumstick.add(meatMesh);

  // Exposed bone shaft & twin-lobed knuckle at bottom tip
  const boneShaftGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.42, 24);
  const boneShaft = new THREE.Mesh(boneShaftGeo, boneMat);
  boneShaft.position.y = -1.16;
  drumstick.add(boneShaft);

  const knuckleGeo = new THREE.SphereGeometry(0.12, 20, 16);
  const k1 = new THREE.Mesh(knuckleGeo, boneMat);
  k1.position.set(-0.07, -1.36, 0.02);
  const k2 = new THREE.Mesh(knuckleGeo, boneMat);
  k2.position.set(0.07, -1.36, -0.02);
  drumstick.add(k1, k2);

  // Pose drumstick diagonally on the stone pedestal
  drumstick.rotation.z = Math.PI / 2.25;
  drumstick.rotation.y = 0.25;
  drumstick.position.set(0.05, 0.02, 0.12);
  group.add(drumstick);

  // 2. Companion plump boneless breast/thigh cut resting beside it
  const filletGeo = new THREE.SphereGeometry(0.52, 36, 28);
  const fPos = filletGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const x = fPos.getX(i);
    const y = fPos.getY(i);
    const z = fPos.getZ(i);
    fPos.setXYZ(
      i,
      x * 1.38 + (y > 0 ? 0.06 * Math.sin(z * 4) : 0),
      y * 0.56,
      z * (0.95 - 0.18 * (x > 0 ? x : 0))
    );
  }
  filletGeo.computeVertexNormals();
  const fillet = new THREE.Mesh(filletGeo, meatMat);
  fillet.position.set(-0.22, -0.18, -0.45);
  fillet.rotation.y = -0.35;
  group.add(fillet);

  // 3. Subtle cracked black peppercorns for food-styling detail
  const pepperGeo = new THREE.DodecahedronGeometry(0.036, 0);
  const pepperMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.75 });
  const pepperCoords: Array<[number, number, number]> = [
    [-0.95, -0.46, 0.55],
    [-0.78, -0.46, 0.72],
    [0.88, -0.46, 0.48],
    [1.02, -0.46, -0.25],
    [0.45, -0.46, -0.85],
  ];
  for (const [px, py, pz] of pepperCoords) {
    const p = new THREE.Mesh(pepperGeo, pepperMat);
    p.position.set(px, py, pz);
    group.add(p);
  }

  const dispose = () => {
    map.dispose();
    bumpMap.dispose();
    meatMat.dispose();
    boneMat.dispose();
    drumGeo.dispose();
    boneShaftGeo.dispose();
    knuckleGeo.dispose();
    filletGeo.dispose();
    pepperGeo.dispose();
    pepperMat.dispose();
  };

  return { group, dispose };
}
