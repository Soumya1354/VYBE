import { Router } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../db/store.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { broadcastPresence } from '../services/realtime.js';

const router = Router();

const updateProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(48).optional(),
  bio: z.string().max(260).optional(),
  customStatus: z.string().max(90).optional(),
  status: z.enum(['online', 'idle', 'dnd', 'offline']).optional(),
  theme: z.enum(['dark', 'light']).optional(),
  accentColor: z.enum(['violet', 'cyan', 'emerald', 'rose', 'amber']).optional(),
  avatarUrl: z
    .string()
    .max(25000)
    .refine(
      (v) =>
        v === '' ||
        v.startsWith('https://') ||
        v.startsWith('http://') ||
        v.startsWith('data:image/svg+xml') ||
        v.startsWith('data:image/png;base64,') ||
        v.startsWith('data:image/jpeg;base64,') ||
        v.startsWith('data:image/webp;base64,'),
      'Invalid avatar URL or image data'
    )
    .optional(),
  avatarConfig: z
    .object({
      style: z.enum(['orb', 'crystal', 'bot', 'halo']),
      primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
      secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
      accessory: z.enum(['none', 'rings', 'crown', 'headphones', 'halo']),
    })
    .optional(),
  privacy: z
    .object({
      profileVisibility: z.enum(['public', 'friends', 'private']).optional(),
      whoCanMessage: z.enum(['everyone', 'friends', 'nobody']).optional(),
      whoCanCall: z.enum(['everyone', 'friends', 'nobody']).optional(),
      showOnlineStatus: z.boolean().optional(),
      showReadReceipts: z.boolean().optional(),
      showActivity: z.boolean().optional(),
    })
    .optional(),
  notifications: z
    .object({
      messages: z.boolean().optional(),
      friendRequests: z.boolean().optional(),
      calls: z.boolean().optional(),
      groups: z.boolean().optional(),
      files: z.boolean().optional(),
      games: z.boolean().optional(),
      mentions: z.boolean().optional(),
      soundEnabled: z.boolean().optional(),
    })
    .optional(),
});

router.get('/', requireAuth, (req: AuthRequest, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const viewerId = req.userId!;
  const users = db.data.users
    .filter((u) => {
      if (u.id === viewerId) return false;
      if (u.privacy.profileVisibility === 'private' && !db.areFriends(viewerId, u.id)) return false;
      if (!q) return true;
      return u.username.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q);
    })
    .map((u) => db.toPublicUser(u, viewerId));
  res.json({ users });
});

router.get('/blocked', requireAuth, (req: AuthRequest, res) => {
  const me = db.data.users.find((u) => u.id === req.userId);
  if (!me) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const blocked = me.blockedUserIds
    .map((id) => db.data.users.find((u) => u.id === id))
    .filter(Boolean)
    .map((u) => db.toPublicUser(u!, req.userId));
  res.json({ blocked });
});

router.get('/dashboard-summary', requireAuth, (req: AuthRequest, res) => {
  const viewerId = req.userId!;
  const me = db.data.users.find((u) => u.id === viewerId);
  if (!me) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const friendIds = db.data.friendships
    .filter((f) => f.status === 'accepted' && (f.requesterId === viewerId || f.recipientId === viewerId))
    .map((f) => (f.requesterId === viewerId ? f.recipientId : f.requesterId));

  const friends = friendIds
    .map((id) => db.data.users.find((u) => u.id === id))
    .filter(Boolean)
    .map((u) => db.toPublicUser(u!, viewerId));

  const communityPeers = db.data.users
    .filter((u) => u.id !== viewerId)
    .map((u) => db.toPublicUser(u, viewerId));

  const activeCalls = db.data.calls.filter((c) => c.status === 'active' || c.status === 'ringing').slice(0, 8);
  const myConversations = db.data.conversations
    .filter((c) => c.members.some((m) => m.userId === viewerId))
    .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));

  const unreadNotifications = db.data.notifications.filter((n) => n.userId === viewerId && !n.read).length;

  res.json({
    friends,
    communityPeers,
    onlineCount: communityPeers.filter((p) => p.status === 'online' || p.status === 'idle').length,
    activeCalls,
    conversationsCount: myConversations.length,
    unreadNotifications,
    activeGames: db.data.gameRooms.filter((r) => r.status !== 'finished').length,
    storageMode: db.storageMode,
    spaces: db.data.spaceRooms,
    stats: me.stats,
  });
});

