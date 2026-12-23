import {reportRequest} from '@shared/zaloReports';
export interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((e: {results:ArrayLike<{isFinal:boolean;0:{transcript:string}}>}) => void) | null;
  onerror: ((e: {error?: string}) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}
export type SpeechWindow = {
  SpeechRecognition?:new()=>Recognition;
  webkitSpeechRecognition?:new()=>Recognition;
  isSecureContext?:boolean;
};
const tips:Record<string,string>={
  'not-allowed':'Mic đang bị chặn. Bấm biểu tượng cạnh địa chỉ trang, cho phép Micrô và thử lại. Kiểm tra quyền micrô cho ứng dụng máy tính trong Cài đặt Windows.',
  'service-not-allowed':'Trình duyệt đang chặn dịch vụ nhận dạng giọng nói. Hãy dùng nhập giọng nói Windows bên dưới.',
  'audio-capture':'Không mở được mic. Kiểm tra thiết bị đầu vào trong Cài đặt âm thanh Windows và đóng ứng dụng đang giữ mic.',
  'no-speech':'Chưa nghe rõ câu lệnh. Bấm mic rồi nói khi thấy “Đang nghe”.',
  'network':'Trình duyệt không kết nối được dịch vụ nhận dạng. Hãy thử nhập giọng nói Windows bên dưới.',
  'language-not-supported':'Trình duyệt chưa hỗ trợ nhận dạng tiếng Việt. Hãy dùng nhập giọng nói Windows bên dưới.',
  'aborted':'Đã ngừng nghe. Bạn có thể bấm mic để thử lại.',
  'unsupported':'Trình duyệt này không cung cấp nhận dạng giọng nói. Hãy dùng nhập giọng nói Windows bên dưới.',
  'insecure':'Hãy mở TechPC bằng địa chỉ 127.0.0.1 hoặc HTTPS để dùng mic.',
  'timeout':'Hết thời gian chờ. Kiểm tra hộp thoại cấp quyền mic rồi thử lại.',
};

export function needsPreview(text:string) {
  if(reportRequest(text))return false;
  const normal=text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/g,'d');
  return /\b(duyet|luong|xuat kho|huy don|trieu tap|hop khan|tao cuoc hop|mo cuoc hop|hop (voi )?phong|giao (viec|cho)|chuyen (ho so|ca)|tan lam|nghi trua|yeu cau)\b/.test(normal);
}

// One click, one utterance. Detach before aborting so a late result cannot execute.
export function listenOnce(win:SpeechWindow, events:{
  ready:()=>void; partial:(s:string)=>void; final:(s:string)=>void; error:(s:string)=>void;
}){
  let rec:Recognition|undefined;
  let done=false;
  let timer:ReturnType<typeof setTimeout>|undefined;
  const cancel=()=>{
    if(done)return;
    done=true;
    clearTimeout(timer);
    if(rec){
      rec.onresult=rec.onstart=rec.onend=rec.onerror=null;
      try{rec.abort();}catch{/* Already stopped by the user agent. */}
    }
  };
  const fail=(reason:string)=>{
    if(done)return;
    cancel();
    events.error(tips[reason]??'Không thể bật nhận dạng giọng nói. Thử lại hoặc dùng nhập giọng nói Windows.');
  };
  const Engine=win.SpeechRecognition??win.webkitSpeechRecognition;
  if(win.isSecureContext===false) fail('insecure');
  else if(!Engine) fail('unsupported');
  else try{
    rec=new Engine();
    rec.lang='vi-VN';
    rec.continuous=false;
    rec.interimResults=true;
    rec.maxAlternatives=1;
    rec.onstart=()=>{if(!done)events.ready();};
    rec.onresult=({results})=>{
      if(done || !results.length)return;
      const parts=Array.from(results);
      const text=parts.map(r=>r[0]?.transcript?.trim()).filter(Boolean).join(' ');
      if(!parts.every(r=>r.isFinal)){events.partial(text);return;}
      if(!text){fail('no-speech');return;}
      cancel();
      events.final(text);
    };
    rec.onerror=e=>fail(e.error??'unknown');
    rec.onend=()=>fail('no-speech');
    timer=setTimeout(()=>fail('timeout'),30000);
    rec.start();
  }catch(e){fail(e instanceof Error && e.name==='NotAllowedError'?'not-allowed':'unknown');}
  return {cancel,get active(){return !done;}};
}
