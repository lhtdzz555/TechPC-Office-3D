import {afterAll,beforeAll,expect,it} from 'vitest';
import {once} from 'node:events';
import request from 'supertest';
import {createApp} from '../server/app';
import {dbManager} from '../server/db/connection';
import {orderedCases} from '../shared/workflow';
import {getWorkingTimeState} from '../server/services/workingTimeService';
import {officeReport} from '../server/services/officeReports';
import type {AppMode} from '../shared/types';
import type {OfficeCaseRow} from '../src/stores/useErpStore';

dbManager.configure({inMemory:true});
const app=createApp();
const db=dbManager.getDb('SIMULATION');
let token='';
const auth=(mode:AppMode='SIMULATION')=>({Authorization:'Bearer '+token,'X-TechPC-Mode':mode});
const read=async(path:string,mode:AppMode='SIMULATION')=>(await request(app).get('/api/'+path).set(auth(mode)).expect(200)).body;
const post=(path:string,body:object={})=>request(app).post('/api/'+path).set(auth()).send(body);
const put=(body:object,mode:AppMode='SIMULATION')=>request(app).put('/api/autonomous/time').set(auth(mode)).send(body);
const sendFrame=async(snapshot:object,mode:AppMode='SIMULATION')=>(await request(app).put('/api/autonomous/snapshot').set(auth(mode)).send({snapshot}).expect(200)).body.accepted;
function frame(mode:AppMode='SIMULATION'){
  const {config,clock}=getWorkingTimeState(dbManager.getDb(mode),mode);
  return {updatedAt:Date.now(),dateKey:clock.dateKey,slotCode:clock.activeSlot.code,clockRevision:config.updatedAt,meetingCode:null,
    staffSummary:{working:24,lunchOrBreak:1,inMeeting:0,arrivingOrDeparting:5,overtime:0},
    cityStats:{freeCarSpots:3,totalCarSpots:12,freeMotoSpots:8,totalMotoSpots:18,parkingFree:11,parkingOccupied:19,parkingTotal:30,
      customersInside:mode==='LIVE'?0:3,customersIncoming:0,customersOutgoing:0,activeVehicles:31,activePedestrians:16}};
}
beforeAll(async()=>{
  token=(await request(app).post('/api/auth/login').send({username:'admin',password:'Admin@123'}).expect(200)).body.token;
  await put({clockMode:'SIMULATED',jumpToIsoOrHm:'2026-12-21T09:15:00+07:00',paused:true}).expect(200);
});
afterAll(()=>dbManager.closeAll());

it('delivers SSE updates to both subscribers only in the matching database',async()=>{
  const http=app.listen(0,'127.0.0.1');
  await once(http,'listening');
  const addr=http.address();
  if(!addr||typeof addr==='string')throw Error('No port');
  const port=addr.port;
  const ac=new AbortController();
  async function connect(mode:AppMode){
    const response=await fetch('http://127.0.0.1:'+port+'/api/events?token='+encodeURIComponent(token)+'&mode='+mode,{signal:ac.signal});
    const reader=response.body!.pipeThrough(new TextDecoderStream()).getReader();
    let data='';
    return async(event:string)=>{
      while(!data.includes('event: '+event+'\n')){
        const part=await reader.read();if(part.done)throw Error('SSE disconnected');
        data+=part.value;
      }
      return data;
    };
  }
  try{
    const [dash,office,live]=await Promise.all([connect('SIMULATION'),connect('SIMULATION'),connect('LIVE')]);
    await post('customers',{fullName:'Đồng bộ',phone:'0901234000'}).expect(201);
    await put({speedMultiplier:5}).expect(200);
    await put({payrollPayDay:7},'LIVE').expect(200);
    for(const listener of [dash,office]){
      const events=await listener('WORK_TIME_UPDATED');
      expect(events.match(/event: SYNC_ALL/g)).toHaveLength(1);
      expect(events.match(/event: WORK_TIME_UPDATED/g)).toHaveLength(1);
    }
    expect(await live('WORK_TIME_UPDATED')).not.toContain('SYNC_ALL');
    await sendFrame(frame());
    expect(await dash('OFFICE_FRAME')).toContain('OFFICE_FRAME');
  }finally{ac.abort();http.closeAllConnections();http.close();}
});

