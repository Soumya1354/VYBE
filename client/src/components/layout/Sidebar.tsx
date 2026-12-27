import React from 'react';
import {
  BookOpen,
  Box,
  FolderOpen,
  Gamepad2,
  Home,
  LogOut,
  MessageSquare,
  Moon,
  PhoneCall,
  Settings,
  Sparkles,
  Sun,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { useAuthStore } from '@/stores/useAuthStore';
import { useAppStore } from '@/stores/useAppStore';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import { api } from '@/lib/api';
import type { AppView } from '@/types';

const NAV_ITEMS: {
  id: AppView;
  num: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}[] = [
  { id: 'dashboard', num: '01', label: 'Dashboard', icon: Home },
  { id: 'chat', num: '02', label: 'Messages', icon: MessageSquare },
  { id: 'friends', num: '03', label: 'Friends', icon: Users },
  { id: 'groups', num: '04', label: 'Groups', icon: Sparkles },
  { id: 'spaces', num: '05', label: '3D Spaces', icon: Box, badge: '3D' },
  { id: 'study', num: '06', label: 'Study Mode', icon: BookOpen },
  { id: 'files', num: '07', label: 'Files Vault', icon: FolderOpen },
  { id: 'calls', num: '08', label: 'Calls', icon: PhoneCall },
  { id: 'games', num: '09', label: 'Arcade', icon: Gamepad2, badge: '10' },
  { id: 'profile', num: '10', label: 'Profile', icon: UserIcon },
  { id: 'settings', num: '11', label: 'Settings', icon: Settings },
];

export const Sidebar: React.FC = () => {
  const { user, logout, applyAppearance } = useAuthStore();
  const {
    activeView,
    setView,
    conversations,
    activeConversationId,
    setActiveConversation,
    performanceMode2D,
    togglePerformanceMode2D,
    mobileMenuOpen,
    setMobileMenuOpen,
  } = useAppStore();

  const totalUnread = conversations.reduce((acc, c) => acc + (c.unreadCount || 0), 0);
  const recentConvs = conversations.slice(0, 4);

  const toggleTheme = async () => {
    if (!user) return;
    const next = user.theme === 'dark' ? 'light' : 'dark';
    applyAppearance(next, user.accentColor);
    try {
      await api.patch('/users/me', { theme: next });
    } catch {
      // Keep local
    }
  };

  const content = (
    <aside className="glass-panel flex h-full w-64 shrink-0 flex-col rounded-3xl">
      {/* Brand mark */}
      <div className="flex items-center justify-between border-b border-vybe px-4 py-4">
        <button onClick={() => setView('dashboard')} className="flex items-center gap-3 text-left">
          <div className="flex h-9 w-9 rotate-3 items-center justify-center rounded-xl bg-[var(--vybe-accent)] font-display text-base font-bold text-[var(--vybe-accent-ink)] shadow-glow transition hover:rotate-0">
            V
          </div>
          <div>
            <p className="font-display text-lg font-bold leading-none tracking-tight">VYBE</p>
            <p className="vybe-label mt-1 text-[9px]">OS // v2.0</p>
          </div>
        </button>
        <button
          onClick={() => setMobileMenuOpen(false)}
          className="rounded-lg p-1 text-muted hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3">
        <p className="vybe-label px-2.5 pb-1.5">Modules</p>
        {NAV_ITEMS.map((item) => {
          const active = activeView === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setView(item.id)}
              className={`group flex w-full items-center gap-2.5 rounded-2xl px-3 py-2 text-[13px] font-medium transition ${
                active
                  ? 'bg-[var(--vybe-accent)] font-bold text-[var(--vybe-accent-ink)] shadow-glow'
                  : 'text-muted hover:bg-white/[0.06] hover:text-[var(--vybe-text)]'
              }`}
            >
              <span
                className={`font-mono text-[10px] ${
                  active ? 'opacity-70' : 'text-subtle group-hover:text-accent'
                }`}
              >
                {item.num}
              </span>
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
              {item.id === 'chat' && totalUnread > 0 ? (
                <span
                  className={`ml-auto rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                    active ? 'bg-black/20 text-black' : 'bg-[#FF5D3A] text-white'
                  }`}
                >
                  {totalUnread}
                </span>
              ) : item.badge ? (
                <span
                  className={`ml-auto rounded-md px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                    active
                      ? 'bg-black/15 text-current'
                      : 'border border-vybe bg-white/[0.04] text-subtle'
                  }`}
                >
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}

        {recentConvs.length > 0 && (
          <div className="pt-4">
            <p className="vybe-label px-2.5 pb-1.5">Channels</p>
            <div className="space-y-0.5">
              {recentConvs.map((c) => {
                const selected = activeView === 'chat' && activeConversationId === c.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => {
                      setActiveConversation(c.id);
                      setView('chat');
                    }}
                    className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs transition ${
                      selected
                        ? 'bg-accent-soft text-[var(--vybe-text)]'
                        : 'text-muted hover:bg-white/[0.05] hover:text-[var(--vybe-text)]'
                    }`}
                  >
                    <AvatarBadge
                      user={c.peer}
                      name={c.displayName}
                      color={c.color}
                      size="xs"
                      showStatus={c.type === 'dm'}
                    />
                    <span className="flex-1 truncate font-medium">{c.displayName}</span>
                    {c.unreadCount > 0 && <span className="h-2 w-2 rounded-full bg-[#FF5D3A]" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </nav>

      {/* Bottom tactile dock footer */}
      <div className="space-y-2 border-t border-vybe p-2.5">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={toggleTheme}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-vybe bg-white/[0.03] py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted transition hover:border-[var(--vybe-border-strong)] hover:text-[var(--vybe-text)]"
          >
            {user?.theme === 'light' ? <Moon className="h-3 w-3" /> : <Sun className="h-3 w-3" />}
            {user?.theme === 'light' ? 'Dark' : 'Paper'}
          </button>
          <button
            onClick={togglePerformanceMode2D}
            className={`flex items-center justify-center gap-1.5 rounded-xl border py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider transition ${
              performanceMode2D
                ? 'border-[#FF5D3A]/40 bg-[#FF5D3A]/10 text-[#FF5D3A]'
                : 'border-vybe bg-white/[0.03] text-muted hover:text-[var(--vybe-text)]'
            }`}
          >
            <Box className="h-3 w-3" />
            {performanceMode2D ? '2D Eco' : '3D On'}
          </button>
        </div>

        <div className="flex items-center gap-2 rounded-2xl border border-vybe bg-white/[0.03] p-2">
          <button
            onClick={() => setView('profile')}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <AvatarBadge user={user} size="sm" showStatus />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold">{user?.displayName}</p>
              <p className="truncate font-mono text-[10px] text-subtle">@{user?.username}</p>
            </div>
          </button>
          <button
            onClick={() => void logout()}
            className="rounded-lg p-1.5 text-subtle transition hover:bg-[#FF5D3A]/15 hover:text-[#FF5D3A]"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden h-full lg:block">{content}</div>
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex p-3 lg:hidden">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
};
