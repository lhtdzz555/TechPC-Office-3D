import React from 'react';
import * as THREE from 'three';

export type VehicleKind =
  | 'SEDAN'
  | 'SUV'
  | 'HATCHBACK'
  | 'EV'
  | 'TAXI'
  | 'MOTORBIKE'
  | 'DELIVERY_TRUCK'
  | 'BUS'
  | 'TECHPC_VAN';

export interface VehicleVisualProps {
  kind: VehicleKind;
  color: string;
  plateText?: string;
  headlightsOn?: boolean;
  rider?: boolean;
  braking?: boolean;
  blinker?: 'NONE' | 'LEFT' | 'RIGHT';
  wheelSpinRef?: React.MutableRefObject<number>;
  blinkPhase?: boolean;
}

const plateTexCache = new Map<string, THREE.CanvasTexture>();

function getLicensePlateTexture(plate: string, isBrand = false): THREE.CanvasTexture {
  const key = `${plate}_${isBrand ? 'B' : 'P'}`;
  const cached = plateTexCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = isBrand ? '#0F1E36' : '#F8FAFC';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = isBrand ? '#06B6D4' : '#0F172A';
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, 250, 58);
    ctx.fillStyle = isBrand ? '#38BDF8' : '#0F172A';
    ctx.font = 'bold 30px "Be Vietnam Pro", Inter, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(plate, 128, 34);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  plateTexCache.set(key, tex);
  return tex;
}

