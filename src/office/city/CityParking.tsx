import React from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import { CITY_COORDS, TIME_OF_DAY_PRESETS } from './CityConfig';
import { globalParkingManager, type ParkingSpot } from '../simulation/parkingManager';
import { ParkingBarrier } from '../components/scene/ParkingBarrier';
import { VehicleModel } from '../components/scene/VehicleModel';
import { useOffice3DStore } from '@/stores/useOffice3DStore';

const spotLabelCache = new Map<string, THREE.CanvasTexture>();

function getSpotLabelTexture(label: string, accent: string): THREE.CanvasTexture {
  const key = `${label}_${accent}`;
  const cached = spotLabelCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 64);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fillRect(4, 8, 120, 48);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 8, 120, 48);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 24px "Be Vietnam Pro", Inter, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 64, 34);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  spotLabelCache.set(key, tex);
  return tex;
}

function ParkingBayMesh({ spot }: { spot: ParkingSpot }) {
  const accent =
    spot.kind === 'DIRECTOR' || spot.kind === 'VIP'
      ? '#F59E0B'
      : spot.kind === 'EV'
        ? '#22C55E'
        : spot.kind === 'DELIVERY'
          ? '#38BDF8'
          : '#E2E8F0';

  const labelTex = React.useMemo(() => getSpotLabelTexture(spot.label, accent), [spot.label, accent]);

  const statusColor =
    spot.status === 'AVAILABLE'
      ? '#22C55E'
      : spot.status === 'RESERVED' || spot.status === 'MAINTENANCE'
        ? '#F59E0B'
        : '#EF4444';

  return (
    <group position={[spot.x, CITY_COORDS.sidewalkY + 0.012, spot.z]} rotation={[0, spot.rotY, 0]}>
      {/* Painted Parking Bay Outline */}
      <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[spot.width - 0.14, spot.length - 0.18]} />
        <meshStandardMaterial color="#1E293B" roughness={0.82} />
      </mesh>
      {/* Left & Right White/Accent Bay Lines */}
      {[-spot.width / 2 + 0.06, spot.width / 2 - 0.06].map((lx, idx) => (
        <mesh key={idx} position={[lx, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.08, spot.length - 0.16]} />
          <meshBasicMaterial color={accent} />
        </mesh>
      ))}
      {/* Wheel Stop Block */}
      <mesh position={[0, 0.05, -spot.length * 0.36]}>
        <boxGeometry args={[spot.width * 0.65, 0.1, 0.16]} />
        <meshStandardMaterial color="#F59E0B" roughness={0.5} />
      </mesh>
      {/* Painted Spot Number Plaque */}
      <mesh position={[0, 0.006, spot.length * 0.28]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[Math.min(1.2, spot.width * 0.78), 0.56]} />
        <meshBasicMaterial map={labelTex} transparent />
      </mesh>
      {/* Smart Ultrasonic / LED Bay Status Bollard at rear of bay */}
      <group position={[0, 0, -spot.length * 0.46]}>
        <mesh position={[0, 0.28, 0]}>
          <cylinderGeometry args={[0.045, 0.055, 0.56, 8]} />
          <meshStandardMaterial color="#0F172A" metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.58, 0]}>
          <sphereGeometry args={[0.065, 10, 10]} />
          <meshBasicMaterial color={statusColor} />
        </mesh>
      </group>

      {/* EV Supercharger Pedestal on EV Spots */}
      {spot.kind === 'EV' ? (
        <group position={[0, 0, -spot.length * 0.54]}>
          <mesh position={[0, 0.72, 0]} castShadow>
            <boxGeometry args={[0.42, 1.44, 0.26]} />
            <meshStandardMaterial color="#0F172A" metalness={0.6} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.95, 0.14]}>
            <planeGeometry args={[0.28, 0.38]} />
            <meshBasicMaterial color="#22C55E" />
          </mesh>
        </group>
      ) : null}
    </group>
  );
}

