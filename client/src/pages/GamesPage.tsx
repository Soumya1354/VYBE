import React, { useEffect, useState } from 'react';
import { Gamepad2, History, KeyRound, Play, Users } from 'lucide-react';
import { api } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { useAppStore } from '@/stores/useAppStore';
import { GameStage } from '@/components/games/GameStage';
import type { GameRoom, GameType, User } from '@/types';

const GAME_CATALOG: { id: GameType; name: string; emoji: string; players: string; desc: string; gradient: string }[] = [
  { id: 'ludo', name: 'Ludo', emoji: '🎲', players: '2–4', desc: 'Classic track race with captures, safe tiles & bonus rolls on 6.', gradient: 'from-violet-600/30 to-indigo-500/20' },
  { id: 'tictactoe', name: 'Tic-Tac-Toe', emoji: '⭕', players: '2–8', desc: 'Fast 2-player matches and group tournament queue.', gradient: 'from-cyan-600/30 to-blue-500/20' },
  { id: 'chess', name: 'Chess', emoji: '♟️', players: '2', desc: 'Full legal move validation powered by chess.js with live FEN sync.', gradient: 'from-slate-600/40 to-zinc-500/20' },
  { id: 'uno', name: 'NOVA Cards', emoji: '🃏', players: '2–6', desc: 'Original color-matching action card game with Skip, Reverse & Wild +4.', gradient: 'from-rose-600/30 to-orange-500/20' },
  { id: 'truth_or_dare', name: 'Truth or Dare', emoji: '🎭', players: '2–12', desc: 'Party deck for study breaks with custom group prompts.', gradient: 'from-fuchsia-600/30 to-pink-500/20' },
  { id: 'would_you_rather', name: 'Would You Rather', emoji: '⚖️', players: '2–12', desc: 'Live voting dilemmas with instant percentage reveal bars.', gradient: 'from-amber-600/30 to-yellow-500/20' },
  { id: 'quick_quiz', name: 'Quick Quiz', emoji: '⚡', players: '1–12', desc: 'Educational CS, exam & GK speed rounds with leaderboard.', gradient: 'from-emerald-600/30 to-teal-500/20' },
  { id: 'guess_word', name: 'Guess the Word', emoji: '🔤', players: '1–10', desc: 'Collaborative letter guessing across CS & science categories.', gradient: 'from-sky-600/30 to-cyan-500/20' },
  { id: 'pictionary', name: 'Pictionary', emoji: '🎨', players: '2–10', desc: 'Real-time canvas drawing synced over Socket.IO with live guessing.', gradient: 'from-purple-600/30 to-violet-500/20' },
  { id: 'rps', name: 'Rock Paper Scissors', emoji: '✂️', players: '2–8', desc: 'Hidden simultaneous commit/reveal tournament first to 3.', gradient: 'from-teal-600/30 to-emerald-500/20' },
];

