import type {
  HolidayConfig,
  WorkScheduleSlot,
  WorkSlotCode,
  WorkingTimeConfig,
} from './types.js';

export const DEFAULT_SCHEDULE_SLOTS: WorkScheduleSlot[] = [
  { code: 'ARRIVAL', label: 'Nhân viên đến công ty', startHm: '07:30', endHm: '08:00' },
  { code: 'MORNING_STANDUP', label: 'Họp nhanh đầu ngày', startHm: '08:00', endHm: '08:15' },
  { code: 'WORK_MORNING_1', label: 'Làm việc ca sáng (Đợt 1)', startHm: '08:15', endHm: '10:00' },
  { code: 'BREAK_MORNING', label: 'Nghỉ giải lao sáng', startHm: '10:00', endHm: '10:15' },
  { code: 'WORK_MORNING_2', label: 'Làm việc ca sáng (Đợt 2)', startHm: '10:15', endHm: '12:00' },
  { code: 'LUNCH_BREAK', label: 'Nghỉ trưa', startHm: '12:00', endHm: '13:00' },
  { code: 'WORK_AFTERNOON_1', label: 'Làm việc ca chiều (Đợt 1)', startHm: '13:00', endHm: '15:30' },
  { code: 'BREAK_AFTERNOON', label: 'Nghỉ giải lao chiều', startHm: '15:30', endHm: '15:45' },
  { code: 'WORK_AFTERNOON_2', label: 'Làm việc ca chiều (Đợt 2)', startHm: '15:45', endHm: '17:15' },
  { code: 'DAILY_WRAPUP', label: 'Tổng kết, bàn giao cuối ngày', startHm: '17:15', endHm: '17:30' },
  { code: 'DEPARTURE', label: 'Tan làm', startHm: '17:30', endHm: '18:00' },
  { code: 'CLOSED_SECURITY', label: 'Đóng cửa, bảo vệ trực', startHm: '18:00', endHm: '07:30' },
];

export const DEFAULT_HOLIDAYS: HolidayConfig[] = [
  { date: '2026-01-01', name: 'Tết Dương lịch' },
  { date: '2026-04-30', name: 'Ngày Giải phóng miền Nam' },
  { date: '2026-05-01', name: 'Quốc tế Lao động' },
  { date: '2026-09-02', name: 'Quốc khánh Việt Nam' },
];

export const EMPLOYEE_LIFE_LABELS: Record<string, string> = {
  ARRIVING_COMPANY: 'Đang đến công ty',
  PARKING_VEHICLE: 'Đang gửi xe',
  CHECKING_IN: 'Đang chấm công',
  WORKING: 'Đang làm việc',
  CONSULTING_CUSTOMER: 'Đang tư vấn khách hàng',
  EXCHANGING_INFO: 'Đang trao đổi thông tin',
  MOVING: 'Đang di chuyển',
  IN_MEETING: 'Đang họp',
  ON_BREAK: 'Đang nghỉ giải lao',
  HAVING_LUNCH: 'Đang ăn trưa',
  WAITING_TASK: 'Đang chờ nhiệm vụ',
  OVERTIME: 'Đang tăng ca',
  LEAVING_WORK: 'Đang tan làm',
  ON_LEAVE: 'Nghỉ phép',
  ABSENT: 'Vắng mặt',
};

export interface IctClockSnapshot {
  isoString: string;
  dateKey: string; // YYYY-MM-DD in Asia/Ho_Chi_Minh
  monthKey: string; // YYYY-MM
  hm: string; // HH:mm
  hms: string; // HH:mm:ss
  hour: number;
  minute: number;
  second: number;
  dayOfWeek: number; // 0 = Sun .. 6 = Sat
  dayOfMonth: number;
  isWorkDay: boolean;
  holidayName: string | null;
  activeSlot: WorkScheduleSlot;
  timeOfDay3D: 'DAWN' | 'MORNING' | 'NOON' | 'AFTERNOON' | 'SUNSET' | 'EVENING' | 'NIGHT';
}

function hmToMinutes(hm: string): number {
  const [h, m] = hm.split(':').map((x) => Number(x) || 0);
  return h * 60 + m;
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function evaluateIctClock(
  dateObj: Date,
  config: Pick<WorkingTimeConfig, 'workDaysOfWeek' | 'holidays' | 'scheduleSlots'>,
): IctClockSnapshot {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
    hour12: false,
  }).formatToParts(dateObj);

  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  const year = get('year');
  const month = get('month');
  const day = get('day');
  const rawHour = Number(get('hour')) % 24;
  const minute = Number(get('minute'));
  const second = Number(get('second'));
  const hh = String(rawHour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  const ss = String(second).padStart(2, '0');

  const dateKey = `${year}-${month}-${day}`;
  const monthKey = `${year}-${month}`;
  const hm = `${hh}:${mm}`;
  const hms = `${hh}:${mm}:${ss}`;
  const dayOfWeek = WEEKDAY_MAP[get('weekday')] ?? 1;

  const holiday = config.holidays.find((h) => h.date === dateKey) ?? null;
  const isWorkDay = !holiday && config.workDaysOfWeek.includes(dayOfWeek);

  const totalMin = rawHour * 60 + minute;
  const slots = config.scheduleSlots.length > 0 ? config.scheduleSlots : DEFAULT_SCHEDULE_SLOTS;

  let activeSlot: WorkScheduleSlot = slots[slots.length - 1];
  if (!isWorkDay) {
    activeSlot = {
      code: 'CLOSED_SECURITY' as WorkSlotCode,
      label: holiday ? `Nghỉ lễ: ${holiday.name}` : 'Ngày nghỉ cuối tuần (Bảo vệ trực)',
      startHm: '00:00',
      endHm: '23:59',
    };
  } else {
    for (const s of slots) {
      const startM = hmToMinutes(s.startHm);
      const endM = hmToMinutes(s.endHm);
      if (startM <= endM) {
        if (totalMin >= startM && totalMin < endM) {
          activeSlot = s;
          break;
        }
      } else {
        // Overnight slot (e.g. 18:00 -> 07:30)
        if (totalMin >= startM || totalMin < endM) {
          activeSlot = s;
          break;
        }
      }
    }
  }

  let timeOfDay3D: IctClockSnapshot['timeOfDay3D'] = 'MORNING';
  if (totalMin >= 5 * 60 && totalMin < 7 * 60) timeOfDay3D = 'DAWN';
  else if (totalMin >= 7 * 60 && totalMin < 11 * 60 + 30) timeOfDay3D = 'MORNING';
  else if (totalMin >= 11 * 60 + 30 && totalMin < 14 * 60) timeOfDay3D = 'NOON';
  else if (totalMin >= 14 * 60 && totalMin < 17 * 60 + 15) timeOfDay3D = 'AFTERNOON';
  else if (totalMin >= 17 * 60 + 15 && totalMin < 18 * 60 + 45) timeOfDay3D = 'SUNSET';
  else if (totalMin >= 18 * 60 + 45 && totalMin < 22 * 60) timeOfDay3D = 'EVENING';
  else timeOfDay3D = 'NIGHT';

  return {
    isoString: dateObj.toISOString(),
    dateKey,
    monthKey,
    hm,
    hms,
    hour: rawHour,
    minute,
    second,
    dayOfWeek,
    dayOfMonth: Number(day),
    isWorkDay,
    holidayName: holiday?.name ?? null,
    activeSlot,
    timeOfDay3D,
  };
}
