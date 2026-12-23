import { getStageLabel, orderedCases } from '@shared/workflow';
import { Building2, Car, ChevronLeft, ChevronRight, Play } from 'lucide-react';
import { ROOM_SPECS } from '../config/officeLayout';
import { useOffice3DStore } from '@/stores/useOffice3DStore';
import { useErpStore } from '@/stores/useErpStore';
import { useAppStore } from '@/stores/useAppStore';

export function LeftQuickNav3D({
  onTriggerScenario,
  onTriggerCarDemo,
  carDemoRunning = false,
}: {
  onTriggerScenario: () => void;
  onTriggerCarDemo?: () => void;
  carDemoRunning?: boolean;
}) {
  const {
    leftNavOpen,
    setLeftNavOpen,
    targetDepartment,
    focusedCaseCode,
    setCameraPreset,
    setFocusedCase,
    presentationMode,
  } = useOffice3DStore();
  const cases = orderedCases(useErpStore((s) => s.cases));
  const mode = useAppStore((s) => s.mode);

  if (presentationMode) return null;

  return (
    <aside className="pointer-events-auto absolute left-3 top-3 z-20 flex items-start gap-1.5">
      {leftNavOpen ? (
        <div className="flex max-h-[calc(100vh-110px)] w-60 flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0F1E36]/90 text-xs text-white shadow-2xl backdrop-blur-xl">
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-2.5">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#06B6D4]">
              <Building2 className="h-3.5 w-3.5" /> 16 Khu vực &amp; Hồ sơ
            </span>
            <button
              onClick={() => setLeftNavOpen(false)}
              className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              title="Thu gọn"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-2.5">
            <div>
              <div className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                16 Khu vực chức năng
              </div>
              <div className="grid grid-cols-1 gap-1">
                {ROOM_SPECS.map((room, i) => (
                  <button
                    key={room.id}
                    onClick={() => setCameraPreset('ROOM', room.id)}
                    className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-left transition-colors ${
                      targetDepartment === room.id
                        ? 'bg-[#2563EB] font-semibold text-white'
                        : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <span className="truncate">
                      {i + 1}. {room.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-white/10 pt-2.5">
              <div className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Hồ sơ đang chạy ({cases.length})
              </div>
              {cases.length === 0 ? (
                <div className="rounded-lg bg-white/5 px-2.5 py-2 text-[11px] text-slate-400">
                  Chưa có hồ sơ đang mở
                </div>
              ) : (
                <div className="max-h-44 space-y-1 overflow-auto">
                  {cases.map((c) => (
                    <button
                      key={c.id}
                      onClick={() =>
                        setFocusedCase(c.code, c.assigned_employee_code, c.department_id as never)
                      }
                      className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left ${
                        focusedCaseCode === c.code
                          ? 'bg-[#2563EB]/35 ring-1 ring-[#38BDF8]'
                          : 'bg-white/5 hover:bg-white/10'
                      }`}
                    >
                      <span className="font-semibold text-[#06B6D4]">{c.code}</span>
                      <span className="ml-2 truncate text-[10px] text-slate-300">
                        {getStageLabel(c.stage, c.qa_passed)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {mode === 'SIMULATION' ? (
                <div className="mt-2 space-y-1.5">
                  {onTriggerCarDemo ? (
                    <button
                      disabled={carDemoRunning}
                      onClick={onTriggerCarDemo}
                      className="flex w-full items-center justify-center gap-1 rounded-lg bg-gradient-to-r from-[#059669] to-[#0284C7] py-1.5 text-[11px] font-semibold text-white hover:brightness-110 disabled:opacity-60"
                    >
                      <Car className="h-3.5 w-3.5" />
                      {carDemoRunning ? 'Đang chạy Demo Ô tô…' : 'Demo Khách Ô tô Mua PC'}
                    </button>
                  ) : null}
                  <button
                    onClick={onTriggerScenario}
                    className="flex w-full items-center justify-center gap-1 rounded-lg bg-[#2563EB]/90 py-1.5 text-[11px] font-semibold hover:bg-[#2563EB]"
                  >
                    <Play className="h-3 w-3" /> Chọn kịch bản khác
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setLeftNavOpen(true)}
          className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#0F1E36]/85 px-2.5 py-2 text-xs font-medium text-white shadow-lg backdrop-blur-md hover:bg-[#17263B]"
          title="Mở điều hướng 16 phòng"
        >
          <Building2 className="h-3.5 w-3.5 text-[#06B6D4]" />
          <span className="hidden sm:inline">16 Khu vực</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      )}
    </aside>
  );
}
