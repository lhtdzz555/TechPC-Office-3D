import React from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';

export type CitizenRole =
  | 'OFFICE_WORKER'
  | 'STUDENT'
  | 'SHOPPER'
  | 'COMMUTER'
  | 'COURIER'
  | 'PROSPECT'
  | 'FRIENDS'
  | 'BUS_RIDER';

export interface PedestrianVisualSnapshot {
  id: string;
  active: boolean;
  role: CitizenRole;
  x: number;
  y: number;
  z: number;
  rotY: number;
  speed: number;
  pose: 'WALK' | 'IDLE' | 'SIT' | 'PHONE' | 'TALK';
  topColor: string;
  bottomColor: string;
  skinColor: string;
  hairColor: string;
  hasBackpack: boolean;
  hasShoppingBag: boolean;
}

export const PedestrianModel = React.memo(function PedestrianModel({
  slotIndex,
  poolRef,
  raining,
}: {
  slotIndex: number;
  poolRef: React.MutableRefObject<PedestrianVisualSnapshot[]>;
  raining: boolean;
}) {
  const rootRef = React.useRef<THREE.Group>(null);
  const bodyRef = React.useRef<THREE.Group>(null);
  const lLegRef = React.useRef<THREE.Mesh>(null);
  const rLegRef = React.useRef<THREE.Mesh>(null);
  const lArmRef = React.useRef<THREE.Group>(null);
  const rArmRef = React.useRef<THREE.Group>(null);
  const umbrellaRef = React.useRef<THREE.Group>(null);
  const topMatRef = React.useRef<THREE.MeshStandardMaterial>(null);
  const botMatRef = React.useRef<THREE.MeshStandardMaterial>(null);
  const phaseRef = React.useRef(slotIndex * 0.9);

  useFrame((_, delta) => {
    const p = poolRef.current[slotIndex];
    const root = rootRef.current;
    if (!root || !p) return;

    root.visible = p.active;
    if (!p.active) return;

    const dt = Math.min(delta, 0.05);
    root.position.set(p.x, p.y, p.z);
    root.rotation.y = p.rotY;

    if (topMatRef.current) topMatRef.current.color.set(p.topColor);
    if (botMatRef.current) botMatRef.current.color.set(p.bottomColor);
    if (umbrellaRef.current) umbrellaRef.current.visible = raining && p.pose !== 'SIT';

    phaseRef.current += dt * (p.pose === 'WALK' ? 8.2 : 2.6);
    const t = phaseRef.current;

    if (bodyRef.current) {
      bodyRef.current.position.y = p.pose === 'SIT' ? 0.5 : 0.78 + (p.pose === 'WALK' ? Math.abs(Math.sin(t)) * 0.025 : 0);
    }

    if (lLegRef.current && rLegRef.current && lArmRef.current && rArmRef.current) {
      if (p.pose === 'WALK') {
        const sw = Math.sin(t) * 0.52;
        lLegRef.current.rotation.x = sw;
        rLegRef.current.rotation.x = -sw;
        lArmRef.current.rotation.x = -sw * 0.65;
        rArmRef.current.rotation.x = raining ? -0.95 : sw * 0.65;
      } else if (p.pose === 'SIT') {
        lLegRef.current.rotation.x = -Math.PI / 2;
        rLegRef.current.rotation.x = -Math.PI / 2;
        lArmRef.current.rotation.x = -0.55;
        rArmRef.current.rotation.x = -0.55;
      } else if (p.pose === 'PHONE') {
        lLegRef.current.rotation.x = 0;
        rLegRef.current.rotation.x = 0;
        lArmRef.current.rotation.x = -0.15;
        rArmRef.current.rotation.x = -1.15;
      } else if (p.pose === 'TALK') {
        lLegRef.current.rotation.x = 0;
        rLegRef.current.rotation.x = 0;
        lArmRef.current.rotation.x = -0.45 + Math.sin(t * 1.5) * 0.2;
        rArmRef.current.rotation.x = -0.55 + Math.cos(t * 1.5) * 0.2;
      } else {
        lLegRef.current.rotation.x = 0;
        rLegRef.current.rotation.x = 0;
        lArmRef.current.rotation.x = 0;
        rArmRef.current.rotation.x = raining ? -0.95 : 0;
      }
    }
  });

  const init = poolRef.current[slotIndex];

  return (
    <group ref={rootRef}>
      <group ref={bodyRef} position={[0, 0.78, 0]}>
        {/* Torso */}
        <mesh position={[0, 0.25, 0]} castShadow>
          <cylinderGeometry args={[0.15, 0.13, 0.46, 10]} />
          <meshStandardMaterial ref={topMatRef} color={init?.topColor ?? '#2563EB'} roughness={0.6} />
        </mesh>
        {/* Head & Hair */}
        <mesh position={[0, 0.6, 0]} castShadow>
          <sphereGeometry args={[0.115, 12, 12]} />
          <meshStandardMaterial color={init?.skinColor ?? '#F1C27D'} roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.64, -0.01]}>
          <sphereGeometry args={[0.12, 10, 10, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
          <meshStandardMaterial color={init?.hairColor ?? '#1E293B'} roughness={0.7} />
        </mesh>

        {/* Optional Student / Courier Backpack */}
        {init?.hasBackpack ? (
          <mesh position={[0, 0.25, -0.15]} castShadow>
            <boxGeometry args={[0.24, 0.32, 0.12]} />
            <meshStandardMaterial color="#0F172A" roughness={0.7} />
          </mesh>
        ) : null}

        {/* Left Arm */}
        <group ref={lArmRef} position={[-0.19, 0.44, 0]}>
          <mesh position={[0, -0.18, 0]}>
            <cylinderGeometry args={[0.042, 0.036, 0.36, 8]} />
            <meshStandardMaterial color={init?.topColor ?? '#2563EB'} roughness={0.6} />
          </mesh>
          {init?.hasShoppingBag ? (
            <mesh position={[0, -0.42, 0.04]}>
              <boxGeometry args={[0.08, 0.24, 0.22]} />
              <meshStandardMaterial color="#F59E0B" roughness={0.5} />
            </mesh>
          ) : null}
        </group>

        {/* Right Arm + Optional Rain Umbrella */}
        <group ref={rArmRef} position={[0.19, 0.44, 0]}>
          <mesh position={[0, -0.18, 0]}>
            <cylinderGeometry args={[0.042, 0.036, 0.36, 8]} />
            <meshStandardMaterial color={init?.topColor ?? '#2563EB'} roughness={0.6} />
          </mesh>
          <group ref={umbrellaRef} position={[-0.15, 0.35, 0.22]} visible={false}>
            <mesh position={[0, 0.2, 0]}>
              <cylinderGeometry args={[0.012, 0.012, 0.65, 6]} />
              <meshStandardMaterial color="#CBD5E1" metalness={0.8} />
            </mesh>
            <mesh position={[0, 0.52, 0]}>
              <coneGeometry args={[0.52, 0.22, 12]} />
              <meshStandardMaterial color="#0284C7" roughness={0.35} />
            </mesh>
          </group>
        </group>

        {/* Left & Right Legs */}
        <mesh ref={lLegRef} position={[-0.075, -0.22, 0]} castShadow>
          <cylinderGeometry args={[0.055, 0.045, 0.52, 8]} />
          <meshStandardMaterial ref={botMatRef} color={init?.bottomColor ?? '#1E293B'} roughness={0.7} />
        </mesh>
        <mesh ref={rLegRef} position={[0.075, -0.22, 0]} castShadow>
          <cylinderGeometry args={[0.055, 0.045, 0.52, 8]} />
          <meshStandardMaterial color={init?.bottomColor ?? '#1E293B'} roughness={0.7} />
        </mesh>
      </group>
    </group>
  );
});
