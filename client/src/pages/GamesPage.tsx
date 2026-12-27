import React, { useEffect, useState } from 'react';
import { History, KeyRound, Play, Settings, Users } from 'lucide-react';
import { api } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { useAppStore } from '@/stores/useAppStore';
import { GameStage } from '@/components/games/GameStage';
import type { GameRoom, GameType, User } from '@/types';

const GAME_CATALOG: { id: GameType; name: string; emoji: string; players: string; desc: string }[] = [
  { id: 'tictactoe', name: 'Tic-Tac-Toe', emoji: '⭕', players: '2–8', desc: 'Classic quick match with live turns.' },
  { id: 'ludo', name: 'Ludo', emoji: '🎲', players: '2–4', desc: 'Race tokens home & roll bonus 6s.' },
  { id: 'chess', name: 'Chess', emoji: '♟️', players: '2', desc: 'Full legal moves synced live.' },
  { id: 'uno', name: 'NOVA Cards', emoji: '🃏', players: '2–6', desc: 'Match colors with Skip & Wild +4.' },
  { id: 'rps', name: 'Rock Paper Scissors', emoji: '✂️', players: '2–8', desc: 'First to 3 wins, simultaneous reveal.' },
  { id: 'quick_quiz', name: 'Quick Quiz', emoji: '⚡', players: '1–12', desc: 'Speed trivia rounds with leaderboard.' },
  { id: 'guess_word', name: 'Guess the Word', emoji: '🔤', players: '1–10', desc: 'Guess letters together before tries run out.' },
  { id: 'pictionary', name: 'Pictionary', emoji: '🎨', players: '2–10', desc: 'Draw live on canvas & guess the word.' },
  { id: 'truth_or_dare', name: 'Truth or Dare', emoji: '🎭', players: '2–12', desc: 'Fun prompts for friends & groups.' },
  { id: 'would_you_rather', name: 'Would You Rather', emoji: '⚖️', players: '2–12', desc: 'Vote live and see results instantly.' },
];

export const GamesPage: React.FC<{ peers: User[] }> = ({ peers }) => {
  const { activeGameRoomCode, setActiveGameRoomCode, setView, toast } = useAppStore();
  const [rooms, setRooms] = useState<GameRoom[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [activeRoom, setActiveRoom] = useState<GameRoom | null>(null);
  const [joinCode, setJoinCode] = useState('');

  const loadRooms = async () => {
    try {
      const res = await api.get('/games/rooms');
      setRooms(res.data.rooms || []);
      setHistory(res.data.history || []);
    } catch {
      // Quietly handle
    }
  };

  useEffect(() => {
    void loadRooms();
    const socket = getSocket();
    if (!socket) return;
    const onUpdated = () => void loadRooms();
    const onState = (room: GameRoom) => setActiveRoom(room);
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
      toast('Room ready', `Share code ${room.code} with friends.`, 'success');
    } catch (err: any) {
      toast('Could not start game', err?.response?.data?.error || 'Try again.', 'error');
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
      <div className="h-full overflow-y-auto bg-[var(--vybe-bg)] p-3 sm:p-5">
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
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl pb-10">
      <header className="vybe-header-3d sticky top-0 z-10 flex h-16 items-center justify-between border-b border-vybe bg-header px-4">
        <h1 className="text-xl font-bold text-[var(--vybe-text)]">Games</h1>
        <button
          onClick={() => setView('settings')}
          className="rounded-full p-2 text-muted hover:bg-[var(--vybe-hover)] md:hidden"
          title="Settings"
        >
          <Settings className="h-5 w-5" />
        </button>
      </header>

      <div className="space-y-5 p-4">
        {/* Join with Room Code */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleJoinByCode(joinCode);
          }}
          className="flex items-center gap-2 rounded-2xl border border-vybe bg-header/60 p-3"
        >
          <div className="relative flex-1">
            <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-subtle" />
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="Enter room code to join a friend"
              className="vybe-input w-full rounded-xl py-2 pl-9 pr-3 font-mono text-sm uppercase tracking-wider"
            />
          </div>
          <button
            type="submit"
            disabled={!joinCode.trim()}
            className="vybe-btn-primary rounded-xl px-5 py-2 text-sm disabled:opacity-50"
          >
            Join
          </button>
        </form>

        {/* Simple 3D-styled Game Grid */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {GAME_CATALOG.map((g) => (
            <button
              key={g.id}
              onClick={() => void handleCreate(g.id)}
              className="vybe-bubble-3d-in flex flex-col items-start justify-between rounded-2xl bg-[var(--vybe-bubble-in)] p-3.5 text-left"
            >
              <div className="flex w-full items-center justify-between">
                <span className="text-3xl">{g.emoji}</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-black/20 px-2 py-0.5 text-[10px] font-medium text-muted">
                  <Users className="h-2.5 w-2.5" /> {g.players}
                </span>
              </div>
              <div className="mt-3 w-full">
                <h3 className="text-sm font-semibold text-[var(--vybe-text)]">{g.name}</h3>
                <p className="mt-0.5 line-clamp-2 text-[11px] text-subtle">{g.desc}</p>
              </div>
              <span className="mt-3 inline-flex w-full items-center justify-center gap-1 rounded-lg bg-[var(--vybe-accent)] py-1.5 text-xs font-semibold text-white">
                <Play className="h-3 w-3 fill-current" /> Play
              </span>
            </button>
          ))}
        </section>

        {/* Active Rooms */}
        {rooms.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--vybe-accent)]">
              Open Rooms ({rooms.length})
            </h2>
            <div className="space-y-2">
              {rooms.slice(0, 8).map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded-xl border border-vybe bg-header/50 px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-sm font-medium">{r.title}</p>
                    <p className="text-xs text-subtle">
                      Code: <strong className="font-mono text-[var(--vybe-text)]">{r.code}</strong> · {r.players.length}/{r.maxPlayers} · {r.status}
                    </p>
                  </div>
                  <button
                    onClick={() => void handleJoinByCode(r.code)}
                    className="vybe-btn-primary rounded-full px-4 py-1.5 text-xs"
                  >
                    Join
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Recent History */}
        {history.length > 0 && (
          <section className="space-y-2">
            <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-subtle">
              <History className="h-3.5 w-3.5" /> Recent Matches
            </h2>
            <div className="space-y-1.5">
              {history.slice(0, 6).map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between rounded-xl bg-header/40 px-3.5 py-2 text-xs"
                >
                  <span className="font-medium capitalize">
                    {h.gameType.replace(/_/g, ' ')} · <span className="font-mono text-subtle">{h.roomCode}</span>
                  </span>
                  <span className="font-semibold text-[var(--vybe-accent)]">
                    {h.winnerName || 'Draw'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
