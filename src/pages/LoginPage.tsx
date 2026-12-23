import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Box, Lock, ShieldCheck, User } from 'lucide-react';
import { useAuthStore } from '@/stores/useAuthStore';
import { useAppStore } from '@/stores/useAppStore';
import { Button } from '@/components/ui';

const QUICK_ACCOUNTS = [
  { label: 'Admin (Toàn quyền)', username: 'admin', pass: 'Admin@123' },
  { label: 'Giám đốc (Lưu Hoàng Thái)', username: 'director', pass: 'TechPC@123' },
  { label: 'Kinh doanh', username: 'sales', pass: 'TechPC@123' },
  { label: 'Kỹ thuật', username: 'tech', pass: 'TechPC@123' },
  { label: 'Kho linh kiện', username: 'warehouse', pass: 'TechPC@123' },
  { label: 'Kế toán', username: 'accounting', pass: 'TechPC@123' },
  { label: 'Nhân sự', username: 'hr', pass: 'TechPC@123' },
];

export function LoginPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const { login, loading } = useAuthStore();
  const addToast = useAppStore((s) => s.addToast);
  const [username, setUsername] = React.useState('admin');
  const [password, setPassword] = React.useState('Admin@123');
  const [error, setError] = React.useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await login(username, password);
      addToast({ type: 'success', title: 'Đăng nhập thành công', message: 'Chào mừng đến với TechPC Office 3D Premium.' });
      navigate(state?.from === '/bang-luong' ? '/bang-luong' : state?.from === '/bao-cao' ? '/bao-cao' : state?.from === '/zalo' ? '/zalo' : state?.from === '/office-3d' ? '/office-3d' : '/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#0B1524] via-[#17263B] to-[#0F1E36] p-4">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-white/10 bg-white shadow-2xl dark:bg-[#132136] md:grid-cols-2">
        <div className="flex flex-col justify-between bg-gradient-to-br from-[#0F1E36] to-[#17263B] p-8 text-white">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563EB] to-[#06B6D4]">
                <Box className="h-6 w-6 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-bold">TechPC Office 3D Premium</h1>
                <p className="text-xs text-[#06B6D4]">Enterprise Digital Twin &amp; Mini ERP</p>
              </div>
            </div>

            <div className="mt-8 space-y-4 text-sm text-slate-300">
              <p>
                Hệ thống quản trị doanh nghiệp và văn phòng ảo 3D hỗ trợ tư vấn cấu hình PC, kiểm tra tương thích 13 tiêu chí, lập báo giá và điều hành thời gian thực.
              </p>
              <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-xs space-y-1.5">
                <div className="font-semibold text-white">Ban Điều Hành TechPC</div>
                <div>Giám đốc: <span className="text-[#06B6D4]">Lưu Hoàng Thái</span></div>
                <div>Phó giám đốc: <span className="text-[#06B6D4]">Tạ Quang Sơn</span></div>
                <div>Quy mô: 16 khu vực chức năng • 30 nhân sự</div>
              </div>
            </div>
          </div>

          <div className="mt-8 flex items-center gap-2 text-xs text-slate-400">
            <ShieldCheck className="h-4 w-4 text-[#06B6D4]" />
            <span>Bảo mật RBAC, Scrypt Hash &amp; tách biệt Simulation / Live</span>
          </div>
        </div>

        <div className="p-8">
          <h2 className="text-xl font-bold text-[#17263B] dark:text-white">Đăng nhập hệ thống</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Sử dụng tài khoản phân quyền nội bộ TechPC
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Tên đăng nhập
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-[#17263B] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 dark:border-navy-700 dark:bg-navy-900 dark:text-white"
                  required
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Mật khẩu
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-[#17263B] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 dark:border-navy-700 dark:bg-navy-900 dark:text-white"
                  required
                />
              </div>
            </div>

            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">
                {error}
              </div>
            ) : null}

            <Button type="submit" className="w-full" size="lg" disabled={loading}>
              {loading ? 'Đang xác thực...' : 'Đăng nhập vào Dashboard'}
            </Button>
          </form>

          <div className="mt-6 border-t border-slate-200 pt-4 dark:border-navy-700">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Chọn nhanh tài khoản kiểm thử RBAC
            </p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_ACCOUNTS.map((acc) => (
                <button
                  key={acc.username}
                  type="button"
                  onClick={() => {
                    setUsername(acc.username);
                    setPassword(acc.pass);
                  }}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-[#2563EB] hover:text-[#2563EB] dark:border-navy-700 dark:bg-navy-900 dark:text-slate-300"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
