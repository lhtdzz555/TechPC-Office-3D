import React from 'react';
import { Link } from 'react-router-dom';
import { Bot, CalendarClock, CheckCircle2, Mic, RefreshCw, Send, ShieldAlert } from 'lucide-react';
import { apiRequest } from '@/api/client';
import { useAppStore } from '@/stores/useAppStore';
import { useErpStore } from '@/stores/useErpStore';
import { Badge, Button, Card, EmptyState, SkeletonBlock } from '@/components/ui';

interface BriefData {
  mode: 'SIMULATION' | 'LIVE';
  verdict: 'HEALTHY' | 'WARNING' | 'CRITICAL' | 'UNKNOWN';
  generatedAtIct: string;
  text: string;
}

interface ZaloMsg {
  id: number;
  direction: string;
  recipient_id: string;
  sender_name: string;
  message_text: string;
  status: string;
  is_simulated?: number;
  retry_count?: number;
  error_message?: string | null;
  created_at: string;
}

interface ScheduleRow {
  id: number;
  code: string;
  name: string;
  cron_expr: string;
  timezone: string;
  report_type: string;
  is_enabled: number;
  last_run_at: string | null;
  last_status: string | null;
}

interface ReportRunRow {
  id: number;
  schedule_code: string;
  verdict: string;
  delivery_status: string;
  created_at: string;
}

const QUICK_ZALO_CMDS = [
  'Ai đang làm việc?',
  'Doanh thu hôm nay bao nhiêu?',
  'Còn bao nhiêu RTX 5070?',
  'Hôm nay có sự cố gì?',
  'Đơn hàng nào đang quá hạn?',
  'Tổng hợp báo cáo cuối ngày.',
  'xem luong',
  'xem bao gia',
];

const TOKEN_BADGE_MAP: Record<string, { label: string; variant: 'success' | 'warning' | 'danger' | 'neutral' | 'blue' }> = {
  CONNECTED: { label: 'CONNECTED (Đã xác minh Zalo OA thật)', variant: 'success' },
  ADAPTER_READY: { label: 'ADAPTER_READY (Chờ xác minh OA)', variant: 'blue' },
  NOT_CONFIGURED: { label: 'NOT_CONFIGURED (Chưa kết nối OA thật)', variant: 'neutral' },
  TOKEN_EXPIRED: { label: 'TOKEN_EXPIRED (Token hết hạn)', variant: 'warning' },
  ERROR: { label: 'ERROR (Lỗi kết nối OA)', variant: 'danger' },
};

