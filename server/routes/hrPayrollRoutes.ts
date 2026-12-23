import {cycleStatus,changePolicy,recipientId} from '../services/payrollCycle.js';
import {getBot} from '../services/zaloBot.js';
import {dbManager} from '../db/connection.js';
import {shiftExceptions} from '../services/hrPayrollService.js';
import express, { Router } from 'express';
import { attachModeDb, requireAuth, requirePermission, type AuthenticatedRequest } from '../middleware/auth.js';
import { writeAuditLog } from '../middleware/audit.js';
import { hasPermission } from '../../shared/rbac.js';
import {
  adjustEmployeeSalary,
  approveMonthlyPayroll,
  payrollRefresh,
  calculateMonthlyPayroll,
  listAttendance,
  listDailyAttendance,
  listEmployees,
  listSalaryAdjustments,
  markPayrollPaid,
  queryPayrollByAccess,
  recordEmployeeClockEvent,
  synthesizeMonthlyAttendanceFromLogs,
  updateAttendance,
} from '../services/hrPayrollService.js';

const router = Router();
router.use(attachModeDb);
router.use(requireAuth);

router.get('/employees', (req, res) => {
  const authed = req as AuthenticatedRequest;
  const exceptions=shiftExceptions(authed.db,authed.appMode);
  const all = listEmployees(authed.db);
  const canReadAllSalary = hasPermission(authed.user!.role, 'payroll:read_all');
  res.json({
    employees: all.map((e) => ({
      ...e,status:exceptions.get(e.code)??e.status,
      baseSalary: canReadAllSalary || e.code === authed.user!.employeeCode ? e.baseSalary : 0,
      allowance: canReadAllSalary || e.code === authed.user!.employeeCode ? e.allowance : 0,
    })),
  });
});

router.get('/attendance/daily', requirePermission('hr:read_all'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const workDate = typeof req.query.date === 'string' ? req.query.date : undefined;
  const logs = listDailyAttendance(authed.db, authed.appMode, workDate);
  res.json({ logs, records: logs });
});

function handleClockEvent(req: express.Request, res: express.Response, statusSuccess = 200) {
  const authed = req as AuthenticatedRequest;
  const b = (req.body ?? {}) as Record<string, unknown>;
  const targetCode = String(b.employeeCode || authed.user!.employeeCode);
  if (targetCode !== authed.user!.employeeCode && !hasPermission(authed.user!.role, 'hr:read_all')) {
    res.status(403).json({ error: 'Bạn chỉ được chấm công cho chính mình.' });
    return;
  }
  try {
    const checkIn =
      typeof b.checkInTime === 'string'
        ? b.checkInTime
        : typeof b.checkInHm === 'string'
          ? b.checkInHm
          : undefined;
    const checkOut =
      typeof b.checkOutTime === 'string'
        ? b.checkOutTime
        : typeof b.checkOutHm === 'string'
          ? b.checkOutHm
          : undefined;
    const hr=hasPermission(authed.user!.role,'hr:read_all');
    if(!hr && (b.status!==undefined||b.overtimeHours!==undefined||b.workDate!==undefined||checkIn||checkOut)){
      res.status(403).json({error:'Chỉ nhân sự được nhập lại giờ, ngày công hoặc nghỉ phép.'});return;
    }
    if(b.status!==undefined && b.status!=='ON_LEAVE' && b.status!=='ABSENT')throw Error('Loại nghỉ không hợp lệ.');
    const log = recordEmployeeClockEvent(authed.db, authed.appMode, {
      employeeCode: targetCode,
      status:b.status as 'ON_LEAVE'|'ABSENT'|undefined,
      workDate: typeof b.workDate === 'string' ? b.workDate : undefined,
      checkInTime: checkIn,
      checkOutTime: checkOut,
      overtimeHours: b.overtimeHours !== undefined ? Number(b.overtimeHours) : undefined,
      note: typeof b.note === 'string' ? b.note : undefined,
    });
    writeAuditLog(authed.db,req,'ATTENDANCE_CLOCK','EMPLOYEE',targetCode,
      'Ghi công '+log.workDate+' '+log.checkInTime+' – '+(log.checkOutTime??'chưa ra ca')+', OT '+log.overtimeHours);
    res.status(statusSuccess).json({ ok: true, log });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi chấm công.' });
  }
}

router.post('/attendance/clock', (req, res) => handleClockEvent(req, res, 200));
router.post('/attendance/check-in', (req, res) => handleClockEvent(req, res, 201));

router.get('/attendance', requirePermission('hr:read_all'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const month = String(req.query.month || new Date().toISOString().slice(0, 7));
  res.json({ month, records: listAttendance(authed.db, month,authed.appMode) });
});

router.post('/attendance/synthesize', requirePermission('hr:read_all'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const month = String((req.body ?? {}).month || new Date().toISOString().slice(0, 7));
  try {
    const records = synthesizeMonthlyAttendanceFromLogs(
      authed.db,
      authed.appMode,
      month,
      authed.user!.employeeCode,
    );
    writeAuditLog(authed.db, req, 'ATTENDANCE_SYNTHESIZE', 'PAYROLL', month, `Tổng hợp ngày công tháng ${month}`);
    res.json({ ok: true, month, synthesized: records.length, records });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi tổng hợp ngày công.' });
  }
});

