import type { DepartmentId, Employee, EmployeeLifeState } from '@shared/types';
import { EMPLOYEE_LIFE_LABELS } from '@shared/workingTime';
import { stations } from '@shared/officeStations';
import { ROOM_SPECS } from '../config/officeLayout';
import type { Body } from './crowd';

export function alignStation(e: Employee): Employee {
  const place = stations[e.code];
  return place?.departmentId === e.departmentId ? {...e,...place} : e;
}

export interface StaffPosition {
  location: string;
  activity: string;
  atPost: boolean;
  warning: boolean;
  visible: boolean;
}

export function inspectPosition(e: Employee, b?: Body & {
  goalKind?: string; lifeState?: EmployeeLifeState; stalled?: number; anim?: string;
}): StaffPosition {
  if (!b || b.visible === false) return {location:'Ngoài văn phòng',
    activity:e.status==='ON_LEAVE' ? 'Nghỉ phép' : e.status==='ABSENT'?'Vắng mặt':'Ngoài ca',atPost:false,warning:false,visible:false};
  const room = ROOM_SPECS.find(r=>b.x>=r.xMin && b.x<=r.xMax && b.z>=r.zMin && b.z<=r.zMax);
  const atDesk = Math.hypot(b.x-e.seatX,b.z-e.seatZ)<0.08;
  const standing = ['ROOM_SHOWROOM','ROOM_WAREHOUSE'].includes(e.departmentId);
  const atPost = atDesk && room?.id===e.departmentId && !b.waypoints.length && b.goalKind==='DESK'
    && (standing || b.anim==='Work' || b.anim==='Talk' || b.anim==='Interact');
  const warning = (b.stalled??0)>8 || (!b.waypoints.length &&
    ((b.goalKind==='DESK' && !atDesk) || (b.goalKind==='MEETING' && room?.id!=='ROOM_MEETING')));
  const activity=warning ? 'Cần kiểm tra' : atPost ? (standing ? 'Đúng vị trí' : 'Tại bàn') :
    b.waypoints.length ? 'Đang di chuyển' : b.lifeState ? EMPLOYEE_LIFE_LABELS[b.lifeState] : 'Đang chờ';
  return {location:room?.shortLabel ?? (b.z>14 || Math.abs(b.x)>22 ? 'Ngoài tòa nhà':'Hành lang'),
    activity,atPost,warning,visible:true};
}

export function serviceArea(stage:string,qaPassed=false): DepartmentId {
  switch(stage) {
    case 'CUSTOMER_ARRIVED': case 'RECEPTION_CHECKIN': return 'ROOM_RECEPTION';
    case 'SALES_CONSULTING': case 'ORDER_CONFIRMED': return 'ROOM_SALES';
    case 'QUOTATION_CREATED': case 'PENDING_APPROVAL': return 'ROOM_QUOTATION';
    case 'QA_TESTING': return qaPassed ? 'ROOM_ACCOUNTING' : 'ROOM_RECEPTION';
    case 'PAYMENT_COMPLETED': case 'HANDOVER_COMPLETED': return 'ROOM_CSKH';
    case 'WARRANTY_RMA': return 'ROOM_WARRANTY';
    default: return 'ROOM_RECEPTION';
  }
}
