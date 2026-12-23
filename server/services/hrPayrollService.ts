import {commissionByEmployee} from './salesLedger.js';
import {evaluateIctClock} from '../../shared/workingTime.js';
import type { DatabaseSync } from 'node:sqlite';
import type {
  AppMode,
  AttendanceRecord,
  AuthUser,
  DailyAttendanceLog,
  DepartmentId,
  Employee,
  EmployeeAppearance,
  PayrollRecord,
  SalaryAdjustmentRecord,
} from '../../shared/types.js';
import { calculateEmployeePayroll } from '../../shared/payroll.js';
import { hasPermission } from '../../shared/rbac.js';
import { afterCommit, withTransaction } from '../db/connection.js';
import { writeActivityLog } from '../middleware/audit.js';
import { getWorkingTimeState } from './workingTimeService.js';
import { sseHub } from './sseHub.js';

const isolatedDatabases=new WeakSet<DatabaseSync>();
export function suppressPayoutDelivery(db:DatabaseSync){isolatedDatabases.add(db);}

export function listEmployees(db: DatabaseSync): Employee[] {
  const rows = db
    .prepare(`
      SELECT e.*, d.name as dept_name
      FROM employees e
      LEFT JOIN departments d ON d.id = e.department_id
      ORDER BY e.id ASC
    `)
    .all() as Array<Record<string, unknown>>;

  return rows.map((e) => ({
    id: Number(e.id),
    code: String(e.code),
    fullName: String(e.full_name),
    gender: e.gender as 'Nam' | 'Nữ',
    roleTitle: String(e.role_title),
    rbacRole: e.rbac_role as Employee['rbacRole'],
    departmentId: e.department_id as DepartmentId,
    departmentName: e.dept_name ? String(e.dept_name) : String(e.department_id),
    seatX: Number(e.seat_x),
    seatY: Number(e.seat_y),
    seatZ: Number(e.seat_z),
    seatRotY: Number(e.seat_rot_y),
    appearance: JSON.parse(String(e.appearance_json)) as EmployeeAppearance,
    baseSalary: Number(e.base_salary),
    allowance: Number(e.allowance),
    kpiScore: Number(e.kpi_score),
    currentTask: String(e.current_task),
    activityState: e.activity_state as Employee['activityState'],
    status: e.status as Employee['status'],
    workHistory: JSON.parse(String(e.work_history_json || '[]')) as string[],
  }));
}

export function payrollRefresh(db:DatabaseSync,month:string){
  const r=db.prepare('SELECT logs_dirty,amounts_dirty FROM payroll_refresh WHERE month=?').get(month);
  return {needsAttendance:!!r?.logs_dirty,needsPayroll:!!r?.amounts_dirty};
}

function checkFresh(db:DatabaseSync,month:string,calculating=false,mode?:AppMode){
  if(!calculating && mode==='LIVE'){
    const ids=listAttendance(db,month,mode).map(a=>a.employeeId);
    if(db.prepare('SELECT 1 FROM payroll_records WHERE month=? AND employee_id NOT IN (SELECT value FROM json_each(?))').get(month,JSON.stringify(ids)))
      throw Error('Bảng lương có nhân viên thiếu dữ liệu công. Hãy tổng hợp và tính lại.');
  }
  const state=payrollRefresh(db,month);
  if(state.needsAttendance)throw Error('Nhật ký đã thay đổi. Hãy tổng hợp lại công tháng trước khi tính lương.');
  if(!calculating && state.needsPayroll)throw Error('Dữ liệu đã thay đổi. Hãy tính lại lương và duyệt lại trước khi chi.');
}

function assertPayrollMonthNotPaid(db: DatabaseSync, month: string) {
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))throw Error('Kỳ lương không hợp lệ.');
  const paidRow = db
    .prepare("SELECT COUNT(*) as c FROM payroll_records WHERE month = ? AND status = 'PAID'")
    .get(month) as { c: number };
  if (paidRow.c > 0) {
    throw new Error(
      `Kỳ lương tháng ${month} đã được thanh toán (PAID), hệ thống khóa chỉnh sửa chấm công và số tiền.`,
    );
  }
}

