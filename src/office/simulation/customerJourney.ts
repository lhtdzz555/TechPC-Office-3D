import { floorHeight, fromSidewalk, toSidewalk, fromParking, toParking, bayAccess } from '../city/entranceLayout';
import {fromStop,toStop,doorsOpen,atStop} from './transit';
import { getStageLabel } from '@shared/workflow';
import type { CustomerProfile, DepartmentId } from '@shared/types';
import { serviceArea } from '@/three/navigation/workplace';
import { CITY_COORDS } from '../city/CityConfig';
import { globalTrafficManager } from './trafficManager';
import { globalParkingManager } from './parkingManager';
import { findOfficePath } from '@/three/navigation/pathfinding';
import { getRoomSpec } from '@/three/config/officeLayout';
import { advance, guestSpot, IN_LANE, leaveOffice, type Crowd } from '@/three/navigation/crowd';

export type CustomerJourneyState =
  | 'SPAWN_CITY'
  | 'TRAVELLING'
  | 'ARRIVING'
  | 'FINDING_PARKING'
  | 'PARKING'
  | 'EXITING_VEHICLE'
  | 'WALKING_TO_GATE'
  | 'ENTERING_BUILDING'
  | 'RECEPTION'
  | 'BROWSING'
  | 'CONSULTING'
  | 'WAITING'
  | 'PURCHASING'
  | 'PAYMENT'
  | 'HANDOVER'
  | 'WARRANTY'
  | 'EXITING_BUILDING'
  | 'WAITING_RIDE'
  | 'RETURNING_TO_VEHICLE'
  | 'LEAVING_CITY'
  | 'COMPLETED';

export type CustomerArrivalMode =
  | 'CAR'
  | 'MOTORBIKE'
  | 'TAXI'
  | 'BUS'
  | 'WALK'
  | 'DELIVERY';

export interface CustomerJourneyRuntime {
  customerCode: string;
  waited?: number;
  dwellTime?: number;
  lastStage?: string;
  ticket?: string;
  serviceStop?: DepartmentId;
  demoHoldDept?: DepartmentId;
  isPriorityDemo?: boolean;
  arrivalMode: CustomerArrivalMode;
  state: CustomerJourneyState;
  isWarrantyVisit: boolean;
  needsStaffEscort: boolean;
  vehicleId: string | null;
  parkingSpotId: string | null;
  x: number;
  y: number;
  z: number;
  rotY: number;
  visible: boolean;
  carryingBox: boolean;
  waypoints: Array<[number, number]>;
  stateTimer: number;
  bubbleText: string | null;
}

export const JOURNEY_STATE_LABELS: Record<CustomerJourneyState, string> = {
  SPAWN_CITY: 'Xuất hiện ngoài thành phố',
  TRAVELLING: 'Đang di chuyển trên phố',
  ARRIVING: 'Đến khu vực TechPC',
  FINDING_PARKING: 'Tìm chỗ đỗ xe',
  PARKING: 'Đang đỗ xe vào ô',
  EXITING_VEHICLE: 'Bước xuống xe',
  WALKING_TO_GATE: 'Đi bộ vào cổng chính',
  ENTERING_BUILDING: 'Qua cửa kính tự động',
  RECEPTION: 'Check-in tại Lễ tân',
  BROWSING: 'Tham quan Showroom PC',
  CONSULTING: 'Tư vấn cấu hình Kinh doanh',
  WAITING: 'Chờ kiểm tra kho & báo giá',
  PURCHASING: 'Xác nhận chốt cấu hình',
  PAYMENT: 'Thanh toán đơn hàng',
  HANDOVER: 'Nhận bàn giao máy tính',
  WARRANTY: 'Kiểm tra & Bảo hành PC',
  EXITING_BUILDING: 'Rời sảnh văn phòng',
  WAITING_RIDE:'Chờ xe đón',
  RETURNING_TO_VEHICLE: 'Quay lại xe cá nhân',
  LEAVING_CITY: 'Nhập làn rời thành phố',
  COMPLETED: 'Hoàn tất hành trình',
};

const ARRIVAL_MODES: CustomerArrivalMode[] = [
  'CAR',
  'WALK',
  'MOTORBIKE',
  'CAR',
  'BUS',
  'TAXI',
  'MOTORBIKE',
  'WALK',
];

