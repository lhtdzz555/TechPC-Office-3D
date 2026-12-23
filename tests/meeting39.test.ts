import {expect,it} from 'vitest';
import {stations,meetingChairs} from '../shared/officeStations';
import {meetingSeats,meetingDelay,MeetingDiscussion,discussion} from '../src/office/simulation/meeting';
import {advance,type Body,GAP} from '../src/three/navigation/crowd';
import {clearWalk,findOfficePath} from '../src/three/navigation/pathfinding';
import {motionScale} from '../src/office/simulation/motion';
import type {LiveActorSnapshot} from '../src/three/characters/HumanoidActor';

const code=(i:number)=>'NV-'+String(i).padStart(3,'0');
const photo=[1,2,22,23,11].map(code);
const ten=[1,2,7,15,17,19,20,23,26,29].map(code);
function journey(codes:string[],fps:number,multiplier:number){
  const people=new Map<string,Body>(Object.entries(stations).map(([code,s])=>[code,{code,x:s.seatX,z:s.seatZ,waypoints:[]}]));
  const seats=meetingSeats(codes),dt=1/fps,speed=2.25*motionScale(multiplier);
  expect(new Set(seats.values()).size).toBe(codes.length);
  for(const leaving of [false,true]){
    for(const [code,index] of seats){
      const a=people.get(code)!,s=stations[code],chair=meetingChairs[index];
      a.startDelay=meetingDelay(index,leaving);
      a.waypoints=leaving?findOfficePath(a.x,a.z,s.departmentId,[s.seatX,s.seatZ]):
        findOfficePath(a.x,a.z,'ROOM_MEETING',[chair.x,chair.z]);
      expect(a.waypoints.length).toBeGreaterThan(0);
      let p:[number,number]=[a.x,a.z];
      for(const next of a.waypoints){expect(clearWalk(p,next)).toBe(true);p=next;}
    }
    for(let tick=0;tick<30*fps;tick++){
      let moving=false;
      for(const a of people.values()){
        if(!a.waypoints.length)continue;
        moving=true;
        const {x,z}=a;
        advance(a,people,speed,dt);
        if(Math.hypot(x-a.x,z-a.z)>speed*dt+1e-7)throw Error('jump '+a.code);
        for(const b of people.values()){
          if(a!==b && (a.x-b.x)**2+(a.z-b.z)**2<GAP**2-1e-8)throw Error('overlap '+a.code+' '+b.code);
        }
      }
      if(!moving)break;
    }
    for(const [code,a] of people){
      const chair=meetingChairs[seats.get(code)??-1],s=stations[code];
      expect([a.x,a.z],code+' '+(leaving?'exit':'arrival')).toEqual(!leaving&&chair?[chair.x,chair.z]:[s.seatX,s.seatZ]);
    }
  }
}
for(const members of [photo,ten]){
  for(const fps of [20,30,60,90,144,165]){
    it('seats and releases '+members.length+' people at '+fps+' FPS, including fast-forward',()=>{
      for(const speed of [1,5,10,60])journey(members,fps,speed);
    });
  }
}
const team=photo.map(code=>({code,departmentId:stations[code].departmentId}));
const session={code:'MTG-A',chairCode:photo[0],meetingType:'EMERGENCY' as const,agenda:'Xử lý đơn trễ hẹn',title:'Họp khẩn'};
const openCase={code:'PC-TEST',stage:'QA_TESTING',is_overdue:1};
it('uses one seated speaker at a time, directs attention and resets after closing',()=>{
  const talk=new MeetingDiscussion();
  const actors=new Map<string,LiveActorSnapshot & Body & {lifeState:string}>();
  for(const [code,i] of meetingSeats(photo)){
    const {x,z,rotY}=meetingChairs[i];
    actors.set(code,{code,x,z,rotY,anim:'Sit',lifeState:'IN_MEETING',waypoints:[]});
  }
  const last=actors.get(photo[4])!;
  last.anim='Walk';
  expect(talk.step(5,session,team,actors,[openCase])).toBeUndefined();
  last.anim='Sit';
  const heard=new Set<string>(),lines=new Set<string>();
  for(let i=0;i<480;i++){
    for(const a of actors.values()){a.speech=null;a.lookAtYaw=undefined;}
    const t=talk.step(.1,session,team,actors,[openCase]);
    if(!t)continue;
    expect([...actors.values()].filter(a=>a.speech)).toHaveLength(1);
    if(!heard.size)expect(t.speaker).toBe(session.chairCode);
    for(const a of actors.values())expect(Number.isFinite(a.lookAtYaw)).toBe(true);
    heard.add(t.speaker);lines.add(t.text);
  }
  expect(heard).toEqual(new Set(photo));
  expect(lines.has(session.agenda)).toBe(true);
  expect([...lines].some(line=>line.includes('PC-TEST') && line.includes('quá hạn'))).toBe(true);
  expect(talk.step(1,null,[],actors,[])).toBeUndefined();
  expect(talk.step(.6,session,team,actors,[])?.text).toBe(session.agenda);
});
it('keeps payroll speech separate from orders and respects the designated chair',()=>{
  const turns=discussion({...session,agenda:'Chốt công',chairCode:photo[1],meetingType:'HR_PAYROLL'},team,[openCase],0);
  expect(turns[0]).toEqual({speaker:photo[1],text:'Chốt công'});
  expect(turns.some(t=>t.text.includes('PC-TEST'))).toBe(false);
});

it('prioritises a requested dossier and addresses a power supply problem',()=>{
  const turns=discussion({...session,agenda:'Đổi nguồn máy PC-013'},team,[openCase,{...openCase,code:'PC-013'}],0);
  expect(turns[1].text).toContain('PC-013');
  expect(turns.some(t=>t.speaker===code(22) && t.text.includes('đầu cấp điện'))).toBe(true);
  expect(turns.some(t=>t.text.includes('PC-TEST'))).toBe(false);
});

it('returns every attendee to their own station in 180 interrupted meetings',()=>{
  for(const members of [photo,ten,[1,2,8,14,21,29].map(code)])for(const fps of [20,60,144]){
    for(const multiplier of [1,60])for(let sec=1;sec<=10;sec++){
      const people=new Map<string,Body>(Object.entries(stations).map(([code,s])=>[code,{code,x:s.seatX,z:s.seatZ,waypoints:[]}]));
      const seats=meetingSeats(members);
      for(const leaving of [false,true]){
        for(const [code,index] of seats){
          const a=people.get(code)!,s=stations[code],chair=meetingChairs[index];
          a.startDelay=meetingDelay(index,leaving);
          a.waypoints=leaving?findOfficePath(a.x,a.z,s.departmentId,[s.seatX,s.seatZ]):
            findOfficePath(a.x,a.z,'ROOM_MEETING',[chair.x,chair.z]);
        }
        for(let tick=0;tick<(leaving?30:sec)*fps;tick++){
          let moving=false;
          for(const a of people.values())if(a.waypoints.length){
            moving=true;
            advance(a,people,2.25*motionScale(multiplier),1/fps);
          }
          if(!moving)break;
        }
      }
      for(const code of members){
        const a=people.get(code)!,s=stations[code];
        expect([a.x,a.z],code+' at '+fps+' FPS / '+sec+'s / x'+multiplier).toEqual([s.seatX,s.seatZ]);
      }
    }
  }
},30000);
