import React, { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

export interface GlobePin {
  lat: number;
  lng: number;
}

const DEG = Math.PI / 180;
const VIETNAM = { lat: 16, lng: 107.5 };

/** Point on a sphere of radius r for a lat/lng. */
function toVector(lat: number, lng: number, r: number): THREE.Vector3 {
  const phi = (90 - lat) * DEG;
  const theta = (lng + 180) * DEG;
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
}

/** Evenly spread dots (Fibonacci sphere) for the "dotted globe" look. */
function useDots(count: number, radius: number) {
  return useMemo(() => {
    const positions = new Float32Array(count * 3);
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * 2;
      const ring = Math.sqrt(1 - y * y);
      const angle = golden * i;
      positions.set([Math.cos(angle) * ring * radius, y * radius, Math.sin(angle) * ring * radius], i * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return geometry;
  }, [count, radius]);
}

function Pin({ lat, lng, index }: GlobePin & { index: number }) {
  const ring = useRef<THREE.Mesh>(null);
  const position = useMemo(() => toVector(lat, lng, 1.01), [lat, lng]);
  const normal = useMemo(() => position.clone().normalize(), [position]);
  const quaternion = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal), [normal]);

  useFrame(({ clock }) => {
    if (!ring.current) return;
    const t = (clock.elapsedTime * 0.8 + index * 0.37) % 1;
    ring.current.scale.setScalar(1 + t * 2.4);
    (ring.current.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - t);
  });

  return (
    <group position={position} quaternion={quaternion}>
      <mesh>
        <sphereGeometry args={[0.028, 16, 16]} />
        <meshBasicMaterial color="#00a8a2" />
      </mesh>
      <mesh ref={ring}>
        <ringGeometry args={[0.03, 0.042, 32]} />
        <meshBasicMaterial color="#33d7d1" transparent opacity={0.5} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0, 0.07]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.004, 0.004, 0.14, 8]} />
        <meshBasicMaterial color="#00a8a2" transparent opacity={0.7} />
      </mesh>
    </group>
  );
}

function Globe({ pins, animate }: { pins: GlobePin[]; animate: boolean }) {
  const group = useRef<THREE.Group>(null);
  const dots = useDots(1600, 1.002);
  // Rotate so Vietnam faces the camera; the globe then sways gently around it.
  const base = useMemo(() => {
    const v = toVector(VIETNAM.lat, VIETNAM.lng, 1);
    return { y: Math.atan2(-v.x, v.z), x: VIETNAM.lat * DEG * 0.9 };
  }, []);

  useFrame(({ clock }) => {
    if (!group.current) return;
    const t = animate ? clock.elapsedTime : 0;
    group.current.rotation.y = base.y + Math.sin(t * 0.25) * 0.35;
    group.current.rotation.x = base.x + Math.sin(t * 0.18) * 0.05;
  });

  return (
    <group ref={group}>
      <mesh>
        <sphereGeometry args={[0.995, 64, 64]} />
        <meshBasicMaterial color="#f2fffe" />
      </mesh>
      <points geometry={dots}>
        <pointsMaterial color="#14b8a6" size={0.018} sizeAttenuation transparent opacity={0.55} depthWrite={false} />
      </points>
      <mesh>
        <sphereGeometry args={[1.0, 24, 12]} />
        <meshBasicMaterial color="#0ea5e9" wireframe transparent opacity={0.05} />
      </mesh>
      {pins.map((pin, index) => (
        <Pin key={`${pin.lat},${pin.lng}`} {...pin} index={index} />
      ))}
    </group>
  );
}

/** Decorative globe marking where shared community trips go (real trip coordinates). */
const CommunityGlobe: React.FC<{ pins: GlobePin[]; className?: string }> = ({ pins, className }) => {
  const animate = useMemo(
    () => typeof window === "undefined" || !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    [],
  );
  return (
    <div className={className} aria-hidden="true">
      <Canvas flat camera={{ position: [0, 0, 2.7], fov: 45 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }}>
        {/* Soft halo behind the globe */}
        <mesh position={[0, 0, -0.2]}>
          <circleGeometry args={[1.22, 64]} />
          <meshBasicMaterial color="#99f6e4" transparent opacity={0.28} />
        </mesh>
        <Globe pins={pins} animate={animate} />
      </Canvas>
    </div>
  );
};

export default CommunityGlobe;