it('keeps the same totals in 3D, dashboard and report, rejecting stale or malformed frames',async()=>{
  const f=frame();
  expect(await sendFrame(f)).toBe(true);
  expect(await sendFrame({...f,updatedAt:f.updatedAt-1})).toBe(false);
  expect(await sendFrame({...f,updatedAt:Date.now(),cityStats:{...f.cityStats,parkingFree:-3}})).toBe(false);
  expect(await sendFrame({...f,updatedAt:Date.now(),staffSummary:{...f.staffSummary,working:31}})).toBe(false);
  const dashboard=await read('dashboard/overview');
  expect(dashboard.autonomousControl.city).toEqual(f.cityStats);
  expect(dashboard.autonomousControl.parking).toEqual({free:11,total:30,occupied:19});
  expect(dashboard.kpis.employeesActive).toBe(24);
  expect((await read('office-state')).snapshot).toEqual(f);
  expect(officeReport(db,'SIMULATION','OFFICE').parts[0]).toContain('Khách trong tòa nhà 3');
  const live=frame('LIVE');
  expect(await sendFrame(live,'LIVE')).toBe(true);
  expect((await read('dashboard/overview','LIVE')).autonomousControl.city.customersInside).toBe(0);
  expect(officeReport(dbManager.getDb('LIVE'),'LIVE','OFFICE').parts[0]).toContain('Khách trong tòa nhà 0');
  expect((await read('office-state')).snapshot).toEqual(f);
  await put({jumpToIsoOrHm:'09:22'}).expect(200);
  expect(await sendFrame({...f,updatedAt:Date.now()})).toBe(false);
  expect((await read('dashboard/overview')).autonomousControl.city).toBeNull();
  expect(officeReport(db,'SIMULATION','OFFICE').parts[0]).not.toContain('Khách trong tòa nhà 3');
});

it.each([1,2,5,10,30,60])('keeps x%i and pause in both screens',async speedMultiplier=>{
  await put({clockMode:'SIMULATED',speedMultiplier,paused:true}).expect(200);
  const a=(await read('dashboard/overview')).workingTime,b=(await read('office-state')).workingTime;
  expect(a).toEqual(b);expect(b.config.speedMultiplier).toBe(speedMultiplier);expect(b.config.isPaused).toBe(true);
});

it('rejects overlapping shifts, impossible times, and LIVE simulation controls',async()=>{
  const slots=getWorkingTimeState(db,'SIMULATION').config.scheduleSlots;
  slots[1].startHm='07:00';
  await put({scheduleSlots:slots}).expect(400);
  await put({jumpToIsoOrHm:'28:75'}).expect(400);
  await put({jumpToIsoOrHm:'09:20'},'LIVE').expect(400);
  await put({paused:true},'LIVE').expect(400);
  expect((await read('office-state','LIVE')).workingTime.config.clockMode).toBe('REALTIME');
});

it('prevents duplicate customers, skipped steps and stale changes to an edited file',async()=>{
  const customer={fullName:'Khách thử hai tab',phone:'090-980-9090'};
  const {body}=await post('customers',customer).expect(201);
  await post('customers',{...customer,phone:'+84909809090'}).expect(409);
  const {body:c}=await post('cases',{title:'Thử chuyển bước',customerId:body.id}).expect(201);
  const url='cases/'+c.id+'/advance';
  const next=()=>post(url,{expectedStage:'CUSTOMER_ARRIVED'});
  const results=await Promise.all([next(),next()]);
  expect(results.map(r=>r.status).sort()).toEqual([200,409]);
  const current=(await read('office-state')).cases.find((r:OfficeCaseRow)=>r.id===c.id);
  expect(current.stage).toBe('RECEPTION_CHECKIN');
  expect(JSON.parse(current.handover_history_json)).toHaveLength(2);
  expect((await read('cases')).cases.find((r:{id:number})=>r.id===c.id).assignedEmployeeCode).toBe(current.assigned_employee_code);
  await post(url,{cancel:true}).expect(200);
  const dash=await read('dashboard/overview'),state=await read('office-state');
  const queue=orderedCases<OfficeCaseRow>(state.cases);
  expect(dash.pendingTasks.map((r:{id:number})=>r.id)).toEqual(queue.slice(0,8).map(c=>c.id));
  const t=dash.taskBreakdown;
  expect(t.total).toBe(t.pending+t.overdue+t.inProgress+t.done);
  expect(t.total+t.cancelled).toBe(state.cases.length);
});

