import { hasPermission } from '@shared/rbac';
import { useAuthStore } from '@/stores/useAuthStore';
import { getStageLabel } from '@shared/workflow';
import React from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  Cpu,
  RefreshCw,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import { apiRequest } from '@/api/client';
import { useAppStore } from '@/stores/useAppStore';
import { useErpStore } from '@/stores/useErpStore';
import { Badge, Button, Card, EmptyState, Pagination, SearchFilterBar, SkeletonBlock } from '@/components/ui';
import type { CompatibilityResult } from '@shared/compatibility';
import type { BusinessCase, InventoryTransaction, PcComponent, Supplier } from '@shared/types';

const formatVnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} đ`;

export function WarehouseTechSection() {
  const { mode, activeSubTab, setActiveSubTab, addToast, openConfirm } = useAppStore();
  const refreshTick = useErpStore((s) => s.refreshTick);
  const tab = activeSubTab || 'catalog';

  const [loading, setLoading] = React.useState(true);
  const [components, setComponents] = React.useState<PcComponent[]>([]);
  const [suppliers, setSuppliers] = React.useState<Supplier[]>([]);
  const [transactions, setTransactions] = React.useState<InventoryTransaction[]>([]);
  const [cases, setCases] = React.useState<BusinessCase[]>([]);

  const filterCode=useAppStore(s=>s.filterCode);
  const [search,setSearch]=React.useState(filterCode);
  React.useEffect(()=>{setSearch(filterCode);setPage(1);if(filterCode)setCatFilter('ALL');},[filterCode,activeSubTab]);
  const [catFilter, setCatFilter] = React.useState('ALL');
  const [page, setPage] = React.useState(1);

  // 13-point Compatibility Builder State
  const [selectedSkus, setSelectedSkus] = React.useState<string[]>([
    'CPU-I7-14700K',
    'MB-Z790-ATX-D5',
    'RAM-D5-32G-6000',
    'GPU-RTX4070S-12G',
    'SSD-NVME-1TB-G4',
    'PSU-750W-ATX31',
    'CASE-ATX-FLOW',
    'COOL-AIO-360',
  ]);
  const [budget, setBudget] = React.useState(48000000);
  const [compatResult, setCompatResult] = React.useState<CompatibilityResult | null>(null);

  // Stock modal
  const [stockModal, setStockModal] = React.useState<{ comp: PcComponent; type: 'INBOUND' | 'OUTBOUND' } | null>(null);
  const [stockQty, setStockQty] = React.useState(2);
  const [stockRef, setStockRef] = React.useState('');

  const role=useAuthStore(s=>s.user?.role);
  const revision=React.useRef(0);
  const loadAll = React.useCallback(async () => {
    const request=++revision.current;
    setLoading(true);
    try {
      const [cRes, sRes, txRes, caseRes] = await Promise.all([
        role && hasPermission(role,'catalog:read') ? apiRequest<{ components: PcComponent[] }>('/api/components') : {components:[]} ,
        role && hasPermission(role,'catalog:read') ? apiRequest<{ suppliers: Supplier[] }>('/api/suppliers') : {suppliers:[]} ,
        role && hasPermission(role,'inventory:read') ? apiRequest<{ transactions: InventoryTransaction[] }>('/api/inventory/transactions') : {transactions:[]} ,
        role && hasPermission(role,'cases:read') ? apiRequest<{ cases: BusinessCase[] }>('/api/cases') : {cases:[]} ,
      ]);
      if(request!==revision.current)return;
      setComponents(cRes.components);
      setSuppliers(sRes.suppliers);
      setTransactions(txRes.transactions);
      setCases(caseRes.cases);
    } catch (err) {
      if(request!==revision.current)return;
      addToast({ type: 'error', title: 'Lỗi tải Kho & Kỹ thuật', message: err instanceof Error ? err.message : '' });
    } finally {
      if(request===revision.current)setLoading(false);
    }
  }, [addToast,role]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll, mode, refreshTick]);

  const compatibilityRevision=React.useRef(0);
  const runCompatCheck = React.useCallback(
    async (skus: string[], custBudget: number) => {
      const current=++compatibilityRevision.current;
      try {
        const res = await apiRequest<CompatibilityResult>('/api/compatibility/check', {
          method: 'POST',
          body: JSON.stringify({
            items: skus.map((sku) => ({ sku, qty: 1 })),
            customerBudget: custBudget,
          }),
        });
        if(current===compatibilityRevision.current)setCompatResult(res);
      } catch (err) {
        addToast({ type: 'error', title: 'Lỗi kiểm tra tương thích', message: err instanceof Error ? err.message : '' });
      }
    },
    [addToast],
  );

  React.useEffect(() => {
    if (components.length > 0) {
      void runCompatCheck(selectedSkus, budget);
    }
  }, [components, selectedSkus, budget, runCompatCheck]);

  const handleStockSubmit = async () => {
    if (!stockModal) return;
    const { comp, type } = stockModal;
    const ref = stockRef.trim() || `${type === 'INBOUND' ? 'PN' : 'PX'}-${Date.now()}`;
    if(!stockRef.trim())setStockRef(ref);
    const execute = async () => {
      await apiRequest(`/api/inventory/${type === 'INBOUND' ? 'inbound' : 'outbound'}`, {
        method: 'POST',
        body: JSON.stringify({ componentId: comp.id, qty: stockQty, referenceCode: ref }),
      });
      addToast({ type: 'success', title: `${type === 'INBOUND' ? 'Nhập' : 'Xuất'} kho ${comp.sku} thành công` });
      setStockModal(null);
      setStockRef('');
      void loadAll();
    };

    if (type === 'OUTBOUND') {
      openConfirm({
        title: `Xác nhận xuất kho ${comp.sku}?`,
        message: `Xuất ${stockQty} chiếc cho chứng từ ${ref}. Hệ thống kiểm tra chống âm tồn và chống xuất trùng.`,
        onConfirm: execute,
      });
    } else {
      try {
        await execute();
      } catch (err) {
        addToast({ type: 'error', title: 'Lỗi nhập kho', message: err instanceof Error ? err.message : '' });
      }
    }
  };

  const tabs = [
    { id: 'catalog', label: `Linh kiện & Tương thích (${components.length})` },
    { id: 'inventory', label: `Xuất nhập & Giữ kho (${transactions.length})` },
    { id: 'suppliers', label: `Nhà cung cấp (${suppliers.length})` },
    { id: 'assembly', label: 'Lắp ráp & Bảo hành' },
  ];

  if (loading && components.length === 0) {
    return (
      <div className="space-y-4">
        <SkeletonBlock className="h-12" />
        <SkeletonBlock className="h-80" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1 dark:border-navy-700 dark:bg-[#132136]">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveSubTab(t.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === t.id
                ? 'bg-[#2563EB] text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-navy-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'catalog' ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          {/* Catalog List */}
          <Card className="overflow-hidden xl:col-span-2">
            <div className="border-b border-slate-200 p-4 dark:border-navy-700">
              <SearchFilterBar search={search} onSearchChange={value=>{setSearch(value);setPage(1);}} placeholder="Tìm SKU, tên linh kiện, hãng...">
                <select
                  value={catFilter}
                  onChange={(e) => {
                    setCatFilter(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-navy-700 dark:bg-navy-900"
                >
                  <option value="ALL">Tất cả 13 nhóm</option>
                  {['CPU', 'GPU', 'MAINBOARD', 'RAM', 'SSD', 'HDD', 'PSU', 'CASE', 'AIR_COOLER', 'LIQUID_COOLER', 'FAN', 'MONITOR', 'PERIPHERAL'].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </SearchFilterBar>
            </div>

            {(() => {
              const filtered = components.filter(
                (c) =>
                  (catFilter === 'ALL' || c.category === catFilter) &&
                  (c.name.toLowerCase().includes(search.toLowerCase()) || c.sku.toLowerCase().includes(search.toLowerCase()) || c.brand.toLowerCase().includes(search.toLowerCase())),
              );
              const pageSize = 10;
              const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
              const slice = filtered.slice((page - 1) * pageSize, page * pageSize);

              return (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 dark:bg-navy-900/60">
                        <tr>
                          <th className="px-3 py-2.5">SKU / Linh kiện</th>
                          <th className="px-3 py-2.5">Nhóm</th>
                          <th className="px-3 py-2.5">Giá bán</th>
                          <th className="px-3 py-2.5">Tồn / Giữ</th>
                          <th className="px-3 py-2.5 text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
                        {slice.map((c) => {
                          const avail = c.stockQty - c.reservedQty;
                          const inBuild = selectedSkus.includes(c.sku);
                          return (
                            <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-navy-900/30">
                              <td className="px-3 py-2.5">
                                <div className="font-semibold text-[#17263B] dark:text-white">{c.name}</div>
                                <div className="text-[10px] text-slate-400">{c.sku} • {c.priceNote}</div>
                              </td>
                              <td className="whitespace-nowrap px-3 py-2.5"><Badge>{c.category}</Badge></td>
                              <td className="whitespace-nowrap px-3 py-2.5 font-semibold">{formatVnd(c.sellPrice)}</td>
                              <td className="whitespace-nowrap px-3 py-2.5">
                                <Badge variant={avail <= 0 ? 'danger' : avail <= c.minStock ? 'warning' : 'success'}>
                                  Khả dụng {avail} ({c.stockQty} - {c.reservedQty})
                                </Badge>
                              </td>
                              <td className="whitespace-nowrap px-3 py-2.5 text-right">
                                <div className="inline-flex gap-1">
                                  <Button
                                    size="sm"
                                    variant={inBuild ? 'secondary' : 'outline'}
                                    onClick={() =>
                                      setSelectedSkus((prev) =>
                                        inBuild ? prev.filter((s) => s !== c.sku) : [...prev, c.sku],
                                      )
                                    }
                                  >
                                    {inBuild ? 'Bỏ chọn' : '+ Cấu hình'}
                                  </Button>
                                  <Button size="sm" variant="outline" onClick={() => setStockModal({ comp: c, type: 'INBOUND' })}>
                                    <ArrowDownToLine className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button size="sm" variant="outline" onClick={() => setStockModal({ comp: c, type: 'OUTBOUND' })}>
                                    <ArrowUpFromLine className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <Pagination page={page} totalPages={totalPages} totalItems={filtered.length} onPageChange={setPage} />
                </>
              );
            })()}
          </Card>

          {/* 13-Rule Compatibility Engine Panel */}
          <Card className="flex flex-col p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold">
                <Cpu className="h-4 w-4 text-[#2563EB]" />
                <span>Kiểm tra tương thích (13 tiêu chí)</span>
              </div>
              {compatResult ? (
                <Badge
                  variant={
                    compatResult.status === 'PASS'
                      ? 'success'
                      : compatResult.status === 'FAIL'
                        ? 'danger'
                        : 'warning'
                  }
                >
                  {compatResult.status}
                </Badge>
              ) : null}
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 text-xs">
              <span>Ngân sách (VNĐ):</span>
              <input
                type="number"
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="w-36 rounded-lg border border-slate-200 px-2 py-1 text-right font-semibold dark:border-navy-700 dark:bg-navy-900"
              />
            </div>

            {compatResult ? (
              <div className="mt-3 space-y-3 text-xs">
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-navy-900/60">
                  <div className="flex justify-between">
                    <span>Tổng cấu hình:</span>
                    <strong className="text-[#2563EB]">{formatVnd(compatResult.totalPrice)}</strong>
                  </div>
                  <div className="mt-1 flex justify-between text-[11px] text-slate-500">
                    <span>TDP ước tính: {compatResult.estimatedTdpWatts}W</span>
                    <span>PSU khuyến nghị: {compatResult.recommendedPsuWatts}W</span>
                  </div>
                </div>

                {compatResult.issues.length > 0 ? (
                  <div className="space-y-2">
                    <div className="font-semibold text-[#DC2626]">Vấn đề &amp; Đề xuất thay thế:</div>
                    {compatResult.issues.map((iss, idx) => (
                      <div key={idx} className="rounded-lg border border-red-200 bg-red-50/70 p-2.5 dark:border-red-900/50 dark:bg-red-950/30">
                        <div className="font-semibold text-[#DC2626]">{iss.criterionLabel}</div>
                        <p className="mt-0.5 text-[11px]">{iss.message}</p>
                        {iss.suggestedReplacements.map((rep) => (
                          <button
                            key={rep.suggestedSku}
                            onClick={() =>
                              setSelectedSkus((prev) =>
                                prev.map((s) => (s === rep.replaceSku ? rep.suggestedSku : s)),
                              )
                            }
                            className="mt-1.5 flex w-full items-center justify-between rounded bg-white px-2 py-1 text-left text-[11px] font-medium text-[#2563EB] shadow-sm hover:bg-blue-50 dark:bg-navy-900"
                          >
                            <span>Đổi sang {rep.suggestedName}</span>
                            <RefreshCw className="h-3 w-3 shrink-0" />
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 rounded-lg bg-emerald-50 p-2.5 text-[#16A34A]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>Cấu hình đạt chuẩn 13/13 tiêu chí kỹ thuật &amp; sẵn kho!</span>
                  </div>
                )}

                <div className="max-h-48 space-y-1 overflow-y-auto border-t border-slate-200 pt-2 dark:border-navy-700">
                  {compatResult.checkedCriteria.map((c) => (
                    <div key={c.criterion} className="flex items-start justify-between gap-2 text-[11px]">
                      <span className="text-slate-600 dark:text-slate-300">{c.label}</span>
                      <span
                        className={`shrink-0 font-semibold ${
                          c.status === 'PASS'
                            ? 'text-[#16A34A]'
                            : c.status === 'FAIL'
                              ? 'text-[#DC2626]'
                              : 'text-[#D97706]'
                        }`}
                      >
                        {c.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </Card>
        </div>
      ) : null}

      {tab === 'inventory' ? (
        <Card className="overflow-hidden">
          {transactions.length === 0 ? (
            <div className="p-6"><EmptyState title="Chưa có lịch sử xuất nhập kho" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 dark:bg-navy-900/60">
                  <tr>
                    <th className="px-4 py-2.5">Loại GD</th>
                    <th className="px-4 py-2.5">SKU / Linh kiện</th>
                    <th className="px-4 py-2.5">Biến động</th>
                    <th className="px-4 py-2.5">Tồn sau GD</th>
                    <th className="px-4 py-2.5">Chứng từ</th>
                    <th className="px-4 py-2.5">Ghi chú</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
                  {transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-4 py-2.5">
                        <Badge variant={tx.txType === 'INBOUND' ? 'success' : tx.txType === 'OUTBOUND' ? 'danger' : 'cyan'}>
                          {tx.txType}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 font-medium">{tx.sku} — {tx.componentName}</td>
                      <td className="px-4 py-2.5 font-bold">{tx.qtyDelta > 0 ? `+${tx.qtyDelta}` : tx.qtyDelta}</td>
                      <td className="px-4 py-2.5">{tx.stockAfter} (Giữ: {tx.reservedAfter})</td>
                      <td className="px-4 py-2.5 text-[#2563EB]">{tx.referenceCode}</td>
                      <td className="px-4 py-2.5 text-slate-500">{tx.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : null}

      {tab === 'suppliers' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {suppliers.map((s) => (
            <Card key={s.id} className="p-4">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#2563EB]">{s.code}</span>
                <Badge variant="success">Đánh giá {s.rating}/5</Badge>
              </div>
              <h3 className="mt-1 text-base font-bold">{s.name}</h3>
              <div className="mt-2 space-y-1 text-xs text-slate-500">
                <div>Liên hệ: {s.contactName} • {s.phone}</div>
                <div>Email: {s.email}</div>
                <div>Địa chỉ: {s.address}</div>
              </div>
            </Card>
          ))}
        </div>
      ) : null}

      {tab === 'assembly' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card className="p-4">
            <div className="mb-3 flex items-center gap-2 font-bold">
              <Wrench className="h-4 w-4 text-[#2563EB]" />
              <span>Lắp ráp &amp; Kiểm thử QA</span>
            </div>
            <div className="space-y-2 text-xs">
              {cases
                .filter((c) => ['STOCK_DISPATCHED', 'ASSEMBLY_IN_PROGRESS', 'QA_TESTING'].includes(c.stage))
                .map((c) => (
                  <div key={c.id} className="flex items-center justify-between rounded-lg bg-slate-50 p-3 dark:bg-navy-900">
                    <div>
                      <div className="font-bold text-[#2563EB]">{c.code} — {c.title}</div>
                      <div className="text-[11px] text-slate-500">Kỹ thuật phụ trách: {c.assignedEmployeeName}</div>
                    </div>
                    {c.stage==='QA_TESTING' && c.qaPassed ? <Badge variant="success">Đã đạt QA · Chờ kế toán</Badge> :
                      <Button size="sm" onClick={()=>{
                        const qa=c.stage==='QA_TESTING';
                        const submit=async()=>{
                          try{
                            await apiRequest('/api/cases/'+c.id+(qa?'/qa':'/advance'),{method:'POST',body:JSON.stringify(qa?{passed:true}:{expectedStage:c.stage,expectedUpdatedAt:c.updatedAt})});
                            addToast({type:'success',title:'Đã cập nhật '+c.code});
                            await loadAll();
                          }catch(err){addToast({type:'warning',title:'Chưa thể cập nhật',message:err instanceof Error?err.message:''});}
                        };
                        if(qa)openConfirm({title:'Xác nhận đạt QA',message:'Đã kiểm tra cấu hình, độ ổn định và nhiệt độ máy '+c.code+'?',onConfirm:submit});
                        else void submit();
                      }}>{c.stage==='QA_TESTING'?'Xác nhận đạt QA':c.stage==='STOCK_DISPATCHED'?'Bắt đầu lắp ráp':'Chuyển kiểm thử'}</Button>}
                  </div>
                ))}
            </div>
          </Card>

          <Card className="p-4">
            <div className="mb-3 flex items-center gap-2 font-bold">
              <ShieldAlert className="h-4 w-4 text-[#D97706]" />
              <span>Tiếp nhận Bảo hành &amp; RMA</span>
            </div>
            <div className="space-y-2 text-xs">
              {cases
                .filter((c) => c.stage === 'WARRANTY_RMA' || c.stage === 'HANDOVER_COMPLETED')
                .map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 p-3 dark:bg-navy-900">
                    <div>
                      <div className="font-bold">{c.code} — {c.title}</div>
                      <div className="text-[11px] text-slate-500">Trạng thái: {getStageLabel(c.stage,c.qaPassed)}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={c.stage === 'WARRANTY_RMA' ? 'warning' : 'success'}>{getStageLabel(c.stage,c.qaPassed)}</Badge>
                      {c.stage === 'WARRANTY_RMA' ? (
                        <Button
                          size="sm"
                          onClick={() =>
                            openConfirm({
                              title: `Hoàn tất bảo hành ${c.code}?`,
                              message: `Xác nhận đã kiểm tra, xử lý xong và bàn giao lại máy ${c.code} cho khách hàng?`,
                              onConfirm: async () => {
                                try {
                                  await apiRequest(`/api/cases/${c.id}/advance`, {
                                    method: 'POST',
                                    body: JSON.stringify({
                                      targetStage: 'HANDOVER_COMPLETED',
                                      expectedStage: c.stage,
                                      note: `Hoàn tất kiểm tra bảo hành & bàn giao máy (${c.code})`,
                                    }),
                                  });
                                  addToast({ type: 'success', title: `Đã hoàn tất bảo hành ${c.code}` });
                                  await loadAll();
                                } catch (err) {
                                  addToast({
                                    type: 'warning',
                                    title: 'Chưa thể hoàn tất bảo hành',
                                    message: err instanceof Error ? err.message : '',
                                  });
                                }
                              },
                            })
                          }
                        >
                          Hoàn tất BH
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
            </div>
          </Card>
        </div>
      ) : null}

      {/* Stock Inbound / Outbound Modal */}
      {stockModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <Card className="w-full max-w-md p-5">
            <div className="flex items-center gap-2 text-base font-bold">
              <AlertTriangle className="h-4 w-4 text-[#2563EB]" />
              <span>{stockModal.type === 'INBOUND' ? 'Nhập kho' : 'Xuất kho'}: {stockModal.comp.sku}</span>
            </div>
            <p className="mt-1 text-xs text-slate-500">{stockModal.comp.name}</p>
            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold">Số lượng</label>
                <input
                  type="number"
                  min={1}
                  value={stockQty}
                  onChange={(e) => setStockQty(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-navy-700 dark:bg-navy-900"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Mã chứng từ (chống xuất trùng)</label>
                <input
                  placeholder="VD: PC-001 hoặc PX-2026-01"
                  value={stockRef}
                  onChange={(e) => setStockRef(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-navy-700 dark:bg-navy-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" size="sm" onClick={() => {setStockModal(null);setStockRef('');}}>Đóng</Button>
                <Button size="sm" onClick={() => void handleStockSubmit()}>
                  {stockModal.type === 'INBOUND' ? 'Xác nhận Nhập kho' : 'Xác nhận Xuất kho'}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
