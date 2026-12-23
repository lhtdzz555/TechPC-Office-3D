import React from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import {
  CITY_BUILDINGS,
  CITY_COORDS,
  QUALITY_BUDGETS,
  TIME_OF_DAY_PRESETS,
  type CityBuildingSpec,
} from './CityConfig';
import { useOffice3DStore } from '@/stores/useOffice3DStore';

function makeBuildingFacadeTexture(
  glassTint: string,
  frameHex: string,
  litRatio: number,
  seed: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = frameHex;
    ctx.fillRect(0, 0, 256, 512);

    const cols = 6;
    const rows = 12;
    const padX = 5;
    const padY = 6;
    const cellW = 256 / cols;
    const cellH = 512 / rows;

    for (let r = 0; r < rows; r++) {
      // Concrete spandrel slab band
      ctx.fillStyle = frameHex;
      ctx.fillRect(0, r * cellH, 256, padY);

      for (let c = 0; c < cols; c++) {
        const hash = ((r * 31 + c * 17 + seed * 13) % 100) / 100;
        const isLit = hash < litRatio;
        if (isLit) {
          ctx.fillStyle = hash % 0.2 < 0.08 ? '#E0F2FE' : '#FEF3C7';
        } else {
          ctx.fillStyle = glassTint;
        }
        ctx.globalAlpha = isLit ? 0.95 : 0.62;
        ctx.fillRect(c * cellW + padX, r * cellH + padY, cellW - padX * 2, cellH - padY * 1.6);
      }
    }
    ctx.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBrandSignTexture(text: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0B1324';
    ctx.fillRect(0, 0, 512, 96);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 504, 88);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 34px "Be Vietnam Pro", Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 48);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const SmartBuildingMesh = React.memo(function SmartBuildingMesh({
  spec,
  seed,
  litRatio,
  isNight,
  castShadow,
}: {
  spec: CityBuildingSpec;
  seed: number;
  litRatio: number;
  isNight: boolean;
  castShadow: boolean;
}) {
  const groupRef = React.useRef<THREE.Group>(null);
  const { camera } = useThree();

  const totalHeight = spec.floors * spec.floorHeight;
  const mainHeight = spec.hasSetback ? totalHeight * 0.74 : totalHeight;
  const crownHeight = spec.hasSetback ? totalHeight * 0.26 : 0;

  const facadeTex = React.useMemo(() => {
    const t = makeBuildingFacadeTexture(spec.glassTint, spec.frameColor, litRatio, seed);
    t.repeat.set(Math.max(1, Math.round(spec.width / 10)), Math.max(1, Math.round(spec.floors / 8)));
    return t;
  }, [spec.glassTint, spec.frameColor, spec.width, spec.floors, litRatio, seed]);

  const signTex = React.useMemo(
    () => makeBrandSignTexture(spec.brandTag, spec.accentColor),
    [spec.brandTag, spec.accentColor],
  );

  React.useEffect(() => {
    return () => {
      facadeTex.dispose();
      signTex.dispose();
    };
  }, [facadeTex, signTex]);

  // Dynamic Camera Line-of-Sight Cutaway so NO building EVER blocks TechPC Office when rotating 360°
  const currentScaleY = React.useRef(1);
  useFrame((_, delta) => {
    const g = groupRef.current;
    if (!g) return;

    // Horizontal vector from camera to office center (0, 0)
    const camX = camera.position.x;
    const camZ = camera.position.z;
    const camDistToOffice = Math.hypot(camX, camZ);

    let blocking = false;
    if (camDistToOffice > 12) {
      const dirX = -camX / camDistToOffice;
      const dirZ = -camZ / camDistToOffice;
      const toBldX = spec.x - camX;
      const toBldZ = spec.z - camZ;
      const along = toBldX * dirX + toBldZ * dirZ;

      if (along > 2 && along < camDistToOffice - 10) {
        const perp = Math.abs(toBldX * -dirZ + toBldZ * dirX);
        const radius = Math.hypot(spec.width, spec.depth) * 0.55 + 9.0;
        if (perp < radius && camera.position.y < totalHeight + 18) {
          blocking = true;
        }
      }
    }

    const targetScale = blocking ? 0.04 : 1.0;
    currentScaleY.current = THREE.MathUtils.lerp(
      currentScaleY.current,
      targetScale,
      1 - Math.exp(-9 * Math.min(delta, 0.05)),
    );
    g.scale.y = currentScaleY.current;
  });

  // Orient building entrance & brand sign toward TechPC (0, 0)
  const faceAngle =
    Math.abs(spec.z) >= Math.abs(spec.x)
      ? spec.z > 0
        ? Math.PI
        : 0
      : spec.x > 0
        ? -Math.PI / 2
        : Math.PI / 2;

  const frontOffset =
    faceAngle === 0 || faceAngle === Math.PI ? spec.depth / 2 + 0.08 : spec.width / 2 + 0.08;

  const baseY = CITY_COORDS.sidewalkY;

  return (
    <group ref={groupRef} position={[spec.x, baseY, spec.z]}>
      {/* Ground Podium / Lobby Base */}
      <mesh position={[0, 2.1, 0]} castShadow={castShadow} receiveShadow={castShadow}>
        <boxGeometry args={[spec.width + 0.6, 4.2, spec.depth + 0.6]} />
        <meshStandardMaterial color={spec.frameColor} roughness={0.42} metalness={0.35} />
      </mesh>

      {/* Main Curtain-Wall Glass Tower Body */}
      <mesh position={[0, 4.2 + (mainHeight - 4.2) / 2, 0]} castShadow={castShadow} receiveShadow={castShadow}>
        <boxGeometry args={[spec.width, Math.max(2, mainHeight - 4.2), spec.depth]} />
        <meshStandardMaterial
          map={facadeTex}
          emissiveMap={facadeTex}
          emissive={isNight ? '#FEF3C7' : '#38BDF8'}
          emissiveIntensity={isNight ? 0.55 : 0.1}
          roughness={0.22}
          metalness={0.48}
        />
      </mesh>

      {/* Corner Architectural Aluminum Mullion Fins */}
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <mesh
            key={`${sx}-${sz}`}
            position={[(sx * spec.width) / 2, mainHeight / 2, (sz * spec.depth) / 2]}
          >
            <boxGeometry args={[0.55, mainHeight, 0.55]} />
            <meshStandardMaterial color={spec.frameColor} roughness={0.35} metalness={0.55} />
          </mesh>
        )),
      )}

      {/* Optional Upper Setback Tower Tier + Crown */}
      {spec.hasSetback && crownHeight > 1 ? (
        <group position={[0, mainHeight + crownHeight / 2, 0]}>
          <mesh castShadow={castShadow}>
            <boxGeometry args={[spec.width * 0.76, crownHeight, spec.depth * 0.76]} />
            <meshStandardMaterial
              map={facadeTex}
              emissiveMap={facadeTex}
              emissive={isNight ? '#BAE6FD' : '#000000'}
              emissiveIntensity={isNight ? 0.5 : 0}
              roughness={0.2}
              metalness={0.55}
            />
          </mesh>
          {/* Glowing Architectural Crown Rim LED */}
          <mesh position={[0, crownHeight / 2 + 0.15, 0]}>
            <boxGeometry args={[spec.width * 0.78, 0.3, spec.depth * 0.78]} />
            <meshStandardMaterial
              color={spec.accentColor}
              emissive={spec.accentColor}
              emissiveIntensity={isNight ? 1.8 : 0.45}
            />
          </mesh>
        </group>
      ) : (
        <mesh position={[0, totalHeight + 0.15, 0]}>
          <boxGeometry args={[spec.width + 0.3, 0.3, spec.depth + 0.3]} />
          <meshStandardMaterial
            color={spec.accentColor}
            emissive={spec.accentColor}
            emissiveIntensity={isNight ? 1.4 : 0.35}
          />
        </mesh>
      )}

      {/* Optional Stacked Balconies for Hotels, Condos, Cafes & Restaurants */}
      {spec.hasBalconies
        ? Array.from({ length: Math.min(7, Math.max(1, Math.floor(spec.floors / 3))) }).map((_, bi) => {
            const by = 5.2 + bi * spec.floorHeight * 2.6;
            if (by >= mainHeight - 1.5) return null;
            return (
              <mesh key={bi} position={[0, by, 0]}>
                <boxGeometry args={[spec.width + 0.9, 0.24, spec.depth + 0.9]} />
                <meshStandardMaterial color="#E2E8F0" roughness={0.4} metalness={0.3} />
              </mesh>
            );
          })
        : null}

      {/* Ground-Floor Lobby Canopy, Glass Doors & Brand Signboard facing Street */}
      <group rotation={[0, faceAngle, 0]}>
        <mesh position={[0, 1.65, frontOffset]}>
          <planeGeometry args={[Math.min(7.5, spec.width * 0.55), 3.1]} />
          <meshPhysicalMaterial color="#BAE6FD" transparent opacity={0.55} roughness={0.12} />
        </mesh>
        <mesh position={[0, 3.45, frontOffset + 0.55]}>
          <boxGeometry args={[Math.min(8.4, spec.width * 0.62), 0.18, 1.4]} />
          <meshStandardMaterial color="#0F172A" metalness={0.7} roughness={0.3} />
        </mesh>
        <mesh position={[0, 4.35, frontOffset + 0.1]}>
          <planeGeometry args={[Math.min(8.2, spec.width * 0.62), 1.35]} />
          <meshBasicMaterial map={signTex} />
        </mesh>
      </group>

      {/* Rooftop Mechanical Penthouse, HVAC Chillers & Communications Antenna */}
      <group position={[0, totalHeight + 0.3, 0]}>
        <mesh position={[-spec.width * 0.16, 0.8, -spec.depth * 0.12]}>
          <boxGeometry args={[spec.width * 0.26, 1.6, spec.depth * 0.26]} />
          <meshStandardMaterial color="#475569" roughness={0.6} metalness={0.4} />
        </mesh>
        {/* Twin HVAC Units */}
        {[-0.8, 0.8].map((dx, i) => (
          <mesh key={i} position={[spec.width * 0.18 + dx, 0.55, spec.depth * 0.14]}>
            <boxGeometry args={[1.1, 1.1, 1.1]} />
            <meshStandardMaterial color="#94A3B8" roughness={0.5} metalness={0.5} />
          </mesh>
        ))}
        {/* Telecom Spire + Aviation Red Beacon on Tall Towers */}
        {spec.floors >= 15 ? (
          <group position={[0, 0, 0]}>
            <mesh position={[0, 3.2, 0]}>
              <cylinderGeometry args={[0.06, 0.16, 6.4, 8]} />
              <meshStandardMaterial color="#CBD5E1" metalness={0.8} roughness={0.3} />
            </mesh>
            <mesh position={[0, 6.5, 0]}>
              <sphereGeometry args={[0.24, 10, 10]} />
              <meshBasicMaterial color="#EF4444" />
            </mesh>
          </group>
        ) : null}
      </group>
    </group>
  );
});

export function CityBuildings() {
  const showCity = useOffice3DStore((s) => s.showCity);
  const quality = useOffice3DStore((s) => s.quality);
  const timeOfDay = useOffice3DStore((s) => s.timeOfDay);

  const preset = TIME_OF_DAY_PRESETS[timeOfDay];
  const budget = QUALITY_BUDGETS[quality];
  const isNight = timeOfDay === 'EVENING' || timeOfDay === 'NIGHT' || timeOfDay === 'SUNSET';

  const visibleBuildings = React.useMemo(() => {
    return CITY_BUILDINGS.filter((b) => {
      if (b.tierMin === 'High' && (quality === 'Low' || quality === 'Balanced')) return false;
      if (b.tierMin === 'Balanced' && quality === 'Low') return false;
      return true;
    }).slice(0, budget.maxBuildings);
  }, [quality, budget.maxBuildings]);

  if (!showCity) return null;

  return (
    <group>
      {visibleBuildings.map((spec, idx) => (
        <SmartBuildingMesh
          key={spec.id}
          spec={spec}
          seed={idx + 1}
          litRatio={preset.windowLitRatio}
          isNight={isNight}
          castShadow={budget.enableShadows}
        />
      ))}
    </group>
  );
}
