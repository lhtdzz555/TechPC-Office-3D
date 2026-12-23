import {payday} from '@/office/simulation/payday';
import { meetingDelay, meetingSeats, MeetingDiscussion } from '@/office/simulation/meeting';
import {motionScale} from '@/office/simulation/motion';
import { VisitQueue, acceptsGuests } from '@/office/simulation/visits';
import { Commute } from '@/office/simulation/commute';
import { Conversations } from '@/office/simulation/conversation';
import { toParking, fromParking, bayAccess } from '@/office/city/entranceLayout';
import { alignStation, inspectPosition } from '../navigation/workplace';
import { getStageLabel, orderedCases } from '@shared/workflow';
import React from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import type { CharacterAnimState, DepartmentId, Employee, EmployeeLifeState } from '@shared/types';
import { EMPLOYEE_LIFE_LABELS, evaluateIctClock } from '@shared/workingTime';
import { useAppStore } from '@/stores/useAppStore';
import { computeTrafficMultiplierFromHour, useErpStore, type OfficeCaseRow } from '@/stores/useErpStore';
import { RUNTIME_AGENTS_STORAGE_KEY, useOffice3DStore } from '@/stores/useOffice3DStore';
import {rememberOfficeFrame,publishOfficeFrame,clearOfficeFrame} from '@/stores/officeFrame';
import { meetingChairs as MEETING_CHAIRS } from '@shared/officeStations';
import { findOfficePath } from '../navigation/pathfinding';
import { advance, arrivalSpot, breakDelay, breakSpot, enterOffice,
  IN_LANE, leaveOffice, OUT_LANE, stillReturning, type Body } from '../navigation/crowd';
import { getRoomSpec } from '../config/officeLayout';
import { HumanoidActor, type LiveActorSnapshot } from './HumanoidActor';
import {
  JOURNEY_STATE_LABELS,
  computeGroundHeight,
  createInitialCustomerJourney,
  discardJourney,
  stepCustomerJourney,
  type CustomerJourneyRuntime,
} from '@/office/simulation/customerJourney';
import { CityTelemetrySync, computeLiveCityTelemetry } from '@/office/simulation/citySimulation';
import { getEmployeeVoiceProfile, globalMeetingVoice } from '@/office/audio/MeetingVoiceEngine';
import { CITY_COORDS } from '@/office/city/CityConfig';
import { globalParkingManager } from '@/office/simulation/parkingManager';
import { globalTrafficManager } from '@/office/simulation/trafficManager';
import {
  bindDemoJourneyMap,
  consumePendingDemoCarSpawn,
  getPriorityDemoCase,
} from '@/office/simulation/demoBridge';

function hmToMinutes(hm?: string | null): number | null {
  if (!hm || !/^\d{2}:\d{2}/.test(hm)) return null;
  const h = Number(hm.slice(0, 2));
  const m = Number(hm.slice(3, 5));
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
}

type EmployeeGoalKind =
  | 'DELIVERY'
  | 'DESK'
  | 'ARRIVAL_CHECKIN'
  | 'MEETING'
  | 'BREAK_LOUNGE'
  | 'LUNCH_OUT'
  | 'PARKING_ESCORT'
  | 'DEPART_CAMPUS';

interface AgentRuntime extends LiveActorSnapshot, Body {
  code: string;
  waypoints: Array<[number, number]>;
  waitTimer: number;
  stalled?: number;
  delivery?: string;
  bubbleTimer: number;
  goalKind?: EmployeeGoalKind;
  goalTargetKey?: string;
  lifeState?: EmployeeLifeState;
}

const STANDUP_LEADS = [
  'NV-001',
  'NV-002',
  'NV-007',
  'NV-015',
  'NV-017',
  'NV-019',
  'NV-020',
  'NV-023',
  'NV-026',
  'NV-029',
];

const BASE_DATA_LINKS: Array<[DepartmentId, DepartmentId]> = [
  ['ROOM_RECEPTION', 'ROOM_SALES'],
  ['ROOM_SHOWROOM', 'ROOM_SALES'],
  ['ROOM_SALES', 'ROOM_TECH'],
  ['ROOM_TECH', 'ROOM_WAREHOUSE'],
  ['ROOM_WAREHOUSE', 'ROOM_QUOTATION'],
  ['ROOM_QUOTATION', 'ROOM_DIRECTOR'],
  ['ROOM_WAREHOUSE', 'ROOM_ASSEMBLY'],
  ['ROOM_ACCOUNTING', 'ROOM_CSKH'],
];

function InterDepartmentDataPulses({ cases }: { cases: OfficeCaseRow[] }) {
  const showDataFlows = useOffice3DStore((s) => s.showDataFlows);
  const autoSim = useOffice3DStore((s) => s.autoSim);
  const simSpeed = useOffice3DStore((s) => s.simSpeed);
  const packetRefs = React.useRef<Array<THREE.Mesh | null>>([]);

  const activeLinks = React.useMemo(() => {
    const dynamic: Array<{ from: DepartmentId; to: DepartmentId; active: boolean }> = [];
    const seen = new Set<string>();

    for (const c of cases) {
      if (c.stage === 'HANDOVER_COMPLETED' || c.stage === 'CANCELLED') continue;
      try {
        const hist = JSON.parse(c.handover_history_json || '[]') as Array<{ departmentId?: DepartmentId }>;
        if (hist.length >= 2) {
          const prevDept = hist[1]?.departmentId;
          const currDept = (c.department_id as DepartmentId) || hist[0]?.departmentId;
          if (prevDept && currDept && prevDept !== currDept) {
            const key = `${prevDept}->${currDept}`;
            if (!seen.has(key)) {
              seen.add(key);
              dynamic.push({ from: prevDept, to: currDept, active: true });
            }
          }
        }
      } catch {
        // Ignore malformed handover JSON
      }
    }

    for (const [from, to] of BASE_DATA_LINKS) {
      const key = `${from}->${to}`;
      if (!seen.has(key)) {
        const hasActiveCase = cases.some(
          (c) =>
            c.stage !== 'HANDOVER_COMPLETED' &&
            c.stage !== 'CANCELLED' &&
            (c.department_id === from || c.department_id === to),
        );
        dynamic.push({ from, to, active: hasActiveCase });
      }
    }

    return dynamic.slice(0, 10);
  }, [cases]);

  const progressRef = React.useRef<number[]>(Array.from({ length: 12 }, (_, i) => (i / 10) % 1));

  const curves = React.useMemo(() => {
    return activeLinks.map(({ from, to, active }) => {
      const a = getRoomSpec(from).labelPos;
      const b = getRoomSpec(to).labelPos;
      const mid = new THREE.Vector3((a[0] + b[0]) / 2, 2.65, (a[2] + b[2]) / 2);
      return {
        active,
        curve: new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(a[0], 1.85, a[2]),
          mid,
          new THREE.Vector3(b[0], 1.85, b[2]),
        ),
      };
    });
  }, [activeLinks]);

  useFrame((_, delta) => {
    if (!showDataFlows || !autoSim) return;
    const speedFactor = Math.min(simSpeed, 6);
    const dt = Math.min(delta, 0.05) * speedFactor;
    curves.forEach((item, idx) => {
      progressRef.current[idx] = (progressRef.current[idx] + dt * (item.active ? 0.44 : 0.22)) % 1;
      const mesh = packetRefs.current[idx];
      if (mesh) {
        const pt = item.curve.getPoint(progressRef.current[idx]);
        mesh.position.copy(pt);
      }
    });
  });

  if (!showDataFlows) return null;

  return (
    <group>
      {curves.map((item,idx)=>item.active && (
        <Line key={'flow'+idx} points={item.curve.getPoints(28)} color="#0891b2"
          dashed dashSize={0.19} gapSize={0.24} transparent opacity={0.48} lineWidth={1.15}/>
      ))}
      {curves.map((item, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            packetRefs.current[idx] = el;
          }}
        >
          <sphereGeometry args={[item.active ? 0.105 : 0.07, 10, 10]} />
          <meshBasicMaterial color={item.active ? '#22D3EE' : '#1E40AF'} />
        </mesh>
      ))}
    </group>
  );
}

