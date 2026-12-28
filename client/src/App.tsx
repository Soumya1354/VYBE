import React, { useCallback, useEffect, useState } from 'react';
import { Gamepad2, MessageCircle, Music2, Phone, Settings, Sparkles, Users } from 'lucide-react';
import { useAuthStore } from '@/stores/useAuthStore';
import { useAppStore } from '@/stores/useAppStore';
import { api } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { AuthPage } from '@/pages/AuthPage';
import { ChatPage } from '@/pages/ChatPage';
import { AiChatPage } from '@/pages/AiChatPage';
import { SpotifyPage } from '@/pages/SpotifyPage';
import { GamesPage } from '@/pages/GamesPage';
import { CallsPage } from '@/pages/CallsPage';
import { FriendsPage } from '@/pages/FriendsPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { CallOverlay } from '@/components/calls/CallOverlay';
import { CreateGroupModal } from '@/components/modals/CreateGroupModal';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import { ToastStack } from '@/components/ui/ToastStack';
import type { User } from '@/types';

type SimpleTab = 'chat' | 'ai' | 'music' | 'games' | 'calls' | 'friends' | 'settings';

const DESKTOP_NAV: { id: SimpleTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'chat', label: 'Chats', icon: MessageCircle },
  { id: 'ai', label: 'AI', icon: Sparkles },
  { id: 'music', label: 'Spotify', icon: Music2 },
  { id: 'games', label: 'Games', icon: Gamepad2 },
  { id: 'calls', label: 'Calls', icon: Phone },
  { id: 'friends', label: 'Contacts', icon: Users },
];

const MOBILE_NAV = DESKTOP_NAV.slice(0, 5); // Chats · AI · Spotify · Games · Calls (Contacts & Settings in top bar)

