import React from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import {
  CITY_COORDS,
  QUALITY_BUDGETS,
  TIME_OF_DAY_PRESETS,
} from './CityConfig';
import {
  useOffice3DStore,
  type TimeOfDay,
} from '@/stores/useOffice3DStore';

const TIME_SEQUENCE: TimeOfDay[] = [
  'DAWN',
  'MORNING',
  'NOON',
  'AFTERNOON',
  'SUNSET',
  'EVENING',
  'NIGHT',
];

function makeSkyDomeTexture(topHex: string, horizonHex: string, cloudyFactor: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, topHex);
    grad.addColorStop(0.58, horizonHex);
    grad.addColorStop(1, horizonHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 256);

    if (cloudyFactor > 0) {
      ctx.fillStyle = `rgba(148, 163, 184, ${cloudyFactor})`;
      ctx.fillRect(0, 0, 64, 256);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function CitySky() {
  const timeOfDay = useOffice3DStore((s) => s.timeOfDay);
  const autoDayCycle = useOffice3DStore((s) => s.autoDayCycle);
  const setTimeOfDay = useOffice3DStore((s) => s.setTimeOfDay);
  const weather = useOffice3DStore((s) => s.weather);
  const weatherEnabled = useOffice3DStore((s) => s.weatherEnabled);
  const quality = useOffice3DStore((s) => s.quality);
  const simSpeed = useOffice3DStore((s) => s.simSpeed);

  const activeWeather = weatherEnabled ? weather : 'SUNNY';
  const preset = TIME_OF_DAY_PRESETS[timeOfDay];
  const budget = QUALITY_BUDGETS[quality];

  const cloudyFactor =
    activeWeather === 'HEAVY_RAIN'
      ? 0.52
      : activeWeather === 'LIGHT_RAIN'
        ? 0.36
        : activeWeather === 'CLOUDY' || activeWeather === 'LIGHT_FOG'
          ? 0.24
          : 0;

  const skyTex = React.useMemo(
    () => makeSkyDomeTexture(preset.skyTop, preset.skyHorizon, cloudyFactor),
    [preset.skyTop, preset.skyHorizon, cloudyFactor],
  );

  React.useEffect(() => () => skyTex.dispose(), [skyTex]);

  // Automatic day-night cycle progression when enabled
  const cycleAccRef = React.useRef(0);
  const cloudGroupRef = React.useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (cloudGroupRef.current) {
      cloudGroupRef.current.position.x = ((cloudGroupRef.current.position.x + dt * 1.1) % 180) - 90;
    }
    if (autoDayCycle) {
      cycleAccRef.current += dt * simSpeed;
      if (cycleAccRef.current >= 14) {
        cycleAccRef.current = 0;
        const idx = TIME_SEQUENCE.indexOf(timeOfDay);
        setTimeOfDay(TIME_SEQUENCE[(idx + 1) % TIME_SEQUENCE.length]);
      }
    }
  });

  const fogNear =
    activeWeather === 'LIGHT_FOG'
      ? 38
      : activeWeather === 'HEAVY_RAIN'
        ? 48
        : 85;
  const fogFar =
    activeWeather === 'LIGHT_FOG'
      ? 145
      : activeWeather === 'HEAVY_RAIN'
        ? 170
        : 280;

  const sunDim =
    activeWeather === 'HEAVY_RAIN'
      ? 0.45
      : activeWeather === 'LIGHT_RAIN' || activeWeather === 'CLOUDY'
        ? 0.72
        : 1.0;

  const isNight = timeOfDay === 'EVENING' || timeOfDay === 'NIGHT';

  return (
    <>
      <color attach="background" args={[preset.fogColor]} />
      <fog attach="fog" args={[preset.fogColor, fogNear, fogFar]} />

      {/* 3D Sky Dome */}
      <mesh scale={[-1, 1, 1]}>
        <sphereGeometry args={[260, 28, 18]} />
        <meshBasicMaterial map={skyTex} side={THREE.BackSide} depthWrite={false} fog={false} />
      </mesh>

      {/* Sun / Moon Orb */}
      <mesh position={preset.sunPos}>
        <sphereGeometry args={[isNight ? 4.2 : 6.2, 16, 16]} />
        <meshBasicMaterial
          color={isNight ? '#E2E8F0' : preset.sunColor}
          fog={false}
        />
      </mesh>

      {/* Soft 3D Drifting Cloud Clusters */}
      {quality !== 'Low' && !isNight ? (
        <group ref={cloudGroupRef} position={[0, 66, -25]}>
          {[-70, -25, 22, 68].map((cx, i) => (
            <group key={i} position={[cx, (i % 2) * 5, (i - 1.5) * 28]}>
              <mesh position={[0, 0, 0]}>
                <sphereGeometry args={[7.5, 10, 8]} />
                <meshBasicMaterial
                  color={cloudyFactor > 0.3 ? '#94A3B8' : '#F8FAFC'}
                  transparent
                  opacity={cloudyFactor > 0.2 ? 0.78 : 0.48}
                  fog={false}
                />
              </mesh>
              <mesh position={[6, -1.2, 1.5]}>
                <sphereGeometry args={[5.5, 10, 8]} />
                <meshBasicMaterial
                  color={cloudyFactor > 0.3 ? '#94A3B8' : '#F8FAFC'}
                  transparent
                  opacity={cloudyFactor > 0.2 ? 0.72 : 0.44}
                  fog={false}
                />
              </mesh>
              <mesh position={[-5.5, -1.4, -1]}>
                <sphereGeometry args={[5.0, 10, 8]} />
                <meshBasicMaterial
                  color={cloudyFactor > 0.3 ? '#94A3B8' : '#F8FAFC'}
                  transparent
                  opacity={cloudyFactor > 0.2 ? 0.72 : 0.44}
                  fog={false}
                />
              </mesh>
            </group>
          ))}
        </group>
      ) : null}

      {/* Global Smart City Ground Base (Replaces empty blue void completely) */}
      <mesh
        position={[0, CITY_COORDS.groundY, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow={budget.enableShadows}
      >
        <planeGeometry args={[520, 520]} />
        <meshStandardMaterial
          color={isNight ? '#111C2A' : '#263445'}
          roughness={0.88}
          metalness={0.04}
        />
      </mesh>

      {/* Green Parkland / Urban Block Lawns under outer city blocks */}
      {[
        { x: 0, z: -85, w: 340, d: 105 },
        { x: 0, z: 95, w: 340, d: 105 },
        { x: -115, z: 4, w: 125, d: 64 },
        { x: 120, z: 4, w: 125, d: 64 },
      ].map((lawn, idx) => (
        <mesh
          key={idx}
          position={[lawn.x, CITY_COORDS.groundY + 0.02, lawn.z]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow={budget.enableShadows}
        >
          <planeGeometry args={[lawn.w, lawn.d]} />
          <meshStandardMaterial
            color={isNight ? '#132822' : '#2B4C3B'}
            roughness={0.9}
          />
        </mesh>
      ))}

      {/* Primary Sun / Moon & Sky Lighting */}
      <hemisphereLight
        intensity={preset.hemiIntensity * sunDim}
        color={preset.hemiSky}
        groundColor={preset.hemiGround}
      />

      <directionalLight
        position={preset.sunPos}
        intensity={preset.sunIntensity * sunDim}
        color={preset.sunColor}
        castShadow={budget.enableShadows}
        shadow-mapSize={[budget.shadowMapSize, budget.shadowMapSize]}
        shadow-camera-left={-58}
        shadow-camera-right={58}
        shadow-camera-top={48}
        shadow-camera-bottom={-48}
        shadow-camera-near={4}
        shadow-camera-far={175}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
    </>
  );
}
