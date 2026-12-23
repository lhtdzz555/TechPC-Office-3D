import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
  ScrollText,
} from 'lucide-react';
import { useOffice3DStore } from '@/stores/useOffice3DStore';
import { useErpStore } from '@/stores/useErpStore';

export function BottomActivityLog3D() {
  const {
    bottomLogOpen,
    setBottomLogOpen,
    presentationMode,
    nudgePan,
    nudgeZoom,
    setCameraPreset,
  } = useOffice3DStore();
  const logs = useErpStore((s) => s.logs);

  return (
    <>
      {/* Collapsible Bottom Activity Log */}
      {!presentationMode ? (
        <div className="pointer-events-auto absolute bottom-3 left-3 z-20 max-w-2xl">
          {bottomLogOpen ? (
            <div className="w-[min(92vw,640px)] overflow-hidden rounded-2xl border border-white/15 bg-[#0F1E36]/92 text-xs text-white shadow-2xl backdrop-blur-xl">
              <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#06B6D4]">
                  <ScrollText className="h-3.5 w-3.5" /> Nhật ký hoạt động thời gian thực ({logs.length})
                </span>
                <button
                  onClick={() => setBottomLogOpen(false)}
                  className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="max-h-40 space-y-1.5 overflow-y-auto p-3">
                {logs.length === 0 ? (
                  <p className="text-slate-400">Chưa có sự kiện nào được ghi nhận.</p>
                ) : (
                  logs.slice(0, 12).map((log) => (
                    <div
                      key={log.id}
                      className="flex items-start justify-between gap-3 rounded-lg bg-white/5 px-2.5 py-1.5 text-[11px]"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="mr-1.5 font-semibold text-[#06B6D4]">[{log.source}]</span>
                        <span className="text-slate-200">{log.message}</span>
                      </div>
                      <span className="shrink-0 text-[10px] text-slate-400">
                        {new Date(log.created_at).toLocaleTimeString('vi-VN')}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <button
              onClick={() => setBottomLogOpen(true)}
              className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#0F1E36]/85 px-3 py-2 text-xs font-medium text-white shadow-lg backdrop-blur-md hover:bg-[#17263B]"
            >
              <ScrollText className="h-3.5 w-3.5 text-[#06B6D4]" />
              <span>Nhật ký ({logs.length})</span>
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ) : null}

      {/* Bottom-Right Circular Camera D-Pad & Zoom +/- Widget matching Reference Image 1 */}
      <div className="pointer-events-auto absolute bottom-4 right-4 z-20 flex items-center gap-2">
        <div className="relative grid h-20 w-20 grid-cols-3 grid-rows-3 items-center justify-items-center rounded-full border border-white/15 bg-[#0F1E36]/85 p-1.5 text-white shadow-xl backdrop-blur-md">
          <span />
          <button
            onClick={() => nudgePan(0, -2.5)}
            className="rounded-full p-1 hover:bg-white/15"
            title="Di chuyển lên"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <span />
          <button
            onClick={() => nudgePan(-2.5, 0)}
            className="rounded-full p-1 hover:bg-white/15"
            title="Di chuyển trái"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setCameraPreset('OVERVIEW')}
            className="rounded-full bg-[#2563EB]/75 p-1 hover:bg-[#2563EB]"
            title="Đặt lại góc nhìn Toàn cảnh"
          >
            <Camera className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => nudgePan(2.5, 0)}
            className="rounded-full p-1 hover:bg-white/15"
            title="Di chuyển phải"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <span />
          <button
            onClick={() => nudgePan(0, 2.5)}
            className="rounded-full p-1 hover:bg-white/15"
            title="Di chuyển xuống"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <span />
        </div>

        <div className="flex flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0F1E36]/85 text-white shadow-xl backdrop-blur-md">
          <button
            onClick={() => nudgeZoom(1)}
            className="border-b border-white/10 p-2 hover:bg-white/15"
            title="Phóng to"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => nudgeZoom(-1)}
            className="p-2 hover:bg-white/15"
            title="Thu nhỏ"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </>
  );
}
