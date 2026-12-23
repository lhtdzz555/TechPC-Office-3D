import type {CharacterAnimState, EmployeeLifeState} from '@shared/types';
import type {Body,Crowd} from '@/three/navigation/crowd';
import {advance,leaveOffice,checkInSpot,GAP} from '@/three/navigation/crowd';
import {findOfficePath,type Point} from '@/three/navigation/pathfinding';
import {bayAccess,floorHeight,fromParking,fromSidewalk,toParking,toSidewalk} from '../city/entranceLayout';
import {globalTrafficManager as traffic} from './trafficManager';
import {globalParkingManager as parking} from './parkingManager';
import {atStop,doorsOpen,fromStop,toStop} from './transit';

type Mode='CAR'|'MOTORBIKE'|'BUS'|'WALK';
const modes:Record<Mode,string>={CAR:'Ô tô',MOTORBIKE:'Xe máy',BUS:'Xe buýt',WALK:'Đi bộ'};
export function transport(code:string){
  const n=Number(code.split('-')[1]);
  if(n===1 || n===2 || n===19)return {mode:'CAR' as const,bay:n===1?'GD-01':n===2?'C-07':'C-08'};
  const bike=[3,5,7,10,12,15,20,23,26].indexOf(n);
  if(bike>=0)return {mode:'MOTORBIKE' as const,bay:'M-0'+(bike+1)};
  return {mode:n%2===0?'BUS' as const:'WALK' as const,bay:undefined};
}
export function transportLabel(code:string){
  const {mode,bay}=transport(code);
  return modes[mode]+(bay?' · '+bay:'');
}

type Walker=Body & {y?:number;rotY:number;anim:CharacterAnimState;statusTag?:string|null;
  lifeState?:EmployeeLifeState;goalTargetKey?:string;stalled?:number};
type Phase='HOME'|'RIDING'|'ENTER'|'CHECK_IN'|'ON_SITE'|'EXIT'|'BOARD'|'RETURN';
export class Commute {
  readonly mode:Mode;
  readonly bay?:string;
  vehicle:string|null=null;
  phase:Phase;
  private delay=0;
  private checkIn=0;
  private stopIndex=0;
  constructor(readonly code:string, onSite:boolean){
    const {mode,bay}=transport(code);
    this.mode=mode; this.bay=bay;
    this.phase=onSite?'ON_SITE':'HOME';
    if(onSite && bay)this.drive(true);
  }
  private drive(parked=false){
    if(!this.bay)return;
    const trip=traffic.spawnCustomerVehicle(this.code,this.mode==='CAR'?'CAR':'MOTORBIKE',
      this.code==='NV-001',this.bay,parked);
    this.vehicle=trip?.vehicle.id??null;
  }
  dispose(){
    if(this.vehicle && this.bay)traffic.discardCustomerVehicle(this.vehicle,this.code);
    this.vehicle=null;
  }
  private startWalking(a:Walker,path:Point[],crowd:Crowd){
    const [x,z]=path[0];
    if([...crowd.values()].some(b=>b!==a && b.visible!==false && Math.hypot(b.x-x,b.z-z)<GAP))return false;
    Object.assign(a,{x,z,y:floorHeight(x,z),visible:true,waypoints:path.slice(1),anim:'Idle',waited:0});
    this.phase='ENTER';
    return true;
  }
  private getBay(){return this.bay?parking.getSpot(this.bay):undefined;}

