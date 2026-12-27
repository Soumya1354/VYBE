import React, { useState } from 'react';
import { X } from 'lucide-react';
import { api } from '@/lib/api';
import { useAppStore } from '@/stores/useAppStore';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import type { Conversation, User } from '@/types';

interface Props {
  open: boolean;
  onClose: () => void;
  peers: User[];
  onCreated: (conv: Conversation) => void;
}

export const CreateGroupModal: React.FC<Props> = ({ open, onClose, peers, onCreated }) => {
  const [tab, setTab] = useState<'create' | 'join'>('create');
  const [name, setName] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [inviteCode, setInviteCode] = useState('');
  const [loading, setLoading] = useState(false);
  const { toast } = useAppStore();

  if (!open) return null;

  const toggleMember = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    try {
      const res = await api.post('/conversations/group', {
        type: 'group',
        name: name.trim(),
        description: '',
        color: '#00a884',
        isPrivate: false,
        memberIds: selectedIds,
      });
      toast('Group created', res.data.conversation.name, 'success');
      onCreated(res.data.conversation);
      setName('');
      setSelectedIds([]);
      onClose();
    } catch (err: any) {
      toast('Could not create group', err?.response?.data?.error || 'Try again.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.post('/conversations/join', { inviteCode: inviteCode.trim() });
      toast('Joined group', res.data.conversation.name, 'success');
      onCreated(res.data.conversation);
      setInviteCode('');
      onClose();
    } catch (err: any) {
      toast('Invalid code', err?.response?.data?.error || 'Check the invite code.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm overflow-hidden rounded-2xl border border-vybe bg-panel shadow-2xl"
      >
        <div className="flex items-center justify-between bg-header px-4 py-3">
          <h2 className="text-base font-semibold">New Group</h2>
          <button onClick={onClose} className="p-1 text-muted">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4">
          <div className="mb-4 grid grid-cols-2 rounded-xl bg-[var(--vybe-input)] p-1">
            <button
              type="button"
              onClick={() => setTab('create')}
              className={`rounded-lg py-1.5 text-xs font-medium transition ${
                tab === 'create' ? 'bg-[var(--vybe-accent)] text-white' : 'text-muted'
              }`}
            >
              Create Group
            </button>
            <button
              type="button"
              onClick={() => setTab('join')}
              className={`rounded-lg py-1.5 text-xs font-medium transition ${
                tab === 'join' ? 'bg-[var(--vybe-accent)] text-white' : 'text-muted'
              }`}
            >
              Join with Code
            </button>
          </div>

          {tab === 'create' ? (
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Group name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Friends, Family, Team…"
                  className="vybe-input w-full rounded-xl px-3 py-2.5 text-sm"
                />
              </div>

              {peers.length > 0 && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-muted">
                    Add members ({selectedIds.length} selected)
                  </label>
                  <div className="max-h-44 space-y-1 overflow-y-auto">
                    {peers.map((p) => {
                      const active = selectedIds.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => toggleMember(p.id)}
                          className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-sm transition ${
                            active ? 'bg-accent-soft text-[var(--vybe-accent)]' : 'vybe-row-hover'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <AvatarBadge user={p} size="xs" />
                            <span className="truncate">{p.displayName}</span>
                          </div>
                          <span
                            className={`h-4 w-4 rounded-full border-2 ${
                              active
                                ? 'border-[var(--vybe-accent)] bg-[var(--vybe-accent)]'
                                : 'border-[var(--vybe-text-subtle)]'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                disabled={loading}
                type="submit"
                className="vybe-btn-primary w-full rounded-xl py-2.5 text-sm disabled:opacity-50"
              >
                {loading ? 'Creating…' : 'Create Group'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleJoin} className="space-y-4">
              <p className="text-xs text-subtle">
                Enter the 6-character group invite code shared with you.
              </p>
              <input
                required
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="INVITE CODE"
                className="vybe-input w-full rounded-xl px-4 py-3 text-center font-mono text-lg uppercase tracking-widest"
              />
              <button
                disabled={loading}
                type="submit"
                className="vybe-btn-primary w-full rounded-xl py-2.5 text-sm disabled:opacity-50"
              >
                {loading ? 'Joining…' : 'Join Group'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
