import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import gsap from 'gsap';

export interface FreshnessStudio3DProps {
  imageUrl: string;
  productName: string;
  category: string;
  /** Incrementing counter triggered when user clicks Add to Box. */
  addToBoxTrigger: number;
  /** Optional subtle mouse parallax target (-1..1). */
  pointer?: { x: number; y: number };
}

function createMistTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, 'rgba(215, 240, 255, 0.35)');
    grad.addColorStop(0.45, 'rgba(135, 223, 255, 0.14)');
    grad.addColorStop(1, 'rgba(11, 12, 16, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(canvas);
}

function createStoneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#181a20';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1800; i++) {
      const x = (i * 73) % 256;
      const y = (i * 137) % 256;
      const shade = 18 + ((i * 29) % 24);
      ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 5})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function getCategoryAccent(category: string): { primary: number; rim: number } {
  const c = category.toLowerCase();
  if (c.includes('seafood') || c.includes('fish')) {
    return { primary: 0x87dfff, rim: 0xe31845 };
  }
  if (c.includes('egg')) {
    return { primary: 0xf59e0b, rim: 0xe31845 };
  }
  return { primary: 0xe31845, rim: 0x87dfff };
}

/**
 * Interactive Three.js 3D Freshness Studio stage:
 * - Rotating dark basalt pedestal
 * - Sculpted 3D platter textured with real BrisketBox food photography
 * - Floating faceted ice crystals & drifting cold mist
 * - GSAP product-switch & miniature cold-box lid animations
 */
