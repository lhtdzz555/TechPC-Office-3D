import type { UserRole } from './types.js';

export type Permission =
  | 'dashboard:view'
  | 'office3d:view'
  | 'office3d:control'
  | 'cases:read'
  | 'cases:write'
  | 'cases:advance'
  | 'catalog:read'
  | 'catalog:write'
  | 'inventory:read'
  | 'inventory:inbound'
  | 'inventory:outbound'
  | 'inventory:reserve'
  | 'quotations:read'
  | 'quotations:write'
  | 'quotations:approve'
  | 'orders:read'
  | 'orders:cancel'
  | 'orders:payment'
  | 'hr:read_all'
  | 'payroll:read_self'
  | 'payroll:read_all'
  | 'payroll:calculate'
  | 'payroll:approve'
  | 'voice:execute'
  | 'zalo:manage'
  | 'zalo:send_report'
  | 'reports:read'
  | 'settings:manage'
  | 'simulation:control'
  | 'backup:run'
  | 'audit:read';

const ALL_PERMISSIONS: Permission[] = [
  'dashboard:view',
  'office3d:view',
  'office3d:control',
  'cases:read',
  'cases:write',
  'cases:advance',
  'catalog:read',
  'catalog:write',
  'inventory:read',
  'inventory:inbound',
  'inventory:outbound',
  'inventory:reserve',
  'quotations:read',
  'quotations:write',
  'quotations:approve',
  'orders:read',
  'orders:cancel',
  'orders:payment',
  'hr:read_all',
  'payroll:read_self',
  'payroll:read_all',
  'payroll:calculate',
  'payroll:approve',
  'voice:execute',
  'zalo:manage',
  'zalo:send_report',
  'reports:read',
  'settings:manage',
  'simulation:control',
  'backup:run',
  'audit:read',
];

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  ADMIN: ALL_PERMISSIONS,
  DIRECTOR: ALL_PERMISSIONS,
  VICE_DIRECTOR: [
    'dashboard:view',
    'office3d:view',
    'office3d:control',
    'cases:read',
    'cases:write',
    'cases:advance',
    'catalog:read',
    'catalog:write',
    'inventory:read',
    'inventory:reserve',
    'quotations:read',
    'quotations:write',
    'quotations:approve',
    'orders:read',
    'orders:cancel',
    'orders:payment',
    'hr:read_all',
    'payroll:read_self',
    'payroll:read_all',
    'payroll:approve',
    'voice:execute',
    'zalo:send_report',
    'reports:read',
    'simulation:control',
    'audit:read',
  ],
  SALES: [
    'dashboard:view',
    'office3d:view',
    'cases:read',
    'cases:write',
    'cases:advance',
    'catalog:read',
    'inventory:read',
    'inventory:reserve',
    'quotations:read',
    'quotations:write',
    'orders:read',
    'payroll:read_self',
    'voice:execute',
    'reports:read',
  ],
  TECH: [
    'dashboard:view',
    'office3d:view',
    'cases:read',
    'cases:advance',
    'catalog:read',
    'inventory:read',
    'quotations:read',
    'orders:read',
    'payroll:read_self',
    'voice:execute',
  ],
  WAREHOUSE: [
    'dashboard:view',
    'office3d:view',
    'cases:read',
    'cases:advance',
    'catalog:read',
    'catalog:write',
    'inventory:read',
    'inventory:inbound',
    'inventory:outbound',
    'inventory:reserve',
    'orders:read',
    'payroll:read_self',
    'voice:execute',
  ],
  ACCOUNTING: [
    'dashboard:view',
    'office3d:view',
    'cases:read',
    'quotations:read',
    'quotations:approve',
    'orders:read',
    'orders:payment',
    'hr:read_all',
    'payroll:read_self',
    'payroll:read_all',
    'payroll:calculate',
    'payroll:approve',
    'reports:read',
    'voice:execute',
  ],
  HR: [
    'dashboard:view',
    'office3d:view',
    'hr:read_all',
    'payroll:read_self',
    'payroll:read_all',
    'payroll:calculate',
    'reports:read',
    'voice:execute',
  ],
  CSKH: [
    'dashboard:view',
    'office3d:view',
    'cases:read',
    'cases:write',
    'cases:advance',
    'catalog:read',
    'quotations:read',
    'orders:read',
    'payroll:read_self',
    'voice:execute',
  ],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Quản trị hệ thống',
  DIRECTOR: 'Giám đốc',
  VICE_DIRECTOR: 'Phó giám đốc',
  SALES: 'Kinh doanh & Báo giá',
  TECH: 'Kỹ thuật & Lắp ráp',
  WAREHOUSE: 'Thủ kho linh kiện',
  ACCOUNTING: 'Kế toán tài chính',
  HR: 'Nhân sự & Tiền lương',
  CSKH: 'CSKH & Bàn giao',
};
