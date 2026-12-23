import {afterEach,beforeEach,it,expect,vi} from 'vitest';
import {randomUUID} from 'node:crypto';
import request from 'supertest';
import {dbManager} from '../server/db/connection';
import {createApp} from '../server/app';
import {changePolicy,cycleStatus,recipientId,runPayrollClock,sendNextPayout} from '../server/services/payrollCycle';
import {suppressPayoutDelivery,approveMonthlyPayroll,recordEmployeeClockEvent,markPayrollPaid} from '../server/services/hrPayrollService';
import {updateWorkingTimeConfig} from '../server/services/workingTimeService';
import {sseHub} from '../server/services/sseHub';
import {PaydayDialogue} from '../src/office/simulation/payday';

const app=createApp({localOnly:true}),mode='SIMULATION',month='2028-12';
const sim=()=>dbManager.getDb(mode);
const time=(date:string,hm='09:00')=>updateWorkingTimeConfig(sim(),mode,{isPaused:true,jumpToIsoOrHm:date+'T'+hm+':00+07:00'});
const run=()=>runPayrollClock(sim(),mode);
const enable=(recipient:string|null=null)=>changePolicy(sim(),mode,0,true,recipient);
const status=()=>cycleStatus(sim(),month);
const records=()=>sim().prepare('SELECT * FROM payroll_records WHERE month=? ORDER BY employee_code').all(month);
const due=()=>{time('2029-01-05','08:00');run();};
const draft=()=>{enable();time('2028-12-28','18:00');run();};
let token='';
const post=(path:string,body:object)=>request(app).post('/api/'+path).set('Authorization',token).send(body);
const mic=(text='Phát lương cho toàn bộ nhân viên tháng này.')=>post('voice/command',{text,source:'MIC',requestId:randomUUID()});
const confirm=(confirmationId:string)=>post('voice/confirm',{confirmationId});
beforeEach(async()=>{
  dbManager.configure({inMemory:true});
  time('2028-12-10');
  token='Bearer '+(await request(app).post('/api/auth/login').send({username:'admin',password:'Admin@123'}).expect(200)).body.token;
});
afterEach(()=>{vi.restoreAllMocks();dbManager.closeAll();});

