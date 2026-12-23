import {directSpeech,words} from '@shared/zaloReports';
import {publishOfficeFrame} from '@/stores/officeFrame';
import {listenOnce,needsPreview,type SpeechWindow} from './speech';
import {MicCheck} from './MicCheck';
import {useAuthStore} from '@/stores/useAuthStore';
import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Mic,
  MicOff,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { apiRequest } from '@/api/client';
import { useAppStore } from '@/stores/useAppStore';
import { useErpStore } from '@/stores/useErpStore';
import { useOffice3DStore } from '@/stores/useOffice3DStore';
import { Badge, Button } from '@/components/ui';
import type { DepartmentId } from '@shared/types';

interface VoiceApiResponse {
  ok: boolean;
  intent: string;
  replyText: string;
  recognizedText?: string;
  engineMode?: 'INTERNAL_NLU_V2' | 'LLM_ADAPTER';
  awaitingFollowUp?: boolean;
  requiresConfirmation?: boolean;
  confirmationId?: string;
  actionSummary?: string;
  clientAction?:
    | { type: 'CAMERA_FOCUS'; departmentId: DepartmentId }
    | { type: 'CAMERA_PRESET'; preset: string }
    | { type: 'NAVIGATE'; path: string };
}

const SAMPLE_COMMANDS = [
  'Gửi tổng kết cuối ngày qua Zalo.',
  'Gửi bảng lương nhân viên tháng này.',
  'Phát lương cho toàn bộ nhân viên tháng này',
  'Gửi tình hình phát lương.',
  'Gửi báo cáo văn phòng 3D.',
  'Gửi bảng lương NV-001 qua Zalo.',
  'Gửi hồ sơ quá hạn.',
  'Gửi tin nhắn qua Zalo nhắc tôi kiểm tra kho lúc 8 giờ.',
  'Mở cổng chính.',
  'Xem phòng họp.',
  'Kết nối Zalo.',
  'Cho tôi biết hôm nay ai đi làm muộn.',
  'Triệu tập họp khẩn cấp phòng kỹ thuật và kho.',
  'Yêu cầu Phó giám đốc xử lý đơn hàng VIP.',
  'Giao cho nhân viên kinh doanh đang rảnh tư vấn khách ngân sách 35 triệu.',
  'Kiểm tra xem còn bao nhiêu RTX 5070.',
  'Kiểm tra tồn kho RTX 5060 Ti.',
  'Cho tôi xem tổng quỹ lương tháng này.',
  'Chuẩn bị bảng lương tháng này.',
  'Cho nhân viên nghỉ trưa.',
  'Chuyển đến 8 giờ sáng hôm sau.',
  'Theo dõi khách hàng vừa đến công ty.',
  'Chuyển camera sang bãi đỗ xe.',
  'Báo cáo toàn bộ sự cố hôm nay.',
  'Gửi báo cáo doanh thu qua Zalo.',
];

