/**
 * The membership hero: an insulated BrisketBox whose lid opens to let the food rise out.
 * Everything is modelled here in three.js (no downloaded models), so the whole scene costs no
 * extra assets beyond the logo.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export interface BoxScene {
  /** 0 = closed, 1 = open with the food out. */
  setOpen: (value: number) => void;
  setPointer: (x: number, y: number) => void;
  setRunning: (running: boolean) => void;
  dispose: () => void;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => v * v * (3 - 2 * v);

/** A canvas texture painted by `draw`; used for marbling, shell stripes and fish skin. */
export function paint(draw: (ctx: CanvasRenderingContext2D, size: number) => void, size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d')!, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

// the same "random" numbers on every visit
export function seeded(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

function speckle(ctx: CanvasRenderingContext2D, size: number, colour: string, count: number, radius: number, random: () => number) {
  ctx.fillStyle = colour;
  for (let i = 0; i < count; i++) {
    ctx.beginPath();
    ctx.arc(random() * size, random() * size, random() * radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

const meatTexture = (seed: number) => paint((ctx, s) => {
  const random = seeded(seed);
  ctx.fillStyle = '#8f1d28';
  ctx.fillRect(0, 0, s, s);
  speckle(ctx, s, 'rgba(176,44,52,.5)', 120, 18, random);
  speckle(ctx, s, 'rgba(92,10,22,.45)', 90, 14, random);
  ctx.strokeStyle = 'rgba(244,222,208,.75)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    let x = random() * s, y = random() * s;
    ctx.lineWidth = 0.6 + random() * 3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let j = 0; j < 5; j++) ctx.lineTo((x += (random() - 0.4) * 34), (y += (random() - 0.5) * 22));
    ctx.stroke();
  }
});

const prawnTexture = () => paint((ctx, s) => {
  ctx.fillStyle = '#e9906f';
  ctx.fillRect(0, 0, s, s);
  for (let x = 0; x < s; x += s / 9) {
    ctx.fillStyle = 'rgba(196,62,36,.75)';
    ctx.fillRect(x, 0, s / 40, s);
    ctx.fillStyle = 'rgba(255,226,206,.55)';
    ctx.fillRect(x + s / 30, 0, s / 36, s);
  }
});

const fishTexture = () => paint((ctx, s) => {
  const g = ctx.createLinearGradient(0, 0, 0, s);
  g.addColorStop(0, '#46545c');
  g.addColorStop(0.45, '#b9c4c8');
  g.addColorStop(1, '#e9e4da');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = 'rgba(60,72,80,.28)';
  for (let y = 0; y < s; y += 11) {
    for (let x = (y / 11) % 2 ? 0 : 7; x < s; x += 14) {
      ctx.beginPath();
      ctx.arc(x, y, 7, 0.1, Math.PI - 0.1);
      ctx.stroke();
    }
  }
});

export const softDot = () => paint((ctx, s) => {
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
}, 128);

export const material = (options: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial(options);
export const mesh = (geometry: THREE.BufferGeometry, mat: THREE.Material) => {
  const m = new THREE.Mesh(geometry, mat);
  m.castShadow = m.receiveShadow = true;
  return m;
};

export function steak(seed: number) {
  const shape = new THREE.Shape();
  shape.moveTo(-0.62, -0.05);
  shape.bezierCurveTo(-0.68, 0.42, -0.2, 0.55, 0.12, 0.4);
  shape.bezierCurveTo(0.55, 0.3, 0.72, 0.05, 0.56, -0.24);
  shape.bezierCurveTo(0.4, -0.5, -0.05, -0.34, -0.25, -0.42);
  shape.bezierCurveTo(-0.5, -0.5, -0.6, -0.32, -0.62, -0.05);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 4, curveSegments: 24 });
  geometry.center();
  const map = meatTexture(seed);
  map.repeat.set(0.8, 0.8);
  map.offset.set(0.5, 0.5);
  const group = new THREE.Group();
  group.add(mesh(geometry, material({ map, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.35 })));
  // the fat cap along the top edge
  const edge = new THREE.CatmullRomCurve3([[-0.6, -0.02], [-0.45, 0.33], [-0.05, 0.43], [0.3, 0.29], [0.55, 0.08]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
  group.add(mesh(new THREE.TubeGeometry(edge, 30, 0.085, 10), material({ color: '#ecd9bd', roughness: 0.55, clearcoat: 0.3 })));
  return group;
}

function drumstick() {
  const profile = [[0.001, -0.42], [0.09, -0.4], [0.11, -0.2], [0.2, 0], [0.31, 0.22], [0.3, 0.42], [0.18, 0.55], [0.001, 0.59]].map(([x, y]) => new THREE.Vector2(x, y));
  const skin = paint((ctx, s) => {
    ctx.fillStyle = '#e6a98f';
    ctx.fillRect(0, 0, s, s);
    const random = seeded(31);
    speckle(ctx, s, 'rgba(255,214,190,.6)', 180, 9, random);
    speckle(ctx, s, 'rgba(190,110,86,.35)', 130, 7, random);
  });
  const group = new THREE.Group();
  group.add(mesh(new THREE.LatheGeometry(profile, 36), material({ map: skin, roughness: 0.48, clearcoat: 0.45, clearcoatRoughness: 0.4 })));
  const bone = material({ color: '#efe6d4', roughness: 0.5 });
  const shaft = mesh(new THREE.CylinderGeometry(0.052, 0.06, 0.32, 16), bone);
  shaft.position.y = -0.52;
  group.add(shaft);
  for (const x of [-0.045, 0.045]) {
    const knob = mesh(new THREE.SphereGeometry(0.072, 18, 14), bone);
    knob.position.set(x, -0.69, 0);
    group.add(knob);
  }
  return group;
}

function prawn() {
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => {
    const a = -0.5 + (i / 8) * 4.2;
    const r = 0.36 - i * 0.012;
    return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0);
  }));
  const segments = 60;
  const geometry = new THREE.TubeGeometry(curve, segments, 0.13, 18);
  // taper towards the tail, with a gentle ridge for each shell segment
  const position = geometry.attributes.position as THREE.BufferAttribute;
  const point = new THREE.Vector3(), centre = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const scale = (1 - 0.72 * t) * (1 + 0.07 * Math.abs(Math.sin(t * Math.PI * 7))) * (t < 0.05 ? 0.55 + t * 9 : 1);
    curve.getPointAt(t, centre);
    for (let j = 0; j <= 18; j++) {
      const k = i * 19 + j;
      point.fromBufferAttribute(position, k).sub(centre).multiplyScalar(scale).add(centre);
      position.setXYZ(k, point.x, point.y, point.z);
    }
  }
  geometry.computeVertexNormals();
  const shell = material({ map: prawnTexture(), roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  const group = new THREE.Group();
  group.add(mesh(geometry, shell));
  const end = curve.getPointAt(1), tangent = curve.getTangentAt(1);
  for (const spread of [-0.5, 0, 0.5]) {
    const fin = mesh(new THREE.ConeGeometry(0.06, 0.24, 12), material({ color: '#c8462c', roughness: 0.35, clearcoat: 0.6 }));
    fin.scale.z = 0.25;
    const direction = tangent.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), spread);
    fin.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), direction);
    fin.position.copy(end).addScaledVector(direction, 0.1);
    group.add(fin);
  }
  const eye = mesh(new THREE.SphereGeometry(0.032, 12, 10), material({ color: '#111', roughness: 0.1, clearcoat: 1 }));
  eye.position.copy(curve.getPointAt(0.05)).add(new THREE.Vector3(0, 0, 0.1));
  group.add(eye);
  return group;
}

