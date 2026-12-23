import {refreshDeadlines} from '../services/workingTimeService.js';
import {listDailyAttendance, shiftExceptions} from '../services/hrPayrollService.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { Router } from 'express';
import { dbManager } from '../db/connection.js';
import { attachModeDb, requireAuth, requirePermission, verifyToken, type AuthenticatedRequest } from '../middleware/auth.js';
import { writeActivityLog, writeAuditLog } from '../middleware/audit.js';
import { hasPermission } from '../../shared/rbac.js';
import { sseHub } from '../services/sseHub.js';
import {currentFrame} from '../services/presence.js';
import { getWorkingTimeState } from '../services/workingTimeService.js';
import { getActiveMeeting, listEnterpriseEvents, listEnterpriseMeetings } from '../services/meetingEventService.js';
import type { AppMode, DepartmentId, EmployeeAppearance, UserRole } from '../../shared/types.js';

const router = Router();

function maskPhone(phone: string): string {
  if (!phone || phone.length < 6) return '***';
  return `${phone.slice(0, 3)}****${phone.slice(-3)}`;
}

function maskEmail(email: string): string {
  if (!email || !email.includes('@')) return '***';
  const [local, domain] = email.split('@');
  return `${local.slice(0, 2)}***@${domain}`;
}

export function canSeeFullCustomerPii(role: UserRole): boolean {
  return ['ADMIN', 'DIRECTOR', 'VICE_DIRECTOR', 'SALES', 'ACCOUNTING'].includes(role);
}

export const sseEventsHandler: import('express').RequestHandler = (req, res) => {
  const token = typeof req.query.token === 'string' ? req.query.token : '';
  const modeParam = String(req.query.mode || 'SIMULATION').toUpperCase();
  const mode: AppMode = modeParam === 'LIVE' ? 'LIVE' : 'SIMULATION';

  if (!token) {
    res.status(401).json({ error: 'Thiếu token xác thực SSE.' });
    return;
  }
  try {
    verifyToken(token);
  } catch {
    res.status(401).json({ error: 'Token SSE không hợp lệ.' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const clientId = crypto.randomUUID();
  sseHub.addClient(clientId, mode, res);
  res.write(`event: CONNECTED\ndata: ${JSON.stringify({ mode, clientId })}\n\n`);

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    sseHub.removeClient(clientId);
  });
};

router.get('/events', sseEventsHandler);

router.use(attachModeDb);
router.use(requireAuth);

router.get('/departments', (_req, res) => {
  const authed = _req as AuthenticatedRequest;
  const rows = authed.db.prepare('SELECT * FROM departments ORDER BY rowid ASC').all() as Array<{
    id: DepartmentId;
    code: string;
    name: string;
    short_label: string;
    head_employee_code: string | null;
    floor_zone: string;
    capacity: number;
    status: 'ACTIVE' | 'BUSY' | 'IDLE';
  }>;
  res.json({
    departments: rows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      shortLabel: r.short_label,
      headEmployeeCode: r.head_employee_code ?? undefined,
      floorZone: r.floor_zone,
      capacity: r.capacity,
      status: r.status,
    })),
  });
});

