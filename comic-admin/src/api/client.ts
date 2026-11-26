import axios, { type AxiosRequestConfig } from 'axios';

export const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

const instance = axios.create({ baseURL: API_BASE, timeout: 30000 });

export const TOKEN_KEY = 'comic_admin_token';

type TokenListener = (token: string) => void;
let tokenListener: TokenListener | null = null;

/** auth store 启动时注册：token 静默刷新后同步内存态（client 不反向 import auth，避免循环依赖） */
export const setTokenListener = (listener: TokenListener | null): void => {
  tokenListener = listener;
};

const writeToken = (token: string): void => {
  localStorage.setItem(TOKEN_KEY, token);
  tokenListener?.(token);
};

instance.interceptors.request.use(config => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

/** 并发的多个 401 共享同一次刷新，避免重复请求 refresh 接口 */
let refreshing: Promise<string> | null = null;
const requestRefresh = (expiredToken: string): Promise<string> => {
  if (!refreshing) {
    refreshing = axios
      .post<{ token: string }>(
        `${API_BASE}/admin/auth/refresh`,
        undefined,
        { headers: { Authorization: `Bearer ${expiredToken}` }, timeout: 30000 },
      )
      .then(response => {
        const newToken = response.data?.token;
        if (!newToken) throw new Error('刷新登录凭证失败');
        writeToken(newToken);
        return newToken;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
};

instance.interceptors.response.use(
  response => response.data,
  async error => {
    const status = error?.response?.status;
    const raw = error?.response?.data?.message ?? error?.message ?? '请求失败';
    const message = Array.isArray(raw) ? raw.join('；') : String(raw);
    const config = error?.config as (AxiosRequestConfig & { _retry?: boolean }) | undefined;

    // 非 login / refresh 请求遇到 401：用当前 token 静默刷新后重放一次（_retry 防循环）
    const url: string = config?.url ?? '';
    const token = localStorage.getItem(TOKEN_KEY);
    if (
      status === 401 &&
      config &&
      token &&
      !config._retry &&
      !url.includes('/admin/auth/login') &&
      !url.includes('/admin/auth/refresh')
    ) {
      config._retry = true;
      try {
        await requestRefresh(token);
        // 重放时请求拦截器会用 localStorage 里的新 token 覆盖 Authorization
        return instance.request(config);
      } catch {
        // 刷新失败：落到下方清凭证 + 强跳登录
      }
    }

    if (status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem('comic_admin_user');
      if (!window.location.pathname.startsWith('/login')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(new Error(message));
  },
);

export const http = {
  get<T>(url: string, params?: Record<string, unknown>): Promise<T> {
    return instance.get(url, { params }) as unknown as Promise<T>;
  },
  post<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
    return instance.post(url, data, config) as unknown as Promise<T>;
  },
  patch<T>(url: string, data?: unknown): Promise<T> {
    return instance.patch(url, data) as unknown as Promise<T>;
  },
  put<T>(url: string, data?: unknown): Promise<T> {
    return instance.put(url, data) as unknown as Promise<T>;
  },
  delete<T>(url: string): Promise<T> {
    return instance.delete(url) as unknown as Promise<T>;
  },
};

/** 后端 API 的 origin：baseURL 为相对路径（如开发环境 /api）时取当前站点 origin，否则取 baseURL 自身的 origin */
export const apiOrigin = (): string => {
  if (API_BASE.startsWith('http')) {
    try {
      return new URL(API_BASE).origin;
    } catch {
      // 非法配置时退回当前站点
    }
  }
  return window.location.origin;
};

/** 把数据库里可能带旧域名的图片地址统一转成当前可访问的地址 */
export const mediaUrl = (value?: string | null): string => {
  if (!value) {
    return '';
  }
  try {
    const url = new URL(value, window.location.origin);
    return `${apiOrigin()}${url.pathname}`;
  } catch {
    return value;
  }
};
