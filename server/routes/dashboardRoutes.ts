import {workQueue,workMonth} from '../services/operations.js';
import {salesLedger} from '../services/salesLedger.js';
import {refreshDeadlines} from '../services/workingTimeService.js';
import {shiftExceptions} from '../services/hrPayrollService.js';
import {currentFrame} from '../services/presence.js';
import { countServiceCases, orderedCases } from '../../shared/workflow.js';
import { Router } from 'express';
import { attachModeDb, requireAuth, requirePermission, type AuthenticatedRequest } from '../middleware/auth.js';
import { getFailedLoginCount } from '../middleware/rateLimit.js';
import { hasPermission } from '../../shared/rbac.js';
import { getWorkingTimeState } from '../services/workingTimeService.js';
import { listEnterpriseEvents, listEnterpriseMeetings } from '../services/meetingEventService.js';
import { getVoiceEngineStatus } from '../services/voiceService.js';
import { getZaloSettings } from '../services/zaloService.js';

const router = Router();
router.use(attachModeDb);
router.use(requireAuth);

router.get('/overview', requirePermission('dashboard:view'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const db = authed.db;
  const user = authed.user!;
  const canReadAllPayroll = hasPermission(user.role, 'payroll:read_all');

  refreshDeadlines(db,authed.appMode);
  const workingTime = getWorkingTimeState(db, authed.appMode);

  const ledger=salesLedger(db,workingTime.clock.dateKey);
  const {days:metrics,cost:totalCost,profit:totalProfit}=ledger;
  const customerCount = (db.prepare('SELECT COUNT(*) as c FROM customers').get() as { c: number }).c;
  const orderStats = db
    .prepare('SELECT COUNT(*) as total, COALESCE(SUM(total_amount),0) as value, COALESCE(SUM(paid_amount),0) as paid FROM orders WHERE fulfillment_status!=\'CANCELLED\'')
    .get() as { total: number; value: number; paid: number };
  const quoteStats = db
    .prepare("SELECT COUNT(*) as total, SUM(CASE WHEN status='PENDING_APPROVAL' THEN 1 ELSE 0 END) as pending FROM quotations")
    .get() as { total: number; pending: number | null };
  const empStats = db
    .prepare(
      "SELECT COUNT(*) as total, SUM(CASE WHEN status IN ('ACTIVE','BUSY') THEN 1 ELSE 0 END) as active, SUM(CASE WHEN status = 'ON_LEAVE' THEN 1 ELSE 0 END) as on_leave FROM employees",
    )
    .get() as { total: number; active: number | null; on_leave: number | null };
  const stockStats = db
    .prepare(
      'SELECT COUNT(*) as total, SUM(CASE WHEN stock_qty - reserved_qty <= min_stock AND stock_qty - reserved_qty > 0 THEN 1 ELSE 0 END) as low, SUM(CASE WHEN stock_qty - reserved_qty <= 0 THEN 1 ELSE 0 END) as out_of_stock FROM components',
    )
    .get() as { total: number; low: number | null; out_of_stock: number | null };

  const currentMonth = workingTime.clock.monthKey;
  const payrollPaid=canReadAllPayroll?db.prepare(`SELECT COALESCE(SUM(net_salary),0) AS total,
    COUNT(DISTINCT month) AS periods, MAX(month) AS latest FROM payroll_records WHERE status='PAID'`).get():null;
  const payrollSum = db
    .prepare('SELECT COALESCE(SUM(net_salary), 0) as total_net, MAX(status) as status FROM payroll_records WHERE month = ?')
    .get(currentMonth) as { total_net: number; status: string | null };

  const cases = db
    .prepare(`
      SELECT c.id, c.code, c.title, c.stage, c.department_id, c.assigned_employee_code,
             c.priority, c.deadline, c.is_overdue, c.qa_passed, c.customer_budget,
             e.full_name as emp_name, cu.full_name as cust_name
      FROM cases c
      LEFT JOIN employees e ON e.code = c.assigned_employee_code
      LEFT JOIN customers cu ON cu.id = c.customer_id
      ORDER BY c.is_overdue DESC, c.priority ASC, c.id ASC
    `)
    .all() as Array<{
    id: number;
    code: string;
    title: string;
    stage: string;
    department_id: string;
    assigned_employee_code: string;
    priority: string;
    deadline: string;
    is_overdue: number;
    qa_passed: number;
    customer_budget: number;
    emp_name: string | null;
    cust_name: string | null;
  }>;

  const doneCount=cases.filter(c=>c.stage==='HANDOVER_COMPLETED').length;
  const activeCustomerCases=orderedCases(cases);
  const overdueCount=activeCustomerCases.filter(c=>c.is_overdue===1).length;
  const pendingApprovalCount=activeCustomerCases.filter(c=>c.is_overdue!==1 && c.stage==='PENDING_APPROVAL').length;
  const inProgressCount=activeCustomerCases.length-overdueCount-pendingApprovalCount;

  const lowStockItems = db
    .prepare('SELECT sku, name, stock_qty, reserved_qty, min_stock FROM components WHERE stock_qty - reserved_qty <= min_stock ORDER BY stock_qty ASC LIMIT 5')
    .all() as Array<{ sku: string; name: string; stock_qty: number; reserved_qty: number; min_stock: number }>;

  // V20 Autonomous Enterprise real-time control center counts
  const meetings = listEnterpriseMeetings(db);
  const activeMeetings = meetings.filter((m) => m.status === 'IN_PROGRESS');
  const upcomingMeetings = meetings.filter((m) => m.status === 'SCHEDULED');
  const inMeetingSet = new Set<string>();
  for (const m of activeMeetings) {
    for (const c of m.attendeeCodes) inMeetingSet.add(c);
  }

  const exceptions=shiftExceptions(db,authed.appMode);
  const onLeave=[...exceptions.values()].filter(s=>s==='ON_LEAVE').length;
  const todayLogs = db.prepare("SELECT status,late_minutes FROM daily_attendance_logs WHERE work_date=? AND (source!='AUTO_CLOCK' OR ? OR (? AND (check_in_time IS NULL OR check_in_time<=?)))")
    .all(workingTime.clock.dateKey,Number(authed.appMode==='LIVE'),Number(workingTime.clock.isWorkDay),workingTime.clock.hm);
  const lateTodayCount = todayLogs.filter(l=>l.status==='LATE'||Number(l.late_minutes)>0).length;
  const absentTodayCount=exceptions.size-onLeave;

  const slotCode=workingTime.clock.activeSlot.code;
  const snapshot=currentFrame(db,authed.appMode,workingTime,activeMeetings[0]?.code??null);
  const totalOnDuty = Math.max(0, empStats.total - onLeave - absentTodayCount);
  const inMeetingCount = snapshot?.staffSummary?.inMeeting ?? (
    inMeetingSet.size > 0
      ? inMeetingSet.size
      : slotCode === 'MORNING_STANDUP' || slotCode === 'DAILY_WRAPUP'
        ? 10
        : 0);
  const lunchOrBreakCount =
    snapshot?.staffSummary?.lunchOrBreak ??
    (slotCode === 'LUNCH_BREAK'
      ? Math.floor((totalOnDuty - inMeetingCount) / 2)
      : slotCode === 'BREAK_MORNING' || slotCode === 'BREAK_AFTERNOON'
        ? 8
        : 0);
  const workingStaffCount = snapshot?.staffSummary?.working ?? (
    ['ARRIVAL','DEPARTURE','CLOSED_SECURITY'].includes(slotCode)
      ? 0
      : Math.max(0, totalOnDuty - inMeetingCount - lunchOrBreakCount));

  const {serving:customersServing, waiting:customersWaiting}=countServiceCases(activeCustomerCases);
  const customersArriving = snapshot?.cityStats?.customersIncoming ?? 0;

  const city=snapshot?.cityStats;
  const openIncidents = listEnterpriseEvents(db).filter((e) => e.status !== 'RESOLVED');

  const alerts: Array<{ id: string; level: 'P0' | 'P1' | 'P2'; title: string; detail: string; time: string }> = [];
  if (overdueCount > 0) {
    alerts.push({
      id: 'alert-overdue',
      level: 'P0',
      title: `${overdueCount} hồ sơ quá hạn xử lý`,
      detail: 'Cần kiểm tra và điều phối phòng Kỹ thuật / Giám đốc phê duyệt ngay.',
      time: 'Hôm nay',
    });
  }
  if ((quoteStats.pending ?? 0) > 0) {
    alerts.push({
      id: 'alert-quotes',
      level: 'P1',
      title: `${quoteStats.pending} báo giá chờ phê duyệt`,
      detail: 'Đang chờ Ban giám đốc duyệt để xuất kho lắp ráp.',
      time: 'Hôm nay',
    });
  }
  if (lowStockItems.length > 0) {
    alerts.push({
      id: 'alert-stock',
      level: 'P2',
      title: `Tồn kho thấp / hết hàng: ${(stockStats.low??0)+(stockStats.out_of_stock??0)} mã linh kiện`,
      detail: lowStockItems.map((i) => `${i.name} (còn ${Math.max(0, i.stock_qty - i.reserved_qty)})`).join(', '),
      time: 'Cập nhật realtime',
    });
  }
  for (const ev of openIncidents.slice(0, 3)) {
    alerts.push({
      id: `event-${ev.id}`,
      level: ev.severity === 'P0' ? 'P0' : ev.severity === 'P1' ? 'P1' : 'P2',
      title: `[Sự kiện ${ev.severity}] ${ev.title}`,
      detail: ev.description,
      time: ev.detectedAt.slice(11, 16),
    });
  }

  const zaloSettings = getZaloSettings(db);
  const voiceStatus = getVoiceEngineStatus();

  const [yr, mo] = currentMonth.split('-').map(Number);
  const payDay = workingTime.config.payrollPayDay || 5;
  const nextMonthDate = new Date(Date.UTC(yr, mo, Math.min(payDay,new Date(Date.UTC(yr,mo+1,0)).getUTCDate())));
  const nextPaydayLabel = `${String(nextMonthDate.getUTCDate()).padStart(2, '0')}/${String(nextMonthDate.getUTCMonth() + 1).padStart(2, '0')}/${nextMonthDate.getUTCFullYear()}`;

  const recentLogs = db
    .prepare('SELECT id, source, actor_code, department_id, case_code, message, level, created_at FROM activity_logs ORDER BY id DESC LIMIT 25')
    .all();

  res.json({
    mode: authed.appMode,
    workingTime,
    operations:{
      queue:hasPermission(user.role,'cases:read')?workQueue(db,workingTime.clock.isoString):[],
      staff:hasPermission(user.role,'hr:read_all')?workMonth(db,currentMonth):[],
      meetings:meetings.filter(m=>m.status==='COMPLETED'),
    },
    kpis: {
      revenue: orderStats.paid,
      receivedToday:ledger.today.revenue,
      undated:ledger.undated,
      outstanding:ledger.outstanding,
      cost: totalCost,
      profit: totalProfit,
      customers: customerCount,
      orders: orderStats.total,
      quotations: quoteStats.total,
      pendingQuotations: quoteStats.pending ?? 0,
      employeesTotal: empStats.total,
      employeesActive: workingStaffCount,
      componentsTotal: stockStats.total,
      lowStockCount: stockStats.low ?? 0,
      outOfStockCount: stockStats.out_of_stock ?? 0,
      payrollPaid,
      payrollTotalNet: canReadAllPayroll ? payrollSum.total_net : null,
      payrollMasked: !canReadAllPayroll,
      payrollStatus: payrollSum.status ?? 'N/A',
      failedLogins24h: getFailedLoginCount(),
    },
    autonomousControl: {
      staffBreakdown: {
        total: empStats.total,
        working: workingStaffCount,
        lunchOrBreak: lunchOrBreakCount,
        inMeeting: inMeetingCount,
        lateToday: lateTodayCount,
        absentToday: absentTodayCount,
        onLeave,
      },
      customerBreakdown: {
        arriving: customersArriving,
        inside:snapshot?.cityStats?.customersInside??0,
        beingServed: customersServing,
        waiting: customersWaiting,
        totalProfiles: customerCount,
      },
      frameAt:snapshot?.updatedAt??null,
      city:city??null,
      parking: city ? {total:city.parkingTotal,occupied:city.parkingOccupied,free:city.parkingFree} : null,
      activeMeetings,
      upcomingMeetings,
      openIncidents,
      payrollSchedule: {
        month: currentMonth,
        cutoffDay: workingTime.config.payrollCutoffDay,
        payDay: workingTime.config.payrollPayDay,
        nextPaydayLabel,
        status: payrollSum.status ?? 'CHƯA TÍNH',
      },
      voiceStatus,
    },
    revenueSeries: metrics.map((m) => ({
      date: m.date_label,
      revenue: m.revenue,
      cost: m.cost,
      profit: m.profit,
    })),
    taskBreakdown: {
      total: activeCustomerCases.length+doneCount,
      cancelled: cases.length-activeCustomerCases.length-doneCount,
      done: doneCount,
      inProgress: inProgressCount,
      pending: pendingApprovalCount,
      overdue: overdueCount,
    },
    pendingTasks: activeCustomerCases.slice(0, 8).map((c) => ({
      id: c.id,
      code: c.code,
      title: c.title,
      customerName: c.cust_name ?? 'Khách lẻ',
      employeeCode:c.assigned_employee_code,
      assignee: c.emp_name ?? c.assigned_employee_code,
      departmentId: c.department_id,
      stage: c.stage,
      qaPassed: Boolean(c.qa_passed),
      deadline: c.deadline,
      priority: c.priority,
      isOverdue: Boolean(c.is_overdue),
    })),
    alerts,
    zaloStatus: {
      tokenStatus: zaloSettings.tokenStatus,
      autoScheduleEnabled: zaloSettings.autoScheduleEnabled,
      verifiedAt: zaloSettings.lastVerifiedAt,
      lastError: zaloSettings.lastError,
    },
    recentLogs,
  });
});

export default router;
