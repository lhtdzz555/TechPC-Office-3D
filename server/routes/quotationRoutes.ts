import {getWorkingTimeState} from '../services/workingTimeService.js';
import { Router } from 'express';
import { attachModeDb, requireAuth, requirePermission, type AuthenticatedRequest } from '../middleware/auth.js';
import { writeActivityLog, writeAuditLog } from '../middleware/audit.js';
import {
  approveQuotation,
  convertQuotationToOrder,
  createQuotation,
  issueQuotation,
} from '../services/quotationService.js';
import { advanceCase } from '../services/workflowService.js';
import { withTransaction } from '../db/connection.js';
import { sseHub } from '../services/sseHub.js';

const router = Router();
router.use(attachModeDb);
router.use(requireAuth);

router.get('/quotations', requirePermission('quotations:read'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const rows = authed.db
    .prepare(`
      SELECT q.*, c.code as case_code, cu.full_name as customer_name
      FROM quotations q
      LEFT JOIN cases c ON c.id = q.case_id
      LEFT JOIN customers cu ON cu.id = q.customer_id
      ORDER BY q.id DESC
    `)
    .all() as Array<Record<string, unknown>>;

  res.json({
    quotations: rows.map((r) => ({
      id: Number(r.id),
      code: String(r.code),
      version: Number(r.version),
      caseId: Number(r.case_id),
      caseCode: r.case_code ? String(r.case_code) : undefined,
      customerId: Number(r.customer_id),
      customerName: r.customer_name ? String(r.customer_name) : undefined,
      customerBudget: Number(r.customer_budget),
      items: JSON.parse(String(r.items_snapshot_json || '[]')),
      subtotal: Number(r.subtotal),
      discountAmount: Number(r.discount_amount),
      serviceFee: Number(r.service_fee),
      taxRate: Number(r.tax_rate),
      taxAmount: Number(r.tax_amount),
      totalAmount: Number(r.total_amount),
      estimatedProfit: Number(r.estimated_profit),
      withinBudget: Boolean(r.within_budget),
      status: String(r.status),
      createdBy: String(r.created_by),
      approvedBy: r.approved_by ? String(r.approved_by) : undefined,
      issuedAt: r.issued_at ? String(r.issued_at) : undefined,
      createdAt: String(r.created_at),
      note: String(r.note),
    })),
  });
});

router.post('/quotations', requirePermission('quotations:write'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const b = req.body ?? {};
  try {
    if(b.expectedVersion!==undefined){
      const latest=authed.db.prepare('SELECT COALESCE(MAX(version),0) AS version FROM quotations WHERE case_id=?').get(Number(b.caseId));
      if(latest?.version!==b.expectedVersion){
        res.status(409).json({error:'Đã có báo giá mới. Hãy đóng cửa sổ và kiểm tra phiên bản vừa tạo.'});return;
      }
    }
    const q = createQuotation(authed.db, authed.appMode, {
      caseId: Number(b.caseId),
      items: b.items ?? [],
      discountAmount: Number(b.discountAmount || 0),
      serviceFee: b.serviceFee !== undefined ? Number(b.serviceFee) : 350000,
      taxRate: b.taxRate !== undefined ? Number(b.taxRate) : 0.08,
      note: b.note ? String(b.note) : undefined,
      actorCode: authed.user!.employeeCode,
    });
    writeAuditLog(authed.db, req, 'QUOTATION_CREATE', 'QUOTATION', String((q as Record<string, unknown>).code), 'Tạo báo giá mới');
    res.status(201).json({ ok: true, quotation: q });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi tạo báo giá.' });
  }
});

router.post('/quotations/:id/approve', requirePermission('quotations:approve'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  try {
    const q = approveQuotation(authed.db, authed.appMode, Number(req.params.id), authed.user!.employeeCode);
    writeAuditLog(authed.db, req, 'QUOTATION_APPROVE', 'QUOTATION', String(req.params.id), 'Phê duyệt báo giá');
    res.json({ ok: true, quotation: q });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể phê duyệt.' });
  }
});

router.post('/quotations/:id/issue', requirePermission('quotations:write'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  try {
    const q = issueQuotation(authed.db, authed.appMode, Number(req.params.id), authed.user!.employeeCode);
    writeAuditLog(authed.db, req, 'QUOTATION_ISSUE', 'QUOTATION', String(req.params.id), 'Phát hành báo giá độc lập giá hiện hành');
    res.json({ ok: true, quotation: q });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể phát hành.' });
  }
});

router.post('/quotations/:id/convert-order', requirePermission('quotations:write'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  try {
    const order = convertQuotationToOrder(authed.db, authed.appMode, Number(req.params.id), authed.user!.employeeCode);
    writeAuditLog(authed.db, req, 'QUOTATION_CONVERT', 'ORDER', String((order as Record<string, unknown>).code), 'Chuyển báo giá thành đơn hàng');
    res.status(201).json({ ok: true, order });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể chuyển thành đơn hàng.' });
  }
});

