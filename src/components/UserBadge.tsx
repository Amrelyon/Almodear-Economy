import React from 'react';
import { ShieldCheck } from 'lucide-react';

interface UserBadgeProps {
  uid: string;
  almUid: string;
  name: string;
  avatarUrl?: string;
  isVerified?: boolean;
  isOnline?: boolean;
  subtitle?: string;
  onSelectUser: (uid: string) => void;
  compact?: boolean;
}

export const UserBadge: React.FC<UserBadgeProps> = ({
  uid,
  almUid,
  name,
  avatarUrl,
  isVerified,
  isOnline,
  subtitle,
  onSelectUser,
  compact = false,
}) => {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  return (
    <button
      type="button"
      onClick={() => onSelectUser(uid)}
      className="group inline-flex items-center gap-2.5 text-left rounded-lg px-1.5 py-1 -mx-1.5 hover:bg-[#B89146]/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B89146]"
      title={`Open ${name} (${almUid}) profile`}
    >
      <span className="relative shrink-0 w-8 h-8 rounded-full overflow-hidden border border-[#B89146]/45 bg-[#F5EFE0] dark:bg-[#2E291F] flex items-center justify-center text-xs font-semibold text-[#7E5E1F] dark:text-[#E5C985]">
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        ) : (
          <span>{initials || 'AL'}</span>
        )}
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-1.5">
          <span className="text-sm font-semibold text-black dark:text-white group-hover:underline truncate">
            {name}
          </span>
          {isVerified && (
            <ShieldCheck className="w-3.5 h-3.5 text-[#9E7B32] dark:text-[#DFBE76] shrink-0" aria-label="Verified" />
          )}
        </span>
        {!compact && (
          <span className="block text-[11px] font-mono-num text-neutral-600 dark:text-neutral-300 truncate">
            {almUid}
            {typeof isOnline === 'boolean' ? ` · ${isOnline ? 'Online' : 'Offline'}` : ''}
            {subtitle ? ` · ${subtitle}` : ''}
          </span>
        )}
      </span>
    </button>
  );
};
