import http from 'http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { Server } from 'socket.io';
import { env } from './config/env.js';
import { db } from './db/store.js';
import { apiLimiter, errorHandler } from './middleware/security.js';
import { attachSocketServer } from './socket/index.js';

import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import friendRoutes from './routes/friends.js';
import conversationRoutes from './routes/conversations.js';
import fileRoutes from './routes/files.js';
import callRoutes from './routes/calls.js';
import gameRoutes from './routes/games.js';
import studyRoutes from './routes/study.js';
import notificationRoutes from './routes/notifications.js';
import spaceRoutes from './routes/spaces.js';
import aiRoutes from './routes/ai.js';

async function bootstrap() {
  await db.init();

  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigins = env.clientOrigin.split(',').map((o) => o.trim());

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false, // Frontend Vite dev server & inline PDF previews
    })
  );
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.includes(origin) || !env.isProd) {
          cb(null, true);
          return;
        }
        cb(new Error('CORS blocked'));
      },
      credentials: true,
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '4mb' }));
  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'vybe-api',
      storageMode: db.storageMode,
      sfuConfigured: Boolean(env.livekitUrl && env.livekitApiKey && env.livekitApiSecret),
      redisConfigured: Boolean(env.redisUrl),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/friends', friendRoutes);
  app.use('/api/conversations', conversationRoutes);
  app.use('/api/files', fileRoutes);
  app.use('/api/calls', callRoutes);
  app.use('/api/games', gameRoutes);
  app.use('/api/study', studyRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/spaces', spaceRoutes);
  app.use('/api/ai', aiRoutes);

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use(errorHandler);

  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
    maxHttpBufferSize: 2 * 1024 * 1024,
  });

  attachSocketServer(io);

  httpServer.listen(env.port, () => {
    console.log(`\n✨ VYBE API + Socket.IO server running on http://localhost:${env.port}`);
    console.log(`   Storage: ${db.storageMode} | Allowed origin: ${allowedOrigins.join(', ')}\n`);
  });

  const shutdown = async () => {
    await db.flush();
    httpServer.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('Failed to start VYBE server:', err);
  process.exit(1);
});
