import { transportLabel } from '@/office/simulation/commute';
import { globalMeetingVoice } from '@/office/audio/MeetingVoiceEngine';
import React from 'react';
import { useNavigate } from 'react-router-dom';
import type { ClockSpeedMultiplier } from '@shared/types';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Box,
  Building2,
  Camera,
  Car,
  CheckCircle2,
  ChevronDown,
  Clock,
  CloudRain,
  Eye,
  EyeOff,
  FastForward,
  Film,
  Layers,
  Maximize2,
  Mic,
  Minimize2,
  Moon,
  Pause,
  Play,
  RotateCcw,
  ScrollText,
  Settings,
  Sliders,
  Sparkles,
  StepForward,
  Sun,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ROOM_SPECS } from '../config/officeLayout';
import {
  TIME_OF_DAY_PRESETS,
  WEATHER_LABELS,
} from '@/office/city/CityConfig';
import {
  RUNTIME_AGENTS_STORAGE_KEY,
  useOffice3DStore,
  type CameraMode,
  type QualityPreset,
  type RoofDisplayMode,
  type TimeOfDay,
  type WeatherKind,
} from '@/stores/useOffice3DStore';
import { useAppStore } from '@/stores/useAppStore';
import { useErpStore } from '@/stores/useErpStore';
import { apiRequest } from '@/api/client';

const CAMERA_PRESET_ITEMS: Array<{ mode: CameraMode; label: string }> = [
  { mode: 'CITY_OVERVIEW', label: '1. Toàn cảnh Thành phố' },
  { mode: 'OVERVIEW', label: '2. Toàn cảnh Văn phòng' },
  { mode: 'FACADE', label: '3. Mặt tiền TechPC' },
  { mode: 'MAIN_GATE', label: '4. Cổng chính & Cửa tự động' },
  { mode: 'PARKING', label: '5. Bãi đỗ xe thông minh' },
  { mode: 'STREET', label: '6. Đường phố 4 làn' },
  { mode: 'SHOWROOM', label: '7. Showroom PC 8 khu' },
  { mode: 'RECEPTION', label: '8. Sảnh lễ tân' },
  { mode: 'TOP_DOWN', label: '9. Góc nhìn từ trên cao' },
  { mode: 'PEDESTRIAN_VIEW', label: '10. Góc nhìn người đi bộ' },
  { mode: 'FIRST_PERSON', label: '11. Góc nhìn thứ nhất' },
  { mode: 'FOLLOW_CUSTOMER', label: '12. Theo dõi khách hàng' },
  { mode: 'FOLLOW', label: '13. Theo dõi nhân viên' },
  { mode: 'FOLLOW_VEHICLE', label: '14. Theo dõi phương tiện' },
  { mode: 'FREE_CAM', label: '15. Camera tự do' },
  { mode: 'FLYCAM', label: '16. Camera Flycam 360°' },
  { mode: 'CINEMATIC', label: '17. Trình diễn điện ảnh (17 cảnh)' },
  { mode:'BUS_STOP',label:'18. Trạm xe buýt TechPC' },
];

const QUALITY_LABELS: Record<QualityPreset, string> = {
  Low: 'Hiệu năng',
  Balanced: 'Cân bằng',
  High: 'Cao',
  Ultra: 'Ultra',
};

const SPEED_OPTIONS: ClockSpeedMultiplier[] = [1, 2, 5, 10, 30, 60];

const TIME_JUMP_PRESETS = [
  { hm: '07:40', label: '07:40 • Nhân viên đến công ty' },
  { hm: '08:05', label: '08:05 • Họp nhanh đầu ngày' },
  { hm: '08:15', label: '08:15 • Bắt đầu đón khách' },
  { hm: '09:15', label: '09:15 • Làm việc cao điểm sáng' },
  { hm: '10:05', label: '10:05 • Nghỉ giải lao sáng' },
  { hm: '12:15', label: '12:15 • Nghỉ trưa luân phiên' },
  { hm: '14:00', label: '14:00 • Làm việc buổi chiều' },
  { hm: '17:20', label: '17:20 • Tổng kết & bàn giao' },
  { hm: '17:40', label: '17:40 • Tan làm & tăng ca' },
  { hm: '20:00', label: '20:00 • Đóng cửa / Bảo vệ trực' },
  { hm: '+1d 08:00', label: '08:00 Sáng hôm sau (+1 ngày)' },
];

type OpenMenu = 'STAFF' | 'NONE' | 'CAMERA' | 'ROOMS' | 'CLOCK' | 'ENV' | 'DISPLAY' | 'STATS' | 'SETTINGS';

