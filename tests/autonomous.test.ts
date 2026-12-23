import crypto from 'node:crypto';
import request from 'supertest';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.js';
import { dbManager } from '../server/db/connection.js';

const app = createApp();

let adminToken = '';
let salesToken = '';

beforeAll(async () => {
  dbManager.configure({ inMemory: true });
  dbManager.getDb('SIMULATION');
  dbManager.getDb('LIVE');

  const adminLogin = await request(app).post('/api/auth/login').send({ username: 'admin', password: 'Admin@123' });
  expect(adminLogin.status).toBe(200);
  adminToken = adminLogin.body.token;

  const salesLogin = await request(app).post('/api/auth/login').send({ username: 'sales', password: 'TechPC@123' });
  expect(salesLogin.status).toBe(200);
  salesToken = salesLogin.body.token;
});

afterAll(() => {
  dbManager.closeAll();
});

describe('TECHPC AUTONOMOUS ENTERPRISE (V14–V20 & System Bug Fixes)', () => {
  it('V14: manages Asia/Ho_Chi_Minh working clock, speed x1..x60, time jumps and snapshot persistence', async () => {
    const getRes = await request(app)
      .get('/api/autonomous/time')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION');
    expect(getRes.status).toBe(200);
    expect(getRes.body.config.scheduleSlots.length).toBeGreaterThanOrEqual(12);

    // Jump to lunch break 12:15
    const lunchRes = await request(app)
      .put('/api/autonomous/time')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ clockMode: 'SIMULATED', speedMultiplier: 30, jumpToIsoOrHm: '12:15', paused: true });
    expect(lunchRes.status).toBe(200);
    expect(lunchRes.body.clock.hm).toBe('12:15');
    expect(lunchRes.body.clock.activeSlot.code).toBe('LUNCH_BREAK');
    expect(lunchRes.body.config.speedMultiplier).toBe(30);

    // Save & restore full simulation snapshot (Bug Fix #6 & #7)
    const snapPut = await request(app)
      .put('/api/autonomous/snapshot')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ snapshot: { staffSummary: { working: 15, lunchOrBreak: 15, inMeeting: 0 }, savedMarker: 'RELOAD_OK' } });
    expect(snapPut.status).toBe(200);

    const snapGet = await request(app)
      .get('/api/autonomous/snapshot')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION');
    expect(snapGet.status).toBe(200);
    expect(snapGet.body.snapshot.savedMarker).toBe('RELOAD_OK');
  });

  it('Bug Fix #1 & #2: blocks unapproved quotation conversion to order and blocks skipping workflow stages to handover', async () => {
    const casesRes = await request(app)
      .get('/api/cases')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION');
    const earlyCase = casesRes.body.cases.find((c: { stage: string }) => c.stage === 'SALES_CONSULTING') || casesRes.body.cases[0];

    // Move the actual configuration through technical review and stock reservation.
    for(const stage of ['TECH_COMPAT_CHECK','WAREHOUSE_STOCK_CHECK','QUOTATION_CREATED']){
      const moved=await request(app).post('/api/cases/'+earlyCase.id+'/advance')
        .set('Authorization','Bearer '+adminToken).set('X-TechPC-Mode','SIMULATION').send({});
      expect(moved.body.case?.stage,moved.body.error).toBe(stage);
    }
    // Create PENDING_APPROVAL quotation
    const qRes = await request(app)
      .post('/api/quotations')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ caseId: earlyCase.id, items: earlyCase.configItems });
    expect(qRes.status).toBe(201);

    expect(qRes.body.quotation.status).toBe('PENDING_APPROVAL');
    // Attempt to convert unapproved quotation -> MUST FAIL with 400
    const blockedOrder = await request(app)
      .post(`/api/quotations/${qRes.body.quotation.id}/convert-order`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION');
    expect(blockedOrder.status).toBe(400);
    expect(blockedOrder.body.error).toContain('chưa được phê duyệt');

    // Approve quotation -> now conversion succeeds
    const appRes = await request(app)
      .post(`/api/quotations/${qRes.body.quotation.id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION');
    expect(appRes.status).toBe(200);

    const allowedOrder = await request(app)
      .post(`/api/quotations/${qRes.body.quotation.id}/convert-order`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION');
    expect(allowedOrder.status).toBe(201);

    // Create a fresh case in SALES_CONSULTING and try jumping directly to HANDOVER_COMPLETED -> MUST FAIL
    const custs = await request(app)
      .get('/api/customers')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION');
    const newCaseRes = await request(app)
      .post('/api/cases')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ customerId: custs.body.customers[0].id, title: 'Test chặn nhảy bước bàn giao' });
    expect(newCaseRes.status).toBe(201);

    const skipHandover = await request(app)
      .post(`/api/cases/${newCaseRes.body.id}/advance`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ targetStage: 'HANDOVER_COMPLETED' });
    expect(skipHandover.status).toBe(400);
    expect(skipHandover.body.error).toContain('chưa hoàn thành các bước bắt buộc');
  });

  it('V16: scans real enterprise incidents with deduplication and convenes targeted emergency meetings (<= 10 chairs)', async () => {
    const scan1 = await request(app)
      .post('/api/autonomous/events/scan')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION');
    expect(scan1.status).toBe(200);

    // Second scan immediately must deduplicate identical event keys (0 duplicate meetings)
    const scan2 = await request(app)
      .post('/api/autonomous/events/scan')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION');
    expect(scan2.status).toBe(200);
    expect(scan2.body.triggered).toHaveLength(0);

    // Manual emergency meeting for Tech + Warehouse
    const mtgRes = await request(app)
      .post('/api/autonomous/meetings')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({
        type: 'EMERGENCY',
        severity: 'P1',
        title: 'Họp khẩn xử lý chênh lệch kho GPU',
        departments: ['ROOM_TECH', 'ROOM_WAREHOUSE'],
      });
    expect(mtgRes.status).toBe(201);
    expect(mtgRes.body.meeting.attendeeCodes).toContain('NV-001');
    expect(mtgRes.body.meeting.attendeeCodes).toContain('NV-002');
    expect(mtgRes.body.meeting.attendeeCodes.length).toBeLessThanOrEqual(10);

    const endRes = await request(app)
      .post(`/api/autonomous/meetings/${mtgRes.body.meeting.id}/complete`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ summary: 'Đã chốt kiểm kê kho linh kiện.' });
    expect(endRes.status).toBe(200);
    expect(endRes.body.meeting.status).toBe('COMPLETED');
  });

  it('V17 & Bug Fix #9: enforces missing-attendance block, paid-period lock, no double pay, LIVE voucher, and salary privacy', async () => {
    // 1. Missing attendance for future month 2099-12 -> MUST NOT default to 26 workdays, MUST REJECT
    const missingAttRes = await request(app)
      .post('/api/payroll/calculate')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ month: '2099-12' });
    expect(missingAttRes.status).toBe(400);
    expect(missingAttRes.body.error).toContain('Chưa có dữ liệu chấm công');

    // 2. Record daily check-in (late arrival at 08:25) & synthesize for 2026-11
    const checkInRes = await request(app)
      .post('/api/attendance/check-in')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ employeeCode: 'NV-007', workDate: '2026-11-10', checkInHm: '08:25', arrivalMode: 'MOTORBIKE' });
    expect(checkInRes.status).toBe(201);
    expect(checkInRes.body.log.status).toBe('LATE');
    expect(checkInRes.body.log.lateMinutes).toBe(25);

    const synthRes = await request(app)
      .post('/api/attendance/synthesize')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ month: '2026-11' });
    expect(synthRes.status).toBe(200);

    const calcRes = await request(app)
      .post('/api/payroll/calculate')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ month: '2026-11' });
    expect(calcRes.status).toBe(200);

    const approveRes = await request(app)
      .post('/api/payroll/approve')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ month: '2026-11' });
    expect(approveRes.status).toBe(200);

    const pay1 = await request(app)
      .post('/api/payroll/mark-paid')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ month: '2026-11' });
    expect(pay1.status).toBe(200);

    // 3. Block double payment for same month
    const payDup = await request(app)
      .post('/api/payroll/mark-paid')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ month: '2026-11' });
    expect(payDup.status).toBe(400);
    expect(payDup.body.error).toContain('đã được thanh toán');

    // 4. Block recalculating/modifying PAID period
    const modPaid = await request(app)
      .post('/api/payroll/calculate')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ month: '2026-11' });
    expect(modPaid.status).toBe(400);
    expect(modPaid.body.error).toContain('khóa chỉnh sửa');

    // 5. LIVE mode requires payment voucher code
    await request(app)
      .post('/api/attendance/check-in')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'LIVE')
      .send({ employeeCode: 'NV-001', workDate: '2026-10-05', checkInHm: '07:50' });
    await request(app)
      .post('/api/attendance/synthesize')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'LIVE')
      .send({ month: '2026-10' });
    await request(app)
      .post('/api/payroll/calculate')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'LIVE')
      .send({ month: '2026-10' });
    await request(app)
      .post('/api/payroll/approve')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'LIVE')
      .send({ month: '2026-10' });

    const liveNoVoucher = await request(app)
      .post('/api/payroll/mark-paid')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'LIVE')
      .send({ month: '2026-10' });
    expect(liveNoVoucher.status).toBe(400);
    expect(liveNoVoucher.body.error).toContain('Mã chứng từ');

    const liveWithVoucher = await request(app)
      .post('/api/payroll/mark-paid')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'LIVE')
      .send({ month: '2026-10', voucherCode: 'UNC-LIVE-202610-01' });
    expect(liveWithVoucher.status).toBe(200);

    // 6. Salary privacy masking on /api/office-state and /api/dashboard/overview for SALES role
    const salesOffice = await request(app)
      .get('/api/office-state')
      .set('Authorization', `Bearer ${salesToken}`)
      .set('X-TechPC-Mode', 'SIMULATION');
    expect(salesOffice.status).toBe(200);
    const ceoInSalesView = salesOffice.body.employees.find((e: { code: string }) => e.code === 'NV-001');
    const selfInSalesView = salesOffice.body.employees.find((e: { code: string }) => e.code === 'NV-007');
    expect(ceoInSalesView.baseSalary).toBe(0);
    expect(ceoInSalesView.salaryMasked).toBe(true);
    expect(selfInSalesView.baseSalary).toBeGreaterThan(0);

    const salesDash = await request(app)
      .get('/api/dashboard/overview')
      .set('Authorization', `Bearer ${salesToken}`)
      .set('X-TechPC-Mode', 'SIMULATION');
    expect(salesDash.status).toBe(200);
    expect(salesDash.body.kpis.payrollTotalNet).toBeNull();
    expect(salesDash.body.kpis.payrollMasked).toBe(true);
  });

  it('V18: processes Vietnamese accented & unaccented Voice 2.0 commands and multi-turn clarification', async () => {
    // Unaccented stock check
    const stockRes = await request(app)
      .post('/api/voice/command')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ text: 'Kiem tra xem con bao nhieu RTX 5070' });
    expect(stockRes.status).toBe(200);
    expect(stockRes.body.intent).toBe('CHECK_STOCK');
    expect(stockRes.body.replyText).toContain('5070');

    // Convene emergency meeting via Voice
    const mtgVoice = await request(app)
      .post('/api/voice/command')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ text: 'Triệu tập họp khẩn cấp phòng kỹ thuật và kho.' });
    expect(mtgVoice.status).toBe(200);
    expect(mtgVoice.body.intent).toBe('CONVENE_MEETING');
    expect(mtgVoice.body.clientAction.departmentId).toBe('ROOM_MEETING');

    // Camera to Smart Parking
    const camVoice = await request(app)
      .post('/api/voice/command')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ text: 'Chuyển camera sang bãi đỗ xe.' });
    expect(camVoice.status).toBe(200);
    expect(camVoice.body.clientAction).toEqual({ type: 'CAMERA_PRESET', preset: 'PARKING' });

    // Multi-turn clarification: missing case code on turn 1, provided on turn 2
    const turn1 = await request(app)
      .post('/api/voice/command')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ text: 'Chuyển hồ sơ sang phòng kỹ thuật' });
    expect(turn1.status).toBe(200);
    expect(turn1.body.awaitingFollowUp).toBe(true);

    const turn2 = await request(app)
      .post('/api/voice/command')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ text: 'PC-002' });
    expect(turn2.status).toBe(200);
    expect(['TRANSFER_CASE', 'TRANSFER_CASE_BLOCKED']).toContain(turn2.body.intent);
  });

  it('V19: enforces honest Zalo OA status, webhook signature & deduplication, two-way natural queries, and autoSchedule toggle', async () => {
    const cfgRes = await request(app)
      .get('/api/zalo/config')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'LIVE');
    expect(cfgRes.status).toBe(200);
    // Without real verified token, status MUST NOT falsely claim CONNECTED
    expect(cfgRes.body.settings.tokenStatus).not.toBe('CONNECTED');

    // Natural language two-way query
    const nlQuery = await request(app)
      .post('/api/zalo/simulate-query')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ senderId: 'ZALO-DIR-001', text: 'Còn bao nhiêu RTX 5070?' });
    expect(nlQuery.status).toBe(200);
    expect(nlQuery.body.reply).toContain('5070');
    expect(nlQuery.body.delivery.isSimulated).toBe(true);

    // Webhook event deduplication
    const payload = {
      event_name: 'user_send_text',
      timestamp: '1797500001',
      sender: { id: 'ZALO-DIR-001' },
      message: { msg_id: 'MSG-UNIQUE-001', text: 'Ai đang làm việc?' },
    };
    const whSecret = process.env.ZALO_WEBHOOK_SECRET || '';
    const appId = process.env.ZALO_APP_ID || '';
    const rawJson = JSON.stringify(payload);
    const sig = whSecret
      ? crypto.createHash('sha256').update(`${appId}${rawJson}${payload.timestamp}${whSecret}`).digest('hex')
      : '';

    const req1 = request(app).post('/api/zalo/webhook');
    if (sig) req1.set('X-ZEvent-Signature', sig);
    const wh1 = await req1.send(payload);
    expect(wh1.status).toBe(200);
    expect(wh1.body.reply.length).toBeGreaterThan(10);

    const req2 = request(app).post('/api/zalo/webhook');
    if (sig) req2.set('X-ZEvent-Signature', sig);
    const whDup = await req2.send(payload);
    expect(whDup.status).toBe(200);
    expect(whDup.body.deduplicated).toBe(true);
  });
});
