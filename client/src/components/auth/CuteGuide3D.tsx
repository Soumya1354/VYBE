import React, { Component, Suspense, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import type * as THREE from 'three';

class WebGLErrorBoundary extends Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

const CuteGirlMesh: React.FC = () => {
  const rootRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const armRef = useRef<THREE.Group>(null);
  const leftEyeRef = useRef<THREE.Mesh>(null);
  const rightEyeRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    if (rootRef.current) {
      rootRef.current.position.y = -0.55 + Math.sin(t * 2.1) * 0.06;
    }
    if (headRef.current) {
      headRef.current.rotation.y = state.pointer.x * 0.35 + Math.sin(t * 0.9) * 0.06;
      headRef.current.rotation.x = -state.pointer.y * 0.16;
      headRef.current.rotation.z = Math.sin(t * 1.4) * 0.04;
    }
    if (armRef.current) {
      // Friendly wave!
      armRef.current.rotation.z = -0.65 + Math.sin(t * 4.8) * 0.38;
    }
    // Natural cute blinking
    const blinkCycle = t % 3.6;
    const scaleY = blinkCycle > 3.44 && blinkCycle < 3.56 ? 0.12 : 1;
    if (leftEyeRef.current) leftEyeRef.current.scale.y = scaleY;
    if (rightEyeRef.current) rightEyeRef.current.scale.y = scaleY;
  });

  const skin = '#ffd6c2';
  const hair = '#3d2438';
  const hairLight = '#5a3652';
  const sweater = '#00a884';
  const scarf = '#ff7aa2';
  const beanie = '#ffe4ee';
  const blush = '#ff9bb3';

  return (
    <group ref={rootRef} position={[0, -0.55, 0]}>
      {/* Cozy winter sweater torso */}
      <mesh position={[0, -0.38, 0]}>
        <cylinderGeometry args={[0.38, 0.56, 0.92, 24]} />
        <meshStandardMaterial color={sweater} roughness={0.62} />
      </mesh>

      {/* Cute scarf collar */}
      <mesh position={[0, 0.06, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.34, 0.12, 16, 28]} />
        <meshStandardMaterial color={scarf} roughness={0.7} />
      </mesh>
      {/* Scarf tail */}
      <mesh position={[0.2, -0.22, 0.34]} rotation={[0.1, 0, -0.22]}>
        <boxGeometry args={[0.18, 0.48, 0.07]} />
        <meshStandardMaterial color={scarf} roughness={0.7} />
      </mesh>

      {/* Left arm resting */}
      <group position={[-0.42, -0.08, 0]} rotation={[0, 0, 0.4]}>
        <mesh position={[0, -0.24, 0]}>
          <capsuleGeometry args={[0.11, 0.36, 8, 16]} />
          <meshStandardMaterial color={sweater} roughness={0.6} />
        </mesh>
        <mesh position={[0, -0.46, 0]}>
          <sphereGeometry args={[0.11, 16, 16]} />
          <meshStandardMaterial color={skin} roughness={0.5} />
        </mesh>
      </group>

      {/* Right arm waving hello */}
      <group ref={armRef} position={[0.42, -0.04, 0.06]} rotation={[0, 0, -0.65]}>
        <mesh position={[0.04, 0.25, 0]}>
          <capsuleGeometry args={[0.11, 0.36, 8, 16]} />
          <meshStandardMaterial color={sweater} roughness={0.6} />
        </mesh>
        <mesh position={[0.04, 0.48, 0]}>
          <sphereGeometry args={[0.115, 16, 16]} />
          <meshStandardMaterial color={skin} roughness={0.5} />
        </mesh>
      </group>

      {/* Head assembly */}
      <group ref={headRef} position={[0, 0.62, 0]}>
        {/* Face sphere */}
        <mesh>
          <sphereGeometry args={[0.56, 32, 32]} />
          <meshStandardMaterial color={skin} roughness={0.48} />
        </mesh>

        {/* Hair back & sides */}
        <mesh position={[0, 0.08, -0.14]} scale={[1.06, 1.04, 0.96]}>
          <sphereGeometry args={[0.57, 28, 28]} />
          <meshStandardMaterial color={hair} roughness={0.65} />
        </mesh>

        {/* Cute twin-tails */}
        <mesh position={[-0.64, -0.05, -0.1]} rotation={[0.15, 0, 0.35]}>
          <capsuleGeometry args={[0.18, 0.55, 10, 16]} />
          <meshStandardMaterial color={hair} roughness={0.6} />
        </mesh>
        <mesh position={[0.64, -0.05, -0.1]} rotation={[0.15, 0, -0.35]}>
          <capsuleGeometry args={[0.18, 0.55, 10, 16]} />
          <meshStandardMaterial color={hair} roughness={0.6} />
        </mesh>
        {/* Hair ties */}
        <mesh position={[-0.56, 0.22, -0.04]}>
          <sphereGeometry args={[0.09, 14, 14]} />
          <meshStandardMaterial color={scarf} roughness={0.5} />
        </mesh>
        <mesh position={[0.56, 0.22, -0.04]}>
          <sphereGeometry args={[0.09, 14, 14]} />
          <meshStandardMaterial color={scarf} roughness={0.5} />
        </mesh>

        {/* Soft bangs */}
        <mesh position={[-0.22, 0.33, 0.42]} rotation={[0.25, 0, -0.25]}>
          <sphereGeometry args={[0.2, 16, 16]} />
          <meshStandardMaterial color={hairLight} roughness={0.6} />
        </mesh>
        <mesh position={[0.22, 0.33, 0.42]} rotation={[0.25, 0, 0.25]}>
          <sphereGeometry args={[0.2, 16, 16]} />
          <meshStandardMaterial color={hairLight} roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.37, 0.44]}>
          <sphereGeometry args={[0.19, 16, 16]} />
          <meshStandardMaterial color={hair} roughness={0.6} />
        </mesh>

        {/* Cozy Winter Beanie */}
        <mesh position={[0, 0.36, -0.04]} scale={[1.05, 0.82, 1.05]}>
          <sphereGeometry args={[0.56, 28, 28, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
          <meshStandardMaterial color={beanie} roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.34, -0.03]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.54, 0.085, 14, 32]} />
          <meshStandardMaterial color={scarf} roughness={0.75} />
        </mesh>
        {/* Pom-pom */}
        <mesh position={[0, 0.9, -0.08]}>
          <sphereGeometry args={[0.16, 18, 18]} />
          <meshStandardMaterial color="#ffffff" roughness={0.9} />
        </mesh>

        {/* Big glossy eyes */}
        <mesh ref={leftEyeRef} position={[-0.2, 0.02, 0.48]}>
          <sphereGeometry args={[0.095, 16, 16]} />
          <meshStandardMaterial color="#1f1423" roughness={0.12} metalness={0.1} />
        </mesh>
        <mesh ref={rightEyeRef} position={[0.2, 0.02, 0.48]}>
          <sphereGeometry args={[0.095, 16, 16]} />
          <meshStandardMaterial color="#1f1423" roughness={0.12} metalness={0.1} />
        </mesh>
        {/* Sparkle highlights */}
        <mesh position={[-0.17, 0.055, 0.56]}>
          <sphereGeometry args={[0.028, 10, 10]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0.23, 0.055, 0.56]}>
          <sphereGeometry args={[0.028, 10, 10]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>

        {/* Rosy cheeks */}
        <mesh position={[-0.31, -0.1, 0.43]} scale={[1.2, 0.65, 0.4]}>
          <sphereGeometry args={[0.085, 14, 14]} />
          <meshBasicMaterial color={blush} transparent opacity={0.65} />
        </mesh>
        <mesh position={[0.31, -0.1, 0.43]} scale={[1.2, 0.65, 0.4]}>
          <sphereGeometry args={[0.085, 14, 14]} />
          <meshBasicMaterial color={blush} transparent opacity={0.65} />
        </mesh>

        {/* Cute smile */}
        <mesh position={[0, -0.15, 0.5]} rotation={[0.1, 0, Math.PI]}>
          <torusGeometry args={[0.085, 0.02, 10, 20, Math.PI]} />
          <meshStandardMaterial color="#b44d63" roughness={0.4} />
        </mesh>
      </group>
    </group>
  );
};

