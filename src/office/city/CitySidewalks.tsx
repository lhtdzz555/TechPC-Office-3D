import React from 'react';
import * as THREE from 'three';
import { CITY_COORDS, TIME_OF_DAY_PRESETS } from './CityConfig';
import { useOffice3DStore } from '@/stores/useOffice3DStore';

function makeAdPosterTexture(title: string, sub: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 256, 384);
    grad.addColorStop(0, '#09152B');
    grad.addColorStop(1, '#172E54');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 384);

    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, 232, 360);

    ctx.fillStyle = accent;
    ctx.font = 'bold 28px "Be Vietnam Pro", Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TECHPC', 128, 74);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 22px "Be Vietnam Pro", Inter, sans-serif';
    ctx.fillText(title, 128, 152);

    ctx.fillStyle = '#BAE6FD';
    ctx.font = '16px "Be Vietnam Pro", Inter, sans-serif';
    ctx.fillText(sub, 128, 192);

    // Stylized glowing GPU / PC ring graphic
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(128, 278, 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(128, 278, 22, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function BusStopShelter({ position, lightsOn }: { position: [number, number, number]; lightsOn: boolean }) {
  const adTex = React.useMemo(
    () => makeAdPosterTexture('RTX 5090 AI PC', 'Showroom TechPC 20m →', '#06B6D4'),
    [],
  );
  React.useEffect(() => () => adTex.dispose(), [adTex]);

  return (
    <group position={position}>
      {/* Shelter Platform */}
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <boxGeometry args={[5.4, 0.08, 2.0]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.55} />
      </mesh>
      {/* Steel Frame Pillars */}
      {[-2.4, 0, 2.4].map((x) => (
        <mesh key={x} position={[x, 1.35, -0.78]} castShadow>
          <boxGeometry args={[0.1, 2.6, 0.1]} />
          <meshStandardMaterial color="#1E293B" metalness={0.75} roughness={0.3} />
        </mesh>
      ))}
      {/* Back Tempered Glass Windscreen */}
      <mesh position={[0, 1.35, -0.78]}>
        <boxGeometry args={[4.7, 2.2, 0.04]} />
        <meshPhysicalMaterial color="#BAE6FD" transparent opacity={0.32} roughness={0.1} />
      </mesh>
      {/* Cantilevered Glass & Dark Aluminum Roof */}
      <mesh position={[0, 2.68, -0.1]} castShadow>
        <boxGeometry args={[5.6, 0.1, 1.95]} />
        <meshStandardMaterial color="#0F172A" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0, 2.61, 0.6]}>
        <boxGeometry args={[5.3, 0.03, 0.06]} />
        <meshStandardMaterial
          color="#38BDF8"
          emissive="#06B6D4"
          emissiveIntensity={lightsOn ? 2.0 : 0.6}
        />
      </mesh>
      {/* Passenger Waiting Bench */}
      <mesh position={[-0.5, 0.46, -0.45]} castShadow>
        <boxGeometry args={[2.8, 0.07, 0.46]} />
        <meshStandardMaterial color="#8B5A2B" roughness={0.5} />
      </mesh>
      {/* Illuminated Ad Lightbox on Right */}
      <group position={[2.35, 1.35, -0.1]}>
        <mesh castShadow>
          <boxGeometry args={[0.14, 2.1, 1.25]} />
          <meshStandardMaterial color="#0F172A" metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[-0.08, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[1.1, 1.9]} />
          <meshBasicMaterial map={adTex} />
        </mesh>
      </group>
      {/* Smart Bus Route Totem */}
      <group position={[-2.65, 1.3, 0.45]}>
        <mesh>
          <boxGeometry args={[0.28, 2.5, 0.14]} />
          <meshStandardMaterial color="#1E3A8A" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.9, 0.08]}>
          <planeGeometry args={[0.22, 0.45]} />
          <meshBasicMaterial color="#38BDF8" />
        </mesh>
      </group>
    </group>
  );
}