function fish() {
  const profile = [[0.001, -0.72], [0.07, -0.62], [0.17, -0.4], [0.27, -0.08], [0.27, 0.2], [0.19, 0.46], [0.08, 0.6], [0.06, 0.68]].map(([x, y]) => new THREE.Vector2(x, y));
  const skin = material({ map: fishTexture(), roughness: 0.28, metalness: 0.45, clearcoat: 0.9, clearcoatRoughness: 0.15 });
  const body = mesh(new THREE.LatheGeometry(profile, 40), skin);
  body.rotation.z = Math.PI / 2; // head to the left
  const flat = new THREE.Group();
  flat.add(body);
  flat.scale.z = 0.48;
  const finMaterial = material({ color: '#aab6ba', roughness: 0.45, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
  const fin = (points: Array<[number, number]>) => {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    flat.add(mesh(new THREE.ShapeGeometry(shape), finMaterial));
  };
  fin([[0.64, 0.03], [0.96, 0.27], [0.86, 0], [0.96, -0.27], [0.64, -0.03]]);
  fin([[-0.12, 0.25], [0.12, 0.42], [0.3, 0.21]]);
  fin([[0.05, -0.25], [0.18, -0.38], [0.3, -0.2]]);
  for (const z of [0.2, -0.2]) {
    const white = mesh(new THREE.SphereGeometry(0.055, 16, 12), material({ color: '#f3e9c8', roughness: 0.15, clearcoat: 1 }));
    white.position.set(-0.5, 0.055, z);
    const pupil = mesh(new THREE.SphereGeometry(0.03, 12, 10), material({ color: '#0b0b0b', roughness: 0.05, clearcoat: 1 }));
    pupil.position.set(-0.5, 0.055, z + Math.sign(z) * 0.04);
    flat.add(white, pupil);
  }
  return flat;
}

function egg(colour: string) {
  const geometry = new THREE.SphereGeometry(0.2, 32, 24);
  const position = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const narrow = 1 - 0.16 * clamp(y / 0.2);
    position.setXYZ(i, position.getX(i) * narrow, y * 1.3, position.getZ(i) * narrow);
  }
  geometry.computeVertexNormals();
  return mesh(geometry, material({ color: colour, roughness: 0.55, clearcoat: 0.15 }));
}

export function createBoxScene(canvas: HTMLCanvasElement, onReady?: () => void): BoxScene {
  // Phones and modest laptops get a lighter render: a smaller shadow map, fewer mist puffs and 30 frames
  // a second. It looks the same at this size; it just costs far less.
  const lite = window.matchMedia('(max-width: 820px), (pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = lite ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);

  // a warm key from the front, a red rim from behind, and light that spills out of the open box
  scene.add(new THREE.HemisphereLight('#fff3e6', '#1a1414', 1.25));
  const key = new THREE.DirectionalLight('#ffe9d2', 2.4);
  key.position.set(3, 5, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(lite ? 512 : 1024, lite ? 512 : 1024);
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
  key.shadow.radius = 4;
  key.shadow.bias = -0.0005;
  const rim = new THREE.DirectionalLight('#ff4667', 1.6);
  rim.position.set(-4, 2, -3);
  const cool = new THREE.DirectionalLight('#cfe6ff', 0.8);
  cool.position.set(4, 1, -2);
  const inside = new THREE.PointLight('#e8f4ff', 0, 5, 1.6);
  inside.position.set(0, 0.25, 0.1);
  scene.add(key, rim, cool, inside);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShadowMaterial({ opacity: 0.12 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.82;
  floor.receiveShadow = true;
  scene.add(floor);

  const stage = new THREE.Group();
  scene.add(stage);

  // ---- the insulated box ----
  const shell = material({ color: '#232122', roughness: 0.62, clearcoat: 0.25, clearcoatRoughness: 0.5 });
  const foam = material({ color: '#e9ebe8', roughness: 0.95 });
  const red = material({ color: '#d11243', roughness: 0.4, clearcoat: 0.5 });
  const W = 2.5, H = 1.3, D = 1.65, T = 0.13;
  const slab = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, radius = 0.05, parent: THREE.Object3D = stage) => {
    const m = mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(radius, w / 2.1, h / 2.1, d / 2.1)), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const baseY = -0.82 + H / 2;
  slab(W, T, D, shell, 0, -0.82 + T / 2, 0);
  slab(W, H, T, shell, 0, baseY, D / 2 - T / 2);
  slab(W, H, T, shell, 0, baseY, -D / 2 + T / 2);
  slab(T, H, D - T, shell, -W / 2 + T / 2, baseY, 0);
  slab(T, H, D - T, shell, W / 2 - T / 2, baseY, 0);
  // foam lining
  const L = 0.07, iw = W - 2 * T, id = D - 2 * T, lineY = baseY + 0.035;
  slab(iw, H - T, L, foam, 0, lineY, id / 2 - L / 2, 0.02);
  slab(iw, H - T, L, foam, 0, lineY, -id / 2 + L / 2, 0.02);
  slab(L, H - T, id, foam, -iw / 2 + L / 2, lineY, 0, 0.02);
  slab(L, H - T, id, foam, iw / 2 - L / 2, lineY, 0, 0.02);
  slab(iw, L, id, foam, 0, -0.82 + T + L / 2, 0, 0.02);
  // ice packs
  const ice = material({ color: '#bfe0f2', roughness: 0.25, clearcoat: 0.7, transparent: true, opacity: 0.88 });
  slab(0.85, 0.16, 0.55, ice, -0.5, -0.34, -0.12, 0.07).rotation.y = 0.2;
  slab(0.85, 0.16, 0.55, ice, 0.52, -0.34, 0.14, 0.07).rotation.y = -0.25;
  // red band and feet
  slab(W + 0.02, 0.085, 0.03, red, 0, -0.66, D / 2 + 0.005, 0.01);
  for (const x of [-W / 2 + 0.22, W / 2 - 0.22]) slab(0.24, 0.07, D - 0.2, shell, x, -0.83, 0, 0.02);

  const logo = new THREE.TextureLoader().load('/images/logo-dark.webp', (texture) => {
    const image = texture.image as HTMLImageElement;
    const width = 1.5;
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(width, (width * image.height) / image.width),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false })
    );
    plate.position.set(0, -0.14, D / 2 + 0.012);
    stage.add(plate);
    onReady?.();
  }, undefined, () => onReady?.());
  logo.colorSpace = THREE.SRGBColorSpace;

  // ---- lid, hinged along the back edge ----
  const lid = new THREE.Group();
  lid.position.set(0, -0.82 + H, -D / 2);
  stage.add(lid);
  slab(W + 0.06, 0.22, D + 0.04, shell, 0, 0.11, D / 2, 0.08, lid);
  slab(iw - 0.04, 0.08, id - 0.04, foam, 0, -0.02, D / 2, 0.03, lid);
  slab(0.62, 0.05, 0.14, red, 0, 0.235, D / 2, 0.02, lid);
  slab(0.3, 0.14, 0.05, red, 0, 0.06, D + 0.035, 0.015, lid);

  // ---- the food: where it rests in the box, and where it floats once the lid is up ----
  type Place = [number, number, number];
  const food: Array<{ object: THREE.Object3D; from: Place; to: Place; turn: Place; delay: number; size: number }> = [];
  const add = (object: THREE.Object3D, from: Place, to: Place, turn: Place, delay: number, size = 1) => {
    stage.add(object);
    food.push({ object, from, to, turn, delay, size });
  };
  add(steak(7), [-0.45, -0.18, 0.05], [-1.16, 1.02, 0.45], [-0.25, 0.35, 0.3], 0.0, 1.05);
  add(steak(19), [-0.25, -0.26, -0.2], [-0.3, 1.66, -0.35], [-0.5, -0.2, -0.45], 0.14, 0.8);
  add(fish(), [0.1, -0.2, 0.28], [0.5, 1.4, 0.25], [0.15, -0.25, 0.22], 0.08, 1.02);
  add(drumstick(), [0.55, -0.15, -0.1], [1.36, 0.82, 0.4], [0.3, 0.2, -0.85], 0.05, 0.92);
  add(drumstick(), [0.35, -0.22, -0.25], [1.2, 1.62, -0.45], [-0.4, -0.3, 0.7], 0.18, 0.72);
  add(prawn(), [-0.05, -0.12, 0.2], [-0.38, 0.86, 0.85], [0.2, 0.3, 0.5], 0.1, 0.78);
  add(prawn(), [0.25, -0.2, 0.05], [0.42, 0.72, 0.95], [-0.2, -0.35, 2.6], 0.2, 0.66);
  add(egg('#c98d5c'), [-0.62, -0.1, 0.3], [-1.42, 0.3, 0.9], [0.2, 0, 0.4], 0.16, 0.95);
  add(egg('#efe5d3'), [-0.4, -0.16, 0.32], [-0.98, 0.2, 1.12], [-0.1, 0, -0.3], 0.24, 0.85);

  // ---- cold mist ----
  const dot = softDot();
  const random = seeded(101);
  const mist = Array.from({ length: lite ? 22 : 38 }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: '#dcefff', transparent: true, depthWrite: false, opacity: 0 }));
    stage.add(sprite);
    return { sprite, phase: random(), angle: random() * Math.PI * 2, reach: 0.4 + random() * 1.3, size: 0.45 + random() * 0.75 };
  });

  let target = 0, open = 0, pointerX = 0, pointerY = 0, frame = 0, running = true, previous = 0, time = 0, compiled = false, disposed = false, lastDraw = 0;

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the whole scene in view on narrow screens
    const distance = 7.4 * Math.max(1, 1.12 / camera.aspect);
    camera.position.set(0, distance * 0.3, distance);
    camera.lookAt(0, 0.45, 0);
    camera.updateProjectionMatrix();
    // resizing clears the canvas, so draw again at once (also while paused off screen)
    if (compiled) renderer.render(scene, camera);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  const render = (now: number) => {
    if (!running) return;
    frame = requestAnimationFrame(render);
    if (lite && now - lastDraw < 30) return; // about 30 frames a second
    lastDraw = now;
    const delta = Math.min(0.05, (now - (previous || now)) / 1000);
    previous = now;
    time += delta;
    open += (target - open) * Math.min(1, delta * 4.5);

    lid.rotation.x = -ease(clamp(open / 0.55)) * 1.95;
    inside.intensity = ease(clamp(open / 0.5)) * 2.6;
    stage.rotation.y += (-0.3 + pointerX * 0.35 - stage.rotation.y) * 0.06;
    stage.rotation.x += (pointerY * 0.1 - stage.rotation.x) * 0.06;

    food.forEach(({ object, from, to, turn, delay, size }, i) => {
      const t = ease(clamp((open - 0.25 - delay) / (0.75 - delay)));
      // rise first, then drift outwards, so nothing passes through the box walls
      const out = ease(clamp((t - 0.3) / 0.7));
      const up = Math.min(1, t * 1.5);
      object.position.set(
        from[0] + (to[0] - from[0]) * out,
        from[1] + (to[1] - from[1]) * up + Math.sin(time * 0.9 + i) * 0.05 * t,
        from[2] + (to[2] - from[2]) * out
      );
      object.rotation.set(
        -1.35 + (turn[0] + 1.35) * out + Math.sin(time * 0.6 + i) * 0.06 * t,
        turn[1] * out + Math.sin(time * 0.45 + i * 2) * 0.16 * t,
        turn[2] * out
      );
      object.scale.setScalar(size * (0.72 + 0.28 * out));
    });

    mist.forEach(({ sprite, phase, angle, reach, size }) => {
      const life = (phase + time * 0.07) % 1;
      // pours over the rim and sinks, the way cold air does
      sprite.position.set(Math.cos(angle) * (0.5 + life * reach), 0.45 - life * life * 1.25, Math.sin(angle) * (0.3 + life * reach * 0.7) + 0.2);
      sprite.scale.setScalar(size * (0.5 + life));
      sprite.material.opacity = Math.sin(life * Math.PI) * 0.3 * ease(clamp(open * 1.6));
    });

    renderer.render(scene, camera);
  };
  // Compile the shaders in the background so the page never freezes while the box is prepared
  const begin = () => {
    if (disposed) return;
    compiled = true;
    renderer.render(scene, camera);
    if (running) frame = requestAnimationFrame(render);
  };
  renderer.compileAsync(scene, camera).then(begin, begin);

  return {
    setOpen: (value) => { target = clamp(value); },
    setPointer: (x, y) => { pointerX = x; pointerY = y; },
    setRunning: (value) => {
      if (value === running) return;
      running = value;
      previous = 0;
      if (value) { if (compiled) frame = requestAnimationFrame(render); }
      else cancelAnimationFrame(frame);
    },
    dispose: () => {
      disposed = true;
      running = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      scene.traverse((object) => {
        const m = object as THREE.Mesh;
        m.geometry?.dispose();
        for (const mat of ([] as THREE.Material[]).concat(m.material || [])) {
          (mat as THREE.MeshStandardMaterial).map?.dispose();
          mat.dispose();
        }
      });
      renderer.dispose();
    }
  };
}