export const computeGroundHeight=floorHeight;

export function createInitialCustomerJourney(
  cust: CustomerProfile,
  index: number,
  startAtGate = false,
): CustomerJourneyRuntime {
  const mode = ARRIVAL_MODES[index % ARRIVAL_MODES.length];
  const isWarranty = cust.status === 'WARRANTY';
  const needsEscort = cust.tier === 'VIP' || cust.tier === 'ENTERPRISE' || cust.budget >= 45_000_000;

  // A walking preview also starts outside, in the inbound pedestrian lane.
  if (startAtGate) {
    const j=spawnCustomerInCity(cust,'WALK',isWarranty,needsEscort,index);
    j.x=IN_LANE;
    j.z=18.5;
    j.y=floorHeight(j.x,j.z);
    j.state='WALKING_TO_GATE';
    j.waypoints=fromSidewalk().slice(-2);
    j.rotY=Math.PI;
    return j;
  }

  return spawnCustomerInCity(cust, mode, isWarranty, needsEscort, index);
}

export function spawnCustomerInCity(
  cust: CustomerProfile,
  mode: CustomerArrivalMode,
  isWarranty: boolean,
  needsEscort: boolean,
  seedOffset = 0,
): CustomerJourneyRuntime {
  if (mode === 'CAR' || mode === 'MOTORBIKE' || mode === 'TAXI') {
    const spawned = globalTrafficManager.spawnCustomerVehicle(
      cust.code,
      mode,
      cust.tier === 'VIP' || cust.tier === 'ENTERPRISE',
    );
    if (spawned) {
      return {
        customerCode: cust.code,
        arrivalMode: spawned.vehicle.kind==='TAXI'?'TAXI':mode,
        state: 'TRAVELLING',
        isWarrantyVisit: isWarranty,
        needsStaffEscort: needsEscort,
        vehicleId: spawned.vehicle.id,
        parkingSpotId: spawned.spot?.id ?? null,
        x: spawned.vehicle.x,
        y: CITY_COORDS.roadY,
        z: spawned.vehicle.z,
        rotY: spawned.vehicle.rotY,
        visible: false,
        carryingBox: isWarranty,
        waypoints: [],
        stateTimer: 0,
        bubbleText: null,
      };
    }
  }

  if (mode === 'BUS') {
    const bus=globalTrafficManager.requestStop(cust.code,'BUS');
    return {customerCode:cust.code,arrivalMode:'BUS',state:'TRAVELLING',isWarrantyVisit:isWarranty,
      needsStaffEscort:needsEscort,vehicleId:bus?.id??null,parkingSpotId:null,x:bus?.x??80,
      y:CITY_COORDS.roadY,z:bus?.z??28.5,rotY:-Math.PI/2,visible:false,carryingBox:isWarranty,
      waypoints:[],stateTimer:0,bubbleText:null};
  }

  // Default WALK from city sidewalk -> pauses to admire TechPC Showroom -> enters main portal
  const startX = (seedOffset % 2 === 0 ? -1 : 1)*(12.3+(seedOffset%6)*1.12);
  return {
    customerCode: cust.code,
    arrivalMode: 'WALK',
    state: 'TRAVELLING',
    isWarrantyVisit: isWarranty,
    needsStaffEscort: needsEscort,
    vehicleId: null,
    parkingSpotId: null,
    x: startX,
    y: CITY_COORDS.sidewalkY,
    z: 23.72,
    rotY: startX < 0 ? Math.PI / 2 : -Math.PI / 2,
    visible: true,
    carryingBox: isWarranty,
    waypoints: fromSidewalk(),
    stateTimer: 0,
    bubbleText: null,
  };
}

function roomBusy(j:CustomerJourneyRuntime, dept:DepartmentId, crowd:Crowd) {
  if (j.isPriorityDemo) return false;
  const capacity:Partial<Record<DepartmentId,number>>={
    ROOM_SALES:2, ROOM_SHOWROOM:3, ROOM_QUOTATION:2, ROOM_ACCOUNTING:2, ROOM_CSKH:2, ROOM_WARRANTY:1
  };
  const limit=capacity[dept];
  if(!limit)return false;
  const r=getRoomSpec(dept);
  const inside=(x:number,z:number)=>x>r.xMin-0.15 && x<r.xMax+0.15 && z>r.zMin-0.15 && z<r.zMax+0.15;
  let occupied=0;
  for(const b of crowd.values()){
    if(b.code===j.customerCode || b.code.startsWith('NV-') || b.visible===false)continue;
    const dest=b.waypoints.at(-1);
    if(inside(b.x,b.z) || (dest && inside(...dest)))occupied++;
  }
  return occupied>=limit;
}

