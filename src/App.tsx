import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Code2,
  Compass,
  Layers,
  LogIn,
  LogOut,
  Map as MapIcon,
  Menu,
  MessageSquare,
  Moon,
  PackageCheck,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sun,
  Truck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { AdminPanelView } from './components/AdminPanelView';
import {
  ALMODEAR_WIDGET_SERVICES,
  AlmodearEmbedWidget,
  AlmodearServiceId,
  normalizeWidgetMode,
} from './components/AlmodearEmbedWidget';
import { ApiConsoleView } from './components/ApiConsoleView';
import { AssociationsView } from './components/AssociationsView';
import { BatchPaymentModal } from './components/BatchPaymentModal';
import { ExchangeView } from './components/ExchangeView';
import { GoogleAuthModal, GuestViewOnlyCard } from './components/GoogleAuthModal';
import { LanguageSelector } from './components/LanguageSelector';
import { LogisticsView } from './components/LogisticsView';
import { MapExplorer } from './components/MapExplorer';
import { MarketView } from './components/MarketView';
import { MessagesView } from './components/MessagesView';
import { OrdersView } from './components/OrdersView';
import { ProfileView } from './components/ProfileView';
import { SupplyDemandView } from './components/SupplyDemandView';
import { TimeAccountabilityView } from './components/TimeAccountabilityView';
import { UserProfileModal } from './components/UserProfileModal';
import {
  executeAlmodearWidgetApi,
  syncStaticMockOperations,
} from './lib/almodearApiClient';
import {
  appendLedgerToUser,
  calculateAlmodearHourValue,
  getUserSpendableUsd,
  INITIAL_ASSOCIATIONS,
  INITIAL_BATCH_PRESETS,
  INITIAL_CONFIG,
  INITIAL_DELEGATES,
  INITIAL_EXCHANGE_OFFERS,
  INITIAL_LISTINGS,
  INITIAL_LOGISTICS,
  INITIAL_MESSAGES,
  INITIAL_ORDERS,
  INITIAL_REPORTS,
  INITIAL_SESSIONS,
  INITIAL_USERS,
} from './lib/almodearFormula';
import {
  auth,
  db,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
  signInWithGooglePopup,
  signOutFirebase,
  testConnection,
} from './lib/firebase';
import {
  AdminDelegate,
  AppSection,
  Association,
  BatchPaymentPreset,
  DirectMessage,
  ExchangeOffer,
  LogisticsProvider,
  MarketListing,
  OrderRecord,
  PlatformConfig,
  ReportRecord,
  TimeSessionLog,
  UserProfile,
} from './types/almodear';

interface NavItem {
  id: AppSection;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'map', label: 'Network Map', shortLabel: 'Map', icon: MapIcon },
  { id: 'market', label: 'Market & Menus', shortLabel: 'Market', icon: ShoppingBag },
  { id: 'supply_demand', label: 'Supply & Demand', shortLabel: 'Lists', icon: Layers },
  { id: 'orders', label: 'Orders & Delivery', shortLabel: 'Orders', icon: PackageCheck },
  { id: 'time_accountability', label: 'Time & Formula', shortLabel: 'Time', icon: Clock },
  { id: 'exchange', label: 'P2P Exchange', shortLabel: 'Exchange', icon: ArrowLeftRight },
  { id: 'associations', label: 'Associations', shortLabel: 'Guilds', icon: Building2 },
  { id: 'logistics', label: 'Logistics', shortLabel: 'Logistics', icon: Truck },
  { id: 'messages', label: 'Messages', shortLabel: 'Chat', icon: MessageSquare },
  { id: 'profile', label: 'Profile & Photo Log', shortLabel: 'Profile', icon: UserIcon },
  { id: 'api', label: 'Widget SDK', shortLabel: 'Widget', icon: Code2 },
  { id: 'admin', label: 'Admin Panel', shortLabel: 'Admin', icon: ShieldCheck },
];

const GUEST_USER: UserProfile = {
  uid: 'guest-viewer',
  almUid: 'GUEST',
  name: 'Guest Viewer',
  email: '',
  avatarUrl: '',
  nationality: 'Guest',
  country: 'Egypt',
  city: 'Cairo',
  district: 'Downtown',
  lat: 30.0444,
  lng: 31.2357,
  isOnline: false,
  isVerified: false,
  isBlocked: false,
  frozenUntil: null,
  videoCallRequested: false,
  hidePhotoLogFromPublic: true,
  serviceSummary: 'View-only visitor. Sign in with Google to participate.',
  publicContact: '',
  socialLinks: '',
  adTitle: '',
  adMediaUrl: '',
  adMediaType: 'none',
  dailyWorkingHours: 0,
  availableHours: 0,
  hoursServed: 0,
  hoursReceived: 0,
  earnedUsdBalance: 0,
  spentUsdBalance: 0,
  dailyLedger: [],
  clientsServedCount: 0,
  idleMinutesWithoutRequests: 0,
  vacationCreditHours: 0,
  grantBalanceHours: 0,
  monthlyGrantHours: 0,
  monthlyGrantUntil: null,
  monthlyFeePaidUntil: '',
  photoHistory: [],
  wealthSuccessors: [],
  absentMonthsLimit: 12,
  mutedUserUids: [],
};

