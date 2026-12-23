import { hasPermission } from '@shared/rbac';
import { useAuthStore } from '@/stores/useAuthStore';
import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileDown,
  FilePlus2,
  Play,
  Plus,
  ShoppingBag,
  Sparkles,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '@/api/client';
import { useAppStore } from '@/stores/useAppStore';
import { useErpStore } from '@/stores/useErpStore';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Pagination,
  SearchFilterBar,
  SkeletonBlock,
} from '@/components/ui';
import { exportQuotationPdf } from '@/utils/exporters';
import { getStageDef, getStageLabel } from '@shared/workflow';
import type { BusinessCase, CustomerProfile, OrderRecord, PcComponent, Quotation } from '@shared/types';

const formatVnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} đ`;

export function SalesSection() {
  const { mode, activeSubTab, setActiveSubTab, addToast, openConfirm } = useAppStore();
  const refreshTick = useErpStore((s) => s.refreshTick);
  const tab = activeSubTab || 'cases';

  const [loading, setLoading] = React.useState(true);
  const [cases, setCases] = React.useState<BusinessCase[]>([]);
  const [customers, setCustomers] = React.useState<CustomerProfile[]>([]);
  const [quotations, setQuotations] = React.useState<Quotation[]>([]);
  const [orders, setOrders] = React.useState<OrderRecord[]>([]);
  const [components, setComponents] = React.useState<PcComponent[]>([]);
  const [scenarios, setScenarios] = React.useState<Array<{ code: string; name: string; description: string; category: string }>>([]);

  const filterCode=useAppStore(s=>s.filterCode);
  const [search,setSearch]=React.useState(filterCode);
  React.useEffect(()=>{setSearch(filterCode);setPage(1);},[filterCode,activeSubTab]);
  const [page, setPage] = React.useState(1);
  const [newCustOpen, setNewCustOpen] = React.useState(false);
  const [custForm, setCustForm] = React.useState({ fullName: '', phone: '', segment: 'GAMING', budget: 35000000, requirement: 'Tư vấn PC Gaming' });
  const [newCaseOpen, setNewCaseOpen] = React.useState(false);
  const [editing,setEditing]=React.useState<BusinessCase | null>(null);
  const [parts,setParts]=React.useState<Record<number,number>>({});
  const [caseForm, setCaseForm] = React.useState({ customerId: 0, title: '', budget: 35000000, segment: 'GAMING' });
  const [quoteModalCase, setQuoteModalCase] = React.useState<BusinessCase | null>(null);
  const quoteVersion=React.useRef(0);
  const [quoteDiscount, setQuoteDiscount] = React.useState(500000);
  const [quoteServiceFee, setQuoteServiceFee] = React.useState(350000);

  const role=useAuthStore(s=>s.user?.role);
  const revision=React.useRef(0);
  const loadAll = React.useCallback(async () => {
    const request=++revision.current;
    setLoading(true);
    try {
      const [cRes, cuRes, qRes, oRes, compRes, sRes] = await Promise.all([
        role && hasPermission(role,'cases:read') ? apiRequest<{ cases: BusinessCase[] }>('/api/cases') : {cases:[]} ,
        role && hasPermission(role,'cases:read') ? apiRequest<{ customers: CustomerProfile[] }>('/api/customers') : {customers:[]} ,
        role && hasPermission(role,'quotations:read') ? apiRequest<{ quotations: Quotation[] }>('/api/quotations') : {quotations:[]} ,
        role && hasPermission(role,'orders:read') ? apiRequest<{ orders: OrderRecord[] }>('/api/orders') : {orders:[]} ,
        role && hasPermission(role,'catalog:read') ? apiRequest<{ components: PcComponent[] }>('/api/components') : {components:[]} ,
        role && hasPermission(role,'cases:read') ? apiRequest<{ scenarios: Array<{ code: string; name: string; description: string; category: string }> }>('/api/scenarios') : {scenarios:[]} ,
      ]);
      if(request!==revision.current)return;
      setCases(cRes.cases);
      setCustomers(cuRes.customers);
      setQuotations(qRes.quotations);
      setOrders(oRes.orders);
      setComponents(compRes.components);
      setScenarios(sRes.scenarios);
    } catch (err) {
      if(request!==revision.current)return;
      addToast({ type: 'error', title: 'Lỗi tải phân hệ Kinh doanh', message: err instanceof Error ? err.message : '' });
    } finally {
      if(request===revision.current)setLoading(false);
    }
  }, [addToast,role]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll, mode, refreshTick]);

  const [autoRunning, setAutoRunning] = React.useState(false);
  const [autoOnScenario, setAutoOnScenario] = React.useState(true);
  const autoCompletedRef = React.useRef(false);

  const handleAdvance = async (c: BusinessCase) => {
    try {
      await apiRequest(`/api/cases/${c.id}/advance`, { method: 'POST', body: JSON.stringify({expectedStage:c.stage,expectedUpdatedAt:c.updatedAt}) });
      addToast({ type: 'success', title: `Đã chuyển bước ${c.code}` });
      void loadAll();
    } catch (err) {
      addToast({ type: 'warning', title: 'Chưa thể chuyển bước', message: err instanceof Error ? err.message : '' });
    }
  };

  const autoCompleteSingleCase = React.useCallback(async (caseId: number): Promise<boolean> => {
    for (let guard = 0; guard < 18; guard++) {
      const [{ cases: latestCases }, { quotations: latestQuotes }, { orders: latestOrders }] =
        await Promise.all([
          apiRequest<{ cases: BusinessCase[] }>('/api/cases'),
          apiRequest<{ quotations: Quotation[] }>('/api/quotations'),
          apiRequest<{ orders: OrderRecord[] }>('/api/orders'),
        ]);
      const c = latestCases.find((x) => x.id === caseId);
      if (!c) return false;
      if (c.stage === 'HANDOVER_COMPLETED' || c.stage === 'CANCELLED') return true;

      if (c.stage === 'WARRANTY_RMA') {
        await apiRequest(`/api/cases/${c.id}/advance`, {
          method: 'POST',
          body: JSON.stringify({
            targetStage: 'HANDOVER_COMPLETED',
            expectedStage: c.stage,
            note: `Tự động hoàn tất bảo hành & bàn giao máy (${c.code})`,
          }),
        });
        continue;
      }

      if (c.stage === 'QUOTATION_CREATED') {
        const items = c.configItems.map((i) => ({ componentId: i.componentId, qty: i.qty }));
        await apiRequest('/api/quotations', {
          method: 'POST',
          body: JSON.stringify({
            caseId: c.id,
            items,
            discountAmount: 500_000,
            serviceFee: 350_000,
            note: `Báo giá tự động cho hồ sơ ${c.code}`,
          }),
        });
        continue;
      }

      if (c.stage === 'PENDING_APPROVAL') {
        let q = latestQuotes.find(
          (x) => x.caseId === c.id && x.status !== 'REJECTED' && x.status !== 'CONVERTED',
        );
        if (!q) {
          const items = c.configItems.map((i) => ({ componentId: i.componentId, qty: i.qty }));
          const created = await apiRequest<{ quotation: { id: number } }>('/api/quotations', {
            method: 'POST',
            body: JSON.stringify({ caseId: c.id, items, discountAmount: 0, serviceFee: 350_000 }),
          });
          q = { id: created.quotation.id, status: 'PENDING_APPROVAL' } as Quotation;
        }
        if (q.status === 'PENDING_APPROVAL') {
          await apiRequest(`/api/quotations/${q.id}/approve`, { method: 'POST' });
        }
        await apiRequest(`/api/quotations/${q.id}/convert-order`, { method: 'POST' });
        continue;
      }

      if (c.stage === 'QA_TESTING') {
        if (!c.qaPassed) {
          await apiRequest(`/api/cases/${c.id}/qa`, { method: 'POST', body: JSON.stringify({ passed: true }) });
          continue;
        }
        const ord = latestOrders.find((o) => o.caseId === c.id && o.fulfillmentStatus !== 'CANCELLED');
        if (!ord) return false;
        const remain = ord.totalAmount - ord.paidAmount;
        if (remain > 0) {
          await apiRequest(`/api/orders/${ord.id}/payment`, {
            method: 'POST',
            body: JSON.stringify({ amount: remain, expectedPaidAmount: ord.paidAmount }),
          });
          continue;
        }
      }

      await apiRequest(`/api/cases/${c.id}/advance`, {
        method: 'POST',
        body: JSON.stringify({ expectedStage: c.stage }),
      });
    }
    return false;
  }, []);

  const handleAutoProcessAllCases = React.useCallback(
    async (silent = false) => {
      if (mode !== 'SIMULATION' || autoRunning) return;
      setAutoRunning(true);
      let doneCount = 0;
      try {
        const { cases: allCases } = await apiRequest<{ cases: BusinessCase[] }>('/api/cases');
        const openCases = allCases.filter(
          (c) => c.stage !== 'HANDOVER_COMPLETED' && c.stage !== 'CANCELLED',
        );
        for (const c of openCases) {
          try {
            if (await autoCompleteSingleCase(c.id)) doneCount++;
          } catch {
            // Skip incompatible / out-of-stock exception cases safely
          }
        }
        await loadAll();
        if (!silent && doneCount > 0) {
          addToast({
            type: 'success',
            title: `Đã tự động duyệt & hoàn tất ${doneCount} hồ sơ`,
            message: 'Các bước QA, báo giá, thu tiền, bàn giao & bảo hành đều đã tự động xử lý.',
          });
        }
      } finally {
        setAutoRunning(false);
      }
    },
    [addToast, autoCompleteSingleCase, autoRunning, loadAll, mode],
  );

  // Tự động duyệt & hoàn tất các hồ sơ mở tồn đọng khi mở trang ở chế độ SIMULATION (1 lần/phiên)
  React.useEffect(() => {
    if (mode !== 'SIMULATION' || autoCompletedRef.current || loading || cases.length === 0) return;
    const hasAutoReady = cases.some(
      (c) =>
        (c.stage === 'QA_TESTING' && c.qaPassed) ||
        c.stage === 'WARRANTY_RMA' ||
        c.stage === 'PAYMENT_COMPLETED',
    );
    if (!hasAutoReady) return;
    autoCompletedRef.current = true;
    void handleAutoProcessAllCases(true);
  }, [cases, handleAutoProcessAllCases, loading, mode]);

  const handleRunScenario = async (code: string) => {
    try {
      const res = await apiRequest<{ case: { id: number; code: string } }>('/api/scenarios/run', {
        method: 'POST',
        body: JSON.stringify({ scenarioCode: code }),
      });
      if (autoOnScenario && mode === 'SIMULATION' && res.case?.id) {
        setAutoRunning(true);
        try {
          await autoCompleteSingleCase(res.case.id);
          addToast({
            type: 'success',
            title: `Đã tự động chạy & hoàn tất ${res.case.code} (${code})`,
          });
        } catch (err) {
          addToast({
            type: 'info',
            title: `Đã khởi chạy ${res.case.code} (${code})`,
            message: err instanceof Error ? err.message : 'Hồ sơ ngoại lệ giữ nguyên để kiểm tra.',
          });
        } finally {
          setAutoRunning(false);
        }
      } else {
        addToast({ type: 'success', title: `Đã khởi chạy kịch bản ${code}` });
      }
      void loadAll();
    } catch (err) {
      addToast({ type: 'error', title: 'Không thể chạy kịch bản', message: err instanceof Error ? err.message : '' });
    }
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/customers', { method: 'POST', body: JSON.stringify(custForm) });
      addToast({ type: 'success', title: 'Đã thêm khách hàng mới' });
      setNewCustOpen(false);
      setCustForm({ fullName: '', phone: '', segment: 'GAMING', budget: 35000000, requirement: 'Tư vấn PC Gaming' });
      void loadAll();
    } catch (err) {
      addToast({ type: 'error', title: 'Lỗi tạo khách hàng', message: err instanceof Error ? err.message : '' });
    }
  };

  const handleCreateCase = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const defaultParts=Object.entries(parts).filter(([,qty])=>qty>0).map(([id,qty])=>({componentId:Number(id),qty}));
      if(editing){
        await apiRequest('/api/cases/'+editing.id+'/config',{method:'PATCH',body:JSON.stringify({items:defaultParts,expectedUpdatedAt:editing.updatedAt})});
        setEditing(null);setNewCaseOpen(false);setParts({});
        addToast({type:'success',title:'Đã cập nhật cấu hình và kiểm tra tương thích'});
        void loadAll();return;
      }
      await apiRequest('/api/cases', {
        method: 'POST',
        body: JSON.stringify({
          customerId: caseForm.customerId || customers[0]?.id,
          title: caseForm.title,
          customerBudget: caseForm.budget,
          segment: caseForm.segment,
          configItems: defaultParts,
        }),
      });
      addToast({ type: 'success', title: 'Đã tạo hồ sơ tư vấn mới' });
      setNewCaseOpen(false);setParts({});
      void loadAll();
    } catch (err) {
      addToast({ type: 'error', title: 'Lỗi tạo hồ sơ', message: err instanceof Error ? err.message : '' });
    }
  };

  const handleCreateQuote = async () => {
    if (!quoteModalCase) return;
    try {
      const items=quoteModalCase.configItems.map(i=>({componentId:i.componentId,qty:i.qty}));
      await apiRequest('/api/quotations', {
        method: 'POST',
        body: JSON.stringify({
          caseId: quoteModalCase.id,
          expectedVersion:quoteVersion.current,
          items,
          discountAmount: quoteDiscount,
          serviceFee: quoteServiceFee,
        }),
      });
      addToast({ type: 'success', title: `Đã lập báo giá cho ${quoteModalCase.code}` });
      setQuoteModalCase(null);
      setActiveSubTab('quotations');
      void loadAll();
    } catch (err) {
      addToast({ type: 'error', title: 'Lỗi lập báo giá', message: err instanceof Error ? err.message : '' });
    }
  };

  const tabs = [
    { id: 'cases', label: `Hồ sơ & Kịch bản (${cases.length})` },
    { id: 'customers', label: `Khách hàng (${customers.length})` },
    { id: 'quotations', label: `Báo giá & PDF (${quotations.length})` },
    { id: 'orders', label: `Đơn hàng (${orders.length})` },
  ];

  const pageSize = 8;

  if (loading && cases.length === 0) {
    return (
      <div className="space-y-4">
        <SkeletonBlock className="h-12" />
        <SkeletonBlock className="h-72" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1 dark:border-navy-700 dark:bg-[#132136]">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setActiveSubTab(t.id);
                setPage(1);
              }}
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

        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setNewCustOpen(true)}>
            <UserPlus className="h-3.5 w-3.5" /> Thêm khách hàng
          </Button>
          <Button size="sm" onClick={() => setNewCaseOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Tạo hồ sơ mới
          </Button>
        </div>
      </div>

      {/* Cases & Scenarios */}
      {tab === 'cases' ? (
        <div className="space-y-4">
          {mode === 'SIMULATION' ? (
            <Card className="p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold">Chạy nhanh Kịch bản nghiệp vụ (Data-driven Simulation)</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <input
                      type="checkbox"
                      checked={autoOnScenario}
                      onChange={(e) => setAutoOnScenario(e.target.checked)}
                      className="accent-emerald-500"
                    />
                    Tự động duyệt &amp; hoàn tất mọi bước
                  </label>
                  <Button
                    size="sm"
                    disabled={autoRunning}
                    onClick={() => void handleAutoProcessAllCases(false)}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {autoRunning ? 'Đang tự xử lý…' : 'Tự động hoàn tất hồ sơ mở'}
                  </Button>
                  <Badge variant="cyan">{scenarios.length} kịch bản chuẩn &amp; ngoại lệ</Badge>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {scenarios.map((s) => (
                  <button
                    key={s.code}
                    onClick={() => void handleRunScenario(s.code)}
                    title={s.description}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium hover:border-[#2563EB] hover:text-[#2563EB] dark:border-navy-700 dark:bg-navy-900"
                  >
                    <Play className="h-3 w-3 text-[#2563EB]" />
                    <span>{s.code}: {s.name}</span>
                  </button>
                ))}
              </div>
            </Card>
          ) : null}

          <Card className="overflow-hidden">
            <div className="border-b border-slate-200 p-4 dark:border-navy-700">
              <SearchFilterBar search={search} onSearchChange={value=>{setSearch(value);setPage(1);}} placeholder="Tìm mã hồ sơ, tên khách, trạng thái..." />
            </div>

            {(() => {
              const filtered = cases.filter(
                (c) =>
                  c.code.toLowerCase().includes(search.toLowerCase()) ||
                  c.title.toLowerCase().includes(search.toLowerCase()) || getStageLabel(c.stage,c.qaPassed).toLowerCase().includes(search.toLowerCase()) ||
                  (c.customerName || '').toLowerCase().includes(search.toLowerCase()),
              );
              const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
              const slice = filtered.slice((page - 1) * pageSize, page * pageSize);

              if (filtered.length === 0) {
                return (
                  <div className="p-6">
                    <EmptyState title="Chưa có hồ sơ phù hợp" description="Hãy tạo hồ sơ mới hoặc chạy kịch bản mô phỏng." />
                  </div>
                );
              }

              return (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 dark:bg-navy-900/60 dark:text-slate-400">
                        <tr>
                          <th className="px-4 py-2.5">Mã</th>
                          <th className="px-4 py-2.5">Tiêu đề &amp; Khách hàng</th>
                          <th className="px-4 py-2.5">Ngân sách</th>
                          <th className="px-4 py-2.5">Tương thích</th>
                          <th className="px-4 py-2.5">Bước quy trình</th>
                          <th className="px-4 py-2.5">Phụ trách</th>
                          <th className="px-4 py-2.5 text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
                        {slice.map((c) => (
                          <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-navy-900/30">
                            <td className="whitespace-nowrap px-4 py-3 font-bold text-[#2563EB]">{c.code}</td>
                            <td className="px-4 py-3">
                              <div className="max-w-[230px] truncate font-semibold">{c.title}</div>
                              <div className="text-[11px] text-slate-500">{c.customerName}</div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 font-medium">{formatVnd(c.customerBudget)}</td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <Badge
                                variant={
                                  c.compatibilityStatus === 'PASS'
                                    ? 'success'
                                    : c.compatibilityStatus === 'FAIL'
                                      ? 'danger'
                                      : 'warning'
                                }
                              >
                                {c.compatibilityStatus}
                              </Badge>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <Badge variant="blue">{getStageLabel(c.stage,c.qaPassed)}</Badge>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">{c.assignedEmployeeName}</td>
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              <div className="inline-flex gap-1.5">
                                {getStageDef(c.stage).orderIndex<=5 && <Button size="sm" variant="outline" onClick={()=>{
                                  setEditing(c);setParts(Object.fromEntries(c.configItems.map(i=>[i.componentId,i.qty])));setNewCaseOpen(true);
                                }}>Cấu hình</Button>}
                                {c.stage==='QUOTATION_CREATED' || (c.stage==='PENDING_APPROVAL' && !quotations.some(q=>q.caseId===c.id && q.status!=='DRAFT' && q.status!=='REJECTED')) ?
                                  <Button size="sm" onClick={()=>{quoteVersion.current=Math.max(0,...quotations.filter(q=>q.caseId===c.id).map(q=>q.version));setQuoteModalCase(c);}}><FilePlus2 className="h-3.5 w-3.5"/> Lập báo giá</Button>
                                : c.stage==='PENDING_APPROVAL' ?
                                  <Button size="sm" onClick={()=>setActiveSubTab('quotations')}>Xem báo giá</Button>
                                : c.stage==='QA_TESTING' ? (c.qaPassed ?
                                  <Button size="sm" onClick={()=>setActiveSubTab('orders')}>Thu tiền</Button> :
                                  <Button size="sm" onClick={()=>openConfirm({title:'Xác nhận đạt QA',message:'Đã kiểm tra độ ổn định, nhiệt độ và cấu hình máy '+c.code+'?',
                                    onConfirm:async()=>{await apiRequest('/api/cases/'+c.id+'/qa',{method:'POST',body:JSON.stringify({passed:true})});void loadAll();}})}>Xác nhận QA</Button>)
                                : c.stage==='HANDOVER_COMPLETED' ?
                                  <Button size="sm" variant="outline" onClick={()=>openConfirm({title:'Tiếp nhận bảo hành',message:'Khách đã yêu cầu bảo hành cho '+c.code+'?',
                                    onConfirm:async()=>{await apiRequest('/api/cases/'+c.id+'/advance',{method:'POST',body:JSON.stringify({targetStage:'WARRANTY_RMA',expectedStage:c.stage})});void loadAll();}})}>Bảo hành</Button>
                                : c.stage==='WARRANTY_RMA' ?
                                  <Button size="sm" onClick={()=>openConfirm({title:'Hoàn tất bảo hành',message:'Xác nhận đã xử lý xong bảo hành và trả máy '+c.code+' cho khách?',
                                    onConfirm:async()=>{await apiRequest('/api/cases/'+c.id+'/advance',{method:'POST',body:JSON.stringify({targetStage:'HANDOVER_COMPLETED',expectedStage:c.stage,note:'Hoàn tất bảo hành & bàn giao lại máy ('+c.code+')'})});addToast({type:'success',title:'Đã hoàn tất bảo hành '+c.code});void loadAll();}})}>Hoàn tất BH</Button>
                                : getStageDef(c.stage).nextStage ?
                                  <Button size="sm" onClick={()=>void handleAdvance(c)}>
                                    {c.stage==='WAREHOUSE_STOCK_CHECK'?'Giữ hàng':getStageLabel(getStageDef(c.stage).nextStage!)} <ArrowRight className="h-3.5 w-3.5" />
                                  </Button> : null}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination page={page} totalPages={totalPages} totalItems={filtered.length} onPageChange={setPage} />
                </>
              );
            })()}
          </Card>
        </div>
      ) : null}

      {/* Customers */}
      {tab === 'customers' ? (
        <Card className="overflow-hidden">
          <div className="border-b border-slate-200 p-4 dark:border-navy-700">
            <SearchFilterBar search={search} onSearchChange={value=>{setSearch(value);setPage(1);}} placeholder="Tìm khách hàng, SĐT, nhu cầu..." />
          </div>
          {customers.length === 0 ? (
            <div className="p-6"><EmptyState title="Chưa có khách hàng" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 dark:bg-navy-900/60">
                  <tr>
                    <th className="px-4 py-2.5">Mã</th>
                    <th className="px-4 py-2.5">Khách hàng</th>
                    <th className="px-4 py-2.5">Liên hệ</th>
                    <th className="px-4 py-2.5">Nhu cầu</th>
                    <th className="px-4 py-2.5">Ngân sách</th>
                    <th className="px-4 py-2.5">Hạng</th>
                    <th className="px-4 py-2.5">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
                  {customers
                    .filter((c) => c.fullName.toLowerCase().includes(search.toLowerCase()) || c.phone.includes(search) || c.requirement.toLowerCase().includes(search.toLowerCase()) || c.code.toLowerCase().includes(search.toLowerCase()))
                    .map((c) => (
                      <tr key={c.id}>
                        <td className="px-4 py-3 font-bold text-[#2563EB]">{c.code}</td>
                        <td className="px-4 py-3 font-semibold">{c.fullName}</td>
                        <td className="px-4 py-3 text-slate-500">{c.phone}</td>
                        <td className="max-w-[260px] truncate px-4 py-3">{c.requirement}</td>
                        <td className="px-4 py-3 font-medium">{formatVnd(c.budget)}</td>
                        <td className="px-4 py-3"><Badge variant={c.tier === 'VIP' ? 'cyan' : 'neutral'}>{c.tier}</Badge></td>
                        <td className="px-4 py-3">
                          <Badge
                            variant={
                              c.status === 'COMPLETED'
                                ? 'success'
                                : c.status === 'WARRANTY' || c.status === 'WAITING'
                                  ? 'warning'
                                  : c.status === 'IN_CONSULTATION'
                                    ? 'blue'
                                    : 'neutral'
                            }
                          >
                            {c.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : null}

      {/* Quotations */}
      {tab === 'quotations' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            {quotations.length === 0 ? (
              <div className="p-6"><EmptyState title="Chưa có báo giá nào" /></div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 dark:bg-navy-900/60">
                  <tr>
                    <th className="px-4 py-2.5">Mã BG</th>
                    <th className="px-4 py-2.5">Khách hàng / Hồ sơ</th>
                    <th className="px-4 py-2.5">Tổng báo giá</th>
                    <th className="px-4 py-2.5">LN dự kiến</th>
                    <th className="px-4 py-2.5">Ngân sách</th>
                    <th className="px-4 py-2.5">Trạng thái</th>
                    <th className="px-4 py-2.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
                  {quotations.map((q) => (
                    <tr key={q.id}>
                      <td className="whitespace-nowrap px-4 py-3 font-bold text-[#2563EB]">
                        {q.code} <span className="text-[10px] text-slate-400">v{q.version}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold">{q.customerName}</div>
                        <div className="text-[11px] text-slate-500">Hồ sơ: {q.caseCode}</div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-bold">{formatVnd(q.totalAmount)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-[#16A34A] font-medium">{formatVnd(q.estimatedProfit)}</td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <Badge variant={q.withinBudget ? 'success' : 'warning'}>
                          {q.withinBudget ? 'Trong ngân sách' : 'Vượt ngân sách'}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <Badge variant={q.status === 'CONVERTED' || q.status === 'APPROVED' ? 'success' : 'warning'}>
                          {q.status}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => exportQuotationPdf(q)}>
                            <FileDown className="h-3.5 w-3.5" /> PDF
                          </Button>
                          {q.status === 'PENDING_APPROVAL' ? (
                            <Button
                              size="sm"
                              onClick={() =>
                                openConfirm({
                                  title: `Phê duyệt báo giá ${q.code}?`,
                                  message: `Xác nhận phê duyệt tổng giá trị ${formatVnd(q.totalAmount)} cho ${q.customerName}.`,
                                  onConfirm: async () => {
                                    await apiRequest(`/api/quotations/${q.id}/approve`, { method: 'POST' });
                                    addToast({ type: 'success', title: `Đã duyệt ${q.code}` });
                                    void loadAll();
                                  },
                                })
                              }
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Duyệt
                            </Button>
                          ) : null}
                          {q.status === 'APPROVED' || q.status === 'ISSUED' ? (
                            <Button
                              size="sm"
                              onClick={async () => {
                                try{await apiRequest(`/api/quotations/${q.id}/convert-order`,{method:'POST'});}
                                catch(error){addToast({type:'error',title:'Chưa tạo đơn',message:error instanceof Error?error.message:''});return;}
                                addToast({ type: 'success', title: `Đã chuyển ${q.code} thành đơn hàng` });
                                setActiveSubTab('orders');
                                void loadAll();
                              }}
                            >
                              <ShoppingBag className="h-3.5 w-3.5" /> Tạo đơn
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Card>
      ) : null}

      {/* Orders */}
      {tab === 'orders' ? (
        <Card className="overflow-hidden">
          {orders.length === 0 ? (
            <div className="p-6"><EmptyState title="Chưa có đơn hàng nào" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 dark:bg-navy-900/60">
                  <tr>
                    <th className="px-4 py-2.5">Mã đơn</th>
                    <th className="px-4 py-2.5">Khách hàng</th>
                    <th className="px-4 py-2.5">Tổng tiền</th>
                    <th className="px-4 py-2.5">Đã thanh toán</th>
                    <th className="px-4 py-2.5">Trạng thái TT</th>
                    <th className="px-4 py-2.5">Xử lý</th>
                    <th className="px-4 py-2.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td className="px-4 py-3 font-bold text-[#2563EB]">{o.code}</td>
                      <td className="px-4 py-3 font-semibold">{o.customerName}</td>
                      <td className="px-4 py-3 font-bold">{formatVnd(o.totalAmount)}</td>
                      <td className="px-4 py-3 text-[#16A34A]">{formatVnd(o.paidAmount)}</td>
                      <td className="px-4 py-3">
                        <Badge variant={o.paymentStatus === 'PAID' ? 'success' : 'warning'}>{o.paymentStatus}</Badge>
                      </td>
                      <td className="px-4 py-3"><Badge variant="blue">{o.fulfillmentStatus}</Badge></td>
                      <td className="px-4 py-3 text-right">
                        {o.fulfillmentStatus==='QA_TESTING' && o.paymentStatus!=='PAID' && cases.some(c=>c.id===o.caseId && c.qaPassed) &&
                          <Button size="sm" onClick={()=>openConfirm({title:'Xác nhận đã thu đủ tiền',message:'Ghi nhận khoản còn lại '+formatVnd(o.totalAmount-o.paidAmount)+' cho '+o.code+'?',
                            onConfirm:async()=>{await apiRequest('/api/orders/'+o.id+'/payment',{method:'POST',body:JSON.stringify({amount:o.totalAmount-o.paidAmount,expectedPaidAmount:o.paidAmount})});
                              addToast({type:'success',title:'Đã thu đủ tiền, có thể bàn giao'});void loadAll();}})}>Thu phần còn lại</Button>}
                        {o.fulfillmentStatus === 'CONFIRMED' && o.paidAmount===0 ? (
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() =>
                              openConfirm({
                                title: `Hủy đơn hàng ${o.code}?`,
                                message: 'Hủy đơn hàng sẽ giải phóng toàn bộ linh kiện đang giữ trong kho.',
                                variant: 'danger',
                                onConfirm: async () => {
                                  await apiRequest(`/api/orders/${o.id}/cancel`, { method: 'POST' });
                                  addToast({ type: 'warning', title: `Đã hủy đơn ${o.code}` });
                                  void loadAll();
                                },
                              })
                            }
                          >
                            <XCircle className="h-3.5 w-3.5" /> Hủy đơn
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : null}

      {/* New Customer Modal */}
      {newCustOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <Card className="w-full max-w-md p-5">
            <h3 className="text-base font-bold">Thêm khách hàng mới</h3>
            <form onSubmit={handleCreateCustomer} className="mt-4 space-y-3 text-xs">
              <input
                required
                placeholder="Họ tên khách hàng"
                value={custForm.fullName}
                onChange={(e) => setCustForm({ ...custForm, fullName: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-navy-700 dark:bg-navy-900"
              />
              <input
                required
                placeholder="Số điện thoại"
                value={custForm.phone}
                onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-navy-700 dark:bg-navy-900"
              />
              <input
                type="number"
                placeholder="Ngân sách (VNĐ)"
                value={custForm.budget}
                onChange={(e) => setCustForm({ ...custForm, budget: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-navy-700 dark:bg-navy-900"
              />
              <input
                placeholder="Nhu cầu sử dụng"
                value={custForm.requirement}
                onChange={(e) => setCustForm({ ...custForm, requirement: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-navy-700 dark:bg-navy-900"
              />
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setNewCustOpen(false)}>Đóng</Button>
                <Button type="submit" size="sm">Lưu khách hàng</Button>
              </div>
            </form>
          </Card>
        </div>
      ) : null}

      {/* New Case Modal */}
      {newCaseOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <Card className="w-full max-w-xl max-h-[90vh] overflow-y-auto p-5">
            <h3 className="text-base font-bold">{editing?'Cấu hình '+editing.code:'Tạo hồ sơ tư vấn PC mới'}</h3>
            <form onSubmit={handleCreateCase} className="mt-4 space-y-3 text-xs">
              {!editing && <>
              <select
                value={caseForm.customerId || customers[0]?.id || 0}
                onChange={(e) => setCaseForm({ ...caseForm, customerId: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-navy-700 dark:bg-navy-900"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.code} - {c.fullName}</option>
                ))}
              </select>
              <input
                required
                placeholder="Tiêu đề hồ sơ (VD: PC Gaming RTX 5060 Ti)"
                value={caseForm.title}
                onChange={(e) => setCaseForm({ ...caseForm, title: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-navy-700 dark:bg-navy-900"
              />
              <input
                type="number"
                value={caseForm.budget}
                onChange={(e) => setCaseForm({ ...caseForm, budget: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-navy-700 dark:bg-navy-900"
              />
              </>}
              <div className="flex justify-between font-semibold"><span>Linh kiện dự kiến</span><span>{formatVnd(components.reduce((sum,c)=>sum+(parts[c.id]||0)*c.sellPrice,0))}</span></div>
              <div className="max-h-[38vh] overflow-y-auto rounded-lg border border-slate-200 dark:border-navy-700">
                {[...components].sort((a,b)=>a.category.localeCompare(b.category)).map(c=>
                  <label key={c.id} className="flex items-center justify-between gap-2 border-b border-slate-400/20 px-3 py-2">
                    <span>{c.name}<small className="block text-slate-500">{c.category} · {formatVnd(c.sellPrice)} · Còn {c.stockQty-c.reservedQty}</small></span>
                    <input aria-label={'Số lượng '+c.name} type="number" min="0" max={Math.max(0,c.stockQty-c.reservedQty)} step="1"
                      value={parts[c.id]||''} placeholder="0" onChange={e=>setParts({...parts,[c.id]:Number(e.target.value)})}
                      className="w-16 rounded border bg-transparent p-1.5 text-right"/>
                  </label>)}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => {setNewCaseOpen(false);setEditing(null);setParts({});}}>Hủy</Button>
                <Button type="submit" size="sm">{editing?'Lưu cấu hình':'Tạo hồ sơ'}</Button>
              </div>
            </form>
          </Card>
        </div>
      ) : null}

      {/* Create Quotation Modal */}
      {quoteModalCase ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <Card className="w-full max-w-md p-5">
            <h3 className="text-base font-bold">Lập báo giá cho {quoteModalCase.code}</h3>
            <p className="mt-1 text-xs text-slate-500">{quoteModalCase.title}</p>
            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold">Chiết khấu (VNĐ)</label>
                <input
                  type="number"
                  value={quoteDiscount}
                  onChange={(e) => setQuoteDiscount(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-navy-700 dark:bg-navy-900"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Phí lắp ráp &amp; kiểm thử (VNĐ)</label>
                <input
                  type="number"
                  value={quoteServiceFee}
                  onChange={(e) => setQuoteServiceFee(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-navy-700 dark:bg-navy-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" size="sm" onClick={() => setQuoteModalCase(null)}>Đóng</Button>
                <Button size="sm" onClick={() => void handleCreateQuote()}>Tạo báo giá v+1</Button>
              </div>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
