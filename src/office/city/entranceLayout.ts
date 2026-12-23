import { CITY_COORDS } from './CityConfig';
import type { Point } from '@/three/navigation/pathfinding';

// Shared by the floor meshes and the actors. Each tread exposes its own top.
export const steps = [
  {top:0,      start:14, end:15.12, width:4.8},
  {top:-0.047, start:14, end:16.14, width:5.3},
  {top:-0.094, start:14, end:17.15, width:5.8},
];
export const thresholdZ=CITY_COORDS.mainEntrance.z;
export const laneIn=0.55;
export const laneOut=-0.55;

export function floorHeight(x:number,z:number){
  if(Math.abs(x)<=22.2 && z>=-14.2 && z<=thresholdZ) return 0.015;
  for(const t of steps){
    if(Math.abs(x)<=t.width/2 && z>=t.start && z<=t.end) return t.top+0.015;
  }
  if(z>=CITY_COORDS.boulevardZMin && z<=CITY_COORDS.boulevardZMax) return CITY_COORDS.roadY+0.015;
  return CITY_COORDS.sidewalkY+0.015;
}

// Approach the opening on the sidewalk, then turn between the pillars.
// Avoid diagonals through the monument, bollards and waiting benches.
export function fromSidewalk():Point[]{
  return [[laneIn,23.75],[laneIn,21.5],[laneIn,17.6],[laneIn,12.2]];
}
export function toSidewalk():Point[]{
  return [[laneOut,21.5],[laneOut,24.05],[-3,24.05],[-4.7,23.65],[-15.8,23.65],[-20,23.55]];
}
export function bayAccess(x:number,z:number):Point {
  // Start at the end of a bay rather than inside the parked vehicle.
  return [x<30 ? (z<6?(x<26?26.6:30.15):30.95) : 35.2,z];
}
export function fromParking(x:number,z:number):Point[]{
  const [lane]=bayAccess(x,z);
  const aisle:Point[]=lane===26.6 ? [[lane,6.55],[30.95,6.55]]:lane===30.15 ? [[lane,6.55],[30.95,6.55]]:[];
  return [...aisle,[z<6 && x<30?30.95:lane,21.05],[14,21.05],[6,19.1],[laneIn,19.1],[laneIn,17.65],[laneIn,12.2]];
}
export function toParking(x:number,z:number):Point[]{
  const [lane]=bayAccess(x,z);
  const aisle:Point[]=z<6 && x<30?[[30.95,20.35],[30.95,6.55],[lane,6.55]]:[[lane,20.35]];
  return [[laneOut,18.05],[6,18.05],[14,20.35],...aisle,[lane,z]];
}
