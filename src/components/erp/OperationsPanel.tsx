import React from 'react';
import {ClipboardList,CheckCircle2,Clock,Users} from 'lucide-react';
import type {DashboardOverviewData} from '@/stores/useErpStore';
import {useErpStore} from '@/stores/useErpStore';
import {useAuthStore} from '@/stores/useAuthStore';
import {useAppStore} from '@/stores/useAppStore';
import {apiRequest} from '@/api/client';

const duration=(n:number)=>n<60?n+' phút':Math.floor(n/60)+' giờ '+n%60+' phút';
const local=(t:string)=>new Date(t).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit'});

export function OperationsPanel({overview}:{overview:DashboardOverviewData}){
  const [tab,setTab]=React.useState('');
  const user=useAuthStore(s=>s.user);
  const toast=useAppStore(s=>s.addToast);
  const [saving,setSaving]=React.useState('');
  if(!overview.operations)return null;
  const {queue,meetings,staff}=overview.operations;
  const waiting=queue.filter(c=>c.waiting);
  const open=meetings.flatMap(m=>m.actionItems).filter(t=>!t.completedAt);
  const now=Date.parse(overview.workingTime?.clock.isoString??'');
  async function finish(id:number,code:string){
    if(saving)return;
    setSaving(code);
    try{
      await apiRequest('/api/autonomous/meetings/'+id+'/actions/'+code,{method:'POST'});
      await useErpStore.getState().fetchOverview();
      toast({type:'success',title:'Đã ghi nhận hoàn thành công việc'});
    }catch(e){toast({type:'error',title:'Chưa thể cập nhật',message:e instanceof Error?e.message:''});}
    finally{setSaving('');}
  }
  const tabs=[{key:'queue',title:'Đang chờ',value:waiting.length,Icon:Clock},
    {key:'tasks',title:'Việc sau họp',value:open.length,Icon:ClipboardList},
    ...(staff.length?[{key:'staff',title:'Hiệu suất',value:staff.length,Icon:Users}]:[])];
  return <section className="rounded-2xl border border-slate-200 bg-white p-4 text-sm dark:border-navy-700 dark:bg-navy-900">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 className="font-bold">Điều phối công việc</h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-300">{waiting[0]?
          'Chờ lâu nhất · '+waiting[0].code+' · '+duration(waiting[0].minutes)+' · '+waiting[0].owner:
          'Không có hồ sơ đang chờ trong phạm vi bạn được xem.'}</p>
      </div>
      <div className="flex flex-wrap gap-2">{tabs.map(({key,title,value,Icon})=>
        <button key={key} aria-expanded={tab===key} onClick={()=>setTab(tab===key?'':key)}
          className={'flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold '+(tab===key?'bg-blue-600 text-white':'bg-slate-100 text-slate-700 hover:bg-blue-100 dark:bg-slate-800 dark:text-slate-100')}>
          <Icon size={15}/>{title} · {value}</button>)}</div>
    </div>
    {tab && <div className="mt-4 max-h-80 space-y-2 overflow-auto border-t border-slate-200 pt-3 text-xs dark:border-navy-700">
      {tab==='queue' && <>
        <p>Thời gian tính từ lúc hồ sơ vào bước hiện tại. Các hồ sơ chờ được xếp theo thời gian từ lâu đến mới.</p>
        {[...waiting,...queue.filter(c=>!c.waiting)].map(c=><div key={c.code} className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-4 dark:bg-slate-800">
          <strong>{c.code} · {c.priority}</strong><span>{c.label}</span><span>{c.owner}</span>
          <span className={c.late?'font-bold text-red-500':''}>{c.late?'Quá hạn · ':c.waiting?'Chờ · ':'Xử lý · '}{duration(c.minutes)}</span>
        </div>)}
      </>}
      {tab==='staff' && <><p>Số hồ sơ từng bàn giao trong tháng {overview.workingTime?.clock.monthKey}, mỗi người chỉ tính một lần trên mỗi hồ sơ. Số liệu này dùng để đối chiếu công việc và không tự đổi mức thưởng.</p>
        <table className="w-full text-left"><thead><tr><th>Nhân viên</th><th>Đã chuyển</th><th>Đang giữ</th><th>Quá hạn</th></tr></thead>
          <tbody>{staff.map(p=><tr key={p.code} className="border-t border-slate-200 dark:border-navy-700"><td className="py-2">{p.code} · {p.name}</td><td>{p.handled}</td><td>{p.open}</td><td className={p.late?'text-red-500':''}>{p.late}</td></tr>)}</tbody></table></>}
      {tab==='tasks' && <>
        {!meetings.length && <p>Chưa có biên bản. Sau khi kết thúc họp, nội dung và người phụ trách sẽ hiện ở đây.</p>}
        {meetings.map(m=><details key={m.code} open={m===meetings[0]} className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800">
          <summary className="cursor-pointer font-bold">{m.code} · {m.agenda} · {m.actionItems.filter(i=>i.completedAt).length}/{m.actionItems.length} hoàn thành</summary>
          <p className="my-2 leading-5">Chủ trì {m.chairCode} · {m.endedAt&&local(m.endedAt)} · {m.minutesSummary}</p>
          {m.actionItems.map(item=><div key={item.assigneeCode} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 py-2 dark:border-navy-700">
            <div className="min-w-0 flex-1"><b>{item.assigneeName}</b> · {item.taskTitle}
              <div className={'mt-1 '+(item.completedAt?'text-emerald-600':Date.parse(item.deadline)<now?'text-red-500':'text-slate-500')}>
                {item.completedAt?'Đã xong '+local(item.completedAt)+' · '+item.completedBy:'Hạn '+local(item.deadline)}</div>
            </div>
            {!item.completedAt && user && (user.employeeCode===item.assigneeCode||user.employeeCode===m.chairCode||['ADMIN','DIRECTOR','VICE_DIRECTOR'].includes(user.role)) &&
              <button disabled={!!saving} onClick={()=>void finish(m.id,item.assigneeCode)} className="flex items-center gap-1 rounded-lg border border-emerald-600 px-2 py-1.5 font-semibold text-emerald-600"><CheckCircle2 size={14}/>Hoàn thành</button>}
          </div>)}
        </details>)}
      </>}
    </div>}
  </section>;
}
