import { Router } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../db/store.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { randomCode } from '../utils/crypto.js';
import { emitToConversation, emitToUser, pushNotification } from '../services/realtime.js';
import type { ConversationRecord, MessageRecord } from '../types/index.js';

const router = Router();

function enrichConversation(conv: ConversationRecord, viewerId: string) {
  const member = conv.members.find((m) => m.userId === viewerId);
  const lastReadAt = member?.lastReadAt || '1970-01-01T00:00:00.000Z';
  const convMessages = db.data.messages.filter((m) => m.conversationId === conv.id);
  const lastMessage = convMessages.length > 0 ? convMessages[convMessages.length - 1] : null;
  const unreadCount = convMessages.filter(
    (m) => m.senderId !== viewerId && !m.deletedAt && m.createdAt > lastReadAt
  ).length;

  const memberUsers = conv.members
    .map((m) => {
      const u = db.data.users.find((x) => x.id === m.userId);
      return u ? { ...db.toPublicUser(u, viewerId), role: m.role } : null;
    })
    .filter(Boolean);

  const peer =
    conv.type === 'dm' ? memberUsers.find((u: any) => u.id !== viewerId) || memberUsers[0] || null : null;

  return {
    ...conv,
    displayName: conv.type === 'dm' && peer ? (peer as any).displayName : conv.name,
    peer,
    memberUsers,
    unreadCount,
    lastMessage: lastMessage
      ? {
          id: lastMessage.id,
          senderId: lastMessage.senderId,
          type: lastMessage.type,
          content:
            lastMessage.deletedAt
              ? 'Message deleted'
              : lastMessage.type === 'e2ee'
                ? '🔒 Encrypted message'
                : lastMessage.content.slice(0, 120),
          createdAt: lastMessage.createdAt,
        }
      : null,
  };
}

function assertMember(convId: string | string[], userId: string): ConversationRecord | null {
  const id = Array.isArray(convId) ? convId[0] : convId;
  const conv = db.data.conversations.find((c) => c.id === id);
  if (!conv) return null;
  if (!conv.members.some((m) => m.userId === userId)) return null;
  return conv;
}

router.get('/', requireAuth, (req: AuthRequest, res) => {
  const uid = req.userId!;
  const typeFilter = String(req.query.type || '');
  const list = db.data.conversations
    .filter((c) => c.members.some((m) => m.userId === uid))
    .filter((c) => (!typeFilter ? true : c.type === typeFilter))
    .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt))
    .map((c) => enrichConversation(c, uid));
  res.json({ conversations: list });
});

router.post('/dm', requireAuth, (req: AuthRequest, res) => {
  const uid = req.userId!;
  const targetId = String(req.body?.userId || '').trim();
  const target = db.data.users.find((u) => u.id === targetId);
  if (!target || targetId === uid) {
    res.status(400).json({ error: 'Select a valid user to message.' });
    return;
  }
  if (db.isBlockedEitherWay(uid, targetId)) {
    res.status(403).json({ error: 'Cannot start a conversation due to block settings.' });
    return;
  }
  if (target.privacy.whoCanMessage === 'nobody') {
    res.status(403).json({ error: 'This user is not accepting direct messages.' });
    return;
  }
  if (target.privacy.whoCanMessage === 'friends' && !db.areFriends(uid, targetId)) {
    res.status(403).json({ error: 'Only friends can send direct messages to this user.' });
    return;
  }

  let conv = db.data.conversations.find(
    (c) =>
      c.type === 'dm' &&
      c.members.length === 2 &&
      c.members.some((m) => m.userId === uid) &&
      c.members.some((m) => m.userId === targetId)
  );

  if (!conv) {
    const now = new Date().toISOString();
    conv = {
      id: uuidv4(),
      type: 'dm',
      name: `${target.displayName}`,
      description: 'Direct encrypted conversation',
      icon: 'lock',
      color: target.avatarConfig.primaryColor || '#7C5CFF',
      isPrivate: true,
      members: [
        { userId: uid, role: 'member', joinedAt: now, lastReadAt: now },
        { userId: targetId, role: 'member', joinedAt: now, lastReadAt: now },
      ],
      pinnedMessageIds: [],
      announcements: [],
      e2eeEnabled: true,
      lastMessageAt: now,
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    };
    db.data.conversations.push(conv);
    db.save();
  }

  const enriched = enrichConversation(conv, uid);
  emitToUser(targetId, 'conversation:created', enrichConversation(conv, targetId));
  res.json({ conversation: enriched });
});

