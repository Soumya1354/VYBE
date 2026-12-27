import React, { Component, Suspense, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, Html, OrbitControls, Sparkles } from '@react-three/drei';
import type * as THREE from 'three';
import type { User } from '@/types';

class WebGLErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

/**
 * Architectural Gyroscopic Astrolabe Core
 * Brushed carbon outer gimbal rings + luminous Signal Lime/accent inner prism + coral satellite.
 */
function AstrolabeCore({ accent = '#C6F135' }: { accent?: string }) {
  const outerRing = useRef<THREE.Mesh>(null);
  const midRing = useRef<THREE.Mesh>(null);
  const innerRing = useRef<THREE.Mesh>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  const satRef = useRef<THREE.Mesh>(null);

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();
    if (outerRing.current) {
      outerRing.current.rotation.y += delta * 0.24;
      outerRing.current.rotation.z = Math.sin(t * 0.22) * 0.25;
    }
    if (midRing.current) {
      midRing.current.rotation.x += delta * 0.36;
      midRing.current.rotation.y -= delta * 0.14;
    }
    if (innerRing.current) {
      innerRing.current.rotation.z -= delta * 0.5;
      innerRing.current.rotation.x = Math.PI / 3;
    }
    if (coreRef.current) {
      coreRef.current.rotation.y -= delta * 0.4;
      coreRef.current.rotation.x = Math.cos(t * 0.45) * 0.35;
    }
    if (satRef.current) {
      satRef.current.position.set(Math.cos(t * 0.9) * 2.15, Math.sin(t * 0.7) * 0.65, Math.sin(t * 0.9) * 2.15);
    }
  });

  return (
    <group>
      <Float speed={1.5} rotationIntensity={0.25} floatIntensity={0.35}>
        {/* Luminous core octahedron */}
        <mesh ref={coreRef}>
          <octahedronGeometry args={[0.78, 0]} />
          <meshStandardMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={0.68}
            roughness={0.18}
            metalness={0.65}
          />
        </mesh>

        {/* Precision architectural wireframe cage */}
        <mesh scale={1.36} rotation={[Math.PI / 4, Math.PI / 4, 0]}>
          <boxGeometry args={[0.92, 0.92, 0.92]} />
          <meshBasicMaterial color="#F5F3EE" wireframe transparent opacity={0.18} />
        </mesh>
      </Float>

      {/* Gimbal rings */}
      <mesh ref={outerRing}>
        <torusGeometry args={[2.15, 0.045, 20, 96]} />
        <meshStandardMaterial color="#27272F" metalness={0.92} roughness={0.22} />
      </mesh>
      <mesh ref={midRing}>
        <torusGeometry args={[1.68, 0.028, 16, 80]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.9} roughness={0.2} />
      </mesh>
      <mesh ref={innerRing}>
        <torusGeometry args={[1.28, 0.018, 16, 64]} />
        <meshStandardMaterial color="#FF5D3A" emissive="#FF5D3A" emissiveIntensity={0.85} transparent opacity={0.82} />
      </mesh>

      {/* Orbiting solar coral beacon */}
      <mesh ref={satRef}>
        <sphereGeometry args={[0.12, 16, 16]} />
        <meshStandardMaterial color="#FF5D3A" emissive="#FF5D3A" emissiveIntensity={1.6} />
      </mesh>
    </group>
  );
}

function AvatarOrb({
  user,
  position,
  index,
  onClick,
}: {
  user: User;
  position: [number, number, number];
  index: number;
  onClick?: (u: User) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const color = user.avatarConfig?.primaryColor || '#C6F135';
  const online = user.status === 'online';

  useFrame((state) => {
    if (!groupRef.current) return;
    const t = state.clock.getElapsedTime();
    groupRef.current.position.y = position[1] + Math.sin(t * 1.1 + index * 1.6) * 0.14;
  });

  return (
    <group ref={groupRef} position={position} onClick={() => onClick?.(user)}>
      <mesh>
        {user.avatarConfig?.style === 'crystal' ? (
          <octahedronGeometry args={[0.29, 0]} />
        ) : (
          <sphereGeometry args={[0.25, 24, 24]} />
        )}
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={online ? 0.5 : 0.15}
          roughness={0.22}
          metalness={0.7}
        />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.33, 0.37, 32]} />
        <meshBasicMaterial color={online ? '#C6F135' : '#52525B'} transparent opacity={online ? 0.9 : 0.35} side={2} />
      </mesh>
      <Html distanceFactor={9} position={[0, -0.5, 0]} center>
        <button
          onClick={() => onClick?.(user)}
          className="whitespace-nowrap rounded-full border border-[#F5F3EE]/15 bg-[#09090B]/90 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#F5F3EE] backdrop-blur-md transition hover:border-[#C6F135] hover:text-[#C6F135]"
        >
          <span
            className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: online ? '#C6F135' : '#52525B' }}
          />
          {user.displayName.split(' ')[0]}
        </button>
      </Html>
    </group>
  );
}