const FallbackGirl: React.FC = () => (
  <svg viewBox="0 0 180 180" className="mx-auto h-44 w-44 drop-shadow-xl">
    <circle cx="90" cy="95" r="76" fill="rgba(0,168,132,0.16)" />
    <ellipse cx="90" cy="148" rx="44" ry="30" fill="#00a884" />
    <rect x="64" y="114" width="52" height="16" rx="8" fill="#ff7aa2" />
    <circle cx="48" cy="88" r="18" fill="#3d2438" />
    <circle cx="132" cy="88" r="18" fill="#3d2438" />
    <circle cx="90" cy="78" r="38" fill="#ffd6c2" />
    <path d="M52 68 Q90 22 128 68 Q116 40 90 40 Q64 40 52 68Z" fill="#ffe4ee" />
    <circle cx="90" cy="30" r="10" fill="#fff" />
    <ellipse cx="75" cy="82" rx="6" ry="7.5" fill="#1f1423" />
    <ellipse cx="105" cy="82" rx="6" ry="7.5" fill="#1f1423" />
    <circle cx="77" cy="79" r="2.2" fill="#fff" />
    <circle cx="107" cy="79" r="2.2" fill="#fff" />
    <ellipse cx="64" cy="93" rx="6" ry="3.5" fill="#ff9bb3" opacity="0.65" />
    <ellipse cx="116" cy="93" rx="6" ry="3.5" fill="#ff9bb3" opacity="0.65" />
    <path d="M82 95 Q90 103 98 95" stroke="#b44d63" strokeWidth="3" fill="none" strokeLinecap="round" />
  </svg>
);

