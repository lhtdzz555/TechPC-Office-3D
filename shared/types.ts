export type AppMode = 'SIMULATION' | 'LIVE';

export type UserRole =
  | 'ADMIN'
  | 'DIRECTOR'
  | 'VICE_DIRECTOR'
  | 'SALES'
  | 'TECH'
  | 'WAREHOUSE'
  | 'ACCOUNTING'
  | 'HR'
  | 'CSKH';

export type DepartmentId =
  | 'ROOM_RECEPTION'
  | 'ROOM_SHOWROOM'
  | 'ROOM_SALES'
  | 'ROOM_CSKH'
  | 'ROOM_QUOTATION'
  | 'ROOM_ACCOUNTING'
  | 'ROOM_HR'
  | 'ROOM_DIRECTOR'
  | 'ROOM_VICE_DIRECTOR'
  | 'ROOM_MEETING'
  | 'ROOM_TECH'
  | 'ROOM_WAREHOUSE'
  | 'ROOM_ASSEMBLY'
  | 'ROOM_WARRANTY'
  | 'ROOM_LOUNGE'
  | 'ROOM_PANTRY';

export type CharacterAnimState =
  | 'Idle'
  | 'Walk'
  | 'Sit'
  | 'Work'
  | 'Talk'
  | 'Carry'
  | 'Interact';

export type CaseStage =
  | 'CUSTOMER_ARRIVED'
  | 'RECEPTION_CHECKIN'
  | 'SALES_CONSULTING'
  | 'TECH_COMPAT_CHECK'
  | 'WAREHOUSE_STOCK_CHECK'
  | 'QUOTATION_CREATED'
  | 'PENDING_APPROVAL'
  | 'ORDER_CONFIRMED'
  | 'STOCK_DISPATCHED'
  | 'ASSEMBLY_IN_PROGRESS'
  | 'QA_TESTING'
  | 'PAYMENT_COMPLETED'
  | 'HANDOVER_COMPLETED'
  | 'WARRANTY_RMA'
  | 'CANCELLED';

export type ComponentCategory =
  | 'CPU'
  | 'GPU'
  | 'MAINBOARD'
  | 'RAM'
  | 'SSD'
  | 'HDD'
  | 'PSU'
  | 'CASE'
  | 'AIR_COOLER'
  | 'LIQUID_COOLER'
  | 'FAN'
  | 'MONITOR'
  | 'PERIPHERAL';

export type PcSegment =
  | 'GAMING'
  | 'OFFICE'
  | 'PROGRAMMING'
  | 'GRAPHICS_BLENDER'
  | 'VIDEO_EDITING'
  | 'AI_WORKSTATION'
  | 'STREAMER'
  | 'UPGRADE';

export interface Department {
  id: DepartmentId;
  code: string;
  name: string;
  shortLabel: string;
  headEmployeeCode?: string;
  floorZone: string;
  capacity: number;
  status: 'ACTIVE' | 'BUSY' | 'IDLE';
}

export interface EmployeeAppearance {
  skinTone: string;
  hairColor: string;
  hairStyle: 'short' | 'parted' | 'bob' | 'bun';
  outfitTop: string;
  outfitBottom: string;
  tieOrAccent?: string;
  glasses?: boolean;
}

export interface Employee {
  id: number;
  code: string;
  fullName: string;
  gender: 'Nam' | 'Nữ';
  roleTitle: string;
  rbacRole: UserRole;
  departmentId: DepartmentId;
  departmentName?: string;
  seatX: number;
  seatY: number;
  seatZ: number;
  seatRotY: number;
  appearance: EmployeeAppearance;
  baseSalary: number;
  allowance: number;
  kpiScore: number;
  currentTask: string;
  activityState: CharacterAnimState;
  status: 'ACTIVE' | 'BUSY' | 'IDLE' | 'ON_LEAVE' | 'ABSENT';
  workHistory: string[];
}

export interface CustomerProfile {
  id: number;
  code: string;
  fullName: string;
  phone: string;
  email: string;
  segment: PcSegment;
  requirement: string;
  budget: number;
  tier: 'STANDARD' | 'VIP' | 'ENTERPRISE';
  appearance: EmployeeAppearance;
  status: 'ACTIVE' | 'WAITING' | 'IN_CONSULTATION' | 'COMPLETED' | 'WARRANTY';
  notes: string;
}

export interface ComponentSpecs {
  socket?: string;
  chipset?: string;
  biosNote?: string;
  biosMinVersion?: string;
  ramType?: 'DDR4' | 'DDR5';
  ramCapacityGb?: number;
  ramSpeedMhz?: number;
  formFactor?: 'ATX' | 'mATX' | 'ITX' | 'E-ATX';
  supportedFormFactors?: Array<'ATX' | 'mATX' | 'ITX' | 'E-ATX'>;
  gpuLengthMm?: number;
  maxGpuLengthMm?: number;
  tdpWatts?: number;
  recommendedPsuWatts?: number;
  psuWattage?: number;
  powerConnectors?: string;
  requiredPowerConnectors?: string;
  coolerType?: 'AIR' | 'AIO';
  coolerHeightMm?: number;
  maxCoolerHeightMm?: number;
  radiatorSizeMm?: number;
  supportedRadiatorsMm?: number[];
  m2Slots?: number;
  sataPorts?: number;
  storageInterface?: 'NVME_GEN4' | 'NVME_GEN5' | 'SATA';
  isVerified?: boolean;
}

