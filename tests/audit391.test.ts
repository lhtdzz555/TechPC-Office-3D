import {afterAll,beforeAll,it,expect} from 'vitest';
import request from 'supertest';
import {createApp} from '../server/app';
import {dbManager} from '../server/db/connection';

dbManager.configure({inMemory:true});
const app=createApp(),live=dbManager.getDb('LIVE'),sim=dbManager.getDb('SIMULATION');
let token='';
beforeAll(async()=>{
  token=(await request(app).post('/api/auth/login').send({username:'admin',password:'Admin@123'}).expect(200)).body.token;
});
afterAll(()=>dbManager.closeAll());
const auth=(mode='LIVE')=>({Authorization:'Bearer '+token,'X-TechPC-Mode':mode});
const post=(p:string,b:object,mode='LIVE')=>request(app).post('/api/'+p).set(auth(mode)).send(b);
const edit=(body:object)=>request(app).put('/api/attendance').set(auth()).send(body);
const clock=(date:string,extras:object={})=>post('attendance/clock',{employeeCode:'NV-007',workDate:date,checkInTime:'08:00',...extras});

it('LIVE ignores untouched starter rows but preserves daily totals, OT edits, approvals and payment locks',async()=>{
  const period={month:'2026-09'};
  const synth=()=>post('attendance/synthesize',period);
  const calculate=()=>post('payroll/calculate',period);
  const approve=()=>post('payroll/approve',period);
  const pay=()=>post('payroll/mark-paid',{...period,voucherCode:'QA-0001'});
  const records=async()=>(await request(app).get('/api/attendance?month='+period.month).set(auth()).expect(200)).body.records;
  expect(live.prepare('SELECT COUNT(*) AS n FROM attendance_records').get()?.n).toBe(0);
  live.exec("INSERT INTO attendance_records(employee_id,month,work_days,standard_days,leave_days,absent_days,overtime_hours,shift_type) SELECT id,'2026-09',26,26,0,0,0,'HC' FROM employees ORDER BY id");
  expect(await records()).toHaveLength(0);
  await calculate().expect(400);
  await synth().expect(400);
  await clock('2026-09-01').expect(200);
  await calculate().expect(400);
  const first=(await synth().expect(200)).body.records;
  expect(first).toHaveLength(1);
  expect(first[0]).toMatchObject({employeeCode:'NV-007',workDays:1});
  const adjust={...first[0],expectedOvertime:0,overtimeHours:2};
  await edit(adjust).expect(200);
  await edit(adjust).expect(400);
  await clock('2026-09-02',{overtimeHours:1}).expect(200);
  await post('attendance/clock',{employeeCode:'NV-007',workDate:'2026-09-02',checkOutTime:'18:00'}).expect(200);
  for(let i=0;i<2;i++)expect((await synth().expect(200)).body.records[0]).toMatchObject({workDays:2,overtimeHours:3});
  expect((await calculate().expect(200)).body.records).toHaveLength(1);
  await approve().expect(200);
  await clock('2026-09-03').expect(200);
  await pay().expect(400);
  await calculate().expect(400);
  await synth().expect(200);
  await pay().expect(400);
  expect((await calculate().expect(200)).body.records[0]).toMatchObject({workDays:3,status:'DRAFT'});
  await pay().expect(400);
  await approve().expect(200);
  await synth().expect(200);
  await pay().expect(200);
  await pay().expect(400);
  await clock('2026-09-04').expect(400);
  await edit(adjust).expect(400);
  await synth().expect(400);
  expect(await records()).toHaveLength(1);
});
it('respects a manually entered month and prevents voucher reuse',async()=>{
  const month='2026-10';
  await edit({month,employeeId:7,workDays:12,overtimeHours:4}).expect(200);
  await clock('2026-10-01').expect(200);
  expect((await post('attendance/synthesize',{month}).expect(200)).body.records[0]).toMatchObject({workDays:12,overtimeHours:4});
  await post('payroll/calculate',{month}).expect(200);
  await post('payroll/approve',{month}).expect(200);
  await post('payroll/mark-paid',{month,voucherCode:' qa-0001 '}).expect(400);
});
it.each([-1,25,'bad'])('rejects invalid daily overtime %s',async overtimeHours=>{
  await clock('2026-11-03',{overtimeHours}).expect(400);
});
it('rejects impossible days, shifts and negative hours',async()=>{
  await clock('2099-01-01').expect(400);
  await clock('2026-02-29').expect(400);
  await clock('2026-11-03',{checkOutTime:'07:00'}).expect(400);
  for(const body of [{workDays:29},{shiftType:'?ERROR'},{overtimeHours:-1}]){
    await edit({month:'2026-02',employeeId:7,...body}).expect(400);
  }
});
const sample=sim.prepare('SELECT id,code,customer_id FROM cases ORDER BY id LIMIT 1').get()!;
const part=sim.prepare('SELECT id,sku,category FROM components WHERE stock_qty>reserved_qty ORDER BY id LIMIT 1').get()!;
const item={componentId:part.id,qty:1};
const reserve={caseId:sample.id,caseCode:sample.code,items:[item]};
const sales=(p:string,b:object)=>post(p,b,'SIMULATION');
it.each([0,-1,0.5,1e24])('rejects invalid quantities %s before saving anything',async qty=>{
  const items=[{...item,qty}];
  await sales('cases',{title:'QA',customerId:sample.customer_id,configItems:items}).expect(400);
  await sales('quotations',{...reserve,items}).expect(400);
  await sales('inventory/reserve',{...reserve,items}).expect(400);
});
it('rejects missing, unknown and duplicate components',async()=>{
  for(const items of [[item,item],[item,{componentId:9999999,qty:1}]]){
    await sales('cases',{title:'QA',customerId:sample.customer_id,configItems:items}).expect(400);
    await sales('compatibility/check',{items}).expect(400);
    await sales('inventory/reserve',{...reserve,items}).expect(400);
    await sales('quotations',{...reserve,items}).expect(400);
  }
  await sales('inventory/reserve',{...reserve,items:[]}).expect(400);
});
it('rejects a conflicting case reference for both reserve and release',async()=>{
  for(const action of ['reserve','release'])await sales('inventory/'+action,{...reserve,caseCode:'BAD-CODE'}).expect(400);
});
it.each([{discountAmount:1e12},{serviceFee:-50},{taxRate:8},{taxRate:-1}])('rejects impossible quotation totals %j',async patch=>{
  await sales('quotations',{...reserve,...patch}).expect(400);
});
it('rejects negative prices, fractional inventory levels and duplicate SKUs',async()=>{
  await sales('components',{sku:' '+String(part.sku).toLowerCase()+' ',category:part.category,name:'QA'}).expect(400);
  for(const body of [{sellPrice:-1},{costPrice:-50},{minStock:1.5}]){
    await request(app).patch('/api/components/'+part.id).set(auth('SIMULATION')).send(body).expect(400);
  }
});
