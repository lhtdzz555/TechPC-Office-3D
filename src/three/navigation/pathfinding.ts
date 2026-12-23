import { breakSpot } from '../config/breakAreas';
import type { DepartmentId } from '@shared/types';
import { stations, meetingChairs, deskCodes, deskFor } from '@shared/officeStations';
import { getRoomSpec, ROOM_SPECS } from '../config/officeLayout';

export type Point = [number, number];
// Shared world coordinates for the two meeting-room queues and their turning points.
export const meetingRoute={left:5.32,right:6.18,leftAisle:3.46,rightAisle:8.04,merge:-5.35,turn:-8.02};
export function isMeetingMerge(x:number,z:number){
  return z===meetingRoute.merge && (x===meetingRoute.left || x===meetingRoute.right);
}
interface Rect { left: number; right: number; top: number; bottom: number; chair: boolean }
const blocks: Rect[] = [];
function block(x: number, z: number, width: number, depth: number, margin = 0.28, chair = false) {
  blocks.push({left:x-width/2-margin, right:x+width/2+margin,
    top:z-depth/2-margin, bottom:z+depth/2+margin, chair});
}

// Split both sides of each shared wall at the same door. The north end of the lobby is open.
const doors = ROOM_SPECS.flatMap(r => r.doorways);
function wall(horizontal: boolean, fixed: number, start: number, end: number) {
  const span = (a: number, b: number) => {
    if (b <= a) return;
    const mid = (a + b) / 2;
    if (horizontal) block(mid, fixed, b-a, 0.14);
    else block(fixed, mid, 0.14, b-a);
  };
  const openings = doors.filter(d => (horizontal ? d.z : d.x) === fixed)
    .map(d => ({at: horizontal ? d.x : d.z, half: (d.width ?? 1.8)/2}))
    .filter(d => d.at > start && d.at < end).sort((a,b) => a.at-b.at);
  let last = start;
  for (const {at,half} of openings) {
    if (at < last) continue;
    span(last,at-half);
    last = at+half;
  }
  span(last,end);
}
for (const r of ROOM_SPECS) {
  if (r.id !== 'ROOM_RECEPTION') wall(true,r.zMin,r.xMin,r.xMax);
  wall(true,r.zMax,r.xMin,r.xMax);
  wall(false,r.xMin,r.zMin,r.zMax);
  wall(false,r.xMax,r.zMin,r.zMax);
}
wall(false,-22,-7.5,-5);
for (const d of doors) {
  const horizontal = d.orientation === 'N' || d.orientation === 'S';
  const dir = d.x === 5.75 || d.orientation === 'N' || d.orientation === 'W' ? 1 : -1;
  if (d.z === 14) continue;
  for (const side of [-1,1]) {
    const edge = side * ((d.width ?? 1.8)/2 - 0.14);
    if (horizontal) block(d.x+edge, d.z+dir*0.4, 0.21, 0.84);
    else block(d.x+dir*0.4, d.z+edge, 0.84, 0.21);
  }
}
for (const code of deskCodes) {
  const d = deskFor(code);
  const sideways = Math.abs(Math.sin(d.yaw)) > 0.5;
  block(d.x,d.z,sideways ? 0.74 : 1.52,sideways ? 1.52 : 0.74,0.255);
  if (d.guest) block(d.x-0.78*Math.sin(d.yaw),d.z-0.78*Math.cos(d.yaw),0.5,0.5);
}
for (const s of Object.values(stations)) {
  block(s.seatX,s.seatZ,0.5,0.5,0.42,true);
}
for (let i=0; i<18; i++) {
  const [x,z]=breakSpot(i);
  block(x,z,0.02,0.02,0.65,true);
}
for (const c of meetingChairs) block(c.x,c.z,0.5,0.5,0.42,true);

