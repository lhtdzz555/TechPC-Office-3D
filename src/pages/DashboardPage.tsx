import {OperationsPanel} from '@/components/erp/OperationsPanel';
import {evaluateIctClock} from '@shared/workingTime';
import {useAuthStore} from '@/stores/useAuthStore';
import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Bot,
  Box,
  CalendarClock,
  Car,
  CheckCircle2,
  Clock,
  Cpu,
  DollarSign,
  FastForward,
  FileCheck2,
  Mic,
  Pause,
  Play,
  Radar,
  ShoppingCart,
  Users,
  Wallet,
} from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Badge, Button, Card, EmptyState, ErrorState, SkeletonBlock } from '@/components/ui';
import { AreaTrendChart, DonutChart } from '@/components/charts/SvgCharts';
import { useAppStore } from '@/stores/useAppStore';
import { useErpStore } from '@/stores/useErpStore';
import { useOffice3DStore } from '@/stores/useOffice3DStore';
import { apiRequest } from '@/api/client';
import { SalesSection } from '@/components/erp/SalesSection';
import { WarehouseTechSection } from '@/components/erp/WarehouseTechSection';
import { FinanceSection } from '@/components/erp/FinanceSection';
import { HrPayrollSection } from '@/components/erp/HrPayrollSection';
import {ReportsSection} from '@/components/erp/BotReports';
import { AssistantSection } from '@/components/erp/AssistantReportsSection';
import { SettingsSection } from '@/components/erp/SettingsSection';
import { getStageLabel } from '@shared/workflow';
import type { CaseStage, ClockSpeedMultiplier } from '@shared/types';

function formatVnd(n: number | null | undefined): string {
  if (n === null || n === undefined) return 'Bảo mật RBAC';
  return `${Math.round(n).toLocaleString('vi-VN')} đ`;
}

function useBotIndicator(){
  const role=useAuthStore(s=>s.user?.role);
  const [status,setStatus]=React.useState<{localOnly?:boolean;linked:boolean;verified:boolean;error:string;deliveryError:string;reply:boolean;daily:boolean}>();
  React.useEffect(()=>{
    if(role!=='ADMIN' && role!=='DIRECTOR')return;
    let disposed=false;
    const update=()=>{void apiRequest<NonNullable<typeof status>>('/api/zalo-bot').then(s=>{
      if(!disposed)setStatus(s);
    }).catch(()=>{if(!disposed)setStatus(undefined);});};
    update();
    const timer=window.setInterval(update,15000);
    return ()=>{disposed=true;window.clearInterval(timer);};
  },[role]);
  return status;
}

