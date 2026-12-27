import React, { useEffect, useState } from 'react';
import { Box, LogOut, Users } from 'lucide-react';
import { api } from '@/lib/api';
import { useAppStore } from '@/stores/useAppStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { VybeScene } from '@/components/three/VybeScene';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import type { SpaceRoom, User } from '@/types';

export const SpacesPage: React.FC = () => {
  const { user } = useAuthStore();
  const { performanceMode2D, togglePerformanceMode2D, setActiveConversation, setView, toast } = useAppStore();
  const [spaces, setSpaces] = useState<SpaceRoom[]>([]);
  const [selectedId, setSelectedId] = useState<string>('space-commons');

  const loadSpaces = async () => {
    const res = await api.get('/spaces');
    setSpaces(res.data.spaces || []);
  };

  useEffect(() => {
    void loadSpaces();
  }, []);

  const currentSpace = spaces.find((s) => s.id === selectedId) || spaces[0];
  const amInside = Boolean(currentSpace && user && currentSpace.occupantIds.includes(user.id));

  const handleJoin = async (room: SpaceRoom) => {
    const res = await api.post(`/spaces/${room.id}/join`);
    setSpaces(res.data.spaces || []);
    setSelectedId(room.id);
    toast(`Entered ${room.name}`, 'Your avatar is now visible to peers in this space.', 'success');
  };

  const handleLeave = async (room: SpaceRoom) => {
    const res = await api.post(`/spaces/${room.id}/leave`);
    setSpaces(res.data.spaces || []);
    toast(`Left ${room.name}`, undefined, 'info');
  };

  const messagePeer = async (peer: User) => {
    const res = await api.post('/conversations/dm', { userId: peer.id });
    setActiveConversation(res.data.conversation.id);
    setView('chat');
  };

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Virtual 3D Social Spaces</h1>
          <p className="text-xs text-muted">
            Interactive spatial rooms powered by React Three Fiber &amp; Three.js. Click any floating avatar to DM.
          </p>
        </div>
        <button
          onClick={togglePerformanceMode2D}
          className="inline-flex items-center gap-2 rounded-xl border border-vybe bg-white/5 px-3.5 py-2 text-xs font-semibold hover:bg-white/10"
        >
          <Box className="h-4 w-4 text-accent" />
          {performanceMode2D ? 'Switch to 3D WebGL' : 'Switch to 2D Eco Mode'}
        </button>
      </div>

      {/* Main interactive 3D viewport */}
      <div className="glass-card relative h-[380px] overflow-hidden rounded-3xl sm:h-[430px]">
        <VybeScene
          peers={currentSpace?.occupants || []}
          accentColor={currentSpace?.accentColor || '#7C5CFF'}
          performanceMode2D={performanceMode2D}
          title={currentSpace?.name || 'VYBE 3D Space'}
          onSelectPeer={(p) => void messagePeer(p)}
        />
        {currentSpace && (
          <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-950/75 p-3.5 backdrop-blur-xl">
            <div className="min-w-0">
              <p className="text-sm font-bold text-white">{currentSpace.name}</p>
              <p className="truncate text-xs text-slate-300">{currentSpace.description}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-white">
                <Users className="h-3.5 w-3.5" /> {currentSpace.occupantIds.length}/{currentSpace.capacity}
              </span>
              {amInside ? (
                <button
                  onClick={() => void handleLeave(currentSpace)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/20 px-3.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/30"
                >
                  <LogOut className="h-3.5 w-3.5" /> Leave Room
                </button>
              ) : (
                <button
                  onClick={() => void handleJoin(currentSpace)}
                  className="vybe-btn-primary rounded-xl px-4 py-1.5 text-xs font-semibold"
                >
                  Enter Space
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Room cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {spaces.map((s) => {
          const selected = s.id === currentSpace?.id;
          return (
            <button
              key={s.id}
              onClick={() => setSelectedId(s.id)}
              className={`glass-card flex flex-col justify-between rounded-2xl p-4 text-left transition ${
                selected ? 'ring-2 ring-violet-400/70' : 'hover:-translate-y-0.5'
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="h-3 w-3 rounded-full" style={{ backgroundColor: s.accentColor }} />
                  <span className="text-[11px] font-semibold text-subtle">{s.occupantIds.length}/{s.capacity}</span>
                </div>
                <h3 className="mt-2.5 text-sm font-bold">{s.name}</h3>
                <p className="mt-1 line-clamp-2 text-[11px] text-muted">{s.description}</p>
              </div>
              <div className="mt-3 flex -space-x-2">
                {s.occupants.slice(0, 5).map((occ) => (
                  <AvatarBadge key={occ.id} user={occ} size="xs" />
                ))}
                {s.occupants.length === 0 && <span className="text-[10px] text-subtle">Empty — be the first!</span>}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