it('is opt-in and rejects stale policy changes, LIVE and offline destinations',async()=>{
  expect(status().enabled).toBe(false);
  const action={enabled:true,revision:0,recipient:null};
  await post('payroll/policy',action).set('X-TechPC-Mode','LIVE').expect(400);
  await post('payroll/policy',{...action,recipient:'unpaired'}).expect(409);
  await post('payroll/policy',action).expect(200);
  await post('payroll/policy',{...action,enabled:false}).expect(409);
  expect(status().enabled).toBe(true);
  expect(dbManager.getDb('LIVE').prepare('SELECT enabled_from FROM payroll_policy').get()?.enabled_from).toBeNull();
});
it('closes at 18 ICT, reconciles the final days, pays at 08 ICT and ignores a rewind',async()=>{
  enable();
  time('2028-12-28','17:59');run();expect(records()).toHaveLength(0);
  time('2028-12-28','18:00');run();run();
  expect(status().error).toBeNull();
  const before=records();
  expect(before).toHaveLength(30);
  expect(before.every(r=>r.status==='DRAFT')).toBe(true);
  time('2029-01-05','07:59');run();expect(records()).toEqual(before);
  due();
  const after=records();
  expect(after.every(r=>r.status==='PAID'&&r.paid_at==='2029-01-05T01:00:00.000Z')).toBe(true);
  expect(Number(after[0].work_days)).toBeGreaterThan(Number(before[0].work_days));
  time('2028-12-28','18:00');run();due();run();
  expect(records()).toEqual(after);
  expect(status().target).toBe('2029-01');
  const overview=(await request(app).get('/api/dashboard/overview').set('Authorization',token).expect(200)).body;
  expect(overview.kpis.payrollPaid).toEqual({total:after.reduce((v,r)=>v+Number(r.net_salary),0),periods:1,latest:month});
});
it('honours changed dates and manual absences, skips Sundays, and catches up across New Year',()=>{
  enable();
  updateWorkingTimeConfig(sim(),mode,{payrollCutoffDay:25,payrollPayDay:7});
  recordEmployeeClockEvent(sim(),mode,{employeeCode:'NV-001',workDate:'2028-12-20',status:'ABSENT'});
  time('2028-12-25','18:00');run();expect(status().closed).toBe(true);
  due();expect(records()[0].status).toBe('DRAFT');
  time('2029-01-08');run();expect(records()[0].status).toBe('PAID');
  expect(sim().prepare("SELECT count(*) n FROM daily_attendance_logs WHERE work_date='2028-12-20'").get()?.n).toBe(30);
  expect(sim().prepare("SELECT count(*) n FROM daily_attendance_logs WHERE work_date='2028-12-24'").get()?.n).toBe(0);
  expect(sim().prepare("SELECT status FROM daily_attendance_logs WHERE employee_code='NV-001' AND work_date='2028-12-20'").get()?.status).toBe('ABSENT');
});
it('does not backpay after a large time jump or after disabling the schedule',()=>{
  enable();time('2030-02-07');run();expect(status().error).toBeTruthy();
  changePolicy(sim(),mode,status().revision,false,null);due();expect(records()).toHaveLength(0);
});
it('rolls back a failed payout without emitting phantom approvals or payments',()=>{
  enable();
  sim().exec("CREATE TRIGGER failpay BEFORE UPDATE ON payroll_records WHEN NEW.status='PAID' BEGIN SELECT RAISE(ABORT,'test failure'); END;");
  const emit=vi.spyOn(sseHub,'emit');
  due();
  expect(records()).toHaveLength(0);expect(status().error).toBeTruthy();
  expect(emit.mock.calls.some(c=>JSON.stringify(c[2]).includes('PAID')||JSON.stringify(c[2]).includes('APPROVED'))).toBe(false);
});
it('separates the Mic action from sending a report, requires approval and consumes confirmation once',async()=>{
  draft();
  expect((await mic()).body.intent).toBe('PAYROLL_BLOCKED');
  approveMonthlyPayroll(sim(),mode,month,'NV-001');
  const action=(await mic()).body;
  expect(action.requiresConfirmation).toBe(true);
  expect(action.intent).toBe('PAY_SIMULATION');
  expect(records()[0].status).toBe('APPROVED');
  await confirm(action.confirmationId).expect(200);
  await confirm(action.confirmationId).expect(400);
  expect((await mic()).body.intent).toBe('PAYROLL_BLOCKED');
  expect(records().every(r=>r.status==='PAID')).toBe(true);
  expect(()=>markPayrollPaid(sim(),mode,month,'NV-001')).toThrow(/PAID/);
});
it('revalidates a spoken approval after the amount changes',async()=>{
  draft();approveMonthlyPayroll(sim(),mode,month,'NV-001');
  time('2029-01-01');
  const result=(await mic('Phát lương cho tất cả nhân viên tháng trước')).body;
  expect(result.requiresConfirmation).toBe(true);
  sim().prepare('UPDATE payroll_records SET net_salary=net_salary+1 WHERE month=?').run(month);
  await confirm(result.confirmationId).expect(400);
  expect(records()[0].status).toBe('APPROVED');
});
it('never pays in LIVE or treats a question or cancellation as a payment',async()=>{
  draft();approveMonthlyPayroll(sim(),mode,month,'NV-001');
  await mic().set('X-TechPC-Mode','LIVE').expect(403);
  for(const phrase of ['Không phát lương cho toàn bộ nhân viên tháng này','Phát lương cho toàn bộ nhân viên tháng này?','Phát lương nhân viên'])
    expect((await mic(phrase)).body.intent).not.toBe('PAY_SIMULATION');
  expect(records()[0].status).toBe('APPROVED');
});
it('delivers only a summary once, even with concurrent senders',async()=>{
  enable(recipientId('paired'));due();
  const bot={recipient:()=>({key:'paired'}),send:vi.fn(async (_text:string)=>true)};
  await Promise.all([sendNextPayout(sim(),bot),sendNextPayout(sim(),bot)]);
  expect(bot.send).toHaveBeenCalledTimes(1);
  expect(bot.send.mock.calls[0][0]).toContain('30 nhân viên');
  expect(bot.send.mock.calls[0][0]).not.toMatch(/NV-|đồng|₫/);
  expect(status().delivery).toBe('SENT');
});
it.each(['changed','timeout'])('never resends after %s',async(reason)=>{
  enable(recipientId('paired'));due();
  const bot={recipient:()=>({key:reason==='changed'?'other':'paired'}),send:vi.fn(async()=>{throw Error('timeout');})};
  await sendNextPayout(sim(),bot);await sendNextPayout(sim(),bot);
  expect(bot.send).toHaveBeenCalledTimes(reason==='changed'?0:1);
  expect(status().delivery).toBe(reason==='changed'?'CANCELLED':'UNCONFIRMED');
});
it('gives the accountant the first turn, waits for busy staff and leaves meeting speech intact',()=>{
  const dialogue=new PaydayDialogue();
  const staff=[{code:'a',departmentId:'ROOM_ACCOUNTING'},{code:'b',departmentId:'ROOM_HR'},{code:'c',departmentId:'ROOM_SALES'}] as const;
  const actors=new Map(staff.map(s=>[String(s.code),{visible:true,goalKind:'DESK',waypoints:[],speech:null as string|null}]));
  actors.get('b')!.goalKind='MEETING';
  actors.get('c')!.speech='Đang tư vấn';
  dialogue.announce(month,'PAID',0);
  dialogue.step([...staff],actors,1);
  expect(actors.get('a')!.speech).toContain('Đã chi');
  expect(actors.get('c')!.speech).toBe('Đang tư vấn');
  expect(actors.get('b')!.speech).toBeNull();
  actors.get('b')!.goalKind='DESK';
  dialogue.step([...staff],actors,4000);
  expect(actors.get('b')!.speech).toContain('nhận lương');
});

it('does not leave a pending external delivery when a paired installation runs offline',async()=>{
  suppressPayoutDelivery(sim());
  enable(recipientId('paired'));due();
  const sender={recipient:()=>({key:'paired'}),send:vi.fn(async()=>true)};
  await sendNextPayout(sim(),sender);
  expect(sender.send).not.toHaveBeenCalled();
  expect(status().delivery).toBe('OFF');
});
it('reports the last paid period and skips it when enabling the next run',()=>{
  draft();approveMonthlyPayroll(sim(),mode,month,'NV-001');
  markPayrollPaid(sim(),mode,month,'NV-001');
  changePolicy(sim(),mode,status().revision,false,null);
  expect(status().latest).toBe(month);
  expect(status().target).toBe('2029-01');
});
