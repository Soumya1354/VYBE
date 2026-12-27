import React, { useEffect, useState } from 'react';
import { Ban, Check, Flag, MessageSquare, Search, UserMinus, UserPlus, Video, X } from 'lucide-react';
import { api } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { useAppStore } from '@/stores/useAppStore';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import type { User } from '@/types';

export const FriendsPage: React.FC = () => {
  const { setActiveConversation, setView, setActiveCall, toast } = useAppStore();
  const [tab, setTab] = useState<'friends' | 'requests' | 'discover'>('friends');
  const [friends, setFriends] = useState<any[]>([]);
  const [incoming, setIncoming] = useState<any[]>([]);
  const [outgoing, setOutgoing] = useState<any[]>([]);
  const [suggestions, setSuggestions] = useState<User[]>([]);
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [q, setQ] = useState('');
  const [reportTarget, setReportTarget] = useState<User | null>(null);
  const [reportReason, setReportReason] = useState('Harassment or spam');

  const loadFriends = async () => {
    const res = await api.get('/friends');
    setFriends(res.data.friends || []);
    setIncoming(res.data.incoming || []);
    setOutgoing(res.data.outgoing || []);
    setSuggestions(res.data.suggestions || []);
  };

  useEffect(() => {
    void loadFriends();
  }, []);

  const handleSearch = async () => {
    const res = await api.get('/users', { params: { q } });
    setSearchResults(res.data.users || []);
    setTab('discover');
  };

  const sendRequest = async (userId: string) => {
    try {
      await api.post('/friends/request', { userId });
      toast('Friend request sent!', undefined, 'success');
      void loadFriends();
    } catch (err: any) {
      toast('Request failed', err?.response?.data?.error || 'Try again.', 'error');
    }
  };

  const acceptRequest = async (id: string) => {
    await api.post(`/friends/${id}/accept`);
    toast('Friend added!', undefined, 'success');
    void loadFriends();
  };

  const removeFriendship = async (id: string) => {
    await api.delete(`/friends/${id}`);
    toast('Updated friend list', undefined, 'info');
    void loadFriends();
  };

  const openDM = async (peer: User) => {
    try {
      const res = await api.post('/conversations/dm', { userId: peer.id });
      setActiveConversation(res.data.conversation.id);
      setView('chat');
    } catch (err: any) {
      toast('Blocked', err?.response?.data?.error || 'Cannot message user.', 'error');
    }
  };

  const blockUser = async (peer: User) => {
    await api.post(`/users/${peer.id}/block`);
    toast('User blocked', `${peer.displayName} can no longer message or call you.`, 'info');
    void loadFriends();
  };

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    await api.post(`/users/${reportTarget.id}/report`, { reason: reportReason });
    toast('Report submitted', 'Our safety team will review it.', 'success');
    setReportTarget(null);
  };

  const listToDiscover = q.trim() ? searchResults : suggestions;

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Friends &amp; People</h1>
          <p className="text-xs text-muted">Connect with classmates, manage requests, and control privacy boundaries.</p>
        </div>
        <div className="flex gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-subtle" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleSearch()}
              placeholder="Search username…"
              className="vybe-input rounded-xl py-2 pl-9 pr-3 text-xs"
            />
          </div>
          <button onClick={() => void handleSearch()} className="vybe-btn-primary rounded-xl px-4 py-2 text-xs font-semibold">
            Find
          </button>
        </div>
      </div>

      <div className="flex gap-2">
        {[
          { id: 'friends', label: `Friends (${friends.length})` },
          { id: 'requests', label: `Requests (${incoming.length + outgoing.length})` },
          { id: 'discover', label: 'Discover Peers' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as any)}
            className={`rounded-xl border px-4 py-2 text-xs font-semibold transition ${
              tab === t.id ? 'border-violet-400 bg-accent-soft text-white' : 'border-vybe text-muted hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'friends' && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {friends.length === 0 ? (
            <div className="glass-card col-span-full rounded-3xl p-10 text-center text-sm text-muted">
              No friends added yet. Visit <strong>Discover Peers</strong> to connect!
            </div>
          ) : (
            friends.map((f) => (
              <div key={f.friendshipId} className="glass-card flex items-center justify-between gap-3 rounded-2xl p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <AvatarBadge user={f.user} size="md" showStatus />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">{f.user.displayName}</p>
                    <p className="truncate text-[11px] text-subtle">@{f.user.username} · {f.user.customStatus || f.user.status}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => void openDM(f.user)} className="rounded-lg p-2 text-muted hover:bg-white/10 hover:text-white" title="Message">
                    <MessageSquare className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => {
                      getSocket()?.emit('call:initiate', { targetUserIds: [f.user.id], mode: 'video', isGroup: false }, (r: any) => {
                        if (r?.ok) setActiveCall(r.call);
                      });
                    }}
                    className="rounded-lg p-2 text-muted hover:bg-emerald-500/15 hover:text-emerald-300"
                    title="Call"
                  >
                    <Video className="h-4 w-4" />
                  </button>
                  <button onClick={() => setReportTarget(f.user)} className="rounded-lg p-2 text-muted hover:text-amber-300" title="Report">
                    <Flag className="h-4 w-4" />
                  </button>
                  <button onClick={() => void blockUser(f.user)} className="rounded-lg p-2 text-muted hover:text-rose-400" title="Block">
                    <Ban className="h-4 w-4" />
                  </button>
                  <button onClick={() => void removeFriendship(f.friendshipId)} className="rounded-lg p-2 text-muted hover:text-rose-300" title="Remove">
                    <UserMinus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'requests' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="glass-card rounded-3xl p-5 space-y-3">
            <h3 className="text-sm font-bold">Incoming ({incoming.length})</h3>
            {incoming.length === 0 ? (
              <p className="text-xs text-subtle">No incoming requests.</p>
            ) : (
              incoming.map((req) => (
                <div key={req.friendshipId} className="flex items-center justify-between rounded-2xl bg-white/[0.03] p-3">
                  <div className="flex items-center gap-2.5">
                    <AvatarBadge user={req.user} size="sm" />
                    <div>
                      <p className="text-xs font-bold">{req.user.displayName}</p>
                      <p className="text-[10px] text-subtle">@{req.user.username}</p>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button onClick={() => void acceptRequest(req.friendshipId)} className="rounded-lg bg-emerald-500/20 p-1.5 text-emerald-300 hover:bg-emerald-500/30">
                      <Check className="h-4 w-4" />
                    </button>
                    <button onClick={() => void removeFriendship(req.friendshipId)} className="rounded-lg bg-rose-500/20 p-1.5 text-rose-300 hover:bg-rose-500/30">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="glass-card rounded-3xl p-5 space-y-3">
            <h3 className="text-sm font-bold">Sent ({outgoing.length})</h3>
            {outgoing.length === 0 ? (
              <p className="text-xs text-subtle">No pending outgoing requests.</p>
            ) : (
              outgoing.map((req) => (
                <div key={req.friendshipId} className="flex items-center justify-between rounded-2xl bg-white/[0.03] p-3">
                  <div className="flex items-center gap-2.5">
                    <AvatarBadge user={req.user} size="sm" />
                    <div>
                      <p className="text-xs font-bold">{req.user.displayName}</p>
                      <p className="text-[10px] text-subtle">Pending…</p>
                    </div>
                  </div>
                  <button onClick={() => void removeFriendship(req.friendshipId)} className="text-xs text-subtle hover:text-rose-300">
                    Cancel
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'discover' && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {listToDiscover.length === 0 ? (
            <div className="glass-card col-span-full rounded-3xl p-10 text-center text-sm text-muted">
              No users found matching your query.
            </div>
          ) : (
            listToDiscover.map((u) => (
              <div key={u.id} className="glass-card flex flex-col justify-between gap-3 rounded-2xl p-4">
                <div className="flex items-center gap-3">
                  <AvatarBadge user={u} size="md" showStatus />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">{u.displayName}</p>
                    <p className="truncate text-[11px] text-subtle">@{u.username}</p>
                  </div>
                </div>
                <p className="line-clamp-2 text-xs text-muted">{u.bio}</p>
                <div className="flex gap-2">
                  <button onClick={() => void sendRequest(u.id)} className="vybe-btn-primary flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold">
                    <UserPlus className="h-3.5 w-3.5" /> Add Friend
                  </button>
                  <button onClick={() => void openDM(u)} className="rounded-xl border border-vybe px-3 py-2 text-xs hover:bg-white/10">
                    DM
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {reportTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <form onSubmit={submitReport} className="glass-card w-full max-w-sm rounded-3xl p-6 space-y-4">
            <h3 className="text-base font-bold">Report {reportTarget.displayName}</h3>
            <select value={reportReason} onChange={(e) => setReportReason(e.target.value)} className="vybe-input w-full rounded-xl px-3 py-2 text-xs">
              <option>Harassment or spam</option>
              <option>Inappropriate content</option>
              <option>Impersonation</option>
              <option>Safety concern</option>
            </select>
            <div className="flex gap-2">
              <button type="button" onClick={() => setReportTarget(null)} className="flex-1 rounded-xl border border-vybe py-2 text-xs">Cancel</button>
              <button type="submit" className="flex-1 rounded-xl bg-rose-500 py-2 text-xs font-semibold text-white">Submit Report</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
