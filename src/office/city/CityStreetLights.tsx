import React from 'react';
import * as THREE from 'three';
import { CITY_COORDS, TIME_OF_DAY_PRESETS } from './CityConfig';
import { useOffice3DStore } from '@/stores/useOffice3DStore';

interface LampSpec {
  x: number;
  z: number;
  rotY: number;
}

export function CityStreetLights() {
  const timeOfDay = useOffice3DStore((s) => s.timeOfDay);
  const weather = useOffice3DStore((s) => s.weather);
  const weatherEnabled = useOffice3DStore((s) => s.weatherEnabled);
  const quality = useOffice3DStore((s) => s.quality);

  const lightsOn =
    TIME_OF_DAY_PRESETS[timeOfDay].streetLightsOn ||
    (weatherEnabled && weather === 'HEAVY_RAIN');

  const lamps = React.useMemo<LampSpec[]>(() => {
    const list: LampSpec[] = [];
    for (let x = -132; x <= 132; x += 22) {
      if (Math.abs(x - CITY_COORDS.westAveXCenter) < 8) continue;
      if (Math.abs(x - CITY_COORDS.eastAveXCenter) < 8) continue;
      if (Math.abs(x - CITY_COORDS.parkingDrivewayX) < 4.5) continue;
      // Keep the entrance and the taxi drop-off clear. Place the lamp past the bench.
      list.push({ x: x === 0 ? 12.8 : x, z: 26.0, rotY: 0 });
      list.push({ x, z: 41.0, rotY: Math.PI });
    }
    for (let z = -88; z <= 88; z += 24) {
      if (Math.abs(z - CITY_COORDS.boulevardZCenter) < 10) continue;
      list.push({ x: -39.0, z, rotY: -Math.PI / 2 });
      list.push({ x: 46.0, z, rotY: Math.PI / 2 });
    }
    return quality === 'Low' ? list.filter((_, i) => i % 2 === 0) : list;
  }, [quality]);

  const poleRef = React.useRef<THREE.InstancedMesh>(null);
  const armRef = React.useRef<THREE.InstancedMesh>(null);
  const bulbRef = React.useRef<THREE.InstancedMesh>(null);

  React.useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const sy = CITY_COORDS.sidewalkY;

    lamps.forEach((l, idx) => {
      dummy.position.set(l.x, sy + 2.75, l.z);
      dummy.rotation.set(0, l.rotY, 0);
      dummy.updateMatrix();
      poleRef.current?.setMatrixAt(idx, dummy.matrix);

      const dx = Math.sin(l.rotY) * 0.75;
      const dz = Math.cos(l.rotY) * 0.75;
      dummy.position.set(l.x + dx, sy + 5.45, l.z + dz);
      dummy.rotation.set(0, l.rotY, 0);
      dummy.updateMatrix();
      armRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(l.x + dx * 1.45, sy + 5.38, l.z + dz * 1.45);
      dummy.rotation.set(0, l.rotY, 0);
      dummy.updateMatrix();
      bulbRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    if (poleRef.current) poleRef.current.instanceMatrix.needsUpdate = true;
    if (armRef.current) armRef.current.instanceMatrix.needsUpdate = true;
    if (bulbRef.current) bulbRef.current.instanceMatrix.needsUpdate = true;
  }, [lamps]);

  return (
    <group>
      <instancedMesh ref={poleRef} args={[undefined, undefined, lamps.length]}>
        <cylinderGeometry args={[0.07, 0.11, 5.5, 8]} />
        <meshStandardMaterial color="#1E293B" metalness={0.75} roughness={0.3} />
      </instancedMesh>

      <instancedMesh ref={armRef} args={[undefined, undefined, lamps.length]}>
        <boxGeometry args={[0.1, 0.09, 1.65]} />
        <meshStandardMaterial color="#1E293B" metalness={0.75} roughness={0.3} />
      </instancedMesh>

      <instancedMesh ref={bulbRef} args={[undefined, undefined, lamps.length]}>
        <boxGeometry args={[0.26, 0.06, 0.62]} />
        <meshStandardMaterial
          color={lightsOn ? '#FEF08A' : '#CBD5E1'}
          emissive={lightsOn ? '#FDE047' : '#000000'}
          emissiveIntensity={lightsOn ? 2.4 : 0}
        />
      </instancedMesh>

      {/* Strategic Streetlight Pool Lights on Front Boulevard at Dusk/Night (limited to 3 dynamic lights for high FPS) */}
      {lightsOn && quality !== 'Low' ? (
        <>
          <pointLight position={[-18, 5.2, 31]} intensity={24} distance={26} decay={2} color="#FDE68A" />
          <pointLight position={[6, 5.2, 31]} intensity={26} distance={28} decay={2} color="#FDE68A" />
          <pointLight position={[32, 5.2, 26]} intensity={22} distance={24} decay={2} color="#38BDF8" />
        </>
      ) : null}
    </group>
  );
}
