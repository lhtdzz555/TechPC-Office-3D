import { Router } from 'express';
import { attachModeDb, requireAuth, requirePermission, type AuthenticatedRequest } from '../middleware/auth.js';
import { writeAuditLog } from '../middleware/audit.js';
import {
  adjustOrAuditStock,
  inboundStock,
  outboundStock,
  releaseForCase,
  reserveForCase,
} from '../services/inventoryService.js';

const router = Router();
router.use(attachModeDb);
router.use(requireAuth);

router.get('/transactions', requirePermission('inventory:read'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const rows = authed.db
    .prepare('SELECT * FROM inventory_transactions ORDER BY id DESC LIMIT 120')
    .all() as Array<Record<string, unknown>>;

  res.json({
    transactions: rows.map((r) => ({
      id: Number(r.id),
      componentId: Number(r.component_id),
      sku: String(r.sku),
      componentName: String(r.component_name),
      txType: String(r.tx_type),
      qtyDelta: Number(r.qty_delta),
      stockBefore: Number(r.stock_before),
      stockAfter: Number(r.stock_after),
      reservedAfter: Number(r.reserved_after),
      referenceCode: String(r.reference_code),
      actorCode: String(r.actor_code),
      note: String(r.note),
      createdAt: String(r.created_at),
    })),
  });
});

router.post('/inbound', requirePermission('inventory:inbound'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const { componentId, qty, referenceCode, note } = req.body ?? {};
  try {
    const out = inboundStock(authed.db, authed.appMode, {
      componentId: Number(componentId),
      qty: Number(qty),
      referenceCode: String(referenceCode || `PN-${Date.now()}`),
      actorCode: authed.user!.employeeCode,
      note: note ? String(note) : undefined,
    });
    writeAuditLog(authed.db, req, 'INVENTORY_INBOUND', 'COMPONENT', out.sku, `+${qty} (${referenceCode || ''})`);
    res.json({ ok: true, ...out });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi nhập kho.' });
  }
});

router.post('/outbound', requirePermission('inventory:outbound'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const { componentId, qty, referenceCode, note } = req.body ?? {};
  try {
    const out = outboundStock(authed.db, authed.appMode, {
      componentId: Number(componentId),
      qty: Number(qty),
      referenceCode: String(referenceCode || `PX-${Date.now()}`),
      actorCode: authed.user!.employeeCode,
      note: note ? String(note) : undefined,
    });
    writeAuditLog(authed.db, req, 'INVENTORY_OUTBOUND', 'COMPONENT', out.sku, `-${qty} (${referenceCode || ''})`);
    res.json({ ok: true, ...out });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi xuất kho.' });
  }
});

router.post('/reserve', requirePermission('inventory:reserve'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const { caseId, caseCode, items } = req.body ?? {};
  try {
    reserveForCase(authed.db, authed.appMode, {
      caseId: Number(caseId),
      caseCode: String(caseCode),
      items: (items ?? []).map((i: { componentId: number; qty: number }) => ({
        componentId: Number(i.componentId),
        qty: Number(i.qty === undefined ? 1 : i.qty),
      })),
      actorCode: authed.user!.employeeCode,
    });
    writeAuditLog(authed.db, req, 'INVENTORY_RESERVE', 'CASE', String(caseCode), `Giữ hàng cho ${caseCode}`);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi giữ hàng.' });
  }
});

router.post('/release', requirePermission('inventory:reserve'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const { caseId, caseCode } = req.body ?? {};
  try {
    const out = releaseForCase(authed.db, authed.appMode, {
      caseId: Number(caseId),
      caseCode: String(caseCode),
      actorCode: authed.user!.employeeCode,
    });
    writeAuditLog(authed.db, req, 'INVENTORY_RELEASE', 'CASE', String(caseCode), `Hủy giữ hàng ${caseCode}`);
    res.json({ ok: true, ...out });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi hủy giữ hàng.' });
  }
});

router.post('/adjust', requirePermission('inventory:inbound'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const { componentId, newStockQty, txType, referenceCode, note } = req.body ?? {};
  try {
    const out = adjustOrAuditStock(authed.db, authed.appMode, {
      componentId: Number(componentId),
      newStockQty: Number(newStockQty),
      txType: txType === 'AUDIT' ? 'AUDIT' : 'ADJUST',
      referenceCode: String(referenceCode || `KK-${Date.now()}`),
      actorCode: authed.user!.employeeCode,
      note: note ? String(note) : undefined,
    });
    writeAuditLog(authed.db, req, 'INVENTORY_ADJUST', 'COMPONENT', out.sku, `Tồn mới: ${out.stockAfter}`);
    res.json({ ok: true, ...out });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi điều chỉnh/kiểm kê.' });
  }
});

export default router;
