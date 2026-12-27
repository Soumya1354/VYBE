import React from 'react';
import type { PresenceStatus, User } from '@/types';

const STATUS_COLORS: Record<PresenceStatus, string> = {
  online: '#00a884',
  idle: '#f59e0b',
  dnd: '#f15c6d',
  offline: '#667781',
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
  xs: 'h-7 w-7 text-[11px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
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
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
  const bg = user?.avatarConfig?.primaryColor || color || '#00a884';
  const status = (statusOverride || user?.status || 'offline') as PresenceStatus;

  return (
    <div className="relative inline-flex shrink-0">
      {user?.avatarUrl ? (
        <img
          src={user.avatarUrl}
          alt={displayName}
          className={`${SIZE_MAP[size]} vybe-avatar-3d rounded-full object-cover`}
        />
      ) : (
        <div
          className={`${SIZE_MAP[size]} vybe-avatar-3d flex items-center justify-center rounded-full font-semibold text-white`}
          style={{
            background: `radial-gradient(circle at 30% 25%, rgba(255,255,255,0.28), transparent 55%), ${bg}`,
          }}
        >
          {initials || '?'}
        </div>
      )}
      {showStatus && status === 'online' && (
        <span
          className={`${DOT_MAP[size]} absolute bottom-0 right-0 rounded-full`}
          style={{
            backgroundColor: STATUS_COLORS.online,
            borderColor: 'var(--vybe-panel)',
          }}
          title="Online"
        />
      )}
    </div>
  );
};
