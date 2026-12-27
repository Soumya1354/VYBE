import { Router } from 'express';
import { db } from '../db/store.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { getIO } from '../services/realtime.js';

const router = Router();

function enrichSpaces(viewerId: string) {
  return db.data.spaceRooms.map((room) => ({
    ...room,
    occupants: room.occupantIds
      .map((id) => db.data.users.find((u) => u.id === id))
      .filter(Boolean)
      .map((u) => db.toPublicUser(u!, viewerId)),
  }));
}

router.get('/', requireAuth, (req: AuthRequest, res) => {
  res.json({ spaces: enrichSpaces(req.userId!) });
});

router.post('/:id/join', requireAuth, (req: AuthRequest, res) => {
  const uid = req.userId!;
  const room = db.data.spaceRooms.find((r) => r.id === req.params.id);
  if (!room) {
    res.status(404).json({ error: '3D space not found.' });
    return;
  }
  for (const r of db.data.spaceRooms) {
    r.occupantIds = r.occupantIds.filter((id) => id !== uid);
  }
  room.occupantIds.push(uid);
  db.save();
  getIO()?.emit('spaces:updated', { spaceId: room.id, occupantIds: room.occupantIds });
  res.json({ spaces: enrichSpaces(uid) });
});

router.post('/:id/leave', requireAuth, (req: AuthRequest, res) => {
  const uid = req.userId!;
  const room = db.data.spaceRooms.find((r) => r.id === req.params.id);
  if (room) {
    room.occupantIds = room.occupantIds.filter((id) => id !== uid);
    db.save();
    getIO()?.emit('spaces:updated', { spaceId: room.id, occupantIds: room.occupantIds });
  }
  res.json({ spaces: enrichSpaces(uid) });
});

export default router;
