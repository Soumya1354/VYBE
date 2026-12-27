import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Menu, Plus } from 'lucide-react';
import { useAuthStore } from '@/stores/useAuthStore';
import { useAppStore } from '@/stores/useAppStore';
import { api } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { AuthPage } from '@/pages/AuthPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { ChatPage } from '@/pages/ChatPage';
import { FilesPage } from '@/pages/FilesPage';
import { StudyPage } from '@/pages/StudyPage';
import { SpacesPage } from '@/pages/SpacesPage';
import { GamesPage } from '@/pages/GamesPage';
import { FriendsPage } from '@/pages/FriendsPage';
import { CallsPage } from '@/pages/CallsPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { SettingsPage } from '@/pages/SettingsPage';
import { Sidebar } from '@/components/layout/Sidebar';
import { RightPanel } from '@/components/layout/RightPanel';
import { CallOverlay } from '@/components/calls/CallOverlay';
import { CreateGroupModal } from '@/components/modals/CreateGroupModal';
import { ToastStack } from '@/components/ui/ToastStack';
import type { CallRecord, SpaceRoom, User } from '@/types';

const VIEW_INDEX: Record<string, string> = {
  dashboard: '01 // DASHBOARD',
  chat: '02 // MESSAGES',
  friends: '03 // FRIENDS',
  groups: '04 // GROUPS',
  spaces: '05 // 3D SPACES',
  study: '06 // STUDY OS',
  files: '07 // FILES VAULT',
  calls: '08 // CALLS',
  games: '09 // ARCADE',
  profile: '10 // PROFILE',
  settings: '11 // SETTINGS',
};

