/**
 * The cinematic opening: a BrisketBox rises out of the dark, the lid opens on cold mist, and a
 * marbled steak with rosemary, garlic and pepper floats up. Everything is modelled in three.js
 * (no downloaded models). The component drives `state` with GSAP; this file only draws it.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { material, mesh, paint, seeded, softDot, steak } from './membership/boxScene';

export interface IntroState {
  /** red backlight and the first dust, 0..1 */
  red: number;
  /** the box comes out of the dark, 0..1 */
  box: number;
  /** lid opening, 0..1 */
  lid: number;
  /** food rising out of the box, 0..1 */
  food: number;
  /** objects settle back so the logo can sit in the centre, 0..1 */
  settle: number;
  /** camera pushes into the box, 0..1 */
  dolly: number;
}

export interface IntroScene {
  state: IntroState;
  setPointer: (x: number, y: number) => void;
  dispose: () => void;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => v * v * (3 - 2 * v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export async function createIntroScene(canvas: HTMLCanvasElement, { mobile }: { mobile: boolean }): Promise<IntroScene> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, alpha: true, powerPreference: mobile ? 'low-power' : 'default' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  if (!mobile) {
    renderer.shadowMap.enabled = true;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);

  // a studio environment, so the black shell and the ice have something to reflect
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envMap = pmrem.fromScene(room, 0.04).texture;
  (room as unknown as { dispose?: () => void }).dispose?.();
  pmrem.dispose();
  scene.environment = envMap;
  scene.environmentIntensity = 0;

  // ---- lights: warm key, soft red rim, a cool fill, and light that spills out of the box ----
  const key = new THREE.DirectionalLight('#ffeedd', 0);
  key.position.set(3.5, 6, 5);
  key.castShadow = !mobile;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
  key.shadow.radius = 5;
  key.shadow.bias = -0.0005;
  const rim = new THREE.DirectionalLight('#E32636', 0);
  rim.position.set(-4, 2.5, -4);
  const rim2 = new THREE.DirectionalLight('#ff6a5c', 0);
  rim2.position.set(4.5, 1.5, -4);
  const cool = new THREE.DirectionalLight('#cfe6ff', 0);
  cool.position.set(-3, 1, 5);
  const inside = new THREE.PointLight('#e4f2ff', 0, 6, 1.5);
  inside.position.set(0, 0.2, 0);
  scene.add(key, rim, rim2, cool, inside);

  const dotTexture = softDot();
  const random = seeded(2024);

  // the red light that comes up behind everything
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture, color: '#E32636', transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending }));
  glow.scale.set(15, 8.5, 1);
  glow.position.set(0, 0.8, -5.5);
  scene.add(glow);

  // ground: a soft contact shadow, and a real shadow on desktop
  const shadowTexture = paint((ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(0,0,0,.85)');
    g.addColorStop(0.55, 'rgba(0,0,0,.45)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }, 128);
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 3.8), new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false, opacity: 0 }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = -0.815;
  scene.add(contact);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.ShadowMaterial({ opacity: 0.4 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.82;
  floor.receiveShadow = true;
  floor.visible = !mobile;
  scene.add(floor);

  // ---- the insulated box ----
  const stage = new THREE.Group();
  scene.add(stage);
  const shell = material({ color: '#1c1b1c', roughness: 0.5, metalness: 0.15, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  const rib = material({ color: '#2b292a', roughness: 0.55, metalness: 0.2, clearcoat: 0.2 });
  const steel = material({ color: '#4a4d52', roughness: 0.32, metalness: 0.9 });
  const foam = material({ color: '#8f9799', roughness: 1 });
  const red = material({ color: '#E32636', roughness: 0.38, clearcoat: 0.6 });
  const W = 2.5, H = 1.3, D = 1.65, T = 0.13;
  const slab = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, radius = 0.05, parent: THREE.Object3D = stage) => {
    const m = mesh(new RoundedBoxGeometry(w, h, d, mobile ? 2 : 3, Math.min(radius, w / 2.1, h / 2.1, d / 2.1)), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const floorY = -0.82, baseY = floorY + H / 2;
  slab(W, T, D, shell, 0, floorY + T / 2, 0);
  slab(W, H, T, shell, 0, baseY, D / 2 - T / 2);
  slab(W, H, T, shell, 0, baseY, -D / 2 + T / 2);
  slab(T, H, D - T, shell, -W / 2 + T / 2, baseY, 0);
  slab(T, H, D - T, shell, W / 2 - T / 2, baseY, 0);
  const L = 0.07, iw = W - 2 * T, id = D - 2 * T, lineY = baseY + 0.035;
  slab(iw, H - T, L, foam, 0, lineY, id / 2 - L / 2, 0.02);
  slab(iw, H - T, L, foam, 0, lineY, -id / 2 + L / 2, 0.02);
  slab(L, H - T, id, foam, -iw / 2 + L / 2, lineY, 0, 0.02);
  slab(L, H - T, id, foam, iw / 2 - L / 2, lineY, 0, 0.02);
  slab(iw, L, id, foam, 0, floorY + T + L / 2, 0, 0.02);
  const ice = material({ color: '#bfe0f2', roughness: 0.2, clearcoat: 0.8, transparent: true, opacity: 0.92 });
  slab(0.85, 0.16, 0.55, ice, -0.5, -0.34, -0.12, 0.07).rotation.y = 0.2;
  slab(0.85, 0.16, 0.55, ice, 0.52, -0.34, 0.14, 0.07).rotation.y = -0.25;
  // moulded ribs on the front, back and sides, steel corner guards, side handles and feet
  for (const y of [-0.5, -0.2, 0.1]) {
    slab(W - 0.3, 0.035, 0.03, rib, 0, y, D / 2 + 0.008, 0.012);
    slab(W - 0.3, 0.035, 0.03, rib, 0, y, -D / 2 - 0.008, 0.012);
    slab(0.03, 0.035, D - 0.3, rib, W / 2 + 0.008, y, 0, 0.012);
    slab(0.03, 0.035, D - 0.3, rib, -W / 2 - 0.008, y, 0, 0.012);
  }
  slab(W + 0.02, 0.085, 0.03, red, 0, -0.66, D / 2 + 0.005, 0.01);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) slab(0.24, 0.3, 0.24, steel, sx * (W / 2 - 0.08), floorY + 0.15, sz * (D / 2 - 0.08), 0.05);
  for (const sx of [-1, 1]) {
    const handle = mesh(new THREE.TorusGeometry(0.2, 0.032, 10, mobile ? 14 : 24, Math.PI), steel);
    handle.rotation.set(0, sx * Math.PI / 2, Math.PI);
    handle.position.set(sx * (W / 2 + 0.03), 0.18, 0);
    stage.add(handle);
  }
  for (const x of [-W / 2 + 0.22, W / 2 - 0.22]) slab(0.24, 0.07, D - 0.2, shell, x, -0.83, 0, 0.02);

  // the logo on the front of the box
  const logoTexture = await new Promise<THREE.Texture | null>((resolve) => {
    new THREE.TextureLoader().load('/images/logo-dark.webp', resolve, undefined, () => resolve(null));
  });
  if (logoTexture) {
    logoTexture.colorSpace = THREE.SRGBColorSpace;
    const image = logoTexture.image as HTMLImageElement;
    const width = 1.5;
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(width, (width * image.height) / image.width),
      new THREE.MeshBasicMaterial({ map: logoTexture, transparent: true, toneMapped: false })
    );
    plate.position.set(0, -0.2, D / 2 + 0.016);
    stage.add(plate);
  }

  // lid, hinged along the back edge
  const lid = new THREE.Group();
  lid.position.set(0, floorY + H, -D / 2);
  stage.add(lid);
  slab(W + 0.06, 0.22, D + 0.04, shell, 0, 0.11, D / 2, 0.08, lid);
  slab(iw - 0.04, 0.08, id - 0.04, foam, 0, -0.02, D / 2, 0.03, lid);
  slab(0.62, 0.05, 0.14, red, 0, 0.235, D / 2, 0.02, lid);
  for (const x of [-0.8, 0.8]) slab(0.22, 0.2, 0.06, steel, x, 0.04, D + 0.05, 0.02, lid);

  // light that spills out of the open box
  const beamAlpha = paint((ctx, s) => {
    const g = ctx.createLinearGradient(0, s, 0, 0);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, '#000000');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }, 64);
  beamAlpha.wrapS = beamAlpha.wrapT = THREE.ClampToEdgeWrapping;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 0.75, 2.6, 32, 1, true),
    new THREE.MeshBasicMaterial({ color: '#dff1ff', alphaMap: beamAlpha, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
  );
  beam.position.set(0, floorY + H + 1.3, 0);
  stage.add(beam);

  // ---- the food: a marbled steak with rosemary, garlic and pepper around it ----
  const hero = new THREE.Group();
  scene.add(hero);
  const meat = steak(7);
  hero.add(meat);

  const needleMat = material({ color: '#436f3a', roughness: 0.7 });
  const stemMat = material({ color: '#6b5a3a', roughness: 0.8 });
  const rosemary = () => {
    const group = new THREE.Group();
    const stem = mesh(new THREE.CylinderGeometry(0.007, 0.011, 0.7, 6), stemMat);
    group.add(stem);
    const needles = mobile ? 9 : 16;
    for (let i = 0; i < needles; i++) {
      const needle = mesh(new THREE.ConeGeometry(0.012, 0.13, 5), needleMat);
      const along = -0.3 + (i / needles) * 0.62;
      const turn = i * 2.4;
      needle.position.set(Math.cos(turn) * 0.025, along, Math.sin(turn) * 0.025);
      needle.rotation.set(Math.sin(turn) * 1.1, 0, -Math.cos(turn) * 1.1);
      group.add(needle);
    }
    return group;
  };
  const garlicMat = material({ color: '#efe6d2', roughness: 0.5, sheen: 0.6, sheenColor: new THREE.Color('#fff7e6') });
  const garlicProfile = [[0.001, -0.12], [0.09, -0.105], [0.16, -0.02], [0.15, 0.07], [0.07, 0.17], [0.012, 0.27], [0.001, 0.285]].map(([x, y]) => new THREE.Vector2(x, y));
  const garlic = () => {
    const group = new THREE.Group();
    group.add(mesh(new THREE.LatheGeometry(garlicProfile, mobile ? 14 : 22), garlicMat));
    const root = mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.04, 8), stemMat);
    root.position.y = -0.135;
    group.add(root);
    return group;
  };
  const pepperMat = material({ color: '#1d1815', roughness: 0.62 });
  const crystalMat = material({ color: '#d8f0ff', roughness: 0.06, clearcoat: 1, transparent: true, opacity: 0.6 });
  const dropMat = material({ color: '#cde9ff', roughness: 0.03, clearcoat: 1, transparent: true, opacity: 0.7 });

  interface Orbit { object: THREE.Object3D; radius: number; angle: number; speed: number; height: number; bob: number; spin: number; size: number }
  const orbits: Orbit[] = [];
  const orbit = (object: THREE.Object3D, size: number) => {
    hero.add(object);
    orbits.push({ object, radius: 1.0 + random() * 0.9, angle: random() * Math.PI * 2, speed: (0.12 + random() * 0.18) * (random() > 0.5 ? 1 : -1), height: (random() - 0.4) * 1.1, bob: random() * 6, spin: 0.3 + random() * 0.8, size });
  };
  for (let i = 0; i < (mobile ? 2 : 3); i++) orbit(rosemary(), 1);
  for (let i = 0; i < (mobile ? 1 : 2); i++) orbit(garlic(), 1.15);
  for (let i = 0; i < (mobile ? 6 : 14); i++) orbit(mesh(new THREE.IcosahedronGeometry(0.036, 1), pepperMat), 1);
  for (let i = 0; i < (mobile ? 4 : 8); i++) {
    const crystal = mesh(new THREE.IcosahedronGeometry(0.06, 0), crystalMat);
    crystal.scale.set(0.8, 1.35, 0.8);
    orbit(crystal, 1);
  }
  for (let i = 0; i < (mobile ? 5 : 10); i++) orbit(mesh(new THREE.SphereGeometry(0.018 + random() * 0.02, 12, 10), dropMat), 1);

  // ---- atmosphere: cold mist, rising ice, dust, and condensation on the box ----
  const mist = Array.from({ length: mobile ? 14 : 30 }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture, color: '#dcefff', transparent: true, depthWrite: false, opacity: 0 }));
    stage.add(sprite);
    return { sprite, phase: random(), angle: random() * Math.PI * 2, reach: 0.5 + random() * 1.4, size: 0.5 + random() * 0.8 };
  });

  const points = (count: number, size: number, colour: string, blending: THREE.Blending) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const pointsMaterial = new THREE.PointsMaterial({ map: dotTexture, size, color: colour, transparent: true, depthWrite: false, opacity: 0, blending });
    const object = new THREE.Points(geometry, pointsMaterial);
    object.frustumCulled = false;
    scene.add(object);
    return object;
  };
  const dustCount = mobile ? 50 : 130;
  const dust = points(dustCount, 0.06, '#f5f0e8', THREE.NormalBlending);
  const dustSeed = Array.from({ length: dustCount }, () => ({ x: (random() - 0.5) * 12, y: -1 + random() * 6, z: (random() - 0.5) * 8, speed: 0.04 + random() * 0.1, drift: random() * 6 }));
  const sparkCount = mobile ? 24 : 60;
  const sparks = points(sparkCount, 0.1, '#cfeaff', THREE.AdditiveBlending);
  const sparkSeed = Array.from({ length: sparkCount }, () => ({ x: (random() - 0.5) * 1.8, z: (random() - 0.5) * 1.1, phase: random(), speed: 0.1 + random() * 0.12, drift: random() * 6 }));

  const beads = Array.from({ length: mobile ? 6 : 14 }, () => {
    const bead = mesh(new THREE.SphereGeometry(0.02 + random() * 0.025, 10, 8), dropMat);
    bead.scale.z = 0.55;
    bead.position.set((random() - 0.5) * (W - 0.5), -0.75 + random() * 1.0, D / 2 + 0.02);
    bead.visible = false;
    stage.add(bead);
    return bead;
  });

  // ---- sizing and the camera ----
  let pointerX = 0, pointerY = 0, smoothX = 0, smoothY = 0, aspect = 1, frame = 0, running = true, previous = 0, time = 0;
  const state: IntroState = { red: 0, box: 0, lid: 0, food: 0, settle: 0, dolly: 0 };

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    aspect = w / h;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  const target = new THREE.Vector3();
  const position = dust.geometry.getAttribute('position') as THREE.BufferAttribute;
  const sparkPosition = sparks.geometry.getAttribute('position') as THREE.BufferAttribute;

  const draw = (now: number) => {
    if (!running) return;
    frame = requestAnimationFrame(draw);
    const delta = Math.min(0.05, (now - (previous || now)) / 1000);
    previous = now;
    time += delta;

    const { red: r, box: b, lid: l, food: f, settle: s, dolly: d } = state;
    const lidOpen = ease(clamp(l));
    const rise = ease(clamp(f));
    const settle = ease(clamp(s));

    // lighting follows the story: red first, then the box, then the cold light from inside
    const dim = 1 - 0.6 * ease(clamp(s));
    scene.environmentIntensity = 0.55 * b * dim;
    key.intensity = 2.3 * b * dim;
    cool.intensity = 0.5 * b;
    rim.intensity = 3.2 * Math.max(r * 0.25, b) * (1 - 0.35 * ease(clamp(s)));
    rim2.intensity = 1.8 * b * dim;
    inside.intensity = 3.4 * lidOpen * (1 - 0.5 * settle);
    glow.material.opacity = 0.34 * r * (1 - 0.35 * d);
    contact.material.opacity = ease(clamp(b)) * 0.9;
    beam.material.opacity = 0.2 * lidOpen * (1 - settle * 0.7);

    // the box: turns towards the viewer as it appears, then drops a little for the logo
    const emerge = ease(clamp(b));
    stage.visible = b > 0.001;
    stage.scale.setScalar(1 - 0.14 * settle);
    stage.position.set(0, lerp(-0.45, 0, emerge) - settle * 0.7, lerp(-1.2, 0, emerge));
    stage.rotation.y = lerp(-1.0, -0.28, emerge) + smoothX * 0.25;
    stage.rotation.x = smoothY * 0.06;
    contact.position.x = stage.position.x;
    contact.position.y = -0.815 + stage.position.y;
    contact.position.z = stage.position.z;
    contact.rotation.z = stage.rotation.y;
    lid.rotation.x = -ease(clamp(lidOpen / 0.95)) * 1.95;

    // the food rises after the lid is up; garnish drifts around it once it clears the rim
    hero.visible = f > 0.001;
    hero.position.set(0, lerp(-0.1, 1.55, rise) - settle * 0.2, lerp(0, 0.2, rise) - settle * 1.4);
    hero.scale.setScalar(lerp(0.85, 1.2, rise) * (1 - 0.18 * settle));
    hero.rotation.y = stage.rotation.y * 0.5;
    meat.rotation.set(lerp(-1.35, -0.42, rise) + Math.sin(time * 0.6) * 0.04, lerp(0, 0.7, rise) + time * 0.3 * rise, Math.sin(time * 0.5) * 0.05 * rise);
    const garnish = ease(clamp((f - 0.5) / 0.5));
    orbits.forEach((o, i) => {
      const angle = o.angle + time * o.speed;
      o.object.position.set(Math.cos(angle) * o.radius * garnish, o.height * garnish + Math.sin(time * 0.8 + o.bob) * 0.06, Math.sin(angle) * o.radius * 0.7 * garnish);
      o.object.rotation.set(time * o.spin * 0.5 + i, time * o.spin + i * 2, i);
      o.object.scale.setScalar(o.size * garnish);
    });

    // mist pours over the rim and sinks, the way cold air does
    mist.forEach(({ sprite, phase, angle, reach, size }) => {
      const life = (phase + time * 0.07) % 1;
      sprite.position.set(Math.cos(angle) * (0.5 + life * reach), 0.45 - life * life * 1.2, Math.sin(angle) * (0.3 + life * reach * 0.7) + 0.2);
      sprite.scale.setScalar(size * (0.5 + life));
      sprite.material.opacity = Math.sin(life * Math.PI) * 0.26 * lidOpen * (1 - settle * 0.5);
    });

    // dust drifts all the way through; ice floats up from the open box
    for (let i = 0; i < dustSeed.length; i++) {
      const p = dustSeed[i];
      const y = ((p.y + 1 + time * p.speed) % 6) - 1;
      position.setXYZ(i, p.x + Math.sin(time * 0.25 + p.drift) * 0.3, y, p.z);
    }
    position.needsUpdate = true;
    (dust.material as THREE.PointsMaterial).opacity = 0.5 * r * (1 - d);
    for (let i = 0; i < sparkSeed.length; i++) {
      const p = sparkSeed[i];
      const life = (p.phase + time * p.speed) % 1;
      sparkPosition.setXYZ(i, p.x + Math.sin(time * 0.6 + p.drift) * 0.15, 0.5 + life * 3.2, p.z);
    }
    sparkPosition.needsUpdate = true;
    (sparks.material as THREE.PointsMaterial).opacity = 0.75 * lidOpen * (1 - settle * 0.6);

    const wet = ease(clamp((l - 0.3) / 0.7));
    beads.forEach((bead, i) => {
      bead.visible = wet > 0.02;
      bead.scale.setScalar(wet);
      bead.scale.z = 0.55 * wet;
      bead.position.y -= delta * 0.012 * (i % 3);
    });

    // camera: a slow push in, a little parallax, then the move into the box
    smoothX += (pointerX - smoothX) * 0.06;
    smoothY += (pointerY - smoothY) * 0.06;
    const base = 8.6 * Math.max(1, 1.0 / aspect);
    const dolly = ease(clamp(d));
    const distance = base * (1 + 0.1 * (1 - emerge)) * lerp(1, 0.26, dolly);
    camera.position.set(smoothX * 0.5 * (1 - dolly), lerp(1.7, 0.9, dolly) + smoothY * 0.3 + 0.5 * settle, distance);
    target.set(0, lerp(0.55 - 0.4 * settle, 0.1, dolly), 0);
    camera.lookAt(target);

    renderer.render(scene, camera);
  };
  renderer.compile(scene, camera);
  frame = requestAnimationFrame(draw);

  return {
    state,
    setPointer: (x, y) => { pointerX = x; pointerY = y; },
    dispose: () => {
      running = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      scene.traverse((object) => {
        const m = object as THREE.Mesh;
        m.geometry?.dispose();
        for (const mat of ([] as THREE.Material[]).concat(m.material || [])) {
          const textured = mat as THREE.MeshBasicMaterial;
          textured.map?.dispose();
          textured.alphaMap?.dispose();
          mat.dispose();
        }
      });
      envMap.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}
