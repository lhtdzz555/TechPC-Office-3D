import {playWorkday} from '@/office/simulation/workdayDemo';
import {
  playCarCustomerPurchaseDemo,
  type CarDemoBuildOptions,
  type CarDemoProgress,
} from '@/office/simulation/carPurchaseDemo';
import React from 'react';
import type { DepartmentId } from '@shared/types';
import { Car, CheckCircle2, Crosshair, Eye, Film, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import { globalMeetingVoice } from '@/office/audio/MeetingVoiceEngine';
import { useAppStore } from '@/stores/useAppStore';
import { useErpStore } from '@/stores/useErpStore';
import { useOffice3DStore } from '@/stores/useOffice3DStore';
import { OfficeCanvas } from '@/three/OfficeCanvas';
import { TopToolbar3D } from '@/three/hud/TopToolbar3D';
import { LeftQuickNav3D } from '@/three/hud/LeftQuickNav3D';
import { RightInspector3D } from '@/three/hud/RightInspector3D';
import { BottomActivityLog3D } from '@/three/hud/BottomActivityLog3D';
import { CityMiniMap } from '@/office/components/scene/CityMiniMap';
import { ShowroomProductModal } from '@/office/studio/environment/ShowroomProductModal';
import { apiRequest } from '@/api/client';

class CanvasErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: string | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(err: Error) {
    return { error: err.message };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center bg-[#0B1524] p-6 text-center text-white">
          <h2 className="text-lg font-bold text-red-400">Không thể khởi tạo WebGL 3D</h2>
          <p className="mt-2 max-w-md text-xs text-slate-300">{this.state.error}</p>
          <button className="mt-3 rounded-lg bg-blue-600 px-3 py-2 text-sm" onClick={()=>{useOffice3DStore.getState().setQuality('Low');this.setState({error:null});}}>Thử lại ở chất lượng thấp</button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function Office3DPage({active}:{active:boolean}) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = React.useState(false);

  const mode = useAppStore((s) => s.mode);
  const addToast = useAppStore((s) => s.addToast);
  const { fetchOfficeState, fetchOverview, refreshTick, officeError, officeLoading } = useErpStore();

  const setCameraPreset = useOffice3DStore((s) => s.setCameraPreset);
  const setFollowedCustomer = useOffice3DStore((s) => s.setFollowedCustomer);
  const cameraMode = useOffice3DStore((s) => s.cameraMode);
  const cinematicCaption = useOffice3DStore((s) => s.cinematicCaption);
  const activeMeetingSpeaker = useOffice3DStore((s) => s.activeMeetingSpeaker);
  const lastOrderReceipt = useOffice3DStore((s) => s.lastOrderReceipt);
  const setLastOrderReceipt = useOffice3DStore((s) => s.setLastOrderReceipt);
  const meetingVoiceEnabled = useOffice3DStore((s) => s.meetingVoiceEnabled);
  const setMeetingVoiceEnabled = useOffice3DStore((s) => s.setMeetingVoiceEnabled);

  React.useEffect(() => {
    if (!lastOrderReceipt) return;
    const t = window.setTimeout(() => setLastOrderReceipt(null), 6500);
    return () => window.clearTimeout(t);
  }, [lastOrderReceipt, setLastOrderReceipt]);
  const uiCollapsed = useOffice3DStore((s) => s.uiCollapsed);
  const setUiCollapsed = useOffice3DStore((s) => s.setUiCollapsed);

  React.useEffect(() => {
    if(!active)return;
    void fetchOfficeState();
    void fetchOverview();
  }, [active,fetchOfficeState, fetchOverview, mode, refreshTick]);

  React.useEffect(()=>{
    const sync=()=>setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange',sync);
    return ()=>document.removeEventListener('fullscreenchange',sync);
  },[]);
  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await containerRef.current?.requestFullscreen();
    } catch { addToast({type:'warning',title:'Trình duyệt chưa cho phép toàn màn hình'}); }
  };

  type Scenario={code:string;name:string;description:string};
  const [scenarios,setScenarios]=React.useState<Scenario[]>([]);
  const [busy,setBusy]=React.useState(false);
  React.useEffect(()=>{setScenarios([]);},[mode]);
  const demo=React.useRef<AbortController|null>(null);
  const autoStartedRef = React.useRef(false);
  const [scene,setScene]=React.useState('');
  const [carDemoProgress, setCarDemoProgress] = React.useState<CarDemoProgress | null>(null);
  const employeeCount = useErpStore(s=>s.employees.length);
  const revision=useErpStore(s=>s.workingTime?.config.updatedAt);
  const meeting=useErpStore(s=>s.activeMeeting?.code);
  const workingDay=useErpStore(s=>s.workingTime?.clock.isWorkDay);
  React.useEffect(()=>{
    if(!active || mode!=='SIMULATION') {
      demo.current?.abort();
      autoStartedRef.current = false;
    }
    return ()=>{demo.current?.abort();};
  },[active,mode]);
  const startDay=async()=>{
    if(demo.current||!revision||meeting||mode!=='SIMULATION')return;
    setScenarios([]);
    demo.current=new AbortController();
    try{await playWorkday(demo.current.signal,setScene);}
    finally{demo.current=null;setScene('');}
  };
  const startCarPurchaseDemo = React.useCallback(async (buildOptions?: CarDemoBuildOptions) => {
    if (useAppStore.getState().mode !== 'SIMULATION') return;
    if (demo.current) {
      demo.current.abort();
      demo.current = null;
    }
    setScenarios([]);
    setScene('');
    const controller = new AbortController();
    demo.current = controller;
    setCarDemoProgress({
      step: 1,
      totalSteps: 14,
      title: buildOptions?.label
        ? `Khởi tạo Demo tự động: Khách VIP lái ô tô đến lấy bộ ${buildOptions.label}…`
        : 'Khởi tạo kịch bản tự động: Khách VIP lái ô tô đến TechPC mua trọn bộ PC…',
    });
    try {
      await playCarCustomerPurchaseDemo(
        controller.signal,
        (info) => {
          if (!controller.signal.aborted) setCarDemoProgress(info);
        },
        buildOptions,
      );
    } catch (err) {
      if (!controller.signal.aborted) {
        addToast({
          type: 'error',
          title: 'Demo tự động dừng do lỗi',
          message: err instanceof Error ? err.message : '',
        });
      }
    } finally {
      if (demo.current === controller) {
        demo.current = null;
        setCarDemoProgress(null);
      }
    }
  }, [addToast]);

  // Tự động chạy Demo khách VIP đi ô tô mua trọn bộ PC ngay khi mở Văn phòng 3D ở chế độ SIMULATION
  React.useEffect(() => {
    if (!active || mode !== 'SIMULATION' || autoStartedRef.current || employeeCount === 0 || !revision) return;
    autoStartedRef.current = true;
    const timer = window.setTimeout(() => {
      if (!demo.current && useAppStore.getState().mode === 'SIMULATION') {
        void startCarPurchaseDemo();
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [active, mode, employeeCount, revision, startCarPurchaseDemo]);
  const handleRunDemo=async (code?:string)=>{
    if(busy || mode!=='SIMULATION')return;
    setBusy(true);
    try{
      if(!code){
        const data=await apiRequest<{scenarios:Scenario[]}>('/api/scenarios');
        if(!data.scenarios.length) throw Error('Chưa có kịch bản.');
        if(useAppStore.getState().mode==='SIMULATION')setScenarios(data.scenarios);
        return;
      }
      const result=await apiRequest<{case:{code:string; department_id:DepartmentId}}>('/api/scenarios/run',{
        method:'POST',body:JSON.stringify({scenarioCode:code})
      });
      setScenarios([]);
      if(useAppStore.getState().mode!=='SIMULATION') return;
      await fetchOfficeState();
      setCameraPreset('ROOM',result.case.department_id);
      addToast({type:'success',title:'Đã tạo hồ sơ mô phỏng '+result.case.code});
    }catch(err){
      addToast({type:'error',title:'Không thể chạy kịch bản',message:err instanceof Error?err.message:''});
    }finally{setBusy(false);}
  };

  return (
    <div
      ref={containerRef}
      className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#0B1524]"
    >
      {mode==='SIMULATION' && scenarios.length>0 && <div className="absolute inset-0 z-[80] grid place-items-center bg-slate-950/60 p-4">
        <section role="dialog" aria-label="Kịch bản mô phỏng" className="w-full max-w-2xl rounded-2xl border border-white/15 bg-[#102139] p-5 text-white shadow-2xl">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-bold">Trung tâm Demo &amp; Kịch bản Tự động</h2>
            <button aria-label="Đóng" onClick={()=>setScenarios([])}><X size={18}/></button>
          </div>

          <button
            onClick={() => void startCarPurchaseDemo()}
            disabled={!!carDemoProgress}
            className="mb-3 w-full rounded-xl border border-emerald-400/50 bg-gradient-to-r from-emerald-500/20 via-cyan-500/15 to-blue-500/20 p-3.5 text-left shadow-lg transition hover:border-emerald-300 hover:brightness-110 disabled:opacity-50"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <b className="inline-flex items-center gap-2 text-sm text-emerald-200">
                <Car className="h-4 w-4 text-emerald-300" />
                Khách Đi Ô Tô Đến Mua Trọn Bộ PC &amp; Lấy Xe Ra Về (14 Bước Tự Động)
              </b>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-200">
                <Sparkles className="h-3 w-3" /> Tự động duyệt &amp; thu tiền 100%
              </span>
            </div>
            <span className="mt-1.5 block text-xs leading-relaxed text-slate-200">
              Khách VIP lái ô tô SUV mở Barrier đỗ xe → Qua cửa kính trượt vào Lễ tân → Tham quan Showroom → Kinh doanh tư vấn → Kỹ thuật tự duyệt 13 tiêu chí → Kho giữ hàng → Báo giá &amp; Giám đốc tự phê duyệt → Xuất kho bê linh kiện sang Lắp ráp → Stress Test tự đạt QA → Kế toán tự thu đủ 100% → CSKH bàn giao &amp; hộ tống bê thùng PC ra tận xe ô tô mở Barrier rời đi.
            </span>
          </button>

          <button onClick={()=>void startDay()} disabled={!workingDay||!!meeting||!!scene||!!carDemoProgress} className="mb-3 w-full rounded-xl border border-cyan-400/40 bg-cyan-400/10 p-3 text-left hover:bg-cyan-400/20 disabled:opacity-50">
            <b className="text-sm text-cyan-200">Trình diễn một ngày làm việc · 8 cảnh</b>
            <span className="mt-1 block text-xs text-slate-200">{meeting?'Chờ kết thúc cuộc họp hiện tại.':!workingDay?'Chọn một ngày làm việc để bắt đầu.':'Dùng đồng hồ Simulation chung trong khoảng 3 phút. Tự trở về giờ ban đầu khi kết thúc hoặc bấm Dừng.'}</span>
          </button>
          <p className="mb-3 text-xs text-slate-300">Hoặc chọn nhanh 1 trong 12 kịch bản nghiệp vụ riêng lẻ:</p>
          <div className="grid max-h-[48vh] gap-2 overflow-y-auto sm:grid-cols-2">
            {scenarios.map(s=><button key={s.code} disabled={busy} onClick={()=>void handleRunDemo(s.code)}
              className="rounded-lg border border-white/10 bg-white/5 p-3 text-left text-xs hover:border-cyan-400 disabled:opacity-50">
              <span className="font-bold text-cyan-200">{s.name}</span>
              <span className="mt-1 block text-slate-300">{s.description}</span>
            </button>)}
          </div>
        </section>
      </div>}
      <TopToolbar3D
        isFullscreen={isFullscreen}
        onToggleFullscreen={() => void toggleFullscreen()}
        onRunDemo={() => void handleRunDemo()}
        onRunCarPurchaseDemo={() => void startCarPurchaseDemo()}
        carDemoRunning={Boolean(carDemoProgress)}
      />

      <div className="relative flex-1 overflow-hidden">
        {carDemoProgress && mode === 'SIMULATION' ? (
          <div className="pointer-events-auto absolute left-1/2 top-3 z-50 w-[min(680px,94%)] -translate-x-1/2 rounded-2xl border border-emerald-400/45 bg-[#091527]/94 px-4 py-2.5 text-xs text-white shadow-2xl backdrop-blur-xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/25 px-2 py-0.5 text-[10.5px] font-bold text-emerald-300">
                  <Car className="h-3.5 w-3.5" />
                  Bước {carDemoProgress.step}/{carDemoProgress.totalSteps}
                </span>
                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-cyan-300">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Tự động duyệt &amp; xử lý trọn quy trình
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {carDemoProgress.customerCode ? (
                  <button
                    onClick={() => setFollowedCustomer(carDemoProgress.customerCode!)}
                    className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/10 px-2 py-1 text-[10.5px] font-semibold text-cyan-200 hover:bg-white/20"
                    title="Đưa camera bám theo khách hàng"
                  >
                    <Crosshair className="h-3 w-3" /> Theo khách
                  </button>
                ) : null}
                <button
                  onClick={() => demo.current?.abort()}
                  className="rounded-md bg-rose-500/90 px-2.5 py-1 text-[10.5px] font-bold text-white hover:bg-rose-500"
                >
                  Dừng
                </button>
              </div>
            </div>
            <p aria-live="polite" className="mt-1.5 text-[12px] font-medium leading-snug text-slate-100">
              {carDemoProgress.title}
            </p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-500"
                style={{
                  width: `${Math.round((carDemoProgress.step / carDemoProgress.totalSteps) * 100)}%`,
                }}
              />
            </div>
          </div>
        ) : null}
        {scene && mode==='SIMULATION' && <div className="absolute left-1/2 top-3 z-50 flex max-w-[94%] -translate-x-1/2 items-center gap-3 rounded-xl border border-cyan-300/40 bg-slate-950/90 px-4 py-2 text-xs text-white shadow-lg">
          <span aria-live="polite">{scene}</span><button onClick={()=>demo.current?.abort()} className="rounded-md bg-cyan-300 px-3 py-1 font-bold text-slate-950">Dừng</button>
        </div>}
        {officeError && <div role="alert" className="absolute left-1/2 top-4 z-40 flex max-w-[90%] -translate-x-1/2 items-center gap-3 rounded-xl bg-[#192838] px-4 py-3 text-xs text-amber-100 shadow-lg">
          <span>Chưa đồng bộ được văn phòng. {officeError}</span>
          <button disabled={officeLoading} className="whitespace-nowrap rounded-md bg-cyan-700 px-3 py-2 text-white" onClick={()=>void fetchOfficeState()}>Thử lại</button>
        </div>}
        <CanvasErrorBoundary>
          <OfficeCanvas key={mode} active={active} />
        </CanvasErrorBoundary>

        {/* Restore UI Floating Pill when UI is collapsed */}
        {uiCollapsed ? (
          <button
            onClick={() => setUiCollapsed(false)}
            className="pointer-events-auto absolute right-4 top-4 z-30 inline-flex items-center gap-1.5 rounded-full border border-cyan-400/40 bg-[#0B1628]/90 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xl backdrop-blur-md hover:bg-[#152847]"
          >
            <Eye className="h-3.5 w-3.5 text-[#38BDF8]" /> Hiện giao diện điều khiển
          </button>
        ) : (
          <>
            <LeftQuickNav3D
              onTriggerScenario={() => void handleRunDemo()}
              onTriggerCarDemo={() => void startCarPurchaseDemo()}
              carDemoRunning={Boolean(carDemoProgress)}
            />
            <RightInspector3D />
            <BottomActivityLog3D />
            <CityMiniMap />
          </>
        )}

        {/* Live Meeting Speaker Voice Subtitle Pill */}
        {activeMeetingSpeaker ? (
          <div className="pointer-events-auto absolute bottom-5 left-1/2 z-30 flex w-[min(620px,92%)] -translate-x-1/2 items-start gap-3 rounded-2xl border border-violet-400/40 bg-[#0B1528]/92 px-4 py-2.5 text-xs text-white shadow-2xl backdrop-blur-xl">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/40 to-cyan-500/30 ring-1 ring-violet-300/40">
              {meetingVoiceEnabled ? (
                <div className="flex items-end gap-0.5 h-3.5">
                  <span className="w-0.5 animate-pulse rounded-full bg-cyan-300 h-2" />
                  <span className="w-0.5 animate-pulse rounded-full bg-violet-300 h-3.5" />
                  <span className="w-0.5 animate-pulse rounded-full bg-cyan-300 h-2.5" />
                </div>
              ) : (
                <VolumeX className="h-4 w-4 text-slate-400" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-violet-500/30 px-1.5 py-0.5 font-mono text-[10px] font-bold text-violet-200">
                  {activeMeetingSpeaker.code}
                </span>
                <span className="font-bold text-white">{activeMeetingSpeaker.name}</span>
                <span className="text-[10.5px] text-slate-300">• {activeMeetingSpeaker.roleTitle}</span>
                <span className="rounded-full bg-cyan-500/15 px-1.5 py-0.5 text-[9.5px] font-medium text-cyan-200">
                  {activeMeetingSpeaker.toneLabel}
                </span>
              </div>
              <p className="mt-1 text-[12px] leading-snug text-slate-100">
                “{activeMeetingSpeaker.text}”
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const next = !meetingVoiceEnabled;
                setMeetingVoiceEnabled(next);
                if (!next) globalMeetingVoice.stop();
              }}
              className={`shrink-0 rounded-lg border p-1.5 transition ${
                meetingVoiceEnabled
                  ? 'border-violet-400/40 bg-violet-500/20 text-violet-200 hover:bg-violet-500/30'
                  : 'border-white/15 bg-white/5 text-slate-400 hover:bg-white/15'
              }`}
              title={meetingVoiceEnabled ? 'Tắt giọng đọc họp' : 'Bật giọng đọc họp'}
            >
              {meetingVoiceEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            </button>
          </div>
        ) : null}

        {/* Cinematic 17-Scene Director Subtitle Pill */}
        {cameraMode === 'CINEMATIC' && cinematicCaption ? (
          <div className="pointer-events-auto absolute bottom-6 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2.5 rounded-full border border-cyan-400/40 bg-[#081224]/92 px-4 py-2 text-xs font-semibold text-cyan-100 shadow-2xl backdrop-blur-xl">
            <Film className="h-3.5 w-3.5 text-[#38BDF8]" />
            <span>{cinematicCaption}</span>
            <button
              onClick={() => setCameraPreset('CITY_OVERVIEW')}
              className="ml-1 rounded-full p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
              title="Thoát chế độ trình diễn"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {/* Live Order Paid "Ting-ting!" Celebration Receipt Overlay */}
        {lastOrderReceipt ? (
          <div className="pointer-events-auto absolute right-4 top-20 z-40 w-72 rounded-2xl border border-emerald-400/50 bg-[#06211A]/94 p-3.5 text-white shadow-2xl backdrop-blur-xl animate-bounce" style={{ animationIterationCount: 1 }}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/25 text-emerald-300 ring-1 ring-emerald-300/40">
                  <CheckCircle2 className="h-5 w-5" />
                </span>
                <div>
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-300">
                    Ting-ting! Đã thu đủ 100%
                  </div>
                  <div className="text-base font-extrabold text-white">
                    +{lastOrderReceipt.amount.toLocaleString('vi-VN')} đ
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLastOrderReceipt(null)}
                className="rounded p-0.5 text-emerald-200/70 hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-2 border-t border-emerald-400/20 pt-2 text-[11px] leading-relaxed text-emerald-100/90">
              <div><strong>Đơn hàng:</strong> {lastOrderReceipt.orderCode} ({lastOrderReceipt.caseCode})</div>
              <div className="truncate"><strong>Khách hàng:</strong> {lastOrderReceipt.customerName}</div>
            </div>
          </div>
        ) : null}

        {/* Interactive Showroom 360° Product & SKU Comparison Modal */}
        <ShowroomProductModal
          onOrderBuild={(skus, label) => void startCarPurchaseDemo({ skus, label })}
        />
      </div>
    </div>
  );
}
