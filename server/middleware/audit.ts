import type { Request } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import type { AuthenticatedRequest } from './auth.js';

export function writeAuditLog(
  db: DatabaseSync,
  reqOrActor: Request | { username: string; role: string; ip?: string },
  action: string,
  resourceType: string,
  resourceId: string,
  details: string,
): void {
  let username = 'anonymous';
  let role = 'GUEST';
  let ip = '127.0.0.1';

  if ('user' in reqOrActor || 'headers' in reqOrActor) {
    const req = reqOrActor as AuthenticatedRequest;
    username = req.user?.username ?? 'anonymous';
    role = req.user?.role ?? 'GUEST';
    ip = req.ip || req.socket?.remoteAddress || '127.0.0.1';
  } else {
    username = reqOrActor.username;
    role = reqOrActor.role;
    ip = reqOrActor.ip ?? '127.0.0.1';
  }

  db.prepare(`
    INSERT INTO audit_logs (actor_username, actor_role, action, resource_type, resource_id, details, ip_address, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(username, role, action, resourceType, resourceId, details, ip, new Date().toISOString());
}

export function writeActivityLog(
  db: DatabaseSync,
  source: 'SIMULATION' | 'LIVE' | 'VOICE' | 'ZALO' | 'SYSTEM',
  actorCode: string,
  departmentId: string | null,
  caseCode: string | null,
  message: string,
  level: 'INFO' | 'WARN' | 'ERROR' = 'INFO',
): void {
  db.prepare(`
    INSERT INTO activity_logs (source, actor_code, department_id, case_code, message, level, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(source, actorCode, departmentId, caseCode, message, level, new Date().toISOString());
}