router.get('/office-state', (req, res) => {
  const authed = req as AuthenticatedRequest;
  const db = authed.db;
  const user = authed.user!;
  const canReadAllPayroll = hasPermission(user.role, 'payroll:read_all');
  const allowFullPii = canSeeFullCustomerPii(user.role);

  const exceptions=shiftExceptions(db,authed.appMode);
  const employees = db.prepare(`
    SELECT e.*, d.name as dept_name
    FROM employees e
    LEFT JOIN departments d ON d.id = e.department_id
    ORDER BY e.id ASC
  `).all() as Array<{
    id: number;
    code: string;
    full_name: string;
    gender: 'Nam' | 'Nữ';
    role_title: string;
    rbac_role: string;
    department_id: DepartmentId;
    dept_name: string | null;
    seat_x: number;
    seat_y: number;
    seat_z: number;
    seat_rot_y: number;
    appearance_json: string;
    base_salary: number;
    allowance: number;
    kpi_score: number;
    current_task: string;
    activity_state: string;
    status: string;
    work_history_json: string;
  }>;

  const customers = db.prepare('SELECT * FROM customers ORDER BY id ASC').all() as Array<{
    id: number;
    code: string;
    full_name: string;
    phone: string;
    email: string;
    segment: string;
    requirement: string;
    budget: number;
    tier: string;
    appearance_json: string;
    status: string;
    notes: string;
  }>;

  refreshDeadlines(db,authed.appMode);
  const cases = db.prepare(`
    SELECT c.*, cu.full_name as customer_name, e.full_name as emp_name,
      (SELECT q.total_amount FROM quotations q WHERE q.case_id=c.id AND q.status IN ('APPROVED','ISSUED','CONVERTED') ORDER BY q.id DESC LIMIT 1) AS quote_total,
      (SELECT o.total_amount-o.paid_amount FROM orders o WHERE o.case_id=c.id AND o.fulfillment_status!='CANCELLED' ORDER BY o.id DESC LIMIT 1) AS balance_due,
      (SELECT p.sku FROM json_each(c.config_items_json) i JOIN components p ON p.id=json_extract(i.value,'$.componentId')
       WHERE p.stock_qty-p.reserved_qty<json_extract(i.value,'$.qty') LIMIT 1) AS short_sku
    FROM cases c
    LEFT JOIN customers cu ON cu.id = c.customer_id
    LEFT JOIN employees e ON e.code = c.assigned_employee_code
    ORDER BY c.id ASC
  `).all();

  for(const row of cases){
    if(!hasPermission(user.role,'orders:read')){delete row.balance_due;delete row.quote_total;}
    if(!hasPermission(user.role,'inventory:read')||row.stage!=='WAREHOUSE_STOCK_CHECK')delete row.short_sku;
  }
  const logs = db.prepare('SELECT * FROM activity_logs ORDER BY id DESC LIMIT 45').all();
  const workingTime = getWorkingTimeState(db, authed.appMode);
  const activeMeeting = getActiveMeeting(db);
  const meetings = listEnterpriseMeetings(db);
  const events = listEnterpriseEvents(db);
  const snapshot = currentFrame(db,authed.appMode,workingTime,activeMeeting?.code??null);
  const dailyLogs = listDailyAttendance(db, authed.appMode);
  const todayAttendance: Record<
    string,
    {
      status: string;
      checkInTime: string | null;
      checkOutTime: string | null;
      lateMinutes: number;
      earlyLeaveMinutes: number;
      overtimeHours: number;
    }
  > = {};
  for (const log of dailyLogs) {
    todayAttendance[log.employeeCode] = {
      status: log.status,
      checkInTime: log.checkInTime,
      checkOutTime: log.checkOutTime,
      lateMinutes: log.lateMinutes,
      earlyLeaveMinutes: log.earlyLeaveMinutes,
      overtimeHours: log.overtimeHours ?? 0,
    };
  }

  res.json({
    mode: authed.appMode,
    workingTime,
    activeMeeting,
    meetings,
    events,
    snapshot,
    todayAttendance,
    employees: employees.map((e) => {
      const canSeeSalary = canReadAllPayroll || e.code === user.employeeCode;
      return {
        id: e.id,
        code: e.code,
        fullName: e.full_name,
        gender: e.gender,
        roleTitle: e.role_title,
        rbacRole: e.rbac_role,
        departmentId: e.department_id,
        departmentName: e.dept_name ?? e.department_id,
        seatX: e.seat_x,
        seatY: e.seat_y,
        seatZ: e.seat_z,
        seatRotY: e.seat_rot_y,
        appearance: JSON.parse(e.appearance_json) as EmployeeAppearance,
        baseSalary: canSeeSalary ? e.base_salary : 0,
        allowance: canSeeSalary ? e.allowance : 0,
        salaryMasked: !canSeeSalary,
        kpiScore: e.kpi_score,
        currentTask: e.current_task,
        activityState: e.activity_state,
        status: exceptions.get(e.code)??e.status,
        workHistory: JSON.parse(e.work_history_json) as string[],
      };
    }),
    customers: customers.map((c) => ({
      id: c.id,
      code: c.code,
      fullName: c.full_name,
      phone: allowFullPii ? c.phone : maskPhone(c.phone),
      email: allowFullPii ? c.email : maskEmail(c.email),
      segment: c.segment,
      requirement: c.requirement,
      budget: c.budget,
      tier: c.tier,
      appearance: JSON.parse(c.appearance_json) as EmployeeAppearance,
      status: c.status,
      notes: c.notes,
    })),
    cases,
    logs,
  });
});

router.post('/simulation/reset', requirePermission('simulation:control'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  if (authed.appMode !== 'SIMULATION') {
    res.status(400).json({ error: 'Chỉ được phép Reset dữ liệu trong chế độ SIMULATION. Môi trường LIVE được bảo vệ.' });
    return;
  }
  const freshDb = dbManager.resetSimulation();
  writeActivityLog(freshDb, 'SIMULATION', authed.user?.employeeCode ?? 'NV-001', 'ROOM_DIRECTOR', null, 'Đã Reset toàn bộ dữ liệu mô phỏng về trạng thái chuẩn.', 'INFO');
  writeAuditLog(freshDb, req, 'SIMULATION_RESET', 'SYSTEM', 'techpc_sim.db', 'Reset toàn bộ dữ liệu Simulation');
  sseHub.emit('SIMULATION', 'SIM_RESET', { by: authed.user?.username });
  res.json({ ok: true, message: 'Đã đặt lại dữ liệu Simulation thành công.' });
});

router.post('/backup', requirePermission('backup:run'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const info = dbManager.backupDatabase(authed.appMode);
  writeAuditLog(authed.db, req, 'DATABASE_BACKUP', 'SYSTEM', authed.appMode, `Sao lưu DB tại ${info.filePath} (${info.sizeBytes} bytes)`);
  res.json({
    ok: true,
    mode: authed.appMode,
    fileName: info.filePath.split(/[\\/]/).pop(),
    sizeBytes: info.sizeBytes,
    createdAt: new Date().toISOString(),
  });
});

router.get('/backup/download', requirePermission('backup:run'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const info = dbManager.backupDatabase(authed.appMode);
  const fileName = info.filePath.split(/[\\/]/).pop() ?? 'techpc-backup.db';
  res.download(info.filePath, fileName, () => {
    if (fs.existsSync(info.filePath)) {
      // keep backup file in backups/ folder
    }
  });
});

export default router;
