import React from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useOffice3DStore, type QualityPreset } from '@/stores/useOffice3DStore';
import { createOfficeMaterialLibrary } from './materials/sharedAssets';
import { BuildingShell } from './environment/BuildingShell';
import { ReceptionMonument } from './environment/ReceptionMonument';
import { RoomInteriors } from './environment/RoomInteriors';
import { RoomLabels } from './environment/RoomLabels';
import { LightingRig } from './environment/LightingRig';
import { SimulationDirector } from './characters/SimulationDirector';
import { CityEnvironment } from '@/office/city/CityEnvironment';
import { CityParking } from '@/office/city/CityParking';
import { CityEntrance } from '@/office/city/CityEntrance';
import { CityTraffic } from '@/office/city/CityTraffic';
import { CityPedestrians } from '@/office/city/CityPedestrians';
import { CityWeather } from '@/office/city/CityWeather';
import { PremiumExterior } from '@/office/studio/environment/PremiumExterior';
import { PremiumShowroom } from '@/office/studio/environment/PremiumShowroom';
import { PremiumFurniture } from '@/office/studio/environment/PremiumFurniture';
import { CityCameraRig } from '@/office/components/scene/CityCameraRig';
import {
  CitySpatialAudioController,
  globalSpatialAudio,
} from '@/office/audio/CitySpatialAudio';

function FpsSampler() {
  const frames = React.useRef(0);
  const elapsed = React.useRef(0);
  const setFps = useOffice3DStore((s) => s.setFps);

  useFrame((_, delta) => {
    if (document.hidden) return;
    frames.current += 1;
    elapsed.current += delta;
    if (elapsed.current >= 0.65) {
      setFps(Math.round(frames.current / elapsed.current));
      frames.current = 0;
      elapsed.current = 0;
    }
  });
  return null;
}

