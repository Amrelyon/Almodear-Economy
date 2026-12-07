import React, { useMemo, useRef, useState } from 'react';
import { Edit3, MapPin, Plus, ToggleLeft, ToggleRight } from 'lucide-react';
import {
  calculateAlmodearHourValue,
  calculateHourValue,
  JOB_SUGGESTIONS,
  PRODUCT_SUGGESTIONS,
  SCOPE_LABELS,
  SERVICE_SUGGESTIONS,
} from '../lib/almodearFormula';
import {
  ListingDirection,
  ListingKind,
  MarketListing,
  MediaType,
  PlatformConfig,
  ScopeLevel,
  UserProfile,
} from '../types/almodear';
import { PinLocationPicker } from './PinLocationPicker';
import { UserBadge } from './UserBadge';

interface SupplyDemandViewProps {
  listings: MarketListing[];
  currentUser: UserProfile;
  users: UserProfile[];
  config: PlatformConfig;
  isDark?: boolean;
  isAuthenticated?: boolean;
  onRequireAuth?: (actionLabel?: string) => void;
  onAddListing: (listing: MarketListing) => void;
  onUpdateListing: (listing: MarketListing) => void;
  onSelectUser: (uid: string) => void;
}

export const SupplyDemandView: React.FC<SupplyDemandViewProps> = ({
  listings,
  currentUser,
  users,
  config,
  isDark = false,
  isAuthenticated = false,
  onRequireAuth,
  onAddListing,
  onUpdateListing,
  onSelectUser,
}) => {
  const [kindTab, setKindTab] = useState<ListingKind>('service');
  const [scopeFilter, setScopeFilter] = useState<'all' | ScopeLevel>('all');

  const [direction, setDirection] = useState<ListingDirection>('supply');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Energy & Engineering');
  const [description, setDescription] = useState('');
  const [specs, setSpecs] = useState('');
  const [scope, setScope] = useState<ScopeLevel>('district');
  const [country, setCountry] = useState(currentUser.country);
  const [city, setCity] = useState(currentUser.city);
  const [district, setDistrict] = useState(currentUser.district);
  const [lat, setLat] = useState(currentUser.lat);
  const [lng, setLng] = useState(currentUser.lng);
  const [inventory, setInventory] = useState(5);
  const [hoursCost, setHoursCost] = useState(2);
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaType, setMediaType] = useState<MediaType>('none');
  const [allowInstallments, setAllowInstallments] = useState(true);
  const [maxInstallments, setMaxInstallments] = useState(3);
  const [allowSubscription, setAllowSubscription] = useState(false);
  const [subscriptionInterval, setSubscriptionInterval] = useState<'monthly' | 'yearly' | 'none'>('none');
  const [editingId, setEditingId] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  const suggestions =
    kindTab === 'service'
      ? SERVICE_SUGGESTIONS
      : kindTab === 'product'
      ? PRODUCT_SUGGESTIONS
      : JOB_SUGGESTIONS;

  const userLookup = useMemo(() => {
    const map: Record<string, UserProfile> = {};
    for (const u of users) map[u.uid] = u;
    return map;
  }, [users]);

  const scopedListings = useMemo(() => {
    return listings.filter((l) => {
      if (l.kind !== kindTab) return false;
      if (scopeFilter !== 'all' && l.scope !== scopeFilter) return false;
      return true;
    });
  }, [listings, kindTab, scopeFilter]);

  const supplies = scopedListings.filter((l) => l.direction === 'supply');
  const demands = scopedListings.filter((l) => l.direction === 'demand');

  const valuation = calculateHourValue(
    demands.length,
    supplies.filter((s) => s.isAvailable).length,
    config
  );
  const hv = calculateAlmodearHourValue(listings, config, { kind: kindTab });

  const resetPinAndMeta = () => {
    setCountry(currentUser.country);
    setCity(currentUser.city);
    setDistrict(currentUser.district);
    setLat(currentUser.lat);
    setLng(currentUser.lng);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireAuth?.('add or update Supply & Demand listings');
      return;
    }
    if (!title.trim()) return;

    const cleanCountry = country.trim() || currentUser.country;
    const cleanCity = city.trim() || currentUser.city;
    const cleanDistrict = district.trim() || currentUser.district;

    if (editingId) {
      const existing = listings.find((l) => l.id === editingId);
      if (existing) {
        onUpdateListing({
          ...existing,
          direction,
          kind: kindTab,
          title: title.trim(),
          category: category.trim() || 'General',
          description: description.trim(),
          specs: specs.trim(),
          scope,
          country: cleanCountry,
          city: cleanCity,
          district: cleanDistrict,
          lat,
          lng,
          inventory: Math.max(0, Number(inventory)),
          hoursCost: Math.max(0, Number(hoursCost)),
          mediaUrl: mediaUrl.trim(),
          mediaType,
          allowInstallments,
          maxInstallments,
          allowSubscription,
          subscriptionInterval: allowSubscription
            ? subscriptionInterval === 'none'
              ? 'monthly'
              : subscriptionInterval
            : 'none',
        });
      }
      setEditingId(null);
    } else {
      const nextNum = 1001 + listings.length;
      const newItem: MarketListing = {
        id: `lst-${Date.now()}`,
        itemNumber: `ITM-${nextNum}`,
        ownerUid: currentUser.uid,
        ownerAlmUid: currentUser.almUid,
        ownerName: currentUser.name,
        ownerAvatar: currentUser.avatarUrl,
        direction,
        kind: kindTab,
        title: title.trim(),
        category: category.trim() || 'General',
        description: description.trim() || 'Community supply/demand listing.',
        scope,
        country: cleanCountry,
        city: cleanCity,
        district: cleanDistrict,
        lat,
        lng,
        mediaUrl: mediaUrl.trim(),
        mediaType,
        specs: specs.trim() || 'Standard community delivery & quality assurance.',
        inventory: Math.max(0, Number(inventory)),
        salesCount: 0,
        hoursCost: Math.max(0.5, Number(hoursCost)),
        allowInstallments,
        maxInstallments,
        allowSubscription,
        subscriptionInterval: allowSubscription
          ? subscriptionInterval === 'none'
            ? 'monthly'
            : subscriptionInterval
          : 'none',
        isAvailable: true,
        adMediaUrl: mediaUrl.trim(),
        adMediaType: mediaType,
      };
      onAddListing(newItem);
    }
    setTitle('');
    setDescription('');
    setSpecs('');
    setMediaUrl('');
    resetPinAndMeta();
  };

  const startEdit = (item: MarketListing) => {
    setEditingId(item.id);
    setKindTab(item.kind);
    setDirection(item.direction);
    setTitle(item.title);
    setCategory(item.category);
    setDescription(item.description);
    setSpecs(item.specs);
    setScope(item.scope);
    setCountry(item.country);
    setCity(item.city);
    setDistrict(item.district);
    setLat(item.lat);
    setLng(item.lng);
    setInventory(item.inventory);
    setHoursCost(item.hoursCost);
    setMediaUrl(item.mediaUrl);
    setMediaType(item.mediaType);
    setAllowInstallments(item.allowInstallments);
    setMaxInstallments(item.maxInstallments);
    setAllowSubscription(item.allowSubscription);
    setSubscriptionInterval(item.subscriptionInterval);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#C5A45E]/30 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Supply & Demand Network</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            Serve to be served without money — match Services, Products, and Jobs across scopes.
          </p>
        </div>

        {/* Scope Filter */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'global', 'country', 'city', 'district'] as const).map((sc) => (
            <button
              key={sc}
              type="button"
              onClick={() => setScopeFilter(sc)}
              className={`h-9 px-3 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                scopeFilter === sc
                  ? 'bg-[#9E7B32] text-white border-[#9E7B32]'
                  : 'bg-[#FAF6EC] dark:bg-[#2A261E] text-black dark:text-white border-[#C5A45E]/40'
              }`}
            >
              {sc === 'all' ? 'All Scopes' : SCOPE_LABELS[sc]}
            </button>
          ))}
        </div>
      </div>

      {/* Category Tabs: Service / Product / Job */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex p-1 rounded-xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] gap-1">
          {(['service', 'product', 'job'] as ListingKind[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKindTab(k)}
              className={`px-4 py-2 rounded-lg text-xs font-semibold capitalize transition-colors whitespace-nowrap ${
                kindTab === k
                  ? 'bg-[#9E7B32] text-white'
                  : 'text-black dark:text-white hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              {k} Supply & Demand
            </button>
          ))}
        </div>

        <div className="px-4 py-2 rounded-xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] text-xs flex flex-wrap items-center gap-4 tabular-nums">
          <span>
            Demand: <strong>{demands.length}</strong>
          </span>
          <span>
            Supply: <strong>{supplies.filter((s) => s.isAvailable).length}</strong>
          </span>
          <span>
            Scope: <strong>{valuation.serviceClass} (${valuation.hourEquivalentUsd})</strong>
          </span>
          <span>
            Final HV: <strong className="text-[#8A6924] dark:text-[#E7C87E]">${hv.finalHourValueUsd.toFixed(2)}/hr</strong>
          </span>
        </div>
      </div>

      {/* Add / Edit Supply or Demand Form (Google Sign-In required to post) */}
      {!isAuthenticated ? (
        <div className="rounded-2xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Sign in with Google to Add or Pin Listings</h2>
            <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-0.5">
              You can view all Service, Product, and Job Supply &amp; Demand lists below without logging in. Sign in with Google to add yours or pin them on the map.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onRequireAuth?.('post and pin Supply & Demand listings')}
            className="px-4 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold hover:bg-[#846526]"
          >
            Sign in with Google
          </button>
        </div>
      ) : (
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className="rounded-2xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">
            {editingId ? 'Edit Listing & Item Specifications' : `Add ${kindTab} Supply or Demand`}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDirection('supply')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                direction === 'supply'
                  ? 'bg-[#9E7B32] text-white border-[#9E7B32]'
                  : 'bg-white dark:bg-[#1B1B1B] text-black dark:text-white border-[#C5A45E]/40'
              }`}
            >
              {kindTab === 'service' ? 'I Do / Supply' : kindTab === 'product' ? 'I Make / Supply' : 'Job I Offer'}
            </button>
            <button
              type="button"
              onClick={() => setDirection('demand')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                direction === 'demand'
                  ? 'bg-[#9E7B32] text-white border-[#9E7B32]'
                  : 'bg-white dark:bg-[#1B1B1B] text-black dark:text-white border-[#C5A45E]/40'
              }`}
            >
              {kindTab === 'service' ? 'I Need / Demand' : kindTab === 'product' ? 'I Want / Demand' : 'Job I Want'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium">Title or Pick from List</label>
            <input
              type="text"
              list={`suggestions-${kindTab}`}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`Select or type a ${kindTab}...`}
              required
              className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
            />
            <datalist id={`suggestions-${kindTab}`}>
              {suggestions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium">Area Scope</label>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as ScopeLevel)}
              className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
            >
              <option value="district">District ({currentUser.district})</option>
              <option value="city">City ({currentUser.city})</option>
              <option value="country">Country ({currentUser.country})</option>
              <option value="global">Global</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-xs font-medium">Hours Value</label>
              <input
                type="number"
                min={0.5}
                step={0.5}
                value={hoursCost}
                onChange={(e) => setHoursCost(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm font-mono-num"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Inventory</label>
              <input
                type="number"
                min={0}
                value={inventory}
                onChange={(e) => setInventory(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm font-mono-num"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            value={specs}
            onChange={(e) => setSpecs(e.target.value)}
            placeholder="Item specification & deliverables"
            className="h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
          />
          <input
            type="url"
            value={mediaUrl}
            onChange={(e) => setMediaUrl(e.target.value)}
            placeholder="Picture or Video link (optional)"
            className="h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
          />
          <select
            value={mediaType}
            onChange={(e) => setMediaType(e.target.value as MediaType)}
            className="h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
          >
            <option value="none">No Media Attachment</option>
            <option value="image">Picture Link</option>
            <option value="video">Video Link</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium">Pin Country</label>
            <input
              type="text"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              placeholder="Country"
              className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Pin City</label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City"
              className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Pin District</label>
            <input
              type="text"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              placeholder="District"
              className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
            />
          </div>
        </div>

        <PinLocationPicker
          lat={lat}
          lng={lng}
          onChange={(nextLat, nextLng) => {
            setLat(nextLat);
            setLng(nextLng);
          }}
          isDark={isDark}
          label="Service / Listing Map Pin"
          helperText="Click on the map, drag the pin, or tap GPS to pin exactly where this service, product, or job is offered or needed."
          profilePin={{ lat: currentUser.lat, lng: currentUser.lng, label: currentUser.city }}
          heightClass="h-48"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={allowInstallments}
                onChange={(e) => setAllowInstallments(e.target.checked)}
                className="accent-[#9E7B32]"
              />
              <span>Allow Installments</span>
            </label>
            {allowInstallments && (
              <select
                value={maxInstallments}
                onChange={(e) => setMaxInstallments(Number(e.target.value))}
                className="h-8 px-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B]"
              >
                {[2, 3, 4, 6, 12].map((n) => (
                  <option key={n} value={n}>
                    Up to {n}x
                  </option>
                ))}
              </select>
            )}
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={allowSubscription}
                onChange={(e) => setAllowSubscription(e.target.checked)}
                className="accent-[#9E7B32]"
              />
              <span>Subscription Option</span>
            </label>
            {allowSubscription && (
              <select
                value={subscriptionInterval === 'none' ? 'monthly' : subscriptionInterval}
                onChange={(e) =>
                  setSubscriptionInterval(e.target.value as 'monthly' | 'yearly')
                }
                className="h-8 px-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B]"
              >
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            )}
          </div>

          <div className="flex items-center gap-2">
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setTitle('');
                  setDescription('');
                  setSpecs('');
                  setMediaUrl('');
                  resetPinAndMeta();
                }}
                className="px-4 py-2 rounded-lg border border-neutral-400 text-xs font-medium"
              >
                Cancel Edit
              </button>
            )}
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#846526]"
            >
              <Plus className="w-4 h-4" />
              {editingId ? 'Save Item & Pin Changes' : 'Add to List & Pin on Map'}
            </button>
          </div>
        </div>
      </form>
      )}

      {/* Two-Column Supply & Demand Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[
          { heading: `Supply (${supplies.length})`, items: supplies },
          { heading: `Demand (${demands.length})`, items: demands },
        ].map((col) => (
          <div key={col.heading} className="space-y-3">
            <h3 className="text-base font-semibold border-b border-[#C5A45E]/30 pb-2">
              {col.heading}
            </h3>
            {col.items.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-[#C5A45E]/40 text-xs text-neutral-500 dark:text-neutral-400">
                No {kindTab} entries in this scope yet.
              </div>
            ) : (
              col.items.map((item) => {
                const owner = userLookup[item.ownerUid];
                const isOwner = item.ownerUid === currentUser.uid;
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-[#C5A45E]/35 bg-white dark:bg-[#232323] p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono-num font-semibold text-[#8A6924] dark:text-[#E7C87E]">
                        {item.itemNumber} · {SCOPE_LABELS[item.scope]} · {item.city}
                      </span>
                      <span className="font-mono-num">
                        {item.hoursCost}h · Inv {item.inventory} · Sold {item.salesCount}
                      </span>
                    </div>
                    <div className="text-sm font-semibold">{item.title}</div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-300">
                      {item.specs || item.description}
                    </p>
                    <div className="text-[11px] font-mono-num text-neutral-500 dark:text-neutral-400 inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-[#9E7B32]" />
                      <span>
                        Pin: {item.lat.toFixed(4)}, {item.lng.toFixed(4)} ({item.district}, {item.country})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <UserBadge
                        uid={item.ownerUid}
                        almUid={item.ownerAlmUid}
                        name={item.ownerName}
                        avatarUrl={owner?.avatarUrl || item.ownerAvatar}
                        isVerified={owner?.isVerified}
                        isOnline={owner?.isOnline}
                        onSelectUser={onSelectUser}
                      />
                      {isOwner && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateListing({ ...item, isAvailable: !item.isAvailable })
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] text-xs font-medium inline-flex items-center gap-1"
                          >
                            {item.isAvailable ? (
                              <>
                                <ToggleRight className="w-4 h-4 text-[#9E7B32]" /> Available
                              </>
                            ) : (
                              <>
                                <ToggleLeft className="w-4 h-4" /> Offline
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#9E7B32] text-white text-xs font-medium inline-flex items-center gap-1"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            <Edit3 className="w-3.5 h-3.5" /> Edit &amp; Pin
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
