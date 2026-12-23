import type { AttendanceRecord, Employee, PayrollRecord } from './types.js';

export interface PayrollInput {
  employee: Employee;
  attendance: AttendanceRecord;
  salesRevenueContributed: number;
  commissionRate?: number;
  manualDeduction?: number;
}

/**
 * Công thức chính thức:
 * Lương thực nhận = Lương theo công + Phụ cấp + Thưởng + Hoa hồng + Tiền làm thêm - Các khoản khấu trừ hợp lệ
 */
export function calculateEmployeePayroll(input: PayrollInput): Omit<PayrollRecord, 'id'> {
  const { employee, attendance, salesRevenueContributed } = input;
  const standardDays = Math.max(1, attendance.standardDays || 26);
  const workDays = Math.max(0, Math.min(standardDays + 4, attendance.workDays));

  // Lương theo công
  const proratedSalary = Math.round((employee.baseSalary / standardDays) * workDays);

  // Phụ cấp (tỷ lệ theo công nếu làm dưới 50% tháng, đủ nếu >= 50%)
  const allowance = workDays >= standardDays * 0.5 ? employee.allowance : Math.round(employee.allowance * 0.5);

  // Thưởng KPI (KPI >= 90 -> 15% lương cơ bản, >= 80 -> 8%, >= 70 -> 3%, dưới 70 -> 0)
  let kpiRate = 0;
  if (employee.kpiScore >= 90) kpiRate = 0.15;
  else if (employee.kpiScore >= 80) kpiRate = 0.08;
  else if (employee.kpiScore >= 70) kpiRate = 0.03;
  const kpiBonus = Math.round(employee.baseSalary * kpiRate);

  // Hoa hồng doanh số (mặc định 1.5% doanh số đóng góp cho Sales/CSKH/Quotation/Showroom, hoặc rate truyền vào)
  const effectiveCommissionRate =
    input.commissionRate ??
    (['ROOM_SALES', 'ROOM_SHOWROOM', 'ROOM_QUOTATION', 'ROOM_CSKH'].includes(employee.departmentId) ? 0.015 : 0);
  const commission = Math.round(Math.max(0, salesRevenueContributed) * effectiveCommissionRate);

  // Tiền làm thêm: đơn giá giờ * 1.5 (theo quy định Luật Lao động Việt Nam ngày thường)
  const hourlyRate = employee.baseSalary / (standardDays * 8);
  const overtimePay = Math.round(Math.max(0, attendance.overtimeHours) * hourlyRate * 1.5);

  // Các khoản khấu trừ hợp lệ (BHXH 8% + BHYT 1.5% + BHTN 1% trên lương cơ bản = 10.5% + khấu trừ khác nếu có)
  const socialInsurance = Math.round(employee.baseSalary * 0.105);
  const extraDeduction = Math.max(0, input.manualDeduction ?? 0);
  const deductions = socialInsurance + extraDeduction;

  const netSalary = Math.max(
    0,
    proratedSalary + allowance + kpiBonus + commission + overtimePay - deductions,
  );

  return {
    month: attendance.month,
    employeeId: employee.id,
    employeeCode: employee.code,
    employeeName: employee.fullName,
    departmentId: employee.departmentId,
    roleTitle: employee.roleTitle,
    baseSalary: employee.baseSalary,
    workDays,
    standardDays,
    proratedSalary,
    allowance,
    kpiBonus,
    commission,
    overtimePay,
    deductions,
    netSalary,
    status: 'DRAFT',
  };
}
