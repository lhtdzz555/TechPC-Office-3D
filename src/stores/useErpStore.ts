import type {OfficeFrame} from '@shared/officeFrame';
import {useAuthStore} from './useAuthStore';
import {clearOfficeFrame} from './officeFrame';
import { useAppStore } from './useAppStore';
import { create } from 'zustand';
import type {
  ClockSpeedMultiplier,
  CustomerProfile,
  Department,
  DepartmentId,
  Employee,
  EnterpriseEventRecord,
  EnterpriseMeeting,
  MeetingType,
  WorkingTimeConfig,
} from '@shared/types';
import type { IctClockSnapshot } from '@shared/workingTime';
import { apiRequest } from '../api/client';
import { useOffice3DStore } from './useOffice3DStore';

export interface WorkingTimeStatePayload {
  config: WorkingTimeConfig;
  clock: IctClockSnapshot;
}

export interface AutonomousControlSummary {
  staffBreakdown: {
    total: number;
    working: number;
    lunchOrBreak: number;
    inMeeting: number;
    lateToday: number;
    absentToday: number;
    onLeave: number;
  };
  customerBreakdown: {
    arriving: number;
    inside:number;
    beingServed: number;
    waiting: number;
    totalProfiles: number;
  };
  city: OfficeFrame['cityStats'] | null;
  frameAt:number|null;
  parking: null | {
    total: number;
    occupied: number;
    free: number;
  };
  activeMeetings: EnterpriseMeeting[];
  upcomingMeetings: EnterpriseMeeting[];
  openIncidents: EnterpriseEventRecord[];
  payrollSchedule: {
    month: string;
    cutoffDay: number;
    payDay: number;
    nextPaydayLabel: string;
    status: string;
  };
  voiceStatus: {
    engineMode: 'INTERNAL_NLU_V2' | 'LLM_ADAPTER';
    llmConfigured: boolean;
    model: string;
  };
}

export interface DashboardOverviewData {
  operations:{
    queue:{code:string;label:string;owner:string;minutes:number;waiting:boolean;late:boolean;priority:string}[];
    staff:{code:string;name:string;open:number;late:number;handled:number}[];
    meetings:EnterpriseMeeting[];
  };
  mode: 'SIMULATION' | 'LIVE';
  workingTime?: WorkingTimeStatePayload;
  autonomousControl?: AutonomousControlSummary;
  kpis: {
    receivedToday:number;undated:number;outstanding:number;
    revenue: number;
    cost: number;
    profit: number;
    customers: number;
    orders: number;
    quotations: number;
    pendingQuotations: number;
    employeesTotal: number;
    employeesActive: number;
    componentsTotal: number;
    lowStockCount: number;
    outOfStockCount: number;
    payrollPaid?:{total:number;periods:number;latest:string|null}|null;
    payrollTotalNet: number | null;
    payrollMasked?: boolean;
    payrollStatus: string;
    failedLogins24h: number;
  };
  revenueSeries: Array<{ date: string; revenue: number; cost: number; profit: number }>;
  taskBreakdown: {
    total: number;
    done: number;
    inProgress: number;
    pending: number;
    overdue: number;
    cancelled: number;
  };
  pendingTasks: Array<{
    id: number;
    code: string;
    title: string;
    customerName: string;
    employeeCode:string;
    assignee: string;
    departmentId: string;
    stage: string;
    qaPassed:boolean;
    deadline: string;
    priority: string;
    isOverdue: boolean;
  }>;
  alerts: Array<{ id: string; level: 'P0' | 'P1' | 'P2'; title: string; detail: string; time: string }>;
  zaloStatus: {
    tokenStatus: string;
    autoScheduleEnabled: boolean;
    verifiedAt?: string | null;
    lastError?: string | null;
  };
  recentLogs: Array<{
    id: number;
    source: string;
    actor_code: string;
    department_id: string | null;
    case_code: string | null;
    message: string;
    level: string;
    created_at: string;
  }>;
}

export interface OfficeCaseRow {
  short_sku?:string|null;
  balance_due?:number|null;
  quote_total?:number|null;
  id: number;
  code: string;
  title: string;
  customer_id: number;
  customer_name?: string;
  customer_budget: number;
  segment: string;
  requirement: string;
  stage: string;
  department_id: string;
  assigned_employee_code: string;
  emp_name?: string;
  priority: string;
  deadline: string;
  config_items_json: string;
  compatibility_status: string;
  compatibility_summary: string;
  qa_passed: number;
  is_overdue: number;
  scenario_code?: string | null;
  handover_history_json: string;
  updated_at: string;
}

export interface TodayAttendanceSummary {
  status: string;
  checkInTime: string | null;
  checkOutTime: string | null;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  overtimeHours: number;
}

