import type { DatabaseSync } from 'node:sqlite';
import type { AppMode, ComponentCategory, ComponentSpecs, PcComponent, PcSegment } from '../../shared/types.js';
import { withTransaction } from '../db/connection.js';
import { writeActivityLog } from '../middleware/audit.js';
import { sseHub } from './sseHub.js';

export function mapComponentRow(row: Record<string, unknown>): PcComponent {
  return {
    id: Number(row.id),
    sku: String(row.sku),
    name: String(row.name),
    category: row.category as ComponentCategory,
    brand: String(row.brand),
    model: String(row.model),
    imageUrl: String(row.image_url),
    specs: JSON.parse(String(row.specs_json)) as ComponentSpecs,
    costPrice: Number(row.cost_price),
    sellPrice: Number(row.sell_price),
    stockQty: Number(row.stock_qty),
    reservedQty: Number(row.reserved_qty),
    minStock: Number(row.min_stock),
    warrantyMonths: Number(row.warranty_months),
    supplierId: Number(row.supplier_id),
    supplierName: row.supplier_name ? String(row.supplier_name) : undefined,
    priceNote: String(row.price_note),
    recommendedSegments: JSON.parse(String(row.recommended_segments_json || '[]')) as PcSegment[],
  };
}

export function listAllComponents(db: DatabaseSync): PcComponent[] {
  const rows = db
    .prepare(`
      SELECT c.*, s.name as supplier_name
      FROM components c
      LEFT JOIN suppliers s ON s.id = c.supplier_id
      ORDER BY c.category ASC, c.id ASC
    `)
    .all() as Array<Record<string, unknown>>;
  return rows.map(mapComponentRow);
}

export function resolveItems(items:unknown,catalog:PcComponent[]){
  if(!Array.isArray(items))return null;
  const result:Array<{component:PcComponent;qty:number}>=[];
  const seen=new Set<number>();
  for(const item of items){
    const component=catalog.find(c=>item?.componentId!=null?c.id===Number(item.componentId):c.sku===item?.sku);
    const qty=item?.qty===undefined?1:Number(item.qty);
    if(!component || (item.sku && item.sku!==component.sku) || seen.has(component.id) ||
       !Number.isSafeInteger(qty) || qty<=0 || !Number.isSafeInteger(qty*component.sellPrice))return null;
    seen.add(component.id);
    result.push({component,qty});
  }
  return result;
}