export function ensureSimulationDailyAttendance(db: DatabaseSync, mode: AppMode, workDate: string) {
  if (mode !== 'SIMULATION') return;
  const {config,clock}=getWorkingTimeState(db,mode);
  if(workDate>clock.dateKey || !evaluateIctClock(new Date(workDate+'T12:00:00+07:00'),config).isWorkDay)return;
  const existing = (
    db.prepare('SELECT COUNT(*) as c FROM daily_attendance_logs WHERE work_date = ?').get(workDate) as {
      c: number;
    }
  ).c;
  if (existing >= Number(db.prepare('SELECT COUNT(*) AS n FROM employees').get()!.n)) return;
  if(db.prepare("SELECT 1 FROM payroll_records WHERE month=? AND status='PAID'").get(workDate.slice(0,7)))return;

  const employees = listEmployees(db);
  withTransaction(db, () => {
    employees.forEach((emp, idx) => {
      // Deterministic realistic simulation attendance: two late arrivals, approved absences from the roster
      let checkIn: string | null = `07:${String(38 + (idx % 20)).padStart(2, '0')}`;
      let checkOut: string | null = '17:35';
      let lateMinutes = 0;
      let overtimeHours = idx % 7 === 0 ? 1.5 : 0;
      let status: DailyAttendanceLog['status'] = overtimeHours > 0 ? 'OVERTIME' : 'PRESENT';
      let note = 'Chấm công tự động qua cửa từ TechPC';

      if (emp.status==='ON_LEAVE' || emp.status==='ABSENT') {
        checkIn = null;
        checkOut = null;
        overtimeHours = 0;
        status=emp.status;
        note=emp.status==='ON_LEAVE'?'Nghỉ phép đã duyệt':'Vắng mặt';
      } else if (emp.code === 'NV-010') {
        checkIn = '08:14';
        lateMinutes = 14;
        status = 'LATE';
        note = 'Đi muộn 14 phút do ùn tắc giao thông';
      } else if (emp.code === 'NV-025') {
        checkIn = '08:21';
        lateMinutes = 21;
        status = 'LATE';
        note = 'Đi muộn 21 phút';

      }

      db.prepare(`
        INSERT OR IGNORE INTO daily_attendance_logs (
          employee_id, employee_code, work_date, check_in_time, check_out_time,
          late_minutes, early_leave_minutes, overtime_hours, status, source, note
        ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, 'AUTO_CLOCK', ?)
      `).run(emp.id, emp.code, workDate, checkIn, checkOut, lateMinutes, overtimeHours, status, note);
    });
    db.prepare(`INSERT INTO payroll_refresh(month,logs_dirty)
      SELECT DISTINCT month,1 FROM payroll_records WHERE month=? AND status!='PAID'
      ON CONFLICT(month) DO UPDATE SET logs_dirty=1`).run(workDate.slice(0,7));
  });
}

// A roster exception is scoped to the work date. Preserve the permanent employee record.
export function shiftExceptions(db:DatabaseSync,mode:AppMode){
  const {clock}=getWorkingTimeState(db,mode);
  ensureSimulationDailyAttendance(db,mode,clock.dateKey);
  const rows=db.prepare(`SELECT e.code,CASE WHEN e.status IN ('ON_LEAVE','ABSENT') THEN e.status ELSE a.status END AS state
    FROM employees e LEFT JOIN daily_attendance_logs a ON a.employee_code=e.code AND a.work_date=?
      AND (a.source!='AUTO_CLOCK' OR ?)
    WHERE e.status IN ('ON_LEAVE','ABSENT') OR a.status IN ('ON_LEAVE','ABSENT')`).all(clock.dateKey,Number(clock.isWorkDay || mode==='LIVE'));
  return new Map(rows.map(r=>[String(r.code),r.state as 'ON_LEAVE'|'ABSENT']));
}

export function listDailyAttendance(
  db: DatabaseSync,
  mode: AppMode,
  workDate?: string,
): DailyAttendanceLog[] {
  const {config,clock}=getWorkingTimeState(db,mode);
  const dateKey = workDate || clock.dateKey;
  const workDay=mode==='LIVE'||evaluateIctClock(new Date(dateKey+'T12:00:00+07:00'),config).isWorkDay;
  ensureSimulationDailyAttendance(db, mode, dateKey);

  const rows = db
    .prepare(`
      SELECT l.*, e.full_name, d.short_label as dept_name
      FROM daily_attendance_logs l
      JOIN employees e ON e.id = l.employee_id
      LEFT JOIN departments d ON d.id = e.department_id
      WHERE l.work_date = ?
      ORDER BY l.late_minutes DESC, e.id ASC
    `)
    .all(dateKey) as Array<Record<string, unknown>>;

  return rows.filter(r=>mode==='LIVE'||r.source!=='AUTO_CLOCK'||(workDay && dateKey<=clock.dateKey &&
    (dateKey<clock.dateKey||!r.check_in_time||String(r.check_in_time)<=clock.hm))).map((r) => ({
    id: Number(r.id),
    employeeId: Number(r.employee_id),
    employeeCode: String(r.employee_code),
    employeeName: String(r.full_name),
    departmentName: r.dept_name ? String(r.dept_name) : '',
    workDate: String(r.work_date),
    checkInTime: r.check_in_time ? String(r.check_in_time) : null,
    checkOutTime: r.check_out_time && !(mode==='SIMULATION'&&r.source==='AUTO_CLOCK'&&dateKey===clock.dateKey&&String(r.check_out_time)>clock.hm) ? String(r.check_out_time) : null,
    lateMinutes: Number(r.late_minutes),
    earlyLeaveMinutes: Number(r.early_leave_minutes),
    overtimeHours: Number(r.overtime_hours),
    status: r.status as DailyAttendanceLog['status'],
    source: r.source as DailyAttendanceLog['source'],
    note: String(r.note || ''),
  }));
}

