import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, OrbitControls, Sparkles, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import gsap from 'gsap';

export interface FreshnessStudio3DProps {
  productId: string;
  imageUrl: string;
  productName: string;
  category: string;
  addToBoxTrigger: number;
  pointer?: { x: number; y: number };
}

class ModelErrorBoundary extends Component<
  { fallback: React.ReactNode; resetKey: string; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

function getModelPath(productId: string, category: string): string | null {
  if (productId === 'prod_6' || productId === 'prod_5' || category.toLowerCase().includes('chicken')) {
    return '/models/chicken_drumstick.glb';
  }
  return null;
}

const GlbProductMesh: React.FC<{ url: string; reducedMotion: boolean }> = ({ url, reducedMotion }) => {
  const { scene } = useGLTF(url);
  const holderRef = useRef<THREE.Group>(null);

  const cloned = useMemo(() => {
    const c = scene.clone(true);
    const box = new THREE.Box3().setFromObject(c);
    const size = new THREE.Vector3();
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const scale = 2.25 / maxDim;
    c.scale.setScalar(scale);
    const center = new THREE.Vector3();
    box.getCenter(center);
    c.position.sub(center.multiplyScalar(scale));
    c.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    return c;
  }, [scene]);

  useEffect(() => {
    if (!holderRef.current || reducedMotion) return;
    gsap.fromTo(
      holderRef.current.scale,
      { x: 0.85, y: 0.85, z: 0.85 },
      { x: 1, y: 1, z: 1, duration: 0.65, ease: 'power3.out' }
    );
  }, [url, reducedMotion]);

  return (
    <group ref={holderRef} position={[0, -0.08, 0]}>
      <primitive object={cloned} />
    </group>
  );
};

const StonePedestal: React.FC<{ reducedMotion: boolean }> = ({ reducedMotion }) => {
  const ringRef = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (!reducedMotion && ringRef.current) {
      ringRef.current.rotation.y += delta * 0.12;
    }
  });

  return (
    <group ref={ringRef} position={[0, -0.58, 0]}>
      <mesh receiveShadow>
        <cylinderGeometry args={[1.55, 1.68, 0.28, 64]} />
        <meshStandardMaterial color="#111318" roughness={0.18} metalness={0.62} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.142, 0]}>
        <torusGeometry args={[1.56, 0.01, 12, 72]} />
        <meshBasicMaterial color="#E31845" transparent opacity={0.7} />
      </mesh>
    </group>
  );
};

const AddToBoxContainer: React.FC<{ trigger: number; reducedMotion: boolean }> = ({ trigger, reducedMotion }) => {
  const groupRef = useRef<THREE.Group>(null);
  const lidRef = useRef<THREE.Mesh>(null);

  useEffect(() => {
    if (trigger === 0 || reducedMotion || !groupRef.current || !lidRef.current) return;
    const tl = gsap.timeline();
    tl.to(groupRef.current.scale, { x: 1, y: 1, z: 1, duration: 0.2, ease: 'back.out(1.6)' })
      .to(lidRef.current.position, { y: 0.45, duration: 0.2, ease: 'power2.out' })
      .to(lidRef.current.rotation, { x: -0.45, duration: 0.2, ease: 'power2.out' }, '<')
      .to(lidRef.current.position, { y: 0.23, duration: 0.18, delay: 0.25, ease: 'power2.in' })
      .to(lidRef.current.rotation, { x: 0, duration: 0.18, ease: 'power2.in' }, '<')
      .to(groupRef.current.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 0.22, delay: 0.2, ease: 'power2.in' });
  }, [trigger, reducedMotion]);

  return (
    <group ref={groupRef} position={[1.45, -0.35, 0.65]} scale={[0.01, 0.01, 0.01]}>
      <mesh>
        <boxGeometry args={[0.68, 0.42, 0.52]} />
        <meshStandardMaterial color="#15171D" roughness={0.28} metalness={0.45} />
      </mesh>
      <mesh ref={lidRef} position={[0, 0.23, 0]}>
        <boxGeometry args={[0.72, 0.08, 0.56]} />
        <meshStandardMaterial color="#E31845" roughness={0.25} metalness={0.3} />
      </mesh>
    </group>
  );
};

/**
 * React Three Fiber 3D Freshness Studio:
 * - Loads real `chicken_drumstick.glb` with embedded PBR textures
 * - 360° mouse OrbitControls + smooth automatic rotation
 * - Polished black stone pedestal, soft contact shadows, and chilled atmosphere
 */
const FreshnessStudio3D: React.FC<FreshnessStudio3DProps> = ({
  productId,
  imageUrl,
  productName,
  category,
  addToBoxTrigger,
  pointer = { x: 0, y: 0 },
}) => {
  const [webglFailed, setWebglFailed] = useState(false);
  const reducedMotion = useMemo(
    () => typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false),
    []
  );

  const modelPath = getModelPath(productId, category);

  const photoFallback = (
    <div
      className="pointer-events-none absolute inset-0 flex items-center justify-center pb-8"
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
  );

  if (webglFailed) {
    return <div className="relative w-full h-full min-h-[270px] sm:min-h-[340px] lg:min-h-[400px]">{photoFallback}</div>;
  }

  return (
    <div
      className="relative w-full h-full min-h-[270px] sm:min-h-[340px] lg:min-h-[400px]"
      aria-label={`Interactive 360-degree 3D studio for ${productName}`}
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 1.55, 4.1], fov: 35 }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.15;
        }}
        onError={() => setWebglFailed(true)}
      >
        <fog attach="fog" args={['#0B0C10', 4.5, 11]} />
        <ambientLight intensity={0.55} />
        <spotLight
          position={[2.8, 5.2, 3.6]}
          angle={0.42}
          penumbra={0.85}
          intensity={95}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          color="#fff6ed"
        />
        <pointLight position={[3.0, 1.8, -2.0]} intensity={14} color="#87DFFF" />
        <pointLight position={[-3.0, 1.5, -2.0]} intensity={16} color="#E31845" />

        <StonePedestal reducedMotion={reducedMotion} />

        {modelPath ? (
          <ModelErrorBoundary resetKey={modelPath} fallback={null}>
            <Suspense fallback={null}>
              <GlbProductMesh url={modelPath} reducedMotion={reducedMotion} />
            </Suspense>
          </ModelErrorBoundary>
        ) : null}

        <AddToBoxContainer trigger={addToBoxTrigger} reducedMotion={reducedMotion} />

        {!reducedMotion && (
          <Sparkles
            count={28}
            scale={[3.2, 1.8, 3.2]}
            size={1.35}
            speed={0.22}
            opacity={0.42}
            color="#bdf0ff"
          />
        )}

        <ContactShadows position={[0, -0.43, 0]} opacity={0.55} scale={5} blur={2.4} far={2.2} />

        <OrbitControls
          enableZoom={false}
          enablePan={false}
          autoRotate={!reducedMotion}
          autoRotateSpeed={1.35}
          minPolarAngle={Math.PI / 4}
          maxPolarAngle={Math.PI / 2.05}
        />
      </Canvas>

      {/* Honest photography fallback for products without a .glb model yet */}
      {!modelPath && photoFallback}
    </div>
  );
};

export default FreshnessStudio3D;