function PublicBenchAndBin({ position, rotY = 0 }: { position: [number, number, number]; rotY?: number }) {
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {/* Slatted Wood + Black Steel Bench */}
      <mesh position={[0, 0.44, 0]} castShadow>
        <boxGeometry args={[1.7, 0.07, 0.52]} />
        <meshStandardMaterial color="#9A6B3E" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.72, -0.22]} castShadow>
        <boxGeometry args={[1.7, 0.42, 0.06]} />
        <meshStandardMaterial color="#9A6B3E" roughness={0.55} />
      </mesh>
      {[-0.72, 0.72].map((x) => (
        <mesh key={x} position={[x, 0.22, 0]}>
          <boxGeometry args={[0.08, 0.44, 0.5]} />
          <meshStandardMaterial color="#1E293B" metalness={0.7} roughness={0.35} />
        </mesh>
      ))}
      {/* Modern Dual-Sort Recycling Trash Bin */}
      <group position={[1.25, 0, 0]}>
        <mesh position={[0, 0.42, 0]} castShadow>
          <cylinderGeometry args={[0.2, 0.18, 0.84, 12]} />
          <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.85, 0]}>
          <cylinderGeometry args={[0.21, 0.21, 0.05, 12]} />
          <meshStandardMaterial color="#06B6D4" roughness={0.3} />
        </mesh>
      </group>
    </group>
  );
}

