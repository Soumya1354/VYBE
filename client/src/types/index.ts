export type PresenceStatus = 'online' | 'idle' | 'dnd' | 'offline';
export type ThemeMode = 'dark' | 'light';
export type AccentColor = 'violet' | 'cyan' | 'emerald' | 'rose' | 'amber';
export type AppView =
  | 'dashboard'
  | 'chat'
  | 'ai'
  | 'music'
  | 'friends'
  | 'groups'
  | 'calls'
  | 'files'
  | 'spaces'
  | 'games'
  | 'study'
  | 'profile'
  | 'settings';

export interface AvatarConfig {
  style: 'orb' | 'crystal' | 'bot' | 'halo';
  primaryColor: string;
  secondaryColor: string;
  accessory: 'none' | 'rings' | 'crown' | 'headphones' | 'halo';
}

export interface PrivacySettings {
  profileVisibility: 'public' | 'friends' | 'private';
  whoCanMessage: 'everyone' | 'friends' | 'nobody';
  whoCanCall: 'everyone' | 'friends' | 'nobody';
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

export interface User {
  id: string;
  username: string;
  displayName: string;
  email?: string;
  emailVerified: boolean;
  bio: string;
  avatarUrl?: string;
  avatarConfig: AvatarConfig;
  status: PresenceStatus;
  customStatus: string;
  theme: ThemeMode;
  accentColor: AccentColor;
  publicKeyJwk?: JsonWebKey | null;
  privacy: PrivacySettings;
  notifications: NotificationSettings;
  stats: UserStats;
  createdAt: string;
  lastSeenAt: string;
  isFriend?: boolean;
  isBlocked?: boolean;
  role?: string;
}

export interface EncryptedPayload {
  ciphertext: string;
  iv: string;
  senderPublicKeyJwk: JsonWebKey;
  algorithm: 'ECDH-P256+HKDF-SHA256+AES-256-GCM';
  version: 1;
}

export type FileCategory =
  | 'image'
  | 'video'
  | 'audio'
  | 'pdf'
  | 'document'
  | 'spreadsheet'
  | 'presentation'
  | 'archive'
  | 'code'
  | 'text'
  | 'other';

export interface MessageAttachment {
  fileId: string;
  name: string;
  mimeType: string;
  size: number;
  category: FileCategory;
  url: string;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  type: 'text' | 'e2ee' | 'file' | 'voice' | 'gif' | 'sticker' | 'code' | 'system' | 'call';
  content: string;
  decryptedText?: string;
  encryptedPayload?: EncryptedPayload;
  codeMeta?: { language: string; title?: string };
  stickerMeta?: { id: string; label: string; emoji: string; gradient: string };
  gifUrl?: string;
  attachments: MessageAttachment[];
  replyToId?: string;
  threadRootId?: string;
  forwardedFrom?: { messageId: string; senderName: string };
  reactions: { emoji: string; userIds: string[] }[];
  pinned: boolean;
  editedAt?: string;
  deletedAt?: string;
  readBy: string[];
  deliveredTo: string[];
  createdAt: string;
}

export interface Conversation {
  id: string;
  type: 'dm' | 'group' | 'study' | 'community';
  name: string;
  displayName: string;
  description: string;
  subject?: string;
  icon: string;
  color: string;
  isPrivate: boolean;
  inviteCode?: string;
  members: { userId: string; role: string; joinedAt: string; lastReadAt: string }[];
  memberUsers: User[];
  peer: User | null;
  pinnedMessageIds: string[];
  announcements: { id: string; text: string; authorId: string; createdAt: string }[];
  e2eeEnabled: boolean;
  unreadCount: number;
  lastMessageAt: string;
  lastMessage: { id: string; senderId: string; type: string; content: string; createdAt: string } | null;
}

export interface SharedFile {
  id: string;
  ownerId: string;
  ownerName?: string;
  conversationId?: string;
  subject?: string;
  originalName: string;
  mimeType: string;
  extension: string;
  category: FileCategory;
  size: number;
  sha256: string;
  scanStatus: string;
  tags: string[];
  isPinnedStudyMaterial: boolean;
  downloads: number;
  url: string;
  createdAt: string;
}

export interface CallRecord {
  id: string;
  conversationId?: string;
  hostId: string;
  participantIds: string[];
  joinedUserIds: string[];
  participants?: User[];
  mode: 'audio' | 'video';
  isGroup: boolean;
  status: 'ringing' | 'active' | 'ended' | 'missed' | 'rejected';
  startedAt: string;
  answeredAt?: string;
  endedAt?: string;
  durationSec: number;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  actorId?: string;
  link?: { view: string; entityId?: string };
  read: boolean;
  createdAt: string;
}

export interface SpaceRoom {
  id: string;
  name: string;
  description: string;
  theme: 'commons' | 'lounge' | 'arcade' | 'library';
  accentColor: string;
  capacity: number;
  occupantIds: string[];
  occupants: User[];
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

export interface GameRoom {
  id: string;
  code: string;
  gameType: GameType;
  title: string;
  hostId: string;
  status: 'lobby' | 'playing' | 'finished';
  players: { userId: string; displayName: string; avatarColor: string; score: number; ready: boolean; color?: string }[];
  maxPlayers: number;
  winnerId?: string | null;
  winnerName?: string | null;
  state: Record<string, any>;
  history: { message: string; at: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface StudyQuiz {
  id: string;
  subject: string;
  title: string;
  conversationId?: string;
  questions: { id: string; prompt: string; options: string[]; correctIndex: number; explanation?: string }[];
  myBestScore?: number;
  attemptCount?: number;
  createdAt: string;
}
