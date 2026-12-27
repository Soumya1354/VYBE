import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import type { DatabaseSchema, PublicUser, UserRecord } from '../types/index.js';
import { hashPassword, randomCode } from '../utils/crypto.js';
import { SnapshotModel } from './models.js';

const DB_FILE = path.join(env.dataDir, 'vybe-db.json');

function emptyDb(): DatabaseSchema {
  return {
    users: [],
    sessions: [],
    loginHistory: [],
    friendships: [],
    reports: [],
    conversations: [],
    messages: [],
    files: [],
    calls: [],
    notifications: [],
    studyQuizzes: [],
    gameRooms: [],
    gameHistory: [],
    spaceRooms: [
      {
        id: 'space-commons',
        name: 'Study Commons',
        description: 'Open 3D atrium for collaborative exam prep, notes, and spontaneous voice chats.',
        theme: 'commons',
        accentColor: '#7C5CFF',
        capacity: 24,
        occupantIds: [],
      },
      {
        id: 'space-lounge',
        name: 'Midnight Lounge',
        description: 'Ambient glass terrace to hang out, share playlists, and catch up with friends.',
        theme: 'lounge',
        accentColor: '#22D3EE',
        capacity: 16,
        occupantIds: [],
      },
      {
        id: 'space-arcade',
        name: 'Neon Arcade',
        description: 'Multiplayer gaming arena for Ludo, Chess, NOVA Cards, Pictionary, and quizzes.',
        theme: 'arcade',
        accentColor: '#F43F5E',
        capacity: 20,
        occupantIds: [],
      },
      {
        id: 'space-library',
        name: 'Silent Sanctuary',
        description: 'Distraction-free Pomodoro focus room with synchronized exam study timers.',
        theme: 'library',
        accentColor: '#10B981',
        capacity: 30,
        occupantIds: [],
      },
    ],
  };
}