const createGroupSchema = z.object({
  type: z.enum(['group', 'study', 'community']).default('group'),
  name: z.string().trim().min(2).max(60),
  description: z.string().max(280).optional(),
  subject: z.string().max(60).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  icon: z.string().max(32).optional(),
  isPrivate: z.boolean().optional(),
  memberIds: z.array(z.string()).optional(),
});

router.post('/group', requireAuth, (req: AuthRequest, res, next) => {
  try {
    const parsed = createGroupSchema.parse(req.body);
    const uid = req.userId!;
    const now = new Date().toISOString();
    const uniqueMembers = Array.from(new Set([uid, ...(parsed.memberIds || [])])).filter((id) =>
      db.data.users.some((u) => u.id === id)
    );

    const conv: ConversationRecord = {
      id: uuidv4(),
      type: parsed.type,
      name: parsed.name,
      description: parsed.description || '',
      subject: parsed.subject,
      icon: parsed.icon || (parsed.type === 'study' ? 'book-open' : 'users'),
      color: parsed.color || '#7C5CFF',
      isPrivate: parsed.isPrivate ?? false,
      inviteCode: randomCode(6),
      members: uniqueMembers.map((id) => ({
        userId: id,
        role: id === uid ? 'owner' : 'member',
        joinedAt: now,
        lastReadAt: now,
      })),
      pinnedMessageIds: [],
      announcements: [],
      e2eeEnabled: false,
      lastMessageAt: now,
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    };
    db.data.conversations.push(conv);
    db.save();

    const creator = db.data.users.find((u) => u.id === uid);
    for (const memberId of uniqueMembers) {
      if (memberId !== uid) {
        emitToUser(memberId, 'conversation:created', enrichConversation(conv, memberId));
        pushNotification({
          userId: memberId,
          type: 'group_invite',
          title: `Added to ${conv.name}`,
          body: `${creator?.displayName || 'Someone'} added you to a ${conv.type} space.`,
          actorId: uid,
          link: { view: conv.type === 'study' ? 'study' : 'chat', entityId: conv.id },
        });
      }
    }

    res.status(201).json({ conversation: enrichConversation(conv, uid) });
  } catch (err) {
    next(err);
  }
});

router.post('/join', requireAuth, (req: AuthRequest, res) => {
  const code = String(req.body?.inviteCode || '').trim().toUpperCase();
  const uid = req.userId!;
  const conv = db.data.conversations.find((c) => c.inviteCode?.toUpperCase() === code);
  if (!conv) {
    res.status(404).json({ error: 'Invalid invite code.' });
    return;
  }
  if (!conv.members.some((m) => m.userId === uid)) {
    const now = new Date().toISOString();
    conv.members.push({ userId: uid, role: 'member', joinedAt: now, lastReadAt: now });
    conv.updatedAt = now;
    db.save();
  }
  res.json({ conversation: enrichConversation(conv, uid) });
});

// Group Info & Admin Member Directory (admin/owner sees email & phone of joined members)
router.get('/:id/members', requireAuth, (req: AuthRequest, res) => {
  const conv = assertMember(req.params.id, req.userId!);
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found or access denied.' });
    return;
  }
  const me = conv.members.find((m) => m.userId === req.userId);
  const isAdmin = me?.role === 'owner' || me?.role === 'admin' || conv.createdBy === req.userId;

  const members = conv.members
    .map((m) => {
      const u = db.data.users.find((x) => x.id === m.userId);
      if (!u) return null;
      const pub = db.toPublicUser(u, req.userId);
      return {
        id: u.id,
        username: u.username,
        displayName: u.displayName,
        avatarUrl: u.avatarUrl,
        avatarConfig: u.avatarConfig,
        status: pub.status,
        role: m.role,
        joinedAt: m.joinedAt,
        ...(isAdmin ? { email: u.email, phone: u.phone || null } : {}),
      };
    })
    .filter(Boolean);

  res.json({
    conversationId: conv.id,
    name: conv.name,
    type: conv.type,
    inviteCode: conv.inviteCode,
    totalMembers: members.length,
    isAdmin,
    myRole: me?.role || 'member',
    createdAt: conv.createdAt,
    members,
  });
});

