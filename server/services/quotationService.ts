import {getWorkingTimeState} from './workingTimeService.js';
import { advanceCase } from './workflowService.js';
import type { DatabaseSync } from 'node:sqlite';
import type { AppMode, QuotationItemSnapshot } from '../../shared/types.js';
import { withTransaction } from '../db/connection.js';
import { writeActivityLog } from '../middleware/audit.js';
import { sseHub } from './sseHub.js';

export function createQuotation(
  db: DatabaseSync,
  mode: AppMode,
  params: {
    caseId: number;
    items: Array<{ componentId: number; qty: number }>;
    discountAmount?: number;
    serviceFee?: number;
    taxRate?: number;
    note?: string;
    actorCode: string;
  },
) {
  const cRow = db.prepare('SELECT id, code, customer_id, customer_budget FROM cases WHERE id = ?').get(params.caseId) as
    | { id: number; code: string; customer_id: number; customer_budget: number }
    | undefined;
  if (!cRow) throw new Error('Không tìm thấy hồ sơ để lập báo giá.');

  if (!Array.isArray(params.items) || params.items.length === 0) {
    throw new Error('Báo giá phải có ít nhất 1 linh kiện.');
  }

  if(new Set(params.items.map(i=>i.componentId)).size!==params.items.length ||
    params.items.some(i=>!Number.isSafeInteger(i.componentId)||!Number.isSafeInteger(i.qty)||i.qty<=0))
    throw Error('Linh kiện trùng hoặc số lượng không phải số nguyên dương.');
  const snapshots: QuotationItemSnapshot[] = [];
  for (const item of params.items) {
    const comp = db
      .prepare('SELECT id, sku, name, category, sell_price, cost_price FROM components WHERE id = ?')
      .get(item.componentId) as
      | { id: number; sku: string; name: string; category: string; sell_price: number; cost_price: number }
      | undefined;
    if (!comp) throw new Error(`Không tìm thấy linh kiện ID ${item.componentId}.`);
    snapshots.push({
      componentId: comp.id,
      sku: comp.sku,
      name: comp.name,
      category: comp.category as QuotationItemSnapshot['category'],
      qty: item.qty,
      snapshotUnitPrice: comp.sell_price,
      snapshotCostPrice: comp.cost_price,
    });
  }

  const subtotal = snapshots.reduce((s, i) => s + i.snapshotUnitPrice * i.qty, 0);
  const totalCost = snapshots.reduce((s, i) => s + i.snapshotCostPrice * i.qty, 0);
  const discount = params.discountAmount ?? 0;
  const serviceFee = params.serviceFee ?? 350000;
  const taxRate = params.taxRate ?? 0.08;
  if([subtotal,totalCost,discount,serviceFee].some(n=>!Number.isSafeInteger(n)||n<0) ||
     discount>subtotal || !Number.isFinite(taxRate) || taxRate<0 || taxRate>1)
    throw Error('Kiểm tra lại chiết khấu, phí dịch vụ và thuế suất của báo giá.');
  const taxable = subtotal - discount + serviceFee;
  const taxAmount = Math.round(taxable * taxRate);
  const totalAmount = taxable + taxAmount;
  if(!Number.isSafeInteger(totalAmount) || totalAmount<=0)throw Error('Tổng tiền báo giá không hợp lệ.');
  const estimatedProfit = subtotal - discount + serviceFee - totalCost;
  const withinBudget = totalAmount <= cRow.customer_budget ? 1 : 0;

  const nowIso = getWorkingTimeState(db,mode).clock.isoString;
  const existingMax = db
    .prepare('SELECT code, MAX(version) as max_ver FROM quotations WHERE case_id = ?')
    .get(cRow.id) as { code: string | null; max_ver: number | null };

  const totalQ = (db.prepare('SELECT COUNT(DISTINCT code) as c FROM quotations').get() as { c: number }).c;
  const qCode = existingMax?.code ?? `BG-${getWorkingTimeState(db,mode).clock.dateKey.slice(0,4)}-${String(totalQ + 1).padStart(3, '0')}`;
  const version = (existingMax?.max_ver ?? 0) + 1;

  const res = withTransaction(db, () => {
    const r = db
      .prepare(`
        INSERT INTO quotations (
          code, version, case_id, customer_id, customer_budget, items_snapshot_json,
          subtotal, discount_amount, service_fee, tax_rate, tax_amount, total_amount, estimated_profit,
          within_budget, status, created_by, created_at, note
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_APPROVAL', ?, ?, ?)
      `)
      .run(
        qCode,
        version,
        cRow.id,
        cRow.customer_id,
        cRow.customer_budget,
        JSON.stringify(snapshots),
        subtotal,
        discount,
        serviceFee,
        taxRate,
        taxAmount,
        totalAmount,
        estimatedProfit,
        withinBudget,
        params.actorCode,
        nowIso,
        params.note ?? `Báo giá v${version} cho ${cRow.code}`,
      );

    const dossier=db.prepare("SELECT stage,config_items_json FROM cases WHERE id=?").get(cRow.id)!;
    if(dossier.stage==='QUOTATION_CREATED' || dossier.stage==='PENDING_APPROVAL'){
      const fingerprint=(items:{componentId:number;qty:number}[])=>items.map(i=>i.componentId+'x'+i.qty).sort().join(',');
      if(fingerprint(snapshots)!==fingerprint(JSON.parse(String(dossier.config_items_json))))
        throw new Error('Danh sách linh kiện phải khớp với hồ sơ đã kiểm kho.');
      db.prepare("UPDATE quotations SET status='REJECTED' WHERE case_id=? AND id!=? AND status IN ('PENDING_APPROVAL','APPROVED','ISSUED')").run(cRow.id,r.lastInsertRowid);
      if(dossier.stage==='QUOTATION_CREATED') advanceCase(db,mode,{caseId:cRow.id,actorCode:params.actorCode,targetStage:'PENDING_APPROVAL',note:'Gửi duyệt '+qCode});
    } else {
      // A price estimate is independent and cannot move or reopen a case.
      db.prepare("UPDATE quotations SET status='DRAFT' WHERE id=?").run(r.lastInsertRowid);
    }
    writeActivityLog(db, mode, params.actorCode, 'ROOM_QUOTATION', cRow.code, `Tạo báo giá ${qCode} v${version} (${totalAmount.toLocaleString('vi-VN')} đ)`, 'INFO');
    return r;
  });

  sseHub.emit(mode, 'QUOTATION_UPDATED', { code: qCode, version });
  return db.prepare('SELECT * FROM quotations WHERE id = ?').get(Number(res.lastInsertRowid));
}

