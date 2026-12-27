import { create } from 'zustand';
import type { AppView, CallRecord, Conversation, NotificationItem, User } from '@/types';

export interface ToastItem {
  id: string;
  type: 'info' | 'success' | 'error' | 'warning';
  title: string;
  body?: string;
}

interface IncomingCall {
  call: CallRecord;
  from: User;
}

interface AppState {
  activeView: AppView;
  activeConversationId: string | null;
  activeGameRoomCode: string | null;
  conversations: Conversation[];
  notifications: NotificationItem[];
  unreadNotifications: number;
  incomingCall: IncomingCall | null;
  activeCall: CallRecord | null;
  activeCallAutoAccept: boolean;
  performanceMode2D: boolean;
  studyFocusMode: boolean;
  rightPanelOpen: boolean;
  mobileMenuOpen: boolean;
  typingMap: Record<string, Record<string, string>>;
  presenceMap: Record<string, string>;
  toasts: ToastItem[];
  setView: (view: AppView) => void;
  setActiveConversation: (id: string | null) => void;
  setActiveGameRoomCode: (code: string | null) => void;
  setConversations: (list: Conversation[]) => void;
  setNotifications: (list: NotificationItem[]) => void;
  addNotification: (n: NotificationItem) => void;
  markAllNotificationsRead: () => void;
  setIncomingCall: (c: IncomingCall | null) => void;
  setActiveCall: (c: CallRecord | null, autoAccept?: boolean) => void;
  togglePerformanceMode2D: () => void;
  toggleStudyFocusMode: () => void;
  setRightPanelOpen: (open: boolean) => void;
  setMobileMenuOpen: (open: boolean) => void;
  setTyping: (convId: string, userId: string, displayName: string | null) => void;
  setPresence: (userId: string, status: string) => void;
  toast: (title: string, body?: string, type?: ToastItem['type']) => void;
  dismissToast: (id: string) => void;
}

const prefersReduced =
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export const useAppStore = create<AppState>((set, get) => ({
  activeView: 'dashboard',
  activeConversationId: null,
  activeGameRoomCode: null,
  conversations: [],
  notifications: [],
  unreadNotifications: 0,
  incomingCall: null,
  activeCall: null,
  activeCallAutoAccept: false,
  performanceMode2D: prefersReduced || localStorage.getItem('vybe_perf_2d') === 'true',
  studyFocusMode: false,
  rightPanelOpen: true,
  mobileMenuOpen: false,
  typingMap: {},
  presenceMap: {},
  toasts: [],

  setView: (activeView) => set({ activeView, mobileMenuOpen: false }),
  setActiveConversation: (activeConversationId) => set({ activeConversationId }),
  setActiveGameRoomCode: (activeGameRoomCode) => set({ activeGameRoomCode }),
  setConversations: (conversations) => set({ conversations }),
  setNotifications: (notifications) =>
    set({ notifications, unreadNotifications: notifications.filter((n) => !n.read).length }),
  addNotification: (n) =>
    set((s) => {
      const next = [n, ...s.notifications].slice(0, 60);
      return { notifications: next, unreadNotifications: next.filter((x) => !x.read).length };
    }),
  markAllNotificationsRead: () =>
    set((s) => ({
      notifications: s.notifications.map((n) => ({ ...n, read: true })),
      unreadNotifications: 0,
    })),
  setIncomingCall: (incomingCall) => set({ incomingCall }),
  setActiveCall: (activeCall, autoAccept = false) => set({ activeCall, activeCallAutoAccept: autoAccept }),
  togglePerformanceMode2D: () => {
    const next = !get().performanceMode2D;
    localStorage.setItem('vybe_perf_2d', String(next));
    set({ performanceMode2D: next });
  },
  toggleStudyFocusMode: () => set((s) => ({ studyFocusMode: !s.studyFocusMode })),
  setRightPanelOpen: (rightPanelOpen) => set({ rightPanelOpen }),
  setMobileMenuOpen: (mobileMenuOpen) => set({ mobileMenuOpen }),
  setTyping: (convId, userId, displayName) =>
    set((s) => {
      const room = { ...(s.typingMap[convId] || {}) };
      if (displayName) room[userId] = displayName;
      else delete room[userId];
      return { typingMap: { ...s.typingMap, [convId]: room } };
    }),
  setPresence: (userId, status) =>
    set((s) => ({ presenceMap: { ...s.presenceMap, [userId]: status } })),
  toast: (title, body, type = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, title, body, type }] }));
    setTimeout(() => get().dismissToast(id), 4200);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
