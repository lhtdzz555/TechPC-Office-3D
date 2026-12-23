import { Router } from 'express';
import { hashPassword, verifyPassword } from '../db/seed.js';
import {
  attachModeDb,
  isUsingDefaultJwtSecret,
  requireAuth,
  requirePermission,
  signToken,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import { writeAuditLog } from '../middleware/audit.js';
import { createRateLimiter, getFailedLoginCount, recordFailedLogin } from '../middleware/rateLimit.js';
import type { DepartmentId, UserRole } from '../../shared/types.js';

const router = Router();
const loginLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 25, keyPrefix: 'login' });

router.use(attachModeDb);

router.post('/login', loginLimiter, (req, res) => {
  const authed = req as AuthenticatedRequest;
  const { username, password } = (req.body ?? {}) as { username?: string; password?: string };

  if (!username || !password) {
    res.status(400).json({ error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.' });
    return;
  }

  const row = authed.db
    .prepare('SELECT id, username, password_hash, employee_code, full_name, role, department_id, is_active FROM users WHERE username = ?')
    .get(username.trim()) as
    | {
        id: number;
        username: string;
        password_hash: string;
        employee_code: string;
        full_name: string;
        role: UserRole;
        department_id: DepartmentId;
        is_active: number;
      }
    | undefined;

  if (!row || !row.is_active || !verifyPassword(password, row.password_hash)) {
    recordFailedLogin();
    writeAuditLog(
      authed.db,
      { username: username.trim(), role: 'ANONYMOUS', ip: req.ip },
      'LOGIN_FAILED',
      'AUTH',
      username.trim(),
      'Đăng nhập thất bại do sai tài khoản hoặc mật khẩu.',
    );
    res.status(401).json({ error: 'Tên đăng nhập hoặc mật khẩu không chính xác.' });
    return;
  }

  const user = {
    id: row.id,
    username: row.username,
    employeeCode: row.employee_code,
    fullName: row.full_name,
    role: row.role,
    departmentId: row.department_id,
  };
  const isDefaultDemoPassword =
    password === 'Admin@123' || password === 'TechPC@123' || password === 'Sales@123' || password === 'Tech@123';
  if (authed.appMode === 'LIVE' && process.env.NODE_ENV === 'production' && isDefaultDemoPassword) {
    writeAuditLog(
      authed.db,
      { username: user.username, role: user.role, ip: req.ip },
      'LOGIN_BLOCKED_DEFAULT_PASSWORD',
      'AUTH',
      user.username,
      'Chặn đăng nhập LIVE Production bằng mật khẩu mặc định',
    );
    res.status(403).json({
      error: 'Môi trường LIVE Production không cho phép đăng nhập bằng mật khẩu mặc định. Vui lòng đổi mật khẩu quản trị.',
    });
    return;
  }

  const token = signToken(user);

  writeAuditLog(
    authed.db,
    { username: user.username, role: user.role, ip: req.ip },
    'LOGIN_SUCCESS',
    'AUTH',
    user.username,
    `Đăng nhập thành công (${authed.appMode})`,
  );

  res.json({
    token,
    user,
    mode: authed.appMode,
    securityAdvisory:
      authed.appMode === 'LIVE' && (isDefaultDemoPassword || isUsingDefaultJwtSecret())
        ? 'Cảnh báo bảo mật LIVE: Đang dùng mật khẩu mẫu hoặc JWT_SECRET mặc định (chỉ dùng nội bộ/dev, bắt buộc đổi khi Production).'
        : undefined,
  });
});

router.post('/change-password', requireAuth, (req, res) => {
  const authed = req as AuthenticatedRequest;
  const { currentPassword, newPassword } = (req.body ?? {}) as {
    currentPassword?: string;
    newPassword?: string;
  };
  if (!currentPassword || !newPassword || newPassword.length < 8) {
    res.status(400).json({ error: 'Mật khẩu mới phải có tối thiểu 8 ký tự.' });
    return;
  }
  const row = authed.db
    .prepare('SELECT id, password_hash FROM users WHERE id = ?')
    .get(authed.user!.id) as { id: number; password_hash: string } | undefined;
  if (!row || !verifyPassword(currentPassword, row.password_hash)) {
    res.status(401).json({ error: 'Mật khẩu hiện tại không chính xác.' });
    return;
  }
  authed.db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), row.id);
  writeAuditLog(authed.db, req, 'PASSWORD_CHANGED', 'AUTH', authed.user!.username, 'Đổi mật khẩu tài khoản thành công');
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  const authed = req as AuthenticatedRequest;
  res.json({ user: authed.user, mode: authed.appMode });
});

router.get('/audit-logs', requireAuth, requirePermission('audit:read'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const limit = Math.min(200, Math.max(1, Number(req.query.limit || 50)));
  const rows = authed.db
    .prepare(
      'SELECT id, actor_username, actor_role, action, resource_type, resource_id, details, ip_address, created_at FROM audit_logs ORDER BY id DESC LIMIT ?',
    )
    .all(limit) as Array<{
    id: number;
    actor_username: string;
    actor_role: string;
    action: string;
    resource_type: string;
    resource_id: string;
    details: string;
    ip_address: string;
    created_at: string;
  }>;

  res.json({
    logs: rows.map((r) => ({
      id: r.id,
      actorUsername: r.actor_username,
      actorRole: r.actor_role,
      action: r.action,
      resourceType: r.resource_type,
      resourceId: r.resource_id,
      details: r.details,
      ipAddress: r.ip_address,
      createdAt: r.created_at,
    })),
    failedLogins24h: getFailedLoginCount(),
  });
});

export default router;
