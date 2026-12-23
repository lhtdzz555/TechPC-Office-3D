import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { AppMode } from '../../shared/types.js';
import { buildExecutiveBrief } from './reportService.js';
import { listDailyAttendance, shiftExceptions } from './hrPayrollService.js';
import { listEnterpriseEvents, scanAndTriggerEnterpriseEvents } from './meetingEventService.js';
import { writeActivityLog } from '../middleware/audit.js';
import { sseHub } from './sseHub.js';

export type ZaloTokenStatus =
  | 'NOT_CONFIGURED'
  | 'ADAPTER_READY'
  | 'CONNECTED'
  | 'TOKEN_EXPIRED'
  | 'ERROR';

export interface ZaloRecipient {
  recipientId: string;
  name: string;
  role: string;
  enabled: boolean;
}

function stripVn(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

// Runtime token holder allowing OAuth v4 refresh without overwriting .env file
let runtimeAccessToken: string | null = null;
let runtimeRefreshToken: string | null = null;

function getEffectiveAccessToken(): string {
  return runtimeAccessToken || process.env.ZALO_ACCESS_TOKEN || '';
}

function getEffectiveRefreshToken(): string {
  return runtimeRefreshToken || process.env.ZALO_REFRESH_TOKEN || '';
}

export function getZaloSettings(db: DatabaseSync) {
  const row = db.prepare('SELECT * FROM zalo_settings WHERE id = 1').get() as Record<string, unknown>;
  const oaId = String(row.oa_id || process.env.ZALO_OA_ID || '');
  const appId = String(row.app_id || process.env.ZALO_APP_ID || '');
  const storedStatus = String(row.token_status || 'NOT_CONFIGURED') as ZaloTokenStatus;

  // Never falsely report CONNECTED if no access token is present or connection hasn't been verified!
  let effectiveStatus: ZaloTokenStatus = storedStatus;
  if (!oaId && !getEffectiveAccessToken()) {
    effectiveStatus = 'NOT_CONFIGURED';
  } else if (effectiveStatus === 'CONNECTED' && !getEffectiveAccessToken()) {
    effectiveStatus = oaId ? 'ADAPTER_READY' : 'NOT_CONFIGURED';
  } else if (effectiveStatus === 'NOT_CONFIGURED' && (oaId || getEffectiveAccessToken())) {
    effectiveStatus = 'ADAPTER_READY';
  }

  return {
    oaId,
    appId,
    hasAccessToken: Boolean(getEffectiveAccessToken()),
    hasRefreshToken: Boolean(getEffectiveRefreshToken()),
    hasWebhookSecret: Boolean(row.webhook_secret || process.env.ZALO_WEBHOOK_SECRET),
    apiBaseUrl: String(row.api_base_url || 'https://openapi.zalo.me/v3.0'),
    tokenStatus: effectiveStatus,
    lastVerifiedAt: row.last_verified_at ? String(row.last_verified_at) : null,
    lastError: String(row.last_error || ''),
    allowedRecipients: JSON.parse(String(row.allowed_recipients_json || '[]')) as ZaloRecipient[],
    autoScheduleEnabled: Boolean(row.auto_schedule_enabled),
    updatedAt: String(row.updated_at),
  };
}

export function updateZaloSettings(
  db: DatabaseSync,
  params: {
    oaId?: string;
    appId?: string;
    webhookSecret?: string;
    apiBaseUrl?: string;
    allowedRecipients?: ZaloRecipient[];
    autoScheduleEnabled?: boolean;
  },
) {
  const curr = db.prepare('SELECT * FROM zalo_settings WHERE id = 1').get() as Record<string, unknown>;
  const oaId = (params.oaId ?? String(curr.oa_id)).trim();
  const appId = (params.appId ?? String(curr.app_id)).trim();
  const webhookSecret =
    params.webhookSecret !== undefined ? params.webhookSecret : String(curr.webhook_secret);
  const apiBaseUrl = (params.apiBaseUrl ?? String(curr.api_base_url || 'https://openapi.zalo.me/v3.0')).trim();
  const recipients =
    params.allowedRecipients ?? (JSON.parse(String(curr.allowed_recipients_json)) as ZaloRecipient[]);
  const autoSchedule =
    params.autoScheduleEnabled !== undefined
      ? params.autoScheduleEnabled
        ? 1
        : 0
      : Number(curr.auto_schedule_enabled);

  // V19 Rule: Never mark CONNECTED merely because strings were saved; stay ADAPTER_READY until verified!
  const prevStatus = String(curr.token_status || 'NOT_CONFIGURED');
  const tokenStatus: ZaloTokenStatus =
    prevStatus === 'CONNECTED' && getEffectiveAccessToken() && oaId
      ? 'CONNECTED'
      : oaId || appId || getEffectiveAccessToken()
        ? 'ADAPTER_READY'
        : 'NOT_CONFIGURED';

  db.prepare(`
    UPDATE zalo_settings
    SET oa_id = ?, app_id = ?, webhook_secret = ?, api_base_url = ?, token_status = ?,
        allowed_recipients_json = ?, auto_schedule_enabled = ?, updated_at = ?
    WHERE id = 1
  `).run(
    oaId,
    appId,
    webhookSecret,
    apiBaseUrl,
    tokenStatus,
    JSON.stringify(recipients),
    autoSchedule,
    new Date().toISOString(),
  );

  return getZaloSettings(db);
}

/**
 * Attempts official Zalo OAuth v4 Access Token Refresh (`https://oauth.zaloapp.com/v4/oa/access_token`).
 */
export async function refreshZaloAccessToken(db: DatabaseSync): Promise<boolean> {
  const refreshToken = getEffectiveRefreshToken();
  const secretKey = process.env.ZALO_APP_SECRET || '';
  const settings = getZaloSettings(db);
  if (!refreshToken || !secretKey || !settings.appId) {
    return false;
  }

  try {
    const body = new URLSearchParams({
      refresh_token: refreshToken,
      app_id: settings.appId,
      grant_type: 'refresh_token',
    });
    const resp = await fetch('https://oauth.zaloapp.com/v4/oa/access_token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        secret_key: secretKey,
      },
      body: body.toString(),
    });
    const data = (await resp.json()) as {
      access_token?: string;
      refresh_token?: string;
      error_name?: string;
      error_description?: string;
    };
    if (resp.ok && data.access_token) {
      runtimeAccessToken = data.access_token;
      if (data.refresh_token) runtimeRefreshToken = data.refresh_token;
      db.prepare(
        "UPDATE zalo_settings SET token_status = 'CONNECTED', refresh_token_status = 'ACTIVE', last_verified_at = ?, last_error = '' WHERE id = 1",
      ).run(new Date().toISOString());
      return true;
    }
    db.prepare("UPDATE zalo_settings SET token_status = 'TOKEN_EXPIRED', last_error = ? WHERE id = 1").run(
      data.error_description || data.error_name || 'Refresh token failed',
    );
    return false;
  } catch (err) {
    db.prepare("UPDATE zalo_settings SET token_status = 'ERROR', last_error = ? WHERE id = 1").run(
      err instanceof Error ? err.message : 'OAuth refresh network error',
    );
    return false;
  }
}