interface VybeSceneProps {
  peers?: User[];
  accentColor?: string;
  compact?: boolean;
  performanceMode2D?: boolean;
  onSelectPeer?: (user: User) => void;
  title?: string;
}

export const VybeScene: React.FC<VybeSceneProps> = ({
  peers = [],
  accentColor = '#C6F135',
  compact = false,
  performanceMode2D = false,
  onSelectPeer,
  title,
}) => {
  const peerPositions = useMemo<[number, number, number][]>(() => {
    const shown = peers.slice(0, 8);
    return shown.map((_, i) => {
      const angle = (i / Math.max(shown.length, 1)) * Math.PI * 2 + 0.5;
      const radius = compact ? 2.85 : 3.25;
      return [Math.cos(angle) * radius, i % 2 === 0 ? 0.32 : -0.32, Math.sin(angle) * radius];
    });
  }, [peers, compact]);

  const fallbackUI = (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-2xl bg-[#0C0C0F]"
      style={{
        backgroundImage: `radial-gradient(circle at 50% 50%, ${accentColor}26, rgba(255,93,58,0.08) 45%, transparent 78%), radial-gradient(rgba(245,243,238,0.08) 1px, transparent 1px)`,
        backgroundSize: '100% 100%, 18px 18px',
      }}
    >
      <div className="relative flex h-40 w-40 items-center justify-center">
        <div
          className="absolute inset-0 animate-spin-slow rounded-full border border-dashed opacity-55"
          style={{ borderColor: accentColor }}
        />
        <div className="absolute inset-4 rounded-full border border-[#FF5D3A]/45" />
        <div
          className="flex h-16 w-16 rotate-45 items-center justify-center rounded-xl shadow-lg"
          style={{ backgroundColor: accentColor }}
        >
          <span className="-rotate-45 font-display text-2xl font-bold text-[#09090B]">V</span>
        </div>
      </div>
      {peers.length > 0 && (
        <div className="absolute bottom-3 left-3 right-3 flex flex-wrap justify-center gap-1.5">
          {peers.slice(0, 6).map((p) => (
            <button
              key={p.id}
              onClick={() => onSelectPeer?.(p)}
              className="flex items-center gap-1.5 rounded-full border border-[#F5F3EE]/15 bg-[#09090B]/90 px-2.5 py-0.5 font-mono text-[10px] uppercase text-[#F5F3EE] hover:border-[#C6F135]"
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: p.status === 'online' ? '#C6F135' : '#52525B' }} />
              {p.displayName.split(' ')[0]}
            </button>
          ))}
        </div>
      )}
      {title && (
        <span className="vybe-label absolute left-4 top-3 rounded-full border border-[#F5F3EE]/12 bg-[#09090B]/80 px-2.5 py-1 text-[#F5F3EE]">
          {title} // 2D
        </span>
      )}
    </div>
  );

  if (performanceMode2D) return fallbackUI;

  return (
    <WebGLErrorBoundary fallback={fallbackUI}>
      <div className="relative h-full w-full overflow-hidden rounded-2xl bg-[#0A0A0D]">
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [0, compact ? 1.7 : 2.1, compact ? 6.1 : 6.7], fov: 42 }}
          gl={{ antialias: true, alpha: true, powerPreference: 'default' }}
        >
          <ambientLight intensity={0.55} />
          <pointLight position={[6, 6, 5]} intensity={2.4} color={accentColor} />
          <pointLight position={[-6, -3, -4]} intensity={1.6} color="#FF5D3A" />
          <pointLight position={[0, 4, -6]} intensity={1.1} color="#F5F3EE" />
          <Sparkles count={compact ? 28 : 48} scale={[9, 5, 9]} size={1.4} speed={0.22} color="#F5F3EE" opacity={0.35} />
          <Suspense fallback={null}>
            <AstrolabeCore accent={accentColor} />
            {peers.slice(0, 8).map((u, idx) => (
              <AvatarOrb key={u.id} user={u} position={peerPositions[idx]} index={idx} onClick={onSelectPeer} />
            ))}
          </Suspense>
          <OrbitControls
            enableZoom={false}
            enablePan={false}
            autoRotate
            autoRotateSpeed={0.5}
            maxPolarAngle={Math.PI / 1.7}
            minPolarAngle={Math.PI / 3.1}
          />
        </Canvas>
        {title && (
          <div className="pointer-events-none absolute left-4 top-3 flex items-center gap-2 rounded-full border border-[#F5F3EE]/12 bg-[#09090B]/75 px-3 py-1 backdrop-blur-md">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#C6F135]" />
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#F5F3EE]">
              {title}
            </span>
          </div>
        )}
      </div>
    </WebGLErrorBoundary>
  );
};
