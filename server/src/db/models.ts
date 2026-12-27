import mongoose, { Schema } from 'mongoose';

/**
 * Production MongoDB Atlas schemas with proper indexing.
 * Used automatically when MONGODB_URI is provided in server/.env.
 */

const UserSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    username: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    displayName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true },
    emailVerified: { type: Boolean, default: false },
    emailVerifyToken: { type: String },
    bio: { type: String, default: '' },
    avatarUrl: { type: String },
    avatarConfig: { type: Schema.Types.Mixed, required: true },
    status: { type: String, enum: ['online', 'idle', 'dnd', 'offline'], default: 'offline' },
    customStatus: { type: String, default: '' },
    theme: { type: String, enum: ['dark', 'light'], default: 'dark' },
    accentColor: { type: String, enum: ['violet', 'cyan', 'emerald', 'rose', 'amber'], default: 'violet' },
    publicKeyJwk: { type: Schema.Types.Mixed, default: null },
    privacy: { type: Schema.Types.Mixed, required: true },
    notifications: { type: Schema.Types.Mixed, required: true },
    stats: { type: Schema.Types.Mixed, required: true },
    blockedUserIds: { type: [String], default: [] },
    lastSeenAt: { type: String, required: true },
  },
  { timestamps: true }
);

const SessionSchema = new Schema({
  id: { type: String, required: true, unique: true, index: true },
  userId: { type: String, required: true, index: true },
  refreshTokenHash: { type: String, required: true, index: true },
  userAgent: { type: String, default: '' },
  ip: { type: String, default: '' },
  createdAt: { type: String, required: true },
  lastUsedAt: { type: String, required: true },
  expiresAt: { type: String, required: true },
  revoked: { type: Boolean, default: false },
});

const LoginHistorySchema = new Schema({
  id: { type: String, required: true, unique: true },
  userId: { type: String, required: true, index: true },
  ip: { type: String, default: '' },
  userAgent: { type: String, default: '' },
  success: { type: Boolean, required: true },
  reason: { type: String },
  timestamp: { type: String, required: true, index: true },
});

const FriendshipSchema = new Schema({
  id: { type: String, required: true, unique: true },
  requesterId: { type: String, required: true, index: true },
  recipientId: { type: String, required: true, index: true },
  status: { type: String, enum: ['pending', 'accepted', 'declined'], default: 'pending', index: true },
  createdAt: { type: String, required: true },
  updatedAt: { type: String, required: true },
});
FriendshipSchema.index({ requesterId: 1, recipientId: 1 }, { unique: true });

const ConversationSchema = new Schema({
  id: { type: String, required: true, unique: true, index: true },
  type: { type: String, enum: ['dm', 'group', 'study', 'community'], required: true, index: true },
  name: { type: String, required: true },
  description: { type: String, default: '' },
  subject: { type: String, index: true },
  icon: { type: String, default: 'sparkles' },
  color: { type: String, default: '#7C5CFF' },
  isPrivate: { type: Boolean, default: false },
  inviteCode: { type: String, index: true, sparse: true },
  members: { type: [Schema.Types.Mixed], default: [] },
  pinnedMessageIds: { type: [String], default: [] },
  announcements: { type: [Schema.Types.Mixed], default: [] },
  e2eeEnabled: { type: Boolean, default: false },
  lastMessageAt: { type: String, required: true, index: true },
  createdBy: { type: String, required: true },
  createdAt: { type: String, required: true },
  updatedAt: { type: String, required: true },
});

const MessageSchema = new Schema({
  id: { type: String, required: true, unique: true, index: true },
  conversationId: { type: String, required: true, index: true },
  senderId: { type: String, required: true, index: true },
  type: { type: String, required: true },
  content: { type: String, default: '' },
  encryptedPayload: { type: Schema.Types.Mixed },
  codeMeta: { type: Schema.Types.Mixed },
  stickerMeta: { type: Schema.Types.Mixed },
  gifUrl: { type: String },
  attachments: { type: [Schema.Types.Mixed], default: [] },
  replyToId: { type: String },
  threadRootId: { type: String, index: true },
  forwardedFrom: { type: Schema.Types.Mixed },
  reactions: { type: [Schema.Types.Mixed], default: [] },
  pinned: { type: Boolean, default: false, index: true },
  editedAt: { type: String },
  deletedAt: { type: String },
  readBy: { type: [String], default: [] },
  deliveredTo: { type: [String], default: [] },
  createdAt: { type: String, required: true, index: true },
});
MessageSchema.index({ conversationId: 1, createdAt: -1 });
MessageSchema.index({ content: 'text' });

