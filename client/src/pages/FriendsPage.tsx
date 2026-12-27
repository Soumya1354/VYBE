import React, { useEffect, useState } from 'react';
import { Check, MessageCircle, Phone, Search, Settings, UserPlus, Video, X } from 'lucide-react';
import { api } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { useAppStore } from '@/stores/useAppStore';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import type { User } from '@/types';

interface FriendsPageProps {
  onRefreshConversations?: () => Promise<void>;
}

export const FriendsPage: React.FC<FriendsPageProps> = ({ onRefreshConversations }) => {
  const { setActiveConversation, setView, setActiveCall, toast } = useAppStore();
  const [friends, setFriends] = useState<any[]>([]);
  const [incoming, setIncoming] = useState<any[]>([]);
  const [suggestions, setSuggestions] = useState<User[]>([]);
  const [searchResults, setSearchResults] = useState<User[] | null>(null);
  const [q, setQ] = useState('');

  const loadFriends = async () => {
    try {
      const res = await api.get('/friends');
      setFriends(res.data.friends || []);
      setIncoming(res.data.incoming || []);
      setSuggestions(res.data.suggestions || []);
    } catch {
      // Quietly handle
    }
  };

  useEffect(() => {
    void loadFriends();
  }, []);

  const handleSearch = async (val: string) => {
    setQ(val);
    if (!val.trim()) {
      setSearchResults(null);
      return;
    }
    try {
      const res = await api.get('/users', { params: { q: val.trim() } });
      setSearchResults(res.data.users || []);
    } catch {
      // Quietly handle
    }
  };

  const sendRequest = async (userId: string) => {
    try {
      await api.post('/friends/request', { userId });
      toast('Request sent', undefined, 'success');
      void loadFriends();
    } catch (err: any) {
      toast('Could not send', err?.response?.data?.error || 'Try again.', 'error');
    }
  };

  const acceptRequest = async (id: string) => {
    await api.post(`/friends/${id}/accept`);
    toast('Added to contacts', undefined, 'success');
    void loadFriends();
  };

  const removeFriendship = async (id: string) => {
    await api.delete(`/friends/${id}`);
    void loadFriends();
  };

  const openDM = async (peer: User) => {
    try {
      const res = await api.post('/conversations/dm', { userId: peer.id });
      await onRefreshConversations?.();
      setActiveConversation(res.data.conversation.id);
      setView('chat');
    } catch (err: any) {
      toast('Cannot message', err?.response?.data?.error || 'Try again.', 'error');
    }
  };

  const callPeer = (peer: User, mode: 'audio' | 'video') => {
    getSocket()?.emit(
      'call:initiate',
      { targetUserIds: [peer.id], mode, isGroup: false },
      (r: any) => {
        if (r?.ok) setActiveCall(r.call);
      }
    );
  };

  const discoverList = searchResults !== null ? searchResults : suggestions;

  return (
    <div className="mx-auto max-w-2xl pb-8">
      <header className="vybe-header-3d sticky top-0 z-10 flex h-16 items-center justify-between border-b border-vybe bg-header px-4">
        <h1 className="text-xl font-bold text-[var(--vybe-text)]">Contacts</h1>
        <button
          onClick={() => setView('settings')}
          className="rounded-full p-2 text-muted hover:bg-[var(--vybe-hover)] md:hidden"
          title="Settings"
        >
          <Settings className="h-5 w-5" />
        </button>
      </header>

      <div className="p-4 pb-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-subtle" />
          <input
            value={q}
            onChange={(e) => void handleSearch(e.target.value)}
            placeholder="Search people by name or username"
            className="vybe-input w-full rounded-lg py-2 pl-9 pr-3 text-sm"
          />
        </div>
      </div>

      <div className="divide-y divide-[var(--vybe-border)]">
        {/* Incoming Requests */}
        {incoming.length > 0 && (
          <section className="p-4 space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--vybe-accent)]">
              Requests ({incoming.length})
            </h2>
            {incoming.map((req) => (
              <div key={req.friendshipId} className="flex items-center justify-between gap-3 py-1.5">
                <div className="flex min-w-0 items-center gap-3">
                  <AvatarBadge user={req.user} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{req.user.displayName}</p>
                    <p className="truncate text-xs text-subtle">@{req.user.username}</p>
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <button
                    onClick={() => void acceptRequest(req.friendshipId)}
                    className="rounded-full bg-[var(--vybe-accent)] p-2 text-white"
                    title="Accept"
                  >
                    <Check className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => void removeFriendship(req.friendshipId)}
                    className="rounded-full bg-[var(--vybe-input)] p-2 text-muted"
                    title="Decline"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}

        {/* Saved Friends */}
        {searchResults === null && (
          <section className="p-4 space-y-1.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-subtle">
              My Contacts ({friends.length})
            </h2>
            {friends.length === 0 ? (
              <p className="py-3 text-sm text-subtle">
                Add people below to see them in your contacts.
              </p>
            ) : (
              friends.map((f) => (
                <div
                  key={f.friendshipId}
                  className="vybe-row-hover flex items-center justify-between gap-3 rounded-xl px-2 py-2.5"
                >
                  <button
                    onClick={() => void openDM(f.user)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <AvatarBadge user={f.user} size="sm" showStatus />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{f.user.displayName}</p>
                      <p className="truncate text-xs text-subtle">
                        {f.user.customStatus || `@${f.user.username}`}
                      </p>
                    </div>
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      onClick={() => void openDM(f.user)}
                      className="rounded-full p-2 text-[var(--vybe-accent)] hover:bg-accent-soft"
                      title="Message"
                    >
                      <MessageCircle className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => callPeer(f.user, 'audio')}
                      className="rounded-full p-2 text-muted hover:bg-[var(--vybe-hover)]"
                      title="Voice call"
                    >
                      <Phone className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => callPeer(f.user, 'video')}
                      className="rounded-full p-2 text-muted hover:bg-[var(--vybe-hover)]"
                      title="Video call"
                    >
                      <Video className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>
        )}

        {/* People Directory */}
        <section className="p-4 space-y-1.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-subtle">
            {searchResults !== null ? 'Search Results' : 'People on VYBE'}
          </h2>
          {discoverList.length === 0 ? (
            <p className="py-4 text-center text-sm text-subtle">No users found.</p>
          ) : (
            discoverList.map((u) => (
              <div
                key={u.id}
                className="vybe-row-hover flex items-center justify-between gap-3 rounded-xl px-2 py-2.5"
              >
                <button
                  onClick={() => void openDM(u)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <AvatarBadge user={u} size="sm" showStatus />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{u.displayName}</p>
                    <p className="truncate text-xs text-subtle">@{u.username}</p>
                  </div>
                </button>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    onClick={() => void openDM(u)}
                    className="rounded-full bg-[var(--vybe-input)] px-3 py-1.5 text-xs font-medium hover:opacity-90"
                  >
                    Chat
                  </button>
                  <button
                    onClick={() => void sendRequest(u.id)}
                    className="rounded-full bg-accent-soft p-2 text-[var(--vybe-accent)]"
                    title="Add contact"
                  >
                    <UserPlus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
};
