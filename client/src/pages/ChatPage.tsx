import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Box,
  Check,
  CheckCheck,
  ChevronDown,
  Download,
  Edit3,
  FileText,
  Forward,
  Lock,
  MessageSquarePlus,
  Mic,
  MoreVertical,
  Paperclip,
  Phone,
  Pin,
  Reply,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Smile,
  Sparkles,
  Square,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { format, isToday, isYesterday } from 'date-fns';
import { api, authenticatedFileUrl, formatBytes } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import {
  computeSafetyNumber,
  decryptDirectMessage,
  encryptDirectMessage,
  getOrCreateIdentityKeys,
} from '@/lib/crypto';
import { useAuthStore } from '@/stores/useAuthStore';
import { useAppStore } from '@/stores/useAppStore';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import { EmojiPicker } from '@/components/chat/EmojiPicker';
import { GroupInfoModal } from '@/components/modals/GroupInfoModal';
import type { Conversation, Message, MessageAttachment, User } from '@/types';

const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

function formatChatTime(dateStr?: string) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  if (isToday(d)) return format(d, 'HH:mm');
  if (isYesterday(d)) return 'Yesterday';
  return format(d, 'dd/MM/yy');
}

interface ChatPageProps {
  peers: User[];
  onOpenCreateGroup: () => void;
  onRefreshConversations: () => Promise<void>;
}