export function AssistantSection() {
  const { mode, setVoiceDrawerOpen, addToast } = useAppStore();
  const refreshTick = useErpStore((s) => s.refreshTick);
  const [messages, setMessages] = React.useState<ZaloMsg[]>([]);
  const [tokenStatus, setTokenStatus] = React.useState('NOT_CONFIGURED');
  const [lastError, setLastError] = React.useState<string | null>(null);
  const [queryText, setQueryText] = React.useState('Ai đang làm việc?');
  const [lastReply, setLastReply] = React.useState('');

  const loadZalo = React.useCallback(async () => {
    try {
      const res = await apiRequest<{
        settings: { tokenStatus: string; lastError?: string | null };
        messages: ZaloMsg[];
      }>('/api/zalo/config');
      setTokenStatus(res.settings.tokenStatus);
      setLastError(res.settings.lastError ?? null);
      setMessages(res.messages);
    } catch {
      // ignore
    }
  }, []);

  React.useEffect(() => {
    void loadZalo();
  }, [loadZalo, mode, refreshTick]);

  const handleSimulateQuery = async (cmd: string) => {
    try {
      const res = await apiRequest<{ reply: string; delivery?: { status: string; isSimulated: boolean } }>(
        '/api/zalo/simulate-query',
        {
          method: 'POST',
          body: JSON.stringify({ senderId: 'ZALO-DIR-001', text: cmd }),
        },
      );
      setLastReply(res.reply);
      addToast({
        type: 'success',
        title: `Zalo Bot 2.0 đã xử lý câu hỏi`,
        message: res.delivery?.isSimulated
          ? 'Đã phản hồi trong chế độ Sandbox (Không gửi vào Zalo thật).'
          : `Trạng thái gửi OA: ${res.delivery?.status ?? 'OK'}`,
      });
      void loadZalo();
    } catch (err) {
      addToast({ type: 'error', title: 'Lỗi truy vấn Zalo Bot', message: err instanceof Error ? err.message : '' });
    }
  };

  const handleVerifyConnection = async () => {
    try {
      const res = await apiRequest<{ ok: boolean; status: string; oaName?: string; message?: string; error?: string }>(
        '/api/zalo/verify',
        { method: 'POST' },
      );
      await loadZalo();
      if (res.ok) {
        addToast({
          type: 'success',
          title: 'Đã xác minh kết nối Zalo OA thành công',
          message: `Official Account: ${res.oaName || 'TechPC OA'}`,
        });
      } else {
        addToast({
          type: 'warning',
          title: `Chưa kết nối Zalo OA thật (${res.status})`,
          message: res.message || res.error || 'Vui lòng cấu hình ZALO_ACCESS_TOKEN hợp lệ trong .env.',
        });
      }
    } catch (err) {
      addToast({ type: 'error', title: 'Không thể xác minh OA', message: err instanceof Error ? err.message : '' });
    }
  };

  const handleRetryQueue = async () => {
    try {
      const res = await apiRequest<{ retried: number; succeeded: number }>('/api/zalo/retry', { method: 'POST' });
      addToast({
        type: 'info',
        title: 'Đã xử lý hàng đợi Retry Zalo',
        message: `Thử lại ${res.retried} tin nhắn • Thành công: ${res.succeeded}`,
      });
      void loadZalo();
    } catch (err) {
      addToast({ type: 'error', title: 'Lỗi chạy Retry', message: err instanceof Error ? err.message : '' });
    }
  };

  const statusMeta = TOKEN_BADGE_MAP[tokenStatus] ?? { label: tokenStatus, variant: 'warning' as const };

  return (
    <div className="space-y-4">
      <Link to="/zalo" className="block rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm font-semibold text-blue-800">Zalo Bot Manager · Xem kết nối và lịch báo cáo →</Link>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold">
              <Mic className="h-5 w-5 text-[#2563EB]" />
              <span>TechPC Intelligent Voice Assistant 2.0</span>
            </div>
            <Badge variant="blue">Đa lượt • Không dấu &amp; Có dấu</Badge>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            Hỗ trợ nhận diện ý định tiếng Việt tự nhiên, hỏi lại khi thiếu thông tin, triệu tập họp khẩn cấp, điều chỉnh đồng hồ vận hành, tra cứu đi muộn, chuẩn bị bảng lương và điều khiển 18 góc nhìn camera 3D qua API có kiểm tra RBAC.
          </p>
          <Button className="mt-4" onClick={() => setVoiceDrawerOpen(true)}>
            <Mic className="h-4 w-4" /> Mở bảng điều khiển Voice 2.0
          </Button>
        </Card>

        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold">
              <Bot className="h-5 w-5 text-[#06B6D4]" />
              <span>Zalo Official Account (tùy chọn)</span>
            </div>
            <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
          </div>

          {mode === 'SIMULATION' ? (
            <div className="mt-2 rounded-lg bg-blue-50 px-3 py-1.5 text-[11px] text-[#2563EB] dark:bg-blue-950/40 dark:text-cyan-300">
              🛡️ Cách ly an toàn: Dữ liệu Simulation tuyệt đối không gửi ra Zalo OA thật.
            </div>
          ) : tokenStatus !== 'CONNECTED' ? (
            <div className="mt-2 flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-[11px] text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              <span>Chưa xác minh kết nối Zalo OA thật{lastError ? `: ${lastError}` : '.'}</span>
            </div>
          ) : null}

          <div className="mt-2.5 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => void handleVerifyConnection()}>
              <CheckCircle2 className="h-3.5 w-3.5" /> Xác minh kết nối OA
            </Button>
            {mode === 'LIVE' ? (
              <Button size="sm" variant="outline" onClick={() => void handleRetryQueue()}>
                <RefreshCw className="h-3.5 w-3.5" /> Chạy hàng đợi Retry
              </Button>
            ) : null}
          </div>

          {mode==='SIMULATION' && <><div className="mt-3 flex flex-wrap gap-1.5">
            {QUICK_ZALO_CMDS.map((c) => (
              <button
                key={c}
                onClick={() => void handleSimulateQuery(c)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium hover:border-[#2563EB] hover:text-[#2563EB] dark:border-navy-700 dark:bg-navy-900"
              >
                {c}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSimulateQuery(queryText);
            }}
            className="mt-3 flex gap-2"
          >
            <input
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs dark:border-navy-700 dark:bg-navy-900"
              placeholder="Nhập câu hỏi Giám đốc gửi qua Zalo..."
            />
            <Button size="sm" type="submit">
              <Send className="h-3.5 w-3.5" /> Truy vấn
            </Button>
          </form>
          {lastReply ? (
            <pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-900 p-3 text-[11px] text-slate-100">
              {lastReply}
            </pre>
          ) : null}</>}
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 px-4 py-3 text-sm font-bold dark:border-navy-700">
          Nhật ký giao tiếp Zalo 2 chiều — Phân biệt Tin Mô phỏng &amp; Tin Gửi thật ({messages.length})
        </div>
        {messages.length === 0 ? (
          <div className="p-6">
            <EmptyState title="Chưa có tin nhắn Zalo nào" />
          </div>
        ) : (
          <div className="divide-y divide-slate-100 text-xs dark:divide-navy-800">
            {messages.slice(0, 15).map((m) => (
              <div key={m.id} className="flex items-start justify-between gap-4 px-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={m.direction === 'INBOUND' ? 'cyan' : 'blue'}>{m.direction}</Badge>
                    <Badge variant={m.is_simulated !== 0 ? 'demo' : 'success'}>
                      {m.is_simulated !== 0 ? 'TIN MÔ PHỎNG (SANDBOX)' : 'TIN THẬT (ZALO OA)'}
                    </Badge>
                    <span className="font-semibold">{m.sender_name}</span>
                    <span className="text-[11px] text-slate-400">({m.recipient_id})</span>
                  </div>
                  <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-slate-600 dark:text-slate-300">
                    {m.message_text}
                  </p>
                  {m.error_message ? (
                    <p className="mt-0.5 text-[11px] text-red-500">
                      Lỗi OA: {m.error_message} (Retry: {m.retry_count ?? 0})
                    </p>
                  ) : null}
                </div>
                <Badge
                  variant={
                    m.status === 'SENT_OA'
                      ? 'success'
                      : m.status.includes('ERROR') || m.status.includes('FAILED')
                        ? 'danger'
                        : 'neutral'
                  }
                >
                  {m.status}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export function LegacyReportsSection() {
  const { mode, addToast } = useAppStore();
  const refreshTick = useErpStore((s) => s.refreshTick);
  const [tab,setActiveSubTab]=React.useState('brief');

  const [loading, setLoading] = React.useState(true);
  const [brief, setBrief] = React.useState<BriefData | null>(null);
  const [schedules, setSchedules] = React.useState<ScheduleRow[]>([]);
  const [runs, setRuns] = React.useState<ReportRunRow[]>([]);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, sRes] = await Promise.all([
        apiRequest<BriefData>('/api/reports/brief?type=DAILY'),
        apiRequest<{ schedules: ScheduleRow[]; runs: ReportRunRow[] }>('/api/reports/schedules'),
      ]);
      setBrief(bRes);
      setSchedules(sRes.schedules);
      setRuns(sRes.runs);
    } catch (err) {
      addToast({ type: 'error', title: 'Lỗi tải Báo cáo', message: err instanceof Error ? err.message : '' });
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll, mode, refreshTick]);

  const [sending,setSending]=React.useState(false);
  const handleDispatch = async (scheduleCode: string) => {
    if(sending || mode!=='SIMULATION')return;
    setSending(true);
    try {
      await apiRequest('/api/reports/send',{method:'POST',body:JSON.stringify({scheduleCode})});
      addToast({type:'info',title:'Đã lưu bản mô phỏng trên máy.'});
      void loadAll();
    }catch(e){addToast({type:'error',title:e instanceof Error?e.message:'Không thể lưu.'});}
    finally{setSending(false);}
  };
  if (loading && !brief) return <SkeletonBlock className="h-80" />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5 rounded-xl border border-slate-200 bg-white p-1 dark:border-navy-700 dark:bg-[#132136]">
          <button
            onClick={() => setActiveSubTab('brief')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === 'brief' ? 'bg-[#2563EB] text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Bản chi tiết 10 mục
          </button>
          <button
            onClick={() => setActiveSubTab('schedules')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === 'schedules' ? 'bg-[#2563EB] text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Lịch báo cáo OA ({runs.length})
          </button>
        </div>

      </div>

      {tab === 'brief' && brief ? (
        <Card className="p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold">Báo cáo Tổng hợp Điều hành (10 mục chuẩn LabOps)</h3>
              <Badge
                variant={
                  brief.verdict === 'HEALTHY'
                    ? 'success'
                    : brief.verdict === 'CRITICAL'
                      ? 'danger'
                      : 'warning'
                }
              >
                VERDICT: {brief.verdict}
              </Badge>
            </div>
            <span className="text-xs text-slate-500">Tổng hợp: {brief.generatedAtIct}</span>
          </div>
          <pre className="max-h-[540px] overflow-auto whitespace-pre-wrap rounded-xl bg-[#0F1E36] p-4 font-mono text-xs leading-relaxed text-slate-100">
            {brief.text}
          </pre>
        </Card>
      ) : null}

      {tab === 'schedules' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="p-4">
            <div className="mb-3 flex items-center gap-2 font-bold">
              <CalendarClock className="h-4 w-4 text-[#2563EB]" />
              <span>Lịch OA riêng (tùy chọn)</span>
            </div>
            <div className="space-y-2 text-xs">
              {schedules.map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded-xl bg-slate-50 p-3 dark:bg-navy-900">
                  <div>
                    <div className="font-semibold">{s.name}</div>
                    <div className="text-[11px] text-slate-400">
                      Cron: {s.cron_expr} • {s.timezone} • Lần cuối:{' '}
                      {s.last_run_at ? new Date(s.last_run_at).toLocaleString('vi-VN') : 'Chưa chạy'}
                    </div>
                  </div>
                  {mode==='SIMULATION'&&<Button size="sm" disabled={sending} variant="outline" onClick={() => void handleDispatch(s.code)}>
                    Lưu mô phỏng
                  </Button>}
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-4">
            <div className="mb-3 font-bold">Lịch sử phát hành báo cáo ({runs.length})</div>
            {runs.length === 0 ? (
              <EmptyState title="Chưa có lần gửi báo cáo nào" />
            ) : (
              <div className="space-y-2 text-xs">
                {runs.map((r) => (
                  <div key={r.id} className="flex items-center justify-between rounded-xl bg-slate-50 p-3 dark:bg-navy-900">
                    <div>
                      <div className="font-semibold text-[#2563EB]">{r.schedule_code}</div>
                      <div className="text-[11px] text-slate-400">{new Date(r.created_at).toLocaleString('vi-VN')}</div>
                    </div>
                    <div className="flex gap-1.5">
                      <Badge variant={r.verdict === 'CRITICAL' ? 'danger' : 'warning'}>{r.verdict}</Badge>
                      <Badge
                        variant={
                          r.delivery_status.includes('LIVE')
                            ? 'success'
                            : r.delivery_status.includes('SIMULATED')
                              ? 'demo'
                              : 'warning'
                        }
                      >
                        {r.delivery_status}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : null}
    </div>
  );
}


