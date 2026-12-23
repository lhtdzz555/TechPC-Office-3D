import {useErpStore} from '@/stores/useErpStore';
import React from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Car, CheckCircle2, Cpu, Layers, RotateCw, ShieldCheck, X } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import type { PcComponent } from '@shared/types';
import { apiRequest } from '@/api/client';
import { useOffice3DStore } from '@/stores/useOffice3DStore';
import { ALL_SHOWROOM_ZONES, PanoramicRgbPcCase } from './PremiumShowroom';

export function ShowroomProductModal({
  onOrderBuild,
}: {
  onOrderBuild?: (skus: string[], label: string) => void;
} = {}) {
  const mode = useAppStore((s) => s.mode);
  const tick=useErpStore(s=>s.refreshTick);
  const inspectedZoneId = useOffice3DStore((s) => s.inspectedShowroomZoneId);
  const setInspectedZone = useOffice3DStore((s) => s.setInspectedShowroomZone);

  const [components, setComponents] = React.useState<PcComponent[]>([]);
  const [compareUnitId, setCompareUnitId] = React.useState<string>('SR-HIGHEND');
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!inspectedZoneId) return;
    let cancelled = false;
    setLoading(true);
    apiRequest<{ components: PcComponent[] }>('/api/components')
      .then((res) => {
        if (!cancelled) setComponents(res.components ?? []);
      })
      .catch(() => {
        if (!cancelled) setComponents([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [inspectedZoneId,tick]);

  if (!inspectedZoneId) return null;

  const primaryUnit =
    ALL_SHOWROOM_ZONES.find((u) => u.id === inspectedZoneId) ?? ALL_SHOWROOM_ZONES[0];
  const compareUnit =
    ALL_SHOWROOM_ZONES.find((u) => u.id === compareUnitId && u.id !== primaryUnit.id) ??
    ALL_SHOWROOM_ZONES.find((u) => u.id !== primaryUnit.id) ??
    ALL_SHOWROOM_ZONES[0];

  const pickBuildForSegment = (seg: string) => {
    const matching = components.filter(
      (c) => !c.recommendedSegments?.length || c.recommendedSegments.includes(seg as never),
    );
    const pool = matching.length >= 4 ? matching : components;
    const byCat = (cat: string) =>
      pool.find((c) => c.category === cat) ?? components.find((c) => c.category === cat);

    return [
      byCat('CPU'),
      byCat('GPU'),
      byCat('MAINBOARD'),
      byCat('RAM'),
      byCat('SSD'),
      byCat('PSU'),
      byCat('CASE'),
      byCat('LIQUID_COOLER') ?? byCat('AIR_COOLER'),
    ].filter((x): x is PcComponent => Boolean(x));
  };

  const primaryParts = pickBuildForSegment(primaryUnit.segment);
  const compareParts = pickBuildForSegment(compareUnit.segment);

  const calcTotal = (parts: PcComponent[]) => parts.reduce((s, p) => s + p.sellPrice, 0);
  const calcMinStock = (parts: PcComponent[]) =>
    parts.length === 0 ? 0 : Math.min(...parts.map((p) => Math.max(0, p.stockQty - p.reservedQty)));

  const primaryTotal = calcTotal(primaryParts);
  const compareTotal = calcTotal(compareParts);

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-cyan-400/30 bg-[#0D1A2E] text-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-[#2563EB] px-2 py-0.5 text-[11px] font-bold">
                {primaryUnit.zoneTitle}
              </span>
              <span className="text-xs text-cyan-300">Dữ liệu SKU &amp; Tồn kho trực tiếp từ hệ thống</span>
            </div>
            <h3 className="mt-1 text-lg font-bold">{primaryUnit.modelName}</h3>
          </div>
          <button
            onClick={() => setInspectedZone(null)}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 lg:grid-cols-12">
          {/* Left: Interactive 360° 3D Turntable Viewer */}
          <div className="flex flex-col rounded-xl border border-white/10 bg-[#07101F] p-3 lg:col-span-5">
            <div className="mb-2 flex items-center justify-between text-xs text-slate-300">
              <span className="inline-flex items-center gap-1 font-semibold text-[#38BDF8]">
                <RotateCw className="h-3.5 w-3.5" /> Xoay mô hình 3D 360°
              </span>
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                Sẵn kho: {calcMinStock(primaryParts)} bộ
              </span>
            </div>
            <div className="h-64 w-full overflow-hidden rounded-lg border border-cyan-500/20 bg-[#0B172A]">
              <Canvas
                camera={{ position: [0.78, 0.48, 0.82], fov: 35 }}
                style={{ width: '100%', height: '256px', display: 'block' }}
              >
                <color attach="background" args={['#0B172A']} />
                <ambientLight intensity={1.35} />
                <directionalLight position={[3, 5, 4]} intensity={2.1} color="#FFFFFF" />
                <pointLight position={[-2, 2, 3]} intensity={12} color="#38BDF8" />
                <pointLight position={[2, 1, -2]} intensity={10} color="#A855F7" />
                <group position={[0, -0.26, 0]}>
                  <PanoramicRgbPcCase
                    accentHex={primaryUnit.accentHex}
                    secondaryHex={primaryUnit.secondaryHex}
                    formFactor={primaryUnit.formFactor}
                  />
                </group>
                <OrbitControls autoRotate autoRotateSpeed={2.6} enablePan={false} minDistance={0.55} maxDistance={1.5} />
              </Canvas>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg bg-white/5 p-2.5">
                <div className="text-[10px] text-slate-400">Tổng giá linh kiện</div>
                <div className="mt-0.5 text-base font-bold text-[#38BDF8]">
                  {primaryTotal > 0
                    ? `${primaryTotal.toLocaleString('vi-VN')} đ`
                    : primaryUnit.defaultPriceLabel}
                </div>
              </div>
              <div className="rounded-lg bg-white/5 p-2.5">
                <div className="text-[10px] text-slate-400">Chế độ bảo hành</div>
                <div className="mt-0.5 inline-flex items-center gap-1 font-bold text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" /> 36 Tháng chính hãng
                </div>
              </div>
            </div>

            {onOrderBuild && mode === 'SIMULATION' && primaryParts.length >= 4 ? (
              <button
                type="button"
                onClick={() => {
                  const skus = primaryParts.map((p) => p.sku);
                  setInspectedZone(null);
                  onOrderBuild(skus, primaryUnit.modelName);
                }}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#059669] to-[#0284C7] px-3 py-2.5 text-xs font-bold text-white shadow-lg transition hover:brightness-110"
              >
                <Car className="h-4 w-4" />
                Đặt mua bộ này (Khách lái ô tô đến lấy)
              </button>
            ) : null}

            {/* Quick Zone Switcher */}
            <div className="mt-3">
              <div className="mb-1.5 text-[10px] font-semibold uppercase text-slate-400">
                Chuyển nhanh khu trưng bày Showroom
              </div>
              <div className="flex flex-wrap gap-1">
                {ALL_SHOWROOM_ZONES.map((u) => (
                  <button
                    key={u.id}
                    onClick={() => setInspectedZone(u.id)}
                    className={`rounded-md px-2 py-1 text-[10px] font-semibold ${
                      u.id === primaryUnit.id
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-white/5 text-slate-300 hover:bg-white/15'
                    }`}
                  >
                    {u.zoneTitle.replace(/^\d+\.\s*/, '')}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Live Component Spec List + Side-by-Side Product Comparison */}
          <div className="space-y-4 lg:col-span-7">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#06B6D4]">
                  <Cpu className="h-4 w-4" /> Cấu hình chi tiết &amp; Tồn kho thực tế
                </span>
                {loading ? <span className="text-[11px] text-slate-400">Đang đồng bộ kho...</span> : null}
              </div>
              <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {primaryParts.map((part) => {
                  const avail = Math.max(0, part.stockQty - part.reservedQty);
                  return (
                    <div
                      key={part.sku}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
                            {part.category}
                          </span>
                          <span className="truncate font-semibold text-white">{part.name}</span>
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-400">
                          SKU: {part.sku} • Hãng: {part.brand} • BH: {part.warrantyMonths} tháng
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-bold text-white">{part.sellPrice.toLocaleString('vi-VN')} đ</div>
                        <div className={`text-[10px] ${avail > 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                          Khả dụng: {avail}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Side-by-Side Comparison */}
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <Layers className="h-3.5 w-3.5" /> So sánh trực tiếp cấu hình Showroom
                </span>
                <select
                  value={compareUnit.id}
                  onChange={(e) => setCompareUnitId(e.target.value)}
                  className="rounded-lg border border-white/15 bg-[#17263B] px-2 py-1 text-[11px] text-white"
                >
                  {ALL_SHOWROOM_ZONES.filter((u) => u.id !== primaryUnit.id).map((u) => (
                    <option key={u.id} value={u.id}>
                      So với: {u.modelName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg bg-[#0D1A2E] p-2.5">
                  <div className="font-bold text-[#38BDF8]">{primaryUnit.modelName}</div>
                  <div className="mt-1 text-[11px] text-slate-300">
                    CPU: {primaryParts.find((p) => p.category === 'CPU')?.model ?? 'Core Ultra / Ryzen'}
                  </div>
                  <div className="text-[11px] text-slate-300">
                    GPU: {primaryParts.find((p) => p.category === 'GPU')?.model ?? 'GeForce RTX'}
                  </div>
                  <div className="mt-1.5 inline-flex items-center gap-1 font-bold text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" /> {primaryTotal.toLocaleString('vi-VN')} đ
                  </div>
                </div>
                <div className="rounded-lg bg-[#0D1A2E] p-2.5">
                  <div className="font-bold text-amber-300">{compareUnit.modelName}</div>
                  <div className="mt-1 text-[11px] text-slate-300">
                    CPU: {compareParts.find((p) => p.category === 'CPU')?.model ?? 'Core Ultra / Ryzen'}
                  </div>
                  <div className="text-[11px] text-slate-300">
                    GPU: {compareParts.find((p) => p.category === 'GPU')?.model ?? 'GeForce RTX'}
                  </div>
                  <div className="mt-1.5 font-bold text-amber-200">
                    {compareTotal.toLocaleString('vi-VN')} đ
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
