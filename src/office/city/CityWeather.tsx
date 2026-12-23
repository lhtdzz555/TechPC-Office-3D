import React from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { QUALITY_BUDGETS } from './CityConfig';
import { useOffice3DStore } from '@/stores/useOffice3DStore';

export function CityWeather() {
  const weather = useOffice3DStore((s) => s.weather);
  const weatherEnabled = useOffice3DStore((s) => s.weatherEnabled);
  const quality = useOffice3DStore((s) => s.quality);
  const { camera } = useThree();

  const isRain = weatherEnabled && (weather === 'LIGHT_RAIN' || weather === 'HEAVY_RAIN');
  const isHeavy = weather === 'HEAVY_RAIN';
  const maxDrops = QUALITY_BUDGETS[quality].maxRainDrops;
  const activeDrops = isHeavy ? maxDrops : Math.round(maxDrops * 0.55);

  const lineGeo = React.useMemo(() => {
    const positions = new Float32Array(maxDrops * 6);
    for (let i = 0; i < maxDrops; i++) {
      const x = (Math.random() - 0.5) * 95;
      const y = Math.random() * 34;
      const z = (Math.random() - 0.5) * 95;
      const idx = i * 6;
      positions[idx] = x;
      positions[idx + 1] = y;
      positions[idx + 2] = z;
      positions[idx + 3] = x - 0.18;
      positions[idx + 4] = y - 0.85;
      positions[idx + 5] = z - 0.1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, [maxDrops]);

  React.useEffect(() => () => lineGeo.dispose(), [lineGeo]);

  useFrame((_, delta) => {
    if (!isRain || document.hidden) return;
    const dt = Math.min(delta, 0.05);
    const fallSpeed = isHeavy ? 28 : 19;
    const streakLen = isHeavy ? 1.05 : 0.72;
    const attr = lineGeo.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const cx = camera.position.x;
    const cz = camera.position.z;

    lineGeo.setDrawRange(0, activeDrops * 2);

    for (let i = 0; i < activeDrops; i++) {
      const idx = i * 6;
      let y = arr[idx + 1] - fallSpeed * dt;
      let x = arr[idx] - dt * 2.2;
      let z = arr[idx + 2];

      if (y < 0) {
        y = 26 + Math.random() * 10;
        x = cx + (Math.random() - 0.5) * 86;
        z = cz + (Math.random() - 0.5) * 86;
      }
      arr[idx] = x;
      arr[idx + 1] = y;
      arr[idx + 2] = z;
      arr[idx + 3] = x - 0.16;
      arr[idx + 4] = y - streakLen;
      arr[idx + 5] = z - 0.06;
    }
    attr.needsUpdate = true;
  });

  if (!isRain) return null;

  return (
    <lineSegments geometry={lineGeo} frustumCulled={false}>
      <lineBasicMaterial
        color={isHeavy ? '#BAE6FD' : '#E0F2FE'}
        transparent
        opacity={isHeavy ? 0.52 : 0.34}
      />
    </lineSegments>
  );
}
