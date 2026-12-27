import { Router } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../db/store.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { randomCode } from '../utils/crypto.js';
import { getGameMeta, initializeGameState, sanitizeRoomForUser } from '../services/gameEngine.js';
import { emitToUser, getIO, pushNotification } from '../services/realtime.js';
import type { GameRoomRecord, GameType } from '../types/index.js';

const router = Router();

const gameTypeSchema = z.enum([
  'tictactoe', 'chess', 'ludo', 'uno', 'truth_or_dare',
  'would_you_rather', 'quick_quiz', 'guess_word', 'pictionary', 'rps',
]);

router.get('/rooms', requireAuth, (req: AuthRequest, res) => {
  const uid = req.userId!;
  const rooms = db.data.gameRooms
    .filter((r) => r.status !== 'finished' || r.players.some((p) => p.userId === uid))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 40)
    .map((r) => sanitizeRoomForUser(r, uid));
  res.json({
    rooms,
    history: db.data.gameHistory.slice(0, 25),
  });
});

router.get('/rooms/:code', requireAuth, (req: AuthRequest, res) => {
  const room = db.data.gameRooms.find((r) => r.code === String(req.params.code).toUpperCase());
  if (!room) {
    res.status(404).json({ error: 'Game room not found.' });
    return;
  }
  res.json({ room: sanitizeRoomForUser(room, req.userId!) });
});

router.post('/rooms', requireAuth, (req: AuthRequest, res, next) => {
  try {
    const schema = z.object({
      gameType: gameTypeSchema,
      title: z.string().trim().max(60).optional(),
      inviteUserIds: z.array(z.string()).optional(),
    });
    const parsed = schema.parse(req.body);
    const uid = req.userId!;
    const user = db.data.users.find((u) => u.id === uid);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const meta = getGameMeta(parsed.gameType as GameType);
    const now = new Date().toISOString();
    const room: GameRoomRecord = {
      id: uuidv4(),
      code: randomCode(6),
      gameType: parsed.gameType as GameType,
      title: parsed.title || `${user.displayName}'s ${meta.label}`,
      hostId: uid,
      status: 'lobby',
      players: [
        {
          userId: uid,
          displayName: user.displayName,
          avatarColor: user.avatarConfig.primaryColor,
          score: 0,
          ready: true,
        },
      ],
      maxPlayers: meta.maxPlayers,
      state: {},
      history: [{ message: `${user.displayName} created the room.`, at: now }],
      createdAt: now,
      updatedAt: now,
    };
    room.state = initializeGameState(room.gameType, room.players);
    db.data.gameRooms.unshift(room);
    if (db.data.gameRooms.length > 100) db.data.gameRooms = db.data.gameRooms.slice(0, 100);
    db.save();

    for (const invId of parsed.inviteUserIds || []) {
      if (invId === uid) continue;
      pushNotification({
        userId: invId,
        type: 'game_invite',
        title: `Game Invite: ${meta.label}`,
        body: `${user.displayName} invited you to join room ${room.code}!`,
        actorId: uid,
        link: { view: 'games', entityId: room.code },
      });
      emitToUser(invId, 'game:invite', { roomCode: room.code, gameType: room.gameType, from: user.displayName });
    }

    getIO()?.emit('game:rooms_updated', {});
    res.status(201).json({ room: sanitizeRoomForUser(room, uid) });
  } catch (err) {
    next(err);
  }
});

router.post('/rooms/:code/join', requireAuth, (req: AuthRequest, res) => {
  const uid = req.userId!;
  const user = db.data.users.find((u) => u.id === uid);
  const room = db.data.gameRooms.find((r) => r.code === String(req.params.code).toUpperCase());
  if (!room || !user) {
    res.status(404).json({ error: 'Room code not found.' });
    return;
  }
  if (!room.players.some((p) => p.userId === uid)) {
    if (room.players.length >= room.maxPlayers) {
      res.status(400).json({ error: 'Room is full.' });
      return;
    }
    room.players.push({
      userId: uid,
      displayName: user.displayName,
      avatarColor: user.avatarConfig.primaryColor,
      score: 0,
      ready: true,
    });
    room.history.unshift({ message: `${user.displayName} joined the room.`, at: new Date().toISOString() });
    room.updatedAt = new Date().toISOString();
    db.save();
  }
  res.json({ room: sanitizeRoomForUser(room, uid) });
});

router.post('/rooms/:code/invite', requireAuth, (req: AuthRequest, res) => {
  const room = db.data.gameRooms.find((r) => r.code === String(req.params.code).toUpperCase());
  const targetId = String(req.body?.userId || '');
  const me = db.data.users.find((u) => u.id === req.userId);
  if (!room || !me || !targetId) {
    res.status(400).json({ error: 'Invalid invite.' });
    return;
  }
  const meta = getGameMeta(room.gameType);
  pushNotification({
    userId: targetId,
    type: 'game_invite',
    title: `Game Invite: ${meta.label}`,
    body: `${me.displayName} invited you to room ${room.code}!`,
    actorId: me.id,
    link: { view: 'games', entityId: room.code },
  });
  res.json({ ok: true });
});

export default router;