it('rejects duplicate receipts and counts held stock only once',async()=>{
  const product=(await read('components')).components[0];
  const item={componentId:product.id,qty:2,referenceCode:'PN-TEST-38'};
  await post('inventory/inbound',item).expect(200);
  await post('inventory/inbound',{...item,referenceCode:' pn-test-38 '}).expect(400);
  expect(db.prepare('SELECT stock_qty FROM components WHERE id=?').get(product.id)?.stock_qty).toBe(product.stockQty+2);
  db.prepare('UPDATE components SET reserved_qty=stock_qty WHERE id=?').run(product.id);
  const {kpis}=await read('dashboard/overview');
  const rows=db.prepare('SELECT stock_qty-reserved_qty AS n,min_stock FROM components').all();
  expect(kpis.outOfStockCount).toBe(rows.filter(r=>Number(r.n)<=0).length);
  expect(kpis.lowStockCount).toBe(rows.filter(r=>Number(r.n)>0&&Number(r.n)<=Number(r.min_stock)).length);
});

it('keeps HR exceptions and check-out consistent in the office, meeting and dashboard',async()=>{
  const workDate='2026-12-21';
  const r={employeeCode:'NV-003',workDate};
  await post('attendance/clock',{...r,checkInTime:'08:07'}).expect(200);
  await post('attendance/clock',{...r,checkOutTime:'17:55'}).expect(200);
  const log=db.prepare('SELECT * FROM daily_attendance_logs WHERE employee_code=? AND work_date=?').get(r.employeeCode,workDate);
  expect(log).toMatchObject({check_in_time:'08:07',check_out_time:'17:55',source:'MANUAL_HR'});
  db.prepare("UPDATE daily_attendance_logs SET status='ON_LEAVE',check_in_time=NULL WHERE employee_code='NV-002' AND work_date=?").run(workDate);
  const office=await read('office-state');
  expect(office.employees.find((e:{code:string})=>e.code==='NV-002').status).toBe('ON_LEAVE');
  expect((await read('dashboard/overview')).autonomousControl.staffBreakdown.onLeave).toBeGreaterThan(0);
  const meeting=(await post('autonomous/meetings',{title:'Họp thử'}).expect(201)).body.meeting;
  expect(meeting.attendeeCodes).not.toContain('NV-002');
  expect((await read('office-state')).activeMeeting.id).toBe(meeting.id);
  await post('autonomous/meetings/'+meeting.id+'/complete').expect(200);
  expect((await read('dashboard/overview')).autonomousControl.activeMeetings).toHaveLength(0);
});

it('protects schedule drafts across tabs while allowing unrelated clock controls',async()=>{
  const {config}=await read('autonomous/time');
  const expectedSchedule=JSON.stringify([config.payrollCutoffDay,config.payrollPayDay,config.scheduleSlots]);
  await put({speedMultiplier:10}).expect(200);
  await put({expectedSchedule,payrollPayDay:12}).expect(200);
  await put({expectedSchedule,payrollPayDay:11}).expect(409);
  await put({payrollCutoffDay:29}).expect(400);
  expect((await read('office-state')).workingTime.config.payrollPayDay).toBe(12);
  expect((await read('dashboard/overview')).workingTime.config.payrollPayDay).toBe(12);
});

it('blocks assigning a reception case when the whole department is on leave',async()=>{
  db.prepare(`UPDATE daily_attendance_logs SET status='ON_LEAVE',source='MANUAL_HR' WHERE work_date='2026-12-21'
    AND employee_code IN (SELECT code FROM employees WHERE department_id='ROOM_RECEPTION')`).run();
  const customerId=(await read('customers')).customers[0].id;
  const before=(await read('cases')).cases.length;
  await post('cases',{title:'Kiểm tra nghỉ phép',customerId}).expect(409);
  expect((await read('cases')).cases).toHaveLength(before);
});

for(const mode of ['SIMULATION','LIVE'] as const){
  it.each(['departments','employees','cases','components','customers','orders','quotations','scenarios','suppliers','inventory/transactions',
    'autonomous/time','autonomous/events','voice/status','payroll?month=2026-12','attendance?month=2026-12','attendance/daily?date=2026-12-21',
    'dashboard/overview','office-state','reports/brief','reports/schedules','zalo/config','auth/me','auth/audit-logs','payroll/adjustments'])(mode+' reads %s as JSON',async path=>{
      const res=await request(app).get('/api/'+path).set(auth(mode)).expect(200).expect('Content-Type',/json/);
      expect(Object.keys(res.body).length).toBeGreaterThan(0);
      expect(res.body.error).toBeUndefined();
    });
}
