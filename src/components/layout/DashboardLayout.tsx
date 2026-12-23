import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Box,
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Cpu,
  FileText,
  Home,
  LogOut,
  Mic,
  Moon,
  Search,
  Settings,
  Sparkles,
  Sun,
  Users,
  Wallet,
} from 'lucide-react';
import { useAppStore, type DashboardGroup } from '@/stores/useAppStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useErpStore } from '@/stores/useErpStore';
import {apiRequest} from '@/api/client';
import { hasPermission,ROLE_LABELS } from '@shared/rbac';

interface MenuItemDef {
  id: DashboardGroup;
  label: string;
  icon: React.ReactNode;
  subTabs?: Array<{ id: string; label: string }>;
}

const MENU_GROUPS: MenuItemDef[] = [
  { id: 'overview', label: 'Tổng quan', icon: <Home className="h-4 w-4" /> },
  { id: 'office3d', label: 'Văn phòng 3D', icon: <Box className="h-4 w-4" /> },
  {
    id: 'sales',
    label: 'Kinh doanh',
    icon: <BarChart3 className="h-4 w-4" />,
    subTabs: [
      { id: 'cases', label: 'Hồ sơ & Kịch bản' },
      { id: 'customers', label: 'Khách hàng' },
      { id: 'quotations', label: 'Báo giá & PDF' },
      { id: 'orders', label: 'Đơn hàng' },
    ],
  },
  {
    id: 'warehouse_tech',
    label: 'Kho & kỹ thuật',
    icon: <Cpu className="h-4 w-4" />,
    subTabs: [
      { id: 'catalog', label: 'Linh kiện & Tương thích' },
      { id: 'inventory', label: 'Xuất nhập & Giữ kho' },
      { id: 'suppliers', label: 'Nhà cung cấp' },
      { id: 'assembly', label: 'Lắp ráp & Bảo hành' },
    ],
  },
  {
    id: 'hr_payroll',
    label: 'Nhân sự & lương',
    icon: <Users className="h-4 w-4" />,
    subTabs: [
      { id: 'employees', label: '30 Hồ sơ nhân sự' },
      { id: 'attendance', label: 'Chấm công & KPI' },
      { id: 'payroll', label: 'Bảng lương & Xuất file' },
    ],
  },
  {
    id: 'finance',
    label: 'Tài chính',
    icon: <Wallet className="h-4 w-4" />,
    subTabs: [
      { id: 'pnl', label: 'Doanh thu & Lợi nhuận' },
      { id: 'payments', label: 'Theo dõi thanh toán' },
    ],
  },
  { id: 'assistant', label: 'Trợ lý điều hành', icon: <Sparkles className="h-4 w-4" /> },
  {
    id: 'reports',
    label: 'Báo cáo',
    icon: <FileText className="h-4 w-4" />,
    subTabs: [
      { id: 'brief', label: 'Gửi báo cáo qua Zalo' },
      { id: 'schedules', label: 'Lịch & Lịch sử gửi' },
    ],
  },
  {
    id: 'settings',
    label: 'Cài đặt',
    icon: <Settings className="h-4 w-4" />,
    subTabs: [
      { id: 'environment', label: 'Simulation / Live & Sao lưu' },
      { id: 'working_time', label: 'Lịch làm việc & kỳ lương' },
      { id: 'zalo', label: 'Zalo Bot & OA' },
      { id: 'security', label: 'RBAC & Audit Log' },
    ],
  },
];

