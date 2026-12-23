import {afterAll,beforeAll,it,expect} from 'vitest';
import request from 'supertest';
import {createApp} from '../server/app';
import {dbManager} from '../server/db/connection';
import {getStageDef,WORKFLOW_STAGES} from '../shared/workflow';
import {stations,deskCodes,deskFor} from '../shared/officeStations';
import {getRoomSpec} from '../src/three/config/officeLayout';
import {inspectPosition} from '../src/three/navigation/workplace';
import {findOfficePath} from '../src/three/navigation/pathfinding';
import type {Employee} from '../shared/types';

const app=createApp();
dbManager.configure({inMemory:true});
const db=dbManager.getDb('SIMULATION');
let token='';
beforeAll(async()=>{
  const r=await request(app).post('/api/auth/login').send({username:'admin',password:'Admin@123'});
  token=r.body.token;
});
afterAll(()=>dbManager.closeAll());
const post=(url:string,data:object={})=>request(app).post('/api/'+url)
  .set('Authorization','Bearer '+token).set('X-TechPC-Mode','SIMULATION').send(data);

it('checks all 30 employees, physical seats, department boundaries and orientation',()=>{
  const rows=db.prepare('SELECT * FROM employees').all();
  expect(rows).toHaveLength(30);
  const points=new Set<string>();
  for(const r of rows){
    const code=String(r.code), s=stations[code], room=getRoomSpec(s.departmentId);
    expect([r.department_id,r.seat_x,r.seat_z,r.seat_rot_y]).toEqual([s.departmentId,s.seatX,s.seatZ,s.seatRotY]);
    expect(s.seatX>room.xMin && s.seatX<room.xMax && s.seatZ>room.zMin && s.seatZ<room.zMax).toBe(true);
    points.add(s.seatX+','+s.seatZ);
    if(deskCodes.includes(code)){
      const d=deskFor(code);
      expect(d.x+0.64*Math.sin(d.yaw)).toBeCloseTo(s.seatX);
      expect(d.z+0.64*Math.cos(d.yaw)).toBeCloseTo(s.seatZ);
    }
    const actor={code,x:s.seatX,z:s.seatZ,goalKind:'DESK',waypoints:[],anim:'Work'};
    expect(inspectPosition(s as Employee,actor).atPost).toBe(true);
    expect(inspectPosition(s as Employee,{...actor,x:-7.3,z:3.1}).warning).toBe(true);
  }
  expect(points.size).toBe(30);
  expect(findOfficePath(17.15,-8.5,'ROOM_ASSEMBLY',[11.6,-0.8]).length).toBeGreaterThan(0);
  expect(findOfficePath(11.6,-0.8,'ROOM_WAREHOUSE',[17.15,-8.5]).length).toBeGreaterThan(0);
});

