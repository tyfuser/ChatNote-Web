import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User } from '../types';
import { authApi } from '../services/api';

interface BetaInfo {
  isBetaUser: boolean;
  apiAssigned: boolean;
  message: string;
}

interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isInitialized: boolean;
  isAuthenticated: boolean;
  lastBetaInfo: BetaInfo | null;
  
  // Actions
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string, inviteCode?: string) => Promise<BetaInfo | null>;
  logout: () => void;
  fetchUser: () => Promise<void>;
  updateProfile: (data: { name?: string; avatar?: string; bio?: string }) => Promise<void>;
  setToken: (token: string) => void;
  initialize: () => Promise<void>;
  clearBetaInfo: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      isLoading: false,
      isInitialized: false,
      isAuthenticated: false,
      lastBetaInfo: null,
      
      login: async (email, password) => {
        set({ isLoading: true });
        try {
          const res = await authApi.login({ email, password });
          const { user, token } = res.data.data;
          localStorage.setItem('token', token);
          set({ user, token, isAuthenticated: true, isLoading: false });
        } catch (error) {
          set({ isLoading: false });
          throw error;
        }
      },
      
      register: async (email, password, name, inviteCode) => {
        set({ isLoading: true });
        try {
          const res = await authApi.register({ email, password, name, inviteCode });
          const { user, token, betaInfo } = res.data.data;
          localStorage.setItem('token', token);
          set({ user, token, isAuthenticated: true, isLoading: false, lastBetaInfo: betaInfo || null });
          return betaInfo || null;
        } catch (error) {
          set({ isLoading: false });
          throw error;
        }
      },
      
      clearBetaInfo: () => {
        set({ lastBetaInfo: null });
      },
      
      logout: () => {
        localStorage.removeItem('token');
        set({ user: null, token: null, isAuthenticated: false });
      },
      
      fetchUser: async () => {
        const token = get().token || localStorage.getItem('token');
        if (!token) {
          set({ isAuthenticated: false, isInitialized: true });
          return;
        }
        
        set({ isLoading: true });
        try {
          const res = await authApi.getMe();
          set({ user: res.data.data, isAuthenticated: true, isLoading: false, isInitialized: true });
        } catch {
          localStorage.removeItem('token');
          set({ user: null, token: null, isAuthenticated: false, isLoading: false, isInitialized: true });
        }
      },
      
      initialize: async () => {
        const token = get().token || localStorage.getItem('token');
        if (!token) {
          set({ isAuthenticated: false, isInitialized: true, isLoading: false });
          return;
        }
        
        set({ isLoading: true, token });
        try {
          const res = await authApi.getMe();
          set({ user: res.data.data, isAuthenticated: true, isLoading: false, isInitialized: true });
        } catch {
          localStorage.removeItem('token');
          set({ user: null, token: null, isAuthenticated: false, isLoading: false, isInitialized: true });
        }
      },
      
      updateProfile: async (data) => {
        const res = await authApi.updateProfile(data);
        set({ user: res.data.data });
      },
      
      setToken: (token) => {
        localStorage.setItem('token', token);
        set({ token, isAuthenticated: true });
      },
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({ token: state.token }),
    }
  )
);
