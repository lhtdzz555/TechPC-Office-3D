import {motionScale} from '../simulation/motion';
import React from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { CITY_COORDS, QUALITY_BUDGETS, TIME_OF_DAY_PRESETS } from './CityConfig';
import { globalTrafficManager } from '../simulation/trafficManager';
import { globalPedestrianManager } from '../simulation/pedestrianManager';
import { VehicleModel } from '../components/scene/VehicleModel';
import type { VehicleInstance } from '../simulation/vehicleController';
import { useOffice3DStore } from '@/stores/useOffice3DStore';

const PooledVehicleNode = React.memo(function PooledVehicleNode({
  slotIndex,
  headlightsOn,
  onSelect,
}: {
  slotIndex: number;
  headlightsOn: boolean;
  onSelect: (id: string) => void;
}) {
  const groupRef = React.useRef<THREE.Group>(null);
  const wheelSpinRef = React.useRef(0);
  const [visualState, setVisualState] = React.useState<{
    kind: VehicleInstance['kind'];
    color: string;
    plate: string;
    parked:boolean;
    braking: boolean;
    blinker: VehicleInstance['blinker'];
    blinkPhase: boolean;
  }>(() => {
    const v = globalTrafficManager.pool[slotIndex];
    return {
      kind: v.kind,
      color: v.color,
      plate: v.plate,
      parked:v.lifecycle==='PARKED_WAITING', braking: v.braking,
      blinker: v.blinker,
      blinkPhase: true,
    };
  });

  const syncAccRef = React.useRef(0);

  useFrame((state, delta) => {
    const v = globalTrafficManager.pool[slotIndex];
    const g = groupRef.current;
    if (!g || !v) return;

    g.visible = v.active;
    if (!v.active) return;

    const surfaceY =
      v.lifecycle === 'PARKED_WAITING' ||
      (v.z < 23.2 && v.x > 23 && v.x < 43)
        ? CITY_COORDS.sidewalkY + 0.015
        : CITY_COORDS.roadY + 0.015;

    g.position.set(v.x, surfaceY, v.z);
    g.rotation.y = v.rotY;
    wheelSpinRef.current = v.wheelSpin;

    // Low-frequency visual sync (4 Hz) for brake lights, blinkers & recycled pool vehicle appearance
    syncAccRef.current += delta;
    if (syncAccRef.current >= 0.22) {
      syncAccRef.current = 0;
      const blinkPhase = Math.floor(state.clock.elapsedTime * 2.6) % 2 === 0;
      if (
        visualState.parked!==(v.lifecycle==='PARKED_WAITING') ||
        visualState.kind !== v.kind ||
        visualState.color !== v.color ||
        visualState.plate !== v.plate ||
        visualState.braking !== v.braking ||
        visualState.blinker !== v.blinker ||
        (v.blinker !== 'NONE' && visualState.blinkPhase !== blinkPhase)
      ) {
        setVisualState({
          kind: v.kind,
          color: v.color,
          plate: v.plate,
          parked:v.lifecycle==='PARKED_WAITING', braking: v.braking,
          blinker: v.blinker,
          blinkPhase,
        });
      }
    }
  });

  return (
    <group
      ref={groupRef}
      onClick={(e) => {
        e.stopPropagation();
        const v = globalTrafficManager.pool[slotIndex];
        if (v?.active) onSelect(v.id);
      }}
    >
      <VehicleModel
        kind={visualState.kind}
        color={visualState.color}
        plateText={visualState.plate}
        rider={!visualState.parked}
        headlightsOn={headlightsOn && !visualState.parked}
        braking={visualState.braking}
        blinker={visualState.blinker}
        blinkPhase={visualState.blinkPhase}
        wheelSpinRef={wheelSpinRef}
      />
    </group>
  );
});

export function CityTraffic() {
  const showCity = useOffice3DStore((s) => s.showCity);
  const showTraffic = useOffice3DStore((s) => s.showTraffic);
  const tick=useOffice3DStore(s=>s.stepTickNonce);
  const lastTick=React.useRef(tick);
  const autoSim = useOffice3DStore((s) => s.autoSim);
  const simSpeed = useOffice3DStore((s) => s.simSpeed);
  const quality = useOffice3DStore((s) => s.quality);
  const timeOfDay = useOffice3DStore((s) => s.timeOfDay);
  const weather = useOffice3DStore((s) => s.weather);
  const weatherEnabled = useOffice3DStore((s) => s.weatherEnabled);
  const trafficDensity = useOffice3DStore((s) => s.trafficDensity);
  const setFollowedVehicle = useOffice3DStore((s) => s.setFollowedVehicle);

  const preset = TIME_OF_DAY_PRESETS[timeOfDay];
  const budget = QUALITY_BUDGETS[quality];
  const rainSlowdown =
    weatherEnabled && (weather === 'LIGHT_RAIN' || weather === 'HEAVY_RAIN');
  const headlightsOn = preset.streetLightsOn || rainSlowdown;

  const targetCount = Math.min(
    globalTrafficManager.pool.length - 22,
    Math.max(3, Math.round(budget.maxVehicles * preset.trafficMultiplier * trafficDensity)),
  );

  useFrame((_, delta) => {
    const singleStep=lastTick.current!==tick;
    lastTick.current=tick;
    if ((!autoSim && !singleStep) || document.hidden) return;
    const dt = (singleStep?0.05:Math.min(delta, 0.05)) * motionScale(simSpeed);
    for(let i=0;i<(singleStep?16:1);i++) {
      globalTrafficManager.step(dt, {
        enabled: showCity && showTraffic,
        targetCount,
        rainSlowdown,
        crosswalkOccupiedWest: globalPedestrianManager.crosswalkOccupiedWest,
        crosswalkOccupiedEast: globalPedestrianManager.crosswalkOccupiedEast,
      });
    }
  });

  if (!showCity || !showTraffic) return null;

  return (
    <group>
      {globalTrafficManager.pool.map((slot, idx) => (
        <PooledVehicleNode
          key={slot.id}
          slotIndex={idx}
          headlightsOn={headlightsOn}
          onSelect={(id) => setFollowedVehicle(id)}
        />
      ))}
    </group>
  );
}
