import {afterAll,beforeAll,expect,it} from 'vitest';
import request from 'supertest';
import {dbManager} from '../server/db/connection';
import {createApp} from '../server/app';
import {commissionByEmployee,salesLedger} from '../server/services/salesLedger';
import {officeReport} from '../server/services/officeReports';
import {createEnterpriseMeeting,scanAndTriggerEnterpriseEvents} from '../server/services/meetingEventService';
import {caseDialogue} from '../src/office/simulation/conversation';
import {dayStops} from '../src/office/simulation/dayStops';
import {DEFAULT_SCHEDULE_SLOTS} from '../shared/workingTime';
import {workMonth} from '../server/services/operations';

dbManager.configure({inMemory:true});
const app=createApp(),db=dbManager.getDb('SIMULATION');
let admin='',sales='';
const post=(path:string,body:object={},token=admin)=>request(app).post('/api/'+path).set('Authorization',token).send(body);
const read=async(path:string,token=admin)=>(await request(app).get('/api/'+path).set('Authorization',token).expect(200)).body;
const jump=(time:string,extra:object={})=>request(app).put('/api/autonomous/time').set('Authorization',admin)
  .send({clockMode:'SIMULATED',paused:true,jumpToIsoOrHm:'2026-12-21T'+time+':00+07:00',...extra});
beforeAll(async()=>{
  const login=async(username:string,password:string)=>'Bearer '+(await request(app).post('/api/auth/login').send({username,password}).expect(200)).body.token;
  admin=await login('admin','Admin@123');sales=await login('sales','TechPC@123');
  await jump('09:00').expect(200);
});
afterAll(()=>dbManager.closeAll());

