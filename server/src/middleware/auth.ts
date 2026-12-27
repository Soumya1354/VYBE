import type { NextFunction, Request, Response } from 'express';
import { verifyAccessToken } from '../utils/crypto.js';
import { db } from '../db/store.js';

export interface AuthRequest extends Request {
  userId?: string;
  sessionId?: string;
  username?: string;
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const queryToken = typeof req.query.token === 'string' ? req.query.token : undefined;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : queryToken;

  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    const payload = verifyAccessToken(token);
    const session = db.data.sessions.find((s) => s.id === payload.sid && !s.revoked);
    if (!session) {
      res.status(401).json({ error: 'Session expired or revoked' });
      return;
    }
    const user = db.data.users.find((u) => u.id === payload.sub);
    if (!user) {
      res.status(401).json({ error: 'User account not found' });
      return;
    }
    req.userId = payload.sub;
    req.sessionId = payload.sid;
    req.username = payload.username;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired access token' });
  }
}

export function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    try {
      const payload = verifyAccessToken(authHeader.slice(7));
      const session = db.data.sessions.find((s) => s.id === payload.sid && !s.revoked);
      if (session) {
        req.userId = payload.sub;
        req.sessionId = payload.sid;
        req.username = payload.username;
      }
    } catch {
      // Ignore invalid optional token
    }
  }
  next();
}
