import {workQueue} from './operations.js';
import {salesLedger} from './salesLedger.js';
import type {DatabaseSync} from 'node:sqlite';
import type {AppMode,CaseStage} from '../../shared/types.js';
import {getStageLabel} from '../../shared/workflow.js';
import {reportTypes,salaryReport,type ReportType} from '../../shared/zaloReports.js';
import {lastFrame} from './presence.js';
import {getWorkingTimeState} from './workingTimeService.js';
import {listEnterpriseMeetings} from './meetingEventService.js';

const cash=(n:number)=>n.toLocaleString('vi-VN')+' đ';
const clean=(s:string)=>s.replace(/[\r\n\t]/g,' ').slice(0,75);
export class NoReport extends Error {}
type Pay={employee_code:string;employee_name:string;net_salary:number;status:'PAID'|'DRAFT'|'APPROVED'};
const labels={DRAFT:'Chờ duyệt',APPROVED:'Đã duyệt, chờ chi',PAID:'Đã chi'};
function salary(db:DatabaseSync,month:string,type:ReportType,employee?:string){
  const rows=db.prepare('SELECT employee_code,employee_name,net_salary,status FROM payroll_records WHERE month=? AND (? IS NULL OR employee_code=?) ORDER BY employee_code')
    .all(month,employee??null,employee??null) as Pay[];
  if(!rows.length)throw new NoReport('Chưa có bảng lương '+month+(employee?' của '+employee:'')+'. Kiểm tra kỳ và chế độ dữ liệu trong mục Nhân sự & lương.');
  if(db.prepare('SELECT 1 FROM payroll_refresh WHERE month=? AND (logs_dirty=1 OR amounts_dirty=1)').get(month))
    throw new NoReport('Bảng lương '+month+' đã thay đổi. Hãy cập nhật công và tính lại trước khi gửi.');
  const sum=(items:Pay[])=>cash(items.reduce((s,r)=>s+r.net_salary,0));
  const lines=['Kỳ '+month+' • '+rows.length+' nhân viên','Tổng thực nhận theo bảng lương '+sum(rows)];
  for(const state of ['DRAFT','APPROVED','PAID'] as const){
    const items=rows.filter(r=>r.status===state);
    lines.push(labels[state]+' · '+items.length+' người · '+sum(items));
  }
  if(type==='PAYROLL'){
    lines.push('','Mã · Họ tên · Thực nhận'+(rows.every(r=>r.status===rows[0].status)?' ('+labels[rows[0].status]+')':' · Trạng thái'));
    const mixed=rows.some(r=>r.status!==rows[0].status);
    for(const r of rows)lines.push(clean(r.employee_code)+' · '+clean(r.employee_name)+' · '+cash(r.net_salary)+(mixed?' · '+labels[r.status]:''));
  }else if(rows.every(r=>r.status==='PAID'))lines.push('Đã ghi nhận chi lương cho toàn bộ danh sách trên.');
  else lines.push('Chưa hoàn tất chi lương. Kiểm tra tại Nhân sự & lương.');
  return lines;
}
function split(header:string,lines:string[]){
  const groups:string[]=[];
  let body='';
  for(const line of lines){
    if(line.length>1500)throw new NoReport('Dòng dữ liệu quá dài. Hãy kiểm tra báo cáo.');
    if(header.length+body.length+line.length>1920){groups.push(body);body='';}
    body+='\n'+line;
  }
  groups.push(body);
  return groups.map((g,i)=>header+(groups.length>1?' • '+(i+1)+'/'+groups.length:'')+g);
}
export function officeReport(db:DatabaseSync,mode:AppMode,type:ReportType,month?:string,employee?:string,aggregate=false){
  const {clock,config}=getWorkingTimeState(db,mode);
  const date=clock.dateKey;
  const title=type==='OFFICE'?'Tình hình hoạt động':reportTypes[type][0];
  const header='TechPC · '+(mode==='LIVE'?'LIVE':'Văn phòng 3D')+' · '+title+'\n'+date.split('-').reverse().join('/')+' · '+clock.hm+' ICT';
  const period=month||clock.monthKey;
  if(salaryReport(type)){
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))throw new NoReport('Kỳ lương không hợp lệ.');
    const lines=salary(db,period,type,employee);
    return {parts:split(header,lines),period};
  }
  const lines:string[]=[];
  const day=type==='DAY';
  if(day || type==='OFFICE'){
    const saved=lastFrame(db,mode) as {clockRevision?:string;dateKey:string;slotCode:string;meetingCode:string|null;updatedAt:number;
      staffSummary?:Record<string,number>;cityStats?:Record<string,number>}|null;
    const meeting=listEnterpriseMeetings(db).find(m=>m.status==='IN_PROGRESS');
    const fresh=saved?.dateKey===date && saved.slotCode===clock.activeSlot.code &&
      (!saved.clockRevision || saved.clockRevision===config.updatedAt) &&
      (saved.meetingCode??null)===(meeting?.code??null) && Math.abs(Date.now()-saved.updatedAt)<30000;
    lines.push('Văn phòng · '+clock.activeSlot.label);
    const value=(n?:number)=>Number.isSafeInteger(n) && Number(n)>=0?String(n):'—';
    if(fresh && saved.staffSummary && saved.cityStats){
      const s=saved.staffSummary,c=saved.cityStats;
      lines.push('Làm việc '+value(s.working)+' · Họp '+value(s.inMeeting)+' · Nghỉ '+value(s.lunchOrBreak)+' · Tăng ca '+value(s.overtime),
        'Khách trong tòa nhà '+value(c.customersInside)+' · Đang tới '+value(c.customersIncoming));
      if(!day)lines.push('Chỗ đỗ xe còn trống '+value(c.parkingFree));
    }else if(mode==='LIVE'){
      lines.push('Chưa có dữ liệu hiện diện tại văn phòng trong LIVE.');
    }else if(saved?.dateKey===date && Number.isFinite(saved.updatedAt) && saved.staffSummary && saved.cityStats){
      const last=new Date(saved.updatedAt).toLocaleTimeString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});
      lines.push('Lần ghi nhận gần nhất lúc '+last+' (giờ máy, dữ liệu cũ)',
        'Làm việc '+value(saved.staffSummary.working)+' · Họp '+value(saved.staffSummary.inMeeting)+' · Khách bên trong '+value(saved.cityStats.customersInside));
    }else lines.push('Chưa có dữ liệu hiện diện 3D trong ngày.');
    if(meeting&&!aggregate)lines.push('Đang họp · '+clean(meeting.code));
  }
  if(day || type==='ATTENDANCE'){
    const logs=db.prepare("SELECT employee_code,status,late_minutes,early_leave_minutes,check_in_time FROM daily_attendance_logs WHERE work_date=? AND (source!='AUTO_CLOCK' OR ? OR (? AND (check_in_time IS NULL OR check_in_time<=?))) ORDER BY late_minutes DESC")
      .all(date,Number(mode==='LIVE'),Number(clock.isWorkDay),clock.hm);
    if(!logs.length)lines.push(clock.isWorkDay?'Chưa có chấm công trong ngày.':'Ngày nghỉ · Chưa ghi nhận chấm công.');
    else {
      const late=logs.filter(l=>Number(l.late_minutes)>0 || l.status==='LATE');
      lines.push('Chấm công hôm nay · Đã vào ca '+logs.filter(l=>l.check_in_time).length+' · Muộn '+late.length+
        ' · Nghỉ phép '+logs.filter(l=>l.status==='ON_LEAVE').length+' · Vắng '+logs.filter(l=>l.status==='ABSENT').length);
      lines.push('Về sớm '+logs.filter(l=>Number(l.early_leave_minutes)>0).length+' người');
      if(!day&&!aggregate)for(const l of late)lines.push(clean(String(l.employee_code))+' · Muộn '+Number(l.late_minutes)+' phút');
    }
  }
  if(day || type==='SALES'){
    const orders=db.prepare("SELECT code,total_amount,paid_amount,date(created_at,'+7 hours') AS d FROM orders WHERE fulfillment_status!='CANCELLED' AND payment_status!='CANCELLED' ORDER BY id DESC").all();
    const ledger=salesLedger(db,date);
    lines.push('Thực thu hôm nay · '+cash(ledger.today.revenue),'Lãi gộp ước tính hôm nay · '+cash(ledger.today.profit));
    if(ledger.undated)lines.push('Đã thu từ trước, thiếu ngày thu · '+cash(ledger.undated));
    const today=orders.filter(o=>o.d===date);
    const summarize=(items:typeof orders)=>items.length+' đơn · Giá trị '+cash(items.reduce((s,o)=>s+Number(o.total_amount),0))+
      ' · Đã thu '+cash(items.reduce((s,o)=>s+Number(o.paid_amount),0));
    const debt=orders.map(o=>({code:String(o.code),due:Number(o.total_amount)-Number(o.paid_amount)})).filter(o=>o.due>0).sort((a,b)=>b.due-a.due);
    lines.push('','Đơn tạo hôm nay · '+summarize(today),'Tất cả đơn · '+summarize(orders),
      'Còn thu '+cash(debt.reduce((s,o)=>s+o.due,0))+' trên '+debt.length+' đơn');
    if(!day&&!aggregate)for(const o of debt.slice(0,10))lines.push(clean(o.code)+' · '+cash(o.due));
    const quotes=db.prepare("SELECT COUNT(*) AS n,COUNT(CASE WHEN status='PENDING_APPROVAL' THEN 1 END) AS pending FROM quotations").get()!;
    lines.push('Báo giá '+quotes.n+' · Chờ duyệt '+quotes.pending);
  }
  if(day || type==='CASES'){
    const cases=db.prepare("SELECT code,stage,is_overdue FROM cases WHERE stage!='CANCELLED' ORDER BY deadline").all();
    const open=cases.filter(c=>c.stage!=='HANDOVER_COMPLETED');
    const first=workQueue(db,clock.isoString).find(r=>r.waiting);
    if(first)lines.push('Chờ lâu nhất ở bước hiện tại · '+first.code+' · '+first.label+' · '+first.minutes+' phút · '+first.owner);
    const late=open.filter(c=>c.is_overdue);
    const incidents=db.prepare("SELECT COUNT(*) AS n FROM enterprise_events WHERE status='OPEN'").get()!;
    lines.push('','Hồ sơ hiện tại · Đang xử lý '+open.length+' · Đã bàn giao '+(cases.length-open.length)+' · Quá hạn '+late.length,
      'Sự cố đang mở '+incidents.n);
    const tasks=db.prepare(`SELECT m.code,json_extract(t.value,'$.assigneeName') AS owner,json_extract(t.value,'$.taskTitle') AS task,
        json_extract(t.value,'$.deadline') AS deadline
      FROM enterprise_meetings m,json_each(m.action_items_json) t
      WHERE m.status='COMPLETED' AND json_extract(t.value,'$.completedAt') IS NULL ORDER BY deadline`).all();
    lines.push('Việc sau họp chưa xong · '+tasks.length+' · Trễ hạn '+tasks.filter(t=>Date.parse(String(t.deadline))<Date.parse(clock.isoString)).length);
    if(!aggregate)for(const t of tasks.slice(0,3))lines.push(clean(String(t.code))+' · '+clean(String(t.owner))+' · '+clean(String(t.task)).slice(0,95));
    if(!aggregate)for(const c of late.slice(0,day?3:15))lines.push('Quá hạn '+clean(String(c.code))+' · '+getStageLabel(c.stage as CaseStage));
  }
  if(day || type==='STOCK'){
    const stock=db.prepare('SELECT sku,stock_qty-reserved_qty AS available FROM components WHERE stock_qty-reserved_qty<=min_stock ORDER BY available,sku').all();
    const out=stock.filter(s=>Number(s.available)<=0).length;
    lines.push('','Kho sau giữ hàng · Hết '+out+' mã · Sắp hết '+(stock.length-out)+' mã');
    if(!day&&!aggregate){
      for(const s of stock.slice(0,20))lines.push(clean(String(s.sku))+' · Còn '+Math.max(0,Number(s.available)));
      if(stock.length>20)lines.push('Còn '+(stock.length-20)+' mã khác trong Kho & kỹ thuật.');
    }
  }
  return {parts:split(header,lines),period};
}
