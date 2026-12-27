import type { Server, Socket } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';
import { verifyAccessToken } from '../utils/crypto.js';
import { db } from '../db/store.js';
import {
  addUserSocket,
  broadcastPresence,
  emitToUser,
  pushNotification,
  removeUserSocket,
  setIO,
} from '../services/realtime.js';
import { applyGameAction, initializeGameState, sanitizeRoomForUser } from '../services/gameEngine.js';
import type { CallRecord, GameRoomRecord } from '../types/index.js';

interface AuthedSocket extends Socket {
  userId?: string;
  username?: string;
}

function broadcastRoomState(io: Server, room: GameRoomRecord) {
  for (const p of room.players) {
    io.to(`user:${p.userId}`).emit('game:state', sanitizeRoomForUser(room, p.userId));
  }
}

export function attachSocketServer(io: Server) {
  setIO(io);

  io.use((socket: AuthedSocket, next) => {
    const token =
      socket.handshake.auth?.token ||
      (typeof socket.handshake.headers.authorization === 'string'
        ? socket.handshake.headers.authorization.slice(7)
        : '');
    if (!token) {
      next(new Error('Authentication required'));
      return;
    }
    try {
      const payload = verifyAccessToken(token);
      socket.userId = payload.sub;
      socket.username = payload.username;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket: AuthedSocket) => {
    const userId = socket.userId!;
    socket.join(`user:${userId}`);

    // Join all member conversations automatically
    for (const c of db.data.conversations) {
      if (c.members.some((m) => m.userId === userId)) {
        socket.join(`conv:${c.id}`);
      }
    }

    const becameOnline = addUserSocket(userId, socket.id);
    if (becameOnline) {
      broadcastPresence(userId, 'online');
    }

    // --- CONVERSATIONS & TYPING -------------------------------------------------
    socket.on('conversation:join', (conversationId: string) => {
      const conv = db.data.conversations.find((c) => c.id === conversationId && c.members.some((m) => m.userId === userId));
      if (conv) socket.join(`conv:${conversationId}`);
    });

    socket.on('typing:start', ({ conversationId }: { conversationId: string }) => {
      const user = db.data.users.find((u) => u.id === userId);
      socket.to(`conv:${conversationId}`).emit('typing:update', {
        conversationId,
        userId,
        displayName: user?.displayName || 'Someone',
        isTyping: true,
      });
    });

    socket.on('typing:stop', ({ conversationId }: { conversationId: string }) => {
      socket.to(`conv:${conversationId}`).emit('typing:update', {
        conversationId,
        userId,
        isTyping: false,
      });
    });

    // --- WEBRTC CALL SIGNALING --------------------------------------------------
    socket.on(
      'call:initiate',
      (
        payload: { targetUserIds: string[]; mode: 'audio' | 'video'; conversationId?: string; isGroup?: boolean },
        ack?: (resp: any) => void
      ) => {
        const caller = db.data.users.find((u) => u.id === userId);
        if (!caller) return;
        const allowedTargets = (payload.targetUserIds || []).filter((tid) => {
          if (tid === userId) return false;
          if (db.isBlockedEitherWay(userId, tid)) return false;
          const t = db.data.users.find((u) => u.id === tid);
          if (!t) return false;
          if (t.privacy.whoCanCall === 'nobody') return false;
          if (t.privacy.whoCanCall === 'friends' && !db.areFriends(userId, tid)) return false;
          return true;
        });

        const call: CallRecord = {
          id: uuidv4(),
          conversationId: payload.conversationId,
          hostId: userId,
          participantIds: [userId, ...allowedTargets],
          joinedUserIds: [userId],
          mode: payload.mode || 'video',
          isGroup: Boolean(payload.isGroup || allowedTargets.length > 1),
          status: 'ringing',
          startedAt: new Date().toISOString(),
          durationSec: 0,
        };
        db.data.calls.unshift(call);
        if (db.data.calls.length > 200) db.data.calls = db.data.calls.slice(0, 200);
        caller.stats.callsJoined += 1;
        db.save();

        socket.join(`call:${call.id}`);
        io.emit('calls:active_updated', {});

        for (const tid of allowedTargets) {
          emitToUser(tid, 'call:incoming', {
            call,
            from: db.toPublicUser(caller, tid),
          });
          pushNotification({
            userId: tid,
            type: 'call',
            title: `Incoming ${call.mode} call`,
            body: `${caller.displayName} is calling you on VYBE.`,
            actorId: userId,
            link: { view: 'calls', entityId: call.id },
          });
        }

        ack?.({ ok: true, call });
      }
    );

    socket.on('call:accept', ({ callId }: { callId: string }, ack?: (resp: any) => void) => {
      const call = db.data.calls.find((c) => c.id === callId);
      if (!call) {
        ack?.({ ok: false, error: 'Call not found.' });
        return;
      }
      if (!call.joinedUserIds.includes(userId)) call.joinedUserIds.push(userId);
      if (!call.participantIds.includes(userId)) call.participantIds.push(userId);
      call.status = 'active';
      if (!call.answeredAt) call.answeredAt = new Date().toISOString();
      const me = db.data.users.find((u) => u.id === userId);
      if (me) me.stats.callsJoined += 1;
      db.save();

      socket.join(`call:${call.id}`);
      const existingPeers = call.joinedUserIds.filter((id) => id !== userId);
      socket.to(`call:${call.id}`).emit('call:peer_joined', {
        callId: call.id,
        userId,
        user: me ? db.toPublicUser(me, userId) : null,
      });
      io.emit('calls:active_updated', {});
      ack?.({ ok: true, call, existingPeers });
    });

    socket.on('call:reject', ({ callId }: { callId: string }) => {
      const call = db.data.calls.find((c) => c.id === callId);
      if (!call) return;
      socket.to(`call:${call.id}`).emit('call:rejected', { callId, userId });
      if (call.joinedUserIds.length <= 1 && !call.isGroup) {
        call.status = 'rejected';
        call.endedAt = new Date().toISOString();
        db.save();
        io.emit('calls:active_updated', {});
      }
    });

    socket.on('call:offer', ({ callId, targetUserId, sdp }: { callId: string; targetUserId: string; sdp: any }) => {
      emitToUser(targetUserId, 'call:offer', { callId, fromUserId: userId, sdp });
    });

    socket.on('call:answer', ({ callId, targetUserId, sdp }: { callId: string; targetUserId: string; sdp: any }) => {
      emitToUser(targetUserId, 'call:answer', { callId, fromUserId: userId, sdp });
    });

    socket.on('call:ice-candidate', ({ callId, targetUserId, candidate }: { callId: string; targetUserId: string; candidate: any }) => {
      emitToUser(targetUserId, 'call:ice-candidate', { callId, fromUserId: userId, candidate });
    });

    socket.on('call:media_state', ({ callId, audio, video, screen }: { callId: string; audio: boolean; video: boolean; screen?: boolean }) => {
      socket.to(`call:${callId}`).emit('call:media_state', { callId, userId, audio, video, screen });
    });

    socket.on('call:leave', ({ callId }: { callId: string }) => {
      const call = db.data.calls.find((c) => c.id === callId);
      if (!call) return;
      socket.leave(`call:${callId}`);
      call.joinedUserIds = call.joinedUserIds.filter((id) => id !== userId);
      socket.to(`call:${callId}`).emit('call:peer_left', { callId, userId });

      if (call.joinedUserIds.length === 0) {
        const endTime = Date.now();
        call.endedAt = new Date(endTime).toISOString();
        if (call.answeredAt) {
          call.durationSec = Math.max(1, Math.round((endTime - new Date(call.answeredAt).getTime()) / 1000));
          call.status = 'ended';
        } else {
          call.status = 'missed';
          for (const pid of call.participantIds) {
            if (pid !== call.hostId) {
              pushNotification({
                userId: pid,
                type: 'missed_call',
                title: 'Missed Call',
                body: `You missed a ${call.mode} call on VYBE.`,
                actorId: call.hostId,
                link: { view: 'calls' },
              });
            }
          }
        }
      }
      db.save();
      io.emit('calls:active_updated', {});
    });

    // --- MULTIPLAYER GAMES ------------------------------------------------------
    socket.on('game:join', ({ roomCode }: { roomCode: string }, ack?: (resp: any) => void) => {
      const code = String(roomCode || '').toUpperCase();
      const room = db.data.gameRooms.find((r) => r.code === code);
      if (!room) {
        ack?.({ ok: false, error: 'Room not found.' });
        return;
      }
      const user = db.data.users.find((u) => u.id === userId);
      if (user && !room.players.some((p) => p.userId === userId) && room.players.length < room.maxPlayers) {
        room.players.push({
          userId,
          displayName: user.displayName,
          avatarColor: user.avatarConfig.primaryColor,
          score: 0,
          ready: true,
        });
        room.history.unshift({ message: `${user.displayName} joined.`, at: new Date().toISOString() });
        db.save();
      }
      socket.join(`game:${code}`);
      broadcastRoomState(io, room);
      ack?.({ ok: true, room: sanitizeRoomForUser(room, userId) });
    });

    socket.on('game:start', ({ roomCode }: { roomCode: string }, ack?: (resp: any) => void) => {
      const room = db.data.gameRooms.find((r) => r.code === String(roomCode || '').toUpperCase());
      if (!room) {
        ack?.({ ok: false, error: 'Room not found.' });
        return;
      }
      room.status = 'playing';
      room.winnerId = null;
      room.winnerName = null;
      room.state = initializeGameState(room.gameType, room.players);
      room.history.unshift({ message: 'Match started!', at: new Date().toISOString() });
      room.updatedAt = new Date().toISOString();
      db.save();
      broadcastRoomState(io, room);
      io.emit('game:rooms_updated', {});
      ack?.({ ok: true });
    });

    socket.on(
      'game:action',
      ({ roomCode, action, payload }: { roomCode: string; action: string; payload?: Record<string, any> }, ack?: (resp: any) => void) => {
        const room = db.data.gameRooms.find((r) => r.code === String(roomCode || '').toUpperCase());
        if (!room) {
          ack?.({ ok: false, error: 'Room not found.' });
          return;
        }
        const res = applyGameAction(room, userId, action, payload || {});
        if (!res.ok) {
          ack?.(res);
          return;
        }
        room.updatedAt = new Date().toISOString();
        db.save();
        if (action === 'stroke' && res.stroke) {
          socket.to(`game:${room.code}`).emit('game:stroke', { roomCode: room.code, stroke: res.stroke });
        } else {
          broadcastRoomState(io, room);
        }
        ack?.({ ok: true });
      }
    );

    socket.on('game:rematch', ({ roomCode }: { roomCode: string }) => {
      const room = db.data.gameRooms.find((r) => r.code === String(roomCode || '').toUpperCase());
      if (!room) return;
      room.status = 'playing';
      room.winnerId = null;
      room.winnerName = null;
      room.state = initializeGameState(room.gameType, room.players);
      room.history.unshift({ message: 'Rematch started!', at: new Date().toISOString() });
      room.updatedAt = new Date().toISOString();
      db.save();
      broadcastRoomState(io, room);
    });

    socket.on('game:leave', ({ roomCode }: { roomCode: string }) => {
      socket.leave(`game:${String(roomCode || '').toUpperCase()}`);
    });

    socket.on('disconnect', () => {
      const wentOffline = removeUserSocket(userId, socket.id);
      if (wentOffline) {
        broadcastPresence(userId, 'offline');
      }
    });
  });
}
