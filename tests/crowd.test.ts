import { createInitialCustomerJourney, stepCustomerJourney } from '../src/office/simulation/customerJourney';
import type { CustomerProfile } from '../shared/types';
import { describe, it, expect, vi } from 'vitest';
import { stations, meetingChairs } from '../shared/officeStations';
import { findOfficePath, type Point, freePoint } from '../src/three/navigation/pathfinding';
import { advance, arrivalSpot, breakDelay, breakSpot, checkInSpot, enterOffice, leaveOffice, guestSpot, stillReturning, GAP, type Body } from '../src/three/navigation/crowd';

function staff() {
  return new Map<string,Body>(Object.entries(stations).map(([code,s]) => [code,{
    code,x:s.seatX,z:s.seatZ,waypoints:[],
  }]));
}

function run(map:Map<string,Body>,speed=2.25,dt=0.05,depart=false) {
  const people = [...map.values()];
  for(let tick=0;tick<80/dt;tick++) {
    for(const b of people) {
      if(b.waypoints.length && advance(b,map,speed,dt) === "arrived" && depart) b.visible=false;
    }
    for(let i=0;i<people.length;i++) {
      const a=people[i];
      for(let j=i+1;j<people.length;j++) {
        const b=people[j];
        if (a.visible!==false && b.visible!==false && (a.x-b.x)**2+(a.z-b.z)**2 < GAP*GAP-1e-8)
          throw Error('collision at '+tick+': '+a.code+' and '+b.code);
      }
    }
    if(people.every(b=>!b.waypoints.length)) return;
  }
  throw Error('blocked: '+JSON.stringify(people.filter(b=>b.waypoints.length).map(b=>[b.code,+b.x.toFixed(2),+b.z.toFixed(2),b.waypoints[0]])));
}
const leads=[1,2,7,15,17,19,20,23,26,29].map(n=>'NV-'+String(n).padStart(3,'0'));
describe('Simultaneous movement',()=>{
  for (const speed of [2.25,5.85]) it('seats all ten meeting participants and returns them to their desks at '+speed,()=>{
    const map=staff();
    leads.forEach((code,i)=>{
      const a=map.get(code)!, seat=meetingChairs[i];
      a.waypoints=findOfficePath(a.x,a.z,'ROOM_MEETING',[seat.x,seat.z]);
    });
    run(map,speed);
    leads.forEach((code,i)=>{
      const a=map.get(code)!, s=stations[code];
      expect([a.x,a.z]).toEqual([meetingChairs[i].x,meetingChairs[i].z]);
      a.waypoints=findOfficePath(a.x,a.z,s.departmentId,[s.seatX,s.seatZ]);
    });
    run(map,speed);
    for(const a of map.values()) expect([a.x,a.z]).toEqual([stations[a.code].seatX,stations[a.code].seatZ]);
  });
  for(const [speed,dt] of [[2.25,1/60],[4.3,1/30],[5.85,0.05]]) {
    it('releases all employees on closing at '+speed,()=>{
      const map=staff();
      [...map.values()].forEach((a,i)=>{
        a.startDelay=i*0.17;
        a.waypoints=[...leaveOffice(a.x,a.z),[-0.49,17.5],[...arrivalSpot(i)]];
      });
      run(map,speed,dt,true);
    });
    it('handles break and return at '+speed,()=>{
      const map=staff();
      const batch=[...map.values()].filter((_,i)=>i%2===0);
      batch.forEach((a,i)=>{
        a.startDelay=breakDelay(i*2,stations[a.code].departmentId);
        a.waypoints=findOfficePath(a.x,a.z,i%2?'ROOM_LOUNGE':'ROOM_PANTRY',breakSpot(i));
        expect(a.waypoints.length).toBeGreaterThan(0);
      });
      run(map,speed,dt);
      batch.forEach(a=>{
        const s=stations[a.code];
        a.waypoints=findOfficePath(a.x,a.z,s.departmentId,[s.seatX,s.seatZ]);
        expect(a.waypoints.length).toBeGreaterThan(0);
      });
      run(map,speed,dt);
    });
  }
  it('clears all 30 departures through the main door',()=>{
    const map=staff();
    [...map.values()].forEach((a,i)=>{
      const path=leaveOffice(a.x,a.z);
      expect(path.length).toBeGreaterThan(0);
      a.waypoints=[...path,[-0.49,17.5],[(i%2===0?1:-1)*24,17.5+Math.floor(i/2)*0.86]];
    });
    run(map);
  });
  it('allows thirty arrivals from distinct places',()=>{
    const map=staff();
    [...map.values()].forEach((a,i)=>{
      [a.x,a.z]=arrivalSpot(i);
      const s=stations[a.code];
      a.waypoints=enterOffice(s.departmentId,[s.seatX,s.seatZ]);
      expect(a.waypoints.length).toBeGreaterThan(0);
    });
    run(map);
  });
  it('reserves separate customer stations',()=>{
    for(const room of ['ROOM_RECEPTION','ROOM_SHOWROOM','ROOM_SALES','ROOM_CSKH','ROOM_ACCOUNTING','ROOM_WARRANTY','ROOM_QUOTATION'] as const) {
      const map=staff();
      const points:Point[]=[];
      for(let i=0;i<8;i++){
        const target=guestSpot(room,'c'+i,map);
        if(!freePoint(target)||points.some(p=>Math.hypot(p[0]-target[0],p[1]-target[1])<GAP))
          throw Error(room+' '+JSON.stringify(points)+' '+target);
        points.push(target);
        map.set('c'+i,{code:'c'+i,x:i,z:20,waypoints:[target]});
      }
    }
  });
  it('keeps the break and check-in spaces accessible',()=>{
    for(let i=0;i<18;i++){
      const p=breakSpot(i);
      expect(findOfficePath(0,12.2,i%2?'ROOM_LOUNGE':'ROOM_PANTRY',p).at(-1)).toEqual(p);
      if(i<8) expect(freePoint(checkInSpot(i))).toBe(true);
    }
  });
});
it('keeps the doorway open for customers and employees travelling in opposite directions',()=>{
  const map=staff();
  const guests=Array.from({length:8},(_,i)=>{
    const c={code:'KH-'+i,budget:24000000,tier:'STANDARD',segment:i%3===1?'UPGRADE':'GAMING'} as CustomerProfile;
    const j=createInitialCustomerJourney(c,0,true);
    j.z=18.5+i*0.96;
    map.set(c.code,{x:j.x,z:j.z,code:c.code,waypoints:j.waypoints});
    return {c,j};
  });
  const leaving=[...map.values()].filter(a=>a.code.startsWith('NV-'));
  leaving.forEach((a,i)=>{
    a.startDelay=i*0.17;
    a.waypoints=[...leaveOffice(a.x,a.z),[-0.49,17.5],[...arrivalSpot(i)]];
  });
  const random=vi.spyOn(Math,'random').mockReturnValue(0.5);
  try {
    for(let tick=0;tick<6000;tick++) {
      for(const {c,j} of guests) {
        if(j.state==='COMPLETED') continue;
        stepCustomerJourney(j,c,0.05,undefined,map);
        Object.assign(map.get(c.code)!,{x:j.x,z:j.z,visible:j.visible,waypoints:j.waypoints});
      }
      for(const a of leaving) if(a.visible!==false && advance(a,map,2.25,0.05)==='arrived') a.visible=false;
      const active=[...map.values()].filter(a=>a.visible!==false);
      for(let i=0;i<active.length;i++) for(let k=i+1;k<active.length;k++){
        const a=active[i], b=active[k];
        if((a.x-b.x)**2+(a.z-b.z)**2<GAP*GAP-1e-8) throw Error(a.code+' overlaps '+b.code);
      }
      if (!active.length) return;
    }
    throw Error(JSON.stringify(guests.map(({c,j})=>[c.code,j.state,j.x,j.z,j.waypoints[0]]))+
      ' still inside '+leaving.filter(b=>b.visible!==false).map(b=>b.code).join(','));
  } finally {random.mockRestore();}
});

