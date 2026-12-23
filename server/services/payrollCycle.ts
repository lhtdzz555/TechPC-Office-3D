import type {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import type {AppMode} from '../../shared/types.js';
import {withTransaction} from '../db/connection.js';
import {getWorkingTimeState} from './workingTimeService.js';
import {approveMonthlyPayroll,calculateMonthlyPayroll,ensureSimulationDailyAttendance,markPayrollPaid,
  payrollRefresh,queryPayrollByAccess,synthesizeMonthlyAttendanceFromLogs} from './hrPayrollService.js';
import {sseHub} from './sseHub.js';

const sim='SIMULATION';
const day=(n:number)=>String(n).padStart(2,'0');
export function moveMonth(month:string,n:number){
  const [y,m]=month.split('-').map(Number);
  return new Date(Date.UTC(y,m-1+n,1)).toISOString().slice(0,7);
}
const paid=(db:DatabaseSync,m:string)=>!!db.prepare("SELECT 1 FROM payroll_records WHERE month=? AND status='PAID'").get(m);
type Policy={enabled_from:string|null;destination:string|null;revision:number;last_error:string|null};
const policy=(db:DatabaseSync)=>db.prepare('SELECT * FROM payroll_policy WHERE id=1').get() as unknown as Policy;
export const recipientId=(key:string)=>createHash('sha256').update(key).digest('hex');

export function cycleStatus(db:DatabaseSync,month:string){
  const p=policy(db);
  const {clock,config}=getWorkingTimeState(db,sim);
  const current=clock.monthKey;
  const target=p.enabled_from||(paid(db,current)?moveMonth(current,1):current);
  const latest=db.prepare("SELECT MAX(month) m FROM payroll_records WHERE status='PAID'").get()!.m;
  const cycle=db.prepare('SELECT closed_on,delivery FROM payroll_cycles WHERE month=?').get(month);
  return {enabled:!!p.enabled_from,notify:!!p.destination,revision:p.revision,error:p.last_error,
    closed:!!cycle?.closed_on,delivery:cycle?.delivery??null,
    target,latest,payDate:moveMonth(target,1)+'-'+day(config.payrollPayDay),
    cutoff:target+'-'+day(config.payrollCutoffDay)};
}

export function changePolicy(db:DatabaseSync,mode:AppMode,revision:number,enabled:boolean,destination:string|null){
  if(mode!==sim)throw Error('Lịch tự động chỉ dành cho Simulation.');
  withTransaction(db,()=>{
    const p=policy(db);
    if(p.revision!==revision)throw Error('Lịch đã thay đổi. Hãy tải lại trang.');
    const current=getWorkingTimeState(db,sim).clock.monthKey;
    const start=enabled?(p.enabled_from??(paid(db,current)?moveMonth(current,1):current)):null;
    db.prepare('UPDATE payroll_policy SET enabled_from=?,destination=?,revision=revision+1,last_error=NULL WHERE id=1')
      .run(start,destination);
    if(p.destination!==destination)db.prepare("UPDATE payroll_cycles SET delivery='CANCELLED' WHERE delivery='QUEUED'").run();
  });
  sseHub.emit(sim,'PAYROLL_UPDATED',{policy:true});
}

function prepareCycle(db:DatabaseSync,month:string,through:string){
  // Materialise only completed simulation workdays. Manual exceptions have priority.
  for(let i=1;i<=31;i++){
    const date=month+'-'+day(i);
    if(date>through)break;
    ensureSimulationDailyAttendance(db,sim,date);
  }
  const attendance=synthesizeMonthlyAttendanceFromLogs(db,sim,month,'AUTO-HR');
  if(attendance.length!==Number(db.prepare('SELECT COUNT(*) n FROM employees').get()!.n))
    throw Error('Thiếu dữ liệu công. Kiểm tra bảng chấm công.');
  calculateMonthlyPayroll(db,sim,month,'AUTO-KT');
  db.prepare('INSERT INTO payroll_cycles(month,closed_on) VALUES(?,?) ON CONFLICT(month) DO UPDATE SET closed_on=COALESCE(closed_on,excluded.closed_on)')
    .run(month,through);
}

export function runPayrollClock(db:DatabaseSync,mode:AppMode){
  if(mode!==sim)return;
  const p=policy(db);
  if(!p.enabled_from||p.last_error)return;
  const {clock,config}=getWorkingTimeState(db,sim);
  const current=clock.monthKey, target=p.enabled_from;
  if(target>current)return;
  const time=clock.dateKey+' '+clock.hm;
  const due=time>=moveMonth(target,1)+'-'+day(config.payrollPayDay)+' 08:00';
  const close=time>=current+'-'+day(config.payrollCutoffDay)+' 18:00'
    && !db.prepare('SELECT 1 FROM payroll_cycles WHERE month=? AND closed_on IS NOT NULL').get(current)
    && !paid(db,current);
  if(!due&&!close&&!paid(db,target))return;
  try{
    withTransaction(db,()=>{
      const now=policy(db);
      if(now.revision!==p.revision||now.enabled_from!==target)return;
      if(moveMonth(target,2)<current)throw Error('Đồng hồ đã nhảy nhiều tháng. Kiểm tra các kỳ bỏ qua rồi tắt và bật lại lịch từ tháng hiện tại.');
      if(due&&!paid(db,target)){
        const through=new Date(Date.parse(moveMonth(target,1)+'-01')-86400000).toISOString().slice(0,10);
        prepareCycle(db,target,through);
        approveMonthlyPayroll(db,sim,target,'AUTO-GD');
        markPayrollPaid(db,sim,target,'AUTO-KT');
      }
      if(paid(db,target)){
        db.prepare('UPDATE payroll_policy SET enabled_from=?,revision=revision+1 WHERE id=1').run(moveMonth(target,1));
      }
      if(close)prepareCycle(db,current,clock.dateKey);
    });
    sseHub.emit(sim,'PAYROLL_UPDATED',{policy:true});
  }catch(e){
    const detail=e instanceof Error && !/SQLITE|constraint|syntax|database/i.test(e.message)?e.message:'Không thể hoàn thành kỳ. Kiểm tra dữ liệu công.';
    db.prepare('UPDATE payroll_policy SET last_error=?, revision=revision+1 WHERE id=1 AND revision=?').run(detail,p.revision);
    sseHub.emit(sim,'PAYROLL_UPDATED',{policy:true});
  }
}

export function payoutPreview(db:DatabaseSync,month:string){
  const rows=queryPayrollByAccess(db,month);
  if(rows.some(r=>r.status==='PAID'))throw Error('Kỳ '+month+' đã phát lương. Không chi lại.');
  if(!rows.length||rows.some(r=>r.status!=='APPROVED'))throw Error('Hãy tính và phê duyệt bảng lương kỳ '+month+' trước khi phát.');
  const state=payrollRefresh(db,month);
  if(state.needsAttendance||state.needsPayroll)throw Error('Bảng lương đã thay đổi. Hãy tổng hợp, tính và duyệt lại.');
  if(rows.length!==Number(db.prepare('SELECT COUNT(*) n FROM employees').get()!.n))throw Error('Bảng lương chưa đủ nhân viên.');
  return {signature:createHash('sha256').update(JSON.stringify(rows)).digest('hex'),count:rows.length,
    amount:rows.reduce((sum,r)=>sum+r.netSalary,0)};
}

type Sender={recipient:()=>{key:string}|null;send:(text:string,key:string)=>Promise<boolean>};
export async function sendNextPayout(db:DatabaseSync,bot:Sender){
  const row=db.prepare("SELECT month,destination FROM payroll_cycles WHERE delivery='QUEUED' ORDER BY month LIMIT 1").get();
  if(!row)return;
  const month=String(row.month);
  const recipient=bot.recipient();
  const usable=recipient&&recipientId(recipient.key)===row.destination&&policy(db).destination===row.destination;
  const count=Number(db.prepare("SELECT COUNT(*) n FROM payroll_records WHERE month=? AND status='PAID'").get(month)!.n);
  const claimed=db.prepare("UPDATE payroll_cycles SET delivery=? WHERE month=? AND delivery='QUEUED'")
    .run(usable&&count?'SENDING':'CANCELLED',month);
  if(!claimed.changes)return;
  if(usable&&count){
    let delivered=false;
    try{
      delivered=await bot.send('TechPC · Văn phòng 3D\nĐã ghi nhận phát lương kỳ '+month+' cho '+count+' nhân viên.\nChi tiết trong mục Nhân sự & lương.','report:SIMULATION:PAYOUT:auto-'+month+':1');
    }catch{ /* Never resend a message whose receipt is uncertain. */ }
    db.prepare('UPDATE payroll_cycles SET delivery=? WHERE month=?').run(delivered?'SENT':'UNCONFIRMED',month);
  }
  sseHub.emit(sim,'PAYROLL_UPDATED',{policy:true});
}
