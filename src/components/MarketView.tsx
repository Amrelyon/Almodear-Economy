import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ShoppingBag, X } from 'lucide-react';
import {
  calculateAlmodearHourValue,
  computeDailyObligationHours,
  getUserSpendableUsd,
  SCOPE_LABELS,
} from '../lib/almodearFormula';
import {
  ListingKind,
  MarketListing,
  OrderRecord,
  PlatformConfig,
  ScopeLevel,
  UserProfile,
} from '../types/almodear';
import { UserBadge } from './UserBadge';

interface MarketViewProps {
  listings: MarketListing[];
  users: UserProfile[];
  orders: OrderRecord[];
  currentUser: UserProfile;
  config: PlatformConfig;
  searchQuery: string;
  isAuthenticated?: boolean;
  onRequireAuth?: (actionLabel?: string) => void;
  selectedItemModal: MarketListing | null;
  onSetSelectedItemModal: (item: MarketListing | null) => void;
  onPlaceOrder: (order: OrderRecord, updatedInventory: number) => void;
  onSelectUser: (uid: string) => void;
}

export const MarketView: React.FC<MarketViewProps> = ({
  listings,
  users,
  orders,
  currentUser,
  config,
  searchQuery,
  isAuthenticated = false,
  onRequireAuth,
  selectedItemModal,
  onSetSelectedItemModal,
  onPlaceOrder,
  onSelectUser,
}) => {
  const [kindFilter, setKindFilter] = useState<'all' | ListingKind>('all');
  const [scopeFilter, setScopeFilter] = useState<'all' | ScopeLevel>('all');
  const [availableOnly, setAvailableOnly] = useState(false);

  const [qty, setQty] = useState(1);
  const [paymentMode, setPaymentMode] = useState<'one_time' | 'installment' | 'subscription'>('one_time');
  const [installmentsCount, setInstallmentsCount] = useState(2);
  const [feedback, setFeedback] = useState('');

  const userLookup = useMemo(() => {
    const map: Record<string, UserProfile> = {};
    for (const u of users) map[u.uid] = u;
    return map;
  }, [users]);

  const hv = useMemo(
    () => calculateAlmodearHourValue(listings, config),
    [listings, config]
  );

  const getScopeRateUsd = (_scope: ScopeLevel) => hv.finalHourValueUsd;

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return listings.filter((item) => {
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      if (scopeFilter !== 'all' && item.scope !== scopeFilter) return false;
      const owner = userLookup[item.ownerUid];
      if (availableOnly && !(item.isAvailable && owner?.isOnline)) return false;
      if (q) {
        const hay = `${item.title} ${item.category} ${item.itemNumber} ${item.ownerName} ${item.city} ${item.country}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [listings, kindFilter, scopeFilter, availableOnly, searchQuery, userLookup]);

  const currentDailyObligation = computeDailyObligationHours(orders, currentUser.uid);
  const maxAllowedObligation = currentUser.dailyWorkingHours / 2;
  const spendableUsd = getUserSpendableUsd(currentUser);

  const handleCheckout = (item: MarketListing) => {
    setFeedback('');
    if (!isAuthenticated) {
      onRequireAuth?.('place orders and deal in the Almodear Market');
      return;
    }
    if (item.ownerUid === currentUser.uid || item.ownerAlmUid === currentUser.almUid) {
      setFeedback(`Blocked: ${currentUser.almUid} cannot serve or order from its own UID.`);
      return;
    }
    if (item.inventory < qty) {
      setFeedback('Requested quantity exceeds remaining inventory.');
      return;
    }

    const totalHours = Number((item.hoursCost * qty).toFixed(2));
    const scopeRate = getScopeRateUsd(item.scope);
    const totalUsdValue = Number((totalHours * scopeRate).toFixed(2));
    const dueUsdNow =
      paymentMode === 'installment'
        ? Number((totalUsdValue / Math.max(installmentsCount, 1)).toFixed(2))
        : totalUsdValue;

    if (dueUsdNow > spendableUsd) {
      setFeedback(
        `Blocked: Need $${dueUsdNow.toFixed(2)} USD worth of earned hours (your spendable hours USD value is $${spendableUsd.toFixed(2)}). Serve others first to earn more hours value.`
      );
      return;
    }

    let newDailyLoad = 0;
    if (paymentMode === 'installment') {
      newDailyLoad = totalHours / Math.max(installmentsCount, 1) / 30;
    } else if (paymentMode === 'subscription') {
      newDailyLoad = totalHours / (item.subscriptionInterval === 'yearly' ? 365 : 30);
    }

    if (
      (paymentMode === 'installment' || paymentMode === 'subscription') &&
      currentDailyObligation + newDailyLoad > maxAllowedObligation
    ) {
      setFeedback(
        `Obligation cap reached (${currentDailyObligation.toFixed(2)}h / ${maxAllowedObligation.toFixed(
          2
        )}h max = 50% of daily hours). Use One-Time payment or settle existing obligations first.`
      );
      return;
    }

    const order: OrderRecord = {
      id: `ORD-${Date.now().toString().slice(-5)}`,
      buyerUid: currentUser.uid,
      buyerAlmUid: currentUser.almUid,
      buyerName: currentUser.name,
      sellerUid: item.ownerUid,
      sellerAlmUid: item.ownerAlmUid,
      sellerName: item.ownerName,
      listingId: item.id,
      itemNumber: item.itemNumber,
      itemTitle: item.title,
      quantity: qty,
      totalHours,
      totalUsdValue,
      paymentMode,
      installmentsTotal: paymentMode === 'installment' ? installmentsCount : 1,
      installmentsPaid: 1,
      subscriptionInterval: paymentMode === 'subscription' ? item.subscriptionInterval : 'none',
      subscriptionActive: paymentMode === 'subscription',
      deliveryProviderId: null,
      deliveryProviderName: null,
      deliveryPriceHours: 0,
      deliveryStatus: 'none',
      buyerConfirmed: false,
      status: 'pending',
      scope: item.scope,
      country: item.country,
      city: item.city,
      district: item.district,
      createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };

    onPlaceOrder(order, item.inventory - qty);
    setFeedback(
      `Order ${order.id} placed for ${item.itemNumber} (${totalHours}h · $${totalUsdValue} USD hours value). Confirm service receipt in Orders.`
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#C5A45E]/30 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Almodear Market</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            Browse verified menus by category, area scope, and live user availability.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAuthenticated ? (
            <>
              <div className="text-xs px-3.5 py-2 rounded-xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] tabular-nums">
                Spendable Hours Value:{' '}
                <strong className="text-[#8A6924] dark:text-[#E7C87E]">
                  ${spendableUsd.toLocaleString()} USD
                </strong>
              </div>
              <div className="text-xs px-3.5 py-2 rounded-xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] tabular-nums">
                Daily Obligation:{' '}
                <strong>
                  {currentDailyObligation.toFixed(2)}h / {maxAllowedObligation.toFixed(2)}h cap
                </strong>
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onRequireAuth?.('place orders and trade hours in the Market')}
              className="text-xs px-3.5 py-2 rounded-xl border border-[#9E7B32] bg-[#FAF6EC] dark:bg-[#2A261E] font-semibold text-[#8A6924] dark:text-[#E7C87E] hover:bg-[#9E7B32] hover:text-white transition-colors"
            >
              View-Only Mode · Sign in with Google to Order
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border border-[#C5A45E]/35 bg-[#FAF6EC] dark:bg-[#2A261E]">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'service', 'product', 'job'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKindFilter(k)}
              className={`h-9 px-3 rounded-lg text-xs font-semibold border capitalize transition-colors ${
                kindFilter === k
                  ? 'bg-[#9E7B32] text-white border-[#9E7B32]'
                  : 'bg-white dark:bg-[#1B1B1B] text-black dark:text-white border-[#C5A45E]/35'
              }`}
            >
              {k === 'all' ? 'All Categories' : `${k}s`}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'global', 'country', 'city', 'district'] as const).map((sc) => (
            <button
              key={sc}
              type="button"
              onClick={() => setScopeFilter(sc)}
              className={`h-9 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                scopeFilter === sc
                  ? 'bg-[#9E7B32] text-white border-[#9E7B32]'
                  : 'bg-white dark:bg-[#1B1B1B] text-black dark:text-white border-[#C5A45E]/35'
              }`}
            >
              {sc === 'all' ? 'All Scopes' : SCOPE_LABELS[sc]}
            </button>
          ))}

          <label className="h-9 px-3 rounded-lg border border-[#C5A45E]/35 bg-white dark:bg-[#1B1B1B] inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => setAvailableOnly(e.target.checked)}
              className="accent-[#9E7B32]"
            />
            <span>Available Online</span>
          </label>
        </div>
      </div>

      {/* Market Cards */}
      {filtered.length === 0 ? (
        <div className="p-8 rounded-2xl border border-dashed border-[#C5A45E]/45 text-center text-sm text-neutral-500">
          No market listings match the current filters. Add listings under Supply &amp; Demand or adjust scope filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((item) => {
            const owner = userLookup[item.ownerUid];
            const scopeRate = getScopeRateUsd(item.scope);
            const itemUsdValue = Number((item.hoursCost * scopeRate).toFixed(2));
            return (
              <article
                key={item.id}
                className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono-num font-semibold text-[#8A6924] dark:text-[#E7C87E]">
                      {item.itemNumber} · {item.direction} {item.kind}
                    </span>
                    <span className="text-neutral-600 dark:text-neutral-300">
                      {SCOPE_LABELS[item.scope]} · {item.city}
                    </span>
                  </div>

                  <h3 className="text-base font-semibold leading-snug">{item.title}</h3>
                  <p className="text-xs text-neutral-600 dark:text-neutral-300 line-clamp-2">
                    {item.specs || item.description}
                  </p>

                  {item.mediaUrl && item.mediaType === 'image' && (
                    <img
                      src={item.mediaUrl}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-36 object-cover rounded-xl border border-[#C5A45E]/30"
                    />
                  )}
                  {item.mediaUrl && item.mediaType === 'video' && (
                    <video
                      src={item.mediaUrl}
                      controls
                      className="w-full h-36 object-cover rounded-xl bg-black"
                    />
                  )}
                </div>

                <div className="space-y-3 pt-2 border-t border-[#C5A45E]/20">
                  <UserBadge
                    uid={item.ownerUid}
                    almUid={item.ownerAlmUid}
                    name={item.ownerName}
                    avatarUrl={owner?.avatarUrl || item.ownerAvatar}
                    isVerified={owner?.isVerified}
                    isOnline={owner?.isOnline}
                    onSelectUser={onSelectUser}
                  />

                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-mono-num tabular-nums">
                      <strong>{item.hoursCost}h (${itemUsdValue})</strong> · Inv {item.inventory}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setFeedback('');
                        setQty(1);
                        setPaymentMode('one_time');
                        onSetSelectedItemModal(item);
                      }}
                      className="px-3.5 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#846526]"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" /> Menu &amp; Order
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Menu Dialog */}
      {selectedItemModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl border border-[#C5A45E]/45 bg-white dark:bg-[#232323] text-black dark:text-white shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#C5A45E]/30 bg-[#FAF6EC] dark:bg-[#2A261E] flex items-center justify-between">
              <div>
                <div className="text-xs font-mono-num font-semibold text-[#8A6924] dark:text-[#E7C87E]">
                  Item {selectedItemModal.itemNumber} · {SCOPE_LABELS[selectedItemModal.scope]}
                </div>
                <h3 className="text-base font-semibold">{selectedItemModal.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => onSetSelectedItemModal(null)}
                className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-sm text-neutral-700 dark:text-neutral-300">
                {selectedItemModal.description}
              </p>
              <div className="p-3 rounded-xl border border-[#C5A45E]/35 bg-[#FAF6EC] dark:bg-[#2A261E] text-xs space-y-1">
                <div>
                  <strong>Specification:</strong> {selectedItemModal.specs}
                </div>
                <div className="font-mono-num">
                  Available Inventory: {selectedItemModal.inventory} · Total Sales:{' '}
                  {selectedItemModal.salesCount} · Deal Value: $
                  {(selectedItemModal.hoursCost * qty * getScopeRateUsd(selectedItemModal.scope)).toFixed(2)} USD
                  {' '}(from your earned hours)
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium">Quantity</label>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, selectedItemModal.inventory)}
                    value={qty}
                    onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
                    className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm font-mono-num"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Payment Plan</label>
                  <select
                    value={paymentMode}
                    onChange={(e) =>
                      setPaymentMode(e.target.value as 'one_time' | 'installment' | 'subscription')
                    }
                    className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
                  >
                    <option value="one_time">One-Time ({(selectedItemModal.hoursCost * qty).toFixed(1)} hrs)</option>
                    {selectedItemModal.allowInstallments && (
                      <option value="installment">Installment Plan</option>
                    )}
                    {selectedItemModal.allowSubscription && (
                      <option value="subscription">
                        Subscription ({selectedItemModal.subscriptionInterval})
                      </option>
                    )}
                  </select>
                </div>
              </div>

              {paymentMode === 'installment' && (
                <div className="space-y-1">
                  <label className="text-xs font-medium">Number of Installments</label>
                  <select
                    value={installmentsCount}
                    onChange={(e) => setInstallmentsCount(Number(e.target.value))}
                    className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
                  >
                    {Array.from(
                      { length: Math.max(1, selectedItemModal.maxInstallments - 1) },
                      (_, i) => i + 2
                    ).map((n) => (
                      <option key={n} value={n}>
                        {n} payments ({((selectedItemModal.hoursCost * qty) / n).toFixed(2)}h each)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {feedback && (
                <div className="p-3 rounded-xl border border-[#C5A45E]/50 bg-[#FAF6EC] dark:bg-[#2A261E] text-xs flex items-start gap-2">
                  {feedback.startsWith('Blocked') || feedback.startsWith('Obligation') ? (
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-[#9E7B32] shrink-0 mt-0.5" />
                  )}
                  <span>{feedback}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => onSetSelectedItemModal(null)}
                  className="px-4 py-2 rounded-lg border border-neutral-400 text-xs font-medium"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => handleCheckout(selectedItemModal)}
                  className="px-5 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold hover:bg-[#846526]"
                >
                  {isAuthenticated
                    ? `Confirm & Deal ${(selectedItemModal.hoursCost * qty).toFixed(1)}h ($${(
                        selectedItemModal.hoursCost *
                        qty *
                        getScopeRateUsd(selectedItemModal.scope)
                      ).toFixed(0)} USD)`
                    : 'Sign in with Google to Deal'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
