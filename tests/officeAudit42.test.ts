import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../server/app';
import { dbManager } from '../server/db/connection';
import { countServiceCases } from '../shared/workflow';
import { stations } from '../shared/officeStations';
import { inspectPosition } from '../src/three/navigation/workplace';
import { ALL_SHOWROOM_ZONES } from '../src/office/studio/environment/PremiumShowroom';
import { useOffice3DStore } from '../src/stores/useOffice3DStore';
import { globalParkingManager } from '../src/office/simulation/parkingManager';
import { globalTrafficManager } from '../src/office/simulation/trafficManager';
import { stepCustomerJourney, type CustomerJourneyRuntime } from '../src/office/simulation/customerJourney';
import { formatSpokenVietnamese, getEmployeeVoiceProfile } from '../src/office/audio/MeetingVoiceEngine';
import { buildPayrollExcelXml } from '../src/utils/exporters';
import type { CustomerProfile, Employee } from '../shared/types';

dbManager.configure({ inMemory: true });
const app = createApp();
const db = dbManager.getDb('SIMULATION');
let token = '';

const auth = () => ({ Authorization: `Bearer ${token}`, 'X-TechPC-Mode': 'SIMULATION' });

beforeAll(async () => {
  const r = await request(app).post('/api/auth/login').send({ username: 'admin', password: 'Admin@123' });
  expect(r.status).toBe(200);
  token = r.body.token;
});

afterAll(() => {
  dbManager.closeAll();
});

