import React from 'react';
import { Bell, CheckCheck, PhoneCall, Radio, Sparkles, Video } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { useAppStore } from '@/stores/useAppStore';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import { api } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import type { CallRecord, User } from '@/types';

interface RightPanelProps {
  peers: User[];
  activeCalls: CallRecord[];
}

export const RightPanel: React.FC<RightPanelProps> = ({ peers, activeCalls }) => {
  const {
    notifications,
    unreadNotifications,
    markAllNotificationsRead,
    presenceMap,
    setView,
    setActiveConversation,
    setActiveCall,
    setActiveGameRoomCode,
    toast,
  } = useAppStore();

  const onlinePeers = peers.filter((p) => {
    const st = presenceMap[p.id] || p.status;
    return st === 'online' || st === 'idle' || st === 'dnd';
  });

  const handleMarkAll = async () => {
    markAllNotificationsRead();
    try {
      await api.post('/notifications/read-all');
    } catch {
      // Ignore
    }
  };

  const handleQuickDM = async (peer: User) => {
    try {
      const res = await api.post('/conversations/dm', { userId: peer.id });
      setActiveConversation(res.data.conversation.id);
      setView('chat');
    } catch (err: any) {
      toast('Could not open DM', err?.response?.data?.error || 'Try again.', 'error');
    }
  };

  const handleQuickCall = (peer: User) => {
    const socket = getSocket();
    if (!socket) return;
    socket.emit('call:initiate', { targetUserIds: [peer.id], mode: 'video', isGroup: false }, (resp: any) => {
      if (resp?.ok) setActiveCall(resp.call);
      else toast('Call failed', 'Could not initiate signaling.', 'error');
    });
  };

  return (
    <aside className="glass-panel hidden h-full w-72 shrink-0 flex-col rounded-3xl xl:flex">
      <div className="flex items-center justify-between border-b border-vybe px-4 py-3.5">
        <span className="vybe-label flex items-center gap-1.5 text-[var(--vybe-text)]">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--vybe-accent)]" />
          Telemetry Feed
        </span>
        <span className="rounded-md bg-white/[0.05] px-2 py-0.5 font-mono text-[10px] text-accent">
          LIVE
        </span>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        {/* Active Peers */}
        <section>
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="vybe-label">Online ({onlinePeers.length})</h3>
          </div>
          {onlinePeers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-vybe p-3 text-center text-xs text-subtle">
              Waiting for peers…
            </div>
          ) : (
            <div className="space-y-1.5">
              {onlinePeers.slice(0, 6).map((p) => {
                const status = presenceMap[p.id] || p.status;
                return (
                  <div
                    key={p.id}
                    className="group flex items-center gap-2.5 rounded-2xl border border-transparent p-2 transition hover:border-vybe hover:bg-white/[0.04]"
                  >
                    <button
                      onClick={() => void handleQuickDM(p)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <AvatarBadge user={p} size="sm" showStatus statusOverride={status} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold">{p.displayName}</p>
                        <p className="truncate text-[10px] text-subtle">
                          {p.customStatus || (status === 'idle' ? 'Away' : 'Signal online')}
                        </p>
                      </div>
                    </button>
                    <button
                      onClick={() => handleQuickCall(p)}
                      className="rounded-lg p-1.5 text-subtle opacity-0 transition hover:bg-accent-soft hover:text-accent group-hover:opacity-100"
                      title={`Video call ${p.displayName}`}
                    >
                      <Video className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Active Calls */}
        <section>
          <h3 className="vybe-label mb-2.5 flex items-center gap-1.5">
            <Radio className="h-3 w-3 text-[#FF5D3A]" />
            Voice / Video ({activeCalls.length})
          </h3>
          {activeCalls.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-vybe p-3 text-center text-xs text-subtle">
              Channels clear.
            </div>
          ) : (
            <div className="space-y-2">
              {activeCalls.map((call) => (
                <div key={call.id} className="glass-card rounded-2xl p-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-bold">
                      <PhoneCall className="h-3.5 w-3.5 text-accent" />
                      {call.isGroup ? 'Group Room' : 'Direct Call'}
                    </span>
                    <span className="rounded-full bg-accent-soft px-2 py-0.5 font-mono text-[10px] font-bold text-accent">
                      {call.joinedUserIds.length} IN
                    </span>
                  </div>
                  <button
                    onClick={() => setActiveCall(call, true)}
                    className="vybe-btn-primary mt-2.5 w-full rounded-xl py-1.5 text-xs"
                  >
                    Join {call.mode}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Notifications */}
        <section>
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="vybe-label flex items-center gap-1.5">
              <Bell className="h-3 w-3 text-accent" />
              Alerts {unreadNotifications > 0 && `(${unreadNotifications})`}
            </h3>
            {unreadNotifications > 0 && (
              <button
                onClick={() => void handleMarkAll()}
                className="flex items-center gap-1 font-mono text-[10px] font-semibold uppercase text-accent hover:underline"
              >
                <CheckCheck className="h-3 w-3" /> Clear
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-vybe p-3 text-center text-xs text-subtle">
              Zero unread alerts.
            </div>
          ) : (
            <div className="space-y-1.5">
              {notifications.slice(0, 8).map((n) => (
                <button
                  key={n.id}
                  onClick={() => {
                    if (n.link?.view === 'games' && n.link.entityId) {
                      setActiveGameRoomCode(n.link.entityId);
                      setView('games');
                    } else if (n.link?.view === 'chat' && n.link.entityId) {
                      setActiveConversation(n.link.entityId);
                      setView('chat');
                    } else if (n.link?.view) {
                      setView(n.link.view as any);
                    }
                  }}
                  className={`w-full rounded-2xl border p-2.5 text-left transition ${
                    n.read
                      ? 'border-transparent bg-white/[0.02] hover:bg-white/[0.05]'
                      : 'border-[var(--vybe-accent)]/30 bg-accent-soft hover:opacity-95'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-accent" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold">{n.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-muted">{n.body}</p>
                      <p className="mt-1 font-mono text-[9px] uppercase text-subtle">
                        {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </aside>
  );
};
