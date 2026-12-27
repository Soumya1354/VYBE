import React from 'react';
import { motion } from 'framer-motion';
import {
  ArrowUpRight,
  BookOpen,
  Gamepad2,
  Lock,
  MessageSquarePlus,
  Plus,
  Users,
  Video,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { useAuthStore } from '@/stores/useAuthStore';
import { useAppStore } from '@/stores/useAppStore';
import { VybeScene } from '@/components/three/VybeScene';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import { api } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import type { SpaceRoom, User } from '@/types';

interface DashboardPageProps {
  peers: User[];
  spaces: SpaceRoom[];
  stats: { gamesPlayed: number; gamesWon: number; studyMinutes: number; messagesSent: number };
  onOpenCreateGroup: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  peers,
  spaces,
  stats,
  onOpenCreateGroup,
}) => {
  const { user } = useAuthStore();
  const {
    conversations,
    setActiveConversation,
    setView,
    performanceMode2D,
    setActiveCall,
    toast,
  } = useAppStore();

  const firstName = user?.displayName.split(' ')[0] || 'Explorer';
  const accentHex =
    user?.accentColor === 'cyan'
      ? '#4EF2C2'
      : user?.accentColor === 'emerald'
        ? '#34D399'
        : user?.accentColor === 'rose'
          ? '#FF5D3A'
          : user?.accentColor === 'amber'
            ? '#FFB547'
            : '#C6F135';

  const startDm = async (peer: User) => {
    try {
      const res = await api.post('/conversations/dm', { userId: peer.id });
      setActiveConversation(res.data.conversation.id);
      setView('chat');
    } catch (err: any) {
      toast('Could not start chat', err?.response?.data?.error || 'Try again.', 'error');
    }
  };

  const startQuickCall = () => {
    const socket = getSocket();
    if (!socket) return;
    socket.emit(
      'call:initiate',
      { targetUserIds: peers.slice(0, 2).map((p) => p.id), mode: 'video', isGroup: true },
      (resp: any) => {
        if (resp?.ok) setActiveCall(resp.call);
      }
    );
  };

  return (
    <div className="space-y-5 pb-8">
      {/* Architectural Bento Hero */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card vybe-hud-frame grid grid-cols-1 overflow-hidden rounded-3xl lg:grid-cols-12"
      >
        <div className="flex flex-col justify-between gap-7 p-6 sm:p-8 lg:col-span-7">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-accent">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--vybe-accent)]" />
                System Online
              </span>
              <span className="vybe-label rounded-full border border-vybe px-2.5 py-1">
                {new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
              </span>
            </div>

            <h1 className="font-display text-4xl font-bold leading-[1.02] tracking-tight sm:text-5xl">
              Hey, {firstName}.
              <br />
              <span className="text-muted">Ready to</span> <span className="text-accent">create</span>?
            </h1>

            <p className="max-w-lg text-sm leading-relaxed text-muted">
              Encrypted direct messaging, CS study sanctuaries, WebRTC video rooms, and 10 synchronized multiplayer
              games — all inside one spatial workspace.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => setView('chat')}
              className="vybe-btn-primary inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-xs uppercase tracking-wider font-mono"
            >
              <MessageSquarePlus className="h-4 w-4" /> New Chat
            </button>
            <button
              onClick={onOpenCreateGroup}
              className="inline-flex items-center gap-2 rounded-2xl border border-vybe bg-white/[0.04] px-4 py-2.5 font-mono text-xs font-bold uppercase tracking-wider transition hover:border-[var(--vybe-border-strong)] hover:bg-white/[0.08]"
            >
              <Plus className="h-4 w-4" /> Group
            </button>
            <button
              onClick={startQuickCall}
              className="inline-flex items-center gap-2 rounded-2xl border border-[#FF5D3A]/40 bg-[#FF5D3A]/12 px-4 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-[#FF5D3A] transition hover:bg-[#FF5D3A]/20"
            >
              <Video className="h-4 w-4" /> Live Call
            </button>
          </div>
        </div>

        <div className="relative h-64 min-h-[260px] border-t border-vybe lg:col-span-5 lg:h-auto lg:border-l lg:border-t-0">
          <VybeScene
            peers={peers}
            accentColor={accentHex}
            compact
            performanceMode2D={performanceMode2D}
            title="SPATIAL // HUB"
            onSelectPeer={(p) => void startDm(p)}
          />
        </div>
      </motion.section>

      {/* Oversized Hardware-OS Telemetry Metrics */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { idx: '01', label: 'Messages', value: String(stats.messagesSent).padStart(2, '0'), icon: Lock, view: 'chat' as const },
          { idx: '02', label: 'Study Mins', value: `${stats.studyMinutes}m`, icon: BookOpen, view: 'study' as const },
          { idx: '03', label: 'Wins', value: `${stats.gamesWon}/${stats.gamesPlayed}`, icon: Gamepad2, view: 'games' as const },
          { idx: '04', label: '3D Rooms', value: String(spaces.length).padStart(2, '0'), icon: Users, view: 'spaces' as const },
        ].map((card) => (
          <button
            key={card.idx}
            onClick={() => setView(card.view)}
            className="glass-card group flex flex-col justify-between rounded-3xl p-4 text-left transition hover:-translate-y-0.5"
          >
            <div className="flex w-full items-center justify-between">
              <span className="vybe-label">{card.idx} // {card.label}</span>
              <card.icon className="h-4 w-4 text-subtle transition group-hover:text-accent" />
            </div>
            <div className="mt-4 flex items-end justify-between">
              <p className="font-display text-3xl font-bold tracking-tight">{card.value}</p>
              <ArrowUpRight className="h-4 w-4 text-subtle transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent" />
            </div>
          </button>
        ))}
      </section>

      {/* Bento Content Grid */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Conversations */}
        <section className="glass-card rounded-3xl p-5 xl:col-span-7">
          <div className="mb-4 flex items-center justify-between border-b border-vybe pb-3">
            <div>
              <p className="vybe-label">Inbox</p>
              <h2 className="mt-0.5 font-display text-lg font-bold">Recent Streams</h2>
            </div>
            <button
              onClick={() => setView('chat')}
              className="flex items-center gap-1 rounded-full border border-vybe px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted transition hover:border-[var(--vybe-accent)] hover:text-accent"
            >
              Open All <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>
          <div className="space-y-1.5">
            {conversations.slice(0, 6).map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  setActiveConversation(c.id);
                  setView(c.type === 'study' ? 'study' : 'chat');
                }}
                className="flex w-full items-center gap-3 rounded-2xl border border-transparent p-2.5 text-left transition hover:border-vybe hover:bg-white/[0.04]"
              >
                <AvatarBadge
                  user={c.peer}
                  name={c.displayName}
                  color={c.color}
                  size="md"
                  showStatus={c.type === 'dm'}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-bold">{c.displayName}</p>
                    {c.e2eeEnabled && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-accent">
                        <Lock className="h-2.5 w-2.5" /> E2EE
                      </span>
                    )}
                    {c.type === 'study' && (
                      <span className="rounded-md border border-vybe px-1.5 py-0.5 font-mono text-[9px] uppercase text-muted">
                        Study
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-muted">
                    {c.lastMessage?.content || c.description || 'Start the conversation…'}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-[10px] text-subtle">
                    {formatDistanceToNow(new Date(c.lastMessageAt), { addSuffix: true })}
                  </p>
                  {c.unreadCount > 0 && (
                    <span className="mt-1 inline-block rounded-full bg-[#FF5D3A] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                      {c.unreadCount}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Right Bento Stack */}
        <div className="space-y-5 xl:col-span-5">
          <section className="glass-card rounded-3xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="vybe-label">Directory</p>
                <h2 className="mt-0.5 font-display text-lg font-bold">Active Peers</h2>
              </div>
              <button onClick={() => setView('friends')} className="font-mono text-[10px] uppercase text-accent hover:underline">
                View all
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {peers.slice(0, 4).map((p) => (
                <button
                  key={p.id}
                  onClick={() => void startDm(p)}
                  className="flex items-center gap-2.5 rounded-2xl border border-vybe bg-white/[0.025] p-2.5 text-left transition hover:border-[var(--vybe-accent)]/60 hover:bg-white/[0.06]"
                >
                  <AvatarBadge user={p} size="sm" showStatus />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold">{p.displayName.split(' ')[0]}</p>
                    <p className="font-mono text-[9px] uppercase text-subtle">DM →</p>
                  </div>
                </button>
              ))}
            </div>
          </section>

          <section className="glass-card rounded-3xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="vybe-label">Rooms</p>
                <h2 className="mt-0.5 font-display text-lg font-bold">3D Social Spaces</h2>
              </div>
              <button onClick={() => setView('spaces')} className="font-mono text-[10px] uppercase text-accent hover:underline">
                Explore
              </button>
            </div>
            <div className="space-y-2">
              {spaces.slice(0, 3).map((s) => (
                <button
                  key={s.id}
                  onClick={() => setView('spaces')}
                  className="flex w-full items-center justify-between rounded-2xl border border-vybe bg-white/[0.025] p-3 text-left transition hover:border-[var(--vybe-border-strong)] hover:bg-white/[0.06]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold">{s.name}</p>
                    <p className="truncate text-[11px] text-muted">{s.description}</p>
                  </div>
                  <span
                    className="ml-3 shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#09090B]"
                    style={{ backgroundColor: s.accentColor }}
                  >
                    {s.occupantIds.length}/{s.capacity}
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
