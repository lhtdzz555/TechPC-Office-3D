import { describe, expect, it } from 'vitest';
import { evaluatePcCompatibility } from '../shared/compatibility';
import type { PcComponent } from '../shared/types';

function makeComp(overrides: Partial<PcComponent>): PcComponent {
  return {
    id: 1,
    sku: 'SKU-TEST',
    name: 'Test Part',
    category: 'CPU',
    brand: 'Test',
    model: 'TestModel',
    imageUrl: '',
    specs: { isVerified: true },
    costPrice: 1000000,
    sellPrice: 1500000,
    stockQty: 10,
    reservedQty: 0,
    minStock: 2,
    warrantyMonths: 36,
    supplierId: 1,
    priceNote: 'Sim',
    recommendedSegments: ['GAMING'],
    ...overrides,
  };
}

const CATALOG: PcComponent[] = [
  makeComp({ id: 1, sku: 'CPU-LGA1700', name: 'Core i7-14700K', category: 'CPU', specs: { socket: 'LGA1700', tdpWatts: 185, isVerified: true }, sellPrice: 10000000 }),
  makeComp({ id: 2, sku: 'MB-Z790-D5', name: 'Z790 DDR5 ATX', category: 'MAINBOARD', specs: { socket: 'LGA1700', chipset: 'Z790', ramType: 'DDR5', formFactor: 'ATX', m2Slots: 4, isVerified: true }, sellPrice: 6000000 }),
  makeComp({ id: 3, sku: 'MB-AM5-D5', name: 'B650M DDR5', category: 'MAINBOARD', specs: { socket: 'AM5', chipset: 'B650', ramType: 'DDR5', formFactor: 'mATX', m2Slots: 2, isVerified: true }, sellPrice: 4500000 }),
  makeComp({ id: 4, sku: 'RAM-D5', name: '32GB DDR5', category: 'RAM', specs: { ramType: 'DDR5', isVerified: true }, sellPrice: 3000000 }),
  makeComp({ id: 5, sku: 'RAM-D4', name: '32GB DDR4', category: 'RAM', specs: { ramType: 'DDR4', isVerified: true }, sellPrice: 2000000 }),
  makeComp({ id: 6, sku: 'GPU-4080', name: 'RTX 4080 Super', category: 'GPU', specs: { gpuLengthMm: 342, tdpWatts: 320, recommendedPsuWatts: 850, requiredPowerConnectors: '12V-2x6', isVerified: true }, sellPrice: 28000000 }),
  makeComp({ id: 7, sku: 'SSD-NVME', name: '1TB NVMe', category: 'SSD', specs: { storageInterface: 'NVME_GEN4', isVerified: true }, sellPrice: 2200000 }),
  makeComp({ id: 8, sku: 'PSU-850-ATX31', name: '850W ATX 3.1', category: 'PSU', specs: { psuWattage: 850, powerConnectors: '12V-2x6', isVerified: true }, sellPrice: 3500000 }),
  makeComp({ id: 9, sku: 'PSU-500-OLD', name: '500W Bronze', category: 'PSU', specs: { psuWattage: 500, powerConnectors: '2x8-pin', isVerified: true }, sellPrice: 1000000 }),
  makeComp({ id: 10, sku: 'CASE-ATX', name: 'H7 Flow ATX', category: 'CASE', specs: { formFactor: 'ATX', supportedFormFactors: ['ATX', 'mATX'], maxGpuLengthMm: 400, maxCoolerHeightMm: 185, supportedRadiatorsMm: [240, 360], isVerified: true }, sellPrice: 2900000 }),
  makeComp({ id: 11, sku: 'CASE-MINI', name: 'Mini ITX Case', category: 'CASE', specs: { formFactor: 'ITX', supportedFormFactors: ['ITX'], maxGpuLengthMm: 280, maxCoolerHeightMm: 150, supportedRadiatorsMm: [120], isVerified: true }, sellPrice: 1500000 }),
  makeComp({ id: 12, sku: 'COOL-360', name: 'AIO 360mm', category: 'LIQUID_COOLER', specs: { coolerType: 'AIO', radiatorSizeMm: 360, isVerified: true }, sellPrice: 4000000 }),
  makeComp({ id: 13, sku: 'GPU-OOS', name: 'RTX 5090 OutOfStock', category: 'GPU', specs: { gpuLengthMm: 350, tdpWatts: 575, recommendedPsuWatts: 1000, requiredPowerConnectors: '12V-2x6', isVerified: true }, stockQty: 0, sellPrice: 60000000 }),
];

