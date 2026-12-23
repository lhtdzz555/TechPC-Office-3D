import React from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import type { PcSegment } from '@shared/types';
import { useOffice3DStore } from '@/stores/useOffice3DStore';

export interface ShowroomDisplaySpec {
  id: string;
  zoneTitle: string;
  modelName: string;
  segment: PcSegment;
  accentHex: string;
  secondaryHex: string;
  position: [number, number, number];
  rotY?: number;
  formFactor: 'FULL_TOWER' | 'MID_TOWER' | 'MINI_ITX';
  defaultPriceLabel: string;
}

// Symmetrical 2-Row x 3-Column Museum-Grade Showroom Island Grid inside X: [8.4..22.0], Z: [1.5..14.0]
// Completely clear of all walls, doorways, and the newly squared Front-Right 90° Glass Corner!
export const SHOWROOM_DISPLAY_UNITS: ShowroomDisplaySpec[] = [
  {
    id: 'SR-GAMING',
    zoneTitle: '1. Khu PC Gaming',
    modelName: 'TechPC Cyber Dragon RTX 5070 Ti',
    segment: 'GAMING',
    accentHex: '#06B6D4',
    secondaryHex: '#3B82F6',
    position: [11.4, 0, 11.2],
    formFactor: 'MID_TOWER',
    defaultPriceLabel: '42.900.000 đ',
  },
  {
    id: 'SR-HIGHEND',
    zoneTitle: '2. Khu PC Cao cấp & AI',
    modelName: 'TechPC Titan Flagship RTX 5090',
    segment: 'AI_WORKSTATION',
    accentHex: '#8B5CF6',
    secondaryHex: '#06B6D4',
    position: [15.4, 0, 11.2],
    formFactor: 'FULL_TOWER',
    defaultPriceLabel: '118.500.000 đ',
  },
  {
    id: 'SR-STREAMER',
    zoneTitle: '3. Khu PC Streamer',
    modelName: 'TechPC Dual-Cam Streamer Live',
    segment: 'STREAMER',
    accentHex: '#EC4899',
    secondaryHex: '#8B5CF6',
    position: [19.4, 0, 11.2],
    formFactor: 'MID_TOWER',
    defaultPriceLabel: '48.200.000 đ',
  },
  {
    id: 'SR-MINI',
    zoneTitle: '4. Khu PC Mini ITX',
    modelName: 'TechPC Nano Cube SFF ITX',
    segment: 'PROGRAMMING',
    accentHex: '#22C55E',
    secondaryHex: '#06B6D4',
    position: [11.4, 0, 8.0],
    formFactor: 'MINI_ITX',
    defaultPriceLabel: '29.500.000 đ',
  },
  {
    id: 'SR-GRAPHICS',
    zoneTitle: '5. Khu PC Đồ họa & 3D',
    modelName: 'TechPC Creator Studio Blender Pro',
    segment: 'GRAPHICS_BLENDER',
    accentHex: '#38BDF8',
    secondaryHex: '#10B981',
    position: [15.4, 0, 8.0],
    formFactor: 'MID_TOWER',
    defaultPriceLabel: '56.800.000 đ',
  },
  {
    id: 'SR-OFFICE',
    zoneTitle: '6. Khu PC Văn phòng',
    modelName: 'TechPC Enterprise Silent Pro',
    segment: 'OFFICE',
    accentHex: '#60A5FA',
    secondaryHex: '#94A3B8',
    position: [19.4, 0, 8.0],
    formFactor: 'MINI_ITX',
    defaultPriceLabel: '16.400.000 đ',
  },
];