function seedInitialData(db: DatabaseSchema) {
  const now = new Date().toISOString();

  // Only seed default study subject channels & community structure + curated quiz bank if empty.
  // Demo peer accounts use real scrypt password hashes and can also be logged into for testing multi-user flows.
  if (db.users.length === 0) {
    const defaultPrivacy = {
      profileVisibility: 'public' as const,
      whoCanMessage: 'everyone' as const,
      whoCanCall: 'everyone' as const,
      showOnlineStatus: true,
      showReadReceipts: true,
      showActivity: true,
    };
    const defaultNotifs = {
      messages: true,
      friendRequests: true,
      calls: true,
      groups: true,
      files: true,
      games: true,
      mentions: true,
      soundEnabled: true,
    };

    const aaravId = 'user-aarav';
    const mayaId = 'user-maya';
    const rohanId = 'user-rohan';

    const seedUsers: UserRecord[] = [
      {
        id: aaravId,
        username: 'aarav',
        displayName: 'Aarav Mehta',
        email: 'aarav@vybe.dev',
        passwordHash: hashPassword('VybeDemo!2026'),
        emailVerified: true,
        bio: 'CS undergrad • Graphs, OS internals & midnight Chess blitz.',
        avatarConfig: { style: 'orb', primaryColor: '#7C5CFF', secondaryColor: '#22D3EE', accessory: 'rings' },
        status: 'online',
        customStatus: 'Solving DP trees for Data Structures',
        theme: 'dark',
        accentColor: 'violet',
        publicKeyJwk: null,
        privacy: defaultPrivacy,
        notifications: defaultNotifs,
        stats: { gamesPlayed: 18, gamesWon: 11, studyMinutes: 420, messagesSent: 84, callsJoined: 9, filesShared: 6 },
        blockedUserIds: [],
        createdAt: now,
        updatedAt: now,
        lastSeenAt: now,
      },
      {
        id: mayaId,
        username: 'maya',
        displayName: 'Maya Kapoor',
        email: 'maya@vybe.dev',
        passwordHash: hashPassword('VybeDemo!2026'),
        emailVerified: true,
        bio: 'DBMS & Distributed Systems • Always down for Quick Quiz or Pictionary.',
        avatarConfig: { style: 'crystal', primaryColor: '#22D3EE', secondaryColor: '#A855F7', accessory: 'halo' },
        status: 'online',
        customStatus: 'Revising B+ Trees & ACID transactions',
        theme: 'dark',
        accentColor: 'cyan',
        publicKeyJwk: null,
        privacy: defaultPrivacy,
        notifications: defaultNotifs,
        stats: { gamesPlayed: 24, gamesWon: 15, studyMinutes: 510, messagesSent: 112, callsJoined: 14, filesShared: 11 },
        blockedUserIds: [],
        createdAt: now,
        updatedAt: now,
        lastSeenAt: now,
      },
      {
        id: rohanId,
        username: 'rohan',
        displayName: 'Rohan Sen',
        email: 'rohan@vybe.dev',
        passwordHash: hashPassword('VybeDemo!2026'),
        emailVerified: true,
        bio: 'Networks, TCP congestion control & competitive programming.',
        avatarConfig: { style: 'halo', primaryColor: '#10B981', secondaryColor: '#3B82F6', accessory: 'headphones' },
        status: 'idle',
        customStatus: 'In Silent Sanctuary • 25m focus sprint',
        theme: 'dark',
        accentColor: 'emerald',
        publicKeyJwk: null,
        privacy: defaultPrivacy,
        notifications: defaultNotifs,
        stats: { gamesPlayed: 14, gamesWon: 7, studyMinutes: 360, messagesSent: 59, callsJoined: 6, filesShared: 4 },
        blockedUserIds: [],
        createdAt: now,
        updatedAt: now,
        lastSeenAt: now,
      },
    ];

    db.users.push(...seedUsers);

    // Seed friendships between the three study peers
    db.friendships.push(
      { id: uuidv4(), requesterId: aaravId, recipientId: mayaId, status: 'accepted', createdAt: now, updatedAt: now },
      { id: uuidv4(), requesterId: aaravId, recipientId: rohanId, status: 'accepted', createdAt: now, updatedAt: now },
      { id: uuidv4(), requesterId: mayaId, recipientId: rohanId, status: 'accepted', createdAt: now, updatedAt: now }
    );

    db.spaceRooms[0].occupantIds = [aaravId, mayaId];
    db.spaceRooms[3].occupantIds = [rohanId];
  }

  if (db.conversations.length === 0) {
    const subjects = [
      { id: 'study-dsa', name: 'Data Structures', icon: 'git-branch', color: '#7C5CFF', desc: 'Trees, graphs, dynamic programming, heaps & problem-solving sprints.' },
      { id: 'study-dbms', name: 'DBMS', icon: 'database', color: '#22D3EE', desc: 'Normalization, SQL queries, indexing, concurrency & ACID properties.' },
      { id: 'study-os', name: 'Operating Systems', icon: 'cpu', color: '#F59E0B', desc: 'Scheduling, deadlocks, virtual memory, paging & synchronization.' },
      { id: 'study-cn', name: 'Computer Networks', icon: 'network', color: '#10B981', desc: 'OSI layers, TCP/IP, routing protocols, congestion control & DNS.' },
      { id: 'study-math', name: 'Mathematics', icon: 'sigma', color: '#F43F5E', desc: 'Discrete math, probability, linear algebra & calculus proofs.' },
      { id: 'study-prog', name: 'Programming', icon: 'code-2', color: '#8B5CF6', desc: 'C++, Python, TypeScript, debugging & code snippet reviews.' },
    ];

    const seedMemberIds = db.users.map((u) => u.id);
    for (const s of subjects) {
      db.conversations.push({
        id: s.id,
        type: 'study',
        name: s.name,
        description: s.desc,
        subject: s.name,
        icon: s.icon,
        color: s.color,
        isPrivate: false,
        inviteCode: randomCode(6),
        members: seedMemberIds.map((uid, idx) => ({
          userId: uid,
          role: idx === 0 ? 'owner' : 'member',
          joinedAt: now,
          lastReadAt: now,
        })),
        pinnedMessageIds: [],
        announcements: [
          {
            id: uuidv4(),
            text: `Welcome to ${s.name}! Pin PYQs, upload lecture PDFs, share code snippets, or jump into a study call.`,
            authorId: seedMemberIds[0] || 'system',
            createdAt: now,
          },
        ],
        e2eeEnabled: false,
        lastMessageAt: now,
        createdBy: seedMemberIds[0] || 'system',
        createdAt: now,
        updatedAt: now,
      });
    }

    // Community Hub
    db.conversations.push({
      id: 'comm-vybe-hq',
      type: 'community',
      name: 'VYBE Campus Hub',
      description: 'General campus announcements, hackathon teams, events & hangout chat.',
      icon: 'globe',
      color: '#7C5CFF',
      isPrivate: false,
      inviteCode: 'VYBEHQ',
      members: seedMemberIds.map((uid, idx) => ({
        userId: uid,
        role: idx === 0 ? 'owner' : 'member',
        joinedAt: now,
        lastReadAt: now,
      })),
      pinnedMessageIds: [],
      announcements: [
        {
          id: uuidv4(),
          text: 'Tip: Start any 1:1 DM to experience real Web Crypto ECDH + AES-256-GCM end-to-end encrypted chat.',
          authorId: seedMemberIds[0] || 'system',
          createdAt: now,
        },
      ],
      e2eeEnabled: false,
      lastMessageAt: now,
      createdBy: seedMemberIds[0] || 'system',
      createdAt: now,
      updatedAt: now,
    });

    if (seedMemberIds.length >= 2) {
      db.messages.push(
        {
          id: uuidv4(),
          conversationId: 'study-dsa',
          senderId: seedMemberIds[0],
          type: 'code',
          content: 'function binarySearch(arr: number[], target: number): number {\n  let l = 0, r = arr.length - 1;\n  while (l <= r) {\n    const mid = l + ((r - l) >> 1);\n    if (arr[mid] === target) return mid;\n    arr[mid] < target ? (l = mid + 1) : (r = mid - 1);\n  }\n  return -1;\n}',
          codeMeta: { language: 'typescript', title: 'Overflow-safe Binary Search' },
          attachments: [],
          reactions: [{ emoji: '🔥', userIds: seedMemberIds.slice(0, 2) }],
          pinned: true,
          readBy: seedMemberIds,
          deliveredTo: seedMemberIds,
          createdAt: now,
        },
        {
          id: uuidv4(),
          conversationId: 'study-dbms',
          senderId: seedMemberIds[1],
          type: 'text',
          content: 'Quick exam tip: Remember the difference between 3NF and BCNF — every determinant in BCNF must be a candidate key, whereas 3NF also allows prime attributes on the RHS.',
          attachments: [],
          reactions: [{ emoji: '💡', userIds: [seedMemberIds[0]] }],
          pinned: true,
          readBy: seedMemberIds,
          deliveredTo: seedMemberIds,
          createdAt: now,
        },
        {
          id: uuidv4(),
          conversationId: 'comm-vybe-hq',
          senderId: seedMemberIds[0],
          type: 'text',
          content: 'Welcome to VYBE! Jump into 3D Spaces, start an encrypted DM, upload exam notes, or challenge friends in the Games arcade.',
          attachments: [],
          reactions: [{ emoji: '🚀', userIds: seedMemberIds }],
          pinned: false,
          readBy: seedMemberIds,
          deliveredTo: seedMemberIds,
          createdAt: now,
        }
      );
      db.conversations.find((c) => c.id === 'study-dsa')!.pinnedMessageIds = [db.messages[0].id];
      db.conversations.find((c) => c.id === 'study-dbms')!.pinnedMessageIds = [db.messages[1].id];
    }
  }

  if (db.studyQuizzes.length === 0) {
    db.studyQuizzes.push(
      {
        id: 'quiz-dsa-1',
        conversationId: 'study-dsa',
        subject: 'Data Structures',
        title: 'Complexity & Trees Drill',
        createdBy: db.users[0]?.id || 'system',
        createdAt: now,
        attempts: [],
        questions: [
          {
            id: 'q1',
            prompt: 'What is the worst-case time complexity of searching in a balanced AVL tree with n nodes?',
            options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
            correctIndex: 1,
            explanation: 'AVL trees maintain height balance of O(log n).',
          },
          {
            id: 'q2',
            prompt: 'Which traversal of a Binary Search Tree yields nodes in strictly sorted order?',
            options: ['Pre-order', 'Post-order', 'In-order', 'Level-order'],
            correctIndex: 2,
            explanation: 'In-order visits Left → Root → Right, producing ascending order.',
          },
          {
            id: 'q3',
            prompt: 'Which data structure is used internally by Dijkstra’s shortest-path algorithm for optimal performance?',
            options: ['Stack', 'Priority Queue (Min-Heap)', 'Circular Queue', 'Doubly Linked List'],
            correctIndex: 1,
            explanation: 'A min-heap efficiently extracts the minimum-distance unvisited vertex.',
          },
          {
            id: 'q4',
            prompt: 'What is the time complexity of building a binary heap from an unsorted array of n elements using Floyd’s algorithm?',
            options: ['O(n)', 'O(n log n)', 'O(log n)', 'O(n²)'],
            correctIndex: 0,
            explanation: 'Bottom-up heapify runs in linear O(n) time.',
          },
        ],
      },
      {
        id: 'quiz-os-1',
        conversationId: 'study-os',
        subject: 'Operating Systems',
        title: 'Scheduling & Deadlocks Checkpoint',
        createdBy: db.users[1]?.id || 'system',
        createdAt: now,
        attempts: [],
        questions: [
          {
            id: 'oq1',
            prompt: 'Which of the following is NOT one of Coffman’s four necessary conditions for deadlock?',
            options: ['Mutual Exclusion', 'Hold and Wait', 'Preemption', 'Circular Wait'],
            correctIndex: 2,
            explanation: 'Deadlock requires NO preemption, not preemption.',
          },
          {
            id: 'oq2',
            prompt: 'Thrashing occurs when a system spends more time doing what?',
            options: ['CPU scheduling', 'Swapping pages in/out of memory', 'Context switching threads', 'Disk defragmentation'],
            correctIndex: 1,
            explanation: 'Excessive page faults cause constant disk swapping instead of executing instructions.',
          },
          {
            id: 'oq3',
            prompt: 'Which scheduling algorithm gives the provably minimum average waiting time?',
            options: ['Round Robin', 'FCFS', 'Shortest Job First (SJF)', 'Priority Scheduling'],
            correctIndex: 2,
            explanation: 'SJF/SRTF minimizes average waiting time for a given set of jobs.',
          },
        ],
      }
    );
  }
}

