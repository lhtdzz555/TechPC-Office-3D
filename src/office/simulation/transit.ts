import {CITY_COORDS} from '../city/CityConfig';
import {laneOut,fromSidewalk} from '../city/entranceLayout';
import type {Point} from '@/three/navigation/pathfinding';
import {globalTrafficManager as traffic} from './trafficManager';

type Ride='BUS'|'TAXI';
export function atStop(id:string|null,mode:Ride,owner:string){
  const v=traffic.getVehicleById(id);
  return v && v.kind===mode && v.lifecycle==='DROPPING_OFF' &&
    v.linkedCustomerCode===(mode==='BUS'?'BUS-24':owner) ? v : undefined;
}
export function doorsOpen(id:string|null,mode:Ride,owner:string){
  const v=atStop(id,mode,owner);
  return !!v && !v.waypoints.length && v.speed===0 && v.dwellTimer>0;
}

export const stopX=CITY_COORDS.busStop.x;
export function fromStop(mode:Ride):Point[]{
  if(mode==='TAXI')return [[0.55,25.85],...fromSidewalk()];
  // Use the street side of the shelter, then walk around its billboard.
  return [[stopX+1.2,26.08],[-10.4,26.08],[-9.9,23.72],...fromSidewalk()];
}
export function toStop(mode:Ride,place=0):Point[]{
  const path:Point[]=[[laneOut,21.6],[laneOut,24.2]];
  if(mode==='TAXI')return [...path,[-0.55,25.95]];
  return [...path,[-9.25,24.2],[-10.35,25.73],[stopX-2.1+place*0.9,25.73]];
}
