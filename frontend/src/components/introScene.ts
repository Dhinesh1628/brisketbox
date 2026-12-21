/**
 * The cinematic opening, kept deliberately simple: a sealed black BrisketBox emerges from the dark
 * with a red light along its seam, the lid lifts, cold light and mist pour out, and the camera
 * pushes into the light. Modelled in three.js (no downloaded models). The component drives
 * `state` with GSAP; this file only draws it.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { material, mesh, paint, seeded, softDot } from './membership/boxScene';

export interface IntroState {
  /** red backlight and the first dust, 0..1 */
  red: number;
  /** the box comes out of the dark, 0..1 */
  box: number;
  /** lid opening, 0..1 */
  lid: number;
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
  const foam = material({ color: '#3b4144', roughness: 1 });
  const red = material({ color: '#E32636', roughness: 0.38, clearcoat: 0.6 });
  const seam = new THREE.MeshStandardMaterial({ color: '#2a0a0e', emissive: new THREE.Color('#E32636'), emissiveIntensity: 0, roughness: 0.4 });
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

  // the seam where the lid meets the box: a thin red light that says it is sealed
  slab(W + 0.05, 0.022, D + 0.05, seam, 0, floorY + H - 0.012, 0, 0.01);

  // lid, hinged along the back edge
  const lid = new THREE.Group();
  lid.position.set(0, floorY + H, -D / 2);
  stage.add(lid);
  slab(W + 0.06, 0.22, D + 0.04, shell, 0, 0.11, D / 2, 0.08, lid);
  slab(iw - 0.04, 0.08, id - 0.04, foam, 0, -0.02, D / 2, 0.03, lid);
  slab(0.62, 0.05, 0.14, red, 0, 0.235, D / 2, 0.02, lid);
  for (const x of [-0.8, 0.8]) slab(0.22, 0.2, 0.06, steel, x, 0.04, D + 0.05, 0.02, lid);

  // cold light that spills out of the open box: a tall, soft haze rather than a hard cone
  const column = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture, color: '#cfe6ff', transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending }));
  column.scale.set(2.8, 4.6, 1);
  column.position.set(0, floorY + H + 1.5, 0.1);
  stage.add(column);

  // ---- atmosphere: cold mist and a little dust ----
  const mist = Array.from({ length: mobile ? 18 : 36 }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture, color: '#dcefff', transparent: true, depthWrite: false, opacity: 0 }));
    stage.add(sprite);
    return { sprite, phase: random(), angle: random() * Math.PI * 2, reach: 0.5 + random() * 1.4, size: 1.0 + random() * 1.3 };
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
  const dustCount = mobile ? 40 : 90;
  const dust = points(dustCount, 0.035, '#f5f0e8', THREE.NormalBlending);
  const dustSeed = Array.from({ length: dustCount }, () => ({ x: (random() - 0.5) * 12, y: -1 + random() * 6, z: (random() - 0.5) * 8, speed: 0.04 + random() * 0.1, drift: random() * 6 }));
  // ---- sizing and the camera ----
  let pointerX = 0, pointerY = 0, smoothX = 0, smoothY = 0, aspect = 1, frame = 0, running = true, previous = 0, time = 0;
  const state: IntroState = { red: 0, box: 0, lid: 0, settle: 0, dolly: 0 };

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

  const draw = (now: number) => {
    if (!running) return;
    frame = requestAnimationFrame(draw);
    const delta = Math.min(0.05, (now - (previous || now)) / 1000);
    previous = now;
    time += delta;

    const { red: r, box: b, lid: l, settle: s, dolly: d } = state;
    const lidOpen = ease(clamp(l));
    const settle = ease(clamp(s));

    // lighting follows the story: red first, then the box, then the cold light from inside
    const dim = 1 - 0.6 * ease(clamp(s));
    scene.environmentIntensity = 0.55 * b * dim;
    key.intensity = 2.3 * b * dim;
    cool.intensity = 0.5 * b;
    rim.intensity = 3.2 * Math.max(r * 0.25, b) * (1 - 0.35 * ease(clamp(s)));
    rim2.intensity = 1.8 * b * dim;
    inside.intensity = 2.2 * lidOpen * (1 - 0.4 * settle);
    glow.material.opacity = 0.34 * r * (1 - 0.35 * d);
    contact.material.opacity = ease(clamp(b)) * 0.9;
    column.material.opacity = 0.42 * lidOpen * (1 - settle * 0.55);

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
    lid.rotation.x = -lidOpen * 1.55;
    seam.emissiveIntensity = 3.2 * ease(clamp(r * 1.4)) * (1 - ease(clamp(l * 2.2)));

    // mist pours over the rim and sinks, the way cold air does
    mist.forEach(({ sprite, phase, angle, reach, size }) => {
      const life = (phase + time * 0.07) % 1;
      sprite.position.set(Math.cos(angle) * (0.5 + life * reach), 0.45 - life * life * 1.2, Math.sin(angle) * (0.3 + life * reach * 0.7) + 0.2);
      sprite.scale.setScalar(size * (0.5 + life));
      sprite.material.opacity = Math.sin(life * Math.PI) * 0.3 * lidOpen * (1 - settle * 0.4);
    });

    // a little dust drifts through the light
    for (let i = 0; i < dustSeed.length; i++) {
      const p = dustSeed[i];
      const y = ((p.y + 1 + time * p.speed) % 6) - 1;
      position.setXYZ(i, p.x + Math.sin(time * 0.25 + p.drift) * 0.3, y, p.z);
    }
    position.needsUpdate = true;
    (dust.material as THREE.PointsMaterial).opacity = 0.4 * r * (1 - d);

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
