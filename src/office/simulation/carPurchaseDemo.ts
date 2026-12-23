import type { CustomerProfile, PcComponent } from '@shared/types';

type ApiQuotationRow = { id: number; code: string; total_amount?: number; totalAmount?: number };
type ApiOrderRow = { id: number; code: string; total_amount?: number; totalAmount?: number };
import { apiRequest } from '@/api/client';
import { useAppStore } from '@/stores/useAppStore';
import { useErpStore } from '@/stores/useErpStore';
import { useOffice3DStore } from '@/stores/useOffice3DStore';
import { globalTrafficManager } from './trafficManager';
import { globalSpatialAudio } from '@/office/audio/CitySpatialAudio';
import {
  getLiveCustomerJourney,
  requestDemoCarCustomerSpawn,
  setDemoCustomerBubble,
  setDemoHoldDepartment,
  setPriorityDemoCase,
} from './demoBridge';

export interface CarDemoProgress {
  step: number;
  totalSteps: number;
  title: string;
  caseCode?: string;
  customerCode?: string;
}

export interface CarDemoBuildOptions {
  skus?: string[];
  label?: string;
}

const PREFERRED_BUILD_SKUS = [
  'CPU-R7-7800X3D',
  'GPU-RTX4070S-12G',
  'MB-B650M-D5',
  'RAM-D5-32G-6000',
  'SSD-NVME-1TB-G4',
  'PSU-750W-ATX31',
  'CASE-ATX-FLOW',
  'COOL-AIO-240',
];