export function CityParking() {
  const timeOfDay = useOffice3DStore((s) => s.timeOfDay);
  const showLabels = useOffice3DStore((s) => s.showLabels);
  const freeCarSpots = useOffice3DStore((s) => s.cityStats.freeCarSpots);
  const totalCarSpots = useOffice3DStore((s) => s.cityStats.totalCarSpots);
  const freeMotoSpots = useOffice3DStore((s) => s.cityStats.freeMotoSpots);

  const lightsOn = TIME_OF_DAY_PRESETS[timeOfDay].streetLightsOn;
  const spots = globalParkingManager.getAllSpots();
  const y = CITY_COORDS.sidewalkY;

  return (
    <group>
      {/* Smart Parking Lot Dark Asphalt Apron (X: 23.2 .. 42.6, Z: -15.5 .. 22.8) */}
      <mesh position={[33.0, y + 0.008, 3.6]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[19.4, 38.4]} />
        <meshStandardMaterial color="#1E2633" roughness={0.78} />
      </mesh>

      {/* Central Two-Way Parking Driveway Guiding Arrows */}
      <mesh position={[33.0, y + 0.011, 5.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.12, 31.0]} />
        <meshBasicMaterial color="#38BDF8" />
      </mesh>

      {/* Render All 32 Numbered Parking Bays */}
      {spots.map((spot) => (
        <ParkingBayMesh key={spot.id} spot={spot} />
      ))}

      {/* Covered Polycarbonate & Steel Canopy over 18 Motorbike Bays */}
      <group position={[26.7, y, -0.4]}>
        {[
          [-2.0, 5.9],
          [2.0, 5.9],
          [-2.0, -5.9],
          [2.0, -5.9],
        ].map(([px, pz], idx) => (
          <mesh key={idx} position={[px, 1.35, pz]}>
            <cylinderGeometry args={[0.06, 0.07, 2.7, 8]} />
            <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.3} />
          </mesh>
        ))}
        <mesh position={[0, 2.74, 0]} castShadow>
          <boxGeometry args={[6.0, 0.1, 12.1]} />
          <meshPhysicalMaterial color="#38BDF8" transparent opacity={0.42} roughness={0.2} metalness={0.2} />
        </mesh>
      </group>

      {/* Security Guard Cabin + ANPR Camera + Dual Automated Entry/Exit Barriers */}
      <group position={[29.8, y, 22.3]}>
        <mesh position={[0, 1.25, 0]} castShadow>
          <boxGeometry args={[1.85, 2.5, 1.85]} />
          <meshStandardMaterial color="#17263B" roughness={0.38} metalness={0.45} />
        </mesh>
        <mesh position={[0, 1.42, 0]}>
          <boxGeometry args={[1.9, 0.95, 1.6]} />
          <meshPhysicalMaterial color="#BAE6FD" transparent opacity={0.45} roughness={0.1} />
        </mesh>
        <mesh position={[0, 2.56, 0]}>
          <boxGeometry args={[2.15, 0.14, 2.15]} />
          <meshStandardMaterial color="#0F172A" metalness={0.7} />
        </mesh>
        {/* ANPR License Plate Recognition Camera */}
        <mesh position={[0.98, 2.15, 0.65]}>
          <boxGeometry args={[0.26, 0.18, 0.36]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.3} />
        </mesh>
      </group>

      {/* Entry Barrier (Left Lane X = 31.3) & Exit Barrier (Right Lane X = 35.8) */}
      <ParkingBarrier
        position={[30.9, y, 22.4]}
        isOpenRef={() => globalParkingManager.entryBarrierOpen}
        side="LEFT"
      />
      <ParkingBarrier
        position={[35.6, y, 22.4]}
        isOpenRef={() => globalParkingManager.exitBarrierOpen}
        side="RIGHT"
      />

      {/* Illuminated Smart Parking "P" Totem with Live Vacancy Counter */}
      <group position={[37.2, y, 23.2]}>
        <mesh position={[0, 1.9, 0]} castShadow>
          <boxGeometry args={[1.25, 3.8, 0.32]} />
          <meshStandardMaterial color="#0D1A2E" metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[0, 3.15, 0.18]}>
          <planeGeometry args={[0.96, 0.96]} />
          <meshStandardMaterial color="#2563EB" emissive="#2563EB" emissiveIntensity={1.4} />
        </mesh>
        {showLabels ? (
          <Html position={[0, 4.15, 0]} center zIndexRange={[12, 0]} style={{ pointerEvents: 'none' }}>
            <div className="whitespace-nowrap rounded-lg border border-cyan-400/40 bg-[#0B1526]/92 px-2.5 py-1 text-[10px] font-semibold text-white shadow-lg">
              <span className="mr-1.5 rounded bg-[#2563EB] px-1.5 py-0.5 font-bold">P</span>
              <span>
                Ô tô trống: <b className="text-emerald-400">{freeCarSpots}</b>/{totalCarSpots} • Xe máy:{' '}
                <b className="text-cyan-300">{freeMotoSpots}</b>
              </span>
            </div>
          </Html>
        ) : null}
      </group>

      <group position={[28.0, y + 0.015, 12.0]} rotation={[0, Math.PI / 2, 0]}>
        <VehicleModel kind="EV" color="#0EA5E9" plateText="30K-508.88" headlightsOn={false} />
      </group>
      <group position={[27.2, y + 0.015, -9.2]} rotation={[0, Math.PI / 2, 0]}>
        <VehicleModel kind="TECHPC_VAN" color="#172E54" plateText="29C-686.86" headlightsOn={lightsOn} />
      </group>
      {/* Parking Lot High-Mast LED Floodlights */}
      {[18, 2, -12].map((lz) => (
        <group key={lz} position={[41.8, y, lz]}>
          <mesh position={[0, 2.6, 0]}>
            <cylinderGeometry args={[0.07, 0.1, 5.2, 8]} />
            <meshStandardMaterial color="#1E293B" metalness={0.7} />
          </mesh>
          <mesh position={[-0.45, 5.15, 0]}>
            <boxGeometry args={[0.85, 0.08, 0.34]} />
            <meshStandardMaterial
              color={lightsOn ? '#FEF9C3' : '#CBD5E1'}
              emissive={lightsOn ? '#FDE047' : '#000000'}
              emissiveIntensity={lightsOn ? 2.0 : 0}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}
