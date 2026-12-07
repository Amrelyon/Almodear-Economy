import React, { useMemo, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Filter,
  MapPin,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import {
  calculateAlmodearHourValue,
  calculateHourValue,
  SCOPE_LABELS,
} from '../lib/almodearFormula';
import {
  ListingDirection,
  ListingKind,
  MarketListing,
  PlatformConfig,
  ScopeLevel,
  UserProfile,
} from '../types/almodear';
import { UserBadge } from './UserBadge';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

type MarkerAnchorElement = NonNullable<ReturnType<typeof useAdvancedMarkerRef>[1]>;

interface PinMarkerProps {
  listing: MarketListing;
  owner?: UserProfile;
  isSelected: boolean;
  onHover: (listing: MarketListing | null) => void;
  onSelect: (listing: MarketListing, marker: MarkerAnchorElement) => void;
}

const PinMarker: React.FC<PinMarkerProps> = ({
  listing,
  owner,
  isSelected,
  onHover,
  onSelect,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const isSupply = listing.direction === 'supply';

  return (
    <AdvancedMarker
      ref={markerRef}
      position={{ lat: listing.lat, lng: listing.lng }}
      zIndex={isSelected ? 1000 : isSupply ? 20 : 10}
      onClick={() => {
        if (marker) onSelect(listing, marker);
      }}
      onMouseEnter={() => onHover(listing)}
      onMouseLeave={() => onHover(null)}
    >
      <div
        className={`px-2.5 py-1.5 rounded-xl border shadow-md transition-transform duration-150 cursor-pointer flex items-center gap-1.5 ${
          isSelected
            ? 'scale-110 bg-[#9E7B32] text-white border-white'
            : isSupply
            ? 'bg-[#FAF6EC] dark:bg-[#2A261E] text-black dark:text-white border-[#9E7B32]'
            : 'bg-white dark:bg-[#232323] text-black dark:text-white border-neutral-400 dark:border-neutral-600'
        }`}
      >
        <span className="text-[11px] font-mono-num font-semibold">
          {listing.itemNumber}
        </span>
        <span className="text-[11px] font-medium max-w-[110px] truncate">
          {owner?.isOnline ? 'Online' : 'Away'} · {listing.hoursCost}h
        </span>
      </div>
    </AdvancedMarker>
  );
};

interface MapExplorerProps {
  listings: MarketListing[];
  users: UserProfile[];
  config: PlatformConfig;
  searchQuery: string;
  isDark: boolean;
  onSelectUser: (uid: string) => void;
  onOpenMarketItem: (listing: MarketListing) => void;
}

export const MapExplorer: React.FC<MapExplorerProps> = ({
  listings,
  users,
  config,
  searchQuery,
  isDark,
  onSelectUser,
  onOpenMarketItem,
}) => {
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [scopeFilter, setScopeFilter] = useState<'all' | ScopeLevel>('all');
  const [directionFilter, setDirectionFilter] = useState<'all' | ListingDirection>('all');
  const [kindFilter, setKindFilter] = useState<'all' | ListingKind>('all');
  const [onlineOnly, setOnlineOnly] = useState(false);

  const [hoveredListing, setHoveredListing] = useState<MarketListing | null>(null);
  const [selectedListing, setSelectedListing] = useState<MarketListing | null>(null);
  const [selectedMarker, setSelectedMarker] =
    useState<MarkerAnchorElement | null>(null);

  const userLookup = useMemo(() => {
    const table: Record<string, UserProfile> = {};
    for (const u of users) table[u.uid] = u;
    return table;
  }, [users]);

  const filteredListings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return listings.filter((item) => {
      // Exact scope hierarchy filtering as requested
      if (scopeFilter !== 'all' && item.scope !== scopeFilter) return false;
      if (directionFilter !== 'all' && item.direction !== directionFilter) return false;
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      const owner = userLookup[item.ownerUid];
      if (onlineOnly && !(owner?.isOnline && item.isAvailable)) return false;
      if (q) {
        const hay = `${item.title} ${item.category} ${item.itemNumber} ${item.ownerName} ${item.country} ${item.city} ${item.district}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [listings, scopeFilter, directionFilter, kindFilter, onlineOnly, searchQuery, userLookup]);

  const activeScopeStats = useMemo(() => {
    const pool =
      scopeFilter === 'all'
        ? listings
        : listings.filter((l) => l.scope === scopeFilter);
    const demands = pool.filter((l) => l.direction === 'demand').length;
    const supplies = pool.filter((l) => l.direction === 'supply' && l.isAvailable).length;
    const hv = calculateAlmodearHourValue(listings, config);
    return {
      demands,
      supplies,
      ...calculateHourValue(demands, supplies, config),
      finalHourValueUsd: hv.finalHourValueUsd,
    };
  }, [listings, scopeFilter, config]);

  const previewListing = selectedListing || hoveredListing;
  const previewOwner = previewListing ? userLookup[previewListing.ownerUid] : undefined;

  const renderAdFrame = (listing: MarketListing, owner?: UserProfile) => {
    const mediaUrl = listing.adMediaUrl || owner?.adMediaUrl || listing.mediaUrl;
    const mediaType =
      listing.adMediaUrl
        ? listing.adMediaType
        : owner?.adMediaUrl
        ? owner.adMediaType
        : listing.mediaType;
    const adTitle = owner?.adTitle || listing.title;

    if (!mediaUrl || mediaType === 'none') {
      return (
        <div className="rounded-lg border border-[#C5A45E]/35 bg-[#FAF6EC] dark:bg-[#2A261E] p-3 text-xs">
          <div className="font-semibold text-[#8A6924] dark:text-[#E7C87E]">{adTitle}</div>
          <p className="text-neutral-600 dark:text-neutral-300 mt-1 line-clamp-2">
            {listing.description}
          </p>
        </div>
      );
    }

    if (mediaType === 'video') {
      return (
        <div className="rounded-lg overflow-hidden border border-[#C5A45E]/40 bg-black">
          <video
            src={mediaUrl}
            controls
            muted
            className="w-full h-32 object-cover"
          />
        </div>
      );
    }

    return (
      <div className="rounded-lg overflow-hidden border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E]">
        <img
          src={mediaUrl}
          alt={adTitle}
          referrerPolicy="no-referrer"
          className="w-full h-32 object-cover"
        />
      </div>
    );
  };

  return (
    <div className="relative w-full h-[calc(100vh-4.25rem)] min-h-[560px] rounded-2xl overflow-hidden border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#202020]">
      {MAPS_API_KEY ? (
        <APIProvider apiKey={MAPS_API_KEY} libraries={['marker']}>
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={{ lat: 30.0444, lng: 31.2357 }}
            defaultZoom={4}
            gestureHandling="greedy"
            colorScheme={isDark ? 'DARK' : 'LIGHT'}
            disableDefaultUI={false}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
          >
            {filteredListings.map((item) => (
              <PinMarker
                key={item.id}
                listing={item}
                owner={userLookup[item.ownerUid]}
                isSelected={selectedListing?.id === item.id}
                onHover={setHoveredListing}
                onSelect={(l, marker) => {
                  setSelectedListing(l);
                  setSelectedMarker(marker);
                }}
              />
            ))}

            {selectedListing && selectedMarker && (
              <InfoWindow
                anchor={selectedMarker}
                maxWidth={300}
                onCloseClick={() => {
                  setSelectedListing(null);
                  setSelectedMarker(null);
                }}
              >
                <div className="p-1.5 space-y-2.5 text-black">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-semibold text-[#8A6924]">
                      {selectedListing.itemNumber} · {SCOPE_LABELS[selectedListing.scope]}
                    </span>
                    <span className="text-[11px] font-medium">
                      {selectedListing.direction === 'supply' ? 'Supply' : 'Demand'}
                    </span>
                  </div>
                  <div className="font-semibold text-sm leading-snug">
                    {selectedListing.title}
                  </div>
                  {previewOwner && (
                    <UserBadge
                      uid={previewOwner.uid}
                      almUid={previewOwner.almUid}
                      name={previewOwner.name}
                      avatarUrl={previewOwner.avatarUrl}
                      isVerified={previewOwner.isVerified}
                      isOnline={previewOwner.isOnline}
                      onSelectUser={onSelectUser}
                    />
                  )}
                  {renderAdFrame(selectedListing, previewOwner)}
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs font-mono font-semibold">
                      {selectedListing.hoursCost} hrs · Inv {selectedListing.inventory}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenMarketItem(selectedListing)}
                      className="px-3 py-1.5 rounded-lg bg-[#9E7B32] text-white text-xs font-medium hover:bg-[#846526]"
                    >
                      Open Menu
                    </button>
                  </div>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        </APIProvider>
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-3">
          <Compass className="w-10 h-10 text-[#9E7B32]" />
          <p className="text-sm font-medium">
            Google Maps API key not detected in environment.
          </p>
        </div>
      )}

      {/* Hover Pin Ad Preview Card (Top-Left floating when hovering a marker) */}
      {previewListing && !selectedListing && (
        <div className="hidden sm:block absolute top-4 left-4 z-20 w-80 rounded-2xl border border-[#C5A45E]/50 bg-white/95 dark:bg-[#222222]/95 backdrop-blur-md p-4 shadow-xl space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono-num font-semibold text-[#8A6924] dark:text-[#E7C87E]">
              {previewListing.itemNumber} · {SCOPE_LABELS[previewListing.scope]}
            </span>
            <span className="text-neutral-600 dark:text-neutral-300">
              {previewListing.district}, {previewListing.city}
            </span>
          </div>
          {previewOwner && (
            <UserBadge
              uid={previewOwner.uid}
              almUid={previewOwner.almUid}
              name={previewOwner.name}
              avatarUrl={previewOwner.avatarUrl}
              isVerified={previewOwner.isVerified}
              isOnline={previewOwner.isOnline}
              onSelectUser={onSelectUser}
            />
          )}
          <div className="text-sm font-semibold">{previewListing.title}</div>
          {renderAdFrame(previewListing, previewOwner)}
        </div>
      )}

      {/* Right-Sided Collapsible Floating Filters */}
      <div className="absolute top-4 right-4 z-20 flex items-start gap-2">
        <button
          type="button"
          onClick={() => setFiltersOpen((v) => !v)}
          className="h-10 px-3 rounded-xl border border-[#C5A45E]/50 bg-white/95 dark:bg-[#222222]/95 backdrop-blur-md shadow-lg text-xs font-semibold text-black dark:text-white inline-flex items-center gap-1.5 hover:border-[#9E7B32] transition-colors whitespace-nowrap"
          aria-expanded={filtersOpen}
        >
          <Filter className="w-3.5 h-3.5 text-[#9E7B32] dark:text-[#DFBE76]" />
          <span>Filters</span>
          {filtersOpen ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
        </button>

        {filtersOpen && (
          <aside className="w-72 sm:w-80 max-h-[calc(100vh-8rem)] overflow-y-auto rounded-2xl border border-[#C5A45E]/50 bg-white/95 dark:bg-[#222222]/95 backdrop-blur-md shadow-2xl p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-[#C5A45E]/25 pb-2.5">
              <div>
                <h2 className="text-sm font-semibold">Network Map Filters</h2>
                <p className="text-[11px] text-neutral-600 dark:text-neutral-300">
                  {filteredListings.length} pins visible in scope
                </p>
              </div>
              <MapPin className="w-4 h-4 text-[#9E7B32] dark:text-[#DFBE76]" />
            </div>

            {/* Scope Hierarchy */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold">Area Scope</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['all', 'district', 'city', 'country', 'global'] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setScopeFilter(sc)}
                    className={`h-8 px-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                      scopeFilter === sc
                        ? 'bg-[#9E7B32] text-white border-[#9E7B32]'
                        : 'bg-[#FAF6EC] dark:bg-[#2A261E] text-black dark:text-white border-[#C5A45E]/35 hover:border-[#9E7B32]'
                    }`}
                  >
                    {sc === 'all' ? 'All' : SCOPE_LABELS[sc]}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-neutral-600 dark:text-neutral-300 leading-relaxed">
                {scopeFilter === 'district' && 'Showing District-level supply and demand.'}
                {scopeFilter === 'city' && 'Showing City-level listings outside District scope.'}
                {scopeFilter === 'country' && 'Showing Country-level listings outside City/District.'}
                {scopeFilter === 'global' && 'Showing Global listings outside local scopes.'}
                {scopeFilter === 'all' && 'Showing all scopes across the Almodear network.'}
              </p>
            </div>

            {/* Supply vs Demand */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold">Supply & Demand</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['all', 'supply', 'demand'] as const).map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => setDirectionFilter(dir)}
                    className={`h-8 px-2 rounded-lg text-xs font-medium border capitalize transition-colors ${
                      directionFilter === dir
                        ? 'bg-[#9E7B32] text-white border-[#9E7B32]'
                        : 'bg-[#FAF6EC] dark:bg-[#2A261E] text-black dark:text-white border-[#C5A45E]/35'
                    }`}
                  >
                    {dir}
                  </button>
                ))}
              </div>
            </div>

            {/* Category Kind */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold">Listing Category</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(['all', 'service', 'product', 'job'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKindFilter(k)}
                    className={`h-8 px-2 rounded-lg text-xs font-medium border capitalize transition-colors ${
                      kindFilter === k
                        ? 'bg-[#9E7B32] text-white border-[#9E7B32]'
                        : 'bg-[#FAF6EC] dark:bg-[#2A261E] text-black dark:text-white border-[#C5A45E]/35'
                    }`}
                  >
                    {k === 'all' ? 'All Types' : `${k}s`}
                  </button>
                ))}
              </div>
            </div>

            {/* Availability Toggle */}
            <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-[#C5A45E]/35 bg-[#FAF6EC] dark:bg-[#2A261E] cursor-pointer">
              <span className="text-xs font-medium">Available Online Only</span>
              <input
                type="checkbox"
                checked={onlineOnly}
                onChange={(e) => setOnlineOnly(e.target.checked)}
                className="accent-[#9E7B32] w-4 h-4"
              />
            </label>

            {/* Live Scope Hour Value Readout */}
            <div className="rounded-xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] p-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-[#9E7B32] dark:text-[#DFBE76]" />
                  Scope Hour Value
                </span>
                <span className="font-mono-num text-[#8A6924] dark:text-[#E7C87E]">
                  {activeScopeStats.serviceClass}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] tabular-nums">
                <div>
                  <div className="text-neutral-600 dark:text-neutral-400">Requests</div>
                  <div className="font-semibold">{activeScopeStats.demands}</div>
                </div>
                <div>
                  <div className="text-neutral-600 dark:text-neutral-400">Providers</div>
                  <div className="font-semibold">{activeScopeStats.supplies}</div>
                </div>
                <div>
                  <div className="text-neutral-600 dark:text-neutral-400">Final HV</div>
                  <div className="font-semibold">${activeScopeStats.finalHourValueUsd}</div>
                </div>
              </div>
            </div>

            {/* Quick Listing List */}
            <div className="space-y-1.5 pt-1">
              <div className="text-xs font-semibold">Matching Pins</div>
              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                {filteredListings.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenMarketItem(item)}
                    className="w-full text-left p-2 rounded-lg border border-[#C5A45E]/25 hover:border-[#9E7B32] bg-white dark:bg-[#1B1B1B] transition-colors flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{item.title}</div>
                      <div className="text-[11px] text-neutral-600 dark:text-neutral-400 truncate">
                        {item.ownerAlmUid} · {item.city} · {SCOPE_LABELS[item.scope]}
                      </div>
                    </div>
                    <ShoppingBag className="w-3.5 h-3.5 shrink-0 text-[#9E7B32] dark:text-[#DFBE76]" />
                  </button>
                ))}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