/**
 * Verifies real connectivity against Zalo OA OpenAPI (`GET https://openapi.zalo.me/v2.0/oa/getoa`).
 */
export async function verifyZaloConnection(db: DatabaseSync) {
  const token = getEffectiveAccessToken();
  const settings = getZaloSettings(db);
  if (!token || !settings.oaId) {
    return {
      ok: false,
      tokenStatus: settings.oaId ? ('ADAPTER_READY' as ZaloTokenStatus) : ('NOT_CONFIGURED' as ZaloTokenStatus),
      message: 'Chưa cấu hình ZALO_ACCESS_TOKEN hoặc OA ID thật trong môi trường.',
    };
  }

  try {
    const resp = await fetch('https://openapi.zalo.me/v2.0/oa/getoa', {
      method: 'GET',
      headers: { access_token: token },
    });
    const payload = (await resp.json()) as { error?: number; message?: string; data?: { oa_id?: string; name?: string } };
    if (resp.ok && payload.error === 0) {
      const nowIso = new Date().toISOString();
      db.prepare(
        "UPDATE zalo_settings SET token_status = 'CONNECTED', last_verified_at = ?, last_error = '' WHERE id = 1",
      ).run(nowIso);
      return {
        ok: true,
        tokenStatus: 'CONNECTED' as ZaloTokenStatus,
        oaName: payload.data?.name,
        message: `Đã xác minh kết nối Zalo OA thành công (${payload.data?.name || settings.oaId}).`,
      };
    }

    const nextStatus: ZaloTokenStatus = payload.error === -216 ? 'TOKEN_EXPIRED' : 'ERROR';
    const errMsg = `Zalo error ${payload.error ?? resp.status}: ${payload.message || 'Unknown error'}`;
    db.prepare('UPDATE zalo_settings SET token_status = ?, last_error = ? WHERE id = 1').run(nextStatus, errMsg);
    return { ok: false, tokenStatus: nextStatus, message: errMsg };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Lỗi mạng khi gọi Zalo OpenAPI';
    db.prepare("UPDATE zalo_settings SET token_status = 'ERROR', last_error = ? WHERE id = 1").run(errMsg);
    return { ok: false, tokenStatus: 'ERROR' as ZaloTokenStatus, message: errMsg };
  }
}