  // True while the commute owns this actor. Office goals resume after check-in.
  step(a:Walker,crowd:Crowd,dt:number,shouldBeHere:boolean,index:number){
    const spot=this.getBay();
    if(this.phase==='ON_SITE'){
      if(shouldBeHere)return false;
      const path=leaveOffice(a.x,a.z);
      if(!path.length && a.z<14)return false;
      let outside:Point[];
      if(spot)outside=toParking(spot.x,spot.z);
      else if(this.mode==='BUS'){
        this.stopIndex=[...crowd.values()].filter(b=>b.code!==a.code && b.visible &&
          (b.waypoints.at(-1)?.[1]===25.73 || b.z===25.73)).length%5;
        outside=toStop('BUS',this.stopIndex);
      }else outside=toSidewalk();
      a.waypoints=[...path,...outside];
      this.phase='EXIT';
      a.startDelay=index*0.19;
      a.waited=0;
    }
    const leaving=this.phase==='EXIT'||this.phase==='BOARD'||this.phase==='RETURN';
    a.lifeState=leaving?'LEAVING_WORK':'ARRIVING_COMPANY';
    a.statusTag=transportLabel(this.code)+' · '+(leaving?'Tan ca':'Đến công ty');
    a.stalled=0;
    if(this.phase==='HOME'){
      a.visible=false;
      a.waypoints=[];
      if(!shouldBeHere)return true;
      this.phase='RIDING';
      this.delay=(index%6)*0.45;
    }
    if(this.phase==='RIDING'){
      this.delay-=dt;
      if(this.delay>0)return true;
      if(spot){
        if(!this.vehicle)this.drive();
        const car=traffic.getVehicleById(this.vehicle);
        if(!car || car.linkedCustomerCode!==this.code){this.vehicle=null;return true;}
        a.x=car.x;a.z=car.z;
        if(car.lifecycle!=='PARKED_WAITING')return true;
        a.lifeState='PARKING_VEHICLE';
        this.startWalking(a,[bayAccess(spot.x,spot.z),...fromParking(spot.x,spot.z)],crowd);
      }else if(this.mode==='BUS'){
        const bus=atStop(this.vehicle,'BUS',this.code)??traffic.requestStop(this.code,'BUS');
        if(!bus)return true;
        this.vehicle=bus.id;
        a.x=bus.x;a.z=bus.z;
        if(doorsOpen(this.vehicle,'BUS',this.code) && this.startWalking(a,fromStop('BUS'),crowd))
          this.vehicle=null;
      }else{
        this.startWalking(a,[[index%2===0?20:-20,23.1],...fromSidewalk()],crowd);
      }
      return true;
    }
    if(this.phase==='RETURN'){
      const vehicle=traffic.getVehicleById(this.vehicle);
      if(vehicle && (this.mode==='BUS'?vehicle.kind==='BUS':vehicle.linkedCustomerCode===this.code)){
        a.x=vehicle.x;a.z=vehicle.z;
      }else{this.vehicle=null;this.phase='HOME';}
      return true;
    }
    if(this.phase==='BOARD'){
      a.anim='Idle';
      if(this.mode==='BUS'){
        const bus=atStop(this.vehicle,'BUS',this.code)??traffic.requestStop(this.code,'BUS');
        if(!bus)return true;
        this.vehicle=bus.id;
        a.statusTag='Chờ xe buýt tại trạm TechPC';
        if(!doorsOpen(this.vehicle,'BUS',this.code))return true;
      }else if(spot && this.vehicle && !traffic.departCustomerVehicle(this.vehicle))return true;
      a.visible=false;
      this.phase=this.vehicle?'RETURN':'HOME';
      return true;
    }
    if(a.waypoints.length){
      const x=a.x,z=a.z;
      const result=advance(a,crowd,1.85,dt);
      if(result==='walk')a.rotY=Math.atan2(a.x-x,a.z-z);
      a.y=floorHeight(a.x,a.z);
      a.anim=result==='walk'?'Walk':'Idle';
      return true;
    }
    if(this.phase==='EXIT'){
      this.phase='BOARD';
      a.rotY=spot?Math.atan2(spot.x-a.x,spot.z-a.z):0;
    }else if(this.phase==='ENTER'){
      for(let i=0;i<8;i++){
        const p=checkInSpot(i);
        const occupied=[...crowd.values()].some(b=>{
          if(!b.visible||b.code===a.code)return false;
          const [x,z]=b.waypoints.at(-1)??[b.x,b.z];
          return Math.hypot(p[0]-x,p[1]-z)<0.82;
        });
        if(occupied)continue;
        const path=findOfficePath(a.x,a.z,'ROOM_RECEPTION',p);
        if(!path.length)continue;
        a.waypoints=path;
        this.phase='CHECK_IN';this.checkIn=2.4;
        break;
      }
    }else if(this.phase==='CHECK_IN'){
      a.anim='Interact';a.rotY=Math.PI;
      a.statusTag='Chấm công tại lễ tân';a.lifeState='CHECKING_IN';
      this.checkIn-=dt;
      if(this.checkIn<=0){this.phase='ON_SITE';a.goalTargetKey=undefined;}
    }
    return true;
  }
}
