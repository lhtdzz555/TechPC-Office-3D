import React from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, Database, Download, RotateCcw, Save, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@/api/client';
import { useAppStore } from '@/stores/useAppStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useErpStore } from '@/stores/useErpStore';
import { Badge, Button, Card, EmptyState } from '@/components/ui';
import { ROLE_LABELS, ROLE_PERMISSIONS } from '@shared/rbac';
import type { AuditLogEntry, UserRole, WorkScheduleSlot } from '@shared/types';

export function SettingsSection() {
  const { mode, setMode, activeSubTab, setActiveSubTab, addToast, openConfirm } = useAppStore();
  const token = useAuthStore((s) => s.token);
  const bumpRefresh = useErpStore((s) => s.bumpRefresh);
  const workingTime = useErpStore((s) => s.workingTime);
  const fetchOverview = useErpStore((s) => s.fetchOverview);

  const tab = activeSubTab || 'environment';
  const [oaId, setOaId] = React.useState('');
  const [appId, setAppId] = React.useState('');
  const [autoScheduleEnabled, setAutoScheduleEnabled] = React.useState(true);
  const [tokenStatus, setTokenStatus] = React.useState('NOT_CONFIGURED');
  const [lastError, setLastError] = React.useState<string | null>(null);
  const [verifiedAt, setVerifiedAt] = React.useState<string | null>(null);
  const [recipients, setRecipients] = React.useState<
    Array<{ recipientId: string; name: string; role: string; enabled: boolean }>
  >([]);
  const [cutoffDay, setCutoffDay] = React.useState(workingTime?.config.payrollCutoffDay ?? 28);
  const [payDay, setPayDay] = React.useState(workingTime?.config.payrollPayDay ?? 5);
  const [slots, setSlots] = React.useState<WorkScheduleSlot[]>(workingTime?.config.scheduleSlots ?? []);
  const [auditLogs, setAuditLogs] = React.useState<AuditLogEntry[]>([]);
  const [failedLogins, setFailedLogins] = React.useState(0);

  const [draftBase,setDraftBase]=React.useState<string|null>(null);
  const config=workingTime?.config;
  const scheduleKey=config ? JSON.stringify([config.payrollCutoffDay,config.payrollPayDay,config.scheduleSlots]) : null;
  const conflict=draftBase!==null && scheduleKey!==draftBase;
  React.useEffect(()=>{
    if(!config || draftBase!==null)return;
    setCutoffDay(config.payrollCutoffDay);
    setPayDay(config.payrollPayDay);
    setSlots(config.scheduleSlots);
  },[config,draftBase]);

  const loadSettings = React.useCallback(async () => {
    try {
      const zRes = await apiRequest<{
        settings: {
          oaId: string;
          appId: string;
          tokenStatus: string;
          autoScheduleEnabled: boolean;
          lastVerifiedAt?: string | null;
          verifiedAt?: string | null;
          lastError?: string | null;
          allowedRecipients: Array<{ recipientId: string; name: string; role: string; enabled: boolean }>;
        };
      }>('/api/zalo/config');
      setOaId(zRes.settings.oaId);
      setAppId(zRes.settings.appId);
      setTokenStatus(zRes.settings.tokenStatus);
      setAutoScheduleEnabled(zRes.settings.autoScheduleEnabled);
      setVerifiedAt(zRes.settings.lastVerifiedAt ?? zRes.settings.verifiedAt ?? null);
      setLastError(zRes.settings.lastError ?? null);
      setRecipients(zRes.settings.allowedRecipients);
    } catch {
      // ignore if role lacks permission
    }
    try {
      const aRes = await apiRequest<{ logs: AuditLogEntry[]; failedLogins24h: number }>('/api/auth/audit-logs?limit=50');
      setAuditLogs(aRes.logs);
      setFailedLogins(aRes.failedLogins24h);
    } catch {
      // ignore if role lacks audit:read
    }
  }, []);

  React.useEffect(() => {
    void loadSettings();
  }, [loadSettings, mode]);

  const handleSaveZalo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ settings: { tokenStatus: string; lastError?: string | null } }>(
        '/api/zalo/config',
        {
          method: 'PUT',
          body: JSON.stringify({
            oaId,
            appId,
            autoScheduleEnabled,
            allowedRecipients: recipients,
          }),
        },
      );
      setTokenStatus(res.settings.tokenStatus);
      setLastError(res.settings.lastError ?? null);
      bumpRefresh();
      addToast({ type: 'success', title: 'Đã lưu cấu hình Zalo OA 2.0' });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Không thể lưu cấu hình Zalo',
        message: err instanceof Error ? err.message : '',
      });
    }
  };

  const handleVerifyZalo = async () => {
    try {
      const res = await apiRequest<{ ok: boolean; status: string; oaName?: string; message?: string; error?: string }>(
        '/api/zalo/verify',
        { method: 'POST' },
      );
      setTokenStatus(res.status);
      if (res.ok) {
        setVerifiedAt(new Date().toISOString());
        setLastError(null);
        addToast({
          type: 'success',
          title: 'Xác minh kết nối Zalo OA thành công',
          message: `OA: ${res.oaName || oaId}`,
        });
      } else {
        const detail = res.message || res.error || null;
        setLastError(detail);
        addToast({
          type: 'warning',
          title: `Chưa kết nối thật (${res.status})`,
          message: detail || 'Chưa cấu hình ZALO_ACCESS_TOKEN hợp lệ.',
        });
      }
    } catch (err) {
      addToast({ type: 'error', title: 'Lỗi xác minh OA', message: err instanceof Error ? err.message : '' });
    }
  };

  const handleSaveWorkingTime = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/autonomous/time', {
        method: 'PUT',
        body: JSON.stringify({
          expectedSchedule:draftBase??scheduleKey,
          payrollCutoffDay: cutoffDay,
          payrollPayDay: payDay,
          scheduleSlots: slots,
        }),
      });
      await fetchOverview();
      setDraftBase(null);
      addToast({
        type: 'success',
        title: 'Đã lưu Lịch vận hành & Chu kỳ lương',
        message: `Chốt công ngày ${cutoffDay} • Phát lương ngày ${payDay} hàng tháng.`,
      });
    } catch (err) {
      addToast({ type: 'error', title: 'Lỗi lưu cấu hình giờ làm', message: err instanceof Error ? err.message : '' });
    }
  };

  const handleBackup = async () => {
    try {
      const res = await apiRequest<{ fileName: string; sizeBytes: number }>('/api/backup', { method: 'POST' });
      addToast({
        type: 'success',
        title: 'Đã sao lưu CSDL SQLite',
        message: `${res.fileName} (${Math.round(res.sizeBytes / 1024)} KB)`,
      });
    } catch (err) {
      addToast({ type: 'error', title: 'Sao lưu thất bại', message: err instanceof Error ? err.message : '' });
    }
  };

  const handleDownloadBackup = async () => {
    if (!token) return;
    try {
      const resp = await fetch('/api/backup/download', {
        headers: {
          Authorization: `Bearer ${token}`,
          'X-TechPC-Mode': mode,
        },
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `techpc_${mode.toLowerCase()}_backup.db`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Không thể tải file sao lưu',
        message: err instanceof Error ? err.message : '',
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1 dark:border-navy-700 dark:bg-[#132136]">
        {[
          { id: 'environment', label: 'Simulation / Live & Sao lưu' },
          { id: 'working_time', label: 'Khung giờ Vận hành & Kỳ lương (V14/V17)' },
          { id: 'zalo', label: 'Zalo OA OpenAPI 2.0 (V19)' },
          { id: 'security', label: 'RBAC & Audit Log' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveSubTab(t.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === t.id ? 'bg-[#2563EB] text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'environment' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <div className="flex items-center gap-2 font-bold">
              <Database className="h-5 w-5 text-[#2563EB]" />
              <span>Tách biệt Tuyệt đối Simulation &amp; Live</span>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Dữ liệu mô phỏng (<code>techpc_sim.db</code>) và dữ liệu vận hành thực tế (<code>techpc_live.db</code>) chạy trên 2 CSDL SQLite độc lập. Dữ liệu Simulation không bao giờ gửi ra Zalo thật hay ghi đè tài chính Live.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                variant={mode === 'SIMULATION' ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setMode('SIMULATION')}
              >
                Chế độ Simulation
              </Button>
              <Button variant={mode === 'LIVE' ? 'primary' : 'outline'} size="sm" onClick={() => setMode('LIVE')}>
                Chế độ Live
              </Button>
              {mode === 'SIMULATION' ? (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() =>
                    openConfirm({
                      title: 'Reset toàn bộ dữ liệu Simulation?',
                      message:
                        'Thao tác này khôi phục techpc_sim.db về trạng thái chuẩn ban đầu (không ảnh hưởng Live DB).',
                      variant: 'danger',
                      onConfirm: async () => {
                        await apiRequest('/api/simulation/reset', { method: 'POST' });
                        bumpRefresh();
                        addToast({ type: 'success', title: 'Đã khôi phục Simulation DB' });
                      },
                    })
                  }
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset Simulation
                </Button>
              ) : null}
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2 font-bold">
              <ShieldCheck className="h-5 w-5 text-[#16A34A]" />
              <span>Sao lưu Cơ sở dữ liệu (VACUUM INTO)</span>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Tạo bản sao lưu nóng an toàn cho CSDL đang chọn ({mode}) vào thư mục <code>backups/</code> hoặc tải trực tiếp về máy.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => void handleBackup()}>
                <Save className="h-3.5 w-3.5" /> Tạo bản sao lưu ngay
              </Button>
              <Button size="sm" variant="outline" onClick={() => void handleDownloadBackup()}>
                <Download className="h-3.5 w-3.5" /> Tải file .db
              </Button>
            </div>
          </Card>
        </div>
      ) : null}

      {tab === 'working_time' ? (
        <Card className="p-5">
          <div className="mb-3 flex items-center gap-2 font-bold">
            <Clock className="h-5 w-5 text-[#2563EB]" />
            <span>Cấu hình Lịch làm việc Doanh nghiệp (Asia/Ho_Chi_Minh) &amp; Chu kỳ Lương</span>
          </div>
          <form onSubmit={handleSaveWorkingTime} onChange={()=>setDraftBase(prev=>prev??scheduleKey)} className="space-y-4 text-xs">
            {conflict && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900">
              Lịch đã đổi ở tab khác. Bản nháp của bạn vẫn được giữ.{' '}
              <button type="button" className="font-bold underline" onClick={()=>setDraftBase(null)}>Bỏ bản nháp và tải lịch mới</button>
            </p>}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold">Ngày chốt công hàng tháng (1–28)</label>
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={cutoffDay}
                  onChange={(e) => setCutoffDay(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-navy-700 dark:bg-navy-900"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Ngày phát lương tháng kế tiếp (1–28)</label>
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={payDay}
                  onChange={(e) => setPayDay(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-navy-700 dark:bg-navy-900"
                />
              </div>
            </div>

            <div>
              <div className="mb-2 font-semibold">12 Khung giờ vận hành mặc định (Có thể tùy chỉnh trực tiếp)</div>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {slots.map((sl, idx) => (
                  <div
                    key={sl.code}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-navy-700 dark:bg-navy-900"
                  >
                    <span className="font-medium">{sl.label}</span>
                    <div className="flex items-center gap-1 font-mono">
                      <input
                        type="time"
                        value={sl.startHm}
                        onChange={(e) =>
                          setSlots((prev) =>
                            prev.map((item, i) => i===idx ? {...item,startHm:e.target.value} : (i+1)%prev.length===idx ? {...item,endHm:e.target.value}:item),
                          )
                        }
                        className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] dark:border-navy-700 dark:bg-navy-950"
                      />
                      <span>→</span>
                      <input
                        type="time"
                        value={sl.endHm}
                        onChange={(e) =>
                          setSlots((prev) =>
                            prev.map((item,i)=>i===idx?{...item,endHm:e.target.value}:i===(idx+1)%prev.length?{...item,startHm:e.target.value}:item),
                          )
                        }
                        className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] dark:border-navy-700 dark:bg-navy-950"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <Button type="submit" disabled={conflict||!config} size="sm">
              <Save className="h-3.5 w-3.5" /> Lưu khung giờ vận hành &amp; ngày chốt lương
            </Button>
          </form>
        </Card>
      ) : null}

      {tab === 'zalo' && (<Link to="/zalo" className="block rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm font-semibold text-blue-800">Zalo Bot Manager · Kết nối bot cá nhân →</Link>)}
      {tab === 'zalo' ? (
        <Card className="p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold">Cấu hình Zalo Official Account OpenAPI v3 (Giao tiếp 2 chiều)</h3>
            <Badge
              variant={
                tokenStatus === 'CONNECTED'
                  ? 'success'
                  : tokenStatus === 'ADAPTER_READY'
                    ? 'blue'
                    : tokenStatus === 'ERROR'
                      ? 'danger'
                      : 'warning'
              }
            >
              {tokenStatus}
            </Badge>
          </div>

          <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-300">
            <div className="font-bold text-[#17263B] dark:text-white">Hướng dẫn kết nối Zalo OA thật:</div>
            <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-[11px]">
              <li>
                Khai báo <code>ZALO_ACCESS_TOKEN</code>, <code>ZALO_REFRESH_TOKEN</code>, <code>ZALO_APP_SECRET</code> và <code>ZALO_WEBHOOK_SECRET</code> trong file <code>.env</code> của Server.
              </li>
              <li>
                Trỏ Webhook URL trên Zalo Developer Portal về <code>https://&lt;domain&gt;/api/zalo/webhook</code> (hệ thống tự xác thực chữ ký SHA-256 <code>X-ZEvent-Signature</code> và chống lặp sự kiện).
              </li>
              <li>
                Nhấn <b>“Xác minh kết nối thật (/v2.0/oa/getoa)”</b> bên dưới — hệ thống chỉ hiển thị <code>CONNECTED</code> khi Zalo OpenAPI xác nhận OA hợp lệ.
              </li>
            </ol>
            {verifiedAt ? (
              <div className="mt-1.5 text-[11px] font-semibold text-[#16A34A]">
                Đã xác minh lúc: {new Date(verifiedAt).toLocaleString('vi-VN')}
              </div>
            ) : (
              <div className="mt-1.5 text-[11px] font-semibold text-amber-600">
                Trạng thái thực tế: Chưa kết nối Zalo OA thật {lastError ? `(${lastError})` : ''}.
              </div>
            )}
          </div>

          <form onSubmit={handleSaveZalo} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold">Zalo OA ID</label>
                <input
                  value={oaId}
                  onChange={(e) => setOaId(e.target.value)}
                  placeholder="Nhập OA ID thực tế..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-navy-700 dark:bg-navy-900"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Zalo App ID</label>
                <input
                  value={appId}
                  onChange={(e) => setAppId(e.target.value)}
                  placeholder="Nhập App ID thực tế..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-navy-700 dark:bg-navy-900"
                />
              </div>
            </div>

            <label className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5 dark:border-navy-700">
              <span>
                <strong>Bật lịch tự động gửi báo cáo định kỳ</strong> (08:00 Đầu ngày • 08:30 Đi muộn • 12:00 Giữa ngày • 17:30 Cuối ngày • Tuần/Tháng)
              </span>
              <input
                type="checkbox"
                checked={autoScheduleEnabled}
                onChange={(e) => setAutoScheduleEnabled(e.target.checked)}
                className="accent-[#2563EB]"
              />
            </label>

            <div>
              <div className="mb-2 font-semibold">Danh sách người nhận được cấp quyền (Whitelist)</div>
              <div className="space-y-2">
                {recipients.map((r, idx) => (
                  <label
                    key={r.recipientId}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-navy-700"
                  >
                    <span>
                      <strong>{r.name}</strong> ({r.recipientId} • {r.role})
                    </span>
                    <input
                      type="checkbox"
                      checked={r.enabled}
                      onChange={(e) =>
                        setRecipients((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, enabled: e.target.checked } : item)),
                        )
                      }
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="sm">
                <Save className="h-3.5 w-3.5" /> Lưu cấu hình Zalo OA
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => void handleVerifyZalo()}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Xác minh kết nối thật (/v2.0/oa/getoa)
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {tab === 'security' ? (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold">Ma trận phân quyền RBAC &amp; Bảo vệ Dữ liệu nhạy cảm</h3>
              <Badge variant={failedLogins > 0 ? 'warning' : 'success'}>
                Đăng nhập thất bại (24h): {failedLogins}
              </Badge>
            </div>
            <div className="grid grid-cols-1 gap-2 text-xs md:grid-cols-3">
              {(Object.keys(ROLE_PERMISSIONS) as UserRole[]).map((role) => (
                <div key={role} className="rounded-xl bg-slate-50 p-3 dark:bg-navy-900">
                  <div className="font-bold text-[#2563EB]">
                    {ROLE_LABELS[role]} ({role})
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    {ROLE_PERMISSIONS[role].length} quyền được cấp
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="border-b border-slate-200 px-4 py-3 text-sm font-bold dark:border-navy-700">
              Nhật ký kiểm toán bảo mật (Audit Log)
            </div>
            {auditLogs.length === 0 ? (
              <div className="p-6">
                <EmptyState title="Chưa có bản ghi Audit Log hoặc thiếu quyền xem" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 dark:bg-navy-900/60">
                    <tr>
                      <th className="px-4 py-2">Thời gian</th>
                      <th className="px-4 py-2">Tài khoản</th>
                      <th className="px-4 py-2">Hành động</th>
                      <th className="px-4 py-2">Đối tượng</th>
                      <th className="px-4 py-2">Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
                    {auditLogs.map((l) => (
                      <tr key={l.id}>
                        <td className="whitespace-nowrap px-4 py-2 text-slate-400">
                          {new Date(l.createdAt).toLocaleString('vi-VN')}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2 font-semibold">
                          {l.actorUsername} ({l.actorRole})
                        </td>
                        <td className="whitespace-nowrap px-4 py-2">
                          <Badge variant="blue">{l.action}</Badge>
                        </td>
                        <td className="whitespace-nowrap px-4 py-2">
                          {l.resourceType}:{l.resourceId}
                        </td>
                        <td className="max-w-[260px] truncate px-4 py-2 text-slate-500">{l.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : null}
    </div>
  );
}
