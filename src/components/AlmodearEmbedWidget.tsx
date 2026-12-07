import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Building2,
  CheckCircle2,
  Clock,
  Compass,
  Lock,
  LogIn,
  MapPin,
  Radio,
  ShoppingBag,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { executeAlmodearWidgetApi } from '../lib/almodearApiClient';
import { calculateAlmodearHourValue, SCOPE_LABELS } from '../lib/almodearFormula';
import {
  MarketListing,
  OrderRecord,
  PlatformConfig,
  ScopeLevel,
  UserProfile,
} from '../types/almodear';

export type WidgetUidMode = 'owner_to_user' | 'any_to_any';

export type AlmodearServiceId =
  | 'order_confirm'
  | 'p2p_pay'
  | 'client_time'
  | 'clients_batch'
  | 'time_availability'
  | 'service_location'
  | 'subscription_cancel'
  | 'listener_trigger';

export interface AlmodearWidgetServiceMeta {
  id: AlmodearServiceId;
  title: string;
  shortLabel: string;
  description: string;
  actionLabel: string;
}

export const ALMODEAR_WIDGET_SERVICES: AlmodearWidgetServiceMeta[] = [
  {
    id: 'order_confirm',
    title: 'Pay & Confirm Market Order',
    shortLabel: 'Order Pay',
    description: 'Select a market service or product and confirm payment under your UID.',
    actionLabel: 'Pay & Confirm Order',
  },
  {
    id: 'p2p_pay',
    title: 'Pay User Directly (Hours / USD)',
    shortLabel: 'Direct Pay',
    description: 'Send hours value directly from your UID to the other person UID.',
    actionLabel: 'Pay Hours Now',
  },
  {
    id: 'client_time',
    title: 'Confirm Client Service Time',
    shortLabel: 'Service Time',
    description: 'Record and confirm hours served between your UID and the other UID.',
    actionLabel: 'Confirm Service Time',
  },
  {
    id: 'clients_batch',
    title: 'Clients-to-Person Settlement',
    shortLabel: 'Settlement',
    description: 'Settle client or associate hours cleanly into the dealing UID.',
    actionLabel: 'Confirm Settlement',
  },
  {
    id: 'time_availability',
    title: 'Update Availability & Online Status',
    shortLabel: 'Availability',
    description: 'Publish your available hours and online/offline presence in your scope.',
    actionLabel: 'Save Availability',
  },
  {
    id: 'service_location',
    title: 'Share Service Scope & Location',
    shortLabel: 'Location',
    description: 'Sync District, City, Country, or Global service scope for your UID.',
    actionLabel: 'Sync Location',
  },
  {
    id: 'subscription_cancel',
    title: 'Cancel Next Subscription Cycle',
    shortLabel: 'Cancel Sub',
    description: 'Cancel the upcoming recurring installment or subscription under your UID.',
    actionLabel: 'Confirm Cancellation',
  },
  {
    id: 'listener_trigger',
    title: 'External Platform Notification',
    shortLabel: 'Notify Site',
    description: 'Connect and notify an external website when a payment or service completes.',
    actionLabel: 'Send Notification',
  },
];

export function normalizeWidgetMode(raw: string | null | undefined): WidgetUidMode {
  if (raw === 'any_to_any' || raw === 'manual') return 'any_to_any';
  return 'owner_to_user';
}

interface AlmodearEmbedWidgetProps {
  ownerUser: UserProfile;
  users: UserProfile[];
  listings: MarketListing[];
  orders: OrderRecord[];
  config: PlatformConfig;
  uidMode: WidgetUidMode;
  selectedServices?: AlmodearServiceId[];
  buttonLabel?: string;
  defaultOpen?: boolean;
  isAuthenticated?: boolean;
  onRequireAuth?: (actionLabel?: string) => void;
  onApiTriggered?: () => void;
  standalone?: boolean;
}

