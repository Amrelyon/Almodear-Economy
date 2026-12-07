import React, { useState } from 'react';
import { CheckCircle2, Plus, Truck } from 'lucide-react';
import { SCOPE_LABELS } from '../lib/almodearFormula';
import { LogisticsProvider, OrderRecord, ScopeLevel, UserProfile } from '../types/almodear';
import { UserBadge } from './UserBadge';

interface LogisticsViewProps {
  providers: LogisticsProvider[];
  orders: OrderRecord[];
  currentUser: UserProfile;
  users: UserProfile[];
  isAuthenticated?: boolean;
  onRequireAuth?: (actionLabel?: string) => void;
  onAddProvider: (lp: LogisticsProvider) => void;
  onUpdateOrder: (order: OrderRecord) => void;
  onSelectUser: (uid: string) => void;
}

export const LogisticsView: React.FC<LogisticsViewProps> = ({
  providers,
  orders,
  currentUser,
  users,
  isAuthenticated = false,
  onRequireAuth,
  onAddProvider,
  onUpdateOrder,
  onSelectUser,
}) => {
  const [name, setName] = useState('');
  const [isAssociation, setIsAssociation] = useState(false);
  const [scope, setScope] = useState<ScopeLevel>('district');
  const [itemTypes, setItemTypes] = useState('Electronics, Solar Parts, Groceries');
  const [priceHours, setPriceHours] = useState(1);

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireAuth?.('register a delivery capability');
      return;
    }
    if (!name.trim()) return;
    onAddProvider({
      id: `log-${Date.now().toString().slice(-4)}`,
      ownerUid: currentUser.uid,
      ownerAlmUid: currentUser.almUid,
      ownerName: currentUser.name,
      name: name.trim(),
      isAssociation,
      scope,
      country: currentUser.country,
      city: currentUser.city,
      district: currentUser.district,
      itemTypes: itemTypes.trim(),
      priceHours: Math.max(0.25, Number(priceHours)),
      isActive: true,
    });
    setName('');
  };

  const activeDeliveries = orders.filter((o) => o.deliveryStatus !== 'none');

  return (
    <div className="space-y-6">
      <div className="border-b border-[#C5A45E]/30 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">Logistics & Delivery Network</h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-300">
          Register individual or association delivery capabilities by area scope, item type, and hour price.
        </p>
      </div>

      {!isAuthenticated ? (
        <div className="rounded-2xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Sign in with Google to Register Delivery Services</h2>
            <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-0.5">
              You can view registered couriers and active delivery routes below without logging in.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onRequireAuth?.('register as a delivery provider')}
            className="px-4 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold hover:bg-[#846526]"
          >
            Sign in with Google
          </button>
        </div>
      ) : (
      <form
        onSubmit={handleRegister}
        className="rounded-2xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] p-5 space-y-3"
      >
        <h2 className="text-sm font-semibold">Register Delivery Capability</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Courier / Association Delivery Name"
            required
            className="h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
          />
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as ScopeLevel)}
            className="h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
          >
            <option value="district">District ({currentUser.district})</option>
            <option value="city">City ({currentUser.city})</option>
            <option value="country">Country ({currentUser.country})</option>
            <option value="global">Global</option>
          </select>
          <input
            type="text"
            value={itemTypes}
            onChange={(e) => setItemTypes(e.target.value)}
            placeholder="Item types delivered"
            className="h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
          />
          <input
            type="number"
            min={0.25}
            step={0.25}
            value={priceHours}
            onChange={(e) => setPriceHours(Number(e.target.value))}
            placeholder="Price (Hours)"
            className="h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm font-mono-num"
          />
        </div>
        <div className="flex items-center justify-between pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={isAssociation}
              onChange={(e) => setIsAssociation(e.target.checked)}
              className="accent-[#9E7B32]"
            />
            <span>Registered as Logistics Association</span>
          </label>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#846526]"
          >
            <Plus className="w-4 h-4" /> Register Delivery Service
          </button>
        </div>
      </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-3">
          <h3 className="text-base font-semibold">Registered Delivery Providers ({providers.length})</h3>
          {providers.map((lp) => {
            const owner = users.find((u) => u.uid === lp.ownerUid);
            return (
              <div
                key={lp.id}
                className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-4 space-y-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono-num font-semibold text-[#8A6924] dark:text-[#E7C87E]">
                    {SCOPE_LABELS[lp.scope]} · {lp.district}, {lp.city}, {lp.country}
                  </span>
                  <span className="font-mono-num font-semibold">{lp.priceHours} hrs</span>
                </div>
                <div className="text-sm font-semibold inline-flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-[#9E7B32]" /> {lp.name}{' '}
                  {lp.isAssociation ? '(Association)' : '(Individual)'}
                </div>
                <div className="text-xs text-neutral-600 dark:text-neutral-300">
                  Delivers: {lp.itemTypes}
                </div>
                <UserBadge
                  uid={lp.ownerUid}
                  almUid={lp.ownerAlmUid}
                  name={lp.ownerName}
                  avatarUrl={owner?.avatarUrl}
                  isVerified={owner?.isVerified}
                  onSelectUser={onSelectUser}
                />
              </div>
            );
          })}
        </div>

        <div className="space-y-3">
          <h3 className="text-base font-semibold">
            Active Delivery Dispatches ({activeDeliveries.length})
          </h3>
          {activeDeliveries.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed border-[#C5A45E]/40 text-xs text-neutral-500">
              Select "Delivery Service" on any order in the Orders section to dispatch a courier.
            </div>
          ) : (
            activeDeliveries.map((ord) => (
              <div
                key={ord.id}
                className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-4 space-y-2"
              >
                <div className="flex justify-between text-xs font-mono-num">
                  <span className="font-semibold text-[#8A6924] dark:text-[#E7C87E]">
                    {ord.id} · {ord.itemNumber}
                  </span>
                  <span>{ord.deliveryStatus}</span>
                </div>
                <div className="text-sm font-semibold">{ord.itemTitle}</div>
                <div className="text-xs text-neutral-600 dark:text-neutral-300">
                  Courier: {ord.deliveryProviderName} ({ord.deliveryPriceHours}h) · To: {ord.buyerName} ({ord.city})
                </div>
                {isAuthenticated && ord.deliveryStatus !== 'delivered_confirmed' && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateOrder({
                        ...ord,
                        deliveryStatus: 'delivered_confirmed',
                        buyerConfirmed: true,
                        status: 'completed',
                      })
                    }
                    className="px-3.5 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Confirm Delivery Payment & Complete
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
