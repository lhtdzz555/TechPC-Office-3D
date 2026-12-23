import { drawGateCaptions, drawSignLine } from './signText';
import { steps } from './entranceLayout';
import React from 'react';
import * as THREE from 'three';
import { CITY_COORDS, TIME_OF_DAY_PRESETS } from './CityConfig';
import { AutomaticDoor } from '../components/scene/AutomaticDoor';
import { useOffice3DStore } from '@/stores/useOffice3DStore';

function makeWelcomeMatTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#111C2D';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 8;
    ctx.strokeRect(12, 12, 488, 232);
    drawSignLine(ctx, 'TECHPC', 118, 54, '#38BDF8', 30);
    drawSignLine(ctx, 'WELCOME • XIN KÍNH CHÀO QUÝ KHÁCH', 178, 24, '#E2E8F0', 30, 500);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGateSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  // Match the 4.2 × 1.1 m panel so the type stays undistorted.
  canvas.width = 1008;
  canvas.height = 264;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0D1A2E';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#22C6DF';
    ctx.lineWidth = 7;
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);
    drawGateCaptions(ctx);
    ctx.fillStyle = '#29748A';
    ctx.fillRect(58, 205, 244, 3);
    ctx.fillRect(706, 205, 244, 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function CityEntrance({
  characterPositionsRef,
  onDoorChime,
}: {
  characterPositionsRef: React.MutableRefObject<Map<string, THREE.Vector3>>;
  onDoorChime?: () => void;
}) {
  const timeOfDay = useOffice3DStore((s) => s.timeOfDay);
  const lightsOn = TIME_OF_DAY_PRESETS[timeOfDay].streetLightsOn;

  const welcomeTex = React.useMemo(() => makeWelcomeMatTexture(), []);
  const gateSignTex = React.useMemo(() => makeGateSignTexture(), []);

  React.useEffect(() => {
    return () => {
      welcomeTex.dispose();
      gateSignTex.dispose();
    };
  }, [welcomeTex, gateSignTex]);

  const sy = CITY_COORDS.sidewalkY;

  return (
    <group>
      {/* Automatic Two-Leaf Sliding Glass Entrance Door with Proximity Radar */}
      <AutomaticDoor
        position={[0, 0, 14.0]}
        characterPositionsRef={characterPositionsRef}
        onDoorChime={onDoorChime}
      />

      {/* Luxury TechPC Branded Welcome Mat */}
      <mesh position={[0, 0.008, 14.56]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[3.4, 1.06]} />
        <meshStandardMaterial map={welcomeTex} roughness={0.85} />
      </mesh>

      {/* 3-Step Granite Entrance Staircase bridging Plaza (Y = -0.14) to Lobby Floor (Y = 0.00) */}
      {steps.map((step, idx) => (
        <mesh key={idx} position={[0, (step.top+sy)/2, (step.start+step.end)/2]} receiveShadow>
          <boxGeometry args={[step.width, step.top-sy, step.end-step.start]} />
          <meshStandardMaterial color="#CBD5E1" roughness={0.35} metalness={0.1} />
        </mesh>
      ))}

      {/* Accessibility Wheelchair & Delivery Trolley Ramp (Left of Stairs) + Stainless Handrails */}
      <group position={[-3.95,-0.11,14.91]}>
        <mesh rotation={[0,0,0.045]} receiveShadow>
          <boxGeometry args={[3.15,0.08,1.34]}/>
          <meshStandardMaterial color="#a4b4c4" roughness={0.55}/>
        </mesh>
        {[-0.645,0.645].map(z=><group key={z} position={[0,0,z]}>
          <mesh rotation={[0,0,0.045]} position={[0,0.74,0]}>
            <boxGeometry args={[3.15,0.045,0.045]}/>
            <meshStandardMaterial color="#94a3b8" metalness={0.6}/>
          </mesh>
          {[-1.48,0,1.48].map(x=><mesh key={x} position={[x,0.385+x*0.045,0]}>
            <cylinderGeometry args={[0.023,0.023,0.71,10]}/>
            <meshStandardMaterial color="#94a3b8" metalness={0.6}/>
          </mesh>)}
        </group>)}
      </group>

      {/* Luxury Granite Forecourt Walkway Carpet leading straight from Sidewalk to Portal */}
      <mesh position={[0, sy + 0.006, 20.19]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[6.2, 6.16]} />
        <meshStandardMaterial color="#475569" roughness={0.38} metalness={0.12} />
      </mesh>
      {[-3.06,3.06].map(x=>(
        <mesh key={x} position={[x,sy+0.011,20.19]} rotation={[-Math.PI/2,0,0]}>
          <planeGeometry args={[0.06,6.16]}/>
          <meshStandardMaterial color="#8da8b9" roughness={0.4}/>
        </mesh>
      ))}
      {/* Left & Right Granite Forecourt Terraces */}
      {[-12.2, 12.2].map((fx) => (
        <mesh key={fx} position={[fx, sy + 0.004, 18.8]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[16.5, 7.8]} />
          <meshStandardMaterial color="#94A3B8" roughness={0.5} />
        </mesh>
      ))}

      {/* Modern Architectural Campus Entry Gate Pillars & Illuminated Company Plaque at Z = 22.8 */}
      <group position={[0, sy, 22.8]}>
        {[-3.6, 3.6].map((gx) => (
          <group key={gx} position={[gx, 0, 0]}>
            <mesh position={[0, 1.45, 0]} castShadow>
              <boxGeometry args={[0.72, 2.9, 0.72]} />
              <meshStandardMaterial color="#17263B" roughness={0.32} metalness={0.5} />
            </mesh>
            <mesh position={[0, 1.45, 0.37]}>
              <boxGeometry args={[0.08, 2.5, 0.04]} />
              <meshStandardMaterial
                color="#06B6D4"
                emissive="#06B6D4"
                emissiveIntensity={lightsOn ? 2.0 : 0.7}
              />
            </mesh>
            {/* Gate Security CCTV Camera */}
            <mesh position={[gx > 0 ? -0.35 : 0.35, 2.65, 0.25]}>
              <boxGeometry args={[0.18, 0.14, 0.28]} />
              <meshStandardMaterial color="#F8FAFC" roughness={0.3} />
            </mesh>
          </group>
        ))}
        {/* Right Pillar Company Monument Sign */}
        <group position={[6.4, 1.05, 0]}>
          <mesh position={[0,-0.86,0]} castShadow>
            <boxGeometry args={[4.32,0.38,0.48]}/>
            <meshStandardMaterial color="#334155" roughness={0.6}/>
          </mesh>
          <mesh castShadow>
            <boxGeometry args={[4.4, 1.35, 0.28]} />
            <meshStandardMaterial color="#0F172A" metalness={0.6} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0, 0.15]}>
            <planeGeometry args={[4.2, 1.1]} />
            <meshBasicMaterial map={gateSignTex} />
          </mesh>
        </group>
      </group>

      {/* 3 Ceremonial Corporate Flagpoles on West Forecourt */}
      <group position={[-10.5, sy, 19.5]}>
        {[-1.6, 0, 1.6].map((fx, idx) => (
          <group key={idx} position={[fx, 0, 0]}>
            <mesh position={[0, 3.2, 0]} castShadow>
              <cylinderGeometry args={[0.035, 0.06, 6.4, 8]} />
              <meshStandardMaterial color="#E2E8F0" metalness={0.85} roughness={0.2} />
            </mesh>
            <mesh position={[0.52, 5.85, 0]}>
              <planeGeometry args={[1.0, 0.62]} />
              <meshStandardMaterial
                color={idx === 0 ? '#DC2626' : idx === 1 ? '#2563EB' : '#06B6D4'}
                side={THREE.DoubleSide}
                roughness={0.6}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Forecourt Landscape Planters, Garden Bollard Lights & Drop-Off Zone */}
      {[-4.2, 4.2].map((bx) =>
        [17.2, 20.4].map((bz) => (
          <group key={`${bx}-${bz}`} position={[bx, sy, bz]}>
            <mesh position={[0, 0.42, 0]}>
              <cylinderGeometry args={[0.08, 0.1, 0.84, 10]} />
              <meshStandardMaterial color="#1E293B" metalness={0.65} />
            </mesh>
            <mesh position={[0, 0.78, 0]}>
              <cylinderGeometry args={[0.085, 0.085, 0.14, 10]} />
              <meshStandardMaterial
                color="#FDE68A"
                emissive="#FDE047"
                emissiveIntensity={lightsOn ? 2.2 : 0.4}
              />
            </mesh>
          </group>
        )),
      )}
    </group>
  );
}
