import {LOBBY_CROWN} from '../config/roof';
import React from 'react';
import * as THREE from 'three';
import type { OfficeMaterialLibrary } from '../materials/sharedAssets';

function useTechPcWordmarkTexture() {
  const tex = React.useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 320;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 1024, 320);
      ctx.font = 'bold 156px "Be Vietnam Pro", Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(56, 189, 248, 0.45)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('TechPC', 512, 138);

      // Sleek glowing blue-cyan curved wave swoosh underneath matching reference
      const grad = ctx.createLinearGradient(150, 0, 870, 0);
      grad.addColorStop(0, '#1D4ED8');
      grad.addColorStop(0.5, '#38BDF8');
      grad.addColorStop(1, '#2563EB');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(155, 242);
      ctx.bezierCurveTo(380, 205, 650, 272, 875, 224);
      ctx.stroke();

      ctx.strokeStyle = '#BAE6FD';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(220, 260);
      ctx.bezierCurveTo(430, 232, 640, 282, 830, 244);
      ctx.stroke();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  }, []);

  React.useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

function useCounterPlaqueTexture(text: string) {
  const tex = React.useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 512, 128);
      ctx.font = 'bold 68px "Be Vietnam Pro", Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#1E293B';
      ctx.fillText(text, 256, 64);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  }, [text]);

  React.useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

export function PottedPlant({
  position,
  scale = 1,
  materials,
}: {
  position: [number, number, number];
  scale?: number;
  materials: OfficeMaterialLibrary;
}) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.28, 0]} castShadow>
        <cylinderGeometry args={[0.25, 0.19, 0.56, 14]} />
        <primitive object={materials.marbleCream} attach="material" />
      </mesh>
      <mesh position={[0, 0.04, 0]}>
        <cylinderGeometry args={[0.21, 0.21, 0.04, 14]} />
        <primitive object={materials.goldEmissiveTrim} attach="material" />
      </mesh>
      <mesh position={[0, 0.74, 0]} castShadow>
        <dodecahedronGeometry args={[0.38, 1]} />
        <primitive object={materials.foliageGreen} attach="material" />
      </mesh>
      <mesh position={[0.16, 1.0, 0.08]} castShadow>
        <dodecahedronGeometry args={[0.27, 1]} />
        <primitive object={materials.foliageBright} attach="material" />
      </mesh>
      <mesh position={[-0.15, 0.94, -0.07]} castShadow>
        <dodecahedronGeometry args={[0.25, 1]} />
        <primitive object={materials.foliageGreen} attach="material" />
      </mesh>
    </group>
  );
}