/**
 * Verifies official Zalo Webhook Signature (`X-ZEvent-Signature`).
 * Supports both Zalo OA standard `mac = sha256(appId + data + timestamp + OAsecretKey)`
 * and `HMAC-SHA256(secret, rawBody)` for webhook integrity.
 */
export function verifyZaloWebhookSignature(
  db: DatabaseSync,
  rawBody: string,
  signatureHeader?: string,
  timestampHeader?: string,
): boolean {
  const row = db
    .prepare('SELECT app_id, webhook_secret FROM zalo_settings WHERE id = 1')
    .get() as { app_id: string; webhook_secret: string } | undefined;
  const secret = process.env.ZALO_WEBHOOK_SECRET || row?.webhook_secret || '';
  const appId = process.env.ZALO_APP_ID || row?.app_id || '';

  if (!secret) {
    return !signatureHeader;
  }
  if (!signatureHeader) return false;
  const cleanSig = signatureHeader.replace(/^mac=/i, '').trim();

  // Check 1: HMAC-SHA256(secret, rawBody)
  const hmacHex = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  if (cleanSig.length === hmacHex.length && crypto.timingSafeEqual(Buffer.from(cleanSig), Buffer.from(hmacHex))) {
    return true;
  }

  // Check 2: Official Zalo OA SHA-256(appId + rawBody + timestamp + secret)
  if (timestampHeader) {
    const oaHash = crypto
      .createHash('sha256')
      .update(`${appId}${rawBody}${timestampHeader}${secret}`)
      .digest('hex');
    if (cleanSig.length === oaHash.length && crypto.timingSafeEqual(Buffer.from(cleanSig), Buffer.from(oaHash))) {
      return true;
    }
  }

  return false;
}

