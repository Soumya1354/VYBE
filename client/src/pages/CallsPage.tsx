import React, { useEffect, useState } from 'react';
import { Phone, PhoneIncoming, PhoneMissed, Settings, Video } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { api } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { useAuthStore } from '@/stores/useAuthStore';
import { useAppStore } from '@/stores/useAppStore';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import type { CallRecord, User } from '@/types';

export const CallsPage: React.FC<{ peers: User[] }> = ({ peers }) => {
  const { user } = useAuthStore();
  const { setActiveCall, setView, toast } = useAppStore();
  const [history, setHistory] = useState<CallRecord[]>([]);
  const [active, setActive] = useState<CallRecord[]>([]);

  const loadCalls = async () => {
    try {
      const [h, a] = await Promise.all([api.get('/calls/history'), api.get('/calls/active')]);
      setHistory(h.data.calls || []);
      setActive(a.data.active || []);
    } catch {
      // Quietly handle
    }
  };

  useEffect(() => {
    void loadCalls();
    const socket = getSocket();
    if (!socket) return;
    const onActive = () => void loadCalls();
    socket.on('calls:active_updated', onActive);
    return () => {
      socket.off('calls:active_updated', onActive);
    };
  }, []);

  const launchCall = (targets: string[], mode: 'audio' | 'video', isGroup: boolean) => {
    const socket = getSocket();
    if (!socket || !socket.connected) {
      toast('Reconnecting…', 'Please wait a moment and try again.', 'warning');
      return;
    }
    socket.emit('call:initiate', { targetUserIds: targets, mode, isGroup }, (resp: any) => {
      if (resp?.ok) setActiveCall(resp.call);
      else toast('Call failed', 'Could not start call.', 'error');
    });
  };

  const getCallTitle = (c: CallRecord) => {
    const others = (c.participantIds || []).filter((id) => id !== user?.id);
    if (others.length === 0) return c.isGroup ? 'Group Call' : 'Call';
    const names = others.map(
      (id) => peers.find((p) => p.id === id)?.displayName || 'User'
    );
    return names.join(', ');
  };

  const getCallPeer = (c: CallRecord) => {
    const otherId = (c.participantIds || []).find((id) => id !== user?.id);
    return otherId ? peers.find((p) => p.id === otherId) : undefined;
  };

  return (
    <div className="mx-auto max-w-2xl pb-8">
      <header className="vybe-header-3d sticky top-0 z-10 flex h-16 items-center justify-between border-b border-vybe bg-header px-4">
        <h1 className="text-xl font-bold text-[var(--vybe-text)]">Calls</h1>
        <button
          onClick={() => setView('settings')}
          className="rounded-full p-2 text-muted hover:bg-[var(--vybe-hover)] md:hidden"
          title="Settings"
        >
          <Settings className="h-5 w-5" />
        </button>
      </header>

      <div className="divide-y divide-[var(--vybe-border)]">
        {/* Active calls */}
        {active.length > 0 && (
          <section className="p-4 space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--vybe-accent)]">
              Ongoing Calls
            </h2>
            {active.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-xl bg-accent-soft px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{getCallTitle(c)}</p>
                  <p className="text-xs text-subtle">
                    {c.mode === 'video' ? 'Video' : 'Voice'} · {c.joinedUserIds.length} joined
                  </p>
                </div>
                <button
                  onClick={() => setActiveCall(c, true)}
                  className="vybe-btn-primary rounded-full px-4 py-1.5 text-xs"
                >
                  Join
                </button>
              </div>
            ))}
          </section>
        )}

        {/* Quick Call Contacts */}
        <section className="p-4 space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-subtle">
            Start a Call
          </h2>
          {peers.length === 0 ? (
            <p className="py-3 text-sm text-subtle">No contacts available yet.</p>
          ) : (
            <div className="space-y-1">
              {peers.map((p) => (
                <div
                  key={p.id}
                  className="vybe-row-hover flex items-center justify-between gap-3 rounded-xl px-2 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <AvatarBadge user={p} size="sm" showStatus />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{p.displayName}</p>
                      <p className="truncate text-xs text-subtle">@{p.username}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      onClick={() => launchCall([p.id], 'audio', false)}
                      className="rounded-full p-2.5 text-[var(--vybe-accent)] hover:bg-accent-soft"
                      title="Voice call"
                    >
                      <Phone className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => launchCall([p.id], 'video', false)}
                      className="rounded-full p-2.5 text-[var(--vybe-accent)] hover:bg-accent-soft"
                      title="Video call"
                    >
                      <Video className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent History */}
        <section className="p-4 space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-subtle">
            Recent
          </h2>
          {history.length === 0 ? (
            <p className="py-6 text-center text-sm text-subtle">
              Your recent voice and video calls will appear here.
            </p>
          ) : (
            <div className="space-y-1">
              {history.slice(0, 20).map((c) => {
                const missed = c.status === 'missed' || c.status === 'rejected';
                const peer = getCallPeer(c);
                const otherIds = (c.participantIds || []).filter((id) => id !== user?.id);
                return (
                  <div
                    key={c.id}
                    className="vybe-row-hover flex items-center justify-between gap-3 rounded-xl px-2 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <AvatarBadge user={peer} name={getCallTitle(c)} size="sm" />
                      <div className="min-w-0">
                        <p
                          className={`truncate text-sm font-medium ${
                            missed ? 'text-[#f15c6d]' : 'text-[var(--vybe-text)]'
                          }`}
                        >
                          {getCallTitle(c)}
                        </p>
                        <p className="flex items-center gap-1 text-xs text-subtle">
                          {missed ? (
                            <PhoneMissed className="h-3 w-3 text-[#f15c6d]" />
                          ) : (
                            <PhoneIncoming className="h-3 w-3 text-[var(--vybe-accent)]" />
                          )}
                          <span className="capitalize">{c.status}</span> ·{' '}
                          {formatDistanceToNow(new Date(c.startedAt), { addSuffix: true })}
                          {c.durationSec > 0 && ` · ${c.durationSec}s`}
                        </p>
                      </div>
                    </div>
                    {otherIds.length > 0 && (
                      <button
                        onClick={() => launchCall(otherIds, c.mode, c.isGroup)}
                        className="rounded-full p-2.5 text-[var(--vybe-accent)] hover:bg-accent-soft"
                        title={`Call back (${c.mode})`}
                      >
                        {c.mode === 'video' ? (
                          <Video className="h-4 w-4" />
                        ) : (
                          <Phone className="h-4 w-4" />
                        )}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
