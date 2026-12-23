import React from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';

export function ParkingBarrier({
  position,
  rotY = 0,
  isOpenRef,
  side = 'LEFT',
}: {
  position: [number, number, number];
  rotY?: number;
  isOpenRef: () => boolean;
  side?: 'LEFT' | 'RIGHT';
}) {
  const armPivotRef = React.useRef<THREE.Group>(null);
  const ledRef = React.useRef<THREE.MeshBasicMaterial>(null);
  const angleRef = React.useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const open = isOpenRef();
    const targetAngle = open ? (side === 'LEFT' ? Math.PI / 2.15 : -Math.PI / 2.15) : 0;
    angleRef.current = THREE.MathUtils.lerp(angleRef.current, targetAngle, 1 - Math.exp(-8 * dt));
    if (armPivotRef.current) {
      armPivotRef.current.rotation.z = angleRef.current;
    }
    if (ledRef.current) {
      ledRef.current.color.set(open ? '#22C55E' : '#EF4444');
    }
  });

  const dir = side === 'LEFT' ? 1 : -1;

  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {/* Smart Barrier Pedestal Box */}
      <mesh position={[0, 0.52, 0]} castShadow>
        <boxGeometry args={[0.36, 1.04, 0.36]} />
        <meshStandardMaterial color="#1E293B" metalness={0.55} roughness={0.35} />
      </mesh>
      <mesh position={[0, 1.06, 0]}>
        <boxGeometry args={[0.38, 0.06, 0.38]} />
        <meshStandardMaterial color="#F59E0B" roughness={0.3} />
      </mesh>
      {/* Status Indicator LED */}
      <mesh position={[0, 0.85, 0.19]}>
        <circleGeometry args={[0.07, 12]} />
        <meshBasicMaterial ref={ledRef} color="#EF4444" />
      </mesh>

      {/* Animated Boom Arm */}
      <group ref={armPivotRef} position={[0, 0.92, 0]}>
        <mesh position={[dir * 1.15, 0, 0]} castShadow>
          <boxGeometry args={[2.3, 0.08, 0.05]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.3} />
        </mesh>
        {/* Red Warning Stripes */}
        {[0.4, 1.0, 1.6, 2.1].map((offset, idx) => (
          <mesh key={idx} position={[dir * offset, 0, 0.028]}>
            <planeGeometry args={[0.24, 0.075]} />
            <meshBasicMaterial color="#EF4444" />
          </mesh>
        ))}
      </group>
    </group>
  );
}