it('recomputes deadlines in both views and after rewinding the clock',async()=>{
  const c=db.prepare("SELECT id FROM cases WHERE stage='SALES_CONSULTING'").get()!;
  db.prepare("UPDATE cases SET deadline='2026-12-21T09:10:00+07:00',is_overdue=0 WHERE id=?").run(c.id);
  for(const [time,late] of [['09:15',true],['09:00',false]] as const){
    await jump(time).expect(200);
    const row=(await read('office-state')).cases.find((r:{id:number})=>r.id===c.id);
    expect(!!row.is_overdue).toBe(late);
    expect((await read('dashboard/overview')).operations.queue.find((r:{code:string})=>r.code===row.code).late).toBe(late);
  }
});
it('respects all 8 tour stops and refuses stale cross-tab clock updates',async()=>{
  const before=await read('autonomous/time');
  const steps=dayStops(DEFAULT_SCHEDULE_SLOTS);
  expect(steps).toHaveLength(8);
  let expectedClock=before.config.updatedAt;
  for(const step of steps){
    const {body}=await jump(step.hm,{expectedClock}).expect(200);
    expect(body.clock.hm).toBe(step.hm);expectedClock=body.config.updatedAt;
  }
  await jump('09:15',{expectedClock:before.config.updatedAt}).expect(409);
  await jump('09:15',{expectedClock}).expect(200);
});
it('publishes actual minutes at closing, tracks owners once and keeps stock incidents open until fixed',async()=>{
  const part=db.prepare('SELECT id,sku FROM components ORDER BY id LIMIT 1').get()!;
  const change=(n:number)=>db.prepare('UPDATE components SET stock_qty=reserved_qty+? WHERE id=?').run(n,part.id);
  const scan=()=>scanAndTriggerEnterpriseEvents(db,'SIMULATION');
  const event=()=>db.prepare('SELECT id,status FROM enterprise_events WHERE event_key=?').get('OOS:'+part.sku)!;
  change(0);scan();expect(event().status).toBe('OPEN');
  const id=Number(event().id);
  const m=createEnterpriseMeeting(db,'SIMULATION',{title:'Thiếu GPU',agenda:'Lịch nhập linh kiện',actorCode:'NV-001',meetingType:'INVENTORY_REVIEW',eventId:id,departmentIds:['ROOM_TECH','ROOM_WAREHOUSE']});
  expect(m.actionItems).toHaveLength(0);
  expect(event().status).toBe('IN_MEETING');
  const snapshot=await read('autonomous/time');
  await jump('10:00',{expectedClock:snapshot.config.updatedAt}).expect(409);
  const path='autonomous/meetings/'+m.id;
  const summary='Kho xác nhận phương án nhập hàng trong hôm nay';
  await post(path+'/complete',{summary}).expect(200);
  await post(path+'/complete',{summary}).expect(400);
  expect(event().status).toBe('OPEN');
  const completed=(await read('dashboard/overview')).operations.meetings[0];
  expect(completed.minutesSummary).toContain(summary);
  const item=completed.actionItems[0];
  const done=path+'/actions/'+item.assigneeCode;
  await post(done,{},sales).expect(409);
  await post(done).expect(200);
  await post(done).expect(409);
  expect((await read('office-state')).meetings[0].actionItems[0].completedBy).toBeTruthy();
  expect(officeReport(db,'SIMULATION','DAY').parts.join('')).toContain('Việc sau họp');
  change(10);scan();expect(event().status).toBe('RESOLVED');
  change(0);scan();scan();expect(event()).toMatchObject({id,status:'OPEN'});
  change(10);scan();
});
it('does not issue fictional minutes on an immediate cancellation',async()=>{
  const m=createEnterpriseMeeting(db,'SIMULATION',{title:'Họp nhanh',agenda:'Dừng',actorCode:'NV-001',meetingType:'EMERGENCY',departmentIds:['ROOM_TECH']});
  const r=await post('autonomous/meetings/'+m.id+'/complete').expect(200);
  expect(r.body.meeting.actionItems).toHaveLength(0);
  expect(r.body.meeting.minutesSummary).toContain('sớm');
});
it('does not equate order creation date, a legacy balance and the date cash arrived',()=>{
  const order=db.prepare('SELECT id,case_id FROM orders ORDER BY id LIMIT 1').get()!;
  db.exec('BEGIN');
  try{
    db.prepare("UPDATE orders SET paid_amount=5000,sales_owner='NV-007',fulfillment_status='COMPLETED',created_at='2026-10-03T08:00:00Z' WHERE id=?").run(order.id);
    db.prepare("UPDATE cases SET assigned_employee_code='NV-002' WHERE id=?").run(order.case_id);
    const before=salesLedger(db,'2026-12-01');
    const insert=db.prepare("INSERT INTO order_receipts(order_id,amount,paid_before,actor_code,received_at) VALUES (?,?,?,'NV-001',?)");
    insert.run(order.id,2000,1000,'2026-11-30T16:59:59Z');
    insert.run(order.id,2000,3000,'2026-11-30T17:00:00Z');
    const result=salesLedger(db,'2026-12-01');
    expect(result.today.revenue).toBe(2000);expect(result.days[5].revenue).toBe(2000);
    expect(result.undated).toBe(before.undated-4000);
    expect(commissionByEmployee(db,'2026-11').get('NV-007')).toBe(2000);
    expect(commissionByEmployee(db,'2026-12').get('NV-002')).toBeUndefined();
    expect(commissionByEmployee(db,'2026-10').get('NV-007')).toBe(1000);
  }finally{db.exec('ROLLBACK');}
});
it('counts a dossier once per employee in the performance panel and masks HR scope',async()=>{
  const c=db.prepare("SELECT id FROM cases WHERE stage='SALES_CONSULTING'").get()!;
  const entry={timestamp:'2026-12-20T20:00:00Z',fromEmployeeCode:'NV-007'};
  const before=workMonth(db,'2026-12').find(p=>p.code==='NV-007')!.handled;
  db.prepare("UPDATE cases SET handover_history_json=? WHERE id=?").run(JSON.stringify([entry,entry]),c.id);
  expect(workMonth(db,'2026-12').find(p=>p.code==='NV-007')!.handled).toBe(before+1);
  expect((await read('dashboard/overview',sales)).operations.staff).toEqual([]);
});
it.each([['Khách hàng nào đang chờ lâu nhất?','QUEUE_QUERY'],['Hồ sơ quá hạn','QUEUE_QUERY'],['Kiểm tra linh kiện sắp hết hàng','LOW_STOCK'],['Doanh thu hôm nay được bao nhiêu?','REVENUE_QUERY']])('handles voice intent %s',async(text,intent)=>{
  const r=await post('voice/command',{text}).expect(200);expect(r.body.intent).toBe(intent);
  if(intent==='REVENUE_QUERY')expect(r.body.data.revenue).toBe((await read('dashboard/overview')).kpis.receivedToday);
});
it('uses approved amounts, remaining balances, actual shortages and case budgets in dialogue',()=>{
  expect(caseDialogue('ROOM_ACCOUNTING',{stage:'QA_TESTING',balance_due:4300000},1,false,false)[1]).toContain('4.300.000');
  expect(caseDialogue('ROOM_QUOTATION',{stage:'PENDING_APPROVAL',quote_total:25700000},1,false,false)[1]).toContain('25.700.000');
  expect(caseDialogue('ROOM_RECEPTION',{stage:'WAREHOUSE_STOCK_CHECK',short_sku:'RTX-TEST'},1,false,false)[1]).toContain('RTX-TEST');
  expect(caseDialogue('ROOM_SALES',{stage:'SALES_CONSULTING',customer_budget:35000000},1,false,false)[0]).toContain('35 triệu');
});
it('distinguishes early departure, leave, absence and invalid overtime',async()=>{
  const base={employeeCode:'NV-007',workDate:'2026-09-01'};
  const record=(data:object)=>post('attendance/clock',{...base,...data}).set('X-TechPC-Mode','LIVE');
  const r=await record({checkInTime:'08:15',checkOutTime:'17:00'}).expect(200);
  expect(r.body.log).toMatchObject({lateMinutes:15,earlyLeaveMinutes:30});
  await record({checkInTime:'08:15',checkOutTime:'08:15'}).expect(400);
  await record({checkInTime:'08:15',checkOutTime:'09:00',overtimeHours:1}).expect(400);
  await record({status:'ABSENT',checkInTime:'08:30'}).expect(400);
  for(const status of ['ON_LEAVE','ABSENT']){
    expect((await record({status}).expect(200)).body.log).toMatchObject({status,checkInTime:null,checkOutTime:null,lateMinutes:0,earlyLeaveMinutes:0});
  }
  await post('attendance/clock',{...base,status:'ON_LEAVE'},sales).expect(403);
});

