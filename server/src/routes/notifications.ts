import { Router } from 'express';
import { db } from '../db/store.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, (req: AuthRequest, res) => {
  const list = db.data.notifications
    .filter((n) => n.userId === req.userId)
    .slice(0, 60);
  res.json({
    notifications: list,
    unreadCount: list.filter((n) => !n.read).length,
  });
});

router.post('/read-all', requireAuth, (req: AuthRequest, res) => {
  for (const n of db.data.notifications) {
    if (n.userId === req.userId) n.read = true;
  }
  db.save();
  res.json({ ok: true });
});

router.post('/:id/read', requireAuth, (req: AuthRequest, res) => {
  const notif = db.data.notifications.find((n) => n.id === req.params.id && n.userId === req.userId);
  if (notif) {
    notif.read = true;
    db.save();
  }
  res.json({ ok: true });
});

export default router;
