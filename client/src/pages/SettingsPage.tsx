import React, { useEffect, useState } from 'react';
import {
  Bell,
  Download,
  KeyRound,
  Lock,
  LogOut,
  MailCheck,
  Palette,
  Shield,
  Trash2,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/useAuthStore';
import { useAppStore } from '@/stores/useAppStore';
import type { AccentColor, ThemeMode, User } from '@/types';

export const SettingsPage: React.FC = () => {
  const { user, updateUser, applyAppearance, logout, devVerificationToken } = useAuthStore();
  const { toast } = useAppStore();
  const [tab, setTab] = useState<'privacy' | 'appearance' | 'notifications' | 'security'>('privacy');
  const [sessions, setSessions] = useState<any[]>([]);
  const [loginHistory, setLoginHistory] = useState<any[]>([]);
  const [blocked, setBlocked] = useState<User[]>([]);
  const [verifyToken, setVerifyToken] = useState(devVerificationToken || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deletePassword, setDeletePassword] = useState('');

  const loadSecurity = async () => {
    const [s, l, b] = await Promise.all([
      api.get('/auth/sessions'),
      api.get('/auth/login-history'),
      api.get('/users/blocked'),
    ]);
    setSessions(s.data.sessions || []);
    setLoginHistory(l.data.history || []);
    setBlocked(b.data.blocked || []);
  };

  useEffect(() => {
    if (tab === 'security') void loadSecurity();
  }, [tab]);

  if (!user) return null;

  const patchPrivacy = async (patch: Partial<typeof user.privacy>) => {
    const res = await api.patch('/users/me', { privacy: patch });
    updateUser(res.data.user);
    toast('Privacy updated', undefined, 'success');
  };

  const patchNotifications = async (patch: Partial<typeof user.notifications>) => {
    const res = await api.patch('/users/me', { notifications: patch });
    updateUser(res.data.user);
    toast('Notification preferences saved', undefined, 'success');
  };

  const setAppearance = async (theme: ThemeMode, accent: AccentColor) => {
    applyAppearance(theme, accent);
    const res = await api.patch('/users/me', { theme, accentColor: accent });
    updateUser(res.data.user);
  };

  const handleExport = async () => {
    const res = await api.get('/auth/export-data', { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vybe-export-${user.username}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Data exported', 'Downloaded your complete JSON archive.', 'success');
  };

  const handleVerifyEmail = async () => {
    try {
      const res = await api.post('/auth/verify-email', { token: verifyToken });
      updateUser(res.data.user);
      toast('Email verified!', undefined, 'success');
    } catch (err: any) {
      toast('Verification failed', err?.response?.data?.error || 'Invalid token.', 'error');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      toast('Password updated', 'Other active sessions were revoked.', 'success');
      void loadSecurity();
    } catch (err: any) {
      toast('Update failed', err?.response?.data?.error || 'Check current password.', 'error');
    }
  };

  const handleDeleteAccount = async () => {
    if (!deletePassword) {
      toast('Enter password', 'Password is required to delete your account.', 'warning');
      return;
    }
    try {
      await api.delete('/auth/account', { data: { password: deletePassword } });
      await logout();
      toast('Account deleted', undefined, 'info');
    } catch (err: any) {
      toast('Deletion failed', err?.response?.data?.error || 'Wrong password.', 'error');
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Privacy, Security &amp; Preferences</h1>
        <p className="text-xs text-muted">
          You own your data, encryption keys, sessions, and communication boundaries.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'privacy', label: 'Privacy', icon: Shield },
          { id: 'appearance', label: 'Appearance', icon: Palette },
          { id: 'notifications', label: 'Notifications', icon: Bell },
          { id: 'security', label: 'Security & Data', icon: Lock },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as any)}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition ${
              tab === t.id ? 'border-violet-400 bg-accent-soft text-white' : 'border-vybe text-muted hover:text-white'
            }`}
          >
            <t.icon className="h-3.5 w-3.5" /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'privacy' && (
        <div className="glass-card rounded-3xl p-6 space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-muted">Profile Visibility</label>
              <select
                value={user.privacy.profileVisibility}
                onChange={(e) => void patchPrivacy({ profileVisibility: e.target.value as any })}
                className="vybe-input w-full rounded-xl px-3 py-2.5 text-xs"
              >
                <option value="public">Public</option>
                <option value="friends">Friends Only</option>
                <option value="private">Private</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-muted">Who Can Message You</label>
              <select
                value={user.privacy.whoCanMessage}
                onChange={(e) => void patchPrivacy({ whoCanMessage: e.target.value as any })}
                className="vybe-input w-full rounded-xl px-3 py-2.5 text-xs"
              >
                <option value="everyone">Everyone</option>
                <option value="friends">Friends Only</option>
                <option value="nobody">Nobody</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-muted">Who Can Call You</label>
              <select
                value={user.privacy.whoCanCall}
                onChange={(e) => void patchPrivacy({ whoCanCall: e.target.value as any })}
                className="vybe-input w-full rounded-xl px-3 py-2.5 text-xs"
              >
                <option value="everyone">Everyone</option>
                <option value="friends">Friends Only</option>
                <option value="nobody">Nobody</option>
              </select>
            </div>
          </div>

          <div className="space-y-3 border-t border-vybe pt-4">
            {[
              { key: 'showOnlineStatus', label: 'Show online presence status to peers' },
              { key: 'showReadReceipts', label: 'Send read receipts in conversations' },
              { key: 'showActivity', label: 'Show study & gaming activity' },
            ].map((item) => (
              <label key={item.key} className="flex items-center justify-between rounded-xl bg-white/[0.03] px-4 py-3 text-sm">
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={(user.privacy as any)[item.key]}
                  onChange={(e) => void patchPrivacy({ [item.key]: e.target.checked })}
                  className="h-4 w-4 accent-violet-500"
                />
              </label>
            ))}
          </div>
        </div>
      )}

      {tab === 'appearance' && (
        <div className="glass-card rounded-3xl p-6 space-y-6">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-subtle">Theme Mode</p>
            <div className="flex gap-3">
              {(['dark', 'light'] as ThemeMode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => void setAppearance(m, user.accentColor)}
                  className={`flex-1 rounded-2xl border py-4 text-sm font-bold capitalize transition ${
                    user.theme === m ? 'border-violet-400 bg-accent-soft text-white' : 'border-vybe text-muted hover:text-white'
                  }`}
                >
                  {m === 'dark' ? 'Obsidian Dark (Default)' : 'Clean Light'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-subtle">Accent Palette</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {([
                { id: 'violet', color: '#C6F135', label: 'Signal Lime' },
                { id: 'cyan', color: '#4EF2C2', label: 'Ice Mint' },
                { id: 'emerald', color: '#34D399', label: 'Emerald' },
                { id: 'rose', color: '#FF5D3A', label: 'Solar Coral' },
                { id: 'amber', color: '#FFB547', label: 'Amber' },
              ] as const).map((a) => (
                <button
                  key={a.id}
                  onClick={() => void setAppearance(user.theme, a.id)}
                  className={`flex items-center gap-2 rounded-2xl border px-3 py-3 text-xs font-semibold transition ${
                    user.accentColor === a.id ? 'border-white bg-white/10' : 'border-vybe text-muted hover:text-white'
                  }`}
                >
                  <span className="h-4 w-4 rounded-full" style={{ backgroundColor: a.color }} />
                  {a.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'notifications' && (
        <div className="glass-card rounded-3xl p-6 space-y-2.5">
          {[
            { key: 'messages', label: 'New direct & group messages' },
            { key: 'friendRequests', label: 'Friend requests & acceptances' },
            { key: 'calls', label: 'Incoming & missed audio/video calls' },
            { key: 'groups', label: 'Group & study room invitations' },
            { key: 'files', label: 'New file uploads & shared notes' },
            { key: 'games', label: 'Multiplayer game invitations' },
            { key: 'mentions', label: '@mentions and message replies' },
            { key: 'soundEnabled', label: 'Play subtle notification sounds' },
          ].map((item) => (
            <label key={item.key} className="flex items-center justify-between rounded-xl bg-white/[0.03] px-4 py-3 text-sm">
              <span>{item.label}</span>
              <input
                type="checkbox"
                checked={(user.notifications as any)[item.key]}
                onChange={(e) => void patchNotifications({ [item.key]: e.target.checked })}
                className="h-4 w-4 accent-violet-500"
              />
            </label>
          ))}
        </div>
      )}

      {tab === 'security' && (
        <div className="space-y-5">
          {/* Email verification */}
          <div className="glass-card rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold">
                <MailCheck className="h-4 w-4 text-emerald-400" /> Email Verification
              </h3>
              <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${user.emailVerified ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
                {user.emailVerified ? 'Verified' : 'Pending'}
              </span>
            </div>
            {!user.emailVerified && (
              <div className="flex flex-wrap gap-2">
                <input
                  value={verifyToken}
                  onChange={(e) => setVerifyToken(e.target.value)}
                  placeholder="Paste verification token"
                  className="vybe-input flex-1 rounded-xl px-3 py-2 font-mono text-xs"
                />
                <button onClick={() => void handleVerifyEmail()} className="vybe-btn-primary rounded-xl px-4 py-2 text-xs font-semibold">
                  Verify
                </button>
              </div>
            )}
          </div>

          {/* Password change */}
          <form onSubmit={handleChangePassword} className="glass-card rounded-3xl p-5 space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <KeyRound className="h-4 w-4 text-accent" /> Change Password
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input required type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="Current password" className="vybe-input rounded-xl px-3 py-2 text-xs" />
              <input required type="password" minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password (8+ chars)" className="vybe-input rounded-xl px-3 py-2 text-xs" />
            </div>
            <button className="vybe-btn-primary rounded-xl px-5 py-2 text-xs font-semibold">Update Password</button>
          </form>

          {/* Active sessions & Login History */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="glass-card rounded-3xl p-5 space-y-3">
              <h3 className="text-sm font-bold">Active Sessions ({sessions.length})</h3>
              <div className="space-y-2">
                {sessions.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.03] p-3 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{s.current ? 'This Device (Current)' : s.userAgent.slice(0, 40)}</p>
                      <p className="text-[10px] text-subtle">{s.ip} · {formatDistanceToNow(new Date(s.lastUsedAt), { addSuffix: true })}</p>
                    </div>
                    {!s.current && (
                      <button
                        onClick={async () => {
                          await api.delete(`/auth/sessions/${s.id}`);
                          void loadSecurity();
                        }}
                        className="rounded-lg bg-rose-500/15 p-1.5 text-rose-300 hover:bg-rose-500/25"
                        title="Revoke session"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-card rounded-3xl p-5 space-y-3">
              <h3 className="text-sm font-bold">Login History</h3>
              <div className="max-h-56 space-y-1.5 overflow-y-auto">
                {loginHistory.map((h) => (
                  <div key={h.id} className="flex items-center justify-between rounded-xl bg-white/[0.02] px-3 py-2 text-xs">
                    <span className={h.success ? 'text-emerald-300' : 'text-rose-300'}>
                      {h.success ? '✓ Sign in' : '✕ Failed attempt'} · {h.ip}
                    </span>
                    <span className="text-[10px] text-subtle">{formatDistanceToNow(new Date(h.timestamp), { addSuffix: true })}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Blocked users */}
          {blocked.length > 0 && (
            <div className="glass-card rounded-3xl p-5 space-y-2">
              <h3 className="text-sm font-bold">Blocked Users ({blocked.length})</h3>
              {blocked.map((b) => (
                <div key={b.id} className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3 py-2 text-xs">
                  <span>{b.displayName} (@{b.username})</span>
                  <button
                    onClick={async () => {
                      await api.delete(`/users/${b.id}/block`);
                      void loadSecurity();
                    }}
                    className="text-cyan-300 hover:underline"
                  >
                    Unblock
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Export & Delete */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="glass-card rounded-3xl p-5 space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-bold">
                <Download className="h-4 w-4 text-cyan-400" /> Export My Data
              </h3>
              <p className="text-xs text-muted">Download a portable JSON archive of your profile, messages, files, calls &amp; history.</p>
              <button onClick={() => void handleExport()} className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20">
                Download JSON Archive
              </button>
            </div>

            <div className="glass-card rounded-3xl border border-rose-500/25 p-5 space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-bold text-rose-300">
                <Trash2 className="h-4 w-4" /> Danger Zone: Delete Account
              </h3>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="Confirm password"
                  className="vybe-input flex-1 rounded-xl px-3 py-2 text-xs"
                />
                <button onClick={() => void handleDeleteAccount()} className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-400">
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