function waitMs(ms: number, signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false);
  return new Promise<boolean>((resolve) => {
    const onAbort = () => {
      window.clearTimeout(timer);
      resolve(false);
    };
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve(!signal.aborted);
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

async function waitUntil(
  predicate: () => boolean,
  timeoutMs: number,
  signal: AbortSignal,
  pollMs = 140,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (!signal.aborted) {
    if (predicate()) return true;
    if (Date.now() >= deadline) return false;
    const ok = await waitMs(pollMs, signal);
    if (!ok) return false;
  }
  return false;
}

async function prepareCompatibleInStockBuild(customSkus?: string[]): Promise<PcComponent[]> {
  const { components } = await apiRequest<{ components: PcComponent[] }>('/api/components');
  const bySku = new Map(components.map((c) => [c.sku, c]));
  const selected: PcComponent[] = [];
  const targetSkus = customSkus && customSkus.length >= 4 ? customSkus : PREFERRED_BUILD_SKUS;

  for (const sku of targetSkus) {
    const found = bySku.get(sku);
    if (found) selected.push(found);
  }

  if (selected.length < 7) {
    const fallbackCats = ['CPU', 'GPU', 'MAINBOARD', 'RAM', 'SSD', 'PSU', 'CASE', 'LIQUID_COOLER'] as const;
    selected.length = 0;
    for (const cat of fallbackCats) {
      const item = components.find((c) => c.category === cat);
      if (item) selected.push(item);
    }
  }

  // Ensure every chosen SKU has available stock so reservation & outbound dispatch succeed 100% automatically
  const stamp = Date.now();
  for (const part of selected) {
    const available = part.stockQty - part.reservedQty;
    if (available < 2) {
      await apiRequest('/api/inventory/inbound', {
        method: 'POST',
        body: JSON.stringify({
          componentId: part.id,
          qty: 4,
          referenceCode: `AUTO-DEMO-${stamp}-${part.id}`,
          note: 'Bổ sung tồn kho tự động cho kịch bản Demo khách mua PC',
        }),
      });
    }
  }

  return selected;
}

async function prepareVipCarCustomer(): Promise<CustomerProfile> {
  const [{ customers }, { cases }] = await Promise.all([
    apiRequest<{ customers: CustomerProfile[] }>('/api/customers'),
    apiRequest<{ cases: Array<{ id: number; customerId: number; stage: string }> }>('/api/cases'),
  ]);

  const busyCustomerIds = new Set(
    cases
      .filter((c) => c.stage !== 'HANDOVER_COMPLETED' && c.stage !== 'CANCELLED')
      .map((c) => c.customerId),
  );

  const reusable = customers.find(
    (c) =>
      !busyCustomerIds.has(c.id) &&
      !getLiveCustomerJourney(c.code) &&
      c.fullName.includes('Hoàng Gia Bảo'),
  );
  if (reusable) return reusable;

  const suffix = String(Date.now()).slice(-6);
  const created = await apiRequest<{ id: number; code: string }>('/api/customers', {
    method: 'POST',
    body: JSON.stringify({
      fullName: `Hoàng Gia Bảo (VIP Ô tô)`,
      phone: `0968${suffix}`,
      email: `giabao.vip${suffix}@techpc.vn`,
      segment: 'GAMING',
      requirement: 'Build trọn bộ PC Gaming 4K RTX & Tản nước AIO',
      budget: 55_000_000,
      tier: 'VIP',
      notes: 'Khách VIP lái ô tô SUV đến mua trọn bộ PC tại trụ sở TechPC',
    }),
  });

  await useErpStore.getState().fetchOfficeState();
  const refreshed = useErpStore.getState().customers.find((c) => c.code === created.code);
  if (refreshed) return refreshed;

  const reload = await apiRequest<{ customers: CustomerProfile[] }>('/api/customers');
  const found = reload.customers.find((c) => c.code === created.code);
  if (!found) throw new Error('Không khởi tạo được hồ sơ khách hàng VIP.');
  return found;
}

/**
 * Full End-to-End Automated Car Customer PC Purchase Demo (14 Steps):
 * Car Arrival -> Smart Barrier & Parking -> Walk through Sliding Doors -> Reception Check-in ->
 * Showroom 3D Tour -> Sales Consulting -> Auto Tech 13-Rule Approval -> Auto Warehouse Reserve ->
 * Auto Quotation -> Auto Director Approval & Order -> Outbound & Box Delivery to Assembly ->
 * PC Assembly & Auto QA Pass -> Auto 100% Accounting Payment -> CSKH Handover & Box Escort to Car ->
 * Boarding Car, Opening Exit Barrier & Driving Home!
 */
export async function playCarCustomerPurchaseDemo(
  signal: AbortSignal,
  onProgress: (info: CarDemoProgress) => void,
  options?: CarDemoBuildOptions,
): Promise<void> {
  const totalSteps = 14;
  const isSim = () => useAppStore.getState().mode === 'SIMULATION' && !signal.aborted;
  if (!isSim()) return;

  const erp = useErpStore.getState();
  const s3d = useOffice3DStore.getState();
  const addToast = useAppStore.getState().addToast;

  // Ensure all key 3D visual layers are visible for the full experience
  s3d.setShowCity(true);
  s3d.setShowTraffic(true);
  s3d.setShowInterior(true);
  s3d.setShowLabels(true);
  s3d.setShowEmployeeNames(true);
  s3d.setShowCustomerNames(true);
  s3d.setShowSpeechBubbles(true);
  s3d.setShowDataFlows(true);

  let targetCustomerCode: string | null = null;

  try {
    // 0. Ensure clean daytime working hours & no blocking emergency meeting
    if (erp.activeMeeting) {
      await erp.completeMeeting(
        erp.activeMeeting.id,
        'Hoàn tất họp nhanh để các bộ phận sẵn sàng đón tiếp khách hàng VIP.',
      );
    }

    const wt = useErpStore.getState().workingTime;
    const goodSlots = ['WORK_MORNING_1', 'WORK_MORNING_2', 'WORK_AFTERNOON_1', 'WORK_AFTERNOON_2'];
    const needTimeJump =
      !wt ||
      !wt.clock.isWorkDay ||
      !goodSlots.includes(wt.clock.activeSlot.code);

    await useErpStore.getState().updateWorkingTime({
      clockMode: 'SIMULATED',
      paused: false,
      speedMultiplier: 2,
      ...(needTimeJump ? { jumpToIsoOrHm: '2026-12-22T09:05:00+07:00' } : {}),
    });
    if (!isSim()) return;

    // Allow SceneRoot / SimulationDirector to settle after any time jump remount
    if (needTimeJump) {
      if (!(await waitMs(450, signal))) return;
    }

    const [buildParts, customer] = await Promise.all([
      prepareCompatibleInStockBuild(options?.skus),
      prepareVipCarCustomer(),
    ]);
    targetCustomerCode = customer.code;
    await useErpStore.getState().fetchOfficeState();
    if (!isSim()) return;

    // STEP 1: Spawn VIP Customer driving SUV toward TechPC
    onProgress({
      step: 1,
      totalSteps,
      customerCode: customer.code,
      title: `Khách VIP ${customer.fullName} lái ô tô SUV trên Đại lộ tiến về trụ sở TechPC`,
    });

    const journey = await Promise.race([
      requestDemoCarCustomerSpawn(customer),
      new Promise<never>((_, reject) =>
        window.setTimeout(() => reject(new Error('Chưa thể khởi tạo xe ô tô trong khung cảnh 3D.')), 4500),
      ),
    ]);
    if (!isSim()) return;

    if (journey.vehicleId) {
      useOffice3DStore.getState().setFollowedVehicle(journey.vehicleId);
    } else {
      useOffice3DStore.getState().setCameraPreset('MAIN_GATE');
    }

    // Wait until SUV approaches parking entrance
    await waitUntil(
      () => {
        const j = getLiveCustomerJourney(customer.code);
        if (!j) return false;
        const veh = globalTrafficManager.getVehicleById(j.vehicleId);
        return (
          !veh ||
          veh.x <= 40 ||
          j.state === 'PARKING' ||
          j.state === 'EXITING_VEHICLE' ||
          j.state === 'WALKING_TO_GATE'
        );
      },
      14_000,
      signal,
    );
    if (!isSim()) return;

    // STEP 2: Smart Barrier opens & SUV parks into reserved VIP bay
    onProgress({
      step: 2,
      totalSteps,
      customerCode: customer.code,
      title: `Xe bật xi-nhan rẽ vào bãi đỗ, Barrier thông minh tự mở — Đỗ vào ô ${journey.parkingSpotId ?? 'VIP-01'}`,
    });
    useOffice3DStore.getState().setCameraPreset('PARKING');

    await waitUntil(
      () => {
        const j = getLiveCustomerJourney(customer.code);
        return Boolean(
          j &&
            (j.state === 'EXITING_VEHICLE' ||
              j.state === 'WALKING_TO_GATE' ||
              j.state === 'ENTERING_BUILDING' ||
              j.state === 'RECEPTION'),
        );
      },
      16_000,
      signal,
    );
    if (!isSim()) return;

    // STEP 3: Customer steps out of car, walks across granite plaza & automatic glass doors
    onProgress({
      step: 3,
      totalSteps,
      customerCode: customer.code,
      title: `${customer.fullName} xuống xe tại ô ${journey.parkingSpotId ?? 'VIP-01'}, đi bộ qua sân Granite & cửa kính trượt tự động`,
    });
    useOffice3DStore.getState().selectCustomer(customer.code);
    useOffice3DStore.getState().setFollowedCustomer(customer.code);

    await waitUntil(
      () => {
        const j = getLiveCustomerJourney(customer.code);
        return Boolean(j && j.state === 'RECEPTION' && j.waypoints.length === 0);
      },
      22_000,
      signal,
    );
    if (!isSim()) return;

    // STEP 4: Reception welcomes guest, auto-creates PC Dossier & checks in
    useOffice3DStore.getState().setCameraPreset('RECEPTION');
    const configItems = buildParts.map((p) => ({ componentId: p.id, qty: 1 }));
    const createdCase = await apiRequest<{ id: number; code: string }>('/api/cases', {
      method: 'POST',
      body: JSON.stringify({
        customerId: customer.id,
        title: options?.label
          ? `${options.label} (Khách Ô tô VIP)`
          : 'PC Gaming 4K RTX 4070 Super & AIO 240 (Khách Ô tô VIP)',
        customerBudget: customer.budget,
        segment: 'GAMING',
        requirement: customer.requirement,
        priority: 'P1',
        configItems,
      }),
    });
    const caseId = createdCase.id;
    const caseCode = createdCase.code;
    setPriorityDemoCase(caseCode);
    await useErpStore.getState().fetchOfficeState();

    onProgress({
      step: 4,
      totalSteps,
      caseCode,
      customerCode: customer.code,
      title: `[${caseCode}] Lễ tân đón tiếp ${customer.fullName}, tạo hồ sơ tự động & check-in nhu cầu`,
    });
    if (!(await waitMs(2300, signal))) return;

    // Advance CUSTOMER_ARRIVED -> RECEPTION_CHECKIN
    await apiRequest(`/api/cases/${caseId}/advance`, {
      method: 'POST',
      body: JSON.stringify({ note: 'Lễ tân tiếp nhận khách VIP đi ô tô & mời tham quan Showroom' }),
    });
    await useErpStore.getState().fetchOfficeState();
    if (!(await waitMs(2000, signal))) return;

    // STEP 5: Customer visits 3D Showroom to inspect spinning RGB PC builds
    onProgress({
      step: 5,
      totalSteps,
      caseCode,
      customerCode: customer.code,
      title: `[${caseCode}] Khách tham quan trực tiếp các dàn PC quạt RGB & tản nước tại Showroom`,
    });
    setDemoHoldDepartment(customer.code, 'ROOM_SHOWROOM');
    setDemoCustomerBubble(customer.code, 'Dàn PC Gaming kính cường lực RGB ở Showroom đẹp quá!');
    useOffice3DStore.getState().setCameraPreset('SHOWROOM');

    await waitUntil(
      () => {
        const j = getLiveCustomerJourney(customer.code);
        return Boolean(j && j.serviceStop === 'ROOM_SHOWROOM' && j.waypoints.length === 0);
      },
      16_000,
      signal,
    );
    if (!(await waitMs(2800, signal))) return;

    // STEP 6: Sales Department consults & locks in the 8-component PC configuration
    setDemoHoldDepartment(customer.code, undefined);
    const salesAdv = await apiRequest<{ case: { assigned_employee_code: string } }>(
      `/api/cases/${caseId}/advance`,
      {
        method: 'POST',
        body: JSON.stringify({ note: 'Chuyên viên Kinh doanh tư vấn & chốt cấu hình 8 linh kiện' }),
      },
    );
    await useErpStore.getState().fetchOfficeState();
    useOffice3DStore
      .getState()
      .setFocusedCase(caseCode, salesAdv.case.assigned_employee_code, 'ROOM_SALES');

    onProgress({
      step: 6,
      totalSteps,
      caseCode,
      customerCode: customer.code,
      title: `[${caseCode}] Phòng Kinh doanh (${salesAdv.case.assigned_employee_code}) tư vấn chi tiết cấu hình Ryzen 7 7800X3D + RTX 4070 Super`,
    });

    await waitUntil(
      () => {
        const j = getLiveCustomerJourney(customer.code);
        return Boolean(j && j.serviceStop === 'ROOM_SALES' && j.waypoints.length === 0);
      },
      16_000,
      signal,
    );
    if (!(await waitMs(2800, signal))) return;

    // STEP 7: Tech Department automatically checks & approves all 13 hardware compatibility criteria
    setDemoHoldDepartment(customer.code, 'ROOM_SALES');
    const techAdv = await apiRequest<{ case: { assigned_employee_code: string } }>(
      `/api/cases/${caseId}/advance`,
      {
        method: 'POST',
        body: JSON.stringify({ note: 'Kỹ thuật tự động rà soát & xác nhận đạt 13/13 tiêu chí tương thích' }),
      },
    );
    await useErpStore.getState().fetchOfficeState();
    useOffice3DStore
      .getState()
      .setFocusedCase(caseCode, techAdv.case.assigned_employee_code, 'ROOM_TECH');

    onProgress({
      step: 7,
      totalSteps,
      caseCode,
      customerCode: customer.code,
      title: `[${caseCode}] Phòng Kỹ thuật (${techAdv.case.assigned_employee_code}) tự động kiểm tra & duyệt 13/13 tiêu chí tương thích (PASS)`,
    });
    if (!(await waitMs(2700, signal))) return;

    // STEP 8: Warehouse verifies stock & automatically reserves all 8 components
    const whAdv = await apiRequest<{ case: { assigned_employee_code: string } }>(
      `/api/cases/${caseId}/advance`,
      {
        method: 'POST',
        body: JSON.stringify({ note: 'Kho xác nhận đủ tồn kho cho toàn bộ 8 mã linh kiện' }),
      },
    );
    await useErpStore.getState().fetchOfficeState();
    useOffice3DStore
      .getState()
      .setFocusedCase(caseCode, whAdv.case.assigned_employee_code, 'ROOM_WAREHOUSE');

    onProgress({
      step: 8,
      totalSteps,
      caseCode,
      customerCode: customer.code,
      title: `[${caseCode}] Phòng Kho (${whAdv.case.assigned_employee_code}) kiểm tra tồn kho & tự động khóa giữ 8 linh kiện cho khách`,
    });
    if (!(await waitMs(2300, signal))) return;

    // Advance WAREHOUSE_STOCK_CHECK -> QUOTATION_CREATED (executes real stock_reservations!)
    const quoteStageAdv = await apiRequest<{ case: { assigned_employee_code: string } }>(
      `/api/cases/${caseId}/advance`,
      {
        method: 'POST',
        body: JSON.stringify({ note: 'Đã giữ linh kiện thành công, chuyển Phòng Báo giá lập báo giá' }),
      },
    );
    setDemoHoldDepartment(customer.code, undefined);
    await useErpStore.getState().fetchOfficeState();

    // STEP 9: Customer walks to Quotation room -> Quotation automatically generated
    useOffice3DStore
      .getState()
      .setFocusedCase(caseCode, quoteStageAdv.case.assigned_employee_code, 'ROOM_QUOTATION');
    onProgress({
      step: 9,
      totalSteps,
      caseCode,
      customerCode: customer.code,
      title: `[${caseCode}] Khách sang Phòng Báo giá — Hệ thống tự động lập báo giá chuẩn VAT 8%`,
    });

    await waitUntil(
      () => {
        const j = getLiveCustomerJourney(customer.code);
        return Boolean(j && j.serviceStop === 'ROOM_QUOTATION' && j.waypoints.length === 0);
      },
      16_000,
      signal,
    );
    if (!isSim()) return;

    const quoteRes = await apiRequest<{ quotation: ApiQuotationRow }>('/api/quotations', {
      method: 'POST',
      body: JSON.stringify({
        caseId,
        items: configItems,
        discountAmount: 500_000,
        serviceFee: 350_000,
        note: `Báo giá ưu đãi VIP cho khách ${customer.fullName}`,
      }),
    });
    const quotation = quoteRes.quotation;
    const quoteTotal = Number(quotation.total_amount ?? quotation.totalAmount ?? 0);
    await useErpStore.getState().fetchOfficeState();
    if (!(await waitMs(2400, signal))) return;

    // STEP 10: Director automatically approves Quotation & converts to confirmed Order
    useOffice3DStore.getState().setFocusedCase(caseCode, 'NV-001', 'ROOM_DIRECTOR');
    onProgress({
      step: 10,
      totalSteps,
      caseCode,
      customerCode: customer.code,
      title: `[${caseCode}] Giám đốc Lưu Hoàng Thái (NV-001) tự động phê duyệt ${quotation.code} (${quoteTotal.toLocaleString('vi-VN')} đ) & chốt đơn hàng`,
    });
    if (!(await waitMs(1900, signal))) return;

    await apiRequest(`/api/quotations/${quotation.id}/approve`, { method: 'POST' });
    if (!(await waitMs(1100, signal))) return;

    const orderRes = await apiRequest<{ order: ApiOrderRow }>(
      `/api/quotations/${quotation.id}/convert-order`,
      { method: 'POST' },
    );
    const order = orderRes.order;
    const orderTotal = Number(order.total_amount ?? order.totalAmount ?? quoteTotal);
    await useErpStore.getState().fetchOfficeState();
    if (!(await waitMs(1800, signal))) return;

    // STEP 11: Outbound stock dispatch, Warehouse runner physically carries box to Assembly & builds PC
    setDemoHoldDepartment(customer.code, 'ROOM_SHOWROOM');
    setDemoCustomerBubble(customer.code, `Đang chờ kỹ thuật lắp ráp đơn ${order.code}`);

    const dispatchAdv = await apiRequest<{ case: { assigned_employee_code: string } }>(
      `/api/cases/${caseId}/advance`,
      {
        method: 'POST',
        body: JSON.stringify({ note: `Xuất kho 8 linh kiện đơn ${order.code} bàn giao sang Phòng Lắp ráp` }),
      },
    );
    await useErpStore.getState().fetchOfficeState();
    useOffice3DStore
      .getState()
      .setFocusedCase(caseCode, dispatchAdv.case.assigned_employee_code, 'ROOM_WAREHOUSE');

    onProgress({
      step: 11,
      totalSteps,
      caseCode,
      customerCode: customer.code,
      title: `[${caseCode}] Xuất kho ${order.code} — Nhân viên Kho bê thùng linh kiện sang Phòng Lắp ráp & đi dây hoàn thiện`,
    });
    if (!(await waitMs(2200, signal))) return;

    const assemblyAdv = await apiRequest<{ case: { assigned_employee_code: string } }>(
      `/api/cases/${caseId}/advance`,
      {
        method: 'POST',
        body: JSON.stringify({ note: 'Tổ Lắp ráp tiến hành lắp đặt linh kiện, tản nước AIO & đi dây chuẩn thẩm mỹ' }),
      },
    );
    await useErpStore.getState().fetchOfficeState();
    useOffice3DStore
      .getState()
      .setFocusedCase(caseCode, assemblyAdv.case.assigned_employee_code, 'ROOM_ASSEMBLY');
    if (!(await waitMs(3200, signal))) return;

    // STEP 12: Stress Test / Benchmark & Automatic QA Pass confirmation
    const qaAdv = await apiRequest<{ case: { assigned_employee_code: string } }>(
      `/api/cases/${caseId}/advance`,
      {
        method: 'POST',
        body: JSON.stringify({ note: 'Chạy Stress Test CPU/GPU & kiểm tra nhiệt độ tải nặng' }),
      },
    );
    await useErpStore.getState().fetchOfficeState();
    useOffice3DStore
      .getState()
      .setFocusedCase(caseCode, qaAdv.case.assigned_employee_code, 'ROOM_ASSEMBLY');

    onProgress({
      step: 12,
      totalSteps,
      caseCode,
      customerCode: customer.code,
      title: `[${caseCode}] Kiểm thử Stress Test 3DMark/Cinebench ổn định — Tự động xác nhận ĐẠT QA!`,
    });
    if (!(await waitMs(2300, signal))) return;

    await apiRequest(`/api/cases/${caseId}/qa`, {
      method: 'POST',
      body: JSON.stringify({ passed: true }),
    });
    setDemoHoldDepartment(customer.code, undefined);
    await useErpStore.getState().fetchOfficeState();
    if (!isSim()) return;

    // STEP 13: Customer walks to Accounting -> Automatic 100% payment receipt & invoice
    useOffice3DStore.getState().setCameraPreset('ROOM', 'ROOM_ACCOUNTING');
    onProgress({
      step: 13,
      totalSteps,
      caseCode,
      customerCode: customer.code,
      title: `[${caseCode}] Khách sang Phòng Kế toán — Tự động thu đủ 100% (${orderTotal.toLocaleString('vi-VN')} đ) & xuất hóa đơn VAT`,
    });

    await waitUntil(
      () => {
        const j = getLiveCustomerJourney(customer.code);
        return Boolean(j && j.serviceStop === 'ROOM_ACCOUNTING' && j.waypoints.length === 0);
      },
      18_000,
      signal,
    );
    if (!(await waitMs(1900, signal))) return;

    await apiRequest(`/api/orders/${order.id}/payment`, {
      method: 'POST',
      body: JSON.stringify({
        amount: orderTotal,
        expectedPaidAmount: 0,
      }),
    });
    const s3dPay = useOffice3DStore.getState();
    globalSpatialAudio.playOrderPaidChime(s3dPay.soundVolume);
    s3dPay.setLastOrderReceipt({
      orderCode: order.code,
      caseCode,
      customerName: customer.fullName,
      amount: orderTotal,
      at: Date.now(),
    });
    await useErpStore.getState().fetchOfficeState();
    if (!isSim()) return;

    // STEP 14: CSKH Handover -> Customer & CSKH Escort carry PC boxes to parked SUV -> Exit Barrier opens & Car drives home!
    useOffice3DStore.getState().setCameraPreset('ROOM', 'ROOM_CSKH');
    onProgress({
      step: 14,
      totalSteps,
      caseCode,
      customerCode: customer.code,
      title: `[${caseCode}] Quầy CSKH bàn giao PC mới, nhân viên hỗ trợ bê máy ra tận ô tô ${journey.parkingSpotId ?? 'VIP-01'} — Mở Barrier lái xe ra về!`,
    });

    await waitUntil(
      () => {
        const j = getLiveCustomerJourney(customer.code);
        return Boolean(j && j.serviceStop === 'ROOM_CSKH' && j.waypoints.length === 0);
      },
      18_000,
      signal,
    );
    if (!(await waitMs(2500, signal))) return;

    await apiRequest(`/api/cases/${caseId}/advance`, {
      method: 'POST',
      body: JSON.stringify({
        note: `Đã bàn giao bộ PC ${order.code}, kích hoạt bảo hành 36 tháng & hộ tống khách ra xe ô tô`,
      }),
    });
    setPriorityDemoCase(null);
    await Promise.all([
      useErpStore.getState().fetchOfficeState(),
      useErpStore.getState().fetchOverview(),
    ]);
    if (!isSim()) return;

    // Track customer carrying their new PC box (alongside CSKH escort!) out through the lobby & plaza to the car
    useOffice3DStore.getState().selectCustomer(customer.code);
    useOffice3DStore.getState().setFollowedCustomer(customer.code);

    await waitUntil(
      () => {
        const j = getLiveCustomerJourney(customer.code);
        return !j || j.state === 'LEAVING_CITY' || j.state === 'COMPLETED';
      },
      26_000,
      signal,
    );
    if (!isSim()) return;

    // Follow the SUV as the Smart Parking Exit Barrier opens and the car drives down the boulevard
    const departingJourney = getLiveCustomerJourney(customer.code);
    if (departingJourney?.vehicleId) {
      useOffice3DStore.getState().setFollowedVehicle(departingJourney.vehicleId);
      await waitMs(5800, signal);
    }

    if (isSim()) {
      useOffice3DStore.getState().setCameraPreset('CITY_OVERVIEW');
      addToast({
        type: 'success',
        title: `Hoàn tất trọn vẹn quy trình ${caseCode}!`,
        message: `Khách ${customer.fullName} đã thanh toán ${orderTotal.toLocaleString('vi-VN')} đ (${order.code}), nhận máy PC mới và lái xe ô tô rời bãi đỗ an toàn.`,
      });
    }
  } finally {
    setPriorityDemoCase(null);
    if (targetCustomerCode) {
      setDemoHoldDepartment(targetCustomerCode, undefined);
    }
  }
}
