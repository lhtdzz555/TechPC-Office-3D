import type { VehicleKind } from '../components/scene/VehicleModel';

export type VehicleLifecycle =
  | 'INACTIVE'
  | 'CRUISING'
  | 'ENTERING_PARKING'
  | 'PARKED_WAITING'
  | 'EXITING_PARKING'
  | 'DROPPING_OFF';

export interface VehicleInstance {
  id: string;
  active: boolean;
  kind: VehicleKind;
  color: string;
  plate: string;
  x: number;
  z: number;
  rotY: number;
  speed: number;
  maxSpeed: number;
  length: number;
  wheelSpin: number;
  braking: boolean;
  blinker: 'NONE' | 'LEFT' | 'RIGHT';
  lifecycle: VehicleLifecycle;
  laneId: string;
  waypoints: Array<[number, number]>;
  parkingSpotId: string | null;
  linkedCustomerCode: string | null;
  dwellTimer: number;
}

export const VEHICLE_LENGTHS: Record<VehicleKind, number> = {
  SEDAN: 4.6,
  SUV: 4.8,
  HATCHBACK: 4.0,
  EV: 4.6,
  TAXI: 4.5,
  MOTORBIKE: 2.0,
  DELIVERY_TRUCK: 5.6,
  BUS: 8.8,
  TECHPC_VAN: 5.5,
};

export const VEHICLE_MAX_SPEEDS: Record<VehicleKind, number> = {
  SEDAN: 11.5,
  SUV: 10.8,
  HATCHBACK: 11.2,
  EV: 12.2,
  TAXI: 10.5,
  MOTORBIKE: 10.2,
  DELIVERY_TRUCK: 8.8,
  BUS: 8.2,
  TECHPC_VAN: 9.4,
};

export const VEHICLE_PALETTE: Record<VehicleKind, string[]> = {
  SEDAN: ['#F8FAFC', '#1E293B', '#334155', '#1D4ED8', '#991B1B', '#CBD5E1'],
  SUV: ['#0F172A', '#475569', '#F1F5F9', '#1E3A8A', '#065F46'],
  HATCHBACK: ['#38BDF8', '#EF4444', '#F59E0B', '#E2E8F0', '#6366F1'],
  EV: ['#06B6D4', '#F8FAFC', '#0EA5E9', '#14B8A6'],
  TAXI: ['#FACC15', '#EAB308'],
  MOTORBIKE: ['#2563EB', '#DC2626', '#F8FAFC', '#0F172A', '#0D9488'],
  DELIVERY_TRUCK: ['#E2E8F0', '#CBD5E1', '#F59E0B'],
  BUS: ['#0284C7', '#16A34A'],
  TECHPC_VAN: ['#172E54'],
};

const PLATES = [
  '30K-682.19',
  '30H-915.42',
  '29A-504.88',
  '30A-739.10',
  '29H-882.36',
  '30G-441.75',
  '30E-619.08',
  '29C-330.99',
  '30K-128.66',
  '29B1-789.2',
];

export function randomPlate(seed: number): string {
  return PLATES[Math.abs(seed) % PLATES.length];
}

export function stepVehicleKinematics(
  v: VehicleInstance,
  targetSpeed: number,
  dt: number,
) {
  const accel = targetSpeed < v.speed ? 15.0 : 6.8;
  if (v.speed < targetSpeed) {
    v.speed = Math.min(targetSpeed, v.speed + accel * dt);
    v.braking = false;
  } else {
    v.braking = v.speed - targetSpeed > 0.6 || targetSpeed < 0.2;
    v.speed = Math.max(targetSpeed, v.speed - accel * dt);
  }

  if (v.waypoints.length === 0 || v.speed <= 0.001) return;

  const [tx, tz] = v.waypoints[0];
  const dx = tx - v.x;
  const dz = tz - v.z;
  const dist = Math.hypot(dx, dz);

  if (dist < 0.45) {
    v.x = tx;
    v.z = tz;
    v.waypoints.shift();
    return;
  }

  const move = Math.min(dist, v.speed * dt);
  v.x += (dx / dist) * move;
  v.z += (dz / dist) * move;

  const desiredRot = Math.atan2(dx, dz);
  const diff = Math.atan2(Math.sin(desiredRot - v.rotY), Math.cos(desiredRot - v.rotY));
  v.rotY += diff * Math.min(1, dt * 8.5);
  v.wheelSpin += move * 2.6;
}