export function ReceptionMonument({
  materials,
}: {
  materials: OfficeMaterialLibrary;
}) {
  const wordmarkTex = useTechPcWordmarkTexture();
  const leTanTex = useCounterPlaqueTexture('Lễ tân');

  const slatRef = React.useRef<THREE.InstancedMesh>(null);
  const slatCount = 66;

  const arcLampGeo = React.useMemo(() => {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-2.25, 0.05, -0.5),
      new THREE.Vector3(-2.15, 2.55, -0.35),
      new THREE.Vector3(-1.08, 2.04, 0.12),
    );
    return new THREE.TubeGeometry(curve, 20, 0.024, 8, false);
  }, []);

  React.useEffect(() => () => arcLampGeo.dispose(), [arcLampGeo]);

  React.useLayoutEffect(() => {
    if (!slatRef.current) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < slatCount; i++) {
      const t = (i / (slatCount - 1)) * 2 - 1;
      const x = t * 4.5;
      const z = -2.28 + Math.pow(Math.abs(t), 1.75) * 0.72;
      dummy.position.set(x, 1.82, z);
      dummy.rotation.set(0, -t * 0.2, 0);
      dummy.updateMatrix();
      slatRef.current.setMatrixAt(i, dummy.matrix);
    }
    slatRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <group>
      <group scale={[1,LOBBY_CROWN/(3.74+0.07),1]}>
        {/* Curved Walnut Monument Pavilion Core */}
        <mesh position={[0, 1.8, -2.36]} castShadow receiveShadow>
          <boxGeometry args={[8.8, 3.6, 0.42]} />
          <primitive object={materials.woodWalnut} attach="material" />
        </mesh>
        {/* Curved Side Wing Pillars */}
        {[-4.35, 4.35].map((x) => (
          <mesh key={x} position={[x, 1.8, -1.9]} castShadow>
            <cylinderGeometry args={[0.38, 0.34, 3.6, 16]} />
            <primitive object={materials.woodWalnut} attach="material" />
          </mesh>
        ))}

        {/* Instanced Vertical Oak Slats */}
        <instancedMesh ref={slatRef} args={[undefined, undefined, slatCount]} castShadow>
          <boxGeometry args={[0.065, 3.48, 0.11]} />
          <primitive object={materials.woodOak} attach="material" />
        </instancedMesh>

        {/* Stepped Outward-Flaring Rounded Canopy Crown (Matching Reference Image) */}
        {[
          { y: 3.42, w: 9.2, d: 1.35, z: -1.92, mat: materials.woodWalnut },
          { y: 3.58, w: 9.7, d: 1.55, z: -1.86, mat: materials.woodOak },
          { y: 3.74, w: 10.2, d: 1.75, z: -1.8, mat: materials.woodWalnut },
        ].map((tier, idx) => (
          <group key={idx} position={[0, tier.y, tier.z]}>
            <mesh castShadow>
              <boxGeometry args={[tier.w, 0.14, tier.d]} />
              <primitive object={tier.mat} attach="material" />
            </mesh>
            <mesh position={[-tier.w / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[tier.d / 2, tier.d / 2, 0.14, 16]} />
              <primitive object={tier.mat} attach="material" />
            </mesh>
            <mesh position={[tier.w / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[tier.d / 2, tier.d / 2, 0.14, 16]} />
              <primitive object={tier.mat} attach="material" />
            </mesh>
          </group>
        ))}
        {/* Warm Gold LED Cove Strip under Canopy */}
        <mesh position={[0, 3.33, -1.48]}>
          <boxGeometry args={[9.1, 0.045, 0.06]} />
          <primitive object={materials.goldEmissiveTrim} attach="material" />
        </mesh>

      </group>

      {/* 3D Isometric TechPC Cube Shield Emblem + Glowing Wordmark */}
      <group position={[0, 2.12, -1.95]}>
        <group position={[-1.78, 0.02, 0.08]} rotation={[0.15, 0.45, 0]}>
          {/* Left Cyan Wing */}
          <mesh position={[-0.2, 0.04, 0]}>
            <boxGeometry args={[0.28, 0.62, 0.16]} />
            <meshStandardMaterial color="#38BDF8" emissive="#0EA5E9" emissiveIntensity={0.85} roughness={0.2} />
          </mesh>
          {/* Right Royal Blue Wing */}
          <mesh position={[0.16, 0.1, 0.04]}>
            <boxGeometry args={[0.3, 0.5, 0.16]} />
            <meshStandardMaterial color="#2563EB" emissive="#1D4ED8" emissiveIntensity={0.75} roughness={0.2} />
          </mesh>
          {/* Top Silver-White Cap */}
          <mesh position={[0, 0.34, 0.04]}>
            <boxGeometry args={[0.54, 0.16, 0.18]} />
            <meshStandardMaterial color="#F8FAFC" roughness={0.25} metalness={0.3} />
          </mesh>
        </group>

        <mesh position={[0.58, 0, 0.06]}>
          <planeGeometry args={[3.55, 1.1]} />
          <meshBasicMaterial map={wordmarkTex} transparent toneMapped={false} />
        </mesh>
      </group>

      {/* Illuminated Oval Podium Base under Reception Desk */}
      <group position={[0, 0.015, 1.85]}>
        <mesh position={[0, 0.001, 0]} receiveShadow>
          <cylinderGeometry args={[2.95, 3.05, 0.004, 32]} />
          <primitive object={materials.marbleCream} attach="material" />
        </mesh>
        <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[2.98, 3.08, 36]} />
          <primitive object={materials.goldEmissiveTrim} attach="material" />
        </mesh>
      </group>

      {/* Rounded Capsule Marble Reception Counter */}
      <group position={[0, 0, 1.85]}>
        <mesh position={[0, 0.45, 0.16]} castShadow receiveShadow>
          <boxGeometry args={[3.3, 0.88, 0.6]} />
          <primitive object={materials.marbleCream} attach="material" />
        </mesh>
        <mesh position={[-1.65, 0.45, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.46, 0.46, 0.88, 18]} />
          <primitive object={materials.marbleCream} attach="material" />
        </mesh>
        <mesh position={[1.65, 0.45, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.46, 0.46, 0.88, 18]} />
          <primitive object={materials.marbleCream} attach="material" />
        </mesh>

        {/* Rounded Counter Top Slab */}
        <mesh position={[0, 0.91, 0]} castShadow>
          <boxGeometry args={[3.35, 0.07, 1.02]} />
          <primitive object={materials.marbleCream} attach="material" />
        </mesh>
        <mesh position={[-1.65, 0.91, 0]} castShadow>
          <cylinderGeometry args={[0.51, 0.51, 0.07, 18]} />
          <primitive object={materials.marbleCream} attach="material" />
        </mesh>
        <mesh position={[1.65, 0.91, 0]} castShadow>
          <cylinderGeometry args={[0.51, 0.51, 0.07, 18]} />
          <primitive object={materials.marbleCream} attach="material" />
        </mesh>

        {/* Recessed Gold LED Strips (Under-countertop & Toe-kick) */}
        <mesh position={[0, 0.84, 0.47]}>
          <boxGeometry args={[3.35, 0.03, 0.03]} />
          <primitive object={materials.goldEmissiveTrim} attach="material" />
        </mesh>
        <mesh position={[0, 0.06, 0.47]}>
          <boxGeometry args={[3.35, 0.04, 0.03]} />
          <primitive object={materials.goldEmissiveTrim} attach="material" />
        </mesh>

        {/* Front "Lễ tân" Plaque */}
        <mesh position={[0, 0.55, 0.47]}>
          <planeGeometry args={[1.6, 0.4]} />
          <meshBasicMaterial map={leTanTex} transparent />
        </mesh>

        {/* White Orchid Floral Arrangement on Left of Desk */}
        <group position={[-1.35, 0.95, 0.05]}>
          <mesh position={[0, 0.09, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.11, 0.18, 12]} />
            <primitive object={materials.wallWhite} attach="material" />
          </mesh>
          <mesh position={[0, 0.28, 0]}>
            <dodecahedronGeometry args={[0.18, 1]} />
            <meshStandardMaterial color="#FFFBEB" emissive="#FEF3C7" emissiveIntensity={0.25} roughness={0.5} />
          </mesh>
        </group>

        {/* Reception Monitors with UI Screens */}
        {[-0.9, 0.9].map((x) => (
          <group key={x} position={[x, 0.79, -0.29]}>
            <mesh position={[0, -0.02, -0.075]}>
              <boxGeometry args={[1.15, 0.055, 0.46]} />
              <primitive object={materials.woodOak} attach="material" />
            </mesh>
            <mesh position={[0, 0.055, 0]}>
              <boxGeometry args={[0.055, 0.12, 0.055]} />
              <primitive object={materials.steelDark} attach="material" />
            </mesh>
            <mesh position={[0, 0.24, 0]}>
              <boxGeometry args={[0.58, 0.34, 0.035]} />
              <primitive object={materials.steelDark} attach="material" />
            </mesh>
            <mesh position={[0, 0.24, -0.022]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[0.52, 0.28]} />
              <primitive object={materials.monitorScreenMat} attach="material" />
            </mesh>
          </group>
        ))}

        {/* Receptionist Chairs behind Counter */}
        {[-0.9, 0.9].map((x) => (
          <group key={`chair-${x}`} position={[x, 0, -0.85]}>
            <mesh position={[0, 0.45, 0]} castShadow>
              <boxGeometry args={[0.5, 0.08, 0.5]} />
              <primitive object={materials.leatherDark} attach="material" />
            </mesh>
            <mesh position={[0, 0.78, -0.22]} castShadow>
              <boxGeometry args={[0.48, 0.58, 0.08]} />
              <primitive object={materials.leatherDark} attach="material" />
            </mesh>
            <mesh position={[0, 0.22, 0]}>
              <cylinderGeometry args={[0.04, 0.22, 0.44, 10]} />
              <primitive object={materials.steelDark} attach="material" />
            </mesh>
          </group>
        ))}
      </group>

      {/* Customer Waiting Lounge (Curved Cream L-Sofa + Cognac Armchair + Brass Table & Arc Lamp) */}
      <group position={[-4.6, 0, 11.6]}>
        {/* Curved Base Platform with LED Rim */}
        <mesh position={[-0.3, 0.02, 0.4]} receiveShadow>
          <boxGeometry args={[4.4, 0.04, 3.3]} />
          <primitive object={materials.woodOak} attach="material" />
        </mesh>
        <mesh position={[-0.3, 0.03, 2.06]}>
          <boxGeometry args={[4.4, 0.03, 0.03]} />
          <primitive object={materials.goldEmissiveTrim} attach="material" />
        </mesh>

        {/* Cream L-Sofa Main Section */}
        <mesh position={[-1.0, 0.26, -0.25]} castShadow receiveShadow>
          <boxGeometry args={[2.6, 0.48, 0.92]} />
          <primitive object={materials.fabricBeige} attach="material" />
        </mesh>
        <mesh position={[-1.0, 0.62, -0.62]} castShadow>
          <boxGeometry args={[2.6, 0.42, 0.2]} />
          <primitive object={materials.fabricBeige} attach="material" />
        </mesh>
        {/* L-Return Chaise */}
        <mesh position={[-1.9, 0.26, 0.65]} castShadow receiveShadow>
          <boxGeometry args={[0.88, 0.48, 1.4]} />
          <primitive object={materials.fabricBeige} attach="material" />
        </mesh>

        {/* Cognac Leather Barrel Armchair */}
        <group position={[1.18, 0, 0.55]} rotation={[0, -0.65, 0]}>
          <mesh position={[0, 0.26, 0]} castShadow>
            <cylinderGeometry args={[0.45, 0.4, 0.48, 16]} />
            <primitive object={materials.cognacLeather} attach="material" />
          </mesh>
          <mesh position={[0, 0.56, -0.18]} castShadow>
            <boxGeometry args={[0.78, 0.42, 0.2]} />
            <primitive object={materials.cognacLeather} attach="material" />
          </mesh>
        </group>

        {/* Round Marble Coffee Table on Brushed Brass Pedestal */}
        <mesh position={[0.0, 0.39, 0.92]} castShadow>
          <cylinderGeometry args={[0.62, 0.62, 0.06, 24]} />
          <primitive object={materials.marbleCream} attach="material" />
        </mesh>
        <mesh position={[0.0, 0.19, 0.92]}>
          <cylinderGeometry args={[0.22, 0.28, 0.36, 16]} />
          <primitive object={materials.brassMetal} attach="material" />
        </mesh>

        {/* Continuous Arched Brass Dome Floor Lamp */}
        <mesh position={[-2.25, 0.03, -0.5]}>
          <cylinderGeometry args={[0.2, 0.22, 0.06, 14]} />
          <primitive object={materials.brassMetal} attach="material" />
        </mesh>
        <mesh geometry={arcLampGeo} castShadow>
          <primitive object={materials.brassMetal} attach="material" />
        </mesh>
        <mesh position={[-1.08, 2.02, 0.12]}>
          <sphereGeometry args={[0.22, 14, 14, 0, Math.PI * 2, 0, Math.PI * 0.6]} />
          <primitive object={materials.brassMetal} attach="material" />
        </mesh>
        <mesh position={[-1.08, 1.94, 0.12]}>
          <sphereGeometry args={[0.12, 10, 10]} />
          <primitive object={materials.ledWarm} attach="material" />
        </mesh>
      </group>

      {/* Lush Tropical Plants Flanking Reception Monument & Glass Galleries */}
      <PottedPlant position={[-3.25, 0, 1.7]} scale={1.22} materials={materials} />
      <PottedPlant position={[3.25, 0, 1.7]} scale={1.22} materials={materials} />
      <PottedPlant position={[-4.55, 0, -1.1]} scale={1.02} materials={materials} />
      <PottedPlant position={[4.55, 0, -1.1]} scale={1.02} materials={materials} />
    </group>
  );
}