// Group Admin: Remove member
router.delete('/:id/members/:memberId', requireAuth, (req: AuthRequest, res) => {
  const conv = assertMember(req.params.id, req.userId!);
  if (!conv || conv.type === 'dm') {
    res.status(404).json({ error: 'Group not found.' });
    return;
  }
  const me = conv.members.find((m) => m.userId === req.userId);
  const isAdmin = me?.role === 'owner' || me?.role === 'admin' || conv.createdBy === req.userId;
  if (!isAdmin) {
    res.status(403).json({ error: 'Only group admins can remove members.' });
    return;
  }
  const targetId = String(req.params.memberId);
  const target = conv.members.find((m) => m.userId === targetId);
  if (!target) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }
  if (target.role === 'owner' && targetId !== req.userId) {
    res.status(403).json({ error: 'Cannot remove the group owner.' });
    return;
  }
  conv.members = conv.members.filter((m) => m.userId !== targetId);
  conv.updatedAt = new Date().toISOString();
  db.save();
  res.json({ ok: true, totalMembers: conv.members.length });
});

// Group Owner: Promote/demote admin
router.post('/:id/members/:memberId/role', requireAuth, (req: AuthRequest, res) => {
  const conv = assertMember(req.params.id, req.userId!);
  if (!conv || conv.type === 'dm') {
    res.status(404).json({ error: 'Group not found.' });
    return;
  }
  const me = conv.members.find((m) => m.userId === req.userId);
  if (me?.role !== 'owner' && conv.createdBy !== req.userId) {
    res.status(403).json({ error: 'Only the group owner can change admin roles.' });
    return;
  }
  const target = conv.members.find((m) => m.userId === String(req.params.memberId));
  if (!target || target.role === 'owner') {
    res.status(400).json({ error: 'Cannot change role for this member.' });
    return;
  }
  target.role = req.body?.role === 'admin' ? 'admin' : 'member';
  conv.updatedAt = new Date().toISOString();
  db.save();
  res.json({ ok: true, role: target.role });
});

router.get('/:id/messages', requireAuth, (req: AuthRequest, res) => {
  const conv = assertMember(req.params.id, req.userId!);
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found or access denied.' });
    return;
  }
  const q = String(req.query.q || '').trim().toLowerCase();
  const limit = Math.min(Number(req.query.limit || 100), 200);
  let msgs = db.data.messages.filter((m) => m.conversationId === conv.id);
  if (q) {
    msgs = msgs.filter((m) => !m.deletedAt && m.content.toLowerCase().includes(q));
  }
  msgs = msgs.slice(-limit);
  const pinned = db.data.messages.filter((m) => conv.pinnedMessageIds.includes(m.id) && !m.deletedAt);
  res.json({ messages: msgs, pinnedMessages: pinned });
});

