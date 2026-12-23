import {getWorkingTimeState} from './workingTimeService.js';
import { shiftExceptions } from './hrPayrollService.js';
import type { DatabaseSync } from 'node:sqlite';
import type { AppMode, CaseConfigItem, CaseStage, DepartmentId } from '../../shared/types.js';
import { evaluatePcCompatibility } from '../../shared/compatibility.js';
import { getStageDef } from '../../shared/workflow.js';
import { withTransaction } from '../db/connection.js';
import { writeActivityLog } from '../middleware/audit.js';
import { listAllComponents, outboundStock, releaseForCase, reserveForCase } from './inventoryService.js';
import { sseHub } from './sseHub.js';

export function syncCustomerStatus(db: DatabaseSync, customerId: number): void {
  if (!Number.isInteger(customerId) || customerId <= 0) return;
  const rows = db
    .prepare('SELECT stage, qa_passed FROM cases WHERE customer_id = ? ORDER BY id DESC')
    .all(customerId) as Array<{ stage: string; qa_passed: number }>;
  if (rows.length === 0) return;
  const open = rows.filter((r) => r.stage !== 'HANDOVER_COMPLETED' && r.stage !== 'CANCELLED');
  let nextStatus = 'ACTIVE';
  if (open.some((r) => r.stage === 'WARRANTY_RMA')) {
    nextStatus = 'WARRANTY';
  } else if (
    open.some(
      (r) =>
        ['CUSTOMER_ARRIVED', 'RECEPTION_CHECKIN', 'PENDING_APPROVAL'].includes(r.stage) ||
        (r.stage === 'QA_TESTING' && Boolean(r.qa_passed)),
    )
  ) {
    nextStatus = 'WAITING';
  } else if (open.length > 0) {
    nextStatus = 'IN_CONSULTATION';
  } else if (rows.some((r) => r.stage === 'HANDOVER_COMPLETED')) {
    nextStatus = 'COMPLETED';
  }
  db.prepare('UPDATE customers SET status = ? WHERE id = ?').run(nextStatus, customerId);
}