function buildTaskDrivenSpeech(
  emp: Employee,
  lifeState: EmployeeLifeState,
  assignedCase: OfficeCaseRow | undefined,
  payrollStatus: string | undefined,
): string {
  if (lifeState === 'ARRIVING_COMPANY' || lifeState === 'PARKING_VEHICLE') {
    return 'Đến trụ sở TechPC bắt đầu ca làm việc sáng';
  }
  if (lifeState === 'CHECKING_IN') {
    return 'Chấm công tự động ca sáng trên hệ thống Smart HR';
  }
  if (lifeState === 'HAVING_LUNCH') {
    return 'Nghỉ ăn trưa theo ca luân phiên (quầy trực vẫn có người)';
  }
  if (lifeState === 'ON_BREAK') {
    return 'Giải lao 15 phút tại Pantry/Lounge nạp năng lượng';
  }
  if (lifeState === 'OVERTIME') {
    return assignedCase
      ? `[Tăng ca ${assignedCase.code}] Xử lý dứt điểm hồ sơ ưu tiên ${assignedCase.priority}`
      : 'Đăng ký tăng ca hoàn tất nhiệm vụ tồn đọng trong ngày';
  }
  if (lifeState === 'LEAVING_WORK') {
    return 'Đã bàn giao cuối ngày, tắt máy & chấm công ra về';
  }
  if (lifeState === 'EXCHANGING_INFO') {
    return assignedCase
      ? `[${assignedCase.code}] Trao đổi thông số & bàn giao linh kiện nội bộ`
      : 'Phối hợp đối soát phiếu xuất kho & tiến độ kỹ thuật';
  }

  if (assignedCase) {
    const stageVi = getStageLabel(assignedCase.stage,assignedCase.qa_passed);
    return `[${assignedCase.code}] ${stageVi} — KH ${assignedCase.customer_name || 'TechPC'}`;
  }

  if (
    (emp.departmentId === 'ROOM_HR' || emp.departmentId === 'ROOM_ACCOUNTING') &&
    payrollStatus &&
    payrollStatus !== 'N/A'
  ) {
    return `Đối soát bảng lương tháng (${payrollStatus}) & kiểm tra ngày công`;
  }

  if (emp.currentTask && emp.currentTask.trim().length > 4) {
    return emp.currentTask;
  }

  return `${emp.roleTitle}: Sẵn sàng tiếp nhận hồ sơ mới`;
}

