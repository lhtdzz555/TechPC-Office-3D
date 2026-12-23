import { create } from 'zustand';
import type { ClockSpeedMultiplier, DepartmentId } from '@shared/types';

export type QualityPreset = 'Low' | 'Balanced' | 'High' | 'Ultra';

export type TimeOfDay =
  | 'DAWN'
  | 'MORNING'
  | 'NOON'
  | 'AFTERNOON'
  | 'SUNSET'
  | 'EVENING'
  | 'NIGHT';

export type WeatherKind =
  | 'SUNNY'
  | 'CLOUDY'
  | 'LIGHT_RAIN'
  | 'HEAVY_RAIN'
  | 'LIGHT_FOG';

export type CameraMode =
  | 'OVERVIEW'
  | 'CITY_OVERVIEW'
  | 'FACADE'
  | 'MAIN_GATE'
  | 'PARKING'
  | 'BUS_STOP'
  | 'STREET'
  | 'SHOWROOM'
  | 'RECEPTION'
  | 'ROOM'
  | 'TOP_DOWN'
  | 'EYE_LEVEL'
  | 'PEDESTRIAN_VIEW'
  | 'FIRST_PERSON'
  | 'FOLLOW_CUSTOMER'
  | 'FOLLOW'
  | 'FOLLOW_VEHICLE'
  | 'CLOSE_UP'
  | 'FREE_CAM'
  | 'FLYCAM'
  | 'CINEMATIC';

export type RoofDisplayMode = 'AUTO' | 'SHOW' | 'HIDE';

export interface CityTelemetryStats {
  activeVehicles: number;
  activePedestrians: number;
  incomingCustomers: number;
  insideCustomers: number;
  parkedVehicles: number;
  freeCarSpots: number;
  totalCarSpots: number;
  freeMotoSpots: number;
  totalMotoSpots: number;
  outgoingCustomers: number;
  trafficSignalNS: 'GREEN' | 'YELLOW' | 'RED';
  trafficSignalEW: 'GREEN' | 'YELLOW' | 'RED';
}

export interface MiniMapSnapshot {
  vehicles: Array<{ id: string; x: number; z: number; kind: string; color: string }>;
  customers: Array<{ code: string; x: number; z: number; state: string }>;
  cameraX: number;
  cameraZ: number;
  targetX: number;
  targetZ: number;
}

export interface LiveClockDisplay {
  dateKey: string;
  hm: string;
  hms: string;
  slotCode: string;
  slotLabel: string;
  clockMode: 'REALTIME' | 'SIMULATED';
  isWorkday: boolean;
  isWorkingHours: boolean;
}

export interface StaffLifeSummary {
  working: number;
  lunchOrBreak: number;
  inMeeting: number;
  arrivingOrDeparting: number;
  overtime: number;
}

interface Office3DState {
  staffPositions: Record<string, import('../three/navigation/workplace').StaffPosition>;
  cameraMode: CameraMode;
  targetDepartment: DepartmentId | null;
  cameraNonce: number;
  dayNight: 'DAY' | 'NIGHT';
  timeOfDay: TimeOfDay;
  lightingLockedToClock: boolean;
  autoDayCycle: boolean;
  weather: WeatherKind;
  weatherEnabled: boolean;
  tourActive: boolean;
  presentationMode: boolean;
  autoSim: boolean;
  simSpeed: ClockSpeedMultiplier;
  customerCount: number;
  quality: QualityPreset;
  fps: number;

  // V14 Live Working Clock & V15 Staff Summary
  liveClock: LiveClockDisplay;
  staffSummary: StaffLifeSummary;

  // Environment toggles
  showCity: boolean;
  showTraffic: boolean;
  showPedestrians: boolean;
  showVegetation: boolean;
  trafficDensity: number;

  // Visibility toggles
  showLabels: boolean;
  showEmployeeNames: boolean;
  showCustomerNames: boolean;
  showSpeechBubbles: boolean;
  showDataFlows: boolean;
  roofMode: RoofDisplayMode;
  roofVisible: boolean;
  showGlassWalls: boolean;
  showInterior: boolean;
  showMiniMap: boolean;
  uiCollapsed: boolean;

