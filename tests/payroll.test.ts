import { describe, expect, it } from 'vitest';
import { calculateEmployeePayroll } from '../shared/payroll';
import type { AttendanceRecord, Employee } from '../shared/types';

const sampleEmp: Employee = {
  id: 1,
  code: 'NV-007',
  fullName: 'Nguyễn Văn Long',
  gender: 'Nam',
  roleTitle: 'Trưởng phòng Kinh doanh',
  rbacRole: 'SALES',
  departmentId: 'ROOM_SALES',
  seatX: 0,
  seatY: 0,
  seatZ: 0,
  seatRotY: 0,
  appearance: { skinTone: '#F1C2A0', hairColor: '#1E293B', hairStyle: 'parted', outfitTop: '#1E3A8A', outfitBottom: '#1E293B' },
  baseSalary: 26000000,
  allowance: 2500000,
  kpiScore: 95,
  currentTask: 'Tư vấn',
  activityState: 'Work',
  status: 'ACTIVE',
  workHistory: [],
};

const sampleAtt: AttendanceRecord = {
  id: 1,
  employeeId: 1,
  employeeCode: 'NV-007',
  month: '2026-12',
  workDays: 26,
  standardDays: 26,
  leaveDays: 0,
  absentDays: 0,
  overtimeHours: 8,
  shiftType: 'HC',
};

describe('Vietnamese Payroll Formula Verification', () => {
  it('computes net salary exactly as: prorated + allowance + kpiBonus + commission + overtime - deductions', () => {
    const res = calculateEmployeePayroll({
      employee: sampleEmp,
      attendance: sampleAtt,
      salesRevenueContributed: 100_000_000,
    });

    // Base 26M, 26/26 days -> prorated = 26,000,000
    expect(res.proratedSalary).toBe(26_000_000);
    // Allowance = 2,500,000
    expect(res.allowance).toBe(2_500_000);
    // KPI 95 >= 90 -> 15% of 26M = 3,900,000
    expect(res.kpiBonus).toBe(3_900_000);
    // Sales dept 1.5% of 100M = 1,500,000
    expect(res.commission).toBe(1_500_000);
    // Hourly = 26M / (26*8) = 125,000 * 8h * 1.5 = 1,500,000
    expect(res.overtimePay).toBe(1_500_000);
    // Insurance deductions 10.5% of 26M = 2,730,000
    expect(res.deductions).toBe(2_730_000);

    expect(res.netSalary).toBe(
      res.proratedSalary + res.allowance + res.kpiBonus + res.commission + res.overtimePay - res.deductions,
    );
  });
});
