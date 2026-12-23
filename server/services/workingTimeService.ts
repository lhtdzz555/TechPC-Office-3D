import type { DatabaseSync } from 'node:sqlite';
import type {
  AppMode,
  ClockSpeedMultiplier,
  HolidayConfig,
  WorkScheduleSlot,
  WorkingTimeConfig,
} from '../../shared/types.js';
import {
  DEFAULT_HOLIDAYS,
  DEFAULT_SCHEDULE_SLOTS,
  evaluateIctClock,
  type IctClockSnapshot,
} from '../../shared/workingTime.js';
import { writeActivityLog } from '../middleware/audit.js';
import { sseHub } from './sseHub.js';

const VALID_SPEEDS: ClockSpeedMultiplier[] = [1, 2, 5, 10, 30, 60];

interface RawClockRow {
  clock_mode: 'SIMULATED' | 'REALTIME';
  virtual_iso_time: string;
  last_anchor_real_ms: number;
  speed_multiplier: number;
  is_paused: number;
  work_days_json: string;
  holidays_json: string;
  schedule_slots_json: string;
  payroll_cutoff_day: number;
  payroll_pay_day: number;
  updated_at: string;
}

// Keep the flag used by the office, alerts, reports and voice on the same clock.
export function refreshDeadlines(db:DatabaseSync,mode:AppMode){
  const {clock}=getWorkingTimeState(db,mode);
  const result=db.prepare(`UPDATE cases SET is_overdue =
    (stage NOT IN ('HANDOVER_COMPLETED','CANCELLED') AND julianday(deadline)<julianday(?))
    WHERE julianday(deadline) IS NOT NULL AND is_overdue !=
    (stage NOT IN ('HANDOVER_COMPLETED','CANCELLED') AND julianday(deadline)<julianday(?))`)
    .run(clock.isoString,clock.isoString);
  if(result.changes)sseHub.emit(mode,'CASE_UPDATED',{deadlines:true});
  return clock;
}

export function getWorkingTimeState(
  db: DatabaseSync,
  mode: AppMode,
): { config: WorkingTimeConfig; clock: IctClockSnapshot } {
  const row = db.prepare('SELECT * FROM work_time_config WHERE id = 1').get() as unknown as RawClockRow;

  const speed = (VALID_SPEEDS.includes(row.speed_multiplier as ClockSpeedMultiplier)
    ? row.speed_multiplier
    : 1) as ClockSpeedMultiplier;

  const isPaused = mode==='SIMULATION' && row.clock_mode==='SIMULATED' && Boolean(row.is_paused);
  // LIVE mode defaults to REALTIME clock unless explicitly overridden
  const effectiveClockMode = mode === 'LIVE' ? 'REALTIME' : row.clock_mode;

  let currentVirtualDate: Date;
  if (effectiveClockMode === 'REALTIME') {
    currentVirtualDate = new Date();
  } else {
    const anchorVirtualMs = new Date(row.virtual_iso_time).getTime();
    const nowRealMs = Date.now();
    const elapsedRealMs = isPaused ? 0 : Math.max(0, nowRealMs - Number(row.last_anchor_real_ms));
    const currentMs = anchorVirtualMs + elapsedRealMs * speed;
    currentVirtualDate = new Date(currentMs);

    // Periodically checkpoint virtual time into SQLite so reloads restore exact simulation time
    if (!isPaused && elapsedRealMs > 4000) {
      db.prepare('UPDATE work_time_config SET virtual_iso_time = ?, last_anchor_real_ms = ? WHERE id = 1').run(
        currentVirtualDate.toISOString(),
        nowRealMs,
      );
    }
  }

  const workDaysOfWeek = JSON.parse(row.work_days_json || '[1,2,3,4,5,6]') as number[];
  const holidays = JSON.parse(row.holidays_json || JSON.stringify(DEFAULT_HOLIDAYS)) as HolidayConfig[];
  const scheduleSlots = JSON.parse(
    row.schedule_slots_json || JSON.stringify(DEFAULT_SCHEDULE_SLOTS),
  ) as WorkScheduleSlot[];

  const config: WorkingTimeConfig = {
    clockMode: effectiveClockMode,
    virtualIsoTime: currentVirtualDate.toISOString(),
    speedMultiplier: effectiveClockMode==='REALTIME'?1:speed,
    isPaused,
    workDaysOfWeek,
    holidays,
    scheduleSlots,
    payrollCutoffDay: Number(row.payroll_cutoff_day || 28),
    payrollPayDay: Number(row.payroll_pay_day || 5),
    updatedAt: row.updated_at,
  };

  const clock = evaluateIctClock(currentVirtualDate, config);
  return { config, clock };
}

