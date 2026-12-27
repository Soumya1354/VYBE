import React, { useEffect, useState } from 'react';
import { PhoneCall, PhoneMissed, Radio, ShieldCheck, Video } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { api } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { useAppStore } from '@/stores/useAppStore';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import type { CallRecord, User } from '@/types';

export const CallsPage: React.FC<{ peers: User[] }> = ({ peers }) => {
  const { setActiveCall, toast } = useAppStore();
  const [history, setHistory] = useState<CallRecord[]>([]);
  const [active, setActive] = useState<CallRecord[]>([]);
  const [transport, setTransport] = useState('webrtc-mesh');

  const loadCalls = async () => {
    const [h, a] = await Promise.all([api.get('/calls/history'), api.get('/calls/active')]);
    setHistory(h.data.calls || []);
    setActive(a.data.active || []);
    setTransport(a.data.transport || 'webrtc-mesh');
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
    getSocket()?.emit('call:initiate', { targetUserIds: targets, mode, isGroup }, (resp: any) => {
      if (resp?.ok) setActiveCall(resp.call);
      else toast('Call failed', 'Could not start signaling.', 'error');
    });
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="glass-card flex flex-wrap items-center justify-between gap-4 rounded-3xl p-6">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-300">
            <Radio className="h-3.5 w-3.5" /> WebRTC + Socket.IO Signaling
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight">Audio &amp; Video Calls</h1>
          <p className="mt-1 text-xs text-muted">
            Transport mode: <code className="text-cyan-300">{transport}</code> · LiveKit SFU token route ready for enterprise scaling.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => launchCall(peers.slice(0, 3).map((p) => p.id), 'audio', true)}
            className="inline-flex items-center gap-2 rounded-xl border border-vybe bg-white/5 px-4 py-2 text-xs font-semibold hover:bg-white/10"
          >
            <PhoneCall className="h-4 w-4 text-emerald-400" /> Group Audio
          </button>
          <button
            onClick={() => launchCall(peers.slice(0, 3).map((p) => p.id), 'video', true)}
            className="vybe-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
          >
            <Video className="h-4 w-4" /> Start Video Room
          </button>
        </div>
      </div>

      {/* Quick call peers */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-subtle">Quick Dial</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {peers.map((p) => (
            <div key={p.id} className="glass-card flex items-center justify-between gap-3 rounded-2xl p-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <AvatarBadge user={p} size="sm" showStatus />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold">{p.displayName}</p>
                  <p className="truncate text-[10px] text-subtle">@{p.username}</p>
                </div>
              </div>
              <div className="flex gap-1.5">
                <button
                  onClick={() => launchCall([p.id], 'audio', false)}
                  className="rounded-lg bg-emerald-500/15 p-2 text-emerald-300 hover:bg-emerald-500/25"
                >
                  <PhoneCall className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => launchCall([p.id], 'video', false)}
                  className="rounded-lg bg-violet-500/15 p-2 text-violet-300 hover:bg-violet-500/25"
                >
                  <Video className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Active + History */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="glass-card rounded-3xl p-5 space-y-3">
          <h2 className="text-base font-bold">Live Rooms ({active.length})</h2>
          {active.length === 0 ? (
            <p className="text-xs text-subtle">No active calls. Start one above to invite peers.</p>
          ) : (
            active.map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
                <div>
                  <p className="text-sm font-bold">{c.isGroup ? 'Group' : 'Direct'} {c.mode} call</p>
                  <p className="text-xs text-emerald-200/80">{c.joinedUserIds.length} active participant(s)</p>
                </div>
                <button onClick={() => setActiveCall(c, true)} className="rounded-xl bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-white">
                  Join
                </button>
              </div>
            ))
          )}
        </section>

        <section className="glass-card rounded-3xl p-5 space-y-3">
          <h2 className="text-base font-bold">Recent Call History ({history.length})</h2>
          {history.length === 0 ? (
            <p className="text-xs text-subtle">Your call log will appear here.</p>
          ) : (
            <div className="space-y-2">
              {history.slice(0, 12).map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded-2xl bg-white/[0.03] px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2.5">
                    {c.status === 'missed' || c.status === 'rejected' ? (
                      <PhoneMissed className="h-4 w-4 text-rose-400" />
                    ) : (
                      <Video className="h-4 w-4 text-cyan-400" />
                    )}
                    <div>
                      <p className="font-semibold capitalize">{c.isGroup ? 'Group' : 'Direct'} {c.mode} · {c.status}</p>
                      <p className="text-[10px] text-subtle">
                        {formatDistanceToNow(new Date(c.startedAt), { addSuffix: true })}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-muted">{c.durationSec}s</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-vybe bg-white/[0.02] p-4 text-xs text-muted">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
        <p>
          VYBE uses real WebRTC peer-to-peer media (DTLS-SRTP encrypted) with Socket.IO signaling. For large 10+
          participant classrooms, set <code className="text-white">LIVEKIT_URL</code>,{' '}
          <code className="text-white">LIVEKIT_API_KEY</code>, and{' '}
          <code className="text-white">LIVEKIT_API_SECRET</code> in <code className="text-white">server/.env</code>.
        </p>
      </div>
    </div>
  );
};