export function recordEmployeeClockEvent(
  db: DatabaseSync,
  mode: AppMode,
  params: {
    employeeCode: string;
    workDate?: string;
    checkInTime?: string;
    checkOutTime?: string;
    overtimeHours?: number;
    status?: DailyAttendanceLog['status'];
    note?: string;
  },
) {
  const emp = db
    .prepare('SELECT id, code, full_name FROM employees WHERE code = ?')
    .get(params.employeeCode) as { id: number; code: string; full_name: string } | undefined;
  if (!emp) throw new Error(`Không tìm thấy nhân viên ${params.employeeCode}.`);

  const {clock,config}=getWorkingTimeState(db,mode);
  const workDate=params.workDate||clock.dateKey;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(workDate)||!Number.isFinite(Date.parse(workDate))||
    new Date(workDate).toISOString().slice(0,10)!==workDate)throw Error('Ngày công không hợp lệ.');
  assertPayrollMonthNotPaid(db,workDate.slice(0,7));
  if(params.overtimeHours!==undefined && (!Number.isFinite(params.overtimeHours)||params.overtimeHours<0||params.overtimeHours>24))
    throw Error('Số giờ làm thêm trong ngày không hợp lệ.');
  const previous=db.prepare('SELECT * FROM daily_attendance_logs WHERE employee_code=? AND work_date=?').get(emp.code,workDate);
  const away=params.status==='ON_LEAVE'||params.status==='ABSENT';
  if(away && (params.checkInTime || params.checkOutTime || params.overtimeHours))throw Error('Ngày nghỉ không thể đồng thời có giờ làm.');
  const checkIn=params.checkInTime??String(previous?.check_in_time||clock.hm);
  const checkOut=away?null:params.checkOutTime??(previous?.source==='MANUAL_HR' && previous.check_out_time?String(previous.check_out_time):null);
  const valid=/^([01]\d|2[0-3]):[0-5]\d$/;
  if(!valid.test(checkIn) || (checkOut!==null && (!valid.test(checkOut)||checkOut<checkIn)))throw Error('Giờ vào và giờ ra không hợp lệ.');
  if(params.checkOutTime && !params.checkInTime && !previous?.check_in_time)throw Error('Chưa có giờ vào ca.');
  if(mode==='LIVE' && (workDate>clock.dateKey || (!away && workDate===clock.dateKey && (checkOut||checkIn)>clock.hm)))
    throw Error('Không thể chấm công trước thời điểm làm việc.');
  const start=config.scheduleSlots.find(slot=>slot.code==='ARRIVAL')?.endHm ?? '08:00';
  const [startH,startM]=start.split(':').map(Number);
  const [h, m] = checkIn.split(':').map((n) => Number(n) || 0);
  const end=config.scheduleSlots.find(slot=>slot.code==='DEPARTURE')?.startHm??'17:30';
  const mins=(v:string)=>Number(v.slice(0,2))*60+Number(v.slice(3));
  if(checkOut && checkOut===checkIn)throw Error('Giờ ra phải sau giờ vào.');
  const overtimeHours=away?0:params.overtimeHours??Number(previous?.overtime_hours??0);
  if(checkOut && overtimeHours*60>mins(checkOut)-mins(checkIn))throw Error('Giờ làm thêm vượt thời gian có mặt.');
  const earlyLeaveMinutes=checkOut?Math.max(0,mins(end)-mins(checkOut)):0;
  const lateMinutes = away?0:Math.max(0, h * 60 + m - startH * 60 - startM);
  const status: DailyAttendanceLog['status'] =
    params.status ?? (lateMinutes > 0 ? 'LATE' : overtimeHours?'OVERTIME':'PRESENT');

  db.prepare(`
    INSERT INTO daily_attendance_logs (
      employee_id, employee_code, work_date, check_in_time, check_out_time,
      late_minutes, early_leave_minutes, overtime_hours, status, source, note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'MANUAL_HR', ?)
    ON CONFLICT(employee_code, work_date) DO UPDATE SET
      check_in_time = excluded.check_in_time,
      early_leave_minutes=excluded.early_leave_minutes,
      check_out_time = excluded.check_out_time,
      source = excluded.source,
      late_minutes = excluded.late_minutes,
      overtime_hours = excluded.overtime_hours,
      status = excluded.status,
      note = excluded.note
  `).run(
    emp.id,
    emp.code,
    workDate,
    away?null:checkIn,
    checkOut,
    lateMinutes,earlyLeaveMinutes,overtimeHours,
    status,
    params.note ?? String(previous?.note??''),
  );
  db.prepare(`INSERT INTO payroll_refresh(month,logs_dirty) VALUES (?,1)
    ON CONFLICT(month) DO UPDATE SET logs_dirty=1`).run(workDate.slice(0,7));

  afterCommit(db,()=>sseHub.emit(mode, 'ATTENDANCE_UPDATED', { employeeCode: emp.code, workDate }));
  return {
    employeeCode: emp.code,
    employeeName: emp.full_name,
    workDate,
    checkInTime: away?null:checkIn,
    checkOutTime: checkOut,
    lateMinutes,
    earlyLeaveMinutes,overtimeHours,
    status,
  };
}

