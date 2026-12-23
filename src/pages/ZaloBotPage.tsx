import React from 'react';
import {Link} from 'react-router-dom';
import {CheckCircle2, ShieldCheck, MessageCircle, ArrowLeft} from 'lucide-react';
import {apiRequest} from '@/api/client';

type State={
  following?:boolean;verified:boolean;linked:boolean;botName:string;label:string;reply:boolean;daily:boolean;
  remember:boolean;code:string;expiresAt:number;error:string;deliveryError:string;lastSent:string;canRemember:boolean;
};
const button='rounded-xl bg-blue-600 px-4 py-2.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-50';
export function ZaloBotPage(){
  const [state,setState]=React.useState<State>();
  const [error,setError]=React.useState('');
  const [busy,setBusy]=React.useState(false);
  const field=React.useRef<HTMLInputElement>(null);
  const remember=React.useRef<HTMLInputElement>(null);
  const requestId=React.useRef(0);
  const request=React.useCallback(async(action='',body?:unknown)=>{
    const id=++requestId.current;
    if(action)setBusy(true);
    try{
      const result=await apiRequest<State>('/api/zalo-bot'+(action?'/'+action:''),action?{method:'POST',body:JSON.stringify(body||{})}:{});
      if(id===requestId.current){setState(result);setError('');}
    }catch(e){
      if(id===requestId.current)setError(e instanceof Error?e.message:'Chưa thể kết nối máy chủ.');
    }finally{if(id===requestId.current)setBusy(false);}
  },[]);
  React.useEffect(()=>{void request();},[request]);
  React.useEffect(()=>{
    if(busy || (!state?.code && !state?.linked))return;
    const timer=window.setInterval(()=>void request(),state.code?2200:10000);
    return ()=>window.clearInterval(timer);
  },[state?.code,state?.linked,busy,request]);
  return <main className="min-h-screen overflow-auto bg-slate-100 px-4 py-7 text-sm text-slate-800" style={{height:'100dvh'}}>
    <div className="mx-auto max-w-2xl space-y-4">
      <nav className="flex justify-between font-semibold text-blue-700">
        <Link to="/dashboard" className="flex items-center gap-2"><ArrowLeft size={16}/> Dashboard</Link>
        <Link to="/office-3d">Văn phòng 3D →</Link>
      </nav>
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <header className="flex items-center gap-4 bg-[#112644] p-6 text-white">
          <MessageCircle size={32} className="text-cyan-300"/>
          <div><p className="text-xs font-semibold uppercase tracking-widest text-cyan-300">TechPC · Tích hợp</p>
          <h1 className="mt-1 text-2xl font-bold">Zalo Bot Manager</h1></div>
        </header>
        <section className="space-y-4 p-6 leading-relaxed">
          {state?.following&&<p className="rounded-lg bg-blue-50 p-3">Bản trước đang giữ lịch gửi và nhận tin. <a className="font-semibold underline" href="http://127.0.0.1:5371/zalo">Quản lý kết nối ở cổng 5371</a>. Bản mới vẫn gửi được báo cáo theo yêu cầu.</p>}
          {!state && !error && <p>Đang đọc trạng thái…</p>}
          {state && !state.botName && <form className="space-y-4" autoComplete="off" onSubmit={e=>{
            e.preventDefault();
            const token=field.current?.value.trim();
            if(!token || busy)return;
            if(field.current)field.current.value='';
            void request('connect',{token,remember:!!remember.current?.checked});
          }}>
            <h2 className="text-lg font-bold">1. Xác minh bot của bạn</h2>
            <p>Mở tin nhắn từ Zalo Bot Manager, sao chép Bot Token của bot đã tạo và dán vào ô dưới đây. Không cần tài khoản OA.</p>
            <label className="block font-semibold">Bot Token
              <input ref={field} type="password" autoComplete="new-password" required maxLength={512} spellCheck={false} placeholder="Dán Bot Token tại đây" className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-3 text-slate-900 focus:ring-2 focus:ring-blue-500"/>
            </label>
            {state.canRemember && <label className="flex items-start gap-2"><input type="checkbox" ref={remember} className="mt-1"/> Ghi nhớ trên máy bằng tài khoản Windows hiện tại</label>}
            <button className={button} disabled={busy||state?.following}>{busy?'Đang kiểm tra với Zalo…':'Xác minh và lấy mã ghép'}</button>
            <p className="text-xs text-slate-500">TechPC sẽ kiểm tra token và đọc tin mới để tìm mã ghép. Dùng bot riêng cho TechPC. Nếu bot đã có webhook hoặc đang chạy ở nơi khác, hãy kiểm tra trước khi kết nối.</p>
          </form>}
          {state?.botName && <>
            <h2 className="flex items-center gap-2 text-lg font-bold">{state.verified && <CheckCircle2 className="text-emerald-600"/>}{state.botName}</h2>
            <p>{state.verified?'Đã xác minh bot':'Chưa xác minh lại được bot'} · {state.remember?'Đã lưu trên Windows':'Chỉ dùng đến khi tắt máy chủ'}</p>
            {state.code && !state.linked && <div className="space-y-2 rounded-xl bg-blue-50 p-4">
              <h2 className="font-bold">2. Ghép tài khoản nhận báo cáo</h2>
              <p>Mở cuộc trò chuyện riêng với bot vừa xác minh và gửi nguyên mã dưới đây. Trang này tự cập nhật khi nhận được mã.</p>
              <div className="select-all rounded-lg bg-white p-3 text-center font-mono text-xl font-bold text-blue-800">{state.code}</div>
              <p className="text-xs">Mã riêng của bạn hết hạn lúc {new Date(state.expiresAt).toLocaleTimeString('vi-VN')}. Không chia sẻ mã này.</p>
            </div>}
            {state.linked && <div className="space-y-4 rounded-xl bg-emerald-50 p-4">
              <p className="font-bold text-emerald-800">Đã ghép với {state.label} · Chat riêng</p>
              <p>Hai tùy chọn sau dùng dữ liệu LIVE gồm doanh thu, đơn hàng, nhân sự và tồn kho. Chỉ bật khi bạn muốn bot gửi tới tài khoản đã ghép.</p>
              {(['reply','daily'] as const).map(k=><label key={k} className="flex items-start gap-2"><input type="checkbox" className="mt-1" disabled={busy||state?.following} checked={state[k]} onChange={e=>void request('options',{reply:state.reply,daily:state.daily,[k]:e.target.checked})}/>{k==='reply'?'Trả lời khi tôi nhắn “Báo cáo”, “Doanh thu”, “Nhân sự” hoặc “Tồn kho”':'Gửi báo cáo hằng ngày lúc 17:30 giờ Việt Nam'}</label>)}
              <p className="text-xs">Giữ máy chủ TechPC đang chạy. Mở Báo cáo hoặc nói “Gửi tổng kết cuối ngày qua Zalo”. Lệnh mic “Gửi…” dùng dữ liệu Văn phòng 3D và gửi ngay cho tài khoản đã ghép. Nhập lệnh hoặc bấm chọn báo cáo để xem trước.</p>
              {state.lastSent && <p>Zalo đã nhận tin lúc {new Date(state.lastSent).toLocaleString('vi-VN')}.</p>}
            </div>}
            <div className="flex items-center justify-between gap-2">
              <button className={button} disabled={busy||state?.following} onClick={()=>void request('verify')}>Xác minh lại</button>
              <button className="font-semibold text-red-700" disabled={busy||state?.following} onClick={()=>{if(window.confirm('Dừng bot và xóa thông tin ghép khỏi TechPC trên máy này?'))void request('disconnect');}}>Ngắt kết nối</button>
            </div>
          </>}
          {(error || state?.error || state?.deliveryError) && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-amber-900">{error || state?.error || state?.deliveryError}</p>}
          <div className="flex gap-2 border-t pt-4 text-xs text-slate-500"><ShieldCheck size={18} className="shrink-0"/>Chỉ quản trị viên hoặc giám đốc trên máy này được cấu hình. Việc ghép tài khoản không tự gửi báo cáo.</div>
        </section>
      </div>
    </div>
  </main>;
}
