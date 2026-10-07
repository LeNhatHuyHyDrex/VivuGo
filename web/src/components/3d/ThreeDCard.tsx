import React, { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Environment } from '@react-three/drei';
import * as THREE from 'three';

// Simple 3D Card component (placeholder for ThreeUI)
function FloatingCard({ color = '#ff6b6b' }: { color?: string }) {
  const meshRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (meshRef.current) {
      meshRef.current.rotation.y = Math.sin(state.clock.elapsedTime) * 0.1;
      meshRef.current.position.y = Math.sin(state.clock.elapsedTime * 0.5) * 0.05;
    }
  });

  return (
    <mesh ref={meshRef}>
      <boxGeometry args={[1, 1.5, 0.1]} />
      <meshStandardMaterial color={color} metalness={0.3} roughness={0.4} />
    </mesh>
  );
}

interface ThreeDCardProps {
  children?: React.ReactNode;
  color?: string;
  className?: string;
}

const ThreeDCard: React.FC<ThreeDCardProps> = ({
  children,
  color = '#ff6b6b',
  className,
}) => {
  return (
    <div className={className} style={{ width: '100%', height: '300px' }}>
      <Canvas camera={{ position: [0, 0, 5], fov: 50 }}>
        <ambientLight intensity={0.5} />
        <pointLight position={[10, 10, 10]} />
        <FloatingCard color={color} />
        <Environment preset="city" />
        <OrbitControls enableZoom={false} autoRotate autoRotateSpeed={0.5} />
      </Canvas>
      {children && (
        <div
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            padding: '16px',
            background: 'rgba(0,0,0,0.7)',
            color: 'white',
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
};

export default ThreeDCard;
