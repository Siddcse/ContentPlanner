import { create } from 'zustand';
import { User } from '@/types';
import { authApi } from '@/services/api';

interface RegisterData {
  name: string;
  email: string;
  password: string;
  agencyName: string;
}

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  setUser: (user: User | null) => void;
  login: (email: string, password: string) => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  logout: () => Promise<void>;
  getMe: () => Promise<void>;
  clearUser: () => void;
}

const persistClientSession = (token?: string) => {
  if (typeof window === 'undefined') return;
  if (token) {
    window.localStorage.setItem('socialflow_token', token);
  }
  document.cookie = 'sf_auth=1; path=/; max-age=604800; SameSite=Lax';
};

const clearClientSession = () => {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem('socialflow_token');
  document.cookie = 'sf_auth=; path=/; max-age=0; SameSite=Lax';
};

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  isLoading: true,

  setUser: (user) =>
    set({
      user,
      isAuthenticated: !!user,
      isLoading: false,
    }),

  login: async (email, password) => {
    set({ isLoading: true });
    try {
      const response = await authApi.login({ email, password });
      const user = response?.data?.user || response?.user || response?.data || null;
      const token = response?.token || response?.data?.token;
      if (user) persistClientSession(token);
      set({
        user,
        isAuthenticated: !!user,
        isLoading: false,
      });
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  register: async (data) => {
    set({ isLoading: true });
    try {
      const response = await authApi.register(data);
      const user = response?.data?.user || response?.user || response?.data || null;
      const token = response?.token || response?.data?.token;
      if (user) persistClientSession(token);
      set({
        user,
        isAuthenticated: !!user,
        isLoading: false,
      });
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  logout: async () => {
    try {
      await authApi.logout();
    } finally {
      clearClientSession();
      set({
        user: null,
        isAuthenticated: false,
        isLoading: false,
      });
    }
  },

  getMe: async () => {
    set({ isLoading: true });
    try {
      const response = await authApi.getMe();
      const user = response?.data?.user || response?.data || response?.user || null;
      if (user) persistClientSession();
      set({
        user,
        isAuthenticated: !!user,
        isLoading: false,
      });
    } catch {
      clearClientSession();
      set({
        user: null,
        isAuthenticated: false,
        isLoading: false,
      });
    }
  },

  clearUser: () => {
    clearClientSession();
    set({
      user: null,
      isAuthenticated: false,
      isLoading: false,
    });
  },
}));
