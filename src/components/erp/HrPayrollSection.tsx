import React from 'react';
import {
  Calculator,
  CheckCircle2,
  Clock,
  Edit3,
  FileDown,
  FileSpreadsheet,
  Lock,
  RefreshCw,
  Users,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '@/api/client';
import { useAppStore } from '@/stores/useAppStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useErpStore } from '@/stores/useErpStore';
import { Badge, Button, Card, EmptyState, Pagination, SearchFilterBar, SkeletonBlock } from '@/components/ui';
import { exportPayrollExcelCsv, exportPayslipPdf } from '@/utils/exporters';
import { hasPermission } from '@shared/rbac';
import type {
  AttendanceRecord,
  DailyAttendanceLog,
  Employee,
  PayrollRecord,
  SalaryAdjustmentRecord,
} from '@shared/types';

const formatVnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} đ`;

type PayCycle={enabled:boolean;notify:boolean;revision:number;error:string|null;closed:boolean;
  delivery:string|null;target:string;latest:string|null;payDate:string;cutoff:string;offline:boolean;recipient:{id:string;label:string}|null};
const deliveryLabel:Record<string,string>={QUEUED:'Chờ gửi',SENDING:'Đang kiểm tra kết quả',SENT:'Zalo đã xác nhận',
  UNCONFIRMED:'Chưa xác nhận được, không tự gửi lại',OFF:'Tắt gửi',CANCELLED:'Đã hủy gửi'};

export function HrPayrollSection() {
  const { mode, activeSubTab, setActiveSubTab, addToast, openConfirm } = useAppStore();
  const user = useAuthStore((s) => s.user);
  const refreshTick = useErpStore((s) => s.refreshTick);
  const workingTime = useErpStore((s) => s.workingTime);

  const tab = activeSubTab || 'employees';
  const defaultMonth = workingTime?.clock.monthKey || new Date().toISOString().slice(0, 7);
  const [month, setMonth] = React.useState(defaultMonth);
  React.useEffect(()=>{setMonth(defaultMonth);setVoucherCode('');},[defaultMonth]);

  const [loading, setLoading] = React.useState(true);
  const [employees, setEmployees] = React.useState<Employee[]>([]);
  const [attendance, setAttendance] = React.useState<AttendanceRecord[]>([]);
  const today=workingTime?.clock.dateKey || new Date().toISOString().slice(0,10);
  const [pickedDate,setPickedDate]=React.useState('');
  const workDate=pickedDate.startsWith(month+'-') ? pickedDate : today.startsWith(month+'-') ? today : month+'-01';
  const [absence,setAbsence]=React.useState('');
  const [clockCode,setClockCode]=React.useState('');
  const [savingClock,setSavingClock]=React.useState(false);
  const [dailyLogs, setDailyLogs] = React.useState<DailyAttendanceLog[]>([]);
  const [adjustments, setAdjustments] = React.useState<SalaryAdjustmentRecord[]>([]);
  const [needsAttendance,setNeedsAttendance]=React.useState(false);
  const [needsPayroll,setNeedsPayroll]=React.useState(false);
  const [cycle,setCycle]=React.useState<PayCycle>();
  const [payroll, setPayroll] = React.useState<PayrollRecord[]>([]);
  const [voucherCode, setVoucherCode] = React.useState('');
  const [adjustTarget, setAdjustTarget] = React.useState<{
    employeeCode: string;
    fullName: string;
    newBaseSalary: string;
    newAllowance: string;
    reason: string;
  } | null>(null);
  const filterCode=useAppStore(s=>s.filterCode);
  const [search,setSearch]=React.useState(filterCode);
  React.useEffect(()=>{setSearch(filterCode);setPage(1);},[filterCode,activeSubTab]);
  const [page, setPage] = React.useState(1);

  const canReadAllPayroll = user ? hasPermission(user.role, 'payroll:read_all') : false;
  const canReadAllHr = user ? hasPermission(user.role, 'hr:read_all') : false;
  const canWriteHr = canReadAllHr;
  const canCalculate = user ? hasPermission(user.role, 'payroll:calculate') : false;
  const canApprove = user ? hasPermission(user.role, 'payroll:approve') : false;

  const revision=React.useRef(0);
  const loadAll = React.useCallback(async () => {
    const request=++revision.current;
    setLoading(true);
    try {
      const [eRes, pRes] = await Promise.all([
        apiRequest<{ employees: Employee[] }>('/api/employees'),
        apiRequest<{ records: PayrollRecord[];cycle?:PayCycle;needsAttendance:boolean;needsPayroll:boolean }>(`/api/payroll?month=${month}`),
      ]);
      if(request!==revision.current)return;
      setEmployees(eRes.employees);
      setCycle(pRes.cycle);
      setPayroll(pRes.records);
      setNeedsAttendance(pRes.needsAttendance);
      setNeedsPayroll(pRes.needsPayroll);

      if (canReadAllHr) {
        const [aRes, dRes] = await Promise.all([
          apiRequest<{ records: AttendanceRecord[] }>(`/api/attendance?month=${month}`),
          apiRequest<{ records: DailyAttendanceLog[] }>(`/api/attendance/daily?date=${workDate}`),
        ]);
      if(request!==revision.current)return;
        setAttendance(aRes.records);
        setDailyLogs(dRes.records);
      }

      if (canReadAllPayroll) {
        const adjRes = await apiRequest<{ adjustments: SalaryAdjustmentRecord[] }>('/api/payroll/adjustments');
        if(request!==revision.current)return;
        setAdjustments(adjRes.adjustments);
      }
    } catch (err) {
      if(request!==revision.current)return;
      addToast({
        type: 'error',
        title: 'Lỗi tải Nhân sự & Tiền lương',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      if(request===revision.current)setLoading(false);
    }
  }, [addToast, month, canReadAllHr, canReadAllPayroll, workDate]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll, mode, refreshTick]);

  React.useEffect(()=>{setVoucherCode('');setClockCode('');setDailyLogs([]);},[month,mode,workDate]);
  const currentLog=dailyLogs.find(d=>d.employeeCode===clockCode && d.workDate===workDate);
  React.useEffect(()=>setAbsence(currentLog?.status==='ON_LEAVE'||currentLog?.status==='ABSENT'?currentLog.status:''),[clockCode,workDate,currentLog?.status]);
  const saveClock=async(event:React.FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    if(savingClock||!clockCode||mode!=='LIVE')return;
    const data=new FormData(event.currentTarget);
    setSavingClock(true);
    try{
      await apiRequest('/api/attendance/clock',{method:'POST',body:JSON.stringify({
        employeeCode:clockCode,workDate,status:absence||undefined,checkInTime:data.get('checkInTime')||undefined,
        checkOutTime:data.get('checkOutTime')||undefined,overtimeHours:Number(data.get('overtimeHours')),
      })});
      addToast({type:'success',title:'Đã ghi công '+clockCode+' ngày '+workDate,message:'Tổng hợp lại công tháng trước khi tính lương.'});
      setClockCode('');
      await loadAll();
    }catch(error){
      addToast({type:'error',title:'Chưa ghi được ngày công',message:error instanceof Error?error.message:''});
    }finally{setSavingClock(false);}
  };
  const currentRows=payroll.every(p=>p.month===month);
  const isPeriodPaid = currentRows && payroll.length > 0 && payroll.every((p) => p.status === 'PAID');
  const isPeriodApproved = currentRows && payroll.length > 0 && payroll.every((p) => p.status === 'APPROVED');

  const handleSynthesizeAttendance = async () => {
    try {
      const res = await apiRequest<{ synthesized: number }>('/api/attendance/synthesize', {
        method: 'POST',
        body: JSON.stringify({ month }),
      });
      addToast({
        type: 'success',
        title: `Đã tổng hợp ngày công kỳ ${month}`,
        message: `Bảng công có ${res.synthesized} nhân viên. Các dòng nhập tay được giữ nguyên.`,
      });
      void loadAll();
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Không thể tổng hợp ngày công',
        message: err instanceof Error ? err.message : '',
      });
    }
  };

  const handleCalculate = async () => {
    try {
      await apiRequest('/api/payroll/calculate', { method: 'POST', body: JSON.stringify({ month }) });
      addToast({
        type: 'success',
        title: `Kế toán đã tính bảng lương kỳ ${month}`,
        message: 'Đã tách riêng hoa hồng đúng tháng và chuyển chờ Giám đốc phê duyệt.',
      });
      void loadAll();
    } catch (err) {
      addToast({ type: 'error', title: 'Không thể tính lương', message: err instanceof Error ? err.message : '' });
    }
  };

  const setPolicy=(enabled:boolean,notify:boolean)=>{
    if(!cycle)return;
    const recipient=notify?cycle.recipient:null;
    if(notify&&!recipient)return;
    openConfirm({
      title:enabled?'Bật lịch lương tự động trong Simulation?':'Lưu tùy chọn phát lương thủ công?',
      message:(enabled?'Bắt đầu từ kỳ '+cycle.target+'. Tự tổng hợp công, tính, duyệt và khóa kỳ khi đến lịch. Tua đồng hồ cũng có thể kích hoạt lịch. ':'Chỉ phát khi bạn thao tác. ')+
        (recipient?'Mỗi kỳ đã trả sẽ báo số nhân viên và kỳ lương cho '+recipient.label+' qua Zalo. Không gửi số tiền cá nhân.':'Không gửi thông báo lương tự động qua Zalo.'),
      onConfirm:async()=>{
        if(useAppStore.getState().mode!=='SIMULATION')return;
        try{
          await apiRequest('/api/payroll/policy',{method:'POST',body:JSON.stringify({enabled,revision:cycle.revision,recipient:recipient?.id??null})});
          addToast({type:'success',title:'Đã cập nhật lịch lương',message:enabled?'Đang theo dõi đồng hồ văn phòng.':'Phát lương thủ công.'});
        }catch(e){addToast({type:'error',title:'Không thể lưu lịch',message:e instanceof Error?e.message:''});}
        void loadAll();
      }
    });
  };

  const handleApprove = () => {
    openConfirm({
      title: `Giám đốc phê duyệt bảng lương kỳ ${month}?`,
      message:
        'Sau khi Giám đốc Lưu Hoàng Thái phê duyệt, Kế toán mới được phép xác nhận chi trả (hệ thống không tự động chuyển khoản ngân hàng thật).',
      onConfirm: async () => {
        try {
          await apiRequest('/api/payroll/approve', { method: 'POST', body: JSON.stringify({ month }) });
          addToast({ type: 'success', title: `Đã phê duyệt bảng lương ${month}` });
          void loadAll();
        } catch (err) {
          addToast({ type: 'error', title: 'Không thể phê duyệt', message: err instanceof Error ? err.message : '' });
        }
      },
    });
  };

  const handleMarkPaid = () => {
    if (mode === 'LIVE' && voucherCode.trim().length < 3) {
      addToast({
        type: 'warning',
        title: 'Thiếu mã chứng từ chi trả (LIVE)',
        message: 'Trong môi trường LIVE, bắt buộc nhập mã ủy nhiệm chi / phiếu chi thực tế (VD: UNC-202612-01).',
      });
      return;
    }

    openConfirm({
      title: `Xác nhận chi trả lương kỳ ${month} (${mode})?`,
      message:
        mode === 'LIVE'
          ? `Ghi nhận chứng từ chi lương thực tế "${voucherCode.trim()}" và khóa vĩnh viễn bảng lương kỳ ${month}. Hệ thống không giả lập chuyển khoản ngân hàng.`
          : `Phát lương kỳ ${month} cho ${payroll.length} nhân viên với tổng ${formatVnd(totalPayrollNet)} trong Simulation. Kỳ này sẽ bị khóa, kể cả khi tháng chưa kết thúc.`,
      onConfirm: async () => {
        try {
          await apiRequest('/api/payroll/mark-paid', {
            method: 'POST',
            body: JSON.stringify({ month, voucherCode: voucherCode.trim() || undefined }),
          });
          addToast({
            type: 'success',
            title: mode === 'LIVE' ? `Đã ghi nhận chứng từ chi lương ${month}` : `Đã mô phỏng phát lương ${month}`,
          });
          setVoucherCode('');
          void loadAll();
        } catch (err) {
          addToast({ type: 'error', title: 'Không thể chi lương', message: err instanceof Error ? err.message : '' });
        }
      },
    });
  };

  const handleSaveSalaryAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    try {
      await apiRequest('/api/payroll/adjust', {
        method: 'POST',
        body: JSON.stringify({
          employeeCode: adjustTarget.employeeCode,
          newBaseSalary: Number(adjustTarget.newBaseSalary),
          newAllowance: Number(adjustTarget.newAllowance),
          reason: adjustTarget.reason,
        }),
      });
      addToast({
        type: 'success',
        title: `Đã điều chỉnh mức lương ${adjustTarget.employeeCode}`,
        message: 'Lịch sử điều chỉnh lương đã được lưu kiểm toán.',
      });
      setAdjustTarget(null);
      void loadAll();
    } catch (err) {
      addToast({ type: 'error', title: 'Lỗi điều chỉnh lương', message: err instanceof Error ? err.message : '' });
    }
  };

  const tabs = [
    { id: 'employees', label: `30 Hồ sơ nhân sự (${employees.length})` },
    ...(canReadAllHr ? [{ id: 'attendance', label: `Chấm công (${attendance.length})` }] : []),
    { id: 'payroll', label: `Quy trình Lương & Phiếu lương (${payroll.length})` },
    ...(canReadAllPayroll ? [{ id: 'adjustments', label: `Lịch sử điều chỉnh (${adjustments.length})` }] : []),
  ];

  const totalPayrollNet = payroll.reduce((s, r) => s + r.netSalary, 0);

  if (loading && employees.length === 0) {
    return (
      <div className="space-y-4">
        <SkeletonBlock className="h-12" />
        <SkeletonBlock className="h-72" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1 dark:border-navy-700 dark:bg-[#132136]">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setActiveSubTab(t.id);
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                tab === t.id ? 'bg-[#2563EB] text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold dark:border-navy-700 dark:bg-navy-900">
            <span>Kỳ lương:</span>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value || defaultMonth)}
              className="bg-transparent text-xs font-bold text-[#2563EB] focus:outline-none"
            />
          </label>
          <Badge variant="blue">
            <Users className="h-3 w-3" /> {employees.length} nhân sự
          </Badge>
          {canReadAllPayroll ? (
            <Badge variant="success">
              <Wallet className="h-3 w-3" /> Quỹ lương: {formatVnd(totalPayrollNet)}
            </Badge>
          ) : (
            <Badge variant="neutral">
              <Lock className="h-3 w-3" /> Phiếu lương cá nhân
            </Badge>
          )}
        </div>
      </div>

      {adjustTarget ? (
        <Card className="border-blue-400/50 bg-blue-50/40 p-4 dark:bg-blue-950/25">
          <form onSubmit={handleSaveSalaryAdjustment} className="space-y-3 text-xs">
            <div className="font-bold text-[#2563EB]">
              Điều chỉnh mức lương: {adjustTarget.employeeCode} — {adjustTarget.fullName}
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <label className="mb-1 block font-semibold">Lương cơ bản mới (VNĐ)</label>
                <input
                  type="number"
                  required
                  min={1000000}
                  value={adjustTarget.newBaseSalary}
                  onChange={(e) => setAdjustTarget({ ...adjustTarget, newBaseSalary: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 dark:border-navy-700 dark:bg-navy-900"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Phụ cấp mới (VNĐ)</label>
                <input
                  type="number"
                  required
                  min={0}
                  value={adjustTarget.newAllowance}
                  onChange={(e) => setAdjustTarget({ ...adjustTarget, newAllowance: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 dark:border-navy-700 dark:bg-navy-900"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Lý do quyết định điều chỉnh</label>
                <input
                  type="text"
                  required
                  placeholder="VD: Thăng bậc KPI Quý 4..."
                  value={adjustTarget.reason}
                  onChange={(e) => setAdjustTarget({ ...adjustTarget, reason: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 dark:border-navy-700 dark:bg-navy-900"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <Button type="submit" size="sm">
                Lưu quyết định điều chỉnh
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setAdjustTarget(null)}>
                Đóng
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {tab === 'employees' ? (
        <Card className="overflow-hidden">
          <div className="border-b border-slate-200 p-4 dark:border-navy-700">
            <SearchFilterBar
              search={search}
              onSearchChange={value=>{setSearch(value);setPage(1);}}
              placeholder="Tìm mã NV, họ tên, chức vụ, phòng ban..."
            />
          </div>
          {(() => {
            const filtered = employees.filter(
              (e) =>
                e.fullName.toLowerCase().includes(search.toLowerCase()) ||
                e.code.toLowerCase().includes(search.toLowerCase()) ||
                e.roleTitle.toLowerCase().includes(search.toLowerCase()) ||
                (e.departmentName || '').toLowerCase().includes(search.toLowerCase()),
            );
            const pageSize = 10;
            const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
            const slice = filtered.slice((page - 1) * pageSize, page * pageSize);

            return (
              <>
                <div className="max-h-[32rem] overflow-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 dark:bg-navy-900/60">
                      <tr>
                        <th className="px-4 py-2.5">Mã NV</th>
                        <th className="px-4 py-2.5">Họ tên</th>
                        <th className="px-4 py-2.5">Chức vụ &amp; Phòng ban</th>
                        <th className="px-4 py-2.5">KPI</th>
                        <th className="px-4 py-2.5">Lương cơ bản</th>
                        <th className="px-4 py-2.5">Nhiệm vụ hiện tại</th>
                        {canApprove && canReadAllPayroll ? <th className="px-4 py-2.5 text-right">Điều chỉnh</th> : null}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
                      {slice.map((e) => (
                        <tr key={e.id}>
                          <td className="whitespace-nowrap px-4 py-3 font-bold text-[#2563EB]">{e.code}</td>
                          <td className="whitespace-nowrap px-4 py-3 font-semibold">
                            {e.fullName} ({e.gender})
                          </td>
                          <td className="px-4 py-3">
                            <div>{e.roleTitle}</div>
                            <div className="text-[11px] text-slate-500">{e.departmentName}</div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <Badge variant={e.kpiScore >= 90 ? 'success' : 'blue'}>{e.kpiScore}/100</Badge>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-medium">
                            {e.baseSalary > 0 ? formatVnd(e.baseSalary) : 'Bảo mật RBAC'}
                          </td>
                          <td className="max-w-[240px] truncate px-4 py-3 text-slate-500" title={e.currentTask}>
                            {e.currentTask}
                          </td>
                          {canApprove && canReadAllPayroll ? (
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setAdjustTarget({
                                    employeeCode: e.code,
                                    fullName: e.fullName,
                                    newBaseSalary: String(e.baseSalary),
                                    newAllowance: String(e.allowance),
                                    reason: '',
                                  })
                                }
                              >
                                <Edit3 className="h-3.5 w-3.5" /> Điều chỉnh
                              </Button>
                            </td>
                          ) : null}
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
      ) : null}

      {tab === 'attendance' && canReadAllHr ? (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-1.5 font-bold text-[#17263B] dark:text-white">
                <Clock className="h-4 w-4 text-[#2563EB]" />
                <span>Chấm công ngày {workDate} và tổng hợp tháng {month}</span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Hệ thống không tự mặc định đủ 26 ngày công khi thiếu dữ liệu thật. Nhân sự tổng hợp từ nhật ký check-in/out trước khi Kế toán tính lương.
              </p>
            </div>
            {canWriteHr ? (
              <Button size="sm" disabled={isPeriodPaid} onClick={() => void handleSynthesizeAttendance()}>
                <RefreshCw className="h-3.5 w-3.5" /> Nhân sự Tổng hợp công kỳ {month}
              </Button>
            ) : null}
          </Card>

          {mode==='LIVE' && canWriteHr && (
            <Card className="space-y-3 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>{isPeriodPaid?'Kỳ đã thanh toán · Chỉ xem':'Ghi nhận giờ làm việc'}</strong>
                <label>Ngày làm việc <input type="date" className="rounded border bg-transparent px-2 py-1"
                  value={workDate} max={today} onChange={e=>{
                    const d=e.target.value;
                    if(d && d<=today){setPickedDate(d);setMonth(d.slice(0,7));}
                  }}/></label>
              </div>
              {!isPeriodPaid && <form className="flex flex-wrap items-end gap-3" onSubmit={saveClock}
                key={[workDate,clockCode,currentLog?.checkInTime,currentLog?.checkOutTime,currentLog?.overtimeHours].join('/')}>
                <label className="grid gap-1">Nhân viên
                  <select required value={clockCode} className="rounded border bg-white p-2 dark:bg-navy-900" onChange={e=>setClockCode(e.target.value)}>
                    <option value="">Chọn nhân viên</option>
                    {employees.map(e=><option key={e.code} value={e.code}>{e.code} · {e.fullName}</option>)}
                  </select>
                </label>
                <label className="grid gap-1">Loại công
                  <select className="rounded border bg-white p-2 dark:bg-navy-900" value={absence} onChange={e=>setAbsence(e.target.value)}>
                    <option value="">Đi làm</option><option value="ON_LEAVE">Nghỉ phép</option><option value="ABSENT">Vắng mặt</option>
                  </select>
                </label>
                {!absence && <><label className="grid gap-1">Giờ vào
                  <input required type="time" name="checkInTime" defaultValue={currentLog?.checkInTime||''} className="rounded border bg-transparent p-2"/>
                </label>
                <label className="grid gap-1">Giờ ra
                  <input type="time" name="checkOutTime" required={!!currentLog?.checkOutTime} defaultValue={currentLog?.checkOutTime||''} className="rounded border bg-transparent p-2"/>
                </label>
                <label className="grid gap-1">Giờ làm thêm
                  <input required type="number" name="overtimeHours" min="0" max="24" step="any" defaultValue={currentLog?.overtimeHours??0} className="w-24 rounded border bg-transparent p-2"/>
                </label>
                </>}
                <Button size="sm" type="submit" disabled={!clockCode||savingClock||loading||workDate>today}>
                  {savingClock?'Đang lưu…':currentLog?'Cập nhật công':'Ghi công'}
                </Button>
              </form>}
            </Card>
          )}
          {mode==='LIVE' && !dailyLogs.length && <p className="px-2 text-sm text-slate-600 dark:text-slate-300">Chưa có nhật ký ngày {workDate}. Chỉ tính lương từ ngày công đã ghi nhận.</p>}
          {dailyLogs.length > 0 ? (
            <Card className="overflow-hidden">
              <div className="border-b border-slate-200 px-4 py-2.5 text-xs font-bold dark:border-navy-700">
                Nhật ký Check-in / Đi muộn trong ngày ({dailyLogs.length} bản ghi)
              </div>
              <div className="max-h-[32rem] overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 dark:bg-navy-900/60">
                    <tr>
                      <th className="px-4 py-2">Mã NV</th>
                      <th className="px-4 py-2">Họ tên</th>
                      <th className="px-4 py-2">Giờ vào</th>
                      <th className="px-4 py-2">Giờ ra</th>
                      <th className="px-4 py-2">Đi muộn</th>
                      <th className="px-4 py-2">Về sớm</th><th className="px-4 py-2">Tăng ca</th><th className="px-4 py-2">Nguồn</th>
                      <th className="px-4 py-2">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
                    {dailyLogs.map((d) => (
                      <tr key={d.id}>
                        <td className="px-4 py-2 font-bold text-[#2563EB]">{d.employeeCode}</td>
                        <td className="px-4 py-2 font-medium">{d.employeeName || d.employeeCode}</td>
                        <td className="px-4 py-2 font-mono">{d.checkInTime || '--:--'}</td>
                        <td className="px-4 py-2 font-mono">{d.checkOutTime || '--:--'}</td>
                        <td className="px-4 py-2">{!d.checkInTime?'—':d.lateMinutes > 0 ? `${d.lateMinutes} phút` : 'Đúng giờ'}</td>
                        <td className="px-4 py-2">{d.earlyLeaveMinutes?d.earlyLeaveMinutes+' phút':'—'}</td>
                        <td className="px-4 py-2">{d.overtimeHours?d.overtimeHours+' giờ':'—'}</td>
                        <td className="px-4 py-2">{d.source==='AUTO_CLOCK'?'Tự động':'Nhập trực tiếp'}</td>
                        <td className="px-4 py-2">
                          <Badge variant={d.status === 'LATE' ? 'warning' : d.status === 'ABSENT' ? 'danger' : 'success'}>
                            {d.status==='ABSENT'?'Vắng mặt':d.status==='ON_LEAVE'?'Nghỉ phép':d.status==='LATE'?'Đi muộn':d.status==='OVERTIME'?'Tăng ca':'Có mặt'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : null}

          <Card className="overflow-hidden">
            <div className="border-b border-slate-200 px-4 py-2.5 text-xs font-bold dark:border-navy-700">
              Bảng tổng hợp ngày công kỳ {month} ({attendance.length} nhân sự)
            </div>
            {attendance.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title={`Chưa có dữ liệu chấm công kỳ ${month}`}
                  description="Nhấn 'Nhân sự Tổng hợp công' hoặc cập nhật chấm công thực tế trước khi tính lương."
                />
              </div>
            ) : (
              <div className="max-h-[32rem] overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 dark:bg-navy-900/60">
                    <tr>
                      <th className="px-4 py-2.5">Mã NV</th>
                      <th className="px-4 py-2.5">Họ tên</th>
                      <th className="px-4 py-2.5">Ca</th>
                      <th className="px-4 py-2.5">Ngày công</th>
                      <th className="px-4 py-2.5">Nghỉ phép</th>
                      <th className="px-4 py-2.5">Làm thêm (h)</th>
                      <th className="px-4 py-2.5 text-right">Cập nhật OT</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
                    {attendance.map((a) => (
                      <tr key={a.id}>
                        <td className="px-4 py-2.5 font-bold text-[#2563EB]">{a.employeeCode}</td>
                        <td className="px-4 py-2.5 font-medium">{a.employeeName}</td>
                        <td className="px-4 py-2.5">
                          <Badge>{a.shiftType}</Badge>
                        </td>
                        <td className="px-4 py-2.5">
                          {a.workDays}/{a.standardDays}
                        </td>
                        <td className="px-4 py-2.5">{a.leaveDays}</td>
                        <td className="px-4 py-2.5">{a.overtimeHours}h</td>
                        <td className="px-4 py-2.5 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isPeriodPaid || !canWriteHr}
                            onClick={async () => {
                              try {
                                await apiRequest('/api/attendance', {
                                  method: 'PUT',
                                  body: JSON.stringify({
                                    employeeId: a.employeeId,
                                    month,
                                    workDays: a.workDays,
                                    leaveDays: a.leaveDays,
                                    absentDays: a.absentDays,
                                    expectedOvertime:a.overtimeHours,
                                    overtimeHours: a.overtimeHours + 2,
                                    shiftType: a.shiftType,
                                  }),
                                });
                                addToast({ type: 'success', title: `Đã cộng +2h OT cho ${a.employeeCode}` });
                                void loadAll();
                              } catch (err) {
                                addToast({
                                  type: 'error',
                                  title: 'Không thể sửa công',
                                  message: err instanceof Error ? err.message : '',
                                });
                              }
                            }}
                          >
                            +2h OT
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : null}

      {tab === 'payroll' ? (
        <div className="space-y-4">
          {mode==='SIMULATION' && cycle && <Card className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-300">Lịch lương · Simulation</p>
                <h3 className="mt-1 font-bold">{cycle.error?'Lịch đang tạm dừng':cycle.enabled?'Tự động · Kỳ '+cycle.target:'Phát lương thủ công'}</h3>
              </div>
              <div className="flex flex-wrap gap-2">
                {cycle.error && <Button size="sm" onClick={()=>setPolicy(true,cycle.notify)}>Thử lại</Button>}
                <Button size="sm" variant={cycle.enabled?'outline':'primary'} onClick={()=>setPolicy(!cycle.enabled,cycle.notify && !!cycle.recipient)}>
                  {cycle.enabled?'Tắt lịch tự động':'Bật lịch tự động'}</Button>
                {cycle.latest && cycle.latest!==month && <Button size="sm" variant="outline" onClick={()=>setMonth(cycle.latest!)}>Đã trả · {cycle.latest}</Button>}
                {cycle.enabled && month!==cycle.target && <Button size="sm" variant="outline" onClick={()=>setMonth(cycle.target)}>Xem kỳ {cycle.target}</Button>}
              </div>
            </div>
            {cycle.error && <p role="alert" className="text-xs font-medium text-amber-600">{cycle.error}</p>}
            <div className="grid gap-2 text-sm sm:grid-cols-3">
              {[
                ['01 · Chốt công sơ bộ',cycle.enabled?cycle.cutoff.split('-').reverse().join('/')+' · 18:00':'Ngày '+(workingTime?.config.payrollCutoffDay??28)+' · 18:00'],
                ['02 · Đối chiếu và duyệt','Tính cả ngày công cuối tháng'],
                ['03 · Phát và khóa kỳ',cycle.enabled?cycle.payDate.split('-').reverse().join('/')+' · 08:00':'Ngày '+(workingTime?.config.payrollPayDay??5)+' tháng sau · 08:00']
              ].map(([title,value])=><div key={title} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-300">{title}</p><p className="mt-1 font-semibold">{value}</p></div>)}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>Kỳ {month} · {isPeriodPaid?'Đã phát và khóa':isPeriodApproved?'Đã duyệt':cycle.closed?'Đã chốt sơ bộ':payroll.length?'Bản nháp':'Chưa lập'}
                {cycle.delivery?' · '+deliveryLabel[cycle.delivery]:''}</span>
              <span>{cycle.offline?'Phiên nội bộ · Tắt gửi Zalo':cycle.recipient?'Bot Zalo · '+cycle.recipient.label:'Chưa ghép Bot Zalo'}</span>
              {(cycle.recipient||cycle.notify) && <Button variant="outline" size="sm" onClick={()=>setPolicy(cycle.enabled,!cycle.notify)}>
                {cycle.notify?'Tắt báo cáo Zalo':'Bật báo cáo Zalo'}</Button>}
            </div>
          </Card>}
          <Card className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-600 dark:text-slate-300">
                <div>
                  <strong>Quy trình thủ công</strong> · Nhân sự tổng hợp công → Kế toán tính lương → Giám đốc phê duyệt → Kế toán xác nhận chi trả → Phiếu lương cá nhân → Đồng bộ Tài chính.
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Ngày chốt công: <b>{workingTime?.config.payrollCutoffDay ?? 28}</b> • Ngày phát lương:{' '}
                  <b>{workingTime?.config.payrollPayDay ?? 5}</b> hàng tháng • Kỳ đã <b>PAID</b> bị khóa chống sửa đổi và chống chi trùng.
                </div>
                {!canReadAllPayroll ? (
                  <div className="mt-1 font-medium text-[#2563EB]">
                    Bảo mật lương RBAC: Bạn chỉ xem được phiếu lương cá nhân ({user?.employeeCode}).
                  </div>
                ) : null}
              </div>

              {canReadAllPayroll && !isPeriodPaid && (needsAttendance||needsPayroll) && <p role="status" className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                {needsAttendance?'Nhật ký đã thay đổi. Vào Chấm công để tổng hợp lại trước khi tính lương.':'Dữ liệu đã thay đổi. Cần tính lương và phê duyệt lại trước khi chi.'}
              </p>}
              <div className="flex flex-wrap items-center gap-2">
                {canCalculate ? (
                  <Button size="sm" disabled={isPeriodPaid||needsAttendance} onClick={() => void handleCalculate()}>
                    <Calculator className="h-3.5 w-3.5" /> Kế toán Tính lương {month}
                  </Button>
                ) : null}
                {canApprove ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!currentRows||needsAttendance||needsPayroll||isPeriodPaid || isPeriodApproved || payroll.length === 0}
                    onClick={handleApprove}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Giám đốc Phê duyệt
                  </Button>
                ) : null}
                {canApprove && !isPeriodPaid ? (
                  <div className="flex items-center gap-1.5">
                    {mode === 'LIVE' ? (
                      <input
                        type="text"
                        value={voucherCode}
                        onChange={(e) => setVoucherCode(e.target.value)}
                        placeholder="Mã chứng từ (UNC-...)"
                        className="w-40 rounded-lg border border-slate-200 px-2.5 py-1 text-xs dark:border-navy-700 dark:bg-navy-900"
                      />
                    ) : null}
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={!isPeriodApproved||needsAttendance||needsPayroll||(mode==='LIVE'&&voucherCode.trim().length<3)}
                      onClick={handleMarkPaid}
                    >
                      {mode === 'LIVE' ? 'Xác nhận Chi trả (Có chứng từ)' : 'Mô phỏng Phát lương'}
                    </Button>
                  </div>
                ) : null}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={payroll.length === 0}
                  onClick={() => exportPayrollExcelCsv(payroll, month)}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" /> Xuất Excel
                </Button>
              </div>
            </div>
          </Card>

          <Card className="overflow-hidden">
            {payroll.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title={`Chưa có bảng lương kỳ ${month}`}
                  description="Nhân sự tổng hợp ngày công và Kế toán nhấn 'Tính lương' để tạo bảng lương kỳ này."
                />
              </div>
            ) : (
              <div className="max-h-[32rem] overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 dark:bg-navy-900/60">
                    <tr>
                      <th className="px-3 py-2.5">Mã NV</th>
                      <th className="px-3 py-2.5">Họ tên</th>
                      <th className="px-3 py-2.5">Lương công</th>
                      <th className="px-3 py-2.5">Phụ cấp</th>
                      <th className="px-3 py-2.5">KPI + HH + OT</th>
                      <th className="px-3 py-2.5">Khấu trừ</th>
                      <th className="px-3 py-2.5">Thực nhận</th>
                      <th className="px-3 py-2.5">Trạng thái / Chứng từ</th>
                      <th className="px-3 py-2.5 text-right">Phiếu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
                    {payroll.map((p) => (
                      <tr key={p.id}>
                        <td className="whitespace-nowrap px-3 py-2.5 font-bold text-[#2563EB]">{p.employeeCode}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 font-semibold">{p.employeeName}</td>
                        <td className="whitespace-nowrap px-3 py-2.5">{formatVnd(p.proratedSalary)}</td>
                        <td className="whitespace-nowrap px-3 py-2.5">{formatVnd(p.allowance)}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-[#16A34A]">
                          +{formatVnd(p.kpiBonus + p.commission + p.overtimePay)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-[#DC2626]">-{formatVnd(p.deductions)}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 font-bold">{formatVnd(p.netSalary)}</td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <div className="flex flex-col gap-0.5">
                            <Badge variant={p.status === 'PAID' ? 'success' : p.status === 'APPROVED' ? 'blue' : 'warning'}>
                              {p.status}
                            </Badge>
                            {p.paymentVoucher ? (
                              <span className="font-mono text-[10px] text-slate-400">{p.paymentVoucher}</span>
                            ) : null}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right">
                          <Button size="sm" variant="outline" onClick={() => exportPayslipPdf(p)}>
                            <FileDown className="h-3.5 w-3.5" /> PDF
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : null}

      {tab === 'adjustments' && canReadAllPayroll ? (
        <Card className="overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-3 text-xs font-bold dark:border-navy-700">
            Lịch sử Quyết định Điều chỉnh Lương ({adjustments.length})
          </div>
          {adjustments.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="Chưa có lịch sử điều chỉnh mức lương"
                description="Bạn có thể điều chỉnh lương cơ bản hoặc phụ cấp trong tab 30 Hồ sơ nhân sự."
              />
            </div>
          ) : (
            <div className="max-h-[32rem] overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 dark:bg-navy-900/60">
                  <tr>
                    <th className="px-4 py-2.5">Thời gian</th>
                    <th className="px-4 py-2.5">Nhân viên</th>
                    <th className="px-4 py-2.5">Lương cơ bản cũ → mới</th>
                    <th className="px-4 py-2.5">Phụ cấp cũ → mới</th>
                    <th className="px-4 py-2.5">Lý do</th>
                    <th className="px-4 py-2.5">Người duyệt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
                  {adjustments.map((adj) => (
                    <tr key={adj.id}>
                      <td className="whitespace-nowrap px-4 py-2.5 text-slate-400">
                        {new Date(adj.createdAt).toLocaleString('vi-VN')}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-semibold">
                        {adj.employeeCode} — {adj.employeeName}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        {formatVnd(adj.oldBaseSalary)} → <b className="text-[#16A34A]">{formatVnd(adj.newBaseSalary)}</b>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        {formatVnd(adj.oldAllowance)} → <b>{formatVnd(adj.newAllowance)}</b>
                      </td>
                      <td className="px-4 py-2.5">{adj.reason}</td>
                      <td className="whitespace-nowrap px-4 py-2.5">{adj.adjustedBy}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : null}
    </div>
  );
}
