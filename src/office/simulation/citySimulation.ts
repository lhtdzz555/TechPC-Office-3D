import {guestLocation} from './visits';
import React from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { globalTrafficManager } from './trafficManager';
import { globalParkingManager } from './parkingManager';
import { globalPedestrianManager } from './pedestrianManager';
import type { CustomerJourneyRuntime } from './customerJourney';
import { useOffice3DStore } from '@/stores/useOffice3DStore';

export function computeLiveCityTelemetry(journeys: Iterable<CustomerJourneyRuntime>) {
  const activeVehiclesList = globalTrafficManager.pool.filter((v) => v.active);
  const activePedestrians = globalPedestrianManager.pool.filter((p) => p.active).length;
  const parkingSummary = globalParkingManager.getSummary();

  let incomingCustomers = 0;
  let insideCustomers = 0;
  let outgoingCustomers = 0;
  const miniCustomers: Array<{ code: string; x: number; z: number; state: string }> = [];

  for (const j of journeys) {
    if (j.visible) miniCustomers.push({ code: j.customerCode, x: j.x, z: j.z, state: j.state });
    const location = guestLocation(j);
    if (location === 'inside') insideCustomers++;
    if (location === 'incoming') incomingCustomers++;
    if (location === 'outgoing') outgoingCustomers++;
  }

  return {
    activeVehiclesList,
    miniCustomers,
    stats: {
      activeVehicles: activeVehiclesList.length,
      activePedestrians,
      incomingCustomers,
      insideCustomers,
      outgoingCustomers,
      parkedVehicles: parkingSummary.parkedVehicles,
      freeCarSpots: parkingSummary.freeCarSpots,
      totalCarSpots: parkingSummary.totalCarSpots,
      freeMotoSpots: parkingSummary.freeMotoSpots,
      totalMotoSpots: parkingSummary.totalMotoSpots,
      trafficSignalEW: globalTrafficManager.signalEW,
      trafficSignalNS: globalTrafficManager.signalNS,
    },
  };
}

/**
 * Throttled Smart City Telemetry Aggregator (~1.5 Hz)
 * Publishes live traffic, pedestrian, parking & customer metrics to HUD, MiniMap and Dashboard
 * without causing 60fps React re-renders.
 */
export function CityTelemetrySync({
  journeysRef,
}: {
  journeysRef: React.MutableRefObject<Map<string, CustomerJourneyRuntime>>;
}) {
  const updateCityTelemetry = useOffice3DStore((s) => s.updateCityTelemetry);
  const { camera } = useThree();
  const accRef = React.useRef(1);

  useFrame((_, delta) => {
    accRef.current += delta;
    if (accRef.current < 0.7) return;
    accRef.current = 0;

    const { activeVehiclesList, miniCustomers, stats } = computeLiveCityTelemetry(
      journeysRef.current.values(),
    );

    updateCityTelemetry(stats, {
      vehicles: activeVehiclesList.slice(0, 24).map((v) => ({
        id: v.id,
        x: v.x,
        z: v.z,
        kind: v.kind,
        color: v.color,
      })),
      customers: miniCustomers,
      cameraX: camera.position.x,
      cameraZ: camera.position.z,
      targetX: 0,
      targetZ: 0,
    });
  });

  return null;
}
