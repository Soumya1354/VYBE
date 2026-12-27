import { Router } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../db/store.js';
import { env } from '../config/env.js';
import {
  hashPassword,
  randomToken,
  sha256,
  signAccessToken,
  signRefreshToken,
  verifyPassword,
  verifyRefreshToken,
} from '../utils/crypto.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { authLimiter } from '../middleware/security.js';
import type { SessionRecord, UserRecord } from '../types/index.js';

const router = Router();

const REFRESH_COOKIE = 'vybe_refresh';
const cookieOptions = {
  httpOnly: true,
  sameSite: (env.isProd ? 'none' : 'lax') as 'none' | 'lax',
  secure: env.isProd,
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: '/',
};

const registerSchema = z.object({
  username: z.string().trim().min(3).max(24).regex(/^[a-zA-Z0-9_]+$/, 'Username may only contain letters, numbers, and underscores'),
  displayName: z.string().trim().min(2).max(48),
  email: z.string().trim().email().max(120),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  identifier: z.string().trim().min(1),
  password: z.string().min(1),
});

function createSessionAndTokens(user: UserRecord, ip: string, userAgent: string) {
  const sessionId = uuidv4();
  const refreshToken = signRefreshToken(user.id, sessionId);
  const accessToken = signAccessToken(user.id, user.username, sessionId);
  const now = new Date().toISOString();
  const session: SessionRecord = {
    id: sessionId,
    userId: user.id,
    refreshTokenHash: sha256(refreshToken),
    userAgent: userAgent.slice(0, 220),
    ip,
    createdAt: now,
    lastUsedAt: now,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    revoked: false,
  };
  db.data.sessions.push(session);
  return { accessToken, refreshToken, session };
}

function recordLogin(userId: string, ip: string, userAgent: string, success: boolean, reason?: string) {
  db.data.loginHistory.unshift({
    id: uuidv4(),
    userId,
    ip,
    userAgent: userAgent.slice(0, 220),
    success,
    reason,
    timestamp: new Date().toISOString(),
  });
  if (db.data.loginHistory.length > 1000) {
    db.data.loginHistory = db.data.loginHistory.slice(0, 1000);
  }
}