export function inboundStock(
  db: DatabaseSync,
  mode: AppMode,
  params: { componentId: number; qty: number; referenceCode: string; actorCode: string; note?: string },
) {
  if (!Number.isSafeInteger(params.qty) || params.qty <= 0) {
    throw new Error('Số lượng nhập kho phải là số nguyên dương.');
  }
  return withTransaction(db, () => {
    const comp = db.prepare('SELECT id, sku, name, stock_qty, reserved_qty FROM components WHERE id = ?').get(params.componentId) as
      | { id: number; sku: string; name: string; stock_qty: number; reserved_qty: number }
      | undefined;
    if (!comp) throw new Error('Không tìm thấy linh kiện.');

    if(!params.referenceCode.trim() || db.prepare("SELECT id FROM inventory_transactions WHERE component_id=? AND trim(reference_code)=? COLLATE NOCASE AND tx_type='INBOUND'").get(comp.id,params.referenceCode.trim()))
      throw new Error('Mã chứng từ nhập bị trống hoặc đã dùng cho linh kiện này.');
    const after = comp.stock_qty + params.qty;
    if(!Number.isSafeInteger(after))throw Error('Tồn kho vượt giới hạn.');
    db.prepare('UPDATE components SET stock_qty = ? WHERE id = ?').run(after, comp.id);
    db.prepare(`
      INSERT INTO inventory_transactions (component_id, sku, component_name, tx_type, qty_delta, stock_before, stock_after, reserved_after, reference_code, actor_code, note, created_at)
      VALUES (?, ?, ?, 'INBOUND', ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      comp.id,
      comp.sku,
      comp.name,
      params.qty,
      comp.stock_qty,
      after,
      comp.reserved_qty,
      params.referenceCode,
      params.actorCode,
      params.note ?? `Nhập kho ${params.qty} ${comp.sku}`,
      new Date().toISOString(),
    );

    writeActivityLog(db, mode, params.actorCode, 'ROOM_WAREHOUSE', params.referenceCode, `Nhập kho +${params.qty} ${comp.sku}`, 'INFO');
    sseHub.emit(mode, 'INVENTORY_UPDATED', { sku: comp.sku, stockAfter: after });
    return { sku: comp.sku, stockBefore: comp.stock_qty, stockAfter: after };
  });
}

export function outboundStock(
  db: DatabaseSync,
  mode: AppMode,
  params: { componentId: number; qty: number; referenceCode: string; actorCode: string; note?: string },
) {
  if (!Number.isSafeInteger(params.qty) || params.qty <= 0) {
    throw new Error('Số lượng xuất kho phải là số nguyên dương.');
  }
  return withTransaction(db, () => {
    const comp = db.prepare('SELECT id, sku, name, stock_qty, reserved_qty FROM components WHERE id = ?').get(params.componentId) as
      | { id: number; sku: string; name: string; stock_qty: number; reserved_qty: number }
      | undefined;
    if (!comp) throw new Error('Không tìm thấy linh kiện.');

    if(!params.referenceCode.trim())throw Error('Thiếu mã chứng từ xuất.');
    // Prevent duplicate outbound for the same reference code & component
    const dup = db
      .prepare("SELECT id FROM inventory_transactions WHERE component_id = ? AND trim(reference_code) = ? COLLATE NOCASE AND tx_type = 'OUTBOUND'")
      .get(comp.id, params.referenceCode.trim());
    if (dup) {
      throw new Error(`Linh kiện ${comp.sku} đã được xuất kho trước đó cho chứng từ ${params.referenceCode} (chống xuất trùng).`);
    }

    const held=db.prepare(`SELECT r.id,r.qty FROM stock_reservations r JOIN cases c ON c.id=r.case_id
      WHERE c.code=trim(?) COLLATE NOCASE AND r.component_id=? AND r.status='RESERVED'`).get(params.referenceCode,comp.id);
    const own=Number(held?.qty ?? 0);
    if (own && own!==params.qty) throw new Error('Số lượng xuất khác số đã giữ cho hồ sơ.');
    const available=comp.stock_qty-comp.reserved_qty+own;
    if (available<params.qty) throw new Error('Không đủ tồn kho khả dụng cho '+comp.sku);
    const after=comp.stock_qty-params.qty;
    const newReserved=comp.reserved_qty-own;
    if(held) db.prepare("UPDATE stock_reservations SET status='DISPATCHED' WHERE id=?").run(held.id);
    db.prepare('UPDATE components SET stock_qty = ?, reserved_qty = ? WHERE id = ?').run(after, newReserved, comp.id);
    db.prepare(`
      INSERT INTO inventory_transactions (component_id, sku, component_name, tx_type, qty_delta, stock_before, stock_after, reserved_after, reference_code, actor_code, note, created_at)
      VALUES (?, ?, ?, 'OUTBOUND', ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      comp.id,
      comp.sku,
      comp.name,
      -params.qty,
      comp.stock_qty,
      after,
      newReserved,
      params.referenceCode,
      params.actorCode,
      params.note ?? `Xuất kho ${params.qty} ${comp.sku}`,
      new Date().toISOString(),
    );

    writeActivityLog(db, mode, params.actorCode, 'ROOM_WAREHOUSE', params.referenceCode, `Xuất kho -${params.qty} ${comp.sku}`, 'INFO');
    sseHub.emit(mode, 'INVENTORY_UPDATED', { sku: comp.sku, stockAfter: after });
    return { sku: comp.sku, stockBefore: comp.stock_qty, stockAfter: after, reservedAfter: newReserved };
  });
}

export function reserveForCase(
  db: DatabaseSync,
  mode: AppMode,
  params: { caseId: number; caseCode: string; items: Array<{ componentId: number; qty: number }>; actorCode: string },
) {
  if(!db.prepare('SELECT 1 FROM cases WHERE id=? AND code=?').get(params.caseId,params.caseCode))
    throw Error('Mã hồ sơ không khớp với hồ sơ đã chọn.');
  if(!params.items.length || new Set(params.items.map(i=>i.componentId)).size!==params.items.length ||
    params.items.some(i=>!Number.isSafeInteger(i.qty)||i.qty<=0))
    throw Error('Cần danh sách linh kiện không trùng, số lượng là số nguyên dương.');
  return withTransaction(db, () => {
    for (const item of params.items) {
      const existing = db
        .prepare("SELECT id,qty FROM stock_reservations WHERE case_id = ? AND component_id = ? AND status = 'RESERVED'")
        .get(params.caseId, item.componentId);
      if(existing && existing.qty!==item.qty)throw Error('Số lượng đã giữ khác yêu cầu. Hãy kiểm tra trước khi giữ lại.');
      if (existing) continue;

      const comp = db
        .prepare('SELECT id, sku, name, stock_qty, reserved_qty FROM components WHERE id = ?')
        .get(item.componentId) as
        | { id: number; sku: string; name: string; stock_qty: number; reserved_qty: number }
        | undefined;
      if (!comp) throw new Error(`Không tìm thấy linh kiện ID ${item.componentId}.`);

      const available = comp.stock_qty - comp.reserved_qty;
      if (available < item.qty) {
        throw new Error(`Không đủ tồn kho khả dụng để giữ ${comp.sku} (khả dụng ${available}, cần ${item.qty}).`);
      }

      const newReserved = comp.reserved_qty + item.qty;
      db.prepare('UPDATE components SET reserved_qty = ? WHERE id = ?').run(newReserved, comp.id);
      db.prepare(`
        INSERT INTO stock_reservations (case_id, component_id, qty, status, created_at)
        VALUES (?, ?, ?, 'RESERVED', ?)
      `).run(params.caseId, comp.id, item.qty, new Date().toISOString());

      db.prepare(`
        INSERT INTO inventory_transactions (component_id, sku, component_name, tx_type, qty_delta, stock_before, stock_after, reserved_after, reference_code, actor_code, note, created_at)
        VALUES (?, ?, ?, 'RESERVE', 0, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        comp.id,
        comp.sku,
        comp.name,
        comp.stock_qty,
        comp.stock_qty,
        newReserved,
        params.caseCode,
        params.actorCode,
        `Giữ hàng ${item.qty} ${comp.sku} cho ${params.caseCode}`,
        new Date().toISOString(),
      );
    }
    sseHub.emit(mode, 'INVENTORY_UPDATED', { caseCode: params.caseCode });
  });
}

export function releaseForCase(
  db: DatabaseSync,
  mode: AppMode,
  params: { caseId: number; caseCode: string; actorCode: string },
) {
  if(!db.prepare('SELECT 1 FROM cases WHERE id=? AND code=?').get(params.caseId,params.caseCode))
    throw Error('Mã hồ sơ không khớp với hồ sơ đã chọn.');
  return withTransaction(db, () => {
    const rows = db
      .prepare("SELECT id, component_id, qty FROM stock_reservations WHERE case_id = ? AND status = 'RESERVED'")
      .all(params.caseId) as Array<{ id: number; component_id: number; qty: number }>;

    for (const r of rows) {
      const comp = db
        .prepare('SELECT id, sku, name, stock_qty, reserved_qty FROM components WHERE id = ?')
        .get(r.component_id) as { id: number; sku: string; name: string; stock_qty: number; reserved_qty: number };
      const newReserved = Math.max(0, comp.reserved_qty - r.qty);
      db.prepare('UPDATE components SET reserved_qty = ? WHERE id = ?').run(newReserved, comp.id);
      db.prepare("UPDATE stock_reservations SET status = 'RELEASED' WHERE id = ?").run(r.id);

      db.prepare(`
        INSERT INTO inventory_transactions (component_id, sku, component_name, tx_type, qty_delta, stock_before, stock_after, reserved_after, reference_code, actor_code, note, created_at)
        VALUES (?, ?, ?, 'RELEASE', 0, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        comp.id,
        comp.sku,
        comp.name,
        comp.stock_qty,
        comp.stock_qty,
        newReserved,
        params.caseCode,
        params.actorCode,
        `Hủy giữ hàng ${r.qty} ${comp.sku} cho ${params.caseCode}`,
        new Date().toISOString(),
      );
    }
    sseHub.emit(mode, 'INVENTORY_UPDATED', { caseCode: params.caseCode, released: rows.length });
    return { releasedCount: rows.length };
  });
}

export function adjustOrAuditStock(
  db: DatabaseSync,
  mode: AppMode,
  params: { componentId: number; newStockQty: number; txType: 'ADJUST' | 'AUDIT'; referenceCode: string; actorCode: string; note?: string },
) {
  if (!Number.isInteger(params.newStockQty) || params.newStockQty < 0) {
    throw new Error('Số lượng tồn kho sau điều chỉnh/kiểm kê không được âm.');
  }
  return withTransaction(db, () => {
    const comp = db.prepare('SELECT id, sku, name, stock_qty, reserved_qty FROM components WHERE id = ?').get(params.componentId) as
      | { id: number; sku: string; name: string; stock_qty: number; reserved_qty: number }
      | undefined;
    if (!comp) throw new Error('Không tìm thấy linh kiện.');
    if (params.newStockQty < comp.reserved_qty) {
      throw new Error(`Không thể đặt tồn kho (${params.newStockQty}) nhỏ hơn số lượng đang giữ (${comp.reserved_qty}).`);
    }
    const delta = params.newStockQty - comp.stock_qty;
    db.prepare('UPDATE components SET stock_qty = ? WHERE id = ?').run(params.newStockQty, comp.id);
    db.prepare(`
      INSERT INTO inventory_transactions (component_id, sku, component_name, tx_type, qty_delta, stock_before, stock_after, reserved_after, reference_code, actor_code, note, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      comp.id,
      comp.sku,
      comp.name,
      params.txType,
      delta,
      comp.stock_qty,
      params.newStockQty,
      comp.reserved_qty,
      params.referenceCode,
      params.actorCode,
      params.note ?? `${params.txType === 'AUDIT' ? 'Kiểm kê' : 'Điều chỉnh'} tồn kho ${comp.sku}`,
      new Date().toISOString(),
    );
    sseHub.emit(mode, 'INVENTORY_UPDATED', { sku: comp.sku, stockAfter: params.newStockQty });
    return { sku: comp.sku, stockBefore: comp.stock_qty, stockAfter: params.newStockQty };
  });
}
