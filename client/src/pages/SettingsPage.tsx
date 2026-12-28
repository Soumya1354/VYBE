import React, { useState } from 'react';
import { Check, Download, LogOut, Moon, Palette, Sun } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/useAuthStore';
import { useAppStore } from '@/stores/useAppStore';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import { AvatarCreator } from '@/components/profile/AvatarCreator';
import type { PresenceStatus, ThemeMode } from '@/types';

const AVATAR_COLORS = ['#00a884', '#2563eb', '#7c3aed', '#e11d48', '#d97706', '#0d9488'];

export const SettingsPage: React.FC = () => {
  const { user, updateUser, applyAppearance, logout } = useAuthStore();
  const { toast } = useAppStore();

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [customStatus, setCustomStatus] = useState(user?.customStatus || '');
  const [status, setStatus] = useState<PresenceStatus>(user?.status || 'online');
  const [avatarColor, setAvatarColor] = useState(user?.avatarConfig?.primaryColor || '#00a884');
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [showAvatarCreator, setShowAvatarCreator] = useState(false);

  if (!user) return null;

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.patch('/users/me', {
        displayName: displayName.trim() || user.displayName,
        customStatus: customStatus.trim(),
        status,
        avatarConfig: {
          ...user.avatarConfig,
          primaryColor: avatarColor,
          secondaryColor: avatarColor,
        },
      });
      updateUser(res.data.user);
      toast('Profile saved', undefined, 'success');
    } catch (err: any) {
      toast('Save failed', err?.response?.data?.error || 'Try again.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const setTheme = async (theme: ThemeMode) => {
    applyAppearance(theme, user.accentColor || 'violet');
    try {
      const res = await api.patch('/users/me', { theme });
      updateUser(res.data.user);
    } catch {
      // Keep local theme applied
    }
  };

  const togglePrivacy = async (key: 'showOnlineStatus' | 'showReadReceipts') => {
    try {
      const res = await api.patch('/users/me', {
        privacy: { [key]: !user.privacy[key] },
      });
      updateUser(res.data.user);
      toast('Updated', undefined, 'success');
    } catch {
      toast('Failed to update', undefined, 'error');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setShowPasswordForm(false);
      toast('Password updated', undefined, 'success');
    } catch (err: any) {
      toast('Update failed', err?.response?.data?.error || 'Check your current password.', 'error');
    }
  };

  const handleExport = async () => {
    try {
      const res = await api.get('/auth/export-data', { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vybe-export-${user.username}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast('Data exported', undefined, 'success');
    } catch {
      toast('Export failed', undefined, 'error');
    }
  };

  return (
    <div className="mx-auto max-w-2xl pb-10">
      <header className="sticky top-0 z-10 flex h-16 items-center border-b border-vybe bg-header px-4">
        <h1 className="text-xl font-bold text-[var(--vybe-text)]">Settings</h1>
      </header>

      <div className="divide-y divide-[var(--vybe-border)]">
        {/* Profile */}
        <form onSubmit={saveProfile} className="space-y-4 p-5">
          <div className="flex items-center gap-4">
            <AvatarBadge
              user={{
                ...user,
                displayName,
                avatarConfig: { ...user.avatarConfig, primaryColor: avatarColor },
              }}
              size="xl"
              showStatus
              statusOverride={status}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-semibold">{user.displayName}</p>
              <p className="truncate text-xs text-subtle">@{user.username}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {AVATAR_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setAvatarColor(c)}
                    className={`h-6 w-6 rounded-full border-2 transition ${
                      avatarColor === c ? 'scale-110 border-white' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c }}
                    aria-label="Avatar color"
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Display Name</label>
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="vybe-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">About / Status</label>
              <input
                value={customStatus}
                onChange={(e) => setCustomStatus(e.target.value)}
                placeholder="Hey there! I am using VYBE."
                className="vybe-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as PresenceStatus)}
              className="vybe-input rounded-xl px-3 py-2 text-sm"
            >
              <option value="online">Available</option>
              <option value="idle">Away</option>
              <option value="dnd">Do not disturb</option>
              <option value="offline">Appear offline</option>
            </select>
            <button
              type="submit"
              disabled={saving}
              className="vybe-btn-primary inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-sm"
            >
              <Check className="h-4 w-4" /> {saving ? 'Saving…' : 'Save'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowAvatarCreator((v) => !v)}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-vybe bg-[var(--vybe-input)] py-2.5 text-sm font-medium text-[var(--vybe-text)] transition hover:border-[var(--vybe-accent)]"
          >
            <Palette className="h-4 w-4 text-[var(--vybe-accent)]" />
            {showAvatarCreator ? 'Hide Avatar Creator' : 'Create / Customize My Avatar'}
          </button>

          {showAvatarCreator && (
            <AvatarCreator onSaved={() => setShowAvatarCreator(false)} />
          )}
        </form>

        {/* Appearance */}
        <section className="space-y-3 p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-subtle">Appearance</h2>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => void setTheme('dark')}
              className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-medium transition ${
                user.theme !== 'light'
                  ? 'border-[var(--vybe-accent)] bg-accent-soft text-[var(--vybe-accent)]'
                  : 'border-vybe text-muted hover:text-[var(--vybe-text)]'
              }`}
            >
              <Moon className="h-4 w-4" /> Dark
            </button>
            <button
              type="button"
              onClick={() => void setTheme('light')}
              className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-medium transition ${
                user.theme === 'light'
                  ? 'border-[var(--vybe-accent)] bg-accent-soft text-[var(--vybe-accent)]'
                  : 'border-vybe text-muted hover:text-[var(--vybe-text)]'
              }`}
            >
              <Sun className="h-4 w-4" /> Light
            </button>
          </div>
        </section>

        {/* Privacy */}
        <section className="space-y-3 p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-subtle">Privacy</h2>
          <button
            type="button"
            onClick={() => void togglePrivacy('showOnlineStatus')}
            className="flex w-full items-center justify-between py-1 text-left"
          >
            <div>
              <p className="text-sm font-medium">Show online status</p>
              <p className="text-xs text-subtle">Let others see when you are online</p>
            </div>
            <span
              className={`flex h-6 w-11 items-center rounded-full p-0.5 transition ${
                user.privacy.showOnlineStatus ? 'bg-[var(--vybe-accent)] justify-end' : 'bg-[var(--vybe-input)] justify-start'
              }`}
            >
              <span className="h-5 w-5 rounded-full bg-white shadow" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => void togglePrivacy('showReadReceipts')}
            className="flex w-full items-center justify-between py-1 text-left"
          >
            <div>
              <p className="text-sm font-medium">Read receipts</p>
              <p className="text-xs text-subtle">Show blue double ticks when messages are read</p>
            </div>
            <span
              className={`flex h-6 w-11 items-center rounded-full p-0.5 transition ${
                user.privacy.showReadReceipts ? 'bg-[var(--vybe-accent)] justify-end' : 'bg-[var(--vybe-input)] justify-start'
              }`}
            >
              <span className="h-5 w-5 rounded-full bg-white shadow" />
            </span>
          </button>
        </section>

        {/* Account */}
        <section className="space-y-2.5 p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-subtle">Account</h2>

          <button
            type="button"
            onClick={() => setShowPasswordForm((v) => !v)}
            className="vybe-row-hover flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium"
          >
            Change password
          </button>

          {showPasswordForm && (
            <form onSubmit={handleChangePassword} className="space-y-2.5 rounded-xl bg-[var(--vybe-input)] p-3">
              <input
                required
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password"
                className="vybe-input w-full rounded-lg border border-vybe bg-panel px-3 py-2 text-sm"
              />
              <input
                required
                type="password"
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min 8 chars)"
                className="vybe-input w-full rounded-lg border border-vybe bg-panel px-3 py-2 text-sm"
              />
              <button type="submit" className="vybe-btn-primary w-full rounded-lg py-2 text-sm">
                Update Password
              </button>
            </form>
          )}

          <button
            type="button"
            onClick={() => void handleExport()}
            className="vybe-row-hover flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium"
          >
            <Download className="h-4 w-4 text-subtle" /> Download my data
          </button>

          <button
            type="button"
            onClick={() => void logout()}
            className="vybe-row-hover flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-[#f15c6d]"
          >
            <LogOut className="h-4 w-4" /> Log out
          </button>
        </section>
      </div>
    </div>
  );
};
