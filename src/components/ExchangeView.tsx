import React, { useState } from 'react';
import { ArrowLeftRight, CheckCircle2, Plus } from 'lucide-react';
import { getUserSpendableUsd } from '../lib/almodearFormula';
import { ExchangeOffer, UserProfile } from '../types/almodear';
import { UserBadge } from './UserBadge';

interface ExchangeViewProps {
  offers: ExchangeOffer[];
  currentUser: UserProfile;
  users: UserProfile[];
  isAuthenticated?: boolean;
  onRequireAuth?: (actionLabel?: string) => void;
  onAddOffer: (offer: ExchangeOffer) => void;
  onUpdateOffer: (offer: ExchangeOffer) => void;
  onTransferHours: (fromUid: string, toUid: string, hours: number) => void;
  onSelectUser: (uid: string) => void;
}

export const ExchangeView: React.FC<ExchangeViewProps> = ({
  offers,
  currentUser,
  users,
  isAuthenticated = false,
  onRequireAuth,
  onAddOffer,
  onUpdateOffer,
  onTransferHours,
  onSelectUser,
}) => {
  const [hoursAmount, setHoursAmount] = useState(5);
  const [askingUsd, setAskingUsd] = useState(250);
  const [notice, setNotice] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireAuth?.('list hours on the P2P Exchange');
      return;
    }
    if (hoursAmount <= 0 || askingUsd <= 0) return;
    if (hoursAmount > currentUser.hoursServed) {
      setNotice('Cannot list more hours than your served time balance.');
      return;
    }
    const offer: ExchangeOffer = {
      id: `EXC-${Date.now().toString().slice(-4)}`,
      sellerUid: currentUser.uid,
      sellerAlmUid: currentUser.almUid,
      sellerName: currentUser.name,
      sellerAvatar: currentUser.avatarUrl,
      hoursAmount,
      askingUsd,
      buyerUid: null,
      buyerAlmUid: null,
      buyerName: null,
      status: 'open',
      createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };
    onAddOffer(offer);
    setNotice(`Listed ${hoursAmount}h for $${askingUsd} on Almodear P2P Exchange.`);
  };

  const handleCommitBuy = (offer: ExchangeOffer) => {
    if (!isAuthenticated) {
      onRequireAuth?.('buy hours on the P2P Exchange');
      return;
    }
    if (offer.sellerUid === currentUser.uid) {
      setNotice(`Blocked: ${currentUser.almUid} cannot buy its own listed hours.`);
      return;
    }
    onUpdateOffer({
      ...offer,
      buyerUid: currentUser.uid,
      buyerAlmUid: currentUser.almUid,
      buyerName: currentUser.name,
      status: 'buyer_committed',
    });
    setNotice(
      `Committed to ${offer.id}. Hours remain held until ${offer.sellerName} confirms receiving $${offer.askingUsd}.`
    );
  };

  const handleSellerConfirm = (offer: ExchangeOffer) => {
    if (!isAuthenticated) {
      onRequireAuth?.('confirm P2P Exchange payment');
      return;
    }
    if (!offer.buyerUid) return;
    onUpdateOffer({
      ...offer,
      status: 'seller_confirmed',
    });
    onTransferHours(offer.sellerUid, offer.buyerUid, offer.hoursAmount);
    setNotice(
      `Money confirmed! Transferred ${offer.hoursAmount}h to ${offer.buyerName} (${offer.buyerAlmUid}).`
    );
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#C5A45E]/30 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">Almodear P2P Exchange</h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-300">
          Peer-to-peer time value exchange — hours are never transferred until the seller confirms receiving money.
        </p>
      </div>

      {!isAuthenticated ? (
        <div className="rounded-2xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Sign in with Google to Trade on P2P Exchange</h2>
            <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-0.5">
              You can browse open hour exchange offers below without logging in. Sign in with Google to list or buy hours.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onRequireAuth?.('list or buy hours on P2P Exchange')}
            className="px-4 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold hover:bg-[#846526]"
          >
            Sign in with Google
          </button>
        </div>
      ) : (
      <form
        onSubmit={handleCreate}
        className="rounded-2xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] p-5 grid grid-cols-1 md:grid-cols-4 gap-4 items-end"
      >
        <div className="space-y-1">
          <label className="text-xs font-medium">Hours to Exchange</label>
          <input
            type="number"
            min={1}
            step={0.5}
            value={hoursAmount}
            onChange={(e) => setHoursAmount(Number(e.target.value))}
            className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm font-mono-num"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium">Asking Price (USD)</label>
          <input
            type="number"
            min={1}
            value={askingUsd}
            onChange={(e) => setAskingUsd(Number(e.target.value))}
            className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm font-mono-num"
          />
        </div>
        <div className="text-xs text-neutral-600 dark:text-neutral-300 pb-2 tabular-nums">
          Rate: ${(askingUsd / Math.max(hoursAmount, 1)).toFixed(2)} / hr · Served:{' '}
          <strong>{currentUser.hoursServed}h</strong> · Spendable:{' '}
          <strong>${getUserSpendableUsd(currentUser).toLocaleString()}</strong>
        </div>
        <button
          type="submit"
          className="h-10 px-4 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#846526]"
        >
          <Plus className="w-4 h-4" /> List Hours for Exchange
        </button>
      </form>
      )}

      {notice && (
        <div className="p-3.5 rounded-xl border border-[#C5A45E]/45 bg-[#FAF6EC] dark:bg-[#2A261E] text-xs font-medium">
          {notice}
        </div>
      )}

      {offers.length === 0 ? (
        <div className="rounded-2xl border border-[#C5A45E]/35 bg-white dark:bg-[#232323] p-8 text-center text-sm text-neutral-600 dark:text-neutral-300">
          No active peer-to-peer hour exchange offers yet. List your earned hours above to create an offer.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {offers.map((offer) => {
          const seller = users.find((u) => u.uid === offer.sellerUid);
          const isSeller = offer.sellerUid === currentUser.uid;
          return (
            <div
              key={offer.id}
              className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono-num font-semibold text-[#8A6924] dark:text-[#E7C87E]">
                  {offer.id} · {offer.status.replace('_', ' ')}
                </span>
                <span className="text-xs font-mono-num text-neutral-500 dark:text-neutral-400">
                  {offer.createdAt}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4">
                <UserBadge
                  uid={offer.sellerUid}
                  almUid={offer.sellerAlmUid}
                  name={offer.sellerName}
                  avatarUrl={seller?.avatarUrl || offer.sellerAvatar}
                  isVerified={seller?.isVerified}
                  onSelectUser={onSelectUser}
                />
                <div className="text-right tabular-nums">
                  <div className="text-lg font-semibold">{offer.hoursAmount} hrs</div>
                  <div className="text-xs text-neutral-600 dark:text-neutral-300">
                    ${offer.askingUsd} USD (${(offer.askingUsd / offer.hoursAmount).toFixed(2)}/hr)
                  </div>
                </div>
              </div>

              {offer.buyerName && (
                <div className="p-2.5 rounded-xl border border-[#C5A45E]/30 bg-[#FAF6EC] dark:bg-[#2A261E] text-xs">
                  Buyer Committed: <strong>{offer.buyerName}</strong> ({offer.buyerAlmUid})
                </div>
              )}

              <div className="flex justify-end gap-2">
                {offer.status === 'open' && !isSeller && (
                  <button
                    type="button"
                    onClick={() => handleCommitBuy(offer)}
                    className="px-4 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#846526]"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" /> Buy & Send Money
                  </button>
                )}
                {offer.status === 'buyer_committed' && isSeller && (
                  <button
                    type="button"
                    onClick={() => handleSellerConfirm(offer)}
                    className="px-4 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#846526]"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Confirm Money Received & Release Hours
                  </button>
                )}
                {offer.status === 'seller_confirmed' && (
                  <span className="text-xs font-semibold text-[#8A6924] dark:text-[#E7C87E]">
                    Hours Released & Settled
                  </span>
                )}
              </div>
            </div>
          );
        })}
        </div>
      )}
    </div>
  );
};