const FreshnessStudio3D: React.FC<FreshnessStudio3DProps> = ({
  imageUrl,
  productName,
  category,
  addToBoxTrigger,
  pointer = { x: 0, y: 0 },
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef(pointer);
  pointerRef.current = pointer;

  const [webglFailed, setWebglFailed] = useState(false);

  const sceneRefs = useRef<{
    platterGroup: THREE.Group;
    foodMat: THREE.MeshStandardMaterial;
    pedestalGroup: THREE.Group;
    rimLight: THREE.PointLight;
    accentLight: THREE.PointLight;
    boxGroup: THREE.Group;
    boxLid: THREE.Mesh;
    camera: THREE.PerspectiveCamera;
    textureLoader: THREE.TextureLoader;
    reducedMotion: boolean;
  } | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = container.clientWidth || 520;
    const height = container.clientHeight || 420;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0b0c10, 0.045);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.set(0, 2.35, 6.4);
    camera.lookAt(0, 0.25, 0);

    // Studio lighting
    const ambient = new THREE.AmbientLight(0xdbeafe, 0.65);
    scene.add(ambient);

    const keyLight = new THREE.SpotLight(0xffffff, 38, 20, Math.PI / 4, 0.55, 1.4);
    keyLight.position.set(2.8, 5.6, 4.2);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(0xe31845, 18, 12);
    rimLight.position.set(-3.2, 2.0, -2.2);
    scene.add(rimLight);

    const accentLight = new THREE.PointLight(0x87dfff, 10, 12);
    accentLight.position.set(3.2, 1.8, -1.8);
    scene.add(accentLight);

    // Reflective dark stage floor
    const floorGeo = new THREE.CircleGeometry(6, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0b0c10,
      roughness: 0.35,
      metalness: 0.45,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.85;
    scene.add(floor);

    // Rotating dark stone pedestal
    const pedestalGroup = new THREE.Group();
    const stoneTex = createStoneTexture();
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: 0x1a1c24,
      map: stoneTex,
      bumpMap: stoneTex,
      bumpScale: 0.04,
      roughness: 0.48,
      metalness: 0.25,
    });
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.88, 2.05, 0.42, 48), pedestalMat);
    pedestal.position.y = -0.55;
    pedestalGroup.add(pedestal);

    const ringMat = new THREE.MeshBasicMaterial({ color: 0xe31845, transparent: true, opacity: 0.45 });
    const pedestalRing = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.018, 12, 64), ringMat);
    pedestalRing.rotation.x = Math.PI / 2;
    pedestalRing.position.y = -0.34;
    pedestalGroup.add(pedestalRing);
    scene.add(pedestalGroup);

    // Sculpted 3D Food Platter
    const platterGroup = new THREE.Group();
    const trayMat = new THREE.MeshStandardMaterial({
      color: 0x12141a,
      roughness: 0.28,
      metalness: 0.55,
    });
    const tray = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.32, 0.14, 48), trayMat);
    tray.position.y = -0.05;
    platterGroup.add(tray);

    const textureLoader = new THREE.TextureLoader();
    const foodMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.32,
      metalness: 0.08,
    });
    const foodDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.38, 0.04, 48), foodMat);
    foodDisc.position.y = 0.04;
    platterGroup.add(foodDisc);
    platterGroup.rotation.x = 0.28;
    platterGroup.position.y = -0.02;
    scene.add(platterGroup);

    // Miniature BrisketBox cold box for Add-to-Box animation
    const boxGroup = new THREE.Group();
    boxGroup.position.set(2.05, -0.52, 0.85);
    boxGroup.scale.set(0.01, 0.01, 0.01);
    const boxBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.58, 0.7),
      new THREE.MeshStandardMaterial({ color: 0x15171d, roughness: 0.35, metalness: 0.4 })
    );
    boxGroup.add(boxBody);
    const boxStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.12, 0.72),
      new THREE.MeshBasicMaterial({ color: 0xe31845 })
    );
    boxStripe.position.y = -0.05;
    boxGroup.add(boxStripe);

    const boxLid = new THREE.Mesh(
      new THREE.BoxGeometry(0.94, 0.1, 0.74),
      new THREE.MeshStandardMaterial({ color: 0xe31845, roughness: 0.3, metalness: 0.3 })
    );
    boxLid.position.set(0, 0.34, 0);
    boxGroup.add(boxLid);
    scene.add(boxGroup);

    // Floating Ice Crystals
    const iceGroup = new THREE.Group();
    const iceGeo = new THREE.IcosahedronGeometry(0.09, 0);
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0xbfefff,
      emissive: 0x164e63,
      emissiveIntensity: 0.35,
      roughness: 0.12,
      metalness: 0.15,
      transparent: true,
      opacity: 0.82,
    });
    const iceItems: Array<{ mesh: THREE.Mesh; angle: number; radius: number; y: number; speed: number }> = [];
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(iceGeo, iceMat);
      const angle = (i / 16) * Math.PI * 2;
      const radius = 1.65 + (i % 3) * 0.48;
      const y = -0.15 + ((i * 0.27) % 1.45);
      const s = 0.55 + (i % 4) * 0.25;
      m.scale.set(s, s * 1.2, s * 0.85);
      m.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      iceGroup.add(m);
      iceItems.push({ mesh: m, angle, radius, y, speed: 0.18 + (i % 5) * 0.04 });
    }
    scene.add(iceGroup);

    // Cold Mist Particles
    const mistTex = createMistTexture();
    const mistCount = 42;
    const mistPositions = new Float32Array(mistCount * 3);
    for (let i = 0; i < mistCount; i++) {
      mistPositions[i * 3] = ((i * 37) % 100) / 16 - 3.1;
      mistPositions[i * 3 + 1] = -0.75 + ((i * 19) % 25) / 25;
      mistPositions[i * 3 + 2] = ((i * 53) % 100) / 22 - 2.2;
    }
    const mistGeo = new THREE.BufferGeometry();
    mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPositions, 3));
    const mistMat = new THREE.PointsMaterial({
      size: 1.15,
      map: mistTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mistPoints = new THREE.Points(mistGeo, mistMat);
    scene.add(mistPoints);

    sceneRefs.current = {
      platterGroup,
      foodMat,
      pedestalGroup,
      rimLight,
      accentLight,
      boxGroup,
      boxLid,
      camera,
      textureLoader,
      reducedMotion,
    };

    // Initial dramatic entrance
    if (!reducedMotion) {
      camera.position.z = 7.4;
      platterGroup.position.y = -0.65;
      gsap.to(camera.position, { z: 5.75, duration: 1.2, ease: 'power3.out' });
      gsap.to(platterGroup.position, { y: 0.02, duration: 1.0, ease: 'power3.out' });
    } else {
      camera.position.z = 5.75;
      platterGroup.position.y = 0.02;
    }

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 520;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    let rafId = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      if (!reducedMotion) {
        pedestalGroup.rotation.y = t * 0.14;
        platterGroup.rotation.y = Math.sin(t * 0.45) * 0.22 + pointerRef.current.x * 0.25;
        platterGroup.rotation.x = 0.28 + pointerRef.current.y * 0.1;
        for (const item of iceItems) {
          const a = item.angle + t * item.speed;
          item.mesh.position.x = Math.cos(a) * item.radius;
          item.mesh.position.z = Math.sin(a) * item.radius;
          item.mesh.position.y = item.y + Math.sin(t * 1.4 + item.angle) * 0.08;
          item.mesh.rotation.x += 0.008;
          item.mesh.rotation.y += 0.01;
        }
        mistPoints.rotation.y = t * 0.035;
      }
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      stoneTex.dispose();
      mistTex.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      pedestalMat.dispose();
      ringMat.dispose();
      trayMat.dispose();
      foodMat.dispose();
      iceGeo.dispose();
      iceMat.dispose();
      mistGeo.dispose();
      mistMat.dispose();
      renderer.dispose();
      sceneRefs.current = null;
    };
  }, []);

  // Smooth GSAP product transformation when image or category changes
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;

    const accent = getCategoryAccent(category);
    const c1 = new THREE.Color(accent.primary);
    const c2 = new THREE.Color(accent.rim);
    gsap.to(refs.rimLight.color, { r: c1.r, g: c1.g, b: c1.b, duration: 0.65 });
    gsap.to(refs.accentLight.color, { r: c2.r, g: c2.g, b: c2.b, duration: 0.65 });

    const applyTexture = (tex: THREE.Texture) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      refs.foodMat.map = tex;
      refs.foodMat.needsUpdate = true;
    };

    const loadAndSwap = () => {
      refs.textureLoader.load(
        imageUrl,
        (tex) => applyTexture(tex),
        undefined,
        () => refs.textureLoader.load('/images/hero_banner_meat.webp', (fallback) => applyTexture(fallback))
      );
    };

    if (refs.reducedMotion) {
      loadAndSwap();
      return;
    }

    const tl = gsap.timeline();
    tl.to(refs.platterGroup.scale, { x: 0.86, y: 0.86, z: 0.86, duration: 0.24, ease: 'power2.in' })
      .call(loadAndSwap)
      .to(refs.platterGroup.rotation, { y: refs.platterGroup.rotation.y + Math.PI * 0.5, duration: 0.55, ease: 'power3.out' }, '<')
      .to(refs.platterGroup.scale, { x: 1, y: 1, z: 1, duration: 0.45, ease: 'back.out(1.4)' });
  }, [imageUrl, category]);

  // 3D Add-to-Box miniature cold-box lid animation
  useEffect(() => {
    if (addToBoxTrigger === 0) return;
    const refs = sceneRefs.current;
    if (!refs || refs.reducedMotion) return;

    const tl = gsap.timeline();
    tl.to(refs.boxGroup.scale, { x: 1, y: 1, z: 1, duration: 0.22, ease: 'back.out(1.6)' })
      .to(refs.boxLid.position, { y: 0.68, duration: 0.2, ease: 'power2.out' })
      .to(refs.boxLid.rotation, { x: -0.45, duration: 0.2, ease: 'power2.out' }, '<')
      .to(refs.platterGroup.position, { x: 0.55, y: 0.28, duration: 0.22, ease: 'power2.inOut' }, '<')
      .to(refs.platterGroup.position, { x: 0, y: 0.02, duration: 0.26, ease: 'power2.out' })
      .to(refs.boxLid.position, { y: 0.34, duration: 0.18, ease: 'power2.in' }, '-=0.1')
      .to(refs.boxLid.rotation, { x: 0, duration: 0.18, ease: 'power2.in' }, '<')
      .to(refs.boxGroup.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 0.25, delay: 0.25, ease: 'power2.in' });
  }, [addToBoxTrigger]);

  if (webglFailed) {
    return (
      <div className="w-full h-full flex items-center justify-center p-4">
        <img
          src={imageUrl}
          alt={productName}
          className="w-64 h-64 sm:w-80 sm:h-80 object-cover rounded-full border-2 border-[#E31845]/50 shadow-2xl"
          onError={(e) => { (e.currentTarget as HTMLImageElement).src = '/images/hero_banner_meat.webp'; }}
        />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="w-full h-full min-h-[260px] sm:min-h-[340px] lg:min-h-[400px]"
      aria-label={`Interactive 3D view of ${productName}`}
    />
  );
};

export default FreshnessStudio3D;
