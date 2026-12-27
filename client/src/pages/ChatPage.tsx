import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  Code2,
  Download,
  Edit3,
  FileText,
  Forward,
  Image as ImageIcon,
  Lock,
  Mic,
  Paperclip,
  Phone,
  Pin,
  Plus,
  Reply,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Square,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { format } from 'date-fns';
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
import type { Conversation, Message, MessageAttachment, User } from '@/types';

const QUICK_EMOJIS = ['👍', '🔥', '❤️', '😂', '💡', '🚀', '✅', '🎉'];
const STICKERS = [
  { id: 'gg', label: 'GG Well Played', emoji: '🏆', gradient: 'from-amber-500 to-orange-500' },
  { id: 'ship', label: 'Ship It!', emoji: '🚀', gradient: 'from-violet-500 to-cyan-400' },
  { id: 'focus', label: 'Study Mode', emoji: '📚', gradient: 'from-cyan-500 to-blue-500' },
  { id: 'coffee', label: 'Chai Break', emoji: '☕', gradient: 'from-emerald-500 to-teal-400' },
  { id: 'brain', label: 'Big Brain', emoji: '🧠', gradient: 'from-pink-500 to-purple-500' },
  { id: 'bug', label: 'Bug Fixed!', emoji: '🪲', gradient: 'from-rose-500 to-orange-400' },
];
const QUICK_GIFS = [
  { label: 'Coding vibes', url: 'https://media.giphy.com/media/qgQUggAC3Pfv687qPC/giphy.gif' },
  { label: 'Celebrate', url: 'https://media.giphy.com/media/g9582DNuQppxC/giphy.gif' },
  { label: 'Thumbs up', url: 'https://media.giphy.com/media/111ebonMs90YLu/giphy.gif' },
  { label: 'Brain explosion', url: 'https://media.giphy.com/media/26ufdipQqU2lhNA4g/giphy.gif' },
];

interface ChatPageProps {
  peers: User[];
  filterType?: 'all' | 'group' | 'study';
  onOpenCreateGroup: () => void;
  onRefreshConversations: () => Promise<void>;
}