router.put('/attendance', requirePermission('hr:read_all'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const b = req.body ?? {};
  try {
    updateAttendance(authed.db, authed.appMode, {
      employeeId: Number(b.employeeId),
      month: String(b.month || new Date().toISOString().slice(0, 7)),
      workDays: Number(b.workDays ?? 0),
      leaveDays: Number(b.leaveDays ?? 0),
      absentDays: Number(b.absentDays ?? 0),
      overtimeHours: Number(b.overtimeHours ?? 0),
      shiftType: b.shiftType || 'HC',
      expectedOvertime:b.expectedOvertime===undefined?undefined:Number(b.expectedOvertime),
      kpiScore: b.kpiScore !== undefined ? Number(b.kpiScore) : undefined,
    });
    writeAuditLog(authed.db, req, 'ATTENDANCE_UPDATE', 'EMPLOYEE', String(b.employeeId), `Cập nhật chấm công tháng ${b.month}`);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể sửa chấm công.' });
  }
});

router.get('/payroll', requirePermission('payroll:read_self'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const month = String(req.query.month || new Date().toISOString().slice(0, 7));
  const records = queryPayrollByAccess(authed.db, month, authed.user);
  const adjustments = hasPermission(authed.user!.role, 'payroll:read_all')
    ? listSalaryAdjustments(authed.db)
    : [];
  const manage=authed.appMode==='SIMULATION' && hasPermission(authed.user!.role,'settings:manage');
  const to=manage && !req.app.locals.localOnly ? getBot(dbManager.getDb('LIVE')).recipient():null;
  const cycle=manage?{...cycleStatus(authed.db,month),offline:!!req.app.locals.localOnly,
    recipient:to?{label:to.label,id:recipientId(to.key)}:null}:undefined;
  res.json({ month, records, adjustments,cycle,...payrollRefresh(authed.db,month) });
});

router.post('/payroll/policy',requirePermission('settings:manage'),requirePermission('payroll:approve'),(req,res)=>{
  const {db,appMode}=req as AuthenticatedRequest;
  const {enabled,revision,recipient}=req.body??{};
  if(appMode!=='SIMULATION'||typeof enabled!=='boolean'||!Number.isInteger(revision)){
    res.status(400).json({error:'Chỉ cấu hình lịch trong Simulation.'});return;
  }
  try{
    let destination:string|null=null;
    if(recipient!==null){
      const to=!req.app.locals.localOnly&&getBot(dbManager.getDb('LIVE')).recipient();
      if(!to || recipientId(to.key)!==recipient)throw Error('Kiểm tra lại người nhận Zalo đã ghép.');
      destination=recipient;
    }
    changePolicy(db,appMode,revision,enabled,destination);
    writeAuditLog(db,req,'PAYROLL_POLICY','PAYROLL','SIMULATION',
      'Lịch lương '+(enabled?'bật':'tắt')+' · báo cáo Zalo '+(destination?'bật':'tắt'));
    res.json({ok:true});
  }catch(e){res.status(409).json({error:e instanceof Error?e.message:'Không thể cập nhật lịch.'});}
});

router.get('/payroll/adjustments', requirePermission('payroll:read_all'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  res.json({ adjustments: listSalaryAdjustments(authed.db) });
});

function handleAdjustSalary(req: express.Request, res: express.Response) {
  const authed = req as AuthenticatedRequest;
  const b = (req.body ?? {}) as Record<string, unknown>;
  try {
    adjustEmployeeSalary(authed.db, authed.appMode, {
      employeeCode: String(b.employeeCode || ''),
      newBaseSalary: Number(b.newBaseSalary || 0),
      newAllowance: Number(b.newAllowance || 0),
      reason: String(b.reason || ''),
      actorCode: authed.user!.employeeCode,
    });
    writeAuditLog(
      authed.db,
      req,
      'SALARY_ADJUSTMENT',
      'EMPLOYEE',
      String(b.employeeCode || ''),
      `Điều chỉnh lương cơ bản: ${b.reason}`,
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể điều chỉnh lương.' });
  }
}

router.post('/payroll/adjust-salary', requirePermission('payroll:approve'), handleAdjustSalary);
router.post('/payroll/adjust', requirePermission('payroll:approve'), handleAdjustSalary);

router.post('/payroll/calculate', requirePermission('payroll:calculate'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const month = String((req.body ?? {}).month || new Date().toISOString().slice(0, 7));
  try {
    const records = calculateMonthlyPayroll(authed.db, authed.appMode, month, authed.user!.employeeCode);
    writeAuditLog(authed.db, req, 'PAYROLL_CALCULATE', 'PAYROLL', month, `Tính lương tháng ${month} (${records.length} nhân sự)`);
    res.json({ ok: true, month, records });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể tính bảng lương.' });
  }
});

router.post('/payroll/approve', requirePermission('payroll:approve'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const month = String((req.body ?? {}).month || new Date().toISOString().slice(0, 7));
  try {
    approveMonthlyPayroll(authed.db, authed.appMode, month, authed.user!.employeeCode);
    writeAuditLog(authed.db, req, 'PAYROLL_APPROVE', 'PAYROLL', month, `Phê duyệt bảng lương tháng ${month}`);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể phê duyệt lương.' });
  }
});

router.post('/payroll/mark-paid', requirePermission('payroll:approve'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const b = (req.body ?? {}) as { month?: string; voucherCode?: string };
  const month = String(b.month || new Date().toISOString().slice(0, 7));
  try {
    markPayrollPaid(authed.db, authed.appMode, month, authed.user!.employeeCode, b.voucherCode);
    writeAuditLog(authed.db, req, 'PAYROLL_MARK_PAID', 'PAYROLL', month, `Xác nhận chi lương tháng ${month} (${b.voucherCode || 'SIM'})`);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể xác nhận thanh toán lương.' });
  }
});

export default router;
