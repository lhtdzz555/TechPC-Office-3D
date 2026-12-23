import React from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import type { CharacterAnimState, EmployeeAppearance } from '@shared/types';
import { useOffice3DStore } from '@/stores/useOffice3DStore';

export interface LiveActorSnapshot {
  x: number;
  y?: number;
  z: number;
  rotY: number;
  anim: CharacterAnimState;
  visible?: boolean;
  speech?: string | null;
  lookAtYaw?: number;
  bubbleText?: string | null;
  statusTag?: string | null;
}

export interface ActorProps {
  actorCode: string;
  label: string;
  roleSubtitle?: string;
  isCustomer?: boolean;
  appearance: EmployeeAppearance;
  initialPos: [number, number, number];
  initialRotY: number;
  initialAnim: CharacterAnimState;
  liveStatesRef: React.MutableRefObject<Map<string, LiveActorSnapshot>>;
  selected?: boolean;
  onSelect: () => void;
  positionRegistry: React.MutableRefObject<Map<string, THREE.Vector3>>;
}

export const HumanoidActor = React.memo(function HumanoidActor({
  actorCode,
  label,
  roleSubtitle,
  isCustomer = false,
  appearance,
  initialPos,
  initialRotY,
  initialAnim,
  liveStatesRef,
  selected = false,
  onSelect,
  positionRegistry,
}: ActorProps) {
  const rootRef = React.useRef<THREE.Group>(null);
  const bodyRef = React.useRef<THREE.Group>(null);
  const headRef = React.useRef<THREE.Group>(null);
  const leftArmRef = React.useRef<THREE.Group>(null);
  const rightArmRef = React.useRef<THREE.Group>(null);
  const leftLegRef = React.useRef<THREE.Group>(null);
  const rightLegRef = React.useRef<THREE.Group>(null);
  const leftShinRef = React.useRef<THREE.Group>(null);
  const rightShinRef = React.useRef<THREE.Group>(null);
  const carryBoxRef = React.useRef<THREE.Group>(null);
  const umbrellaRef = React.useRef<THREE.Group>(null);
  const leftElbow = React.useRef<THREE.Group>(null);
  const rightElbow = React.useRef<THREE.Group>(null);
  const phaseRef = React.useRef(Math.random() * Math.PI * 2);

  const showSpeechBubbles = useOffice3DStore((s) => s.showSpeechBubbles);
  const showEmployeeNames = useOffice3DStore((s) => s.showEmployeeNames);
  const showCustomerNames = useOffice3DStore((s) => s.showCustomerNames);
  const roofVisible=useOffice3DStore(s=>s.roofVisible);
  const weather = useOffice3DStore((s) => s.weather);
  const weatherEnabled = useOffice3DStore((s) => s.weatherEnabled);

  const [hovered,setHovered] = React.useState(false);
  const [hudOverlay, setHudOverlay] = React.useState<{
    bubble: string | null;
    tag: string | null;
    compact:boolean;
    visible: boolean;
  }>({ compact:false, bubble: null, tag: null, visible: false });

  const hudSyncAcc = React.useRef(0);
  const isRaining =
    weatherEnabled && (weather === 'LIGHT_RAIN' || weather === 'HEAVY_RAIN');

  React.useEffect(() => {
    const positions = positionRegistry.current;
    return () => { positions.delete(actorCode); };
  }, [actorCode,positionRegistry]);

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.05);
    const live = liveStatesRef.current.get(actorCode);
    const isVisible = !!live && live.visible !== false;
    const root = rootRef.current;
    if (!root) return;

    root.visible = isVisible;
    if (!isVisible) positionRegistry.current.delete(actorCode);
    hudSyncAcc.current += dt;
    if (hudSyncAcc.current >= 0.15 || (!isVisible && hudOverlay.visible)) {
      hudSyncAcc.current = 0;
      const distanceSq = camera.position.distanceToSquared(root.position);
      const compact=distanceSq>26**2 && !hovered && !selected;
      const indoors=Math.abs(root.position.x)<22.1 && Math.abs(root.position.z)<14.2;
      const hiddenByRoof=indoors && roofVisible;
      const showTag=isVisible && !hiddenByRoof && (distanceSq<105**2 || selected || hovered);
      const nextBubble=live?.speech ?? (hovered && live?.lookAtYaw===undefined ? live?.bubbleText??null:null);
      const nextTag = live?.statusTag ?? null;
      if (
        hudOverlay.compact !== compact || hudOverlay.bubble !== nextBubble ||
        hudOverlay.tag !== nextTag ||
        hudOverlay.visible !== showTag
      ) {
        setHudOverlay({ compact, bubble: nextBubble, tag: nextTag, visible: showTag });
      }
    }

    if (!isVisible) return;

    const anim = live?.anim ?? initialAnim;
    const targetX = live?.x ?? initialPos[0];
    const targetY = live?.y ?? initialPos[1] ?? 0.015;
    const targetZ = live?.z ?? initialPos[2];
    const targetRotY = live?.rotY ?? initialRotY;

    // Lock foot swing to distance travelled, including carrying and waiting in line.
    const stride=Math.min(0.29,Math.hypot(targetX-root.position.x,targetZ-root.position.z));
    if(anim==='Walk' || anim==='Carry')phaseRef.current+=stride*5.1;
    else if(useOffice3DStore.getState().autoSim)phaseRef.current+=dt*(anim==='Work'?6:2.8);
    const t = phaseRef.current;

    const body = bodyRef.current;
    const head = headRef.current;
    const lArm = leftArmRef.current;
    const rArm = rightArmRef.current;
    const lLeg = leftLegRef.current;
    const rLeg = rightLegRef.current;
    const lShin = leftShinRef.current;
    const rShin = rightShinRef.current;

    if (!body || !head || !lArm || !rArm || !lLeg || !rLeg || !lShin || !rShin) return;

    const isSeated = anim === 'Sit' || anim === 'Work';
    const umbrella = isRaining && targetZ > 14.4 && anim !== 'Carry';
    if (carryBoxRef.current) {
      carryBoxRef.current.visible = anim === 'Carry';
    }
    const isOutdoors = targetZ > 14.4 || targetX > 22.5 || targetX < -22.5;
    if (umbrellaRef.current) {
      umbrellaRef.current.visible = isRaining && isOutdoors && anim !== 'Carry';
    }

    // Motion already advances every frame. A second interpolation cuts corners,
    // pulls separated walkers together, and sweeps restored actors across the scene.
    root.position.set(targetX,targetY,targetZ);

    const currentRot = root.rotation.y;
    const diff = Math.atan2(Math.sin(targetRotY - currentRot), Math.cos(targetRotY - currentRot));
    root.rotation.y = currentRot + diff * Math.min(1, dt * 10);

    positionRegistry.current.set(actorCode, root.position);

    const targetPelvisY = isSeated ? 0.565 : 0.945 + (anim === 'Walk' ? Math.abs(Math.sin(t)) * 0.035 : 0);
    body.position.y = THREE.MathUtils.lerp(body.position.y, targetPelvisY, 1 - Math.exp(-18*dt));

    head.rotation.set(0,0,0);
    const bend = anim === 'Work' ? -1.03 : isSeated ? -0.78 : anim === 'Carry' ? -1.06 :
      anim === 'Talk' || anim === 'Interact' ? -0.72 : -0.14;
    if (leftElbow.current) leftElbow.current.rotation.x = bend;
    if (rightElbow.current) rightElbow.current.rotation.x = umbrella ? -1.32 : bend;
    if (isSeated) {
      lLeg.rotation.x = -Math.PI / 2;
      rLeg.rotation.x = -Math.PI / 2;
      lShin.rotation.x = Math.PI / 2;
      rShin.rotation.x = Math.PI / 2;
      if (anim === 'Work') {
        lArm.rotation.x = -0.72 + Math.sin(t * 2.2) * 0.024;
        rArm.rotation.x = -0.72 + Math.cos(t * 2.2) * 0.024;
        head.rotation.x = 0.14 + Math.sin(t * 0.4) * 0.03;
        head.rotation.y = Math.sin(t * 0.35) * 0.06;
      } else {
        lArm.rotation.x = -0.45;
        rArm.rotation.x = -0.45;
        head.rotation.x = 0.05;
        head.rotation.y = Math.sin(t * 0.5) * 0.12;
      }
    } else if (anim === 'Walk') {
      const swing = Math.sin(t) * 0.55;
      lLeg.rotation.x = swing;
      rLeg.rotation.x = -swing;
      lShin.rotation.x = Math.max(0, -swing * 0.4);
      rShin.rotation.x = Math.max(0, swing * 0.4);
      lArm.rotation.x = -swing * 0.75;
      rArm.rotation.x = isRaining && isOutdoors ? -0.95 : swing * 0.75;
      head.rotation.x = 0;
      head.rotation.y = 0;
    } else if (anim === 'Carry') {
      const swing = stride>0 ? Math.sin(t) * 0.45 : 0;
      lLeg.rotation.x = swing;
      rLeg.rotation.x = -swing;
      lShin.rotation.x = 0;
      rShin.rotation.x = 0;
      lArm.rotation.x = -0.36;
      rArm.rotation.x = -0.36;
      head.rotation.x = 0;
    } else if (anim === 'Talk') {
      lLeg.rotation.x = 0;
      rLeg.rotation.x = 0;
      lShin.rotation.x = 0;
      rShin.rotation.x = 0;
      lArm.rotation.x = -0.5 + Math.sin(t * 1.4) * 0.25;
      rArm.rotation.x = -0.6 + Math.cos(t * 1.6) * 0.28;
      head.rotation.y = Math.sin(t * 0.9) * 0.15;
    } else if (anim === 'Interact') {
      lLeg.rotation.x = 0;
      rLeg.rotation.x = 0;
      lShin.rotation.x = 0;
      rShin.rotation.x = 0;
      lArm.rotation.x = -0.35;
      rArm.rotation.x = -1.0 + Math.sin(t * 1.5) * 0.2;
      head.rotation.x = 0.1;
    } else {
      lLeg.rotation.x = 0;
      rLeg.rotation.x = 0;
      lShin.rotation.x = 0;
      rShin.rotation.x = 0;
      lArm.rotation.x = Math.sin(t * 0.5) * 0.04;
      rArm.rotation.x = -Math.sin(t * 0.5) * 0.04;
      head.rotation.x = 0;
      head.rotation.y = Math.sin(t * 0.4) * 0.08;
    }
    if(live.lookAtYaw!==undefined){
      const diff=live.lookAtYaw-targetRotY;
      head.rotation.y=THREE.MathUtils.clamp(Math.atan2(Math.sin(diff),Math.cos(diff)),-0.78,0.78);
      head.rotation.x=(isSeated?-0.1:0.08)+Math.sin(t*2)*0.04;
      if(isSeated && live.speech)rArm.rotation.x=-0.84+Math.sin(t)*0.14;
    }
    if (isRaining && isOutdoors && anim !== 'Carry') {
      rArm.rotation.x = -0.44;
      if (rightElbow.current) rightElbow.current.rotation.x = -1.32;
    }
  });

  const showNameBadge = isCustomer ? showCustomerNames : showEmployeeNames;
  const speaking=showSpeechBubbles && !!hudOverlay.bubble;
  const shortName=hudOverlay.compact && !speaking ? label.split(' ').slice(-2).join(' ') : label;
  const shouldRenderHtml =
    hudOverlay.visible &&
    ((showSpeechBubbles && Boolean(hudOverlay.bubble)) || showNameBadge);

  return (
    <group
      ref={rootRef}
      onPointerOver={e=>{e.stopPropagation();setHovered(true);}}
      onPointerOut={()=>setHovered(false)}
      position={[initialPos[0], initialPos[1] ?? 0.015, initialPos[2]]}
      rotation={[0, initialRotY, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      {selected ? (
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.38, 0.48, 24]} />
          <meshBasicMaterial color={isCustomer ? '#F59E0B' : '#06B6D4'} side={THREE.DoubleSide} />
        </mesh>
      ) : null}

      {/* Overhead Speech Bubble & Character Identity Tag */}
      {shouldRenderHtml ? (
        <Html
          position={[0, 1.89, 0]}
          center
          wrapperClass="actor-caption"
          zIndexRange={speaking?[19,18]:[14, 1]}
          style={{ pointerEvents: 'none' }}
        >
          <div data-office-caption={speaking?5:hovered || selected?4:isCustomer?2:1}
            data-actor={actorCode} title={label} style={{visibility:'hidden'}}
            className={'actor-label '+(isCustomer?'visitor ':'')+(speaking?'speaking':'')}>
            {speaking && <div className="actor-bubble">{hudOverlay.bubble}</div>}
            {showNameBadge && <div className="actor-name">
              <i/>{shortName}
              {hovered && !speaking && <small>{hudOverlay.tag||roleSubtitle}</small>}
            </div>}
          </div>
        </Html>
      ) : null}

      <group ref={bodyRef} position={[0, initialAnim === 'Work' || initialAnim === 'Sit' ? 0.542 : 0.945, 0]}>
        <mesh scale={[1,0.65,0.82]}>
          <sphereGeometry args={[0.159, 12, 8]} />
          <meshStandardMaterial color={appearance.outfitBottom} />
        </mesh>
        <mesh position={[0,0.405,0]} scale={[1,0.49,0.74]}>
          <sphereGeometry args={[0.218,14,8]} />
          <meshStandardMaterial color={appearance.outfitTop} />
        </mesh>
        {/* Tapered Cylindrical Torso + Suit Shirt V-Collar */}
        <mesh position={[0, 0.26, 0]} castShadow>
          <cylinderGeometry args={[0.177, 0.147, 0.49, 12]} />
          <meshStandardMaterial color={appearance.outfitTop} roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.39, 0.168]}>
          <boxGeometry args={[0.11, 0.16, 0.025]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.45} />
        </mesh>
        {/* Neck */}
        <mesh position={[0, 0.5, 0]}>
          <cylinderGeometry args={[0.05, 0.055, 0.08, 8]} />
          <meshStandardMaterial color={appearance.skinTone} roughness={0.6} />
        </mesh>
        {appearance.tieOrAccent ? (
          <mesh position={[0, 0.32, 0.18]}>
            <boxGeometry args={[0.042, 0.24, 0.02]} />
            <meshStandardMaterial color={appearance.tieOrAccent} roughness={0.4} />
          </mesh>
        ) : null}

        {/* Head & Hair */}
        <group ref={headRef} position={[0, 0.63, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.125, 16, 16]} />
            <meshStandardMaterial color={appearance.skinTone} roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.04, -0.015]} castShadow>
            <sphereGeometry args={[0.133, 14, 14, 0, Math.PI * 2, 0, Math.PI * 0.46]} />
            <meshStandardMaterial color={appearance.hairColor} roughness={0.7} />
          </mesh>
          {appearance.hairStyle === 'bun' ? (
            <mesh position={[0, 0.07, -0.14]}>
              <sphereGeometry args={[0.055, 10, 10]} />
              <meshStandardMaterial color={appearance.hairColor} roughness={0.7} />
            </mesh>
          ) : null}
          <mesh position={[0,0.004,-0.07]} scale={[1,1,0.62]}>
            <sphereGeometry args={[0.12,12,10]} />
            <meshStandardMaterial color={appearance.hairColor} />
          </mesh>
          {appearance.hairStyle === 'bob' && <mesh position={[0,-0.035,-0.075]}>
            <cylinderGeometry args={[0.104,0.134,0.18,14,1,true,Math.PI/2,Math.PI]} />
            <meshStandardMaterial color={appearance.hairColor} side={THREE.DoubleSide} />
          </mesh>}
          <mesh position={[0,-0.046,0.115]} scale={[1,0.32,0.33]}>
            <sphereGeometry args={[0.024,8,6]} />
            <meshBasicMaterial color="#994F44" />
          </mesh>
          {/* Eyes */}
          <mesh position={[-0.042, 0.01, 0.115]}>
            <sphereGeometry args={[0.014, 8, 8]} />
            <meshBasicMaterial color="#0F172A" />
          </mesh>
          <mesh position={[0.042, 0.01, 0.115]}>
            <sphereGeometry args={[0.014, 8, 8]} />
            <meshBasicMaterial color="#0F172A" />
          </mesh>
          {appearance.glasses ? (
            <mesh position={[0, 0.012, 0.122]}>
              <boxGeometry args={[0.14, 0.032, 0.02]} />
              <meshStandardMaterial color="#1E293B" metalness={0.7} roughness={0.2} />
            </mesh>
          ) : null}
        </group>

        {[-1,1].map(side => (
          <group key={side} ref={side < 0 ? leftArmRef : rightArmRef} position={[side*0.194,0.425,0]}>
            <mesh position={[0,-0.128,0]} castShadow>
              <capsuleGeometry args={[0.055,0.224,4,8]} />
              <meshStandardMaterial color={appearance.outfitTop} />
            </mesh>
            <group ref={side < 0 ? leftElbow : rightElbow} position={[0,-0.27,0]}>
              <mesh position={[0,-0.114,0]} castShadow>
                <capsuleGeometry args={[0.046,0.19,4,8]} />
                <meshStandardMaterial color={appearance.outfitTop} />
              </mesh>
              <mesh position={[0,-0.264,0]} scale={[1,1.32,1]}>
                <sphereGeometry args={[0.046,8,8]} />
                <meshStandardMaterial color={appearance.skinTone} />
              </mesh>
            </group>
          </group>
        ))}
        <group ref={umbrellaRef} position={[0.194,0.215,0.37]} visible={false}>
          <mesh position={[0,0.4,0]}>
            <cylinderGeometry args={[0.012,0.012,0.88,6]} />
            <meshStandardMaterial color="#E2E8F0" metalness={0.8} />
          </mesh>
          <mesh position={[0,0.84,0]}>
            <coneGeometry args={[0.62,0.22,16]} />
            <meshStandardMaterial color="#1D4ED8" />
          </mesh>
        </group>

        {/* Carried TechPC Box / PC Tower when in 'Carry' state */}
        <group ref={carryBoxRef} position={[0, 0.16, 0.345]} visible={false}>
          <mesh castShadow>
            <boxGeometry args={[0.34, 0.32, 0.32]} />
            <meshStandardMaterial color="#172E54" roughness={0.45} />
          </mesh>
          <mesh position={[0, 0, 0.165]}>
            <planeGeometry args={[0.24, 0.1]} />
            <meshBasicMaterial color="#06B6D4" />
          </mesh>
        </group>

        {[-1,1].map(side => (
          <group key={'leg'+side} ref={side < 0 ? leftLegRef : rightLegRef} position={[side*0.081,0,0]}>
            <mesh position={[0,-0.205,0]} castShadow>
              <capsuleGeometry args={[0.071,0.34,4,8]} />
              <meshStandardMaterial color={appearance.outfitBottom} />
            </mesh>
            <group ref={side < 0 ? leftShinRef : rightShinRef} position={[0,-0.41,0]}>
              <mesh position={[0,-0.217,0]} castShadow>
                <capsuleGeometry args={[0.056,0.385,4,8]} />
                <meshStandardMaterial color={appearance.outfitBottom} />
              </mesh>
              <mesh position={[0,-0.495,0.043]} castShadow>
                <boxGeometry args={[0.115,0.08,0.217]} />
                <meshStandardMaterial color="#111827" roughness={0.4} />
              </mesh>
            </group>
          </group>
        ))}
      </group>
    </group>
  );
});
