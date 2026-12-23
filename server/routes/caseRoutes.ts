import {refreshDeadlines} from '../services/workingTimeService.js';
import { shiftExceptions } from '../services/hrPayrollService.js';
import { Router } from 'express';
import { attachModeDb, requireAuth, requirePermission, type AuthenticatedRequest } from '../middleware/auth.js';
import { writeActivityLog, writeAuditLog } from '../middleware/audit.js';
import { advanceCase, runScenarioTemplate, syncCustomerStatus } from '../services/workflowService.js';
import { evaluatePcCompatibility } from '../../shared/compatibility.js';
import { listAllComponents, resolveItems } from '../services/inventoryService.js';
import { sseHub } from '../services/sseHub.js';
import { canSeeFullCustomerPii } from './simulationRoutes.js';
import type { CaseStage, DepartmentId, PcComponent } from '../../shared/types.js';

const router = Router();
router.use(attachModeDb);
router.use(requireAuth);

router.get('/customers', requirePermission('cases:read'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const allowPii = canSeeFullCustomerPii(authed.user!.role);
  const rows = authed.db.prepare('SELECT * FROM customers ORDER BY id ASC').all() as Array<Record<string, unknown>>;
  res.json({
    customers: rows.map((r) => {
      const rawPhone = String(r.phone || '');
      const rawEmail = String(r.email || '');
      return {
        id: Number(r.id),
        code: String(r.code),
        fullName: String(r.full_name),
        phone: allowPii ? rawPhone : rawPhone.length >= 6 ? `${rawPhone.slice(0, 3)}****${rawPhone.slice(-3)}` : '***',
        email: allowPii ? rawEmail : rawEmail.includes('@') ? `${rawEmail.slice(0, 2)}***@${rawEmail.split('@')[1]}` : '***',
        segment: String(r.segment),
        requirement: String(r.requirement),
        budget: Number(r.budget),
        tier: String(r.tier),
        status: String(r.status),
        notes: String(r.notes),
      };
    }),
  });
});

router.post('/customers', requirePermission('cases:write'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const b = req.body ?? {};
  if (!b.fullName || !b.phone) {
    res.status(400).json({ error: 'Vui lòng nhập họ tên và số điện thoại khách hàng.' });
    return;
  }
  const phone=String(b.phone).replace(/[\s().-]/g,'').replace(/^\+84/,'0');
  const name=String(b.fullName).trim();
  if(!phone || !name){res.status(400).json({error:'Thiếu tên hoặc số điện thoại.'});return;}
  const duplicate=authed.db.prepare('SELECT code,phone,full_name FROM customers').all().find(row=>
    String(row.phone).replace(/[\s().-]/g,'').replace(/^\+84/,'0')===phone &&
    String(row.full_name).trim().toLowerCase()===name.toLowerCase());
  if(duplicate){res.status(409).json({error:'Khách hàng đã có mã '+duplicate.code+'. Hãy chọn lại khách để tạo hồ sơ.'});return;}
  const count = (authed.db.prepare('SELECT COUNT(*) as c FROM customers').get() as { c: number }).c;
  const code = `KH-${String(count + 1).padStart(3, '0')}`;
  const r = authed.db
    .prepare(`
      INSERT INTO customers (code, full_name, phone, email, segment, requirement, budget, tier, appearance_json, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)
    `)
    .run(
      code,
      String(b.fullName),
      String(b.phone),
      String(b.email || ''),
      String(b.segment || 'GAMING'),
      String(b.requirement || 'Tư vấn cấu hình PC'),
      Number(b.budget || 30000000),
      String(b.tier || 'STANDARD'),
      JSON.stringify({ skinTone: '#F1C2A0', hairColor: '#1E293B', hairStyle: 'short', outfitTop: '#2563EB', outfitBottom: '#1E293B' }),
      String(b.notes || ''),
    );
  writeActivityLog(authed.db,authed.appMode,authed.user!.employeeCode,'ROOM_RECEPTION',null,'Thêm khách hàng '+code+' · '+name,'INFO');
  writeAuditLog(authed.db, req, 'CUSTOMER_CREATE', 'CUSTOMER', code, `Tạo khách hàng ${b.fullName}`);
  sseHub.emit(authed.appMode, 'SYNC_ALL', { customerCode: code });
  res.status(201).json({ id: Number(r.lastInsertRowid), code });
});

