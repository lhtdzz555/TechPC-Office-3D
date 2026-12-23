import { create } from 'zustand';
import type { AuthUser } from '@shared/types';
import { ApiError,apiRequest, bindApiGetters } from '../api/client';

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  restore: () => Promise<void>;
}

const STORAGE_KEY = 'techpc_auth_v1';

function loadSaved(): { token: string | null; user: AuthUser | null } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { token: null, user: null };
    return JSON.parse(raw) as { token: string | null; user: AuthUser | null };
  } catch {
    return { token: null, user: null };
  }
}

const initial = loadSaved();

export const useAuthStore = create<AuthState>((set, get) => ({
  token: initial.token,
  user: initial.user,
  loading: false,

  login: async (username, password) => {
    set({ loading: true });
    try {
      const data = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: data.token, user: data.user }));
      set({ token: data.token, user: data.user, loading: false });
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  logout: () => {
    localStorage.removeItem(STORAGE_KEY);
    set({ token: null, user: null });
  },

  restore: async () => {
    const token = get().token;
    if (!token) return;
    try {
      const data = await apiRequest<{ user: AuthUser }>('/api/auth/me');
      if(token===get().token)set({user:data.user});
    } catch(error) {
      if(token!==get().token || !(error instanceof ApiError) || error.status!==401)return;
      localStorage.removeItem(STORAGE_KEY);
      set({ token: null, user: null });
    }
  },
}));

export function initApiAuthBinding(getMode: () => 'SIMULATION' | 'LIVE'): void {
  bindApiGetters(() => useAuthStore.getState().token, getMode);
}
