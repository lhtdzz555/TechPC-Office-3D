import {useNavigate} from 'react-router-dom';
import {useAppStore} from '@/stores/useAppStore';
import { Award, Briefcase, ChevronRight, Crosshair, Eye, UserCheck, Users, X } from 'lucide-react';
import { useOffice3DStore } from '@/stores/useOffice3DStore';
import { useErpStore } from '@/stores/useErpStore';
import { getStageLabel, orderedCases } from '@shared/workflow';


export function RightInspector3D() {
  const {
    staffPositions,
    rightInspectorOpen,
    setRightInspectorOpen,
    focusedCaseCode,
    selectedEmployeeCode,
    selectedCustomerCode,
    selectEmployee,
    followedEmployeeCode,
    followedCustomerCode,
    setFollowedEmployee,
    setFollowedCustomer,
    setCameraPreset,
    presentationMode,
  } = useOffice3DStore();

  const navigate=useNavigate();
  const employees = useErpStore((s) => s.employees);
  const customers = useErpStore((s) => s.customers);
  const allCases = useErpStore((s) => s.cases);
  const cases = orderedCases(allCases);

  if (presentationMode) return null;

  const selectedEmp = employees.find((e) => e.code === selectedEmployeeCode);
  const selectedCust = customers.find((c) => c.code === selectedCustomerCode);
  const linkedCase = selectedCust
    ? cases.find((c) => c.customer_id === selectedCust.id) ??
      [...allCases].reverse().find((c) => c.customer_id === selectedCust.id)
    : selectedEmp
      ? cases.find(c=>c.code===focusedCaseCode && c.assigned_employee_code===selectedEmp.code)
        ?? cases.find((c) => c.assigned_employee_code === selectedEmp.code)
      : undefined;

  if (!rightInspectorOpen) {
    return (
      <div className="pointer-events-auto absolute right-3 top-3 z-20">
        <button
          onClick={() => setRightInspectorOpen(true)}
          className="flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/15 bg-[#0F1E36]/85 px-2.5 py-2 text-xs font-medium text-white shadow-lg backdrop-blur-md hover:bg-[#17263B]"
        >
          <Users className="h-3.5 w-3.5 text-[#06B6D4]" />
          <span className="hidden sm:inline">Hồ sơ &amp; Nhân sự</span>
        </button>
      </div>
    );
  }

  return (
    <aside className="pointer-events-auto absolute right-3 top-3 z-20 flex max-h-[calc(100vh-140px)] w-80 flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0F1E36]/92 text-xs text-white shadow-2xl backdrop-blur-xl">
      <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2.5">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#06B6D4]">
          <UserCheck className="h-4 w-4" />
          {selectedCust ? 'Chi tiết khách hàng' : 'Chi tiết nhân sự & Hồ sơ'}
        </span>
        <button
          onClick={() => setRightInspectorOpen(false)}
          className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
        {/* Quick Employee Selector */}
        <div>
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Chọn nhanh nhân sự ({employees.length})
          </label>
          <select
            value={selectedEmployeeCode ?? ''}
            onChange={(e) => selectEmployee(e.target.value || null)}
            className="w-full rounded-lg border border-white/15 bg-[#17263B] px-2.5 py-1.5 text-xs text-white focus:border-[#06B6D4] focus:outline-none"
          >
            <option value="">— Chọn nhân sự để xem —</option>
            {employees.map((e) => (
              <option key={e.code} value={e.code}>
                {e.code} — {e.fullName} ({e.roleTitle})
              </option>
            ))}
          </select>
        </div>

        {selectedCust ? (
          <div className="space-y-2.5 rounded-xl border border-amber-400/20 bg-amber-500/10 p-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-amber-300">{selectedCust.code}</span>
              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                {selectedCust.tier}
              </span>
            </div>
            <div className="text-sm font-bold text-white">{selectedCust.fullName}</div>
            <div className="text-[11px] text-slate-300">Nhu cầu: {selectedCust.requirement}</div>
            <div className="text-[11px] text-emerald-300">
              Ngân sách: {selectedCust.budget.toLocaleString('vi-VN')} đ
            </div>
            <div className="text-[11px] text-slate-400">SĐT: {selectedCust.phone}</div>
            <div className="flex gap-1.5 pt-1">
              <button
                onClick={() =>
                  setFollowedCustomer(
                    followedCustomerCode === selectedCust.code ? null : selectedCust.code,
                  )
                }
                className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#2563EB] py-1.5 font-semibold text-white hover:bg-blue-500"
              >
                <Crosshair className="h-3.5 w-3.5" />
                {followedCustomerCode === selectedCust.code ? 'Dừng theo dõi' : 'Theo dõi khách'}
              </button>
              {linkedCase ? (
                <button
                  onClick={() => setCameraPreset('ROOM', linkedCase.department_id as never)}
                  className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/5 py-1.5 font-semibold text-white hover:bg-white/15"
                >
                  <Eye className="h-3.5 w-3.5" /> Đến phòng xử lý
                </button>
              ) : null}
            </div>
          </div>
        ) : selectedEmp ? (
          <div className="space-y-2.5 rounded-xl border border-white/10 bg-white/5 p-3">
            <div className="flex items-center justify-between">
              <span className="rounded bg-[#2563EB]/30 px-2 py-0.5 font-semibold text-[#38BDF8]">
                {selectedEmp.code}
              </span>
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                {staffPositions[selectedEmp.code]?.activity ?? 'Đang cập nhật'}
              </span>
            </div>
            <div>
              <div className="text-sm font-bold text-white">{selectedEmp.fullName}</div>
              <div className="text-[11px] text-slate-300">
                {selectedEmp.roleTitle} • {selectedEmp.departmentName}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="rounded-lg bg-white/5 p-2">
                <div className="flex items-center gap-1 text-[10px] text-slate-400">
                  <Award className="h-3 w-3 text-[#06B6D4]" /> KPI
                </div>
                <div className="mt-0.5 font-bold text-white">{selectedEmp.kpiScore}/100</div>
              </div>
              <div className="rounded-lg bg-white/5 p-2">
                <div className="flex items-center gap-1 text-[10px] text-slate-400">
                  <Briefcase className="h-3 w-3 text-[#06B6D4]" /> Lương cơ bản
                </div>
                <div className="mt-0.5 font-bold text-white">
                  {selectedEmp.baseSalary > 0
                    ? `${(selectedEmp.baseSalary / 1_000_000).toFixed(1)} tr`
                    : 'Bảo mật RBAC'}
                </div>
              </div>
            </div>

            <div className="text-[11px] text-slate-300">
              <span className="text-slate-400">Nhiệm vụ: </span>
              {linkedCase ? linkedCase.code+' · '+getStageLabel(linkedCase.stage,linkedCase.qa_passed) : selectedEmp.currentTask}
            </div>

            <div className="flex gap-1.5 pt-1">
              <button
                onClick={() =>
                  setFollowedEmployee(
                    followedEmployeeCode === selectedEmp.code ? null : selectedEmp.code,
                  )
                }
                className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#2563EB] py-1.5 font-semibold hover:bg-blue-500"
              >
                <Crosshair className="h-3.5 w-3.5" />
                {followedEmployeeCode === selectedEmp.code ? 'Dừng theo dõi' : 'Theo dõi'}
              </button>
              <button
                onClick={() => {
                  setFollowedEmployee(selectedEmp.code);
                  setCameraPreset('CLOSE_UP', null);
                }}
                className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/5 py-1.5 font-semibold hover:bg-white/15"
              >
                <Eye className="h-3.5 w-3.5" /> Cận cảnh
              </button>
            </div>

            {selectedEmp.workHistory.length > 0 ? (
              <div className="border-t border-white/10 pt-2">
                <div className="mb-1 text-[10px] font-semibold uppercase text-slate-400">
                  Lịch sử công việc
                </div>
                <ul className="space-y-1 text-[11px] text-slate-300">
                  {selectedEmp.workHistory.slice(0, 3).map((h, i) => (
                    <li key={i} className="flex items-start gap-1">
                      <ChevronRight className="mt-0.5 h-3 w-3 shrink-0 text-[#06B6D4]" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}

        {linkedCase ? (
          <div className="space-y-1.5 rounded-xl border border-cyan-500/25 bg-cyan-500/10 p-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#06B6D4]">{linkedCase.code}</span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px]">{linkedCase.priority}</span>
            </div>
            <div className="font-semibold text-white">{linkedCase.title}</div>
            <div className="text-[11px] text-slate-300">
              Trạng thái: {getStageLabel(linkedCase.stage,linkedCase.qa_passed)}
            </div>
            <div className="text-[11px] text-slate-400">
              Tương thích: {linkedCase.compatibility_status}
            </div>
            <button className="text-xs font-medium text-cyan-300 hover:underline" onClick={()=>{
              useAppStore.getState().setActiveGroup('sales','cases');
              useAppStore.setState({filterCode:linkedCase.code});
              navigate('/dashboard');
            }}>Mở hồ sơ trên Dashboard →</button>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