export function TopToolbar3D({
  isFullscreen,
  onToggleFullscreen,
  onRunDemo,
  onRunCarPurchaseDemo,
  carDemoRunning = false,
}: {
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onRunDemo: () => void;
  onRunCarPurchaseDemo?: () => void;
  carDemoRunning?: boolean;
}) {
  const navigate = useNavigate();
  const { mode, setVoiceDrawerOpen, addToast } = useAppStore();
  const fetchOfficeState = useErpStore((s) => s.fetchOfficeState);
  const updateWorkingTime = useErpStore((s) => s.updateWorkingTime);
  const conveneMeeting = useErpStore((s) => s.conveneMeeting);
  const completeMeeting = useErpStore((s) => s.completeMeeting);
  const activeMeeting = useErpStore((s) => s.activeMeeting);

  const store = useOffice3DStore();
  const employees = useErpStore(s=>s.employees);
  const positions = Object.values(store.staffPositions);
  const visibleStaff=positions.filter(p=>p.visible).length;
  const [conclusion,setConclusion]=React.useState('');
  React.useEffect(()=>setConclusion(''),[activeMeeting?.code]);
  const [topic,setTopic]=React.useState('');
  const [meetingBusy,setMeetingBusy]=React.useState(false);
  const flagged = positions.filter(p=>p.warning).length;
  const [openMenu, setOpenMenu] = React.useState<OpenMenu>('NONE');
  const toolbarRef = React.useRef<HTMLElement>(null);

  React.useEffect(() => {
    if (openMenu === 'NONE') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu('NONE');
    };
    const onPointer = (e: PointerEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenMenu('NONE');
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointer);
    };
  }, [openMenu]);

  const toggleMenu = (m: OpenMenu) => setOpenMenu((prev) => (prev === m ? 'NONE' : m));

  const handleResetSim = async () => {
    try {
      await apiRequest('/api/simulation/reset', { method: 'POST' });
      try {
        localStorage.removeItem(`${RUNTIME_AGENTS_STORAGE_KEY}_SIMULATION`);
      } catch {
        // Ignore
      }
      await fetchOfficeState();
      useOffice3DStore.setState(s=>({timeJumpNonce:s.timeJumpNonce+1}));
      addToast({
        type: 'success',
        title: 'Đã Reset Simulation',
        message: 'Toàn bộ nhân sự, đồng hồ vận hành & hồ sơ đã về trạng thái chuẩn.',
      });
    } catch (err) {
      addToast({ type: 'error', title: 'Không thể reset', message: err instanceof Error ? err.message : '' });
    }
  };

  const handleTimeJump = async (hm: string, label: string) => {
    const updated = await updateWorkingTime({
      clockMode: 'SIMULATED',
      paused: false,
      jumpToIsoOrHm: hm,
    });
    if (updated) {
      if(mode==='SIMULATION'){
        if(hm==='07:40'||hm==='17:40')store.setCameraPreset('CITY_OVERVIEW');
        else if(store.cameraMode==='CITY_OVERVIEW')store.setCameraPreset('OVERVIEW');
      }
      addToast({
        type: 'info',
        title: `Đồng hồ vận hành: ${updated.clock.hm} ICT`,
        message: `Đã chuyển đến ${label} (${updated.clock.dateKey}).`,
      });
    }
  };

  const handleSpeedChange = async (spd: ClockSpeedMultiplier) => {
    await updateWorkingTime({ clockMode: 'SIMULATED', speedMultiplier: spd, paused: false });
  };

  const handleCycleSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(store.simSpeed);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    void handleSpeedChange(next);
  };

  const handleTogglePause = async () => {
    const nextAuto = !store.autoSim;
    await updateWorkingTime({paused:!nextAuto});
  };

  const handleQuickEmergencyMeeting = async () => {
    if(meetingBusy || activeMeeting)return;
    setMeetingBusy(true);
    try {
      const m = await conveneMeeting({
        type: 'EMERGENCY',
        severity: 'P1',
        title: 'Họp khẩn cấp: Điều phối Kỹ thuật - Kho - Kinh doanh',
        reason: topic.trim() || 'Đơn nào có nguy cơ trễ hẹn? Kho và Kỹ thuật cùng xem cách xử lý nhé.',
        departments: ['ROOM_TECH', 'ROOM_WAREHOUSE', 'ROOM_SALES'],
        durationMinutes: 15,
      });
      setTopic('');
      store.setCameraPreset('ROOM','ROOM_MEETING');
      setOpenMenu('NONE');
      addToast({
        type: 'warning',
        title: `Đã triệu tập ${m.code}`,
        message: `${m.attendeeCodes.length} người được mời. Cuộc trao đổi bắt đầu khi mọi người đã ngồi vào bàn.`,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Không thể triệu tập họp',
        message: err instanceof Error ? err.message : '',
      });
    }finally{setMeetingBusy(false);}
  };

  const handleEndMeeting = async () => {
    if (!activeMeeting || meetingBusy) return;
    setMeetingBusy(true);
    try {
      await completeMeeting(activeMeeting.id,conclusion.trim());
      addToast({
        type: 'success',
        title: `Đã kết thúc ${activeMeeting.code}`,
        message: 'Biên bản họp đã đồng bộ lên Dashboard, nhân sự quay lại bàn làm việc.',
      });
    } catch (err) {
      addToast({ type: 'error', title: 'Lỗi kết thúc họp', message: err instanceof Error ? err.message : '' });
    }finally{setMeetingBusy(false);}
  };

  if (store.uiCollapsed) return null;

  const isNight = store.dayNight === 'NIGHT';

  return (
    <header
      ref={toolbarRef}
      className="office-toolbar pointer-events-auto relative z-30 flex shrink-0 flex-col border-b border-white/10 bg-[#081222]/95 text-[11px] text-white shadow-lg backdrop-blur-md"
    >
      {/* Row 1: Brand, Navigation & System Telemetry */}
      <div className="flex h-10 w-full items-center justify-between gap-2 border-b border-white/[0.06] px-3">
        {/* Left: Back + Brand + Clock */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            onClick={() => navigate('/dashboard')}
            className="inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-white/15 bg-white/5 px-2.5 font-medium text-slate-100 transition hover:bg-white/15"
            title="Quay lại Dashboard"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Dashboard</span>
          </button>

          <div className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap border-r border-white/10 pr-2.5 md:flex">
            <div className="flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-br from-[#2563EB] to-[#06B6D4] shadow-sm">
              <Box className="h-3.5 w-3.5 text-white" />
            </div>
            <span className="text-[11px] font-bold tracking-tight text-slate-100">
              TECHPC 4.1
            </span>
          </div>

          {/* V14 Smart Working Time & V16 Quick Meeting Dropdown */}
          <div className="relative">
            <button
              onClick={() => toggleMenu('CLOCK')}
              className={`inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md border px-2 font-semibold transition ${
                activeMeeting
                  ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                  : openMenu === 'CLOCK'
                    ? 'border-cyan-400/50 bg-cyan-500/20 text-[#38BDF8]'
                    : 'border-cyan-400/25 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20'
              }`}
              title={`Đồng hồ vận hành (${store.liveClock.slotLabel}) & Họp khẩn cấp`}
            >
              <Clock className="h-3.5 w-3.5 shrink-0 text-[#38BDF8]" />
              <span className="font-mono font-bold">
                {mode === 'LIVE' ? 'LIVE' : '3D'} · {store.liveClock.hm}
              </span>
              {activeMeeting ? (
                <span className="hidden max-w-[100px] truncate text-[10px] text-amber-200 lg:inline">
                  • Họp {store.staffSummary.inMeeting}/{activeMeeting.attendeeCodes.length}
                </span>
              ) : null}
              <ChevronDown className="h-3 w-3 shrink-0 opacity-75" />
            </button>

          {openMenu === 'CLOCK' ? (
            <div className="fixed left-24 top-11 z-50 mt-1 max-h-[calc(100vh-60px)] w-[345px] max-w-[78vw] space-y-3 overflow-y-auto rounded-xl border border-white/15 bg-[#0D1A2E]/95 p-3.5 shadow-2xl backdrop-blur-xl">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#38BDF8]">
                    Đồng hồ Doanh nghiệp (ICT)
                  </div>
                  <div className="font-mono text-sm font-bold text-white">
                    {store.liveClock.dateKey} • {store.liveClock.hms}
                  </div>
                  <div className="text-[11px] text-emerald-300">{store.liveClock.slotLabel}</div>
                </div>
                {mode==='SIMULATION' && <div className="flex flex-col gap-1">
                  <button
                    onClick={() => void updateWorkingTime({ clockMode: 'SIMULATED' })}
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                      store.liveClock.clockMode === 'SIMULATED'
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-white/5 text-slate-300'
                    }`}
                  >
                    Mô phỏng
                  </button>
                  <button
                    onClick={() => void updateWorkingTime({ clockMode: 'REALTIME', speedMultiplier: 1 })}
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                      store.liveClock.clockMode === 'REALTIME'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white/5 text-slate-300'
                    }`}
                  >
                    Giờ thực tế
                  </button>
                </div>}
              </div>

              {mode==='SIMULATION' && <><div>
                <div className="mb-1 text-[10px] font-semibold uppercase text-slate-400">
                  Tốc độ thời gian
                </div>
                <div className="grid grid-cols-6 gap-1">
                  {SPEED_OPTIONS.map((spd) => (
                    <button
                      key={spd}
                      onClick={() => void handleSpeedChange(spd)}
                      className={`rounded-md py-1 text-[11px] font-bold ${
                        store.simSpeed === spd
                          ? 'bg-[#06B6D4] text-slate-950'
                          : 'bg-white/5 text-slate-200 hover:bg-white/15'
                      }`}
                    >
                      x{spd}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 text-[10px] font-semibold uppercase text-slate-400">
                  Chuyển nhanh khung giờ vận hành
                </div>
                <div className="grid max-h-48 grid-cols-1 gap-1 overflow-y-auto pr-1">
                  {TIME_JUMP_PRESETS.map((p) => (
                    <button
                      key={p.hm}
                      onClick={() => {
                        void handleTimeJump(p.hm, p.label);
                        setOpenMenu('NONE');
                      }}
                      className="rounded-lg bg-white/5 px-2.5 py-1.5 text-left text-[11px] text-slate-200 hover:bg-[#2563EB] hover:text-white"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              </>}
              <div className="border-t border-white/10 pt-2">
                <p className="mb-2 text-[11px] text-slate-300">Đón khách sau họp sáng đến trước tổng kết. Tạm ngừng đón vào giờ trưa.</p>
                {activeMeeting ? (
                  <div className="space-y-1.5 rounded-lg border border-amber-400/30 bg-amber-500/15 p-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-200">
                      <Users className="h-3.5 w-3.5" /> {activeMeeting.code}: {activeMeeting.title}
                    </div>
                    <p className="text-xs text-white">{activeMeeting.agenda}</p>
                    <input aria-label="Kết luận họp" value={conclusion} maxLength={500} onChange={e=>setConclusion(e.target.value)}
                      placeholder="Ghi kết luận trước khi kết thúc" className="w-full rounded-md border border-white/20 bg-slate-900/60 px-2 py-1.5 text-xs text-white"/>
                    {!store.showSpeechBubbles && <button className="text-xs font-bold text-cyan-300 underline" onClick={()=>store.setShowSpeechBubbles(true)}>Bật bong bóng hội thoại</button>}
                    {!store.autoSim && <p className="text-xs text-amber-200">Đồng hồ đang dừng. Nhấn Tiếp tục để nhân viên di chuyển và trao đổi.</p>}
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => {
                          store.setCameraPreset('ROOM', 'ROOM_MEETING');
                          setOpenMenu('NONE');
                        }}
                        className="flex-1 rounded-md bg-white/10 py-1 text-[10.5px] font-semibold text-white hover:bg-white/20"
                      >
                        Xem Phòng họp
                      </button>
                      <button
                        disabled={meetingBusy} onClick={() => void handleEndMeeting()}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-md bg-emerald-600 py-1 text-[10.5px] font-semibold text-white hover:bg-emerald-500"
                      >
                        <CheckCircle2 className="h-3 w-3" /> Kết thúc họp
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                  <label className="block text-[11px] font-semibold text-slate-200">Chủ đề họp
                    <input value={topic} onChange={e=>setTopic(e.target.value)} maxLength={84}
                      placeholder="Đơn trễ hẹn và linh kiện cần kiểm tra"
                      className="mt-1 w-full rounded-lg border border-white/20 bg-slate-950/60 px-2 py-1.5 font-normal text-white placeholder:text-slate-400"/>
                  </label>
                  <button
                    disabled={meetingBusy || ['CLOSED_SECURITY','ARRIVAL','DEPARTURE'].includes(store.liveClock.slotCode)}
                    onClick={() => void handleQuickEmergencyMeeting()}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-500/20 py-1.5 text-[11px] font-bold text-amber-200 ring-1 ring-amber-400/40 hover:bg-amber-500/30"
                  >
                    <AlertTriangle className="h-3.5 w-3.5" /> {['CLOSED_SECURITY','ARRIVAL','DEPARTURE'].includes(store.liveClock.slotCode)
                      ? 'Họp khẩn khi vào ca làm việc' : 'Triệu tập Họp khẩn cấp (Phòng họp)'}
                  </button>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
        </div>

        {/* Center Navigation Controls */}
        <nav className="office-primary flex min-w-0 items-center gap-1 overflow-x-auto">
        {/* Quick City vs Office Buttons */}
        <button
          onClick={() => {
            store.setCameraPreset('CITY_OVERVIEW');
            setOpenMenu('NONE');
          }}
          className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold transition ${
            store.cameraMode === 'CITY_OVERVIEW'
              ? 'bg-[#2563EB] text-white'
              : 'text-slate-200 hover:bg-white/10'
          }`}
          title="Góc nhìn Toàn cảnh Thành phố"
        >
          <Building2 className="h-3.5 w-3.5 text-[#38BDF8]" />
          <span className="hidden md:inline">Thành phố</span>
        </button>

        <button
          onClick={() => {
            store.setCameraPreset('OVERVIEW');
            setOpenMenu('NONE');
          }}
          className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold transition ${
            store.cameraMode === 'OVERVIEW'
              ? 'bg-[#2563EB] text-white'
              : 'text-slate-200 hover:bg-white/10'
          }`}
          title="Góc nhìn Toàn cảnh Văn phòng 16 khu"
        >
          <Layers className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Văn phòng</span>
        </button>

        <div className="relative">
          <button onClick={()=>toggleMenu('STAFF')} aria-expanded={openMenu==='STAFF'}
            title="TechPC 4.1.0 · Kiểm tra vị trí nhân viên"
            className={'inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold whitespace-nowrap hover:bg-white/10 '+(flagged?'text-amber-300':'text-cyan-200')}>
            <Users className="h-3.5 w-3.5"/><span className="hidden sm:inline">Vị trí</span>
            {flagged>0 && <span>{flagged}</span>}
          </button>
          {openMenu==='STAFF' && <section className="fixed left-1/2 top-12 z-50 w-[390px] max-w-[94vw] -translate-x-1/2 overflow-hidden rounded-xl border border-white/15 bg-[#0D1A2E] shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3">
              <div><h3 className="text-sm font-bold">Vị trí nhân viên</h3>
                <div className="mt-1 text-[11px] text-slate-300">{positions.filter(p=>p.atPost).length}/{employees.length} tại vị trí làm việc · {flagged} cần kiểm tra</div>
              </div>
              <button className="rounded-md bg-white/10 px-2 py-1" onClick={()=>setOpenMenu('NONE')}>Đóng</button>
            </div>
            <div className="max-h-[65vh] overflow-auto px-2 pb-2">
              {ROOM_SPECS.map(room=>{
                const members=employees.filter(e=>e.departmentId===room.id);
                if(!members.length) return null;
                return <div key={room.id}>
                  <button className="w-full rounded bg-white/5 px-2 py-1.5 text-left text-[11px] font-semibold text-cyan-300"
                    onClick={()=>{store.setCameraPreset('ROOM',room.id);setOpenMenu('NONE');}}>{room.name} · {members.length}</button>
                  {members.map(e=>{
                    const pos=store.staffPositions[e.code];
                    return <button key={e.code} disabled={!pos?.visible} title={e.roleTitle}
                      onClick={()=>{store.selectEmployee(e.code);store.setFollowedEmployee(e.code);setOpenMenu('NONE');}}
                      className="flex w-full items-center justify-between rounded px-2 py-2 text-left hover:bg-white/10 disabled:opacity-60">
                      <span>{e.fullName}<small className="block text-slate-400">{e.code} · {e.roleTitle}<br/>{transportLabel(e.code)}</small></span>
                      <span className={'text-right text-[11px] '+(pos?.warning?'text-amber-300':pos?.atPost?'text-emerald-300':'text-sky-200')}>
                        {pos?.activity ?? 'Đang cập nhật'}<small className="block text-slate-400">{pos?.location}</small>
                      </span>
                    </button>;
                  })}
                </div>;
              })}
            </div>
          </section>}
        </div>

        {/* 18 Camera Presets Dropdown */}
        <div className="relative">
          <button
            onClick={() => toggleMenu('CAMERA')}
            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium ${
              openMenu === 'CAMERA' || store.cameraMode === 'CINEMATIC' || store.cameraMode === 'FLYCAM'
                ? 'bg-cyan-500/20 text-[#38BDF8]'
                : 'text-slate-200 hover:bg-white/10'
            }`}
            title="Hệ thống 18 Camera & Điện ảnh"
          >
            <Camera className="h-3.5 w-3.5" />
            <span className="hidden 2xl:inline">Camera</span>
            <ChevronDown className="h-3 w-3" />
          </button>
          {openMenu === 'CAMERA' ? (
            <div className="fixed left-44 top-11 z-50 mt-1 grid w-96 grid-cols-2 gap-1 rounded-xl border border-white/15 bg-[#0D1A2E]/95 p-2.5 shadow-2xl backdrop-blur-xl">
              {CAMERA_PRESET_ITEMS.map((item) => (
                <button
                  key={item.mode}
                  onClick={() => {
                    store.setCameraPreset(item.mode);
                    setOpenMenu('NONE');
                  }}
                  className={`truncate rounded-lg px-2.5 py-1.5 text-left text-[11px] hover:bg-white/10 ${
                    store.cameraMode === item.mode
                      ? 'bg-[#2563EB] font-semibold text-white'
                      : 'text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* 16 Rooms Dropdown */}
        <div className="relative">
          <button
            onClick={() => toggleMenu('ROOMS')}
            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium ${
              store.cameraMode === 'ROOM' ? 'bg-[#2563EB] text-white' : 'text-slate-200 hover:bg-white/10'
            }`}
            title="Chọn 1 trong 16 phòng ban"
          >
            <span className="hidden sm:inline">
              {store.targetDepartment
                ? ROOM_SPECS.find((r) => r.id === store.targetDepartment)?.shortLabel
                : '16 Phòng'}
            </span>
            <ChevronDown className="h-3 w-3" />
          </button>
          {openMenu === 'ROOMS' ? (
            <div className="fixed left-64 top-11 z-50 mt-1 grid w-80 grid-cols-2 gap-1 rounded-xl border border-white/15 bg-[#0D1A2E]/95 p-2 shadow-2xl backdrop-blur-xl">
              {ROOM_SPECS.map((room) => (
                <button
                  key={room.id}
                  onClick={() => {
                    store.setCameraPreset('ROOM', room.id);
                    setOpenMenu('NONE');
                  }}
                  className={`truncate rounded-lg px-2.5 py-1.5 text-left text-[11px] hover:bg-white/10 ${
                    store.targetDepartment === room.id
                      ? 'bg-[#2563EB] font-semibold text-white'
                      : 'text-slate-200'
                  }`}
                >
                  {room.shortLabel}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Cinematic 1-Click Button */}
        <button
          onClick={() => {
            store.setCameraPreset(store.cameraMode === 'CINEMATIC' ? 'CITY_OVERVIEW' : 'CINEMATIC');
            setOpenMenu('NONE');
          }}
          className={`hidden items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold md:inline-flex ${
            store.cameraMode === 'CINEMATIC'
              ? 'bg-[#06B6D4] text-slate-950'
              : 'text-slate-200 hover:bg-white/10'
          }`}
          title="Trình diễn điện ảnh tự động 17 cảnh"
        >
          <Film className="h-3.5 w-3.5" />
          <span className="hidden 2xl:inline">Điện ảnh</span>
        </button>

        {/* MÔI TRƯỜNG */}
        <div className="relative">
          <button
            onClick={() => toggleMenu('ENV')}
            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium ${
              openMenu === 'ENV' ? 'bg-cyan-500/20 text-[#38BDF8]' : 'text-slate-200 hover:bg-white/10'
            }`}
            title="Điều khiển Môi trường, Ngày đêm & Thời tiết"
          >
            {store.weatherEnabled && (store.weather === 'LIGHT_RAIN' || store.weather === 'HEAVY_RAIN') ? (
              <CloudRain className="h-3.5 w-3.5 text-cyan-300" />
            ) : isNight ? (
              <Moon className="h-3.5 w-3.5 text-cyan-300" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-amber-300" />
            )}
            <span className="hidden 2xl:inline">Môi trường</span>
            <ChevronDown className="h-3 w-3" />
          </button>

          {openMenu === 'ENV' ? (
            <div className="fixed left-80 top-11 z-50 mt-1 w-80 space-y-3 rounded-xl border border-white/15 bg-[#0D1A2E]/95 p-3.5 shadow-2xl backdrop-blur-xl">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#38BDF8]">
                Môi trường Thành phố 3D
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {[
                  { label: 'Thành phố', val: store.showCity, set: store.setShowCity },
                  { label: 'Giao thông', val: store.showTraffic, set: store.setShowTraffic },
                  { label: 'Người đi bộ', val: store.showPedestrians, set: store.setShowPedestrians },
                  { label: 'Cây xanh', val: store.showVegetation, set: store.setShowVegetation },
                  { label: 'Thời tiết', val: store.weatherEnabled, set: store.setWeatherEnabled },
                  { label: 'Chu kỳ tự động', val: store.autoDayCycle, set: store.setAutoDayCycle },
                ].map((t) => (
                  <label key={t.label} className="flex cursor-pointer items-center justify-between rounded-lg bg-white/5 px-2.5 py-1.5">
                    <span>{t.label}</span>
                    <input
                      type="checkbox"
                      checked={t.val}
                      onChange={(e) => t.set(e.target.checked)}
                      className="accent-[#06B6D4]"
                    />
                  </label>
                ))}
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[10px] font-semibold uppercase text-slate-400">
                  <span>Thời gian trong ngày (7 thời điểm)</span>
                  <button
                    type="button"
                    onClick={() => store.syncLightingToClock()}
                    className={`rounded px-1.5 py-0.5 text-[9.5px] normal-case ${
                      store.lightingLockedToClock
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30'
                    }`}
                  >
                    {store.lightingLockedToClock ? 'Đang theo giờ vận hành' : 'Đồng bộ giờ vận hành'}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {(Object.keys(TIME_OF_DAY_PRESETS) as TimeOfDay[]).map((k) => (
                    <button
                      key={k}
                      onClick={() => store.setTimeOfDay(k)}
                      className={`rounded-md px-2 py-1 text-left text-[10.5px] ${
                        store.timeOfDay === k
                          ? 'bg-[#2563EB] font-semibold text-white'
                          : 'bg-white/5 text-slate-300 hover:bg-white/15'
                      }`}
                    >
                      {TIME_OF_DAY_PRESETS[k].label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 text-[10px] font-semibold uppercase text-slate-400">
                  Thời tiết tùy chọn
                </div>
                <div className="flex flex-wrap gap-1">
                  {(Object.keys(WEATHER_LABELS) as WeatherKind[]).map((w) => (
                    <button
                      key={w}
                      onClick={() => store.setWeather(w)}
                      className={`rounded-md px-2 py-1 text-[10.5px] ${
                        store.weather === w
                          ? 'bg-[#06B6D4] font-semibold text-slate-950'
                          : 'bg-white/5 text-slate-300 hover:bg-white/15'
                      }`}
                    >
                      {WEATHER_LABELS[w]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* HIỂN THỊ */}
        <div className="relative">
          <button
            onClick={() => toggleMenu('DISPLAY')}
            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium ${
              openMenu === 'DISPLAY' ? 'bg-cyan-500/20 text-[#38BDF8]' : 'text-slate-200 hover:bg-white/10'
            }`}
            title="Tùy chọn Hiển thị"
          >
            <Eye className="h-3.5 w-3.5" />
            <span className="font-semibold text-cyan-200">Hiển thị</span>
            <ChevronDown className="h-3 w-3" />
          </button>

          {openMenu === 'DISPLAY' ? (
            <div className="fixed left-[min(45vw,calc(100vw-300px))] top-11 z-50 mt-1 w-72 space-y-2.5 rounded-xl border border-white/15 bg-[#0D1A2E]/95 p-3.5 shadow-2xl backdrop-blur-xl">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#38BDF8]">
                Lớp Hiển thị Mô hình 3D
              </div>
              <div className="space-y-1 text-[11px]">
                {[
                  { label: 'Tên phòng ban', val: store.showLabels, set: store.setShowLabels },
                  { label: 'Tên nhân viên', val: store.showEmployeeNames, set: store.setShowEmployeeNames },
                  { label: 'Tên khách hàng', val: store.showCustomerNames, set: store.setShowCustomerNames },
                  { label: 'Bong bóng hội thoại', val: store.showSpeechBubbles, set: store.setShowSpeechBubbles },
                  { label: 'Đường truyền tin điện tử', val: store.showDataFlows, set: store.setShowDataFlows },
                  { label: 'Tường kính phòng ban', val: store.showGlassWalls, set: store.setShowGlassWalls },
                  { label: 'Nội thất văn phòng', val: store.showInterior, set: store.setShowInterior },
                  { label: 'Bản đồ MiniMap Radar', val: store.showMiniMap, set: store.setShowMiniMap },
                ].map((item) => (
                  <label key={item.label} className="flex cursor-pointer items-center justify-between rounded-lg bg-white/5 px-2.5 py-1.5">
                    <span>{item.label}</span>
                    <input
                      type="checkbox"
                      checked={item.val}
                      onChange={(e) => item.set(e.target.checked)}
                      className="accent-[#06B6D4]"
                    />
                  </label>
                ))}
              </div>

              <div>
                <div className="mb-1 text-[10px] font-semibold uppercase text-slate-400">
                  Cơ chế Mái tòa nhà TechPC
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['AUTO', 'Tự động'],
                      ['SHOW', 'Hiện mái'],
                      ['HIDE', 'Ẩn mái'],
                    ] as Array<[RoofDisplayMode, string]>
                  ).map(([m, label]) => (
                    <button
                      key={m}
                      onClick={() => store.setRoofMode(m)}
                      className={`rounded-md py-1 text-[10.5px] font-semibold ${
                        store.roofMode === m ? 'bg-[#2563EB] text-white' : 'bg-white/5 text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* THỐNG KÊ THÀNH PHỐ & NHÂN SỰ */}
        </nav>

        {/* Right: Stats + FPS/Settings + Fullscreen */}
        <div className="flex shrink-0 items-center gap-1.5">
        <div className="relative hidden sm:block">
          <button
            onClick={() => toggleMenu('STATS')}
            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium ${
              openMenu === 'STATS' ? 'bg-cyan-500/20 text-[#38BDF8]' : 'text-slate-200 hover:bg-white/10'
            }`}
            title="NV hiện trên bản đồ • KH trong tòa nhà • Thống kê thành phố và bãi đỗ xe"
          >
            <Activity className="h-3.5 w-3.5 text-emerald-400" />
            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
              NV:{visibleStaff} • KH:{store.cityStats.insideCustomers}{' '}
              {activeMeeting && <span className="ml-1 text-amber-200">Họp {store.staffSummary.inMeeting}/{activeMeeting.attendeeCodes.length}</span>}
            </span>
          </button>

          {openMenu === 'STATS' ? (
            <div className="fixed right-4 top-[80px] z-50 mt-1 w-76 space-y-2 rounded-xl border border-white/15 bg-[#0D1A2E]/95 p-3.5 shadow-2xl backdrop-blur-xl">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#38BDF8]">
                Thống kê Doanh nghiệp & Thành phố
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                <div className="rounded-lg bg-white/5 p-2">
                  <div className="text-[10px] text-slate-400">NV đang làm việc</div>
                  <div className="text-sm font-bold text-emerald-400">{store.staffSummary.working} người</div>
                </div>
                <div className="rounded-lg bg-white/5 p-2">
                  <div className="text-[10px] text-slate-400">Họp / nghỉ / di chuyển / tăng ca</div>
                  <div className="text-sm font-bold text-amber-300">
                    {store.staffSummary.inMeeting} họp • {store.staffSummary.lunchOrBreak} nghỉ • {store.staffSummary.arrivingOrDeparting} đi • {store.staffSummary.overtime} tăng ca
                  </div>
                </div>
                <div className="rounded-lg bg-white/5 p-2">
                  <div className="text-[10px] text-slate-400">Xe trên bản đồ</div>
                  <div className="text-sm font-bold text-cyan-300">{store.cityStats.activeVehicles} xe</div>
                </div>
                <div className="rounded-lg bg-white/5 p-2">
                  <div className="text-[10px] text-slate-400">Người đi bộ</div>
                  <div className="text-sm font-bold text-white">{store.cityStats.activePedestrians} người</div>
                </div>
                <div className="rounded-lg bg-white/5 p-2">
                  <div className="text-[10px] text-slate-400">Khách đến / trong / về</div>
                  <div className="text-sm font-bold text-emerald-300">
                    {store.cityStats.incomingCustomers} đến • {store.cityStats.insideCustomers} trong • {store.cityStats.outgoingCustomers} về
                  </div>
                </div>
                <div className="rounded-lg bg-white/5 p-2">
                  <div className="text-[10px] text-slate-400">Chỗ ô tô trống</div>
                  <div className="text-sm font-bold text-emerald-400">
                    {store.cityStats.freeCarSpots}/{store.cityStats.totalCarSpots}
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <div className="relative">
          <button
            onClick={() => toggleMenu('SETTINGS')}
            className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md border border-white/10 bg-white/5 px-2 text-[11px] text-slate-200 transition hover:bg-white/15"
            title="Cấu hình Đồ họa RTX 3050, Âm lượng & Mô phỏng"
          >
            <span className="font-mono text-[10px] font-bold text-emerald-400">{store.fps} FPS</span>
            <Settings className="h-3.5 w-3.5" />
          </button>

          {openMenu === 'SETTINGS' ? (
            <div className="fixed right-3 top-11 z-50 mt-1 w-72 space-y-3 rounded-xl border border-white/15 bg-[#0D1A2E]/95 p-3.5 shadow-2xl backdrop-blur-xl">
              <div>
                <div className="mb-1.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <Sliders className="h-3 w-3 text-[#38BDF8]" /> 4 Mức Đồ họa (Tối ưu RTX 3050)
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {(['Low', 'Balanced', 'High', 'Ultra'] as QualityPreset[]).map((q) => (
                    <button
                      key={q}
                      onClick={() => store.setQuality(q)}
                      className={`rounded-lg py-1.5 text-[11px] font-semibold ${
                        store.quality === q
                          ? 'bg-[#2563EB] text-white'
                          : 'bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {QUALITY_LABELS[q]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] text-slate-300">
                  <span>Âm lượng không gian 3D</span>
                  <span className="font-bold text-emerald-300">{Math.round(store.soundVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={store.soundVolume}
                  onChange={(e) => store.setSoundVolume(Number(e.target.value))}
                  className="w-full accent-[#06B6D4]"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] text-slate-300">
                  <span>Giới hạn khách cùng lúc</span>
                  <span className="font-bold text-[#06B6D4]">{store.customerCount} khách</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={8}
                  value={store.customerCount}
                  onChange={(e) => store.setCustomerCount(Number(e.target.value))}
                  className="w-full accent-[#06B6D4]"
                />
              </div>

              {mode === 'SIMULATION' ? (
                <button
                  onClick={() => {
                    setOpenMenu('NONE');
                    useAppStore.getState().openConfirm({
                      title:'Đặt lại dữ liệu mô phỏng?',
                      message:'Thao tác này xóa hồ sơ, lịch họp và các thay đổi trong cơ sở dữ liệu mô phỏng. Dữ liệu LIVE được giữ nguyên.',
                      confirmLabel:'Đặt lại mô phỏng',variant:'danger',onConfirm:handleResetSim
                    });
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-500/15 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset dữ liệu Simulation
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        <button
          onClick={onToggleFullscreen}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/10 bg-white/5 text-slate-200 transition hover:bg-white/15"
          title="Toàn màn hình"
        >
          {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
        </div>
      </div>

      {/* Row 2: Dedicated Simulation Playback Dock (left) & Quick Utilities (right) */}
      <div className="flex h-9 w-full items-center justify-between gap-2 bg-[#0B172A]/95 px-3">
        <div className="flex shrink-0 items-center gap-1.5">
          {onRunCarPurchaseDemo ? (
            <button
              disabled={mode !== 'SIMULATION' || carDemoRunning}
              onClick={onRunCarPurchaseDemo}
              className={`inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-[11px] font-semibold text-white transition ${
                carDemoRunning
                  ? 'bg-emerald-600/85 ring-1 ring-emerald-300/70'
                  : 'bg-gradient-to-r from-[#059669] to-[#0284C7] hover:brightness-110'
              } disabled:opacity-60`}
              title="Tự động chạy trọn quy trình: Khách lái ô tô đến TechPC mua PC, tự động duyệt/thu tiền/bàn giao đến lúc lấy xe ra về"
            >
              <Car className="h-3.5 w-3.5 shrink-0" />
              <span>{carDemoRunning ? 'Đang chạy Demo Ô tô…' : 'Demo Khách Ô tô'}</span>
            </button>
          ) : null}

          <button
            disabled={mode !== 'SIMULATION'}
            onClick={onRunDemo}
            className="inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-[#2563EB] px-2.5 text-[11px] font-semibold text-white transition hover:bg-blue-500 disabled:opacity-50"
            title="Chọn kịch bản để tạo hồ sơ mô phỏng"
          >
            <Sparkles className="h-3 w-3 shrink-0" />
            <span>Kịch bản</span>
          </button>

          {mode === 'SIMULATION' ? (
            <div className="ml-1 flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] p-0.5">
              <button
                onClick={() => void handleTogglePause()}
                className="inline-flex h-5 items-center gap-1 rounded px-1.5 text-[10.5px] font-medium text-slate-200 transition hover:bg-white/10"
                title={store.autoSim ? 'Tạm dừng mô phỏng' : 'Tiếp tục chạy tự động'}
              >
                {store.autoSim ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                <span className="hidden md:inline">{store.autoSim ? 'Tạm dừng' : 'Tiếp tục'}</span>
              </button>
              <button
                disabled={store.autoSim}
                onClick={store.triggerStepTick}
                className="hidden h-5 w-5 items-center justify-center rounded text-slate-200 transition hover:bg-white/10 disabled:opacity-40 sm:inline-flex"
                title={store.autoSim ? 'Tạm dừng để chạy từng bước' : 'Chạy từng bước'}
              >
                <StepForward className="h-3 w-3" />
              </button>
              <button
                onClick={handleCycleSpeed}
                className="inline-flex h-5 shrink-0 items-center gap-0.5 whitespace-nowrap rounded border border-cyan-400/25 bg-cyan-500/10 px-1.5 text-[10.5px] font-bold text-[#38BDF8] transition hover:bg-cyan-500/20"
                title="Tốc độ thời gian (x1, x2, x5, x10, x30, x60)"
              >
                <FastForward className="h-3 w-3" />
                <span>x{store.simSpeed}</span>
              </button>
            </div>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            onClick={() => {
              const next = !store.meetingVoiceEnabled;
              store.setMeetingVoiceEnabled(next);
              if (!next) globalMeetingVoice.stop();
            }}
            className={`inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-md border px-2 text-[11px] font-medium transition ${
              store.meetingVoiceEnabled
                ? 'border-violet-400/40 bg-violet-500/20 text-violet-200 hover:bg-violet-500/30'
                : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
            title={
              store.meetingVoiceEnabled
                ? 'Tắt giọng nói từng nhân viên khi họp'
                : 'Bật giọng nói riêng cho từng nhân viên khi họp'
            }
          >
            <Users className="h-3.5 w-3.5" />
            <span className="hidden md:inline">
              {store.meetingVoiceEnabled ? 'Giọng họp: Bật' : 'Giọng họp: Tắt'}
            </span>
          </button>

          <button
            onClick={() => store.setSoundEnabled(!store.soundEnabled)}
            className={`inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-md border border-white/10 px-2 text-[11px] font-medium transition ${
              store.soundEnabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
            title={store.soundEnabled ? 'Tắt âm thanh không gian 3D' : 'Bật âm thanh không gian 3D'}
          >
            {store.soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            <span className="hidden md:inline">Âm thanh</span>
          </button>

          <button
            aria-label="Bấm để nói lệnh tiếng Việt"
            onClick={() => setVoiceDrawerOpen(true, true)}
            className="inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-md border border-cyan-400/35 bg-cyan-500/15 px-2.5 text-[11px] font-semibold text-[#38BDF8] transition hover:bg-cyan-500/25"
            title="Bấm để nói lệnh tiếng Việt"
          >
            <Mic className="h-3.5 w-3.5 shrink-0" />
            <span>Nói lệnh</span>
          </button>

          <button
            onClick={() => store.setBottomLogOpen(!store.bottomLogOpen)}
            className={`hidden h-6 items-center gap-1 whitespace-nowrap rounded-md border border-white/10 px-2 text-[11px] font-medium transition sm:inline-flex ${
              store.bottomLogOpen ? 'bg-white/15 text-[#06B6D4]' : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
            title="Nhật ký hoạt động"
          >
            <ScrollText className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Nhật ký</span>
          </button>

          <button
            onClick={() => store.setUiCollapsed(true)}
            className="inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-md border border-white/10 bg-white/5 px-2 text-[11px] font-medium text-slate-300 transition hover:bg-white/10"
            title="Thu gọn toàn bộ giao diện để ngắm mô hình 3D"
          >
            <EyeOff className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Ẩn UI</span>
          </button>
        </div>
      </div>
    </header>
  );
}