const FileSchema = new Schema({
  id: { type: String, required: true, unique: true, index: true },
  ownerId: { type: String, required: true, index: true },
  conversationId: { type: String, index: true },
  subject: { type: String, index: true },
  originalName: { type: String, required: true },
  storedName: { type: String, required: true },
  mimeType: { type: String, required: true },
  extension: { type: String, required: true },
  category: { type: String, required: true, index: true },
  size: { type: Number, required: true },
  sha256: { type: String, required: true },
  scanStatus: { type: String, default: 'heuristic-ok' },
  storageProvider: { type: String, default: 'local' },
  tags: { type: [String], default: [] },
  isPinnedStudyMaterial: { type: Boolean, default: false },
  downloads: { type: Number, default: 0 },
  createdAt: { type: String, required: true, index: true },
});

const CallSchema = new Schema({
  id: { type: String, required: true, unique: true, index: true },
  conversationId: { type: String, index: true },
  hostId: { type: String, required: true, index: true },
  participantIds: { type: [String], default: [] },
  joinedUserIds: { type: [String], default: [] },
  mode: { type: String, enum: ['audio', 'video'], required: true },
  isGroup: { type: Boolean, default: false },
  status: { type: String, required: true, index: true },
  startedAt: { type: String, required: true, index: true },
  answeredAt: { type: String },
  endedAt: { type: String },
  durationSec: { type: Number, default: 0 },
});

const NotificationSchema = new Schema({
  id: { type: String, required: true, unique: true, index: true },
  userId: { type: String, required: true, index: true },
  type: { type: String, required: true },
  title: { type: String, required: true },
  body: { type: String, required: true },
  actorId: { type: String },
  link: { type: Schema.Types.Mixed },
  read: { type: Boolean, default: false, index: true },
  createdAt: { type: String, required: true, index: true },
});

const StudyQuizSchema = new Schema({
  id: { type: String, required: true, unique: true, index: true },
  conversationId: { type: String, index: true },
  subject: { type: String, required: true, index: true },
  title: { type: String, required: true },
  createdBy: { type: String, required: true },
  questions: { type: [Schema.Types.Mixed], default: [] },
  attempts: { type: [Schema.Types.Mixed], default: [] },
  createdAt: { type: String, required: true },
});

const GameHistorySchema = new Schema({
  id: { type: String, required: true, unique: true },
  roomCode: { type: String, required: true },
  gameType: { type: String, required: true, index: true },
  players: { type: [Schema.Types.Mixed], default: [] },
  winnerId: { type: String, default: null },
  winnerName: { type: String, default: null },
  finishedAt: { type: String, required: true, index: true },
});

export const MongoModels = {
  User: mongoose.models.User || mongoose.model('User', UserSchema),
  Session: mongoose.models.Session || mongoose.model('Session', SessionSchema),
  LoginHistory: mongoose.models.LoginHistory || mongoose.model('LoginHistory', LoginHistorySchema),
  Friendship: mongoose.models.Friendship || mongoose.model('Friendship', FriendshipSchema),
  Conversation: mongoose.models.Conversation || mongoose.model('Conversation', ConversationSchema),
  Message: mongoose.models.Message || mongoose.model('Message', MessageSchema),
  File: mongoose.models.File || mongoose.model('File', FileSchema),
  Call: mongoose.models.Call || mongoose.model('Call', CallSchema),
  Notification: mongoose.models.Notification || mongoose.model('Notification', NotificationSchema),
  StudyQuiz: mongoose.models.StudyQuiz || mongoose.model('StudyQuiz', StudyQuizSchema),
  GameHistory: mongoose.models.GameHistory || mongoose.model('GameHistory', GameHistorySchema),
};

const SnapshotSchema = new Schema({
  key: { type: String, unique: true, required: true },
  payload: { type: Schema.Types.Mixed, required: true },
  updatedAt: { type: Date, default: Date.now },
});

export const SnapshotModel = mongoose.models.VybeSnapshot || mongoose.model('VybeSnapshot', SnapshotSchema);