export function approveQuotation(db: DatabaseSync, mode: AppMode, quotationId: number, actorCode: string) {
  const q = db.prepare('SELECT * FROM quotations WHERE id = ?').get(quotationId) as Record<string, unknown> | undefined;
  if (!q) throw new Error('Không tìm thấy báo giá.');
  if(q.status!=='PENDING_APPROVAL' || !db.prepare("SELECT id FROM cases WHERE id=? AND stage='PENDING_APPROVAL'").get(Number(q.case_id)))
    throw new Error('Báo giá chưa được phê duyệt hoặc hồ sơ đã chuyển bước.');
  const nowIso = getWorkingTimeState(db,mode).clock.isoString;
  db.prepare("UPDATE quotations SET status = 'APPROVED', approved_by = ?, issued_at = COALESCE(issued_at, ?) WHERE id = ?").run(
    actorCode,
    nowIso,
    quotationId,
  );
  writeActivityLog(db, mode, actorCode, 'ROOM_DIRECTOR', String(q.code), `Phê duyệt báo giá ${q.code} v${q.version}`, 'INFO');
  sseHub.emit(mode, 'QUOTATION_UPDATED', { id: quotationId, status: 'APPROVED' });
  return db.prepare('SELECT * FROM quotations WHERE id = ?').get(quotationId);
}