describe('3D Office & Enterprise Audit 4.2 Upgrades', () => {
  it('exposes todayAttendance in /api/office-state and keeps seated talking staff atPost', async () => {
    const res = await request(app).get('/api/office-state').set(auth()).expect(200);
    expect(res.body.todayAttendance).toBeDefined();
    expect(res.body.todayAttendance['NV-010']?.status).toBe('LATE');
    expect(res.body.todayAttendance['NV-025']?.checkInTime).toBe('08:21');

    const reception = stations['NV-003'] as Employee;
    const talkingAtDesk = {
      code: 'NV-003',
      x: reception.seatX,
      z: reception.seatZ,
      goalKind: 'DESK',
      waypoints: [],
      anim: 'Talk',
    };
    const pos = inspectPosition(reception, talkingAtDesk);
    expect(pos.atPost).toBe(true);
    expect(pos.warning).toBe(false);
  });

  it('completes WARRANTY_RMA cases cleanly back to HANDOVER_COMPLETED and syncs customer status', async () => {
    const rma = db.prepare("SELECT id, code, customer_id, assigned_employee_code FROM cases WHERE stage = 'WARRANTY_RMA' LIMIT 1").get() as {
      id: number;
      code: string;
      customer_id: number;
      assigned_employee_code: string;
    };
    expect(rma).toBeDefined();
    expect(db.prepare('SELECT status FROM customers WHERE id = ?').get(rma.customer_id)?.status).toBe('WARRANTY');

    // Without targetStage=HANDOVER_COMPLETED, advancing WARRANTY_RMA is rejected
    await request(app).post(`/api/cases/${rma.id}/advance`).set(auth()).send({}).expect(400);

    // Completing warranty succeeds and updates customer + employee task
    const done = await request(app)
      .post(`/api/cases/${rma.id}/advance`)
      .set(auth())
      .send({ targetStage: 'HANDOVER_COMPLETED', note: 'Đã vệ sinh tản nhiệt & trả máy bảo hành' })
      .expect(200);
    expect(done.body.case.stage).toBe('HANDOVER_COMPLETED');
    expect(done.body.case.department_id).toBe('ROOM_CSKH');
    expect(db.prepare('SELECT status FROM customers WHERE id = ?').get(rma.customer_id)?.status).toBe('COMPLETED');
  });

  it('materializes prerequisite order & quotation on mid/late scenario templates so downstream completion never deadlocks', async () => {
    const run = await request(app)
      .post('/api/scenarios/run')
      .set(auth())
      .send({ scenarioCode: 'QA_FAILED' })
      .expect(201);
    const caseId = Number(run.body.case.id);
    expect(run.body.case.stage).toBe('QA_TESTING');

    const order = db.prepare('SELECT id, total_amount, paid_amount, payment_status FROM orders WHERE case_id = ?').get(caseId) as {
      id: number;
      total_amount: number;
      paid_amount: number;
      payment_status: string;
    };
    expect(order).toBeDefined();
    expect(order.payment_status).toBe('UNPAID');

    // Confirm QA pass -> collect payment -> advance to HANDOVER_COMPLETED seamlessly
    await request(app).post(`/api/cases/${caseId}/qa`).set(auth()).send({ passed: true }).expect(200);
    await request(app)
      .post(`/api/orders/${order.id}/payment`)
      .set(auth())
      .send({ amount: order.total_amount, expectedPaidAmount: 0 })
      .expect(200);

    const afterPay = db.prepare('SELECT stage FROM cases WHERE id = ?').get(caseId) as { stage: string };
    expect(afterPay.stage).toBe('PAYMENT_COMPLETED');

    const handedOver = await request(app).post(`/api/cases/${caseId}/advance`).set(auth()).send({}).expect(200);
    expect(handedOver.body.case.stage).toBe('HANDOVER_COMPLETED');
  });

  it('synchronizes customer status on new case creation and cancellation, and aligns QA waiting counts', async () => {
    const createdCust = await request(app)
      .post('/api/customers')
      .set(auth())
      .send({ fullName: 'Khách Kiểm Thử Vòng Đời', phone: '0911222333' })
      .expect(201);
    const custId = Number(createdCust.body.id);
    expect(db.prepare('SELECT status FROM customers WHERE id = ?').get(custId)?.status).toBe('ACTIVE');

    const createdCase = await request(app)
      .post('/api/cases')
      .set(auth())
      .send({ customerId: custId, title: 'Hồ sơ thử đồng bộ trạng thái khách' })
      .expect(201);
    const cId = Number(createdCase.body.id);
    expect(db.prepare('SELECT status FROM customers WHERE id = ?').get(custId)?.status).toBe('WAITING');

    // Advance to RECEPTION_CHECKIN -> SALES_CONSULTING -> status becomes IN_CONSULTATION
    await request(app).post(`/api/cases/${cId}/advance`).set(auth()).send({}).expect(200);
    await request(app).post(`/api/cases/${cId}/advance`).set(auth()).send({}).expect(200);
    expect(db.prepare('SELECT status FROM customers WHERE id = ?').get(custId)?.status).toBe('IN_CONSULTATION');

    // Cancel case -> customer with no prior completed orders returns to ACTIVE
    await request(app).post(`/api/cases/${cId}/advance`).set(auth()).send({ cancel: true }).expect(200);
    expect(db.prepare('SELECT status FROM customers WHERE id = ?').get(custId)?.status).toBe('ACTIVE');

    // countServiceCases counts QA_TESTING with qa_passed=1 as waiting
    const counts = countServiceCases([
      { stage: 'QA_TESTING', qa_passed: 0 },
      { stage: 'QA_TESTING', qa_passed: 1 },
      { stage: 'PENDING_APPROVAL', qa_passed: 0 },
      { stage: 'HANDOVER_COMPLETED', qa_passed: 1 },
    ]);
    expect(counts).toEqual({ waiting: 2, serving: 1 });
  });

  it('supports all 8 Showroom 3D zones and preserves manual TimeOfDay override against clock ticks', () => {
    expect(ALL_SHOWROOM_ZONES).toHaveLength(8);
    expect(ALL_SHOWROOM_ZONES.map((z) => z.id)).toContain('SR-COMPONENTS');
    expect(ALL_SHOWROOM_ZONES.map((z) => z.id)).toContain('SR-EXPERIENCE');

    const store = useOffice3DStore.getState();
    store.syncLightingToClock();
    store.setTimeOfDay('MORNING', true);
    expect(useOffice3DStore.getState().timeOfDay).toBe('MORNING');

    // Manual override to SUNSET must not be clobbered by periodic clock ticks
    store.setTimeOfDay('SUNSET');
    expect(useOffice3DStore.getState().lightingLockedToClock).toBe(false);
    store.setTimeOfDay('NOON', true);
    expect(useOffice3DStore.getState().timeOfDay).toBe('SUNSET');

    // Re-locking to operational clock allows clock updates again
    store.syncLightingToClock();
    store.setTimeOfDay('NOON', true);
    expect(useOffice3DStore.getState().timeOfDay).toBe('NOON');
  });

  it('drives a VIP car customer into parking, completes full auto-approved PC purchase, escorts box to car and drives home', async () => {
    const freeSpot = globalParkingManager.ensureCarSpotAvailable();
    expect(freeSpot).not.toBeNull();

    const custRes = await request(app)
      .post('/api/customers')
      .set(auth())
      .send({
        fullName: 'Hoàng Gia Bảo (Test Ô tô)',
        phone: '0968999888',
        segment: 'GAMING',
        requirement: 'Build PC Gaming 4K RTX & AIO',
        budget: 55_000_000,
        tier: 'VIP',
      })
      .expect(201);

    const custList = await request(app).get('/api/customers').set(auth()).expect(200);
    const cust = custList.body.customers.find((c: CustomerProfile) => c.code === custRes.body.code) as CustomerProfile;
    expect(cust).toBeDefined();

    const spawned = globalTrafficManager.spawnCustomerVehicle(cust.code, 'CAR', true, undefined, false, 62);
    expect(spawned).not.toBeNull();
    expect(spawned!.spot).not.toBeNull();

    const journey: CustomerJourneyRuntime = {
      customerCode: cust.code,
      arrivalMode: 'CAR',
      state: 'TRAVELLING',
      isWarrantyVisit: false,
      isPriorityDemo: true,
      needsStaffEscort: true,
      vehicleId: spawned!.vehicle.id,
      parkingSpotId: spawned!.spot!.id,
      x: spawned!.vehicle.x,
      y: 0,
      z: spawned!.vehicle.z,
      rotY: spawned!.vehicle.rotY,
      visible: false,
      carryingBox: false,
      waypoints: [],
      stateTimer: 0,
      bubbleText: null,
    };

    // 1. Step traffic & customer until car parks and customer walks into Reception
    let guard = 0;
    while (!(journey.state === 'RECEPTION' && journey.waypoints.length === 0) && guard < 1200) {
      globalTrafficManager.step(0.05, {
        enabled: true,
        targetCount: 4,
        rainSlowdown: false,
        crosswalkOccupiedWest: false,
        crosswalkOccupiedEast: false,
      });
      stepCustomerJourney(journey, cust, 0.05);
      guard++;
    }
    expect(journey.state).toBe('RECEPTION');
    expect(journey.visible).toBe(true);

    // 2. Auto-create case & run every workflow stage automatically (including Showroom visit, auto-quote, auto-approve, auto-order, QA, payment, handover)
    const sampleCase = db.prepare("SELECT config_items_json FROM cases WHERE stage = 'SALES_CONSULTING' LIMIT 1").get() as {
      config_items_json: string;
    };
    const items = JSON.parse(sampleCase.config_items_json);

    const cRes = await request(app)
      .post('/api/cases')
      .set(auth())
      .send({ title: 'Demo Khách Ô tô Mua PC', customerId: cust.id, customerBudget: 55_000_000, configItems: items })
      .expect(201);
    const caseId = Number(cRes.body.id);

    // Reception check-in -> Showroom hold
    await request(app).post(`/api/cases/${caseId}/advance`).set(auth()).send({}).expect(200);
    journey.demoHoldDept = 'ROOM_SHOWROOM';
    for (let i = 0; i < 400 && !(journey.serviceStop === 'ROOM_SHOWROOM' && journey.waypoints.length === 0); i++) {
      stepCustomerJourney(journey, cust, 0.05, undefined, new Map(), 'RECEPTION_CHECKIN');
    }
    expect(journey.serviceStop).toBe('ROOM_SHOWROOM');

    // Sales -> Tech -> Warehouse -> Reserve -> Quotation -> Director Auto-Approve -> Order -> Outbound -> Assembly -> QA
    journey.demoHoldDept = undefined;
    for (let step = 0; step < 4; step++) {
      await request(app).post(`/api/cases/${caseId}/advance`).set(auth()).send({}).expect(200);
    }
    const qRes = await request(app).post('/api/quotations').set(auth()).send({ caseId, items }).expect(201);
    await request(app).post(`/api/quotations/${qRes.body.quotation.id}/approve`).set(auth()).send({}).expect(200);
    const oRes = await request(app)
      .post(`/api/quotations/${qRes.body.quotation.id}/convert-order`)
      .set(auth())
      .send({})
      .expect(201);

    // Outbound -> Assembly -> QA Testing -> QA Passed -> Payment -> Handover
    for (let step = 0; step < 3; step++) {
      await request(app).post(`/api/cases/${caseId}/advance`).set(auth()).send({}).expect(200);
    }
    await request(app).post(`/api/cases/${caseId}/qa`).set(auth()).send({ passed: true }).expect(200);
    await request(app)
      .post(`/api/orders/${oRes.body.order.id}/payment`)
      .set(auth())
      .send({ amount: oRes.body.order.total_amount, expectedPaidAmount: 0 })
      .expect(200);

    // Walk customer to CSKH for handover
    for (let i = 0; i < 500 && !(journey.serviceStop === 'ROOM_CSKH' && journey.waypoints.length === 0); i++) {
      stepCustomerJourney(journey, cust, 0.05, undefined, new Map(), 'PAYMENT_COMPLETED', true);
    }
    expect(journey.serviceStop).toBe('ROOM_CSKH');

    // Complete handover -> Customer picks up PC box, triggers staff parking escort, walks back to SUV and departs city!
    await request(app).post(`/api/cases/${caseId}/advance`).set(auth()).send({}).expect(200);
    let escortedSpot: [number, number] | null = null;
    stepCustomerJourney(
      journey,
      cust,
      0.05,
      (_code, sx, sz) => {
        escortedSpot = [sx, sz];
      },
      new Map(),
      undefined,
      true,
      true,
    );
    expect(journey.carryingBox).toBe(true);
    expect(journey.state).toBe('EXITING_BUILDING');
    expect(escortedSpot).not.toBeNull();

    for (let i = 0; i < 1600 && journey.state !== 'LEAVING_CITY' && journey.state !== 'COMPLETED'; i++) {
      globalTrafficManager.step(0.05, {
        enabled: true,
        targetCount: 2,
        rainSlowdown: false,
        crosswalkOccupiedWest: false,
        crosswalkOccupiedEast: false,
      });
      stepCustomerJourney(journey, cust, 0.05);
    }
    expect(['LEAVING_CITY', 'COMPLETED']).toContain(journey.state);
  });

  it('assigns distinct natural Vietnamese voice profiles per employee and formats spoken acronyms cleanly', () => {
    const director = getEmployeeVoiceProfile({ code: 'NV-001', gender: 'Nam', departmentId: 'ROOM_DIRECTOR' });
    const maleSales = getEmployeeVoiceProfile({ code: 'NV-007', gender: 'Nam', departmentId: 'ROOM_SALES' });
    const femaleCskh = getEmployeeVoiceProfile({ code: 'NV-012', gender: 'Nữ', departmentId: 'ROOM_CSKH' });

    expect(director.preferredGender).toBe('male');
    expect(director.pitch).toBeLessThan(femaleCskh.pitch);
    expect(femaleCskh.preferredGender).toBe('female');
    expect(maleSales.preferredGender).toBe('male');
    expect(director.toneLabel).toContain('Trầm ấm');

    const spoken = formatSpokenVietnamese('NV-007 kiểm tra PSU cho PC-002 và chuyển QA sang CSKH.');
    expect(spoken).toContain('nhân viên 007');
    expect(spoken).toContain('nguồn máy tính');
    expect(spoken).toContain('hồ sơ pê xê 002');
    expect(spoken).toContain('kiểm thử chất lượng');
    expect(spoken).toContain('chăm sóc khách hàng');
  });

  it('exports a native 2-sheet Excel SpreadsheetML workbook with Vietnamese labels, formulas and totals', () => {
    const xml = buildPayrollExcelXml(
      [
        {
          id: 2,
          month: '2026-12',
          employeeId: 7,
          employeeCode: 'NV-007',
          employeeName: 'Nguyễn Văn Long',
          departmentId: 'ROOM_SALES',
          roleTitle: 'Trưởng phòng Kinh doanh',
          baseSalary: 22000000,
          workDays: 26,
          standardDays: 26,
          proratedSalary: 22000000,
          allowance: 2500000,
          kpiBonus: 3300000,
          commission: 1275000,
          overtimePay: 951923,
          deductions: 2310000,
          netSalary: 27716923,
          status: 'DRAFT',
        },
        {
          id: 1,
          month: '2026-12',
          employeeId: 1,
          employeeCode: 'NV-001',
          employeeName: 'Lưu Hoàng Thái',
          departmentId: 'ROOM_DIRECTOR',
          roleTitle: 'Giám đốc điều hành',
          baseSalary: 48000000,
          workDays: 25,
          standardDays: 26,
          proratedSalary: 46153846,
          allowance: 6000000,
          kpiBonus: 7200000,
          commission: 0,
          overtimePay: 0,
          deductions: 5040000,
          netSalary: 54313846,
          status: 'APPROVED',
        },
      ],
      '2026-12',
    );
    expect(xml).toContain('<?mso-application progid="Excel.Sheet"?>');
    expect(xml).toContain('ss:Name="Bảng lương chi tiết"');
    expect(xml).toContain('ss:Name="Tổng hợp phòng ban"');
    expect(xml).toContain('Ban Giám đốc');
    expect(xml).toContain('Kinh doanh');
    expect(xml).toContain('Đã phê duyệt');
    expect(xml).toContain('Bản nháp');
    expect(xml).toContain('ss:Formula="=SUM(R6C16:R7C16)"');
    // Sorted by department hierarchy: NV-001 (Ban Giám đốc) comes before NV-007 (Kinh doanh)
    expect(xml.indexOf('NV-001')).toBeLessThan(xml.indexOf('NV-007'));
  });
});