router.get('/:id', requireAuth, (req: AuthRequest, res) => {
  const target = db.data.users.find((u) => u.id === req.params.id || u.username === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const viewerId = req.userId!;
  const isFriend = db.areFriends(viewerId, target.id);
  if (target.id !== viewerId && target.privacy.profileVisibility === 'private' && !isFriend) {
    res.status(403).json({ error: 'This profile is private.' });
    return;
  }
  const sharedMedia = db.data.files
    .filter((f) => f.ownerId === target.id)
    .slice(0, 12);
  res.json({ user: db.toPublicUser(target, viewerId), sharedMedia });
});

router.patch('/me', requireAuth, (req: AuthRequest, res, next) => {
  try {
    const parsed = updateProfileSchema.parse(req.body);
    const user = db.data.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    if (parsed.displayName !== undefined) user.displayName = parsed.displayName;
    if (parsed.bio !== undefined) user.bio = parsed.bio;
    if (parsed.customStatus !== undefined) user.customStatus = parsed.customStatus;
    if (parsed.status !== undefined) user.status = parsed.status;
    if (parsed.theme !== undefined) user.theme = parsed.theme;
    if (parsed.accentColor !== undefined) user.accentColor = parsed.accentColor;
    if (parsed.avatarUrl !== undefined) user.avatarUrl = parsed.avatarUrl;
    if (parsed.avatarConfig) user.avatarConfig = parsed.avatarConfig;
    if (parsed.privacy) user.privacy = { ...user.privacy, ...parsed.privacy };
    if (parsed.notifications) user.notifications = { ...user.notifications, ...parsed.notifications };

    user.updatedAt = new Date().toISOString();
    db.save();

    if (parsed.status || parsed.customStatus !== undefined || parsed.privacy?.showOnlineStatus !== undefined) {
      broadcastPresence(user.id, user.status);
    }

    res.json({ user: db.toPublicUser(user, user.id) });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/block', requireAuth, (req: AuthRequest, res) => {
  const targetId = String(req.params.id);
  if (targetId === req.userId) {
    res.status(400).json({ error: 'Cannot block yourself.' });
    return;
  }
  const me = db.data.users.find((u) => u.id === req.userId);
  if (!me) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  if (!me.blockedUserIds.includes(targetId)) {
    me.blockedUserIds.push(targetId);
  }
  // Remove friendship if blocked
  db.data.friendships = db.data.friendships.filter(
    (f) => !((f.requesterId === me.id && f.recipientId === targetId) || (f.requesterId === targetId && f.recipientId === me.id))
  );
  db.save();
  res.json({ ok: true, blockedUserIds: me.blockedUserIds });
});

router.delete('/:id/block', requireAuth, (req: AuthRequest, res) => {
  const me = db.data.users.find((u) => u.id === req.userId);
  if (!me) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  me.blockedUserIds = me.blockedUserIds.filter((id) => id !== req.params.id);
  db.save();
  res.json({ ok: true, blockedUserIds: me.blockedUserIds });
});

router.post('/:id/report', requireAuth, (req: AuthRequest, res) => {
  const schema = z.object({
    reason: z.string().trim().min(2).max(120),
    details: z.string().max(1000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid report reason.' });
    return;
  }
  const report = {
    id: uuidv4(),
    reporterId: req.userId!,
    targetUserId: String(req.params.id),
    reason: parsed.data.reason,
    details: parsed.data.details || '',
    status: 'open' as const,
    createdAt: new Date().toISOString(),
  };
  db.data.reports.push(report);
  db.save();
  res.status(201).json({ ok: true, reportId: report.id });
});

export default router;
