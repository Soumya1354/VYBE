import React, { useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { Copy, Crown, Eraser, Play, RotateCcw, Send, Trophy, UserPlus } from 'lucide-react';
import { getSocket } from '@/lib/socket';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/useAuthStore';
import { useAppStore } from '@/stores/useAppStore';
import type { GameRoom, User } from '@/types';

const PIECE_UNICODE: Record<string, string> = {
  wp: '♙', wn: '♘', wb: '♗', wr: '♖', wq: '♕', wk: '♔',
  bp: '♟', bn: '♞', bb: '♝', br: '♜', bq: '♛', bk: '♚',
};

const UNO_BG: Record<string, string> = {
  red: 'bg-gradient-to-br from-rose-500 to-red-700',
  yellow: 'bg-gradient-to-br from-amber-400 to-orange-500',
  green: 'bg-gradient-to-br from-emerald-500 to-teal-700',
  blue: 'bg-gradient-to-br from-sky-500 to-indigo-700',
  wild: 'bg-gradient-to-br from-violet-600 via-fuchsia-600 to-cyan-500',
};

const LUDO_DOT_COLORS: Record<string, string> = {
  violet: 'bg-violet-500 border-violet-200',
  cyan: 'bg-cyan-400 border-cyan-100',
  emerald: 'bg-emerald-500 border-emerald-200',
  amber: 'bg-amber-400 border-amber-100',
};

interface Props {
  room: GameRoom;
  peers: User[];
  onLeave: () => void;
}

export const GameStage: React.FC<Props> = ({ room, peers, onLeave }) => {
  const { user } = useAuthStore();
  const { toast } = useAppStore();
  const [selectedSq, setSelectedSq] = useState<string | null>(null);
  const [wildChoiceColor, setWildChoiceColor] = useState<'red' | 'yellow' | 'green' | 'blue'>('blue');
  const [guessText, setGuessText] = useState('');
  const [customTruth, setCustomTruth] = useState('');
  const [drawColor, setDrawColor] = useState('#22D3EE');
  const [showInvite, setShowInvite] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const currentPtsRef = useRef<{ x: number; y: number }[]>([]);

  const act = (action: string, payload?: Record<string, any>) => {
    getSocket()?.emit('game:action', { roomCode: room.code, action, payload }, (resp: any) => {
      if (resp && !resp.ok && resp.error) {
        toast('Move blocked', resp.error, 'warning');
      }
    });
  };

  // Pictionary live stroke rendering
  useEffect(() => {
    if (room.gameType !== 'pictionary') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const st of room.state.strokes || []) {
      drawStroke(ctx, st.points, st.color, st.size);
    }
  }, [room.gameType, room.state.strokes]);

  useEffect(() => {
    if (room.gameType !== 'pictionary') return;
    const socket = getSocket();
    if (!socket) return;
    const onStroke = ({ roomCode, stroke }: any) => {
      if (roomCode !== room.code) return;
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) drawStroke(ctx, stroke.points, stroke.color, stroke.size);
    };
    socket.on('game:stroke', onStroke);
    return () => {
      socket.off('game:stroke', onStroke);
    };
  }, [room.code, room.gameType]);

  function drawStroke(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[], color: string, size: number) {
    if (!pts || pts.length < 2) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
  }

  const getCanvasPoint = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvasRef.current!.width,
      y: ((e.clientY - rect.top) / rect.height) * canvasRef.current!.height,
    };
  };

  const invitePeer = async (pid: string) => {
    await api.post(`/games/rooms/${room.code}/invite`, { userId: pid });
    toast('Invite sent!', `Shared room ${room.code}.`, 'success');
  };

  const copyCode = () => {
    void navigator.clipboard.writeText(room.code);
    toast('Room code copied', room.code, 'info');
  };

  const s = room.state || {};
  const myTurnLudo = room.players[s.turnIndex % Math.max(room.players.length, 1)]?.userId === user?.id;
  const myTurnUno = room.players[s.turnIndex % Math.max(room.players.length, 1)]?.userId === user?.id;
  const isDrawer = s.drawerId === user?.id;

  return (
    <div className="space-y-4">
      {/* Room header */}
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-extrabold">{room.title}</h2>
            <button
              onClick={copyCode}
              className="inline-flex items-center gap-1 rounded-lg border border-vybe bg-white/5 px-2.5 py-0.5 font-mono text-xs font-bold text-cyan-300 hover:bg-white/10"
            >
              {room.code} <Copy className="h-3 w-3" />
            </button>
          </div>
          <p className="text-xs text-muted capitalize">
            Status: <strong className="text-white">{room.status}</strong> · {room.players.length}/{room.maxPlayers} players
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowInvite(!showInvite)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-vybe bg-white/5 px-3 py-1.5 text-xs font-semibold hover:bg-white/10"
          >
            <UserPlus className="h-3.5 w-3.5" /> Invite
          </button>
          {room.status === 'lobby' && (
            <button
              onClick={() => getSocket()?.emit('game:start', { roomCode: room.code })}
              className="vybe-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-semibold"
            >
              <Play className="h-3.5 w-3.5" /> Start Match
            </button>
          )}
          {room.status === 'finished' && (
            <button
              onClick={() => getSocket()?.emit('game:rematch', { roomCode: room.code })}
              className="vybe-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-semibold"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Rematch
            </button>
          )}
          <button onClick={onLeave} className="rounded-xl border border-vybe px-3 py-1.5 text-xs text-muted hover:text-white">
            Back to Arcade
          </button>
        </div>
      </div>

      {showInvite && (
        <div className="glass-card flex flex-wrap items-center gap-2 rounded-2xl p-3">
          <span className="text-xs text-muted">Send room invite:</span>
          {peers.map((p) => (
            <button
              key={p.id}
              onClick={() => void invitePeer(p.id)}
              className="rounded-full border border-vybe bg-white/5 px-3 py-1 text-xs hover:border-violet-400"
            >
              + {p.displayName}
            </button>
          ))}
        </div>
      )}

      {/* Winner Banner */}
      {room.status === 'finished' && (
        <div className="glass-card flex items-center justify-between gap-4 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-5">
          <div className="flex items-center gap-3">
            <Trophy className="h-9 w-9 text-amber-400" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-amber-300">Match Finished</p>
              <h3 className="text-xl font-extrabold">
                {room.winnerName ? `${room.winnerName} takes the victory!` : 'It ended in a draw!'}
              </h3>
            </div>
          </div>
          <button
            onClick={() => getSocket()?.emit('game:rematch', { roomCode: room.code })}
            className="vybe-btn-primary rounded-xl px-4 py-2 text-xs font-semibold"
          >
            Play Again
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Main Game Board */}
        <div className="glass-card min-h-[380px] rounded-3xl p-5 xl:col-span-8">
          {room.status === 'lobby' ? (
            <div className="flex h-full flex-col items-center justify-center py-14 text-center">
              <p className="text-lg font-bold">Lobby Open — Code: <span className="font-mono text-cyan-300">{room.code}</span></p>
              <p className="mt-1 max-w-md text-xs text-muted">
                Share this code with friends or open a second tab signed in as another peer to play live multiplayer.
                You can also press <strong>Start Match</strong> immediately to test solo!
              </p>
              <button
                onClick={() => getSocket()?.emit('game:start', { roomCode: room.code })}
                className="vybe-btn-primary mt-5 inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold"
              >
                <Play className="h-4 w-4" /> Launch Game Now
              </button>
            </div>
          ) : room.gameType === 'tictactoe' ? (
            <div className="flex flex-col items-center gap-4">
              <p className="text-sm font-semibold">Turn: <span className="text-accent">{s.turn}</span></p>
              <div className="grid grid-cols-3 gap-2.5">
                {(s.board || Array(9).fill(null)).map((cell: string | null, i: number) => (
                  <button
                    key={i}
                    onClick={() => act('move', { index: i })}
                    className="flex h-24 w-24 items-center justify-center rounded-2xl border border-vybe bg-white/[0.04] text-4xl font-extrabold transition hover:border-violet-400 hover:bg-white/10"
                  >
                    <span className={cell === 'X' ? 'text-violet-400' : 'text-cyan-400'}>{cell}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : room.gameType === 'chess' ? (
            (() => {
              const chess = new Chess(s.fen || undefined);
              const board = chess.board();
              const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
              return (
                <div className="flex flex-col items-center gap-3">
                  <p className="text-sm font-semibold text-cyan-300">{s.statusText}</p>
                  <div className="grid grid-cols-8 overflow-hidden rounded-2xl border border-white/15 shadow-2xl">
                    {board.map((row, ri) =>
                      row.map((sq, ci) => {
                        const coord = `${files[ci]}${8 - ri}`;
                        const dark = (ri + ci) % 2 === 1;
                        const selected = selectedSq === coord;
                        const glyph = sq ? PIECE_UNICODE[`${sq.color}${sq.type}`] : '';
                        return (
                          <button
                            key={coord}
                            onClick={() => {
                              if (!selectedSq) {
                                if (sq) setSelectedSq(coord);
                              } else if (selectedSq === coord) {
                                setSelectedSq(null);
                              } else {
                                act('move', { from: selectedSq, to: coord });
                                setSelectedSq(null);
                              }
                            }}
                            className={`flex h-10 w-10 items-center justify-center text-2xl transition sm:h-12 sm:w-12 sm:text-3xl ${
                              selected
                                ? 'bg-violet-500/70'
                                : dark
                                  ? 'bg-slate-800/90 hover:bg-slate-700'
                                  : 'bg-slate-300/20 hover:bg-slate-300/35'
                            }`}
                          >
                            <span className={sq?.color === 'w' ? 'text-white drop-shadow' : 'text-slate-950 dark:text-cyan-200'}>
                              {glyph}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                  <p className="text-[11px] text-subtle">Click source piece, then destination square. Legal moves enforced by chess.js.</p>
                </div>
              );
            })()
          ) : room.gameType === 'ludo' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold">
                    Turn: <span className="text-accent">{room.players[s.turnIndex % room.players.length]?.displayName}</span>
                  </p>
                  <p className="text-xs text-muted">
                    {s.lastRoll ? `Rolled a ${s.lastRoll} — click a glowing token to move!` : 'Roll the dice (6 leaves yard & grants bonus roll).'}
                  </p>
                </div>
                <button
                  onClick={() => act('roll')}
                  disabled={!myTurnLudo || !s.mustRoll}
                  className="vybe-btn-primary rounded-2xl px-5 py-2.5 text-sm font-bold disabled:opacity-40"
                >
                  🎲 Roll Dice {s.lastRoll ? `(${s.lastRoll})` : ''}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {room.players.map((p, pIdx) => {
                  const tokens: number[] = s.tokens?.[p.userId] || [-1, -1, -1, -1];
                  const active = s.turnIndex % room.players.length === pIdx;
                  const col = p.color || ['violet', 'cyan', 'emerald', 'amber'][pIdx % 4];
                  return (
                    <div
                      key={p.userId}
                      className={`rounded-2xl border p-4 ${active ? 'border-white/30 bg-white/[0.06]' : 'border-vybe bg-white/[0.02]'}`}
                    >
                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-sm font-bold">{p.displayName}</span>
                        <span className="text-[10px] uppercase tracking-wider text-subtle">{col}</span>
                      </div>
                      <div className="grid grid-cols-4 gap-2">
                        {tokens.map((pos, ti) => {
                          const canMove = active && !s.mustRoll && s.lastRoll && (pos === -1 ? s.lastRoll === 6 : pos + s.lastRoll <= 57);
                          return (
                            <button
                              key={ti}
                              onClick={() => canMove && act('move', { tokenIndex: ti })}
                              disabled={!canMove}
                              className={`flex flex-col items-center gap-1 rounded-xl border p-2 transition ${
                                canMove ? 'border-white bg-white/15 ring-2 ring-cyan-400' : 'border-vybe bg-black/20'
                              }`}
                            >
                              <span className={`h-6 w-6 rounded-full border-2 ${LUDO_DOT_COLORS[col]}`} />
                              <span className="text-[10px] font-mono">
                                {pos === -1 ? 'YARD' : pos === 57 ? 'HOME' : `${pos}/57`}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : room.gameType === 'uno' ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className={`flex h-28 w-20 flex-col items-center justify-center rounded-2xl border-2 border-white/30 text-white shadow-xl ${UNO_BG[s.topCard?.color || 'wild']}`}>
                    <span className="text-xl font-black">{s.topCard?.value || '?'}</span>
                    <span className="mt-1 text-[10px] uppercase opacity-80">{s.activeColor}</span>
                  </div>
                  <div className="space-y-1 text-xs">
                    <p>Active Color: <strong className="uppercase text-white">{s.activeColor}</strong></p>
                    <p>Deck Remaining: <strong>{s.deckCount}</strong></p>
                    <p>Turn: <strong className="text-accent">{room.players[s.turnIndex % room.players.length]?.displayName}</strong></p>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] text-subtle">Wild color:</span>
                    {(['red', 'yellow', 'green', 'blue'] as const).map((c) => (
                      <button
                        key={c}
                        onClick={() => setWildChoiceColor(c)}
                        className={`h-5 w-5 rounded-full border-2 ${wildChoiceColor === c ? 'border-white scale-110' : 'border-transparent'} ${UNO_BG[c]}`}
                      />
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => act('draw')} disabled={!myTurnUno} className="rounded-xl border border-vybe bg-white/5 px-3 py-2 text-xs font-semibold disabled:opacity-40">
                      Draw Card
                    </button>
                    <button onClick={() => act('nova')} className="vybe-btn-primary rounded-xl px-4 py-2 text-xs font-bold">
                      NOVA!
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold text-muted">Your Hand ({(s.myHand || []).length})</p>
                <div className="flex flex-wrap gap-2">
                  {(s.myHand || []).map((card: any) => (
                    <button
                      key={card.id}
                      onClick={() => act('play', { cardId: card.id, chosenColor: wildChoiceColor })}
                      disabled={!myTurnUno}
                      className={`flex h-24 w-16 flex-col items-center justify-center rounded-xl border border-white/25 text-white shadow-lg transition hover:-translate-y-1.5 disabled:opacity-60 ${UNO_BG[card.color]}`}
                    >
                      <span className="text-base font-black">{card.value}</span>
                      <span className="text-[9px] uppercase opacity-80">{card.color}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : room.gameType === 'truth_or_dare' ? (
            <div className="flex flex-col items-center justify-center gap-5 py-6 text-center">
              <p className="text-xs font-semibold uppercase tracking-widest text-accent">
                Up Next: {room.players[s.turnIndex % room.players.length]?.displayName}
              </p>
              {s.currentPrompt ? (
                <div className="w-full max-w-lg rounded-3xl border border-vybe bg-white/[0.04] p-6 space-y-4">
                  <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${s.mode === 'dare' ? 'bg-rose-500/20 text-rose-300' : 'bg-cyan-500/20 text-cyan-300'}`}>
                    {s.mode}
                  </span>
                  <p className="text-lg font-bold leading-snug">{s.currentPrompt}</p>
                  <div className="flex justify-center gap-2">
                    <button onClick={() => act('complete', { completed: true })} className="vybe-btn-primary rounded-xl px-5 py-2 text-xs font-semibold">Completed (+1)</button>
                    <button onClick={() => act('complete', { completed: false })} className="rounded-xl border border-vybe px-4 py-2 text-xs">Skip</button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap justify-center gap-4">
                  <button onClick={() => act('pick', { mode: 'truth', customPrompt: customTruth || undefined })} className="rounded-2xl bg-cyan-500/20 px-8 py-5 text-lg font-extrabold text-cyan-300 ring-1 ring-cyan-400/40 hover:bg-cyan-500/30">
                    TRUTH
                  </button>
                  <button onClick={() => act('pick', { mode: 'dare', customPrompt: customTruth || undefined })} className="rounded-2xl bg-rose-500/20 px-8 py-5 text-lg font-extrabold text-rose-300 ring-1 ring-rose-400/40 hover:bg-rose-500/30">
                    DARE
                  </button>
                </div>
              )}
              <input
                value={customTruth}
                onChange={(e) => setCustomTruth(e.target.value)}
                placeholder="Optional custom truth/dare prompt…"
                className="vybe-input w-full max-w-md rounded-xl px-3 py-2 text-xs"
              />
              <button onClick={() => act('end')} className="text-xs text-subtle underline hover:text-white">End Party Game</button>
            </div>
          ) : room.gameType === 'would_you_rather' ? (
            <div className="space-y-5 py-4">
              <p className="text-center text-xs font-semibold uppercase tracking-widest text-subtle">Question #{(s.questionIndex || 0) + 1}</p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {(['a', 'b'] as const).map((side) => {
                  const votes = Object.values(s.votes || {}) as string[];
                  const count = votes.filter((v) => v === side).length;
                  const pct = votes.length ? Math.round((count / votes.length) * 100) : 0;
                  const picked = s.votes?.[user?.id || ''] === side;
                  return (
                    <button
                      key={side}
                      onClick={() => act('vote', { choice: side })}
                      className={`glass-card flex min-h-[140px] flex-col justify-between rounded-2xl p-5 text-left transition ${
                        picked ? 'ring-2 ring-violet-400' : 'hover:border-white/30'
                      }`}
                    >
                      <span className="text-xs font-bold uppercase text-accent">Option {side.toUpperCase()}</span>
                      <p className="my-2 text-base font-bold">{s.question?.[side]}</p>
                      {s.revealed && (
                        <div>
                          <div className="h-2 overflow-hidden rounded-full bg-white/10">
                            <div className="h-full bg-gradient-to-r from-violet-500 to-cyan-400" style={{ width: `${pct}%` }} />
                          </div>
                          <p className="mt-1 text-xs text-muted">{pct}% ({count} votes)</p>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="flex justify-center gap-2">
                {!s.revealed && <button onClick={() => act('reveal')} className="rounded-xl border border-vybe px-4 py-2 text-xs">Reveal Votes</button>}
                <button onClick={() => act('next')} className="vybe-btn-primary rounded-xl px-5 py-2 text-xs font-semibold">Next Dilemma</button>
              </div>
            </div>
          ) : room.gameType === 'quick_quiz' ? (
            <div className="space-y-4 py-2">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>Question {(s.currentIndex || 0) + 1} / {s.totalQuestions || 6}</span>
                <span>Answered: {(s.answeredIds || []).length}/{room.players.length}</span>
              </div>
              <h3 className="text-lg font-bold">{s.currentQuestion?.q}</h3>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {(s.currentQuestion?.options || []).map((opt: string, idx: number) => {
                  const isCorrect = s.revealed && s.currentQuestion.a === idx;
                  const myPick = s.answers?.[user?.id || ''] === idx;
                  return (
                    <button
                      key={idx}
                      onClick={() => act('answer', { choice: idx })}
                      className={`rounded-2xl border p-4 text-left text-sm font-semibold transition ${
                        isCorrect
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                          : myPick
                            ? 'border-violet-400 bg-violet-500/20'
                            : 'border-vybe bg-white/[0.03] hover:bg-white/10'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              <div className="flex justify-end gap-2">
                {!s.revealed && <button onClick={() => act('reveal')} className="rounded-xl border border-vybe px-4 py-2 text-xs">Reveal Answer</button>}
                <button onClick={() => act('next')} className="vybe-btn-primary rounded-xl px-5 py-2 text-xs font-semibold">Next Question</button>
              </div>
            </div>
          ) : room.gameType === 'guess_word' ? (
            <div className="flex flex-col items-center gap-5 py-4 text-center">
              <div className="flex gap-3 text-xs">
                <span className="rounded-full bg-cyan-500/15 px-3 py-1 font-semibold text-cyan-300">{s.category}</span>
                <span className="rounded-full bg-rose-500/15 px-3 py-1 font-semibold text-rose-300">
                  Mistakes: {s.wrongCount || 0}/{s.maxWrong || 6}
                </span>
              </div>
              <p className="text-xs text-muted">Hint: {s.hint}</p>
              <p className="font-mono text-3xl font-extrabold tracking-[0.28em] text-white sm:text-4xl">
                {s.maskedWord || s.word}
              </p>
              <div className="flex max-w-md flex-wrap justify-center gap-1.5">
                {'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((l) => {
                  const used = (s.guessed || []).includes(l);
                  return (
                    <button
                      key={l}
                      disabled={used}
                      onClick={() => act('letter', { letter: l })}
                      className={`h-9 w-9 rounded-lg border text-xs font-bold transition ${
                        used ? 'border-transparent bg-white/5 text-subtle' : 'border-vybe bg-white/10 hover:border-violet-400'
                      }`}
                    >
                      {l}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : room.gameType === 'pictionary' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold">
                  {isDrawer ? (
                    <>Draw: <span className="rounded-lg bg-violet-500/20 px-2 py-0.5 text-cyan-300">{s.secretWord}</span></>
                  ) : (
                    <>Guess the drawing ({s.wordLength || '?'} letters)</>
                  )}
                </p>
                <div className="flex items-center gap-1.5">
                  {isDrawer && (
                    <>
                      {['#22D3EE', '#7C5CFF', '#F43F5E', '#10B981', '#F59E0B', '#FFFFFF'].map((c) => (
                        <button
                          key={c}
                          onClick={() => setDrawColor(c)}
                          className={`h-5 w-5 rounded-full border-2 ${drawColor === c ? 'border-white' : 'border-transparent'}`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                      <button onClick={() => act('clear')} className="rounded-lg border border-vybe p-1.5 text-muted hover:text-white">
                        <Eraser className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                  <button onClick={() => act('next_round')} className="vybe-btn-primary rounded-lg px-3 py-1 text-[11px] font-semibold">
                    Next Round
                  </button>
                </div>
              </div>
              <canvas
                ref={canvasRef}
                width={760}
                height={340}
                className="w-full touch-none rounded-2xl border border-vybe bg-slate-950"
                onMouseDown={(e) => {
                  if (!isDrawer) return;
                  drawingRef.current = true;
                  currentPtsRef.current = [getCanvasPoint(e)];
                }}
                onMouseMove={(e) => {
                  if (!isDrawer || !drawingRef.current) return;
                  const pt = getCanvasPoint(e);
                  currentPtsRef.current.push(pt);
                  const ctx = canvasRef.current?.getContext('2d');
                  if (ctx && currentPtsRef.current.length >= 2) {
                    drawStroke(ctx, currentPtsRef.current.slice(-2), drawColor, 4);
                  }
                }}
                onMouseUp={() => {
                  if (!isDrawer || !drawingRef.current) return;
                  drawingRef.current = false;
                  if (currentPtsRef.current.length > 1) {
                    act('stroke', { points: currentPtsRef.current, color: drawColor, size: 4 });
                  }
                  currentPtsRef.current = [];
                }}
              />
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!guessText.trim()) return;
                  act('guess', { text: guessText.trim() });
                  setGuessText('');
                }}
                className="flex gap-2"
              >
                <input
                  value={guessText}
                  onChange={(e) => setGuessText(e.target.value)}
                  placeholder={isDrawer ? 'Chat with guessers…' : 'Type your guess here!'}
                  className="vybe-input flex-1 rounded-xl px-3 py-2 text-xs"
                />
                <button className="vybe-btn-primary rounded-xl px-4 py-2 text-xs font-semibold">
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
              <div className="max-h-24 space-y-1 overflow-y-auto text-xs">
                {(s.guesses || []).slice(-6).map((g: any, i: number) => (
                  <p key={i} className={g.correct ? 'font-bold text-emerald-400' : 'text-muted'}>
                    <strong>{g.displayName}:</strong> {g.text}
                  </p>
                ))}
              </div>
            </div>
          ) : room.gameType === 'rps' ? (
            <div className="flex flex-col items-center gap-5 py-6 text-center">
              <p className="text-xs uppercase tracking-widest text-subtle">Round {s.round || 1} · First to {s.targetScore || 3}</p>
              {s.lastSummary && <p className="text-lg font-extrabold text-cyan-300">{s.lastSummary}</p>}
              <div className="flex flex-wrap justify-center gap-4">
                {[
                  { id: 'rock', emoji: '🪨', label: 'Rock' },
                  { id: 'paper', emoji: '📄', label: 'Paper' },
                  { id: 'scissors', emoji: '✂️', label: 'Scissors' },
                ].map((m) => (
                  <button
                    key={m.id}
                    onClick={() => act('choose', { choice: m.id })}
                    className={`flex h-28 w-28 flex-col items-center justify-center rounded-3xl border transition hover:-translate-y-1 ${
                      s.myChoice === m.id ? 'border-violet-400 bg-violet-500/20' : 'border-vybe bg-white/5 hover:border-white/30'
                    }`}
                  >
                    <span className="text-4xl">{m.emoji}</span>
                    <span className="mt-1 text-xs font-bold">{m.label}</span>
                  </button>
                ))}
              </div>
              {s.revealed && (
                <button onClick={() => act('next')} className="vybe-btn-primary rounded-xl px-5 py-2 text-xs font-semibold">
                  Next Round
                </button>
              )}
            </div>
          ) : null}
        </div>

        {/* Right Scoreboard & Match Log */}
        <div className="space-y-4 xl:col-span-4">
          <div className="glass-card rounded-3xl p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-subtle">
              <Crown className="h-3.5 w-3.5 text-amber-400" /> Scoreboard
            </h3>
            <div className="space-y-2">
              {[...room.players].sort((a, b) => b.score - a.score).map((p, idx) => (
                <div key={p.userId} className="flex items-center justify-between rounded-xl bg-white/[0.04] px-3 py-2 text-xs">
                  <span className="flex items-center gap-2 font-semibold">
                    <span className="text-subtle">#{idx + 1}</span>
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.avatarColor }} />
                    {p.displayName}
                  </span>
                  <span className="font-mono font-bold text-cyan-300">{p.score} pts</span>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card rounded-3xl p-4">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-widest text-subtle">Live Feed</h3>
            <div className="max-h-52 space-y-1.5 overflow-y-auto text-xs text-muted">
              {(room.history || []).map((h, i) => (
                <p key={i} className="rounded-lg bg-white/[0.02] px-2.5 py-1.5">{h.message}</p>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