router.post('/register', authLimiter, (req, res, next) => {
  try {
    const parsed = registerSchema.parse(req.body);
    const emailLower = parsed.email.toLowerCase();
    const usernameLower = parsed.username.toLowerCase();

    if (db.data.users.some((u) => u.email.toLowerCase() === emailLower)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    if (db.data.users.some((u) => u.username.toLowerCase() === usernameLower)) {
      res.status(409).json({ error: 'That username is already taken.' });
      return;
    }

    const now = new Date().toISOString();
    const verifyToken = randomToken(24);
    const palette = ['#7C5CFF', '#22D3EE', '#10B981', '#F43F5E', '#F59E0B'];
    const primaryColor = palette[Math.floor(Math.random() * palette.length)];

    const newUser: UserRecord = {
      id: uuidv4(),
      username: usernameLower,
      displayName: parsed.displayName,
      email: emailLower,
      passwordHash: hashPassword(parsed.password),
      emailVerified: false,
      emailVerifyToken: sha256(verifyToken),
      bio: 'New to VYBE — ready to collaborate, learn & play.',
      avatarConfig: {
        style: 'orb',
        primaryColor,
        secondaryColor: '#22D3EE',
        accessory: 'rings',
      },
      status: 'online',
      customStatus: '',
      theme: 'dark',
      accentColor: 'violet',
      publicKeyJwk: null,
      privacy: {
        profileVisibility: 'public',
        whoCanMessage: 'everyone',
        whoCanCall: 'everyone',
        showOnlineStatus: true,
        showReadReceipts: true,
        showActivity: true,
      },
      notifications: {
        messages: true,
        friendRequests: true,
        calls: true,
        groups: true,
        files: true,
        games: true,
        mentions: true,
        soundEnabled: true,
      },
      stats: {
        gamesPlayed: 0,
        gamesWon: 0,
        studyMinutes: 0,
        messagesSent: 0,
        callsJoined: 0,
        filesShared: 0,
      },
      blockedUserIds: [],
      createdAt: now,
      updatedAt: now,
      lastSeenAt: now,
    };

    db.data.users.push(newUser);
    db.ensureUserInDefaultChannels(newUser.id);
    db.autoFriendWithSeedPeers(newUser.id);

    const ip = req.ip || req.socket.remoteAddress || 'local';
    const ua = String(req.headers['user-agent'] || 'Unknown');
    const { accessToken, refreshToken, session } = createSessionAndTokens(newUser, ip, ua);
    recordLogin(newUser.id, ip, ua, true, 'account_created');
    db.save();

    if (!env.smtpHost) {
      console.log(`[Email Verify Dev] Token for ${newUser.email}: ${verifyToken}`);
    }

    res.cookie(REFRESH_COOKIE, refreshToken, cookieOptions);
    res.status(201).json({
      user: db.toPublicUser(newUser, newUser.id),
      accessToken,
      sessionId: session.id,
      ...(env.isProd ? {} : { devVerificationToken: verifyToken }),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', authLimiter, (req, res, next) => {
  try {
    const parsed = loginSchema.parse(req.body);
    const key = parsed.identifier.toLowerCase();
    const user = db.data.users.find((u) => u.email.toLowerCase() === key || u.username.toLowerCase() === key);
    const ip = req.ip || req.socket.remoteAddress || 'local';
    const ua = String(req.headers['user-agent'] || 'Unknown');

    if (!user || !verifyPassword(parsed.password, user.passwordHash)) {
      if (user) {
        recordLogin(user.id, ip, ua, false, 'invalid_password');
        db.save();
      }
      res.status(401).json({ error: 'Invalid email/username or password.' });
      return;
    }

    user.status = 'online';
    user.lastSeenAt = new Date().toISOString();
    db.ensureUserInDefaultChannels(user.id);

    const { accessToken, refreshToken, session } = createSessionAndTokens(user, ip, ua);
    recordLogin(user.id, ip, ua, true);
    db.save();

    res.cookie(REFRESH_COOKIE, refreshToken, cookieOptions);
    res.json({
      user: db.toPublicUser(user, user.id),
      accessToken,
      sessionId: session.id,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/refresh', (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE] || req.body?.refreshToken;
  if (!token) {
    res.status(401).json({ error: 'No refresh token provided' });
    return;
  }
  try {
    const payload = verifyRefreshToken(token);
    const session = db.data.sessions.find((s) => s.id === payload.sid && s.userId === payload.sub && !s.revoked);
    if (!session || session.refreshTokenHash !== sha256(token)) {
      res.status(401).json({ error: 'Refresh token invalid or reused' });
      return;
    }
    const user = db.data.users.find((u) => u.id === payload.sub);
    if (!user) {
      res.status(401).json({ error: 'User not found' });
      return;
    }

    // Rotate refresh token on every refresh
    const newRefresh = signRefreshToken(user.id, session.id);
    const newAccess = signAccessToken(user.id, user.username, session.id);
    session.refreshTokenHash = sha256(newRefresh);
    session.lastUsedAt = new Date().toISOString();
    db.save();

    res.cookie(REFRESH_COOKIE, newRefresh, cookieOptions);
    res.json({
      accessToken: newAccess,
      user: db.toPublicUser(user, user.id),
      sessionId: session.id,
    });
  } catch {
    res.status(401).json({ error: 'Expired refresh token' });
  }
});

router.post('/logout', (req: AuthRequest, res) => {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (token) {
    try {
      const payload = verifyRefreshToken(token);
      const session = db.data.sessions.find((s) => s.id === payload.sid);
      if (session) session.revoked = true;
      db.save();
    } catch {
      // Ignore expired token
    }
  }
  res.clearCookie(REFRESH_COOKIE, {
    path: '/',
    httpOnly: true,
    sameSite: cookieOptions.sameSite,
    secure: cookieOptions.secure,
  });
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req: AuthRequest, res) => {
  const user = db.data.users.find((u) => u.id === req.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json({ user: db.toPublicUser(user, user.id), sessionId: req.sessionId });
});

router.post('/verify-email', requireAuth, (req: AuthRequest, res) => {
  const token = String(req.body?.token || '').trim();
  const user = db.data.users.find((u) => u.id === req.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  if (user.emailVerified) {
    res.json({ ok: true, emailVerified: true });
    return;
  }
  if (!token || user.emailVerifyToken !== sha256(token)) {
    res.status(400).json({ error: 'Invalid verification token.' });
    return;
  }
  user.emailVerified = true;
  delete user.emailVerifyToken;
  user.updatedAt = new Date().toISOString();
  db.save();
  res.json({ ok: true, emailVerified: true, user: db.toPublicUser(user, user.id) });
});

router.post('/resend-verification', requireAuth, (req: AuthRequest, res) => {
  const user = db.data.users.find((u) => u.id === req.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const verifyToken = randomToken(24);
  user.emailVerifyToken = sha256(verifyToken);
  db.save();
  res.json({ ok: true, ...(env.isProd ? {} : { devVerificationToken: verifyToken }) });
});

router.put('/public-key', requireAuth, (req: AuthRequest, res) => {
  const user = db.data.users.find((u) => u.id === req.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const jwk = req.body?.publicKeyJwk;
  if (!jwk || jwk.kty !== 'EC' || jwk.crv !== 'P-256' || !jwk.x || !jwk.y) {
    res.status(400).json({ error: 'Invalid ECDH P-256 public key JWK.' });
    return;
  }
  // Never store private key fields (`d`) even if mistakenly supplied
  user.publicKeyJwk = { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y };
  user.updatedAt = new Date().toISOString();
  db.save();
  res.json({ ok: true, publicKeyJwk: user.publicKeyJwk });
});

router.get('/sessions', requireAuth, (req: AuthRequest, res) => {
  const sessions = db.data.sessions
    .filter((s) => s.userId === req.userId && !s.revoked)
    .sort((a, b) => b.lastUsedAt.localeCompare(a.lastUsedAt))
    .map(({ refreshTokenHash, ...safe }) => ({
      ...safe,
      current: safe.id === req.sessionId,
    }));
  res.json({ sessions });
});

router.delete('/sessions/:id', requireAuth, (req: AuthRequest, res) => {
  const session = db.data.sessions.find((s) => s.id === req.params.id && s.userId === req.userId);
  if (!session) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }
  session.revoked = true;
  db.save();
  res.json({ ok: true });
});

router.get('/login-history', requireAuth, (req: AuthRequest, res) => {
  const history = db.data.loginHistory
    .filter((h) => h.userId === req.userId)
    .slice(0, 40);
  res.json({ history });
});

router.post('/change-password', requireAuth, (req: AuthRequest, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (typeof newPassword !== 'string' || newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters.' });
    return;
  }
  const user = db.data.users.find((u) => u.id === req.userId);
  if (!user || !verifyPassword(String(currentPassword || ''), user.passwordHash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }
  user.passwordHash = hashPassword(newPassword);
  user.updatedAt = new Date().toISOString();
  // Revoke other sessions
  for (const s of db.data.sessions) {
    if (s.userId === user.id && s.id !== req.sessionId) s.revoked = true;
  }
  db.save();
  res.json({ ok: true });
});

router.get('/export-data', requireAuth, (req: AuthRequest, res) => {
  const user = db.data.users.find((u) => u.id === req.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const { passwordHash, emailVerifyToken, ...safeUser } = user;
  const exportPayload = {
    exportedAt: new Date().toISOString(),
    profile: safeUser,
    friendships: db.data.friendships.filter((f) => f.requesterId === user.id || f.recipientId === user.id),
    conversations: db.data.conversations.filter((c) => c.members.some((m) => m.userId === user.id)),
    messagesSent: db.data.messages.filter((m) => m.senderId === user.id),
    filesUploaded: db.data.files.filter((f) => f.ownerId === user.id),
    calls: db.data.calls.filter((c) => c.participantIds.includes(user.id)),
    loginHistory: db.data.loginHistory.filter((h) => h.userId === user.id),
    notifications: db.data.notifications.filter((n) => n.userId === user.id),
  };
  res.setHeader('Content-Disposition', `attachment; filename="vybe-export-${user.username}.json"`);
  res.json(exportPayload);
});

router.delete('/account', requireAuth, (req: AuthRequest, res) => {
  const password = String(req.body?.password || '');
  const user = db.data.users.find((u) => u.id === req.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  if (!verifyPassword(password, user.passwordHash)) {
    res.status(400).json({ error: 'Password confirmation failed.' });
    return;
  }
  const uid = user.id;
  db.data.users = db.data.users.filter((u) => u.id !== uid);
  db.data.sessions = db.data.sessions.filter((s) => s.userId !== uid);
  db.data.friendships = db.data.friendships.filter((f) => f.requesterId !== uid && f.recipientId !== uid);
  db.data.notifications = db.data.notifications.filter((n) => n.userId !== uid);
  for (const c of db.data.conversations) {
    c.members = c.members.filter((m) => m.userId !== uid);
  }
  db.save();
  res.clearCookie(REFRESH_COOKIE, {
    path: '/',
    httpOnly: true,
    sameSite: cookieOptions.sameSite,
    secure: cookieOptions.secure,
  });
  res.json({ ok: true });
});

export default router;