function goToRoomWaypoints(j: CustomerJourneyRuntime, dept: DepartmentId, crowd: Crowd) {
  const target = guestSpot(dept, j.customerCode, crowd);
  return findOfficePath(j.x, j.z, dept, target);
}

export function discardJourney(j:CustomerJourneyRuntime) {
  if(j.vehicleId && j.arrivalMode!=='BUS') globalTrafficManager.discardCustomerVehicle(j.vehicleId,j.customerCode);
}

export function stepCustomerJourney(
  j: CustomerJourneyRuntime,
  cust: CustomerProfile,
  dt: number,
  onTriggerEscort?: (customerCode: string, targetX: number, targetZ: number) => void,
  crowd: Crowd = new Map(),
  caseStage?: string,
  qaPassed=false,
  closing=false,
): { anim: 'Walk' | 'Idle' | 'Sit' | 'Talk' | 'Carry' | 'Interact' } {
  const walkSpeed = j.carryingBox ? 1.38 : 1.72;

  const ride=j.arrivalMode;
  if(!j.waypoints.length && (ride==='BUS'||ride==='TAXI') && (j.state==='TRAVELLING'||j.state==='WAITING_RIDE')){
    const waiting=j.state==='WAITING_RIDE';
    const vehicle=atStop(j.vehicleId,ride,cust.code)??globalTrafficManager.requestStop(cust.code,ride);
    if(!vehicle)return {anim:'Idle'};
    j.vehicleId=vehicle.id;
    if(!waiting){j.x=vehicle.x;j.z=vehicle.z;}
    if(!doorsOpen(j.vehicleId,ride,cust.code))return {anim:waiting?'Idle':'Sit'};
    if(waiting){
      j.state='LEAVING_CITY';
      j.visible=false;
      j.carryingBox=false;
      j.bubbleText=null;
    }else{
      const [x,z]=fromStop(ride)[0];
      if([...crowd.values()].some(b=>b.code!==j.customerCode && b.visible!==false && Math.hypot(b.x-x,b.z-z)<0.69))
        return {anim:'Sit'};
      j.waypoints=fromStop(ride);
      [j.x,j.z]=j.waypoints.shift()!;
      j.state='WALKING_TO_GATE';
      j.vehicleId=null;
      j.y=floorHeight(j.x,j.z);
      j.visible=true;
    }
    return {anim:'Idle'};
  }
  if(j.state==='RETURNING_TO_VEHICLE' && !j.waypoints.length){
    onReachedDestination(j,cust,crowd);
    return {anim:'Idle'};
  }
  if (
    j.vehicleId &&
    (j.state === 'SPAWN_CITY' ||
      j.state === 'TRAVELLING' ||
      j.state === 'ARRIVING' ||
      j.state === 'FINDING_PARKING' ||
      j.state === 'PARKING')
  ) {
    const veh = globalTrafficManager.getVehicleById(j.vehicleId);
    if (!veh || veh.linkedCustomerCode!==j.customerCode) {
      j.vehicleId = null;
      j.parkingSpotId = null;
      j.visible = true;
      j.state = 'WALKING_TO_GATE';
      j.arrivalMode='WALK';
      j.x = IN_LANE;
      j.z = 22.5;
      j.y = floorHeight(j.x,j.z);
      j.waypoints = [
        [IN_LANE, 15.2],
        [IN_LANE, 12.2],
      ];
      return { anim: 'Walk' };
    }

    j.x = veh.x;
    j.z = veh.z;
    j.y = CITY_COORDS.sidewalkY;
    j.rotY = veh.rotY;

    if (veh.x < 48 && veh.z > 24) {
      j.state = j.parkingSpotId ? 'FINDING_PARKING' : 'ARRIVING';
    } else if (veh.z <= 24 && veh.lifecycle === 'ENTERING_PARKING') {
      j.state = 'PARKING';
    }

    // Car or Motorbike finished parking in its reserved bay!
    if (veh.lifecycle === 'PARKED_WAITING') {
      const [bx,bz]=bayAccess(veh.x,veh.z);
      if([...crowd.values()].some(b=>b.code!==j.customerCode && b.visible!==false && Math.hypot(b.x-bx,b.z-bz)<0.68))
        return {anim:'Sit'};
      j.state = 'EXITING_VEHICLE';
      j.visible = true;
      [j.x,j.z]=bayAccess(veh.x,veh.z);
      j.y = CITY_COORDS.sidewalkY;
      j.stateTimer = 1.1;
      j.bubbleText = j.isWarrantyVisit
        ? `Lấy máy PC từ xe (ô ${j.parkingSpotId}) mang vào Bảo hành`
        : `Đã đỗ xe tại ô ${j.parkingSpotId}, vào Showroom TechPC!`;
      return { anim: 'Interact' };
    }

    return { anim: 'Sit' };
  }

  if (j.state === 'EXITING_VEHICLE') {
    j.stateTimer -= dt;
    if (j.stateTimer <= 0) {
      j.state = 'WALKING_TO_GATE';
      const bay=j.parkingSpotId && globalParkingManager.getSpot(j.parkingSpotId);
      if(closing && bay){
        j.state='RETURNING_TO_VEHICLE';
        j.waypoints=[bayAccess(bay.x,bay.z)];
      }else j.waypoints = bay?fromParking(bay.x,bay.z):fromSidewalk();
    }
    return { anim: j.carryingBox ? 'Carry' : 'Idle' };
  }

  // 2. Vehicle-bound Departure (LEAVING_CITY -> COMPLETED -> Respawn cycle)
  if (j.state === 'LEAVING_CITY' && j.vehicleId) {
    const veh = globalTrafficManager.getVehicleById(j.vehicleId);
    if (!veh || !veh.active || (ride==='BUS'||ride==='TAXI'?veh.kind!==ride:veh.linkedCustomerCode!==j.customerCode)) {
      j.state = 'COMPLETED';
      j.visible = false;
      j.vehicleId = null;
      j.parkingSpotId = null;
      j.stateTimer = 3.5;
      return { anim: 'Idle' };
    }
    j.x = veh.x;
    j.z = veh.z;
    j.rotY = veh.rotY;
    j.visible = false;
    return { anim: 'Sit' };
  }

  // Admission and repeat visits are controlled by the shift queue.
  if (j.state === 'COMPLETED') return {anim:'Idle'};

  // Finish an approach to the plaza, but never cross the threshold after closing.
  if (closing && j.waypoints.length && ['TRAVELLING','ARRIVING','WALKING_TO_GATE','ENTERING_BUILDING'].includes(j.state)
      && j.waypoints[0][1]<=12.4 && Math.abs(j.x)<2) {
    j.state='EXITING_BUILDING';
    j.waypoints=[[ -IN_LANE, Math.max(15.8,j.z) ]];
    j.bubbleText=null;
  }

  // 3. Walking along Waypoint Chain (Outside Plaza, Automatic Door & Inside 16 Rooms)
  if (j.waypoints.length > 0) {


    // Update granular entry state as customer crosses thresholds
    if (j.state === 'TRAVELLING' && Math.abs(j.x) < 2 && j.z>=22.8) {
      j.state = 'ARRIVING';
      j.bubbleText = 'Showroom TechPC đẹp quá, vào xem cấu hình!';
    } else if (
      (j.state === 'TRAVELLING' || j.state === 'ARRIVING' || j.state === 'WALKING_TO_GATE') &&
      Math.abs(j.x) < 2.5 &&
      j.z < 16.0 &&
      j.z > 12.6
    ) {
      j.state = 'ENTERING_BUILDING';
      j.bubbleText = null;
    }

    const walker = {code:j.customerCode, x:j.x, z:j.z, waypoints:j.waypoints, waited:j.waited};
    const movement = advance(walker,crowd,walkSpeed,dt);
    j.waited=walker.waited;
    if (movement === 'wait') return { anim: j.carryingBox ? 'Carry' : 'Idle' };
    if (walker.x !== j.x || walker.z !== j.z) j.rotY=Math.atan2(walker.x-j.x,walker.z-j.z);
    j.x=walker.x;
    j.z=walker.z;
    j.y=computeGroundHeight(j.x,j.z);
    if (movement === 'arrived') onReachedDestination(j,cust,crowd);

    return { anim: j.carryingBox ? 'Carry' : 'Walk' };
  }

  // A pending file does not keep the visitor at a counter for the entire day.
  if(j.lastStage!==caseStage){j.lastStage=caseStage;j.dwellTime=0;}
  if(caseStage)j.dwellTime=(j.dwellTime??0)+dt;
  if((closing || (!j.isPriorityDemo && (j.dwellTime??0)>150)) && ['RECEPTION','BROWSING','CONSULTING','WAITING','PURCHASING','PAYMENT','HANDOVER','WARRANTY'].includes(j.state)){
    const pickedUp = !caseStage && (j.serviceStop==='ROOM_CSKH' || j.serviceStop==='ROOM_WARRANTY');
    const path=leaveOffice(j.x,j.z);
    if(path.length){
      if (pickedUp) {
        j.carryingBox = true;
        if (j.needsStaffEscort && j.parkingSpotId) {
          const spot = globalParkingManager.getSpot(j.parkingSpotId);
          if (spot) onTriggerEscort?.(cust.code, spot.x, spot.z);
        }
      }
      j.serviceStop=undefined;
      j.state='EXITING_BUILDING';
      j.bubbleText=pickedUp ? (j.needsStaffEscort ? 'Nhân viên hỗ trợ chuyển dàn PC VIP ra xe!' : 'Đã nhận máy tính mới, ra về thôi!') : null;
      j.waypoints=path;
    }
    return {anim: pickedUp ? 'Carry' : 'Walk'};
  }

  // A real dossier controls the guest's stop. Parts, paperwork and the customer
  // need separate routes. Unlinked visitors keep the autonomous tour.
  if ((caseStage || j.demoHoldDept) && ['RECEPTION','BROWSING','CONSULTING','WAITING','PURCHASING','PAYMENT','HANDOVER','WARRANTY'].includes(j.state)) {
    const dept = j.demoHoldDept ?? serviceArea(caseStage!, qaPassed);
    j.stateTimer-=dt;
    if (j.serviceStop!==dept && j.stateTimer<=0) {
      if(roomBusy(j,dept,crowd)){
        j.stateTimer=0.8;
        j.bubbleText='Đang chờ đến lượt tại '+getRoomSpec(dept).shortLabel;
        return {anim:'Idle'};
      }
      const path=goToRoomWaypoints(j,dept,crowd);
      const last=path.at(-1);
      const minClear = j.isPriorityDemo ? 0.35 : 0.8;
      const busy=!last || [...crowd.values()].some(b=>{
        if(b.code===j.customerCode || b.visible===false) return false;
        const dest=b.waypoints.at(-1);
        return Math.hypot(b.x-last[0],b.z-last[1])<minClear ||
          !!(dest && Math.hypot(dest[0]-last[0],dest[1]-last[1])<minClear);
      });
      if (busy) {
        j.stateTimer=0.6;
        return {anim:'Idle'};
      }
      j.serviceStop=dept;
      j.state=dept==='ROOM_WARRANTY'?'WARRANTY':dept==='ROOM_SHOWROOM'?'BROWSING':dept==='ROOM_SALES'?'CONSULTING':
        dept==='ROOM_CSKH'?'HANDOVER':dept==='ROOM_ACCOUNTING'?'PAYMENT':dept==='ROOM_QUOTATION'?'PURCHASING':'RECEPTION';
      j.carryingBox=dept==='ROOM_WARRANTY';
      j.bubbleText=null;
      j.waypoints=path;
    }
    if(j.serviceStop===dept) {
      if (caseStage && !j.demoHoldDept) j.bubbleText=getStageLabel(caseStage,qaPassed);
      if (!j.waypoints.length) j.rotY = customerIndoorYaw(j);
    }
    return {anim: dept==='ROOM_SHOWROOM' ? 'Interact' : 'Talk'};
  }
  if (j.serviceStop) {
    const pickedUp=j.serviceStop==='ROOM_CSKH' || j.serviceStop==='ROOM_WARRANTY';
    j.carryingBox=pickedUp;
    j.serviceStop=undefined;
    j.state='EXITING_BUILDING';
    j.bubbleText=null;
    if(pickedUp && j.needsStaffEscort && j.parkingSpotId) {
      const spot=globalParkingManager.getSpot(j.parkingSpotId);
      if(spot)onTriggerEscort?.(cust.code,spot.x,spot.z);
    }
    j.waypoints=leaveOffice(j.x,j.z);
    return {anim:'Walk'};
  }

  // 4. Dwelling / Interacting at Current Business Stage
  j.stateTimer -= dt;
  if (j.stateTimer <= 0) {
    advanceBusinessStage(j, cust, onTriggerEscort,crowd);
  }

  if (j.state === 'WAITING' || j.state === 'RECEPTION') {
    return { anim: 'Talk' };
  }
  if (j.state === 'BROWSING' || j.state === 'WARRANTY') {
    return { anim: 'Interact' };
  }
  return { anim: 'Talk' };
}