// Fixed footprints in world metres. The back of a chair may be approached only at its own stop.
const furniture: Array<[number,number,number,number]> = [
  [0,-2.05,9.6,1.3],[0,1.85,4.32,1.03],[-5,12.15,4.25,2.65],[-7.25,6.95,0.38,0.38],
  [-3.25,1.7,0.65,0.65],[3.25,1.7,0.65,0.65],[-4.55,-1.1,0.6,0.6],[4.55,-1.1,0.6,0.6],
  [-3.3,13.45,1.45,0.58],[3.3,13.45,1.45,0.58],
  [-20.55,-4.72,2.25,0.42],[-21.2,-0.5,0.68,0.56],[-8.65,5.7,0.65,0.65],
  [-20.25,8.6,1.98,2.45],[-20.9,12.8,0.7,0.7],[-9.2,12.9,1.6,0.56],
  [-11.9,-4.47,6.45,0.8],[-13,-1.55,1.9,1.05],[-10.3,-1.55,1.9,1.05],
  [-18.6,1.85,3.2,0.86],[-18.6,3.15,1.16,1.16],[-21,5.5,0.6,0.6],
  [-19,-13.65,5.4,0.55],[-13.2,-13.7,4,0.42],[-15.2,-13.1,0.67,0.67],
  [-7,-13.7,5.4,0.42],[-8.42,-12.05,0.68,1.55],
  [-7.82,-10.15,0.5,0.5],[-6.18,-10.15,0.5,0.5],[-9.65,-13.1,0.85,0.85],[-4.2,-13.1,0.76,0.76],
  [-0.75,-13.7,3.9,0.42],[-2.75,-9.6,0.74,1.45],
  [-1.35,-10.05,0.5,0.5],[-0.15,-10.05,0.5,0.5],[1.2,-13.1,0.7,0.7],
  [5.75,-10.75,2.15,4.45],[2.8,-13.1,0.7,0.7],[8.42,-13.34,1.4,0.65],
  [18.6,-13.25,4.62,0.86],[21.15,-9.3,0.86,5.6],[17.2,-11.4,1.2,0.65],
  [19.3,-9.5,1.15,0.96],[18.2,-8.5,1.15,0.68],[14.5,0.35,1.35,0.72],
  [12.2,2.15,5.4,0.68],[10.95,3.05,0.6,0.66],[13.45,3.05,0.6,0.66],
  [11.8,5.15,2.83,2.83],[16.5,4.7,3.1,0.62],[9.3,12.8,0.65,0.65],
];
block(-7,-11.4,2.55,1.05,0.21);
block(-0.75,-11.25,2.15,0.95,0.245);
for (const f of furniture) block(...f);
for (const x of [11.4,15.4,19.4]) for (const z of [8,11.2]) block(x,z,1.32,1);

function inside([x,z]: Point,b: Rect) {
  return x>=b.left && x<=b.right && z>=b.top && z<=b.bottom;
}
export function freePoint(p: Point) {
  return !blocks.some(b => inside(p,b));
}

// Segment / expanded rectangle intersection. A seated endpoint can leave its own chair.
export function clearWalk(a: Point,b: Point) {
  const dx=b[0]-a[0], dz=b[1]-a[1];
  for (const r of blocks) {
    if (Math.max(a[0],b[0])<r.left || Math.min(a[0],b[0])>r.right ||
        Math.max(a[1],b[1])<r.top || Math.min(a[1],b[1])>r.bottom) continue;
    if (r.chair && (inside(a,r) || inside(b,r))) continue;
    if (!dx || !dz) return false;
    const x0=(r.left-a[0])/dx, x1=(r.right-a[0])/dx;
    const z0=(r.top-a[1])/dz, z1=(r.bottom-a[1])/dz;
    if (Math.max(Math.min(x0,x1), Math.min(z0,z1),0) <=
        Math.min(Math.max(x0,x1), Math.max(z0,z1),1)) return false;
  }
  return true;
}