export const SHOWROOM_EXTRA_ZONES: ShowroomDisplaySpec[] = [
  {
    id: 'SR-COMPONENTS',
    zoneTitle: '7. Khu Tủ Linh kiện Flagship',
    modelName: 'Tủ Kính GPU RTX 5090 • Mainboard X870E • AIO LCD',
    segment: 'UPGRADE',
    accentHex: '#38BDF8',
    secondaryHex: '#A855F7',
    position: [16.5, 0, 4.7],
    formFactor: 'FULL_TOWER',
    defaultPriceLabel: '24.900.000 đ',
  },
  {
    id: 'SR-EXPERIENCE',
    zoneTitle: '8. Khu Bàn Trải nghiệm 4K',
    modelName: 'Bàn Trải nghiệm Esport 4K 240Hz & Gear Wireless',
    segment: 'VIDEO_EDITING',
    accentHex: '#06B6D4',
    secondaryHex: '#EC4899',
    position: [12.2, 0, 3.05],
    formFactor: 'MID_TOWER',
    defaultPriceLabel: '64.500.000 đ',
  },
];

export const ALL_SHOWROOM_ZONES: ShowroomDisplaySpec[] = [
  ...SHOWROOM_DISPLAY_UNITS,
  ...SHOWROOM_EXTRA_ZONES,
];

export function PanoramicRgbPcCase({
  accentHex,
  secondaryHex = '#38BDF8',
  formFactor = 'MID_TOWER',
}: {
  accentHex: string;
  secondaryHex?: string;
  formFactor?: 'FULL_TOWER' | 'MID_TOWER' | 'MINI_ITX';
}) {
  const fan0 = React.useRef<THREE.Mesh>(null);
  const fan1 = React.useRef<THREE.Mesh>(null);
  const fan2 = React.useRef<THREE.Mesh>(null);
  const topFan0 = React.useRef<THREE.Mesh>(null);
  const topFan1 = React.useRef<THREE.Mesh>(null);

  useFrame((_, delta) => {
    const spin = Math.min(delta, 0.05) * 9.5;
    if (fan0.current) fan0.current.rotation.z += spin;
    if (fan1.current) fan1.current.rotation.z += spin;
    if (fan2.current) fan2.current.rotation.z += spin;
    if (topFan0.current) topFan0.current.rotation.y += spin;
    if (topFan1.current) topFan1.current.rotation.y += spin;
  });

  const scale =
    formFactor === 'FULL_TOWER' ? 1.12 : formFactor === 'MINI_ITX' ? 0.78 : 1.0;

  return (
    <group scale={scale}>
      <mesh position={[0, 0.06, 0]} castShadow>
        <boxGeometry args={[0.26, 0.12, 0.48]} />
        <meshStandardMaterial color="#0F172A" metalness={0.65} roughness={0.3} />
      </mesh>
      <mesh position={[-0.11, 0.28, 0]} castShadow>
        <boxGeometry args={[0.03, 0.46, 0.46]} />
        <meshStandardMaterial color="#111827" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.52, 0]} castShadow>
        <boxGeometry args={[0.26, 0.04, 0.48]} />
        <meshStandardMaterial color="#0F172A" metalness={0.7} roughness={0.28} />
      </mesh>

      <mesh position={[-0.085, 0.31, -0.04]}>
        <boxGeometry args={[0.02, 0.3, 0.28]} />
        <meshStandardMaterial color="#1E293B" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[-0.06, 0.35, -0.06]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.042, 0.042, 0.035, 16]} />
        <meshStandardMaterial color={accentHex} emissive={accentHex} emissiveIntensity={2.2} />
      </mesh>
      <mesh position={[-0.03, 0.42, 0.02]} rotation={[0.45, 0, 0]}>
        <cylinderGeometry args={[0.009, 0.009, 0.16, 8]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.4} />
      </mesh>

      {[0.01, 0.024, 0.038, 0.052].map((rz, idx) => (
        <mesh key={idx} position={[-0.065, 0.35, rz]}>
          <boxGeometry args={[0.018, 0.11, 0.008]} />
          <meshStandardMaterial
            color={idx % 2 === 0 ? accentHex : secondaryHex}
            emissive={idx % 2 === 0 ? accentHex : secondaryHex}
            emissiveIntensity={2.0}
          />
        </mesh>
      ))}

      <group position={[-0.02, 0.21, -0.02]}>
        <mesh>
          <boxGeometry args={[0.13, 0.055, 0.31]} />
          <meshStandardMaterial color="#1E293B" metalness={0.75} roughness={0.25} />
        </mesh>
        <mesh position={[0.066, 0.01, 0]}>
          <boxGeometry args={[0.006, 0.016, 0.22]} />
          <meshStandardMaterial color={secondaryHex} emissive={secondaryHex} emissiveIntensity={1.9} />
        </mesh>
      </group>

      {[
        { ref: fan0, y: 0.17 },
        { ref: fan1, y: 0.29 },
        { ref: fan2, y: 0.41 },
      ].map((f, idx) => (
        <group key={idx} position={[0, f.y, 0.235]}>
          <mesh>
            <torusGeometry args={[0.052, 0.009, 8, 18]} />
            <meshStandardMaterial color={accentHex} emissive={accentHex} emissiveIntensity={2.1} />
          </mesh>
          <mesh ref={f.ref}>
            <boxGeometry args={[0.086, 0.018, 0.008]} />
            <meshBasicMaterial color={secondaryHex} />
          </mesh>
        </group>
      ))}

      {[
        { ref: topFan0, z: -0.08 },
        { ref: topFan1, z: 0.08 },
      ].map((tf, idx) => (
        <mesh key={idx} ref={tf.ref} position={[0, 0.49, tf.z]}>
          <boxGeometry args={[0.09, 0.008, 0.022]} />
          <meshBasicMaterial color={accentHex} />
        </mesh>
      ))}

      <mesh position={[0.128, 0.31, 0]}>
        <boxGeometry args={[0.008, 0.4, 0.46]} />
        <meshPhysicalMaterial color="#E0F2FE" transparent opacity={0.24} roughness={0.05} />
      </mesh>
      <mesh position={[0, 0.31, 0.242]}>
        <boxGeometry args={[0.25, 0.4, 0.008]} />
        <meshPhysicalMaterial color="#E0F2FE" transparent opacity={0.24} roughness={0.05} />
      </mesh>
      <mesh position={[0, 0.31, -0.242]}>
        <boxGeometry args={[0.25, 0.4, 0.008]} />
        <meshPhysicalMaterial color="#E0F2FE" transparent opacity={0.22} roughness={0.05} />
      </mesh>
    </group>
  );
}

