import React, { useEffect, useState } from 'react';
import {
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  LayoutTemplate,
  Lock,
  LogIn,
  Square,
} from 'lucide-react';
import { fetchAlmodearOperations } from '../lib/almodearApiClient';
import {
  ApiOperationRecord,
  MarketListing,
  OrderRecord,
  PlatformConfig,
  UserProfile,
} from '../types/almodear';
import {
  ALMODEAR_WIDGET_SERVICES,
  AlmodearEmbedWidget,
  AlmodearServiceId,
  WidgetUidMode,
} from './AlmodearEmbedWidget';

interface ApiConsoleViewProps {
  currentUser: UserProfile;
  users: UserProfile[];
  listings: MarketListing[];
  orders: OrderRecord[];
  config: PlatformConfig;
  firestoreApiLogs?: ApiOperationRecord[];
  isAuthenticated?: boolean;
  onRequireAuth?: (actionLabel?: string) => void;
}

export const ApiConsoleView: React.FC<ApiConsoleViewProps> = ({
  currentUser,
  users,
  listings,
  orders,
  config,
  firestoreApiLogs = [],
  isAuthenticated = false,
  onRequireAuth,
}) => {
  const [operations, setOperations] = useState<ApiOperationRecord[]>([]);
  const [filterUid, setFilterUid] = useState('');
  const [sdkExpanded, setSdkExpanded] = useState(true);
  const [widgetOwnerUid, setWidgetOwnerUid] = useState(
    currentUser.almUid === 'GUEST' ? users[0]?.almUid || 'ALM-1' : currentUser.almUid
  );
  const [widgetUidMode, setWidgetUidMode] = useState<WidgetUidMode>('owner_to_user');
  const [buttonLabel, setButtonLabel] = useState('Pay & Deal with Almodear');
  const [selectedServices, setSelectedServices] = useState<AlmodearServiceId[]>(
    ALMODEAR_WIDGET_SERVICES.map((s) => s.id)
  );
  const [copiedMode, setCopiedMode] = useState<'sdk' | 'url' | null>(null);

  const fetchOperations = async () => {
    const ops = await fetchAlmodearOperations(filterUid);
    const mergedMap = new Map<string, ApiOperationRecord>();
    for (const op of ops) mergedMap.set(op.id, op);
    for (const fOp of firestoreApiLogs) {
      if (
        !filterUid.trim() ||
        fOp.almUid.toLowerCase() === filterUid.trim().toLowerCase()
      ) {
        if (!mergedMap.has(fOp.id)) mergedMap.set(fOp.id, fOp);
      }
    }
    setOperations(
      Array.from(mergedMap.values()).sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    );
  };

  useEffect(() => {
    void fetchOperations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterUid, firestoreApiLogs]);

  const widgetOwner =
    users.find((u) => u.almUid === widgetOwnerUid) || users[0] || currentUser;

  const toggleService = (id: AlmodearServiceId) => {
    setSelectedServices((prev) => {
      if (prev.includes(id)) {
        // Keep at least 1 service selected so widget is always actionable
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const servicesParam = selectedServices.join(',');
  const basePath = ((import.meta.env.BASE_URL as string | undefined) || '/').replace(/\/$/, '');
  const originUrl =
    (typeof window !== 'undefined' ? window.location.origin : 'https://almodear.network') +
    basePath;

  const widgetStandaloneUrl = `${originUrl}/?widget=1&ownerUid=${encodeURIComponent(
    widgetOwner.almUid
  )}&mode=${widgetUidMode}&services=${encodeURIComponent(
    servicesParam
  )}&label=${encodeURIComponent(buttonLabel)}`;

  const jsSdkSnippet = `<!-- Almodear General Embeddable Widget Button (JS SDK) -->
<div id="almodear-widget-root"></div>
<script
  src="${originUrl}/almodear-widget-sdk.js"
  data-owner-uid="${widgetOwner.almUid}"
  data-mode="${widgetUidMode}"
  data-services="${servicesParam}"
  data-label="${buttonLabel.replace(/"/g, '&quot;')}"
></script>`;

  const copyText = (text: string, which: 'sdk' | 'url') => {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(text);
      setCopiedMode(which);
      setTimeout(() => setCopiedMode(null), 2000);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#C5A45E]/30 pb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Almodear General Embeddable Widget &amp; JS SDK
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            {isAuthenticated ? (
              <>
                One unified widget button and embeddable JS SDK for{' '}
                <strong className="font-mono-num">{currentUser.almUid}</strong> ({currentUser.name}) — select the services you want, choose Your UID ↔ User UID or Any User ↔ Any User, and embed anywhere.
              </>
            ) : (
              <>
                Preview the Almodear Embeddable Widget button and JS SDK. Viewing is public; executing payments or service confirmations requires Google Sign-In.
              </>
            )}
          </p>
        </div>
        {!isAuthenticated && (
          <button
            type="button"
            onClick={() => onRequireAuth?.('execute Almodear Widget services')}
            className="h-9 px-3.5 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#846526]"
          >
            <LogIn className="w-3.5 h-3.5" /> Sign in with Google
          </button>
        )}
      </div>

      {!isAuthenticated && (
        <div className="rounded-xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] px-4 py-2.5 text-xs flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#9E7B32] shrink-0" />
          <span>
            Live execution inside the widget requires signing in with Google so every UID deal is verified.
          </span>
        </div>
      )}

      {/* Hosting URL & Base Path Reference */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-[#C5A45E]/35 bg-[#FAF6EC]/70 dark:bg-[#2A261E]/70 p-4 space-y-1">
          <div className="text-xs font-semibold text-[#8A6924] dark:text-[#E7C87E]">
            Base Path (<span className="font-mono-num">VITE_BASE_PATH</span>)
          </div>
          <p className="text-xs text-neutral-700 dark:text-neutral-300">
            The website folder path where your app is hosted. Use{' '}
            <span className="font-mono-num font-semibold">/</span> for a main domain (or let GitHub Actions set{' '}
            <span className="font-mono-num font-semibold">/your-repo-name/</span> automatically on GitHub Pages). Active:{' '}
            <span className="font-mono-num font-semibold">{basePath || '/'}</span>
          </p>
        </div>
        <div className="rounded-xl border border-[#C5A45E]/35 bg-[#FAF6EC]/70 dark:bg-[#2A261E]/70 p-4 space-y-1">
          <div className="text-xs font-semibold text-[#8A6924] dark:text-[#E7C87E]">
            API Base URL (<span className="font-mono-num">VITE_API_BASE_URL</span>)
          </div>
          <p className="text-xs text-neutral-700 dark:text-neutral-300">
            The server address for webhook dispatch if your Express server runs separately from GitHub Pages. Leave empty when using a single full-stack server or pure Firebase hosting.
          </p>
        </div>
      </div>

      {/* Unified General Embeddable Widget Button Builder */}
      <div className="rounded-2xl border border-[#C5A45E]/45 bg-[#FAF6EC]/70 dark:bg-[#2A261E]/70 p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold inline-flex items-center gap-2">
              <LayoutTemplate className="w-4 h-4 text-[#9E7B32]" /> Widget Button &amp; JS SDK Configurator
            </h2>
            <p className="text-xs text-neutral-600 dark:text-neutral-300">
              Clicking the generated button opens a small, user-friendly widget showing only your selected Almodear services to pay or confirm by UID.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => copyText(widgetStandaloneUrl, 'url')}
              className="px-3 py-1.5 rounded-lg border border-[#C5A45E]/60 bg-white dark:bg-[#1B1B1B] text-xs font-semibold inline-flex items-center gap-1"
            >
              <Copy className="w-3.5 h-3.5 text-[#9E7B32]" />
              {copiedMode === 'url' ? 'URL Copied' : 'Copy Widget URL'}
            </button>
            <a
              href={widgetStandaloneUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg border border-[#9E7B32] text-[#8A6924] dark:text-[#E7C87E] text-xs font-semibold hover:bg-[#9E7B32]/10"
            >
              Open Standalone Button
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Mode + Services Selection + JS SDK Snippet */}
          <div className="lg:col-span-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium">Widget Dealing Mode</label>
                <select
                  value={widgetUidMode}
                  onChange={(e) => setWidgetUidMode(e.target.value as WidgetUidMode)}
                  className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
                >
                  <option value="owner_to_user">
                    Your UID ↔ User UID ({widgetOwner.almUid})
                  </option>
                  <option value="any_to_any">
                    Any User ↔ Any User (General UIDs)
                  </option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium">
                  {widgetUidMode === 'owner_to_user'
                    ? 'Your UID (Widget Owner)'
                    : 'Default Market Showcase UID'}
                </label>
                <select
                  value={widgetOwner.almUid}
                  onChange={(e) => setWidgetOwnerUid(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs font-mono-num"
                >
                  {users.map((u) => (
                    <option key={u.uid} value={u.almUid}>
                      {u.almUid} · {u.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium">Embeddable Button Text</label>
              <input
                type="text"
                value={buttonLabel}
                onChange={(e) => setButtonLabel(e.target.value)}
                placeholder="Pay & Deal with Almodear"
                className="w-full h-9 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
              />
            </div>

            {/* Select Services Checklist */}
            <div className="rounded-xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold">
                  Selected Services in Widget ({selectedServices.length}/
                  {ALMODEAR_WIDGET_SERVICES.length})
                </span>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedServices(ALMODEAR_WIDGET_SERVICES.map((s) => s.id))
                    }
                    className="font-semibold text-[#8A6924] dark:text-[#E7C87E] hover:underline"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedServices(['order_confirm', 'p2p_pay'])}
                    className="font-semibold text-neutral-500 hover:underline"
                  >
                    Pay Only Preset
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {ALMODEAR_WIDGET_SERVICES.map((svc) => {
                  const checked = selectedServices.includes(svc.id);
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => toggleService(svc.id)}
                      className={`p-2 rounded-lg border text-left transition-colors flex items-start gap-2 ${
                        checked
                          ? 'border-[#9E7B32] bg-[#FAF6EC] dark:bg-[#2A261E]'
                          : 'border-neutral-200 dark:border-neutral-700 opacity-75 hover:opacity-100'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="w-4 h-4 text-[#9E7B32] shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-neutral-400 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold truncate">
                          {svc.shortLabel}
                        </div>
                        <div className="text-[10px] text-neutral-500 dark:text-neutral-400 line-clamp-1">
                          {svc.title}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Collapsible JS SDK Code Block */}
            <div className="rounded-xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] overflow-hidden">
              <div className="px-3.5 py-2.5 flex items-center justify-between bg-[#FAF6EC] dark:bg-[#1B1B1B] border-b border-[#C5A45E]/25">
                <button
                  type="button"
                  onClick={() => setSdkExpanded((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold"
                >
                  {sdkExpanded ? (
                    <ChevronDown className="w-4 h-4 text-[#9E7B32]" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-[#9E7B32]" />
                  )}
                  <Code2 className="w-4 h-4 text-[#9E7B32]" />
                  Embeddable JS SDK Widget Button Code
                </button>
                <button
                  type="button"
                  onClick={() => copyText(jsSdkSnippet, 'sdk')}
                  className="px-2.5 py-1 rounded-md bg-[#9E7B32] text-white text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <Copy className="w-3 h-3" /> {copiedMode === 'sdk' ? 'Copied' : 'Copy SDK Code'}
                </button>
              </div>
              {sdkExpanded && (
                <pre className="p-3 text-[11px] font-mono-num bg-neutral-50 dark:bg-[#161616] overflow-x-auto">
                  {jsSdkSnippet}
                </pre>
              )}
            </div>
          </div>

          {/* Right Column: Interactive Widget Button + Small User-Friendly Popup */}
          <div className="lg:col-span-6 space-y-3">
            <div className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-4 space-y-3">
              <div className="text-xs font-semibold text-[#8A6924] dark:text-[#E7C87E]">
                Live Button Preview (Click Button to Open &amp; Test Widget)
              </div>
              <AlmodearEmbedWidget
                ownerUser={widgetOwner}
                users={users}
                listings={listings}
                orders={orders}
                config={config}
                uidMode={widgetUidMode}
                selectedServices={selectedServices}
                buttonLabel={buttonLabel || 'Pay & Deal with Almodear'}
                isAuthenticated={isAuthenticated}
                onRequireAuth={onRequireAuth}
                onApiTriggered={() => void fetchOperations()}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Record of Operations Executed via Widget by User UID & Name */}
      <div className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">
            Record of Widget Operations by UID &amp; Name
          </h2>
          <input
            type="text"
            value={filterUid}
            onChange={(e) => setFilterUid(e.target.value)}
            placeholder="Filter by ALM-UID (e.g. ALM-1)"
            className="h-9 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs font-mono-num"
          />
        </div>

        <div className="overflow-x-auto">
          {operations.length === 0 ? (
            <div className="py-6 text-center text-xs text-neutral-500">
              No operations recorded yet. Click the widget button above to execute a service.
            </div>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="border-b border-[#C5A45E]/30 text-neutral-600 dark:text-neutral-300">
                <tr>
                  <th className="py-2 pr-3">Op ID</th>
                  <th className="py-2 pr-3">User UID &amp; Name</th>
                  <th className="py-2 pr-3">Operation</th>
                  <th className="py-2 pr-3">Summary</th>
                  <th className="py-2">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C5A45E]/15">
                {operations.map((op) => (
                  <tr key={op.id}>
                    <td className="py-2.5 pr-3 font-mono-num font-semibold">{op.id}</td>
                    <td className="py-2.5 pr-3">
                      <span className="font-mono-num font-semibold text-[#8A6924] dark:text-[#E7C87E]">
                        {op.almUid}
                      </span>{' '}
                      · {op.userName}
                    </td>
                    <td className="py-2.5 pr-3 font-medium">{op.operation}</td>
                    <td className="py-2.5 pr-3 text-neutral-600 dark:text-neutral-300">
                      {op.summary}
                    </td>
                    <td className="py-2.5 font-mono-num text-neutral-500">
                      {op.timestamp.slice(0, 19).replace('T', ' ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
