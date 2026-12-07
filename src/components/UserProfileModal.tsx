import React from 'react';
import { Camera, EyeOff, Globe, Mail, MessageSquare, ShieldCheck, Video, X } from 'lucide-react';
import { getUserSpendableUsd } from '../lib/almodearFormula';
import { MarketListing, UserProfile } from '../types/almodear';

interface UserProfileModalProps {
  user: UserProfile | null;
  listings: MarketListing[];
  isAdminViewer?: boolean;
  onClose: () => void;
  onMessageUser: (uid: string) => void;
  onOpenMarketItem: (listing: MarketListing) => void;
  onStartVideoVerification?: (uid: string) => void;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  user,
  listings,
  isAdminViewer = false,
  onClose,
  onMessageUser,
  onOpenMarketItem,
  onStartVideoVerification,
}) => {
  if (!user) return null;

  const userListings = listings.filter((l) => l.ownerUid === user.uid);
  const canInspectPhotoLog = !user.hidePhotoLogFromPublic || isAdminViewer;
  const spendableUsd = getUserSpendableUsd(user);

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-[#C5A45E]/45 bg-white dark:bg-[#232323] text-black dark:text-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-[#C5A45E]/30 bg-[#FAF6EC] dark:bg-[#2A261E] flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-full overflow-hidden border border-[#9E7B32]/50 bg-white dark:bg-[#1B1B1B] flex items-center justify-center font-semibold text-[#8A6924] dark:text-[#E7C87E] shrink-0">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                user.name.slice(0, 2).toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="text-base font-semibold truncate">{user.name}</h3>
                {user.isVerified && (
                  <ShieldCheck className="w-4 h-4 text-[#9E7B32] dark:text-[#DFBE76] shrink-0" />
                )}
              </div>
              <div className="text-xs font-mono-num text-neutral-600 dark:text-neutral-300">
                {user.almUid} · {user.nationality} · {user.district}, {user.city}, {user.country}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="p-3 rounded-xl border border-[#C5A45E]/30 bg-[#FAF6EC] dark:bg-[#2A261E]">
              <div className="text-[11px] text-neutral-600 dark:text-neutral-300">Hours Served</div>
              <div className="text-lg font-semibold tabular-nums">{user.hoursServed}h</div>
            </div>
            <div className="p-3 rounded-xl border border-[#C5A45E]/30 bg-[#FAF6EC] dark:bg-[#2A261E]">
              <div className="text-[11px] text-neutral-600 dark:text-neutral-300">Spendable Hours USD</div>
              <div className="text-lg font-semibold tabular-nums text-[#8A6924] dark:text-[#E7C87E]">
                ${spendableUsd.toLocaleString()}
              </div>
            </div>
            <div className="p-3 rounded-xl border border-[#C5A45E]/30 bg-[#FAF6EC] dark:bg-[#2A261E]">
              <div className="text-[11px] text-neutral-600 dark:text-neutral-300">Clients Served</div>
              <div className="text-lg font-semibold tabular-nums">{user.clientsServedCount}</div>
            </div>
            <div className="p-3 rounded-xl border border-[#C5A45E]/30 bg-[#FAF6EC] dark:bg-[#2A261E]">
              <div className="text-[11px] text-neutral-600 dark:text-neutral-300">Status</div>
              <div className="text-sm font-semibold mt-0.5">
                {user.isBlocked ? 'Blocked' : user.frozenUntil ? 'Frozen' : user.isOnline ? 'Online' : 'Offline'}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
              Service Profile & Contact
            </h4>
            <p className="text-sm">{user.serviceSummary}</p>
            <div className="flex flex-wrap gap-4 text-xs text-neutral-600 dark:text-neutral-300 pt-1">
              <span className="inline-flex items-center gap-1">
                <Mail className="w-3.5 h-3.5" /> {user.publicContact || 'Not listed'}
              </span>
              <span className="inline-flex items-center gap-1">
                <Globe className="w-3.5 h-3.5" /> {user.socialLinks || 'No social link'}
              </span>
              {user.videoCallRequested && (
                <span className="inline-flex items-center gap-1 text-[#9E7B32] dark:text-[#DFBE76]">
                  <Video className="w-3.5 h-3.5" /> Admin Video Call Requested
                </span>
              )}
            </div>
          </div>

          {/* Editable Ad Frame */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
              Profile Showcase Ad
            </h4>
            <div className="rounded-xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] p-3 space-y-2">
              <div className="text-sm font-semibold">{user.adTitle || 'Member Offering'}</div>
              {user.adMediaUrl && user.adMediaType === 'video' ? (
                <video src={user.adMediaUrl} controls className="w-full max-h-48 rounded-lg bg-black" />
              ) : user.adMediaUrl && user.adMediaType === 'image' ? (
                <img
                  src={user.adMediaUrl}
                  alt={user.adTitle}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-48 object-cover rounded-lg"
                />
              ) : (
                <p className="text-xs text-neutral-600 dark:text-neutral-300">
                  No custom image or video link attached to map ad yet.
                </p>
              )}
            </div>
          </div>

          {/* Live Camera Picture History Log (Private if hidden, always inspectable by Admin) */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400 inline-flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5" /> Live Camera Picture History Log ({user.photoHistory.length})
              </h4>
              {isAdminViewer && onStartVideoVerification && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartVideoVerification(user.uid);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#9E7B32] text-white text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <Video className="w-3 h-3" /> Admin Video Call Verification
                </button>
              )}
            </div>

            {!canInspectPhotoLog ? (
              <div className="p-3 rounded-xl border border-[#C5A45E]/35 bg-[#FAF6EC] dark:bg-[#2A261E] text-xs flex items-center gap-2 text-neutral-700 dark:text-neutral-300">
                <EyeOff className="w-4 h-4 text-[#9E7B32] shrink-0" />
                <span>
                  Hidden from public view by member. Available only for Admin inspection &amp; video verification during investigations.
                </span>
              </div>
            ) : user.photoHistory.length === 0 ? (
              <p className="text-xs text-neutral-500 dark:text-neutral-400">No live camera snapshots logged yet.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {user.photoHistory.map((ph) => (
                  <div
                    key={ph.id}
                    className="rounded-xl border border-[#C5A45E]/30 bg-[#FAF6EC] dark:bg-[#2A261E] p-2 space-y-1"
                  >
                    {ph.dataUrl ? (
                      <img src={ph.dataUrl} alt={ph.note} className="w-full h-20 object-cover rounded-lg" />
                    ) : (
                      <div className="w-full h-20 rounded-lg bg-[#EAE0C8] dark:bg-[#3A3325] flex items-center justify-center text-xs font-medium">
                        Live Camera Log
                      </div>
                    )}
                    <div className="text-[11px] font-medium truncate">{ph.note}</div>
                    <div className="text-[10px] font-mono-num text-neutral-500 dark:text-neutral-400">
                      {ph.capturedAt}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* User's Supply & Demand Items */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
              Active Menu & Listings ({userListings.length})
            </h4>
            <div className="space-y-2">
              {userListings.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl border border-[#C5A45E]/30 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-mono-num text-[#8A6924] dark:text-[#E7C87E]">
                      {item.itemNumber} · {item.direction} {item.kind} · {item.scope}
                    </div>
                    <div className="text-sm font-semibold truncate">{item.title}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenMarketItem(item);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#9E7B32] text-white text-xs font-medium shrink-0 hover:bg-[#846526]"
                  >
                    View Item
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-[#C5A45E]/30 bg-[#FAF6EC] dark:bg-[#2A261E] flex justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onMessageUser(user.uid);
            }}
            className="px-4 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#846526]"
          >
            <MessageSquare className="w-3.5 h-3.5" /> Message {user.name}
          </button>
        </div>
      </div>
    </div>
  );
};