type Result={label:string;group:DashboardGroup;tab?:string;code?:string};
function plain(s:string){
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('đ','d').trim();
}
function useSearch(query:string){
  const user=useAuthStore(s=>s.user);
  const tick=useErpStore(s=>s.refreshTick);
  const [rows,setRows]=React.useState<Result[]>([]);
  const q=plain(query);
  const enabled=!!q;
  React.useEffect(()=>{
    if(!enabled || !user)return;
    let active=true;
    type Item={code:string;fullName:string;title:string;sku:string;name:string};
    const list=async(path:string,group:DashboardGroup,tab:string):Promise<Result[]>=>{
      const data=await apiRequest<Record<string,Item[]>>('/api/'+path);
      return data[path].map(x=>({group,tab,code:x.sku||x.code,label:(x.sku||x.code)+' · '+(x.fullName||x.title||x.name)}));
    };
    const tasks=[list('employees','hr_payroll','employees')];
    if(hasPermission(user.role,'catalog:read'))tasks.push(list('components','warehouse_tech','catalog'));
    if(hasPermission(user.role,'cases:read'))tasks.push(list('cases','sales','cases'),list('customers','sales','customers'));
    void Promise.allSettled(tasks).then(results=>{
      if(active)setRows(results.flatMap(x=>x.status==='fulfilled'?x.value:[]));
    });
    return ()=>{active=false;};
  },[enabled,tick,user]);
  const links=MENU_GROUPS.flatMap(item=>[{group:item.id,label:item.label,tab:item.subTabs?.[0]?.id},
    ...(item.subTabs??[]).map(t=>({group:item.id,label:t.label,tab:t.id}))]);
  return [...links,...rows].filter(item=>plain(item.label).includes(q)).slice(0,9);
}

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const {
    mode,
    setMode,
    theme,
    toggleTheme,
    sidebarCollapsed,
    setSidebarCollapsed,
    activeGroup,
    activeSubTab,
    setActiveGroup,
    setActiveSubTab,
    globalSearch,
    setGlobalSearch,
    setVoiceDrawerOpen,
  } = useAppStore();
  const { user, logout } = useAuthStore();
  const overview = useErpStore((s) => s.overview);
  const [expandedGroup, setExpandedGroup] = React.useState<DashboardGroup | null>(activeGroup);
  const [notifOpen, setNotifOpen] = React.useState(false);

  const results=useSearch(globalSearch);
  const choose=(item:Result)=>{
    setGlobalSearch('');
    if(item.group==='office3d'){navigate('/office-3d');return;}
    setActiveGroup(item.group,item.tab);
    setExpandedGroup(item.group);
    useAppStore.setState({filterCode:item.code??''});
  };
  const handleGroupClick = (item: MenuItemDef) => {
    if (item.id === 'office3d') {
      navigate('/office-3d');
      return;
    }
    const defaultSub = item.subTabs?.[0]?.id ?? '';
    setActiveGroup(item.id, activeGroup === item.id && activeSubTab ? activeSubTab : defaultSub);
    setExpandedGroup((prev) => (prev === item.id ? null : item.id));
  };

  return (
    <div className="flex min-h-screen bg-[#F1F5F9] text-[#17263B] dark:bg-[#0B1524] dark:text-slate-100">
      {/* Dark Navy Collapsible Sidebar */}
      <aside
        className={`relative flex shrink-0 flex-col bg-gradient-to-b from-[#0F1E36] via-[#132541] to-[#17263B] text-white transition-all duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
          <button
            onClick={() => setActiveGroup('overview')}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563EB] to-[#06B6D4] shadow-md">
              <Box className="h-5 w-5 text-white" />
            </div>
            {!sidebarCollapsed ? (
              <div className="leading-tight">
                <div className="text-sm font-bold tracking-tight">TechPC</div>
                <div className="text-xs font-semibold text-[#06B6D4]">Office 3D</div>
              </div>
            ) : null}
          </button>
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            title={sidebarCollapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
          >
            {sidebarCollapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4">
          {MENU_GROUPS.map((item) => {
            const isActive = activeGroup === item.id;
            const isExpanded = expandedGroup === item.id || isActive;
            return (
              <div key={item.id}>
                <button
                  onClick={() => handleGroupClick(item)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-[#2563EB] text-white shadow-md shadow-blue-600/25'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                  title={sidebarCollapsed ? item.label : undefined}
                >
                  <span className="flex items-center gap-3">
                    <span className="shrink-0">{item.icon}</span>
                    {!sidebarCollapsed ? <span className="truncate">{item.label}</span> : null}
                  </span>
                  {!sidebarCollapsed && item.subTabs ? (
                    isExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5 opacity-80" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 opacity-60" />
                    )
                  ) : null}
                </button>

                {!sidebarCollapsed && item.subTabs && isExpanded ? (
                  <div className="mt-1 space-y-0.5 pl-9 pr-1">
                    {item.subTabs.map((sub) => {
                      const subActive = isActive && (activeSubTab === sub.id || (!activeSubTab && sub === item.subTabs![0]));
                      return (
                        <button
                          key={sub.id}
                          onClick={() => {
                            setActiveGroup(item.id, sub.id);
                            setActiveSubTab(sub.id);
                          }}
                          className={`block w-full rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                            subActive
                              ? 'bg-white/15 font-semibold text-[#06B6D4]'
                              : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                          }`}
                        >
                          {sub.label}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })}
        </nav>

        {!sidebarCollapsed ? (
          <div className="border-t border-white/10 p-3 text-[11px] text-slate-400">
            <div className="flex items-center justify-between">
              <span>Môi trường</span>
              <span
                className={`rounded-full px-2 py-0.5 font-semibold ${
                  mode === 'SIMULATION'
                    ? 'bg-cyan-500/20 text-[#06B6D4]'
                    : 'bg-emerald-500/20 text-emerald-300'
                }`}
              >
                {mode === 'SIMULATION' ? 'Mô phỏng' : 'Live'}
              </span>
            </div>
          </div>
        ) : null}
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md dark:border-navy-700 dark:bg-[#132136]/90 lg:px-6">
          <div className="flex flex-1 items-center gap-3">
            <div className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={globalSearch}
                onKeyDown={e=>{
                  if(e.key==='Escape')setGlobalSearch('');
                  if(e.key==='Enter' && results.length)choose(results[0]);
                }}
                onBlur={e=>{if(!e.currentTarget.parentElement?.contains(e.relatedTarget))setGlobalSearch('');}}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Tìm kiếm chức năng, hồ sơ, linh kiện, nhân sự..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-2 pl-9 pr-3 text-sm text-[#17263B] placeholder:text-slate-400 focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-100"
              />
              {globalSearch.trim() && <div className="absolute left-0 top-full z-50 mt-1 max-h-80 w-full overflow-y-auto rounded-xl border bg-white p-1 text-sm shadow-xl dark:bg-slate-900">
                {results.length?results.map((row,i)=><button key={i} type="button"
                  onMouseDown={e=>e.preventDefault()} onClick={()=>choose(row)}
                  className="block w-full truncate rounded-lg px-3 py-2 text-left hover:bg-blue-50 hover:text-blue-700">{row.label}</button>)
                  : <p className="p-3 text-slate-500">Chưa có kết quả phù hợp</p>}
              </div>}
            </div>

            {/* Simulation vs Live Switcher */}
            <div className="hidden items-center rounded-xl border border-slate-200 bg-slate-100 p-0.5 dark:border-navy-700 dark:bg-navy-900 sm:flex">
              <button
                onClick={() => setMode('SIMULATION')}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                  mode === 'SIMULATION'
                    ? 'bg-white text-[#2563EB] shadow-sm dark:bg-navy-800 dark:text-[#06B6D4]'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                }`}
              >
                Simulation
              </button>
              <button
                onClick={() => setMode('LIVE')}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                  mode === 'LIVE'
                    ? 'bg-[#16A34A] text-white shadow-sm'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                }`}
              >
                Live
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              aria-label="Bấm để nói lệnh tiếng Việt" onClick={() => setVoiceDrawerOpen(true,true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200/80 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-[#2563EB] transition-colors hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300"
            >
              <Mic className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Voice</span>
            </button>

            <button
              onClick={toggleTheme}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-navy-700 dark:text-slate-300 dark:hover:bg-navy-800"
              title={theme === 'light' ? 'Chuyển Dark Mode' : 'Chuyển Light Mode'}
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            <div className="relative">
              <button
                onClick={() => setNotifOpen((v) => !v)}
                className="relative rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-navy-700 dark:text-slate-300 dark:hover:bg-navy-800"
                title="Cảnh báo hệ thống"
              >
                <Bell className="h-4 w-4" />
                {(overview?.alerts.length ?? 0) > 0 ? (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#DC2626]" />
                ) : null}
              </button>
              {notifOpen ? (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-elevated dark:border-navy-700 dark:bg-[#132136]">
                  <div className="mb-2 flex items-center justify-between text-xs font-semibold">
                    <span>Thông báo &amp; Cảnh báo</span>
                    <button
                      onClick={() => {
                        setNotifOpen(false);
                        setActiveGroup('overview');
                      }}
                      className="text-[#2563EB] hover:underline"
                    >
                      Đóng
                    </button>
                  </div>
                  <div className="space-y-2">
                    {(overview?.alerts ?? []).length === 0 ? (
                      <p className="text-xs text-slate-400">Không có cảnh báo mới.</p>
                    ) : (
                      overview?.alerts.map((a) => (
                        <div key={a.id} className="rounded-lg bg-slate-50 p-2 text-xs dark:bg-navy-900">
                          <div className="font-semibold text-[#17263B] dark:text-white">
                            [{a.level}] {a.title}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">{a.detail}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="flex items-center gap-2 border-l border-slate-200 pl-2.5 dark:border-navy-700">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#2563EB] to-[#06B6D4] text-xs font-bold text-white">
                {user?.fullName?.slice(0, 1) ?? 'T'}
              </div>
              <div className="hidden text-left leading-tight md:block">
                <div className="max-w-[180px] truncate text-xs font-semibold">{user?.fullName}</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  {user ? ROLE_LABELS[user.role] : ''}
                </div>
              </div>
              <button
                onClick={logout}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#DC2626] dark:hover:bg-red-950/40"
                title="Đăng xuất"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
