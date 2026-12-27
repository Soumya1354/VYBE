import React from 'react';
import type { PresenceStatus, User } from '@/types';

const STATUS_COLORS: Record<PresenceStatus, string> = {
  online: '#10B981',
  idle: '#F59E0B',
  dnd: '#F43F5E',
  offline: '#64748B',
};

interface AvatarBadgeProps {
  user?: Partial<User> | null;
  name?: string;
  color?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showStatus?: boolean;
  statusOverride?: string;
}

const SIZE_MAP = {
  xs: 'h-7 w-7 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-12 w-12 text-base',
  xl: 'h-20 w-20 text-2xl',
};

const DOT_MAP = {
  xs: 'h-2 w-2 border',
  sm: 'h-2.5 w-2.5 border-2',
  md: 'h-3 w-3 border-2',
  lg: 'h-3.5 w-3.5 border-2',
  xl: 'h-4 w-4 border-2',
};

export const AvatarBadge: React.FC<AvatarBadgeProps> = ({
  user,
  name,
  color,
  size = 'md',
  showStatus = false,
  statusOverride,
}) => {
  const displayName = user?.displayName || name || '?';
  const initials = displayName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
  const c1 = user?.avatarConfig?.primaryColor || color || '#7C5CFF';
  const c2 = user?.avatarConfig?.secondaryColor || '#22D3EE';
  const status = (statusOverride || user?.status || 'offline') as PresenceStatus;

  return (
    <div className="relative inline-flex shrink-0">
      {user?.avatarUrl ? (
        <img
          src={user.avatarUrl}
          alt={displayName}
          className={`${SIZE_MAP[size]} rounded-2xl object-cover ring-1 ring-white/10`}
        />
      ) : (
        <div
          className={`${SIZE_MAP[size]} flex items-center justify-center rounded-2xl font-bold text-white shadow-inner ring-1 ring-white/15`}
          style={{ background: `linear-gradient(135deg, ${c1}, ${c2})` }}
        >
          {initials}
        </div>
      )}
      {showStatus && (
        <span
          className={`${DOT_MAP[size]} absolute -bottom-0.5 -right-0.5 rounded-full border-[#090c14]`}
          style={{ backgroundColor: STATUS_COLORS[status] || STATUS_COLORS.offline }}
          title={status}
        />
      )}
    </div>
  );
};
