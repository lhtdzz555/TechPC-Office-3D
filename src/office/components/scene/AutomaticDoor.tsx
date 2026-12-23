import { WALL_TOP, DOOR_TRACK_BASE } from '@/three/config/roof';
import React from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';

export function AutomaticDoor({
  position = [0, 0, 14.0],
  characterPositionsRef,
  onDoorChime,
}: {
  position?: [number, number, number];
  characterPositionsRef: React.MutableRefObject<Map<string, THREE.Vector3>>;
  onDoorChime?: () => void;
}) {
  const leftLeafRef = React.useRef<THREE.Group>(null);
  const rightLeafRef = React.useRef<THREE.Group>(null);
  const sensorLedRef = React.useRef<THREE.MeshBasicMaterial>(null);

  const openProgressRef = React.useRef(0);
  const holdOpenTimerRef = React.useRef(0);
  const wasOpenRef = React.useRef(false);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    let someoneNear = false;
    let someoneBetweenLeaves = false;

    for (const pos of characterPositionsRef.current.values()) {
      const dx = Math.abs(pos.x - position[0]);
      const dz = Math.abs(pos.z - position[2]);
      if (dx < 2.2 && dz < 2.4) {
        someoneNear = true;
      }
      if (dx < 1.75 && dz < 0.95) {
        someoneBetweenLeaves = true;
      }
    }

    if (someoneNear || someoneBetweenLeaves) {
      holdOpenTimerRef.current = 1.4;
      if (!wasOpenRef.current) {
        wasOpenRef.current = true;
        onDoorChime?.();
      }
    } else if (holdOpenTimerRef.current > 0) {
      holdOpenTimerRef.current -= dt;
    } else {
      wasOpenRef.current = false;
    }

    // Never close while anyone is standing between the glass leaves
    const shouldOpen = someoneNear || someoneBetweenLeaves || holdOpenTimerRef.current > 0;
    const target = shouldOpen ? 1 : 0;
    openProgressRef.current = THREE.MathUtils.lerp(
      openProgressRef.current,
      target,
      1 - Math.exp(-7.5 * dt),
    );

    const slideOffset = openProgressRef.current * 1.12;
    if (leftLeafRef.current) {
      leftLeafRef.current.position.x = -0.82 - slideOffset;
    }
    if (rightLeafRef.current) {
      rightLeafRef.current.position.x = 0.82 + slideOffset;
    }
    if (sensorLedRef.current) {
      sensorLedRef.current.color.set(shouldOpen ? '#22C55E' : '#06B6D4');
    }
  });

  return (
    <group position={position}>
      {/* Luxury Brushed Black-Steel & Champagne-Gold Portal Frame */}
      <mesh position={[-1.98, 1.45, 0]} castShadow>
        <boxGeometry args={[0.34, 2.9, 0.36]} />
        <meshStandardMaterial color="#18202C" metalness={0.75} roughness={0.28} />
      </mesh>
      <mesh position={[1.98, 1.45, 0]} castShadow>
        <boxGeometry args={[0.34, 2.9, 0.36]} />
        <meshStandardMaterial color="#18202C" metalness={0.75} roughness={0.28} />
      </mesh>
      {/* Overhead Automatic Drive Transom Header */}
      <mesh position={[0, (WALL_TOP+DOOR_TRACK_BASE)/2, 0]} castShadow>
        <boxGeometry args={[4.3, WALL_TOP-DOOR_TRACK_BASE, 0.42]} />
        <meshStandardMaterial color="#0F172A" metalness={0.8} roughness={0.25} />
      </mesh>
      {/* Motion Radar Sensor Unit + Status LED */}
      <mesh position={[0, 2.9, 0.24]}>
        <boxGeometry args={[0.42, 0.1, 0.08]} />
        <meshStandardMaterial color="#1E293B" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[0, 2.9, 0.29]}>
        <circleGeometry args={[0.032, 10]} />
        <meshBasicMaterial ref={sensorLedRef} color="#06B6D4" />
      </mesh>

      {/* Sliding Left Glass Door Leaf */}
      <group ref={leftLeafRef} position={[-0.82, 1.34, 0]}>
        <mesh>
          <boxGeometry args={[1.58, 2.62, 0.045]} />
          <meshPhysicalMaterial
            color="#BAE6FD"
            transparent
            opacity={0.36}
            roughness={0.08}
            metalness={0.1}
          />
        </mesh>
        {/* Black Aluminum Perimeter Frame */}
        <mesh position={[0.76, 0, 0]}>
          <boxGeometry args={[0.05, 2.64, 0.06]} />
          <meshStandardMaterial color="#0F172A" metalness={0.8} roughness={0.25} />
        </mesh>
        {/* Brushed Champagne Handle Bar */}
        <mesh position={[0.56, 0, 0.055]}>
          <cylinderGeometry args={[0.02, 0.02, 0.9, 10]} />
          <meshStandardMaterial color="#E5C158" metalness={0.88} roughness={0.2} />
        </mesh>
      </group>

      {/* Sliding Right Glass Door Leaf */}
      <group ref={rightLeafRef} position={[0.82, 1.34, 0]}>
        <mesh>
          <boxGeometry args={[1.58, 2.62, 0.045]} />
          <meshPhysicalMaterial
            color="#BAE6FD"
            transparent
            opacity={0.36}
            roughness={0.08}
            metalness={0.1}
          />
        </mesh>
        <mesh position={[-0.76, 0, 0]}>
          <boxGeometry args={[0.05, 2.64, 0.06]} />
          <meshStandardMaterial color="#0F172A" metalness={0.8} roughness={0.25} />
        </mesh>
        <mesh position={[-0.56, 0, 0.055]}>
          <cylinderGeometry args={[0.02, 0.02, 0.9, 10]} />
          <meshStandardMaterial color="#E5C158" metalness={0.88} roughness={0.2} />
        </mesh>
      </group>
    </group>
  );
}