// Older installations inserted a full standard month for every LIVE employee.
// Keep the original rows. Ignore only the untouched starter values in unpaid periods.
function legacyDefault(r:Record<string,unknown>){
  return r.record_origin==='LEGACY' && ((r.id===r.employee_id && r.work_days===26)||r.work_days===0) && r.standard_days===26 &&
    r.leave_days===0 && r.absent_days===0 && r.overtime_hours===0 && r.shift_type==='HC' && !r.edited;
}

export function listAttendance(db: DatabaseSync, month: string, mode:AppMode): AttendanceRecord[] {
  const rows = db
    .prepare(`
      SELECT a.*, e.code as employee_code, e.full_name as employee_name,
        EXISTS(SELECT 1 FROM audit_logs WHERE action='ATTENDANCE_UPDATE' AND resource_id=CAST(a.employee_id AS TEXT)
          AND details LIKE '%'||a.month||'%') AS edited,
        EXISTS(SELECT 1 FROM payroll_records p WHERE p.employee_id=a.employee_id AND p.month=a.month AND p.status='PAID') AS paid
      FROM attendance_records a
      JOIN employees e ON e.id = a.employee_id
      WHERE a.month = ?
      ORDER BY e.id ASC
    `)
    .all(month) as Array<Record<string, unknown>>;

  return rows.filter(r=>mode!=='LIVE' || r.paid || !legacyDefault(r)).map((r) => ({
    id: Number(r.id),
    employeeId: Number(r.employee_id),
    employeeCode: String(r.employee_code),
    employeeName: String(r.employee_name),
    month: String(r.month),
    workDays: Number(r.work_days),
    standardDays: Number(r.standard_days),
    leaveDays: Number(r.leave_days),
    absentDays: Number(r.absent_days),
    overtimeHours: Number(r.overtime_hours),
    shiftType: r.shift_type as AttendanceRecord['shiftType'],
  }));
}

export function updateAttendance(
  db: DatabaseSync,
  mode: AppMode,
  params: {
    employeeId: number;
    month: string;
    workDays: number;
    leaveDays: number;
    absentDays: number;
    overtimeHours: number;
    shiftType: 'HC' | 'CA_SANG' | 'CA_CHIEU';
    kpiScore?: number;
    expectedOvertime?:number;
  },
) {
  assertPayrollMonthNotPaid(db, params.month);
  const days=[params.workDays,params.leaveDays,params.absentDays];
  const daysInMonth=new Date(Date.UTC(Number(params.month.slice(0,4)),Number(params.month.slice(5)),0)).getUTCDate();
  if(!['HC','CA_SANG','CA_CHIEU'].includes(params.shiftType) || !Number.isSafeInteger(params.employeeId) ||
      (params.kpiScore!==undefined && !Number.isFinite(params.kpiScore)) ||
      days.some(d=>!Number.isFinite(d)||d<0) || days.reduce((a,b)=>a+b,0)>daysInMonth ||
      !Number.isFinite(params.overtimeHours)||params.overtimeHours<0 || params.overtimeHours>24*daysInMonth)
    throw Error('Số ngày công hoặc số giờ làm thêm không hợp lệ.');
  const old=db.prepare('SELECT * FROM attendance_records WHERE employee_id=? AND month=?').get(params.employeeId,params.month);
  if(params.expectedOvertime!==undefined && old?.overtime_hours!==params.expectedOvertime)
    throw Error('Số giờ làm thêm đã thay đổi. Hãy tải lại bảng công.');
  const otOnly=old?.record_origin==='LOGS' && old.work_days===params.workDays && old.leave_days===params.leaveDays &&
    old.absent_days===params.absentDays && old.shift_type===params.shiftType;
  if(otOnly){
    db.prepare('UPDATE attendance_records SET extra_ot=extra_ot+?-overtime_hours,overtime_hours=? WHERE id=?')
      .run(params.overtimeHours,params.overtimeHours,Number(old.id));
  }else db.prepare(`
    INSERT INTO attendance_records (employee_id, month, work_days, standard_days, leave_days, absent_days, overtime_hours, shift_type,record_origin)
    VALUES (?, ?, ?, 26, ?, ?, ?, ?, 'MANUAL')
    ON CONFLICT(employee_id, month) DO UPDATE SET
      work_days = excluded.work_days,
      leave_days = excluded.leave_days,
      absent_days = excluded.absent_days,
      overtime_hours = excluded.overtime_hours,
      shift_type = excluded.shift_type, record_origin='MANUAL',extra_ot=0
  `).run(
    params.employeeId,
    params.month,
    Math.max(0, params.workDays),
    Math.max(0, params.leaveDays),
    Math.max(0, params.absentDays),
    Math.max(0, params.overtimeHours),
    params.shiftType,
  );

  if (params.kpiScore !== undefined) {
    db.prepare('UPDATE employees SET kpi_score = ? WHERE id = ?').run(
      Math.max(0, Math.min(100, params.kpiScore)),
      params.employeeId,
    );
  }
  db.prepare(`INSERT INTO payroll_refresh(month,amounts_dirty) VALUES (?,1)
    ON CONFLICT(month) DO UPDATE SET amounts_dirty=1`).run(params.month);
  afterCommit(db,()=>sseHub.emit(mode, 'PAYROLL_UPDATED', { month: params.month }));
}

