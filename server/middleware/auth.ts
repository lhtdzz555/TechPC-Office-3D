import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import type { DatabaseSync } from 'node:sqlite';
import type { AppMode, AuthUser, UserRole } from '../../shared/types.js';
import { hasPermission, type Permission } from '../../shared/rbac.js';
import { dbManager } from '../db/connection.js';

const DEFAULT_DEV_JWT = 'techpc-office-3d-dev-secret-change-in-prod-2026';
const JWT_SECRET = process.env.JWT_SECRET || DEFAULT_DEV_JWT;

export function isUsingDefaultJwtSecret(): boolean {
  return !process.env.JWT_SECRET || process.env.JWT_SECRET === DEFAULT_DEV_JWT;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
  appMode: AppMode;
  db: DatabaseSync;
}

export function signToken(user: AuthUser): string {
  return jwt.sign(
    {
      id: user.id,
      username: user.username,
      employeeCode: user.employeeCode,
      fullName: user.fullName,
      role: user.role,
      departmentId: user.departmentId,
    },
    JWT_SECRET,
    { expiresIn: '12h' },
  );
}

export function verifyToken(token: string): AuthUser {
  return jwt.verify(token, JWT_SECRET) as AuthUser;
}

export function attachModeDb(req: Request, res: Response, next: NextFunction): void {
  const authed = req as AuthenticatedRequest;
  const headerMode = String(req.headers['x-techpc-mode'] || req.query.mode || 'SIMULATION').toUpperCase();
  const mode: AppMode = headerMode === 'LIVE' ? 'LIVE' : 'SIMULATION';
  if (mode === 'LIVE' && process.env.NODE_ENV === 'production' && isUsingDefaultJwtSecret()) {
    res.status(503).json({
      error: 'Môi trường LIVE Production yêu cầu cấu hình JWT_SECRET riêng biệt trong biến môi trường (.env).',
    });
    return;
  }
  authed.appMode = mode;
  authed.db = dbManager.getDb(mode);
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authed = req as AuthenticatedRequest;
  const authHeader = req.headers.authorization;
  const queryToken = typeof req.query.token === 'string' ? req.query.token : undefined;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : queryToken;

  if (!token) {
    res.status(401).json({ error: 'Vui lòng đăng nhập để truy cập hệ thống.' });
    return;
  }

  try {
    authed.user = verifyToken(token);
    next();
  } catch {
    res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
  }
}

export function requirePermission(permission: Permission) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authed = req as AuthenticatedRequest;
    if (!authed.user) {
      res.status(401).json({ error: 'Chưa xác thực người dùng.' });
      return;
    }
    if (!hasPermission(authed.user.role as UserRole, permission)) {
      res.status(403).json({
        error: `Tài khoản quyền ${authed.user.role} không có quyền thực hiện thao tác (${permission}).`,
      });
      return;
    }
    next();
  };
}