it('lets eight staff check in without sharing a spot and sends each to the assigned desk',()=>{
  const map=staff();
  const arriving=[...map.values()].slice(0,8);
  arriving.forEach((a,i)=>{
    [a.x,a.z]=arrivalSpot(i);
    a.waypoints=enterOffice('ROOM_RECEPTION',checkInSpot(i));
  });
  run(map);
  arriving.forEach((a,i)=>{
    expect([a.x,a.z]).toEqual(checkInSpot(i));
    const s=stations[a.code];
    a.waypoints=findOfficePath(a.x,a.z,s.departmentId,[s.seatX,s.seatZ]);
  });
  run(map);
});

it('separates walkers when they start at identical coordinates',()=>{
  const map=new Map<string,Body>();
  for(let i=0;i<6;i++) {
    const angle=i*Math.PI/3;
    map.set(String(i),{code:String(i),x:0,z:7,waypoints:[[3*Math.cos(angle),7+3*Math.sin(angle)]]});
  }
  for(let tick=0;tick<16;tick++) for(const a of map.values()) advance(a,map,2.25,0.05);
  run(map);
});

it('hands over break areas between two teams',()=>{
  const map=staff();
  const members=[...map.values()];
  for (const turn of [0,1]) {
    members.forEach((a,i)=>{
      const s=stations[a.code], slot=Math.floor(i/2);
      if(i%2===turn) {
        a.startDelay=breakDelay(i,s.departmentId);
        a.waypoints=findOfficePath(a.x,a.z,slot%2?'ROOM_LOUNGE':'ROOM_PANTRY',breakSpot(slot));
      } else if(turn===1) {
        a.waypoints=findOfficePath(a.x,a.z,s.departmentId,[s.seatX,s.seatZ]);
      }
    });
    if (turn===1) {
      const previous=new Set(members.filter((_,i)=>i%2===0).map(a=>a.code));
      for (let t=0;t<1000 && stillReturning(map,previous);t++) {
        members.forEach((a,i)=>{ if (i%2===0) advance(a,map,2.25,0.05); });
      }
      expect(previous.size).toBe(0);
    }
    run(map);
  }
});

