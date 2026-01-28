import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { adminApi } from '../services/api';

interface AdminState {
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  admin: {
    username: string;
    role: 'admin';
  } | null;
  
  // Actions
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  initialize: () => void;
}

export const useAdminStore = create<AdminState>()(
  persist(
    (set, get) => ({
      token: null,
      isAuthenticated: false,
      isLoading: false,
      admin: null,
      
      login: async (username, password) => {
        set({ isLoading: true });
        try {
          const res = await adminApi.login(username, password);
          const { token, admin } = res.data.data;
          localStorage.setItem('admin_token', token);
          set({ token, admin, isAuthenticated: true, isLoading: false });
        } catch (error) {
          set({ isLoading: false });
          throw error;
        }
      },
      
      logout: () => {
        localStorage.removeItem('admin_token');
        set({ token: null, admin: null, isAuthenticated: false });
      },
      
      initialize: () => {
        const token = get().token || localStorage.getItem('admin_token');
        if (token) {
          set({ token, isAuthenticated: true });
        }
      },
    }),
    {
      name: 'admin-storage',
      partialize: (state) => ({ token: state.token }),
    }
  )
);
