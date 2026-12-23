import {randomUUID} from 'node:crypto';
import {getWorkingTimeState,saveSimulationSnapshot} from '../server/services/workingTimeService';
import {beforeAll,afterAll,expect,it,vi} from 'vitest';
import request from 'supertest';
import {createApp} from '../server/app';
import {dbManager} from '../server/db/connection';
import {botReport,getBot} from '../server/services/zaloBot';
import {officeReport} from '../server/services/officeReports';
import {payrollMonth,reportRequest,reportTypes} from '../shared/zaloReports';

const app=createApp();
const out:string[]=[];
let auth='',other='',month='';
const post=(path:string,body:object,mode='SIMULATION',token=auth)=>request(app).post('/api/voice/'+path)
  .set('Authorization',token).set('X-TechPC-Mode',mode).send(body);
const say=(text:string)=>post('command',{text});
const confirm=(confirmationId:string,mode='SIMULATION')=>post('confirm',{confirmationId},mode);
beforeAll(async()=>{
  dbManager.configure({inMemory:true});
  const sim=dbManager.getDb('SIMULATION');
  month=String(sim.prepare('SELECT month FROM payroll_records LIMIT 1').get()!.month);
  const token=async(username:string,password:string)=>'Bearer '+(await request(app).post('/api/auth/login').send({username,password})).body.token;
  auth=await token('admin','Admin@123');other=await token('sales','TechPC@123');
  vi.stubGlobal('fetch',vi.fn(async(url:string,opts:RequestInit)=>{
    if(url.endsWith('/getMe'))return Response.json({ok:true,result:{id:'fake-id',account_name:'Unit'}});
    if(url.endsWith('/getUpdates'))return new Promise<Response>((_,fail)=>opts.signal?.addEventListener('abort',()=>fail(new Error())));
    if(!url.endsWith('/sendMessage'))throw new Error();
    out.push(JSON.parse(String(opts.body)).text);
    return Response.json({ok:true,result:{message_id:String(out.length)}});
  }));
  const bot=getBot(dbManager.getDb('LIVE'));
  await bot.connect('unit-only-token',false);
  await bot.handle({event_name:'message.text.received',message:{message_id:'1',text:bot.status().code,
    chat:{id:'private-target',chat_type:'PRIVATE'},from:{id:'owner',is_bot:false,display_name:'Test'}}});
});
afterAll(()=>{getBot(dbManager.getDb('LIVE')).disconnect();dbManager.closeAll();vi.unstubAllGlobals();});
it.each(Object.entries(reportTypes))('routes %s preview without sending or changing state',async(type,[,sample])=>{
  const wording=sample+(type==='PAYROLL'||type==='PAYOUT'?' tháng '+month.slice(-2)+' năm '+month.slice(0,4):'');
  const {body}=await say(wording);
  expect(body.intent).toBe('SEND_ZALO_REPORT');
  expect(body.data.type).toBe(type);expect(body.requiresConfirmation).toBe(true);
  expect(body.actionSummary).toContain('Văn phòng 3D');
  expect(out).toHaveLength(0);
});
it('handles spoken month, year boundaries, exclusions and Zalo spelling',()=>{
  expect(payrollMonth('thang muoi hai nam 2026','2027-01')).toBe('2026-12');
  expect(payrollMonth('thang truoc','2027-01')).toBe('2026-12');
  expect(payrollMonth('thang 13','2026-12')).toBeNull();
  expect(reportRequest('Tổng kết cuối ngày')?.type).toBe('DAY');
  expect(reportRequest('Phát lương nhân viên')?.type).toBe('PAYOUT');
  expect(reportRequest('Gửi tổng hợp bảng lương về Za lô')?.type).toBe('PAYROLL');
  expect(reportRequest('Đừng gửi bảng lương qua Zalo')?.type).toBeUndefined();
  expect(reportRequest('Gửi báo cáo lợi nhuận tuần trước về Zalo')?.type).toBeUndefined();
  expect(reportRequest('Chuẩn bị bảng lương tháng này')).toBeUndefined();
});
it('keeps salary private from queries, other roles, mismatched mode and canceled commands',async()=>{
  expect((await post('report',{type:'PAYROLL',month},'SIMULATION',other)).status).toBe(403);
  expect((await post('report',{type:'PAYROLL',month},'LIVE')).body.intent).toBe('REPORT_UNAVAILABLE');
  const p=await post('report',{type:'PAYROLL',month});
  const {confirmationId}=p.body;
  expect(confirmationId).toBeTruthy();
  expect((await confirm(confirmationId,'LIVE')).status).toBe(400);
  await post('cancel',{confirmationId}).expect(200);
  expect((await confirm(confirmationId)).status).toBe(400);
  expect(botReport(dbManager.getDb('SIMULATION'),'Bảng lương')).not.toContain('NV-');
  expect(out).toHaveLength(0);
});
it('keeps dictated notes literal even when a message contains another command',async()=>{
  const {body}=await say('Gửi tin nhắn qua Zalo nhắc tôi duyệt lương ngày mai');
  expect(body.intent).toBe('SEND_ZALO_REPORT');
  expect(body.actionSummary).toContain('nhắc tôi duyệt lương ngày mai');
  expect((await say('Gửi tin nhắn qua Zalo mật khẩu abc')).body.confirmationId).toBeUndefined();
  expect((await say('Gửi bảng lương của người lạ')).body.confirmationId).toBeUndefined();
  expect(out).toHaveLength(0);
});
it('restricts a salary request to a single code and blocks nonexistent records',async()=>{
  const suffix=' tháng '+month.slice(-2)+' năm '+month.slice(0,4);
  const p=await say('Gửi phiếu lương NV-001'+suffix);
  expect(p.body.actionSummary).toContain('NV-001');expect(p.body.actionSummary).not.toContain('NV-002');
  expect((await say('Gửi phiếu lương NV-999'+suffix)).body.confirmationId).toBeUndefined();
});
it('rejects stale payroll, sends only exact approved preview once, no automatic salary payout',async()=>{
  const db=dbManager.getDb('SIMULATION');
  const p=await post('report',{type:'PAYOUT',month});
  db.prepare("UPDATE payroll_records SET status='APPROVED' WHERE employee_code='NV-001'").run();
  expect((await confirm(p.body.confirmationId)).body.intent).toBe('PAYROLL_CHANGED');
  const before=db.prepare('SELECT * FROM payroll_records').all();
  const newer=await post('report',{type:'PAYROLL',month});
  const id=newer.body.confirmationId;
  expect((await confirm(id)).status).toBe(200);
  expect((await confirm(id)).status).toBe(400);
  expect(out).toEqual(newer.body.data.parts);
  expect(db.prepare('SELECT * FROM payroll_records').all()).toEqual(before);
  expect(out.join('')).toContain('Đã duyệt, chờ chi');
  const history=await request(app).get('/api/zalo-bot/history').set('Authorization',auth).expect(200);
  expect(history.text).not.toContain('NV-');expect(history.text).not.toContain('private-target');
  expect(history.body.events[0].type).toBe('PAYROLL');
});
it('splits long payroll by whole rows, includes each code exactly once',()=>{
  const db=dbManager.getDb('SIMULATION');
  db.prepare('UPDATE payroll_records SET employee_name=?').run('Tên nhân viên kiểm thử '.repeat(4));
  const {parts}=officeReport(db,'SIMULATION','PAYROLL',month);
  expect(parts.length).toBeGreaterThan(1);
  expect(parts.every(s=>s.length<=2000&&s.includes('Văn phòng 3D'))).toBe(true);
  for(const row of db.prepare('SELECT employee_code FROM payroll_records').all())
    expect(parts.join('').split(String(row.employee_code))).toHaveLength(2);
});

