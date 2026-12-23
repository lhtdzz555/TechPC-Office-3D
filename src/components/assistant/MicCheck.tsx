import React from 'react';

export function MicCheck({onClose}:{onClose:()=>void}){
  const [level,setLevel]=React.useState(0);
  const [message,setMessage]=React.useState('Đang chờ quyền dùng micro…');
  React.useEffect(()=>{
    let closed=false;
    let stream:MediaStream|undefined,context:AudioContext|undefined;
    let tick=0,timeout=0;
    const stop=()=>{
      closed=true;
      window.clearInterval(tick);
      window.clearTimeout(timeout);
      stream?.getTracks().forEach(track=>track.stop());
      if(context && context.state!=='closed')void context.close();
    };
    const check=async()=>{
      try{
        const audio=await navigator.mediaDevices.getUserMedia({audio:true});
        if(closed){audio.getTracks().forEach(track=>track.stop());return;}
        stream=audio;
        context=new AudioContext();
        const analyser=context.createAnalyser();
        context.createMediaStreamSource(stream).connect(analyser);
        const samples=new Float32Array(analyser.fftSize);
        let peak=0;
        setMessage('Hãy nói thử trong 5 giây. Âm thanh chỉ được đo tại máy.');
        tick=window.setInterval(()=>{
          analyser.getFloatTimeDomainData(samples);
          const power=Math.sqrt(samples.reduce((sum,x)=>sum+x*x,0)/samples.length);
          peak=Math.max(peak,power);
          setLevel(Math.min(100,Math.round(power*1200)));
        },80);
        timeout=window.setTimeout(()=>{
          stop();setLevel(0);
          setMessage(peak>0.005?'Mic có tín hiệu. Nếu chưa nhận ra chữ, thử nhập giọng nói Windows.':'Tín hiệu quá nhỏ. Kiểm tra thiết bị đầu vào và âm lượng micro.');
        },5000);
      }catch(e){
        if(closed)return;
        stop();
        setMessage(e instanceof Error && e.name==='NotAllowedError'?'Quyền mic bị chặn. Hãy cho phép mic trong trình duyệt và Windows.':'Không truy cập được thiết bị thu âm. Kiểm tra mic trong Cài đặt âm thanh Windows.');
      }
    };
    void check();return stop;
  },[]);
  return <div className="space-y-2 rounded-xl bg-slate-100 p-3 text-xs text-slate-800">
    <p role="status">{message}</p>
    <meter value={level} max={100} aria-label="Mức âm thanh micro" className="h-3 w-full"/>
    <button type="button" className="font-bold text-blue-700" onClick={onClose}>Đóng kiểm tra</button>
  </div>;
}