  // Spatial Audio & Meeting Voice
  soundEnabled: boolean;
  soundVolume: number;
  meetingVoiceEnabled: boolean;
  activeMeetingSpeaker: {
    code: string;
    name: string;
    roleTitle: string;
    text: string;
    toneLabel: string;
  } | null;
  lastOrderReceipt: {
    orderCode: string;
    caseCode: string;
    customerName: string;
    amount: number;
    at: number;
  } | null;

  // Selection & Follow targets
  focusedCaseCode: string | null;
  selectedEmployeeCode: string | null;
  selectedCustomerCode: string | null;
  followedEmployeeCode: string | null;
  followedCustomerCode: string | null;
  followedVehicleId: string | null;
  inspectedShowroomZoneId: string | null;

  // Cinematic director caption
  cinematicStepIndex: number;
  cinematicCaption: string;

  // Panels
  leftNavOpen: boolean;
  rightInspectorOpen: boolean;
  bottomLogOpen: boolean;
  zoomDelta: number;
  panDelta: { x: number; z: number; nonce: number };
  timeJumpNonce:number;
  stepTickNonce: number;

  // Live telemetry
  cityStats: CityTelemetryStats;
  miniMap: MiniMapSnapshot;

  // Actions
  setCameraPreset: (mode: CameraMode, dept?: DepartmentId | null) => void;
  applyExternalCameraPreset: (preset: string) => void;
  setDayNight: (v: 'DAY' | 'NIGHT') => void;
  setTimeOfDay: (t: TimeOfDay, fromClock?: boolean) => void;
  syncLightingToClock: () => void;
  setAutoDayCycle: (v: boolean) => void;
  setWeather: (w: WeatherKind) => void;
  setWeatherEnabled: (v: boolean) => void;
  toggleTour: () => void;
  togglePresentation: () => void;
  setAutoSim: (v: boolean) => void;
  setSimSpeed: (s: ClockSpeedMultiplier) => void;
  setCustomerCount: (n: number) => void;
  setQuality: (q: QualityPreset) => void;
  setFps: (fps: number) => void;
  setLiveClock: (clock: LiveClockDisplay) => void;
  setStaffSummary: (summary: StaffLifeSummary) => void;

  setShowCity: (v: boolean) => void;
  setShowTraffic: (v: boolean) => void;
  setShowPedestrians: (v: boolean) => void;
  setShowVegetation: (v: boolean) => void;
  setTrafficDensity: (d: number) => void;

  setShowLabels: (v: boolean) => void;
  setShowEmployeeNames: (v: boolean) => void;
  setShowCustomerNames: (v: boolean) => void;
  setShowSpeechBubbles: (v: boolean) => void;
  setShowDataFlows: (v: boolean) => void;
  setRoofMode: (m: RoofDisplayMode) => void;
  setShowGlassWalls: (v: boolean) => void;
  setShowInterior: (v: boolean) => void;
  setShowMiniMap: (v: boolean) => void;
  setUiCollapsed: (v: boolean) => void;

  setSoundEnabled: (v: boolean) => void;
  setSoundVolume: (v: number) => void;
  setMeetingVoiceEnabled: (v: boolean) => void;
  setActiveMeetingSpeaker: (
    speaker: Office3DState['activeMeetingSpeaker'],
  ) => void;
  setLastOrderReceipt: (receipt: Office3DState['lastOrderReceipt']) => void;

  selectEmployee: (code: string | null) => void;
  selectCustomer: (code: string | null) => void;
  setFocusedCase: (caseCode: string | null, employeeCode?: string | null, dept?: DepartmentId | null) => void;
  setFollowedEmployee: (code: string | null) => void;
  setFollowedCustomer: (code: string | null) => void;
  setFollowedVehicle: (id: string | null) => void;
  setInspectedShowroomZone: (zoneId: string | null) => void;
  setCinematicCaption: (idx: number, caption: string) => void;

  setLeftNavOpen: (v: boolean) => void;
  setRightInspectorOpen: (v: boolean) => void;
  setBottomLogOpen: (v: boolean) => void;
  nudgeZoom: (delta: number) => void;
  nudgePan: (x: number, z: number) => void;
  triggerStepTick: () => void;
  updateCityTelemetry: (stats: Partial<CityTelemetryStats>, miniMap?: MiniMapSnapshot) => void;
}