/**
 * Step 1 of Payroll Pipeline: HR synthesizes monthly attendance from actual daily logs without inventing 26 full days in LIVE mode.
 */
export function synthesizeMonthlyAttendanceFromLogs(
  db: DatabaseSync,
  mode: AppMode,
  month: string,
  actorCode: string,
) {
  assertPayrollMonthNotPaid(db, month);
  const existing = new Set(listAttendance(db,month,mode).map(a=>a.employeeId));

  const {config,clock}=getWorkingTimeState(db,mode);
  const excluded=mode==='SIMULATION'?db.prepare("SELECT DISTINCT work_date FROM daily_attendance_logs WHERE source='AUTO_CLOCK' AND substr(work_date,1,7)=?")
    .all(month).map(r=>String(r.work_date)).filter(d=>d>clock.dateKey||!evaluateIctClock(new Date(d+'T12:00:00+07:00'),config).isWorkDay):[];
  const dailyAgg = db
    .prepare(`
      SELECT employee_id,
             SUM(CASE WHEN status IN ('PRESENT','LATE','OVERTIME') THEN 1 ELSE 0 END) as present_days,
             SUM(CASE WHEN status = 'ON_LEAVE' THEN 1 ELSE 0 END) as leave_days,
             SUM(CASE WHEN status = 'ABSENT' THEN 1 ELSE 0 END) as absent_days,
             COALESCE(SUM(overtime_hours), 0) as ot_hours
      FROM daily_attendance_logs
      WHERE substr(work_date, 1, 7) = ?
        AND (source!='AUTO_CLOCK' OR ? OR (work_date NOT IN (SELECT value FROM json_each(?))
          AND (work_date!=? OR check_in_time IS NULL OR check_in_time<=?)))
      GROUP BY employee_id
    `)
    .all(month,Number(mode==='LIVE'),JSON.stringify(excluded),clock.dateKey,clock.hm) as Array<{
    employee_id: number;
    present_days: number;
    leave_days: number;
    absent_days: number;
    ot_hours: number;
  }>;

  if(!dailyAgg.length)throw Error('Chưa có nhật ký hợp lệ để tổng hợp công tháng '+month+'.');
  withTransaction(db, () => {
    const upsert=db.prepare(`
      INSERT INTO attendance_records(employee_id,month,work_days,standard_days,leave_days,absent_days,overtime_hours,shift_type,record_origin)
      VALUES (?,?,?,26,?,?,?,'HC','LOGS')
      ON CONFLICT(employee_id,month) DO UPDATE SET work_days=excluded.work_days,
        leave_days=excluded.leave_days, absent_days=excluded.absent_days,
        overtime_hours=MAX(0,excluded.overtime_hours+extra_ot),record_origin='LOGS'
      WHERE (record_origin='LOGS' AND (work_days!=excluded.work_days OR leave_days!=excluded.leave_days
        OR absent_days!=excluded.absent_days OR overtime_hours!=MAX(0,excluded.overtime_hours+extra_ot)))
        OR (record_origin='LEGACY' AND ?)`);
    let changes=0;
    for(const d of dailyAgg){
      const replace=mode==='SIMULATION'||!existing.has(d.employee_id);
      changes+=Number(upsert.run(d.employee_id,month,d.present_days,d.leave_days,d.absent_days,d.ot_hours,Number(replace)).changes);
    }
    db.prepare(`INSERT INTO payroll_refresh(month,logs_dirty,amounts_dirty) VALUES (?,0,?)
      ON CONFLICT(month) DO UPDATE SET logs_dirty=0,amounts_dirty=MAX(amounts_dirty,excluded.amounts_dirty)`)
      .run(month,Number(changes>0));
    writeActivityLog(
      db,
      mode,
      actorCode,
      'ROOM_HR',
      null,
      `Phòng Nhân sự tổng hợp bảng chấm công tháng ${month}.`,
      'INFO',
    );
  });

  afterCommit(db,()=>sseHub.emit(mode, 'ATTENDANCE_UPDATED', { month }));
  return listAttendance(db, month, mode);
}

