import {expect,it,vi} from 'vitest';
import {stations} from '../shared/officeStations';
import {Commute} from '../src/office/simulation/commute';
import {globalTrafficManager as traffic} from '../src/office/simulation/trafficManager';
import {globalParkingManager as parking} from '../src/office/simulation/parkingManager';
import {advance,type Body,GAP} from '../src/three/navigation/crowd';
import {findOfficePath} from '../src/three/navigation/pathfinding';
import {stepCustomerJourney,spawnCustomerInCity,discardJourney} from '../src/office/simulation/customerJourney';
import type {CustomerProfile,Employee} from '../shared/types';
import {Conversations} from '../src/office/simulation/conversation';
import type {LiveActorSnapshot} from '../src/three/characters/HumanoidActor';

const step=()=>traffic.step(.05,{enabled:true,targetCount:14,rainSlowdown:false,
  crosswalkOccupiedWest:false,crosswalkOccupiedEast:false});
const cust={id:14,code:'KH-14',budget:21000000} as CustomerProfile;
it('pairs a nearby employee with a customer, alternates turns and stops when walking',()=>{
  const talk=new Conversations();
  const staff=[{code:'NV-007',departmentId:'ROOM_SALES'} as Employee];
  const j=spawnCustomerInCity(cust,'WALK',false,false);
  j.state='CONSULTING';
  const trips=new Map([[cust.code,j]]);
  type Actor=Body & LiveActorSnapshot & {goalKind?:string};
  const a:Actor={code:'NV-007',x:-14,z:0.7,rotY:0,anim:'Work',visible:true,waypoints:[],goalKind:'DESK'};
  const g:Actor={code:cust.code,x:-14,z:2.45,rotY:0,anim:'Idle',visible:true,waypoints:[]};
  const actors=new Map([[a.code,a],[g.code,g]]);
  const tick=()=>talk.step(4,staff,[cust],actors,trips,new Map());
  tick();expect(g.speech).toContain('21 triệu');expect(a.speech).toBeNull();
  tick();expect(g.speech).toBeNull();expect(a.speech).toContain('chơi game');
  g.waypoints=[[0,0]];tick();expect(a.speech).toBeNull();
  g.waypoints=[];g.x=-5;tick();expect(g.speech).toBeNull();
});

for(const fraction of [0,0.25,0.5,0.75,1])for(const mode of ['BUS','TAXI','CAR','MOTORBIKE','WALK'] as const)it('completes both legs for a guest using '+mode+' at '+fraction,()=>{
  const rng=vi.spyOn(Math,'random').mockReturnValue(fraction);
  const j=spawnCustomerInCity(cust,mode,false,false);
  const states=new Set<string>();
  try{
    for(let n=0;n<9000 && j.state!=='COMPLETED';n++){
      states.add(j.state);
      step();stepCustomerJourney(j,cust,.05);
      if(j.state==='TRAVELLING' && mode!=='WALK')expect(j.visible).toBe(false);
    }
    expect([...states]).toContain('RECEPTION');
    expect([...states]).toContain('HANDOVER');
    if(mode==='BUS'||mode==='TAXI')expect([...states]).toContain('WAITING_RIDE');
    expect(j.state).toBe('COMPLETED');
  }finally{rng.mockRestore();discardJourney(j);}
});

for(const spread of [0,45])it('spacing '+spread+': all 30 check in, take their own seats, board their assigned transport and free bays',()=>{
  const group=Object.entries(stations).map(([code,s],i)=>{
    const a:Body & LiveActorSnapshot={code,x:s.seatX,z:s.seatZ,rotY:0,visible:false,anim:'Idle',waypoints:[]};
    return {trip:new Commute(code,false),a,s,i,checked:false,desk:false};
  });
  const crowd=new Map(group.map(g=>[g.a.code,g.a]));
  const failure=()=>group.filter(g=>g.trip.phase!=='HOME' && g.trip.phase!=='ON_SITE').map(({a,trip})=>
    [a.code,trip.phase,a.x,a.z,trip.vehicle,a.waypoints.at(-1)]);
  try{
    for(const incoming of [true,false]){
      for(let n=0;n<9000;n++){
        step();
        for(const g of group){
          const {a,trip,s,i}=g;
          if(n<i*spread)continue;
          if(trip.step(a,crowd,.05,incoming,i)){
            if(trip.phase==='CHECK_IN')g.checked=true;
          }else if(!g.desk){
            if(!a.waypoints.length)a.waypoints=findOfficePath(a.x,a.z,s.departmentId,[s.seatX,s.seatZ]);
            advance(a,crowd,2.25,.05);
            g.desk=Math.hypot(a.x-s.seatX,a.z-s.seatZ)<0.01;
          }
        }
        for(const {a,i} of group)if(a.visible)for(let k=0;k<i;k++){
          const b=group[k].a;
          if(b.visible && Math.hypot(a.x-b.x,a.z-b.z)<GAP-1e-6)throw Error(a.code+' overlaps '+b.code);
        }
        if(n>1400 && group.every(g=>incoming?g.desk:g.trip.phase==='HOME'))break;
      }
      expect(failure()).toEqual([]);
      if(incoming){
        expect(group.filter(g=>!g.checked||!g.desk).map(g=>g.a.code)).toEqual([]);
        for(const {trip} of group)if(trip.bay)expect(parking.getSpot(trip.bay)?.ownerCustomerCode).toBe(trip.code);
      }else{
        expect(group.every(g=>!g.a.visible && g.trip.phase==='HOME')).toBe(true);
        for(const {trip} of group)if(trip.bay)expect(parking.getSpot(trip.bay)?.status).toBe('AVAILABLE');
      }
    }
  }finally{for(const g of group)g.trip.dispose();}
},24000);