export interface PcComponent {
  id: number;
  sku: string;
  name: string;
  category: ComponentCategory;
  brand: string;
  model: string;
  imageUrl: string;
  specs: ComponentSpecs;
  costPrice: number;
  sellPrice: number;
  stockQty: number;
  reservedQty: number;
  minStock: number;
  warrantyMonths: number;
  supplierId: number;
  supplierName?: string;
  priceNote: string;
  recommendedSegments: PcSegment[];
}

export interface Supplier {
  id: number;
  code: string;
  name: string;
  contactName: string;
  phone: string;
  email: string;
  address: string;
  rating: number;
}

export interface CaseConfigItem {
  componentId: number;
  sku: string;
  name: string;
  category: ComponentCategory;
  qty: number;
  unitPrice: number;
  costPrice: number;
}

export interface BusinessCase {
  id: number;
  code: string;
  title: string;
  customerId: number;
  customerName?: string;
  customerBudget: number;
  segment: PcSegment;
  requirement: string;
  stage: CaseStage;
  departmentId: DepartmentId;
  assignedEmployeeCode: string;
  assignedEmployeeName?: string;
  priority: 'P0' | 'P1' | 'P2' | 'P3';
  deadline: string;
  configItems: CaseConfigItem[];
  compatibilityStatus: 'PASS' | 'WARN' | 'FAIL' | 'NEEDS_TECH_REVIEW';
  compatibilitySummary: string;
  qaPassed: boolean;
  isOverdue: boolean;
  scenarioCode?: string;
  handoverHistory: Array<{
    timestamp: string;
    fromStage: CaseStage | 'INIT';
    toStage: CaseStage;
    departmentId: DepartmentId;
    actorCode: string;
    note: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface QuotationItemSnapshot {
  componentId: number;
  sku: string;
  name: string;
  category: ComponentCategory;
  qty: number;
  snapshotUnitPrice: number;
  snapshotCostPrice: number;
}

export interface Quotation {
  id: number;
  code: string;
  version: number;
  caseId: number;
  caseCode?: string;
  customerId: number;
  customerName?: string;
  customerBudget: number;
  items: QuotationItemSnapshot[];
  subtotal: number;
  discountAmount: number;
  serviceFee: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  estimatedProfit: number;
  withinBudget: boolean;
  status: 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'ISSUED' | 'CONVERTED' | 'REJECTED';
  createdBy: string;
  approvedBy?: string;
  issuedAt?: string;
  createdAt: string;
  note: string;
}

export interface OrderRecord {
  salesOwner?:string;
  readyToCollect?:boolean;
  id: number;
  code: string;
  quotationId: number;
  quotationCode?: string;
  caseId: number;
  caseCode?: string;
  customerId: number;
  customerName?: string;
  totalAmount: number;
  paidAmount: number;
  paymentStatus: 'UNPAID' | 'PARTIAL' | 'PAID' | 'REFUNDED';
  fulfillmentStatus:
    | 'CONFIRMED'
    | 'STOCK_DISPATCHED'
    | 'ASSEMBLING'
    | 'QA_TESTING'
    | 'READY_HANDOVER'
    | 'COMPLETED'
    | 'WARRANTY'
    | 'CANCELLED';
  warrantyUntil?: string;
  createdAt: string;
}

export interface InventoryTransaction {
  id: number;
  componentId: number;
  sku: string;
  componentName: string;
  txType: 'INBOUND' | 'OUTBOUND' | 'RESERVE' | 'RELEASE' | 'ADJUST' | 'AUDIT';
  qtyDelta: number;
  stockBefore: number;
  stockAfter: number;
  reservedAfter: number;
  referenceCode: string;
  actorCode: string;
  note: string;
  createdAt: string;
}

export interface AttendanceRecord {
  id: number;
  employeeId: number;
  employeeCode: string;
  employeeName?: string;
  month: string; // YYYY-MM
  workDays: number;
  standardDays: number;
  leaveDays: number;
  absentDays: number;
  overtimeHours: number;
  shiftType: 'HC' | 'CA_SANG' | 'CA_CHIEU';
}

export interface PayrollRecord {
  id: number;
  month: string;
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  departmentId: DepartmentId;
  roleTitle: string;
  baseSalary: number;
  workDays: number;
  standardDays: number;
  proratedSalary: number;
  allowance: number;
  kpiBonus: number;
  commission: number;
  overtimePay: number;
  deductions: number;
  netSalary: number;
  status: 'DRAFT' | 'HR_REVIEWED' | 'APPROVED' | 'PAID';
  approvedBy?: string;
  paidAt?: string;
  paymentVoucher?: string;
}

export type ClockSpeedMultiplier = 1 | 2 | 5 | 10 | 30 | 60;

export type WorkSlotCode =
  | 'ARRIVAL'
  | 'MORNING_STANDUP'
  | 'WORK_MORNING_1'
  | 'BREAK_MORNING'
  | 'WORK_MORNING_2'
  | 'LUNCH_BREAK'
  | 'WORK_AFTERNOON_1'
  | 'BREAK_AFTERNOON'
  | 'WORK_AFTERNOON_2'
  | 'DAILY_WRAPUP'
  | 'DEPARTURE'
  | 'CLOSED_SECURITY';

export interface WorkScheduleSlot {
  code: WorkSlotCode;
  label: string;
  startHm: string; // HH:mm
  endHm: string;   // HH:mm
}

export interface HolidayConfig {
  date: string; // YYYY-MM-DD
  name: string;
}

export interface WorkingTimeConfig {
  clockMode: 'SIMULATED' | 'REALTIME';
  virtualIsoTime: string;
  speedMultiplier: ClockSpeedMultiplier;
  isPaused: boolean;
  workDaysOfWeek: number[]; // 0 = Sun .. 6 = Sat
  holidays: HolidayConfig[];
  scheduleSlots: WorkScheduleSlot[];
  payrollCutoffDay: number;
  payrollPayDay: number;
  updatedAt: string;
}

export type EmployeeLifeState =
  | 'ARRIVING_COMPANY'
  | 'PARKING_VEHICLE'
  | 'CHECKING_IN'
  | 'WORKING'
  | 'CONSULTING_CUSTOMER'
  | 'EXCHANGING_INFO'
  | 'MOVING'
  | 'IN_MEETING'
  | 'ON_BREAK'
  | 'HAVING_LUNCH'
  | 'WAITING_TASK'
  | 'OVERTIME'
  | 'LEAVING_WORK'
  | 'ON_LEAVE'
  | 'ABSENT';

export type MeetingType =
  | 'DAILY_STANDUP'
  | 'EOD_WRAPUP'
  | 'SALES_REVIEW'
  | 'INVENTORY_REVIEW'
  | 'CUSTOMER_COMPLAINT'
  | 'TECH_INCIDENT'
  | 'HR_PAYROLL'
  | 'STRATEGY'
  | 'EMERGENCY';

export interface MeetingActionItem {
  completedAt?:string;
  completedBy?:string;
  assigneeCode: string;
  assigneeName: string;
  departmentId: DepartmentId;
  taskTitle: string;
  deadline: string;
}

export interface EnterpriseMeeting {
  id: number;
  code: string;
  meetingType: MeetingType;
  severity: 'P0' | 'P1' | 'P2' | 'P3';
  title: string;
  agenda: string;
  eventId?: number | null;
  chairCode: string;
  attendeeCodes: string[];
  departmentIds: DepartmentId[];
  status: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED';
  minutesSummary: string;
  actionItems: MeetingActionItem[];
  startedAt?: string | null;
  endedAt?: string | null;
  createdAt: string;
}

export interface EnterpriseEventRecord {
  id: number;
  eventKey: string;
  eventType: string;
  severity: 'P0' | 'P1' | 'P2' | 'P3';
  title: string;
  description: string;
  sourceRef?: string | null;
  status: 'OPEN' | 'IN_MEETING' | 'RESOLVED';
  detectedAt: string;
  resolvedAt?: string | null;
}

export interface DailyAttendanceLog {
  id: number;
  employeeId: number;
  employeeCode: string;
  employeeName?: string;
  departmentName?: string;
  workDate: string;
  checkInTime: string | null;
  checkOutTime: string | null;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  overtimeHours: number;
  status: 'PRESENT' | 'LATE' | 'ON_LEAVE' | 'ABSENT' | 'OVERTIME';
  source: 'AUTO_CLOCK' | 'MANUAL_HR';
  note: string;
}

export interface SalaryAdjustmentRecord {
  id: number;
  employeeCode: string;
  employeeName?: string;
  oldBaseSalary: number;
  newBaseSalary: number;
  oldAllowance: number;
  newAllowance: number;
  reason: string;
  adjustedBy: string;
  createdAt: string;
}

export interface ScenarioTemplate {
  code: string;
  name: string;
  description: string;
  category: 'CORE' | 'EXCEPTION';
  segment: PcSegment;
  defaultBudget: number;
  targetDepartment: DepartmentId;
  suggestedStage: CaseStage;
}

export interface AuthUser {
  id: number;
  username: string;
  employeeCode: string;
  fullName: string;
  role: UserRole;
  departmentId: DepartmentId;
}

export interface AuditLogEntry {
  id: number;
  actorUsername: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string;
  details: string;
  ipAddress: string;
  createdAt: string;
}
