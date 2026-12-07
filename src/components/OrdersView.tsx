import React, { useState } from 'react';
import { CheckCircle2, Layers, Truck, XCircle } from 'lucide-react';
import { SCOPE_LABELS } from '../lib/almodearFormula';
import { LogisticsProvider, OrderRecord, UserProfile } from '../types/almodear';
import { GuestViewOnlyCard } from './GoogleAuthModal';
import { UserBadge } from './UserBadge';

interface OrdersViewProps {
  orders: OrderRecord[];
  logistics: LogisticsProvider[];
  currentUser: UserProfile;
  users: UserProfile[];
  isAuthenticated?: boolean;
  onRequireAuth?: (actionLabel?: string) => void;
  onUpdateOrder: (order: OrderRecord) => void;
  onSelectUser: (uid: string) => void;
  onOpenBatchModal: () => void;
}

export const OrdersView: React.FC<OrdersViewProps> = ({
  orders,
  logistics,
  currentUser,
  users,
  isAuthenticated = false,
  onRequireAuth,
  onUpdateOrder,
  onSelectUser,
  onOpenBatchModal,
}) => {
  const [unfoldedOrderId, setUnfoldedOrderId] = useState<string | null>(null);

  const getUser = (uid: string) => users.find((u) => u.uid === uid);

  const matchingCouriers = (order: OrderRecord) =>
    logistics.filter((lp) => {
      if (!lp.isActive) return false;
      if (lp.scope === 'global') return true;
      if (lp.scope === 'country') return lp.country === order.country;
      if (lp.scope === 'city') return lp.country === order.country && lp.city === order.city;
      return lp.country === order.country && lp.city === order.city && lp.district === order.district;
    });

  if (!isAuthenticated) {
    return (
      <GuestViewOnlyCard
        title="Sign in with Google to Manage Orders & Deliveries"
        description="Viewing personal orders, confirming service completion, managing installment/subscription plans, and dispatching batch payouts require Google Sign-In."
        onSignInClick={() => onRequireAuth?.('view and manage your orders and batch payouts')}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#C5A45E]/30 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Orders, Subscriptions & Delivery</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            Confirm received services, manage installments/subscriptions, or dispatch local delivery.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenBatchModal}
          className="px-4 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#846526]"
        >
          <Layers className="w-4 h-4" /> Saved Batch Payment Dialog
        </button>
      </div>

      {orders.length === 0 ? (
        <div className="p-8 rounded-2xl border border-dashed border-[#C5A45E]/45 text-center text-sm text-neutral-500">
          No orders recorded yet. Browse the Market to deal using your earned hours USD value.
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const buyer = getUser(order.buyerUid);
            const seller = getUser(order.sellerUid);
            const couriers = matchingCouriers(order);
            const isUnfolded = unfoldedOrderId === order.id;

            return (
              <div
                key={order.id}
                className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="text-xs font-mono-num text-[#8A6924] dark:text-[#E7C87E] font-semibold">
                      {order.id} · {order.itemNumber} · {SCOPE_LABELS[order.scope]} ({order.city})
                    </div>
                    <h3 className="text-base font-semibold">{order.itemTitle}</h3>
                  </div>
                  <div className="text-right text-xs font-mono-num tabular-nums">
                    <div className="font-semibold">
                      {order.totalHours} hrs (${(order.totalUsdValue || 0).toLocaleString()} USD) · {order.paymentMode.replace('_', ' ')}
                    </div>
                    <div className="text-neutral-600 dark:text-neutral-300">
                      Status: {order.status} · {order.createdAt}
                    </div>
                  </div>
                </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-b border-[#C5A45E]/20 py-3">
                <div className="flex flex-wrap items-center gap-6">
                  <div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Buyer</div>
                    <UserBadge
                      uid={order.buyerUid}
                      almUid={order.buyerAlmUid}
                      name={order.buyerName}
                      avatarUrl={buyer?.avatarUrl}
                      isVerified={buyer?.isVerified}
                      onSelectUser={onSelectUser}
                    />
                  </div>
                  <div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Provider</div>
                    <UserBadge
                      uid={order.sellerUid}
                      almUid={order.sellerAlmUid}
                      name={order.sellerName}
                      avatarUrl={seller?.avatarUrl}
                      isVerified={seller?.isVerified}
                      onSelectUser={onSelectUser}
                    />
                  </div>
                </div>

                <div className="text-xs font-mono-num tabular-nums space-y-1 text-right">
                  {order.paymentMode === 'installment' && (
                    <div>
                      Installments: {order.installmentsPaid} / {order.installmentsTotal} paid
                    </div>
                  )}
                  {order.paymentMode === 'subscription' && (
                    <div>
                      Subscription ({order.subscriptionInterval}):{' '}
                      {order.subscriptionActive ? 'Active' : 'Cancelled for next cycle'}
                    </div>
                  )}
                  {order.deliveryProviderName && (
                    <div>
                      Delivery: {order.deliveryProviderName} ({order.deliveryPriceHours}h) ·{' '}
                      {order.deliveryStatus}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!order.buyerConfirmed && order.status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateOrder({
                        ...order,
                        buyerConfirmed: true,
                        status:
                          order.deliveryStatus === 'requested' || order.deliveryStatus === 'in_transit'
                            ? order.status
                            : 'completed',
                      })
                    }
                    className="px-3.5 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#846526]"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Confirm Service Received
                  </button>
                )}

                {order.paymentMode === 'installment' &&
                  order.installmentsPaid < order.installmentsTotal && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateOrder({
                          ...order,
                          installmentsPaid: order.installmentsPaid + 1,
                        })
                      }
                      className="px-3.5 py-2 rounded-lg border border-[#9E7B32] text-[#8A6924] dark:text-[#E7C87E] text-xs font-semibold"
                    >
                      Pay Next Installment ({order.installmentsPaid + 1}/{order.installmentsTotal})
                    </button>
                  )}

                {order.paymentMode === 'subscription' && order.subscriptionActive && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateOrder({
                        ...order,
                        subscriptionActive: false,
                      })
                    }
                    className="px-3.5 py-2 rounded-lg border border-red-500/50 text-red-600 dark:text-red-400 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Cancel Next Subscription ({currentUser.almUid})
                  </button>
                )}

                {order.deliveryStatus === 'none' && order.status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={() => setUnfoldedOrderId(isUnfolded ? null : order.id)}
                    className="px-3.5 py-2 rounded-lg border border-[#C5A45E]/50 bg-[#FAF6EC] dark:bg-[#2A261E] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Truck className="w-3.5 h-3.5 text-[#9E7B32] dark:text-[#DFBE76]" />
                    Delivery Service ({couriers.length})
                  </button>
                )}

                {(order.deliveryStatus === 'requested' || order.deliveryStatus === 'in_transit') && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateOrder({
                        ...order,
                        deliveryStatus: 'delivered_confirmed',
                        buyerConfirmed: true,
                        status: 'completed',
                      })
                    }
                    className="px-3.5 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Delivery Confirm Payment & Complete
                  </button>
                )}
              </div>

              {isUnfolded && (
                <div className="rounded-xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] p-4 space-y-2.5">
                  <div className="text-xs font-semibold">
                    Available Delivery Services in {order.city}, {order.country}
                  </div>
                  {couriers.length === 0 ? (
                    <div className="text-xs text-neutral-600 dark:text-neutral-300">
                      No active logistics providers registered in this area yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {couriers.map((lp) => (
                        <div
                          key={lp.id}
                          className="p-3 rounded-xl border border-[#C5A45E]/35 bg-white dark:bg-[#1B1B1B] flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">{lp.name}</div>
                            <div className="text-[11px] text-neutral-600 dark:text-neutral-300 truncate">
                              {SCOPE_LABELS[lp.scope]} · {lp.itemTypes}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateOrder({
                                ...order,
                                deliveryProviderId: lp.id,
                                deliveryProviderName: lp.name,
                                deliveryPriceHours: lp.priceHours,
                                deliveryStatus: 'requested',
                                status: 'delivered',
                              });
                              setUnfoldedOrderId(null);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold shrink-0"
                          >
                            Select ({lp.priceHours}h)
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