router.post('/:id/messages', requireAuth, (req: AuthRequest, res) => {
  const uid = req.userId!;
  const conv = assertMember(req.params.id, uid);
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found or access denied.' });
    return;
  }
  if (conv.type === 'dm') {
    const peer = conv.members.find((m) => m.userId !== uid);
    if (peer && db.isBlockedEitherWay(uid, peer.userId)) {
      res.status(403).json({ error: 'Messaging blocked for this user.' });
      return;
    }
  }

  const body = req.body || {};
  const msgType = body.type || 'text';
  const content = typeof body.content === 'string' ? body.content.slice(0, 6000) : '';
  const attachments = Array.isArray(body.attachments) ? body.attachments : [];

  if (!content && !body.encryptedPayload && !body.gifUrl && !body.stickerMeta && attachments.length === 0) {
    res.status(400).json({ error: 'Message cannot be empty.' });
    return;
  }

  const now = new Date().toISOString();
  const message: MessageRecord = {
    id: uuidv4(),
    conversationId: conv.id,
    senderId: uid,
    type: msgType,
    content: msgType === 'e2ee' ? '' : content,
    encryptedPayload: msgType === 'e2ee' ? body.encryptedPayload : undefined,
    codeMeta: body.codeMeta,
    stickerMeta: body.stickerMeta,
    gifUrl: body.gifUrl,
    attachments,
    replyToId: body.replyToId,
    threadRootId: body.threadRootId,
    forwardedFrom: body.forwardedFrom,
    reactions: [],
    pinned: false,
    readBy: [uid],
    deliveredTo: [uid],
    createdAt: now,
  };

  db.data.messages.push(message);
  conv.lastMessageAt = now;
  conv.updatedAt = now;
  const senderMember = conv.members.find((m) => m.userId === uid);
  if (senderMember) senderMember.lastReadAt = now;

  const sender = db.data.users.find((u) => u.id === uid);
  if (sender) sender.stats.messagesSent += 1;
  db.save();

  emitToConversation(conv.id, 'message:new', message);

  // Notify members (and handle @mentions & replies)
  for (const m of conv.members) {
    if (m.userId === uid) continue;
    emitToUser(m.userId, 'message:new', message);
    const recipient = db.data.users.find((u) => u.id === m.userId);
    const isMention = recipient && content.toLowerCase().includes(`@${recipient.username.toLowerCase()}`);
    const isReplyTo =
      body.replyToId && db.data.messages.find((x) => x.id === body.replyToId)?.senderId === m.userId;

    pushNotification({
      userId: m.userId,
      type: isMention ? 'mention' : isReplyTo ? 'reply' : 'message',
      title: isMention
        ? `${sender?.displayName || 'Someone'} mentioned you`
        : `${sender?.displayName || 'New message'}${conv.type !== 'dm' ? ` in ${conv.name}` : ''}`,
      body:
        msgType === 'e2ee'
          ? 'Sent an end-to-end encrypted message'
          : msgType === 'voice'
            ? 'Sent a voice message'
            : msgType === 'file'
              ? `Shared ${attachments.length || 1} file(s)`
              : content.slice(0, 90) || 'Sent media',
      actorId: uid,
      link: { view: conv.type === 'study' ? 'study' : 'chat', entityId: conv.id },
    });
  }

  res.status(201).json({ message });
});

router.patch('/:id/messages/:messageId', requireAuth, (req: AuthRequest, res) => {
  const conv = assertMember(req.params.id, req.userId!);
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  const msg = db.data.messages.find((m) => m.id === req.params.messageId && m.conversationId === conv.id);
  if (!msg || msg.senderId !== req.userId) {
    res.status(403).json({ error: 'You can only edit your own messages.' });
    return;
  }
  const content = String(req.body?.content || '').trim();
  if (!content) {
    res.status(400).json({ error: 'Message content cannot be empty.' });
    return;
  }
  msg.content = content.slice(0, 6000);
  msg.editedAt = new Date().toISOString();
  db.save();
  emitToConversation(conv.id, 'message:updated', msg);
  res.json({ message: msg });
});

router.delete('/:id/messages/:messageId', requireAuth, (req: AuthRequest, res) => {
  const conv = assertMember(req.params.id, req.userId!);
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  const msg = db.data.messages.find((m) => m.id === req.params.messageId && m.conversationId === conv.id);
  if (!msg) {
    res.status(404).json({ error: 'Message not found.' });
    return;
  }
  const member = conv.members.find((m) => m.userId === req.userId);
  if (msg.senderId !== req.userId && member?.role !== 'owner' && member?.role !== 'admin') {
    res.status(403).json({ error: 'Not allowed to delete this message.' });
    return;
  }
  msg.deletedAt = new Date().toISOString();
  msg.content = '';
  msg.encryptedPayload = undefined;
  msg.attachments = [];
  db.save();
  emitToConversation(conv.id, 'message:updated', msg);
  res.json({ ok: true, message: msg });
});

router.post('/:id/messages/:messageId/react', requireAuth, (req: AuthRequest, res) => {
  const conv = assertMember(req.params.id, req.userId!);
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  const emoji = String(req.body?.emoji || '').trim().slice(0, 8);
  if (!emoji) {
    res.status(400).json({ error: 'Emoji required.' });
    return;
  }
  const msg = db.data.messages.find((m) => m.id === req.params.messageId && m.conversationId === conv.id);
  if (!msg) {
    res.status(404).json({ error: 'Message not found.' });
    return;
  }
  let reaction = msg.reactions.find((r) => r.emoji === emoji);
  if (!reaction) {
    reaction = { emoji, userIds: [req.userId!] };
    msg.reactions.push(reaction);
  } else if (reaction.userIds.includes(req.userId!)) {
    reaction.userIds = reaction.userIds.filter((id) => id !== req.userId);
    if (reaction.userIds.length === 0) {
      msg.reactions = msg.reactions.filter((r) => r.emoji !== emoji);
    }
  } else {
    reaction.userIds.push(req.userId!);
  }
  db.save();
  emitToConversation(conv.id, 'message:updated', msg);
  res.json({ message: msg });
});

