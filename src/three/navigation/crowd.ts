import { laneIn, laneOut } from '@/office/city/entranceLayout';
import { isMeetingMerge, meetingRoute, clearWalk, findOfficePath, freePoint, type Point } from './pathfinding';
import { getRoomSpec } from '../config/officeLayout';
import type { DepartmentId } from '@shared/types';

export interface Body {
  code: string;
  x: number;
  z: number;
  visible?: boolean;
  waypoints: Point[];
  waited?: number;
  startDelay?: number;
}
export type Crowd = ReadonlyMap<string, Body>;
export const GAP = 0.66;
export const IN_LANE = laneIn;
export const OUT_LANE = laneOut;

// Parallel entry and exit lanes continue across the whole threshold.
export function enterOffice(room: DepartmentId, target: Point): Point[] {
  const path = findOfficePath(IN_LANE, 12.2, room, target);
  return path.length ? [[IN_LANE, 17.2], [IN_LANE, 12.2], ...path] : [];
}
export function leaveOffice(x: number, z: number): Point[] {
  const path = findOfficePath(x, z, 'EXIT', [OUT_LANE, 12.25]);
  return path.length ? [...path, [OUT_LANE, 15.8]] : [];
}

export function arrivalSpot(index: number): Point {
  const rank = Math.floor(index / 2);
  return index % 2 === 0 ?
    [18.2 + (rank % 5) * 1.24, 18.05 + Math.floor(rank / 5) * 1.02] :
    [-19.2 + (rank % 5) * 1.32, 16.8 + Math.floor(rank / 5) * 0.88];
}
// Finish the handover at the original workstations before the next team leaves.
export function stillReturning(people: Crowd, previous: Set<string>) {
  for (const code of previous) {
    const b=people.get(code);
    if (!b || b.visible===false || !b.waypoints.length) previous.delete(code);
  }
  return previous.size>0;
}

export function breakDelay(index: number, room: DepartmentId) {
  // Sales desks share the near-side access to the lounge. Clear their aisle first.
  return room === 'ROOM_SALES' ? 0 : 2.7+index*0.17;
}
export function checkInSpot(index: number): Point {
  return [1.18 + index % 2 * 0.87, 3.2 + Math.floor(index / 2) * 0.94];
}
export { breakSpot } from '../config/breakAreas';

const squared = (x: number,z: number) => x*x + z*z;
function open(p: Point, others: Body[], gap: number) {
  return others.every(b => squared(p[0]-b.x,p[1]-b.z) >= gap*gap);
}

// Reserve a different waiting position for each visitor, including those still en route.
export function guestSpot(roomId: DepartmentId, code: string, people: Crowd): Point {
  const room = getRoomSpec(roomId);
  const [x,,z] = room.customerSpot;
  const occupied = [...people.values()].filter(b => b.code !== code && b.visible !== false);
  const positions:Partial<Record<DepartmentId,Point[]>>={
    ROOM_QUOTATION:[[-20.45,-1.2],[-17.1,-1.2]],
    ROOM_ACCOUNTING:[[-20,-9.2],[-17.6,-9.2]],
    ROOM_CSKH:[[-15.2,9],[-12,9],[-18.5,9]],
    ROOM_SALES:[[-14,2.45],[-11.65,2.45],[-9.3,2.45]],
    ROOM_SHOWROOM:[[13.4,9.55],[17.4,7.85],[19.5,9.55]],
    ROOM_RECEPTION:[[-0.95,3.35],[0.05,3.35],[-3.3,5.3],[-4.7,5.3],[-5.8,6.5],[-3.3,7.7],[-4.7,7.7],[-5.8,8.9]]
  };
  for(const p of positions[roomId]??[]) {
    if(!freePoint(p) || !open(p,occupied,0.82)) continue;
    if(occupied.some(b=>{const dest=b.waypoints.at(-1);return dest && squared(dest[0]-p[0],dest[1]-p[1])<0.82**2;}))continue;
    return p;
  }
  for (let ring = 0; ring <= 7; ring++) {
    for (let j = -ring; j <= ring; j++) {
      for (let i = -ring; i <= ring; i++) {
        if (Math.max(Math.abs(i),Math.abs(j)) !== ring) continue;
        const p: Point = [x + 0.87*i,z + 0.87*j];
        if (p[0]<room.xMin+0.55 || p[0]>room.xMax-0.55 ||
            p[1]<room.zMin+0.55 || p[1]>room.zMax-0.55) continue;
        if (roomId === 'ROOM_RECEPTION' && (p[1] < 3.1 || p[0] > 0.3)) continue;
        if (!freePoint(p) || !open(p,occupied,0.81)) continue;
        if (room.doorways.some(d => squared(p[0]-d.x,p[1]-d.z)<1.25)) continue;
        if (occupied.some(b => {
          const dest = b.waypoints.at(-1);
          return dest && squared(dest[0]-p[0],dest[1]-p[1]) < 0.81**2;
        })) continue;
        if (clearWalk([x,z],p)) return p;
      }
    }
  }
  return [x,z];
}

