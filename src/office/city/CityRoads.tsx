import React from 'react';
import * as THREE from 'three';
import { CITY_COORDS, QUALITY_BUDGETS } from './CityConfig';
import { useOffice3DStore } from '@/stores/useOffice3DStore';

function makeArrowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
    // Straight arrow stem + head
    ctx.fillRect(54, 42, 20, 66);
    ctx.beginPath();
    ctx.moveTo(64, 12);
    ctx.lineTo(94, 48);
    ctx.lineTo(34, 48);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function TrafficSignalPole({
  position,
  rotY = 0,
  signal,
}: {
  position: [number, number, number];
  rotY?: number;
  signal: 'GREEN' | 'YELLOW' | 'RED';
}) {
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {/* Vertical dark steel mast */}
      <mesh position={[0, 2.35, 0]} castShadow>
        <cylinderGeometry args={[0.09, 0.12, 4.7, 10]} />
        <meshStandardMaterial color="#1E293B" roughness={0.35} metalness={0.7} />
      </mesh>
      {/* Cantilever arm over lane */}
      <mesh position={[1.45, 4.55, 0]}>
        <boxGeometry args={[2.9, 0.1, 0.1]} />
        <meshStandardMaterial color="#1E293B" roughness={0.35} metalness={0.7} />
      </mesh>
      {/* Traffic Surveillance Camera mounted on cantilever */}
      <group position={[2.55, 4.38, 0.14]}>
        <mesh>
          <boxGeometry args={[0.24, 0.16, 0.34]} />
          <meshStandardMaterial color="#E2E8F0" roughness={0.3} metalness={0.4} />
        </mesh>
        <mesh position={[0, 0, 0.18]}>
          <cylinderGeometry args={[0.05, 0.05, 0.06, 10]} />
          <meshStandardMaterial color="#0F172A" roughness={0.2} />
        </mesh>
      </group>
      {/* Signal Housing */}
      <group position={[1.7, 4.52, 0.12]}>
        <mesh>
          <boxGeometry args={[0.92, 0.34, 0.22]} />
          <meshStandardMaterial color="#0F172A" roughness={0.4} />
        </mesh>
        {/* Red */}
        <mesh position={[-0.28, 0, 0.12]}>
          <circleGeometry args={[0.095, 14]} />
          <meshBasicMaterial color={signal === 'RED' ? '#EF4444' : '#3F1515'} />
        </mesh>
        {/* Yellow */}
        <mesh position={[0, 0, 0.12]}>
          <circleGeometry args={[0.095, 14]} />
          <meshBasicMaterial color={signal === 'YELLOW' ? '#F59E0B' : '#3B2A0E'} />
        </mesh>
        {/* Green */}
        <mesh position={[0.28, 0, 0.12]}>
          <circleGeometry args={[0.095, 14]} />
          <meshBasicMaterial color={signal === 'GREEN' ? '#22C55E' : '#103520'} />
        </mesh>
      </group>
    </group>
  );
}

function TrafficSignPost({
  position,
  variant,
}: {
  position: [number, number, number];
  variant: 'SPEED_50' | 'PARKING_P' | 'CROSSWALK';
}) {
  return (
    <group position={position}>
      <mesh position={[0, 1.25, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 2.5, 8]} />
        <meshStandardMaterial color="#94A3B8" metalness={0.75} roughness={0.3} />
      </mesh>
      {variant === 'SPEED_50' ? (
        <mesh position={[0, 2.38, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.28, 0.28, 0.04, 18]} />
          <meshStandardMaterial color="#EF4444" roughness={0.35} />
        </mesh>
      ) : variant === 'PARKING_P' ? (
        <mesh position={[0, 2.38, 0]}>
          <boxGeometry args={[0.52, 0.52, 0.04]} />
          <meshStandardMaterial color="#2563EB" emissive="#1D4ED8" emissiveIntensity={0.45} roughness={0.25} />
        </mesh>
      ) : (
        <mesh position={[0, 2.38, 0]} rotation={[0, 0, Math.PI / 4]}>
          <boxGeometry args={[0.44, 0.44, 0.04]} />
          <meshStandardMaterial color="#F59E0B" roughness={0.3} />
        </mesh>
      )}
    </group>
  );
}

