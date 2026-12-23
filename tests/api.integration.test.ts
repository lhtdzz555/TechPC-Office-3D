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

describe('TechPC Office 3D Enterprise API Integration Tests', () => {
  it('isolates SIMULATION and LIVE databases strictly', async () => {
    const simRes = await request(app)
      .get('/api/cases')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION');
    expect(simRes.status).toBe(200);
    expect(simRes.body.cases.length).toBeGreaterThanOrEqual(4);

    const liveRes = await request(app)
      .get('/api/cases')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'LIVE');
    expect(liveRes.status).toBe(200);
    expect(liveRes.body.cases.length).toBe(0);
  });

  it('prevents negative inventory and duplicate outbound for the same reference code', async () => {
    const comps = await request(app)
      .get('/api/components')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION');
    const cpu = comps.body.components.find((c: { sku: string }) => c.sku === 'CPU-I5-14600K');
    expect(cpu).toBeDefined();

    // First outbound succeeds
    const out1 = await request(app)
      .post('/api/inventory/outbound')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ componentId: cpu.id, qty: 1, referenceCode: 'TEST-PX-001' });
    expect(out1.status).toBe(200);

    // Duplicate outbound with same referenceCode is rejected
    const outDup = await request(app)
      .post('/api/inventory/outbound')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ componentId: cpu.id, qty: 1, referenceCode: 'TEST-PX-001' });
    expect(outDup.status).toBe(400);

    // Outbound exceeding stock is rejected (no negative inventory)
    const outExcess = await request(app)
      .post('/api/inventory/outbound')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ componentId: cpu.id, qty: 999, referenceCode: 'TEST-PX-999' });
    expect(outExcess.status).toBe(400);
  });

  it('keeps issued quotation prices immutable even when catalog prices change later', async () => {
    const compsRes = await request(app)
      .get('/api/components')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION');
    const comp = compsRes.body.components[0];

    const casesRes = await request(app)
      .get('/api/cases')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION');
    const targetCase = casesRes.body.cases.find((c:{stage:string})=>c.stage==='SALES_CONSULTING');
    for(let i=0;i<3;i++) await request(app).post('/api/cases/'+targetCase.id+'/advance')
      .set('Authorization','Bearer '+adminToken).set('X-TechPC-Mode','SIMULATION').send({}).expect(200);

    const qRes = await request(app)
      .post('/api/quotations')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ caseId: targetCase.id, items: targetCase.configItems });
    expect(qRes.status).toBe(201);
    const originalTotal = qRes.body.quotation.total_amount;

    await request(app).post('/api/quotations/'+qRes.body.quotation.id+'/approve')
      .set('Authorization','Bearer '+adminToken).set('X-TechPC-Mode','SIMULATION').expect(200);
    // Issue quotation
    await request(app)
      .post(`/api/quotations/${qRes.body.quotation.id}/issue`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION').expect(200);

    // Change catalog price dramatically
    await request(app)
      .patch(`/api/components/${targetCase.configItems[0].componentId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ sellPrice: comp.sellPrice + 5_000_000 });

    const listRes = await request(app)
      .get('/api/quotations')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION');
    const fetched = listRes.body.quotations.find((q: { id: number }) => q.id === qRes.body.quotation.id);
    expect(fetched.totalAmount).toBe(originalTotal);
  });

  it('enforces RBAC on payroll visibility and Voice Assistant commands', async () => {
    const month = new Date().toISOString().slice(0, 7);

    // Sales employee only sees their own payslip (1 row), never all 30
    const salesPayroll = await request(app)
      .get(`/api/payroll?month=${month}`)
      .set('Authorization', `Bearer ${salesToken}`)
      .set('X-TechPC-Mode', 'SIMULATION');
    expect(salesPayroll.status).toBe(200);
    expect(salesPayroll.body.records).toHaveLength(1);
    expect(salesPayroll.body.records[0].employeeCode).toBe('NV-007');

    // Sales employee is forbidden from querying total payroll via Voice
    const voiceForbidden = await request(app)
      .post('/api/voice/command')
      .set('Authorization', `Bearer ${salesToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ text: 'Cho tôi xem tổng lương tháng này.' });
    expect(voiceForbidden.status).toBe(403);

    // Voice stock query with trailing period succeeds
    const voiceStock = await request(app)
      .post('/api/voice/command')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ text: 'Kiểm tra tồn kho RTX 5060 Ti.' });
    expect(voiceStock.status).toBe(200);
    expect(voiceStock.body.replyText).toContain('RTX 5060 Ti');

    // Admin triggers sensitive Voice approval -> requires confirmation first
    const voiceNeedConfirm = await request(app)
      .post('/api/voice/command')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ text: 'Duyệt báo giá chờ duyệt' });
    expect(voiceNeedConfirm.status).toBe(200);
    expect(voiceNeedConfirm.body.requiresConfirmation).toBe(true);
    expect(voiceNeedConfirm.body.confirmationId).toBeTruthy();
  });

  it('generates 10-section LabOps Executive Brief and deduplicates Zalo report sends', async () => {
    const briefRes = await request(app)
      .get('/api/reports/brief')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION');
    expect(briefRes.status).toBe(200);
    expect(briefRes.body.text).toContain('1. TECHPC | DAILY EXECUTIVE BRIEF');
    expect(briefRes.body.text).toContain('2. VERDICT');
    expect(briefRes.body.text).toContain('10. TRUY VẤN NHANH');

    const dedupeKey = 'DAILY_1700:2026-12-17-TEST';
    const send1 = await request(app)
      .post('/api/reports/send')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ scheduleCode: 'DAILY_1700', dedupeKey });
    expect(send1.status).toBe(200);
    expect(send1.body.deduplicated).toBeUndefined();

    const send2 = await request(app)
      .post('/api/reports/send')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('X-TechPC-Mode', 'SIMULATION')
      .send({ scheduleCode: 'DAILY_1700', dedupeKey });
    expect(send2.status).toBe(200);
    expect(send2.body.deduplicated).toBe(true);
  });
});