export async function sendZaloMessage(
  db: DatabaseSync,
  mode: AppMode,
  params: {
    recipientId: string;
    senderName: string;
    messageText: string;
    dedupeKey?: string;
  },
): Promise<{
  ok: boolean;
  deduplicated?: boolean;
  isSimulated: boolean;
  deliveryMode: string;
  error?: string;
}> {
  const settings = getZaloSettings(db);
  const allowed = settings.allowedRecipients.find(
    (r) => r.recipientId === params.recipientId && r.enabled,
  );
  if (!allowed) {
    throw new Error(`Người nhận ${params.recipientId} chưa được cấp phép trong danh sách Whitelist.`);
  }

  if (params.dedupeKey) {
    const existing = db
      .prepare('SELECT id FROM zalo_messages WHERE dedupe_key = ?')
      .get(params.dedupeKey);
    if (existing) {
      return { ok: true, deduplicated: true, isSimulated: mode === 'SIMULATION', deliveryMode: 'DEDUP_SKIPPED' };
    }
  }

  // V19 HARD SEPARATION: Simulation data NEVER leaves the local machine to real Zalo OA!
  if (mode === 'SIMULATION') {
    db.prepare(`
      INSERT INTO zalo_messages (
        direction, recipient_id, sender_name, message_text, dedupe_key, status, is_simulated, created_at
      ) VALUES ('OUTBOUND', ?, ?, ?, ?, 'SIMULATED_SANDBOX', 1, ?)
    `).run(
      params.recipientId,
      params.senderName,
      params.messageText,
      params.dedupeKey ?? null,
      new Date().toISOString(),
    );
    sseHub.emit(mode, 'ZALO_EVENT', { recipientId: params.recipientId, status: 'SIMULATED_SANDBOX' });
    return { ok: true, isSimulated: true, deliveryMode: 'SIMULATED_SANDBOX' };
  }

  // LIVE MODE: Requires real OA ID & Access Token; checks BOTH HTTP status and Zalo JSON `error === 0`!
  const token = getEffectiveAccessToken();
  if (!token || !settings.oaId) {
    const errMsg = 'Chưa kết nối Zalo OA thật (thiếu ZALO_ACCESS_TOKEN hoặc OA ID trong LIVE).';
    db.prepare(`
      INSERT INTO zalo_messages (
        direction, recipient_id, sender_name, message_text, dedupe_key, status, error_message, is_simulated, retry_count, next_retry_at, created_at
      ) VALUES ('OUTBOUND', ?, ?, ?, ?, 'QUEUED_NOT_CONFIGURED', ?, 0, 0, ?, ?)
    `).run(
      params.recipientId,
      params.senderName,
      params.messageText,
      params.dedupeKey ?? null,
      errMsg,
      new Date(Date.now() + 300_000).toISOString(),
      new Date().toISOString(),
    );
    return { ok: false, isSimulated: false, deliveryMode: 'NOT_CONFIGURED', error: errMsg };
  }

  const attemptSend = async (bearerToken: string) => {
    const resp = await fetch(`${settings.apiBaseUrl}/oa/message/cs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        access_token: bearerToken,
      },
      body: JSON.stringify({
        recipient: { user_id: params.recipientId },
        message: { text: params.messageText.slice(0, 2000) },
      }),
    });
    const body = (await resp.json().catch(() => ({}))) as {
      error?: number;
      message?: string;
      data?: { message_id?: string };
    };
    return { resp, body };
  };

  let status = 'FAILED';
  let errorMsg: string | null = null;
  let zaloMsgId: string | null = null;

  try {
    let { resp, body } = await attemptSend(token);

    // Handle Zalo Token Expired (-216) via automatic OAuth v4 Refresh + 1 immediate retry
    if (body.error === -216) {
      const refreshed = await refreshZaloAccessToken(db);
      if (refreshed) {
        ({ resp, body } = await attemptSend(getEffectiveAccessToken()));
      } else {
        db.prepare("UPDATE zalo_settings SET token_status = 'TOKEN_EXPIRED', last_error = ? WHERE id = 1").run(
          'Access Token Zalo đã hết hạn (-216)',
        );
      }
    }

    if (resp.ok && body.error === 0) {
      status = 'SENT_OA';
      zaloMsgId = body.data?.message_id ?? null;
      db.prepare(
        "UPDATE zalo_settings SET token_status = 'CONNECTED', last_verified_at = ?, last_error = '' WHERE id = 1",
      ).run(new Date().toISOString());
    } else {
      status = 'FAILED_QUEUED_RETRY';
      errorMsg = `HTTP ${resp.status} / Zalo code ${body.error ?? 'N/A'}: ${body.message || 'Gửi thất bại'}`;
      if (body.error !== -216) {
        db.prepare("UPDATE zalo_settings SET token_status = 'ERROR', last_error = ? WHERE id = 1").run(errorMsg);
      }
    }
  } catch (err) {
    status = 'FAILED_QUEUED_RETRY';
    errorMsg = err instanceof Error ? err.message : 'Network error';
    db.prepare("UPDATE zalo_settings SET token_status = 'ERROR', last_error = ? WHERE id = 1").run(errorMsg);
  }

  const nextRetry = status === 'SENT_OA' ? null : new Date(Date.now() + 120_000).toISOString();
  db.prepare(`
    INSERT INTO zalo_messages (
      direction, recipient_id, sender_name, message_text, dedupe_key, status,
      error_message, is_simulated, retry_count, next_retry_at, zalo_msg_id, created_at
    ) VALUES ('OUTBOUND', ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?)
  `).run(
    params.recipientId,
    params.senderName,
    params.messageText,
    params.dedupeKey ?? null,
    status,
    errorMsg,
    nextRetry,
    zaloMsgId,
    new Date().toISOString(),
  );

  sseHub.emit(mode, 'ZALO_EVENT', { recipientId: params.recipientId, status });
  return {
    ok: status === 'SENT_OA',
    isSimulated: false,
    deliveryMode: 'ZALO_OPENAPI_V3',
    error: errorMsg ?? undefined,
  };
}

/**
 * Retries queued failed LIVE Zalo messages up to 3 attempts.
 */
export async function processZaloRetryQueue(db: DatabaseSync) {
  const token = getEffectiveAccessToken();
  const settings = getZaloSettings(db);
  if (!token || !settings.oaId) return;

  const nowIso = new Date().toISOString();
  const pending = db
    .prepare(`
      SELECT id, recipient_id, message_text, retry_count
      FROM zalo_messages
      WHERE is_simulated = 0 AND status = 'FAILED_QUEUED_RETRY' AND retry_count < 3 AND next_retry_at <= ?
      LIMIT 5
    `)
    .all(nowIso) as Array<{ id: number; recipient_id: string; message_text: string; retry_count: number }>;

  for (const item of pending) {
    try {
      const resp = await fetch(`${settings.apiBaseUrl}/oa/message/cs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', access_token: token },
        body: JSON.stringify({
          recipient: { user_id: item.recipient_id },
          message: { text: item.message_text.slice(0, 2000) },
        }),
      });
      const body = (await resp.json().catch(() => ({}))) as { error?: number; message?: string; data?: { message_id?: string } };
      if (resp.ok && body.error === 0) {
        db.prepare(
          "UPDATE zalo_messages SET status = 'SENT_OA', error_message = NULL, next_retry_at = NULL, zalo_msg_id = ? WHERE id = ?",
        ).run(body.data?.message_id ?? null, item.id);
      } else {
        db.prepare(
          'UPDATE zalo_messages SET retry_count = retry_count + 1, error_message = ?, next_retry_at = ? WHERE id = ?',
        ).run(
          `Retry #${item.retry_count + 1} failed (${body.error ?? resp.status})`,
          new Date(Date.now() + 300_000).toISOString(),
          item.id,
        );
      }
    } catch (err) {
      db.prepare(
        'UPDATE zalo_messages SET retry_count = retry_count + 1, error_message = ?, next_retry_at = ? WHERE id = ?',
      ).run(
        err instanceof Error ? err.message : 'Retry network error',
        new Date(Date.now() + 300_000).toISOString(),
        item.id,
      );
    }
  }
}

