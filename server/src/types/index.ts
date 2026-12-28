export type PresenceStatus = 'online' | 'idle' | 'dnd' | 'offline';
export type ProfileVisibility = 'public' | 'friends' | 'private';
export type PermissionScope = 'everyone' | 'friends' | 'nobody';
export type ThemeMode = 'dark' | 'light';
export type AccentColor = 'violet' | 'cyan' | 'emerald' | 'rose' | 'amber';

export interface AvatarConfig {
  style: 'orb' | 'crystal' | 'bot' | 'halo';
  primaryColor: string;
  secondaryColor: string;
  accessory: 'none' | 'rings' | 'crown' | 'headphones' | 'halo';
}

export interface PrivacySettings {
  profileVisibility: ProfileVisibility;
  whoCanMessage: PermissionScope;
  whoCanCall: PermissionScope;
  showOnlineStatus: boolean;
  showReadReceipts: boolean;
  showActivity: boolean;
}

export interface NotificationSettings {
  messages: boolean;
  friendRequests: boolean;
  calls: boolean;
  groups: boolean;
  files: boolean;
  games: boolean;
  mentions: boolean;
  soundEnabled: boolean;
}

export interface UserStats {
  gamesPlayed: number;
  gamesWon: number;
  studyMinutes: number;
  messagesSent: number;
  callsJoined: number;
  filesShared: number;
}

export interface UserRecord {
  id: string;
  username: string;
  displayName: string;
  email: string;
  phone?: string;
  phoneVerified?: boolean;
  authProvider?: 'local' | 'google' | 'phone';
  passwordHash: string;
  emailVerified: boolean;
  emailVerifyToken?: string;
  bio: string;
  avatarUrl?: string;
  avatarConfig: AvatarConfig;
  status: PresenceStatus;
  customStatus: string;
  theme: ThemeMode;
  accentColor: AccentColor;
  publicKeyJwk?: Record<string, unknown> | null;
  privacy: PrivacySettings;
  notifications: NotificationSettings;
  stats: UserStats;
  blockedUserIds: string[];
  createdAt: string;
  updatedAt: string;
  lastSeenAt: string;
}

export type PublicUser = Omit<UserRecord, 'passwordHash' | 'emailVerifyToken' | 'blockedUserIds' | 'email'> & {
  email?: string;
  isFriend?: boolean;
  isBlocked?: boolean;
};

export interface SessionRecord {
  id: string;
  userId: string;
  refreshTokenHash: string;
  userAgent: string;
  ip: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  revoked: boolean;
}

export interface LoginHistoryRecord {
  id: string;
  userId: string;
  ip: string;
  userAgent: string;
  success: boolean;
  reason?: string;
  timestamp: string;
}

export interface FriendshipRecord {
  id: string;
  requesterId: string;
  recipientId: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
  updatedAt: string;
}

export interface ReportRecord {
  id: string;
  reporterId: string;
  targetUserId: string;
  reason: string;
  details: string;
  status: 'open' | 'reviewed';
  createdAt: string;
}

export type ConversationType = 'dm' | 'group' | 'study' | 'community';

export interface ConversationMember {
  userId: string;
  role: 'owner' | 'admin' | 'member';
  joinedAt: string;
  lastReadAt: string;
}

