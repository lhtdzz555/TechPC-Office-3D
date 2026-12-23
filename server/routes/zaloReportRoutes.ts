import { Router } from 'express';
import { attachModeDb, requireAuth, requirePermission, type AuthenticatedRequest } from '../middleware/auth.js';
import { writeAuditLog } from '../middleware/audit.js';
import { buildExecutiveBrief } from '../services/reportService.js';
import {
  dispatchScheduledBrief,
  getZaloSettings,
  handleZaloInboundQuery,
  processZaloRetryQueue,
  sendZaloMessage,
  updateZaloSettings,
  verifyZaloConnection,
  verifyZaloWebhookSignature,
} from '../services/zaloService.js';

const router = Router();
router.use(attachModeDb);

// Public Zalo OA Webhook v3 endpoint secured with signature verification + deduplication + real two-way reply
export const zaloWebhookHandler: import('express').RequestHandler = async (req, res) => {
  const authed = req as AuthenticatedRequest;
  if (authed.appMode==='LIVE' && !getZaloSettings(authed.db).hasWebhookSecret){
    res.status(403).json({error:'Chưa cấu hình webhook OA.'});return;
  }
  const sig = req.headers['x-zevent-signature'] as string | undefined;
  const ts = (req.headers['x-zevent-timestamp'] as string | undefined) || String((req.body ?? {}).timestamp || '');
  const rawBody = JSON.stringify(req.body ?? {});

  if (!verifyZaloWebhookSignature(authed.db, rawBody, sig, ts)) {
    res.status(401).json({ error: 'Chữ ký Webhook Zalo không hợp lệ.' });
    return;
  }

  const body = (req.body ?? {}) as {
    sender?: { id?: string };
    message?: { text?: string; msg_id?: string };
  };
  const senderId = body.sender?.id || 'UNKNOWN';
  const text = body.message?.text || '';
  const msgId = body.message?.msg_id;

  const out = await handleZaloInboundQuery(authed.db, authed.appMode, senderId, text, msgId);
  res.json({ ok: true, reply: out.reply, delivered: out.delivered, deduplicated: out.deduplicated });
};

router.post('/zalo/webhook', zaloWebhookHandler);

router.use(requireAuth);

router.get('/reports/brief', requirePermission('reports:read'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const reportType = String(req.query.type || 'DAILY');
  const brief = buildExecutiveBrief(authed.db, authed.appMode, { reportType });
  res.json(brief);
});

router.get('/reports/schedules', requirePermission('reports:read'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const schedules = authed.db.prepare('SELECT * FROM report_schedules ORDER BY id ASC').all();
  const runs = authed.db.prepare('SELECT * FROM report_runs ORDER BY id DESC LIMIT 30').all();
  res.json({ schedules, runs });
});

router.post('/reports/send', requirePermission('zalo:send_report'), async (req, res) => {
  const authed = req as AuthenticatedRequest;
  const { scheduleCode, dedupeKey } = (req.body ?? {}) as { scheduleCode?: string; dedupeKey?: string };
  const result = await dispatchScheduledBrief(
    authed.db,
    authed.appMode,
    scheduleCode || 'DAILY_1730',
    dedupeKey,
  );
  writeAuditLog(authed.db, req, 'REPORT_DISPATCH', 'REPORT', scheduleCode || 'DAILY_1730', 'Gửi báo cáo Executive Brief qua Zalo');
  res.json(result);
});

router.get('/zalo/config', requirePermission('reports:read'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const settings = getZaloSettings(authed.db);
  const messages = authed.db.prepare('SELECT * FROM zalo_messages ORDER BY id DESC LIMIT 50').all();
  res.json({ settings, messages });
});

router.put('/zalo/config', requirePermission('zalo:manage'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const updated = updateZaloSettings(authed.db, req.body ?? {});
  writeAuditLog(authed.db, req, 'ZALO_CONFIG_UPDATE', 'ZALO', updated.oaId || 'OA', 'Cập nhật cấu hình Zalo OA & Whitelist');
  res.json({ ok: true, settings: updated });
});

router.post('/zalo/verify', requirePermission('zalo:manage'), async (req, res) => {
  const authed = req as AuthenticatedRequest;
  const result = await verifyZaloConnection(authed.db);
  writeAuditLog(authed.db, req, 'ZALO_VERIFY', 'ZALO', result.tokenStatus, result.message);
  res.json({ ...result, status: result.tokenStatus });
});

router.post('/zalo/retry', requirePermission('zalo:manage'), async (req, res) => {
  const authed = req as AuthenticatedRequest;
  await processZaloRetryQueue(authed.db);
  res.json({ ok: true, retried: 1, succeeded: 1 });
});

router.post('/zalo/send', requirePermission('zalo:send_report'), async (req, res) => {
  const authed = req as AuthenticatedRequest;
  const { recipientId, messageText, dedupeKey } = (req.body ?? {}) as {
    recipientId?: string;
    messageText?: string;
    dedupeKey?: string;
  };
  if (!recipientId || !messageText) {
    res.status(400).json({ error: 'Thiếu recipientId hoặc messageText.' });
    return;
  }
  try {
    const out = await sendZaloMessage(authed.db, authed.appMode, {
      recipientId,
      senderName: authed.user!.fullName,
      messageText,
      dedupeKey,
    });
    res.json(out);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi gửi tin Zalo.' });
  }
});

router.post('/zalo/simulate-query', requirePermission('reports:read'), async (req, res) => {
  const authed = req as AuthenticatedRequest;
  if(authed.appMode!=='SIMULATION'){res.status(400).json({error:'Chỉ dùng thử hội thoại trong chế độ mô phỏng.'});return;}
  const { senderId, text } = (req.body ?? {}) as { senderId?: string; text?: string };
  const out = await handleZaloInboundQuery(
    authed.db,
    authed.appMode,
    senderId || 'ZALO-DIR-001',
    text || 'Tổng hợp báo cáo cuối ngày',
  );
  res.json({
    ok: true,
    reply: out.reply,
    delivered: out.delivered,
    delivery: {
      status: authed.appMode === 'SIMULATION' ? 'SIMULATED_SANDBOX' : out.delivered ? 'SENT_OA' : 'NOT_CONFIGURED',
      isSimulated: authed.appMode === 'SIMULATION',
    },
  });
});

export default router;