export const ChatPage: React.FC<ChatPageProps> = ({
  peers,
  filterType = 'all',
  onOpenCreateGroup,
  onRefreshConversations,
}) => {
  const { user } = useAuthStore();
  const {
    conversations,
    activeConversationId,
    setActiveConversation,
    typingMap,
    presenceMap,
    setActiveCall,
    toast,
  } = useAppStore();

  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [text, setText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [msgSearch, setMsgSearch] = useState('');
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingMsg, setEditingMsg] = useState<Message | null>(null);
  const [forwardMsg, setForwardMsg] = useState<Message | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showStickerPicker, setShowStickerPicker] = useState(false);
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [codeTitle, setCodeTitle] = useState('');
  const [codeLang, setCodeLang] = useState('typescript');
  const [codeBody, setCodeBody] = useState('');
  const [showPinnedDrawer, setShowPinnedDrawer] = useState(false);
  const [showMediaDrawer, setShowMediaDrawer] = useState(false);
  const [safetyModal, setSafetyModal] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<MessageAttachment | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [recording, setRecording] = useState(false);
  const [sending, setSending] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const visibleConvs = useMemo(() => {
    return conversations.filter((c) => {
      if (filterType === 'group' && c.type !== 'group' && c.type !== 'community') return false;
      if (filterType === 'study' && c.type !== 'study') return false;
      if (searchQuery && !c.displayName.toLowerCase().includes(searchQuery.toLowerCase())) return false;
      return true;
    });
  }, [conversations, filterType, searchQuery]);

  const activeConv: Conversation | null = useMemo(() => {
    return conversations.find((c) => c.id === activeConversationId) || visibleConvs[0] || null;
  }, [conversations, activeConversationId, visibleConvs]);

  useEffect(() => {
    if (!activeConversationId && visibleConvs[0]) {
      setActiveConversation(visibleConvs[0].id);
    }
  }, [activeConversationId, visibleConvs, setActiveConversation]);

  const hydrateMessage = useCallback(
    async (msg: Message, conv: Conversation | null): Promise<Message> => {
      if (msg.type !== 'e2ee' || !msg.encryptedPayload || !user) return msg;
      const peerKey = conv?.peer?.publicKeyJwk || null;
      const plain = await decryptDirectMessage(user.id, msg.encryptedPayload, peerKey);
      return { ...msg, decryptedText: plain };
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
      await api.post(`/conversations/${activeConv.id}/read`);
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
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeConv?.id]);

  // Real-time Socket.IO subscription
  useEffect(() => {
    const socket = getSocket();
    if (!socket || !activeConv) return;

    const onNew = async (msg: Message) => {
      if (msg.conversationId !== activeConv.id) return;
      const hydrated = await hydrateMessage(msg, activeConv);
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, hydrated]));
      if (msg.senderId !== user?.id) {
        void api.post(`/conversations/${activeConv.id}/read`);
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

      // Use real E2EE on 1:1 DMs when both users have ECDH P-256 public keys!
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
      getSocket()?.emit('typing:stop', { conversationId: activeConv.id });
      void onRefreshConversations();
    } catch (err: any) {
      toast('Message failed', err?.response?.data?.error || 'Could not send message.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleSubmitText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !activeConv) return;
    if (editingMsg) {
      try {
        await api.patch(`/conversations/${activeConv.id}/messages/${editingMsg.id}`, { content: text.trim() });
        setEditingMsg(null);
        setText('');
      } catch (err: any) {
        toast('Edit failed', err?.response?.data?.error || 'Could not edit.', 'error');
      }
      return;
    }
    await sendMessage({ type: 'text', content: text.trim() });
  };

  const uploadFiles = async (fileList: FileList | File[]) => {
    if (!activeConv || fileList.length === 0) return;
    const form = new FormData();
    Array.from(fileList).forEach((f) => form.append('files', f));
    form.append('conversationId', activeConv.id);
    if (activeConv.subject) form.append('subject', activeConv.subject);

    setUploadProgress(1);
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
          content: attachments.length === 1 ? attachments[0].name : `${attachments.length} files shared`,
          attachments,
        });
      }
    } catch (err: any) {
      toast('Upload failed', err?.response?.data?.error || 'File rejected.', 'error');
    } finally {
      setUploadProgress(null);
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
                { fileId: f.id, name: f.originalName, mimeType: f.mimeType, size: f.size, category: 'audio', url: f.url },
              ],
            });
          }
        } catch {
          toast('Voice upload failed', undefined, 'error');
        }
      };
      mr.start();
      mediaRecorderRef.current = mr;
      setRecording(true);
    } catch {
      toast('Microphone blocked', 'Allow mic permission to send voice messages.', 'warning');
    }
  };

  const handleReact = async (msgId: string, emoji: string) => {
    if (!activeConv) return;
    await api.post(`/conversations/${activeConv.id}/messages/${msgId}/react`, { emoji });
  };

  const handlePin = async (msgId: string) => {
    if (!activeConv) return;
    await api.post(`/conversations/${activeConv.id}/messages/${msgId}/pin`);
    toast('Pin updated', undefined, 'success');
  };

  const handleDelete = async (msgId: string) => {
    if (!activeConv) return;
    await api.delete(`/conversations/${activeConv.id}/messages/${msgId}`);
  };

  const handleShowSafetyNumber = async () => {
    if (!activeConv?.peer || !user) return;
    const myKeys = await getOrCreateIdentityKeys(user.id);
    const num = await computeSafetyNumber(myKeys?.publicKeyJwk, activeConv.peer.publicKeyJwk);
    setSafetyModal(num);
  };

  const startCall = (mode: 'audio' | 'video') => {
    if (!activeConv) return;
    const targets = activeConv.members.map((m) => m.userId).filter((id) => id !== user?.id);
    getSocket()?.emit(
      'call:initiate',
      { targetUserIds: targets, mode, conversationId: activeConv.id, isGroup: activeConv.type !== 'dm' },
      (resp: any) => {
        if (resp?.ok) setActiveCall(resp.call);
      }
    );
  };

  const startDmFromList = async (peer: User) => {
    const res = await api.post('/conversations/dm', { userId: peer.id });
    await onRefreshConversations();
    setActiveConversation(res.data.conversation.id);
  };

  const activeTypers = activeConv
    ? Object.entries(typingMap[activeConv.id] || {})
        .filter(([uid]) => uid !== user?.id)
        .map(([, name]) => name)
    : [];

  const pinnedMessages = messages.filter((m) => m.pinned && !m.deletedAt);
  const sharedAttachments = messages.flatMap((m) => m.attachments || []);
  const findMemberName = (uid: string) =>
    activeConv?.memberUsers.find((m) => m.id === uid)?.displayName ||
    peers.find((p) => p.id === uid)?.displayName ||
    (uid === user?.id ? user.displayName : 'Member');

  return (
    <div className="glass-card flex h-[calc(100vh-5.5rem)] min-h-[540px] overflow-hidden rounded-3xl">
      {/* Left Conversation List */}
      <div className="flex w-64 shrink-0 flex-col border-r border-vybe md:w-72">
        <div className="border-b border-vybe p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">
              {filterType === 'group' ? 'Groups & Hubs' : filterType === 'study' ? 'Study Channels' : 'Messages'}
            </h2>
            <button
              onClick={onOpenCreateGroup}
              className="rounded-lg bg-accent-soft p-1.5 text-accent transition hover:opacity-90"
              title="Create group or join with code"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-subtle" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats…"
              className="vybe-input w-full rounded-xl py-1.5 pl-8 pr-3 text-xs"
            />
          </div>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          {visibleConvs.map((c) => {
            const selected = activeConv?.id === c.id;
            const peerStatus = c.peer ? presenceMap[c.peer.id] || c.peer.status : undefined;
            return (
              <button
                key={c.id}
                onClick={() => setActiveConversation(c.id)}
                className={`flex w-full items-center gap-2.5 rounded-2xl p-2.5 text-left transition ${
                  selected ? 'bg-accent-soft ring-1 ring-white/10' : 'hover:bg-white/5'
                }`}
              >
                <AvatarBadge
                  user={c.peer}
                  name={c.displayName}
                  color={c.color}
                  size="sm"
                  showStatus={c.type === 'dm'}
                  statusOverride={peerStatus}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-xs font-semibold">{c.displayName}</p>
                    {c.e2eeEnabled && <Lock className="h-3 w-3 shrink-0 text-emerald-400" />}
                  </div>
                  <p className="truncate text-[11px] text-subtle">
                    {c.lastMessage?.content || c.description || 'No messages yet'}
                  </p>
                </div>
                {c.unreadCount > 0 && (
                  <span className="rounded-full bg-violet-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {c.unreadCount}
                  </span>
                )}
              </button>
            );
          })}

          {filterType === 'all' && peers.length > 0 && (
            <div className="pt-3">
              <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-widest text-subtle">
                Start Encrypted DM
              </p>
              {peers.slice(0, 5).map((p) => (
                <button
                  key={p.id}
                  onClick={() => void startDmFromList(p)}
                  className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left text-xs text-muted transition hover:bg-white/5 hover:text-white"
                >
                  <AvatarBadge user={p} size="xs" showStatus />
                  <span className="truncate">{p.displayName}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Main Chat Pane */}
      <div
        className={`relative flex min-w-0 flex-1 flex-col ${dragActive ? 'ring-2 ring-inset ring-cyan-400' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          if (e.dataTransfer.files?.length) void uploadFiles(e.dataTransfer.files);
        }}
      >
        {!activeConv ? (
          <div className="flex flex-1 items-center justify-center p-8 text-center text-muted">
            Select a conversation or start an encrypted direct message.
          </div>
        ) : (
          <>
            {/* Header */}
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-vybe px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <AvatarBadge
                  user={activeConv.peer}
                  name={activeConv.displayName}
                  color={activeConv.color}
                  size="md"
                  showStatus={activeConv.type === 'dm'}
                  statusOverride={activeConv.peer ? presenceMap[activeConv.peer.id] || activeConv.peer.status : undefined}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-sm font-bold">{activeConv.displayName}</h3>
                    {activeConv.e2eeEnabled ? (
                      <button
                        onClick={() => void handleShowSafetyNumber()}
                        className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
                        title="Verify E2EE safety number"
                      >
                        <ShieldCheck className="h-3 w-3" />
                        {activeConv.peer?.publicKeyJwk ? 'E2EE Verified' : 'E2EE Ready'}
                      </button>
                    ) : (
                      <span className="rounded-full border border-vybe bg-white/5 px-2 py-0.5 text-[10px] text-subtle">
                        {activeConv.type === 'study' ? 'Study Channel' : 'Group Chat'}
                      </span>
                    )}
                  </div>
                  <p className="truncate text-[11px] text-subtle">
                    {activeConv.type === 'dm'
                      ? activeConv.peer?.customStatus || `@${activeConv.peer?.username || 'peer'}`
                      : `${activeConv.members.length} members${activeConv.inviteCode ? ` · Code: ${activeConv.inviteCode}` : ''}`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="relative hidden sm:block">
                  <Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-subtle" />
                  <input
                    value={msgSearch}
                    onChange={(e) => setMsgSearch(e.target.value)}
                    placeholder="Search msgs…"
                    className="vybe-input w-36 rounded-xl py-1 pl-7 pr-2 text-xs"
                  />
                </div>
                <button
                  onClick={() => { setShowPinnedDrawer(!showPinnedDrawer); setShowMediaDrawer(false); }}
                  className={`rounded-xl border border-vybe p-2 text-muted transition hover:text-white ${showPinnedDrawer ? 'bg-accent-soft text-white' : ''}`}
                  title="Pinned messages"
                >
                  <Pin className="h-4 w-4" />
                </button>
                <button
                  onClick={() => { setShowMediaDrawer(!showMediaDrawer); setShowPinnedDrawer(false); }}
                  className={`rounded-xl border border-vybe p-2 text-muted transition hover:text-white ${showMediaDrawer ? 'bg-accent-soft text-white' : ''}`}
                  title="Shared media & files"
                >
                  <ImageIcon className="h-4 w-4" />
                </button>
                <button
                  onClick={() => startCall('audio')}
                  className="rounded-xl border border-vybe p-2 text-muted transition hover:bg-emerald-500/15 hover:text-emerald-300"
                  title="Voice call"
                >
                  <Phone className="h-4 w-4" />
                </button>
                <button
                  onClick={() => startCall('video')}
                  className="rounded-xl border border-vybe p-2 text-muted transition hover:bg-violet-500/15 hover:text-violet-300"
                  title="Video call"
                >
                  <Video className="h-4 w-4" />
                </button>
              </div>
            </header>

            {/* Upload progress */}
            {uploadProgress !== null && (
              <div className="border-b border-vybe bg-cyan-500/10 px-4 py-2 text-xs text-cyan-300">
                <div className="mb-1 flex justify-between">
                  <span>Uploading attachment…</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full bg-cyan-400 transition-all" style={{ width: `${uploadProgress}%` }} />
                </div>
              </div>
            )}

            {/* Pinned / Media drawers */}
            {showPinnedDrawer && (
              <div className="border-b border-vybe bg-white/[0.03] px-4 py-3">
                <p className="mb-2 text-xs font-semibold text-accent">Pinned Messages ({pinnedMessages.length})</p>
                {pinnedMessages.length === 0 ? (
                  <p className="text-xs text-subtle">No pinned messages yet.</p>
                ) : (
                  <div className="max-h-32 space-y-1.5 overflow-y-auto">
                    {pinnedMessages.map((pm) => (
                      <div key={pm.id} className="rounded-xl border border-vybe bg-black/20 p-2 text-xs">
                        <span className="font-semibold">{findMemberName(pm.senderId)}: </span>
                        <span className="text-muted">{pm.decryptedText || pm.content}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {showMediaDrawer && (
              <div className="border-b border-vybe bg-white/[0.03] px-4 py-3">
                <p className="mb-2 text-xs font-semibold text-cyan-400">Shared Media &amp; Docs ({sharedAttachments.length})</p>
                {sharedAttachments.length === 0 ? (
                  <p className="text-xs text-subtle">Drag &amp; drop any file to share here.</p>
                ) : (
                  <div className="flex max-h-28 flex-wrap gap-2 overflow-y-auto">
                    {sharedAttachments.map((att) => (
                      <button
                        key={att.fileId}
                        onClick={() => setPreviewFile(att)}
                        className="flex items-center gap-1.5 rounded-xl border border-vybe bg-black/25 px-2.5 py-1.5 text-xs hover:border-cyan-400/50"
                      >
                        <FileText className="h-3.5 w-3.5 text-cyan-400" />
                        <span className="max-w-[140px] truncate">{att.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Message Feed */}
            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {loadingMsgs ? (
                <div className="flex h-full items-center justify-center text-xs text-muted">Loading conversation…</div>
              ) : messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <div className="mb-3 rounded-2xl border border-vybe bg-accent-soft p-4 text-accent">
                    {activeConv.e2eeEnabled ? <Lock className="h-7 w-7" /> : <Smile className="h-7 w-7" />}
                  </div>
                  <p className="text-sm font-semibold">No messages yet</p>
                  <p className="mt-1 max-w-xs text-xs text-muted">
                    {activeConv.e2eeEnabled
                      ? 'Messages here use ECDH P-256 + AES-256-GCM end-to-end encryption once both peers have keys.'
                      : 'Say hello, drop lecture PDFs, or paste code snippets.'}
                  </p>
                </div>
              ) : (
                messages.map((m) => {
                  const mine = m.senderId === user?.id;
                  const replyTarget = m.replyToId ? messages.find((x) => x.id === m.replyToId) : null;
                  const displayText = m.type === 'e2ee' ? m.decryptedText || '🔒 Decrypting…' : m.content;

                  return (
                    <div key={m.id} className={`group flex items-end gap-2.5 ${mine ? 'flex-row-reverse' : ''}`}>
                      {!mine && <AvatarBadge name={findMemberName(m.senderId)} size="xs" />}
                      <div className={`max-w-[78%] space-y-1 ${mine ? 'items-end flex flex-col' : ''}`}>
                        {!mine && (
                          <span className="px-1 text-[10px] font-medium text-subtle">{findMemberName(m.senderId)}</span>
                        )}
                        <div
                          className={`relative rounded-2xl px-3.5 py-2.5 text-sm shadow-sm ${
                            m.deletedAt
                              ? 'border border-dashed border-vybe bg-transparent italic text-subtle'
                              : mine
                                ? 'rounded-br-md bg-gradient-to-br from-violet-600 to-indigo-600 text-white'
                                : 'glass-card rounded-bl-md'
                          }`}
                        >
                          {m.forwardedFrom && (
                            <p className="mb-1 flex items-center gap-1 text-[10px] opacity-75">
                              <Forward className="h-3 w-3" /> Forwarded from {m.forwardedFrom.senderName}
                            </p>
                          )}
                          {replyTarget && !m.deletedAt && (
                            <div className="mb-1.5 rounded-lg border-l-2 border-cyan-400 bg-black/20 px-2 py-1 text-[11px] opacity-85">
                              <span className="font-semibold">{findMemberName(replyTarget.senderId)}: </span>
                              {(replyTarget.decryptedText || replyTarget.content).slice(0, 60)}
                            </div>
                          )}

                          {m.deletedAt ? (
                            'This message was deleted.'
                          ) : m.type === 'sticker' && m.stickerMeta ? (
                            <div
                              className={`flex flex-col items-center rounded-xl bg-gradient-to-br ${m.stickerMeta.gradient} px-5 py-3 text-white`}
                            >
                              <span className="text-4xl">{m.stickerMeta.emoji}</span>
                              <span className="mt-1 text-xs font-bold">{m.stickerMeta.label}</span>
                            </div>
                          ) : m.type === 'gif' && m.gifUrl ? (
                            <img src={m.gifUrl} alt="GIF" className="max-h-52 rounded-xl object-cover" />
                          ) : m.type === 'code' ? (
                            <div className="min-w-[240px] space-y-1.5">
                              <div className="flex items-center justify-between text-[10px] uppercase tracking-wider opacity-75">
                                <span>{m.codeMeta?.title || 'Code Snippet'}</span>
                                <span>{m.codeMeta?.language || 'code'}</span>
                              </div>
                              <pre className="overflow-x-auto rounded-xl bg-black/45 p-3 font-mono text-xs leading-relaxed text-cyan-200">
                                <code>{m.content}</code>
                              </pre>
                            </div>
                          ) : (
                            <p className="whitespace-pre-wrap break-words leading-relaxed">{displayText}</p>
                          )}

                          {/* Attachments */}
                          {!m.deletedAt && m.attachments?.length > 0 && (
                            <div className="mt-2 space-y-2">
                              {m.attachments.map((att) => {
                                const inlineUrl = authenticatedFileUrl(att.url, true);
                                const dlUrl = authenticatedFileUrl(att.url, false);
                                if (att.category === 'image') {
                                  return (
                                    <button key={att.fileId} onClick={() => setPreviewFile(att)} className="block overflow-hidden rounded-xl">
                                      <img src={inlineUrl} alt={att.name} className="max-h-56 rounded-xl object-cover" />
                                    </button>
                                  );
                                }
                                if (att.category === 'audio' || m.type === 'voice') {
                                  return (
                                    <div key={att.fileId} className="flex items-center gap-2 rounded-xl bg-black/25 p-2">
                                      <audio controls src={inlineUrl} className="h-8 max-w-[220px]" />
                                    </div>
                                  );
                                }
                                if (att.category === 'video') {
                                  return (
                                    <video key={att.fileId} controls src={inlineUrl} className="max-h-56 rounded-xl" />
                                  );
                                }
                                return (
                                  <div
                                    key={att.fileId}
                                    className="flex items-center justify-between gap-3 rounded-xl bg-black/25 px-3 py-2 text-xs"
                                  >
                                    <button onClick={() => setPreviewFile(att)} className="flex min-w-0 items-center gap-2 text-left">
                                      <FileText className="h-4 w-4 shrink-0 text-cyan-300" />
                                      <div className="min-w-0">
                                        <p className="truncate font-semibold">{att.name}</p>
                                        <p className="text-[10px] opacity-75">{formatBytes(att.size)}</p>
                                      </div>
                                    </button>
                                    <a href={dlUrl} download={att.name} className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20">
                                      <Download className="h-3.5 w-3.5" />
                                    </a>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Footer meta */}
                          <div className="mt-1 flex items-center justify-end gap-1.5 text-[10px] opacity-70">
                            {m.type === 'e2ee' && <Lock className="h-2.5 w-2.5 text-emerald-300" />}
                            {m.pinned && <Pin className="h-2.5 w-2.5 text-amber-300" />}
                            {m.editedAt && <span>edited</span>}
                            <span>{format(new Date(m.createdAt), 'HH:mm')}</span>
                            {mine && (m.readBy.length > 1 ? <CheckCheck className="h-3 w-3 text-cyan-300" /> : <Check className="h-3 w-3" />)}
                          </div>
                        </div>

                        {/* Reactions */}
                        {m.reactions?.length > 0 && (
                          <div className="flex flex-wrap gap-1 px-1">
                            {m.reactions.map((r) => {
                              const reacted = r.userIds.includes(user?.id || '');
                              return (
                                <button
                                  key={r.emoji}
                                  onClick={() => void handleReact(m.id, r.emoji)}
                                  className={`rounded-full border px-2 py-0.5 text-[11px] transition ${
                                    reacted ? 'border-violet-400 bg-violet-500/20' : 'border-vybe bg-white/5 hover:bg-white/10'
                                  }`}
                                >
                                  {r.emoji} {r.userIds.length}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Quick hover actions */}
                      {!m.deletedAt && (
                        <div className="flex items-center gap-0.5 rounded-xl border border-vybe bg-slate-950/90 p-1 opacity-0 transition group-hover:opacity-100">
                          {['👍', '🔥', '❤️'].map((e) => (
                            <button
                              key={e}
                              onClick={() => void handleReact(m.id, e)}
                              className="rounded-lg px-1 py-0.5 text-xs hover:bg-white/10"
                            >
                              {e}
                            </button>
                          ))}
                          <button onClick={() => setReplyTo(m)} className="rounded-lg p-1 text-muted hover:text-white" title="Reply">
                            <Reply className="h-3 w-3" />
                          </button>
                          <button onClick={() => void handlePin(m.id)} className="rounded-lg p-1 text-muted hover:text-amber-300" title="Pin">
                            <Pin className="h-3 w-3" />
                          </button>
                          <button onClick={() => setForwardMsg(m)} className="rounded-lg p-1 text-muted hover:text-cyan-300" title="Forward">
                            <Forward className="h-3 w-3" />
                          </button>
                          {mine && m.type === 'text' && (
                            <button
                              onClick={() => { setEditingMsg(m); setText(m.content); }}
                              className="rounded-lg p-1 text-muted hover:text-white"
                              title="Edit"
                            >
                              <Edit3 className="h-3 w-3" />
                            </button>
                          )}
                          {mine && (
                            <button onClick={() => void handleDelete(m.id)} className="rounded-lg p-1 text-muted hover:text-rose-400" title="Delete">
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {/* Typing indicator */}
            {activeTypers.length > 0 && (
              <div className="px-5 pb-1 text-[11px] italic text-cyan-300">
                {activeTypers.join(', ')} {activeTypers.length === 1 ? 'is' : 'are'} typing…
              </div>
            )}

            {/* Reply / Edit Banner */}
            {(replyTo || editingMsg) && (
              <div className="flex items-center justify-between border-t border-vybe bg-white/[0.03] px-4 py-2 text-xs">
                <span className="truncate text-muted">
                  {editingMsg ? 'Editing message: ' : `Replying to ${findMemberName(replyTo!.senderId)}: `}
                  <strong className="text-white">
                    {(editingMsg?.content || replyTo?.decryptedText || replyTo?.content || '').slice(0, 70)}
                  </strong>
                </span>
                <button
                  onClick={() => { setReplyTo(null); setEditingMsg(null); setText(''); }}
                  className="text-subtle hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Popovers */}
            {showEmojiPicker && (
              <div className="border-t border-vybe bg-slate-950/90 px-4 py-2 flex flex-wrap gap-2">
                {QUICK_EMOJIS.concat(['😄', '😍', '🤝', '🎯', '💻', '⚡', '🌟', '💯']).map((em) => (
                  <button
                    key={em}
                    onClick={() => { setText((t) => t + em); setShowEmojiPicker(false); }}
                    className="rounded-lg px-2 py-1 text-lg hover:bg-white/10"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}

            {showStickerPicker && (
              <div className="border-t border-vybe bg-slate-950/95 p-3 space-y-2">
                <div className="flex flex-wrap gap-2">
                  {STICKERS.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => {
                        void sendMessage({ type: 'sticker', content: s.label, stickerMeta: s });
                        setShowStickerPicker(false);
                      }}
                      className={`rounded-xl bg-gradient-to-br ${s.gradient} px-3 py-1.5 text-xs font-bold text-white`}
                    >
                      {s.emoji} {s.label}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2 overflow-x-auto pt-1">
                  {QUICK_GIFS.map((g) => (
                    <button
                      key={g.url}
                      onClick={() => {
                        void sendMessage({ type: 'gif', content: g.label, gifUrl: g.url });
                        setShowStickerPicker(false);
                      }}
                      className="shrink-0 overflow-hidden rounded-xl border border-vybe hover:border-cyan-400"
                    >
                      <img src={g.url} alt={g.label} className="h-14 w-20 object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Composer */}
            <form onSubmit={handleSubmitText} className="flex items-center gap-2 border-t border-vybe p-3">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => e.target.files && void uploadFiles(e.target.files)}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-xl p-2 text-muted transition hover:bg-white/10 hover:text-white"
                title="Attach files"
              >
                <Paperclip className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowCodeModal(true)}
                className="rounded-xl p-2 text-muted transition hover:bg-white/10 hover:text-cyan-300"
                title="Share code snippet"
              >
                <Code2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => { setShowEmojiPicker(!showEmojiPicker); setShowStickerPicker(false); }}
                className="rounded-xl p-2 text-muted transition hover:bg-white/10 hover:text-white"
                title="Emojis"
              >
                <Smile className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => { setShowStickerPicker(!showStickerPicker); setShowEmojiPicker(false); }}
                className="hidden rounded-xl border border-vybe px-2 py-1 text-[10px] font-bold text-muted hover:text-white sm:block"
              >
                GIF
              </button>

              <input
                value={text}
                onChange={(e) => { setText(e.target.value); emitTyping(); }}
                placeholder={
                  activeConv.e2eeEnabled && activeConv.peer?.publicKeyJwk
                    ? 'Send an end-to-end encrypted message…'
                    : `Message ${activeConv.displayName}…`
                }
                className="vybe-input min-w-0 flex-1 rounded-xl px-3.5 py-2.5 text-sm"
              />

              <button
                type="button"
                onClick={() => void toggleVoiceRecording()}
                className={`rounded-xl p-2.5 transition ${
                  recording ? 'animate-pulse bg-rose-500 text-white' : 'bg-white/5 text-muted hover:text-white'
                }`}
                title={recording ? 'Stop & send voice note' : 'Record voice message'}
              >
                {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>

              <button
                type="submit"
                disabled={sending || !text.trim()}
                className="vybe-btn-primary rounded-xl p-2.5 disabled:opacity-40"
                title="Send"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </>
        )}
      </div>

      {/* Code Snippet Modal */}
      {showCodeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="glass-card w-full max-w-lg rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Share Code Snippet</h3>
              <button onClick={() => setShowCodeModal(false)}><X className="h-5 w-5 text-muted" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={codeTitle}
                onChange={(e) => setCodeTitle(e.target.value)}
                placeholder="Snippet title (optional)"
                className="vybe-input rounded-xl px-3 py-2 text-xs"
              />
              <select
                value={codeLang}
                onChange={(e) => setCodeLang(e.target.value)}
                className="vybe-input rounded-xl px-3 py-2 text-xs"
              >
                {['typescript', 'javascript', 'python', 'cpp', 'java', 'sql', 'bash', 'html'].map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>
            <textarea
              rows={8}
              value={codeBody}
              onChange={(e) => setCodeBody(e.target.value)}
              placeholder="Paste your code here…"
              className="vybe-input w-full rounded-xl p-3 font-mono text-xs"
            />
            <button
              onClick={() => {
                if (!codeBody.trim()) return;
                void sendMessage({
                  type: 'code',
                  content: codeBody,
                  codeMeta: { language: codeLang, title: codeTitle || 'Code Snippet' },
                });
                setCodeBody('');
                setCodeTitle('');
                setShowCodeModal(false);
              }}
              className="vybe-btn-primary w-full rounded-xl py-2.5 text-sm font-semibold"
            >
              Send Snippet
            </button>
          </div>
        </div>
      )}

      {/* Safety Number Modal */}
      {safetyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="glass-card w-full max-w-sm rounded-3xl p-6 text-center space-y-3">
            <ShieldCheck className="mx-auto h-10 w-10 text-emerald-400" />
            <h3 className="text-lg font-bold">End-to-End Encryption</h3>
            <p className="text-xs text-muted">
              Protocol: <code className="text-cyan-300">ECDH-P256 + HKDF-SHA256 + AES-256-GCM</code>. Verify this
              safety number matches on your friend’s device:
            </p>
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 py-3 font-mono text-sm font-bold tracking-wider text-emerald-200">
              {safetyModal}
            </div>
            <button onClick={() => setSafetyModal(null)} className="vybe-btn-primary w-full rounded-xl py-2 text-sm font-semibold">
              Done
            </button>
          </div>
        </div>
      )}

      {/* Forward modal */}
      {forwardMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="glass-card w-full max-w-sm rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Forward Message To</h3>
              <button onClick={() => setForwardMsg(null)}><X className="h-4 w-4 text-muted" /></button>
            </div>
            <div className="max-h-60 space-y-1 overflow-y-auto">
              {conversations.map((c) => (
                <button
                  key={c.id}
                  onClick={async () => {
                    await api.post(`/conversations/${c.id}/forward`, { sourceMessageId: forwardMsg.id });
                    toast('Forwarded', `Sent to ${c.displayName}.`, 'success');
                    setForwardMsg(null);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl p-2 text-left text-xs hover:bg-white/10"
                >
                  <AvatarBadge user={c.peer} name={c.displayName} color={c.color} size="xs" />
                  <span className="truncate font-medium">{c.displayName}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Inline File Preview Modal */}
      {previewFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
          <div className="glass-card flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl">
            <div className="flex items-center justify-between border-b border-vybe px-5 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{previewFile.name}</p>
                <p className="text-[11px] text-subtle">{formatBytes(previewFile.size)}</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={authenticatedFileUrl(previewFile.url, false)}
                  download={previewFile.name}
                  className="rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20"
                >
                  Download
                </a>
                <button onClick={() => setPreviewFile(null)} className="rounded-lg p-1 text-muted hover:text-white">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-auto bg-black/40 p-4">
              {previewFile.category === 'image' ? (
                <img src={authenticatedFileUrl(previewFile.url, true)} alt={previewFile.name} className="max-h-[70vh] rounded-xl" />
              ) : previewFile.category === 'pdf' ? (
                <iframe
                  src={authenticatedFileUrl(previewFile.url, true)}
                  title={previewFile.name}
                  className="h-[70vh] w-full rounded-xl bg-white"
                />
              ) : previewFile.category === 'video' ? (
                <video controls src={authenticatedFileUrl(previewFile.url, true)} className="max-h-[70vh] rounded-xl" />
              ) : (
                <div className="text-center text-sm text-muted">
                  <FileText className="mx-auto mb-2 h-10 w-10 text-cyan-400" />
                  Inline preview isn’t available for this format. Use Download above.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
