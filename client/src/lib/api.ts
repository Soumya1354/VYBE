import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || '/api';
const API_ORIGIN = API_URL.startsWith('http') ? API_URL.replace(/\/api\/?$/, '') : '';

let accessToken: string | null = localStorage.getItem('vybe_access_token');

export function getAccessToken() {
  return accessToken;
}

export function setAccessToken(token: string | null) {
  accessToken = token;
  if (token) {
    localStorage.setItem('vybe_access_token', token);
  } else {
    localStorage.removeItem('vybe_access_token');
  }
}

export const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

let refreshPromise: Promise<string | null> | null = null;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    if (
      error.response?.status === 401 &&
      !original?._retry &&
      !String(original?.url || '').includes('/auth/login') &&
      !String(original?.url || '').includes('/auth/refresh') &&
      !String(original?.url || '').includes('/auth/register')
    ) {
      original._retry = true;
      if (!refreshPromise) {
        refreshPromise = axios
          .post(`${API_URL}/auth/refresh`, {}, { withCredentials: true })
          .then((res) => {
            const nextToken = res.data?.accessToken || null;
            setAccessToken(nextToken);
            return nextToken;
          })
          .catch(() => {
            setAccessToken(null);
            return null;
          })
          .finally(() => {
            refreshPromise = null;
          });
      }
      const nextToken = await refreshPromise;
      if (nextToken) {
        original.headers.Authorization = `Bearer ${nextToken}`;
        return api(original);
      }
    }
    return Promise.reject(error);
  }
);

export function authenticatedFileUrl(url: string, inline = false): string {
  const token = getAccessToken();
  const base = url.startsWith('http') ? url : `${API_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
  const params = new URLSearchParams();
  if (token) params.set('token', token);
  if (inline) params.set('inline', '1');
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}