export default function App() {
  const { user, initialized, init } = useAuthStore();
  const {
    activeView,
    setView,
    conversations,
    setConversations,
    activeConversationId,
    setActiveConversation,
    activeGameRoomCode,
    setNotifications,
    addNotification,
    setIncomingCall,
    setTyping,
    setPresence,
    toast,
  } = useAppStore();

  const [peers, setPeers] = useState<User[]>([]);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);

  const currentTab: SimpleTab =
    activeView === 'ai' ||
    activeView === 'music' ||
    activeView === 'games' ||
    activeView === 'calls' ||
    activeView === 'friends' ||
    activeView === 'settings'
      ? activeView
      : 'chat';

  const totalUnread = conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);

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
      setConversations(convRes.data.conversations || []);
      setNotifications(notifRes.data.notifications || []);
    } catch {
      // Quietly retry on next event
    }
  }, [setConversations, setNotifications]);

  useEffect(() => {
    if (!user) return;
    void refreshData();

    const socket = getSocket();
    if (!socket) return;

    const onNotif = (n: any) => {
      addNotification(n);
      if (n.type !== 'message') {
        toast(n.title, n.body, 'info');
      }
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
      <div className="flex h-[100dvh] flex-col items-center justify-center bg-[var(--vybe-bg)]">
        <div className="vybe-avatar-3d mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--vybe-accent)] text-white">
          <MessageCircle className="h-6 w-6 fill-current" />
        </div>
        <p className="text-sm text-subtle">Loading VYBE…</p>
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

  const hideMobileNav =
    (currentTab === 'chat' && Boolean(activeConversationId)) ||
    (currentTab === 'games' && Boolean(activeGameRoomCode));

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[var(--vybe-bg)] md:flex-row">
      {/* Desktop Icon Rail */}
      <aside className="hidden h-full w-16 shrink-0 flex-col items-center justify-between border-r border-vybe bg-rail py-3 md:flex">
        <div className="flex flex-col items-center gap-2">
          <button
            onClick={() => {
              setView('chat');
              setActiveConversation(null);
            }}
            className="vybe-avatar-3d mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-[var(--vybe-accent)] text-white"
            title="VYBE"
          >
            <MessageCircle className="h-5 w-5 fill-current" />
          </button>

          {DESKTOP_NAV.map((item) => {
            const active = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setView(item.id)}
                title={item.label}
                className={`relative flex h-11 w-11 items-center justify-center rounded-full transition ${
                  active
                    ? 'bg-[var(--vybe-active-row)] text-[var(--vybe-accent)]'
                    : 'text-subtle hover:bg-[var(--vybe-hover)] hover:text-[var(--vybe-text)]'
                }`}
              >
                <item.icon className="h-5 w-5" />
                {item.id === 'chat' && totalUnread > 0 && (
                  <span className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--vybe-accent)] px-1 text-[10px] font-bold text-white">
                    {totalUnread > 9 ? '9+' : totalUnread}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col items-center gap-3">
          <button
            onClick={() => setView('settings')}
            title="Settings & Avatar"
            className={`flex h-11 w-11 items-center justify-center rounded-full transition ${
              currentTab === 'settings'
                ? 'bg-[var(--vybe-active-row)] text-[var(--vybe-accent)]'
                : 'text-subtle hover:bg-[var(--vybe-hover)] hover:text-[var(--vybe-text)]'
            }`}
          >
            <Settings className="h-5 w-5" />
          </button>
          <button
            onClick={() => setView('settings')}
            title={user.displayName}
            className="rounded-full transition hover:opacity-90"
          >
            <AvatarBadge user={user} size="sm" showStatus statusOverride="online" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="min-h-0 min-w-0 flex-1 overflow-hidden">
        {currentTab === 'chat' && (
          <ChatPage
            peers={peers}
            onOpenCreateGroup={() => setCreateGroupOpen(true)}
            onRefreshConversations={refreshData}
          />
        )}
        {currentTab === 'ai' && <AiChatPage />}
        {currentTab === 'music' && (
          <div className="h-full overflow-y-auto bg-panel">
            <SpotifyPage />
          </div>
        )}
        {currentTab === 'games' && (
          <div className="h-full overflow-y-auto bg-panel">
            <GamesPage peers={peers} />
          </div>
        )}
        {currentTab === 'calls' && (
          <div className="h-full overflow-y-auto bg-panel">
            <CallsPage peers={peers} />
          </div>
        )}
        {currentTab === 'friends' && (
          <div className="h-full overflow-y-auto bg-panel">
            <FriendsPage onRefreshConversations={refreshData} />
          </div>
        )}
        {currentTab === 'settings' && (
          <div className="h-full overflow-y-auto bg-panel">
            <SettingsPage />
          </div>
        )}
      </main>

      {/* Mobile Bottom Tab Bar */}
      {!hideMobileNav && (
        <nav className="vybe-composer-3d pb-safe flex shrink-0 items-center justify-around border-t border-vybe bg-header px-1 pt-1.5 md:hidden">
          {MOBILE_NAV.map((item) => {
            const active = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setView(item.id)}
                className="flex min-w-[58px] flex-1 flex-col items-center gap-0.5 py-1"
              >
                <div
                  className={`relative flex h-8 w-12 items-center justify-center rounded-full transition ${
                    active ? 'bg-accent-soft text-[var(--vybe-accent)]' : 'text-subtle'
                  }`}
                >
                  <item.icon className="h-5 w-5" />
                  {item.id === 'chat' && totalUnread > 0 && (
                    <span className="absolute right-1.5 top-0 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--vybe-accent)] px-1 text-[10px] font-bold text-white">
                      {totalUnread > 9 ? '9+' : totalUnread}
                    </span>
                  )}
                </div>
                <span
                  className={`text-[10.5px] font-medium ${
                    active ? 'text-[var(--vybe-text)]' : 'text-subtle'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      )}

      <CreateGroupModal
        open={createGroupOpen}
        onClose={() => setCreateGroupOpen(false)}
        peers={peers}
        onCreated={async (conv) => {
          await refreshData();
          setActiveConversation(conv.id);
          setView('chat');
        }}
      />

      <CallOverlay peers={peers} onCallEnded={() => void refreshData()} />
      <ToastStack />
    </div>
  );
}