describe('PC Hardware 13-Point Compatibility Engine', () => {
  it('passes when all 13 criteria match and stock + budget are sufficient', () => {
    const build = [0, 1, 3, 5, 6, 7, 9, 11].map((idx) => ({ component: CATALOG[idx], qty: 1 }));
    const res = evaluatePcCompatibility(build, CATALOG, 70000000);
    expect(res.status).toBe('PASS');
    expect(res.issues).toHaveLength(0);
    expect(res.checkedCriteria).toHaveLength(13);
  });

  it('detects socket mismatch, DDR4 on DDR5 board, GPU clearance, PSU wattage & missing 12V-2x6 connector with replacement suggestions', () => {
    const broken = [CATALOG[0], CATALOG[2], CATALOG[4], CATALOG[5], CATALOG[6], CATALOG[8], CATALOG[10], CATALOG[11]].map((c) => ({
      component: c,
      qty: 1,
    }));
    const res = evaluatePcCompatibility(broken, CATALOG, 60000000);
    expect(res.status).toBe('FAIL');

    const codes = res.issues.map((i) => i.criterion);
    expect(codes).toContain('CPU_SOCKET');
    expect(codes).toContain('RAM_TYPE');
    expect(codes).toContain('MAINBOARD_FORM_FACTOR');
    expect(codes).toContain('GPU_CLEARANCE');
    expect(codes).toContain('PSU_WATTAGE');
    expect(codes).toContain('POWER_CONNECTORS');
    expect(codes).toContain('COOLER_FIT');

    const psuIssue = res.issues.find((i) => i.criterion === 'PSU_WATTAGE');
    expect(psuIssue?.suggestedReplacements.some((r) => r.suggestedSku === 'PSU-850-ATX31')).toBe(true);
  });

  it('requires technical review instead of confirming when critical specs are missing/unverified', () => {
    const unverifiedCpu = makeComp({ id: 99, sku: 'CPU-NEW', category: 'CPU', specs: { isVerified: false } });
    const res = evaluatePcCompatibility([{ component: unverifiedCpu, qty: 1 }], CATALOG, 30000000);
    expect(res.status).toBe('NEEDS_TECH_REVIEW');
  });

  it('flags out-of-stock parts and suggests in-stock alternatives', () => {
    const build = [CATALOG[0], CATALOG[1], CATALOG[3], CATALOG[12], CATALOG[6], CATALOG[7], CATALOG[9], CATALOG[11]].map((c) => ({
      component: c,
      qty: 1,
    }));
    const res = evaluatePcCompatibility(build, CATALOG, 150000000);
    expect(res.status).toBe('FAIL');
    const stockIssue = res.issues.find((i) => i.criterion === 'STOCK_AVAILABILITY');
    expect(stockIssue).toBeDefined();
    expect(stockIssue?.suggestedReplacements.length).toBeGreaterThan(0);
  });
});

it('never suggests a shortage replacement with too few free units, over budget or incompatible',()=>{
  const build=[0,1,3,5,6,7,9,11].map(idx=>({component:CATALOG[idx],qty:1}));
  const old=build[3].component;
  build[3]={component:{...old,stockQty:0,reservedQty:0},qty:2};
  const candidates=[
    {...old,id:301,sku:'LOW',stockQty:2,reservedQty:1},
    {...old,id:302,sku:'LONG',stockQty:4,reservedQty:0,specs:{...old.specs,gpuLengthMm:999}},
    {...old,id:303,sku:'COST',stockQty:9,reservedQty:0,sellPrice:999999999},
    {...old,id:304,sku:'VALID',stockQty:4,reservedQty:0},
  ];
  const result=evaluatePcCompatibility(build,candidates,150000000);
  const shortage=result.issues.find(i=>i.criterion==='STOCK_AVAILABILITY')!;
  expect(shortage.suggestedReplacements.map(i=>i.suggestedSku)).toEqual(['VALID']);
});
