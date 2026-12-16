import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import gsap from 'gsap';
import { createChickenPiece3D } from './chicken3d';

export interface FreshnessStudio3DProps {
  productId: string;
  imageUrl: string;
  productName: string;
  category: string;
  addToBoxTrigger: number;
  pointer?: { x: number; y: number };
}

function createMistTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, 'rgba(210, 238, 255, 0.24)');
    grad.addColorStop(0.5, 'rgba(135, 223, 255, 0.09)');
    grad.addColorStop(1, 'rgba(11, 12, 16, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(canvas);
}

function createPolishedStoneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f1116';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      const x = (i * 79) % 256;
      const y = (i * 149) % 256;
      const shade = 14 + ((i * 17) % 14);
      ctx.fillStyle = `rgb(${shade}, ${shade + 1}, ${shade + 4})`;
      ctx.fillRect(x, y, 2, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function getCategoryAccent(category: string): { key: number; rim: number } {
  const c = category.toLowerCase();
  if (c.includes('seafood') || c.includes('fish')) {
    return { key: 0xfff5eb, rim: 0x87dfff };
  }
  if (c.includes('egg')) {
    return { key: 0xfff3e0, rim: 0xf59e0b };
  }
  return { key: 0xfff1eb, rim: 0xe31845 };
}

/**
 * Interactive Three.js 3D Freshness Studio:
 * - Polished black stone pedestal with subtle reflections & crimson accent ring
 * - Restrained micro-ice crystals, condensation specks, and gentle cold mist
 * - Loads real `.glb` models from `/models/<productId>.glb` when available;
 *   otherwise pairs the 3D pedestal & cold atmosphere with an honest high-res
 *   product photography fallback overlay (never faking a flat photo as a 3D mesh).
 */
const FreshnessStudio3D: React.FC<FreshnessStudio3DProps> = ({
  productId,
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
  const [hasGlbModel, setHasGlbModel] = useState(false);
  const photoRef = useRef<HTMLDivElement>(null);

  const sceneRefs = useRef<{
    scene: THREE.Scene;
    modelHolder: THREE.Group;
    pedestalGroup: THREE.Group;
    rimLight: THREE.PointLight;
    coolLight: THREE.PointLight;
    boxGroup: THREE.Group;
    boxLid: THREE.Mesh;
    camera: THREE.PerspectiveCamera;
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
    const height = container.clientHeight || 400;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0b0c10, 0.048);

    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 40);
    camera.position.set(0, 2.25, 6.1);
    camera.lookAt(0, 0.15, 0);

    // Food advertising 4-point lighting
    const ambient = new THREE.AmbientLight(0xdbeafe, 0.55);
    scene.add(ambient);

    const keyLight = new THREE.SpotLight(0xfff5eb, 42, 20, Math.PI / 4, 0.65, 1.4);
    keyLight.position.set(2.6, 5.4, 4.0);
    scene.add(keyLight);

    const coolLight = new THREE.PointLight(0x87dfff, 11, 12);
    coolLight.position.set(3.2, 1.9, -2.0);
    scene.add(coolLight);

    const rimLight = new THREE.PointLight(0xe31845, 14, 12);
    rimLight.position.set(-3.2, 1.6, -2.2);
    scene.add(rimLight);

    // Subtle reflective dark stage floor
    const floorGeo = new THREE.CircleGeometry(6, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x090a0e,
      roughness: 0.22,
      metalness: 0.65,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.92;
    scene.add(floor);

    // Polished black stone pedestal + thin BrisketBox crimson accent ring
    const pedestalGroup = new THREE.Group();
    const stoneTex = createPolishedStoneTexture();
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: 0x111318,
      map: stoneTex,
      roughness: 0.18,
      metalness: 0.62,
    });
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.92, 2.08, 0.36, 64), pedestalMat);
    pedestal.position.y = -0.72;
    pedestalGroup.add(pedestal);

    const ringMat = new THREE.MeshBasicMaterial({ color: 0xe31845, transparent: true, opacity: 0.65 });
    const pedestalRing = new THREE.Mesh(new THREE.TorusGeometry(1.93, 0.012, 12, 72), ringMat);
    pedestalRing.rotation.x = Math.PI / 2;
    pedestalRing.position.y = -0.54;
    pedestalGroup.add(pedestalRing);

    // Soft contact shadow disc on top of pedestal
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45 });
    const contactShadow = new THREE.Mesh(new THREE.CircleGeometry(1.35, 48), shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = -0.535;
    pedestalGroup.add(contactShadow);
    scene.add(pedestalGroup);

    // Holder for optional `.glb` 3D food models
    const modelHolder = new THREE.Group();
    modelHolder.position.y = -0.42;
    scene.add(modelHolder);

    // Sleek insulated BrisketBox container for Add-to-Box animation
    const boxGroup = new THREE.Group();
    boxGroup.position.set(1.95, -0.62, 0.85);
    boxGroup.scale.set(0.01, 0.01, 0.01);
    const boxBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 0.54, 0.66),
      new THREE.MeshStandardMaterial({ color: 0x12141a, roughness: 0.25, metalness: 0.5 })
    );
    boxGroup.add(boxBody);
    const boxBand = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.09, 0.68),
      new THREE.MeshBasicMaterial({ color: 0xe31845 })
    );
    boxBand.position.y = -0.04;
    boxGroup.add(boxBand);
    const boxLid = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.09, 0.7),
      new THREE.MeshStandardMaterial({ color: 0xe31845, roughness: 0.25, metalness: 0.35 })
    );
    boxLid.position.set(0, 0.31, 0);
    boxGroup.add(boxLid);
    scene.add(boxGroup);

    // Restrained fine micro-ice crystals & condensation specks (no oversized polygons)
    const crystalCount = 56;
    const crystalGeo = new THREE.OctahedronGeometry(0.022, 0);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xdff6ff,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.3,
      roughness: 0.12,
      metalness: 0.15,
      transparent: true,
      opacity: 0.7,
    });
    const crystals: Array<{ mesh: THREE.Mesh; angle: number; radius: number; y: number; speed: number }> = [];
    for (let i = 0; i < crystalCount; i++) {
      const m = new THREE.Mesh(crystalGeo, crystalMat);
      const angle = (i / crystalCount) * Math.PI * 2;
      const radius = 1.45 + ((i * 19) % 100) / 100;
      const y = -0.52 + ((i * 23) % 120) / 85;
      const s = 0.45 + ((i * 11) % 10) / 14;
      m.scale.set(s, s, s);
      m.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      scene.add(m);
      crystals.push({ mesh: m, angle, radius, y, speed: 0.08 + (i % 4) * 0.02 });
    }

    // Gentle restrained cold mist
    const mistTex = createMistTexture();
    const mistCount = 28;
    const mistPositions = new Float32Array(mistCount * 3);
    for (let i = 0; i < mistCount; i++) {
      mistPositions[i * 3] = ((i * 37) % 100) / 20 - 2.5;
      mistPositions[i * 3 + 1] = -0.78 + ((i * 19) % 20) / 30;
      mistPositions[i * 3 + 2] = ((i * 53) % 100) / 24 - 2.0;
    }
    const mistGeo = new THREE.BufferGeometry();
    mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPositions, 3));
    const mistMat = new THREE.PointsMaterial({
      size: 1.05,
      map: mistTex,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mistPoints = new THREE.Points(mistGeo, mistMat);
    scene.add(mistPoints);

    sceneRefs.current = {
      scene,
      modelHolder,
      pedestalGroup,
      rimLight,
      coolLight,
      boxGroup,
      boxLid,
      camera,
      reducedMotion,
    };

    if (!reducedMotion) {
      camera.position.z = 7.0;
      gsap.to(camera.position, { z: 5.7, duration: 1.1, ease: 'power3.out' });
    } else {
      camera.position.z = 5.7;
    }

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 520;
      const h = container.clientHeight || 400;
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
        pedestalGroup.rotation.y = t * 0.1;
        modelHolder.rotation.y = t * 0.1 + pointerRef.current.x * 0.22;
        for (const c of crystals) {
          const a = c.angle + t * c.speed;
          c.mesh.position.x = Math.cos(a) * c.radius;
          c.mesh.position.z = Math.sin(a) * c.radius;
          c.mesh.position.y = c.y + Math.sin(t * 1.1 + c.angle) * 0.04;
        }
        mistPoints.rotation.y = t * 0.025;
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
      shadowMat.dispose();
      crystalGeo.dispose();
      crystalMat.dispose();
      mistGeo.dispose();
      mistMat.dispose();
      renderer.dispose();
      sceneRefs.current = null;
    };
  }, []);

  // Load real `.glb` food model if present in `/models/<productId>.glb`, or animate honest photo fallback
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;

    const accent = getCategoryAccent(category);
    const rimColor = new THREE.Color(accent.rim);
    gsap.to(refs.rimLight.color, { r: rimColor.r, g: rimColor.g, b: rimColor.b, duration: 0.65 });

    let cancelled = false;
    let chickenCleanup: (() => void) | null = null;
    while (refs.modelHolder.children.length > 0) {
      refs.modelHolder.remove(refs.modelHolder.children[0]);
    }
    setHasGlbModel(false);

    const mountProceduralChickenIfMatch = () => {
      const isChicken =
        productId === 'prod_6' ||
        productId === 'prod_5' ||
        category.toLowerCase().includes('chicken');
      if (!isChicken) return false;
      const { group, dispose } = createChickenPiece3D();
      chickenCleanup = dispose;
      group.position.y = 0.28;
      refs.modelHolder.add(group);
      setHasGlbModel(true);
      if (!refs.reducedMotion) {
        gsap.fromTo(group.scale, { x: 0.85, y: 0.85, z: 0.85 }, { x: 1, y: 1, z: 1, duration: 0.6, ease: 'back.out(1.2)' });
      }
      return true;
    };

    const loader = new GLTFLoader();
    loader.load(
      `/models/${encodeURIComponent(productId)}.glb`,
      (gltf) => {
        if (cancelled || !sceneRefs.current) return;
        const root = gltf.scene;
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        box.getSize(size);
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = 2.2 / maxDim;
        root.scale.setScalar(scale);
        const center = new THREE.Vector3();
        box.getCenter(center);
        root.position.sub(center.multiplyScalar(scale));
        root.position.y += 0.35;
        refs.modelHolder.add(root);
        setHasGlbModel(true);

        if (!refs.reducedMotion) {
          gsap.fromTo(root.scale, { x: scale * 0.85, y: scale * 0.85, z: scale * 0.85 }, { x: scale, y: scale, z: scale, duration: 0.6, ease: 'power3.out' });
        }
      },
      undefined,
      () => {
        if (cancelled) return;
        if (mountProceduralChickenIfMatch()) return;
        setHasGlbModel(false);
        if (photoRef.current && !refs.reducedMotion) {
          gsap.fromTo(
            photoRef.current,
            { opacity: 0, y: 12, scale: 0.94 },
            { opacity: 1, y: 0, scale: 1, duration: 0.55, ease: 'power3.out' }
          );
        }
      }
    );

    return () => {
      cancelled = true;
      if (chickenCleanup) chickenCleanup();
    };
  }, [productId, category]);

  // Miniature 3D BrisketBox lid opening animation on Add to Box
  useEffect(() => {
    if (addToBoxTrigger === 0) return;
    const refs = sceneRefs.current;
    if (!refs || refs.reducedMotion) return;

    const tl = gsap.timeline();
    tl.to(refs.boxGroup.scale, { x: 1, y: 1, z: 1, duration: 0.2, ease: 'back.out(1.6)' })
      .to(refs.boxLid.position, { y: 0.62, duration: 0.2, ease: 'power2.out' })
      .to(refs.boxLid.rotation, { x: -0.45, duration: 0.2, ease: 'power2.out' }, '<')
      .to(refs.boxLid.position, { y: 0.31, duration: 0.18, delay: 0.22, ease: 'power2.in' })
      .to(refs.boxLid.rotation, { x: 0, duration: 0.18, ease: 'power2.in' }, '<')
      .to(refs.boxGroup.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 0.24, delay: 0.2, ease: 'power2.in' });
  }, [addToBoxTrigger]);

  return (
    <div className="relative w-full h-full min-h-[270px] sm:min-h-[340px] lg:min-h-[400px]">
      {!webglFailed && (
        <div
          ref={containerRef}
          className="absolute inset-0 w-full h-full"
          aria-label={`Interactive 3D pedestal studio for ${productName}`}
        />
      )}

      {/* Honest high-res product photography showcase above the 3D stone pedestal when no .glb model is present */}
      {!hasGlbModel && (
        <div
          ref={photoRef}
          className="pointer-events-none absolute inset-0 flex items-center justify-center pb-10"
          style={{
            transform: `perspective(900px) rotateY(${pointer.x * 5}deg) rotateX(${-pointer.y * 4}deg)`,
            transition: 'transform 180ms ease-out',
          }}
        >
          <div className="relative">
            <div className="absolute -inset-4 rounded-full bg-[#87DFFF]/10 blur-2xl" aria-hidden="true" />
            <img
              src={imageUrl}
              alt={productName}
              className="relative w-44 h-44 sm:w-56 sm:h-56 lg:w-64 lg:h-64 object-cover rounded-full border border-white/20 shadow-[0_24px_48px_rgba(0,0,0,0.75)]"
              onError={(e) => { (e.currentTarget as HTMLImageElement).src = '/images/hero_banner_meat.webp'; }}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default FreshnessStudio3D;