export function issueQuotation(db: DatabaseSync, mode: AppMode, quotationId: number, actorCode: string) {
  const q = db.prepare('SELECT * FROM quotations WHERE id = ?').get(quotationId) as Record<string, unknown> | undefined;
  if (!q) throw new Error('Không tìm thấy báo giá.');
  if(q.status!=='APPROVED' || !q.approved_by || !db.prepare("SELECT id FROM cases WHERE id=? AND stage='PENDING_APPROVAL'").get(Number(q.case_id)))
    throw new Error('Báo giá chưa được phê duyệt hoặc hồ sơ đã chuyển bước.');
  const nowIso = getWorkingTimeState(db,mode).clock.isoString;
  db.prepare("UPDATE quotations SET status = 'ISSUED', issued_at = ? WHERE id = ?").run(nowIso, quotationId);
  writeActivityLog(db, mode, actorCode, 'ROOM_QUOTATION', String(q.code), `Phát hành chính thức báo giá ${q.code} v${q.version} (đóng băng đơn giá)`, 'INFO');
  sseHub.emit(mode, 'QUOTATION_UPDATED', { id: quotationId, status: 'ISSUED' });
  return db.prepare('SELECT * FROM quotations WHERE id = ?').get(quotationId);
}

export function convertQuotationToOrder(db: DatabaseSync, mode: AppMode, quotationId: number, actorCode: string) {
  const q = db.prepare('SELECT * FROM quotations WHERE id = ?').get(quotationId) as Record<string, unknown> | undefined;
  if (!q) throw new Error('Không tìm thấy báo giá.');
  if(!q.approved_by || !db.prepare("SELECT id FROM cases WHERE id=? AND stage='PENDING_APPROVAL'").get(Number(q.case_id)))
    throw new Error('Báo giá chưa được phê duyệt hoặc hồ sơ đã chuyển bước.');
  if (q.status === 'CONVERTED') throw new Error('Báo giá này đã được chuyển thành đơn hàng.');
  if (q.status !== 'APPROVED' && q.status !== 'ISSUED') {
    throw new Error(
      `Không thể chuyển báo giá ${q.code} (trạng thái ${q.status}) thành đơn hàng khi chưa được phê duyệt.`,
    );
  }

  const existingOrderCount = (db.prepare('SELECT COUNT(*) as c FROM orders').get() as { c: number }).c;
  const orderCode = `DH-${getWorkingTimeState(db,mode).clock.dateKey.slice(0,4)}-${String(existingOrderCount + 1).padStart(3, '0')}`;
  const nowIso = getWorkingTimeState(db,mode).clock.isoString;

  const orderId = withTransaction(db, () => {
    const r = db
      .prepare(`
        INSERT INTO orders (code, quotation_id, case_id, customer_id, total_amount, paid_amount, payment_status, fulfillment_status, created_at)
        VALUES (?, ?, ?, ?, ?, 0, 'UNPAID', 'CONFIRMED', ?)
      `)
      .run(orderCode, quotationId, Number(q.case_id), Number(q.customer_id), Number(q.total_amount), nowIso);

    db.prepare("UPDATE quotations SET status = 'CONVERTED', issued_at = COALESCE(issued_at, ?) WHERE id = ?").run(nowIso, quotationId);
    advanceCase(db,mode,{caseId:Number(q.case_id),actorCode,targetStage:'ORDER_CONFIRMED',note:'Chốt đơn '+orderCode});
    writeActivityLog(db, mode, actorCode, 'ROOM_SALES', orderCode, `Chuyển báo giá ${q.code} thành đơn hàng ${orderCode}`, 'INFO');
    return Number(r.lastInsertRowid);
  });

  sseHub.emit(mode, 'ORDER_UPDATED', { orderCode, quotationId });
  return db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
}