export interface ConversationRecord {
  id: string;
  type: ConversationType;
  name: string;
  description: string;
  subject?: string;
  icon: string;
  color: string;
  isPrivate: boolean;
  inviteCode?: string;
  members: ConversationMember[];
  pinnedMessageIds: string[];
  announcements: { id: string; text: string; authorId: string; createdAt: string }[];
  e2eeEnabled: boolean;
  lastMessageAt: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type MessageType = 'text' | 'e2ee' | 'file' | 'voice' | 'gif' | 'sticker' | 'code' | 'system' | 'call';

export interface MessageReaction {
  emoji: string;
  userIds: string[];
}

export interface MessageAttachment {
  fileId: string;
  name: string;
  mimeType: string;
  size: number;
  category: FileCategory;
  url: string;
}

export interface MessageRecord {
  id: string;
  conversationId: string;
  senderId: string;
  type: MessageType;
  content: string;
  /** Present when type === 'e2ee' (AES-256-GCM ciphertext payload, server cannot read plaintext) */
  encryptedPayload?: {
    ciphertext: string;
    iv: string;
    senderPublicKeyJwk: Record<string, unknown>;
    algorithm: 'ECDH-P256+HKDF-SHA256+AES-256-GCM';
    version: 1;
  };
  codeMeta?: { language: string; title?: string };
  stickerMeta?: { id: string; label: string; emoji: string; gradient: string };
  gifUrl?: string;
  attachments: MessageAttachment[];
  replyToId?: string;
  threadRootId?: string;
  forwardedFrom?: { messageId: string; senderName: string };
  reactions: MessageReaction[];
  pinned: boolean;
  editedAt?: string;
  deletedAt?: string;
  readBy: string[];
  deliveredTo: string[];
  createdAt: string;
}

export type FileCategory = 'image' | 'video' | 'audio' | 'pdf' | 'document' | 'spreadsheet' | 'presentation' | 'archive' | 'code' | 'text' | 'other';

export interface FileRecord {
  id: string;
  ownerId: string;
  conversationId?: string;
  subject?: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  extension: string;
  category: FileCategory;
  size: number;
  sha256: string;
  scanStatus: 'clean' | 'heuristic-ok' | 'flagged';
  storageProvider: 'local' | 'cloudinary' | 's3';
  tags: string[];
  isPinnedStudyMaterial: boolean;
  downloads: number;
  createdAt: string;
}

export interface CallRecord {
  id: string;
  conversationId?: string;
  hostId: string;
  participantIds: string[];
  joinedUserIds: string[];
  mode: 'audio' | 'video';
  isGroup: boolean;
  status: 'ringing' | 'active' | 'ended' | 'missed' | 'rejected';
  startedAt: string;
  answeredAt?: string;
  endedAt?: string;
  durationSec: number;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  type: 'message' | 'friend_request' | 'friend_accept' | 'call' | 'missed_call' | 'group_invite' | 'file' | 'game_invite' | 'mention' | 'reply';
  title: string;
  body: string;
  actorId?: string;
  link?: { view: string; entityId?: string };
  read: boolean;
  createdAt: string;
}

export interface StudyQuizRecord {
  id: string;
  conversationId?: string;
  subject: string;
  title: string;
  createdBy: string;
  questions: {
    id: string;
    prompt: string;
    options: string[];
    correctIndex: number;
    explanation?: string;
  }[];
  attempts: { userId: string; score: number; total: number; completedAt: string }[];
  createdAt: string;
}

export type GameType =
  | 'tictactoe'
  | 'chess'
  | 'ludo'
  | 'uno'
  | 'truth_or_dare'
  | 'would_you_rather'
  | 'quick_quiz'
  | 'guess_word'
  | 'pictionary'
  | 'rps';

export interface GamePlayer {
  userId: string;
  displayName: string;
  avatarColor: string;
  score: number;
  ready: boolean;
  color?: string;
}

export interface GameRoomRecord {
  id: string;
  code: string;
  gameType: GameType;
  title: string;
  hostId: string;
  status: 'lobby' | 'playing' | 'finished';
  players: GamePlayer[];
  maxPlayers: number;
  winnerId?: string | null;
  winnerName?: string | null;
  state: Record<string, any>;
  history: { message: string; at: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface GameHistoryEntry {
  id: string;
  roomCode: string;
  gameType: GameType;
  players: { userId: string; displayName: string; score: number }[];
  winnerId?: string | null;
  winnerName?: string | null;
  finishedAt: string;
}

export interface SpaceRoomRecord {
  id: string;
  name: string;
  description: string;
  theme: 'commons' | 'lounge' | 'arcade' | 'library';
  accentColor: string;
  capacity: number;
  occupantIds: string[];
}

export interface OtpRecord {
  id: string;
  phone: string;
  codeHash: string;
  expiresAt: string;
  attempts: number;
}

export interface DatabaseSchema {
  users: UserRecord[];
  sessions: SessionRecord[];
  loginHistory: LoginHistoryRecord[];
  friendships: FriendshipRecord[];
  reports: ReportRecord[];
  conversations: ConversationRecord[];
  messages: MessageRecord[];
  files: FileRecord[];
  calls: CallRecord[];
  notifications: NotificationRecord[];
  studyQuizzes: StudyQuizRecord[];
  gameRooms: GameRoomRecord[];
  gameHistory: GameHistoryEntry[];
  spaceRooms: SpaceRoomRecord[];
  otpCodes?: OtpRecord[];
}