export function calculateMonthlyPayroll(
  db: DatabaseSync,
  mode: AppMode,
  month: string,
  actorCode: string,
): PayrollRecord[] {
  // V17 Fix: Never allow modifying or recalculating an already PAID payroll period!
  assertPayrollMonthNotPaid(db, month);

  const attendanceList = listAttendance(db, month, mode);
  const eligible=new Set(attendanceList.map(a=>a.employeeId));
  const employees = listEmployees(db).filter(emp=>mode!=='LIVE'||eligible.has(emp.id));
  checkFresh(db,month,true);

  if (attendanceList.length === 0) {
    throw new Error(
      `Chưa có dữ liệu chấm công tháng ${month}. Vui lòng để Phòng Nhân sự tổng hợp hoặc nhập ngày công thực tế (hệ thống không tự mặc định đủ 26 công).`,
    );
  }

  const revenueByEmp=commissionByEmployee(db,month);
  withTransaction(db, () => {
    if(mode==='LIVE')db.prepare(`DELETE FROM payroll_records WHERE month=? AND status!='PAID'
      AND employee_id NOT IN (SELECT value FROM json_each(?))`).run(month,JSON.stringify([...eligible]));
    for (const emp of employees) {
      const att = attendanceList.find((a) => a.employeeId === emp.id);
      // V17 Fix: If an individual employee has no attendance record, use 0 workDays instead of fabricating 26 days!
      const effectiveAtt: AttendanceRecord = att ?? {
        id: 0,
        employeeId: emp.id,
        employeeCode: emp.code,
        month,
        workDays: 0,
        standardDays: 26,
        leaveDays: 0,
        absentDays: 0,
        overtimeHours: 0,
        shiftType: 'HC',
      };

      const calc = calculateEmployeePayroll({
        employee: emp,
        attendance: effectiveAtt,
        salesRevenueContributed: revenueByEmp.get(emp.code) ?? 0,
      });

      db.prepare(`
        INSERT INTO payroll_records (
          month, employee_id, employee_code, employee_name, department_id, role_title,
          base_salary, work_days, standard_days, prorated_salary, allowance, kpi_bonus,
          commission, overtime_pay, deductions, net_salary, status, calculated_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', ?)
        ON CONFLICT(month, employee_id) DO UPDATE SET
          base_salary = excluded.base_salary,
          work_days = excluded.work_days,
          prorated_salary = excluded.prorated_salary,
          allowance = excluded.allowance,
          kpi_bonus = excluded.kpi_bonus,
          commission = excluded.commission,
          overtime_pay = excluded.overtime_pay,
          deductions = excluded.deductions,
          net_salary = excluded.net_salary,
          calculated_by = excluded.calculated_by,
          status = 'DRAFT',approved_by=NULL
      `).run(
        calc.month,
        calc.employeeId,
        calc.employeeCode,
        calc.employeeName,
        calc.departmentId,
        calc.roleTitle,
        calc.baseSalary,
        calc.workDays,
        calc.standardDays,
        calc.proratedSalary,
        calc.allowance,
        calc.kpiBonus,
        calc.commission,
        calc.overtimePay,
        calc.deductions,
        calc.netSalary,
        actorCode,
      );
    }

    writeActivityLog(
      db,
      mode,
      actorCode,
      'ROOM_ACCOUNTING',
      null,
      `Kế toán tính bảng lương tháng ${month} cho ${employees.length} nhân sự (chờ Giám đốc phê duyệt).`,
      'INFO',
    );
    db.prepare('DELETE FROM payroll_refresh WHERE month=?').run(month);
  });
  afterCommit(db,()=>sseHub.emit(mode, 'PAYROLL_UPDATED', { month, stage: 'CALCULATED' }));
  return queryPayrollByAccess(db, month);
}