it('excludes automatic holiday and future arrivals but keeps manual HR logs',()=>{
  const db=dbManager.getDb('SIMULATION');
  db.exec("UPDATE work_time_config SET clock_mode='SIMULATED',virtual_iso_time='2026-12-20T01:10:00Z',is_paused=1,work_days_json='[1,2,3,4,5,6]'");
  const add=db.prepare("INSERT OR REPLACE INTO daily_attendance_logs(employee_id,employee_code,source,work_date,check_in_time) VALUES (?,?,?,?,?)");
  add.run(1,'NV-001','AUTO_CLOCK','2026-12-20','07:45');
  add.run(2,'NV-002','MANUAL_HR','2026-12-20','07:45');
  add.run(3,'NV-003','AUTO_CLOCK','2026-12-21','08:21');
  expect(officeReport(db,'SIMULATION','DAY').parts[0]).toContain('Đã vào ca 1');
  db.exec("UPDATE work_time_config SET virtual_iso_time='2026-12-21T01:10:00Z'");
  expect(officeReport(db,'SIMULATION','DAY').parts[0]).toContain('Chưa có chấm công');
});

const speak=(text:string,requestId:string=randomUUID(),mode='LIVE',token=auth)=>post('command',{text,source:'MIC',requestId},mode,token);
it('dispatches the current office frame from a LIVE screen and ignores duplicate speech deliveries',async()=>{
  const db=dbManager.getDb('SIMULATION');
  const {clock}=getWorkingTimeState(db,'SIMULATION');
  saveSimulationSnapshot(db,{updatedAt:Date.now(),dateKey:clock.dateKey,slotCode:clock.activeSlot.code,meetingCode:null,
    staffSummary:{working:12,inMeeting:3,lunchOrBreak:1,overtime:0},cityStats:{customersInside:5,customersIncoming:2,parkingFree:4}});
  const start=out.length;
  const req=randomUUID();
  const results=await Promise.all([speak('Hãy gửi tổng kết cuối ngày qua Zalo',req),speak('Hãy gửi tổng kết cuối ngày qua Zalo',req)]);
  expect(results.filter(r=>r.body.ok)).toHaveLength(1);
  expect(results.every(r=>!r.body.confirmationId&&!r.body.requiresConfirmation)).toBe(true);
  expect(out).toHaveLength(start+1);
  expect(out[start]).toContain('Làm việc 12 · Họp 3');
  expect(out[start]).toContain('Khách trong tòa nhà 5');
  expect(out[start]).not.toMatch(/mô phỏng|simulation|LIVE/i);
  expect(out[start]).toContain('Văn phòng 3D');
});
it.each(Object.entries(reportTypes))('sends %s by direct mic instruction, never performs a payroll operation',async(type,[,sample])=>{
  const db=dbManager.getDb('SIMULATION');
  const before=db.prepare('SELECT * FROM payroll_records').all();
  const command=sample+(type==='PAYROLL'||type==='PAYOUT'?' tháng '+month.slice(-2)+' năm '+month.slice(0,4):'');
  const start=out.length;
  const {body}=await speak(command);
  expect(body.ok).toBe(true);
  expect(body.confirmationId).toBeUndefined();
  expect(body.data).toBeUndefined();
  expect(out.length).toBeGreaterThan(start);
  expect(out.slice(start).every(t=>t.includes('Văn phòng 3D')&&!/mô phỏng|simulation|LIVE/i.test(t))).toBe(true);
  if(type==='PAYROLL')expect(out.slice(start).join('').split('NV-001')).toHaveLength(2);
  expect(db.prepare('SELECT * FROM payroll_records').all()).toEqual(before);
});
it.each(['Đừng gửi bảng lương','Hãy gửi bảng lương được không','Đã gửi về Zalo chưa','Gửi báo cáo doanh thu chưa',
  'Gửi bảng lương cho anh Nam','Gửi bảng lương của người lạ','Gửi lời nhắn qua Zalo mật khẩu abc',
  'Gửi bảng lương tháng 13','Gửi tổng kết cuối ngày và bảng lương','Gửi tin nhắn qua Zalo','Phát lương nhân viên',
  'Gửi bảng lương cho tất cả nhân viên','Gửi bảng lương tháng này của Nam','Gửi tin nhắn qua Zalo thôi không gửi nữa','Cho tôi xem tình hình phát lương qua Zalo','Gửi phiếu lương NV-99999'])('does not automatically send or change payroll for %s',async text=>{
  const start=out.length;
  const {body}=await speak(text);
  expect(out).toHaveLength(start);
  expect(body.confirmationId).toBeUndefined();
});
it('keeps dictated text literal and private, while checking role and request IDs',async()=>{
  const start=out.length;
  const text='Gửi tin nhắn qua Zalo nhắc tôi xem lại bảng lương';
  await speak(text,randomUUID(),'LIVE',other).expect(403);
  await speak(text,'bad').expect(400);
  expect(out).toHaveLength(start);
  const {body}=await speak(text);
  expect(body.ok).toBe(true);expect(body.requiresConfirmation).toBeUndefined();
  expect(out[start]).toBe('TechPC · Văn phòng 3D · Lời nhắn\nnhắc tôi xem lại bảng lương');
});
it('does not claim success or duplicate a message on a lost Zalo response',async()=>{
  const start=out.length;
  vi.mocked(fetch).mockResolvedValueOnce(Response.json({ok:true,result:{}}));
  const id=randomUUID();
  const res=await speak('Gửi tồn kho',id);
  expect(res.body.ok).toBe(false);expect(res.body.replyText).toContain('0/1');
  expect((await speak('Gửi tồn kho',id)).body.ok).toBe(false);
  expect(out).toHaveLength(start);
});
