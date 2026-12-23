import { describe, it, expect } from 'vitest';
import { stations, deskCodes, deskFor, meetingChairs } from '../shared/officeStations';
import { findOfficePath, clearWalk, type Point } from '../src/three/navigation/pathfinding';
import { ROOM_SPECS } from '../src/three/config/officeLayout';
import type { DepartmentId } from '../shared/types';

function route(start:Point,room:DepartmentId|'EXIT',end:Point) {
  const path=findOfficePath(...start,room,end);
  expect(path.at(-1),JSON.stringify({start,room,end})).toEqual(end);
  let last=start;
  for (const next of path) {
    if (!clearWalk(last,next)) throw new Error(JSON.stringify({last,next}));
    last=next;
  }
}
describe('Office circulation',()=>{
  it('matches seats to their desk and screen direction',()=>{
    expect(Object.keys(stations)).toHaveLength(30);
    for (const code of deskCodes) {
      const s=stations[code], d=deskFor(code);
      expect(d.x + Math.sin(d.yaw)*0.64).toBeCloseTo(s.seatX);
      expect(d.z + Math.cos(d.yaw)*0.64).toBeCloseTo(s.seatZ);
      expect(Math.cos(d.yaw-s.seatRotY)).toBeCloseTo(-1);
    }
  });
  it('blocks shortcuts through the reception counter, partitions, meeting table and display islands',()=>{
    for(const [a,b] of [[[0,4],[0,0]],[[-14,-2],[-14,3]],[[4.28,-11.52],[7.22,-11.52]],[[15.4,6],[15.4,10]]] as [Point,Point][])
      expect(clearWalk(a,b)).toBe(false);
  });
  for(const room of ROOM_SPECS) it('connects entrance to '+room.id,()=>{
    route([0,14.8],room.id,[room.customerSpot[0],room.customerSpot[2]]);
  });
  for(const [code,s] of Object.entries(stations)) it('connects '+code+' with exit, meeting and return',()=>{
    const seat:Point=[s.seatX,s.seatZ];
    route(seat,'EXIT',[0,14.8]);
    for(const c of meetingChairs) {
      route(seat,'ROOM_MEETING',[c.x,c.z]);
      route([c.x,c.z],s.departmentId,seat);
    }
  });
});