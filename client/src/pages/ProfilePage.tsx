import React, { useState } from 'react';
import { Award, BookOpen, Check, FolderOpen, Gamepad2, MessageSquare, Sparkles } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/useAuthStore';
import { useAppStore } from '@/stores/useAppStore';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import type { AvatarConfig, PresenceStatus } from '@/types';

const COLOR_PRESETS = ['#7C5CFF', '#22D3EE', '#10B981', '#F43F5E', '#F59E0B', '#3B82F6', '#EC4899'];

export const ProfilePage: React.FC = () => {
  const { user, updateUser } = useAuthStore();
  const { toast } = useAppStore();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [customStatus, setCustomStatus] = useState(user?.customStatus || '');
  const [status, setStatus] = useState<PresenceStatus>(user?.status || 'online');
  const [avatarConfig, setAvatarConfig] = useState<AvatarConfig>(
    user?.avatarConfig || { style: 'orb', primaryColor: '#7C5CFF', secondaryColor: '#22D3EE', accessory: 'rings' }
  );
  const [saving, setSaving] = useState(false);

  if (!user) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.patch('/users/me', { displayName, bio, customStatus, status, avatarConfig });
      updateUser(res.data.user);
      toast('Profile saved!', 'Your 3D avatar & bio are updated across VYBE.', 'success');
    } catch (err: any) {
      toast('Save failed', err?.response?.data?.error || 'Try again.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Banner + Identity */}
      <div className="glass-card overflow-hidden rounded-3xl">
        <div
          className="h-32 w-full"
          style={{
            background: `linear-gradient(135deg, ${avatarConfig.primaryColor}88, ${avatarConfig.secondaryColor}66, rgba(6,7,11,0.9))`,
          }}
        />
        <div className="flex flex-wrap items-end justify-between gap-4 px-6 pb-6 -mt-10">
          <div className="flex items-end gap-4">
            <div className="rounded-3xl border-4 border-[#0b0e16]">
              <AvatarBadge
                user={{ ...user, avatarConfig }}
                size="xl"
                showStatus
                statusOverride={status}
              />
            </div>
            <div className="pb-1">
              <h1 className="text-2xl font-extrabold">{displayName || user.displayName}</h1>
              <p className="text-xs text-muted">@{user.username} · {user.email}</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" /> 3D Avatar: {avatarConfig.style}
          </span>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Messages Sent', value: user.stats.messagesSent, icon: MessageSquare },
          { label: 'Study Minutes', value: user.stats.studyMinutes, icon: BookOpen },
          { label: 'Games Won', value: `${user.stats.gamesWon}/${user.stats.gamesPlayed}`, icon: Gamepad2 },
          { label: 'Files Shared', value: user.stats.filesShared, icon: FolderOpen },
        ].map((st) => (
          <div key={st.label} className="glass-card flex items-center justify-between rounded-2xl p-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-subtle">{st.label}</p>
              <p className="mt-1 text-xl font-extrabold">{st.value}</p>
            </div>
            <st.icon className="h-5 w-5 text-accent" />
          </div>
        ))}
      </div>

      {/* Editor */}
      <form onSubmit={handleSave} className="glass-card grid grid-cols-1 gap-6 rounded-3xl p-6 lg:grid-cols-2">
        <div className="space-y-4">
          <h2 className="text-base font-bold">Profile Details</h2>
          <div>
            <label className="mb-1 block text-xs text-muted">Display Name</label>
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="vybe-input w-full rounded-xl px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted">Bio</label>
            <textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} className="vybe-input w-full resize-none rounded-xl px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-muted">Custom Status</label>
              <input value={customStatus} onChange={(e) => setCustomStatus(e.target.value)} placeholder="Prepping for OS finals…" className="vybe-input w-full rounded-xl px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-muted">Presence</label>
              <select value={status} onChange={(e) => setStatus(e.target.value as PresenceStatus)} className="vybe-input w-full rounded-xl px-3 py-2 text-xs">
                <option value="online">Online</option>
                <option value="idle">Idle / Away</option>
                <option value="dnd">Do Not Disturb</option>
                <option value="offline">Appear Offline</option>
              </select>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <Award className="h-4 w-4 text-accent" /> Customize 3D Avatar
          </h2>
          <div>
            <label className="mb-1.5 block text-xs text-muted">3D Geometry Style</label>
            <div className="grid grid-cols-4 gap-2">
              {(['orb', 'crystal', 'bot', 'halo'] as const).map((style) => (
                <button
                  key={style}
                  type="button"
                  onClick={() => setAvatarConfig({ ...avatarConfig, style })}
                  className={`rounded-xl border py-2 text-xs font-semibold capitalize transition ${
                    avatarConfig.style === style ? 'border-violet-400 bg-accent-soft text-white' : 'border-vybe text-muted hover:text-white'
                  }`}
                >
                  {style}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs text-muted">Primary Color</label>
            <div className="flex flex-wrap gap-2">
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setAvatarConfig({ ...avatarConfig, primaryColor: c })}
                  className={`h-8 w-8 rounded-full border-2 transition ${avatarConfig.primaryColor === c ? 'border-white scale-110' : 'border-transparent'}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs text-muted">Secondary Gradient</label>
            <div className="flex flex-wrap gap-2">
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setAvatarConfig({ ...avatarConfig, secondaryColor: c })}
                  className={`h-8 w-8 rounded-full border-2 transition ${avatarConfig.secondaryColor === c ? 'border-white scale-110' : 'border-transparent'}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <button disabled={saving} type="submit" className="vybe-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold">
            <Check className="h-4 w-4" /> {saving ? 'Saving…' : 'Save Profile Changes'}
          </button>
        </div>
      </form>
    </div>
  );
};