export const ChatPage: React.FC<ChatPageProps> = ({
  peers,
  onOpenCreateGroup,
  onRefreshConversations,
}) => {
  const { user } = useAuthStore();
  const {
    conversations,
    activeConversationId,
    setActiveConversation,
    setView,
    typingMap,
    presenceMap,
    setActiveCall,
    toast,
  } = useAppStore();

  const [is3D, setIs3D] = useState(() => localStorage.getItem('vybe_chat_3d') !== 'false');
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const toggle3D = () => {
    setIs3D((prev) => {
      const next = !prev;
      localStorage.setItem('vybe_chat_3d', String(next));
      return next;
    });
  };
  const handleStageMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!is3D || window.innerWidth < 768) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: -py * 2, y: px * 2.2 });
  };

  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [text, setText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [chatFilter, setChatFilter] = useState<'all' | 'unread' | 'groups'>('all');
  const [showMsgSearch, setShowMsgSearch] = useState(false);
  const [msgSearch, setMsgSearch] = useState('');
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);
  const [newChatQuery, setNewChatQuery] = useState('');
  const [menuMsgId, setMenuMsgId] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingMsg, setEditingMsg] = useState<Message | null>(null);
  const [forwardMsg, setForwardMsg] = useState<Message | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showGroupInfo, setShowGroupInfo] = useState(false);
  const [showPinned, setShowPinned] = useState(false);
  const [showMedia, setShowMedia] = useState(false);
  const [safetyModal, setSafetyModal] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<MessageAttachment | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [recording, setRecording] = useState(false);
  const [sending, setSending] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sortedConvs = useMemo(() => {
    return [...conversations]
      .sort((a, b) => new Date(b.lastMessageAt || 0).getTime() - new Date(a.lastMessageAt || 0).getTime())
      .filter((c) => {
        if (chatFilter === 'unread' && !c.unreadCount) return false;
        if (chatFilter === 'groups' && c.type === 'dm') return false;
        if (searchQuery && !c.displayName.toLowerCase().includes(searchQuery.toLowerCase())) return false;
        return true;
      });
  }, [conversations, chatFilter, searchQuery]);

  const activeConv: Conversation | null = useMemo(() => {
    if (!activeConversationId) return null;
    return conversations.find((c) => c.id === activeConversationId) || null;
  }, [conversations, activeConversationId]);

  const hydrateMessage = useCallback(
    async (msg: Message, conv: Conversation | null): Promise<Message> => {
      if (msg.type !== 'e2ee' || !msg.encryptedPayload || !user) return msg;
      try {
        const peerKey = conv?.peer?.publicKeyJwk || null;
        const plain = await decryptDirectMessage(user.id, msg.encryptedPayload, peerKey);
        return { ...msg, decryptedText: plain || 'Encrypted message (key unavailable on this device)' };
      } catch {
        return { ...msg, decryptedText: 'Encrypted message (could not decrypt)' };
      }
    },
    [user]
  );

  const loadMessages = useCallback(async () => {
    if (!activeConv) {
      setMessages([]);
      return;
    }
    setLoadingMsgs(true);
    try {
      const res = await api.get(`/conversations/${activeConv.id}/messages`, {
        params: msgSearch ? { q: msgSearch } : undefined,
      });
      const raw: Message[] = res.data.messages || [];
      const hydrated = await Promise.all(raw.map((m) => hydrateMessage(m, activeConv)));
      setMessages(hydrated);
      await api.post(`/conversations/${activeConv.id}/read`).catch(() => {});
      getSocket()?.emit('conversation:join', activeConv.id);
    } catch {
      toast('Could not load messages', undefined, 'error');
    } finally {
      setLoadingMsgs(false);
    }
  }, [activeConv?.id, msgSearch, hydrateMessage]);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  useEffect(() => {
    setMenuMsgId(null);
    setShowMoreMenu(false);
    setShowMsgSearch(false);
    setMsgSearch('');
    setShowPinned(false);
    setShowMedia(false);
    setShowEmojiPicker(false);
    setReplyTo(null);
    setEditingMsg(null);
  }, [activeConv?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeConv?.id]);

  // Close menus on outside click
  useEffect(() => {
    if (!menuMsgId && !showMoreMenu) return;
    const close = () => {
      setMenuMsgId(null);
      setShowMoreMenu(false);
    };
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [menuMsgId, showMoreMenu]);

  // Live Socket.IO messages
  useEffect(() => {
    const socket = getSocket();
    if (!socket || !activeConv) return;

    const onNew = async (msg: Message) => {
      if (msg.conversationId !== activeConv.id) return;
      const hydrated = await hydrateMessage(msg, activeConv);
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, hydrated]));
      if (msg.senderId !== user?.id) {
        void api.post(`/conversations/${activeConv.id}/read`).catch(() => {});
      }
    };

    const onUpdated = async (msg: Message) => {
      if (msg.conversationId !== activeConv.id) return;
      const hydrated = await hydrateMessage(msg, activeConv);
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? hydrated : m)));
    };

    socket.on('message:new', onNew);
    socket.on('message:updated', onUpdated);
    return () => {
      socket.off('message:new', onNew);
      socket.off('message:updated', onUpdated);
    };
  }, [activeConv?.id, hydrateMessage, user?.id]);

  const emitTyping = () => {
    if (!activeConv) return;
    getSocket()?.emit('typing:start', { conversationId: activeConv.id });
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      getSocket()?.emit('typing:stop', { conversationId: activeConv.id });
    }, 1800);
  };

  const sendMessage = async (payload: Partial<Message> & { content?: string }) => {
    if (!activeConv || !user) return;
    setSending(true);
    try {
      let body: Record<string, any> = {
        ...payload,
        replyToId: replyTo?.id,
      };

      // Use real E2EE on 1:1 DMs when both users have ECDH P-256 keys
      const canE2EE =
        activeConv.type === 'dm' &&
        activeConv.e2eeEnabled &&
        (!payload.type || payload.type === 'text') &&
        Boolean(activeConv.peer?.publicKeyJwk?.x) &&
        Boolean(payload.content);

      if (canE2EE && payload.content && activeConv.peer?.publicKeyJwk) {
        const encryptedPayload = await encryptDirectMessage(
          user.id,
          activeConv.peer.publicKeyJwk,
          payload.content
        );
        if (encryptedPayload) {
          body = {
            type: 'e2ee',
            content: '',
            encryptedPayload,
            replyToId: replyTo?.id,
          };
        }
      }

      const res = await api.post(`/conversations/${activeConv.id}/messages`, body);
      const hydrated = await hydrateMessage(res.data.message, activeConv);
      setMessages((prev) => (prev.some((m) => m.id === hydrated.id) ? prev : [...prev, hydrated]));
      setText('');
      setReplyTo(null);
      setShowEmojiPicker(false);
      getSocket()?.emit('typing:stop', { conversationId: activeConv.id });
      void onRefreshConversations();
    } catch (err: any) {
      toast('Message failed', err?.response?.data?.error || 'Could not send message.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !activeConv) return;
    if (editingMsg) {
      try {
        await api.patch(`/conversations/${activeConv.id}/messages/${editingMsg.id}`, {
          content: text.trim(),
        });
        setEditingMsg(null);
        setText('');
      } catch (err: any) {
        toast('Edit failed', err?.response?.data?.error || 'Could not edit message.', 'error');
      }
      return;
    }
    await sendMessage({ type: 'text', content: text.trim() });
    inputRef.current?.focus();
  };

  const uploadFiles = async (fileList: FileList | File[]) => {
    if (!activeConv || fileList.length === 0) return;
    const form = new FormData();
    Array.from(fileList).forEach((f) => form.append('files', f));
    form.append('conversationId', activeConv.id);
    setUploadProgress(5);
    try {
      const res = await api.post('/files/upload', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) setUploadProgress(Math.round((evt.loaded / evt.total) * 100));
        },
      });
      const uploaded = res.data.files || [];
      if (res.data.rejected?.length) {
        toast('Blocked unsafe file(s)', res.data.rejected.join(', '), 'warning');
      }
      if (uploaded.length > 0) {
        const attachments: MessageAttachment[] = uploaded.map((f: any) => ({
          fileId: f.id,
          name: f.originalName,
          mimeType: f.mimeType,
          size: f.size,
          category: f.category,
          url: f.url,
        }));
        await sendMessage({
          type: 'file',
          content: attachments.length === 1 ? attachments[0].name : `${attachments.length} files`,
          attachments,
        });
      }
    } catch (err: any) {
      toast('Upload failed', err?.response?.data?.error || 'Could not upload file.', 'error');
    } finally {
      setUploadProgress(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const toggleVoiceRecording = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      audioChunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const file = new File([blob], `voice-${Date.now()}.webm`, { type: 'audio/webm' });
        const form = new FormData();
        form.append('files', file);
        if (activeConv) form.append('conversationId', activeConv.id);
        try {
          const res = await api.post('/files/upload', form, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
          const f = res.data.files?.[0];
          if (f) {
            await sendMessage({
              type: 'voice',
              content: 'Voice message',
              attachments: [
                {
                  fileId: f.id,
                  name: f.originalName,
                  mimeType: f.mimeType,
                  size: f.size,
                  category: 'audio',
                  url: f.url,
                },
              ],
            });
          }
        } catch {
          toast('Voice message failed', undefined, 'error');
        }
      };
      mr.start();
      mediaRecorderRef.current = mr;
      setRecording(true);
    } catch {
      toast('Microphone blocked', 'Allow mic permission to send voice notes.', 'warning');
    }
  };

  const handleReact = async (msgId: string, emoji: string) => {
    if (!activeConv) return;
    setMenuMsgId(null);
    await api.post(`/conversations/${activeConv.id}/messages/${msgId}/react`, { emoji });
  };

  const handlePin = async (msgId: string) => {
    if (!activeConv) return;
    setMenuMsgId(null);
    await api.post(`/conversations/${activeConv.id}/messages/${msgId}/pin`);
    toast('Pin updated', undefined, 'success');
  };

  const handleDelete = async (msgId: string) => {
    if (!activeConv) return;
    setMenuMsgId(null);
    await api.delete(`/conversations/${activeConv.id}/messages/${msgId}`);
  };

  const handleShowSafety = async () => {
    if (!activeConv?.peer || !user) return;
    setShowMoreMenu(false);
    const myKeys = await getOrCreateIdentityKeys(user.id);
    const num = await computeSafetyNumber(myKeys?.publicKeyJwk, activeConv.peer.publicKeyJwk);
    setSafetyModal(num);
  };

  const startCall = (mode: 'audio' | 'video') => {
    if (!activeConv) return;
    const targets = activeConv.members.map((m) => m.userId).filter((id) => id !== user?.id);
    if (targets.length === 0) {
      toast('No one else in this chat', undefined, 'info');
      return;
    }
    const socket = getSocket();
    if (!socket || !socket.connected) {
      toast('Reconnecting…', 'Please wait a moment and try calling again.', 'warning');
      return;
    }
    socket.emit(
      'call:initiate',
      { targetUserIds: targets, mode, conversationId: activeConv.id, isGroup: activeConv.type !== 'dm' },
      (resp: any) => {
        if (resp?.ok) setActiveCall(resp.call);
        else toast('Call failed', 'Could not start call.', 'error');
      }
    );
  };

  const startDm = async (peer: User) => {
    try {
      const res = await api.post('/conversations/dm', { userId: peer.id });
      await onRefreshConversations();
      setActiveConversation(res.data.conversation.id);
      setShowNewChat(false);
      setNewChatQuery('');
    } catch (err: any) {
      toast('Cannot start chat', err?.response?.data?.error || 'Try again.', 'error');
    }
  };

  const activeTypers = activeConv
    ? Object.entries(typingMap[activeConv.id] || {})
        .filter(([uid]) => uid !== user?.id)
        .map(([, name]) => name)
    : [];

  const peerStatus = activeConv?.peer
    ? presenceMap[activeConv.peer.id] || activeConv.peer.status
    : undefined;

  const subtitle = activeTypers.length > 0
    ? `${activeTypers.length === 1 ? 'typing…' : `${activeTypers.join(', ')} typing…`}`
    : activeConv?.type === 'dm'
      ? peerStatus === 'online'
        ? 'online'
        : activeConv.peer?.customStatus || `@${activeConv.peer?.username || 'user'}`
      : activeConv
        ? `${activeConv.members.length} members`
        : '';

  const pinnedMessages = messages.filter((m) => m.pinned && !m.deletedAt);
  const sharedAttachments = messages.flatMap((m) => m.attachments || []);
  const findMemberName = (uid: string) =>
    activeConv?.memberUsers.find((m) => m.id === uid)?.displayName ||
    peers.find((p) => p.id === uid)?.displayName ||
    (uid === user?.id ? 'You' : 'Member');

  const filteredPeers = peers.filter(
    (p) =>
      p.id !== user?.id &&
      (!newChatQuery ||
        p.displayName.toLowerCase().includes(newChatQuery.toLowerCase()) ||
        p.username.toLowerCase().includes(newChatQuery.toLowerCase()))
  );

  return (
    <div className="flex h-full w-full overflow-hidden">
      {/* LEFT: Chat List (full width on mobile when no chat is open, fixed column on desktop) */}
      <section
        className={`${
          activeConv ? 'hidden md:flex' : 'flex'
        } h-full w-full shrink-0 flex-col border-r border-vybe bg-panel md:w-80 lg:w-96`}
      >
        {/* List Header */}
        <header className="flex h-16 shrink-0 items-center justify-between bg-header px-4">
          <h1 className="text-xl font-bold tracking-tight text-[var(--vybe-text)]">VYBE</h1>
          <div className="flex items-center gap-1">
            <button
              onClick={onOpenCreateGroup}
              className="rounded-full p-2 text-muted transition hover:bg-[var(--vybe-hover)] hover:text-[var(--vybe-text)]"
              title="New group"
            >
              <Users className="h-5 w-5" />
            </button>
            <button
              onClick={() => setShowNewChat(true)}
              className="rounded-full p-2 text-muted transition hover:bg-[var(--vybe-hover)] hover:text-[var(--vybe-text)]"
              title="New chat"
            >
              <MessageSquarePlus className="h-5 w-5" />
            </button>
            <button
              onClick={() => setView('friends')}
              className="rounded-full p-2 text-muted transition hover:bg-[var(--vybe-hover)] hover:text-[var(--vybe-text)] md:hidden"
              title="Contacts"
            >
              <Users className="h-5 w-5" />
            </button>
            <button
              onClick={() => setView('settings')}
              className="rounded-full p-2 text-muted transition hover:bg-[var(--vybe-hover)] hover:text-[var(--vybe-text)] md:hidden"
              title="Settings"
            >
              <Settings className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Search & Filter */}
        <div className="space-y-2 border-b border-vybe px-3 py-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-subtle" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats"
              className="vybe-input w-full rounded-lg py-2 pl-9 pr-3 text-sm"
            />
          </div>
          <div className="flex gap-1.5">
            {([
              { id: 'all', label: 'All' },
              { id: 'unread', label: 'Unread' },
              { id: 'groups', label: 'Groups' },
            ] as const).map((f) => (
              <button
                key={f.id}
                onClick={() => setChatFilter(f.id)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  chatFilter === f.id
                    ? 'bg-accent-soft text-[var(--vybe-accent)]'
                    : 'bg-[var(--vybe-input)] text-muted hover:text-[var(--vybe-text)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Conversations */}
        <div className="flex-1 overflow-y-auto">
          {/* Pinned VYBE AI Assistant row (like Meta AI in WhatsApp) */}
          {!searchQuery && chatFilter === 'all' && (
            <button
              onClick={() => setView('ai')}
              className="vybe-row-hover flex w-full items-center gap-3 border-b border-vybe/60 px-3.5 py-3 text-left transition"
            >
              <div
                className="vybe-avatar-3d flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white"
                style={{
                  background:
                    'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.35), transparent 55%), linear-gradient(135deg, #4285f4, #00a884)',
                }}
              >
                <Sparkles className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate text-[15px] font-medium text-[var(--vybe-text)]">
                    VYBE AI
                  </p>
                  <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-[var(--vybe-accent)]">
                    Gemini
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[13px] text-subtle">
                  Ask anything, write code, study help…
                </p>
              </div>
            </button>
          )}

          {sortedConvs.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <p className="text-sm font-medium text-[var(--vybe-text)]">No chats yet</p>
              <p className="mt-1 text-xs text-subtle">Tap below to start messaging a friend.</p>
              <button
                onClick={() => setShowNewChat(true)}
                className="vybe-btn-primary mt-4 rounded-full px-5 py-2 text-sm"
              >
                Start a Chat
              </button>
            </div>
          ) : (
            sortedConvs.map((c) => {
              const selected = activeConv?.id === c.id;
              const status = c.peer ? presenceMap[c.peer.id] || c.peer.status : undefined;
              const preview = c.lastMessage
                ? c.lastMessage.type === 'e2ee'
                  ? 'Encrypted message'
                  : c.lastMessage.content || 'Attachment'
                : c.description || 'Tap to chat';

              return (
                <button
                  key={c.id}
                  onClick={() => setActiveConversation(c.id)}
                  className={`flex w-full items-center gap-3 border-b border-vybe/60 px-3.5 py-3 text-left transition ${
                    selected ? 'bg-active-row' : 'vybe-row-hover'
                  }`}
                >
                  <AvatarBadge
                    user={c.peer}
                    name={c.displayName}
                    color={c.color}
                    size="md"
                    showStatus={c.type === 'dm'}
                    statusOverride={status}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-[15px] font-medium text-[var(--vybe-text)]">
                        {c.displayName}
                      </p>
                      <span
                        className={`shrink-0 text-[11px] ${
                          c.unreadCount > 0 ? 'font-semibold text-[var(--vybe-accent)]' : 'text-subtle'
                        }`}
                      >
                        {formatChatTime(c.lastMessageAt)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <p className="flex min-w-0 items-center gap-1 truncate text-[13px] text-subtle">
                        {c.e2eeEnabled && <Lock className="h-3 w-3 shrink-0" />}
                        <span className="truncate">{preview}</span>
                      </p>
                      {c.unreadCount > 0 && (
                        <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[var(--vybe-accent)] px-1.5 text-[11px] font-semibold text-white">
                          {c.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* RIGHT: Active Chat Window */}
      <section
        className={`${
          activeConv ? 'flex' : 'hidden md:flex'
        } ${is3D ? 'vybe-chat-3d-bg' : 'vybe-chat-wallpaper'} relative h-full min-w-0 flex-1 flex-col`}
      >
        {!activeConv ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-header text-[var(--vybe-accent)]">
              <MessageSquarePlus className="h-8 w-8" />
            </div>
            <h2 className="text-xl font-semibold text-[var(--vybe-text)]">VYBE Web</h2>
            <p className="mt-2 max-w-sm text-sm text-subtle">
              Pick a chat on the left or start a new conversation to message, share photos, or make voice and video calls.
            </p>
            <button
              onClick={() => setShowNewChat(true)}
              className="vybe-btn-primary mt-5 rounded-full px-5 py-2 text-sm"
            >
              New Chat
            </button>
          </div>
        ) : (
          <>
            {/* Chat Header */}
            <header className="vybe-header-3d relative z-20 flex h-16 shrink-0 items-center justify-between gap-2 bg-header px-2.5 sm:px-4">
              <div className="flex min-w-0 items-center gap-2">
                <button
                  onClick={() => setActiveConversation(null)}
                  className="rounded-full p-2 text-muted hover:bg-[var(--vybe-hover)] md:hidden"
                  aria-label="Back to chats"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => activeConv.type !== 'dm' && setShowGroupInfo(true)}
                  className={`flex min-w-0 items-center gap-2 text-left ${
                    activeConv.type !== 'dm' ? 'cursor-pointer hover:opacity-85' : 'cursor-default'
                  }`}
                >
                  <AvatarBadge
                    user={activeConv.peer}
                    name={activeConv.displayName}
                    color={activeConv.color}
                    size="sm"
                    showStatus={activeConv.type === 'dm'}
                    statusOverride={peerStatus}
                  />
                  <div className="min-w-0">
                    <h2 className="truncate text-[15px] font-semibold leading-tight text-[var(--vybe-text)]">
                      {activeConv.displayName}
                    </h2>
                    <p
                      className={`truncate text-xs ${
                        activeTypers.length > 0 || peerStatus === 'online'
                          ? 'text-[var(--vybe-accent)]'
                          : 'text-subtle'
                      }`}
                    >
                      {subtitle}
                    </p>
                  </div>
                </button>
              </div>

              <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
                <button
                  onClick={toggle3D}
                  className={`mr-0.5 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold transition ${
                    is3D
                      ? 'bg-accent-soft text-[var(--vybe-accent)] ring-1 ring-[var(--vybe-accent)]/40'
                      : 'bg-[var(--vybe-input)] text-subtle'
                  }`}
                  title="Toggle 3D chat depth"
                >
                  <Box className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">3D</span>
                </button>
                <button
                  onClick={() => startCall('video')}
                  className="rounded-full p-2 text-muted transition hover:bg-[var(--vybe-hover)] hover:text-[var(--vybe-text)]"
                  title="Video call"
                >
                  <Video className="h-5 w-5" />
                </button>
                <button
                  onClick={() => startCall('audio')}
                  className="rounded-full p-2 text-muted transition hover:bg-[var(--vybe-hover)] hover:text-[var(--vybe-text)]"
                  title="Voice call"
                >
                  <Phone className="h-5 w-5" />
                </button>
                <div className="relative">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowMoreMenu((v) => !v);
                    }}
                    className="rounded-full p-2 text-muted transition hover:bg-[var(--vybe-hover)] hover:text-[var(--vybe-text)]"
                    title="More options"
                  >
                    <MoreVertical className="h-5 w-5" />
                  </button>
                  {showMoreMenu && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute right-0 top-11 z-40 w-48 overflow-hidden rounded-xl border border-vybe bg-[var(--vybe-surface-elevated)] py-1.5 shadow-xl"
                    >
                      {activeConv.type !== 'dm' && (
                        <button
                          onClick={() => {
                            setShowGroupInfo(true);
                            setShowMoreMenu(false);
                          }}
                          className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-[var(--vybe-text)] hover:bg-[var(--vybe-hover)]"
                        >
                          <Users className="h-4 w-4 text-[var(--vybe-accent)]" /> Group info &amp; members
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setShowMsgSearch((v) => !v);
                          setShowMoreMenu(false);
                        }}
                        className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-[var(--vybe-text)] hover:bg-[var(--vybe-hover)]"
                      >
                        <Search className="h-4 w-4 text-subtle" /> Search messages
                      </button>
                      <button
                        onClick={() => {
                          setShowPinned((v) => !v);
                          setShowMedia(false);
                          setShowMoreMenu(false);
                        }}
                        className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-[var(--vybe-text)] hover:bg-[var(--vybe-hover)]"
                      >
                        <Pin className="h-4 w-4 text-subtle" /> Pinned ({pinnedMessages.length})
                      </button>
                      <button
                        onClick={() => {
                          setShowMedia((v) => !v);
                          setShowPinned(false);
                          setShowMoreMenu(false);
                        }}
                        className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-[var(--vybe-text)] hover:bg-[var(--vybe-hover)]"
                      >
                        <FileText className="h-4 w-4 text-subtle" /> Media &amp; docs ({sharedAttachments.length})
                      </button>
                      {activeConv.e2eeEnabled && activeConv.peer && (
                        <button
                          onClick={() => void handleShowSafety()}
                          className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-[var(--vybe-text)] hover:bg-[var(--vybe-hover)]"
                        >
                          <ShieldCheck className="h-4 w-4 text-[var(--vybe-accent)]" /> Encryption info
                        </button>
                      )}
                      {activeConv.inviteCode && (
                        <div className="border-t border-vybe px-4 py-2 text-xs text-subtle">
                          Group code: <strong className="font-mono text-[var(--vybe-text)]">{activeConv.inviteCode}</strong>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </header>

            {/* Optional Search Bar */}
            {showMsgSearch && (
              <div className="flex items-center gap-2 border-b border-vybe bg-panel px-3 py-2">
                <Search className="h-4 w-4 text-subtle" />
                <input
                  autoFocus
                  value={msgSearch}
                  onChange={(e) => setMsgSearch(e.target.value)}
                  placeholder="Search inside this chat…"
                  className="min-w-0 flex-1 bg-transparent text-sm text-[var(--vybe-text)] outline-none placeholder:text-subtle"
                />
                <button
                  onClick={() => {
                    setMsgSearch('');
                    setShowMsgSearch(false);
                  }}
                  className="p-1 text-subtle hover:text-[var(--vybe-text)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Upload Progress */}
            {uploadProgress !== null && (
              <div className="border-b border-vybe bg-panel px-4 py-2 text-xs text-muted">
                <div className="mb-1 flex justify-between">
                  <span>Sending file…</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="h-1 overflow-hidden rounded-full bg-[var(--vybe-input)]">
                  <div
                    className="h-full bg-[var(--vybe-accent)] transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Pinned Drawer */}
            {showPinned && (
              <div className="border-b border-vybe bg-panel px-4 py-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--vybe-accent)]">
                    Pinned Messages ({pinnedMessages.length})
                  </span>
                  <button onClick={() => setShowPinned(false)} className="text-subtle">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {pinnedMessages.length === 0 ? (
                  <p className="text-xs text-subtle">No pinned messages yet.</p>
                ) : (
                  <div className="max-h-28 space-y-1 overflow-y-auto">
                    {pinnedMessages.map((pm) => (
                      <p key={pm.id} className="truncate rounded-lg bg-[var(--vybe-input)] px-2.5 py-1.5 text-xs">
                        <strong>{findMemberName(pm.senderId)}:</strong> {pm.decryptedText || pm.content}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Shared Media Drawer */}
            {showMedia && (
              <div className="border-b border-vybe bg-panel px-4 py-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--vybe-accent)]">
                    Shared Files ({sharedAttachments.length})
                  </span>
                  <button onClick={() => setShowMedia(false)} className="text-subtle">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {sharedAttachments.length === 0 ? (
                  <p className="text-xs text-subtle">No files shared yet.</p>
                ) : (
                  <div className="flex max-h-24 flex-wrap gap-2 overflow-y-auto">
                    {sharedAttachments.map((att) => (
                      <button
                        key={att.fileId}
                        onClick={() => setPreviewFile(att)}
                        className="flex items-center gap-1.5 rounded-lg bg-[var(--vybe-input)] px-2.5 py-1.5 text-xs"
                      >
                        <FileText className="h-3.5 w-3.5 text-[var(--vybe-accent)]" />
                        <span className="max-w-[140px] truncate">{att.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Messages (3D Spatial Stage) */}
            <div
              className={`flex-1 overflow-y-auto px-3 py-3 sm:px-6 lg:px-12 ${
                is3D ? 'vybe-3d-viewport' : ''
              }`}
              onMouseMove={handleStageMove}
              onMouseLeave={() => setTilt({ x: 0, y: 0 })}
            >
              <div
                className={`flex flex-col space-y-2.5 ${is3D ? 'vybe-3d-plane' : ''}`}
                style={
                  is3D
                    ? { transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` }
                    : undefined
                }
              >
              {activeConv.e2eeEnabled && messages.length > 0 && (
                <div className="mx-auto mb-3 flex w-fit max-w-sm items-center gap-1.5 rounded-lg bg-header/90 px-3 py-1.5 text-center text-[11px] text-subtle shadow-sm">
                  <Lock className="h-3 w-3 shrink-0" />
                  1-to-1 messages support end-to-end encryption.
                </div>
              )}

              {loadingMsgs ? (
                <div className="flex h-full items-center justify-center text-sm text-subtle">
                  Loading messages…
                </div>
              ) : messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <div className="rounded-xl bg-header/90 px-4 py-3 text-sm text-subtle shadow-sm">
                    No messages here yet. Say hi!
                  </div>
                </div>
              ) : (
                messages.map((m) => {
                  const mine = m.senderId === user?.id;
                  const replyTarget = m.replyToId ? messages.find((x) => x.id === m.replyToId) : null;
                  const displayText =
                    m.type === 'e2ee' ? m.decryptedText || 'Encrypted message' : m.content;
                  const isMenuOpen = menuMsgId === m.id;

                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`relative max-w-[85%] rounded-xl px-3 py-1.5 text-[14.5px] leading-snug sm:max-w-[70%] ${
                          isMenuOpen ? 'vybe-bubble-menu-open' : ''
                        } ${
                          m.deletedAt
                            ? 'bg-header/70 italic text-subtle'
                            : mine
                              ? `rounded-tr-none bg-[var(--vybe-bubble-out)] text-[var(--vybe-bubble-out-text)] ${
                                  is3D ? 'vybe-bubble-3d-out' : 'shadow-sm'
                                }`
                              : `rounded-tl-none bg-[var(--vybe-bubble-in)] text-[var(--vybe-text)] ${
                                  is3D ? 'vybe-bubble-3d-in' : 'shadow-sm'
                                }`
                        }`}
                      >
                        {/* Sender name for group chats */}
                        {!mine && activeConv.type !== 'dm' && !m.deletedAt && (
                          <p className="mb-0.5 text-xs font-semibold text-[var(--vybe-accent)]">
                            {findMemberName(m.senderId)}
                          </p>
                        )}

                        {/* Tap/click action menu chevron */}
                        {!m.deletedAt && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setMenuMsgId(isMenuOpen ? null : m.id);
                            }}
                            className="float-right -mr-1.5 ml-2 mt-0.5 rounded-full p-0.5 opacity-60 transition hover:bg-black/15 hover:opacity-100"
                            aria-label="Message options"
                          >
                            <ChevronDown className="h-3.5 w-3.5" />
                          </button>
                        )}

                        {m.forwardedFrom && !m.deletedAt && (
                          <p className="mb-0.5 flex items-center gap-1 text-[11px] italic opacity-70">
                            <Forward className="h-3 w-3" /> Forwarded
                          </p>
                        )}

                        {replyTarget && !m.deletedAt && (
                          <div className="mb-1.5 rounded-md border-l-[3px] border-[var(--vybe-accent)] bg-black/15 px-2 py-1 text-xs">
                            <p className="font-semibold text-[var(--vybe-accent)]">
                              {findMemberName(replyTarget.senderId)}
                            </p>
                            <p className="truncate opacity-80">
                              {(replyTarget.decryptedText || replyTarget.content || '').slice(0, 80)}
                            </p>
                          </div>
                        )}

                        {m.deletedAt ? (
                          <span className="text-[13px]">This message was deleted</span>
                        ) : m.type === 'sticker' && m.stickerMeta ? (
                          <div className="flex flex-col items-center px-3 py-2">
                            <span className="text-4xl">{m.stickerMeta.emoji}</span>
                            <span className="mt-1 text-xs font-medium opacity-80">{m.stickerMeta.label}</span>
                          </div>
                        ) : m.type === 'gif' && m.gifUrl ? (
                          <img src={m.gifUrl} alt="GIF" className="max-h-52 rounded-md object-cover" />
                        ) : m.type === 'code' ? (
                          <pre className="my-1 overflow-x-auto rounded-md bg-black/35 p-2.5 font-mono text-xs text-emerald-200">
                            <code>{m.content}</code>
                          </pre>
                        ) : (
                          <span className="whitespace-pre-wrap break-words">{displayText}</span>
                        )}

                        {/* Attachments */}
                        {!m.deletedAt && m.attachments?.length > 0 && (
                          <div className="mt-1.5 space-y-1.5">
                            {m.attachments.map((att) => {
                              const inlineUrl = authenticatedFileUrl(att.url, true);
                              const dlUrl = authenticatedFileUrl(att.url, false);
                              if (att.category === 'image') {
                                return (
                                  <button
                                    key={att.fileId}
                                    onClick={() => setPreviewFile(att)}
                                    className="block overflow-hidden rounded-md"
                                  >
                                    <img
                                      src={inlineUrl}
                                      alt={att.name}
                                      className="max-h-60 rounded-md object-cover"
                                    />
                                  </button>
                                );
                              }
                              if (att.category === 'audio' || m.type === 'voice') {
                                return (
                                  <audio
                                    key={att.fileId}
                                    controls
                                    src={inlineUrl}
                                    className="h-9 w-[230px] max-w-full"
                                  />
                                );
                              }
                              if (att.category === 'video') {
                                return (
                                  <video
                                    key={att.fileId}
                                    controls
                                    src={inlineUrl}
                                    className="max-h-60 rounded-md"
                                  />
                                );
                              }
                              return (
                                <div
                                  key={att.fileId}
                                  className="flex items-center justify-between gap-2.5 rounded-md bg-black/15 px-2.5 py-2 text-xs"
                                >
                                  <button
                                    onClick={() => setPreviewFile(att)}
                                    className="flex min-w-0 items-center gap-2 text-left"
                                  >
                                    <FileText className="h-4 w-4 shrink-0 text-[var(--vybe-accent)]" />
                                    <div className="min-w-0">
                                      <p className="truncate font-medium">{att.name}</p>
                                      <p className="text-[10px] opacity-70">{formatBytes(att.size)}</p>
                                    </div>
                                  </button>
                                  <a
                                    href={dlUrl}
                                    download={att.name}
                                    className="rounded-full p-1.5 hover:bg-black/15"
                                    aria-label="Download"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                  </a>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Timestamp + read ticks */}
                        <span
                          className="ml-2 mt-1 inline-flex float-right items-center gap-1 text-[10.5px] leading-none"
                          style={{ color: mine ? 'var(--vybe-bubble-out-meta)' : 'var(--vybe-text-subtle)' }}
                        >
                          {m.pinned && <Pin className="h-2.5 w-2.5" />}
                          {m.editedAt && <span>edited</span>}
                          <span>{format(new Date(m.createdAt), 'HH:mm')}</span>
                          {mine &&
                            (m.readBy.length > 1 ? (
                              <CheckCheck className="h-3.5 w-3.5 text-[var(--vybe-check-read)]" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            ))}
                        </span>

                        {/* Action popover */}
                        {isMenuOpen && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className={`absolute top-7 z-30 w-44 overflow-hidden rounded-xl border border-vybe bg-[var(--vybe-surface-elevated)] shadow-xl ${
                              mine ? 'right-0' : 'left-0'
                            }`}
                          >
                            <div className="flex justify-around border-b border-vybe px-1.5 py-1.5">
                              {REACTIONS.map((em) => (
                                <button
                                  key={em}
                                  onClick={() => void handleReact(m.id, em)}
                                  className="rounded-full p-1 text-sm hover:bg-[var(--vybe-hover)]"
                                >
                                  {em}
                                </button>
                              ))}
                            </div>
                            <button
                              onClick={() => {
                                setReplyTo(m);
                                setMenuMsgId(null);
                                inputRef.current?.focus();
                              }}
                              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs text-[var(--vybe-text)] hover:bg-[var(--vybe-hover)]"
                            >
                              <Reply className="h-3.5 w-3.5 text-subtle" /> Reply
                            </button>
                            <button
                              onClick={() => {
                                setForwardMsg(m);
                                setMenuMsgId(null);
                              }}
                              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs text-[var(--vybe-text)] hover:bg-[var(--vybe-hover)]"
                            >
                              <Forward className="h-3.5 w-3.5 text-subtle" /> Forward
                            </button>
                            <button
                              onClick={() => void handlePin(m.id)}
                              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs text-[var(--vybe-text)] hover:bg-[var(--vybe-hover)]"
                            >
                              <Pin className="h-3.5 w-3.5 text-subtle" /> {m.pinned ? 'Unpin' : 'Pin'}
                            </button>
                            {mine && m.type === 'text' && (
                              <button
                                onClick={() => {
                                  setEditingMsg(m);
                                  setText(m.content);
                                  setMenuMsgId(null);
                                  inputRef.current?.focus();
                                }}
                                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs text-[var(--vybe-text)] hover:bg-[var(--vybe-hover)]"
                              >
                                <Edit3 className="h-3.5 w-3.5 text-subtle" /> Edit
                              </button>
                            )}
                            {mine && (
                              <button
                                onClick={() => void handleDelete(m.id)}
                                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs text-[#f15c6d] hover:bg-[var(--vybe-hover)]"
                              >
                                <Trash2 className="h-3.5 w-3.5" /> Delete
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Reactions */}
                      {m.reactions?.length > 0 && (
                        <div className="mt-0.5 flex flex-wrap gap-1 px-1">
                          {m.reactions.map((r) => (
                            <button
                              key={r.emoji}
                              onClick={() => void handleReact(m.id, r.emoji)}
                              className="rounded-full border border-vybe bg-header px-1.5 py-0.5 text-[11px] shadow-sm"
                            >
                              {r.emoji} {r.userIds.length}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
              </div>
            </div>

            {/* Reply / Edit Banner */}
            {(replyTo || editingMsg) && (
              <div className="flex items-center justify-between border-t border-vybe bg-panel px-4 py-2 text-xs">
                <div className="min-w-0 border-l-[3px] border-[var(--vybe-accent)] pl-2.5">
                  <p className="font-semibold text-[var(--vybe-accent)]">
                    {editingMsg ? 'Editing message' : findMemberName(replyTo!.senderId)}
                  </p>
                  <p className="truncate text-subtle">
                    {(editingMsg?.content || replyTo?.decryptedText || replyTo?.content || '').slice(0, 80)}
                  </p>
                </div>
                <button
                  onClick={() => {
                    setReplyTo(null);
                    setEditingMsg(null);
                    if (editingMsg) setText('');
                  }}
                  className="p-1 text-subtle hover:text-[var(--vybe-text)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Full Categorized Searchable Emoji Picker */}
            {showEmojiPicker && (
              <EmojiPicker
                onSelect={(em) => setText((t) => t + em)}
                onClose={() => setShowEmojiPicker(false)}
              />
            )}

            {/* WhatsApp-style Composer */}
            <form
              onSubmit={handleSubmit}
              className="vybe-composer-3d pb-safe flex shrink-0 items-center gap-1.5 bg-header px-2 py-2 sm:gap-2 sm:px-3"
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => e.target.files && void uploadFiles(e.target.files)}
              />
              <button
                type="button"
                onClick={() => setShowEmojiPicker((v) => !v)}
                className="rounded-full p-2 text-muted transition hover:bg-[var(--vybe-hover)]"
                title="Emoji"
              >
                <Smile className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-full p-2 text-muted transition hover:bg-[var(--vybe-hover)]"
                title="Attach file or photo"
              >
                <Paperclip className="h-5 w-5" />
              </button>

              <input
                ref={inputRef}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  emitTyping();
                }}
                placeholder={recording ? 'Recording voice note…' : 'Type a message'}
                className="vybe-input min-w-0 flex-1 rounded-full px-4 py-2.5 text-[15px]"
              />

              {text.trim() ? (
                <button
                  type="submit"
                  disabled={sending}
                  className="vybe-btn-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-full disabled:opacity-50"
                  title="Send"
                >
                  <Send className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void toggleVoiceRecording()}
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition ${
                    recording
                      ? 'animate-pulse bg-[#f15c6d] text-white'
                      : 'vybe-btn-primary'
                  }`}
                  title={recording ? 'Stop & send voice note' : 'Record voice note'}
                >
                  {recording ? <Square className="h-4 w-4" /> : <Mic className="h-5 w-5" />}
                </button>
              )}
            </form>
          </>
        )}
      </section>

      {activeConv && activeConv.type !== 'dm' && (
        <GroupInfoModal
          conversationId={activeConv.id}
          open={showGroupInfo}
          onClose={() => setShowGroupInfo(false)}
          onUpdated={() => void onRefreshConversations()}
        />
      )}

      {/* New Chat Sheet */}
      {showNewChat && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setShowNewChat(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[80vh] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-vybe bg-panel shadow-2xl"
          >
            <div className="flex items-center justify-between bg-header px-4 py-3">
              <h3 className="text-base font-semibold">New Chat</h3>
              <button onClick={() => setShowNewChat(false)} className="p-1 text-muted">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="border-b border-vybe p-3">
              <input
                autoFocus
                value={newChatQuery}
                onChange={(e) => setNewChatQuery(e.target.value)}
                placeholder="Search people…"
                className="vybe-input w-full rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="flex-1 overflow-y-auto p-2">
              <button
                onClick={() => {
                  setShowNewChat(false);
                  onOpenCreateGroup();
                }}
                className="vybe-row-hover flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--vybe-accent)] text-white">
                  <Users className="h-5 w-5" />
                </div>
                <span className="text-sm font-medium">New Group</span>
              </button>
              <div className="my-2 border-t border-vybe" />
              {filteredPeers.length === 0 ? (
                <p className="py-6 text-center text-xs text-subtle">No contacts found.</p>
              ) : (
                filteredPeers.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => void startDm(p)}
                    className="vybe-row-hover flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left"
                  >
                    <AvatarBadge user={p} size="sm" showStatus />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{p.displayName}</p>
                      <p className="truncate text-xs text-subtle">@{p.username}</p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Safety Number Modal */}
      {safetyModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setSafetyModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs space-y-3 rounded-2xl border border-vybe bg-panel p-6 text-center shadow-2xl"
          >
            <ShieldCheck className="mx-auto h-10 w-10 text-[var(--vybe-accent)]" />
            <h3 className="text-base font-semibold">Encryption Safety Number</h3>
            <p className="text-xs text-subtle">
              Verify this code matches on your contact’s device for 1-to-1 encrypted messages.
            </p>
            <div className="rounded-xl bg-[var(--vybe-input)] py-3 font-mono text-sm font-semibold tracking-wider text-[var(--vybe-text)]">
              {safetyModal}
            </div>
            <button
              onClick={() => setSafetyModal(null)}
              className="vybe-btn-primary w-full rounded-xl py-2 text-sm"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* Forward Modal */}
      {forwardMsg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setForwardMsg(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs overflow-hidden rounded-2xl border border-vybe bg-panel shadow-2xl"
          >
            <div className="flex items-center justify-between bg-header px-4 py-3">
              <h3 className="text-sm font-semibold">Forward to…</h3>
              <button onClick={() => setForwardMsg(null)} className="text-muted">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-64 overflow-y-auto p-2">
              {conversations.map((c) => (
                <button
                  key={c.id}
                  onClick={async () => {
                    await api.post(`/conversations/${c.id}/forward`, { sourceMessageId: forwardMsg.id });
                    toast('Forwarded', `Sent to ${c.displayName}.`, 'success');
                    setForwardMsg(null);
                  }}
                  className="vybe-row-hover flex w-full items-center gap-2.5 rounded-xl p-2 text-left text-sm"
                >
                  <AvatarBadge user={c.peer} name={c.displayName} color={c.color} size="xs" />
                  <span className="truncate">{c.displayName}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* File Preview Modal */}
      {previewFile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3"
          onClick={() => setPreviewFile(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-panel shadow-2xl"
          >
            <div className="flex items-center justify-between bg-header px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{previewFile.name}</p>
                <p className="text-[11px] text-subtle">{formatBytes(previewFile.size)}</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={authenticatedFileUrl(previewFile.url, false)}
                  download={previewFile.name}
                  className="rounded-lg bg-[var(--vybe-input)] px-3 py-1.5 text-xs font-medium"
                >
                  Download
                </a>
                <button onClick={() => setPreviewFile(null)} className="p-1 text-muted">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-auto bg-black/40 p-3">
              {previewFile.category === 'image' ? (
                <img
                  src={authenticatedFileUrl(previewFile.url, true)}
                  alt={previewFile.name}
                  className="max-h-[75vh] rounded-lg"
                />
              ) : previewFile.category === 'pdf' ? (
                <iframe
                  src={authenticatedFileUrl(previewFile.url, true)}
                  title={previewFile.name}
                  className="h-[72vh] w-full rounded-lg bg-white"
                />
              ) : previewFile.category === 'video' ? (
                <video
                  controls
                  src={authenticatedFileUrl(previewFile.url, true)}
                  className="max-h-[75vh] rounded-lg"
                />
              ) : (
                <div className="py-8 text-center text-sm text-subtle">
                  <FileText className="mx-auto mb-2 h-10 w-10" />
                  Preview not available. Tap Download above.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
