import type {CameraMode} from '@/stores/useOffice3DStore';
import type {DepartmentId,WorkSlotCode,WorkScheduleSlot} from '@shared/types';

const stops:[WorkSlotCode,CameraMode,DepartmentId?,number?][]=[
  ['ARRIVAL','CITY_OVERVIEW',undefined,26],
  ['MORNING_STANDUP','ROOM','ROOM_MEETING',26],
  ['WORK_MORNING_1','RECEPTION',undefined,27],
  ['WORK_MORNING_2','ROOM','ROOM_SALES',18],
  ['LUNCH_BREAK','OVERVIEW',undefined,14],
  ['WORK_AFTERNOON_1','SHOWROOM',undefined,18],
  ['DAILY_WRAPUP','ROOM','ROOM_MEETING',23],
  ['DEPARTURE','PARKING',undefined,28],
];
export function dayStops(slots:WorkScheduleSlot[]){
  return stops.flatMap(([code,camera,dept,seconds])=>{
    const slot=slots.find(s=>s.code===code);
    if(!slot)return [];
    return [{hm:slot.startHm,label:slot.label,camera,dept,seconds:seconds??18}];
  });
}

