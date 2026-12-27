import { Router } from 'express';
import { env } from '../config/env.js';
import { db } from '../db/store.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';

const router = Router();

router.get('/history', requireAuth, (req: AuthRequest, res) => {
  const uid = req.userId!;
  const calls = db.data.calls
    .filter((c) => c.participantIds.includes(uid) || c.hostId === uid)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .slice(0, 60)
    .map((c) => ({
      ...c,
      participants: c.participantIds
        .map((id) => db.data.users.find((u) => u.id === id))
        .filter(Boolean)
        .map((u) => db.toPublicUser(u!, uid)),
    }));
  res.json({ calls });
});

router.get('/active', requireAuth, (req: AuthRequest, res) => {
  const uid = req.userId!;
  const active = db.data.calls
    .filter((c) => c.status === 'active' || c.status === 'ringing')
    .map((c) => ({
      ...c,
      participants: c.joinedUserIds
        .map((id) => db.data.users.find((u) => u.id === id))
        .filter(Boolean)
        .map((u) => db.toPublicUser(u!, uid)),
    }));
  res.json({
    active,
    sfuConfigured: Boolean(env.livekitUrl && env.livekitApiKey && env.livekitApiSecret),
    transport: env.livekitUrl ? 'livekit-sfu+webrtc' : 'webrtc-mesh',
  });
});

// LiveKit SFU configuration status / room token endpoint
router.post('/livekit-token', requireAuth, (req: AuthRequest, res) => {
  const roomName = String(req.body?.roomName || '').trim();
  if (!roomName) {
    res.status(400).json({ error: 'roomName required' });
    return;
  }
  if (!env.livekitUrl || !env.livekitApiKey || !env.livekitApiSecret) {
    res.status(501).json({
      error: 'LiveKit SFU is not configured on this server. Using direct WebRTC mesh signaling via Socket.IO.',
      requiredEnv: ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET'],
    });
    return;
  }
  // When LiveKit credentials are configured, install `livekit-server-sdk` and mint AccessToken here.
  res.json({
    url: env.livekitUrl,
    roomName,
    message: 'LiveKit environment variables detected. Wire AccessToken from livekit-server-sdk for production SFU rooms.',
  });
});

export default router;
