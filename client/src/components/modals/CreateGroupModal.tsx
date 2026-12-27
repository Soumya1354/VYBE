import React, { useState } from 'react';
import { X, Users, BookOpen, Globe, KeyRound } from 'lucide-react';
import { api } from '@/lib/api';
import { useAppStore } from '@/stores/useAppStore';
import type { Conversation, User } from '@/types';

interface Props {
  open: boolean;
  onClose: () => void;
  peers: User[];
  onCreated: (conv: Conversation) => void;
  defaultType?: 'group' | 'study' | 'community';
}

export const CreateGroupModal: React.FC<Props> = ({ open, onClose, peers, onCreated, defaultType = 'group' }) => {
  const [tab, setTab] = useState<'create' | 'join'>('create');
  const [type, setType] = useState<'group' | 'study' | 'community'>(defaultType);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState('Data Structures');
  const [color, setColor] = useState('#7C5CFF');
  const [isPrivate, setIsPrivate] = useState(false);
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
    setLoading(true);
    try {
      const res = await api.post('/conversations/group', {
        type,
        name,
        description,
        subject: type === 'study' ? subject : undefined,
        color,
        isPrivate,
        memberIds: selectedIds,
      });
      toast('Space created!', `${res.data.conversation.name} is ready.`, 'success');
      onCreated(res.data.conversation);
      setName('');
      setDescription('');
      setSelectedIds([]);
      onClose();
    } catch (err: any) {
      toast('Creation failed', err?.response?.data?.error || 'Try again.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.post('/conversations/join', { inviteCode });
      toast('Joined!', `Entered ${res.data.conversation.name}.`, 'success');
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/65 backdrop-blur-sm" onClick={onClose} />
      <div className="glass-card relative z-10 w-full max-w-lg rounded-3xl p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">New Space or Invite</h2>
          <button onClick={onClose} className="rounded-lg p-1 text-muted hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-5 flex rounded-xl border border-vybe bg-black/25 p-1">
          <button
            onClick={() => setTab('create')}
            className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
              tab === 'create' ? 'vybe-btn-primary' : 'text-muted hover:text-white'
            }`}
          >
            Create Group
          </button>
          <button
            onClick={() => setTab('join')}
            className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
              tab === 'join' ? 'vybe-btn-primary' : 'text-muted hover:text-white'
            }`}
          >
            Join with Code
          </button>
        </div>

        {tab === 'create' ? (
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'group', label: 'Group', icon: Users },
                { id: 'study', label: 'Study Room', icon: BookOpen },
                { id: 'community', label: 'Community', icon: Globe },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setType(t.id as any)}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-xs font-medium transition ${
                    type === t.id ? 'border-violet-400 bg-violet-500/15 text-white' : 'border-vybe text-muted hover:text-white'
                  }`}
                >
                  <t.icon className="h-4 w-4" />
                  {t.label}
                </button>
              ))}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={type === 'study' ? 'Finals Sprint Squad' : 'Hackathon Team'}
                className="vybe-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>

            {type === 'study' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Subject</label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="vybe-input w-full rounded-xl px-3 py-2 text-sm"
                >
                  {['Data Structures', 'DBMS', 'Operating Systems', 'Computer Networks', 'Mathematics', 'Programming'].map(
                    (s) => (
                      <option key={s} value={s}>{s}</option>
                    )
                  )}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Description</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is this group about?"
                className="vybe-input w-full resize-none rounded-xl px-3 py-2 text-sm"
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-1.5">
                {['#7C5CFF', '#22D3EE', '#10B981', '#F43F5E', '#F59E0B'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`h-6 w-6 rounded-full border-2 transition ${color === c ? 'border-white scale-110' : 'border-transparent'}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <label className="flex items-center gap-2 text-xs text-muted">
                <input
                  type="checkbox"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="accent-violet-500"
                />
                Private (invite only)
              </label>
            </div>

            {peers.length > 0 && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted">Invite Peers</label>
                <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                  {peers.map((p) => {
                    const active = selectedIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => toggleMember(p.id)}
                        className={`rounded-full border px-2.5 py-1 text-xs transition ${
                          active ? 'border-violet-400 bg-violet-500/20 text-white' : 'border-vybe text-muted hover:text-white'
                        }`}
                      >
                        {p.displayName}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <button disabled={loading} className="vybe-btn-primary w-full rounded-xl py-2.5 text-sm font-semibold">
              {loading ? 'Creating…' : 'Create Space'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleJoin} className="space-y-4">
            <div className="flex items-center gap-2 rounded-xl border border-vybe bg-white/5 p-3 text-xs text-muted">
              <KeyRound className="h-4 w-4 text-accent" />
              Enter a 6-character invite code shared by a group admin (e.g. <code className="text-white">VYBEHQ</code>).
            </div>
            <input
              required
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              placeholder="INVITE CODE"
              className="vybe-input w-full rounded-xl px-4 py-3 text-center font-mono text-lg tracking-widest uppercase"
            />
            <button disabled={loading} className="vybe-btn-primary w-full rounded-xl py-2.5 text-sm font-semibold">
              {loading ? 'Joining…' : 'Join Space'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