export const AlmodearEmbedWidget: React.FC<AlmodearEmbedWidgetProps> = ({
  ownerUser,
  users,
  listings,
  orders,
  config,
  uidMode,
  selectedServices,
  buttonLabel = 'Pay & Deal with Almodear',
  defaultOpen = false,
  isAuthenticated = false,
  onRequireAuth,
  onApiTriggered,
  standalone = false,
}) => {
  const activeServiceIds: AlmodearServiceId[] = useMemo(() => {
    if (selectedServices && selectedServices.length > 0) return selectedServices;
    return ALMODEAR_WIDGET_SERVICES.map((s) => s.id);
  }, [selectedServices]);

  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [activeService, setActiveService] = useState<AlmodearServiceId>(
    activeServiceIds[0] || 'order_confirm'
  );

  useEffect(() => {
    if (!activeServiceIds.includes(activeService)) {
      setActiveService(activeServiceIds[0] || 'order_confirm');
    }
  }, [activeServiceIds, activeService]);

  const [actorAlmUid, setActorAlmUid] = useState<string>(
    users.find((u) => u.almUid !== ownerUser.almUid)?.almUid || 'ALM-2'
  );
  const [targetAlmUid, setTargetAlmUid] = useState<string>(ownerUser.almUid);

  const resolvedTargetUid =
    uidMode === 'owner_to_user' ? ownerUser.almUid : targetAlmUid;

  const dealableListings = useMemo(() => {
    const owned = listings.filter((l) => l.ownerAlmUid === resolvedTargetUid);
    return owned.length > 0 ? owned : listings;
  }, [listings, resolvedTargetUid]);

  const [selectedItemNo, setSelectedItemNo] = useState<string>(
    dealableListings[0]?.itemNumber || listings[0]?.itemNumber || 'ITM-1001'
  );

  useEffect(() => {
    if (
      dealableListings.length > 0 &&
      !dealableListings.some((l) => l.itemNumber === selectedItemNo)
    ) {
      setSelectedItemNo(dealableListings[0].itemNumber);
    }
  }, [dealableListings, selectedItemNo]);

  const [quantity, setQuantity] = useState<number>(1);
  const [hoursVal, setHoursVal] = useState<number>(2);
  const [availabilityOnline, setAvailabilityOnline] = useState<boolean>(true);
  const [scopeChoice, setScopeChoice] = useState<ScopeLevel>('district');
  const [cancelOrderId, setCancelOrderId] = useState<string>(orders[0]?.id || 'ORD-502');
  const [listenerPlatform, setListenerPlatform] = useState('Partner Storefront');
  const [listenerUrl, setListenerUrl] = useState('https://hooks.almodear.network/widget');
  const [widgetStatus, setWidgetStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const scopedFormula = useMemo(() => {
    const hv = calculateAlmodearHourValue(listings, config);
    return {
      hourEquivalentUsd: hv.finalHourValueUsd,
      serviceClass: hv.serviceClass,
    };
  }, [listings, config]);

  const activeActorName =
    users.find((u) => u.almUid === actorAlmUid.trim())?.name || actorAlmUid.trim();
  const activeTargetUser = users.find((u) => u.almUid === resolvedTargetUid.trim());
  const activeTargetName = activeTargetUser?.name || resolvedTargetUid.trim();

  const callWidgetService = async (
    endpoint: string,
    payload: Record<string, unknown>,
    friendlyOkPrefix: string
  ) => {
    if (!isAuthenticated) {
      setWidgetStatus({
        ok: false,
        text: 'Google Sign-In is required to participate or confirm payments in Almodear.',
      });
      onRequireAuth?.('execute payments or service actions through the Almodear Widget');
      return;
    }
    setBusy(true);
    setWidgetStatus(null);
    const result = await executeAlmodearWidgetApi(endpoint, payload);
    if (!result.ok) {
      setWidgetStatus({ ok: false, text: result.error || 'Could not complete request.' });
    } else {
      setWidgetStatus({
        ok: true,
        text: `${friendlyOkPrefix} — ${result.record?.summary || 'Confirmed.'}`,
      });
      onApiTriggered?.();
    }
    setBusy(false);
  };

  const renderServiceIcon = (id: AlmodearServiceId) => {
    switch (id) {
      case 'order_confirm':
        return <ShoppingBag className="w-3.5 h-3.5 shrink-0" />;
      case 'p2p_pay':
        return <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />;
      case 'client_time':
        return <Clock className="w-3.5 h-3.5 shrink-0" />;
      case 'clients_batch':
        return <Users className="w-3.5 h-3.5 shrink-0" />;
      case 'time_availability':
        return <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />;
      case 'service_location':
        return <MapPin className="w-3.5 h-3.5 shrink-0" />;
      case 'subscription_cancel':
        return <XCircle className="w-3.5 h-3.5 shrink-0" />;
      case 'listener_trigger':
        return <Radio className="w-3.5 h-3.5 shrink-0" />;
    }
  };

  const activeMeta =
    ALMODEAR_WIDGET_SERVICES.find((s) => s.id === activeService) ||
    ALMODEAR_WIDGET_SERVICES[0];

  return (
    <div className={standalone ? 'max-w-md mx-auto space-y-3' : 'w-full space-y-3'}>
      {/* The General Embeddable Widget Trigger Button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          className="px-4 py-2.5 rounded-xl border border-[#C5A45E] bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-2 shadow-sm hover:bg-[#846526] transition-colors"
        >
          <Compass className="w-4 h-4 shrink-0" />
          <span>{buttonLabel}</span>
          <span className="px-1.5 py-0.5 rounded bg-black/20 font-mono-num text-[10px]">
            {uidMode === 'owner_to_user' ? ownerUser.almUid : 'Any UID ↔ Any UID'}
          </span>
        </button>

        {!isOpen && (
          <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Click button to open widget ({activeServiceIds.length} services ready)
          </span>
        )}
      </div>

      {/* Expanded Small User-Friendly Widget */}
      {isOpen && (
        <div className="rounded-2xl border border-[#C5A45E]/55 bg-white dark:bg-[#232323] text-black dark:text-white shadow-xl overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3 border-b border-[#C5A45E]/35 bg-[#FAF6EC] dark:bg-[#2A261E] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Compass className="w-5 h-5 text-[#9E7B32] dark:text-[#DFBE76] shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-brand text-xl text-[#8A6924] dark:text-[#E7C87E] leading-none">
                    Almodear
                  </span>
                  <span className="text-[10px] font-mono-num font-semibold text-neutral-600 dark:text-neutral-300">
                    · 1h = ${scopedFormula.hourEquivalentUsd} USD
                  </span>
                </div>
                <div className="text-[11px] text-neutral-600 dark:text-neutral-300 truncate">
                  {uidMode === 'owner_to_user'
                    ? `Dealing directly with ${ownerUser.name} (${ownerUser.almUid})`
                    : 'Any User UID ↔ Any User UID Services'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close Almodear widget"
              className="w-7 h-7 rounded-lg border border-[#C5A45E]/40 bg-white dark:bg-[#1B1B1B] flex items-center justify-center hover:border-[#9E7B32]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {!isAuthenticated && (
            <div className="px-4 py-2.5 border-b border-[#C5A45E]/30 bg-[#FAF6EC]/85 dark:bg-[#2A261E]/85 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-neutral-700 dark:text-neutral-200">
                <Lock className="w-3.5 h-3.5 text-[#9E7B32] shrink-0" />
                View-Only Preview · Sign in with Google to confirm actions.
              </span>
              {onRequireAuth && (
                <button
                  type="button"
                  onClick={() =>
                    onRequireAuth('execute payments or service actions through the Almodear Widget')
                  }
                  className="px-2.5 py-1 rounded-md bg-[#9E7B32] text-white font-semibold inline-flex items-center gap-1 hover:bg-[#846526]"
                >
                  <LogIn className="w-3 h-3" /> Sign in
                </button>
              )}
            </div>
          )}

          {/* Simple Two-UID Dealing Inputs */}
          <div className="px-4 py-3 border-b border-[#C5A45E]/20 bg-neutral-50/70 dark:bg-[#1B1B1B]/70 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-[10px] font-semibold uppercase tracking-wide text-neutral-600 dark:text-neutral-300">
                Your UID
              </label>
              <input
                type="text"
                value={actorAlmUid}
                onChange={(e) => setActorAlmUid(e.target.value)}
                placeholder="e.g. ALM-2"
                className="w-full h-8 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#232323] text-xs font-mono-num"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-semibold uppercase tracking-wide text-neutral-600 dark:text-neutral-300">
                {uidMode === 'owner_to_user'
                  ? 'Owner UID (Locked)'
                  : 'Dealing With UID'}
              </label>
              <input
                type="text"
                value={resolvedTargetUid}
                disabled={uidMode === 'owner_to_user'}
                onChange={(e) => setTargetAlmUid(e.target.value)}
                placeholder="e.g. ALM-1"
                className="w-full h-8 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#232323] text-xs font-mono-num disabled:opacity-75"
              />
            </div>
          </div>

          {/* Selected Services Pills */}
          <div className="px-3 py-2.5 border-b border-[#C5A45E]/20 flex flex-wrap gap-1.5 bg-white dark:bg-[#232323]">
            {activeServiceIds.map((id) => {
              const meta = ALMODEAR_WIDGET_SERVICES.find((s) => s.id === id);
              if (!meta) return null;
              const selected = activeService === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveService(id);
                    setWidgetStatus(null);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    selected
                      ? 'bg-[#9E7B32] text-white'
                      : 'bg-[#FAF6EC] dark:bg-[#2A261E] text-black dark:text-white border border-[#C5A45E]/30 hover:border-[#9E7B32]'
                  }`}
                >
                  {renderServiceIcon(id)}
                  {meta.shortLabel}
                </button>
              );
            })}
          </div>

          {/* User-Friendly Action Panel for Active Selected Service */}
          <div className="p-4 space-y-3 text-xs">
            <div className="space-y-0.5">
              <div className="text-sm font-semibold text-[#8A6924] dark:text-[#E7C87E]">
                {activeMeta.title}
              </div>
              <p className="text-[11px] text-neutral-600 dark:text-neutral-300">
                {activeMeta.description}
              </p>
            </div>

            {activeService === 'order_confirm' && (
              <div className="space-y-2.5">
                {dealableListings.length === 0 ? (
                  <div className="p-3 rounded-xl border border-dashed border-[#C5A45E]/40 text-neutral-500">
                    Enter an item code manually or create a listing in Market first.
                    <input
                      type="text"
                      value={selectedItemNo}
                      onChange={(e) => setSelectedItemNo(e.target.value)}
                      placeholder="ITM-1001"
                      className="mt-2 w-full h-8 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] font-mono-num"
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {dealableListings.map((item) => {
                      const usdWorth = Number(
                        (item.hoursCost * quantity * scopedFormula.hourEquivalentUsd).toFixed(2)
                      );
                      const isPicked = selectedItemNo === item.itemNumber;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedItemNo(item.itemNumber)}
                          className={`w-full text-left p-2.5 rounded-xl border transition-colors flex items-center justify-between gap-2 ${
                            isPicked
                              ? 'border-[#9E7B32] bg-[#FAF6EC] dark:bg-[#2A261E]'
                              : 'border-[#C5A45E]/30 hover:border-[#9E7B32]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-mono-num text-[10px] text-[#8A6924] dark:text-[#E7C87E]">
                              {item.itemNumber} · {SCOPE_LABELS[item.scope]} · {item.kind}
                            </div>
                            <div className="font-semibold truncate">{item.title}</div>
                          </div>
                          <div className="text-right font-mono-num shrink-0">
                            <div className="font-semibold">{(item.hoursCost * quantity).toFixed(1)}h</div>
                            <div className="text-[10px] text-neutral-500">${usdWorth} USD</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">Quantity</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                    className="w-20 h-8 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] font-mono-num"
                  />
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    callWidgetService(
                      '/api/almodear/order-confirm',
                      {
                        buyerAlmUid: actorAlmUid.trim(),
                        buyerName: activeActorName,
                        sellerAlmUid: resolvedTargetUid.trim(),
                        itemNumber: selectedItemNo,
                        quantity,
                      },
                      'Order payment confirmed'
                    )
                  }
                  className="w-full h-9 px-3 rounded-lg bg-[#9E7B32] text-white font-semibold hover:bg-[#846526]"
                >
                  {activeMeta.actionLabel} ({actorAlmUid} → {resolvedTargetUid})
                </button>
              </div>
            )}

            {activeService === 'p2p_pay' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-[#C5A45E]/30 bg-[#FAF6EC]/60 dark:bg-[#2A261E]/60">
                  <div>
                    <div className="font-semibold">Payment Amount</div>
                    <div className="text-[11px] text-neutral-600 dark:text-neutral-300 font-mono-num">
                      Value: ${(hoursVal * scopedFormula.hourEquivalentUsd).toFixed(2)} USD
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0.5}
                      step={0.5}
                      value={hoursVal}
                      onChange={(e) => setHoursVal(Math.max(0.5, Number(e.target.value)))}
                      className="w-20 h-8 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] font-mono-num"
                    />
                    <span className="text-[11px] font-semibold">hrs</span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    callWidgetService(
                      '/api/almodear/p2p-payment',
                      {
                        senderAlmUid: actorAlmUid.trim(),
                        senderName: activeActorName,
                        recipientAlmUid: resolvedTargetUid.trim(),
                        hoursAmount: hoursVal,
                        itemNumbers: selectedItemNo ? [selectedItemNo] : [],
                      },
                      'Direct payment sent'
                    )
                  }
                  className="w-full h-9 px-3 rounded-lg bg-[#9E7B32] text-white font-semibold hover:bg-[#846526]"
                >
                  Pay {hoursVal}h (${(hoursVal * scopedFormula.hourEquivalentUsd).toFixed(2)} USD) to {resolvedTargetUid}
                </button>
              </div>
            )}

            {activeService === 'client_time' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">Service Hours Completed</span>
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={hoursVal}
                    onChange={(e) => setHoursVal(Math.max(0.5, Number(e.target.value)))}
                    className="w-24 h-8 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] font-mono-num"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    callWidgetService(
                      '/api/almodear/client-time',
                      {
                        providerAlmUid: resolvedTargetUid.trim(),
                        providerName: activeTargetName,
                        clientAlmUid: actorAlmUid.trim(),
                        durationHours: hoursVal,
                        serviceTitle: selectedItemNo || 'Network Service',
                      },
                      'Service time confirmed'
                    )
                  }
                  className="w-full h-9 px-3 rounded-lg bg-[#9E7B32] text-white font-semibold hover:bg-[#846526]"
                >
                  Confirm {hoursVal}h Served ({resolvedTargetUid} → {actorAlmUid})
                </button>
              </div>
            )}

            {activeService === 'clients_batch' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">Settlement Hours</span>
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={hoursVal}
                    onChange={(e) => setHoursVal(Math.max(0.5, Number(e.target.value)))}
                    className="w-24 h-8 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] font-mono-num"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    callWidgetService(
                      '/api/almodear/clients-to-person',
                      {
                        recipientAlmUid: resolvedTargetUid.trim(),
                        recipientName: activeTargetName,
                        transfers: [{ fromAlmUid: actorAlmUid.trim(), hours: hoursVal }],
                      },
                      'Settlement confirmed'
                    )
                  }
                  className="w-full h-9 px-3 rounded-lg bg-[#9E7B32] text-white font-semibold hover:bg-[#846526]"
                >
                  Confirm Settlement ({hoursVal}h → {resolvedTargetUid})
                </button>
              </div>
            )}

            {activeService === 'time_availability' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium">Available Hours</label>
                    <input
                      type="number"
                      min={0}
                      max={24}
                      step={0.5}
                      value={hoursVal}
                      onChange={(e) => setHoursVal(Math.max(0, Number(e.target.value)))}
                      className="w-full h-8 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] font-mono-num"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium">Status</label>
                    <select
                      value={availabilityOnline ? 'online' : 'offline'}
                      onChange={(e) => setAvailabilityOnline(e.target.value === 'online')}
                      className="w-full h-8 px-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B]"
                    >
                      <option value="online">Online &amp; Available</option>
                      <option value="offline">Offline / Break</option>
                    </select>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    callWidgetService(
                      '/api/almodear/time-availability',
                      {
                        almUid: actorAlmUid.trim(),
                        userName: activeActorName,
                        hours: hoursVal,
                        isOnline: availabilityOnline,
                        scope: scopeChoice,
                      },
                      'Availability updated'
                    )
                  }
                  className="w-full h-9 px-3 rounded-lg bg-[#9E7B32] text-white font-semibold hover:bg-[#846526]"
                >
                  Save Availability for {actorAlmUid}
                </button>
              </div>
            )}

            {activeService === 'service_location' && (
              <div className="space-y-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium">Active Scope Level</label>
                  <select
                    value={scopeChoice}
                    onChange={(e) => setScopeChoice(e.target.value as ScopeLevel)}
                    className="w-full h-8 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B]"
                  >
                    <option value="district">District ({ownerUser.district})</option>
                    <option value="city">City ({ownerUser.city})</option>
                    <option value="country">Country ({ownerUser.country})</option>
                    <option value="global">Global Network</option>
                  </select>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    callWidgetService(
                      '/api/almodear/service-location',
                      {
                        almUid: actorAlmUid.trim(),
                        userName: activeActorName,
                        scope: scopeChoice,
                        country: ownerUser.country,
                        city: ownerUser.city,
                        district: ownerUser.district,
                        lat: ownerUser.lat,
                        lng: ownerUser.lng,
                      },
                      'Service location synced'
                    )
                  }
                  className="w-full h-9 px-3 rounded-lg bg-[#9E7B32] text-white font-semibold hover:bg-[#846526]"
                >
                  Sync {SCOPE_LABELS[scopeChoice]} Scope Location
                </button>
              </div>
            )}

            {activeService === 'subscription_cancel' && (
              <div className="space-y-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium">Subscription Order ID</label>
                  <input
                    type="text"
                    value={cancelOrderId}
                    onChange={(e) => setCancelOrderId(e.target.value)}
                    placeholder="ORD-502"
                    className="w-full h-8 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] font-mono-num"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    callWidgetService(
                      '/api/almodear/subscription-cancel',
                      {
                        buyerAlmUid: actorAlmUid.trim(),
                        buyerName: activeActorName,
                        orderId: cancelOrderId,
                        itemNumber: selectedItemNo,
                      },
                      'Next subscription cycle cancelled'
                    )
                  }
                  className="w-full h-9 px-3 rounded-lg border border-red-500/60 bg-red-600 text-white font-semibold hover:bg-red-700"
                >
                  Confirm Subscription Cancellation ({actorAlmUid})
                </button>
              </div>
            )}

            {activeService === 'listener_trigger' && (
              <div className="space-y-2">
                <input
                  type="text"
                  value={listenerPlatform}
                  onChange={(e) => setListenerPlatform(e.target.value)}
                  placeholder="External Platform Name"
                  className="w-full h-8 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B]"
                />
                <input
                  type="url"
                  value={listenerUrl}
                  onChange={(e) => setListenerUrl(e.target.value)}
                  placeholder="https://external-site/webhook"
                  className="w-full h-8 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B]"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      callWidgetService(
                        '/api/almodear/listener/register',
                        {
                          almUid: resolvedTargetUid.trim(),
                          userName: activeTargetName,
                          platformName: listenerPlatform,
                          webhookUrl: listenerUrl,
                          eventTypes: ['payment.confirmed', 'service.completed'],
                        },
                        'Listener connected'
                      )
                    }
                    className="flex-1 h-9 rounded-lg border border-[#9E7B32] text-[#8A6924] dark:text-[#E7C87E] font-semibold"
                  >
                    Connect Site
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      callWidgetService(
                        '/api/almodear/listener/trigger',
                        {
                          almUid: actorAlmUid.trim(),
                          userName: activeActorName,
                          eventType: 'payment.confirmed',
                          payload: {
                            targetUid: resolvedTargetUid.trim(),
                            itemNumber: selectedItemNo,
                            hours: hoursVal,
                          },
                        },
                        'Notification sent'
                      )
                    }
                    className="flex-1 h-9 rounded-lg bg-[#9E7B32] text-white font-semibold"
                  >
                    Send Notification
                  </button>
                </div>
              </div>
            )}

            {widgetStatus && (
              <div
                className={`p-2.5 rounded-xl border text-[11px] font-medium flex items-start gap-2 ${
                  widgetStatus.ok
                    ? 'border-[#C5A45E]/50 bg-[#FAF6EC] dark:bg-[#2A261E] text-black dark:text-white'
                    : 'border-red-400/50 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
                }`}
              >
                <Building2 className="w-3.5 h-3.5 text-[#9E7B32] shrink-0 mt-0.5" />
                <span>{widgetStatus.text}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