export function CityRoads() {
  const weather = useOffice3DStore((s) => s.weather);
  const weatherEnabled = useOffice3DStore((s) => s.weatherEnabled);
  const quality = useOffice3DStore((s) => s.quality);
  const signalEW = useOffice3DStore((s) => s.cityStats.trafficSignalEW);
  const signalNS = useOffice3DStore((s) => s.cityStats.trafficSignalNS);

  const isWet =
    weatherEnabled &&
    (weather === 'LIGHT_RAIN' || weather === 'HEAVY_RAIN') &&
    QUALITY_BUDGETS[quality].enableWetReflections;

  const arrowTex = React.useMemo(() => makeArrowTexture(), []);
  React.useEffect(() => () => arrowTex.dispose(), [arrowTex]);

  const dashRef = React.useRef<THREE.InstancedMesh>(null);
  const zebraRef = React.useRef<THREE.InstancedMesh>(null);

  // Build lane dashes + zebra stripes via InstancedMesh (2 draw calls total!)
  const dashTransforms = React.useMemo(() => {
    const list: Array<{ x: number; z: number; rotY: number }> = [];
    // Front 4-lane boulevard dashes between lane 1 & lane 2 (Z = 30.05 and Z = 36.95)
    for (let x = -165; x <= 165; x += 6.5) {
      if (Math.abs(x - CITY_COORDS.westAveXCenter) < 8) continue;
      if (Math.abs(x - CITY_COORDS.eastAveXCenter) < 8) continue;
      if (Math.abs(x - CITY_COORDS.crosswalkWestX) < 3.5) continue;
      if (Math.abs(x - CITY_COORDS.crosswalkEastX) < 3.5) continue;
      list.push({ x, z: 30.05, rotY: 0 });
      list.push({ x, z: 36.95, rotY: 0 });
    }
    // Rear North street center dashes (Z = -24.5)
    for (let x = -160; x <= 160; x += 7.0) {
      if (Math.abs(x - CITY_COORDS.westAveXCenter) < 8) continue;
      if (Math.abs(x - CITY_COORDS.eastAveXCenter) < 8) continue;
      list.push({ x, z: CITY_COORDS.northStreetZCenter, rotY: 0 });
    }
    // West & East Avenues center dashes
    for (let z = -135; z <= 135; z += 7.0) {
      if (Math.abs(z - CITY_COORDS.boulevardZCenter) < 9.5) continue;
      if (Math.abs(z - CITY_COORDS.northStreetZCenter) < 7.5) continue;
      list.push({ x: CITY_COORDS.westAveXCenter, z, rotY: Math.PI / 2 });
      list.push({ x: CITY_COORDS.eastAveXCenter, z, rotY: Math.PI / 2 });
    }
    return list;
  }, []);

  const zebraTransforms = React.useMemo(() => {
    const list: Array<{ x: number; z: number; rotY: number }> = [];
    // Two main pedestrian crosswalks across Front Boulevard in front of TechPC
    for (const cx of [CITY_COORDS.crosswalkWestX, CITY_COORDS.crosswalkEastX, -37.2, 44.2]) {
      for (let z = 27.4; z <= 39.6; z += 1.05) {
        if (Math.abs(z - 33.5) < 0.55) continue;
        list.push({ x: cx, z, rotY: 0 });
      }
    }
    // Side street crosswalks across West & East Avenues
    for (const cz of [24.2, -17.5]) {
      for (let dx = -3.8; dx <= 3.8; dx += 1.05) {
        list.push({ x: CITY_COORDS.westAveXCenter + dx, z: cz, rotY: Math.PI / 2 });
        list.push({ x: CITY_COORDS.eastAveXCenter + dx, z: cz, rotY: Math.PI / 2 });
      }
    }
    return list;
  }, []);

  React.useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    if (dashRef.current) {
      dashTransforms.forEach((d, idx) => {
        dummy.position.set(d.x, CITY_COORDS.roadY + 0.014, d.z);
        dummy.rotation.set(-Math.PI / 2, 0, d.rotY);
        dummy.updateMatrix();
        dashRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      dashRef.current.instanceMatrix.needsUpdate = true;
    }
    if (zebraRef.current) {
      zebraTransforms.forEach((d, idx) => {
        dummy.position.set(d.x, CITY_COORDS.roadY + 0.015, d.z);
        dummy.rotation.set(-Math.PI / 2, 0, d.rotY);
        dummy.updateMatrix();
        zebraRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      zebraRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [dashTransforms, zebraTransforms]);

  const y = CITY_COORDS.roadY;

  return (
    <group>
      {/* 1. Main 4-Lane Front Boulevard (South of TechPC) */}
      <mesh position={[0, y, CITY_COORDS.boulevardZCenter]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[380, 14.0]} />
        <meshStandardMaterial
          color={isWet ? '#141B26' : '#212936'}
          roughness={isWet ? 0.22 : 0.78}
          metalness={isWet ? 0.35 : 0.06}
        />
      </mesh>

      {/* 2. Rear North 2-Lane Street */}
      <mesh position={[0, y, CITY_COORDS.northStreetZCenter]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[380, 10.0]} />
        <meshStandardMaterial
          color={isWet ? '#141B26' : '#242D3B'}
          roughness={isWet ? 0.24 : 0.8}
          metalness={isWet ? 0.3 : 0.05}
        />
      </mesh>

      {/* 3. West 2-Lane Avenue */}
      <mesh position={[CITY_COORDS.westAveXCenter, y + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[10.0, 320]} />
        <meshStandardMaterial
          color={isWet ? '#141B26' : '#232C3A'}
          roughness={isWet ? 0.24 : 0.8}
          metalness={isWet ? 0.3 : 0.05}
        />
      </mesh>

      {/* 4. East 2-Lane Avenue */}
      <mesh position={[CITY_COORDS.eastAveXCenter, y + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[10.0, 320]} />
        <meshStandardMaterial
          color={isWet ? '#141B26' : '#232C3A'}
          roughness={isWet ? 0.24 : 0.8}
          metalness={isWet ? 0.3 : 0.05}
        />
      </mesh>

      {/* Parking Entrance Driveway Apron & Rear Warehouse Delivery Apron */}
      <mesh position={[CITY_COORDS.parkingDrivewayX, y + 0.005, 24.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[6.2, 4.8]} />
        <meshStandardMaterial color="#273140" roughness={0.72} />
      </mesh>
      <mesh position={[27.5, y + 0.005, -17.0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[7.0, 5.4]} />
        <meshStandardMaterial color="#273140" roughness={0.72} />
      </mesh>

      {/* Raised Granite Median Divider along Main Boulevard (broken at intersections & parking turn) */}
      {[
        { x: -108, w: 112 },
        { x: -29.5, w: 17 },
        { x: 0, w: 29 },
        { x: 25.0, w: 10 },
        { x: 41.2, w: 8 },
        { x: 114, w: 110 },
      ].map((seg, i) => (
        <group key={i} position={[seg.x, y + 0.09, CITY_COORDS.boulevardZCenter]}>
          <mesh receiveShadow>
            <boxGeometry args={[seg.w, 0.18, 0.65]} />
            <meshStandardMaterial color="#94A3B8" roughness={0.65} />
          </mesh>
          <mesh position={[0, 0.11, 0]}>
            <boxGeometry args={[seg.w - 0.3, 0.08, 0.42]} />
            <meshStandardMaterial color="#15803D" roughness={0.85} />
          </mesh>
        </group>
      ))}

      {/* Instanced White Lane Dashes */}
      <instancedMesh ref={dashRef} args={[undefined, undefined, dashTransforms.length]}>
        <planeGeometry args={[2.6, 0.14]} />
        <meshBasicMaterial color="#E2E8F0" />
      </instancedMesh>

      {/* Instanced Zebra Pedestrian Crosswalks */}
      <instancedMesh ref={zebraRef} args={[undefined, undefined, zebraTransforms.length]}>
        <planeGeometry args={[2.6, 0.48]} />
        <meshBasicMaterial color="#F8FAFC" />
      </instancedMesh>

      {/* Red-Light Stop Lines */}
      {[
        { x: -19.8, z: 36.9, w: 0.38, d: 6.2 },
        { x: 19.8, z: 30.1, w: 0.38, d: 6.2 },
        { x: -35.0, z: 30.1, w: 0.38, d: 6.2 },
        { x: -53.8, z: 36.9, w: 0.38, d: 6.2 },
        { x: 59.8, z: 30.1, w: 0.38, d: 6.2 },
        { x: 42.0, z: 36.9, w: 0.38, d: 6.2 },
      ].map((s, idx) => (
        <mesh key={idx} position={[s.x, y + 0.016, s.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[s.w, s.d]} />
          <meshBasicMaterial color="#F8FAFC" />
        </mesh>
      ))}

      {/* Directional Lane Arrows */}
      {[
        { x: -8, z: 28.5, rot: Math.PI / 2 },
        { x: -8, z: 31.6, rot: Math.PI / 2 },
        { x: 8, z: 35.4, rot: -Math.PI / 2 },
        { x: 8, z: 38.5, rot: -Math.PI / 2 },
        { x: 38, z: 28.5, rot: Math.PI / 2 },
        { x: -28, z: 38.5, rot: -Math.PI / 2 },
      ].map((a, idx) => (
        <mesh key={idx} position={[a.x, y + 0.017, a.z]} rotation={[-Math.PI / 2, 0, a.rot]}>
          <planeGeometry args={[1.6, 2.4]} />
          <meshBasicMaterial map={arrowTex} transparent />
        </mesh>
      ))}

      {/* Curb Storm Drain Grates along Front Boulevard */}
      {[-28, -14, 0, 14, 28].map((x) => (
        <mesh key={x} position={[x, y + 0.012, 26.8]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.75, 0.42]} />
          <meshStandardMaterial color="#0F172A" metalness={0.8} roughness={0.4} />
        </mesh>
      ))}

      {/* 4 Animated Traffic Lights with Surveillance Cameras at Main Boulevard Crossings */}
      <TrafficSignalPole position={[-20.4, CITY_COORDS.sidewalkY, 25.9]} rotY={0} signal={signalEW} />
      <TrafficSignalPole position={[20.4, CITY_COORDS.sidewalkY, 41.1]} rotY={Math.PI} signal={signalEW} />
      <TrafficSignalPole position={[-38.8, CITY_COORDS.sidewalkY, 25.8]} rotY={-Math.PI / 2} signal={signalNS} />
      <TrafficSignalPole position={[45.8, CITY_COORDS.sidewalkY, 25.8]} rotY={-Math.PI / 2} signal={signalNS} />

      {/* Roadside Traffic Signs */}
      <TrafficSignPost position={[-24.5, CITY_COORDS.sidewalkY, 25.9]} variant="SPEED_50" />
      <TrafficSignPost position={[-15.8, CITY_COORDS.sidewalkY, 25.9]} variant="CROSSWALK" />
      <TrafficSignPost position={[15.8, CITY_COORDS.sidewalkY, 25.9]} variant="CROSSWALK" />
      <TrafficSignPost position={[36.8, CITY_COORDS.sidewalkY, 25.9]} variant="PARKING_P" />
    </group>
  );
}