export async function handleZaloInboundQuery(
  db: DatabaseSync,
  mode: AppMode,
  senderId: string,
  text: string,
  inboundMsgId?: string,
): Promise<{ reply: string; delivered: boolean; deduplicated?: boolean }> {
  const dedupeIn = inboundMsgId ? `IN:${inboundMsgId}` : undefined;
  if (dedupeIn) {
    const seen = db.prepare('SELECT id FROM zalo_messages WHERE dedupe_key = ?').get(dedupeIn);
    if (seen) {
      return { reply: '', delivered: true, deduplicated: true };
    }
  }

  const settings = getZaloSettings(db);
  const sender = settings.allowedRecipients.find((r) => r.recipientId === senderId && r.enabled);
  const norm = stripVn(text.trim());

  db.prepare(`
    INSERT INTO zalo_messages (direction, recipient_id, sender_name, message_text, dedupe_key, status, is_simulated, created_at)
    VALUES ('INBOUND', ?, ?, ?, ?, 'RECEIVED', ?, ?)
  `).run(
    senderId,
    sender?.name ?? senderId,
    text,
    dedupeIn ?? null,
    mode === 'SIMULATION' ? 1 : 0,
    new Date().toISOString(),
  );

  if (!sender) {
    return {
      reply: '⛔ Tài khoản Zalo chưa nằm trong danh sách cấp phép (Whitelist) của Ban điều hành TechPC.',
      delivered: false,
    };
  }

  scanAndTriggerEnterpriseEvents(db, mode, false);
  const brief = buildExecutiveBrief(db, mode, { recipientLabel: sender.name, reportType: 'ZALO_QUERY' });
  let reply = '';

  if (norm.includes('di muon') || norm.includes('vang mat') || norm.includes('cham cong')) {
    const logs = listDailyAttendance(db, mode);
    const lates = logs.filter((l) => l.status === 'LATE');
    const leaves = logs.filter((l) => l.status === 'ON_LEAVE' || l.status === 'ABSENT');
    reply =
      `⏰ Chấm công hôm nay (${mode}):\n` +
      `- Đi muộn (${lates.length}): ${lates.length > 0 ? lates.map((l) => `${l.employeeName} (${l.checkInTime}, trễ ${l.lateMinutes}p)`).join(', ') : 'Không có'}\n` +
      `- Nghỉ phép/Vắng (${leaves.length}): ${leaves.length > 0 ? leaves.map((l) => `${l.employeeName} (${l.status})`).join(', ') : 'Không có'}`;
  } else if (norm.includes('ai dang lam viec') || norm.includes('xem nhan su') || norm.includes('nhan su')) {
    const unavailable = shiftExceptions(db, mode);
    const activeRows = (db
      .prepare("SELECT code, full_name, role_title FROM employees WHERE status IN ('ACTIVE','BUSY','IDLE')")
      .all() as Array<{ code: string; full_name: string; role_title: string }>)
      .filter((r) => !unavailable.has(r.code))
      .slice(0, 8);
    reply =
      `👥 Nhân sự TechPC (${mode}): ${brief.summary.activeEmployees}/${brief.summary.totalEmployees} đang làm việc.\n` +
      `Tiêu biểu: ${activeRows.map((r) => `${r.full_name} (${r.role_title})`).join(', ')}...`;
  } else if (norm.includes('doanh thu') || norm.includes('loi nhuan')) {
    reply = `📊 Doanh thu (${mode}): ${brief.summary.revenue !== null ? `${brief.summary.revenue.toLocaleString('vi-VN')} đ` : 'N/A'} | Lợi nhuận ước tính: ${brief.summary.profit !== null ? `${brief.summary.profit.toLocaleString('vi-VN')} đ` : 'N/A'} | Đơn hàng: ${brief.summary.orders}.`;
  } else if (norm.includes('con bao nhieu') || norm.includes('rtx') || norm.includes('ryzen') || norm.includes('core') || norm.includes('xem kho')) {
    const keyword = norm
      .replace(/con bao nhieu|kiem tra|ton kho|xem kho|[?.!,]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (keyword.length >= 2) {
      const tokens = keyword.split(' ').filter((t) => t.length >= 2);
      const primary = tokens[tokens.length - 1] || keyword;
      const comps = db
        .prepare(
          'SELECT sku, name, stock_qty, reserved_qty FROM components WHERE LOWER(name) LIKE ? OR LOWER(sku) LIKE ? OR LOWER(model) LIKE ? LIMIT 5',
        )
        .all(`%${keyword}%`, `%${primary}%`, `%${primary}%`) as Array<{
        sku: string;
        name: string;
        stock_qty: number;
        reserved_qty: number;
      }>;
      if (comps.length > 0) {
        reply =
          `📦 Tra cứu tồn kho (${mode}):\n` +
          comps
            .map((c) => `• ${c.name} [${c.sku}]: Tồn ${c.stock_qty} (Khả dụng ${Math.max(0, c.stock_qty - c.reserved_qty)})`)
            .join('\n');
      } else {
        reply = `📦 Không tìm thấy mã linh kiện khớp "${keyword}". Tổng kho đang có ${brief.summary.lowStockCount} mã sắp hết, ${brief.summary.outOfStockCount} mã hết hàng.`;
      }
    } else {
      reply = `📦 Tồn kho (${mode}): Sắp hết ${brief.summary.lowStockCount} mã | Hết hàng ${brief.summary.outOfStockCount} mã.`;
    }
  } else if (norm.includes('su co') || norm.includes('xem canh bao') || norm.includes('canh bao')) {
    const events = listEnterpriseEvents(db).filter((e) => e.status !== 'RESOLVED');
    reply =
      events.length > 0
        ? `🚨 Sự cố đang mở (${events.length}):\n` +
          events.slice(0, 5).map((e) => `• [${e.severity}] ${e.title}`).join('\n')
        : `✅ Hệ thống ổn định, hiện không có sự cố khẩn cấp nào đang mở (Hồ sơ quá hạn: ${brief.summary.overdueCases}).`;
  } else if (norm.includes('qua han') || norm.includes('xem don hang') || norm.includes('xem nhiem vu')) {
    const overdues = db
      .prepare("SELECT code, title, stage FROM cases WHERE is_overdue = 1 AND stage NOT IN ('HANDOVER_COMPLETED','CANCELLED')")
      .all() as Array<{ code: string; title: string; stage: string }>;
    reply =
      overdues.length > 0
        ? `📋 Hồ sơ/Đơn hàng quá hạn (${overdues.length}):\n` +
          overdues.map((o) => `• ${o.code}: ${o.title} (${o.stage})`).join('\n')
        : `📋 Tổng đơn hàng: ${brief.summary.orders}. Hiện không có đơn hàng nào bị quá hạn.`;
  } else if (norm.includes('xem luong') || norm.includes('bang luong') || norm.includes('quy luong')) {
    if (!['DIRECTOR', 'VICE_DIRECTOR', 'ACCOUNTING', 'ADMIN', 'HR'].includes(sender.role)) {
      reply = '⛔ Quyền của bạn không được tra cứu tổng quỹ lương công ty.';
    } else {
      reply = `💰 Quỹ lương thực nhận (${mode}): ${brief.summary.payrollTotalNet !== null ? `${brief.summary.payrollTotalNet.toLocaleString('vi-VN')} đ` : 'N/A'} — Trạng thái: ${brief.summary.payrollStatus}.`;
    }
  } else if (norm.includes(' xem bao gia') || norm.includes('bao gia')) {
    reply = `📄 Tổng báo giá (${mode}): ${brief.summary.quotations} hồ sơ.`;
  } else if (norm.includes('bao cao cuoi ngay') || norm.includes('tong hop bao cao') || norm.includes('bao cao 24h')) {
    reply = brief.text;
  } else {
    reply =
      '🤖 TechPC Executive Bot 2.0 hỗ trợ hỏi tự nhiên hoặc lệnh nhanh:\n' +
      '• "Ai đang làm việc?" / "Hôm nay ai đi muộn?"\n' +
      '• "Doanh thu hôm nay bao nhiêu?"\n' +
      '• "Còn bao nhiêu RTX 5060 Ti?"\n' +
      '• "Hôm nay có sự cố gì?" / "Đơn hàng nào đang quá hạn?"\n' +
      '• "Tổng hợp báo cáo cuối ngày" | xem luong';
  }

  // V19 Fix: Actually dispatch outbound reply via sendZaloMessage (real Zalo OA API in LIVE, sandbox in SIMULATION)!
  const sendRes = await sendZaloMessage(db, mode, {
    recipientId: senderId,
    senderName: 'TechPC AI Assistant',
    messageText: reply,
    dedupeKey: inboundMsgId ? `REPLY:${inboundMsgId}` : undefined,
  });

  writeActivityLog(
    db,
    'ZALO',
    senderId,
    null,
    null,
    `Zalo Bot 2.0 phản hồi "${text}" cho ${sender.name} (${sendRes.deliveryMode})`,
    sendRes.ok ? 'INFO' : 'WARN',
  );
  return { reply, delivered: sendRes.ok };
}

// Keep synchronous wrapper compatibility where needed
export function handleZaloQuickCommand(db: DatabaseSync, mode: AppMode, senderId: string, text: string): string {
  // Synchronously compute and start delivery
  let out = '';
  void handleZaloInboundQuery(db, mode, senderId, text).then((r) => {
    out = r.reply;
  });
  return out;
}

export async function dispatchZaloEmergencyAlert(
  db: DatabaseSync,
  mode: AppMode,
  alertText: string,
  dedupeKey?: string,
) {
  const settings = getZaloSettings(db);
  const directors = settings.allowedRecipients.filter(
    (r) => r.enabled && ['DIRECTOR', 'VICE_DIRECTOR', 'ADMIN'].includes(r.role),
  );
  const results = [];
  for (const r of directors) {
    results.push(
      await sendZaloMessage(db, mode, {
        recipientId: r.recipientId,
        senderName: 'TechPC Event Engine',
        messageText: alertText,
        dedupeKey: dedupeKey ? `${dedupeKey}:${r.recipientId}` : undefined,
      }),
    );
  }
  return results;
}

export async function dispatchScheduledBrief(
  db: DatabaseSync,
  mode: AppMode,
  scheduleCode: string,
  dedupeKey?: string,
  options?: { respectAutoToggle?: boolean },
) {
  const settings = getZaloSettings(db);

  // V19 Fix: Respect autoScheduleEnabled toggle for automated cron triggers!
  if (options?.respectAutoToggle && !settings.autoScheduleEnabled) {
    return { ok: true, skippedDisabled: true };
  }

  if (dedupeKey) {
    const dupRun = db.prepare('SELECT id FROM report_runs WHERE dedupe_key = ?').get(dedupeKey);
    if (dupRun) {
      return { ok: true, deduplicated: true };
    }
  }

  const brief = buildExecutiveBrief(db, mode, { reportType: scheduleCode });
  const enabledRecipients = settings.allowedRecipients.filter((r) => r.enabled);

  let allOk = true;
  for (const r of enabledRecipients) {
    const res = await sendZaloMessage(db, mode, {
      recipientId: r.recipientId,
      senderName: 'TechPC Scheduler',
      messageText: brief.text,
      dedupeKey: dedupeKey ? `${dedupeKey}:${r.recipientId}` : undefined,
    });
    if (!res.ok) allOk = false;
  }

  const deliveryStatus =
    mode === 'SIMULATION'
      ? 'SIMULATED_SANDBOX'
      : allOk && enabledRecipients.length > 0
        ? 'SENT_OA'
        : 'NOT_CONNECTED_LOCAL_ONLY';

  const nowIso = new Date().toISOString();
  db.prepare(`
    INSERT INTO report_runs (schedule_code, report_type, verdict, recipients_json, content_text, summary_json, delivery_status, dedupe_key, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    scheduleCode,
    scheduleCode,
    brief.verdict,
    JSON.stringify(enabledRecipients.map((r) => r.name)),
    brief.text,
    JSON.stringify(brief.summary),
    deliveryStatus,
    dedupeKey ?? null,
    nowIso,
  );

  db.prepare('UPDATE report_schedules SET last_run_at = ?, last_status = ? WHERE code = ?').run(
    nowIso,
    deliveryStatus,
    scheduleCode,
  );
  return { ok: mode === 'SIMULATION' ? true : allOk, deliveryStatus, brief };
}