router.post('/:id/messages/:messageId/pin', requireAuth, (req: AuthRequest, res) => {
  const conv = assertMember(req.params.id, req.userId!);
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  const msg = db.data.messages.find((m) => m.id === req.params.messageId && m.conversationId === conv.id);
  if (!msg) {
    res.status(404).json({ error: 'Message not found.' });
    return;
  }
  msg.pinned = !msg.pinned;
  if (msg.pinned) {
    if (!conv.pinnedMessageIds.includes(msg.id)) conv.pinnedMessageIds.push(msg.id);
  } else {
    conv.pinnedMessageIds = conv.pinnedMessageIds.filter((id) => id !== msg.id);
  }
  db.save();
  emitToConversation(conv.id, 'message:updated', msg);
  res.json({ message: msg, pinnedMessageIds: conv.pinnedMessageIds });
});

router.post('/:id/read', requireAuth, (req: AuthRequest, res) => {
  const conv = assertMember(req.params.id, req.userId!);
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  const me = db.data.users.find((u) => u.id === req.userId);
  const member = conv.members.find((m) => m.userId === req.userId);
  const now = new Date().toISOString();
  if (member) member.lastReadAt = now;

  if (me?.privacy.showReadReceipts !== false) {
    for (const m of db.data.messages) {
      if (m.conversationId === conv.id && !m.readBy.includes(req.userId!)) {
        m.readBy.push(req.userId!);
      }
    }
    emitToConversation(conv.id, 'conversation:read', {
      conversationId: conv.id,
      userId: req.userId,
      readAt: now,
    });
  }
  db.save();
  res.json({ ok: true });
});

router.post('/:id/announcements', requireAuth, (req: AuthRequest, res) => {
  const conv = assertMember(req.params.id, req.userId!);
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  const text = String(req.body?.text || '').trim().slice(0, 500);
  if (!text) {
    res.status(400).json({ error: 'Announcement text is required.' });
    return;
  }
  const announcement = {
    id: uuidv4(),
    text,
    authorId: req.userId!,
    createdAt: new Date().toISOString(),
  };
  conv.announcements.unshift(announcement);
  db.save();
  emitToConversation(conv.id, 'conversation:announcement', { conversationId: conv.id, announcement });
  res.status(201).json({ announcement });
});

router.post('/:id/forward', requireAuth, (req: AuthRequest, res) => {
  const targetConv = assertMember(req.params.id, req.userId!);
  if (!targetConv) {
    res.status(404).json({ error: 'Target conversation not found.' });
    return;
  }
  const sourceMessage = db.data.messages.find((m) => m.id === req.body?.sourceMessageId);
  if (!sourceMessage || sourceMessage.deletedAt) {
    res.status(404).json({ error: 'Source message not found.' });
    return;
  }
  const sourceConv = assertMember(sourceMessage.conversationId, req.userId!);
  if (!sourceConv) {
    res.status(403).json({ error: 'Access denied to source message.' });
    return;
  }
  const originalSender = db.data.users.find((u) => u.id === sourceMessage.senderId);
  const now = new Date().toISOString();
  const forwarded: MessageRecord = {
    id: uuidv4(),
    conversationId: targetConv.id,
    senderId: req.userId!,
    type: sourceMessage.type === 'e2ee' ? 'text' : sourceMessage.type,
    content: sourceMessage.type === 'e2ee' ? '[Forwarded encrypted message]' : sourceMessage.content,
    attachments: sourceMessage.attachments,
    codeMeta: sourceMessage.codeMeta,
    forwardedFrom: { messageId: sourceMessage.id, senderName: originalSender?.displayName || 'Unknown' },
    reactions: [],
    pinned: false,
    readBy: [req.userId!],
    deliveredTo: [req.userId!],
    createdAt: now,
  };
  db.data.messages.push(forwarded);
  targetConv.lastMessageAt = now;
  db.save();
  emitToConversation(targetConv.id, 'message:new', forwarded);
  res.status(201).json({ message: forwarded });
});

export default router;