export function queryPayrollByAccess(db: DatabaseSync, month: string, user?: AuthUser): PayrollRecord[] {
  const canReadAll = !user || hasPermission(user.role, 'payroll:read_all');
  const rows = (
    canReadAll
      ? db.prepare('SELECT * FROM payroll_records WHERE month = ? ORDER BY employee_id ASC').all(month)
      : db
          .prepare('SELECT * FROM payroll_records WHERE month = ? AND employee_code = ? ORDER BY employee_id ASC')
          .all(month, user.employeeCode)
  ) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: Number(r.id),
    month: String(r.month),
    employeeId: Number(r.employee_id),
    employeeCode: String(r.employee_code),
    employeeName: String(r.employee_name),
    departmentId: String(r.department_id) as DepartmentId,
    roleTitle: String(r.role_title),
    baseSalary: Number(r.base_salary),
    workDays: Number(r.work_days),
    standardDays: Number(r.standard_days),
    proratedSalary: Number(r.prorated_salary),
    allowance: Number(r.allowance),
    kpiBonus: Number(r.kpi_bonus),
    commission: Number(r.commission),
    overtimePay: Number(r.overtime_pay),
    deductions: Number(r.deductions),
    netSalary: Number(r.net_salary),
    status: r.status as PayrollRecord['status'],
    approvedBy: r.approved_by ? String(r.approved_by) : undefined,
    paidAt: r.paid_at ? String(r.paid_at) : undefined,
    paymentVoucher: r.payment_voucher ? String(r.payment_voucher) : undefined,
  }));
}

export function approveMonthlyPayroll(db: DatabaseSync, mode: AppMode, month: string, actorCode: string) {
  assertPayrollMonthNotPaid(db, month);
  checkFresh(db,month,false,mode);
  const draftCount = (
    db.prepare("SELECT COUNT(*) as c FROM payroll_records WHERE month = ? AND status = 'DRAFT'").get(month) as {
      c: number;
    }
  ).c;
  if (draftCount === 0) {
    const anyRow = (db.prepare('SELECT COUNT(*) as c FROM payroll_records WHERE month = ?').get(month) as { c: number }).c;
    if (anyRow === 0) {
      throw new Error(`Chưa có bảng lương tháng ${month} để phê duyệt.`);
    }
    throw new Error(`Bảng lương tháng ${month} đã được phê duyệt trước đó.`);
  }

  db.prepare("UPDATE payroll_records SET status = 'APPROVED', approved_by = ? WHERE month = ? AND status = 'DRAFT'").run(
    actorCode,
    month,
  );
  writeActivityLog(
    db,
    mode,
    actorCode,
    'ROOM_DIRECTOR',
    null,
    `Giám đốc phê duyệt bảng lương tháng ${month} (${draftCount} nhân sự).`,
    'INFO',
  );
  afterCommit(db,()=>sseHub.emit(mode, 'PAYROLL_UPDATED', { month, status: 'APPROVED' }));
}

export function markPayrollPaid(
  db: DatabaseSync,
  mode: AppMode,
  month: string,
  actorCode: string,
  voucherCode?: string,
) {
  return withTransaction(db,()=>recordPayout(db,mode,month,actorCode,voucherCode));
}

function recordPayout(db:DatabaseSync,mode:AppMode,month:string,actorCode:string,voucherCode?:string){
  // Block double payment!
  assertPayrollMonthNotPaid(db, month);

  checkFresh(db,month,false,mode);
  const approvedCount = (
    db.prepare("SELECT COUNT(*) as c FROM payroll_records WHERE month = ? AND status = 'APPROVED'").get(month) as {
      c: number;
    }
  ).c;
  if (approvedCount === 0) {
    throw new Error(`Bảng lương tháng ${month} chưa ở trạng thái APPROVED (đã duyệt), không thể xác nhận chi trả.`);
  }

  if(db.prepare("SELECT 1 FROM payroll_records WHERE month=? AND status!='APPROVED'").get(month))
    throw Error('Cần phê duyệt toàn bộ kỳ trước khi chi.');
  const trimmedVoucher = (voucherCode || '').trim();
  if (mode === 'LIVE' && trimmedVoucher.length<3) {
    throw new Error(
      'Chế độ LIVE bắt buộc nhập Mã chứng từ chi lương (VD: UNC-202612-01) để ghi nhận hạch toán nội bộ.',
    );
  }

  const finalVoucher =
    mode === 'SIMULATION'
      ? trimmedVoucher || `SIM-PAY-${month}`
      : trimmedVoucher;

  if(mode==='LIVE' && db.prepare("SELECT 1 FROM payroll_records WHERE status='PAID' AND TRIM(payment_voucher)=? COLLATE NOCASE").get(finalVoucher))
    throw Error('Mã chứng từ này đã được dùng cho một kỳ lương khác.');
  const nowIso = getWorkingTimeState(db,mode).clock.isoString;
  db.prepare(
    "UPDATE payroll_records SET status = 'PAID', paid_at = ?, payment_voucher = ? WHERE month = ? AND status = 'APPROVED'",
  ).run(nowIso, finalVoucher, month);

  writeActivityLog(
    db,
    mode,
    actorCode,
    'ROOM_ACCOUNTING',
    null,
    mode === 'SIMULATION'
      ? `[Mô phỏng] Kế toán xác nhận chi lương tháng ${month} (Chứng từ mô phỏng: ${finalVoucher}).`
      : `Kế toán ghi nhận chứng từ chi lương nội bộ tháng ${month} (Chứng từ: ${finalVoucher} — không tự động chuyển khoản ngân hàng).`,
    'INFO',
  );
  if(mode==='SIMULATION'){
    db.prepare(`INSERT INTO payroll_cycles(month,paid_on,destination,delivery)
      SELECT ?,?,CASE WHEN ? THEN NULL ELSE destination END,
        CASE WHEN ? OR destination IS NULL THEN 'OFF' ELSE 'QUEUED' END FROM payroll_policy WHERE id=1
      ON CONFLICT(month) DO UPDATE SET paid_on=excluded.paid_on,destination=excluded.destination,delivery=excluded.delivery`)
      .run(month,nowIso,Number(isolatedDatabases.has(db)),Number(isolatedDatabases.has(db)));
  }
  afterCommit(db,()=>sseHub.emit(mode, 'PAYROLL_UPDATED', { month, status: 'PAID' }));
}