interface ErpState {
  overview: DashboardOverviewData | null;
  overviewLoading: boolean;
  overviewError: string | null;
  workingTime: WorkingTimeStatePayload | null;
  activeMeeting: EnterpriseMeeting | null;
  meetings: EnterpriseMeeting[];
  events: EnterpriseEventRecord[];
  snapshot: Record<string, unknown> | null;
  todayAttendance: Record<string, TodayAttendanceSummary>;
  departments: Department[];
  employees: Employee[];
  customers: CustomerProfile[];
  cases: OfficeCaseRow[];
  logs: DashboardOverviewData['recentLogs'];
  officeLoading: boolean;
  officeError: string | null;
  resetId:number;
  refreshTick: number;
  fetchOverview: () => Promise<void>;
  fetchOfficeState: () => Promise<void>;
  updateWorkingTime: (patch: {
    clockMode?: 'REALTIME' | 'SIMULATED';
    speedMultiplier?: ClockSpeedMultiplier;
    paused?: boolean;
    isPaused?: boolean;
    jumpToIsoOrHm?: string;
    expectedClock?:string;
    workdays?: number[];
    payrollCutoffDay?: number;
    payrollPayDay?: number;
  }) => Promise<WorkingTimeStatePayload | null>;
  conveneMeeting: (input: {
    type?: MeetingType;
    severity?: 'P0' | 'P1' | 'P2' | 'P3';
    title: string;
    reason?: string;
    departments?: DepartmentId[];
    durationMinutes?: number;
  }) => Promise<EnterpriseMeeting>;
  completeMeeting: (meetingId: number, summary?: string) => Promise<void>;
  bumpRefresh: () => void;
}

export function computeTrafficMultiplierFromHour(hour: number, isWorkDay: boolean): number {
  if (!isWorkDay) return 0.7;
  if (hour >= 7 && hour <= 9) return 1.45;
  if (hour >= 16 && hour <= 18) return 1.4;
  if (hour >= 11 && hour <= 13) return 0.9;
  if (hour >= 22 || hour < 6) return 0.45;
  return 1.05;
}

function syncWorkingClockTo3D(wt: WorkingTimeStatePayload | undefined | null) {
  if (!wt) return;
  const s3d = useOffice3DStore.getState();
  const isWorkingHours = wt.clock.isWorkDay && wt.clock.activeSlot.code !== 'CLOSED_SECURITY';
  s3d.setLiveClock({
    dateKey: wt.clock.dateKey,
    hm: wt.clock.hm,
    hms: wt.clock.hms,
    slotCode: wt.clock.activeSlot.code,
    slotLabel: wt.clock.activeSlot.label,
    clockMode: wt.config.clockMode,
    isWorkday: wt.clock.isWorkDay,
    isWorkingHours,
  });
  s3d.setTimeOfDay(wt.clock.timeOfDay3D, true);
  s3d.setTrafficDensity(computeTrafficMultiplierFromHour(wt.clock.hour, wt.clock.isWorkDay));
  s3d.setSimSpeed(wt.config.speedMultiplier);
  s3d.setAutoSim(!wt.config.isPaused);
}

