import React, { useEffect, useState } from 'react';
import { Copy, Crown, Mail, Phone, Shield, Trash2, Users, X } from 'lucide-react';
import { format } from 'date-fns';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/useAuthStore';
import { useAppStore } from '@/stores/useAppStore';
import { AvatarBadge } from '@/components/ui/AvatarBadge';

interface MemberInfo {
  id: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  avatarConfig?: any;
  status: string;
  role: 'owner' | 'admin' | 'member';
  joinedAt: string;
  email?: string;
  phone?: string | null;
}

interface Props {
  conversationId: string;
  open: boolean;
  onClose: () => void;
  onUpdated?: () => void;
}

export const GroupInfoModal: React.FC<Props> = ({ conversationId, open, onClose, onUpdated }) => {
  const { user } = useAuthStore();
  const { toast } = useAppStore();
  const [loading, setLoading] = useState(true);
  const [info, setInfo] = useState<{
    name: string;
    inviteCode?: string;
    totalMembers: number;
    isAdmin: boolean;
    myRole: string;
    members: MemberInfo[];
  } | null>(null);

  const loadInfo = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/conversations/${conversationId}/members`);
      setInfo(res.data);
    } catch {
      toast('Could not load group details', undefined, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) void loadInfo();
  }, [open, conversationId]);

  if (!open) return null;

  const removeMember = async (member: MemberInfo) => {
    try {
      await api.delete(`/conversations/${conversationId}/members/${member.id}`);
      toast('Member removed', member.displayName, 'info');
      await loadInfo();
      onUpdated?.();
    } catch (err: any) {
      toast('Cannot remove', err?.response?.data?.error || 'Try again.', 'error');
    }
  };

  const toggleAdmin = async (member: MemberInfo) => {
    const nextRole = member.role === 'admin' ? 'member' : 'admin';
    try {
      await api.post(`/conversations/${conversationId}/members/${member.id}/role`, {
        role: nextRole,
      });
      toast('Role updated', `${member.displayName} is now ${nextRole}.`, 'success');
      await loadInfo();
    } catch (err: any) {
      toast('Failed', err?.response?.data?.error || 'Only owner can change roles.', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-vybe bg-panel shadow-2xl"
      >
        <div className="flex items-center justify-between bg-header px-4 py-3">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[var(--vybe-accent)]" />
            <h2 className="text-base font-semibold">Group Info &amp; Members</h2>
          </div>
          <button onClick={onClose} className="p-1 text-muted">
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading || !info ? (
          <div className="p-8 text-center text-sm text-subtle">Loading group details…</div>
        ) : (
          <div className="flex-1 overflow-y-auto">
            {/* Summary banner */}
            <div className="space-y-3 border-b border-vybe p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-[var(--vybe-text)]">{info.name}</h3>
                  <p className="text-xs text-subtle">
                    <strong className="text-[var(--vybe-accent)]">{info.totalMembers}</strong> member
                    {info.totalMembers === 1 ? '' : 's'} joined
                  </p>
                </div>
                {info.isAdmin && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-3 py-1 text-[11px] font-semibold text-[var(--vybe-accent)]">
                    <Shield className="h-3.5 w-3.5" /> Group Admin
                  </span>
                )}
              </div>

              {info.inviteCode && (
                <div className="flex items-center justify-between rounded-xl bg-[var(--vybe-input)] px-3 py-2">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-subtle">Invite Code</p>
                    <p className="font-mono text-sm font-bold tracking-widest">{info.inviteCode}</p>
                  </div>
                  <button
                    onClick={() => {
                      void navigator.clipboard.writeText(info.inviteCode!);
                      toast('Invite code copied!', info.inviteCode, 'success');
                    }}
                    className="vybe-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </button>
                </div>
              )}

              {info.isAdmin && (
                <p className="rounded-lg bg-accent-soft/60 px-3 py-2 text-[11px] text-muted">
                  As <strong>Group Admin</strong>, you can view all joined members’ names, emails, phone numbers, and manage membership.
                </p>
              )}
            </div>

            {/* Member List */}
            <div className="divide-y divide-[var(--vybe-border)] p-2">
              {info.members.map((m) => (
                <div key={m.id} className="flex items-start justify-between gap-3 rounded-xl px-2.5 py-2.5">
                  <div className="flex min-w-0 items-start gap-3">
                    <AvatarBadge user={m as any} name={m.displayName} size="sm" showStatus />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-[var(--vybe-text)]">
                          {m.displayName} {m.id === user?.id && '(You)'}
                        </p>
                        {m.role === 'owner' && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                            <Crown className="h-2.5 w-2.5" /> Owner
                          </span>
                        )}
                        {m.role === 'admin' && (
                          <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-[var(--vybe-accent)]">
                            Admin
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-subtle">
                        @{m.username} · joined {format(new Date(m.joinedAt), 'dd MMM yyyy')}
                      </p>
                      {info.isAdmin && (m.email || m.phone) && (
                        <div className="mt-1 space-y-0.5 text-[11px] text-muted">
                          {m.email && (
                            <p className="flex items-center gap-1 truncate">
                              <Mail className="h-3 w-3 shrink-0 text-[var(--vybe-accent)]" />
                              <span className="truncate">{m.email}</span>
                            </p>
                          )}
                          {m.phone && (
                            <p className="flex items-center gap-1">
                              <Phone className="h-3 w-3 shrink-0 text-[var(--vybe-accent)]" />
                              <span>{m.phone}</span>
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {info.isAdmin && m.id !== user?.id && m.role !== 'owner' && (
                    <div className="flex shrink-0 items-center gap-1">
                      {info.myRole === 'owner' && (
                        <button
                          onClick={() => void toggleAdmin(m)}
                          className="rounded-lg bg-[var(--vybe-input)] px-2 py-1 text-[10px] font-medium text-muted hover:text-[var(--vybe-text)]"
                          title={m.role === 'admin' ? 'Remove admin' : 'Make admin'}
                        >
                          {m.role === 'admin' ? 'Demote' : 'Admin'}
                        </button>
                      )}
                      <button
                        onClick={() => void removeMember(m)}
                        className="rounded-lg p-1.5 text-subtle hover:bg-[#f15c6d]/15 hover:text-[#f15c6d]"
                        title="Remove member"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