export function adjustEmployeeSalary(
  db: DatabaseSync,
  mode: AppMode,
  params: {
    employeeCode: string;
    newBaseSalary: number;
    newAllowance: number;
    reason: string;
    actorCode: string;
  },
) {
  if (!Number.isFinite(params.newBaseSalary) || !Number.isFinite(params.newAllowance) || params.newBaseSalary <= 0 || params.newAllowance < 0) {
    throw new Error('Mức lương cơ bản và phụ cấp không hợp lệ.');
  }
  if (!params.reason.trim()) {
    throw new Error('Vui lòng nhập lý do điều chỉnh lương.');
  }
  const emp = db
    .prepare('SELECT id, code, full_name, base_salary, allowance FROM employees WHERE code = ?')
    .get(params.employeeCode) as
    | { id: number; code: string; full_name: string; base_salary: number; allowance: number }
    | undefined;
  if (!emp) throw new Error(`Không tìm thấy nhân viên ${params.employeeCode}.`);

  const nowIso = new Date().toISOString();
  withTransaction(db, () => {
    db.prepare(`INSERT INTO payroll_refresh(month,amounts_dirty)
      SELECT DISTINCT month,1 FROM payroll_records WHERE employee_code=? AND status!='PAID'
      ON CONFLICT(month) DO UPDATE SET amounts_dirty=1`).run(emp.code);
    db.prepare('UPDATE employees SET base_salary = ?, allowance = ? WHERE id = ?').run(
      Math.round(params.newBaseSalary),
      Math.round(params.newAllowance),
      emp.id,
    );
    db.prepare(`
      INSERT INTO salary_adjustments (
        employee_code, old_base_salary, new_base_salary, old_allowance, new_allowance, reason, adjusted_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      emp.code,
      emp.base_salary,
      Math.round(params.newBaseSalary),
      emp.allowance,
      Math.round(params.newAllowance),
      params.reason.trim(),
      params.actorCode,
      nowIso,
    );
    writeActivityLog(
      db,
      mode,
      params.actorCode,
      'ROOM_HR',
      null,
      `Điều chỉnh mức lương ${emp.full_name} (${emp.code}): ${params.reason.trim()}`,
      'INFO',
    );
  });
  afterCommit(db,()=>sseHub.emit(mode, 'PAYROLL_UPDATED', { employeeCode: emp.code }));
}

export function listSalaryAdjustments(db: DatabaseSync): SalaryAdjustmentRecord[] {
  const rows = db
    .prepare(`
      SELECT s.*, e.full_name
      FROM salary_adjustments s
      LEFT JOIN employees e ON e.code = s.employee_code
      ORDER BY s.id DESC LIMIT 50
    `)
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: Number(r.id),
    employeeCode: String(r.employee_code),
    employeeName: r.full_name ? String(r.full_name) : String(r.employee_code),
    oldBaseSalary: Number(r.old_base_salary),
    newBaseSalary: Number(r.new_base_salary),
    oldAllowance: Number(r.old_allowance),
    newAllowance: Number(r.new_allowance),
    reason: String(r.reason),
    adjustedBy: String(r.adjusted_by),
    createdAt: String(r.created_at),
  }));
}