function GamingChair3D({
  position,
  rotY = 0,
  accent = '#06B6D4',
}: {
  position: [number, number, number];
  rotY?: number;
  accent?: string;
}) {
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh position={[0, 0.22, 0]}>
        <cylinderGeometry args={[0.04, 0.26, 0.44, 10]} />
        <meshStandardMaterial color="#0F172A" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.46, 0]} castShadow>
        <boxGeometry args={[0.52, 0.08, 0.5]} />
        <meshStandardMaterial color="#111827" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.88, -0.21]} castShadow>
        <boxGeometry args={[0.48, 0.78, 0.08]} />
        <meshStandardMaterial color="#111827" roughness={0.45} />
      </mesh>
      {[-0.21, 0.21].map((sx) => (
        <mesh key={sx} position={[sx, 0.88, -0.17]}>
          <boxGeometry args={[0.045, 0.72, 0.04]} />
          <meshStandardMaterial color={accent} roughness={0.35} />
        </mesh>
      ))}
    </group>
  );
}

export function PremiumShowroom() {
  const showInterior = useOffice3DStore((s) => s.showInterior);
  const showLabels = useOffice3DStore((s) => s.showLabels && !s.roofVisible);
  const cameraMode = useOffice3DStore((s) => s.cameraMode);
  const targetDepartment = useOffice3DStore((s) => s.targetDepartment);
  const setInspectedShowroomZone = useOffice3DStore((s) => s.setInspectedShowroomZone);

  if (!showInterior) return null;

  const showZoneBadges =
    showLabels &&
    (cameraMode === 'SHOWROOM' ||
      (cameraMode === 'ROOM' && targetDepartment === 'ROOM_SHOWROOM'));

  return (
    <group>
      {/* 6 Uniform Luxury Marble-and-LED Display Pedestals in a 2x3 Symmetrical Grid */}
      {SHOWROOM_DISPLAY_UNITS.map((unit) => (
        <group
          key={unit.id}
          position={unit.position}
          onClick={(e) => {
            e.stopPropagation();
            setInspectedShowroomZone(unit.id);
          }}
        >
          {/* Marble Pedestal Body + Gold Base Trim + Top Cyan LED Halo */}
          <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.28, 0.84, 0.96]} />
            <meshStandardMaterial color="#1E293B" roughness={0.26} metalness={0.32} />
          </mesh>
          <mesh position={[0, 0.025, 0]}>
            <boxGeometry args={[1.32, 0.035, 1.0]} />
            <meshStandardMaterial color="#F59E0B" emissive="#D97706" emissiveIntensity={1.1} />
          </mesh>
          <mesh position={[0, 0.85, 0]}>
            <boxGeometry args={[1.3, 0.03, 0.98]} />
            <meshStandardMaterial
              color={unit.accentHex}
              emissive={unit.accentHex}
              emissiveIntensity={1.6}
            />
          </mesh>

          {/* 3-Glass-Side Spinning-Fan RGB PC Tower + Gaming Monitor + Peripherals */}
          <group position={[0.26, 0.87, -0.04]}>
            <PanoramicRgbPcCase
              accentHex={unit.accentHex}
              secondaryHex={unit.secondaryHex}
              formFactor={unit.formFactor}
            />
          </group>
          {/* 27" Display Monitor on Left of Pedestal */}
          <group position={[-0.24, 1.1, -0.14]} rotation={[0, 0.12, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.58, 0.34, 0.03]} />
              <meshStandardMaterial color="#0F172A" metalness={0.7} />
            </mesh>
            <mesh position={[0, 0, 0.018]}>
              <planeGeometry args={[0.53, 0.29]} />
              <meshStandardMaterial
                color="#0EA5E9"
                emissive={unit.accentHex}
                emissiveIntensity={0.65}
              />
            </mesh>
          </group>

          {/* RGB Mechanical Keyboard + Mouse + Electronic Shelf Price Tag (ESL) */}
          <mesh position={[-0.22, 0.88, 0.24]}>
            <boxGeometry args={[0.34, 0.02, 0.12]} />
            <meshStandardMaterial
              color="#0F172A"
              emissive={unit.accentHex}
              emissiveIntensity={0.75}
            />
          </mesh>
          <mesh position={[0.04, 0.88, 0.24]}>
            <boxGeometry args={[0.06, 0.024, 0.1]} />
            <meshStandardMaterial color="#0F172A" emissive={unit.secondaryHex} emissiveIntensity={0.9} />
          </mesh>
          <mesh position={[0.42, 0.93, 0.34]} rotation={[-0.35, 0, 0]}>
            <boxGeometry args={[0.22, 0.11, 0.02]} />
            <meshStandardMaterial color="#0D1A2E" emissive="#0EA5E9" emissiveIntensity={0.65} />
          </mesh>

          {showZoneBadges ? (
            <Html
              position={[0, 1.66, 0]}
              center
              zIndexRange={[14, 0]}
              style={{ pointerEvents: 'auto' }}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setInspectedShowroomZone(unit.id);
                }}
                className="whitespace-nowrap rounded-lg border border-cyan-400/45 bg-[#0B172A]/90 px-2 py-0.5 text-[9.5px] font-semibold text-cyan-100 shadow-md transition hover:scale-105 hover:border-cyan-300 hover:bg-[#13294B]"
                data-office-caption="2"
                title="Nhấn xem cấu hình thật, so sánh & xoay 360°"
              >
                <span>{unit.zoneTitle.replace(/^\d+\.\s*/, '')}</span>
                <span className="ml-1 text-[#38BDF8]">360°</span>
              </button>
            </Html>
          ) : null}
        </group>
      ))}

      {/* 7. Khu Tủ Kính Trưng Bày Linh Kiện (GPU, Mainboard, RAM, AIO LED Lit Vitrine) */}
      <group
        position={[16.5, 0, 4.7]}
        onClick={(e) => {
          e.stopPropagation();
          setInspectedShowroomZone('SR-COMPONENTS');
        }}
      >
        <mesh position={[0, 0.44, 0]} castShadow>
          <boxGeometry args={[3.1, 0.88, 0.62]} />
          <meshStandardMaterial color="#17263B" roughness={0.3} metalness={0.45} />
        </mesh>
        <mesh position={[0, 1.4, 0]}>
          <boxGeometry args={[3.06, 1.04, 0.58]} />
          <meshPhysicalMaterial color="#BAE6FD" transparent opacity={0.28} roughness={0.08} depthWrite={false} />
        </mesh>
        {[1.14, 1.56].map((sy, si) => (
          <group key={si} position={[0, sy, 0]}>
            <mesh>
              <boxGeometry args={[2.96, 0.024, 0.52]} />
              <meshStandardMaterial color="#38BDF8" emissive="#06B6D4" emissiveIntensity={1.3} />
            </mesh>
            {[-0.95, 0, 0.95].map((bx, bi) => (
              <mesh key={bi} position={[bx, 0.15, 0]} castShadow>
                <boxGeometry args={[0.58, 0.25, 0.18]} />
                <meshStandardMaterial
                  color={bi === 0 ? '#166534' : bi === 1 ? '#1E3A8A' : '#581C87'}
                  roughness={0.35}
                />
              </mesh>
            ))}
          </group>
        ))}
        {showZoneBadges ? (
          <Html
            position={[0, 2.08, 0]}
            center
            zIndexRange={[14, 0]}
            style={{ pointerEvents: 'auto' }}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setInspectedShowroomZone('SR-COMPONENTS');
              }}
              className="whitespace-nowrap rounded-lg border border-cyan-400/45 bg-[#0B172A]/90 px-2 py-0.5 text-[9.5px] font-semibold text-cyan-100 shadow-md transition hover:scale-105 hover:border-cyan-300 hover:bg-[#13294B]"
              data-office-caption="2"
              title="Nhấn xem linh kiện Flagship & tồn kho trực tiếp"
            >
              <span>Tủ Linh kiện Flagship</span>
              <span className="ml-1 text-[#38BDF8]">360°</span>
            </button>
          </Html>
        ) : null}
      </group>

      {/* 8. Khu Bàn Trải Nghiệm Gaming Thực Tế (2 Racing Gaming Chairs facing North Monitor Bar) */}
      <group
        onClick={(e) => {
          e.stopPropagation();
          setInspectedShowroomZone('SR-EXPERIENCE');
        }}
      >
        <GamingChair3D position={[10.95, 0, 3.05]} rotY={Math.PI} accent="#06B6D4" />
        <GamingChair3D position={[13.45, 0, 3.05]} rotY={Math.PI} accent="#EC4899" />
        {showZoneBadges ? (
          <Html
            position={[12.2, 1.55, 2.85]}
            center
            zIndexRange={[14, 0]}
            style={{ pointerEvents: 'auto' }}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setInspectedShowroomZone('SR-EXPERIENCE');
              }}
              className="whitespace-nowrap rounded-lg border border-cyan-400/45 bg-[#0B172A]/90 px-2 py-0.5 text-[9.5px] font-semibold text-cyan-100 shadow-md transition hover:scale-105 hover:border-cyan-300 hover:bg-[#13294B]"
              data-office-caption="2"
              title="Nhấn xem cấu hình Bàn trải nghiệm Gaming 4K"
            >
              <span>Bàn Trải nghiệm 4K</span>
              <span className="ml-1 text-[#38BDF8]">360°</span>
            </button>
          </Html>
        ) : null}
      </group>
    </group>
  );
}