class DataStore {
  public data: DatabaseSchema = emptyDb();
  public storageMode: 'mongodb' | 'local-json' = 'local-json';
  private saveTimer: NodeJS.Timeout | null = null;
  private isSaving = false;
  private dirty = false;

  async init() {
    if (env.mongodbUri) {
      try {
        await mongoose.connect(env.mongodbUri);
        this.storageMode = 'mongodb';
        const existing = await SnapshotModel.findOne({ key: 'vybe-main' }).lean();
        if (existing && (existing as any).payload) {
          this.data = { ...emptyDb(), ...(existing as any).payload };
        } else {
          seedInitialData(this.data);
          await this.flush();
        }
        console.log('[DB] Connected to MongoDB Atlas');
        return;
      } catch (err) {
        console.warn('[DB] MongoDB connection failed, falling back to local persistent store:', (err as Error).message);
      }
    }

    // Local persistent JSON store
    this.storageMode = 'local-json';
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        this.data = { ...emptyDb(), ...JSON.parse(raw) };
      } else {
        seedInitialData(this.data);
        await this.flush();
      }
    } catch {
      this.data = emptyDb();
      seedInitialData(this.data);
      await this.flush();
    }
    console.log(`[DB] Local persistent JSON store ready (${DB_FILE})`);
  }

  save() {
    this.dirty = true;
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      void this.flush();
    }, 120);
  }

  async flush() {
    if (this.isSaving) {
      this.dirty = true;
      return;
    }
    this.isSaving = true;
    this.dirty = false;
    try {
      if (this.storageMode === 'mongodb') {
        await SnapshotModel.findOneAndUpdate(
          { key: 'vybe-main' },
          { payload: this.data, updatedAt: new Date() },
          { upsert: true }
        );
      } else {
        const tmpFile = `${DB_FILE}.tmp`;
        fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
        fs.writeFileSync(tmpFile, JSON.stringify(this.data, null, 2), 'utf-8');
        fs.renameSync(tmpFile, DB_FILE);
      }
    } catch (err) {
      console.error('[DB] Persist error:', err);
    } finally {
      this.isSaving = false;
      if (this.dirty) {
        this.save();
      }
    }
  }

  toPublicUser(user: UserRecord, viewerId?: string): PublicUser {
    const { passwordHash, emailVerifyToken, blockedUserIds, email, ...safe } = user;
    const isSelf = viewerId === user.id;
    const isFriend = viewerId
      ? this.data.friendships.some(
          (f) =>
            f.status === 'accepted' &&
            ((f.requesterId === viewerId && f.recipientId === user.id) ||
              (f.recipientId === viewerId && f.requesterId === user.id))
        )
      : false;
    const viewer = viewerId ? this.data.users.find((u) => u.id === viewerId) : undefined;
    const isBlocked = viewer ? viewer.blockedUserIds.includes(user.id) : false;

    return {
      ...safe,
      ...(isSelf ? { email } : {}),
      status: user.privacy.showOnlineStatus || isSelf ? user.status : 'offline',
      isFriend,
      isBlocked,
    };
  }

  areFriends(a: string, b: string): boolean {
    return this.data.friendships.some(
      (f) =>
        f.status === 'accepted' &&
        ((f.requesterId === a && f.recipientId === b) || (f.recipientId === a && f.requesterId === b))
    );
  }

  isBlockedEitherWay(a: string, b: string): boolean {
    const userA = this.data.users.find((u) => u.id === a);
    const userB = this.data.users.find((u) => u.id === b);
    return Boolean(userA?.blockedUserIds.includes(b) || userB?.blockedUserIds.includes(a));
  }

  ensureUserInDefaultChannels(userId: string) {
    const now = new Date().toISOString();
    for (const conv of this.data.conversations) {
      if ((conv.type === 'study' || conv.type === 'community') && !conv.isPrivate) {
        if (!conv.members.some((m) => m.userId === userId)) {
          conv.members.push({ userId, role: 'member', joinedAt: now, lastReadAt: now });
        }
      }
    }
  }

  autoFriendWithSeedPeers(userId: string) {
    // Make newly registered users able to immediately interact with community peers if desired
    // (only adds pending welcome notification; friendships remain user-controlled!)
    const now = new Date().toISOString();
    this.data.notifications.push({
      id: uuidv4(),
      userId,
      type: 'group_invite',
      title: 'Welcome to VYBE',
      body: 'You have joined the 6 exam Study Channels and VYBE Campus Hub. Check Friends to connect with peers!',
      link: { view: 'study' },
      read: false,
      createdAt: now,
    });
  }
}

export const db = new DataStore();