describe('Actual staggered meeting schedule',()=>{
  for (const [speed,dt] of [[2.25,1/60],[2.25,0.05],[3.825,1/30],[5.85,0.05]]) {
    it('clears sales and the meeting door at '+speed+' / '+dt,()=>{
      const map=staff();
      for (const outbound of [true,false]) {
        leads.forEach((code,i)=>{
          const a=map.get(code)!, chair=meetingChairs[i], s=stations[code];
          a.startDelay=outbound ? i*0.24 : ((Number(code.slice(3))-1)%10)*0.22;
          a.waypoints=outbound ? findOfficePath(a.x,a.z,'ROOM_MEETING',[chair.x,chair.z]) :
            findOfficePath(a.x,a.z,s.departmentId,[s.seatX,s.seatZ]);
          expect(a.waypoints.length).toBeGreaterThan(0);
        });
        run(map,speed,dt);
        for(const a of map.values()){
          const seat=stations[a.code], chair=meetingChairs[leads.indexOf(a.code)];
          expect([a.x,a.z]).toEqual(outbound && chair ? [chair.x,chair.z] : [seat.seatX,seat.seatZ]);
        }
      }
    });
  }
});

for(const speed of [2.25,3.825,5.85]) it('keeps customer counters accessible during meeting return at '+speed,()=>{
  const map=staff();
  const stages=['SALES_CONSULTING','TECH_COMPAT_CHECK','PENDING_APPROVAL','ASSEMBLY_IN_PROGRESS','PAYMENT_COMPLETED','WARRANTY_RMA','RECEPTION_CHECKIN','ORDER_CONFIRMED'];
  const guests=stages.map((stage,i)=>{
    const c={code:'KH-'+i,budget:24000000,tier:'STANDARD',segment:'GAMING'} as CustomerProfile;
    const j=createInitialCustomerJourney(c,0,true);
    j.z=18.5+i*1.2;
    map.set(c.code,{x:j.x,z:j.z,code:c.code,waypoints:j.waypoints});
    return {c,j,stage};
  });
  const people=[...map.values()];
  for(let tick=0;tick<2400;tick++) {
    if(tick===0 || tick===520) leads.forEach((code,i)=>{
      const a=map.get(code)!, seat=meetingChairs[i], s=stations[code];
      a.startDelay=i*0.24;
      a.waypoints=tick===0?findOfficePath(a.x,a.z,'ROOM_MEETING',[seat.x,seat.z]):findOfficePath(a.x,a.z,s.departmentId,[s.seatX,s.seatZ]);
    });
    for(const {c,j,stage} of guests){
      stepCustomerJourney(j,c,0.05,undefined,map,stage);
      Object.assign(map.get(c.code)!,{x:j.x,z:j.z,visible:j.visible,waypoints:j.waypoints});
    }
    for(const a of people)if(stations[a.code] && a.waypoints.length)advance(a,map,speed,0.05);
    for(let i=0;i<people.length;i++) for(let k=i+1;k<people.length;k++){
      const a=people[i], b=people[k];
      if((a.x-b.x)**2+(a.z-b.z)**2<GAP*GAP-1e-8) throw Error(a.code+' overlaps '+b.code);
    }
  }
  const blocked=people.filter(a=>a.waypoints.length);
  if(blocked.length)throw Error(JSON.stringify(blocked.map(a=>[a.code,a.x,a.z,a.waypoints[0]])));
  for(const a of people)if(stations[a.code])expect([a.x,a.z]).toEqual([stations[a.code].seatX,stations[a.code].seatZ]);
  expect(guests.map(g=>g.j.serviceStop)).toEqual(['ROOM_SALES','ROOM_RECEPTION','ROOM_QUOTATION','ROOM_RECEPTION','ROOM_CSKH','ROOM_WARRANTY','ROOM_RECEPTION','ROOM_SALES']);
});