export function CitySidewalks() {
  const timeOfDay = useOffice3DStore((s) => s.timeOfDay);
  const lightsOn = TIME_OF_DAY_PRESETS[timeOfDay].streetLightsOn;
  const billboardTex = React.useMemo(
    () => makeAdPosterTexture('WORKSTATION PRO', 'Tư vấn AI & Đồ họa 3D', '#38BDF8'),
    [],
  );
  React.useEffect(() => () => billboardTex.dispose(), [billboardTex]);

  const sy = CITY_COORDS.sidewalkY;

  return (
    <group>
      {/* TechPC Central Campus Block Stone Sidewalk Perimeter & Plaza Slab */}
      {/* Left of Parking Driveway (-39.5 .. +30.0) */}
      <mesh position={[-4.75, sy - 0.07, 3.5]} receiveShadow>
        <boxGeometry args={[69.5, 0.14, 46.0]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.62} />
      </mesh>
      {/* Right of Parking Driveway (+36.0 .. +46.5) */}
      <mesh position={[41.25, sy - 0.07, 3.5]} receiveShadow>
        <boxGeometry args={[10.5, 0.14, 46.0]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.62} />
      </mesh>
      {/* North strip behind Parking Driveway (+30.0 .. +36.0, Z: -19.5 .. +22.6) */}
      <mesh position={[33.0, sy - 0.07, 1.55]} receiveShadow>
        <boxGeometry args={[6.2, 0.14, 42.1]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.62} />
      </mesh>

      {/* Outer City Block Sidewalks framing all 4 surrounding districts */}
      {[
        // South across Boulevard
        { x: 0, z: 43.2, w: 86, d: 5.2 },
        { x: -115, z: 43.2, w: 130, d: 5.2 },
        { x: 122, z: 43.2, w: 130, d: 5.2 },
        // North across Rear Street
        { x: 0, z: -32.2, w: 86, d: 5.2 },
        { x: -115, z: -32.2, w: 130, d: 5.2 },
        { x: 122, z: -32.2, w: 130, d: 5.2 },
        // West across West Avenue
        { x: -52.2, z: 3.5, w: 5.2, d: 46 },
        { x: -52.2, z: 85, w: 5.2, d: 88 },
        { x: -52.2, z: -85, w: 5.2, d: 88 },
        // East across East Avenue
        { x: 59.2, z: 3.5, w: 5.2, d: 46 },
        { x: 59.2, z: 85, w: 5.2, d: 88 },
        { x: 59.2, z: -85, w: 5.2, d: 88 },
      ].map((sw, idx) => (
        <mesh key={idx} position={[sw.x, sy - 0.07, sw.z]} receiveShadow>
          <boxGeometry args={[sw.w, 0.14, sw.d]} />
          <meshStandardMaterial color="#BAC4D0" roughness={0.68} />
        </mesh>
      ))}

      {/* Tactile Yellow Wheelchair Accessibility Curb Ramps at Crosswalks */}
      {[
        [CITY_COORDS.crosswalkWestX, 26.1],
        [CITY_COORDS.crosswalkWestX, 40.9],
        [CITY_COORDS.crosswalkEastX, 26.1],
        [CITY_COORDS.crosswalkEastX, 40.9],
      ].map(([rx, rz], idx) => (
        <mesh key={idx} position={[rx, sy + 0.008, rz]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2.5, 0.75]} />
          <meshStandardMaterial color="#EAB308" roughness={0.65} />
        </mesh>
      ))}

      {/* TechPC Smart Bus Stop Shelter */}
      <BusStopShelter position={[CITY_COORDS.busStop.x, sy, CITY_COORDS.busStop.z]} lightsOn={lightsOn} />

      {/* Public Benches & Recycling Bins along Front Boulevard & Courtyard */}
      <PublicBenchAndBin position={[-26.5, sy, 24.4]} rotY={0} />
      <PublicBenchAndBin position={[10.5, sy, 24.4]} rotY={0} />
      <PublicBenchAndBin position={[-26.0, sy, 42.5]} rotY={Math.PI} />
      <PublicBenchAndBin position={[18.0, sy, 42.5]} rotY={Math.PI} />
      <PublicBenchAndBin position={[-29.5, sy, 6.0]} rotY={Math.PI / 2} />

      {/* Digital Smart City Kiosk & Illuminated Advertising Totems */}
      {[-5.8, 22.2].map((x, idx) => (
        <group key={x} position={[x, sy, 24.8]}>
          <mesh position={[0, 1.35, 0]} castShadow>
            <boxGeometry args={[1.15, 2.5, 0.22]} />
            <meshStandardMaterial color="#0F172A" metalness={0.65} roughness={0.3} />
          </mesh>
          <mesh position={[0, 1.4, 0.12]}>
            <planeGeometry args={[0.98, 2.1]} />
            <meshBasicMaterial map={billboardTex} />
          </mesh>
          <mesh position={[0, 1.4, -0.12]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[0.98, 2.1]} />
            <meshBasicMaterial map={billboardTex} />
          </mesh>
          {idx === 0 ? null : null}
        </group>
      ))}

      {/* Coffee & Refreshment Street Kiosk on West Courtyard Corner */}
      <group position={[-33.2, sy, 18.5]}>
        <mesh position={[0, 1.25, 0]} castShadow>
          <boxGeometry args={[3.2, 2.5, 2.4]} />
          <meshStandardMaterial color="#1E293B" roughness={0.4} metalness={0.4} />
        </mesh>
        <mesh position={[0, 2.56, 0.35]} castShadow>
          <boxGeometry args={[3.6, 0.14, 3.1]} />
          <meshStandardMaterial color="#5D3A22" roughness={0.45} />
        </mesh>
        <mesh position={[0, 2.25, 1.22]}>
          <planeGeometry args={[2.6, 0.38]} />
          <meshStandardMaterial
            color="#F59E0B"
            emissive="#F59E0B"
            emissiveIntensity={lightsOn ? 1.6 : 0.5}
          />
        </mesh>
      </group>

      {/* Recessed Ground Uplights along Front Sidewalk */}
      {[-22, -16, -9, -3.5, 3.5, 9, 16, 22].map((x) => (
        <mesh key={x} position={[x, sy + 0.01, 23.2]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.14, 12]} />
          <meshBasicMaterial color={lightsOn ? '#FDE68A' : '#94A3B8'} />
        </mesh>
      ))}
    </group>
  );
}