let clockSequence=0;
let clockApplied=0;
let generation=0;
function acceptClock(order:number,wt?:WorkingTimeStatePayload){
  if(!wt || order<clockApplied)return false;
  clockApplied=order;
  syncWorkingClockTo3D(wt);
  return true;
}
let officeRequest=0;
let overviewRequest=0;
export const useErpStore = create<ErpState>((set, get) => ({
  overview: null,
  overviewLoading: false,
  overviewError: null,
  workingTime: null,
  activeMeeting: null,
  meetings: [],
  events: [],
  snapshot: null,
  todayAttendance: {},
  departments: [],
  employees: [],
  customers: [],
  cases: [],
  logs: [],
  officeLoading: false,
  officeError: null,
  resetId:0,
  refreshTick: 0,

  fetchOverview: async () => {
    const requestId=++overviewRequest;
    const order=++clockSequence;
    const mode=useAppStore.getState().mode;
    set({ overviewLoading: true, overviewError: null });
    try {
      const data = await apiRequest<DashboardOverviewData>('/api/dashboard/overview');
      if(requestId!==overviewRequest || mode!==useAppStore.getState().mode)return;
      const fresh=acceptClock(order,data.workingTime);
      set({
        overview: data,
        workingTime: fresh ? data.workingTime : get().workingTime,
        overviewLoading: false,
      });
    } catch (err) {
      if(requestId!==overviewRequest || mode!==useAppStore.getState().mode)return;
      set({
        overviewLoading: false,
        overviewError: err instanceof Error ? err.message : 'Không thể tải tổng quan hệ thống.',
      });
    }
  },

  fetchOfficeState: async () => {
    const requestId=++officeRequest;
    const order=++clockSequence;
    const mode=useAppStore.getState().mode;
    set({ officeLoading: true });
    try {
      const [deptRes, officeRes] = await Promise.all([
        apiRequest<{ departments: Department[] }>('/api/departments'),
        apiRequest<{
          workingTime?: WorkingTimeStatePayload;
          activeMeeting?: EnterpriseMeeting | null;
          meetings?: EnterpriseMeeting[];
          events?: EnterpriseEventRecord[];
          snapshot?: Record<string, unknown> | null;
          todayAttendance?: Record<string, TodayAttendanceSummary>;
          employees: Employee[];
          customers: CustomerProfile[];
          cases: OfficeCaseRow[];
          logs: DashboardOverviewData['recentLogs'];
        }>('/api/office-state'),
      ]);
      if(requestId!==officeRequest || mode!==useAppStore.getState().mode)return;
      const fresh=acceptClock(order,officeRes.workingTime);
      set({
        departments: deptRes.departments,
        workingTime: fresh ? officeRes.workingTime : get().workingTime,
        activeMeeting: officeRes.activeMeeting ?? null,
        meetings: officeRes.meetings ?? [],
        events: officeRes.events ?? [],
        snapshot: officeRes.snapshot ?? null,
        todayAttendance: officeRes.todayAttendance ?? {},
        employees: officeRes.employees,
        customers: officeRes.customers,
        cases: officeRes.cases,
        logs: officeRes.logs,
        officeLoading: false,officeError:null,
      });
    } catch (error) {
      if(requestId!==officeRequest || mode!==useAppStore.getState().mode)return;
      set({officeLoading:false,officeError:error instanceof Error?error.message:'Không tải được dữ liệu 3D.'});
    }
  },

  updateWorkingTime: async (patch) => {
    const order=++clockSequence,epoch=generation;
    try {
      const res = await apiRequest<{ ok: boolean; config: WorkingTimeConfig; clock: IctClockSnapshot }>(
        '/api/autonomous/time',
        {
          method: 'PUT',
          body: JSON.stringify(patch),
        },
      );
      const wt: WorkingTimeStatePayload = { config: res.config, clock: res.clock };
      if(epoch!==generation)return null;
      if(acceptClock(order,wt))set({ workingTime: wt });
      void get().fetchOverview();
      return wt;
    } catch (error) {
      if(epoch===generation)useAppStore.getState().addToast({type:'error',title:'Chưa lưu đồng hồ',message:error instanceof Error?error.message:''});
      return null;
    }
  },

  conveneMeeting: async (input) => {
    const res = await apiRequest<{ ok: boolean; meeting: EnterpriseMeeting }>('/api/autonomous/meetings', {
      method: 'POST',
      body: JSON.stringify(input),
    });

    void get().fetchOfficeState();
    void get().fetchOverview();
    return res.meeting;
  },

  completeMeeting: async (meetingId, summary) => {
    await apiRequest(`/api/autonomous/meetings/${meetingId}/complete`, {
      method: 'POST',
      body: JSON.stringify({ summary }),
    });

    void get().fetchOfficeState();
    void get().fetchOverview();
  },

  bumpRefresh: () => set((s) => ({ refreshTick: s.refreshTick + 1 })),
}));

// Never paint the previous database while switching between demo and live data.
export function resetSimulationView(){
  resetContext();
  useErpStore.setState(s=>({resetId:s.resetId+1}));
}
function resetContext(){
  generation++;
  clearOfficeFrame();
  useAppStore.setState({filterCode:'',globalSearch:'',voiceDrawerOpen:false,confirmDialog:{open:false,title:'',message:''}});
  officeRequest++;
  overviewRequest++;
  useErpStore.setState({overview:null,workingTime:null,employees:[],customers:[],cases:[],logs:[],
    departments:[],activeMeeting:null,meetings:[],events:[],snapshot:null,todayAttendance:{},officeError:null,
    overviewError:null,officeLoading:false,overviewLoading:false});
  const initial=useOffice3DStore.getInitialState();
  useOffice3DStore.setState({staffPositions:{},staffSummary:initial.staffSummary,cityStats:initial.cityStats,
    lightingLockedToClock:true,autoDayCycle:false,
    miniMap:initial.miniMap,inspectedShowroomZoneId:null,focusedCaseCode:null,selectedEmployeeCode:null,selectedCustomerCode:null,
    followedEmployeeCode:null,followedCustomerCode:null});
}
useAppStore.subscribe((state,prev)=>{if(state.mode!==prev.mode)resetContext();});
useAuthStore.subscribe((state,prev)=>{if(state.token!==prev.token)resetContext();});