it('blocks a stale payroll from the Zalo reporting pipeline without sending anything',()=>{
  const month=String(db.prepare('SELECT month FROM payroll_records LIMIT 1').get()!.month);
  db.exec('BEGIN');
  try{
    db.prepare('INSERT OR REPLACE INTO payroll_refresh(month,amounts_dirty) VALUES(?,1)').run(month);
    expect(()=>officeReport(db,'SIMULATION','PAYROLL',month)).toThrow(/tính lại/);
  }finally{db.exec('ROLLBACK');}
});
it('recognizes the local upgrade without sharing authenticated endpoints between versions',async()=>{
  const health=await request(app).get('/api/health').set('Origin','http://127.0.0.1:5371').expect(200);
  expect(health.headers['access-control-allow-origin']).toBe('http://127.0.0.1:5371');
  const secure=await request(app).get('/api/office-state').set('Origin','http://127.0.0.1:5371').expect(401);
  expect(secure.headers['access-control-allow-origin']).toBeUndefined();
});

it('disables bot and scheduled external mutations on the local test server',async()=>{
  const local=createApp({localOnly:true});
  expect((await request(local).get('/api/health').expect(200)).body.localOnly).toBe(true);
  await request(local).post('/api/zalo-bot/send').send({}).expect(503);
  await request(local).post('/api/reports/schedules').send({}).expect(503);
  await request(local).get('/api/dashboard/overview').set('Authorization',admin).expect(200);
});
