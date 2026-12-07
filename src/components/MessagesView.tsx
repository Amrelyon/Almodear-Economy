import React, { useMemo, useState } from 'react';
import { BellOff, BellRing, Send } from 'lucide-react';
import { DirectMessage, UserProfile } from '../types/almodear';
import { GuestViewOnlyCard } from './GoogleAuthModal';
import { UserBadge } from './UserBadge';

interface MessagesViewProps {
  currentUser: UserProfile;
  users: UserProfile[];
  messages: DirectMessage[];
  initialRecipientUid?: string | null;
  isAuthenticated?: boolean;
  onRequireAuth?: (actionLabel?: string) => void;
  onSendMessage: (msg: DirectMessage) => void;
  onToggleMute: (targetUid: string) => void;
  onSelectUser: (uid: string) => void;
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  currentUser,
  users,
  messages,
  initialRecipientUid,
  isAuthenticated = false,
  onRequireAuth,
  onSendMessage,
  onToggleMute,
  onSelectUser,
}) => {
  const [search, setSearch] = useState('');
  const [countryFilter, setCountryFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');

  const [activePeerUid, setActivePeerUid] = useState(
    initialRecipientUid ||
      users.find((u) => u.uid !== currentUser.uid)?.uid ||
      ''
  );
  const [text, setText] = useState('');

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (u.uid === currentUser.uid) return false;
      if (countryFilter && !u.country.toLowerCase().includes(countryFilter.toLowerCase())) {
        return false;
      }
      if (cityFilter && !u.city.toLowerCase().includes(cityFilter.toLowerCase())) {
        return false;
      }
      if (districtFilter && !u.district.toLowerCase().includes(districtFilter.toLowerCase())) {
        return false;
      }
      if (q) {
        const hay = `${u.name} ${u.almUid} ${u.country} ${u.city} ${u.district}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, currentUser.uid, search, countryFilter, cityFilter, districtFilter]);

  const activePeer = users.find((u) => u.uid === activePeerUid) || filteredUsers[0];
  const isMutedByMe = activePeer ? currentUser.mutedUserUids.includes(activePeer.uid) : false;
  const iAmMutedByPeer = activePeer ? activePeer.mutedUserUids.includes(currentUser.uid) : false;

  const thread = messages.filter(
    (m) =>
      activePeer &&
      ((m.senderUid === currentUser.uid && m.recipientUid === activePeer.uid) ||
        (m.senderUid === activePeer.uid && m.recipientUid === currentUser.uid))
  );

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireAuth?.('send direct messages');
      return;
    }
    if (!text.trim() || !activePeer) return;
    onSendMessage({
      id: `dm-${Date.now()}`,
      senderUid: currentUser.uid,
      senderAlmUid: currentUser.almUid,
      senderName: currentUser.name,
      recipientUid: activePeer.uid,
      recipientAlmUid: activePeer.almUid,
      text: text.trim(),
      createdAt: new Date().toISOString().slice(11, 16),
    });
    setText('');
  };

  return (
    <div className="space-y-5">
      <div className="border-b border-[#C5A45E]/30 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">Direct Messages</h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-300">
          Search members by name, Country, City, and District — mute or unmute senders anytime.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Directory & Location Filter */}
        <div className="lg:col-span-5 rounded-2xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] p-4 space-y-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search user name or ALM-UID..."
            className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              placeholder="Country"
              className="h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
            />
            <input
              type="text"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              placeholder="City"
              className="h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
            />
            <input
              type="text"
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              placeholder="District"
              className="h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
            />
          </div>

          <div className="space-y-2 max-h-96 overflow-y-auto">
            {filteredUsers.map((u) => {
              const muted = currentUser.mutedUserUids.includes(u.uid);
              const peerMutedMe = u.mutedUserUids.includes(currentUser.uid);
              return (
                <div
                  key={u.uid}
                  onClick={() => setActivePeerUid(u.uid)}
                  className={`p-3 rounded-xl border cursor-pointer transition-colors flex items-center justify-between gap-2 ${
                    activePeer?.uid === u.uid
                      ? 'border-[#9E7B32] bg-white dark:bg-[#1B1B1B]'
                      : 'border-[#C5A45E]/25 bg-white/70 dark:bg-[#232323]'
                  }`}
                >
                  <UserBadge
                    uid={u.uid}
                    almUid={u.almUid}
                    name={u.name}
                    avatarUrl={u.avatarUrl}
                    isVerified={u.isVerified}
                    isOnline={peerMutedMe ? false : u.isOnline}
                    subtitle={`${u.district}, ${u.city}`}
                    onSelectUser={onSelectUser}
                  />
                  {muted && (
                    <span className="text-[11px] font-medium text-neutral-500">Muted</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Thread */}
        <div className="lg:col-span-7 rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 flex flex-col justify-between min-h-[420px]">
          {!isAuthenticated ? (
            <div className="my-auto">
              <GuestViewOnlyCard
                title="Sign in with Google to Message Members"
                description="You can browse and search the member directory on the left without logging in. Sign in with Google to open private direct messages."
                onSignInClick={() => onRequireAuth?.('send direct messages')}
              />
            </div>
          ) : activePeer ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C5A45E]/25 pb-3">
                <UserBadge
                  uid={activePeer.uid}
                  almUid={activePeer.almUid}
                  name={activePeer.name}
                  avatarUrl={activePeer.avatarUrl}
                  isVerified={activePeer.isVerified}
                  isOnline={iAmMutedByPeer ? false : activePeer.isOnline}
                  subtitle={`${activePeer.district}, ${activePeer.city}, ${activePeer.country}`}
                  onSelectUser={onSelectUser}
                />

                <button
                  type="button"
                  onClick={() => onToggleMute(activePeer.uid)}
                  className="px-3 py-1.5 rounded-lg border border-[#C5A45E]/45 bg-[#FAF6EC] dark:bg-[#2A261E] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {isMutedByMe ? (
                    <>
                      <BellRing className="w-3.5 h-3.5 text-[#9E7B32]" /> Unmute User
                    </>
                  ) : (
                    <>
                      <BellOff className="w-3.5 h-3.5" /> Mute (Appear Offline)
                    </>
                  )}
                </button>
              </div>

              <div className="flex-1 py-4 space-y-2.5 overflow-y-auto max-h-72">
                {thread.length === 0 ? (
                  <p className="text-xs text-neutral-500">
                    Start a conversation with {activePeer.name}.
                  </p>
                ) : (
                  thread.map((m) => {
                    const mine = m.senderUid === currentUser.uid;
                    return (
                      <div
                        key={m.id}
                        className={`max-w-[80%] p-3 rounded-xl text-sm ${
                          mine
                            ? 'ml-auto bg-[#9E7B32] text-white'
                            : 'bg-[#FAF6EC] dark:bg-[#2A261E] border border-[#C5A45E]/30'
                        }`}
                      >
                        <div>{m.text}</div>
                        <div className="text-[10px] opacity-75 mt-1 font-mono-num">
                          {m.senderName} · {m.createdAt}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <form onSubmit={handleSend} className="flex gap-2 pt-3 border-t border-[#C5A45E]/25">
                <input
                  type="text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={`Message ${activePeer.name}...`}
                  className="flex-1 h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
                />
                <button
                  type="submit"
                  className="px-4 h-10 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#846526]"
                >
                  <Send className="w-3.5 h-3.5" /> Send
                </button>
              </form>
            </>
          ) : (
            <div className="text-sm text-neutral-500">Select a member to chat.</div>
          )}
        </div>
      </div>
    </div>
  );
};
