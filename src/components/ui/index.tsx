import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Info,
  RefreshCw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-slate-200/80 bg-white shadow-card transition-colors dark:border-navy-700 dark:bg-[#132136] ${className}`}
    >
      {children}
    </div>
  );
}

export function Badge({
  children,
  variant = 'neutral',
  className = '',
}: {
  children: React.ReactNode;
  variant?: 'neutral' | 'blue' | 'cyan' | 'success' | 'warning' | 'danger' | 'demo';
  className?: string;
}) {
  const styles: Record<string, string> = {
    neutral: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    blue: 'bg-blue-50 text-blue-700 border border-blue-200/70 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
    cyan: 'bg-cyan-50 text-cyan-700 border border-cyan-200/70 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800',
    success: 'bg-emerald-50 text-emerald-700 border border-emerald-200/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
    warning: 'bg-amber-50 text-amber-700 border border-amber-200/70 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
    danger: 'bg-red-50 text-red-700 border border-red-200/70 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800',
    demo: 'bg-slate-100 text-slate-500 border border-slate-200 dark:bg-slate-800/80 dark:text-slate-400 dark:border-slate-700',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium ${styles[variant]} ${className}`}
    >
      {children}
    </span>
  );
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  disabled,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}) {
  const sizes: Record<string, string> = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-5 py-2.5 text-sm',
  };
  const variants: Record<string, string> = {
    primary:
      'bg-[#2563EB] text-white hover:bg-[#1D4ED8] shadow-sm disabled:bg-blue-400/60',
    secondary:
      'bg-[#17263B] text-white hover:bg-[#1E324D] dark:bg-slate-700 dark:hover:bg-slate-600',
    outline:
      'border border-slate-200 bg-white text-[#17263B] hover:bg-slate-50 dark:border-navy-700 dark:bg-[#132136] dark:text-slate-100 dark:hover:bg-navy-800',
    danger: 'bg-[#DC2626] text-white hover:bg-red-700',
    ghost:
      'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-navy-800',
  };
  return (
    <button
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 disabled:cursor-not-allowed disabled:opacity-60 ${sizes[size]} ${variants[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function SkeletonBlock({ className = 'h-24 w-full' }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-xl bg-slate-200/80 dark:bg-navy-800/80 ${className}`}
    />
  );
}

export function EmptyState({
  title = 'Chưa có dữ liệu',
  description = 'Không có bản ghi nào phù hợp với điều kiện hiện tại.',
  action,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-10 text-center dark:border-navy-700 dark:bg-navy-900/40">
      <Inbox className="mb-3 h-10 w-10 text-slate-400" />
      <p className="text-sm font-semibold text-[#17263B] dark:text-slate-100">{title}</p>
      <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50/70 px-6 py-8 text-center dark:border-red-900/60 dark:bg-red-950/30">
      <XCircle className="mb-2 h-9 w-9 text-[#DC2626]" />
      <p className="text-sm font-semibold text-[#DC2626] dark:text-red-300">Không thể tải dữ liệu</p>
      <p className="mt-1 max-w-md text-xs text-red-600/90 dark:text-red-300/80">{message}</p>
      {onRetry ? (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" /> Thử lại
        </Button>
      ) : null}
    </div>
  );
}

export function SearchFilterBar({
  search,
  onSearchChange,
  placeholder = 'Tìm kiếm...',
  children,
}: {
  search: string;
  onSearchChange: (val: string) => void;
  placeholder?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="relative min-w-[220px] flex-1 max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-[#17263B] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-100"
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export function Pagination({
  page,
  totalPages,
  totalItems,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  onPageChange: (p: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between border-t border-slate-200/80 px-4 py-3 text-xs text-slate-500 dark:border-navy-700 dark:text-slate-400">
      <span>Tổng {totalItems} bản ghi</span>
      <div className="flex items-center gap-1.5">
        <button
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="rounded-md border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40 dark:border-navy-700 dark:hover:bg-navy-800"
          aria-label="Trang trước"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        <span className="px-2 font-medium text-[#17263B] dark:text-slate-200">
          {page} / {totalPages}
        </span>
        <button
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="rounded-md border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40 dark:border-navy-700 dark:hover:bg-navy-800"
          aria-label="Trang sau"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function ToastContainer() {
  const toasts = useAppStore((s) => s.toasts);
  const removeToast = useAppStore((s) => s.removeToast);

  if (toasts.length === 0) return null;
  const icons = {
    success: <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />,
    warning: <AlertTriangle className="h-4 w-4 text-[#D97706]" />,
    error: <XCircle className="h-4 w-4 text-[#DC2626]" />,
    info: <Info className="h-4 w-4 text-[#2563EB]" />,
  };

  return (
    <div className="fixed bottom-4 right-4 z-[80] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-3 shadow-elevated dark:border-navy-700 dark:bg-[#132136]"
        >
          <div className="mt-0.5 shrink-0">{icons[t.type]}</div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#17263B] dark:text-slate-100">{t.title}</p>
            {t.message ? (
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{t.message}</p>
            ) : null}
          </div>
          <button
            onClick={() => removeToast(t.id)}
            className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-navy-800"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function ConfirmDialog() {
  const { confirmDialog, closeConfirm } = useAppStore();
  const [busy, setBusy] = React.useState(false);

  if (!confirmDialog.open) return null;

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await confirmDialog.onConfirm?.();
      if(useAppStore.getState().confirmDialog===confirmDialog)closeConfirm();
    } catch(error){
      useAppStore.getState().addToast({type:'error',title:'Chưa thể thực hiện',message:error instanceof Error?error.message:''});
      if(useAppStore.getState().confirmDialog===confirmDialog)closeConfirm();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-elevated dark:border-navy-700 dark:bg-[#132136]">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-[#D97706] dark:bg-amber-950/50">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-[#17263B] dark:text-white">
              {confirmDialog.title}
            </h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {confirmDialog.message}
            </p>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" size="sm" disabled={busy} onClick={closeConfirm}>
            Hủy bỏ
          </Button>
          <Button
            variant={confirmDialog.variant === 'danger' ? 'danger' : 'primary'}
            size="sm"
            disabled={busy}
            onClick={handleConfirm}
          >
            {busy ? 'Đang xử lý...' : confirmDialog.confirmLabel ?? 'Xác nhận'}
          </Button>
        </div>
      </div>
    </div>
  );
}