export function updateWorkingTimeConfig(
  db: DatabaseSync,
  mode: AppMode,
  params: {
    clockMode?: 'SIMULATED' | 'REALTIME';
    speedMultiplier?: ClockSpeedMultiplier;
    isPaused?: boolean;
    jumpToIsoOrHm?: string; // Either full ISO or "HH:mm" or "+1d 08:00"
    workDaysOfWeek?: number[];
    holidays?: HolidayConfig[];
    scheduleSlots?: WorkScheduleSlot[];
    payrollCutoffDay?: number;
    payrollPayDay?: number;
    actorCode?: string;
  },
) {
  const current = getWorkingTimeState(db, mode);
  let nextDate = new Date(current.config.virtualIsoTime);

  if (params.jumpToIsoOrHm) {
    const raw = params.jumpToIsoOrHm.trim();
    if (/^\+1d\s+(\d{1,2}):(\d{2})$/i.test(raw)) {
      const m = raw.match(/^\+1d\s+(\d{1,2}):(\d{2})$/i)!;
      const nextDayDate = new Date(nextDate.getTime() + 24 * 3600_000);
      const snap = evaluateIctClock(nextDayDate, current.config);
      const hh = String(Number(m[1])).padStart(2, '0');
      const mm = String(Number(m[2])).padStart(2, '0');
      nextDate = new Date(`${snap.dateKey}T${hh}:${mm}:00+07:00`);
    } else if (/^(\d{1,2}):(\d{2})$/.test(raw)) {
      const [, h, m] = raw.match(/^(\d{1,2}):(\d{2})$/)!;
      const hh = String(Math.min(23, Number(h))).padStart(2, '0');
      const mm = String(Math.min(59, Number(m))).padStart(2, '0');
      nextDate = new Date(`${current.clock.dateKey}T${hh}:${mm}:00+07:00`);
    } else {
      const parsed = new Date(raw);
      if (!Number.isNaN(parsed.getTime())) {
        nextDate = parsed;
      }
    }
  }

  const nextClockMode = mode==='LIVE'?'REALTIME':params.clockMode ??
    (params.isPaused || params.jumpToIsoOrHm ? 'SIMULATED' : current.config.clockMode);
  const nextSpeed =
    params.speedMultiplier && VALID_SPEEDS.includes(params.speedMultiplier)
      ? params.speedMultiplier
      : current.config.speedMultiplier;
  const nextPaused = nextClockMode==='SIMULATED' && (params.isPaused ?? current.config.isPaused);
  const nextWorkDays = params.workDaysOfWeek ?? current.config.workDaysOfWeek;
  const nextHolidays = params.holidays ?? current.config.holidays;
  const nextSlots = params.scheduleSlots ?? current.config.scheduleSlots;
  const nextCutoff = params.payrollCutoffDay
    ? Math.max(1, Math.min(31, params.payrollCutoffDay))
    : current.config.payrollCutoffDay;
  const nextPayDay = params.payrollPayDay
    ? Math.max(1, Math.min(31, params.payrollPayDay))
    : current.config.payrollPayDay;

  const nowIso = new Date(Math.max(Date.now(),(Date.parse(current.config.updatedAt)||0)+1)).toISOString();

  db.prepare(`
    UPDATE work_time_config
    SET clock_mode = ?, virtual_iso_time = ?, last_anchor_real_ms = ?, speed_multiplier = ?,
        is_paused = ?, work_days_json = ?, holidays_json = ?, schedule_slots_json = ?,
        payroll_cutoff_day = ?, payroll_pay_day = ?, updated_at = ?
    WHERE id = 1
  `).run(
    nextClockMode,
    nextDate.toISOString(),
    Date.now(),
    nextSpeed,
    nextPaused ? 1 : 0,
    JSON.stringify(nextWorkDays),
    JSON.stringify(nextHolidays),
    JSON.stringify(nextSlots),
    nextCutoff,
    nextPayDay,
    nowIso,
  );

  const updated = getWorkingTimeState(db, mode);
  if (params.jumpToIsoOrHm) {
    writeActivityLog(
      db,
      mode,
      params.actorCode ?? 'NV-001',
      'ROOM_DIRECTOR',
      null,
      `Đồng hồ vận hành chuyển tới ${updated.clock.dateKey} ${updated.clock.hm} (${updated.clock.activeSlot.label})`,
      'INFO',
    );
  }
  sseHub.emit(mode, 'WORK_TIME_UPDATED', updated);
  return updated;
}

export function saveSimulationSnapshot(db: DatabaseSync, snapshot: Record<string, unknown>) {
  db.prepare(`
    INSERT INTO simulation_snapshots (id, snapshot_json, updated_at)
    VALUES (1, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      snapshot_json = excluded.snapshot_json,
      updated_at = excluded.updated_at
  `).run(JSON.stringify(snapshot), new Date().toISOString());
}

export function loadSimulationSnapshot(db: DatabaseSync): Record<string, unknown> | null {
  const row = db.prepare('SELECT snapshot_json FROM simulation_snapshots WHERE id = 1').get() as
    | { snapshot_json: string }
    | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.snapshot_json) as Record<string, unknown>;
  } catch {
    return null;
  }
}