function transition(
  db: DatabaseSync,
  mode: AppMode,
  params: {
    caseId: number;
    actorCode: string;
    targetDepartment?: DepartmentId;
    targetStage?: CaseStage;
    note?: string;
    cancel?: boolean;
  },
) {
  const row = db.prepare('SELECT * FROM cases WHERE id = ?').get(params.caseId) as Record<string, unknown> | undefined;
  if (!row) throw new Error('Không tìm thấy hồ sơ nghiệp vụ.');

  const currentStage = String(row.stage) as CaseStage;
  const caseCode = String(row.code);
  const configItems = JSON.parse(String(row.config_items_json || '[]')) as CaseConfigItem[];
  const history = JSON.parse(String(row.handover_history_json || '[]')) as Array<Record<string, unknown>>;

  let nextStage: CaseStage;
  let nextDept: DepartmentId;

  const current=getStageDef(currentStage);
  const completingWarranty = currentStage === 'WARRANTY_RMA' && !params.cancel && params.targetStage === 'HANDOVER_COMPLETED';
  if(current.stage!==currentStage || currentStage==='CANCELLED' || (currentStage==='WARRANTY_RMA' && !completingWarranty))
    throw new Error('Hồ sơ đã đóng hoặc có trạng thái không hợp lệ.');
  if (params.cancel || params.targetStage==='CANCELLED') {
    if(current.orderIndex>=9 || db.prepare("SELECT id FROM orders WHERE case_id=? AND paid_amount>0").get(params.caseId))
      throw new Error('Đơn đã thu tiền hoặc xuất kho cần xử lý hoàn trả trước khi hủy.');
    db.prepare("UPDATE orders SET fulfillment_status='CANCELLED' WHERE case_id=?").run(params.caseId);
    db.prepare("UPDATE quotations SET status='REJECTED' WHERE case_id=? AND status IN ('APPROVED','PENDING_APPROVAL','ISSUED')").run(params.caseId);
    nextStage = 'CANCELLED';
    nextDept = 'ROOM_CSKH';
    releaseForCase(db, mode, { caseId: params.caseId, caseCode, actorCode: params.actorCode });
  } else if (completingWarranty) {
    nextStage = 'HANDOVER_COMPLETED';
    nextDept = 'ROOM_CSKH';
    if (params.targetDepartment && params.targetDepartment !== nextDept)
      throw new Error('Phòng tiếp nhận tiếp theo là ' + nextDept + '.');
  } else {
    const next=current.nextStage;
    if(!next || (params.targetStage && params.targetStage!==next))
      throw new Error('Không thể chuyển hồ sơ khi chưa hoàn thành các bước bắt buộc.');
    if (currentStage==='HANDOVER_COMPLETED' && params.targetStage!=='WARRANTY_RMA')
      throw new Error('Đã bàn giao. Chỉ mở bảo hành khi có yêu cầu.');
    nextStage=next;
    nextDept=getStageDef(next).departmentId;
    if(params.targetDepartment && params.targetDepartment!==nextDept)
      throw new Error('Phòng tiếp nhận tiếp theo là '+nextDept+'.');
    if(nextStage==='PENDING_APPROVAL' && !db.prepare("SELECT id FROM quotations WHERE case_id=? AND status='PENDING_APPROVAL'").get(params.caseId))
      throw new Error('Hãy lập báo giá để gửi phê duyệt.');
    if(nextStage==='ORDER_CONFIRMED' && !db.prepare("SELECT id FROM orders WHERE case_id=? AND fulfillment_status='CONFIRMED'").get(params.caseId))
      throw new Error('Cần phê duyệt báo giá và tạo đơn hàng trước khi xác nhận.');
    if(nextStage==='PAYMENT_COMPLETED' || nextStage==='HANDOVER_COMPLETED') {
      if(!row.qa_passed) throw new Error('Chưa xác nhận kết quả kiểm thử QA.');
      const order=db.prepare("SELECT payment_status FROM orders WHERE case_id=? AND fulfillment_status!='CANCELLED'").get(params.caseId);
      if(order?.payment_status!=='PAID') throw new Error('Kế toán chưa xác nhận đủ tiền.');
    }
  }

  // Evaluate compatibility dynamically from catalog when entering/leaving tech/warehouse stages
  const catalog = listAllComponents(db);
  const buildInputs = configItems
    .map((ci) => {
      const comp = catalog.find((c) => c.id === ci.componentId || c.sku === ci.sku);
      return comp ? { component: comp, qty: ci.qty } : null;
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  // The build was checked before the hold. Its own hold or dispatch must not turn it into a failed build.
  const compat = current.orderIndex>5?
    {status:String(row.compatibility_status),issues:[{message:String(row.compatibility_summary)}]}:
    evaluatePcCompatibility(buildInputs,catalog,Number(row.customer_budget));

  if (['WAREHOUSE_STOCK_CHECK','QUOTATION_CREATED','STOCK_DISPATCHED'].includes(nextStage) &&
      (!buildInputs.length || buildInputs.length!==configItems.length || new Set(buildInputs.map(b=>b.component.id)).size!==buildInputs.length ||
        buildInputs.some(b=>!Number.isInteger(b.qty)||b.qty<1))) throw new Error('Kiểm tra lại mã và số lượng linh kiện.');
  if (['WAREHOUSE_STOCK_CHECK','QUOTATION_CREATED'].includes(nextStage) && compat.status === 'FAIL') {
    throw new Error(`Không thể chuyển sang Kho vì cấu hình chưa tương thích: ${compat.issues[0]?.message}`);
  }

  if (nextStage === 'QUOTATION_CREATED' && buildInputs.length > 0) {
    reserveForCase(db, mode, {
      caseId: params.caseId,
      caseCode,
      items: buildInputs.map((b) => ({ componentId: b.component.id, qty: b.qty })),
      actorCode: params.actorCode,
    });
  }

  if (nextStage === 'STOCK_DISPATCHED' && buildInputs.length > 0) {
    for (const b of buildInputs) {
      const already = db
        .prepare("SELECT id FROM inventory_transactions WHERE component_id = ? AND reference_code = ? AND tx_type = 'OUTBOUND'")
        .get(b.component.id, caseCode);
      if (!already) {
        outboundStock(db, mode, {
          componentId: b.component.id,
          qty: b.qty,
          referenceCode: caseCode,
          actorCode: params.actorCode,
          note: `Xuất kho lắp ráp hồ sơ ${caseCode}`,
        });
      }
    }
  }

  // Intelligent V15 Auto-Assignment: select active employee in destination department with lowest active workload & highest KPI
  const unavailable=new Set(shiftExceptions(db,mode).keys());
  const meeting=db.prepare("SELECT attendee_codes_json FROM enterprise_meetings WHERE status='IN_PROGRESS'").get();
  const attending=JSON.parse(String(meeting?.attendee_codes_json??'[]')) as string[];
  const deptEmp = db
    .prepare(`
      SELECT e.code, e.full_name,
             (SELECT COUNT(*) FROM cases c WHERE c.assigned_employee_code = e.code AND c.stage NOT IN ('HANDOVER_COMPLETED','CANCELLED')) as active_load
      FROM employees e
      WHERE e.department_id = ? AND e.code NOT IN (SELECT value FROM json_each(?)) AND e.status NOT IN ('ON_LEAVE','ABSENT')
      ORDER BY (e.code IN (SELECT value FROM json_each(?))),active_load ASC, e.kpi_score DESC, e.id ASC
      LIMIT 1
    `)
    .get(nextDept,JSON.stringify([...unavailable]),JSON.stringify(attending)) as { code: string; full_name: string; active_load: number } | undefined;

  if(!deptEmp) throw new Error('Phòng tiếp nhận chưa có nhân viên trực.');
  const assignedEmp = deptEmp.code;
  const nowIso = getWorkingTimeState(db,mode).clock.isoString;
  const stageDef = getStageDef(nextStage);
  const note = params.note ?? `${stageDef.actorActionLabel} (${caseCode})`;

  history.unshift({
    timestamp: nowIso,
    fromStage: currentStage,
    toStage: nextStage,
    departmentId: nextDept,
    fromEmployeeCode:row.assigned_employee_code,
    assignedEmployeeCode:assignedEmp,
    actorCode: params.actorCode,
    note,
  });

  withTransaction(db, () => {
    db.prepare(`
      UPDATE cases
      SET stage = ?, department_id = ?, assigned_employee_code = ?,
          compatibility_status = ?, compatibility_summary = ?,
          qa_passed = CASE WHEN ? IN ('PAYMENT_COMPLETED','HANDOVER_COMPLETED') THEN 1 ELSE qa_passed END,
          handover_history_json = ?, updated_at = ?
      WHERE id = ?
    `).run(
      nextStage,
      nextDept,
      assignedEmp,
      compat.status,
      compat.issues[0]?.message ?? 'Đạt 13/13 tiêu chí tương thích',
      nextStage,
      JSON.stringify(history),
      nowIso,
      params.caseId,
    );

    if(nextStage==='ORDER_CONFIRMED'){
      db.prepare("UPDATE orders SET sales_owner=? WHERE case_id=? AND fulfillment_status='CONFIRMED' AND sales_owner IS NULL").run(assignedEmp,params.caseId);
    }
    if(nextStage==='CANCELLED'||nextStage==='HANDOVER_COMPLETED')db.prepare('UPDATE cases SET is_overdue=0 WHERE id=?').run(params.caseId);
    const fulfillment: Partial<Record<CaseStage,string>>={
      STOCK_DISPATCHED:'STOCK_DISPATCHED',ASSEMBLY_IN_PROGRESS:'ASSEMBLING',QA_TESTING:'QA_TESTING',
      PAYMENT_COMPLETED:'READY_HANDOVER',HANDOVER_COMPLETED:'COMPLETED',WARRANTY_RMA:'WARRANTY'
    };
    if(fulfillment[nextStage]) db.prepare("UPDATE orders SET fulfillment_status=? WHERE case_id=? AND fulfillment_status!='CANCELLED'")
      .run(fulfillment[nextStage]!,params.caseId);
    const former=String(row.assigned_employee_code);
    if(former!==assignedEmp || ['CANCELLED','HANDOVER_COMPLETED'].includes(nextStage)){
      const pending=db.prepare("SELECT code,stage FROM cases WHERE assigned_employee_code=? AND stage NOT IN ('HANDOVER_COMPLETED','CANCELLED') ORDER BY updated_at DESC LIMIT 1").get(former);
      db.prepare("UPDATE employees SET current_task=? WHERE code=? AND current_task LIKE ?").run(
        pending?'['+pending.code+'] '+getStageDef(pending.stage as CaseStage).label:'Sẵn sàng tiếp nhận hồ sơ',former,'['+caseCode+']%');
    }
    if (!['CANCELLED','HANDOVER_COMPLETED'].includes(nextStage)) {
      db.prepare('UPDATE employees SET current_task = ? WHERE code = ?').run(
        `[${caseCode}] ${stageDef.label}`,
        deptEmp.code,
      );
    }
    syncCustomerStatus(db, Number(row.customer_id));

    writeActivityLog(
      db,
      mode,
      params.actorCode,
      nextDept,
      caseCode,
      `Hồ sơ ${caseCode} chuyển sang ${nextDept} (${stageDef.label}).`,
      compat.status === 'FAIL' ? 'WARN' : 'INFO',
    );
  });


  return db.prepare('SELECT * FROM cases WHERE id = ?').get(params.caseId);
}

export function advanceCase(db:DatabaseSync,mode:AppMode,params:Parameters<typeof transition>[2]){
  const result=withTransaction(db,()=>transition(db,mode,params));
  sseHub.emit(mode,'CASE_UPDATED',{caseId:params.caseId,caseCode:result?.code,stage:result?.stage,departmentId:result?.department_id});
  return result;
}

export function runScenarioTemplate(
  db: DatabaseSync,
  mode: AppMode,
  scenarioCode: string,
  actorCode: string,
) {
  if (mode !== 'SIMULATION') {
    throw new Error('Chỉ được phép chạy kịch bản mô phỏng trong chế độ SIMULATION.');
  }

  const tpl = db.prepare('SELECT * FROM scenario_templates WHERE code = ?').get(scenarioCode) as
    | {
        code: string;
        name: string;
        description: string;
        segment: string;
        default_budget: number;
        target_department: DepartmentId;
        suggested_stage: CaseStage;
        preset_skus_json: string;
      }
    | undefined;
  if (!tpl) throw new Error(`Không tìm thấy kịch bản ${scenarioCode}.`);

  const skus = JSON.parse(tpl.preset_skus_json) as string[];
  const catalog = listAllComponents(db);
  const items: CaseConfigItem[] = skus
    .map((sku) => catalog.find((c) => c.sku === sku))
    .filter((c): c is NonNullable<typeof c> => Boolean(c))
    .map((c) => ({
      componentId: c.id,
      sku: c.sku,
      name: c.name,
      category: c.category,
      qty: 1,
      unitPrice: c.sellPrice,
      costPrice: c.costPrice,
    }));

  const compat = evaluatePcCompatibility(
    items.map((i) => ({ component: catalog.find((c) => c.id === i.componentId)!, qty: i.qty })),
    catalog,
    tpl.default_budget,
  );

  const count = (db.prepare('SELECT COUNT(*) as c FROM cases').get() as { c: number }).c;
  const code = `SCEN-${String(count + 1).padStart(3, '0')}`;
  const customer=db.prepare("SELECT u.id FROM customers u ORDER BY (SELECT COUNT(*) FROM cases c WHERE c.customer_id=u.id AND c.stage NOT IN ('CANCELLED','HANDOVER_COMPLETED')), u.id LIMIT 1").get();
  const emp=db.prepare("SELECT e.code FROM employees e WHERE e.department_id=? AND e.code NOT IN (SELECT value FROM json_each(?)) AND e.status NOT IN ('ABSENT','ON_LEAVE') ORDER BY (SELECT COUNT(*) FROM cases c WHERE c.assigned_employee_code=e.code AND c.stage NOT IN ('CANCELLED','HANDOVER_COMPLETED')), e.id LIMIT 1").get(tpl.target_department,JSON.stringify([...shiftExceptions(db,mode).keys()]));
  if(!customer || !emp)throw new Error('Thiếu khách hàng hoặc nhân viên trực tại phòng tiếp nhận.');
  const nowIso = getWorkingTimeState(db,mode).clock.isoString;
  const isOverdue = tpl.code === 'TASK_OVERDUE' ? 1 : 0;
  const deadline = new Date(Date.parse(nowIso) + (isOverdue ? -3600000 : 24 * 3600000)).toISOString();
  const stageDef = getStageDef(tpl.suggested_stage);

  const insertedCaseId = withTransaction(db, () => {
    const res = db
      .prepare(`
        INSERT INTO cases (
          code, title, customer_id, customer_budget, segment, requirement, stage,
          department_id, assigned_employee_code, priority, deadline, config_items_json,
          compatibility_status, compatibility_summary, qa_passed, is_overdue, scenario_code, handover_history_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)
      `)
      .run(
        code,
        tpl.name,
        customer.id,
        tpl.default_budget,
        tpl.segment,
        tpl.description,
        tpl.suggested_stage,
        tpl.target_department,
        emp.code,
        isOverdue ? 'P0' : 'P1',
        deadline,
        JSON.stringify(items),
        compat.status,
        compat.issues[0]?.message ?? 'Đạt 13/13 tiêu chí tương thích',
        isOverdue,
        tpl.code,
        JSON.stringify([
          {
            timestamp: nowIso,
            fromStage: 'INIT',
            toStage: tpl.suggested_stage,
            departmentId: tpl.target_department,
            assignedEmployeeCode: emp.code,
            actorCode,
            note: `Khởi chạy kịch bản ${tpl.code}: ${tpl.name}`,
          },
        ]),
        nowIso,
        nowIso,
      );

    const caseId = Number(res.lastInsertRowid);

    if (stageDef.orderIndex >= 7 && stageDef.orderIndex <= 13 && items.length > 0) {
      const snapshotItems = items.map((i) => ({
        componentId: i.componentId,
        sku: i.sku,
        name: i.name,
        category: i.category,
        qty: i.qty,
        snapshotUnitPrice: i.unitPrice,
        snapshotCostPrice: i.costPrice,
      }));
      const subtotal = snapshotItems.reduce((s, i) => s + i.snapshotUnitPrice * i.qty, 0);
      const totalCost = snapshotItems.reduce((s, i) => s + i.snapshotCostPrice * i.qty, 0);
      const serviceFee = 350000;
      const discount = 0;
      const taxable = Math.max(0, subtotal - discount + serviceFee);
      const taxAmount = Math.round(taxable * 0.08);
      const totalAmount = taxable + taxAmount;
      const estimatedProfit = subtotal - discount + serviceFee - totalCost;
      const qCount = (db.prepare('SELECT COUNT(*) as c FROM quotations').get() as { c: number }).c;
      const qCode = `BG-SCEN-${String(qCount + 1).padStart(3, '0')}`;
      const qStatus = tpl.suggested_stage === 'PENDING_APPROVAL' ? 'PENDING_APPROVAL' : 'CONVERTED';
      const qRes = db
        .prepare(`
          INSERT INTO quotations (
            code, version, case_id, customer_id, customer_budget, items_snapshot_json,
            subtotal, discount_amount, service_fee, tax_rate, tax_amount, total_amount, estimated_profit,
            within_budget, status, created_by, approved_by, issued_at, created_at, note
          ) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, 0.08, ?, ?, ?, ?, ?, 'NV-015', ?, ?, ?, ?)
        `)
        .run(
          qCode,
          caseId,
          customer.id,
          tpl.default_budget,
          JSON.stringify(snapshotItems),
          subtotal,
          discount,
          serviceFee,
          taxAmount,
          totalAmount,
          estimatedProfit,
          totalAmount <= tpl.default_budget ? 1 : 0,
          qStatus,
          qStatus === 'PENDING_APPROVAL' ? null : 'NV-001',
          qStatus === 'PENDING_APPROVAL' ? null : nowIso,
          nowIso,
          `Báo giá tự động cho kịch bản ${code}`,
        );

      if (stageDef.orderIndex >= 8) {
        const oCount = (db.prepare('SELECT COUNT(*) as c FROM orders').get() as { c: number }).c;
        const oCode = `DH-SCEN-${String(oCount + 1).padStart(3, '0')}`;
        const paid = stageDef.orderIndex >= 12 ? totalAmount : 0;
        const payStatus = stageDef.orderIndex >= 12 ? 'PAID' : 'UNPAID';
        const fulfillmentMap: Partial<Record<CaseStage, string>> = {
          ORDER_CONFIRMED: 'CONFIRMED',
          STOCK_DISPATCHED: 'STOCK_DISPATCHED',
          ASSEMBLY_IN_PROGRESS: 'ASSEMBLING',
          QA_TESTING: 'QA_TESTING',
          PAYMENT_COMPLETED: 'READY_HANDOVER',
          HANDOVER_COMPLETED: 'COMPLETED',
        };
        db.prepare(`
          INSERT INTO orders (code, quotation_id, case_id, customer_id, sales_owner, total_amount, paid_amount, payment_status, fulfillment_status, warranty_until, created_at)
          VALUES (?, ?, ?, ?, 'NV-007', ?, ?, ?, ?, NULL, ?)
        `).run(
          oCode,
          Number(qRes.lastInsertRowid),
          caseId,
          customer.id,
          totalAmount,
          paid,
          payStatus,
          fulfillmentMap[tpl.suggested_stage] ?? 'CONFIRMED',
          nowIso,
        );
      }
    }

    if (!['CANCELLED', 'HANDOVER_COMPLETED'].includes(tpl.suggested_stage)) {
      db.prepare('UPDATE employees SET current_task = ? WHERE code = ?').run(
        `[${code}] ${stageDef.label}`,
        emp.code,
      );
    }
    syncCustomerStatus(db, Number(customer.id));

    writeActivityLog(
      db,
      'SIMULATION',
      actorCode,
      tpl.target_department,
      code,
      `Chạy kịch bản ${tpl.code} (${tpl.name}) -> ${compat.status}`,
      compat.status === 'FAIL' || isOverdue ? 'WARN' : 'INFO',
    );
    return caseId;
  });

  sseHub.emit(mode, 'CASE_UPDATED', { caseCode: code, scenario: tpl.code });
  return db.prepare('SELECT * FROM cases WHERE id = ?').get(insertedCaseId);
}