export default function App() {
  const { user, initialized, init } = useAuthStore();
  const {
    activeView,
    setView,
    setConversations,
    setActiveConversation,
    setNotifications,
    addNotification,
    unreadNotifications,
    setIncomingCall,
    setTyping,
    setPresence,
    setMobileMenuOpen,
    studyFocusMode,
    toast,
  } = useAppStore();

  const [peers, setPeers] = useState<User[]>([]);
  const [spaces, setSpaces] = useState<SpaceRoom[]>([]);
  const [activeCalls, setActiveCalls] = useState<CallRecord[]>([]);
  const [stats, setStats] = useState({ gamesPlayed: 0, gamesWon: 0, studyMinutes: 0, messagesSent: 0 });
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [createGroupDefault, setCreateGroupDefault] = useState<'group' | 'study' | 'community'>('group');

  useEffect(() => {
    void init();
  }, [init]);

  const refreshData = useCallback(async () => {
    if (!useAuthStore.getState().user) return;
    try {
      const [summaryRes, convRes, notifRes] = await Promise.all([
        api.get('/users/dashboard-summary'),
        api.get('/conversations'),
        api.get('/notifications'),
      ]);
      setPeers(summaryRes.data.communityPeers || []);
      setSpaces(summaryRes.data.spaces || []);
      setActiveCalls(summaryRes.data.activeCalls || []);
      setStats(summaryRes.data.stats || { gamesPlayed: 0, gamesWon: 0, studyMinutes: 0, messagesSent: 0 });
      setConversations(convRes.data.conversations || []);
      setNotifications(notifRes.data.notifications || []);
    } catch {
      // Handled gracefully
    }
  }, [setConversations, setNotifications]);

  useEffect(() => {
    if (!user) return;
    void refreshData();

    const socket = getSocket();
    if (!socket) return;

    const onNotif = (n: any) => {
      addNotification(n);
      toast(n.title, n.body, 'info');
    };
    const onPresence = ({ userId, status }: any) => setPresence(userId, status);
    const onTyping = ({ conversationId, userId, displayName, isTyping }: any) =>
      setTyping(conversationId, userId, isTyping ? displayName : null);
    const onIncomingCall = (payload: any) => setIncomingCall(payload);
    const onRefresh = () => void refreshData();

    socket.on('notification:new', onNotif);
    socket.on('presence:update', onPresence);
    socket.on('typing:update', onTyping);
    socket.on('call:incoming', onIncomingCall);
    socket.on('conversation:created', onRefresh);
    socket.on('calls:active_updated', onRefresh);
    socket.on('message:new', onRefresh);

    return () => {
      socket.off('notification:new', onNotif);
      socket.off('presence:update', onPresence);
      socket.off('typing:update', onTyping);
      socket.off('call:incoming', onIncomingCall);
      socket.off('conversation:created', onRefresh);
      socket.off('calls:active_updated', onRefresh);
      socket.off('message:new', onRefresh);
    };
  }, [user?.id, refreshData]);

  if (!initialized) {
    return (
      <div className="vybe-ambient-bg flex h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 animate-pulse items-center justify-center rounded-2xl bg-[#C6F135] font-display text-2xl font-bold text-[#09090B] shadow-glow">
            V
          </div>
          <p className="vybe-label">Initializing VYBE OS…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthPage />
        <ToastStack />
      </>
    );
  }

  const openGroupCreator = (kind: 'group' | 'study' = 'group') => {
    setCreateGroupDefault(kind);
    setCreateGroupOpen(true);
  };

  return (
    <div className="vybe-ambient-bg flex h-screen w-full gap-3 overflow-hidden p-3">
      {!studyFocusMode && <Sidebar />}

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        {/* Floating HUD Top Bar */}
        <header className="glass-panel flex h-13 shrink-0 items-center justify-between rounded-2xl px-4 py-2.5">
          <div className="flex items-center gap-3">
            {!studyFocusMode && (
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="rounded-lg p-1 text-muted hover:text-white lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
            )}
            <span className="flex items-center gap-2 font-mono text-[11px] font-bold tracking-[0.14em] text-[var(--vybe-text)]">
              <span className="h-2 w-2 rounded-full bg-[var(--vybe-accent)]" />
              {activeView === 'study' && studyFocusMode ? 'FOCUS SANCTUARY' : VIEW_INDEX[activeView] || activeView}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => openGroupCreator('group')}
              className="hidden items-center gap-1.5 rounded-xl border border-vybe bg-white/[0.04] px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-muted transition hover:border-[var(--vybe-accent)] hover:text-accent sm:inline-flex"
            >
              <Plus className="h-3.5 w-3.5" /> New Group
            </button>
            <button
              onClick={() => setView('settings')}
              className="relative rounded-xl border border-vybe bg-white/[0.04] p-2 text-muted transition hover:text-[var(--vybe-text)]"
              title="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[#FF5D3A] ring-2 ring-[#09090B]" />
              )}
            </button>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 overflow-y-auto pr-0.5">
          {activeView === 'dashboard' && (
            <DashboardPage
              peers={peers}
              spaces={spaces}
              stats={stats}
              onOpenCreateGroup={() => openGroupCreator('group')}
            />
          )}
          {activeView === 'chat' && (
            <ChatPage
              peers={peers}
              filterType="all"
              onOpenCreateGroup={() => openGroupCreator('group')}
              onRefreshConversations={refreshData}
            />
          )}
          {activeView === 'groups' && (
            <ChatPage
              peers={peers}
              filterType="group"
              onOpenCreateGroup={() => openGroupCreator('group')}
              onRefreshConversations={refreshData}
            />
          )}
          {activeView === 'friends' && <FriendsPage />}
          {activeView === 'spaces' && <SpacesPage />}
          {activeView === 'study' && <StudyPage onOpenCreateStudyRoom={() => openGroupCreator('study')} />}
          {activeView === 'files' && <FilesPage />}
          {activeView === 'calls' && <CallsPage peers={peers} />}
          {activeView === 'games' && <GamesPage peers={peers} />}
          {activeView === 'profile' && <ProfilePage />}
          {activeView === 'settings' && <SettingsPage />}
        </main>
      </div>

      {!studyFocusMode && activeView !== 'chat' && activeView !== 'groups' && (
        <RightPanel peers={peers} activeCalls={activeCalls} />
      )}

      <CreateGroupModal
        open={createGroupOpen}
        onClose={() => setCreateGroupOpen(false)}
        peers={peers}
        defaultType={createGroupDefault}
        onCreated={async (conv) => {
          await refreshData();
          setActiveConversation(conv.id);
          setView(conv.type === 'study' ? 'study' : 'chat');
        }}
      />

      <CallOverlay onCallEnded={() => void refreshData()} />
      <ToastStack />
    </div>
  );
}