function customerIndoorYaw(j: CustomerJourneyRuntime): number {
  const dept = j.serviceStop;
  if (dept === 'ROOM_CSKH' || j.state === 'HANDOVER') return 0;
  if (dept === 'ROOM_SHOWROOM' || j.state === 'BROWSING') {
    const islandX = j.x < 13.4 ? 11.4 : j.x < 17.4 ? 15.4 : 19.4;
    const islandZ = j.z > 9.6 ? 11.2 : 8.0;
    return Math.atan2(islandX - j.x, islandZ - j.z);
  }
  if (dept === 'ROOM_QUOTATION' || j.state === 'PURCHASING') {
    return j.z < -3.3 ? 0 : Math.PI;
  }
  if (dept === 'ROOM_ACCOUNTING' || j.state === 'PAYMENT') {
    return Math.atan2(-19.5 - j.x, -9.0 - j.z);
  }
  return Math.PI;
}

function isWarrantyBubble(j: CustomerJourneyRuntime, cust: CustomerProfile): string {
  return j.isWarrantyVisit
    ? 'Mang máy PC vào TechPC kiểm tra bảo hành'
    : `Xin chào, tôi muốn build PC ${(cust.budget / 1_000_000).toFixed(0)} triệu`;
}

function onReachedDestination(j: CustomerJourneyRuntime, cust: CustomerProfile, crowd: Crowd) {
  if (
    j.state === 'WALKING_TO_GATE' ||
    j.state === 'ENTERING_BUILDING' ||
    j.state === 'ARRIVING' ||
    j.state === 'TRAVELLING'
  ) {
    j.state = 'RECEPTION';
    j.carryingBox = j.isWarrantyVisit;
    j.waypoints = goToRoomWaypoints(j, 'ROOM_RECEPTION', crowd);
    j.stateTimer = 5.7;
    j.bubbleText = isWarrantyBubble(j, cust);
    return;
  }

  if (j.state === 'EXITING_BUILDING') {
    if (j.vehicleId && j.parkingSpotId) {
      const spot = globalParkingManager.getSpot(j.parkingSpotId);
      if (spot) {
        j.state = 'RETURNING_TO_VEHICLE';
        j.bubbleText = `Quay lại xe tại ô ${spot.label}`;
        j.waypoints=toParking(spot.x,spot.z);
        return;
      }
    }
    if(j.arrivalMode==='BUS'||j.arrivalMode==='TAXI'){
      j.state='WAITING_RIDE';
      j.waypoints=toStop(j.arrivalMode);
      j.bubbleText=null;
      return;
    }
    // Walk home along the sidewalk
    j.state = 'LEAVING_CITY';
    j.bubbleText = 'Cảm ơn TechPC, dịch vụ rất chuyên nghiệp!';
    j.waypoints=toSidewalk();
    return;
  }

  if(j.state==='WAITING_RIDE'){j.rotY=0;return;}
  if (j.state === 'RETURNING_TO_VEHICLE') {
    if (j.vehicleId && globalTrafficManager.getVehicleById(j.vehicleId)?.linkedCustomerCode===j.customerCode) {
      if(!globalTrafficManager.departCustomerVehicle(j.vehicleId))return;
      j.state = 'LEAVING_CITY';
      j.visible = false;
      j.carryingBox = false;
      j.bubbleText = null;
      return;
    }
    j.state = 'COMPLETED';
    j.visible=false;
    j.stateTimer = 2.5;
    return;
  }

  if (j.state === 'LEAVING_CITY' && !j.vehicleId) {
    j.state = 'COMPLETED';
    j.visible = false;
    j.stateTimer = 3.0;
    return;
  }

  j.rotY = customerIndoorYaw(j);
  j.stateTimer = j.state==='WAITING'?3.0:5.65+Math.random()*0.3;
}

