import React from 'react';
import * as THREE from 'three';
import { CITY_COORDS, QUALITY_BUDGETS } from './CityConfig';
import { useOffice3DStore } from '@/stores/useOffice3DStore';

interface TreePlacement {
  x: number;
  z: number;
  scale: number;
}

export function CityVegetation() {
  const showVegetation = useOffice3DStore((s) => s.showVegetation);
  const quality = useOffice3DStore((s) => s.quality);

  const trees = React.useMemo<TreePlacement[]>(() => {
    const list: TreePlacement[] = [];

    // Main Front Boulevard North & South Sidewalks
    for (let x = -140; x <= 140; x += 11) {
      if (Math.abs(x - CITY_COORDS.westAveXCenter) < 9) continue;
      if (Math.abs(x - CITY_COORDS.eastAveXCenter) < 9) continue;
      if (Math.abs(x) < 4.5) continue; // Keep main gate vista clear
      if (Math.abs(x - CITY_COORDS.parkingDrivewayX) < 5) continue;
      if (Math.abs(x - CITY_COORDS.busStop.x) < 4.5) continue;
      if (Math.abs(x - CITY_COORDS.crosswalkWestX) < 3) continue;
      if (Math.abs(x - CITY_COORDS.crosswalkEastX) < 3) continue;

      list.push({ x, z: 25.4, scale: 0.92 + ((Math.abs(x) % 5) * 0.06) });
      list.push({ x, z: 41.8, scale: 0.95 + ((Math.abs(x) % 4) * 0.07) });
    }

    // Rear North Street Trees
    for (let x = -120; x <= 120; x += 14) {
      if (Math.abs(x - CITY_COORDS.westAveXCenter) < 9) continue;
      if (Math.abs(x - CITY_COORDS.eastAveXCenter) < 9) continue;
      if (Math.abs(x - 27.5) < 5) continue;
      list.push({ x, z: -18.2, scale: 0.9 });
      list.push({ x, z: -30.8, scale: 1.0 });
    }

    // West & East Avenues + TechPC West Courtyard Park
    for (let z = -95; z <= 95; z += 13) {
      if (Math.abs(z - CITY_COORDS.boulevardZCenter) < 10) continue;
      if (Math.abs(z - CITY_COORDS.northStreetZCenter) < 8) continue;
      list.push({ x: -38.2, z, scale: 0.94 });
      list.push({ x: -51.0, z, scale: 1.02 });
      list.push({ x: 45.2, z, scale: 0.92 });
      list.push({ x: 58.0, z, scale: 1.02 });
    }

    // TechPC West Landscaped Courtyard Garden
    for (const [gx, gz, gs] of [
      [-26.5, -10.5, 1.05],
      [-32.5, -6.0, 1.12],
      [-27.0, 2.0, 0.96],
      [-33.0, 9.5, 1.08],
      [-25.5, 17.5, 0.92],
      [21.0, 18.2, 0.9],
    ]) {
      list.push({ x: gx, z: gz, scale: gs });
    }

    return quality === 'Low' ? list.filter((_, i) => i % 2 === 0) : list;
  }, [quality]);

  const trunkRef = React.useRef<THREE.InstancedMesh>(null);
  const canopyLowRef = React.useRef<THREE.InstancedMesh>(null);
  const canopyTopRef = React.useRef<THREE.InstancedMesh>(null);
  const pitRef = React.useRef<THREE.InstancedMesh>(null);

  React.useLayoutEffect(() => {
    if (!showVegetation) return;
    const dummy = new THREE.Object3D();
    const sy = CITY_COORDS.sidewalkY;

    trees.forEach((t, idx) => {
      dummy.position.set(t.x, sy + 0.015, t.z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pitRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(t.x, sy + 1.05 * t.scale, t.z);
      dummy.rotation.set(0, (idx * 1.3) % Math.PI, 0);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      trunkRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(t.x, sy + 2.65 * t.scale, t.z);
      dummy.scale.set(t.scale * 1.12, t.scale * 0.95, t.scale * 1.12);
      dummy.updateMatrix();
      canopyLowRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(t.x + 0.14, sy + 3.55 * t.scale, t.z - 0.1);
      dummy.scale.set(t.scale * 0.78, t.scale * 0.82, t.scale * 0.78);
      dummy.updateMatrix();
      canopyTopRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    if (pitRef.current) pitRef.current.instanceMatrix.needsUpdate = true;
    if (trunkRef.current) trunkRef.current.instanceMatrix.needsUpdate = true;
    if (canopyLowRef.current) canopyLowRef.current.instanceMatrix.needsUpdate = true;
    if (canopyTopRef.current) canopyTopRef.current.instanceMatrix.needsUpdate = true;
  }, [trees, showVegetation]);

  if (!showVegetation) return null;

  const castShadow = QUALITY_BUDGETS[quality].enableShadows;

  return (
    <group>
      {/* Tree Soil / Cast-Iron Grates */}
      <instancedMesh ref={pitRef} args={[undefined, undefined, trees.length]}>
        <planeGeometry args={[1.15, 1.15]} />
        <meshStandardMaterial color="#334155" roughness={0.8} />
      </instancedMesh>

      {/* Tree Trunks */}
      <instancedMesh ref={trunkRef} args={[undefined, undefined, trees.length]} castShadow={castShadow}>
        <cylinderGeometry args={[0.13, 0.2, 2.1, 7]} />
        <meshStandardMaterial color="#5C3D28" roughness={0.85} />
      </instancedMesh>

      {/* Lower Lush Foliage Crown */}
      <instancedMesh ref={canopyLowRef} args={[undefined, undefined, trees.length]} castShadow={castShadow}>
        <dodecahedronGeometry args={[1.25, QUALITY_BUDGETS[quality].treeDetail > 0 ? 1 : 0]} />
        <meshStandardMaterial color="#1E6B3A" roughness={0.72} />
      </instancedMesh>

      {/* Upper Sunlit Foliage Crown */}
      <instancedMesh ref={canopyTopRef} args={[undefined, undefined, trees.length]} castShadow={castShadow}>
        <dodecahedronGeometry args={[1.05, QUALITY_BUDGETS[quality].treeDetail > 0 ? 1 : 0]} />
        <meshStandardMaterial color="#2E8B4E" roughness={0.68} />
      </instancedMesh>
    </group>
  );
}