const nodes: Point[] = [];
const edges: Array<Array<[number,number]>> = [];
const distance = (a: Point,b: Point) => Math.hypot(b[0]-a[0],b[1]-a[1]);
function buildGraph() {
  if (nodes.length) return;
  const add = (p: Point) => {
    if (Math.abs(p[0])>21.7 || p[1]<-13.7 || p[1]>14.85 || !freePoint(p)) return;
    if (nodes.some(n => distance(n,p)<0.025)) return;
    const i=nodes.length;
    edges.push([]);
    nodes.forEach((n,j) => {
      if (!clearWalk(n,p)) return;
      const d=distance(n,p);
      edges[j].push([i,d]);
      edges[i].push([j,d]);
    });
    nodes.push(p);
  };
  // Aisles behind the two rows of meeting chairs and in front of the meeting table.
  for (const x of [3.42,8.08]) {
    for (const c of meetingChairs) add([x,c.z]);
    add([x,-8.06]);
  }
  for (const door of doors) add([door.x,door.z]);
  for (const r of blocks) {
    for (const x of [r.left-0.045,r.right+0.045])
      for (const z of [r.top-0.045,r.bottom+0.045]) add([x,z]);
  }
}

export function findOfficePath(fromX:number,fromZ:number,targetDept:DepartmentId|'EXIT',finalSpot?:Point,canCross?:(a:Point,b:Point)=>boolean):Point[] {
  const start: Point = [fromX,fromZ];
  const spot = targetDept === 'EXIT' ? [0,0,14.8] : getRoomSpec(targetDept).customerSpot;
  const end: Point = finalSpot ?? [spot[0],spot[2]];
  const pass=(a:Point,b:Point)=>clearWalk(a,b) && (!canCross || canCross(a,b));
  // A shortest path can cross the other queue at the threshold or go around
  // the back of the screen. Each row uses a straight lane, then its own aisle.
  const rowPath=(seat:Point,origin:Point):Point[]|null=>{
    if(!meetingChairs.some(c=>c.x===seat[0] && c.z===seat[1]))return null;
    const left=seat[0]<5.75, lane=left?meetingRoute.left:meetingRoute.right, aisle=left?meetingRoute.leftAisle:meetingRoute.rightAisle;
    const across=left ? origin[0]>5.75 : origin[0]<5.75;
    const wait:Point=across ? [lane,-4.05] : [lane+(left?-1.35:1.35),meetingRoute.merge];
    return [wait,[lane,meetingRoute.merge],[lane,meetingRoute.turn],[aisle,meetingRoute.turn],[aisle,seat[1]],seat];
  };
  const entering=end[1]<-8.5 && (fromZ>=meetingRoute.merge || fromX<2 || fromX>9.5) ? rowPath(end,start):null;
  if(entering && entering.slice(1).every((p,i)=>pass(entering[i],p))){
    const [x,z]=entering[0];
    const approach=route(start,[x,z],pass,canCross);
    if(approach.length)return [...approach,...entering.slice(1)];
  }
  const exiting=fromZ<-8.5 && (end[1]>=meetingRoute.merge || end[0]<2 || end[0]>9.5) ? rowPath(start,end)?.reverse():null;
  if(exiting && exiting.slice(1).every((p,i)=>pass(exiting[i],p))){
    const routeOut=route(exiting[exiting.length-1],end,pass,canCross);
    if(routeOut.length)return [...exiting.slice(1),...routeOut];
  }
  return route(start,end,pass,canCross);
}

function route(start:Point,end:Point,pass:(a:Point,b:Point)=>boolean,canCross?:(a:Point,b:Point)=>boolean):Point[]{
  if (pass(start,end)) return [end];
  buildGraph();
  const scores = nodes.map(p => pass(start,p) ? distance(start,p) : Infinity);
  const done = new Uint8Array(nodes.length);
  const parent = new Int32Array(nodes.length).fill(-1);
  const h = nodes.map(n => distance(n,end));
  while (true) {
    let best=Infinity, i=-1;
    for (let j=0;j<nodes.length;j++) {
      if (!done[j] && scores[j]+h[j]<best) { best=scores[j]+h[j]; i=j; }
    }
    if (i<0) return []; // Never walk through walls on failure.
    if (pass(nodes[i],end)) {
      const out=[end];
      for (let j=i;j!==-1;j=parent[j]) out.unshift(nodes[j]);
      return out;
    }
    done[i]=1;
    for (const [j,cost] of edges[i]) {
      if (scores[i]+cost<scores[j] && (!canCross || canCross(nodes[i],nodes[j]))) { scores[j]=scores[i]+cost; parent[j]=i; }
    }
  }
}