router.get('/cases', requirePermission('cases:read'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  refreshDeadlines(authed.db,authed.appMode);
  const rows = authed.db
    .prepare(`
      SELECT c.*, cu.full_name as customer_name, e.full_name as assigned_employee_name
      FROM cases c
      LEFT JOIN customers cu ON cu.id = c.customer_id
      LEFT JOIN employees e ON e.code = c.assigned_employee_code
      ORDER BY c.id DESC
    `)
    .all() as Array<Record<string, unknown>>;

  res.json({
    cases: rows.map((r) => ({
      id: Number(r.id),
      code: String(r.code),
      title: String(r.title),
      customerId: Number(r.customer_id),
      customerName: r.customer_name ? String(r.customer_name) : 'Khách lẻ',
      customerBudget: Number(r.customer_budget),
      segment: String(r.segment),
      requirement: String(r.requirement),
      stage: String(r.stage),
      departmentId: String(r.department_id),
      assignedEmployeeCode: String(r.assigned_employee_code),
      assignedEmployeeName: r.assigned_employee_name ? String(r.assigned_employee_name) : String(r.assigned_employee_code),
      priority: String(r.priority),
      deadline: String(r.deadline),
      configItems: JSON.parse(String(r.config_items_json || '[]')),
      compatibilityStatus: String(r.compatibility_status),
      compatibilitySummary: String(r.compatibility_summary),
      qaPassed: Boolean(r.qa_passed),
      isOverdue: Boolean(r.is_overdue),
      scenarioCode: r.scenario_code ? String(r.scenario_code) : undefined,
      handoverHistory: JSON.parse(String(r.handover_history_json || '[]')),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    })),
  });
});