function StudioEnvironmentIBL({ dayNight, quality }: { dayNight: 'DAY' | 'NIGHT'; quality: QualityPreset }) {
  const { gl, scene } = useThree();

  React.useEffect(() => {
    if (quality === 'Low') {
      scene.environment = null;
      return;
    }
    const pmrem = new THREE.PMREMGenerator(gl);
    pmrem.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    if ('environmentIntensity' in scene) {
      (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity =
        dayNight === 'DAY' ? 0.45 : 0.25;
    }
    return () => {
      scene.environment = null;
      envRT.dispose();
      roomEnv.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, dayNight, quality]);

  return null;
}

// Drei anchors each badge independently. Cull colliding screen rectangles in
// one read pass, with selected actors first, followed by rooms and then speech.
function CaptionLayout() {
  const elapsed = React.useRef(1);
  useFrame(({gl},delta) => {
    elapsed.current += delta;
    if (elapsed.current < 0.06) return;
    elapsed.current = 0;
    const container = gl.domElement.parentElement?.parentElement;
    if (!container) return;
    const frame=gl.domElement.getBoundingClientRect();
    const items=Array.from(container.querySelectorAll<HTMLElement>('[data-office-caption]')).map(el=>{
      const rect=el.getBoundingClientRect();
      return {el,priority:Number(el.dataset.officeCaption),w:rect.width,h:rect.height,
        x:rect.left-Number(el.dataset.dx||0), y:rect.top-Number(el.dataset.dy||0)};
    }).sort((a,b)=>b.priority-a.priority);
    const used:Array<{left:number;top:number;right:number;bottom:number}>=[];
    for (const panel of document.querySelectorAll('[data-covers-scene]')) used.push(panel.getBoundingClientRect());
    for (const {el,priority,w,h,x,y} of items) {
      let visible=false;
      const anchor=x+w/2;
      if(w && h && anchor>=frame.left && anchor<=frame.right && y+h>=frame.top && y<=frame.bottom){
        const limit=priority>=4?100:priority===3?48:46;
        const dx=Math.round(Math.max(frame.left+4-x,Math.min(0,frame.right-4-x-w)));
        const left=x+dx, right=left+w;
        const base=Math.round(Math.max(frame.top+4-y,Math.min(0,frame.bottom-y-h-4)));
        for(const dy of [base,base-23,base+23,base-46,base+46,base-64,base+66,base-90]){
          if(Math.abs(dy)>limit)continue;
          const top=y+dy,bottom=top+h;
          if(top<frame.top || bottom>frame.bottom || used.some(r=>left<r.right+3 && right>r.left-3 &&
            top<r.bottom+3 && bottom>r.top-3))continue;
          used.push({left,right,top,bottom});
          if(el.dataset.dx!==String(dx) || el.dataset.dy!==String(dy)){
            el.dataset.dx=String(dx);
            el.dataset.dy=String(dy);
            el.style.translate=dx+'px '+dy+'px';
          }
          visible=true;
          break;
        }
      }
      const state=visible?'visible':'hidden';
      if(el.style.visibility!==state)el.style.visibility=state;
    }
  });
  return null;
}

function SceneRoot({ active }: { active: boolean }) {
  const dayNight = useOffice3DStore((s) => s.dayNight);
  const timeOfDay = useOffice3DStore((s) => s.timeOfDay);
  const quality = useOffice3DStore((s) => s.quality);
  const jump=useOffice3DStore(s=>s.timeJumpNonce);
  const showInterior = useOffice3DStore((s) => s.showInterior);
  const { camera } = useThree();

  const materials = React.useMemo(() => createOfficeMaterialLibrary(), []);
  const characterPositionsRef = React.useRef(new Map<string, THREE.Vector3>());

  React.useEffect(() => () => materials.dispose(), [materials]);

  const handleDoorChime = React.useCallback(() => {
    globalSpatialAudio.playDoorChime(camera.position.x, camera.position.y, camera.position.z);
  }, [camera]);

  return (
    <>
      <StudioEnvironmentIBL dayNight={dayNight} quality={quality} />
      <FpsSampler />
      <CitySpatialAudioController />

      {/* Smart City Sky, 28 Towers, 4 Roads, Sidewalks, Trees & Street Lights */}
      <CityEnvironment />
      <CityParking />
      <CityEntrance characterPositionsRef={characterPositionsRef} onDoorChime={handleDoorChime} />
      <PremiumExterior />
      <CityTraffic />
      <CityPedestrians />
      <CityWeather />

      {/* TechPC Headquarters Shell, 16-Department Luxury Interiors & 30 Employees + City Customers */}
      <LightingRig timeOfDay={timeOfDay} quality={quality} />
      <BuildingShell materials={materials} />
      {showInterior ? (
        <>
          <ReceptionMonument materials={materials} />
          <RoomInteriors materials={materials} />
          <PremiumShowroom />
          <PremiumFurniture />
        </>
      ) : null}
      <RoomLabels />
      <SimulationDirector key={jump} active={active} characterPositionsRef={characterPositionsRef} />
      <CityCameraRig characterPositionsRef={characterPositionsRef} />
      <CaptionLayout />
    </>
  );
}

const QUALITY_DPR: Record<QualityPreset, [number, number]> = {
  Low: [0.75, 1.0],
  Balanced: [1.0, 1.35],
  High: [1.0, 1.75],
  Ultra: [1.25, 2.0],
};

export function OfficeCanvas({active=true}:{active?:boolean}) {
  const quality = useOffice3DStore((s) => s.quality);
  const dpr = QUALITY_DPR[quality];

  return (
    <Canvas
      frameloop={active?"always":"never"}
      shadows={quality !== 'Low'}
      dpr={dpr}
      camera={{ position: [0, 33, 29], fov: 39, near: 0.5, far: 480 }}
      gl={{
        antialias: quality !== 'Low',
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.05,
      }}
      style={{ width: '100%', height: '100%', display: 'block' }}
    >
      <SceneRoot active={active} />
    </Canvas>
  );
}
