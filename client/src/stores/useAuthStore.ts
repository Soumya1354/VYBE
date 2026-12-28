import { create } from 'zustand';
import { api, getAccessToken, setAccessToken } from '@/lib/api';
import { getOrCreateIdentityKeys } from '@/lib/crypto';
import { connectSocket, disconnectSocket } from '@/lib/socket';
import type { AccentColor, ThemeMode, User } from '@/types';

interface AuthState {
  user: User | null;
  sessionId: string | null;
  loading: boolean;
  initialized: boolean;
  devVerificationToken: string | null;
  init: () => Promise<void>;
  login: (identifier: string, password: string) => Promise<void>;
  register: (payload: { username: string; displayName: string; email: string; password: string }) => Promise<void>;
  loginWithGoogle: (credential: string) => Promise<boolean>;
  verifyOtp: (payload: { phone: string; code: string; displayName?: string; email?: string }) => Promise<boolean>;
  logout: () => Promise<void>;
  updateUser: (patch: Partial<User>) => void;
  applyAppearance: (theme: ThemeMode, accent: AccentColor) => void;
}

function syncDomAppearance(theme: ThemeMode, accent: AccentColor) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.accent = accent;
  if (theme === 'dark') root.classList.add('dark');
  else root.classList.remove('dark');
}

async function setupE2EEKeys(user: User) {
  try {
    const keys = await getOrCreateIdentityKeys(user.id);
    if (keys?.publicKeyJwk) {
      await api.put('/auth/public-key', {
        publicKeyJwk: {
          kty: 'EC',
          crv: 'P-256',
          x: keys.publicKeyJwk.x,
          y: keys.publicKeyJwk.y,
        },
      });
    }
  } catch (err) {
    console.warn('[E2EE] Key setup warning:', err);
  }
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  sessionId: null,
  loading: false,
  initialized: false,
  devVerificationToken: null,

  init: async () => {
    const token = getAccessToken();
    try {
      if (token) {
        const res = await api.get('/auth/me');
        const user: User = res.data.user;
        syncDomAppearance(user.theme || 'dark', user.accentColor || 'violet');
        set({ user, sessionId: res.data.sessionId, initialized: true });
        connectSocket();
        void setupE2EEKeys(user);
        return;
      }
      // Attempt silent refresh from HTTP-only cookie
      const ref = await api.post('/auth/refresh');
      if (ref.data?.accessToken && ref.data?.user) {
        setAccessToken(ref.data.accessToken);
        const user: User = ref.data.user;
        syncDomAppearance(user.theme || 'dark', user.accentColor || 'violet');
        set({ user, sessionId: ref.data.sessionId, initialized: true });
        connectSocket();
        void setupE2EEKeys(user);
        return;
      }
    } catch {
      setAccessToken(null);
    }
    syncDomAppearance('dark', 'violet');
    set({ user: null, initialized: true });
  },

  login: async (identifier, password) => {
    set({ loading: true });
    try {
      const res = await api.post('/auth/login', { identifier, password });
      setAccessToken(res.data.accessToken);
      const user: User = res.data.user;
      syncDomAppearance(user.theme || 'dark', user.accentColor || 'violet');
      set({ user, sessionId: res.data.sessionId, loading: false, devVerificationToken: null });
      connectSocket();
      void setupE2EEKeys(user);
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  register: async (payload) => {
    set({ loading: true });
    try {
      const res = await api.post('/auth/register', payload);
      setAccessToken(res.data.accessToken);
      const user: User = res.data.user;
      localStorage.setItem('vybe_has_registered', 'true');
      syncDomAppearance(user.theme || 'dark', user.accentColor || 'violet');
      set({
        user,
        sessionId: res.data.sessionId,
        loading: false,
        devVerificationToken: res.data.devVerificationToken || null,
      });
      connectSocket();
      void setupE2EEKeys(user);
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  loginWithGoogle: async (credential) => {
    set({ loading: true });
    try {
      const res = await api.post('/auth/google', { credential });
      setAccessToken(res.data.accessToken);
      const user: User = res.data.user;
      localStorage.setItem('vybe_has_registered', 'true');
      syncDomAppearance(user.theme || 'dark', user.accentColor || 'violet');
      set({ user, sessionId: res.data.sessionId, loading: false, devVerificationToken: null });
      connectSocket();
      void setupE2EEKeys(user);
      return Boolean(res.data.isNew);
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  verifyOtp: async (payload) => {
    set({ loading: true });
    try {
      const res = await api.post('/auth/otp/verify', payload);
      setAccessToken(res.data.accessToken);
      const user: User = res.data.user;
      localStorage.setItem('vybe_has_registered', 'true');
      syncDomAppearance(user.theme || 'dark', user.accentColor || 'violet');
      set({ user, sessionId: res.data.sessionId, loading: false, devVerificationToken: null });
      connectSocket();
      void setupE2EEKeys(user);
      return Boolean(res.data.isNew);
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  logout: async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignore logout network error
    }
    setAccessToken(null);
    disconnectSocket();
    set({ user: null, sessionId: null, devVerificationToken: null });
  },

  updateUser: (patch) => {
    const current = get().user;
    if (!current) return;
    const next = { ...current, ...patch };
    syncDomAppearance(next.theme || 'dark', next.accentColor || 'violet');
    set({ user: next });
  },

  applyAppearance: (theme, accent) => {
    syncDomAppearance(theme, accent);
    const current = get().user;
    if (current) set({ user: { ...current, theme, accentColor: accent } });
  },
}));