export default function App() {
  const [isDark, setIsDark] = useState(false);
  const [activeSection, setActiveSection] = useState<AppSection>('map');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuExpanded, setMobileMenuExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [logoFallback, setLogoFallback] = useState(false);

  // Google Maps Demo Key Quota Exceeded banner state
  const [quotaBannerVisible, setQuotaBannerVisible] = useState(false);

  // Firebase Auth state (strictly Google login required for participation)
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authNotice, setAuthNotice] = useState('');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authPromptAction, setAuthPromptAction] = useState('');
  const [authModalError, setAuthModalError] = useState('');

  // Core Network State
  const [users, setUsers] = useState<UserProfile[]>(INITIAL_USERS);
  const [currentUserUid, setCurrentUserUid] = useState<string>(INITIAL_USERS[0].uid);
  const [listings, setListings] = useState<MarketListing[]>(INITIAL_LISTINGS);
  const [orders, setOrders] = useState<OrderRecord[]>(INITIAL_ORDERS);
  const [sessions, setSessions] = useState<TimeSessionLog[]>(INITIAL_SESSIONS);
  const [reports, setReports] = useState<ReportRecord[]>(INITIAL_REPORTS);
  const [exchangeOffers, setExchangeOffers] = useState<ExchangeOffer[]>(INITIAL_EXCHANGE_OFFERS);
  const [associations, setAssociations] = useState<Association[]>(INITIAL_ASSOCIATIONS);
  const [logistics, setLogistics] = useState<LogisticsProvider[]>(INITIAL_LOGISTICS);
  const [messages, setMessages] = useState<DirectMessage[]>(INITIAL_MESSAGES);
  const [batchPresets, setBatchPresets] = useState<BatchPaymentPreset[]>(INITIAL_BATCH_PRESETS);
  const [delegates, setDelegates] = useState<AdminDelegate[]>(INITIAL_DELEGATES);
  const [config, setConfig] = useState<PlatformConfig>(INITIAL_CONFIG);

  // Modals & Cross-view deep links
  const [profileModalUid, setProfileModalUid] = useState<string | null>(null);
  const [adminInspectUid, setAdminInspectUid] = useState<string | null>(null);
  const [marketModalItem, setMarketModalItem] = useState<MarketListing | null>(null);
  const [messagePeerUid, setMessagePeerUid] = useState<string | null>(null);
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [batchModalInitial, setBatchModalInitial] = useState<{
    name?: string;
    recipients?: { almUid: string; name: string; hours: number; roleNote: string }[];
  }>({});

  // Standalone Embed Widget URL detection (?widget=1&ownerUid=ALM-1&mode=owner_to_user|any_to_any&services=...)
  const widgetParams = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('widget') !== '1') return null;
    const ownerUid = sp.get('ownerUid') || INITIAL_USERS[0].almUid;
    const mode = normalizeWidgetMode(sp.get('mode'));
    const validIds = new Set(ALMODEAR_WIDGET_SERVICES.map((s) => s.id));
    const rawServices = (sp.get('services') || '')
      .split(',')
      .map((s) => s.trim())
      .filter((s): s is AlmodearServiceId => validIds.has(s as AlmodearServiceId));
    const label = sp.get('label') || 'Pay & Deal with Almodear';
    const defaultOpen = sp.get('open') === '1';
    return {
      ownerUid,
      mode,
      selectedServices: rawServices.length > 0 ? rawServices : undefined,
      label,
      defaultOpen,
    };
  }, []);

  // Sync dark theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  // Listen for Google Maps Demo Key quota exceeded events
  useEffect(() => {
    const onQuotaExceeded = () => setQuotaBannerVisible(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Firebase Auth & Firestore profile sync
  useEffect(() => {
    if (!isFirebaseConfigured || !auth || !db) return;
    const firestoreDb = db;
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) return;

      await testConnection();

      // Match existing demo account by email or provision Firestore user profile
      const matched = users.find(
        (u) => u.email.toLowerCase() === (fbUser.email || '').toLowerCase()
      );
      if (matched) {
        setCurrentUserUid(matched.uid);
      }

      const safeUid = fbUser.uid;
      const profileRef = doc(firestoreDb, 'public_profiles', safeUid);
      const privateRef = doc(firestoreDb, 'users_private', safeUid);

      try {
        const snap = await getDoc(profileRef);
        if (!snap.exists()) {
          const nextNum = users.length + 1;
          const newAlmUid = `ALM-${nextNum}`;
          const displayName = (fbUser.displayName || fbUser.email?.split('@')[0] || 'Member').slice(0, 120);
          const safePhoto =
            fbUser.photoURL && fbUser.photoURL.length <= 500 ? fbUser.photoURL : '';

          await setDoc(profileRef, {
            uid: safeUid,
            almUid: newAlmUid,
            name: displayName,
            avatarUrl: safePhoto,
            nationality: 'Global Citizen',
            country: 'Egypt',
            city: 'Cairo',
            district: 'Downtown',
            lat: 30.0444,
            lng: 31.2357,
            isOnline: true,
            isVerified: false,
            isBlocked: false,
            serviceSummary: 'Almodear Network Economy Member',
            adTitle: `${displayName} Services`,
            adMediaUrl: '',
            adMediaType: 'none',
            availableHours: 20,
            hoursServed: 0,
            hoursReceived: 0,
            clientsServedCount: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          await setDoc(privateRef, {
            userId: safeUid,
            email: fbUser.email || `${safeUid}@almodear.network`,
            publicContact: '',
            socialLinks: '',
            absentMonthsLimit: 12,
            photoCount: 0,
            grantBalanceHours: 0,
            monthlyFeePaidUntil: '2027-01-07',
            updatedAt: serverTimestamp(),
          });

          if (!matched) {
            const newProfile: UserProfile = {
              uid: safeUid,
              almUid: newAlmUid,
              name: displayName,
              email: fbUser.email || '',
              avatarUrl: safePhoto,
              nationality: 'Global Citizen',
              country: 'Egypt',
              city: 'Cairo',
              district: 'Downtown',
              lat: 30.0444,
              lng: 31.2357,
              isOnline: true,
              isVerified: false,
              isBlocked: false,
              frozenUntil: null,
              videoCallRequested: false,
              hidePhotoLogFromPublic: false,
              serviceSummary: 'Almodear Network Economy Member',
              publicContact: '',
              socialLinks: '',
              adTitle: `${displayName} Services`,
              adMediaUrl: '',
              adMediaType: 'none',
              dailyWorkingHours: 8,
              availableHours: 20,
              hoursServed: 0,
              hoursReceived: 0,
              earnedUsdBalance: 0,
              spentUsdBalance: 0,
              dailyLedger: [],
              clientsServedCount: 0,
              idleMinutesWithoutRequests: 0,
              vacationCreditHours: 0,
              grantBalanceHours: 0,
              monthlyGrantHours: 0,
              monthlyGrantUntil: null,
              monthlyFeePaidUntil: '2027-01-07',
              photoHistory: [],
              wealthSuccessors: [],
              absentMonthsLimit: 12,
              mutedUserUids: [],
            };
            setUsers((prev) =>
              prev.some((p) => p.uid === safeUid) ? prev : [...prev, newProfile]
            );
            setCurrentUserUid(safeUid);
          }
        } else {
          const data = snap.data();
          if (!matched) {
            const loadedProfile: UserProfile = {
              uid: safeUid,
              almUid: String(data.almUid || `ALM-${users.length + 1}`),
              name: String(data.name || fbUser.displayName || 'Member'),
              email: fbUser.email || '',
              avatarUrl: String(data.avatarUrl || ''),
              nationality: String(data.nationality || 'Global Citizen'),
              country: String(data.country || 'Egypt'),
              city: String(data.city || 'Cairo'),
              district: String(data.district || 'Downtown'),
              lat: Number(data.lat ?? 30.0444),
              lng: Number(data.lng ?? 31.2357),
              isOnline: Boolean(data.isOnline ?? true),
              isVerified: Boolean(data.isVerified ?? false),
              isBlocked: Boolean(data.isBlocked ?? false),
              frozenUntil: data.frozenUntil ? String(data.frozenUntil) : null,
              videoCallRequested: false,
              hidePhotoLogFromPublic: Boolean(data.hidePhotoLogFromPublic ?? false),
              serviceSummary: String(data.serviceSummary || ''),
              publicContact: '',
              socialLinks: '',
              adTitle: String(data.adTitle || ''),
              adMediaUrl: String(data.adMediaUrl || ''),
              adMediaType: (data.adMediaType as 'image' | 'video' | 'none') || 'none',
              dailyWorkingHours: 8,
              availableHours: Number(data.availableHours ?? 20),
              hoursServed: Number(data.hoursServed ?? 0),
              hoursReceived: Number(data.hoursReceived ?? 0),
              earnedUsdBalance: Number(data.earnedUsdBalance ?? 0),
              spentUsdBalance: Number(data.spentUsdBalance ?? 0),
              dailyLedger: [],
              clientsServedCount: Number(data.clientsServedCount ?? 0),
              idleMinutesWithoutRequests: 0,
              vacationCreditHours: 0,
              grantBalanceHours: 0,
              monthlyGrantHours: 0,
              monthlyGrantUntil: null,
              monthlyFeePaidUntil: '2027-01-07',
              photoHistory: [],
              wealthSuccessors: [],
              absentMonthsLimit: 12,
              mutedUserUids: [],
            };
            setUsers((prev) =>
              prev.some((p) => p.uid === safeUid) ? prev : [...prev, loadedProfile]
            );
            setCurrentUserUid(safeUid);
          }
        }
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.WRITE, `public_profiles/${safeUid}`);
        } catch {
          setAuthNotice('Signed in locally; Firestore sync deferred.');
        }
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isAuthenticated = Boolean(firebaseUser && !firebaseUser.isAnonymous);

  const currentUser = useMemo(() => {
    if (!isAuthenticated) return GUEST_USER;
    return users.find((u) => u.uid === currentUserUid) || users[0];
  }, [isAuthenticated, users, currentUserUid]);

  const isAdminViewer = useMemo(
    () =>
      isAuthenticated &&
      (firebaseUser?.email?.toLowerCase() === 'amrelyon@gmail.com' ||
        currentUser.almUid === 'ALM-1' ||
        currentUser.email === 'amrelyon@gmail.com' ||
        (config.adminAbsent && delegates.some((d) => d.uid === currentUser.uid))),
    [isAuthenticated, firebaseUser, currentUser, config.adminAbsent, delegates]
  );

  const profileModalUser = useMemo(
    () => (profileModalUid ? users.find((u) => u.uid === profileModalUid) || null : null),
    [users, profileModalUid]
  );

  const openAuthGate = (actionLabel?: string) => {
    setAuthModalError('');
    setAuthPromptAction(actionLabel || 'participate in the Almodear network');
    setAuthModalOpen(true);
  };

  const requireGoogleAuth = (actionLabel?: string): boolean => {
    if (isAuthenticated) return true;
    openAuthGate(actionLabel);
    return false;
  };

  const handleGoogleSignIn = async () => {
    setAuthNotice('');
    setAuthModalError('');
    setAuthBusy(true);
    try {
      await signInWithGooglePopup();
      setAuthModalOpen(false);
    } catch (err) {
      const msg =
        err instanceof Error && err.message.includes('not configured')
          ? 'Firebase Google Sign-In keys are not configured in this environment yet. Browsing remains View-Only.'
          : 'Google sign-in popup was closed or blocked. Please sign in with Google to participate.';
      setAuthModalError(msg);
      if (!authModalOpen) {
        setAuthPromptAction('participate in the Almodear network');
        setAuthModalOpen(true);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleAuth = async () => {
    setAuthNotice('');
    setAuthModalError('');
    if (isAuthenticated) {
      setAuthBusy(true);
      try {
        await signOutFirebase();
        setCurrentUserUid(INITIAL_USERS[0].uid);
        setAuthNotice('Signed out. You are now browsing in View-Only Guest Mode.');
      } finally {
        setAuthBusy(false);
      }
      return;
    }
    await handleGoogleSignIn();
  };

  // State Handlers (all strictly gated behind Google Sign-In)
  const handleUpdateUser = async (updated: UserProfile) => {
    if (!requireGoogleAuth('update your profile or map pin')) return;
    setUsers((prev) => prev.map((u) => (u.uid === updated.uid ? updated : u)));

    // Sync allowed profile fields to Firestore if authenticated as owner
    if (isFirebaseConfigured && db && firebaseUser && firebaseUser.uid === updated.uid) {
      try {
        const safeAvatar =
          updated.avatarUrl && updated.avatarUrl.length <= 500 ? updated.avatarUrl : '';
        const safeAdUrl =
          updated.adMediaUrl && updated.adMediaUrl.length <= 500 ? updated.adMediaUrl : '';
        await setDoc(
          doc(db, 'public_profiles', updated.uid),
          {
            name: updated.name.slice(0, 120),
            avatarUrl: safeAvatar,
            nationality: updated.nationality.slice(0, 80),
            country: updated.country.slice(0, 80),
            city: updated.city.slice(0, 80),
            district: updated.district.slice(0, 80),
            lat: updated.lat,
            lng: updated.lng,
            isOnline: updated.isOnline,
            serviceSummary: updated.serviceSummary.slice(0, 400),
            adTitle: updated.adTitle.slice(0, 120),
            adMediaUrl: safeAdUrl,
            adMediaType: updated.adMediaType,
            availableHours: Math.max(0, updated.availableHours),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch {
        // Retain local update smoothly
      }
    }
  };

  const handleAddListing = (listing: MarketListing) => {
    if (!requireGoogleAuth('post a new Supply or Demand listing')) return;
    setListings((prev) => [listing, ...prev]);
  };

  const handleUpdateListing = (listing: MarketListing) => {
    if (!requireGoogleAuth('update a listing or its map pin')) return;
    setListings((prev) => prev.map((l) => (l.id === listing.id ? listing : l)));
  };

  const handleSyncProfilePinToListings = (
    lat: number,
    lng: number,
    country: string,
    city: string,
    district: string
  ) => {
    if (!requireGoogleAuth('sync your map pin to your listings')) return;
    setListings((prev) =>
      prev.map((l) =>
        l.ownerUid === currentUser.uid
          ? {
              ...l,
              lat,
              lng,
              country: country || l.country,
              city: city || l.city,
              district: district || l.district,
            }
          : l
      )
    );
  };

  const handlePlaceOrder = (order: OrderRecord, updatedInventory: number) => {
    if (!requireGoogleAuth('place a market order')) return;
    setOrders((prev) => [order, ...prev]);
    setListings((prev) =>
      prev.map((l) =>
        l.id === order.listingId
          ? {
              ...l,
              inventory: Math.max(0, updatedInventory),
              salesCount: l.salesCount + order.quantity,
            }
          : l
      )
    );
    // Record time & locked USD value immediately for one-time or first installment
    const dueNowHours =
      order.paymentMode === 'installment'
        ? Number((order.totalHours / Math.max(order.installmentsTotal, 1)).toFixed(2))
        : order.totalHours;
    const dueNowUsd =
      order.paymentMode === 'installment'
        ? Number((order.totalUsdValue / Math.max(order.installmentsTotal, 1)).toFixed(2))
        : order.totalUsdValue;
    const rateUsd = dueNowHours > 0 ? Number((dueNowUsd / dueNowHours).toFixed(2)) : 0;

    const listing = listings.find((l) => l.id === order.listingId);
    const scope = listing?.scope || 'city';
    const { serviceClass } = calculateAlmodearHourValue(listings, config);

    setUsers((prev) =>
      prev.map((u) => {
        if (u.uid === order.buyerUid) {
          const updated = {
            ...u,
            hoursReceived: Number((u.hoursReceived + dueNowHours).toFixed(2)),
          };
          return appendLedgerToUser(updated, {
            serviceTitle: `Market Purchase: ${order.itemTitle}`,
            hoursDelta: -dueNowHours,
            rateUsdAtTime: rateUsd,
            hourClassAtTime: serviceClass,
            lockedUsdDelta: -dueNowUsd,
            scope,
            counterpartyAlmUid: order.sellerAlmUid,
            kind: 'spent',
          });
        }
        if (u.uid === order.sellerUid) {
          const updated = {
            ...u,
            hoursServed: Number((u.hoursServed + dueNowHours).toFixed(2)),
            clientsServedCount: u.clientsServedCount + 1,
          };
          return appendLedgerToUser(updated, {
            serviceTitle: `Market Sale: ${order.itemTitle}`,
            hoursDelta: dueNowHours,
            rateUsdAtTime: rateUsd,
            hourClassAtTime: serviceClass,
            lockedUsdDelta: dueNowUsd,
            scope,
            counterpartyAlmUid: order.buyerAlmUid,
            kind: 'earned',
          });
        }
        return u;
      })
    );
  };

  const handleUpdateOrder = (updated: OrderRecord) => {
    if (!requireGoogleAuth('update an order or delivery status')) return;
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
  };

  const handleLogSession = (session: TimeSessionLog) => {
    if (!requireGoogleAuth('log service time')) return;
    if (session.providerUid === session.clientUid) return;
    setSessions((prev) => [session, ...prev]);
    const rateUsd =
      session.durationHours > 0
        ? Number((session.usdEquivalent / session.durationHours).toFixed(2))
        : 0;
    setUsers((prev) =>
      prev.map((u) => {
        if (u.uid === session.providerUid) {
          const updated = {
            ...u,
            hoursServed: Number((u.hoursServed + session.durationHours).toFixed(2)),
            clientsServedCount: u.clientsServedCount + 1,
            vacationCreditHours:
              session.hourClass === 'Hard' || session.hourClass === 'Medium'
                ? Number((u.vacationCreditHours + session.durationHours * 0.25).toFixed(2))
                : u.vacationCreditHours,
          };
          return appendLedgerToUser(updated, {
            serviceTitle: session.serviceTitle,
            hoursDelta: session.durationHours,
            rateUsdAtTime: rateUsd,
            hourClassAtTime: session.hourClass,
            lockedUsdDelta: session.usdEquivalent,
            scope: session.scope,
            counterpartyAlmUid: session.clientAlmUid,
            kind: 'earned',
          });
        }
        if (u.uid === session.clientUid) {
          const updated = {
            ...u,
            hoursReceived: Number((u.hoursReceived + session.durationHours).toFixed(2)),
          };
          return appendLedgerToUser(updated, {
            serviceTitle: session.serviceTitle,
            hoursDelta: -session.durationHours,
            rateUsdAtTime: rateUsd,
            hourClassAtTime: session.hourClass,
            lockedUsdDelta: -session.usdEquivalent,
            scope: session.scope,
            counterpartyAlmUid: session.providerAlmUid,
            kind: 'spent',
          });
        }
        return u;
      })
    );
  };

  const handleSubmitReport = (report: ReportRecord) => {
    if (!requireGoogleAuth('submit an excuse or witness report')) return;
    setReports((prev) => [report, ...prev]);
  };

  const handleResolveReport = (reportId: string, deductHours: number) => {
    if (!requireGoogleAuth('resolve accountability reports')) return;
    const rep = reports.find((r) => r.id === reportId);
    if (!rep) return;
    setReports((prev) =>
      prev.map((r) =>
        r.id === reportId ? { ...r, status: 'resolved', hoursDeducted: deductHours } : r
      )
    );
    if (deductHours > 0) {
      const { finalHourValueUsd: hourEquivalentUsd, serviceClass } =
        calculateAlmodearHourValue(listings, config);
      const deductUsd = Number((deductHours * hourEquivalentUsd).toFixed(2));
      setUsers((prev) =>
        prev.map((u) => {
          if (u.uid !== rep.targetUid) return u;
          const updated = {
            ...u,
            hoursServed: Math.max(0, Number((u.hoursServed - deductHours).toFixed(2))),
          };
          return appendLedgerToUser(updated, {
            serviceTitle: `Witness Report Deduction (${rep.id})`,
            hoursDelta: -deductHours,
            rateUsdAtTime: hourEquivalentUsd,
            hourClassAtTime: serviceClass,
            lockedUsdDelta: -deductUsd,
            scope: 'city',
            counterpartyAlmUid: rep.reporterAlmUid,
            kind: 'deduction',
          });
        })
      );
    }
  };

  const handleAddOffer = (offer: ExchangeOffer) => {
    if (!requireGoogleAuth('list hours on P2P Exchange')) return;
    setExchangeOffers((prev) => [offer, ...prev]);
  };

  const handleUpdateOffer = (offer: ExchangeOffer) => {
    if (!requireGoogleAuth('commit or confirm a P2P Exchange trade')) return;
    setExchangeOffers((prev) => prev.map((o) => (o.id === offer.id ? offer : o)));
  };

  const handleTransferHours = (fromUid: string, toUid: string, hours: number) => {
    if (!requireGoogleAuth('transfer hours on P2P Exchange')) return;
    if (fromUid === toUid || hours <= 0) return;
    const { finalHourValueUsd: hourEquivalentUsd, serviceClass } =
      calculateAlmodearHourValue(listings, config);
    const usdVal = Number((hours * hourEquivalentUsd).toFixed(2));
    const sender = users.find((u) => u.uid === fromUid);
    const receiver = users.find((u) => u.uid === toUid);
    setUsers((prev) =>
      prev.map((u) => {
        if (u.uid === fromUid) {
          const updated = {
            ...u,
            hoursServed: Math.max(0, Number((u.hoursServed - hours).toFixed(2))),
          };
          return appendLedgerToUser(updated, {
            serviceTitle: 'P2P Exchange Transfer Out',
            hoursDelta: -hours,
            rateUsdAtTime: hourEquivalentUsd,
            hourClassAtTime: serviceClass,
            lockedUsdDelta: -usdVal,
            scope: 'global',
            counterpartyAlmUid: receiver?.almUid,
            kind: 'spent',
          });
        }
        if (u.uid === toUid) {
          const updated = {
            ...u,
            hoursServed: Number((u.hoursServed + hours).toFixed(2)),
          };
          return appendLedgerToUser(updated, {
            serviceTitle: 'P2P Exchange Transfer In',
            hoursDelta: hours,
            rateUsdAtTime: hourEquivalentUsd,
            hourClassAtTime: serviceClass,
            lockedUsdDelta: usdVal,
            scope: 'global',
            counterpartyAlmUid: sender?.almUid,
            kind: 'earned',
          });
        }
        return u;
      })
    );
  };

  const handleCreateAssociation = (assoc: Association) => {
    if (!requireGoogleAuth('create an association')) return;
    setAssociations((prev) => [assoc, ...prev]);
  };

  const handleUpdateAssociation = (assoc: Association) => {
    if (!requireGoogleAuth('participate in association projects, votes, or chat')) return;
    setAssociations((prev) => prev.map((a) => (a.id === assoc.id ? assoc : a)));
  };

  const handleAddProvider = (lp: LogisticsProvider) => {
    if (!requireGoogleAuth('register a delivery service')) return;
    setLogistics((prev) => [lp, ...prev]);
  };

  const handleSendMessage = (msg: DirectMessage) => {
    if (!requireGoogleAuth('send a direct message')) return;
    setMessages((prev) => [...prev, msg]);
  };

  const handleToggleMute = (targetUid: string) => {
    if (!requireGoogleAuth('mute or unmute members')) return;
    setUsers((prev) =>
      prev.map((u) => {
        if (u.uid !== currentUser.uid) return u;
        const alreadyMuted = u.mutedUserUids.includes(targetUid);
        return {
          ...u,
          mutedUserUids: alreadyMuted
            ? u.mutedUserUids.filter((id) => id !== targetUid)
            : [...u.mutedUserUids, targetUid],
        };
      })
    );
  };

  const handleExecuteBatch = (
    recipients: { almUid: string; name: string; hours: number; roleNote: string }[],
    label: string
  ) => {
    if (!requireGoogleAuth('execute a batch payout')) return;
    const validRows = recipients.filter(
      (r) => r.almUid !== currentUser.almUid && r.hours > 0
    );
    const totalOut = validRows.reduce((sum, r) => sum + Number(r.hours), 0);
    const { finalHourValueUsd: hourEquivalentUsd, serviceClass } =
      calculateAlmodearHourValue(listings, config);
    const totalUsdOut = Number((totalOut * hourEquivalentUsd).toFixed(2));

    setUsers((prev) =>
      prev.map((u) => {
        if (u.uid === currentUser.uid) {
          const updated = {
            ...u,
            hoursReceived: Number((u.hoursReceived + totalOut).toFixed(2)),
          };
          return appendLedgerToUser(updated, {
            serviceTitle: `Batch Payout: ${label}`,
            hoursDelta: -totalOut,
            rateUsdAtTime: hourEquivalentUsd,
            hourClassAtTime: serviceClass,
            lockedUsdDelta: -totalUsdOut,
            scope: 'global',
            kind: 'spent',
          });
        }
        const match = validRows.find((r) => r.almUid === u.almUid);
        if (match) {
          const rowHours = Number(match.hours);
          const rowUsd = Number((rowHours * hourEquivalentUsd).toFixed(2));
          const updated = {
            ...u,
            hoursServed: Number((u.hoursServed + rowHours).toFixed(2)),
          };
          return appendLedgerToUser(updated, {
            serviceTitle: `Batch Payout Received: ${label}`,
            hoursDelta: rowHours,
            rateUsdAtTime: hourEquivalentUsd,
            hourClassAtTime: serviceClass,
            lockedUsdDelta: rowUsd,
            scope: 'global',
            counterpartyAlmUid: currentUser.almUid,
            kind: 'earned',
          });
        }
        return u;
      })
    );

    // Log to Almodear API Clients-to-Person ledger (supports both Express & static GitHub Pages)
    void executeAlmodearWidgetApi('/api/almodear/clients-to-person', {
      recipientAlmUid: validRows[0]?.almUid || 'ALM-2',
      recipientName: label,
      transfers: validRows.map((r) => ({ fromAlmUid: currentUser.almUid, hours: r.hours })),
    });
  };

  // Admin Mock Data Management (#12)
  const handleDeleteAllMockData = () => {
    if (!requireGoogleAuth('manage admin mock data') || !isAdminViewer) return;
    const cleanAdmin: UserProfile = {
      ...currentUser,
      hoursServed: 0,
      hoursReceived: 0,
      earnedUsdBalance: 0,
      spentUsdBalance: 0,
      dailyLedger: [],
      clientsServedCount: 0,
      idleMinutesWithoutRequests: 0,
      vacationCreditHours: 0,
      grantBalanceHours: 0,
      monthlyGrantHours: 0,
      photoHistory: [],
      wealthSuccessors: [],
      mutedUserUids: [],
    };
    setUsers([cleanAdmin]);
    setCurrentUserUid(cleanAdmin.uid);
    setListings([]);
    setOrders([]);
    setSessions([]);
    setReports([]);
    setExchangeOffers([]);
    setAssociations([]);
    setLogistics([]);
    setMessages([]);
    setBatchPresets([]);
    setDelegates([]);
    setAdminInspectUid(null);
    setProfileModalUid(null);
    setMarketModalItem(null);

    syncStaticMockOperations('clear');
    void fetch('/api/almodear/admin/mock-data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'clear' }),
    }).catch(() => undefined);
  };

  const handleRestoreMockData = () => {
    if (!requireGoogleAuth('restore mock data') || !isAdminViewer) return;
    setUsers(INITIAL_USERS);
    setCurrentUserUid(INITIAL_USERS[0].uid);
    setListings(INITIAL_LISTINGS);
    setOrders(INITIAL_ORDERS);
    setSessions(INITIAL_SESSIONS);
    setReports(INITIAL_REPORTS);
    setExchangeOffers(INITIAL_EXCHANGE_OFFERS);
    setAssociations(INITIAL_ASSOCIATIONS);
    setLogistics(INITIAL_LOGISTICS);
    setMessages(INITIAL_MESSAGES);
    setBatchPresets(INITIAL_BATCH_PRESETS);
    setDelegates(INITIAL_DELEGATES);
    setConfig(INITIAL_CONFIG);

    syncStaticMockOperations('restore');
    void fetch('/api/almodear/admin/mock-data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'restore', adminAlmUid: INITIAL_USERS[0].almUid }),
    }).catch(() => undefined);
  };

  const handleAddMockSampleBatch = () => {
    if (!requireGoogleAuth('add mock sample batch') || !isAdminViewer) return;
    const nextIdx = users.length + 1;
    const newAlmUid = `ALM-${nextIdx}`;
    const newUid = `usr-${nextIdx}-${Date.now().toString().slice(-3)}`;
    const sampleCities = [
      { country: 'Egypt', city: 'Alexandria', district: 'Smouha', lat: 31.2156, lng: 29.9553 },
      { country: 'UAE', city: 'Dubai', district: 'JLT', lat: 25.075, lng: 55.144 },
      { country: 'Jordan', city: 'Amman', district: 'Abdoun', lat: 31.9454, lng: 35.8919 },
    ];
    const loc = sampleCities[nextIdx % sampleCities.length];
    const sampleRate = config.mediumRateUsd;
    const sampleHours = 3;
    const sampleUsd = Number((sampleHours * sampleRate).toFixed(2));
    const today = new Date().toISOString().slice(0, 10);
    const nowStamp = new Date().toISOString().slice(0, 16).replace('T', ' ');

    const baseSampleUser: UserProfile = {
      uid: newUid,
      almUid: newAlmUid,
      name: `Sample Member ${nextIdx}`,
      email: `member${nextIdx}@almodear.network`,
      avatarUrl: '',
      nationality: loc.country,
      country: loc.country,
      city: loc.city,
      district: loc.district,
      lat: loc.lat,
      lng: loc.lng,
      isOnline: true,
      isVerified: true,
      isBlocked: false,
      frozenUntil: null,
      videoCallRequested: false,
      hidePhotoLogFromPublic: false,
      serviceSummary: 'Precision Diagnostic & Network Support',
      publicContact: `member${nextIdx}@almodear.network`,
      socialLinks: '',
      adTitle: `Sample Service Pack ${nextIdx}`,
      adMediaUrl: '',
      adMediaType: 'none',
      dailyWorkingHours: 8,
      availableHours: 24,
      hoursServed: sampleHours,
      hoursReceived: 0,
      earnedUsdBalance: 0,
      spentUsdBalance: 0,
      dailyLedger: [],
      clientsServedCount: 1,
      idleMinutesWithoutRequests: 0,
      vacationCreditHours: 0.75,
      grantBalanceHours: 0,
      monthlyGrantHours: 0,
      monthlyGrantUntil: null,
      monthlyFeePaidUntil: '2027-01-07',
      photoHistory: [],
      wealthSuccessors: [],
      absentMonthsLimit: 12,
      mutedUserUids: [],
    };
    const sampleUser = appendLedgerToUser(baseSampleUser, {
      date: today,
      createdAt: nowStamp,
      serviceTitle: `Sample Network Service #${nextIdx}`,
      hoursDelta: sampleHours,
      rateUsdAtTime: sampleRate,
      hourClassAtTime: 'Medium',
      lockedUsdDelta: sampleUsd,
      scope: 'city',
      counterpartyAlmUid: currentUser.almUid,
      kind: 'earned',
    });

    const itemBase = 1001 + listings.length;
    const supplyListing: MarketListing = {
      id: `lst-${Date.now()}-s`,
      itemNumber: `ITM-${itemBase}`,
      ownerUid: sampleUser.uid,
      ownerAlmUid: sampleUser.almUid,
      ownerName: sampleUser.name,
      ownerAvatar: '',
      direction: 'supply',
      kind: 'service',
      title: `Sample Solar & Smart Grid Maintenance #${nextIdx}`,
      category: 'Engineering',
      description: 'Sample supply listing generated by Admin mock data tools.',
      scope: 'city',
      country: loc.country,
      city: loc.city,
      district: loc.district,
      lat: loc.lat,
      lng: loc.lng,
      mediaUrl: '',
      mediaType: 'none',
      specs: 'On-site + remote diagnostics',
      inventory: 8,
      salesCount: 0,
      hoursCost: 2,
      allowInstallments: false,
      maxInstallments: 1,
      allowSubscription: false,
      subscriptionInterval: 'none',
      isAvailable: true,
      adMediaUrl: '',
      adMediaType: 'none',
    };
    const demandListing: MarketListing = {
      id: `lst-${Date.now()}-d`,
      itemNumber: `ITM-${itemBase + 1}`,
      ownerUid: sampleUser.uid,
      ownerAlmUid: sampleUser.almUid,
      ownerName: sampleUser.name,
      ownerAvatar: '',
      direction: 'demand',
      kind: 'product',
      title: `Sample Local Supply Request #${nextIdx}`,
      category: 'Supplies',
      description: 'Sample demand listing generated by Admin mock data tools.',
      scope: 'city',
      country: loc.country,
      city: loc.city,
      district: loc.district,
      lat: loc.lat + 0.008,
      lng: loc.lng + 0.008,
      mediaUrl: '',
      mediaType: 'none',
      specs: 'Verified delivery preferred',
      inventory: 3,
      salesCount: 0,
      hoursCost: 1.5,
      allowInstallments: false,
      maxInstallments: 1,
      allowSubscription: false,
      subscriptionInterval: 'none',
      isAvailable: true,
      adMediaUrl: '',
      adMediaType: 'none',
    };
    const sampleSession: TimeSessionLog = {
      id: `SES-${Date.now().toString().slice(-4)}`,
      providerUid: sampleUser.uid,
      providerAlmUid: sampleUser.almUid,
      providerName: sampleUser.name,
      clientUid: currentUser.uid,
      clientAlmUid: currentUser.almUid,
      clientName: currentUser.name,
      serviceTitle: `Sample Network Service #${nextIdx}`,
      scope: 'city',
      durationHours: sampleHours,
      hourClass: 'Medium',
      usdEquivalent: sampleUsd,
      status: 'completed',
      createdAt: nowStamp,
    };

    setUsers((prev) => [...prev, sampleUser]);
    setListings((prev) => [supplyListing, demandListing, ...prev]);
    setSessions((prev) => [sampleSession, ...prev]);
  };

  const handleOpenMarketItem = (listing: MarketListing) => {
    setMarketModalItem(listing);
    setActiveSection('market');
  };

  const handleMessageUser = (uid: string) => {
    setMessagePeerUid(uid);
    setActiveSection('messages');
  };

  const openProfitBatchDialog = (
    assocName: string,
    recipients: { almUid: string; name: string; hours: number; roleNote: string }[]
  ) => {
    if (!requireGoogleAuth('open profit payout distribution')) return;
    setBatchModalInitial({ name: assocName, recipients });
    setBatchModalOpen(true);
  };

  // Mobile primary items shown in bottom bar when collapsed
  const mobileQuickIds: AppSection[] = ['map', 'market', 'supply_demand', 'orders', 'messages'];

  if (widgetParams) {
    const ownerUser =
      users.find((u) => u.almUid === widgetParams.ownerUid) || users[0] || currentUser;
    return (
      <div className="min-h-screen p-4 bg-white dark:bg-[#1E1E1E] text-black dark:text-white flex items-start justify-center">
        <div className="w-full max-w-md">
          <AlmodearEmbedWidget
            ownerUser={ownerUser}
            users={users}
            listings={listings}
            orders={orders}
            config={config}
            uidMode={widgetParams.mode}
            selectedServices={widgetParams.selectedServices}
            buttonLabel={widgetParams.label}
            defaultOpen={widgetParams.defaultOpen}
            isAuthenticated={isAuthenticated}
            onRequireAuth={openAuthGate}
            standalone
          />
          <GoogleAuthModal
            open={authModalOpen}
            actionLabel={authPromptAction}
            busy={authBusy}
            errorMessage={authModalError}
            isFirebaseConfigured={isFirebaseConfigured}
            onSignInWithGoogle={handleGoogleSignIn}
            onClose={() => setAuthModalOpen(false)}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#1E1E1E] text-black dark:text-white">
      {/* Google Maps Platform Case A Quota Exceeded Sticky Banner */}
      {quotaBannerVisible && (
        <div className="sticky top-0 z-50 px-4 py-2.5 bg-amber-100 dark:bg-amber-950 border-b border-amber-400 dark:border-amber-700 text-amber-950 dark:text-amber-100 text-xs flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-300" />
            <span>
              Google Maps Platform demo project quota exceeded. To continue uninterrupted map rendering, review{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold"
              >
                Google Maps Quota Guidance
              </a>
              .
            </span>
          </div>
          <button
            type="button"
            onClick={() => setQuotaBannerVisible(false)}
            className="p-1 rounded hover:bg-amber-200/70 dark:hover:bg-amber-900"
            aria-label="Dismiss quota notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Header */}
      <header className="sticky top-0 z-40 h-16 px-3 sm:px-5 border-b border-[#C5A45E]/35 bg-white/95 dark:bg-[#1E1E1E]/95 backdrop-blur-md flex items-center justify-between gap-2 sm:gap-4">
        {/* Left: Brand Logo + Almodear (Great Vibes) + Slogan */}
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          <button
            type="button"
            onClick={() => setActiveSection('map')}
            className="flex items-center gap-2.5 text-left focus:outline-none"
          >
            {!logoFallback ? (
              <img
                src="https://i.imgur.com/WDUXcHB.png"
                alt="Almodear Logo"
                referrerPolicy="no-referrer"
                onError={() => setLogoFallback(true)}
                className="w-10 h-10 object-contain bg-transparent select-none shrink-0"
              />
            ) : (
              <div className="w-10 h-10 flex items-center justify-center shrink-0">
                <Compass className="w-8 h-8 text-[#9E7B32] dark:text-[#DFBE76]" />
              </div>
            )}
            <div className="leading-none">
              <div className="font-brand text-3xl sm:text-[34px] text-[#8A6924] dark:text-[#E7C87E] tracking-wide">
                Almodear
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-600 dark:text-neutral-300 -mt-0.5">
                Network Economy
              </div>
            </div>
          </button>
        </div>

        {/* Center: Search */}
        <div className="hidden md:flex flex-1 max-w-md relative">
          <Search className="w-4 h-4 text-[#9E7B32] dark:text-[#DFBE76] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search services, products, jobs, ALM-UID, city..."
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] text-xs text-black dark:text-white placeholder:text-neutral-500 dark:placeholder:text-neutral-400 focus:outline-none focus:border-[#9E7B32]"
          />
        </div>

        {/* Right: Admin Switcher (Admin Only) + Profile + Google Login + Translate + Theme */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isAdminViewer && (
            <select
              aria-label="Admin Account View Switcher"
              value={currentUser.uid}
              onChange={(e) => setCurrentUserUid(e.target.value)}
              className="hidden sm:block h-9 px-2.5 rounded-lg border border-[#C5A45E]/45 bg-[#FAF6EC] dark:bg-[#2A261E] text-xs font-mono-num text-black dark:text-white"
            >
              {users.map((u) => (
                <option key={u.uid} value={u.uid}>
                  {u.almUid} · {u.name}
                </option>
              ))}
            </select>
          )}

          {isAuthenticated ? (
            <button
              type="button"
              onClick={() => setActiveSection('profile')}
              className="h-9 px-2.5 rounded-lg border border-[#C5A45E]/45 bg-[#FAF6EC] dark:bg-[#2A261E] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#9E7B32] whitespace-nowrap"
              title="Open My Profile & Live Photo Log"
            >
              <UserIcon className="w-3.5 h-3.5 text-[#9E7B32] dark:text-[#DFBE76]" />
              <span className="hidden lg:inline font-mono-num">{currentUser.almUid}</span>
            </button>
          ) : (
            <span className="hidden lg:inline-flex items-center px-2.5 h-9 rounded-lg border border-[#C5A45E]/35 bg-[#FAF6EC] dark:bg-[#2A261E] text-[11px] font-medium text-neutral-600 dark:text-neutral-300 whitespace-nowrap">
              View-Only Guest
            </span>
          )}

          <button
            type="button"
            disabled={authBusy}
            onClick={handleGoogleAuth}
            className="h-9 px-2.5 sm:px-3 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#846526] transition-colors whitespace-nowrap"
          >
            {isAuthenticated ? (
              <>
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </>
            ) : (
              <>
                <LogIn className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign in with Google</span>
              </>
            )}
          </button>

          <LanguageSelector />

          <button
            type="button"
            onClick={() => setIsDark((d) => !d)}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="w-9 h-9 rounded-lg border border-[#C5A45E]/45 bg-[#FAF6EC] dark:bg-[#2A261E] text-black dark:text-white flex items-center justify-center hover:border-[#9E7B32] transition-colors shrink-0"
          >
            {isDark ? (
              <Sun className="w-4 h-4 text-[#DFBE76]" />
            ) : (
              <Moon className="w-4 h-4 text-[#9E7B32]" />
            )}
          </button>
        </div>
      </header>

      {!isAuthenticated && (
        <div className="px-4 py-2 bg-[#FAF6EC] dark:bg-[#2A261E] border-b border-[#C5A45E]/35 text-xs flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>View-Only Mode:</strong> You can browse maps, listings, market menus, and live Hour Value without logging in. Sign in with Google to participate.
          </span>
          <button
            type="button"
            disabled={authBusy}
            onClick={() => openAuthGate('post listings, place orders, pin locations, or message members')}
            className="px-3 py-1 rounded-lg bg-[#9E7B32] text-white text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-[#846526]"
          >
            <LogIn className="w-3 h-3" /> Sign in with Google
          </button>
        </div>
      )}

      {authNotice && (
        <div className="px-4 py-1.5 bg-[#FAF6EC] dark:bg-[#2A261E] border-b border-[#C5A45E]/30 text-xs text-center">
          {authNotice}
        </div>
      )}

      {/* Main Workspace: Desktop Collapsible Left Sidebar + Content */}
      <div className="flex-1 flex min-h-0">
        {/* Desktop Collapsible Left Sidebar */}
        <aside
          className={`hidden md:flex flex-col shrink-0 border-r border-[#C5A45E]/30 bg-[#FAF6EC]/60 dark:bg-[#232323] transition-all duration-200 ${
            sidebarCollapsed ? 'w-[72px]' : 'w-60'
          }`}
        >
          <div className="p-2.5 flex items-center justify-between border-b border-[#C5A45E]/20">
            {!sidebarCollapsed && (
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8A6924] dark:text-[#E7C87E] px-2">
                Sections
              </span>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="w-8 h-8 rounded-lg border border-[#C5A45E]/35 bg-white dark:bg-[#1B1B1B] flex items-center justify-center hover:border-[#9E7B32] mx-auto md:mx-0"
            >
              {sidebarCollapsed ? (
                <ChevronRight className="w-4 h-4 text-[#9E7B32] dark:text-[#DFBE76]" />
              ) : (
                <ChevronLeft className="w-4 h-4 text-[#9E7B32] dark:text-[#DFBE76]" />
              )}
            </button>
          </div>

          <nav className="flex-1 p-2 space-y-1 overflow-y-auto">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  title={item.label}
                  className={`w-full h-10 px-2.5 rounded-xl flex items-center gap-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#9E7B32] text-white shadow-sm'
                      : 'text-black dark:text-white hover:bg-[#FAF6EC] dark:hover:bg-[#2A261E]'
                  } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>

          {!sidebarCollapsed && (
            <div className="p-3 m-2 rounded-xl border border-[#C5A45E]/35 bg-white dark:bg-[#1B1B1B] text-[11px] space-y-1.5 tabular-nums">
              {isAuthenticated ? (
                <>
                  <div className="font-semibold text-[#8A6924] dark:text-[#E7C87E]">
                    {currentUser.almUid} · {currentUser.isOnline ? 'Online' : 'Offline'}
                  </div>
                  <div className="text-neutral-600 dark:text-neutral-300">
                    Served: <strong>{currentUser.hoursServed}h</strong> · Recv:{' '}
                    <strong>{currentUser.hoursReceived}h</strong>
                  </div>
                  <div className="text-neutral-700 dark:text-neutral-200">
                    Wallet: <strong>${getUserSpendableUsd(currentUser).toLocaleString()} USD</strong>
                  </div>
                </>
              ) : (
                <>
                  <div className="font-semibold text-[#8A6924] dark:text-[#E7C87E]">
                    Guest · View Only
                  </div>
                  <p className="text-neutral-600 dark:text-neutral-300 leading-snug">
                    Log in with Google to earn hours, post listings, or place orders.
                  </p>
                  <button
                    type="button"
                    onClick={() => openAuthGate('participate in the Almodear network')}
                    className="w-full h-8 rounded-lg bg-[#9E7B32] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 hover:bg-[#846526]"
                  >
                    <LogIn className="w-3 h-3" /> Sign in with Google
                  </button>
                </>
              )}
            </div>
          )}
        </aside>

        {/* Main Content Viewport */}
        <main
          className={`flex-1 min-w-0 pb-24 md:pb-6 ${
            activeSection === 'map' ? 'p-2 sm:p-3' : 'p-4 sm:p-6 max-w-7xl mx-auto w-full'
          }`}
        >
          {/* Mobile Search Bar when outside map or compactly available */}
          <div className="md:hidden mb-3 relative">
            <Search className="w-4 h-4 text-[#9E7B32] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search services, products, jobs, ALM-UID..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] text-xs"
            />
          </div>

          {activeSection === 'map' && (
            <MapExplorer
              listings={listings}
              users={users}
              currentUser={currentUser}
              config={config}
              searchQuery={searchQuery}
              isDark={isDark}
              isAuthenticated={isAuthenticated}
              onRequireAuth={openAuthGate}
              onSelectUser={setProfileModalUid}
              onOpenMarketItem={handleOpenMarketItem}
              onUpdateUser={handleUpdateUser}
              onUpdateListing={handleUpdateListing}
            />
          )}

          {activeSection === 'market' && (
            <MarketView
              listings={listings}
              users={users}
              orders={orders}
              currentUser={currentUser}
              config={config}
              searchQuery={searchQuery}
              isAuthenticated={isAuthenticated}
              onRequireAuth={openAuthGate}
              selectedItemModal={marketModalItem}
              onSetSelectedItemModal={setMarketModalItem}
              onPlaceOrder={handlePlaceOrder}
              onSelectUser={setProfileModalUid}
            />
          )}

          {activeSection === 'supply_demand' && (
            <SupplyDemandView
              key={currentUser.uid}
              listings={listings}
              currentUser={currentUser}
              users={users}
              config={config}
              isDark={isDark}
              isAuthenticated={isAuthenticated}
              onRequireAuth={openAuthGate}
              onAddListing={handleAddListing}
              onUpdateListing={handleUpdateListing}
              onSelectUser={setProfileModalUid}
            />
          )}

          {activeSection === 'orders' && (
            <OrdersView
              orders={orders}
              logistics={logistics}
              currentUser={currentUser}
              users={users}
              isAuthenticated={isAuthenticated}
              onRequireAuth={openAuthGate}
              onUpdateOrder={handleUpdateOrder}
              onSelectUser={setProfileModalUid}
              onOpenBatchModal={() => {
                if (!requireGoogleAuth('open batch payout dialog')) return;
                setBatchModalInitial({});
                setBatchModalOpen(true);
              }}
            />
          )}

          {activeSection === 'time_accountability' && (
            <TimeAccountabilityView
              currentUser={currentUser}
              users={users}
              listings={listings}
              sessions={sessions}
              reports={reports}
              config={config}
              isAuthenticated={isAuthenticated}
              onRequireAuth={openAuthGate}
              onUpdateUser={handleUpdateUser}
              onLogSession={handleLogSession}
              onSubmitReport={handleSubmitReport}
              onSelectUser={setProfileModalUid}
            />
          )}

          {activeSection === 'exchange' && (
            <ExchangeView
              offers={exchangeOffers}
              currentUser={currentUser}
              users={users}
              isAuthenticated={isAuthenticated}
              onRequireAuth={openAuthGate}
              onAddOffer={handleAddOffer}
              onUpdateOffer={handleUpdateOffer}
              onTransferHours={handleTransferHours}
              onSelectUser={setProfileModalUid}
            />
          )}

          {activeSection === 'associations' && (
            <AssociationsView
              associations={associations}
              currentUser={currentUser}
              users={users}
              isAuthenticated={isAuthenticated}
              onRequireAuth={openAuthGate}
              onCreateAssociation={handleCreateAssociation}
              onUpdateAssociation={handleUpdateAssociation}
              onSelectUser={setProfileModalUid}
              onOpenProfitBatchDialog={openProfitBatchDialog}
            />
          )}

          {activeSection === 'logistics' && (
            <LogisticsView
              providers={logistics}
              orders={orders}
              currentUser={currentUser}
              users={users}
              isAuthenticated={isAuthenticated}
              onRequireAuth={openAuthGate}
              onAddProvider={handleAddProvider}
              onUpdateOrder={handleUpdateOrder}
              onSelectUser={setProfileModalUid}
            />
          )}

          {activeSection === 'messages' && (
            <MessagesView
              currentUser={currentUser}
              users={users}
              messages={messages}
              initialRecipientUid={messagePeerUid}
              isAuthenticated={isAuthenticated}
              onRequireAuth={openAuthGate}
              onSendMessage={handleSendMessage}
              onToggleMute={handleToggleMute}
              onSelectUser={setProfileModalUid}
            />
          )}

          {activeSection === 'profile' && (
            <ProfileView
              key={currentUser.uid}
              currentUser={currentUser}
              isDark={isDark}
              isAuthenticated={isAuthenticated}
              onRequireAuth={openAuthGate}
              myListingsCount={listings.filter((l) => l.ownerUid === currentUser.uid).length}
              onUpdateUser={handleUpdateUser}
              onSyncPinToMyListings={handleSyncProfilePinToListings}
            />
          )}

          {activeSection === 'api' && (
            <ApiConsoleView
              currentUser={currentUser}
              users={users}
              listings={listings}
              orders={orders}
              config={config}
              isAuthenticated={isAuthenticated}
              onRequireAuth={openAuthGate}
            />
          )}

          {activeSection === 'admin' && (
            isAuthenticated && isAdminViewer ? (
              <AdminPanelView
                users={users}
                reports={reports}
                config={config}
                delegates={delegates}
                currentUser={currentUser}
                initialInspectUserUid={adminInspectUid}
                onClearInspectUser={() => setAdminInspectUid(null)}
                onUpdateUser={handleUpdateUser}
                onUpdateConfig={(cfg) => {
                  if (!requireGoogleAuth('update platform config') || !isAdminViewer) return;
                  setConfig(cfg);
                }}
                onResolveReport={handleResolveReport}
                onUpdateDelegates={(next) => {
                  if (!requireGoogleAuth('update admin delegates') || !isAdminViewer) return;
                  setDelegates(next);
                }}
                onSelectUser={setProfileModalUid}
                onDeleteAllMockData={handleDeleteAllMockData}
                onRestoreMockData={handleRestoreMockData}
                onAddMockSampleBatch={handleAddMockSampleBatch}
              />
            ) : (
              <GuestViewOnlyCard
                title={
                  isAuthenticated
                    ? 'Administrator Access Required'
                    : 'Sign in with Google for Admin Access'
                }
                description={
                  isAuthenticated
                    ? 'The Admin Governance Panel is restricted to verified Almodear administrators and authorized delegates.'
                    : 'Please sign in with an authorized administrator Google account to manage verification, fraud freezes, rates, and mock data.'
                }
                actionLabel={isAuthenticated ? 'Return to Map' : 'Sign in with Google'}
                onSignInClick={() =>
                  isAuthenticated
                    ? setActiveSection('map')
                    : openAuthGate('access administrator controls')
                }
              />
            )
          )}
        </main>
      </div>

      {/* Mobile Collapsible Bottom Navigation Bar (All Sections) */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#C5A45E]/45 bg-white/95 dark:bg-[#1E1E1E]/95 backdrop-blur-md">
        {mobileMenuExpanded && (
          <div className="p-3 border-b border-[#C5A45E]/30 bg-[#FAF6EC] dark:bg-[#242424] grid grid-cols-3 gap-2 max-h-64 overflow-y-auto">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveSection(item.id);
                    setMobileMenuExpanded(false);
                  }}
                  className={`px-2 py-2.5 rounded-xl border text-[11px] font-semibold flex flex-col items-center gap-1 ${
                    active
                      ? 'bg-[#9E7B32] text-white border-[#9E7B32]'
                      : 'bg-white dark:bg-[#1B1B1B] text-black dark:text-white border-[#C5A45E]/35'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="truncate max-w-full">{item.shortLabel}</span>
                </button>
              );
            })}
          </div>
        )}

        <nav className="h-14 px-1 flex items-center justify-around">
          {mobileQuickIds.map((id) => {
            const item = NAV_ITEMS.find((n) => n.id === id)!;
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveSection(item.id);
                  setMobileMenuExpanded(false);
                }}
                className={`flex flex-col items-center justify-center px-2 py-1 rounded-lg text-[10px] font-semibold ${
                  active ? 'text-[#9E7B32] dark:text-[#E7C87E]' : 'text-neutral-600 dark:text-neutral-300'
                }`}
              >
                <Icon className="w-4 h-4 mb-0.5" />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMenuExpanded((v) => !v)}
            className="flex flex-col items-center justify-center px-2 py-1 rounded-lg text-[10px] font-semibold text-[#8A6924] dark:text-[#E7C87E]"
            aria-expanded={mobileMenuExpanded}
          >
            {mobileMenuExpanded ? (
              <ChevronUp className="w-4 h-4 mb-0.5 rotate-180" />
            ) : (
              <Menu className="w-4 h-4 mb-0.5" />
            )}
            <span>{mobileMenuExpanded ? 'Close' : 'All'}</span>
          </button>
        </nav>
      </div>

      {/* Clickable User Profile Modal */}
      <UserProfileModal
        user={profileModalUser}
        listings={listings}
        isAdminViewer={isAdminViewer}
        onClose={() => setProfileModalUid(null)}
        onMessageUser={handleMessageUser}
        onOpenMarketItem={handleOpenMarketItem}
        onStartVideoVerification={(uid) => {
          setProfileModalUid(null);
          setAdminInspectUid(uid);
          setActiveSection('admin');
        }}
      />

      {/* Saved Batch Payment Modal */}
      {isAuthenticated && batchModalOpen && (
        <BatchPaymentModal
          open={batchModalOpen}
          onClose={() => setBatchModalOpen(false)}
          currentUser={currentUser}
          allUsers={users}
          presets={batchPresets}
          onSavePreset={(preset) => {
            if (!requireGoogleAuth('save batch payment presets')) return;
            setBatchPresets((prev) => [preset, ...prev]);
          }}
          onExecuteBatch={handleExecuteBatch}
          initialPresetName={batchModalInitial.name}
          initialRecipients={batchModalInitial.recipients}
        />
      )}

      {/* Google Sign-In Required Modal */}
      <GoogleAuthModal
        open={authModalOpen}
        actionLabel={authPromptAction}
        busy={authBusy}
        errorMessage={authModalError}
        isFirebaseConfigured={isFirebaseConfigured}
        onSignInWithGoogle={handleGoogleSignIn}
        onClose={() => setAuthModalOpen(false)}
      />
    </div>
  );
}
