import {useAuthStore} from '@/stores/useAuthStore';
import {hasPermission} from '@shared/rbac';
import React from 'react';
import { CheckCircle2, CreditCard, DollarSign, TrendingUp } from 'lucide-react';
import { apiRequest } from '@/api/client';
import { useAppStore } from '@/stores/useAppStore';
import { useErpStore } from '@/stores/useErpStore';
import { Badge, Button, Card, EmptyState } from '@/components/ui';
import { AreaTrendChart } from '@/components/charts/SvgCharts';
import type { OrderRecord } from '@shared/types';

const formatVnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} đ`;

export function FinanceSection() {
  const { mode, activeSubTab, setActiveSubTab, addToast, openConfirm } = useAppStore();
  const { overview, refreshTick } = useErpStore();
  const [orders, setOrders] = React.useState<OrderRecord[]>([]);
  const [amounts,setAmounts]=React.useState<Record<number,string>>({});
  const canCollect=useAuthStore(s=>!!s.user && hasPermission(s.user.role,'orders:payment'));
  const tab = activeSubTab || 'pnl';

  const revision=React.useRef(0);
  const loadOrders = React.useCallback(async () => {
    const current=++revision.current;
    try {
      const res = await apiRequest<{ orders: OrderRecord[] }>('/api/orders');
      if(current!==revision.current)return;
      setOrders(res.orders.filter(o=>o.fulfillmentStatus!=='CANCELLED'));
    } catch {
      if(current===revision.current)setOrders([]);
    }
  }, []);

  React.useEffect(()=>{setOrders([]);setAmounts({});},[mode]);
  React.useEffect(() => {
    void loadOrders();
  }, [loadOrders, mode, refreshTick]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1 dark:border-navy-700 dark:bg-[#132136]">
        {[
          { id: 'pnl', label: 'Doanh thu, Chi phí & Lợi nhuận' },
          { id: 'payments', label: `Theo dõi thanh toán (${orders.length})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveSubTab(t.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === t.id ? 'bg-[#2563EB] text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'pnl' && overview ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card className="p-4">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <DollarSign className="h-4 w-4 text-[#2563EB]" /> Đã thu từ đơn hàng
              </div>
              <div className="mt-2 text-2xl font-bold text-[#17263B] dark:text-white">
                {formatVnd(overview.kpis.revenue)}
              </div>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <CreditCard className="h-4 w-4 text-[#D97706]" /> Giá vốn linh kiện đã phân bổ
              </div>
              <div className="mt-2 text-2xl font-bold text-[#D97706]">
                {formatVnd(overview.kpis.cost)}
              </div>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <TrendingUp className="h-4 w-4 text-[#16A34A]" /> Lãi gộp ước tính
              </div>
              <div className="mt-2 text-2xl font-bold text-[#16A34A]">
                {formatVnd(overview.kpis.profit)}
              </div>
            </Card>
          </div>
          <Card className="space-y-2 p-4 text-sm">
            <p>Hôm nay đã thu <b>{formatVnd(overview.kpis.receivedToday)}</b> · Tổng còn phải thu <b>{formatVnd(overview.kpis.outstanding)}</b></p>
            <p className="text-xs text-slate-500">Giá vốn và thuế được phân bổ theo tỷ lệ đã thu trên từng đơn. Lãi gộp chưa trừ lương và chi phí vận hành.</p>
            {overview.kpis.undated>0 && <p className="text-xs text-amber-700">{formatVnd(overview.kpis.undated)} đã thu trước khi có nhật ký thu tiền. Số này chỉ nằm trong tổng lũy kế.</p>}
          </Card>
          {overview.mode===mode && overview.kpis.payrollPaid && <Card className="grid gap-3 p-4 sm:grid-cols-2">
            <div><p className="text-xs font-medium text-slate-500">Lương thực nhận đã chi · {overview.kpis.payrollPaid.periods} kỳ</p>
              <p className="mt-1 text-xl font-bold text-amber-600">{formatVnd(overview.kpis.payrollPaid.total)}</p>
              <p className="text-xs text-slate-500">Kỳ gần nhất {overview.kpis.payrollPaid.latest??'—'}</p></div>
            <div><p className="text-xs font-medium text-slate-500">Lãi gộp trừ lương đã chi · lũy kế</p>
              <p className="mt-1 text-xl font-bold">{formatVnd(overview.kpis.profit-overview.kpis.payrollPaid.total)}</p>
              <p className="text-xs text-slate-500">Chưa trừ các chi phí vận hành khác.</p></div>
          </Card>}
          <Card className="p-5">
            <h3 className="mb-3 text-base font-bold">Biểu đồ Thực thu 7 ngày ({overview.mode})</h3>
            <AreaTrendChart data={overview.revenueSeries} />
          </Card>
        </div>
      ) : null}

      {tab === 'payments' ? (
        <Card className="overflow-hidden">
          {orders.length === 0 ? (
            <div className="p-6"><EmptyState title="Chưa có đơn hàng cần thanh toán" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 dark:bg-navy-900/60">
                  <tr>
                    <th className="px-4 py-2.5">Mã đơn</th>
                    <th className="px-4 py-2.5">Khách hàng</th>
                    <th className="px-4 py-2.5">Tổng giá trị</th>
                    <th className="px-4 py-2.5">Đã thu</th>
                    <th className="px-4 py-2.5">Còn lại</th>
                    <th className="px-4 py-2.5">Trạng thái</th>
                    <th className="px-4 py-2.5 text-right">Ghi nhận thu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
                  {orders.map((o) => {
                    const remaining = Math.max(0, o.totalAmount - o.paidAmount);
                    const value=amounts[o.id]??'';
                    const amount=value===''?remaining:Number(value);
                    return (
                      <tr key={o.id}>
                        <td className="px-4 py-3 font-bold text-[#2563EB]">{o.code}<div className="text-xs font-normal text-slate-500">{o.salesOwner?'Chốt đơn · '+o.salesOwner:'Chưa xác định người chốt'}</div></td>
                        <td className="px-4 py-3 font-semibold">{o.customerName}</td>
                        <td className="px-4 py-3 font-semibold">{formatVnd(o.totalAmount)}</td>
                        <td className="px-4 py-3 text-[#16A34A]">{formatVnd(o.paidAmount)}</td>
                        <td className="px-4 py-3 font-medium text-[#D97706]">{formatVnd(remaining)}</td>
                        <td className="px-4 py-3">
                          <Badge variant={o.paymentStatus === 'PAID' ? 'success' : 'warning'}>{o.paymentStatus}</Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {remaining > 0 && !o.readyToCollect ? <span className="text-xs text-slate-500">Chờ QA</span> : remaining>0 && !canCollect ? <span>Chờ kế toán</span> : remaining > 0 ? (
                            <div className="flex items-center justify-end gap-2">
                            <input aria-label={'Số tiền đã thu '+o.code} type="number" className="w-32 rounded-lg border bg-transparent p-2"
                              placeholder="Thu đủ" min={1} max={remaining} value={value} onChange={e=>setAmounts({...amounts,[o.id]:e.target.value})}/>
                            <Button disabled={!Number.isSafeInteger(amount)||amount<1||amount>remaining}
                              size="sm"
                              onClick={() =>
                                openConfirm({
                                  title: `Xác nhận khoản thu ${o.code}?`,
                                  message: `Ghi nhận đã thu ${formatVnd(amount)} cho ${o.code}. Còn phải thu ${formatVnd(remaining-amount)}.`,
                                  onConfirm: async () => {
                                    await apiRequest(`/api/orders/${o.id}/payment`, {
                                      method: 'POST',
                                      body: JSON.stringify({ amount, expectedPaidAmount:o.paidAmount }),
                                    });
                                    addToast({ type: 'success', title: `Đã ghi nhận thanh toán ${o.code}` });
                                    setAmounts(a=>({...a,[o.id]:''}));
                                    void loadOrders();
                                  },
                                })
                              }
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> {amount===remaining?'Thu đủ':'Ghi thu'}
                            </Button></div>
                          ) : (
                            <span className="text-[11px] text-[#16A34A]">Đã tất toán</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : null}
    </div>
  );
}