function isNightPeriod(t: TimeOfDay): boolean {
  return t === 'EVENING' || t === 'NIGHT';
}

export const CITY_TELEMETRY_STORAGE_KEY = 'techpc_smart_city_telemetry_v1';
export const OFFICE_3D_PREFS_STORAGE_KEY = 'techpc_office3d_state_v3';
export const RUNTIME_AGENTS_STORAGE_KEY = 'techpc_runtime_agents_v8';

function loadSavedPrefs(): Partial<Office3DState> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(OFFICE_3D_PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if(!parsed.captionVersion){
      Object.assign(parsed,{showEmployeeNames:true,showCustomerNames:true,showSpeechBubbles:true,
        showMiniMap:true,captionVersion:1});
      localStorage.setItem(OFFICE_3D_PREFS_STORAGE_KEY,JSON.stringify(parsed));
    }
    return {
      cameraMode: (parsed.cameraMode as CameraMode) || 'OVERVIEW',
      targetDepartment: (parsed.targetDepartment as DepartmentId | null) ?? null,
      quality: (parsed.quality as QualityPreset) || 'Balanced',
      simSpeed: ([1, 2, 5, 10, 30, 60].includes(Number(parsed.simSpeed))
        ? Number(parsed.simSpeed)
        : 1) as ClockSpeedMultiplier,
      autoSim: typeof parsed.autoSim === 'boolean' ? parsed.autoSim : true,
      customerCount: typeof parsed.customerCount === 'number' ? parsed.customerCount : 6,
      weather: (parsed.weather as WeatherKind) || 'SUNNY',
      weatherEnabled: typeof parsed.weatherEnabled === 'boolean' ? parsed.weatherEnabled : true,
      showCity: typeof parsed.showCity === 'boolean' ? parsed.showCity : true,
      showTraffic: typeof parsed.showTraffic === 'boolean' ? parsed.showTraffic : true,
      showPedestrians: typeof parsed.showPedestrians === 'boolean' ? parsed.showPedestrians : true,
      showVegetation: typeof parsed.showVegetation === 'boolean' ? parsed.showVegetation : true,
      showLabels: typeof parsed.showLabels === 'boolean' ? parsed.showLabels : true,
      showEmployeeNames: typeof parsed.showEmployeeNames === 'boolean' ? parsed.showEmployeeNames : true,
      showCustomerNames: typeof parsed.showCustomerNames === 'boolean' ? parsed.showCustomerNames : true,
      showSpeechBubbles: typeof parsed.showSpeechBubbles === 'boolean' ? parsed.showSpeechBubbles : true,
      showDataFlows: typeof parsed.showDataFlows === 'boolean' ? parsed.showDataFlows : true,
      roofMode: (parsed.roofMode as RoofDisplayMode) || 'AUTO',
      showGlassWalls: typeof parsed.showGlassWalls === 'boolean' ? parsed.showGlassWalls : true,
      showInterior: typeof parsed.showInterior === 'boolean' ? parsed.showInterior : true,
      showMiniMap: typeof parsed.showMiniMap === 'boolean' ? parsed.showMiniMap : true,
      selectedEmployeeCode: (parsed.selectedEmployeeCode as string | null) ?? null,
    };
  } catch {
    return {};
  }
}

function persistPrefs(state: Office3DState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      OFFICE_3D_PREFS_STORAGE_KEY,
      JSON.stringify({
        cameraMode: state.cameraMode,
        targetDepartment: state.targetDepartment,
        captionVersion:1,
        quality: state.quality,
        simSpeed: state.simSpeed,
        autoSim: state.autoSim,
        customerCount: state.customerCount,
        weather: state.weather,
        weatherEnabled: state.weatherEnabled,
        showCity: state.showCity,
        showTraffic: state.showTraffic,
        showPedestrians: state.showPedestrians,
        showVegetation: state.showVegetation,
        showLabels: state.showLabels,
        showEmployeeNames: state.showEmployeeNames,
        showCustomerNames: state.showCustomerNames,
        showSpeechBubbles: state.showSpeechBubbles,
        showDataFlows: state.showDataFlows,
        roofMode: state.roofMode,
        showGlassWalls: state.showGlassWalls,
        showInterior: state.showInterior,
        showMiniMap: state.showMiniMap,
        selectedEmployeeCode: state.selectedEmployeeCode,
      }),
    );
  } catch {
    // Ignore storage quota errors
  }
}

