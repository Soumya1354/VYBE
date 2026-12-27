import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../db/store.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { pushNotification } from '../services/realtime.js';

const router = Router();

router.get('/', requireAuth, (req: AuthRequest, res) => {
  const uid = req.userId!;
  const all = db.data.friendships.filter((f) => f.requesterId === uid || f.recipientId === uid);

  const friends = all
    .filter((f) => f.status === 'accepted')
    .map((f) => {
      const peerId = f.requesterId === uid ? f.recipientId : f.requesterId;
      const peer = db.data.users.find((u) => u.id === peerId);
      return peer ? { friendshipId: f.id, since: f.updatedAt, user: db.toPublicUser(peer, uid) } : null;
    })
    .filter(Boolean);

  const incoming = all
    .filter((f) => f.status === 'pending' && f.recipientId === uid)
    .map((f) => {
      const peer = db.data.users.find((u) => u.id === f.requesterId);
      return peer ? { friendshipId: f.id, createdAt: f.createdAt, user: db.toPublicUser(peer, uid) } : null;
    })
    .filter(Boolean);

  const outgoing = all
    .filter((f) => f.status === 'pending' && f.requesterId === uid)
    .map((f) => {
      const peer = db.data.users.find((u) => u.id === f.recipientId);
      return peer ? { friendshipId: f.id, createdAt: f.createdAt, user: db.toPublicUser(peer, uid) } : null;
    })
    .filter(Boolean);

  const relatedIds = new Set<string>([uid]);
  for (const f of all) {
    relatedIds.add(f.requesterId);
    relatedIds.add(f.recipientId);
  }
  const suggestions = db.data.users
    .filter((u) => !relatedIds.has(u.id) && !db.isBlockedEitherWay(uid, u.id))
    .slice(0, 10)
    .map((u) => db.toPublicUser(u, uid));

  res.json({ friends, incoming, outgoing, suggestions });
});

router.post('/request', requireAuth, (req: AuthRequest, res) => {
  const uid = req.userId!;
  const targetId = String(req.body?.userId || '').trim();
  if (!targetId || targetId === uid) {
    res.status(400).json({ error: 'Invalid friend request target.' });
    return;
  }
  const target = db.data.users.find((u) => u.id === targetId);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (db.isBlockedEitherWay(uid, targetId)) {
    res.status(403).json({ error: 'Cannot send request due to block settings.' });
    return;
  }
  const existing = db.data.friendships.find(
    (f) => (f.requesterId === uid && f.recipientId === targetId) || (f.requesterId === targetId && f.recipientId === uid)
  );
  if (existing) {
    if (existing.status === 'accepted') {
      res.status(409).json({ error: 'Already friends.' });
      return;
    }
    if (existing.status === 'pending' && existing.requesterId === targetId) {
      existing.status = 'accepted';
      existing.updatedAt = new Date().toISOString();
      db.save();
      res.json({ friendship: existing, autoAccepted: true });
      return;
    }
    res.status(409).json({ error: 'Friend request already pending.' });
    return;
  }

  const now = new Date().toISOString();
  const friendship = {
    id: uuidv4(),
    requesterId: uid,
    recipientId: targetId,
    status: 'pending' as const,
    createdAt: now,
    updatedAt: now,
  };
  db.data.friendships.push(friendship);
  db.save();

  const me = db.data.users.find((u) => u.id === uid);
  pushNotification({
    userId: targetId,
    type: 'friend_request',
    title: 'New Friend Request',
    body: `${me?.displayName || 'Someone'} wants to connect with you on VYBE.`,
    actorId: uid,
    link: { view: 'friends' },
  });

  res.status(201).json({ friendship });
});

router.post('/:id/accept', requireAuth, (req: AuthRequest, res) => {
  const uid = req.userId!;
  const friendship = db.data.friendships.find((f) => f.id === req.params.id && f.recipientId === uid && f.status === 'pending');
  if (!friendship) {
    res.status(404).json({ error: 'Friend request not found.' });
    return;
  }
  friendship.status = 'accepted';
  friendship.updatedAt = new Date().toISOString();
  db.save();

  const me = db.data.users.find((u) => u.id === uid);
  pushNotification({
    userId: friendship.requesterId,
    type: 'friend_accept',
    title: 'Friend Request Accepted',
    body: `${me?.displayName || 'Your friend'} accepted your friend request!`,
    actorId: uid,
    link: { view: 'friends' },
  });

  res.json({ friendship });
});

router.delete('/:id', requireAuth, (req: AuthRequest, res) => {
  const uid = req.userId!;
  const idx = db.data.friendships.findIndex(
    (f) => f.id === req.params.id && (f.requesterId === uid || f.recipientId === uid)
  );
  if (idx === -1) {
    res.status(404).json({ error: 'Friendship not found.' });
    return;
  }
  db.data.friendships.splice(idx, 1);
  db.save();
  res.json({ ok: true });
});

export default router;
