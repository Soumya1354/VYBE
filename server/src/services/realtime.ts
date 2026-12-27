import type { Server } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../db/store.js';
import type { NotificationRecord, PresenceStatus } from '../types/index.js';

let ioInstance: Server | null = null;
// Supports multi-tab connections per userId
const activeSockets = new Map<string, Set<string>>();

export function setIO(io: Server) {
  ioInstance = io;
}

export function getIO(): Server | null {
  return ioInstance;
}

export function addUserSocket(userId: string, socketId: string): boolean {
  let set = activeSockets.get(userId);
  const wasOffline = !set || set.size === 0;
  if (!set) {
    set = new Set();
    activeSockets.set(userId, set);
  }
  set.add(socketId);
  if (wasOffline) {
    const user = db.data.users.find((u) => u.id === userId);
    if (user && user.status === 'offline') {
      user.status = 'online';
      user.lastSeenAt = new Date().toISOString();
      db.save();
    }
  }
  return wasOffline;
}

export function removeUserSocket(userId: string, socketId: string): boolean {
  const set = activeSockets.get(userId);
  if (!set) return false;
  set.delete(socketId);
  if (set.size === 0) {
    activeSockets.delete(userId);
    const user = db.data.users.find((u) => u.id === userId);
    if (user) {
      // Seed demo users stay online/idle gracefully only if never connected via real socket?
      // Better: accurately reflect real offline state!
      user.status = 'offline';
      user.lastSeenAt = new Date().toISOString();
      db.save();
    }
    return true;
  }
  return false;
}

export function isUserOnline(userId: string): boolean {
  const set = activeSockets.get(userId);
  return Boolean(set && set.size > 0);
}

export function emitToUser(userId: string, event: string, payload: unknown) {
  if (!ioInstance) return;
  ioInstance.to(`user:${userId}`).emit(event, payload);
}

export function emitToConversation(conversationId: string, event: string, payload: unknown) {
  if (!ioInstance) return;
  ioInstance.to(`conv:${conversationId}`).emit(event, payload);
}

export function broadcastPresence(userId: string, status: PresenceStatus) {
  if (!ioInstance) return;
  const user = db.data.users.find((u) => u.id === userId);
  const visibleStatus = user?.privacy.showOnlineStatus ? status : 'offline';
  ioInstance.emit('presence:update', {
    userId,
    status: visibleStatus,
    customStatus: user?.customStatus || '',
    lastSeenAt: user?.lastSeenAt || new Date().toISOString(),
  });
}

export function pushNotification(input: Omit<NotificationRecord, 'id' | 'read' | 'createdAt'>): NotificationRecord | null {
  const recipient = db.data.users.find((u) => u.id === input.userId);
  if (!recipient) return null;

  // Respect notification preferences
  const prefMap: Record<NotificationRecord['type'], keyof typeof recipient.notifications> = {
    message: 'messages',
    friend_request: 'friendRequests',
    friend_accept: 'friendRequests',
    call: 'calls',
    missed_call: 'calls',
    group_invite: 'groups',
    file: 'files',
    game_invite: 'games',
    mention: 'mentions',
    reply: 'mentions',
  };
  if (!recipient.notifications[prefMap[input.type]]) {
    return null;
  }

  const notif: NotificationRecord = {
    ...input,
    id: uuidv4(),
    read: false,
    createdAt: new Date().toISOString(),
  };
  db.data.notifications.unshift(notif);
  // Keep latest 500 notifications per user
  if (db.data.notifications.length > 2000) {
    db.data.notifications = db.data.notifications.slice(0, 2000);
  }
  db.save();
  emitToUser(input.userId, 'notification:new', notif);
  return notif;
}
