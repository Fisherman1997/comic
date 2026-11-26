import { create } from 'zustand';
import type { AdminUser } from './api/types';
import { TOKEN_KEY, setTokenListener } from './api/client';

const USER_KEY = 'comic_admin_user';
const WRITE_ROLES = ['super_admin', 'admin', 'operator'];

interface AuthState {
  token: string | null;
  user: AdminUser | null;
  setSession: (token: string, user: AdminUser) => void;
  setUser: (user: AdminUser) => void;
  logout: () => void;
  canWrite: () => boolean;
  isSuper: () => boolean;
}

const readUser = (): AdminUser | null => {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as AdminUser) : null;
  } catch {
    return null;
  }
};

export const useAuth = create<AuthState>((set, get) => ({
  token: localStorage.getItem(TOKEN_KEY),
  user: readUser(),
  setSession: (token, user) => {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    set({ token, user });
  },
  setUser: user => {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    set({ user });
  },
  logout: () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    set({ token: null, user: null });
  },
  canWrite: () => WRITE_ROLES.includes(get().user?.role ?? ''),
  isSuper: () => get().user?.role === 'super_admin',
}));

// 拦截器静默刷新 token 后同步内存态；client.ts 不反向依赖本文件，用回调注册避免循环 import
setTokenListener(token => useAuth.setState({ token }));
