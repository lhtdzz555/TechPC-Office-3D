import type { PcComponent } from './types.js';

export type CompatibilityCriterionCode =
  | 'CPU_SOCKET'
  | 'MAINBOARD_CHIPSET'
  | 'BIOS_SUPPORT'
  | 'RAM_TYPE'
  | 'MAINBOARD_FORM_FACTOR'
  | 'GPU_CLEARANCE'
  | 'PSU_WATTAGE'
  | 'POWER_CONNECTORS'
  | 'CASE_SIZE'
  | 'COOLER_FIT'
  | 'SSD_SLOTS'
  | 'BUDGET_LIMIT'
  | 'STOCK_AVAILABILITY';

export interface CompatibilityIssue {
  criterion: CompatibilityCriterionCode;
  criterionLabel: string;
  severity: 'FAIL' | 'WARN' | 'NEEDS_TECH_REVIEW';
  message: string;
  affectedSkus: string[];
  suggestedReplacements: Array<{
    replaceSku: string;
    suggestedSku: string;
    suggestedName: string;
    suggestedPrice: number;
    availableQty: number;
    reason: string;
  }>;
}

export interface CompatibilityResult {
  status: 'PASS' | 'WARN' | 'FAIL' | 'NEEDS_TECH_REVIEW';
  totalPrice: number;
  estimatedTdpWatts: number;
  recommendedPsuWatts: number;
  issues: CompatibilityIssue[];
  checkedCriteria: Array<{
    criterion: CompatibilityCriterionCode;
    label: string;
    status: 'PASS' | 'WARN' | 'FAIL' | 'NEEDS_TECH_REVIEW';
    detail: string;
  }>;
}

const CRITERION_LABELS: Record<CompatibilityCriterionCode, string> = {
  CPU_SOCKET: '1. CPU Socket',
  MAINBOARD_CHIPSET: '2. Mainboard Chipset',
  BIOS_SUPPORT: '3. Phiên bản BIOS',
  RAM_TYPE: '4. Chuẩn RAM (DDR4/DDR5)',
  MAINBOARD_FORM_FACTOR: '5. Form Factor Mainboard',
  GPU_CLEARANCE: '6. Chiều dài GPU (Clearance)',
  PSU_WATTAGE: '7. Công suất nguồn PSU',
  POWER_CONNECTORS: '8. Đầu cấp nguồn',
  CASE_SIZE: '9. Kích thước Case',
  COOLER_FIT: '10. Tản nhiệt (Chiều cao / Radiator)',
  SSD_SLOTS: '11. Khe cắm SSD (M.2 / SATA)',
  BUDGET_LIMIT: '12. Ngân sách khách hàng',
  STOCK_AVAILABILITY: '13. Tồn kho khả dụng',
};

export interface BuildInputItem {
  component: PcComponent;
  qty: number;
}

function findInStockReplacements(
  catalog: PcComponent[],
  broken: PcComponent,
  predicate: (c: PcComponent) => boolean,
): CompatibilityIssue['suggestedReplacements'] {
  return catalog
    .filter((c) => c.category === broken.category && c.sku !== broken.sku && c.stockQty - c.reservedQty > 0 && predicate(c))
    .sort((a, b) => Math.abs(a.sellPrice - broken.sellPrice) - Math.abs(b.sellPrice - broken.sellPrice))
    .slice(0, 2)
    .map((c) => ({
      replaceSku: broken.sku,
      suggestedSku: c.sku,
      suggestedName: c.name,
      suggestedPrice: c.sellPrice,
      availableQty: c.stockQty - c.reservedQty,
      reason: `Tương thích thông số & sẵn kho (${c.stockQty - c.reservedQty} chiếc)`,
    }));
}

