import dotenv from 'dotenv';
import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

// Persist generated dev secrets locally so restarts don't invalidate active tokens
const secretCachePath = path.resolve(__dirname, '../../data/.dev-secrets.json');
function loadOrCreateDevSecrets() {
  if (process.env.JWT_ACCESS_SECRET && process.env.JWT_REFRESH_SECRET) {
    return {
      access: process.env.JWT_ACCESS_SECRET,
      refresh: process.env.JWT_REFRESH_SECRET,
    };
  }
  try {
    if (fs.existsSync(secretCachePath)) {
      const parsed = JSON.parse(fs.readFileSync(secretCachePath, 'utf-8'));
      if (parsed.access && parsed.refresh) return parsed;
    }
  } catch {
    // Regenerate if unreadable
  }
  const secrets = {
    access: process.env.JWT_ACCESS_SECRET || crypto.randomBytes(48).toString('hex'),
    refresh: process.env.JWT_REFRESH_SECRET || crypto.randomBytes(48).toString('hex'),
  };
  try {
    fs.mkdirSync(path.dirname(secretCachePath), { recursive: true });
    fs.writeFileSync(secretCachePath, JSON.stringify(secrets, null, 2), { mode: 0o600 });
  } catch {
    // Fallback in-memory
  }
  return secrets;
}

const secrets = loadOrCreateDevSecrets();

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT || 5050),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  jwtAccessSecret: secrets.access as string,
  jwtRefreshSecret: secrets.refresh as string,
  jwtAccessExpires: process.env.JWT_ACCESS_EXPIRES || '15m',
  jwtRefreshExpires: process.env.JWT_REFRESH_EXPIRES || '7d',
  mongodbUri: process.env.MONGODB_URI || '',
  redisUrl: process.env.REDIS_URL || '',
  storageProvider: (process.env.STORAGE_PROVIDER || 'local') as 'local' | 'cloudinary' | 's3',
  maxUploadSizeMb: Number(process.env.MAX_UPLOAD_SIZE_MB || 25),
  uploadDir: path.resolve(__dirname, '../../uploads'),
  dataDir: path.resolve(__dirname, '../../data'),
  livekitUrl: process.env.LIVEKIT_URL || '',
  livekitApiKey: process.env.LIVEKIT_API_KEY || '',
  livekitApiSecret: process.env.LIVEKIT_API_SECRET || '',
  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY || '',
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET || '',
  s3Endpoint: process.env.S3_ENDPOINT || '',
  s3Region: process.env.S3_REGION || 'us-east-1',
  s3Bucket: process.env.S3_BUCKET || '',
  smtpHost: process.env.SMTP_HOST || '',
  clamavHost: process.env.CLAMAV_HOST || '',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  twilioAccountSid: process.env.TWILIO_ACCOUNT_SID || '',
  twilioAuthToken: process.env.TWILIO_AUTH_TOKEN || '',
  twilioFromNumber: process.env.TWILIO_FROM_NUMBER || '',
};

fs.mkdirSync(env.uploadDir, { recursive: true });
fs.mkdirSync(env.dataDir, { recursive: true });
