import {HALF_DEPTH, HALF_WIDTH, ROOF_WIDTH, ROOF_DEPTH, WALL_TOP, SOFFIT, ROOF_TOP, PANEL, panelY, showRoof} from '@/three/config/roof';
import { drawSignLine } from '../../city/signText';
import React from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { TIME_OF_DAY_PRESETS } from '../../city/CityConfig';
import { useOffice3DStore } from '@/stores/useOffice3DStore';

function makeFacadeBannerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 1024, 0);
    grad.addColorStop(0, '#091426');
    grad.addColorStop(0.5, '#13294B');
    grad.addColorStop(1, '#091426');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 192);

    ctx.strokeStyle = '#06B6D4';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 1008, 176);

    drawSignLine(ctx, 'TECHPC OFFICE & PC SHOWROOM', 82, 54, '#FFFFFF', 32);
    drawSignLine(ctx, 'GAMING • AI WORKSTATION • ENTERPRISE SOLUTIONS • BẢO HÀNH CHÍNH HÃNG', 144, 28, '#38BDF8', 32);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeShowroomLedScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const bg = ctx.createLinearGradient(0, 0, 512, 256);
    bg.addColorStop(0, '#050E1F');
    bg.addColorStop(1, '#1E3A8A');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 5;
    ctx.strokeRect(10, 10, 492, 236);

    ctx.fillStyle = '#06B6D4';
    ctx.font = 'bold 26px "Be Vietnam Pro", Inter, sans-serif';
    ctx.fillText('GEFORCE RTX 50-SERIES', 24, 58);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 36px "Be Vietnam Pro", Inter, sans-serif';
    ctx.fillText('TECHPC TITAN AI', 24, 112, 306);

    ctx.fillStyle = '#BAE6FD';
    ctx.font = '20px "Be Vietnam Pro", Inter, sans-serif';
    ctx.fillText('Trải nghiệm trực tiếp tại Showroom →', 24, 210, 464);

    // Stylized glowing triple-fan GPU ring
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = i === 1 ? '#38BDF8' : '#8B5CF6';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(405 + (i - 1) * 44, 134, 20, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function PremiumExterior() {
  const roofMode = useOffice3DStore((s) => s.roofMode);
  const cameraMode = useOffice3DStore((s) => s.cameraMode);
  const timeOfDay = useOffice3DStore((s) => s.timeOfDay);


  const lightsOn = TIME_OF_DAY_PRESETS[timeOfDay].streetLightsOn;
  const bannerTex = React.useMemo(() => makeFacadeBannerTexture(), []);
  const ledScreenTex = React.useMemo(() => makeShowroomLedScreenTexture(), []);

  React.useEffect(() => {
    return () => {
      bannerTex.dispose();
      ledScreenTex.dispose();
    };
  }, [bannerTex, ledScreenTex]);

  const roofGroupRef=React.useRef<THREE.Group>(null);
  useFrame(({camera})=>{
    const group=roofGroupRef.current;
    if(!group)return;
    const visible=showRoof(roofMode,cameraMode,camera.position,group.visible);
    group.visible=visible;
    if(useOffice3DStore.getState().roofVisible!==visible){
      useOffice3DStore.setState({roofVisible:visible});
    }
  });

  return (
    <group ref={roofGroupRef} visible={false}>
      {/* Front Architectural Canopy & Glowing Cyan LED Fascia at Main Portal (Z = 14.0..15.8) */}
      <group position={[0, 0, HALF_DEPTH+0.1]}>
        {/* Cantilevered Glass & Black Brushed-Aluminum Entrance Canopy */}
        {[-3.86,3.86].map(x=><mesh key={x} position={[x,2.85,0.65]} rotation={[-0.42,0,0]}>
          <boxGeometry args={[0.09,0.09,1.48]}/>
          <meshStandardMaterial color="#4b6175" metalness={0.7} roughness={0.35}/>
        </mesh>)}
        <mesh position={[0, 3.12, 0.95]} castShadow>
          <boxGeometry args={[8.6, 0.16, 2.2]} />
          <meshStandardMaterial color="#87b6ca" transparent opacity={0.48} depthWrite={false} metalness={0.18} roughness={0.22} />
        </mesh>
        <mesh position={[0, 3.02, 2.02]}>
          <boxGeometry args={[8.5, 0.05, 0.07]} />
          <meshStandardMaterial
            color="#06B6D4"
            emissive="#06B6D4"
            emissiveIntensity={lightsOn ? 2.4 : 1.1}
          />
        </mesh>
        {/* Warm Downlights under Canopy */}
        {[-2.8, 0, 2.8].map((cx) => (
          <mesh key={cx} position={[cx, 3.03, 0.95]} rotation={[Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.16, 12]} />
            <meshBasicMaterial color="#FEF08A" />
          </mesh>
        ))}

        {/* 3D Illuminated TECHPC OFFICE & PC SHOWROOM Facade Sign */}
        <group position={[0, 3.92, ROOF_DEPTH/2-HALF_DEPTH+0.035]}>
          <mesh castShadow>
            <boxGeometry args={[11.6, 1.38, 0.28]} />
            <meshStandardMaterial color="#0D1A2E" metalness={0.65} roughness={0.3} />
          </mesh>
          {/* 3D Glowing TechPC Isometric Shield Cube */}
          <mesh position={[-5.1, 0, 0.2]}>
            <boxGeometry args={[0.62, 0.62, 0.18]} />
            <meshStandardMaterial color="#06B6D4" emissive="#0EA5E9" emissiveIntensity={1.6} />
          </mesh>
          <mesh position={[0.35, 0, 0.16]}>
            <planeGeometry args={[10.2, 1.18]} />
            <meshBasicMaterial map={bannerTex} />
          </mesh>
        </group>

        {/* Outdoor Showroom LED Advertising Video Wall (Right Wing, outside Showroom PC) */}
        <group position={[12.4, 1.86, 0.015]}>
          <mesh castShadow>
            <boxGeometry args={[5.4, 2.35, 0.2]} />
            <meshStandardMaterial color="#0F172A" metalness={0.7} roughness={0.28} />
          </mesh>
          <mesh position={[0, 0, 0.12]}>
            <planeGeometry args={[5.1, 2.08]} />
            <meshBasicMaterial map={ledScreenTex} />
          </mesh>
        </group>

        {/* Left Wing Gaming & Enterprise Workstation Promo Lightbox */}
        <group position={[-12.4, 1.98, 0.015]}>
          <mesh castShadow>
            <boxGeometry args={[4.6, 2.1, 0.18]} />
            <meshStandardMaterial color="#0F172A" metalness={0.7} roughness={0.28} />
          </mesh>
          <mesh position={[0, 0, 0.11]}>
            <planeGeometry args={[4.3, 1.85]} />
            <meshBasicMaterial map={ledScreenTex} />
          </mesh>
        </group>
      </group>

      {/* The ceiling bears on both the glazed and opaque walls. The cutaway
          switches visibility without moving the roof off its supports. */}
      <group>
        <mesh position={[0,(WALL_TOP+SOFFIT)/2,0]} receiveShadow>
          <boxGeometry args={[2*HALF_WIDTH+0.44,SOFFIT-WALL_TOP,2*HALF_DEPTH+0.44]}/>
          <meshStandardMaterial color="#394858" roughness={0.66}/>
        </mesh>
        <mesh position={[0,(SOFFIT+ROOF_TOP)/2,0]} castShadow receiveShadow>
          <boxGeometry args={[ROOF_WIDTH,ROOF_TOP-SOFFIT,ROOF_DEPTH]}/>
          <meshStandardMaterial color="#1E293B" roughness={0.62} metalness={0.25}/>
        </mesh>
        {[-1,1].map(side=>(
          <React.Fragment key={side}>
            <mesh position={[0,ROOF_TOP-0.105,side*(ROOF_DEPTH/2+0.008)]}>
              <boxGeometry args={[ROOF_WIDTH+0.04,0.045,0.024]}/>
              <meshStandardMaterial color="#22B4CC" emissive="#06B6D4" emissiveIntensity={lightsOn?1.65:0.45}/>
            </mesh>
            <mesh position={[side*(ROOF_WIDTH/2+0.008),ROOF_TOP-0.105,0]}>
              <boxGeometry args={[0.024,0.045,ROOF_DEPTH-0.008]}/>
              <meshStandardMaterial color="#22B4CC" emissive="#06B6D4" emissiveIntensity={lightsOn?1.65:0.45}/>
            </mesh>
          </React.Fragment>
        ))}

        {/* The low edges clear the deck. Each row sits on two mounting rails. */}
        {[-9,-4,1,6].map(z=>(
          <group key={z} position={[0,0,z]}>
            {[-0.76,0.76].map(offset=>{
              const height=panelY-ROOF_TOP-Math.tan(PANEL.tilt)*offset-PANEL.thickness/(2*Math.cos(PANEL.tilt));
              return <mesh key={offset} position={[-10,ROOF_TOP+height/2,offset]}>
                <boxGeometry args={[13.28,height,0.085]}/>
                <meshStandardMaterial color="#526277" metalness={0.5} roughness={0.42}/>
              </mesh>;
            })}
            {[-15,-10,-5].map(x=>(
              <mesh key={x} position={[x,panelY,0]} rotation={[PANEL.tilt,0,0]} castShadow>
                <boxGeometry args={[3.6,PANEL.thickness,PANEL.depth]}/>
                <meshStandardMaterial color="#1E3A8A" metalness={0.75} roughness={0.24}/>
              </mesh>
            ))}
          </group>
        ))}

        {/* Central VRV HVAC Chiller Units & Ducting on East Roof */}
        {[8, 12.5, 17].map((hx) => (
          <group key={hx} position={[hx, ROOF_TOP+0.55, -7.5]}>
            <mesh castShadow>
              <boxGeometry args={[2.4, 1.1, 1.8]} />
              <meshStandardMaterial color="#94A3B8" metalness={0.5} roughness={0.45} />
            </mesh>
            <mesh position={[0, 0.57, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.62, 14]} />
              <meshStandardMaterial color="#0F172A" roughness={0.6} />
            </mesh>
          </group>
        ))}

        {/* Rooftop Executive Sky Planter Box */}
        <group position={[11.5, ROOF_TOP+0.21, 5.5]}>
          <mesh>
            <boxGeometry args={[7.5, 0.42, 3.2]} />
            <meshStandardMaterial color="#475569" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.24, 0]}>
            <boxGeometry args={[7.1, 0.15, 2.8]} />
            <meshStandardMaterial color="#15803D" roughness={0.85} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
