import { create } from 'zustand';
import type { AppMode } from '@shared/types';
import { initApiAuthBinding } from './useAuthStore';

export type DashboardGroup =
  | 'overview'
  | 'office3d'
  | 'sales'
  | 'warehouse_tech'
  | 'hr_payroll'
  | 'finance'
  | 'assistant'
  | 'reports'
  | 'settings';

export interface ToastItem {
  id: string;
  type: 'success' | 'warning' | 'error' | 'info';
  title: string;
  message?: string;
}

export interface ConfirmDialogState {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  variant?: 'danger' | 'primary';
  onConfirm?: () => void | Promise<void>;
}

interface AppState {
  mode: AppMode;
  theme: 'light' | 'dark';
  sidebarCollapsed: boolean;
  activeGroup: DashboardGroup;
  activeSubTab: string;
  globalSearch: string;
  filterCode:string;
  voiceDrawerOpen: boolean;
  toasts: ToastItem[];
  confirmDialog: ConfirmDialogState;
  setMode: (mode: AppMode) => void;
  toggleTheme: () => void;
  setSidebarCollapsed: (v: boolean) => void;
  setActiveGroup: (group: DashboardGroup, subTab?: string) => void;
  setActiveSubTab: (subTab: string) => void;
  setGlobalSearch: (q: string) => void;
  setVoiceDrawerOpen: (open: boolean, listen?:boolean) => void;
  addToast: (toast: Omit<ToastItem, 'id'>) => void;
  removeToast: (id: string) => void;
  openConfirm: (cfg: Omit<ConfirmDialogState, 'open'>) => void;
  closeConfirm: () => void;
}

const savedTheme = (localStorage.getItem('techpc_theme') as 'light' | 'dark') || 'light';
const savedMode = (localStorage.getItem('techpc_mode') as AppMode) || 'SIMULATION';

if (typeof document !== 'undefined') {
  document.documentElement.classList.toggle('dark', savedTheme === 'dark');
}

export const useAppStore = create<AppState>((set, get) => ({
  mode: savedMode,
  theme: savedTheme,
  sidebarCollapsed: false,
  activeGroup: 'overview',
  activeSubTab: '',
  globalSearch: '',
  filterCode:'',
  voiceDrawerOpen: false,
  toasts: [],
  confirmDialog: { open: false, title: '', message: '' },

  setMode: (mode) => {
    localStorage.setItem('techpc_mode', mode);
    set({ mode,globalSearch:'',filterCode:'' });
    get().addToast({
      type: mode === 'SIMULATION' ? 'info' : 'warning',
      title: mode === 'SIMULATION' ? 'Đã chuyển sang Chế độ Mô phỏng (Simulation)' : 'Đã chuyển sang Chế độ Dữ liệu Thật (Live)',
      message: mode === 'SIMULATION' ? 'Mọi thao tác diễn ra trên CSDL techpc_sim.db độc lập.' : 'Đang thao tác trực tiếp trên CSDL techpc_live.db.',
    });
  },

  toggleTheme: () => {
    const next = get().theme === 'light' ? 'dark' : 'light';
    localStorage.setItem('techpc_theme', next);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', next === 'dark');
    }
    set({ theme: next });
  },

  setSidebarCollapsed: (v) => set({ sidebarCollapsed: v }),

  setActiveGroup: (group, subTab) =>
    set({
      activeGroup: group,filterCode:'',globalSearch:'',
      activeSubTab: subTab ?? '',
    }),

  setActiveSubTab: (subTab) => set({ activeSubTab: subTab }),
  setGlobalSearch: (q) => set({ globalSearch: q }),
  setVoiceDrawerOpen: (open,listen=false) => {
    set({ voiceDrawerOpen: open });
    if(open && listen)window.dispatchEvent(new Event('techpc-listen'));
  },

  addToast: (toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-4), { ...toast, id }] }));
    setTimeout(() => {
      get().removeToast(id);
    }, 4500);
  },

  removeToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  openConfirm: (cfg) => set({ confirmDialog: { ...cfg, open: true } }),
  closeConfirm: () => set({ confirmDialog: { open: false, title: '', message: '' } }),
}));

initApiAuthBinding(() => useAppStore.getState().mode);
