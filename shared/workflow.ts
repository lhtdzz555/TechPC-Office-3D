import type { CaseStage, DepartmentId } from './types.js';

export interface StageDefinition {
  stage: CaseStage;
  label: string;
  departmentId: DepartmentId;
  nextStage: CaseStage | null;
  orderIndex: number;
  actorActionLabel: string;
}

export const WORKFLOW_STAGES: StageDefinition[] = [
  {
    stage: 'CUSTOMER_ARRIVED',
    label: 'Khách hàng đến',
    departmentId: 'ROOM_RECEPTION',
    nextStage: 'RECEPTION_CHECKIN',
    orderIndex: 1,
    actorActionLabel: 'Đón tiếp khách hàng tại sảnh',
  },
  {
    stage: 'RECEPTION_CHECKIN',
    label: 'Lễ tân tiếp nhận',
    departmentId: 'ROOM_RECEPTION',
    nextStage: 'SALES_CONSULTING',
    orderIndex: 2,
    actorActionLabel: 'Chuyển khách sang Phòng Kinh doanh',
  },
  {
    stage: 'SALES_CONSULTING',
    label: 'Kinh doanh tư vấn',
    departmentId: 'ROOM_SALES',
    nextStage: 'TECH_COMPAT_CHECK',
    orderIndex: 3,
    actorActionLabel: 'Tư vấn nhu cầu & gửi cấu hình sang Kỹ thuật',
  },
  {
    stage: 'TECH_COMPAT_CHECK',
    label: 'Kỹ thuật kiểm tra tương thích',
    departmentId: 'ROOM_TECH',
    nextStage: 'WAREHOUSE_STOCK_CHECK',
    orderIndex: 4,
    actorActionLabel: 'Kiểm tra 13 tiêu chí tương thích phần cứng',
  },
  {
    stage: 'WAREHOUSE_STOCK_CHECK',
    label: 'Kho kiểm tra & giữ linh kiện',
    departmentId: 'ROOM_WAREHOUSE',
    nextStage: 'QUOTATION_CREATED',
    orderIndex: 5,
    actorActionLabel: 'Xác nhận tồn kho & giữ hàng tạm thời',
  },
  {
    stage: 'QUOTATION_CREATED',
    label: 'Phòng báo giá lập báo giá',
    departmentId: 'ROOM_QUOTATION',
    nextStage: 'PENDING_APPROVAL',
    orderIndex: 6,
    actorActionLabel: 'Lập báo giá chi tiết theo ngân sách',
  },
  {
    stage: 'PENDING_APPROVAL',
    label: 'Chờ phê duyệt báo giá',
    departmentId: 'ROOM_DIRECTOR',
    nextStage: 'ORDER_CONFIRMED',
    orderIndex: 7,
    actorActionLabel: 'Ban giám đốc / Quản lý phê duyệt báo giá',
  },
  {
    stage: 'ORDER_CONFIRMED',
    label: 'Xác nhận đơn hàng',
    departmentId: 'ROOM_SALES',
    nextStage: 'STOCK_DISPATCHED',
    orderIndex: 8,
    actorActionLabel: 'Khách xác nhận đơn & chuyển lệnh xuất kho',
  },
  {
    stage: 'STOCK_DISPATCHED',
    label: 'Xuất kho linh kiện',
    departmentId: 'ROOM_WAREHOUSE',
    nextStage: 'ASSEMBLY_IN_PROGRESS',
    orderIndex: 9,
    actorActionLabel: 'Xuất linh kiện từ kho sang phòng Lắp ráp',
  },
  {
    stage: 'ASSEMBLY_IN_PROGRESS',
    label: 'Lắp ráp PC',
    departmentId: 'ROOM_ASSEMBLY',
    nextStage: 'QA_TESTING',
    orderIndex: 10,
    actorActionLabel: 'Lắp ráp hoàn thiện & đi dây gọn gàng',
  },
  {
    stage: 'QA_TESTING',
    label: 'Kiểm thử stress test',
    departmentId: 'ROOM_ASSEMBLY',
    nextStage: 'PAYMENT_COMPLETED',
    orderIndex: 11,
    actorActionLabel: 'Chạy benchmark & kiểm tra nhiệt độ ổn định',
  },
  {
    stage: 'PAYMENT_COMPLETED',
    label: 'Thanh toán kế toán',
    departmentId: 'ROOM_ACCOUNTING',
    nextStage: 'HANDOVER_COMPLETED',
    orderIndex: 12,
    actorActionLabel: 'Kế toán xác nhận thu tiền & xuất hóa đơn',
  },
  {
    stage: 'HANDOVER_COMPLETED',
    label: 'CSKH bàn giao máy',
    departmentId: 'ROOM_CSKH',
    nextStage: 'WARRANTY_RMA',
    orderIndex: 13,
    actorActionLabel: 'Bàn giao máy, hướng dẫn & kích hoạt bảo hành',
  },
  {
    stage: 'WARRANTY_RMA',
    label: 'Bảo hành & hậu mãi',
    departmentId: 'ROOM_WARRANTY',
    nextStage: null,
    orderIndex: 14,
    actorActionLabel: 'Tiếp nhận kiểm tra & bảo hành định kỳ',
  },
  {
    stage: 'CANCELLED',
    label: 'Đã hủy đơn',
    departmentId: 'ROOM_CSKH',
    nextStage: null,
    orderIndex: 99,
    actorActionLabel: 'Giải phóng hàng giữ & đóng hồ sơ',
  },
];

export function getStageDef(stage: CaseStage): StageDefinition {
  return WORKFLOW_STAGES.find((s) => s.stage === stage) ?? WORKFLOW_STAGES[0];
}

export function getStageLabel(stage: string, qaPassed?: boolean | number): string {
  if (stage==='QA_TESTING') return qaPassed ? 'Đã đạt QA, chờ thanh toán' : 'Kiểm thử máy (QA)';
  return WORKFLOW_STAGES.find(s=>s.stage===stage)?.label ?? 'Đang cập nhật hồ sơ';
}

export function isOpenCase(c: {stage:string}) {
  return c.stage!=='HANDOVER_COMPLETED' && c.stage!=='CANCELLED';
}

// Use one queue for 3D badges, inspector, staff and dashboard.
export function orderedCases<T extends {stage:string; id:number; priority:string; is_overdue:number}>(rows:readonly T[]) {
  return rows.filter(isOpenCase).sort((a,b)=>b.is_overdue-a.is_overdue ||
    a.priority.localeCompare(b.priority) || b.id-a.id);
}

export function countServiceCases(rows:readonly {stage:string; qa_passed?:number|boolean}[]) {
  let waiting=0, serving=0;
  for(const c of rows){
    if(!isOpenCase(c)) continue;
    if(['CUSTOMER_ARRIVED','RECEPTION_CHECKIN','PENDING_APPROVAL'].includes(c.stage) || (c.stage==='QA_TESTING' && Boolean(c.qa_passed))) waiting++;
    else serving++;
  }
  return {waiting,serving};
}

export function getDepartmentByStage(stage: CaseStage): DepartmentId {
  return getStageDef(stage).departmentId;
}