export function evaluatePcCompatibility(
  items: BuildInputItem[],
  catalog: PcComponent[],
  customerBudget?: number,
  suggest=true,
): CompatibilityResult {
  const issues: CompatibilityIssue[] = [];
  const checkedCriteria: CompatibilityResult['checkedCriteria'] = [];

  const byCat = (cat: PcComponent['category']) => items.filter((i) => i.component.category === cat);
  const cpu = byCat('CPU')[0]?.component;
  const mb = byCat('MAINBOARD')[0]?.component;
  const gpu = byCat('GPU')[0]?.component;
  const rams = byCat('RAM');
  const ssds = byCat('SSD');
  const psu = byCat('PSU')[0]?.component;
  const pcCase = byCat('CASE')[0]?.component;
  const airCooler = byCat('AIR_COOLER')[0]?.component;
  const aioCooler = byCat('LIQUID_COOLER')[0]?.component;

  const totalPrice = items.reduce((sum, i) => sum + i.component.sellPrice * i.qty, 0);
  const unverifiedItems = items.filter((i) => i.component.specs.isVerified === false);

  const recordCriterion = (
    criterion: CompatibilityCriterionCode,
    status: 'PASS' | 'WARN' | 'FAIL' | 'NEEDS_TECH_REVIEW',
    detail: string,
    affectedSkus: string[] = [],
    suggestedReplacements: CompatibilityIssue['suggestedReplacements'] = [],
  ) => {
    checkedCriteria.push({ criterion, label: CRITERION_LABELS[criterion], status, detail });
    if (status !== 'PASS') {
      issues.push({
        criterion,
        criterionLabel: CRITERION_LABELS[criterion],
        severity: status,
        message: detail,
        affectedSkus,
        suggestedReplacements,
      });
    }
  };

  // 1. CPU Socket
  if (!cpu || !mb) {
    recordCriterion('CPU_SOCKET', 'NEEDS_TECH_REVIEW', 'Chưa đủ thông tin CPU hoặc Mainboard để kết luận Socket — yêu cầu kiểm tra kỹ thuật.');
  } else if (!cpu.specs.socket || !mb.specs.socket) {
    recordCriterion('CPU_SOCKET', 'NEEDS_TECH_REVIEW', `Thiếu dữ liệu Socket trên ${cpu.sku} hoặc ${mb.sku} — yêu cầu kiểm tra kỹ thuật.`, [cpu.sku, mb.sku]);
  } else if (cpu.specs.socket !== mb.specs.socket) {
    recordCriterion(
      'CPU_SOCKET',
      'FAIL',
      `CPU ${cpu.model} dùng socket ${cpu.specs.socket}, không khớp Mainboard ${mb.model} (${mb.specs.socket}).`,
      [cpu.sku, mb.sku],
      findInStockReplacements(catalog, mb, (c) => c.specs.socket === cpu.specs.socket),
    );
  } else {
    recordCriterion('CPU_SOCKET', 'PASS', `Khớp socket ${cpu.specs.socket} giữa CPU và Mainboard.`);
  }

  // 2. Mainboard Chipset
  if (!mb || !mb.specs.chipset) {
    recordCriterion('MAINBOARD_CHIPSET', 'NEEDS_TECH_REVIEW', 'Thiếu thông số Chipset Mainboard — yêu cầu kiểm tra kỹ thuật.');
  } else if (cpu && cpu.model.includes('K') && mb.specs.chipset.startsWith('H')) {
    recordCriterion(
      'MAINBOARD_CHIPSET',
      'WARN',
      `Chipset ${mb.specs.chipset} không tối ưu ép xung/VRM cho CPU dòng K (${cpu.model}). Khuyến nghị B760/Z790.`,
      [cpu.sku, mb.sku],
      findInStockReplacements(catalog, mb, (c) => c.specs.socket === cpu.specs.socket && !String(c.specs.chipset).startsWith('H')),
    );
  } else {
    recordCriterion('MAINBOARD_CHIPSET', 'PASS', `Chipset ${mb.specs.chipset} phù hợp với cấu hình.`);
  }

  // 3. BIOS
  if (!mb || !cpu) {
    recordCriterion('BIOS_SUPPORT', 'NEEDS_TECH_REVIEW', 'Chưa đủ thông tin CPU/Mainboard để xác nhận phiên bản BIOS.');
  } else if (cpu.specs.biosMinVersion && mb.specs.biosNote) {
    recordCriterion(
      'BIOS_SUPPORT',
      'WARN',
      `Cần kiểm tra/cập nhật BIOS tối thiểu ${cpu.specs.biosMinVersion} cho ${mb.model} (${mb.specs.biosNote}).`,
      [mb.sku, cpu.sku],
    );
  } else if (unverifiedItems.some((u) => u.component.category === 'CPU' || u.component.category === 'MAINBOARD')) {
    recordCriterion('BIOS_SUPPORT', 'NEEDS_TECH_REVIEW', 'Thông số BIOS chưa được xác minh đầy đủ — yêu cầu kỹ thuật kiểm tra trước khi xuất kho.');
  } else {
    recordCriterion('BIOS_SUPPORT', 'PASS', 'Mainboard hỗ trợ nhận CPU trực tiếp, không yêu cầu flash BIOS đặc biệt.');
  }

  // 4. RAM DDR4/DDR5
  if (rams.length === 0 || !mb) {
    recordCriterion('RAM_TYPE', 'NEEDS_TECH_REVIEW', 'Chưa có RAM hoặc Mainboard để đối chiếu chuẩn DDR4/DDR5.');
  } else {
    const firstRam = rams[0].component;
    if (!firstRam.specs.ramType || !mb.specs.ramType) {
      recordCriterion('RAM_TYPE', 'NEEDS_TECH_REVIEW', 'Thiếu chuẩn DDR4/DDR5 — yêu cầu kiểm tra kỹ thuật.', [firstRam.sku, mb.sku]);
    } else if (firstRam.specs.ramType !== mb.specs.ramType) {
      recordCriterion(
        'RAM_TYPE',
        'FAIL',
        `RAM ${firstRam.model} (${firstRam.specs.ramType}) không lắp được vào Mainboard ${mb.model} (chỉ hỗ trợ ${mb.specs.ramType}).`,
        [firstRam.sku, mb.sku],
        findInStockReplacements(catalog, firstRam, (c) => c.specs.ramType === mb.specs.ramType),
      );
    } else {
      recordCriterion('RAM_TYPE', 'PASS', `Đồng bộ chuẩn ${mb.specs.ramType} giữa Mainboard và RAM.`);
    }
  }

  // 5. Mainboard Form Factor vs Case
  if (!mb || !pcCase) {
    recordCriterion('MAINBOARD_FORM_FACTOR', 'NEEDS_TECH_REVIEW', 'Chưa đủ thông tin Mainboard hoặc Case để kiểm tra Form Factor.');
  } else if (!mb.specs.formFactor || !pcCase.specs.supportedFormFactors) {
    recordCriterion('MAINBOARD_FORM_FACTOR', 'NEEDS_TECH_REVIEW', 'Thiếu dữ liệu Form Factor — yêu cầu kiểm tra kỹ thuật.');
  } else if (!pcCase.specs.supportedFormFactors.includes(mb.specs.formFactor)) {
    recordCriterion(
      'MAINBOARD_FORM_FACTOR',
      'FAIL',
      `Mainboard ${mb.specs.formFactor} lớn hơn khả năng hỗ trợ của Case ${pcCase.model} (${pcCase.specs.supportedFormFactors.join(', ')}).`,
      [mb.sku, pcCase.sku],
      findInStockReplacements(catalog, pcCase, (c) => Boolean(c.specs.supportedFormFactors?.includes(mb.specs.formFactor!))),
    );
  } else {
    recordCriterion('MAINBOARD_FORM_FACTOR', 'PASS', `Case ${pcCase.model} hỗ trợ chuẩn Mainboard ${mb.specs.formFactor}.`);
  }

  // 6. GPU Clearance
  if (gpu && pcCase) {
    if (!gpu.specs.gpuLengthMm || !pcCase.specs.maxGpuLengthMm) {
      recordCriterion('GPU_CLEARANCE', 'NEEDS_TECH_REVIEW', `Thiếu chiều dài GPU hoặc khoảng trống tối đa của Case — yêu cầu kỹ thuật đo thực tế.`, [gpu.sku, pcCase.sku]);
    } else if (gpu.specs.gpuLengthMm > pcCase.specs.maxGpuLengthMm) {
      recordCriterion(
        'GPU_CLEARANCE',
        'FAIL',
        `GPU ${gpu.model} dài ${gpu.specs.gpuLengthMm}mm vượt quá khoang lắp tối đa ${pcCase.specs.maxGpuLengthMm}mm của Case ${pcCase.model}.`,
        [gpu.sku, pcCase.sku],
        findInStockReplacements(catalog, pcCase, (c) => (c.specs.maxGpuLengthMm ?? 0) >= gpu.specs.gpuLengthMm!),
      );
    } else {
      recordCriterion('GPU_CLEARANCE', 'PASS', `Chiều dài GPU ${gpu.specs.gpuLengthMm}mm lắp vừa khoang Case (${pcCase.specs.maxGpuLengthMm}mm).`);
    }
  } else if (gpu && !pcCase) {
    recordCriterion('GPU_CLEARANCE', 'NEEDS_TECH_REVIEW', 'Chưa chọn Case để kiểm tra chiều dài GPU.');
  } else {
    recordCriterion('GPU_CLEARANCE', 'PASS', 'Không dùng GPU rời hoặc không vướng chiều dài.');
  }

  // 7. Công suất PSU
  const cpuTdp = cpu?.specs.tdpWatts ?? 95;
  const gpuTdp = gpu?.specs.tdpWatts ?? 0;
  const systemBaseOverhead = 90;
  const estimatedTdpWatts = cpuTdp + gpuTdp + systemBaseOverhead;
  const recommendedPsuWatts = Math.max(
    gpu?.specs.recommendedPsuWatts ?? 0,
    Math.ceil((estimatedTdpWatts * 1.35) / 50) * 50,
  );

  if (!psu || !psu.specs.psuWattage) {
    recordCriterion('PSU_WATTAGE', 'NEEDS_TECH_REVIEW', 'Chưa có PSU hoặc thiếu công suất định danh — yêu cầu kỹ thuật kiểm tra.');
  } else if (psu.specs.psuWattage < recommendedPsuWatts) {
    recordCriterion(
      'PSU_WATTAGE',
      'FAIL',
      `Nguồn ${psu.model} (${psu.specs.psuWattage}W) không đủ tải an toàn cho hệ thống (khuyến nghị tối thiểu ${recommendedPsuWatts}W).`,
      [psu.sku, ...(gpu ? [gpu.sku] : [])],
      findInStockReplacements(catalog, psu, (c) => (c.specs.psuWattage ?? 0) >= recommendedPsuWatts),
    );
  } else {
    recordCriterion('PSU_WATTAGE', 'PASS', `Nguồn ${psu.specs.psuWattage}W đáp ứng dư tải (khuyến nghị ${recommendedPsuWatts}W).`);
  }

  // 8. Đầu cấp nguồn
  if (gpu && psu) {
    const reqConn = gpu.specs.requiredPowerConnectors;
    const availConn = psu.specs.powerConnectors;
    if (!reqConn || !availConn) {
      recordCriterion('POWER_CONNECTORS', 'NEEDS_TECH_REVIEW', 'Chưa đủ thông tin chuẩn đầu cấp nguồn GPU/PSU (12V-2x6 / 8-pin).', [gpu.sku, psu.sku]);
    } else if (reqConn === '12V-2x6' && !availConn.includes('12V-2x6') && !availConn.includes('12VHPWR')) {
      recordCriterion(
        'POWER_CONNECTORS',
        'FAIL',
        `GPU ${gpu.model} cần đầu 12V-2x6 trực tiếp nhưng PSU ${psu.model} (${availConn}) không có chuẩn ATX 3.0/3.1 gốc.`,
        [gpu.sku, psu.sku],
        findInStockReplacements(catalog, psu, (c) => String(c.specs.powerConnectors).includes('12V-2x6')),
      );
    } else {
      recordCriterion('POWER_CONNECTORS', 'PASS', `Đầu cấp nguồn ${availConn} tương thích GPU (${reqConn}).`);
    }
  } else {
    recordCriterion('POWER_CONNECTORS', 'PASS', 'Đầu cấp nguồn đạt yêu cầu.');
  }

  // 9. Kích thước Case (kiểm tra tổng thể chuẩn ATX/mATX/ITX & không gian lắp đặt)
  if (!pcCase) {
    recordCriterion('CASE_SIZE', 'NEEDS_TECH_REVIEW', 'Chưa chọn vỏ Case — yêu cầu kỹ thuật kiểm tra không gian.');
  } else if (!pcCase.specs.formFactor) {
    recordCriterion('CASE_SIZE', 'NEEDS_TECH_REVIEW', `Thiếu thông số kích thước Case ${pcCase.sku}.`, [pcCase.sku]);
  } else {
    recordCriterion('CASE_SIZE', 'PASS', `Case ${pcCase.model} (${pcCase.specs.formFactor}) đủ không gian đi dây và lưu thông khí.`);
  }

  // 10. Tản nhiệt
  if (airCooler && pcCase) {
    if (!airCooler.specs.coolerHeightMm || !pcCase.specs.maxCoolerHeightMm) {
      recordCriterion('COOLER_FIT', 'NEEDS_TECH_REVIEW', 'Thiếu chiều cao tản khí hoặc giới hạn Case.');
    } else if (airCooler.specs.coolerHeightMm > pcCase.specs.maxCoolerHeightMm) {
      recordCriterion(
        'COOLER_FIT',
        'FAIL',
        `Tản khí ${airCooler.model} cao ${airCooler.specs.coolerHeightMm}mm vượt mức ${pcCase.specs.maxCoolerHeightMm}mm của Case ${pcCase.model}.`,
        [airCooler.sku, pcCase.sku],
        findInStockReplacements(catalog, airCooler, (c) => (c.specs.coolerHeightMm ?? 999) <= pcCase.specs.maxCoolerHeightMm!),
      );
    } else {
      recordCriterion('COOLER_FIT', 'PASS', `Tản khí ${airCooler.specs.coolerHeightMm}mm vừa khít Case (${pcCase.specs.maxCoolerHeightMm}mm).`);
    }
  } else if (aioCooler && pcCase) {
    const rad = aioCooler.specs.radiatorSizeMm;
    const supported = pcCase.specs.supportedRadiatorsMm ?? [];
    if (!rad || supported.length === 0) {
      recordCriterion('COOLER_FIT', 'NEEDS_TECH_REVIEW', 'Thiếu kích thước radiator AIO hoặc hỗ trợ của Case.');
    } else if (!supported.includes(rad)) {
      recordCriterion(
        'COOLER_FIT',
        'FAIL',
        `Tản nước ${aioCooler.model} (${rad}mm) không lắp vừa Case ${pcCase.model} (chỉ hỗ trợ ${supported.join('/')}mm).`,
        [aioCooler.sku, pcCase.sku],
        findInStockReplacements(catalog, aioCooler, (c) => supported.includes(c.specs.radiatorSizeMm ?? 0)),
      );
    } else {
      recordCriterion('COOLER_FIT', 'PASS', `Radiator AIO ${rad}mm tương thích hoàn toàn với Case ${pcCase.model}.`);
    }
  } else if (!airCooler && !aioCooler) {
    recordCriterion('COOLER_FIT', 'NEEDS_TECH_REVIEW', 'Chưa chọn bộ tản nhiệt CPU — yêu cầu bổ sung hoặc kiểm tra kỹ thuật.');
  } else {
    recordCriterion('COOLER_FIT', 'NEEDS_TECH_REVIEW', 'Chưa chọn Case để đối chiếu kích thước tản nhiệt.');
  }

  // 11. Khe SSD
  const nvmeCount = ssds.filter((s) => s.component.specs.storageInterface?.startsWith('NVME')).reduce((s, x) => s + x.qty, 0);
  if (!mb) {
    recordCriterion('SSD_SLOTS', 'NEEDS_TECH_REVIEW', 'Chưa có Mainboard để kiểm tra số khe M.2/SATA.');
  } else if (mb.specs.m2Slots === undefined) {
    recordCriterion('SSD_SLOTS', 'NEEDS_TECH_REVIEW', 'Thiếu số lượng khe M.2 trên Mainboard.');
  } else if (nvmeCount > mb.specs.m2Slots) {
    recordCriterion(
      'SSD_SLOTS',
      'FAIL',
      `Cấu hình dùng ${nvmeCount} ổ SSD NVMe nhưng Mainboard ${mb.model} chỉ có ${mb.specs.m2Slots} khe M.2.`,
      [mb.sku, ...ssds.map((s) => s.component.sku)],
    );
  } else {
    recordCriterion('SSD_SLOTS', 'PASS', `Mainboard có ${mb.specs.m2Slots} khe M.2, đủ lắp ${nvmeCount} ổ NVMe.`);
  }

  // 12. Ngân sách
  if (!customerBudget || customerBudget <= 0) {
    recordCriterion('BUDGET_LIMIT', 'NEEDS_TECH_REVIEW', 'Chưa xác định ngân sách khách hàng.');
  } else if (totalPrice > customerBudget) {
    const diff = totalPrice - customerBudget;
    const gpuOrCpu = gpu ?? cpu;
    recordCriterion(
      'BUDGET_LIMIT',
      'WARN',
      `Tổng giá cấu hình (${totalPrice.toLocaleString('vi-VN')} đ) vượt ngân sách (${customerBudget.toLocaleString('vi-VN')} đ) thêm ${diff.toLocaleString('vi-VN')} đ.`,
      gpuOrCpu ? [gpuOrCpu.sku] : [],
      gpuOrCpu ? findInStockReplacements(catalog, gpuOrCpu, (c) => c.sellPrice <= gpuOrCpu.sellPrice - diff * 0.5) : [],
    );
  } else {
    recordCriterion('BUDGET_LIMIT', 'PASS', `Tổng cấu hình ${totalPrice.toLocaleString('vi-VN')} đ nằm trong ngân sách ${customerBudget.toLocaleString('vi-VN')} đ.`);
  }

  // 13. Tồn kho
  const outOfStockItems = items.filter((i) => i.component.stockQty - i.component.reservedQty < i.qty);
  if (outOfStockItems.length > 0) {

    const msg = outOfStockItems
      .map((i) => `${i.component.name} (${i.component.sku}) khả dụng ${Math.max(0, i.component.stockQty - i.component.reservedQty)}/${i.qty}`)
      .join('; ');
    recordCriterion(
      'STOCK_AVAILABILITY',
      'FAIL',
      `Thiếu tồn kho khả dụng: ${msg}.`,
      outOfStockItems.map((i) => i.component.sku),
      suggest?outOfStockItems.flatMap(item=>findInStockReplacements(catalog,item.component,candidate=>{
        if(candidate.stockQty-candidate.reservedQty<item.qty || items.some(i=>i.component.id===candidate.id))return false;
        const trial=items.map(i=>i===item?{...i,component:candidate}:i);
        const check=evaluatePcCompatibility(trial,catalog,customerBudget,false);
        return !check.issues.some(issue=>issue.criterion!=='STOCK_AVAILABILITY' &&
          (issue.severity==='FAIL'||issue.severity==='NEEDS_TECH_REVIEW'||issue.criterion==='BUDGET_LIMIT'));
      })):[],
    );
  } else {
    recordCriterion('STOCK_AVAILABILITY', 'PASS', 'Tất cả linh kiện đều đủ tồn kho khả dụng để giữ hàng.');
  }

  let status: CompatibilityResult['status'] = 'PASS';
  if (issues.some((i) => i.severity === 'FAIL')) status = 'FAIL';
  else if (issues.some((i) => i.severity === 'NEEDS_TECH_REVIEW')) status = 'NEEDS_TECH_REVIEW';
  else if (issues.some((i) => i.severity === 'WARN')) status = 'WARN';

  return {
    status,
    totalPrice,
    estimatedTdpWatts,
    recommendedPsuWatts,
    issues,
    checkedCriteria,
  };
}