// A walker in a queue waits. Only plan a bypass when the obstruction persists.
// The detour must have line of sight to both the walker and a later route point.
function bypass(a: Body, nearby: Body[]) {
  const start: Point = [a.x,a.z];
  const next = a.waypoints[0];
  // At a merge between desks, one of two opposing walkers yields before
  // either reaches the shared corner. Preserve the original route for resuming.
  const opposing = nearby.find(b => {
    const t=b.waypoints[0];
    return t && squared(b.x-a.x,b.z-a.z)<1.06 &&
      (t[0]-b.x)*(next[0]-a.x)+(t[1]-b.z)*(next[1]-a.z)<0;
  });
  if (opposing && a.code>opposing.code) {
    const away=Math.atan2(a.z-opposing.z,a.x-opposing.x);
    for (const angle of [away,away+0.65,away-0.65]) {
      const retreat:Point=[a.x+0.52*Math.cos(angle),a.z+0.52*Math.sin(angle)];
      if (!clearWalk(start,retreat) || !clearWalk(retreat,next) || !canPass(start,retreat,nearby)) continue;
      a.waypoints.unshift(retreat);
      return;
    }
  }
  const heading = Math.atan2(next[1]-a.z,next[0]-a.x);
  const entry=a.waypoints.findIndex(p=>isMeetingMerge(...p));
  if(entry===0)return;
  for (let k=Math.min(3,entry<0?a.waypoints.length-1:entry-1); k>=0; k--) {
    const end = a.waypoints[k];
    if (!open(end,nearby,GAP)) continue;
    for (const radius of [0.88,1.32,1.85,2.4]) {
      for (const turn of [1,-1,2,-2,3,-3,4,-4,5,-5,6,-6]) {
        const angle = heading + turn*Math.PI/8;
        const p: Point = [a.x+Math.cos(angle)*radius,a.z+Math.sin(angle)*radius];
        if (entry>=0 && p[1]<meetingRoute.merge)continue;
        if (!open(p,nearby,GAP+0.04) || !freePoint(p)) continue;
        if (!clearWalk(start,p) || !clearWalk(p,end)) continue;
        if (!canPass(start,p,nearby) || !canPass(p,end,nearby)) continue;
        a.waypoints.splice(0,k,p);
        return;
      }
    }
  }
}

function canPass(from: Point,to: Point,others: Body[]) {
  const dx=to[0]-from[0], dz=to[1]-from[1];
  const length2 = squared(dx,dz);
  if (length2===0) return true;
  return others.every(b => {
    const ox=b.x-from[0], oz=b.z-from[1];
    const t=Math.max(0,Math.min(1,(ox*dx+oz*dz)/length2));
    return t === 0 || squared(ox-t*dx,oz-t*dz) >= GAP*GAP;
  });
}

export type Step = 'wait' | 'walk' | 'arrived';

// Resolve before committing movement, never shove the leader back off a waypoint.
export function advance(a: Body, crowd: Crowd, speed: number, dt: number): Step {
  if (!a.waypoints.length) return 'arrived';
  if ((a.startDelay ?? 0)>0) {
    a.startDelay = Math.max(0,(a.startDelay ?? 0)-dt);
    return 'wait';
  }
  const [tx,tz] = a.waypoints[0];
  // While still at a chair, let the row clear from the door end first.
  if ((tx===meetingRoute.leftAisle || tx===meetingRoute.rightAisle) && a.z===tz && a.z<-9 && a.x!==tx &&
      a.waypoints[1]?.[1]===meetingRoute.turn) {
    for(const b of crowd.values()){
      if(b!==a && b.visible!==false && Math.abs(b.x-tx)<0.9 && b.z>tz && b.z<-8.05 &&
        b.waypoints.some(p=>p[0]===tx && p[1]===meetingRoute.turn))return 'wait';
    }
  }
  const dx=tx-a.x, dz=tz-a.z;
  const distance = Math.hypot(dx,dz);
  // Reserve the merge point before two perpendicular queues can touch.
  if(isMeetingMerge(tx,tz) && distance>GAP && distance<=GAP+0.59){
    for(const b of crowd.values()){
      const next=b.waypoints[0];
      if(b===a || b.visible===false || !next || next[0]!==tx || next[1]!==tz)continue;
      const other=Math.hypot(tx-b.x,tz-b.z);
      if(other<distance || (other===distance && b.code<a.code))return 'wait';
    }
  }
  const step = Math.min(distance, speed*dt, 0.29);
  const ratio = distance ? step/distance : 1;
  const dest: Point = step===distance ? [tx,tz] : [a.x+dx*ratio,a.z+dz*ratio];
  const nearby: Body[] = [];
  for (const b of crowd.values()) {
    if (b.code !== a.code && b.visible !== false && squared(a.x-b.x,a.z-b.z)<3.5**2) nearby.push(b);
  }
  if (!canPass([a.x,a.z],dest,nearby)) {
    a.waited = (a.waited ?? 0)+dt;
    if (a.waited>0.46) {
      a.waited=0;
      const end=a.waypoints.at(-1)!;
      if (a.z<14 && end[1]<14 && Math.abs(a.x)<22 && Math.abs(end[0])<22 &&
          nearby.some(b=>!b.waypoints.length && !canPass([a.x,a.z],dest,[b]))) {
        // Visitors may occupy an aisle for the full duration of a case.
        // Replan the whole indoor trip, including the final approach to the desk.
        const fixed=[...crowd.values()].filter(b=>b.code!==a.code && b.visible!==false && !b.waypoints.length);
        const path=findOfficePath(a.x,a.z,'EXIT',end,(p,q)=>canPass(p,q,fixed));
        if (path.length) {
          a.waypoints.splice(0,a.waypoints.length,...path);
          return 'wait';
        }
      }
      // Stay in the assigned lane when the person ahead is turning into
      // the aisle. A bypass here could cut across the second queue.
      if (a.x>2 && a.x<9.5 && a.z<-5.4 && nearby.some(b=>{
        const next=b.waypoints[0];
        return next && !canPass([a.x,a.z],dest,[b]) &&
          (next[0]-b.x)*dx+(next[1]-b.z)*dz>=-1e-6;
      }))return 'wait';
      bypass(a,nearby);
    }
    return 'wait';
  }
  a.waited=0;
  [a.x,a.z]=dest;
  if (step===distance) a.waypoints.shift();
  return a.waypoints.length ? 'walk' : 'arrived';
}
