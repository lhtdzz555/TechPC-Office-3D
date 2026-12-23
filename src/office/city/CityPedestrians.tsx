import {motionScale} from '../simulation/motion';
import React from 'react';
import { useFrame } from '@react-three/fiber';
import { QUALITY_BUDGETS } from './CityConfig';
import { globalPedestrianManager } from '../simulation/pedestrianManager';
import { globalTrafficManager } from '../simulation/trafficManager';
import { PedestrianModel } from '../components/scene/PedestrianModel';
import { useOffice3DStore } from '@/stores/useOffice3DStore';

export function CityPedestrians() {
  const showCity = useOffice3DStore((s) => s.showCity);
  const showPedestrians = useOffice3DStore((s) => s.showPedestrians);
  const tick=useOffice3DStore(s=>s.stepTickNonce);
  const lastTick=React.useRef(tick);
  const autoSim = useOffice3DStore((s) => s.autoSim);
  const simSpeed = useOffice3DStore((s) => s.simSpeed);
  const quality = useOffice3DStore((s) => s.quality);
  const weather = useOffice3DStore((s) => s.weather);
  const weatherEnabled = useOffice3DStore((s) => s.weatherEnabled);

  const raining =
    weatherEnabled && (weather === 'LIGHT_RAIN' || weather === 'HEAVY_RAIN');
  const poolRef = React.useRef(globalPedestrianManager.pool);
  const targetCount = QUALITY_BUDGETS[quality].maxPedestrians;

  useFrame((_, delta) => {
    const singleStep=lastTick.current!==tick;
    lastTick.current=tick;
    if ((!autoSim && !singleStep) || document.hidden) return;
    const dt = (singleStep?0.05:Math.min(delta, 0.05)) * motionScale(simSpeed);
    for(let i=0;i<(singleStep?16:1);i++) {
      globalPedestrianManager.step(dt, {
        enabled: showCity && showPedestrians,
        targetCount,
        signalEW: globalTrafficManager.signalEW,
        raining,
      });
    }
  });

  if (!showCity || !showPedestrians) return null;

  return (
    <group>
      {globalPedestrianManager.pool.map((p, idx) => (
        <PedestrianModel
          key={p.id}
          slotIndex={idx}
          poolRef={poolRef}
          raining={raining}
        />
      ))}
    </group>
  );
}
