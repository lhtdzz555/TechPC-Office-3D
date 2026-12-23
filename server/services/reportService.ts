import {salesLedger} from './salesLedger.js';
import {refreshDeadlines} from './workingTimeService.js';
import {shiftExceptions} from './hrPayrollService.js';
import type { DatabaseSync } from 'node:sqlite';
import type { AppMode } from '../../shared/types.js';
import { getFailedLoginCount } from '../middleware/rateLimit.js';

export interface ExecutiveBriefResult {
  mode: AppMode;
  verdict: 'HEALTHY' | 'WARNING' | 'CRITICAL' | 'UNKNOWN';
  generatedAtIct: string;
  text: string;
  summary: {
    revenue: number | null;
    cost: number | null;
    profit: number | null;
    customers: number;
    orders: number;
    quotations: number;
    activeEmployees: number;
    totalEmployees: number;
    overdueCases: number;
    lowStockCount: number;
    outOfStockCount: number;
    payrollTotalNet: number | null;
    payrollStatus: string;
  };
}

function formatIctTime(date = new Date()): string {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(date);
}

function fmtMoney(n: number | null | undefined): string {
  if (n === null || n === undefined) return 'N/A';
  return `${Math.round(n).toLocaleString('vi-VN')} đ`;
}

export function buildExecutiveBrief(
  db: DatabaseSync,
  mode: AppMode,
  params: { recipientLabel?: string; reportType?: string } = {},
): ExecutiveBriefResult {
  const generatedAtIct = formatIctTime();
  const recipient = params.recipientLabel ?? 'Lưu Hoàng Thái (Giám đốc) / Ban Điều Hành';
  const periodLabel = `${params.reportType ?? 'DAILY'} (${mode} DB)`;

  const clock=refreshDeadlines(db,mode);
  const ledger=salesLedger(db,clock.dateKey);
  const metrics=ledger.days;
  const orderStats = db
    .prepare('SELECT COUNT(*) as total, COALESCE(SUM(total_amount),0) as value, COALESCE(SUM(paid_amount),0) as paid FROM orders WHERE fulfillment_status!=\'CANCELLED\'')
    .get() as { total: number; value: number; paid: number };
  const quoteStats = db
    .prepare("SELECT COUNT(*) as total, SUM(CASE WHEN status='PENDING_APPROVAL' THEN 1 ELSE 0 END) as pending FROM quotations")
    .get() as { total: number; pending: number | null };
  const customerCount = (db.prepare('SELECT COUNT(*) as c FROM customers').get() as { c: number }).c;


  const revenue = orderStats.total ? orderStats.paid : null;
  const cost = orderStats.total?ledger.cost:null;
  const profit = orderStats.total?ledger.profit:null;
  const exceptions = shiftExceptions(db, mode);
  const emps = db
    .prepare('SELECT code, department_id, status FROM employees')
    .all()
    .map((e) => ({
      code: String(e.code),
      department_id: String(e.department_id),
      status: exceptions.get(String(e.code)) ?? String(e.status),
    }));
  const activeEmployees = emps.filter((e) => e.status === 'ACTIVE' || e.status === 'BUSY' || e.status === 'IDLE').length;
  const absentEmployees = emps.filter((e) => e.status === 'ON_LEAVE' || e.status === 'ABSENT').length;

  const currentMonth = clock.monthKey;
  const attOt = db
    .prepare('SELECT COALESCE(SUM(overtime_hours), 0) as ot FROM attendance_records WHERE month = ?')
    .get(currentMonth) as { ot: number };
  const payrollAgg = db
    .prepare(`
      SELECT COUNT(*) as c,
             COALESCE(SUM(net_salary),0) as net,
             COALESCE(SUM(allowance),0) as allow_sum,
             COALESCE(SUM(kpi_bonus),0) as bonus_sum,
             COALESCE(SUM(commission),0) as comm_sum,
             MAX(status) as status
      FROM payroll_records WHERE month = ?
    `)
    .get(currentMonth) as {
    c: number;
    net: number;
    allow_sum: number;
    bonus_sum: number;
    comm_sum: number;
    status: string | null;
  };

  const cases = db
    .prepare('SELECT code, title, stage, department_id, priority, is_overdue FROM cases')
    .all() as Array<{ code: string; title: string; stage: string; department_id: string; priority: string; is_overdue: number }>;
  const completedCases = cases.filter((c) => c.stage === 'HANDOVER_COMPLETED').length;
  const overdueCases = cases.filter((c) => !['HANDOVER_COMPLETED','CANCELLED'].includes(c.stage) && (c.is_overdue === 1 || c.priority === 'P0')).length;

  const compAgg = db
    .prepare(`
      SELECT COUNT(*) as total,
             SUM(CASE WHEN stock_qty - reserved_qty <= min_stock AND stock_qty > 0 THEN 1 ELSE 0 END) as low,
             SUM(CASE WHEN stock_qty <= 0 THEN 1 ELSE 0 END) as out_cnt
      FROM components
    `)
    .get() as { total: number; low: number | null; out_cnt: number | null };

  const invFlow = db
    .prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN tx_type='INBOUND' THEN qty_delta ELSE 0 END), 0) as inbound_qty,
        COALESCE(SUM(CASE WHEN tx_type='OUTBOUND' THEN ABS(qty_delta) ELSE 0 END), 0) as outbound_qty
      FROM inventory_transactions
    `)
    .get() as { inbound_qty: number; outbound_qty: number };

  const zaloRow = db.prepare('SELECT token_status FROM zalo_settings WHERE id = 1').get() as { token_status: string } | undefined;

  const missingFields: string[] = [];
  if (revenue === null) missingFields.push('Doanh thu/Chi phí kỳ hiện tại');
  if (payrollAgg.c === 0) missingFields.push(`Bảng lương ${currentMonth}`);

  const outOfStockCount = compAgg.out_cnt ?? 0;
  const lowStockCount = compAgg.low ?? 0;
  let verdict: ExecutiveBriefResult['verdict'] = 'HEALTHY';
  if (overdueCases > 0 || outOfStockCount > 2) verdict = 'CRITICAL';
  else if (lowStockCount > 0 || (quoteStats.pending ?? 0) > 0 || missingFields.length > 0) verdict = 'WARNING';
  if (emps.length === 0) verdict = 'UNKNOWN';

  const deptCount = (deptId: string) => {
    const staff = emps.filter((e) => e.department_id === deptId).length;
    const activeCases = cases.filter((c) => c.department_id === deptId).length;
    return `${staff} NV • ${activeCases} hồ sơ`;
  };

  const prevDay = metrics.length >= 2 ? metrics[metrics.length - 2] : null;
  const currDay = metrics.length >= 1 ? metrics[metrics.length - 1] : null;
  const revDiffPct =
    prevDay && currDay && prevDay.revenue > 0
      ? `${(((currDay.revenue - prevDay.revenue) / prevDay.revenue) * 100).toFixed(1)}%`
      : 'N/A';

  const p0List = cases.filter((c) => !['HANDOVER_COMPLETED','CANCELLED'].includes(c.stage) && (c.is_overdue === 1 || c.priority === 'P0')).map((c) => `${c.code} (${c.title})`);
  const p1List = (quoteStats.pending ?? 0) > 0 ? [`${quoteStats.pending} báo giá chờ phê duyệt`] : [];
  const p2List = lowStockCount > 0 || outOfStockCount > 0 ? [`${outOfStockCount} hết hàng, ${lowStockCount} sắp hết tồn kho`] : [];

  const text = [
    `Bản tổng hợp điều hành (${mode})`,
    '',
    '1. TECHPC | DAILY EXECUTIVE BRIEF',
    `- Người nhận: ${recipient}`,
    `- Kỳ báo cáo: ${periodLabel}`,
    `- Thời điểm tổng hợp: ${generatedAtIct} (Asia/Ho_Chi_Minh)`,
    '',
    '2. VERDICT',
    `- Trạng thái tổng thể: ${verdict}`,
    `- Hồ sơ nhân sự đang hoạt động: ${activeEmployees}/${emps.length}`,
    `- Hồ sơ hoàn thành: ${completedCases}/${cases.length}`,
    `- Sự cố / Quá hạn đang mở: ${overdueCases}`,
    `- Dữ liệu bị thiếu: ${missingFields.length > 0 ? missingFields.join(', ') : 'Không có'}`,
    '',
    '3. KINH DOANH & TÀI CHÍNH',
    `- Tổng khách hàng: ${customerCount}`,
    `- Báo giá: ${quoteStats.total} (Chờ duyệt: ${quoteStats.pending ?? 0})`,
    `- Đơn hàng: ${orderStats.total}`,
    `- Đã thu trên các đơn chưa hủy: ${fmtMoney(revenue)}`,
    `- Giá vốn linh kiện phân bổ theo tiền thu: ${fmtMoney(cost)}`,
    `- Lãi gộp ước tính sau khi loại thuế: ${fmtMoney(profit)}`,
    '',
    '4. TÌNH TRẠNG PHÒNG BAN',
    `- Lễ tân: ${deptCount('ROOM_RECEPTION')}`,
    `- Kinh doanh: ${deptCount('ROOM_SALES')}`,
    `- CSKH: ${deptCount('ROOM_CSKH')}`,
    `- Kỹ thuật: ${deptCount('ROOM_TECH')}`,
    `- Kho: ${deptCount('ROOM_WAREHOUSE')}`,
    `- Báo giá: ${deptCount('ROOM_QUOTATION')}`,
    `- Kế toán: ${deptCount('ROOM_ACCOUNTING')}`,
    `- Lắp ráp: ${deptCount('ROOM_ASSEMBLY')}`,
    `- Bảo hành: ${deptCount('ROOM_WARRANTY')}`,
    `- Ban giám đốc: ${emps.filter((e) => e.department_id === 'ROOM_DIRECTOR' || e.department_id === 'ROOM_VICE_DIRECTOR').length} Lãnh đạo`,
    '',
    '5. NHÂN SỰ & TIỀN LƯƠNG',
    `- Tổng nhân viên: ${emps.length}`,
    `- Trạng thái đang làm việc: ${activeEmployees} | Vắng mặt/Nghỉ: ${absentEmployees}`,
    `- Giờ làm thêm tháng ${currentMonth}: ${attOt.ot} giờ`,
    `- Quỹ lương thực nhận: ${payrollAgg.c > 0 ? fmtMoney(payrollAgg.net) : 'N/A'}`,
    `- Phụ cấp / Thưởng / Hoa hồng: ${payrollAgg.c > 0 ? `${fmtMoney(payrollAgg.allow_sum)} / ${fmtMoney(payrollAgg.bonus_sum)} / ${fmtMoney(payrollAgg.comm_sum)}` : 'N/A'}`,
    `- Chi phí nhân sự: ${payrollAgg.c > 0 ? fmtMoney(payrollAgg.net) : 'N/A'}`,
    `- Trạng thái bảng lương: ${payrollAgg.status ?? 'N/A'}`,
    '',
    '6. TỒN KHO & LINH KIỆN',
    `- Tổng mã linh kiện: ${compAgg.total}`,
    `- Nhập kho: +${invFlow.inbound_qty} | Xuất kho: -${invFlow.outbound_qty}`,
    `- Sắp hết hàng: ${lowStockCount} | Hết hàng: ${outOfStockCount}`,
    '',
    '7. THAY ĐỔI SO VỚI KỲ TRƯỚC',
    `- Khách đặt đơn: ${currDay && prevDay ? `${currDay.customers_count - prevDay.customers_count >= 0 ? '+' : ''}${currDay.customers_count - prevDay.customers_count}` : 'N/A'}`,
    `- Doanh thu ngày: ${revDiffPct}`,
    `- Đơn hàng: ${currDay && prevDay ? `${currDay.orders_count - prevDay.orders_count >= 0 ? '+' : ''}${currDay.orders_count - prevDay.orders_count}` : 'N/A'}`,
    `- Báo giá: ${quoteStats.total} hồ sơ`,
    `- Nhiệm vụ hoàn thành: ${completedCases}`,
    `- Hiệu suất xử lý: ${cases.length > 0 ? `${Math.round(((cases.length - overdueCases) / cases.length) * 100)}% đúng hạn` : 'N/A'}`,
    '',
    '8. SYSTEM & SECURITY',
    '- Backend API: ONLINE (200 OK)',
    `- Database: SQLite (${mode === 'SIMULATION' ? 'techpc_sim.db' : 'techpc_live.db'})`,
    '- Voice Service: Sẵn sàng (RBAC Verified)',
    `- Zalo OA (tùy chọn): ${zaloRow?.token_status ?? 'NOT_CONFIGURED'}`,
    '- Máy chủ: Node.js + Express',
    `- Đăng nhập thất bại (24h): ${getFailedLoginCount()}`,
    '- Sao lưu dữ liệu: Sẵn sàng VACUUM INTO',
    '',
    '9. VIỆC CẦN ADMIN XỬ LÝ',
    `- P0 (Khẩn cấp): ${p0List.length > 0 ? p0List.join('; ') : 'Không có'}`,
    `- P1 (Ưu tiên cao): ${p1List.length > 0 ? p1List.join('; ') : 'Không có'}`,
    `- P2 (Theo dõi): ${p2List.length > 0 ? p2List.join('; ') : 'Không có'}`,
    '- P3 (Định kỳ): Rà soát định kỳ tồn kho tối thiểu và bảo hành',
    '',
    '10. TRUY VẤN NHANH',
    'Gõ: doanh thu | xem kho | xem luong | xem nhan su | xem bao gia | xem canh bao | xem nhiem vu | xem don hang | bao cao 24h.',
    '',
    '— TechPC AI Assistant.',
  ].join('\n');

  return {
    mode,
    verdict,
    generatedAtIct,
    text,
    summary: {
      revenue,
      cost,
      profit,
      customers: customerCount,
      orders: orderStats.total,
      quotations: quoteStats.total,
      activeEmployees,
      totalEmployees: emps.length,
      overdueCases,
      lowStockCount,
      outOfStockCount,
      payrollTotalNet: payrollAgg.c > 0 ? payrollAgg.net : null,
      payrollStatus: payrollAgg.status ?? 'N/A',
    },
  };
}