const initialPrefs = loadSavedPrefs();

export const useOffice3DStore = create<Office3DState>((set, get) => ({
  cameraMode: initialPrefs.cameraMode ?? 'OVERVIEW',
  targetDepartment: initialPrefs.targetDepartment ?? null,
  cameraNonce: 0,
  dayNight: 'DAY',
  timeOfDay: 'MORNING',
  lightingLockedToClock: true,
  autoDayCycle: false,
  weather: initialPrefs.weather ?? 'SUNNY',
  weatherEnabled: initialPrefs.weatherEnabled ?? true,
  tourActive: false,
  presentationMode: false,
  autoSim: initialPrefs.autoSim ?? true,
  simSpeed: initialPrefs.simSpeed ?? 1,
  customerCount: initialPrefs.customerCount ?? 6,
  quality: initialPrefs.quality ?? 'Balanced',
  fps: 60,

  liveClock: {
    dateKey: '2026-12-18',
    hm: '08:30',
    hms: '08:30:00',
    slotCode: 'WORK_MORNING_1',
    slotLabel: 'Làm việc ca sáng',
    clockMode: 'SIMULATED',
    isWorkday: true,
    isWorkingHours: true,
  },

  staffPositions: {},
  staffSummary: {
    working: 0,
    lunchOrBreak: 0,
    inMeeting: 0,
    arrivingOrDeparting: 0,
    overtime: 0,
  },

  showCity: initialPrefs.showCity ?? true,
  showTraffic: initialPrefs.showTraffic ?? true,
  showPedestrians: initialPrefs.showPedestrians ?? true,
  showVegetation: initialPrefs.showVegetation ?? true,
  trafficDensity: 1.0,

  showLabels: initialPrefs.showLabels ?? true,
  showEmployeeNames: initialPrefs.showEmployeeNames ?? true,
  showCustomerNames: initialPrefs.showCustomerNames ?? true,
  showSpeechBubbles: initialPrefs.showSpeechBubbles ?? true,
  showDataFlows: initialPrefs.showDataFlows ?? true,
  roofMode: initialPrefs.roofMode ?? 'AUTO',
  roofVisible: false,
  showGlassWalls: initialPrefs.showGlassWalls ?? true,
  showInterior: initialPrefs.showInterior ?? true,
  showMiniMap: initialPrefs.showMiniMap ?? true,
  uiCollapsed: false,

  soundEnabled: false,
  soundVolume: 0.55,
  meetingVoiceEnabled: true,
  activeMeetingSpeaker: null,
  lastOrderReceipt: null,

  focusedCaseCode: null,
  selectedEmployeeCode: initialPrefs.selectedEmployeeCode ?? null,
  selectedCustomerCode: null,
  followedEmployeeCode: null,
  followedCustomerCode: null,
  followedVehicleId: null,
  inspectedShowroomZoneId: null,

  cinematicStepIndex: 0,
  cinematicCaption: '',

  leftNavOpen: false,
  rightInspectorOpen: false,
  bottomLogOpen: false,
  zoomDelta: 0,
  panDelta: { x: 0, z: 0, nonce: 0 },
  timeJumpNonce:0,
  stepTickNonce: 0,

  cityStats: {
    activeVehicles: 14,
    activePedestrians: 16,
    incomingCustomers: 0,
    insideCustomers: 0,
    parkedVehicles: 6,
    freeCarSpots: 8,
    totalCarSpots: 12,
    freeMotoSpots: 14,
    totalMotoSpots: 18,
    outgoingCustomers: 0,
    trafficSignalNS: 'RED',
    trafficSignalEW: 'GREEN',
  },

  miniMap: {
    vehicles: [],
    customers: [],
    cameraX: 0,
    cameraZ: 58,
    targetX: 0,
    targetZ: 4,
  },

  setCameraPreset: (mode, dept = null) =>
    set((s) => {
      const next: Partial<Office3DState> = {
        cameraMode: mode,
        zoomDelta: 0,
        targetDepartment:
          mode === 'SHOWROOM'
            ? 'ROOM_SHOWROOM'
            : mode === 'RECEPTION'
              ? 'ROOM_RECEPTION'
              : dept,
        cameraNonce: s.cameraNonce + 1,
        tourActive: false,
        cinematicCaption: mode === 'CINEMATIC' ? 'Cảnh 1/17: Toàn cảnh TechPC Smart City từ trên cao' : '',
        followedEmployeeCode: mode === 'FOLLOW' || mode === 'CLOSE_UP' ? s.followedEmployeeCode ?? null : null,
      };
      const merged = { ...s, ...next };
      persistPrefs(merged);
      return next;
    }),

  applyExternalCameraPreset: (preset) => {
    const map: Record<string, CameraMode> = {
      PARKING: 'PARKING',
      CITY_OVERVIEW: 'CITY_OVERVIEW',
      OFFICE_OVERVIEW: 'OVERVIEW',
      FACADE: 'FACADE',
      MAIN_GATE: 'MAIN_GATE',
      STREET: 'STREET',
      CINEMATIC_TOUR: 'CINEMATIC',
      FOLLOW_CUSTOMER: 'FOLLOW_CUSTOMER',
      FOLLOW_EMPLOYEE: 'FOLLOW',
      FOLLOW_VEHICLE: 'FOLLOW_VEHICLE',
    };
    const mapped = map[preset] ?? 'CITY_OVERVIEW';
    get().setCameraPreset(mapped);
  },

  setDayNight: (v) =>
    set({
      dayNight: v,
      timeOfDay: v === 'NIGHT' ? 'NIGHT' : 'MORNING',
      lightingLockedToClock: false,
      autoDayCycle: false,
    }),

  setTimeOfDay: (timeOfDay, fromClock = false) =>
    set((s) => {
      if (fromClock && (!s.lightingLockedToClock || s.autoDayCycle)) {
        return s;
      }
      const nextDayNight = isNightPeriod(timeOfDay) ? 'NIGHT' : 'DAY';
      const nextLocked = fromClock ? s.lightingLockedToClock : s.autoDayCycle ? false : false;
      if (
        s.timeOfDay === timeOfDay &&
        s.dayNight === nextDayNight &&
        s.lightingLockedToClock === nextLocked
      ) {
        return s;
      }
      return {
        timeOfDay,
        dayNight: nextDayNight,
        lightingLockedToClock: nextLocked,
      };
    }),

  syncLightingToClock: () =>
    set({
      lightingLockedToClock: true,
      autoDayCycle: false,
    }),

  setAutoDayCycle: (autoDayCycle) =>
    set({
      autoDayCycle,
      lightingLockedToClock: autoDayCycle ? false : true,
    }),
  setWeather: (weather) =>
    set((s) => {
      const next = { ...s, weather };
      persistPrefs(next);
      return { weather };
    }),
  setWeatherEnabled: (weatherEnabled) =>
    set((s) => {
      const next = { ...s, weatherEnabled };
      persistPrefs(next);
      return { weatherEnabled };
    }),
  toggleTour: () => set((s) => ({ tourActive: !s.tourActive })),
  togglePresentation: () =>
    set((s) => ({
      presentationMode: !s.presentationMode,
      leftNavOpen: !s.presentationMode ? false : s.leftNavOpen,
      rightInspectorOpen: !s.presentationMode ? false : s.rightInspectorOpen,
      bottomLogOpen: !s.presentationMode ? false : s.bottomLogOpen,
    })),
  setAutoSim: (autoSim) =>
    set((s) => {
      persistPrefs({ ...s, autoSim });
      return { autoSim };
    }),
  setSimSpeed: (simSpeed) =>
    set((s) => {
      persistPrefs({ ...s, simSpeed });
      return { simSpeed };
    }),
  setCustomerCount: (n) =>
    set((s) => {
      const customerCount = Math.max(0, Math.min(8, n));
      persistPrefs({ ...s, customerCount });
      return { customerCount };
    }),
  setQuality: (quality) =>
    set((s) => {
      persistPrefs({ ...s, quality });
      return { quality };
    }),
  setFps: (fps) => set({ fps }),

  setLiveClock: (liveClock) =>
    set((s) => {
      if (
        s.liveClock.hms === liveClock.hms &&
        s.liveClock.dateKey === liveClock.dateKey &&
        s.liveClock.slotCode === liveClock.slotCode &&
        s.liveClock.clockMode === liveClock.clockMode
      ) {
        return s;
      }
      const before=s.liveClock;
      const minutes=(hm:string)=>Number(hm.slice(0,2))*60+Number(hm.slice(3,5));
      const jump=minutes(liveClock.hm)-minutes(before.hm);
      // A server response can trail the local clock by a second at a minute boundary.
      const rewind=jump < -1 && before.dateKey===liveClock.dateKey;
      const boundary=['ARRIVAL','CLOSED_SECURITY','MORNING_STANDUP'];
      const reset=before.dateKey!==liveClock.dateKey ||
        (rewind && (boundary.includes(liveClock.slotCode) || ['DAILY_WRAPUP','DEPARTURE','CLOSED_SECURITY'].includes(before.slotCode))) ||
        (before.slotCode==='CLOSED_SECURITY' && liveClock.slotCode!=='CLOSED_SECURITY') ||
        (liveClock.slotCode==='CLOSED_SECURITY' && (Math.abs(jump)>5 ||
          (before.slotCode!=='CLOSED_SECURITY' && before.slotCode!=='DEPARTURE'))) ||
        (liveClock.slotCode==='ARRIVAL' && !boundary.includes(before.slotCode));
      if(!reset)return {liveClock};
      return {liveClock,timeJumpNonce:s.timeJumpNonce+1,staffPositions:{},
        staffSummary:{working:0,inMeeting:0,lunchOrBreak:0,arrivingOrDeparting:0,overtime:0},
        miniMap:{...s.miniMap,customers:[]},cityStats:{...s.cityStats,insideCustomers:0,incomingCustomers:0,outgoingCustomers:0}};
    }),

  setStaffSummary: (staffSummary) =>
    set((s) => {
      if (
        s.staffSummary.working === staffSummary.working &&
        s.staffSummary.arrivingOrDeparting === staffSummary.arrivingOrDeparting &&
        s.staffSummary.lunchOrBreak === staffSummary.lunchOrBreak &&
        s.staffSummary.inMeeting === staffSummary.inMeeting &&
        s.staffSummary.overtime === staffSummary.overtime
      ) {
        return s;
      }
      return { staffSummary };
    }),

  setShowCity: (showCity) =>
    set((s) => {
      persistPrefs({ ...s, showCity });
      return { showCity };
    }),
  setShowTraffic: (showTraffic) =>
    set((s) => {
      persistPrefs({ ...s, showTraffic });
      return { showTraffic };
    }),
  setShowPedestrians: (showPedestrians) =>
    set((s) => {
      persistPrefs({ ...s, showPedestrians });
      return { showPedestrians };
    }),
  setShowVegetation: (showVegetation) =>
    set((s) => {
      persistPrefs({ ...s, showVegetation });
      return { showVegetation };
    }),
  setTrafficDensity: (trafficDensity) =>
    set((s) => (Math.abs(s.trafficDensity - trafficDensity) < 0.03 ? s : { trafficDensity })),

  setShowLabels: (showLabels) =>
    set((s) => {
      persistPrefs({ ...s, showLabels });
      return { showLabels };
    }),
  setShowEmployeeNames: (showEmployeeNames) =>
    set((s) => {
      persistPrefs({ ...s, showEmployeeNames });
      return { showEmployeeNames };
    }),
  setShowCustomerNames: (showCustomerNames) =>
    set((s) => {
      persistPrefs({ ...s, showCustomerNames });
      return { showCustomerNames };
    }),
  setShowSpeechBubbles: (showSpeechBubbles) =>
    set((s) => {
      persistPrefs({ ...s, showSpeechBubbles });
      return { showSpeechBubbles };
    }),
  setShowDataFlows: (showDataFlows) =>
    set((s) => {
      persistPrefs({ ...s, showDataFlows });
      return { showDataFlows };
    }),
  setRoofMode: (roofMode) =>
    set((s) => {
      persistPrefs({ ...s, roofMode });
      return { roofMode };
    }),
  setShowGlassWalls: (showGlassWalls) =>
    set((s) => {
      persistPrefs({ ...s, showGlassWalls });
      return { showGlassWalls };
    }),
  setShowInterior: (showInterior) =>
    set((s) => {
      persistPrefs({ ...s, showInterior });
      return { showInterior };
    }),
  setShowMiniMap: (showMiniMap) =>
    set((s) => {
      persistPrefs({ ...s, showMiniMap });
      return { showMiniMap };
    }),
  setUiCollapsed: (uiCollapsed) => set({ uiCollapsed }),

  setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
  setSoundVolume: (soundVolume) => set({ soundVolume: Math.max(0, Math.min(1, soundVolume)) }),
  setMeetingVoiceEnabled: (meetingVoiceEnabled) => set({ meetingVoiceEnabled }),
  setActiveMeetingSpeaker: (activeMeetingSpeaker) =>
    set((s) => {
      if (
        s.activeMeetingSpeaker?.code === activeMeetingSpeaker?.code &&
        s.activeMeetingSpeaker?.text === activeMeetingSpeaker?.text
      ) {
        return s;
      }
      return { activeMeetingSpeaker };
    }),
  setLastOrderReceipt: (lastOrderReceipt) => set({ lastOrderReceipt }),

  selectEmployee: (code) =>
    set((s) => {
      persistPrefs({ ...s, selectedEmployeeCode: code });
      return {
        focusedCaseCode:null,
        selectedEmployeeCode: code,
        selectedCustomerCode: null,
        rightInspectorOpen: Boolean(code) && !get().presentationMode && !get().uiCollapsed,
      };
    }),
  selectCustomer: (code) =>
    set({
      focusedCaseCode:null,
      selectedCustomerCode: code,
      selectedEmployeeCode: null,
      rightInspectorOpen: Boolean(code) && !get().presentationMode && !get().uiCollapsed,
    }),
  setFocusedCase: (caseCode, employeeCode = null, dept = null) =>
    set((s) => ({
      focusedCaseCode: caseCode,
      selectedEmployeeCode: employeeCode ?? s.selectedEmployeeCode,
      selectedCustomerCode: null,
      rightInspectorOpen: Boolean(caseCode || employeeCode) && !s.presentationMode && !s.uiCollapsed,
      ...(dept
        ? {
            cameraMode: 'ROOM' as CameraMode,
            targetDepartment: dept,
            zoomDelta: 0,
            cameraNonce: s.cameraNonce + 1,
            tourActive: false,
          }
        : {}),
    })),
  setFollowedEmployee: (code) =>
    set((s) => ({
      followedEmployeeCode: code,
      cameraMode: code ? 'FOLLOW' : 'OVERVIEW',
      cameraNonce: s.cameraNonce + 1,
    })),
  setFollowedCustomer: (code) =>
    set((s) => ({
      followedCustomerCode: code,
      cameraMode: code ? 'FOLLOW_CUSTOMER' : 'CITY_OVERVIEW',
      cameraNonce: s.cameraNonce + 1,
    })),
  setFollowedVehicle: (id) =>
    set((s) => ({
      followedVehicleId: id,
      cameraMode: id ? 'FOLLOW_VEHICLE' : 'STREET',
      cameraNonce: s.cameraNonce + 1,
    })),
  setInspectedShowroomZone: (inspectedShowroomZoneId) => set({ inspectedShowroomZoneId }),
  setCinematicCaption: (cinematicStepIndex, cinematicCaption) =>
    set({ cinematicStepIndex, cinematicCaption }),

  setLeftNavOpen: (leftNavOpen) => set({ leftNavOpen }),
  setRightInspectorOpen: (rightInspectorOpen) => set({ rightInspectorOpen }),
  setBottomLogOpen: (bottomLogOpen) => set({ bottomLogOpen }),
  nudgeZoom: (delta) => set((s) => ({ zoomDelta: delta, cameraNonce: s.cameraNonce + 1 })),
  nudgePan: (x, z) => set((s) => ({ panDelta: { x, z, nonce: s.panDelta.nonce + 1 } })),
  triggerStepTick: () => set((s) => ({ stepTickNonce: s.stepTickNonce + 1 })),

  updateCityTelemetry: (partial, miniMap) =>
    set((s) => ({
      cityStats: { ...s.cityStats, ...partial },
      miniMap: miniMap ?? s.miniMap,
    })),
}));