export const CuteGuide3D: React.FC<{ message: string }> = ({ message }) => {
  const [ready, setReady] = useState(true);
  const reduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  return (
    <div className="flex flex-col items-center">
      {/* Cute Speech Bubble */}
      <div className="relative mb-2 max-w-[260px] rounded-2xl border border-white/25 bg-white/95 px-4 py-2.5 text-center text-xs font-semibold leading-snug text-[#111b21] shadow-xl sm:text-sm">
        {message}
        <span className="absolute -bottom-2 left-1/2 h-4 w-4 -translate-x-1/2 rotate-45 border-b border-r border-white/25 bg-white/95" />
      </div>

      {/* 3D Canvas Character */}
      <div className="relative h-56 w-56 sm:h-72 sm:w-72">
        {reduced || !ready ? (
          <FallbackGirl />
        ) : (
          <WebGLErrorBoundary fallback={<FallbackGirl />}>
            <Suspense fallback={<FallbackGirl />}>
              <Canvas
                dpr={[1, 1.8]}
                camera={{ position: [0, 0.25, 3.25], fov: 38 }}
                onCreated={({ gl }) => {
                  gl.domElement.addEventListener('webglcontextlost', () => setReady(false));
                }}
              >
                <ambientLight intensity={0.95} />
                <directionalLight position={[3, 5, 4]} intensity={1.1} color="#fff7f0" />
                <pointLight position={[-3, 1, 2]} intensity={0.7} color="#7de2ff" />
                <pointLight position={[2, -2, 2]} intensity={0.5} color="#ffb6d5" />
                <CuteGirlMesh />
              </Canvas>
            </Suspense>
          </WebGLErrorBoundary>
        )}
      </div>
    </div>
  );
};