router.get('/orders', requirePermission('orders:read'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const rows = authed.db
    .prepare(`
      SELECT o.*, q.code as quotation_code, c.code as case_code, c.qa_passed, c.stage AS case_stage, cu.full_name as customer_name
      FROM orders o
      LEFT JOIN quotations q ON q.id = o.quotation_id
      LEFT JOIN cases c ON c.id = o.case_id
      LEFT JOIN customers cu ON cu.id = o.customer_id
      ORDER BY o.id DESC
    `)
    .all() as Array<Record<string, unknown>>;

  res.json({
    orders: rows.map((r) => ({
      id: Number(r.id),
      code: String(r.code),
      quotationId: Number(r.quotation_id),
      quotationCode: r.quotation_code ? String(r.quotation_code) : undefined,
      caseId: Number(r.case_id),
      caseCode: r.case_code ? String(r.case_code) : undefined,
      customerId: Number(r.customer_id),
      customerName: r.customer_name ? String(r.customer_name) : undefined,
      totalAmount: Number(r.total_amount),
      paidAmount: Number(r.paid_amount),
      salesOwner:r.sales_owner || undefined,
      paymentStatus: String(r.payment_status),
      fulfillmentStatus: String(r.fulfillment_status),
      readyToCollect:r.case_stage==='QA_TESTING' && Boolean(r.qa_passed) && r.fulfillment_status!=='CANCELLED',
      warrantyUntil: r.warranty_until ? String(r.warranty_until) : undefined,
      createdAt: String(r.created_at),
    })),
  });
});

router.post('/orders/:id/payment', requirePermission('orders:payment'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const orderId = Number(req.params.id);
  const amount = Math.max(0, Number((req.body ?? {}).amount || 0));
  const row = authed.db.prepare("SELECT id, code, case_id, total_amount, paid_amount FROM orders WHERE id = ? AND fulfillment_status!='CANCELLED'").get(orderId) as
    | { id: number; code: string; case_id:number; total_amount: number; paid_amount: number }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
    return;
  }

  if (!Number.isSafeInteger(amount) || amount<=0 || amount>row.total_amount-row.paid_amount) {
    res.status(400).json({error:'Số tiền không hợp lệ hoặc vượt số còn phải thu.'});return;
  }
  if(!authed.db.prepare("SELECT id FROM cases WHERE id=? AND stage='QA_TESTING' AND qa_passed=1").get(row.case_id)){
    res.status(400).json({error:'Cần hoàn tất kiểm thử QA trước khi thu tiền.'});return;
  }
  if(req.body?.expectedPaidAmount!==undefined && req.body.expectedPaidAmount!==row.paid_amount){
    res.status(409).json({error:'Số tiền đã thu thay đổi. Vui lòng xem lại đơn hàng.'});return;
  }
  const nextPaid=row.paid_amount+amount;
  const paymentStatus=nextPaid===row.total_amount?'PAID':'PARTIAL';
  try {
    withTransaction(authed.db,()=>{
      const clock=getWorkingTimeState(authed.db,authed.appMode).clock;
      const changed=authed.db.prepare("UPDATE orders SET paid_amount=?,payment_status=? WHERE id=? AND paid_amount=? AND fulfillment_status!='CANCELLED'")
        .run(nextPaid,paymentStatus,orderId,row.paid_amount);
      if(!changed.changes)throw Error('Đơn hàng đã thay đổi, hãy kiểm tra số tiền đã thu.');
      authed.db.prepare('INSERT INTO order_receipts(order_id,amount,paid_before,actor_code,received_at) VALUES (?,?,?,?,?)')
        .run(orderId,amount,row.paid_amount,authed.user!.employeeCode,clock.isoString);
      authed.db.prepare(`INSERT INTO payroll_refresh(month,amounts_dirty)
        SELECT DISTINCT month,1 FROM payroll_records WHERE month=? AND status!='PAID'
        ON CONFLICT(month) DO UPDATE SET amounts_dirty=1`).run(clock.monthKey);
      if(paymentStatus==='PAID') advanceCase(authed.db,authed.appMode,{
        caseId:row.case_id,actorCode:authed.user!.employeeCode,targetStage:'PAYMENT_COMPLETED'
      });
    });
  } catch(err) {res.status(400).json({error:err instanceof Error?err.message:'Chưa thể thu tiền.'});return;}
  writeActivityLog(authed.db, authed.appMode, authed.user!.employeeCode, 'ROOM_ACCOUNTING', row.code, `Ghi nhận thanh toán ${amount.toLocaleString('vi-VN')} đ (${paymentStatus})`, 'INFO');
  writeAuditLog(authed.db, req, 'ORDER_PAYMENT', 'ORDER', row.code, `Thu ${amount} đ -> ${paymentStatus}`);
  sseHub.emit(authed.appMode, 'ORDER_UPDATED', { code: row.code, paymentStatus });
  res.json({ ok: true, paidAmount: nextPaid, paymentStatus });
});

router.post('/orders/:id/cancel', requirePermission('orders:cancel'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const orderId = Number(req.params.id);
  const row = authed.db.prepare('SELECT id, code, case_id FROM orders WHERE id = ?').get(orderId) as
    | { id: number; code: string; case_id: number }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
    return;
  }

  try {
    advanceCase(authed.db,authed.appMode,{caseId:row.case_id,actorCode:authed.user!.employeeCode,cancel:true});
  } catch(err) {res.status(400).json({error:err instanceof Error?err.message:'Không thể hủy đơn.'});return;}
  writeAuditLog(authed.db, req, 'ORDER_CANCEL', 'ORDER', row.code, 'Hủy đơn hàng và giải phóng hàng giữ');
  sseHub.emit(authed.appMode, 'ORDER_UPDATED', { code: row.code, status: 'CANCELLED' });
  res.json({ ok: true });
});

export default router;
