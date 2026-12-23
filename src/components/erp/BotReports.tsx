import React from 'react';
import { Link } from 'react-router-dom';
import {LegacyReportsSection} from './AssistantReportsSection';
import {Archive,ArrowUpRight,Boxes,BriefcaseBusiness,CalendarClock,CheckCircle2,ClipboardList,FileText,History,Mic,RefreshCw,Send,ShieldCheck,Users,Wallet} from 'lucide-react';
import {reportTypes,salaryReport,type ReportType} from '@shared/zaloReports';
import {useAppStore} from '@/stores/useAppStore';
import {useAuthStore} from '@/stores/useAuthStore';
import {useErpStore} from '@/stores/useErpStore';
import {apiRequest} from '@/api/client';
import {Button,Card,Badge} from '@/components/ui';

const icons={DAY:FileText,OFFICE:Users,SALES:BriefcaseBusiness,STOCK:Boxes,CASES:Archive,ATTENDANCE:CalendarClock,PAYROLL:ClipboardList,PAYOUT:Wallet};
type Preview={ok:boolean;confirmationId?:string;replyText:string;data?:{label:string;parts:string[];period:string}};
type Row={mode:string;type:string;status:string;at:string;part?:number};
type Link={linked:boolean;daily:boolean;botName:string;label:string};
const post=<T,>(path:string,data:unknown,signal?:AbortSignal)=>apiRequest<T>('/api/voice/'+path,{method:'POST',body:JSON.stringify(data),signal});
const msg=(e:unknown)=>e instanceof Error?e.message:'Không thể kết nối máy chủ.';
const moment=(s:string)=>new Date(s).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});
function name(t:string){
  if(t==='NOTE')return 'Lời nhắn';
  if(Object.hasOwn(reportTypes,t))return reportTypes[t as ReportType][0];
  return t==='DAILY'?'Tổng kết tự động':t==='REPLY'?'Bot trả lời':'Báo cáo TechPC';
}
export function ReportsSection(){
  const {mode,activeSubTab}=useAppStore();
  const token=useAuthStore(s=>s.token);
  return <BotReports key={mode+activeSubTab+token?.slice(-8)} history={activeSubTab==='schedules'}/>;
}
function BotReports({history}:{history:boolean}){
  const {mode,setActiveGroup,setActiveSubTab,setVoiceDrawerOpen,addToast}=useAppStore();
  const user=useAuthStore(s=>s.user);
  const manager=user?.role==='ADMIN'||user?.role==='DIRECTOR';
  const workingMonth=useErpStore(s=>s.workingTime?.clock.monthKey);
  const [legacy,showLegacy]=React.useState(false);
  const [type,select]=React.useState<ReportType>('DAY');
  const [month,setMonth]=React.useState('');
  const [preview,show]=React.useState<Preview>();
  const [link,setLink]=React.useState<Link>();
  const [rows,setRows]=React.useState<Row[]>([]);
  const [refresh,reload]=React.useReducer(n=>n+1,0);
  const [problem,error]=React.useState('');
  const [sending,busy]=React.useState(false);
  const [sent,receipt]=React.useState('');
  const [confirm,setConfirm]=React.useState(false);
  const lock=React.useRef(false);
  const payroll=salaryReport(type);
  const tick=useErpStore(s=>s.refreshTick);
  const period=payroll?month||workingMonth:'';
  React.useEffect(()=>{
    const control=new AbortController(),signal=control.signal;
    error('');show(undefined);receipt('');setConfirm(false);
    let id:string|undefined;
    if(history){
      void Promise.all([apiRequest<Link>('/api/zalo-bot',{signal}),apiRequest<{events:Row[]}>('/api/zalo-bot/history',{signal})])
        .then(([info,events])=>{if(!signal.aborted){setLink(info);setRows(events.events);}})
        .catch(e=>{if(!signal.aborted)error(msg(e));});
    }else{
      void post<Preview>('report',{type,month:period},signal).then(result=>{
        if(signal.aborted)return;
        if(!result.data){error(result.replyText);return;}
        id=result.confirmationId;show(result);
      }).catch(e=>{if(!signal.aborted)error(msg(e));});
    }
    return ()=>{control.abort();if(id)void post('cancel',{confirmationId:id}).catch(()=>{});};
  },[history,period,refresh,type,tick]);
  const send=async()=>{
    if(!preview?.confirmationId||!confirm||lock.current)return;
    lock.current=true;busy(true);error('');
    try{
      const result=await post<Preview>('confirm',{confirmationId:preview.confirmationId});
      receipt(result.replyText);addToast({type:'success',title:result.replyText});
    }catch(e){error(msg(e));}
    finally{setConfirm(false);show(undefined);busy(false);lock.current=false;}
  };
  const active=history?'schedules':'brief';
  return <div className="space-y-4 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-[#132136]">
        {(['brief','schedules'] as const).map(t=><button key={t} disabled={sending} onClick={()=>setActiveSubTab(t)}
          className={'rounded-lg px-3 py-2 text-xs font-semibold '+(active===t?'bg-blue-600 text-white':'text-slate-600 dark:text-slate-300')}>{t==='brief'?'Gửi báo cáo':'Lịch & lịch sử gửi'}</button>)}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {manager&&<Link className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-cyan-300" to="/zalo">Quản lý bot <ArrowUpRight size={15}/></Link>}
        <Button disabled={sending} onClick={()=>setVoiceDrawerOpen(true,true)}><Mic size={16}/> Nói để gửi ngay</Button>
      </div>
    </div>
    {history?<Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold"><History size={19}/> Zalo Bot Manager</h2>
        <Button size="sm" variant="outline" onClick={reload}><RefreshCw size={14}/> Làm mới</Button>
      </div>
      {problem&&<p role="alert">{problem}</p>}
      {link&&<div className="rounded-xl bg-blue-50 p-4 leading-6 dark:bg-blue-950/60">
        <b>{link.linked?link.botName+' → '+link.label:'Chưa ghép người nhận'}</b>
        <p>{link.linked&&link.daily?'Đã bật tổng kết LIVE lúc 17:30 hằng ngày, giờ Việt Nam. Giữ máy chủ chạy vào giờ gửi.':'Chưa bật tổng kết tự động.'}</p>
        <p className="text-xs">Lịch tự động không gửi bảng lương. Nhật ký chỉ lưu loại tin và kết quả gửi.</p>
      </div>}
      {link&&!rows.length&&<p>Chưa có tin nhắn từ khi ghép tài khoản.</p>}
      <div className="divide-y divide-slate-200 dark:divide-slate-700">{rows.map((r,i)=><div key={i} className="flex flex-wrap items-center justify-between gap-2 py-3">
        <div><b>{name(r.type)}{r.part?' · Tin '+r.part:''}</b><p className="text-xs text-slate-500 dark:text-slate-300">{moment(r.at)} · {r.mode==='LIVE'?'LIVE':'Văn phòng 3D'}</p></div>
        <Badge variant={r.status==='SENT'?'success':'warning'}>{r.status==='SENT'?'Zalo đã xác nhận':r.status==='SENDING'?'Đang gửi':'Chưa xác nhận'}</Badge>
      </div>)}</div>
    </Card>:<div className="grid items-start gap-4 xl:grid-cols-[290px_minmax(0,1fr)]">
      <Card className="space-y-3 p-4">
        <h2 className="text-base font-bold">Chọn báo cáo</h2>
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-2 xl:grid-cols-1">
          {(Object.keys(reportTypes) as ReportType[]).map(k=>{
            const Icon=icons[k];
            return <button key={k} disabled={sending} aria-pressed={type===k} onClick={()=>select(k)}
              className={'flex items-center gap-3 rounded-xl px-3 py-3 text-left text-[13px] font-semibold '+(type===k?'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-cyan-300':'hover:bg-slate-100 dark:hover:bg-slate-800')}>
              <Icon size={17}/>{reportTypes[k][0]}{type===k&&<CheckCircle2 size={15} className="ml-auto"/>}</button>;
          })}
        </div>
        {payroll&&<label className="block text-xs font-semibold">Kỳ lương
          <input type="month" disabled={sending} value={period||preview?.data?.period||''} onChange={e=>setMonth(e.target.value)}
            className="mt-2 block w-full rounded-lg border border-slate-300 bg-transparent p-2 text-sm dark:border-slate-600"/>
        </label>}
        <div className="rounded-xl bg-slate-50 p-3 text-xs leading-5 dark:bg-slate-800">
          <span className="flex items-center gap-1.5 font-semibold"><Mic size={14}/> Thử nói</span>
          <p className="mt-1">“{reportTypes[type][1]}”</p>
          <p className="mt-2">Mic gửi ngay dữ liệu Văn phòng 3D tới Zalo đã ghép. Nói rõ kỳ lương nếu muốn chọn tháng khác.</p>
        </div>
      </Card>
      <Card className="min-w-0 space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><div className="mb-1 text-xs font-semibold text-slate-500 dark:text-slate-400">Nội dung gửi qua Zalo · {mode==='LIVE'?'LIVE':'Văn phòng 3D'}</div>
          <h2 className="text-lg font-bold">{reportTypes[type][0]}</h2></div>
          <Button disabled={sending} size="sm" variant="outline" onClick={reload}><RefreshCw size={14}/> Lấy dữ liệu mới</Button>
        </div>
        {payroll&&<div className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          <ShieldCheck className="mr-1 inline" size={16}/> Chỉ gửi thông tin lương tới tài khoản đã ghép. Muốn duyệt hoặc ghi nhận đã chi, mở{' '}
          <button disabled={sending} className="font-bold underline" onClick={()=>setActiveGroup('hr_payroll','payroll')}>Nhân sự & lương</button>.
        </div>}
        {problem?<div role="alert" className="rounded-xl bg-amber-50 p-4 text-amber-900">{problem}</div>:sent?<p role="status" className="rounded-xl bg-emerald-50 p-4 text-emerald-900">{sent}</p>:!preview?.data?<p>Đang tổng hợp dữ liệu…</p>:<>
          <div className="max-h-[48vh] space-y-3 overflow-auto rounded-xl bg-[#0F1E36] p-5 text-[13px] leading-6 text-slate-100">
            {preview.data.parts.map((part,i)=><div key={i} className="whitespace-pre-wrap break-words border-cyan-600 font-sans tabular-nums first-line:font-bold first-line:text-cyan-300 [&:not(:first-child)]:border-t [&:not(:first-child)]:pt-3">{part}</div>)}
          </div>
          {!preview.confirmationId?<p>{preview.replyText}</p>:<div className="flex flex-wrap items-center justify-between gap-3">
            <div><div className="font-semibold">Gửi tới {preview.data.label} · {preview.data.parts.length} tin</div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-300">{confirm?'Xác nhận gửi thật qua Zalo với dữ liệu '+(mode==='LIVE'?'LIVE':'Văn phòng 3D')+'?':'Bản xem trước có hiệu lực 3 phút.'}</p></div>
            {confirm?<div className="flex flex-wrap gap-2">
              <Button disabled={sending} variant="outline" onClick={()=>setConfirm(false)}>Hủy</Button>
              <Button disabled={sending} onClick={()=>void send()}><Send size={15}/>{sending?'Đang gửi…':'Gửi thật qua Zalo'}</Button>
            </div>:<Button onClick={()=>setConfirm(true)}><Send size={15}/> Gửi qua Zalo</Button>}
          </div>}
        </>}
      </Card>
    </div>}
    {manager&&<details className="text-xs" onToggle={e=>showLegacy(e.currentTarget.open)}><summary className="cursor-pointer py-2 font-semibold text-slate-500 dark:text-slate-300">Bản điều hành 10 mục và lịch Zalo OA riêng</summary>
      {legacy&&<LegacyReportsSection/>}
    </details>}
  </div>;
}