export const GamesPage: React.FC<{ peers: User[] }> = ({ peers }) => {
  const { activeGameRoomCode, setActiveGameRoomCode, toast } = useAppStore();
  const [rooms, setRooms] = useState<GameRoom[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [activeRoom, setActiveRoom] = useState<GameRoom | null>(null);
  const [joinCode, setJoinCode] = useState('');

  const loadRooms = async () => {
    const res = await api.get('/games/rooms');
    setRooms(res.data.rooms || []);
    setHistory(res.data.history || []);
  };

  useEffect(() => {
    void loadRooms();
    const socket = getSocket();
    if (!socket) return;
    const onUpdated = () => void loadRooms();
    const onState = (room: GameRoom) => {
      setActiveRoom(room);
    };
    socket.on('game:rooms_updated', onUpdated);
    socket.on('game:state', onState);
    return () => {
      socket.off('game:rooms_updated', onUpdated);
      socket.off('game:state', onState);
    };
  }, []);

  useEffect(() => {
    if (activeGameRoomCode && !activeRoom) {
      void handleJoinByCode(activeGameRoomCode);
    }
  }, [activeGameRoomCode]);

  const handleCreate = async (gameType: GameType) => {
    try {
      const res = await api.post('/games/rooms', { gameType });
      const room: GameRoom = res.data.room;
      setActiveRoom(room);
      setActiveGameRoomCode(room.code);
      getSocket()?.emit('game:join', { roomCode: room.code });
      toast('Room created!', `Share code ${room.code} with friends.`, 'success');
    } catch (err: any) {
      toast('Could not create room', err?.response?.data?.error || 'Try again.', 'error');
    }
  };

  const handleJoinByCode = async (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    try {
      const res = await api.post(`/games/rooms/${clean}/join`);
      setActiveRoom(res.data.room);
      setActiveGameRoomCode(clean);
      getSocket()?.emit('game:join', { roomCode: clean });
      setJoinCode('');
    } catch (err: any) {
      toast('Room not found', err?.response?.data?.error || 'Check the code.', 'error');
    }
  };

  if (activeRoom) {
    return (
      <GameStage
        room={activeRoom}
        peers={peers}
        onLeave={() => {
          getSocket()?.emit('game:leave', { roomCode: activeRoom.code });
          setActiveRoom(null);
          setActiveGameRoomCode(null);
          void loadRooms();
        }}
      />
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="glass-card flex flex-wrap items-center justify-between gap-4 rounded-3xl p-6">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-3 py-1 text-[11px] font-semibold text-rose-300">
            <Gamepad2 className="h-3.5 w-3.5" /> Real-Time Multiplayer Arcade
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">10 Playable Mini-Games</h1>
          <p className="mt-1 text-xs text-muted">
            Create a room, share a 6-character code, and play live with Socket.IO synchronization.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleJoinByCode(joinCode);
          }}
          className="flex items-center gap-2"
        >
          <div className="relative">
            <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-subtle" />
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="ROOM CODE"
              className="vybe-input w-36 rounded-xl py-2 pl-9 pr-3 font-mono text-xs uppercase tracking-widest"
            />
          </div>
          <button className="vybe-btn-primary rounded-xl px-4 py-2 text-xs font-semibold">Join</button>
        </form>
      </div>

      {/* Game Catalog Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {GAME_CATALOG.map((g) => (
          <div
            key={g.id}
            className={`glass-card flex flex-col justify-between rounded-2xl bg-gradient-to-br ${g.gradient} p-4 transition hover:-translate-y-0.5`}
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-3xl">{g.emoji}</span>
                <span className="flex items-center gap-1 rounded-full bg-black/30 px-2 py-0.5 text-[10px] font-semibold text-slate-200">
                  <Users className="h-2.5 w-2.5" /> {g.players}
                </span>
              </div>
              <h3 className="mt-3 text-sm font-extrabold">{g.name}</h3>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">{g.desc}</p>
            </div>
            <button
              onClick={() => void handleCreate(g.id)}
              className="vybe-btn-primary mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold"
            >
              <Play className="h-3.5 w-3.5" /> Play Now
            </button>
          </div>
        ))}
      </div>

      {/* Active Rooms & Match History */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="glass-card rounded-3xl p-5">
          <h2 className="mb-3 text-base font-bold">Open Rooms ({rooms.length})</h2>
          {rooms.length === 0 ? (
            <p className="text-xs text-subtle">No active rooms — launch any game above!</p>
          ) : (
            <div className="space-y-2">
              {rooms.slice(0, 8).map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-2xl border border-vybe bg-white/[0.02] p-3">
                  <div>
                    <p className="text-xs font-bold">{r.title}</p>
                    <p className="text-[11px] text-subtle">
                      Code: <code className="text-cyan-300">{r.code}</code> · {r.players.length}/{r.maxPlayers} · {r.status}
                    </p>
                  </div>
                  <button
                    onClick={() => void handleJoinByCode(r.code)}
                    className="rounded-xl bg-accent-soft px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                  >
                    Join
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="glass-card rounded-3xl p-5">
          <h2 className="mb-3 flex items-center gap-2 text-base font-bold">
            <History className="h-4 w-4 text-accent" /> Recent Match History
          </h2>
          {history.length === 0 ? (
            <p className="text-xs text-subtle">Finished matches will appear here.</p>
          ) : (
            <div className="space-y-2">
              {history.slice(0, 8).map((h) => (
                <div key={h.id} className="flex items-center justify-between rounded-2xl bg-white/[0.02] px-3 py-2 text-xs">
                  <div>
                    <p className="font-semibold capitalize">{h.gameType.replace(/_/g, ' ')}</p>
                    <p className="text-[10px] text-subtle">Room {h.roomCode}</p>
                  </div>
                  <span className="font-semibold text-amber-300">{h.winnerName || 'Draw'}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
