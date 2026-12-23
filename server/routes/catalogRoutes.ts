import { Router } from 'express';
import { attachModeDb, requireAuth, requirePermission, type AuthenticatedRequest } from '../middleware/auth.js';
import { writeAuditLog } from '../middleware/audit.js';
import { listAllComponents, resolveItems } from '../services/inventoryService.js';
import { evaluatePcCompatibility } from '../../shared/compatibility.js';
import { sseHub } from '../services/sseHub.js';

const router = Router();
router.use(attachModeDb);
router.use(requireAuth);

router.get('/components', requirePermission('catalog:read'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const components = listAllComponents(authed.db);
  res.json({ components });
});

router.post('/components', requirePermission('catalog:write'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const b = req.body ?? {};
  if (!b.sku || !b.name || !b.category) {
    res.status(400).json({ error: 'Thiếu thông tin sku, name hoặc category.' });
    return;
  }
  const sku=String(b.sku).trim();
  if(!sku||!String(b.name).trim()||authed.db.prepare('SELECT 1 FROM components WHERE TRIM(sku)=? COLLATE NOCASE').get(sku)){
    res.status(400).json({error:'Thiếu tên hoặc mã linh kiện đã tồn tại.'});return;
  }
  if([b.costPrice,b.sellPrice,b.stockQty,b.minStock,b.warrantyMonths].some(v=>v!==undefined&&(!Number.isSafeInteger(Number(v))||Number(v)<0))){
    res.status(400).json({error:'Giá, số lượng và bảo hành phải là số nguyên không âm.'});return;
  }
  const sup = authed.db.prepare('SELECT id FROM suppliers LIMIT 1').get() as { id: number };
  const result = authed.db
    .prepare(`
      INSERT INTO components (
        sku, name, category, brand, model, image_url, specs_json,
        cost_price, sell_price, stock_qty, reserved_qty, min_stock, warranty_months,
        supplier_id, price_note, recommended_segments_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)
    `)
    .run(
      sku,
      String(b.name),
      String(b.category),
      String(b.brand || 'OEM'),
      String(b.model || b.name),
      '/assets/parts/default.svg',
      JSON.stringify(b.specs || { isVerified: false }),
      Number(b.costPrice || 0),
      Number(b.sellPrice || 0),
      Math.max(0, Number(b.stockQty || 0)),
      Number(b.minStock ?? 3),
      Number(b.warrantyMonths ?? 36),
      Number(b.supplierId || sup.id),
      authed.appMode === 'SIMULATION' ? 'Giá mô phỏng tham khảo (chưa xác minh thị trường)' : 'Giá niêm yết nội bộ',
      JSON.stringify(b.recommendedSegments || []),
    );
  writeAuditLog(authed.db, req, 'COMPONENT_CREATE', 'COMPONENT', String(b.sku), `Thêm linh kiện ${b.name}`);
  sseHub.emit(authed.appMode, 'INVENTORY_UPDATED', { sku: b.sku });
  res.status(201).json({ id: Number(result.lastInsertRowid) });
});

router.patch('/components/:id', requirePermission('catalog:write'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const id = Number(req.params.id);
  const b = req.body ?? {};
  const existing = authed.db.prepare('SELECT id, sku, sell_price, cost_price, min_stock FROM components WHERE id = ?').get(id) as
    | { id: number; sku: string; sell_price: number; cost_price: number; min_stock: number }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Không tìm thấy linh kiện.' });
    return;
  }

  const sellPrice = b.sellPrice !== undefined ? Number(b.sellPrice) : existing.sell_price;
  const costPrice = b.costPrice !== undefined ? Number(b.costPrice) : existing.cost_price;
  const minStock = b.minStock !== undefined ? Number(b.minStock) : existing.min_stock;

  if([sellPrice,costPrice,minStock].some(v=>!Number.isSafeInteger(v)||v<0)){
    res.status(400).json({error:'Giá và tồn tối thiểu phải là số nguyên không âm.'});return;
  }
  authed.db.prepare('UPDATE components SET sell_price = ?, cost_price = ?, min_stock = ? WHERE id = ?').run(
    sellPrice,
    costPrice,
    minStock,
    id,
  );
  writeAuditLog(authed.db, req, 'COMPONENT_UPDATE', 'COMPONENT', existing.sku, `Cập nhật giá bán ${sellPrice}`);
  sseHub.emit(authed.appMode, 'INVENTORY_UPDATED', { sku: existing.sku });
  res.json({ ok: true, id, sellPrice, costPrice, minStock });
});

router.post('/compatibility/check', requirePermission('catalog:read'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const { items, customerBudget } = (req.body ?? {}) as {
    items?: Array<{ componentId?: number; sku?: string; qty?: number }>;
    customerBudget?: number;
  };
  const catalog = listAllComponents(authed.db);
  const resolved=resolveItems(items,catalog);
  if(!resolved){
    res.status(400).json({error:'Linh kiện không tồn tại, bị trùng hoặc số lượng không hợp lệ.'});return;
  }
  const result = evaluatePcCompatibility(resolved, catalog, customerBudget);
  res.json(result);
});

router.get('/suppliers', requirePermission('catalog:read'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const rows = authed.db.prepare('SELECT * FROM suppliers ORDER BY id ASC').all() as Array<{
    id: number;
    code: string;
    name: string;
    contact_name: string;
    phone: string;
    email: string;
    address: string;
    rating: number;
  }>;
  res.json({
    suppliers: rows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      contactName: r.contact_name,
      phone: r.phone,
      email: r.email,
      address: r.address,
      rating: r.rating,
    })),
  });
});

export default router;