function advanceBusinessStage(
  j: CustomerJourneyRuntime,
  cust: CustomerProfile,
  onTriggerEscort?: (customerCode: string, targetX: number, targetZ: number) => void,
  crowd: Crowd = new Map(),
) {
  const nextRoom = j.state==='RECEPTION' ? (j.isWarrantyVisit?'ROOM_WARRANTY':'ROOM_SHOWROOM') :
    j.state==='BROWSING' ? 'ROOM_SALES' : j.state==='CONSULTING' ? 'ROOM_QUOTATION' :
    j.state==='PURCHASING' ? 'ROOM_ACCOUNTING' : j.state==='PAYMENT' ? 'ROOM_CSKH' : undefined;
  if(nextRoom && roomBusy(j,nextRoom,crowd)){
    j.stateTimer=0.8;
    j.bubbleText='Đang chờ đến lượt tại '+getRoomSpec(nextRoom).shortLabel;
    return;
  }

  if (j.state === 'RECEPTION') {
    if (j.isWarrantyVisit) {
      j.state = 'WARRANTY';
      j.bubbleText = 'Chuyển máy sang Phòng Bảo hành kiểm tra';
      j.waypoints = goToRoomWaypoints(j, 'ROOM_WARRANTY', crowd);
    } else {
      j.state = 'BROWSING';
      j.bubbleText = 'Tham quan dàn PC mẫu tại Showroom';
      j.waypoints = goToRoomWaypoints(j, 'ROOM_SHOWROOM', crowd);
    }
    return;
  }

  if (j.state === 'WARRANTY') {
    j.carryingBox = true;
    j.state = 'EXITING_BUILDING';
    j.bubbleText = 'Đã bảo hành xong máy, ra xe về thôi!';
    j.waypoints = leaveOffice(j.x,j.z);
    return;
  }

  if (j.state === 'BROWSING') {
    j.state = 'CONSULTING';
    j.bubbleText = `Nhờ Kinh doanh tư vấn cấu hình ${(cust.budget / 1_000_000).toFixed(0)}tr`;
    j.waypoints = goToRoomWaypoints(j, 'ROOM_SALES', crowd);
    return;
  }

  if (j.state === 'CONSULTING') {
    j.state = 'WAITING';
    j.bubbleText = 'Chờ Kỹ thuật & Báo giá kiểm tra linh kiện';
    j.waypoints = goToRoomWaypoints(j, 'ROOM_QUOTATION', crowd);
    return;
  }

  if (j.state === 'WAITING') {
    j.state = 'PURCHASING';
    j.bubbleText = 'Đồng ý chốt báo giá cấu hình này!';
    j.stateTimer = 2.7;
    return;
  }

  if (j.state === 'PURCHASING') {
    j.state = 'PAYMENT';
    j.bubbleText = 'Thanh toán đơn hàng tại Kế toán';
    j.waypoints = goToRoomWaypoints(j, 'ROOM_ACCOUNTING', crowd);
    return;
  }

  if (j.state === 'PAYMENT') {
    j.state = 'HANDOVER';
    j.bubbleText = 'Sang quầy CSKH nhận bàn giao PC mới';
    j.waypoints = goToRoomWaypoints(j, 'ROOM_CSKH', crowd);
    return;
  }

  if (j.state === 'HANDOVER') {
    j.carryingBox = true;
    j.state = 'EXITING_BUILDING';
    j.bubbleText = j.needsStaffEscort
      ? 'Nhân viên hỗ trợ chuyển dàn PC VIP ra xe!'
      : 'Đã nhận máy tính mới, ra về thôi!';
    if (j.needsStaffEscort && j.parkingSpotId) {
      const spot = globalParkingManager.getSpot(j.parkingSpotId);
      if (spot) {
        onTriggerEscort?.(cust.code, spot.x, spot.z);
      }
    }
    j.waypoints = leaveOffice(j.x,j.z);
  }
}
