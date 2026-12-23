import { drawGateCaptions } from '../src/office/city/signText';
import {expect,it} from 'vitest';
import { countServiceCases,getStageLabel,orderedCases,WORKFLOW_STAGES } from '../shared/workflow';
import { fromSidewalk,toSidewalk,fromParking,toParking,steps,floorHeight } from '../src/office/city/entranceLayout';
import { createInitialCustomerJourney,stepCustomerJourney,spawnCustomerInCity,discardJourney } from '../src/office/simulation/customerJourney';
import { globalTrafficManager as traffic } from '../src/office/simulation/trafficManager';
import { globalParkingManager as parking } from '../src/office/simulation/parkingManager';
import type {CustomerProfile} from '../shared/types';
import type {Point} from '../src/three/navigation/pathfinding';

const guest={code:'KH-VD',status:'ACTIVE',segment:'UPGRADE',tier:'STANDARD',budget:19000000} as CustomerProfile;
it('localizes all 14 steps, unknown codes and the two QA outcomes',()=>{
  for(const {stage} of WORKFLOW_STAGES)expect(getStageLabel(stage)).not.toMatch(/_|^[A-Z]+$/);
  expect(getStageLabel('QA_TESTING')).toContain('Kiểm thử');
  expect(getStageLabel('QA_TESTING',1)).toContain('chờ thanh toán');
  expect(getStageLabel('OBSOLETE_STATE')).toBe('Đang cập nhật hồ sơ');
  const j=createInitialCustomerJourney(guest,0,true);
  expect(j.isWarrantyVisit).toBe(false);
  j.state='RECEPTION';j.x=-1;j.z=3.3;j.waypoints=[];j.stateTimer=0;
  stepCustomerJourney(j,guest,0.05,undefined,new Map(),'QA_TESTING');
  expect(j.bubbleText).toContain('Kiểm thử');
  expect(j.bubbleText).not.toContain('QA_TESTING');
  for(let k=0;k<600;k++) stepCustomerJourney(j,guest,0.05,undefined,new Map(),'QA_TESTING',true);
  expect(j.serviceStop).toBe('ROOM_ACCOUNTING');
  expect(j.waypoints).toHaveLength(0);
  expect(j.bubbleText).toContain('chờ thanh toán');
});
it('counts current stage keys and prioritizes open cases consistently',()=>{
  const rows=WORKFLOW_STAGES.map(({stage},i)=>({stage,id:i,priority:'P2',is_overdue:i===10?1:0}));
  const ordered=orderedCases(rows);
  expect(ordered[0].stage).toBe('QA_TESTING');
  expect(ordered).toHaveLength(13);
  expect(countServiceCases(rows)).toEqual({waiting:3,serving:10});
});
it('uses each actual step surface for both lanes',()=>{
  for(const t of steps) for(const x of [-0.55,0.55]) expect(floorHeight(x,t.end-0.15)).toBeCloseTo(t.top+0.015,5);
});
it('clears gate pillars, sign and bollards on approach and return',()=>{
  const paths:Point[][]=[fromSidewalk(),toSidewalk(),fromParking(28,15.2),toParking(38.2,18.4)];
  for(const path of paths) for(let i=1;i<path.length;i++){
    const [a,b]=path[i-1],[c,d]=path[i];
    for(let k=0;k<=100;k++){
      const x=a+(c-a)*k/100,z=b+(d-b)*k/100;
      if(Math.abs(z-22.8)<0.7)expect(Math.abs(x)).toBeLessThan(2.95);
      for(const post of [17.2,20.4]) if(Math.hypot(Math.abs(x)-4.2,z-post)<0.5) throw Error('Bollard collision');
    }
  }
});
for(const mode of ['CAR','MOTORBIKE','TAXI'] as const)it('keeps '+mode+' customers moving with decorative traffic hidden and releases the parking space',()=>{
  const j=spawnCustomerInCity(guest,mode,false,false);
  const id=j.vehicleId, bay=j.parkingSpotId;
  try{
    for(let i=0;i<3000 && j.state!=='RECEPTION';i++){
      traffic.step(0.05,{enabled:false,targetCount:0,rainSlowdown:false,crosswalkOccupiedEast:false,crosswalkOccupiedWest:false});
      stepCustomerJourney(j,guest,0.05);
    }
    expect(j.state).toBe('RECEPTION');
  }finally{discardJourney(j);}
  if(bay){
    expect(parking.getSpot(bay)?.status).toBe('AVAILABLE');
    expect(traffic.getVehicleById(id)).toBeUndefined();
  }
});

it.each([0.5, 0.9])('fits gate captions with glyph width factor %s without losing characters', factor => {
  const ctx = {
    canvas: { width: 1008 },
    font: '',
    measureText(text: string) {
      return {width: text.length * factor * parseInt(this.font.split(' ')[1])};
    },
    fillText(text: string, x: number, y: number, width: number) {
      const measured = this.measureText(text).width;
      expect(measured).toBeGreaterThan(0);
      expect(measured).toBeLessThanOrEqual(width);
      expect(x).toBe(504);
      expect(width).toBe(y === 225 ? 348 : 912);
      lines.push(text);
    },
  };
  const lines: string[] = [];
  const captions = ['TRỤ SỞ TECHPC SMART OFFICE', 'SHOWROOM PC GAMING & WORKSTATION', 'BÃI ĐỖ XE →'];
  drawGateCaptions(ctx as unknown as CanvasRenderingContext2D);
  expect(lines).toEqual(captions);
});