export function SimulationDirector({
  characterPositionsRef,
  active = true,
}: {
  characterPositionsRef: React.MutableRefObject<Map<string, THREE.Vector3>>;
  active?: boolean;
}) {
  const mode = useAppStore((s) => s.mode);
  const team = useErpStore((s) => s.employees);
  const employees = React.useMemo(()=>team.map(alignStation),[team]);
  const commutes=React.useRef(new Map<string,Commute>());
  const discussion=React.useRef(new MeetingDiscussion());
  const conversations = React.useRef(new Conversations());
  const visits=React.useRef(new VisitQueue());
  const [presentCodes,setPresentCodes]=React.useState<string[]>([]);
  const delivered = React.useRef(new Set<string>());
  const auditTimer = React.useRef(1);
  React.useEffect(()=>{
    for (const trip of commutes.current.values()) trip.dispose();
    commutes.current.clear();
    for (const j of customerJourneysRef.current.values()) discardJourney(j);
    customerJourneysRef.current.clear();
    delivered.current.clear();
    liveStatesRef.current.clear();
    visits.current=new VisitQueue();
    setPresentCodes([]);
    previousBreak.current.clear();
    breakTurn.current='';
    const journeys=customerJourneysRef.current;
    const rides=commutes.current;
    return ()=>{globalMeetingVoice.stop();useOffice3DStore.getState().setActiveMeetingSpeaker(null);for(const trip of rides.values())trip.dispose();rides.clear();for(const j of journeys.values())discardJourney(j);journeys.clear();};
  },[mode]);
  const customers = useErpStore((s) => s.customers);
  const cases = useErpStore((s) => s.cases);
  const workingTime = useErpStore((s) => s.workingTime);
  const activeMeeting = useErpStore((s) => s.activeMeeting);
  const todayAttendance = useErpStore((s) => s.todayAttendance);
  const payrollStatus = useErpStore((s) => s.overview?.kpis.payrollStatus);

  const autoSim = useOffice3DStore((s) => s.autoSim);
  const simSpeed = useOffice3DStore((s) => s.simSpeed);
  const customerCount = useOffice3DStore((s) => s.customerCount);
  const stepTickNonce = useOffice3DStore((s) => s.stepTickNonce);
  const selectedEmployeeCode = useOffice3DStore((s) => s.selectedEmployeeCode);
  const selectedCustomerCode = useOffice3DStore((s) => s.selectedCustomerCode);
  const selectEmployee = useOffice3DStore((s) => s.selectEmployee);
  const selectCustomer = useOffice3DStore((s) => s.selectCustomer);

  const liveStatesRef = React.useRef<Map<string, AgentRuntime>>(new Map());
  const customerJourneysRef = React.useRef<Map<string, CustomerJourneyRuntime>>(new Map());
  React.useEffect(() => {
    bindDemoJourneyMap(customerJourneysRef.current);
    return () => bindDemoJourneyMap(null);
  }, []);
  const previousBreak = React.useRef(new Set<string>());
  const breakTurn = React.useRef('');

  const clockAnchorRef = React.useRef<{ virtualMs: number; realMs: number } | null>(null);
  const clockEvalAccumRef = React.useRef(0);
  const summaryTimer=React.useRef(1);
  const lastSent=React.useRef({at:0,key:''});
  React.useEffect(()=>{summaryTimer.current=1;},[workingTime?.config.updatedAt,activeMeeting?.code]);
  React.useEffect(()=>()=>clearOfficeFrame(),[mode]);

  React.useEffect(() => {
    if (workingTime) {
      clockAnchorRef.current = {
        virtualMs: new Date(workingTime.config.virtualIsoTime).getTime(),
        realMs: Date.now(),
      };
    }
  }, [workingTime]);

  const deptRankMap = React.useMemo(() => {
    const counts = new Map<DepartmentId, number>();
    const ranks = new Map<string, { rank: number; deptSize: number }>();
    for (const e of employees) {
      counts.set(e.departmentId, (counts.get(e.departmentId) ?? 0) + 1);
    }
    const seen = new Map<DepartmentId, number>();
    for (const e of employees) {
      const r = seen.get(e.departmentId) ?? 0;
      seen.set(e.departmentId, r + 1);
      ranks.set(e.code, { rank: r, deptSize: counts.get(e.departmentId) ?? 1 });
    }
    return ranks;
  }, [employees]);

  const saveLocalRuntimeSnapshot = React.useCallback(() => {
    if (typeof window === 'undefined' || liveStatesRef.current.size === 0) return;
    try {
      const agents: Record<
        string,
        {
          x: number;
          y: number;
          z: number;
          rotY: number;
          visible: boolean;
          anim: CharacterAnimState;
          waypoints: AgentRuntime["waypoints"];
          goalKind?: EmployeeGoalKind;
          goalTargetKey?: string;
          lifeState?: EmployeeLifeState;
        }
      > = {};
      for (const [code, ag] of liveStatesRef.current.entries()) {
        agents[code] = {
          x: ag.x,
          y: Number((ag.y ?? 0.015).toFixed(3)),
          z: ag.z,
          rotY: Number(ag.rotY.toFixed(2)),
          visible: ag.visible !== false,
          anim: ag.anim,
          waypoints: ag.waypoints,
          goalKind: ag.goalKind,
          goalTargetKey: ag.goalTargetKey,
          lifeState: ag.lifeState,
        };
      }
      const journeys: Record<string, Partial<CustomerJourneyRuntime>> = {};
      for (const [code, j] of customerJourneysRef.current.entries()) {
        journeys[code] = {
          state: j.state,
          arrivalMode: j.arrivalMode,
          x: j.x,
          y: Number(j.y.toFixed(3)),
          z: j.z,
          rotY: Number(j.rotY.toFixed(2)),
          visible: j.visible,
          carryingBox: j.carryingBox,
          waypoints: j.waypoints,
          stateTimer: j.stateTimer,
          bubbleText: j.bubbleText,
        };
      }
      localStorage.setItem(
        `${RUNTIME_AGENTS_STORAGE_KEY}_${mode}`,
        JSON.stringify({ updatedAt: Date.now(), agents, journeys }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [mode]);

  React.useEffect(() => {
    return () => {
      saveLocalRuntimeSnapshot();
    };
  }, [saveLocalRuntimeSnapshot]);

  React.useEffect(() => {
    const map = liveStatesRef.current;
    const staffIds = new Set(employees.map(e=>e.code));
    for(const [code,trip] of commutes.current)if(!staffIds.has(code)){trip.dispose();commutes.current.delete(code);}
    for (const code of map.keys()) {
      if (!staffIds.has(code) && !customerJourneysRef.current.has(code)) map.delete(code);
    }
    employees.forEach((emp, idx) => {
      if (!map.has(emp.code)) {
        const slot=useErpStore.getState().workingTime?.clock.activeSlot.code;
        const visible=!!slot && slot!=='ARRIVAL' && slot!=='CLOSED_SECURITY' && emp.status!=='ON_LEAVE' && emp.status!=='ABSENT';
        map.set(emp.code, {
          code: emp.code,
          x: emp.seatX,
          y: 0.015,
          z: emp.seatZ,
          rotY: emp.seatRotY,
          visible,
          anim:
            (emp.departmentId === 'ROOM_WAREHOUSE'
              ? 'Interact'
              : emp.departmentId === 'ROOM_SHOWROOM'
                ? 'Talk'
                : 'Work'),
          waypoints: [],
          waitTimer: 4 + (idx % 7) * 1.8,
          bubbleTimer: idx % 8 === 0 ? 5.2 : -(6 + idx * 1.9),
          bubbleText: null,
          statusTag: `${emp.roleTitle} • Đang làm việc`,
          goalKind: 'DESK',
          goalTargetKey: 'DESK',
          lifeState: 'WORKING',
        });
      }
    });
  }, [employees, mode]);

  // Render the people actually travelling or visiting, independent of ERP sort order.
  const visibleCustomers=React.useMemo(()=>customers.filter(c=>presentCodes.includes(c.code)),[customers,presentCodes]);

  const triggerStaffParkingEscort = React.useCallback(
    (_customerCode: string, spotX: number, spotZ: number) => {
      const cskhHelper = employees.find(e=>e.departmentId==='ROOM_CSKH' &&
        inspectPosition(e,liveStatesRef.current.get(e.code)).atPost);
      if (!cskhHelper) return;
      const helperRuntime = liveStatesRef.current.get(cskhHelper.code);
      if (!helperRuntime?.visible || helperRuntime.waypoints.length > 0 || helperRuntime.goalKind === 'MEETING') return;

      helperRuntime.goalKind = 'PARKING_ESCORT';
      helperRuntime.goalTargetKey = `ESCORT_${spotX.toFixed(1)}_${spotZ.toFixed(1)}`;
      helperRuntime.bubbleText = 'Hỗ trợ mang thùng máy PC ra bãi đỗ xe cho quý khách!';
      helperRuntime.bubbleTimer = 9.0;
      helperRuntime.waypoints = [
        ...leaveOffice(helperRuntime.x, helperRuntime.z),
        ...toParking(spotX,spotZ).slice(0,-1),
        [bayAccess(spotX,spotZ)[0],spotZ+0.95],
        ...fromParking(spotX,spotZ).slice(0,-2),
        ...enterOffice('ROOM_CSKH', [cskhHelper.seatX, cskhHelper.seatZ]),
      ];
    },
    [employees],
  );

  const queue = React.useMemo(()=>orderedCases(cases),[cases]);
  const eligibleGuests=React.useMemo(()=>{
    const completedIds=new Set(cases.filter(c=>c.stage==='HANDOVER_COMPLETED').map(c=>c.customer_id));
    const openIds=new Set(queue.map(c=>c.customer_id));
    return customers.filter(c=>openIds.has(c.id) || (c.status!=='COMPLETED' && !completedIds.has(c.id)));
  },[customers,cases,queue]);
  const activeCaseByEmployee = React.useMemo(() => {
    const m = new Map<string, OfficeCaseRow>();
    for (const c of queue) {
      if (c.stage === 'HANDOVER_COMPLETED' || c.stage === 'CANCELLED') continue;
      if (c.assigned_employee_code && !m.has(c.assigned_employee_code)) {
        m.set(c.assigned_employee_code, c);
      }
    }
    return m;
  }, [queue]);

  const activeCaseByCustomerId = React.useMemo(() => {
    const m = new Map<number, OfficeCaseRow>();
    for (const c of queue) {
      if (c.stage === 'CANCELLED' || c.stage === 'HANDOVER_COMPLETED') continue;
      if (!m.has(c.customer_id)) {
        m.set(c.customer_id, c);
      }
    }
    return m;
  }, [queue]);

  const stepAgents = React.useCallback(
    (dt: number) => {
      const map = liveStatesRef.current;
      const jMap = customerJourneysRef.current;

      let evaluatedClock = workingTime?.clock ?? null;
      if (workingTime && clockAnchorRef.current) {
        const currentDate =
          workingTime.config.clockMode === 'REALTIME'
            ? new Date()
            : new Date(
                clockAnchorRef.current.virtualMs +
                  (workingTime.config.isPaused
                    ? 0
                    : Math.max(0, Date.now() - clockAnchorRef.current.realMs) *
                      workingTime.config.speedMultiplier),
              );
        evaluatedClock = evaluateIctClock(currentDate, workingTime.config);
      }

      if(!evaluatedClock)return;
      const slotCode = evaluatedClock.activeSlot.code;
      const totalMinutes = evaluatedClock.hour * 60 + evaluatedClock.minute;

      clockEvalAccumRef.current += dt;
      if (evaluatedClock && workingTime && clockEvalAccumRef.current >= 0.45) {
        clockEvalAccumRef.current = 0;
        const s3d = useOffice3DStore.getState();
        const isWorkingHours = evaluatedClock.isWorkDay && evaluatedClock.activeSlot.code !== 'CLOSED_SECURITY';
        s3d.setLiveClock({
          dateKey: evaluatedClock.dateKey,
          hm: evaluatedClock.hm,
          hms: evaluatedClock.hms,
          slotCode: evaluatedClock.activeSlot.code,
          slotLabel: evaluatedClock.activeSlot.label,
          clockMode: workingTime.config.clockMode,
          isWorkday: evaluatedClock.isWorkDay,
          isWorkingHours,
        });
        s3d.setTimeOfDay(evaluatedClock.timeOfDay3D, true);
        s3d.setTrafficDensity(
          computeTrafficMultiplierFromHour(evaluatedClock.hour, evaluatedClock.isWorkDay),
        );
      }

      const speedBoost = motionScale(simSpeed);
      const closing=['DAILY_WRAPUP','DEPARTURE','CLOSED_SECURITY','ARRIVAL','MORNING_STANDUP'].includes(slotCode);
      const receptionReady=employees.some(e=>e.departmentId==='ROOM_RECEPTION' && inspectPosition(e,map.get(e.code)).atPost);
      let rosterChanged=false;

      const demoSpawnReq = consumePendingDemoCarSpawn();
      if (demoSpawnReq) {
        const cust = demoSpawnReq.customer;
        const oldJ = jMap.get(cust.code);
        if (oldJ) {
          discardJourney(oldJ);
          jMap.delete(cust.code);
          map.delete(cust.code);
        }
        globalParkingManager.ensureCarSpotAvailable();
        const spawned = globalTrafficManager.spawnCustomerVehicle(
          cust.code,
          'CAR',
          true,
          undefined,
          false,
          62,
        );
        if (spawned && spawned.spot) {
          const trip: CustomerJourneyRuntime = {
            customerCode: cust.code,
            arrivalMode: 'CAR',
            state: 'TRAVELLING',
            isWarrantyVisit: false,
            isPriorityDemo: true,
            needsStaffEscort: true,
            vehicleId: spawned.vehicle.id,
            parkingSpotId: spawned.spot.id,
            x: spawned.vehicle.x,
            y: CITY_COORDS.roadY,
            z: spawned.vehicle.z,
            rotY: spawned.vehicle.rotY,
            visible: false,
            carryingBox: false,
            waypoints: [],
            stateTimer: 0,
            bubbleText: `Lái ô tô ${spawned.vehicle.plate} đến TechPC mua dàn PC mới!`,
          };
          jMap.set(cust.code, trip);
          map.set(cust.code, {
            code: cust.code,
            x: trip.x,
            y: trip.y,
            z: trip.z,
            rotY: trip.rotY,
            visible: trip.visible,
            anim: 'Sit',
            waypoints: trip.waypoints,
            waitTimer: 0,
            bubbleTimer: 0,
          });
          rosterChanged = true;
          demoSpawnReq.resolve(trip);
        } else {
          const fallback = createInitialCustomerJourney(cust, 0);
          fallback.isPriorityDemo = true;
          fallback.needsStaffEscort = true;
          jMap.set(cust.code, fallback);
          map.set(cust.code, {
            code: cust.code,
            x: fallback.x,
            y: fallback.y,
            z: fallback.z,
            rotY: fallback.rotY,
            visible: fallback.visible,
            anim: 'Idle',
            waypoints: fallback.waypoints,
            waitTimer: 0,
            bubbleTimer: 0,
          });
          rosterChanged = true;
          demoSpawnReq.resolve(fallback);
        }
      }
      if(dt>0 && evaluatedClock.isWorkDay && acceptsGuests(slotCode,receptionReady)){
        const guest=visits.current.next(dt,eligibleGuests,jMap,activeCaseByCustomerId,
          mode==='LIVE'?8:customerCount,mode==='SIMULATION');
        if(guest){
          const warranty=activeCaseByCustomerId.get(guest.id)?.stage==='WARRANTY_RMA';
          const trip=createInitialCustomerJourney(warranty?{...guest,status:'WARRANTY'}:guest,customers.indexOf(guest));
          trip.ticket=activeCaseByCustomerId.get(guest.id)?.code;
          jMap.set(guest.code,trip);
          map.set(guest.code,{code:guest.code,x:trip.x,y:trip.y,z:trip.z,rotY:trip.rotY,
            visible:trip.visible,anim:'Idle',waypoints:trip.waypoints,waitTimer:0,bubbleTimer:0});
          rosterChanged=true;
        }
      }
      for (const cust of customers) {
        const j = jMap.get(cust.code);
        const actor = map.get(cust.code);
        if (!j || !actor) continue;
        const linkedCase=activeCaseByCustomerId.get(cust.id);
        if(linkedCase)j.ticket=linkedCase.code;
        const ended=!!j.ticket && !linkedCase;
        if(!ended && !['EXITING_BUILDING','LEAVING_CITY','RETURNING_TO_VEHICLE','WAITING_RIDE'].includes(j.state)){
          visits.current.record(cust,linkedCase);
        }
        const res=stepCustomerJourney(j,cust,dt*speedBoost,triggerStaffParkingEscort,map,
          ended?undefined:linkedCase?.stage,!!linkedCase?.qa_passed,closing || (ended && !j.serviceStop));
        if(j.state==='COMPLETED'){
          visits.current.departed(cust.code);
          discardJourney(j);
          jMap.delete(cust.code);
          map.delete(cust.code);
          rosterChanged=true;
          continue;
        }
        actor.waypoints = j.waypoints;
        actor.x = j.x;
        actor.y = j.y;
        actor.z = j.z;
        actor.rotY = j.rotY;
        actor.visible = j.visible;
        actor.anim = res.anim;
        const isIndoorStage = [
          'RECEPTION',
          'BROWSING',
          'CONSULTING',
          'WAITING',
          'PURCHASING',
          'PAYMENT',
          'HANDOVER',
          'WARRANTY',
        ].includes(j.state);
        if (linkedCase && isIndoorStage) {
          const stageLabel = getStageLabel(linkedCase.stage,linkedCase.qa_passed);
          actor.statusTag = `${linkedCase.code} • ${stageLabel}`;
          actor.bubbleText = !j.waypoints.length && j.bubbleText
            ? '['+linkedCase.code+'] '+stageLabel : null;
        } else {
          actor.bubbleText = j.waypoints.length ? null : j.bubbleText;
          actor.statusTag = JOURNEY_STATE_LABELS[j.state];
        }
      }
      if(rosterChanged)setPresentCodes([...jMap.keys()]);

      // 2. Active meeting attendees (V16 EnterpriseMeeting or V14 08:00 / 17:15 standup)
      const explicitMeetingCodes = ['ARRIVAL','DEPARTURE','CLOSED_SECURITY'].includes(slotCode)
        ? [] : activeMeeting?.attendeeCodes ?? [];
      const isScheduledStandup =
        explicitMeetingCodes.length === 0 &&
        (slotCode === 'MORNING_STANDUP' || slotCode === 'DAILY_WRAPUP');
      const requestedAttendees =
        explicitMeetingCodes.length > 0
          ? [...new Set(explicitMeetingCodes)].slice(0, MEETING_CHAIRS.length)
          : isScheduledStandup
            ? STANDUP_LEADS
            : [];
      const meetingAttendees=requestedAttendees.filter(code=>employees.some(e=>e.code===code && e.status!=='ON_LEAVE' && e.status!=='ABSENT'));
      const seats=meetingSeats(meetingAttendees);
      const meeting=activeMeeting ?? (isScheduledStandup ? {
        chairCode:meetingAttendees[0],code:slotCode+evaluatedClock.dateKey,
        meetingType:slotCode==='MORNING_STANDUP'?'DAILY_STANDUP' as const:'EOD_WRAPUP' as const,
        title:evaluatedClock.activeSlot.label,agenda:slotCode==='MORNING_STANDUP'?
          'Chào mọi người. Sáng nay mình cần ưu tiên hồ sơ nào để kịp giao máy?':
          'Trước khi kết thúc ca, mình rà lại các máy chưa giao và việc cần bàn giao nhé.'
      } : null);

      let countWorking = 0;
      let countBreak = 0;
      let countMeeting = 0;
      let countTransit = 0;
      let countOvertime = 0;

      const dispatch = cases.find(c=>['STOCK_DISPATCHED','ASSEMBLY_IN_PROGRESS'].includes(c.stage)
        && !delivered.current.has(c.code));
      const warehouseRunnerCode = employees.find(e=>e.departmentId==='ROOM_WAREHOUSE' && e.status!=='ON_LEAVE'
        && e.status!=='ABSENT' && !meetingAttendees.includes(e.code))?.code;

      const onBreak = ['LUNCH_BREAK','BREAK_MORNING','BREAK_AFTERNOON'].includes(slotCode);
      const secondHalf = slotCode === 'LUNCH_BREAK' ? totalMinutes >= 750 : totalMinutes % 15 >= 7;
      const turn = onBreak ? slotCode+String(secondHalf) : '';
      let holdBreak = false;
      if (breakTurn.current !== turn) {
        const changing = turn && breakTurn.current;
        previousBreak.current.clear();
        if (changing) {
          for (const actor of map.values()) {
            if (actor.goalKind === 'BREAK_LOUNGE' || actor.goalKind === 'LUNCH_OUT') previousBreak.current.add(actor.code);
          }
          holdBreak = previousBreak.current.size>0;
        }
        breakTurn.current = turn;
      } else if (onBreak) {
        holdBreak = stillReturning(map,previousBreak.current);
      }
      let breakIndex = 0;
      let lunchIndex = 0;

      // 3. Step 30 Employees with V15 15-state Life System
      employees.forEach((emp, idx) => {
        const agent = map.get(emp.code);
        if (!agent) return;

        if (emp.status === 'ON_LEAVE' || emp.status==='ABSENT') {
          commutes.current.get(emp.code)?.dispose();commutes.current.delete(emp.code);
          agent.visible = false;
          agent.goalTargetKey = undefined;
          agent.waypoints = [];
          agent.lifeState = emp.status;
          agent.statusTag = EMPLOYEE_LIFE_LABELS[emp.status];
          return;
        }

        const myCase = activeCaseByEmployee.get(emp.code);
        const rankInfo = deptRankMap.get(emp.code) ?? { rank: 0, deptSize: 1 };
        const meetingSeatIdx = seats.get(emp.code)??-1;

        let desiredGoal: EmployeeGoalKind = 'DESK';
        let targetKey = 'DESK';
        let targetCoord: [number, number] = [emp.seatX, emp.seatZ];
        let targetRotY = emp.seatRotY;
        let targetDept: DepartmentId = emp.departmentId;

        const att = todayAttendance[emp.code];
        const checkInMin = hmToMinutes(att?.checkInTime);
        const checkOutMin = hmToMinutes(att?.checkOutTime);
        const hasUrgentOvertimeCase = Boolean(
          myCase && (myCase.priority === 'P0' || myCase.priority === 'P1' || myCase.is_overdue === 1),
        );
        const hasOvertimeDuty = hasUrgentOvertimeCase || (att?.overtimeHours ?? 0) > 0;

        // Reserve break positions before applying meeting overrides, so a call
        // cannot shuffle everybody already in the pantry or out at lunch.
        if (checkOutMin !== null && evaluatedClock?.isWorkDay && totalMinutes >= checkOutMin) {
          desiredGoal = 'DEPART_CAMPUS';
          targetKey = 'LOGGED_CHECKOUT';
          targetCoord = arrivalSpot(idx);
        } else if (checkInMin !== null && evaluatedClock?.isWorkDay && totalMinutes < Math.max(450, checkInMin - 3)) {
          targetKey = 'PRE_ARRIVAL_OUTSIDE';
        } else if (slotCode === 'CLOSED_SECURITY') {
          if (evaluatedClock?.isWorkDay && hasOvertimeDuty && totalMinutes >= 18 * 60 && totalMinutes < 19 * 60 + 30) {
            desiredGoal = 'DESK';
            targetKey = 'OVERTIME_DESK';
          } else {
            desiredGoal = 'DEPART_CAMPUS';
            targetKey = 'CLOSED_OFF_CAMPUS';
            targetCoord = arrivalSpot(idx);
          }
        } else if (slotCode === 'DEPARTURE') {
          if (hasOvertimeDuty) {
            desiredGoal = 'DESK';
            targetKey = 'OVERTIME_DESK';
          } else {
            const departThreshold = 17 * 60 + 30 + (emp.id % 20);
            if (totalMinutes >= departThreshold) {
              desiredGoal = 'DEPART_CAMPUS';
              targetKey = 'EOD_DEPART';
              targetCoord = arrivalSpot(idx);
            }
          }
        } else if (slotCode==='ARRIVAL'){
          if(checkInMin === null && totalMinutes<450+emp.id%24)targetKey='PRE_ARRIVAL_OUTSIDE';
        } else if (onBreak && !holdBreak) {
          const isFrontline = [
            'ROOM_RECEPTION',
            'ROOM_SHOWROOM',
            'ROOM_SALES',
            'ROOM_WARRANTY',
            'ROOM_QUOTATION',
            'ROOM_ACCOUNTING',
            'ROOM_CSKH',
          ].includes(emp.departmentId);

          const myTurnForBreak =
            isFrontline && rankInfo.deptSize >= 2
              ? secondHalf
                ? rankInfo.rank % 2 === 1
                : rankInfo.rank % 2 === 0
              : !isFrontline
                ? secondHalf
                  ? emp.id % 2 === 1
                  : emp.id % 2 === 0
                : false;

          const covering= isFrontline && employees.filter(e=>e.departmentId===emp.departmentId &&
            e.status!=='ON_LEAVE' && e.status!=='ABSENT' && !meetingAttendees.includes(e.code));
          const noCover=covering && !covering.some(e=>e.code!==emp.code &&
            (deptRankMap.get(e.code)?.rank??0)%2!==Number(secondHalf));
          if (myTurnForBreak && breakIndex < 18) {
            if (slotCode === 'LUNCH_BREAK' && emp.id % 3 === 0) {
              const li = lunchIndex++;
              const westSide = li % 2 === 0;
              const groupIdx = Math.floor(li / 2);
              desiredGoal = 'LUNCH_OUT';
              targetKey = `LUNCH_PLAZA_${li + 1}`;
              targetCoord = [
                westSide ? -5.2 - (groupIdx % 4) * 1.15 : 5.2 + (groupIdx % 4) * 1.15,
                20.6 + Math.floor(groupIdx / 4) * 1.25,
              ];
              targetRotY = groupIdx % 2 === 0 ? (westSide ? Math.PI * 0.35 : -Math.PI * 0.35) : Math.PI;
            } else {
              desiredGoal = 'BREAK_LOUNGE';
              const n = breakIndex++;
              const usePantry = n % 2 === 0;
              const slot = Math.floor(n / 2);
              targetDept = usePantry ? 'ROOM_PANTRY' : 'ROOM_LOUNGE';
              targetKey = `BREAK_${targetDept}`;
              targetKey += '_' + slot;
              targetCoord = breakSpot(n);
              targetRotY = Math.PI;
            }
            if(noCover){
              desiredGoal='DESK';targetKey='DESK';targetCoord=[emp.seatX,emp.seatZ];
              targetRotY=emp.seatRotY;targetDept=emp.departmentId;
            }
          }
        }

        if (meetingSeatIdx >= 0 && targetKey !== 'PRE_ARRIVAL_OUTSIDE' && desiredGoal !== 'DEPART_CAMPUS') {
          const chair = MEETING_CHAIRS[meetingSeatIdx % MEETING_CHAIRS.length];
          desiredGoal = 'MEETING';
          targetKey = `MEETING_${activeMeeting?.code ?? slotCode}_${meetingSeatIdx}`;
          targetCoord = [chair.x, chair.z];
          targetRotY = chair.rotY;
          targetDept = 'ROOM_MEETING';
        }

        if(workingTime && agent.goalKind!=='PARKING_ESCORT'){
          const expected=desiredGoal!=='DEPART_CAMPUS' && targetKey!=='PRE_ARRIVAL_OUTSIDE';
          let trip=commutes.current.get(emp.code);
          if(!trip){
            const onSite=expected && slotCode!=='ARRIVAL' && (slotCode!=='CLOSED_SECURITY' || expected);
            trip=new Commute(emp.code,onSite);
            commutes.current.set(emp.code,trip);
            if(onSite && !agent.visible)Object.assign(agent,{x:emp.seatX,z:emp.seatZ,y:0.015,visible:true,goalTargetKey:undefined});
          }
          if(trip.step(agent,map,dt*speedBoost,expected,idx)){
            agent.goalKind=expected?'ARRIVAL_CHECKIN':'DEPART_CAMPUS';
            agent.bubbleText=null;
            if(trip.phase!=='HOME')countTransit++;
            return;
          }
        }

        if (mode==='SIMULATION' && emp.code===warehouseRunnerCode && desiredGoal==='DESK'
          && (slotCode.startsWith('WORK_') || agent.goalKind==='DELIVERY')) {
          const active=agent.delivery && cases.find(c=>c.code===agent.delivery &&
            ['STOCK_DISPATCHED','ASSEMBLY_IN_PROGRESS'].includes(c.stage));
          if (!active && dispatch && Math.hypot(agent.x-emp.seatX,agent.z-emp.seatZ)<0.08) {
            if (dispatch.code === getPriorityDemoCase()) agent.waitTimer = 0;
            else agent.waitTimer -= dt;
            if(agent.waitTimer<=0) agent.delivery=dispatch.code;
          } else if (!active) agent.delivery=undefined;
          if (agent.delivery) {
            desiredGoal='DELIVERY';
            targetKey='DELIVERY_'+agent.delivery;
            targetDept='ROOM_ASSEMBLY';
            targetCoord=[11.6,-0.8];
            targetRotY=Math.PI;
          }
        } else agent.delivery=undefined;

        if (agent.goalKind === 'DEPART_CAMPUS' && desiredGoal === 'DEPART_CAMPUS' && !agent.visible) return;
        const away = Math.hypot(agent.x-targetCoord[0],agent.z-targetCoord[1])>0.08;
        const missingRoute = away && !agent.waypoints.length;
        if (agent.goalTargetKey !== targetKey) {
          agent.stalled=0;
          agent.bubbleText=null;
          agent.bubbleTimer=-2;
        }
        if ((agent.goalTargetKey !== targetKey || (missingRoute && (agent.stalled??0)>=1))
          && agent.goalKind !== 'PARKING_ESCORT') {
          agent.stalled=0;
          agent.waited = 0;
          agent.startDelay = desiredGoal === 'MEETING' ? meetingDelay(meetingSeatIdx) :
            desiredGoal === 'DEPART_CAMPUS' ? idx*0.17 :
            desiredGoal === 'BREAK_LOUNGE' ? breakDelay(idx,emp.departmentId) :
            desiredGoal === 'DESK' && agent.goalKind === 'MEETING' ? meetingDelay(MEETING_CHAIRS.findIndex(c=>c.x===agent.x && c.z===agent.z),true) : 0;
          agent.goalKind = desiredGoal;
          agent.goalTargetKey = targetKey;
          agent.visible = true;

          if (desiredGoal === 'DEPART_CAMPUS' || desiredGoal === 'LUNCH_OUT') {
            if (agent.z < 14.5) {
              const path = leaveOffice(agent.x,agent.z);
              agent.waypoints = path.length ? [...path,[OUT_LANE,18.15],[Math.sign(targetCoord[0])*5.3,18.15],targetCoord] : [];
            } else {
              agent.waypoints = [targetCoord];
            }
          } else {
            const distToTarget = Math.hypot(agent.x - targetCoord[0], agent.z - targetCoord[1]);
            if (distToTarget > 0.025) {
              if (agent.z > 14.8) {
                agent.waypoints = enterOffice(targetDept,targetCoord);
                if (Math.abs(agent.x)>5 && agent.waypoints.length)
                  agent.waypoints.unshift([Math.sign(agent.x)*5.3,18.96],[IN_LANE,18.96]);
              } else {
                agent.waypoints = findOfficePath(agent.x, agent.z, targetDept, targetCoord);
              }
            } else {
              agent.waypoints = [];
            }
          }
        }


        if (agent.waypoints.length > 0) {
          const x = agent.x, z = agent.z;
          const result = advance(agent,map,2.25*speedBoost,dt);
          agent.y = computeGroundHeight(agent.x,agent.z);
          agent.stalled = result==='wait' && !agent.startDelay ? (agent.stalled??0)+dt : 0;
          if (result === 'wait') {
            const seated=agent.anim==='Sit' && MEETING_CHAIRS.some(c=>c.x===agent.x && c.z===agent.z);
            if (!seated && (!agent.startDelay || agent.anim === 'Walk')) agent.anim = 'Idle';
          } else if (result === 'arrived') {
            if (agent.goalKind === 'PARKING_ESCORT') {
              agent.goalKind = 'DESK';
              agent.goalTargetKey = 'DESK';
            }
            if (agent.goalKind === 'DEPART_CAMPUS') agent.visible = false;
            agent.rotY = targetRotY;
            agent.anim = 'Idle';
          } else {
            agent.anim = agent.goalKind === 'DELIVERY' || agent.goalKind === 'PARKING_ESCORT' ? 'Carry' : 'Walk';
            if (x !== agent.x || z !== agent.z) agent.rotY = Math.atan2(agent.x-x,agent.z-z);
          }
        } else if (agent.visible) {
          if (away && agent.goalKind!=='PARKING_ESCORT') {
            agent.stalled=(agent.stalled??0)+dt;
            agent.anim='Idle';
          } else if(agent.goalKind==='DELIVERY' && agent.delivery) {
            agent.anim='Interact';
            agent.waitTimer+=dt;
            if(agent.waitTimer>=2.5) {
              delivered.current.add(agent.delivery);
              agent.delivery=undefined;
              agent.waitTimer=6;
            }
          } else if (agent.goalKind === 'MEETING') {
            agent.rotY = targetRotY;
            agent.anim = Math.hypot(agent.x-targetCoord[0], agent.z-targetCoord[1]) < 0.08 ? 'Sit' : 'Idle';
          } else if (agent.goalKind === 'ARRIVAL_CHECKIN') {
            agent.anim = 'Interact';
          } else if (agent.goalKind === 'BREAK_LOUNGE' || agent.goalKind === 'LUNCH_OUT') {
            agent.rotY = targetRotY;
            agent.anim = emp.id % 2 === 0 ? 'Talk' : 'Idle';
          } else {
            agent.rotY = emp.seatRotY;
            agent.anim =
              emp.departmentId === 'ROOM_SHOWROOM'
                ? 'Talk'
                : emp.departmentId === 'ROOM_WAREHOUSE'
                  ? 'Interact'
                  : Math.hypot(agent.x-emp.seatX, agent.z-emp.seatZ) < 0.08 ? 'Work' : 'Idle';
          }
        }

        let lifeState: EmployeeLifeState = 'WORKING';
        if (!agent.visible && agent.goalKind === 'DEPART_CAMPUS') {
          lifeState = 'LEAVING_WORK';
        } else if (agent.waypoints.length > 0 || Math.hypot(agent.x-targetCoord[0],agent.z-targetCoord[1])>0.08) {
          if (agent.goalKind === 'DEPART_CAMPUS') lifeState = 'LEAVING_WORK';
          else if (agent.goalKind === 'ARRIVAL_CHECKIN' && agent.z > 14.5) lifeState = 'ARRIVING_COMPANY';
          else lifeState = 'MOVING';
        } else if (agent.goalKind === 'DELIVERY' || (emp.departmentId === 'ROOM_WAREHOUSE' && myCase?.stage === 'STOCK_DISPATCHED')) {
          lifeState = 'EXCHANGING_INFO';
        } else if (agent.goalKind === 'MEETING') {
          lifeState = 'IN_MEETING';
        } else if (agent.goalKind === 'ARRIVAL_CHECKIN') {
          lifeState = 'CHECKING_IN';
        } else if (agent.goalKind === 'LUNCH_OUT') {
          lifeState = 'HAVING_LUNCH';
        } else if (agent.goalKind === 'BREAK_LOUNGE') {
          lifeState = slotCode === 'LUNCH_BREAK' ? 'HAVING_LUNCH' : 'ON_BREAK';
        } else if (targetKey === 'OVERTIME_DESK') {
          lifeState = 'OVERTIME';
        } else if (
          (emp.departmentId === 'ROOM_SALES' ||
            emp.departmentId === 'ROOM_SHOWROOM' ||
            emp.departmentId === 'ROOM_RECEPTION' ||
            emp.departmentId === 'ROOM_QUOTATION' ||
            emp.departmentId === 'ROOM_ACCOUNTING' ||
            emp.departmentId === 'ROOM_WARRANTY' ||
            emp.departmentId === 'ROOM_CSKH') &&
          ((myCase && customers.some(c=>c.id===myCase.customer_id && jMap.get(c.code)?.serviceStop===emp.departmentId && !jMap.get(c.code)?.waypoints.length)) ||
            (emp.departmentId === 'ROOM_SHOWROOM' && customers.some(c=>jMap.get(c.code)?.state==='BROWSING' && !jMap.get(c.code)?.waypoints.length)))
        ) {
          lifeState = 'CONSULTING_CUSTOMER';
        } else if (!myCase && (!emp.currentTask || emp.currentTask.includes('Sẵn sàng'))) {
          lifeState = 'WAITING_TASK';
        } else {
          lifeState = 'WORKING';
        }

        agent.lifeState = lifeState;
        agent.statusTag = `${emp.roleTitle} • ${EMPLOYEE_LIFE_LABELS[lifeState] || lifeState}`;

        if (lifeState === 'IN_MEETING') countMeeting++;
        else if (lifeState === 'HAVING_LUNCH' || lifeState === 'ON_BREAK') countBreak++;
        else if (lifeState === 'OVERTIME') countOvertime++;
        else if (
          lifeState === 'MOVING' ||
          lifeState === 'ARRIVING_COMPANY' ||
          lifeState === 'LEAVING_WORK' ||
          lifeState === 'CHECKING_IN'
        )
          countTransit++;
        else if (agent.visible) countWorking++;

        if (agent.delivery) {
          agent.bubbleText='['+agent.delivery+'] Bàn giao linh kiện cho tổ lắp ráp';
          agent.bubbleTimer=1;
        } else if (!agent.visible || lifeState==='MOVING' || lifeState==='IN_MEETING') {
          agent.bubbleText = null;
        } else {
          if(agent.bubbleTimer>0)agent.bubbleTimer -= dt;
          if (agent.bubbleTimer <= 0 && agent.bubbleText) {
            agent.bubbleText = null;
            agent.bubbleTimer = -(11 + (idx % 9) * 2.4);
          } else if (!agent.bubbleText && agent.bubbleTimer <= 0) {
            agent.bubbleTimer += dt * 1.9;
            if (agent.bubbleTimer >= 0) {
              agent.bubbleText = buildTaskDrivenSpeech(
                emp,
                lifeState,
                myCase,
                payrollStatus,
              );
              agent.bubbleTimer = 5.4;
            }
          }
        }
      });

      conversations.current.step(dt,employees,customers,map,jMap,activeCaseByCustomerId);

      const meetingTurn = discussion.current.step(
        dt,
        meeting,
        employees.filter((e) => seats.has(e.code)),
        map,
        queue,
      );
      const s3dVoice = useOffice3DStore.getState();
      if (meetingTurn && meeting) {
        const speakerEmp = employees.find((e) => e.code === meetingTurn.speaker);
        if (speakerEmp) {
          const profile = getEmployeeVoiceProfile(speakerEmp);
          s3dVoice.setActiveMeetingSpeaker({
            code: speakerEmp.code,
            name: speakerEmp.fullName,
            roleTitle: speakerEmp.roleTitle,
            text: meetingTurn.text,
            toneLabel: profile.toneLabel,
          });
          globalMeetingVoice.speakTurn(
            `${meeting.code}:${speakerEmp.code}:${meetingTurn.text}`,
            speakerEmp,
            meetingTurn.text,
            {
              enabled: s3dVoice.meetingVoiceEnabled && !document.hidden && autoSim,
              volume: Math.max(0.4, s3dVoice.soundVolume),
            },
          );
        }
      } else {
        s3dVoice.setActiveMeetingSpeaker(null);
        // When no meeting is speaking, voice active Customer <-> Staff dialogue for the followed/selected or closest speaker
        let voiced = false;
        const voiceEnabled = s3dVoice.meetingVoiceEnabled && !document.hidden && autoSim;
        if (voiceEnabled && !meeting) {
          const priorityCode =
            s3dVoice.followedCustomerCode ?? s3dVoice.selectedCustomerCode ?? s3dVoice.selectedEmployeeCode;
          const orderedActors = [...map.values()].sort((a, b) => {
            const pa = a.code === priorityCode ? 0 : a.code.startsWith('KH-') ? 1 : 2;
            const pb = b.code === priorityCode ? 0 : b.code.startsWith('KH-') ? 1 : 2;
            return pa - pb;
          });
          const speaker = orderedActors.find((a) => a.visible !== false && typeof a.speech === 'string' && a.speech.trim().length > 0);
          if (speaker && speaker.speech) {
            voiced = true;
            const empMatch = employees.find((e) => e.code === speaker.code);
            if (empMatch) {
              globalMeetingVoice.speakTurn(`conv:${empMatch.code}:${speaker.speech}`, empMatch, speaker.speech, {
                enabled: true,
                volume: Math.max(0.35, s3dVoice.soundVolume * 0.9),
              });
            } else {
              const custMatch = customers.find((c) => c.code === speaker.code);
              if (custMatch) {
                globalMeetingVoice.speakTurn(
                  `conv:${custMatch.code}:${speaker.speech}`,
                  {
                    code: custMatch.code,
                    fullName: custMatch.fullName,
                    gender: custMatch.id % 2 === 0 ? 'Nữ' : 'Nam',
                    departmentId: 'ROOM_SHOWROOM',
                  },
                  speaker.speech,
                  {
                    enabled: true,
                    volume: Math.max(0.35, s3dVoice.soundVolume * 0.9),
                  },
                );
              }
            }
          }
        }
        if (!meeting && !voiced && !globalMeetingVoice.isSpeaking()) {
          globalMeetingVoice.stop();
        }
      }

      if(mode==='SIMULATION')payday.step(employees,map);

      // 5. Persist snapshots
      summaryTimer.current+=dt;
      if((summaryTimer.current>=0.4 || dt===0) && workingTime && employees.length){
        {
          const cs=computeLiveCityTelemetry(jMap.values()).stats;
          const frame={
              clockRevision:workingTime.config.updatedAt,
              updatedAt: Date.now(),
              dateKey:evaluatedClock?.dateKey, slotCode,
              meetingCode:activeMeeting?.code??null,
              staffSummary: {
                working: countWorking, arrivingOrDeparting:countTransit,
                lunchOrBreak: countBreak,
                inMeeting: countMeeting,
                overtime: countOvertime,
              },
              cityStats: {
                freeCarSpots:cs.freeCarSpots,totalCarSpots:cs.totalCarSpots,
                freeMotoSpots:cs.freeMotoSpots,totalMotoSpots:cs.totalMotoSpots,
                customersOutgoing:cs.outgoingCustomers,
                parkingTotal: cs.totalCarSpots + cs.totalMotoSpots,
                parkingFree: cs.freeCarSpots + cs.freeMotoSpots,
                parkingOccupied: cs.parkedVehicles,
                customersIncoming: cs.incomingCustomers,
                customersInside: cs.insideCustomers,
                activeVehicles: cs.activeVehicles,
                activePedestrians: cs.activePedestrians,
              },
            };
          rememberOfficeFrame(frame,mode);
          const key=JSON.stringify({...frame,updatedAt:0});
          const sent=lastSent.current;
          if(!document.hidden && (sent.key!==key || Date.now()-sent.at>9000)){
            lastSent.current={at:Date.now(),key};
            void publishOfficeFrame().catch(()=>{lastSent.current.at=0;});
          }
        }
        summaryTimer.current=0;
        useOffice3DStore.getState().setStaffSummary({
          working: countWorking,
          lunchOrBreak: countBreak,
          inMeeting: countMeeting,
          arrivingOrDeparting: countTransit,
          overtime: countOvertime,
        });
      }

    },
    [
      workingTime,
      mode,
      employees,
      customers,
      eligibleGuests,
      customerCount,
      activeCaseByCustomerId,
      queue,
      activeCaseByEmployee,
      activeMeeting,
      todayAttendance,
      cases,
      deptRankMap,
      simSpeed,
      payrollStatus,
      triggerStaffParkingEscort,
    ],
  );

  React.useEffect(() => {
    if (active) return;
    const id = window.setInterval(() => {
      if (!document.hidden && workingTime && employees.length) {
        stepAgents(autoSim ? 0.25 : 0);
      }
    }, 10000);
    return () => window.clearInterval(id);
  }, [active, autoSim, employees.length, stepAgents, workingTime]);

  // Apply a new shift once even when the clock is paused.
  const lastTick = React.useRef(stepTickNonce);
  React.useEffect(()=>{
    if(!autoSim && workingTime && employees.length)stepAgents(0);
  },[autoSim,workingTime,employees,stepAgents]);
  React.useEffect(() => {
    if (stepTickNonce === lastTick.current) return;
    lastTick.current = stepTickNonce;
    for (let i=0;i<16;i++) stepAgents(0.05);
  }, [stepTickNonce, stepAgents]);

  useFrame((_, delta) => {
    if (document.hidden) return;
    if(autoSim) stepAgents(Math.min(delta, 0.05));
    else if(Date.now()-lastSent.current.at>9000 && employees.length && workingTime)stepAgents(0);
    auditTimer.current+=delta;
    if(auditTimer.current>=0.75 && liveStatesRef.current.size){
      auditTimer.current=0;
      const staffPositions=Object.fromEntries(employees.map(e=>[e.code,inspectPosition(e,liveStatesRef.current.get(e.code))]));
      if(JSON.stringify(staffPositions)!==JSON.stringify(useOffice3DStore.getState().staffPositions))
        useOffice3DStore.setState({staffPositions});
    }
  });

  return (
    <group>
      <CityTelemetrySync journeysRef={customerJourneysRef} />
      <InterDepartmentDataPulses cases={cases} />

      {employees.map((emp) => (
        <HumanoidActor
          key={emp.code}
          actorCode={emp.code}
          label={emp.fullName}
          roleSubtitle={emp.roleTitle}
          appearance={emp.appearance}
          initialPos={[emp.seatX, 0.015, emp.seatZ]}
          initialRotY={emp.seatRotY}
          initialAnim="Work"
          liveStatesRef={liveStatesRef}
          selected={selectedEmployeeCode === emp.code}
          onSelect={() => selectEmployee(emp.code)}
          positionRegistry={characterPositionsRef}
        />
      ))}

      {visibleCustomers.map((cust) => (
        <HumanoidActor
          key={cust.code}
          actorCode={cust.code}
          label={cust.fullName}
          isCustomer
          appearance={cust.appearance}
          initialPos={[0, 0.015, 18.5]}
          initialRotY={Math.PI}
          initialAnim="Walk"
          liveStatesRef={liveStatesRef}
          selected={selectedCustomerCode === cust.code}
          onSelect={() => selectCustomer(cust.code)}
          positionRegistry={characterPositionsRef}
        />
      ))}
    </group>
  );
}