export function VoiceAssistantDrawer() {
  const location = useLocation();
  const navigate = useNavigate();
  const { voiceDrawerOpen, setVoiceDrawerOpen, addToast } = useAppStore();
  const bumpRefresh = useErpStore((s) => s.bumpRefresh);
  const fetchOfficeState = useErpStore((s) => s.fetchOfficeState);
  const fetchOverview = useErpStore((s) => s.fetchOverview);
  const setCameraPreset = useOffice3DStore((s) => s.setCameraPreset);
  const applyExternalCameraPreset = useOffice3DStore((s) => s.applyExternalCameraPreset);

  const [inputText, setInputText] = React.useState('');
  const [interimText, setInterimText] = React.useState('');
  const [speechPreview, setSpeechPreview] = React.useState<string | null>(null);
  const [listening, setListening] = React.useState(false);
  const [speaking, setSpeaking] = React.useState(false);
  const [ttsEnabled, setTtsEnabled] = React.useState(true);
  const [micError, setMicError] = React.useState<string | null>(null);
  const [awaitingFollowUp, setAwaitingFollowUp] = React.useState(false);
  const [engineInfo, setEngineInfo] = React.useState<{
    engineMode: 'INTERNAL_NLU_V2' | 'LLM_ADAPTER';
    model: string;
  }>({
    engineMode: 'INTERNAL_NLU_V2',
    model: 'TechPC Vietnamese NLU 2.0 (Local)',
  });
  const [busy, setBusy] = React.useState(false);
  const [messages, setMessages] = React.useState<
    Array<{ role: 'user' | 'assistant'; text: string; intent?: string }>
  >([
    {
      role: 'assistant',
      text: 'Bấm mic để bắt đầu.',
    },
  ]);
  const [pendingConfirm, setPendingConfirm] = React.useState<{ id: string; summary: string; zalo:boolean } | null>(null);
  React.useEffect(()=>{
    const confirmationId=pendingConfirm?.id;
    return ()=>{if(confirmationId)void apiRequest('/api/voice/cancel',{method:'POST',body:JSON.stringify({confirmationId})}).catch(()=>{});};
  },[pendingConfirm]);
  const recRef = React.useRef<ReturnType<typeof listenOnce> | null>(null);
  const [ready,setReady]=React.useState(false);
  const [checking,setChecking]=React.useState(false);
  const input=React.useRef<HTMLInputElement>(null);
  const log=React.useRef<HTMLDivElement>(null);
  const lock=React.useRef(false);
  const mode=useAppStore(s=>s.mode);
  const token=useAuthStore(s=>s.token);
  const generation=React.useRef(0);
  React.useEffect(()=>{
    if(log.current)log.current.scrollTop=log.current.scrollHeight;
  },[messages,interimText,speechPreview,pendingConfirm,voiceDrawerOpen]);

  React.useEffect(() => {
    if (!voiceDrawerOpen) return;
    apiRequest<{ engineMode: 'INTERNAL_NLU_V2' | 'LLM_ADAPTER'; model: string }>('/api/voice/status')
      .then((res) => setEngineInfo({ engineMode: res.engineMode, model: res.model }))
      .catch(() => {});
  }, [voiceDrawerOpen]);

  const stopSpeaking = React.useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }, []);

  const speakVietnamese = React.useCallback(
    (text: string) => {
      if (!ttsEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(text);
        utt.lang = 'vi-VN';
        utt.rate = 1.04;
        utt.onstart = () => setSpeaking(true);
        utt.onend = () => setSpeaking(false);
        utt.onerror = () => setSpeaking(false);
        window.speechSynthesis.speak(utt);
      } catch {
        setSpeaking(false);
      }
    },
    [ttsEnabled],
  );

  const executeCommand = async (cmd: string, fromMic=false) => {
    const last=messages[messages.length-1]?.intent;
    const followUp:Record<string,string>={REVENUE_QUERY:'doanh thu',CHECK_LATE_ATTENDANCE:'chấm công',INCIDENT_REPORT:'hồ sơ quá hạn',
      CHECK_STOCK:'tồn kho',PAYROLL_TOTAL:'tình hình phát lương',PENDING_QUOTES:'báo giá',IDLE_EMPLOYEES:'văn phòng 3D'};
    const clean=last && followUp[last] && !cmd.includes('?') && /^(?:hay )?gui(?: cai nay| bao cao nay| ket qua nay)? (?:qua |ve |len )?zalo(?: giup toi)?$/.test(words(cmd))
      ?'Gửi báo cáo '+followUp[last]+' qua Zalo':cmd.trim();
    if (!clean || lock.current || checking) return;
    if(/^[A-Za-z0-9_.-]{6,}:[A-Za-z0-9_.-]{12,}$/.test(clean)){
      setInputText('');setMicError('Chỉ dán khóa ở phần Kết nối Zalo.');return;
    }
    stopMic();
    const revision=generation.current;
    lock.current=true;
    setPendingConfirm(null);
    setMicError(null);
    stopSpeaking();
    setSpeechPreview(null);
    setInterimText('');
    setMessages((m) => [...m, { role: 'user', text: clean }]);
    setInputText('');
    setBusy(true);

    try {
      if(fromMic && mode==='SIMULATION' && location.pathname==='/office-3d' && directSpeech(clean)){
        await publishOfficeFrame();
        if(revision!==generation.current||!useAppStore.getState().voiceDrawerOpen||
           mode!==useAppStore.getState().mode||token!==useAuthStore.getState().token)return;
      }
      const res = await apiRequest<VoiceApiResponse>('/api/voice/command', {
        method: 'POST',
        body: JSON.stringify(fromMic?{text:clean,source:'MIC',requestId:crypto.randomUUID()}:{text:clean}),
      });

      if(revision!==generation.current)return;
      if (res.engineMode) {
        setEngineInfo((prev) => ({ ...prev, engineMode: res.engineMode! }));
      }
      setAwaitingFollowUp(Boolean(res.awaitingFollowUp));

      const prefix = res.ok ? '' : '⚠️ ';
      setMessages((m) => [...m, { role: 'assistant', text: `${prefix}${res.replyText}`, intent: res.intent }]);
      speakVietnamese(res.replyText);

      if (res.requiresConfirmation && res.confirmationId) {
        setPendingConfirm({ id: res.confirmationId, zalo:res.intent==='SEND_ZALO_REPORT',summary: res.actionSummary || res.replyText });
      }
      if(res.clientAction?.type==='NAVIGATE' && res.clientAction.path==='/zalo'){
        stopSpeaking();setVoiceDrawerOpen(false);navigate('/zalo');
      }else if (res.clientAction?.type === 'CAMERA_FOCUS') {
        setCameraPreset('ROOM', res.clientAction.departmentId);
        if (res.intent !== 'CONVENE_MEETING' && location.pathname !== '/office-3d') {
          navigate('/office-3d');
        }
      } else if (res.clientAction?.type === 'CAMERA_PRESET') {
        applyExternalCameraPreset(res.clientAction.preset);
        if (location.pathname !== '/office-3d') {
          navigate('/office-3d');
        }
      }

      bumpRefresh();
      void fetchOfficeState();
      void fetchOverview();
    } catch (err) {
      if(revision!==generation.current)return;
      const msg = err instanceof Error ? err.message : 'Lỗi kết nối API xử lý lệnh thoại.';
      setMessages((m) => [...m, { role: 'assistant', text: `⛔ ${msg}` }]);
      speakVietnamese(msg);
    } finally {
      lock.current=false;
      setBusy(false);
    }
  };

  const handleConfirmPending = async () => {
    if (!pendingConfirm || lock.current || checking) return;
    stopMic();stopSpeaking();
    const revision=generation.current;
    lock.current=true;
    setBusy(true);
    try {
      const res = await apiRequest<VoiceApiResponse>('/api/voice/confirm', {
        method: 'POST',
        body: JSON.stringify({ confirmationId: pendingConfirm.id }),
      });
      if(revision!==generation.current)return;
      setMessages((m) => [
        ...m,
        { role: 'assistant', text: `${res.ok ? '✅' : '⛔'} ${res.replyText}`, intent: res.intent },
      ]);
      speakVietnamese(res.replyText);
      setPendingConfirm(null);
      bumpRefresh();
      void fetchOfficeState();
      void fetchOverview();
    } catch (err) {
      if(revision!==generation.current)return;
      const msg = err instanceof Error ? err.message : 'Thao tác xác nhận thất bại.';
      setMessages((m) => [...m, { role: 'assistant', text: `⛔ ${msg}` }]);
      addToast({ type: 'error', title: 'Thực thi thất bại', message: msg });
      setPendingConfirm(null);
    } finally {
      lock.current=false;
      setBusy(false);
    }
  };

  const stopMic = React.useCallback(() => {
    recRef.current?.cancel();recRef.current=null;
    setReady(false);setListening(false);setInterimText('');
  },[]);

  const toggleMic=()=>{
    if(recRef.current?.active){stopMic();return;}
    if(lock.current || checking || !token)return;
    stopSpeaking();setMicError(null);setSpeechPreview(null);setPendingConfirm(null);
    setReady(false);setListening(true);
    const revision=generation.current;
    recRef.current=listenOnce(window as SpeechWindow,{
      ready:()=>setReady(true),
      partial:setInterimText,
      final:(text)=>{
        stopMic();
        if(!useAppStore.getState().voiceDrawerOpen || generation.current!==revision ||
           mode!==useAppStore.getState().mode || token!==useAuthStore.getState().token)return;
        if(needsPreview(text))setSpeechPreview(text);
        else void executeCommand(text,true);
      },
      error:msg=>{stopMic();setMicError(msg);window.requestAnimationFrame(()=>input.current?.focus());}
    });
  };
  // Keep recognition inside the original click gesture, including when the panel was closed.
  React.useLayoutEffect(()=>{
    window.addEventListener('techpc-listen',toggleMic);
    return ()=>window.removeEventListener('techpc-listen',toggleMic);
  });
  React.useEffect(()=>{
    if(!token)setVoiceDrawerOpen(false);
    setAwaitingFollowUp(false);setMicError(null);
    setPendingConfirm(null);setSpeechPreview(null);setChecking(false);setInputText('');
    setMessages([{role:'assistant',text:'Nói “Gửi tổng kết cuối ngày qua Zalo” hoặc “Gửi bảng lương tháng này”. Để xem trước, chọn một câu mẫu hoặc nhập lệnh.'}]);
    const epoch=generation;
    return ()=>{epoch.current++;stopMic();stopSpeaking();};
  },[mode,token,setVoiceDrawerOpen,stopMic,stopSpeaking]);
  React.useEffect(()=>{
    const hide=()=>{if(document.hidden){stopMic();setChecking(false);stopSpeaking();}};
    document.addEventListener('visibilitychange',hide);
    return ()=>document.removeEventListener('visibilitychange',hide);
  },[stopMic,stopSpeaking]);
  const closeDrawer=()=>{
    generation.current++;stopMic();stopSpeaking();setChecking(false);
    setPendingConfirm(null);setSpeechPreview(null);setMicError(null);setVoiceDrawerOpen(false);
  };

  if (!voiceDrawerOpen) return null;

  return (
    <div className="fixed inset-y-0 right-0 z-[85] flex w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-navy-700 dark:bg-[#0F1E36]">
      <div className="flex items-center justify-between border-b border-slate-200 bg-[#17263B] px-4 py-3 text-white dark:border-navy-700">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2563EB]">
            <Mic className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 text-sm font-bold">
              <span>Trợ lý tiếng Việt</span>
              <Badge variant={engineInfo.engineMode === 'LLM_ADAPTER' ? 'success' : 'cyan'}>
                <Cpu className="h-3 w-3" />
                {engineInfo.engineMode === 'LLM_ADAPTER' ? 'LLM Adapter' : 'Internal NLU 2.0'}
              </Badge>
            </div>
            <div className="text-[11px] text-[#38BDF8]">
              {engineInfo.model} • Đa lượt &amp; Kiểm tra quyền RBAC
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {speaking ? (
            <button
              onClick={stopSpeaking}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 px-2 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/30"
              title="Ngắt lời đọc giọng nói"
            >
              <Square className="h-3 w-3 fill-current" /> Ngắt lời
            </button>
          ) : null}
          <button
            onClick={() => {
              if (ttsEnabled) stopSpeaking();
              setTtsEnabled((v) => !v);
            }}
            className="rounded-lg p-1.5 hover:bg-white/10"
            title={ttsEnabled ? 'Tắt đọc phản hồi' : 'Bật đọc phản hồi tiếng Việt'}
          >
            {ttsEnabled ? (
              <Volume2 className="h-4 w-4 text-[#06B6D4]" />
            ) : (
              <VolumeX className="h-4 w-4 text-slate-400" />
            )}
          </button>
          <button
            onClick={closeDrawer}
            aria-label="Đóng trợ lý"
            className="rounded-lg p-1.5 hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {micError ? (
        <div className="flex items-start gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-[11px] text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-200">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div className="flex-1">{micError}</div>
          <button onClick={() => setMicError(null)} className="font-bold hover:underline">
            Đóng
          </button>
        </div>
      ) : null}

      <div className="space-y-2 border-b border-slate-200 px-4 py-3 text-xs dark:border-navy-700">
        <div role="status" className="font-semibold text-blue-700 dark:text-cyan-300">
          {listening?(ready?'Đang nghe • Nói một câu tiếng Việt':'Đang mở mic… Cho phép micro nếu trình duyệt hỏi.'):busy?'Đang xử lý lệnh…':'Bấm mic để nói một lệnh'}
        </div>
        <div className="flex flex-wrap gap-3 font-semibold">
          <button type="button" disabled={busy || listening} onClick={()=>{stopSpeaking();setChecking(v=>!v);}}>{checking?'Tắt kiểm tra':'Kiểm tra mic'}</button>
          <button type="button" disabled={checking || busy} onClick={()=>{stopMic();stopSpeaking();input.current?.focus();setMicError('Nhấn Windows + H, nói vào ô nhập lệnh, kiểm tra câu rồi nhấn Enter.');}}>Nhập bằng Windows + H</button>
          <button type="button" onClick={()=>{closeDrawer();navigate('/zalo');}}>Kết nối Zalo</button>
        </div>
        <div className="rounded-lg bg-blue-50 p-2 leading-5 text-blue-900 dark:bg-blue-950 dark:text-cyan-100">
          Nói “Gửi…” để gửi ngay tới Zalo đã ghép. Báo cáo lấy dữ liệu Văn phòng 3D, kể cả khi đang mở LIVE.
        </div>
        {checking && <MicCheck onClose={()=>setChecking(false)}/>}
      </div>
      {/* Chat Log */}
      <div ref={log} aria-live="polite" className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 text-xs">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[87%] rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                m.role === 'user'
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-slate-100 text-[#17263B] dark:bg-navy-800 dark:text-slate-100'
              }`}
            >
              <div>{m.text}</div>
              {m.intent ? (
                <div className="mt-1 text-[10px] opacity-65">Intent: {m.intent}</div>
              ) : null}
            </div>
          </div>
        ))}

        {interimText ? (
          <div className="rounded-xl border border-cyan-400/40 bg-cyan-50/60 p-2.5 text-[11px] italic text-cyan-800 dark:bg-cyan-950/30 dark:text-cyan-200">
            Đang nghe: “{interimText}...”
          </div>
        ) : null}

        {speechPreview ? (
          <div className="rounded-xl border border-blue-300 bg-blue-50 p-3 dark:border-blue-700 dark:bg-blue-950/40">
            <div className="font-bold text-[#2563EB] dark:text-[#38BDF8]">
              Xem trước câu lệnh giọng nói nhận diện được:
            </div>
            <p className="mt-1 font-medium text-slate-800 dark:text-white">“{speechPreview}”</p>
            <div className="mt-2.5 flex gap-2">
              <Button size="sm" onClick={() => void executeCommand(speechPreview)}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Gửi lệnh này
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setInputText(speechPreview);
                  setSpeechPreview(null);
                }}
              >
                Chỉnh sửa
              </Button>
              <Button size="sm" variant="outline" onClick={() => setSpeechPreview(null)}>
                Hủy
              </Button>
            </div>
          </div>
        ) : null}

        {pendingConfirm ? (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 dark:border-amber-700 dark:bg-amber-950/40">
            <div className="font-bold text-[#D97706]">Xác nhận thao tác</div>
            <p className="mt-2 max-h-[35vh] overflow-auto whitespace-pre-wrap break-words text-xs leading-5">{pendingConfirm.summary}</p>
            <div className="mt-2.5 flex gap-2">
              <Button size="sm" disabled={busy} onClick={() => void handleConfirmPending()}>
                <CheckCircle2 className="h-3.5 w-3.5" /> {pendingConfirm.zalo?'Gửi thật qua Zalo':'Xác nhận thực thi'}
              </Button>
              <Button size="sm" disabled={busy} variant="outline" onClick={() => setPendingConfirm(null)}>
                Hủy bỏ
              </Button>
            </div>
          </div>
        ) : null}

        {awaitingFollowUp ? (
          <div className="rounded-lg bg-blue-50 px-3 py-1.5 text-[11px] text-[#2563EB] dark:bg-blue-950/40 dark:text-cyan-300">
            💬 Đang trong ngữ cảnh hội thoại đa lượt — Bạn có thể trả lời ngắn gọn thông tin còn thiếu.
          </div>
        ) : null}
      </div>

      {/* Quick V18 Command Chips */}
      <div className="border-t border-slate-200 px-4 py-2.5 dark:border-navy-700">
        <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
          Lệnh mẫu
        </div>
        <div className="flex max-h-20 flex-wrap gap-1.5 overflow-y-auto">
          {SAMPLE_COMMANDS.map((cmd) => (
            <button
              key={cmd}
              disabled={busy || checking}
              onClick={() => void executeCommand(cmd)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-left text-[11px] hover:border-[#2563EB] hover:text-[#2563EB] dark:border-navy-700 dark:bg-navy-900"
            >
              {cmd}
            </button>
          ))}
        </div>
      </div>

      {/* Mic + Text Input Fallback */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void executeCommand(inputText);
        }}
        className="flex items-center gap-2 border-t border-slate-200 p-3 dark:border-navy-700"
      >
        <button
          type="button"
          onClick={toggleMic}
          disabled={busy || checking}
          aria-label={listening?'Hủy nghe':'Nói lệnh tiếng Việt'}
          aria-pressed={listening}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
            listening
              ? 'animate-pulse bg-[#DC2626] text-white'
              : 'bg-slate-100 text-[#17263B] hover:bg-slate-200 dark:bg-navy-800 dark:text-white'
          }`}
          title={listening ? 'Tắt Microphone' : 'Bật Microphone nói tiếng Việt'}
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>
        <input
          type="text"
          ref={input}
          maxLength={600}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={
            awaitingFollowUp
              ? 'Nhập câu trả lời bổ sung (VD: PC-002)...'
              : 'Nhập lệnh tiếng Việt có dấu hoặc không dấu...'
          }
          className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-[#2563EB] focus:bg-white focus:outline-none dark:border-navy-700 dark:bg-navy-900"
        />
        <Button type="submit" size="sm" aria-label="Gửi lệnh" disabled={busy || checking || !inputText.trim()}>
          <Send className="h-3.5 w-3.5" />
        </Button>
      </form>
    </div>
  );
}