it('handles the 14 steps, assignments, stock, approval, QA, payment and warranty in sequence',async()=>{
  const sample=db.prepare("SELECT * FROM cases WHERE stage='SALES_CONSULTING'").get()!;
  const items=JSON.parse(String(sample.config_items_json));
  const create=await post('cases',{title:'Kiểm thử quy trình',customerId:sample.customer_id,customerBudget:sample.customer_budget,configItems:items}).expect(201);
  const id=create.body.id, path='cases/'+id+'/advance';
  const current=()=>db.prepare('SELECT c.*,e.department_id AS owner FROM cases c JOIN employees e ON e.code=c.assigned_employee_code WHERE c.id=?').get(id)!;
  const check=(n:number)=>{
    const r=current(), def=WORKFLOW_STAGES[n-1];
    expect(r.stage).toBe(def.stage);
    expect(r.owner).toBe(getStageDef(def.stage).departmentId);
    expect(r.department_id).toBe(r.owner);
    const history=JSON.parse(String(r.handover_history_json));
    expect(history).toHaveLength(n);
    expect(history[0].toStage).toBe(r.stage);
    if(n>1) expect(history[0].assignedEmployeeCode).toBe(r.assigned_employee_code);
  };
  check(1);
  for(let n=2;n<=6;n++){await post(path).expect(200);check(n);}
  await post(path).expect(400);
  const quote=(await post('quotations',{caseId:id,items,expectedVersion:0}).expect(201)).body.quotation;
  await post('quotations',{caseId:id,items,expectedVersion:0}).expect(409);
  check(7);
  await post(path).expect(400);
  await post('quotations/'+quote.id+'/issue').expect(400);
  await post('quotations/'+quote.id+'/approve').expect(200);
  const order=(await post('quotations/'+quote.id+'/convert-order').expect(201)).body.order;
  check(8);
  expect(order.sales_owner).toBe(current().assigned_employee_code);
  const before=db.prepare('SELECT stock_qty,reserved_qty FROM components WHERE id=?').get(items[0].componentId)!;
  const last=items.at(-1).componentId;
  const stock=db.prepare('SELECT stock_qty FROM components WHERE id=?').get(last)!;
  db.prepare('UPDATE components SET stock_qty=0 WHERE id=?').run(last);
  await post(path).expect(400);
  check(8);
  expect(db.prepare('SELECT stock_qty,reserved_qty FROM components WHERE id=?').get(items[0].componentId)).toEqual(before);
  db.prepare('UPDATE components SET stock_qty=? WHERE id=?').run(stock.stock_qty,last);
  for(let n=9;n<=11;n++){await post(path).expect(200);check(n);}
  expect(db.prepare("SELECT id FROM stock_reservations WHERE case_id=? AND status='RESERVED'").all(id)).toHaveLength(0);
  await post(path).expect(400);
  const pay='orders/'+order.id+'/payment';
  await post(pay,{amount:order.total_amount}).expect(400);
  await post(pay,{amount:1000}).expect(400);
  await post('cases/'+id+'/qa',{passed:true}).expect(200);
  await post('cases/'+id+'/qa',{passed:true}).expect(400);
  const overview=async()=>(await request(app).get('/api/dashboard/overview').set('Authorization','Bearer '+token).expect(200)).body;
  const revenue=(await overview()).kpis.revenue;
  await post(pay,{amount:1000,expectedPaidAmount:0}).expect(200);
  await post(pay,{amount:1000,expectedPaidAmount:0}).expect(409);
  expect((await overview()).kpis.revenue).toBe(revenue+1000);
  await post(path).expect(400);
  await post(pay,{amount:order.total_amount-1000}).expect(200);
  check(12);
  expect(db.prepare('SELECT SUM(amount) AS amount,COUNT(*) AS n FROM order_receipts WHERE order_id=?').get(order.id))
    .toMatchObject({amount:order.total_amount,n:2});
  expect(db.prepare('SELECT sales_owner FROM orders WHERE id=?').get(order.id)?.sales_owner).toBe(order.sales_owner);
  expect(current().assigned_employee_code).not.toBe(order.sales_owner);
  expect((await overview()).kpis.revenue).toBe(revenue+order.total_amount);
  await post(path).expect(200);check(13);
  await post(path).expect(400);
  await post(path,{targetStage:'WARRANTY_RMA'}).expect(200);check(14);
  expect(db.prepare('SELECT fulfillment_status FROM orders WHERE id=?').get(order.id)?.fulfillment_status).toBe('WARRANTY');
});

it('runs every demo as a separate case without advancing existing customer records',async()=>{
  const current=db.prepare('SELECT id,stage,assigned_employee_code FROM cases ORDER BY id').all();
  const templates=db.prepare('SELECT * FROM scenario_templates').all();
  expect(templates).toHaveLength(12);
  for(const t of templates){
    const result=await post('scenarios/run',{scenarioCode:t.code}).expect(201);
    const c=result.body.case;
    expect(c.stage).toBe(t.suggested_stage);
    expect(c.department_id).toBe(t.target_department);
    expect(stations[c.assigned_employee_code].departmentId).toBe(c.department_id);
  }
  expect(db.prepare('SELECT id,stage,assigned_employee_code FROM cases ORDER BY id').all().slice(0,current.length)).toEqual(current);
  await request(app).post('/api/scenarios/run').set('Authorization','Bearer '+token).set('X-TechPC-Mode','LIVE')
    .send({scenarioCode:templates[0].code}).expect(400);
});

it('serves a matching release and loads the operational dashboard',async()=>{
  const health=await request(app).get('/api/health').expect(200);
  expect(health.body.version).toBe('4.1.0');
  await request(app).get('/api/dashboard/overview').set('Authorization','Bearer '+token)
    .set('X-TechPC-Mode','SIMULATION').expect(200);
});