export function DashboardPage() {
  const navigate = useNavigate();
  const bot=useBotIndicator();
  React.useLayoutEffect(()=>{
    if(window.location.pathname==='/bang-luong'){
      useAppStore.getState().setActiveGroup('hr_payroll','payroll');
      navigate('/dashboard',{replace:true});
    }
    if(window.location.pathname==='/bao-cao'){
      useAppStore.getState().setActiveGroup('reports','brief');
      navigate('/dashboard',{replace:true});
    }
  },[navigate]);
  const { mode, activeGroup, setActiveGroup, setVoiceDrawerOpen, addToast } = useAppStore();
  const {
    overview,
    overviewLoading,
    overviewError,
    fetchOverview,
    updateWorkingTime,
    conveneMeeting,
    completeMeeting,
    refreshTick,
  } = useErpStore();
  const [now,setNow]=React.useState(Date.now);
  const [topic,setTopic]=React.useState('');
  const [conclusion,setConclusion]=React.useState('');
  const meetingCode=overview?.autonomousControl?.activeMeetings[0]?.code;
  React.useEffect(()=>{setConclusion('');},[mode,meetingCode]);
  const [busy,setBusy]=React.useState(false);
  const anchor=React.useMemo(()=>overview?.workingTime?Date.now():0,[overview?.workingTime]);
  React.useEffect(()=>{
    if(activeGroup!=='overview')return;
    let refreshed=Date.now();
    const timer=window.setInterval(()=>{
      if(document.hidden)return;
      const t=Date.now();
      setNow(t);
      const s=useErpStore.getState();
      const period=(s.workingTime?.config.speedMultiplier??1)>=30?2000:10000;
      if(t-refreshed>=period && !s.overviewLoading){
        refreshed=t;
        void fetchOverview();
      }
    },500);
    return ()=>window.clearInterval(timer);
  },[activeGroup,fetchOverview]);

  React.useEffect(() => {
    void fetchOverview();
  }, [fetchOverview, mode, refreshTick]);

  const handleScanEvents = async () => {
    try {
      const res = await apiRequest<{ triggered: Array<{ title: string }> }>('/api/autonomous/events/scan', {
        method: 'POST',
      });
      await fetchOverview();
      addToast({
        type: res.triggered.length > 0 ? 'warning' : 'success',
        title:
          res.triggered.length > 0
            ? `Phát hiện ${res.triggered.length} sự kiện vận hành mới`
            : 'Đã quét dữ liệu doanh nghiệp',
        message:
          res.triggered.length > 0
            ? res.triggered.map((e) => e.title).join('; ')
            : 'Không phát sinh sự cố mới vượt ngưỡng khẩn cấp.',
      });
    } catch (err) {
      addToast({ type: 'error', title: 'Lỗi quét sự kiện', message: err instanceof Error ? err.message : '' });
    }
  };

  const handleTriggerEmergencyMeeting = async () => {
    if(busy)return;
    setBusy(true);
    try {
      const m = await conveneMeeting({
        type: 'EMERGENCY',
        severity: 'P1',
        title: 'Họp khẩn cấp điều hành Kỹ thuật - Kho - Kinh doanh',
        reason: topic.trim() || 'Đơn nào có nguy cơ trễ hẹn? Kho và Kỹ thuật cùng xem cách xử lý nhé.',
        departments: ['ROOM_TECH', 'ROOM_WAREHOUSE', 'ROOM_SALES'],
        durationMinutes: 15,
      });
      setTopic('');
      addToast({
        type: 'warning',
        title: `Đã triệu tập ${m.code}`,
        message: `${m.attendeeCodes.length} nhân sự chủ chốt đã nhận lệnh di chuyển vào Phòng họp 3D.`,
      });
    } catch (err) {
      addToast({ type: 'error', title: 'Không thể tạo cuộc họp', message: err instanceof Error ? err.message : '' });
    }finally{setBusy(false);}
  };
  const endMeeting=async(id:number)=>{
    if(busy)return;
    setBusy(true);
    try{await completeMeeting(id,conclusion.trim());}
    catch(error){addToast({type:'error',title:'Không thể kết thúc họp',message:error instanceof Error?error.message:''});}
    finally{setBusy(false);}
  };

  const renderOverview = () => {
    if (overviewLoading && !overview) {
      return (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <SkeletonBlock className="h-28" />
            <SkeletonBlock className="h-28" />
            <SkeletonBlock className="h-28" />
            <SkeletonBlock className="h-28" />
          </div>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <SkeletonBlock className="h-72 lg:col-span-2" />
            <SkeletonBlock className="h-72" />
          </div>
        </div>
      );
    }

    if (overviewError) {
      return <ErrorState message={overviewError} onRetry={() => void fetchOverview()} />;
    }

    if (!overview) return null;

    const { kpis, workingTime, autonomousControl, revenueSeries, taskBreakdown, pendingTasks, alerts } =
      overview;
    const modeBadgeLabel = mode === 'SIMULATION' ? 'Dữ liệu mô phỏng' : 'Dữ liệu Live';
    const modeBadgeVariant = mode === 'SIMULATION' ? 'demo' : 'success';

    const staffB = autonomousControl?.staffBreakdown;
    const custB = autonomousControl?.customerBreakdown;
    const activeMeetings = autonomousControl?.activeMeetings ?? [];
    const openIncidents = autonomousControl?.openIncidents ?? [];
    const payrollSched = autonomousControl?.payrollSchedule;
    const voiceInfo = autonomousControl?.voiceStatus;
    const config=workingTime?.config;
    const clock=config ? evaluateIctClock(new Date(Date.parse(config.virtualIsoTime)+
      (config.isPaused?0:Math.max(0,now-anchor)*config.speedMultiplier)),config) : undefined;
    const cityStats=autonomousControl?.city;
    const frameAt=autonomousControl?.frameAt;
    const fresh=!!cityStats && !!frameAt && now-frameAt<30000 && clock?.dateKey===workingTime?.clock.dateKey &&
      clock?.activeSlot.code===workingTime?.clock.activeSlot.code;
    const canMeet=clock?.isWorkDay && !['CLOSED_SECURITY','ARRIVAL','DEPARTURE'].includes(clock.activeSlot.code);
    const parkingText=fresh ? 'Ô tô '+cityStats.freeCarSpots+'/'+cityStats.totalCarSpots+
      ' • Xe máy '+cityStats.freeMotoSpots+'/'+cityStats.totalMotoSpots : 'Mở Văn phòng 3D để cập nhật';

    return (
      <div className="space-y-5">
        {/* Title Row */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-[#17263B] dark:text-white">
                Trung tâm Điều hành Doanh nghiệp Tự hành
              </h1>
              <Badge variant={modeBadgeVariant}>{modeBadgeLabel}</Badge>
              <Badge variant="cyan">TECHPC AUTONOMOUS ENTERPRISE</Badge>
            </div>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Đồng bộ thời gian thực giữa CSDL SQLite, Văn phòng 3D (30 nhân sự • 16 phòng ban), Voice Assistant 2.0 &amp; Zalo Bot 2.0.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="md" onClick={() => void handleScanEvents()}>
              <Radar className="h-4 w-4 text-[#2563EB]" />
              Quét sự kiện
            </Button>
            <Button size="lg" onClick={() => navigate('/office-3d')} className="shadow-md shadow-blue-600/20">
              <Box className="h-4 w-4" />
              Mở văn phòng 3D
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* V20 – AUTONOMOUS ENTERPRISE LIVE CONTROL CENTER */}
        <Card className="border-blue-500/25 bg-gradient-to-br from-slate-900 via-[#10203A] to-[#0D1A2F] p-4 text-white shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/20 text-[#38BDF8]">
                <Clock className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-lg font-bold text-white">
                    {clock?.dateKey ?? '—'} • {clock?.hm ?? '—'} ICT
                  </span>
                  <Badge variant="cyan">{clock?.activeSlot.label ?? '—'}</Badge>
                  <Badge variant={workingTime?.config.clockMode === 'REALTIME' ? 'success' : 'blue'}>
                    {workingTime?.config.clockMode === 'REALTIME' ? 'Giờ thực' : `Mô phỏng x${workingTime?.config.speedMultiplier ?? 1}`}
                  </Badge>
                </div>
                <div className="text-xs text-slate-300">
                  Múi giờ Asia/Ho_Chi_Minh • Ngày chốt công: {payrollSched?.cutoffDay ?? 28} • Kỳ lương tiếp theo:{' '}
                  <b className="text-emerald-300">{payrollSched?.nextPaydayLabel ?? '05/01'}</b>
                </div>
              </div>
            </div>

            {mode==='SIMULATION' && <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => void updateWorkingTime({ isPaused: !workingTime?.config.isPaused })}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-semibold hover:bg-white/20"
              >
                {workingTime?.config.isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                <span>{workingTime?.config.isPaused ? 'Tiếp tục' : 'Tạm dừng'}</span>
              </button>
              {([1, 2, 5, 10, 30, 60] as ClockSpeedMultiplier[]).map((spd) => (
                <button
                  key={spd}
                  onClick={() =>
                    void updateWorkingTime({ clockMode: 'SIMULATED', speedMultiplier: spd, paused: false })
                  }
                  className={`rounded-lg px-2 py-1.5 text-xs font-bold ${
                    workingTime?.config.speedMultiplier === spd
                      ? 'bg-[#06B6D4] text-slate-950'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  <FastForward className="mr-0.5 inline h-3 w-3" />x{spd}
                </button>
              ))}
              <button
                onClick={() =>
                  void updateWorkingTime({ clockMode: 'SIMULATED', jumpToIsoOrHm: '07:45', paused: false })
                }
                className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs hover:bg-blue-600"
              >
                07:45 Đi làm
              </button>
              <button
                onClick={() =>
                  void updateWorkingTime({ clockMode: 'SIMULATED', jumpToIsoOrHm: '12:15', paused: false })
                }
                className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs hover:bg-blue-600"
              >
                12:15 Nghỉ trưa
              </button>
              <button
                onClick={() =>
                  void updateWorkingTime({ clockMode: 'SIMULATED', jumpToIsoOrHm: '17:35', paused: false })
                }
                className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs hover:bg-blue-600"
              >
                17:35 Tan làm
              </button>
            </div>}
          </div>

          {/* Live Enterprise Telemetry Matrix */}
          <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <div className="text-[11px] text-slate-300">Nhân sự làm việc{!fresh?' · theo lịch':''}</div>
              <div className="mt-1 text-xl font-bold text-emerald-400">
                {staffB?.working ?? kpis.employeesActive}/{kpis.employeesTotal}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                Đi muộn hôm nay: <b className="text-amber-300">{staffB?.lateToday ?? 0}</b>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <div className="text-[11px] text-slate-300">Nghỉ &amp; họp{!fresh?" · theo lịch":""}</div>
              <div className="mt-1 text-xl font-bold text-cyan-300">
                {staffB?.lunchOrBreak ?? 0} nghỉ • {staffB?.inMeeting ?? 0} họp
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                Nghỉ phép: {staffB?.onLeave ?? 0} • Vắng: {staffB?.absentToday ?? 0}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <div className="text-[11px] text-slate-300">Khách trong Văn phòng 3D</div>
              <div className="mt-1 text-xl font-bold text-white">
                {fresh ? cityStats.customersInside+' trong • '+cityStats.customersIncoming+' đến' : 'Chưa có số liệu'}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                Hồ sơ xử lý: <b className="text-cyan-300">{custB?.beingServed ?? 0}</b> • Chờ:{' '}
                <b className="text-amber-300">{custB?.waiting ?? 0}</b>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <div className="text-[11px] text-slate-300">Bãi đỗ xe thông minh</div>
              <div className="mt-1 text-xl font-bold text-emerald-300">{fresh?cityStats.parkingFree+' chỗ trống':'—'}</div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                {parkingText}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <div className="text-[11px] text-slate-300">Nhiệm vụ &amp; Sự cố khẩn</div>
              <div className="mt-1 text-xl font-bold text-amber-300">
                {taskBreakdown.inProgress + taskBreakdown.pending} đang chạy
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                Sự cố mở: <b className="text-red-400">{openIncidents.length}</b> • Quá hạn:{' '}
                <b className="text-red-400">{taskBreakdown.overdue}</b>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <div className="text-[11px] text-slate-300">Cuộc họp điều hành</div>
              {activeMeetings.length > 0 ? (
                <>
                  <div className="mt-1 truncate text-xs font-bold text-amber-300" title={activeMeetings[0].title}>
                    {activeMeetings[0].code}: {activeMeetings[0].title}
                  </div>
                  <input aria-label="Kết luận họp" maxLength={500} value={conclusion} onChange={e=>setConclusion(e.target.value)}
                    placeholder="Kết luận (nếu có)" className="mt-1 w-full rounded bg-white/10 px-2 py-1 text-xs text-white"/>
                  <button
                    disabled={busy} onClick={()=>void endMeeting(activeMeetings[0].id)}
                    className="mt-1.5 inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-0.5 text-[10.5px] font-semibold text-white hover:bg-emerald-500"
                  >
                    <CheckCircle2 className="h-3 w-3" /> Kết thúc họp
                  </button>
                </>
              ) : (
                <>
                  <div className="mt-1 text-sm font-bold text-slate-200">Không có họp đang mở</div>
                  <input aria-label="Chủ đề họp" value={topic} maxLength={140} onChange={e=>setTopic(e.target.value)} placeholder="Chủ đề hoặc mã hồ sơ"
                    className="mt-1 w-full rounded bg-white/10 px-2 py-1 text-xs text-white"/>
                  <button
                    disabled={busy || !canMeet} onClick={() => void handleTriggerEmergencyMeeting()}
                    className="mt-1 inline-flex items-center gap-1 rounded bg-amber-500/25 px-2 py-0.5 text-[10.5px] font-semibold text-amber-200 hover:bg-amber-500/40"
                  >
                    <CalendarClock className="h-3 w-3" /> {canMeet?'Triệu tập họp khẩn':'Ngoài giờ họp'}
                  </button>
                </>
              )}
            </div>
          </div>
        </Card>

        <OperationsPanel overview={overview} key={overview.mode}/>
        {/* Top 4 Primary KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="p-4 hover:border-blue-300/80">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
                <DollarSign className="h-4 w-4 text-[#2563EB]" />
                <span>Đã thu từ đơn hàng</span>
              </div>
              <Badge variant={modeBadgeVariant}>{modeBadgeLabel}</Badge>
            </div>
            <div className="mt-3 text-2xl font-bold text-[#17263B] dark:text-white">
              {formatVnd(kpis.revenue)}
            </div>
            <div className="mt-1.5 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1 font-semibold text-[#16A34A]">
                <ArrowUpRight className="h-3.5 w-3.5" />
                Lãi gộp ước tính · {formatVnd(kpis.profit)}
              </span>
            </div>
          </Card>

          <Card className="p-4 hover:border-blue-300/80">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
                <Users className="h-4 w-4 text-[#2563EB]" />
                <span>Khách hàng</span>
              </div>
              <Badge variant={modeBadgeVariant}>{modeBadgeLabel}</Badge>
            </div>
            <div className="mt-3 text-2xl font-bold text-[#17263B] dark:text-white">
              {kpis.customers}
            </div>
            <div className="mt-1.5 text-xs font-medium text-[#16A34A]">
              Báo giá: {kpis.quotations} ({kpis.pendingQuotations} chờ duyệt)
            </div>
          </Card>

          <Card className="p-4 hover:border-blue-300/80">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
                <ShoppingCart className="h-4 w-4 text-[#2563EB]" />
                <span>Đơn hàng</span>
              </div>
              <Badge variant={modeBadgeVariant}>{modeBadgeLabel}</Badge>
            </div>
            <div className="mt-3 text-2xl font-bold text-[#17263B] dark:text-white">
              {kpis.orders}
            </div>
            <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Giá vốn linh kiện đã phân bổ · {formatVnd(kpis.cost)}
            </div>
          </Card>

          <Card className="p-4 hover:border-blue-300/80">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
                <Users className="h-4 w-4 text-[#2563EB]" />
                <span>Nhân sự &amp; Quỹ lương</span>
              </div>
              <Badge variant="blue">30 nhân sự</Badge>
            </div>
            <div className="mt-3 text-2xl font-bold text-[#17263B] dark:text-white">
              {kpis.employeesActive}/{kpis.employeesTotal}
            </div>
            <div className="mt-1.5 text-xs font-medium text-[#16A34A]">
              Quỹ lương: {formatVnd(kpis.payrollTotalNet)}
            </div>
          </Card>
        </div>

        {/* Secondary Operational Strip: Inventory, Payroll, Voice 2.0, Zalo 2.0 */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="flex items-center justify-between p-3.5">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Linh kiện &amp; Tồn kho</div>
              <div className="mt-0.5 text-base font-bold">{kpis.componentsTotal} mã SKU</div>
              <div className="text-[11px] text-[#D97706]">
                {kpis.lowStockCount} sắp hết • {kpis.outOfStockCount} hết hàng
              </div>
            </div>
            <button
              onClick={() => setActiveGroup('warehouse_tech', 'catalog')}
              className="rounded-lg bg-blue-50 p-2.5 text-[#2563EB] hover:bg-blue-100 dark:bg-blue-950/50"
              title="Mở Kho & Kỹ thuật"
            >
              <Cpu className="h-5 w-5" />
            </button>
          </Card>

          <Card className="flex items-center justify-between p-3.5">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Quỹ lương ({payrollSched?.month ?? 'Tháng này'})
              </div>
              <div className="mt-0.5 text-base font-bold">{formatVnd(kpis.payrollTotalNet)}</div>
              <div className="text-[11px] text-slate-500">
                Trạng thái: {kpis.payrollStatus} • Phát lương: {payrollSched?.nextPaydayLabel ?? '05 hàng tháng'}
              </div>
            </div>
            <button
              onClick={() => setActiveGroup('hr_payroll', 'payroll')}
              className="rounded-lg bg-emerald-50 p-2.5 text-[#16A34A] hover:bg-emerald-100 dark:bg-emerald-950/50"
              title="Mở Nhân sự & Tiền lương"
            >
              <Wallet className="h-5 w-5" />
            </button>
          </Card>

          <Card className="flex items-center justify-between p-3.5">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Voice Assistant 2.0</div>
              <div className="mt-0.5 text-sm font-bold text-[#2563EB]">
                {voiceInfo?.engineMode === 'LLM_ADAPTER' ? 'LLM Adapter (Configured)' : 'Internal NLU 2.0 (vi-VN)'}
              </div>
              <div className="text-[11px] text-slate-500">Đa lượt, không dấu &amp; kiểm tra RBAC</div>
            </div>
            <button
              aria-label="Bấm để nói lệnh tiếng Việt" onClick={() => setVoiceDrawerOpen(true,true)}
              className="rounded-lg bg-blue-50 p-2.5 text-[#2563EB] hover:bg-blue-100 dark:bg-blue-950/50"
              title="Bấm để nói lệnh tiếng Việt"
            >
              <Mic className="h-5 w-5" />
            </button>
          </Card>

          <Card className="flex items-center justify-between p-3.5">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Zalo Bot Manager</div>
              <div className="mt-0.5 text-sm font-bold">
                {!bot?'Trạng thái dành cho quản trị viên':bot.localOnly?'Phiên nội bộ · Tắt gửi':bot.error || bot.deliveryError?'Cần kiểm tra kết nối':bot.linked?'Đã ghép tài khoản':bot.verified?'Chờ mã ghép':'Chưa kết nối'}
              </div>
              <div className="text-[11px] text-slate-500">
                {bot && <>Trả lời {bot.reply?'bật':'tắt'} · Báo cáo 17:30 {bot.daily?'bật':'tắt'}</>}
              </div>
            </div>
            <button
              onClick={() => navigate('/zalo')}
              className="rounded-lg bg-cyan-50 p-2.5 text-[#06B6D4] hover:bg-cyan-100 dark:bg-cyan-950/50"
              title="Kết nối Zalo Bot Manager"
            >
              <Bot className="h-5 w-5" />
            </button>
          </Card>
        </div>

        {/* Smart City & Smart Parking Telemetry Strip */}
        <Card className="flex flex-wrap items-center justify-between gap-4 border-cyan-500/25 bg-gradient-to-r from-slate-50 via-cyan-50/40 to-blue-50/40 p-4 dark:from-navy-800 dark:via-navy-800 dark:to-navy-900">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-[#2563EB]/10 p-2.5 text-[#2563EB] dark:bg-cyan-500/15 dark:text-[#38BDF8]">
              <Car className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-[#17263B] dark:text-white">
                  TechPC Smart City &amp; Bãi đỗ xe thông minh
                </span>
                <Badge variant={fresh?'success':'neutral'}>{fresh?'Cập nhật 3D lúc '+new Date(frameAt).toLocaleTimeString('vi-VN'):'Đang chờ dữ liệu 3D'}</Badge>
              </div>
              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {parkingText}{fresh && <> • Đang đỗ <b>{cityStats.parkingOccupied} xe</b> • Trên đường <b>{cityStats.activeVehicles} xe</b> và <b>{cityStats.activePedestrians} người đi bộ</b></>}
              </div>
            </div>
          </div>
          <Button size="sm" variant="outline" onClick={() => {useOffice3DStore.getState().setCameraPreset('PARKING');navigate('/office-3d');}}>
            Xem Bãi xe &amp; Thành phố 3D <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </Card>

        {/* Charts Row */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <Card className="p-5 lg:col-span-2">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-[#17263B] dark:text-white">
                  Thực thu 7 ngày gần nhất
                </h2>
                <Badge variant={modeBadgeVariant}>{modeBadgeLabel}</Badge>
              </div>
              <span className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-500 dark:border-navy-700">
                7 ngày gần nhất
              </span>
            </div>
            <AreaTrendChart data={revenueSeries} />
          </Card>

          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#17263B] dark:text-white">
                Tình trạng công việc
              </h2>
              <Badge variant={modeBadgeVariant}>{modeBadgeLabel}</Badge>
            </div>
            <DonutChart
              total={taskBreakdown.total}
              segments={[
                { label: 'Đã hoàn thành', value: taskBreakdown.done, color: '#2563EB' },
                { label: 'Đang thực hiện', value: taskBreakdown.inProgress, color: '#16A34A' },
                { label: 'Chờ xử lý', value: taskBreakdown.pending, color: '#EAB308' },
                { label: 'Quá hạn', value: taskBreakdown.overdue, color: '#EF4444' },
              ]}
            />
          </Card>
        </div>

        {/* Bottom Tables & Alerts */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <Card className="overflow-hidden lg:col-span-2">
            <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-3.5 dark:border-navy-700">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold">Công việc chờ xử lý</h2>
                <Badge variant={modeBadgeVariant}>{modeBadgeLabel}</Badge>
              </div>
              <button
                onClick={() => setActiveGroup('sales', 'cases')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
              >
                Xem tất cả <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {pendingTasks.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="Chưa có hồ sơ công việc"
                  description="Chế độ Live hiện chưa có hồ sơ nào. Bạn có thể tạo hồ sơ tư vấn mới trong mục Kinh doanh."
                  action={
                    <Button size="sm" onClick={() => setActiveGroup('sales', 'cases')}>
                      Tạo hồ sơ mới
                    </Button>
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 dark:bg-navy-900/60 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Mã</th>
                      <th className="px-4 py-2.5 font-semibold">Công việc / Hồ sơ</th>
                      <th className="px-4 py-2.5 font-semibold">Phụ trách</th>
                      <th className="px-4 py-2.5 font-semibold">Trạng thái</th>
                      <th className="px-4 py-2.5 font-semibold">Ưu tiên</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
                    {pendingTasks.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50/70 dark:hover:bg-navy-900/40">
                        <td className="whitespace-nowrap px-4 py-2.5 font-semibold text-[#2563EB]">
                          <button className="hover:underline" title="Xem người phụ trách trong Văn phòng 3D" onClick={()=>{
                            const office=useOffice3DStore.getState();
                            office.setCameraPreset('ROOM',t.departmentId as import('@shared/types').DepartmentId);
                            office.selectEmployee(t.employeeCode);
                            useOffice3DStore.setState({focusedCaseCode:t.code,uiCollapsed:false,presentationMode:false,rightInspectorOpen:true});
                            navigate('/office-3d');
                          }}>{t.code}</button>
                        </td>
                        <td className="max-w-[230px] truncate px-4 py-2.5 font-medium" title={t.title}>
                          {t.title}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-slate-600 dark:text-slate-300">
                          {t.assignee}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-slate-500">
                          {getStageLabel(t.stage as CaseStage,t.qaPassed)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5">
                          <Badge
                            variant={
                              t.isOverdue || t.priority === 'P0'
                                ? 'danger'
                                : t.priority === 'P1'
                                  ? 'warning'
                                  : 'neutral'
                            }
                          >
                            {t.isOverdue ? 'Quá hạn' : t.priority}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="truncate text-base font-bold">Cảnh báo &amp; Sự kiện</h2>
                <Badge variant={modeBadgeVariant} className="shrink-0">
                  {modeBadgeLabel}
                </Badge>
              </div>
              <button
                onClick={() => setActiveGroup('reports', 'brief')}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-[#2563EB] hover:underline"
              >
                Báo cáo <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-2.5">
              {alerts.length === 0 ? (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs text-[#16A34A] dark:bg-emerald-950/30">
                  <FileCheck2 className="h-4 w-4 shrink-0" />
                  <span>Hệ thống vận hành ổn định, chưa có cảnh báo phát sinh.</span>
                </div>
              ) : (
                alerts.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-navy-800 dark:bg-navy-900/50"
                  >
                    <div
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                        a.level === 'P0'
                          ? 'bg-red-100 text-[#DC2626] dark:bg-red-950/60'
                          : 'bg-amber-100 text-[#D97706] dark:bg-amber-950/60'
                      }`}
                    >
                      <AlertTriangle className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold">{a.title}</span>
                        <span className="shrink-0 text-[10px] text-slate-400">{a.time}</span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                        {a.detail}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>
    );
  };

  return (
    <DashboardLayout>
      {activeGroup === 'overview' ? (
        renderOverview()
      ) : activeGroup === 'sales' ? (
        <SalesSection />
      ) : activeGroup === 'warehouse_tech' ? (
        <WarehouseTechSection />
      ) : activeGroup === 'hr_payroll' ? (
        <HrPayrollSection />
      ) : activeGroup === 'finance' ? (
        <FinanceSection />
      ) : activeGroup === 'assistant' ? (
        <AssistantSection />
      ) : activeGroup === 'reports' ? (
        <ReportsSection />
      ) : activeGroup === 'settings' ? (
        <SettingsSection />
      ) : (
        renderOverview()
      )}
    </DashboardLayout>
  );
}