export const VehicleModel = React.memo(function VehicleModel({
  kind,
  color,
  plateText = '30K-886.88',
  headlightsOn = false,
  rider = true,
  braking = false,
  blinker = 'NONE',
  wheelSpinRef,
  blinkPhase = true,
}: VehicleVisualProps) {
  const w0 = React.useRef<THREE.Mesh>(null);
  const w1 = React.useRef<THREE.Mesh>(null);
  const w2 = React.useRef<THREE.Mesh>(null);
  const w3 = React.useRef<THREE.Mesh>(null);

  const plateTex = React.useMemo(() => getLicensePlateTexture(plateText, false), [plateText]);
  const brandTex = React.useMemo(
    () => getLicensePlateTexture('TECHPC EXPRESS', true),
    [],
  );

  // Sync wheel rotation when driven externally via wheelSpinRef in parent useFrame
  React.useEffect(() => {
    if (!wheelSpinRef) return;
    const rot = wheelSpinRef.current;
    for (const w of [w0.current, w1.current, w2.current, w3.current]) {
      if (w) w.rotation.x = rot;
    }
  });

  if (kind === 'MOTORBIKE') {
    return (
      <group>
        {/* Ground Contact Shadow */}
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.7, 1.9]} />
          <meshBasicMaterial color="#020617" transparent opacity={0.42} />
        </mesh>
        {/* Scooter / Motorbike Body */}
        <mesh position={[0, 0.45, -0.1]} castShadow>
          <boxGeometry args={[0.42, 0.42, 1.35]} />
          <meshStandardMaterial color={color} roughness={0.28} metalness={0.4} />
        </mesh>
        {/* Front Shield & Handlebar */}
        <mesh position={[0, 0.78, 0.46]} rotation={[-0.22, 0, 0]} castShadow>
          <boxGeometry args={[0.38, 0.56, 0.14]} />
          <meshStandardMaterial color={color} roughness={0.3} metalness={0.35} />
        </mesh>
        <mesh position={[0, 0.98, 0.44]}>
          <boxGeometry args={[0.68, 0.05, 0.05]} />
          <meshStandardMaterial color="#1E293B" metalness={0.7} />
        </mesh>
        {/* Seat */}
        <mesh position={[0, 0.68, -0.22]}>
          <boxGeometry args={[0.34, 0.1, 0.75]} />
          <meshStandardMaterial color="#18181B" roughness={0.65} />
        </mesh>
        {rider && <group>
        {[-1,1].map(side=><group key={side}>
          <mesh position={[side*0.213,0.98,0.17]} rotation={[0.34,0,0]}>
            <boxGeometry args={[0.095,0.105,0.56]} /><meshStandardMaterial color="#1E3A5F"/>
          </mesh>
          <mesh position={[side*0.23,0.67,0.05]}>
            <boxGeometry args={[0.115,0.16,0.5]} /><meshStandardMaterial color="#233045"/>
          </mesh>
          <mesh position={[side*0.23,0.48,0.22]} rotation={[0.28,0,0]}>
            <boxGeometry args={[0.115,0.43,0.14]} /><meshStandardMaterial color="#233045"/>
          </mesh>
        </group>)}
        <mesh position={[0,1.4,0.04]}><boxGeometry args={[0.25,0.11,0.115]}/><meshStandardMaterial color="#0f2034"/></mesh>
        <mesh position={[0, 1.02, -0.12]} castShadow>
          <boxGeometry args={[0.36, 0.52, 0.26]} />
          <meshStandardMaterial color="#1E3A5F" roughness={0.6} />
        </mesh>
        <mesh position={[0, 1.4, -0.08]} castShadow>
          <sphereGeometry args={[0.15, 10, 10]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.25} />
        </mesh>
        </group>}
        {/* Front & Rear Wheels */}
        <mesh ref={w0} position={[0, 0.26, 0.62]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.25, 0.25, 0.12, 12]} />
          <meshStandardMaterial color="#0F172A" roughness={0.75} />
        </mesh>
        <mesh ref={w1} position={[0, 0.26, -0.62]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.25, 0.25, 0.13, 12]} />
          <meshStandardMaterial color="#0F172A" roughness={0.75} />
        </mesh>
        {/* Headlight & Taillight */}
        <mesh position={[0, 0.88, 0.54]}>
          <sphereGeometry args={[0.07, 8, 8]} />
          <meshBasicMaterial color={headlightsOn ? '#FEF9C3' : '#CBD5E1'} />
        </mesh>
        <mesh position={[0, 0.62, -0.79]}>
          <boxGeometry args={[0.18, 0.08, 0.03]} />
          <meshBasicMaterial color={braking ? '#FF2E2E' : '#991B1B'} />
        </mesh>
      </group>
    );
  }

  // Dimensions per 4-wheel vehicle class (oriented along +Z forward)
  const dims =
    kind === 'BUS'
      ? { w: 2.48, h: 2.75, l: 8.6, cabinH: 0, cabinL: 0, wheelR: 0.46, wheelZ: 2.75 }
      : kind === 'DELIVERY_TRUCK' || kind === 'TECHPC_VAN'
        ? { w: 2.15, h: 1.05, l: 5.4, cabinH: 1.35, cabinL: 3.6, wheelR: 0.38, wheelZ: 1.75 }
        : kind === 'SUV'
          ? { w: 1.92, h: 0.78, l: 4.65, cabinH: 0.66, cabinL: 2.65, wheelR: 0.36, wheelZ: 1.48 }
          : kind === 'HATCHBACK'
            ? { w: 1.78, h: 0.68, l: 3.95, cabinH: 0.58, cabinL: 2.25, wheelR: 0.31, wheelZ: 1.26 }
            : { w: 1.85, h: 0.68, l: 4.5, cabinH: 0.56, cabinL: 2.35, wheelR: 0.33, wheelZ: 1.42 };

  const halfW = dims.w / 2;
  const halfL = dims.l / 2;
  const leftBlinkOn = blinker === 'LEFT' && blinkPhase;
  const rightBlinkOn = blinker === 'RIGHT' && blinkPhase;

  return (
    <group>
      {/* Ground Contact Soft Shadow */}
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[dims.w + 0.38, dims.l + 0.45]} />
        <meshBasicMaterial color="#020617" transparent opacity={0.45} />
      </mesh>

      {kind === 'BUS' ? (
        /* Modern Smart City Electric Transit Bus */
        <group>
          <mesh position={[0, 1.56, 0]} castShadow>
            <boxGeometry args={[dims.w, dims.h, dims.l]} />
            <meshStandardMaterial color={color} roughness={0.3} metalness={0.35} />
          </mesh>
          {/* Panoramic Tinted Windows Band */}
          <mesh position={[0, 1.92, 0.05]}>
            <boxGeometry args={[dims.w + 0.03, 1.05, dims.l - 0.6]} />
            <meshPhysicalMaterial color="#0F172A" roughness={0.12} metalness={0.6} />
          </mesh>
          {/* LED Destination Sign Front */}
          <mesh position={[0, 2.62, halfL + 0.02]}>
            <planeGeometry args={[1.6, 0.26]} />
            <meshBasicMaterial color="#38BDF8" />
          </mesh>
        </group>
      ) : kind === 'DELIVERY_TRUCK' || kind === 'TECHPC_VAN' ? (
        /* Box Delivery Truck / TechPC Express Branded Van */
        <group>
          {/* Chassis & Front Cab */}
          <mesh position={[0, 0.85, halfL - 0.85]} castShadow>
            <boxGeometry args={[dims.w * 0.94, 1.32, 1.65]} />
            <meshStandardMaterial
              color={kind === 'TECHPC_VAN' ? '#0F1E36' : '#F8FAFC'}
              roughness={0.3}
              metalness={0.35}
            />
          </mesh>
          {/* Front Windshield */}
          <mesh position={[0, 1.12, halfL - 0.01]}>
            <planeGeometry args={[dims.w * 0.82, 0.62]} />
            <meshPhysicalMaterial color="#1E293B" roughness={0.1} metalness={0.5} />
          </mesh>
          {/* Rear Cargo Box */}
          <mesh position={[0, 1.42, -0.78]} castShadow>
            <boxGeometry args={[dims.w, 2.05, 3.65]} />
            <meshStandardMaterial
              color={kind === 'TECHPC_VAN' ? '#172E54' : color}
              roughness={0.35}
              metalness={0.25}
            />
          </mesh>
          {kind === 'TECHPC_VAN' ? (
            <>
              <mesh position={[halfW + 0.015, 1.5, -0.78]} rotation={[0, Math.PI / 2, 0]}>
                <planeGeometry args={[3.1, 0.78]} />
                <meshBasicMaterial map={brandTex} />
              </mesh>
              <mesh position={[-halfW - 0.015, 1.5, -0.78]} rotation={[0, -Math.PI / 2, 0]}>
                <planeGeometry args={[3.1, 0.78]} />
                <meshBasicMaterial map={brandTex} />
              </mesh>
            </>
          ) : null}
        </group>
      ) : (
        /* Passenger Car: Sedan / SUV / Hatchback / EV / Taxi */
        <group>
          {/* Lower Body Shell */}
          <mesh position={[0, dims.wheelR + dims.h * 0.45, 0]} castShadow>
            <boxGeometry args={[dims.w, dims.h, dims.l]} />
            <meshStandardMaterial color={color} roughness={0.24} metalness={0.52} />
          </mesh>
          {/* Upper Greenhouse Cabin */}
          <mesh
            position={[
              0,
              dims.wheelR + dims.h * 0.92 + dims.cabinH * 0.42,
              kind === 'SUV' || kind === 'HATCHBACK' ? -0.22 : -0.14,
            ]}
            castShadow
          >
            <boxGeometry args={[dims.w * 0.84, dims.cabinH, dims.cabinL]} />
            <meshStandardMaterial color={color} roughness={0.24} metalness={0.5} />
          </mesh>
          {/* Tinted Windshields & Side Glass */}
          <mesh
            position={[
              0,
              dims.wheelR + dims.h * 0.9 + dims.cabinH * 0.4,
              kind === 'SUV' || kind === 'HATCHBACK' ? -0.22 : -0.14,
            ]}
          >
            <boxGeometry args={[dims.w * 0.86, dims.cabinH * 0.76, dims.cabinL * 0.88]} />
            <meshPhysicalMaterial color="#0F172A" roughness={0.1} metalness={0.65} />
          </mesh>
          {/* EV Cyan Accent Lightbar */}
          {kind === 'EV' ? (
            <mesh position={[0, dims.wheelR + 0.36, halfL + 0.01]}>
              <boxGeometry args={[dims.w * 0.86, 0.045, 0.03]} />
              <meshBasicMaterial color="#06B6D4" />
            </mesh>
          ) : null}
          {/* Taxi Illuminated Roof Crest */}
          {kind === 'TAXI' ? (
            <mesh position={[0, dims.wheelR + dims.h + dims.cabinH + 0.06, -0.1]}>
              <boxGeometry args={[0.58, 0.18, 0.24]} />
              <meshStandardMaterial color="#FACC15" emissive="#EAB308" emissiveIntensity={1.4} />
            </mesh>
          ) : null}
        </group>
      )}

      {/* 4 Rotating Wheels with Alloy Rims */}
      {[
        { ref: w0, x: -halfW + 0.08, z: dims.wheelZ },
        { ref: w1, x: halfW - 0.08, z: dims.wheelZ },
        { ref: w2, x: -halfW + 0.08, z: -dims.wheelZ },
        { ref: w3, x: halfW - 0.08, z: -dims.wheelZ },
      ].map((wh, idx) => (
        <mesh
          key={idx}
          ref={wh.ref}
          position={[wh.x, dims.wheelR, wh.z]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
        >
          <cylinderGeometry args={[dims.wheelR, dims.wheelR, 0.24, 14]} />
          <meshStandardMaterial color="#111827" roughness={0.78} />
        </mesh>
      ))}

      {/* Headlights + Front Turn Signals + Front License Plate */}
      <mesh position={[-halfW * 0.68, dims.wheelR + 0.32, halfL + 0.015]}>
        <planeGeometry args={[0.34, 0.14]} />
        <meshBasicMaterial color={headlightsOn ? '#FEF9C3' : '#E2E8F0'} />
      </mesh>
      <mesh position={[halfW * 0.68, dims.wheelR + 0.32, halfL + 0.015]}>
        <planeGeometry args={[0.34, 0.14]} />
        <meshBasicMaterial color={headlightsOn ? '#FEF9C3' : '#E2E8F0'} />
      </mesh>
      {headlightsOn ? (
        <mesh position={[0, 0.03, halfL + 2.4]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[dims.w * 1.25, 4.2]} />
          <meshBasicMaterial color="#FEF08A" transparent opacity={0.14} depthWrite={false} />
        </mesh>
      ) : null}
      <mesh position={[0, dims.wheelR + 0.14, halfL + 0.018]}>
        <planeGeometry args={[0.52, 0.13]} />
        <meshBasicMaterial map={plateTex} />
      </mesh>

      {/* Taillights + Brake Lights + Rear License Plate */}
      <mesh position={[-halfW * 0.68, dims.wheelR + 0.36, -halfL - 0.015]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.36, 0.14]} />
        <meshBasicMaterial color={braking ? '#FF1E1E' : headlightsOn ? '#DC2626' : '#7F1D1D'} />
      </mesh>
      <mesh position={[halfW * 0.68, dims.wheelR + 0.36, -halfL - 0.015]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.36, 0.14]} />
        <meshBasicMaterial color={braking ? '#FF1E1E' : headlightsOn ? '#DC2626' : '#7F1D1D'} />
      </mesh>
      <mesh position={[0, dims.wheelR + 0.18, -halfL - 0.018]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.52, 0.13]} />
        <meshBasicMaterial map={plateTex} />
      </mesh>

      {/* Left & Right Amber Turn Signal Blinkers */}
      <mesh position={[halfW * 0.88, dims.wheelR + 0.32, halfL + 0.016]}>
        <planeGeometry args={[0.12, 0.12]} />
        <meshBasicMaterial color={leftBlinkOn ? '#F59E0B' : '#451A03'} />
      </mesh>
      <mesh position={[-halfW * 0.88, dims.wheelR + 0.32, halfL + 0.016]}>
        <planeGeometry args={[0.12, 0.12]} />
        <meshBasicMaterial color={rightBlinkOn ? '#F59E0B' : '#451A03'} />
      </mesh>
    </group>
  );
});