router.post('/cases', requirePermission('cases:write'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const b = req.body ?? {};
  if (!b.customerId || !b.title) {
    res.status(400).json({ error: 'Vui lòng chọn khách hàng và nhập tiêu đề hồ sơ.' });
    return;
  }
  const cust = authed.db.prepare('SELECT id, budget, segment, requirement FROM customers WHERE id = ?').get(Number(b.customerId)) as
    | { id: number; budget: number; segment: string; requirement: string }
    | undefined;
  if (!cust) {
    res.status(404).json({ error: 'Không tìm thấy khách hàng.' });
    return;
  }

  const count = (authed.db.prepare('SELECT COUNT(*) as c FROM cases').get() as { c: number }).c;
  const code = `PC-${String(count + 1).padStart(3, '0')}`;
  const budget = Number(b.customerBudget ?? cust.budget);
  if(!Number.isSafeInteger(budget)||budget<0){
    res.status(400).json({error:'Ngân sách không hợp lệ.'});return;
  }
  const catalog = listAllComponents(authed.db);
  const resolved=resolveItems(b.configItems ?? [],catalog);
  if(!resolved){
    res.status(400).json({error:'Linh kiện không tồn tại, bị trùng hoặc số lượng không hợp lệ.'});return;
  }
  const compat = evaluatePcCompatibility(resolved, catalog, budget);
  const nowIso = refreshDeadlines(authed.db,authed.appMode).isoString;
  const dept: DepartmentId = 'ROOM_RECEPTION';
  const emp = authed.db.prepare('SELECT code FROM employees WHERE department_id = ? AND code NOT IN (SELECT value FROM json_each(?)) AND status IN (\'ACTIVE\',\'IDLE\',\'BUSY\') ORDER BY (SELECT count(*) FROM cases WHERE assigned_employee_code=employees.code AND stage NOT IN (\'CANCELLED\',\'HANDOVER_COMPLETED\')),id LIMIT 1').get(dept,JSON.stringify([...shiftExceptions(authed.db,authed.appMode).keys()])) as { code: string } | undefined;

  if(!emp){res.status(409).json({error:'Chưa có lễ tân trực.'});return;}
  const r = authed.db
    .prepare(`
      INSERT INTO cases (
        code, title, customer_id, customer_budget, segment, requirement, stage,
        department_id, assigned_employee_code, priority, deadline, config_items_json,
        compatibility_status, compatibility_summary, qa_passed, is_overdue, handover_history_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'CUSTOMER_ARRIVED', ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?)
    `)
    .run(
      code,
      String(b.title),
      cust.id,
      budget,
      String(b.segment || cust.segment),
      String(b.requirement || cust.requirement),
      dept,
      emp?.code ?? authed.user!.employeeCode,
      String(b.priority || 'P2'),
      new Date(Date.parse(nowIso) + 24 * 3600000).toISOString(),
      JSON.stringify(
        resolved.map((x: { component: PcComponent; qty: number }) => ({
          componentId: x.component.id,
          sku: x.component.sku,
          name: x.component.name,
          category: x.component.category,
          qty: x.qty,
          unitPrice: x.component.sellPrice,
          costPrice: x.component.costPrice,
        })),
      ),
      compat.status,
      compat.issues[0]?.message ?? 'Đạt chuẩn tương thích',
      JSON.stringify([
        {
          timestamp: nowIso,
          fromStage: 'INIT',
          toStage: 'CUSTOMER_ARRIVED',
          departmentId: dept,
          actorCode: authed.user!.employeeCode,
          note: `Tạo hồ sơ ${code}`,
        },
      ]),
      nowIso,
      nowIso,
    );

  authed.db.prepare('UPDATE employees SET current_task = ? WHERE code = ?').run(`[${code}] Khách hàng đến`, emp.code);
  syncCustomerStatus(authed.db, cust.id);
  writeActivityLog(authed.db, authed.appMode, authed.user!.employeeCode, dept, code, `Tạo hồ sơ tư vấn mới ${code}`, 'INFO');
  writeAuditLog(authed.db, req, 'CASE_CREATE', 'CASE', code, String(b.title));
  sseHub.emit(authed.appMode, 'CASE_UPDATED', { caseCode: code });
  res.status(201).json({ id: Number(r.lastInsertRowid), code });
});

router.patch('/cases/:id/config', requirePermission('cases:write'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const caseId = Number(req.params.id);
  if(req.body?.expectedUpdatedAt && authed.db.prepare('SELECT updated_at FROM cases WHERE id=?').get(caseId)?.updated_at!==req.body.expectedUpdatedAt){
    res.status(409).json({error:'Cấu hình đã thay đổi. Hãy mở lại hồ sơ.'});return;
  }
  const { items } = (req.body ?? {}) as { items?: Array<{ componentId: number; qty?: number }> };
  const row = authed.db.prepare('SELECT id, code, customer_budget FROM cases WHERE id = ?').get(caseId) as
    | { id: number; code: string; customer_budget: number }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ.' });
    return;
  }

  const catalog = listAllComponents(authed.db);
  if(!authed.db.prepare("SELECT id FROM cases WHERE id=? AND stage IN ('CUSTOMER_ARRIVED','RECEPTION_CHECKIN','SALES_CONSULTING','TECH_COMPAT_CHECK','WAREHOUSE_STOCK_CHECK')").get(caseId)){
    res.status(409).json({error:'Cấu hình đã chốt giữ kho. Hãy tạo phiên bản hồ sơ mới.'});return;
  }
  const resolved=resolveItems(items,catalog);
  if(!resolved){
    res.status(400).json({error:'Linh kiện không tồn tại, bị trùng hoặc số lượng không hợp lệ.'});return;
  }
  const compat = evaluatePcCompatibility(resolved, catalog, row.customer_budget);
  authed.db
    .prepare('UPDATE cases SET config_items_json = ?, compatibility_status = ?, compatibility_summary = ?, updated_at = ? WHERE id = ?')
    .run(
      JSON.stringify(
        resolved.map((x) => ({
          componentId: x.component.id,
          sku: x.component.sku,
          name: x.component.name,
          category: x.component.category,
          qty: x.qty,
          unitPrice: x.component.sellPrice,
          costPrice: x.component.costPrice,
        })),
      ),
      compat.status,
      compat.issues[0]?.message ?? 'Đạt 13/13 tiêu chí tương thích',
      new Date().toISOString(),
      caseId,
    );

  sseHub.emit(authed.appMode, 'CASE_UPDATED', { caseCode: row.code });
  res.json({ ok: true, compatibility: compat });
});

router.post('/cases/:id/qa',requirePermission('cases:advance'),(req,res)=>{
  const a=req as AuthenticatedRequest;
  const id=Number(req.params.id);
  const row=a.db.prepare("SELECT code,customer_id FROM cases WHERE id=? AND stage='QA_TESTING' AND qa_passed=0").get(id);
  if(!row || req.body?.passed!==true){res.status(400).json({error:'Cần xác nhận đạt QA ở bước kiểm thử.'});return;}
  a.db.prepare('UPDATE cases SET qa_passed=1,updated_at=? WHERE id=?').run(new Date().toISOString(),id);
  syncCustomerStatus(a.db, Number(row.customer_id));
  writeActivityLog(a.db,a.appMode,a.user!.employeeCode,'ROOM_ASSEMBLY',String(row.code),'Xác nhận kiểm thử đạt, chuyển yêu cầu thu tiền.','INFO');
  writeAuditLog(a.db,req,'QA_PASS','CASE',String(id),'Kiểm thử đạt');
  sseHub.emit(a.appMode,'CASE_UPDATED',{caseId:id});
  res.json({ok:true});
});

router.post('/cases/:id/advance', requirePermission('cases:advance'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const caseId = Number(req.params.id);
  const current=authed.db.prepare('SELECT stage,updated_at FROM cases WHERE id=?').get(caseId);
  if((req.body?.expectedStage && current?.stage!==req.body.expectedStage) ||
     (req.body?.expectedUpdatedAt && current?.updated_at!==req.body.expectedUpdatedAt)){
    res.status(409).json({error:'Hồ sơ đã thay đổi ở nơi khác. Hãy kiểm tra bước mới.'});return;
  }
  const { targetDepartment, targetStage, note, cancel } = (req.body ?? {}) as {
    targetDepartment?: DepartmentId;
    targetStage?: CaseStage;
    note?: string;
    cancel?: boolean;
  };
  try {
    const updated = advanceCase(authed.db, authed.appMode, {
      caseId,
      actorCode: authed.user!.employeeCode,
      targetDepartment,
      targetStage,
      note,
      cancel,
    });
    writeAuditLog(authed.db, req, 'CASE_ADVANCE', 'CASE', String(caseId), `Chuyển bước hồ sơ ID ${caseId}`);
    res.json({ ok: true, case: updated });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể chuyển trạng thái hồ sơ.' });
  }
});

router.get('/scenarios', requirePermission('cases:read'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const rows = authed.db.prepare('SELECT * FROM scenario_templates ORDER BY rowid ASC').all();
  res.json({ scenarios: rows });
});

router.post('/scenarios/run', requirePermission('cases:write'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const { scenarioCode } = (req.body ?? {}) as { scenarioCode?: string };
  if (!scenarioCode) {
    res.status(400).json({ error: 'Thiếu mã kịch bản scenarioCode.' });
    return;
  }
  try {
    const created = runScenarioTemplate(authed.db, authed.appMode, scenarioCode, authed.user!.employeeCode);
    writeAuditLog(authed.db, req, 'SCENARIO_RUN', 'SCENARIO', scenarioCode, `Khởi chạy kịch bản ${scenarioCode}`);
    res.status(201).json({ ok: true, case: created });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể chạy kịch bản.' });
  }
});

export default router;
