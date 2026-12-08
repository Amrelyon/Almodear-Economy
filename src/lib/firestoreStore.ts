import {
  collection,
  deleteDoc,
  doc,
  DocumentData,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AdminDelegate,
  ApiOperationRecord,
  Association,
  AssociationChatMessage,
  AssociationMember,
  AssociationProject,
  BatchPaymentPreset,
  DailyLedgerEntry,
  DirectMessage,
  ExchangeOffer,
  HourClass,
  LogisticsProvider,
  MarketListing,
  MediaType,
  OrderRecord,
  PhotoLogEntry,
  PlatformConfig,
  ProjectGuide,
  ReportRecord,
  ScopeLevel,
  TimeSessionLog,
  UserProfile,
  WealthSuccessor,
} from '../types/almodear';
import { db, handleFirestoreError, isFirebaseConfigured, OperationType } from './firebase';

export const SUPER_ADMIN_EMAIL = 'amrelyon@gmail.com';

export function toSafeDocId(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  return cleaned || `doc_${Date.now()}`;
}

function clampStr(val: unknown, max: number, fallback = ''): string {
  const s = typeof val === 'string' ? val : val == null ? fallback : String(val);
  return s.slice(0, max);
}

function safeHttpsOrShortUrl(val: unknown, max = 500): string {
  const s = clampStr(val, max);
  if (s.startsWith('data:')) return '';
  return s;
}

function formatTs(val: unknown, dateOnly = false): string {
  if (val instanceof Timestamp) {
    const iso = val.toDate().toISOString();
    return dateOnly ? iso.slice(0, 10) : iso.slice(0, 16).replace('T', ' ');
  }
  if (typeof val === 'string' && val.trim()) {
    return dateOnly ? val.slice(0, 10) : val.slice(0, 19);
  }
  const iso = new Date().toISOString();
  return dateOnly ? iso.slice(0, 10) : iso.slice(0, 16).replace('T', ' ');
}

function safeFire(err: unknown, op: OperationType, path: string): never {
  return handleFirestoreError(err, op, path);
}

export interface PlatformBootstrapState {
  config: PlatformConfig | null;
  seedInitialized: boolean;
  seedCleared: boolean;
  profiles: UserProfile[];
  listings: MarketListing[];
  sessions: TimeSessionLog[];
  associations: Association[];
  exchangeOffers: ExchangeOffer[];
  logistics: LogisticsProvider[];
}

export interface AuthenticatedPrivateState {
  privateUsersByUid: Record<string, Partial<UserProfile>>;
  orders: OrderRecord[];
  messages: DirectMessage[];
  reports: ReportRecord[];
  batchPresets: BatchPaymentPreset[];
  delegates: AdminDelegate[];
  apiLogs: ApiOperationRecord[];
}

function mapPublicProfile(id: string, d: DocumentData): UserProfile {
  return {
    uid: clampStr(d.uid || id, 128),
    almUid: clampStr(d.almUid || `ALM-${id.slice(0, 4)}`, 32),
    name: clampStr(d.name || 'Member', 120),
    email: '',
    avatarUrl: clampStr(d.avatarUrl || '', 500),
    nationality: clampStr(d.nationality || 'Global', 80),
    country: clampStr(d.country || 'Egypt', 80),
    city: clampStr(d.city || 'Cairo', 80),
    district: clampStr(d.district || 'Downtown', 80),
    lat: Number(d.lat ?? 30.0444),
    lng: Number(d.lng ?? 31.2357),
    isOnline: Boolean(d.isOnline ?? false),
    isVerified: Boolean(d.isVerified ?? false),
    isBlocked: Boolean(d.isBlocked ?? false),
    frozenUntil: d.frozenUntil ? clampStr(d.frozenUntil, 40) : null,
    videoCallRequested: Boolean(d.videoCallRequested ?? false),
    hidePhotoLogFromPublic: Boolean(d.hidePhotoLogFromPublic ?? false),
    serviceSummary: clampStr(d.serviceSummary || '', 400),
    publicContact: '',
    socialLinks: '',
    adTitle: clampStr(d.adTitle || '', 120),
    adMediaUrl: clampStr(d.adMediaUrl || '', 500),
    adMediaType: (['image', 'video', 'none'].includes(String(d.adMediaType))
      ? d.adMediaType
      : 'none') as MediaType,
    dailyWorkingHours: Number(d.dailyWorkingHours ?? 8),
    availableHours: Number(d.availableHours ?? 0),
    hoursServed: Number(d.hoursServed ?? 0),
    hoursReceived: Number(d.hoursReceived ?? 0),
    earnedUsdBalance: Number(d.earnedUsdBalance ?? 0),
    spentUsdBalance: Number(d.spentUsdBalance ?? 0),
    dailyLedger: [],
    clientsServedCount: Number(d.clientsServedCount ?? 0),
    idleMinutesWithoutRequests: Number(d.idleMinutesWithoutRequests ?? 0),
    vacationCreditHours: Number(d.vacationCreditHours ?? 0),
    grantBalanceHours: 0,
    monthlyGrantHours: 0,
    monthlyGrantUntil: null,
    monthlyFeePaidUntil: '2027-01-07',
    photoHistory: [],
    wealthSuccessors: [],
    absentMonthsLimit: 12,
    mutedUserUids: [],
  };
}

function mapListing(id: string, d: DocumentData): MarketListing {
  return {
    id: clampStr(d.id || id, 128),
    itemNumber: clampStr(d.itemNumber || `ITM-${id.slice(-4)}`, 32),
    ownerUid: clampStr(d.ownerUid, 128),
    ownerAlmUid: clampStr(d.ownerAlmUid || 'ALM-1', 32),
    ownerName: clampStr(d.ownerName || 'Member', 120),
    ownerAvatar: clampStr(d.ownerAvatar || '', 500),
    direction: d.direction === 'demand' ? 'demand' : 'supply',
    kind: (['service', 'product', 'job'].includes(String(d.kind)) ? d.kind : 'service') as MarketListing['kind'],
    title: clampStr(d.title || 'Service', 140),
    category: clampStr(d.category || 'General', 80),
    description: clampStr(d.description || '', 1000),
    scope: (['district', 'city', 'country', 'global'].includes(String(d.scope))
      ? d.scope
      : 'city') as ScopeLevel,
    country: clampStr(d.country || 'Egypt', 80),
    city: clampStr(d.city || 'Cairo', 80),
    district: clampStr(d.district || 'Downtown', 80),
    lat: Number(d.lat ?? 30.0444),
    lng: Number(d.lng ?? 31.2357),
    mediaUrl: clampStr(d.mediaUrl || '', 500),
    mediaType: (['image', 'video', 'none'].includes(String(d.mediaType))
      ? d.mediaType
      : 'none') as MediaType,
    specs: clampStr(d.specs || '', 600),
    inventory: Number(d.inventory ?? 1),
    salesCount: Number(d.salesCount ?? 0),
    hoursCost: Number(d.hoursCost ?? 1),
    allowInstallments: Boolean(d.allowInstallments ?? false),
    maxInstallments: Number(d.maxInstallments ?? 1),
    allowSubscription: Boolean(d.allowSubscription ?? false),
    subscriptionInterval: (['monthly', 'yearly', 'none'].includes(String(d.subscriptionInterval))
      ? d.subscriptionInterval
      : 'none') as MarketListing['subscriptionInterval'],
    isAvailable: Boolean(d.isAvailable ?? true),
    adMediaUrl: clampStr(d.adMediaUrl || '', 500),
    adMediaType: (['image', 'video', 'none'].includes(String(d.adMediaType))
      ? d.adMediaType
      : 'none') as MediaType,
    associationId: d.associationId ? clampStr(d.associationId, 128) : undefined,
  };
}

function mapTimeSession(id: string, d: DocumentData): TimeSessionLog {
  return {
    id: clampStr(d.id || id, 128),
    providerUid: clampStr(d.providerUid, 128),
    providerAlmUid: clampStr(d.providerAlmUid || 'ALM-1', 32),
    providerName: clampStr(d.providerName || 'Provider', 120),
    clientUid: clampStr(d.clientUid, 128),
    clientAlmUid: clampStr(d.clientAlmUid || 'ALM-2', 32),
    clientName: clampStr(d.clientName || 'Client', 120),
    serviceTitle: clampStr(d.serviceTitle || 'Service', 160),
    durationHours: Number(d.durationHours ?? 1),
    scope: (['district', 'city', 'country', 'global'].includes(String(d.scope))
      ? d.scope
      : 'city') as ScopeLevel,
    hourClass: (['Closed', 'Easy', 'Medium', 'Hard'].includes(String(d.hourClass))
      ? d.hourClass
      : 'Medium') as HourClass,
    usdEquivalent: Number(d.usdEquivalent ?? 0),
    status: d.status === 'disputed' ? 'disputed' : 'completed',
    createdAt: formatTs(d.createdAt),
  };
}

function mapOrder(id: string, d: DocumentData): OrderRecord {
  return {
    id: clampStr(d.id || id, 128),
    buyerUid: clampStr(d.buyerUid, 128),
    buyerAlmUid: clampStr(d.buyerAlmUid || 'ALM-1', 32),
    buyerName: clampStr(d.buyerName || 'Buyer', 120),
    sellerUid: clampStr(d.sellerUid, 128),
    sellerAlmUid: clampStr(d.sellerAlmUid || 'ALM-2', 32),
    sellerName: clampStr(d.sellerName || 'Seller', 120),
    listingId: clampStr(d.listingId || '', 128),
    itemNumber: clampStr(d.itemNumber || 'ITM-1001', 32),
    itemTitle: clampStr(d.itemTitle || 'Item', 140),
    quantity: Number(d.quantity ?? 1),
    totalHours: Number(d.totalHours ?? 1),
    totalUsdValue: Number(d.totalUsdValue ?? 0),
    paymentMode: (['one_time', 'installment', 'subscription'].includes(String(d.paymentMode))
      ? d.paymentMode
      : 'one_time') as OrderRecord['paymentMode'],
    installmentsTotal: Number(d.installmentsTotal ?? 1),
    installmentsPaid: Number(d.installmentsPaid ?? 0),
    subscriptionInterval: (['monthly', 'yearly', 'none'].includes(String(d.subscriptionInterval))
      ? d.subscriptionInterval
      : 'none') as OrderRecord['subscriptionInterval'],
    subscriptionActive: Boolean(d.subscriptionActive ?? false),
    deliveryProviderId: d.deliveryProviderId ? clampStr(d.deliveryProviderId, 128) : null,
    deliveryProviderName: d.deliveryProviderName ? clampStr(d.deliveryProviderName, 120) : null,
    deliveryPriceHours: Number(d.deliveryPriceHours ?? 0),
    deliveryStatus: (['none', 'requested', 'in_transit', 'delivered_confirmed'].includes(
      String(d.deliveryStatus)
    )
      ? d.deliveryStatus
      : 'none') as OrderRecord['deliveryStatus'],
    buyerConfirmed: Boolean(d.buyerConfirmed ?? false),
    status: (['pending', 'delivered', 'completed', 'cancelled'].includes(String(d.status))
      ? d.status
      : 'pending') as OrderRecord['status'],
    scope: (['district', 'city', 'country', 'global'].includes(String(d.scope))
      ? d.scope
      : 'city') as ScopeLevel,
    country: clampStr(d.country || 'Egypt', 80),
    city: clampStr(d.city || 'Cairo', 80),
    district: clampStr(d.district || 'Downtown', 80),
    createdAt: formatTs(d.createdAt),
  };
}

function mapExchangeOffer(id: string, d: DocumentData): ExchangeOffer {
  return {
    id: clampStr(d.id || id, 128),
    sellerUid: clampStr(d.sellerUid, 128),
    sellerAlmUid: clampStr(d.sellerAlmUid || 'ALM-1', 32),
    sellerName: clampStr(d.sellerName || 'Member', 120),
    sellerAvatar: clampStr(d.sellerAvatar || '', 500),
    hoursAmount: Number(d.hoursAmount ?? 1),
    askingUsd: Number(d.askingUsd ?? 0),
    buyerUid: d.buyerUid ? clampStr(d.buyerUid, 128) : null,
    buyerAlmUid: d.buyerAlmUid ? clampStr(d.buyerAlmUid, 32) : null,
    buyerName: d.buyerName ? clampStr(d.buyerName, 120) : null,
    status: (['open', 'buyer_committed', 'seller_confirmed', 'cancelled'].includes(String(d.status))
      ? d.status
      : 'open') as ExchangeOffer['status'],
    createdAt: formatTs(d.createdAt),
  };
}

function mapLogistics(id: string, d: DocumentData): LogisticsProvider {
  return {
    id: clampStr(d.id || id, 128),
    ownerUid: clampStr(d.ownerUid, 128),
    ownerAlmUid: clampStr(d.ownerAlmUid || 'ALM-1', 32),
    ownerName: clampStr(d.ownerName || 'Courier', 120),
    name: clampStr(d.name || 'Logistics Provider', 120),
    isAssociation: Boolean(d.isAssociation ?? false),
    scope: (['district', 'city', 'country', 'global'].includes(String(d.scope))
      ? d.scope
      : 'city') as ScopeLevel,
    country: clampStr(d.country || 'Egypt', 80),
    city: clampStr(d.city || 'Cairo', 80),
    district: clampStr(d.district || 'Downtown', 80),
    itemTypes: clampStr(d.itemTypes || '', 200),
    priceHours: Number(d.priceHours ?? 0),
    isActive: Boolean(d.isActive ?? true),
  };
}

function mapDirectMessage(id: string, d: DocumentData): DirectMessage {
  return {
    id: clampStr(d.id || id, 128),
    senderUid: clampStr(d.senderUid, 128),
    senderAlmUid: clampStr(d.senderAlmUid || 'ALM-1', 32),
    senderName: clampStr(d.senderName || 'Member', 120),
    recipientUid: clampStr(d.recipientUid, 128),
    recipientAlmUid: clampStr(d.recipientAlmUid || 'ALM-2', 32),
    text: clampStr(d.text || '', 1000),
    createdAt: formatTs(d.createdAt),
  };
}

function mapReport(id: string, d: DocumentData): ReportRecord {
  return {
    id: clampStr(d.id || id, 128),
    reporterUid: clampStr(d.reporterUid, 128),
    reporterAlmUid: clampStr(d.reporterAlmUid || 'ALM-1', 32),
    reporterName: clampStr(d.reporterName || 'Reporter', 120),
    targetUid: clampStr(d.targetUid, 128),
    targetAlmUid: clampStr(d.targetAlmUid || 'ALM-2', 32),
    targetName: clampStr(d.targetName || 'Target', 120),
    type: (['misconduct', 'excuse', 'witness'].includes(String(d.type))
      ? d.type
      : 'excuse') as ReportRecord['type'],
    reason: clampStr(d.reason || '', 1000),
    evidenceUrl: clampStr(d.evidenceUrl || '', 500),
    hoursDeducted: Number(d.hoursDeducted ?? 0),
    status: d.status === 'resolved' ? 'resolved' : 'open',
    createdAt: formatTs(d.createdAt),
  };
}

export async function loadPublicWorkspaceState(): Promise<PlatformBootstrapState | null> {
  if (!isFirebaseConfigured || !db) return null;
  const firestoreDb = db;

  let config: PlatformConfig | null = null;
  let seedInitialized = false;
  let seedCleared = false;

  try {
    const cfgSnap = await getDoc(doc(firestoreDb, 'platform_config', 'global'));
    if (cfgSnap.exists()) {
      const d = cfgSnap.data();
      config = {
        closedRateUsd: Number(d.closedRateUsd ?? 0),
        easyRateUsd: Number(d.easyRateUsd ?? 10),
        mediumRateUsd: Number(d.mediumRateUsd ?? 50),
        hardRateUsd: Number(d.hardRateUsd ?? 100),
        monthlyPlatformFeeHours: Number(d.monthlyPlatformFeeHours ?? 4),
        adminSuccessorEmail: clampStr(d.adminSuccessorEmail || 'successor@almodear.network', 200),
        adminSuccessorMonths: Number(d.adminSuccessorMonths ?? 6),
        adminAbsent: Boolean(d.adminAbsent ?? false),
      };
      seedInitialized = Boolean(d.seedInitialized ?? false);
      seedCleared = Boolean(d.seedCleared ?? false);
    }
  } catch (err) {
    safeFire(err, OperationType.GET, 'platform_config/global');
  }

  let profiles: UserProfile[] = [];
  try {
    const profSnaps = await getDocs(
      query(collection(firestoreDb, 'public_profiles'), where('isBlocked', '==', false), limit(100))
    );
    profiles = profSnaps.docs.map((docSnap) => mapPublicProfile(docSnap.id, docSnap.data()));
  } catch (err) {
    safeFire(err, OperationType.LIST, 'public_profiles');
  }

  let listings: MarketListing[] = [];
  try {
    const listSnaps = await getDocs(query(collection(firestoreDb, 'listings'), limit(100)));
    listings = listSnaps.docs.map((docSnap) => mapListing(docSnap.id, docSnap.data()));
  } catch (err) {
    safeFire(err, OperationType.LIST, 'listings');
  }

  let sessions: TimeSessionLog[] = [];
  try {
    const sesSnaps = await getDocs(query(collection(firestoreDb, 'time_sessions'), limit(100)));
    sessions = sesSnaps.docs.map((docSnap) => mapTimeSession(docSnap.id, docSnap.data()));
  } catch (err) {
    safeFire(err, OperationType.LIST, 'time_sessions');
  }

  let associations: Association[] = [];
  try {
    const assocSnaps = await getDocs(query(collection(firestoreDb, 'associations'), limit(50)));
    associations = await Promise.all(
      assocSnaps.docs.map(async (assocDoc) => {
        const d = assocDoc.data();
        const entrySnaps = await getDocs(
          query(collection(firestoreDb, 'associations', assocDoc.id, 'entries'), limit(100))
        );
        const members: AssociationMember[] = [];
        const projects: AssociationProject[] = [];
        const guides: ProjectGuide[] = [];
        const messages: AssociationChatMessage[] = [];
        for (const eDoc of entrySnaps.docs) {
          const eData = eDoc.data();
          const payload = (eData.payload || {}) as Record<string, unknown>;
          if (eData.entryKind === 'member') {
            members.push(payload as unknown as AssociationMember);
          } else if (eData.entryKind === 'project') {
            projects.push(payload as unknown as AssociationProject);
          } else if (eData.entryKind === 'guide') {
            guides.push(payload as unknown as ProjectGuide);
          } else if (eData.entryKind === 'message') {
            messages.push(payload as unknown as AssociationChatMessage);
          }
        }
        return {
          id: clampStr(d.id || assocDoc.id, 128),
          name: clampStr(d.name || 'Association', 140),
          description: clampStr(d.description || '', 600),
          country: clampStr(d.country || 'Egypt', 80),
          city: clampStr(d.city || 'Cairo', 80),
          district: clampStr(d.district || 'Downtown', 80),
          leaderUid: clampStr(d.leaderUid || d.founderUid || '', 128),
          totalProfitHours: Number(d.totalProfitHours ?? 0),
          linkedItemNumbers: Array.isArray(d.linkedItemNumbers)
            ? d.linkedItemNumbers.map((x: unknown) => String(x))
            : [],
          members,
          projects,
          guides: guides.map((g) => ({
            ...g,
            steps: Array.isArray(g.steps) ? g.steps : [],
            likesUids: Array.isArray(g.likesUids) ? g.likesUids : [],
            dislikesUids: Array.isArray(g.dislikesUids) ? g.dislikesUids : [],
            comments: Array.isArray(g.comments) ? g.comments : [],
            assignedMemberUids: Array.isArray(g.assignedMemberUids) ? g.assignedMemberUids : [],
          })),
          messages: messages.sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
        };
      })
    );
  } catch (err) {
    safeFire(err, OperationType.LIST, 'associations');
  }

  let exchangeOffers: ExchangeOffer[] = [];
  try {
    const exSnaps = await getDocs(query(collection(firestoreDb, 'exchange_offers'), limit(100)));
    exchangeOffers = exSnaps.docs.map((docSnap) => mapExchangeOffer(docSnap.id, docSnap.data()));
  } catch (err) {
    safeFire(err, OperationType.LIST, 'exchange_offers');
  }

  let logistics: LogisticsProvider[] = [];
  try {
    const logSnaps = await getDocs(query(collection(firestoreDb, 'logistics_providers'), limit(100)));
    logistics = logSnaps.docs.map((docSnap) => mapLogistics(docSnap.id, docSnap.data()));
  } catch (err) {
    safeFire(err, OperationType.LIST, 'logistics_providers');
  }

  return {
    config,
    seedInitialized,
    seedCleared,
    profiles,
    listings,
    sessions,
    associations,
    exchangeOffers,
    logistics,
  };
}

export async function loadUserLedgerAndPhotos(
  uid: string
): Promise<{ ledger: DailyLedgerEntry[]; photos: PhotoLogEntry[] }> {
  if (!isFirebaseConfigured || !db) return { ledger: [], photos: [] };
  const safeUid = toSafeDocId(uid);
  const ledger: DailyLedgerEntry[] = [];
  const photos: PhotoLogEntry[] = [];

  try {
    const lSnaps = await getDocs(
      query(collection(db, 'users_private', safeUid, 'ledger'), limit(100))
    );
    for (const dSnap of lSnaps.docs) {
      const d = dSnap.data();
      ledger.push({
        id: clampStr(d.id || dSnap.id, 128),
        date: clampStr(d.date || formatTs(d.createdAt, true), 20),
        serviceTitle: clampStr(d.serviceTitle || 'Service', 160),
        hoursDelta: Number(d.hoursDelta ?? 0),
        rateUsdAtTime: Number(d.rateUsdAtTime ?? 0),
        hourClassAtTime: (['Closed', 'Easy', 'Medium', 'Hard'].includes(String(d.hourClassAtTime))
          ? d.hourClassAtTime
          : 'Medium') as HourClass,
        lockedUsdDelta: Number(d.lockedUsdDelta ?? 0),
        scope: (['district', 'city', 'country', 'global'].includes(String(d.scope))
          ? d.scope
          : 'city') as ScopeLevel,
        counterpartyAlmUid: d.counterpartyAlmUid ? clampStr(d.counterpartyAlmUid, 32) : undefined,
        kind: (['earned', 'spent', 'grant', 'deduction'].includes(String(d.kind))
          ? d.kind
          : 'earned') as DailyLedgerEntry['kind'],
        createdAt: clampStr(d.displayTime || formatTs(d.createdAt), 40),
      });
    }
    ledger.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    // Optional subcollection read when not authorized
  }

  try {
    const pSnaps = await getDocs(
      query(collection(db, 'users_private', safeUid, 'photo_logs'), limit(50))
    );
    for (const pSnap of pSnaps.docs) {
      const d = pSnap.data();
      photos.push({
        id: clampStr(d.id || pSnap.id, 128),
        dataUrl: clampStr(d.dataUrl || '', 140000),
        capturedAt: clampStr(d.capturedAt || formatTs(d.createdAt), 40),
        note: clampStr(d.note || 'Live Camera Identity Snapshot', 240),
        source: 'live_camera',
      });
    }
    photos.sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));
  } catch {
    // Optional subcollection read when not authorized
  }

  return { ledger, photos };
}

export async function loadAuthenticatedPrivateState(
  uid: string,
  email: string,
  isAdmin: boolean
): Promise<AuthenticatedPrivateState> {
  if (!isFirebaseConfigured || !db) {
    return {
      privateUsersByUid: {},
      orders: [],
      messages: [],
      reports: [],
      batchPresets: [],
      delegates: [],
      apiLogs: [],
    };
  }
  const firestoreDb = db;
  const safeUid = toSafeDocId(uid);

  // If root Super Admin amrelyon@gmail.com signs in, ensure /admins/{uid} exists
  if (email.toLowerCase() === SUPER_ADMIN_EMAIL) {
    try {
      const adminRef = doc(firestoreDb, 'admins', safeUid);
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        await setDoc(adminRef, {
          userId: safeUid,
          almUid: 'ALM-1',
          name: 'Amr El-Lyon',
          email: SUPER_ADMIN_EMAIL,
          role: 'super_admin',
          permissions: ['verification', 'fraud_freeze', 'grants', 'rates', 'reports'],
          votedCeoUid: safeUid,
          createdAt: serverTimestamp(),
        });
      }
    } catch {
      // Root admin email check also grants isAdmin directly in firestore.rules
    }
  }

  const privateUsersByUid: Record<string, Partial<UserProfile>> = {};

  if (isAdmin) {
    try {
      const allPrivSnaps = await getDocs(query(collection(firestoreDb, 'users_private'), limit(100)));
      for (const privDoc of allPrivSnaps.docs) {
        const d = privDoc.data();
        const { ledger, photos } = await loadUserLedgerAndPhotos(privDoc.id);
        privateUsersByUid[privDoc.id] = {
          email: clampStr(d.email || '', 200),
          publicContact: clampStr(d.publicContact || '', 200),
          socialLinks: clampStr(d.socialLinks || '', 500),
          absentMonthsLimit: Number(d.absentMonthsLimit ?? 12),
          grantBalanceHours: Number(d.grantBalanceHours ?? 0),
          monthlyGrantHours: Number(d.monthlyGrantHours ?? 0),
          monthlyGrantUntil: d.monthlyGrantUntil ? clampStr(d.monthlyGrantUntil, 40) : null,
          monthlyFeePaidUntil: clampStr(d.monthlyFeePaidUntil || '2027-01-07', 40),
          wealthSuccessors: Array.isArray(d.wealthSuccessors)
            ? (d.wealthSuccessors as WealthSuccessor[])
            : [],
          mutedUserUids: Array.isArray(d.mutedUserUids)
            ? d.mutedUserUids.map((x: unknown) => String(x))
            : [],
          dailyLedger: ledger,
          photoHistory: photos,
        };
      }
    } catch (err) {
      safeFire(err, OperationType.LIST, 'users_private');
    }
  } else {
    try {
      const ownPrivSnap = await getDoc(doc(firestoreDb, 'users_private', safeUid));
      if (ownPrivSnap.exists()) {
        const d = ownPrivSnap.data();
        const { ledger, photos } = await loadUserLedgerAndPhotos(safeUid);
        privateUsersByUid[safeUid] = {
          email: clampStr(d.email || email, 200),
          publicContact: clampStr(d.publicContact || '', 200),
          socialLinks: clampStr(d.socialLinks || '', 500),
          absentMonthsLimit: Number(d.absentMonthsLimit ?? 12),
          grantBalanceHours: Number(d.grantBalanceHours ?? 0),
          monthlyGrantHours: Number(d.monthlyGrantHours ?? 0),
          monthlyGrantUntil: d.monthlyGrantUntil ? clampStr(d.monthlyGrantUntil, 40) : null,
          monthlyFeePaidUntil: clampStr(d.monthlyFeePaidUntil || '2027-01-07', 40),
          wealthSuccessors: Array.isArray(d.wealthSuccessors)
            ? (d.wealthSuccessors as WealthSuccessor[])
            : [],
          mutedUserUids: Array.isArray(d.mutedUserUids)
            ? d.mutedUserUids.map((x: unknown) => String(x))
            : [],
          dailyLedger: ledger,
          photoHistory: photos,
        };
      }
    } catch (err) {
      safeFire(err, OperationType.GET, `users_private/${safeUid}`);
    }
  }

  // Orders (admin sees all; user sees buyer + seller orders)
  const orderMap = new Map<string, OrderRecord>();
  try {
    if (isAdmin) {
      const oSnaps = await getDocs(query(collection(firestoreDb, 'orders'), limit(100)));
      oSnaps.docs.forEach((docSnap) => orderMap.set(docSnap.id, mapOrder(docSnap.id, docSnap.data())));
    } else {
      const [bSnaps, sSnaps] = await Promise.all([
        getDocs(query(collection(firestoreDb, 'orders'), where('buyerUid', '==', safeUid), limit(50))),
        getDocs(query(collection(firestoreDb, 'orders'), where('sellerUid', '==', safeUid), limit(50))),
      ]);
      bSnaps.docs.forEach((docSnap) => orderMap.set(docSnap.id, mapOrder(docSnap.id, docSnap.data())));
      sSnaps.docs.forEach((docSnap) => orderMap.set(docSnap.id, mapOrder(docSnap.id, docSnap.data())));
    }
  } catch (err) {
    safeFire(err, OperationType.LIST, 'orders');
  }

  // Direct Messages
  const msgMap = new Map<string, DirectMessage>();
  try {
    if (isAdmin) {
      const mSnaps = await getDocs(query(collection(firestoreDb, 'direct_messages'), limit(100)));
      mSnaps.docs.forEach((docSnap) =>
        msgMap.set(docSnap.id, mapDirectMessage(docSnap.id, docSnap.data()))
      );
    } else {
      const [sentSnaps, recvSnaps] = await Promise.all([
        getDocs(
          query(collection(firestoreDb, 'direct_messages'), where('senderUid', '==', safeUid), limit(50))
        ),
        getDocs(
          query(
            collection(firestoreDb, 'direct_messages'),
            where('recipientUid', '==', safeUid),
            limit(50)
          )
        ),
      ]);
      sentSnaps.docs.forEach((docSnap) =>
        msgMap.set(docSnap.id, mapDirectMessage(docSnap.id, docSnap.data()))
      );
      recvSnaps.docs.forEach((docSnap) =>
        msgMap.set(docSnap.id, mapDirectMessage(docSnap.id, docSnap.data()))
      );
    }
  } catch (err) {
    safeFire(err, OperationType.LIST, 'direct_messages');
  }

  // Reports
  const reportMap = new Map<string, ReportRecord>();
  try {
    if (isAdmin) {
      const rSnaps = await getDocs(query(collection(firestoreDb, 'reports'), limit(100)));
      rSnaps.docs.forEach((docSnap) => reportMap.set(docSnap.id, mapReport(docSnap.id, docSnap.data())));
    } else {
      const [repSnaps, tgtSnaps] = await Promise.all([
        getDocs(
          query(collection(firestoreDb, 'reports'), where('reporterUid', '==', safeUid), limit(50))
        ),
        getDocs(
          query(collection(firestoreDb, 'reports'), where('targetUid', '==', safeUid), limit(50))
        ),
      ]);
      repSnaps.docs.forEach((docSnap) =>
        reportMap.set(docSnap.id, mapReport(docSnap.id, docSnap.data()))
      );
      tgtSnaps.docs.forEach((docSnap) =>
        reportMap.set(docSnap.id, mapReport(docSnap.id, docSnap.data()))
      );
    }
  } catch (err) {
    safeFire(err, OperationType.LIST, 'reports');
  }

  // Batch Presets
  let batchPresets: BatchPaymentPreset[] = [];
  try {
    const bpQuery = isAdmin
      ? query(collection(firestoreDb, 'batch_presets'), limit(50))
      : query(collection(firestoreDb, 'batch_presets'), where('ownerUid', '==', safeUid), limit(50));
    const bpSnaps = await getDocs(bpQuery);
    batchPresets = bpSnaps.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: clampStr(d.id || docSnap.id, 128),
        name: clampStr(d.name || 'Preset', 140),
        recipients: Array.isArray(d.recipients)
          ? (d.recipients as BatchPaymentPreset['recipients'])
          : [],
        createdAt: formatTs(d.createdAt, true),
      };
    });
  } catch (err) {
    safeFire(err, OperationType.LIST, 'batch_presets');
  }

  // Delegates
  let delegates: AdminDelegate[] = [];
  if (isAdmin) {
    try {
      const admSnaps = await getDocs(query(collection(firestoreDb, 'admins'), limit(50)));
      delegates = admSnaps.docs
        .map((docSnap) => {
          const d = docSnap.data();
          if (d.role === 'super_admin') return null;
          return {
            uid: clampStr(d.userId || docSnap.id, 128),
            almUid: clampStr(d.almUid || 'ALM-2', 32),
            name: clampStr(d.name || 'Delegate', 120),
            email: clampStr(d.email || '', 200),
            permissions: Array.isArray(d.permissions)
              ? (d.permissions as AdminDelegate['permissions'])
              : [],
            votedCeoUid: d.votedCeoUid ? clampStr(d.votedCeoUid, 128) : null,
          };
        })
        .filter((x): x is AdminDelegate => x !== null);
    } catch (err) {
      safeFire(err, OperationType.LIST, 'admins');
    }
  }

  // API Logs
  let apiLogs: ApiOperationRecord[] = [];
  try {
    const logQuery = isAdmin
      ? query(collection(firestoreDb, 'api_logs'), limit(100))
      : query(collection(firestoreDb, 'api_logs'), where('actorUid', '==', safeUid), limit(100));
    const logSnaps = await getDocs(logQuery);
    apiLogs = logSnaps.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: clampStr(d.id || docSnap.id, 128),
        almUid: clampStr(d.actorAlmUid || 'ALM-1', 32),
        userName: clampStr(d.actorName || 'Member', 120),
        operation: clampStr(d.operation || 'Operation', 100),
        endpoint: clampStr(d.endpoint || '/api/almodear/operations', 120),
        summary: clampStr(d.payloadSummary || '', 500),
        timestamp:
          d.createdAt instanceof Timestamp
            ? d.createdAt.toDate().toISOString()
            : new Date().toISOString(),
      };
    });
    apiLogs.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  } catch {
    // Optional fallback
  }

  return {
    privateUsersByUid,
    orders: Array.from(orderMap.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    messages: Array.from(msgMap.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    reports: Array.from(reportMap.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    batchPresets,
    delegates,
    apiLogs,
  };
}

export async function persistUserProfile(
  user: UserProfile,
  opts: { actorUid: string; isAdmin: boolean }
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  if (!opts.isAdmin && opts.actorUid !== user.uid) return;

  const safeUid = toSafeDocId(user.uid);
  const pubRef = doc(db, 'public_profiles', safeUid);
  const privRef = doc(db, 'users_private', safeUid);

  try {
    const existingPub = await getDoc(pubRef);
    const pubBase = {
      uid: safeUid,
      almUid: clampStr(user.almUid, 32),
      name: clampStr(user.name || 'Member', 120),
      avatarUrl: safeHttpsOrShortUrl(user.avatarUrl, 500),
      nationality: clampStr(user.nationality || 'Global', 80),
      country: clampStr(user.country || 'Egypt', 80),
      city: clampStr(user.city || 'Cairo', 80),
      district: clampStr(user.district || 'Downtown', 80),
      lat: Number(user.lat ?? 30.0444),
      lng: Number(user.lng ?? 31.2357),
      isOnline: Boolean(user.isOnline),
      videoCallRequested: Boolean(user.videoCallRequested),
      hidePhotoLogFromPublic: Boolean(user.hidePhotoLogFromPublic),
      serviceSummary: clampStr(user.serviceSummary || '', 400),
      adTitle: clampStr(user.adTitle || '', 120),
      adMediaUrl: safeHttpsOrShortUrl(user.adMediaUrl, 500),
      adMediaType: user.adMediaType,
      dailyWorkingHours: Math.min(24, Math.max(0, Number(user.dailyWorkingHours ?? 8))),
      availableHours: Math.max(0, Number(user.availableHours ?? 0)),
      hoursServed: Math.max(0, Number(user.hoursServed ?? 0)),
      hoursReceived: Math.max(0, Number(user.hoursReceived ?? 0)),
      earnedUsdBalance: Math.max(0, Number(user.earnedUsdBalance ?? 0)),
      spentUsdBalance: Math.max(0, Number(user.spentUsdBalance ?? 0)),
      clientsServedCount: Math.max(0, Number(user.clientsServedCount ?? 0)),
      idleMinutesWithoutRequests: Math.max(0, Number(user.idleMinutesWithoutRequests ?? 0)),
      vacationCreditHours: Math.max(0, Number(user.vacationCreditHours ?? 0)),
      updatedAt: serverTimestamp(),
    };

    if (!existingPub.exists()) {
      await setDoc(pubRef, {
        ...pubBase,
        isVerified: opts.isAdmin ? Boolean(user.isVerified) : false,
        isBlocked: opts.isAdmin ? Boolean(user.isBlocked) : false,
        frozenUntil: opts.isAdmin ? user.frozenUntil || null : null,
        createdAt: serverTimestamp(),
      });
    } else if (opts.isAdmin) {
      await updateDoc(pubRef, {
        ...pubBase,
        isVerified: Boolean(user.isVerified),
        isBlocked: Boolean(user.isBlocked),
        frozenUntil: user.frozenUntil || null,
      });
    } else {
      const { uid: _u, almUid: _a, ...ownerEditableFields } = pubBase;
      await updateDoc(pubRef, ownerEditableFields);
    }

    const existingPriv = await getDoc(privRef);
    const ownerPrivUpdates = {
      publicContact: clampStr(user.publicContact || '', 200),
      socialLinks: clampStr(user.socialLinks || '', 500),
      absentMonthsLimit: Math.min(24, Math.max(1, Number(user.absentMonthsLimit || 12))),
      photoCount: Math.max(0, user.photoHistory.length),
      monthlyFeePaidUntil: clampStr(user.monthlyFeePaidUntil || '2027-01-07', 40),
      wealthSuccessors: user.wealthSuccessors.slice(0, 10),
      mutedUserUids: user.mutedUserUids.slice(0, 100),
      updatedAt: serverTimestamp(),
    };

    if (!existingPriv.exists()) {
      await setDoc(privRef, {
        userId: safeUid,
        email: clampStr(user.email || `${safeUid}@almodear.network`, 200),
        ...ownerPrivUpdates,
        grantBalanceHours: opts.isAdmin ? Math.max(0, Number(user.grantBalanceHours ?? 0)) : 0,
        monthlyGrantHours: opts.isAdmin ? Math.max(0, Number(user.monthlyGrantHours ?? 0)) : 0,
        monthlyGrantUntil: opts.isAdmin ? user.monthlyGrantUntil || null : null,
      });
    } else if (opts.isAdmin) {
      await updateDoc(privRef, {
        ...ownerPrivUpdates,
        grantBalanceHours: Math.max(0, Number(user.grantBalanceHours ?? 0)),
        monthlyGrantHours: Math.max(0, Number(user.monthlyGrantHours ?? 0)),
        monthlyGrantUntil: user.monthlyGrantUntil || null,
      });
    } else {
      await updateDoc(privRef, ownerPrivUpdates);
    }

    // Persist any newly added photo snapshots to /users_private/{uid}/photo_logs
    for (const ph of user.photoHistory.slice(0, 10)) {
      const phId = toSafeDocId(ph.id);
      const phRef = doc(db, 'users_private', safeUid, 'photo_logs', phId);
      const phSnap = await getDoc(phRef);
      if (!phSnap.exists()) {
        await setDoc(phRef, {
          id: phId,
          userId: safeUid,
          dataUrl: clampStr(ph.dataUrl || '', 135000),
          capturedAt: clampStr(ph.capturedAt, 40),
          note: clampStr(ph.note || 'Live Camera Identity Snapshot', 240),
          source: 'live_camera',
          createdAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    safeFire(err, OperationType.WRITE, `public_profiles/${safeUid}`);
  }
}

export async function persistLedgerEntry(
  userId: string,
  entry: DailyLedgerEntry,
  opts: { actorUid: string; isAdmin: boolean }
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  if (!opts.isAdmin && opts.actorUid !== userId) return;
  const safeUid = toSafeDocId(userId);
  const safeId = toSafeDocId(entry.id);
  try {
    const ref = doc(db, 'users_private', safeUid, 'ledger', safeId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: safeId,
        userId: safeUid,
        date: clampStr(entry.date, 20),
        serviceTitle: clampStr(entry.serviceTitle, 160),
        hoursDelta: Number(entry.hoursDelta),
        rateUsdAtTime: Math.max(0, Number(entry.rateUsdAtTime)),
        hourClassAtTime: entry.hourClassAtTime,
        lockedUsdDelta: Number(entry.lockedUsdDelta),
        scope: entry.scope,
        counterpartyAlmUid: entry.counterpartyAlmUid
          ? clampStr(entry.counterpartyAlmUid, 32)
          : null,
        kind: entry.kind,
        displayTime: clampStr(entry.createdAt, 40),
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    safeFire(err, OperationType.WRITE, `users_private/${safeUid}/ledger/${safeId}`);
  }
}

export async function persistListing(listing: MarketListing): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const safeId = toSafeDocId(listing.id);
  const ref = doc(db, 'listings', safeId);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: safeId,
        ownerUid: toSafeDocId(listing.ownerUid),
        ownerAlmUid: clampStr(listing.ownerAlmUid, 32),
        ownerName: clampStr(listing.ownerName, 120),
        ownerAvatar: safeHttpsOrShortUrl(listing.ownerAvatar, 500),
        direction: listing.direction,
        kind: listing.kind,
        title: clampStr(listing.title, 140),
        category: clampStr(listing.category, 80),
        description: clampStr(listing.description, 1000),
        scope: listing.scope,
        country: clampStr(listing.country, 80),
        city: clampStr(listing.city, 80),
        district: clampStr(listing.district, 80),
        lat: Number(listing.lat),
        lng: Number(listing.lng),
        itemNumber: clampStr(listing.itemNumber, 32),
        mediaUrl: safeHttpsOrShortUrl(listing.mediaUrl, 500),
        mediaType: listing.mediaType,
        specs: clampStr(listing.specs, 600),
        inventory: Math.max(0, Number(listing.inventory)),
        salesCount: Math.max(0, Number(listing.salesCount)),
        hoursCost: Math.max(0, Number(listing.hoursCost)),
        allowInstallments: Boolean(listing.allowInstallments),
        maxInstallments: Math.min(12, Math.max(1, Number(listing.maxInstallments || 1))),
        allowSubscription: Boolean(listing.allowSubscription),
        subscriptionInterval: listing.subscriptionInterval,
        isAvailable: Boolean(listing.isAvailable),
        adMediaUrl: safeHttpsOrShortUrl(listing.adMediaUrl, 500),
        adMediaType: listing.adMediaType,
        associationId: listing.associationId ? toSafeDocId(listing.associationId) : null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: clampStr(listing.title, 140),
        category: clampStr(listing.category, 80),
        description: clampStr(listing.description, 1000),
        scope: listing.scope,
        country: clampStr(listing.country, 80),
        city: clampStr(listing.city, 80),
        district: clampStr(listing.district, 80),
        lat: Number(listing.lat),
        lng: Number(listing.lng),
        mediaUrl: safeHttpsOrShortUrl(listing.mediaUrl, 500),
        mediaType: listing.mediaType,
        specs: clampStr(listing.specs, 600),
        inventory: Math.max(0, Number(listing.inventory)),
        hoursCost: Math.max(0, Number(listing.hoursCost)),
        allowInstallments: Boolean(listing.allowInstallments),
        maxInstallments: Math.min(12, Math.max(1, Number(listing.maxInstallments || 1))),
        allowSubscription: Boolean(listing.allowSubscription),
        subscriptionInterval: listing.subscriptionInterval,
        isAvailable: Boolean(listing.isAvailable),
        adMediaUrl: safeHttpsOrShortUrl(listing.adMediaUrl, 500),
        adMediaType: listing.adMediaType,
        associationId: listing.associationId ? toSafeDocId(listing.associationId) : null,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    safeFire(err, OperationType.WRITE, `listings/${safeId}`);
  }
}

export async function decrementListingInventory(
  listingId: string,
  nextInventory: number,
  nextSalesCount: number
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const safeId = toSafeDocId(listingId);
  try {
    await updateDoc(doc(db, 'listings', safeId), {
      inventory: Math.max(0, Number(nextInventory)),
      salesCount: Math.max(0, Number(nextSalesCount)),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    safeFire(err, OperationType.UPDATE, `listings/${safeId}`);
  }
}

export async function persistOrder(
  order: OrderRecord,
  opts: { actorUid: string; isAdmin: boolean }
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const safeId = toSafeDocId(order.id);
  const ref = doc(db, 'orders', safeId);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: safeId,
        buyerUid: toSafeDocId(order.buyerUid),
        buyerAlmUid: clampStr(order.buyerAlmUid, 32),
        buyerName: clampStr(order.buyerName, 120),
        sellerUid: toSafeDocId(order.sellerUid),
        sellerAlmUid: clampStr(order.sellerAlmUid, 32),
        sellerName: clampStr(order.sellerName, 120),
        listingId: toSafeDocId(order.listingId),
        itemNumber: clampStr(order.itemNumber, 32),
        itemTitle: clampStr(order.itemTitle, 140),
        quantity: Math.max(1, Number(order.quantity)),
        totalHours: Math.max(0, Number(order.totalHours)),
        totalUsdValue: Math.max(0, Number(order.totalUsdValue)),
        paymentMode: order.paymentMode,
        installmentsTotal: Math.max(1, Number(order.installmentsTotal)),
        installmentsPaid: Math.max(0, Number(order.installmentsPaid)),
        subscriptionInterval: order.subscriptionInterval,
        subscriptionActive: Boolean(order.subscriptionActive),
        deliveryProviderId: order.deliveryProviderId ? toSafeDocId(order.deliveryProviderId) : null,
        deliveryProviderName: order.deliveryProviderName
          ? clampStr(order.deliveryProviderName, 120)
          : null,
        deliveryPriceHours: Math.max(0, Number(order.deliveryPriceHours)),
        deliveryStatus: order.deliveryStatus,
        buyerConfirmed: Boolean(order.buyerConfirmed),
        status: opts.isAdmin ? order.status : 'pending',
        scope: order.scope,
        country: clampStr(order.country, 80),
        city: clampStr(order.city, 80),
        district: clampStr(order.district, 80),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (opts.isAdmin) {
      await updateDoc(ref, {
        status: order.status,
        deliveryStatus: order.deliveryStatus,
        deliveryProviderId: order.deliveryProviderId ? toSafeDocId(order.deliveryProviderId) : null,
        deliveryProviderName: order.deliveryProviderName
          ? clampStr(order.deliveryProviderName, 120)
          : null,
        deliveryPriceHours: Math.max(0, Number(order.deliveryPriceHours)),
        buyerConfirmed: Boolean(order.buyerConfirmed),
        installmentsPaid: Math.max(0, Number(order.installmentsPaid)),
        subscriptionActive: Boolean(order.subscriptionActive),
        updatedAt: serverTimestamp(),
      });
    } else if (opts.actorUid === order.buyerUid) {
      await updateDoc(ref, {
        buyerConfirmed: Boolean(order.buyerConfirmed),
        status: order.status,
        subscriptionActive: Boolean(order.subscriptionActive),
        installmentsPaid: Math.max(0, Number(order.installmentsPaid)),
        deliveryProviderId: order.deliveryProviderId ? toSafeDocId(order.deliveryProviderId) : null,
        deliveryProviderName: order.deliveryProviderName
          ? clampStr(order.deliveryProviderName, 120)
          : null,
        deliveryPriceHours: Math.max(0, Number(order.deliveryPriceHours)),
        deliveryStatus: order.deliveryStatus,
        updatedAt: serverTimestamp(),
      });
    } else if (opts.actorUid === order.sellerUid) {
      await updateDoc(ref, {
        status: order.status,
        deliveryStatus: order.deliveryStatus,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    safeFire(err, OperationType.WRITE, `orders/${safeId}`);
  }
}

export async function persistTimeSession(session: TimeSessionLog): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const safeId = toSafeDocId(session.id);
  try {
    await setDoc(doc(db, 'time_sessions', safeId), {
      id: safeId,
      providerUid: toSafeDocId(session.providerUid),
      providerAlmUid: clampStr(session.providerAlmUid, 32),
      providerName: clampStr(session.providerName, 120),
      clientUid: toSafeDocId(session.clientUid),
      clientAlmUid: clampStr(session.clientAlmUid, 32),
      clientName: clampStr(session.clientName, 120),
      serviceTitle: clampStr(session.serviceTitle, 160),
      scope: session.scope,
      durationHours: Math.min(240, Math.max(0.1, Number(session.durationHours))),
      hourClass: session.hourClass,
      usdEquivalent: Math.max(0, Number(session.usdEquivalent)),
      status: session.status,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    safeFire(err, OperationType.CREATE, `time_sessions/${safeId}`);
  }
}

export async function persistReport(report: ReportRecord): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const safeId = toSafeDocId(report.id);
  const ref = doc(db, 'reports', safeId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: safeId,
        reporterUid: toSafeDocId(report.reporterUid),
        reporterAlmUid: clampStr(report.reporterAlmUid, 32),
        reporterName: clampStr(report.reporterName, 120),
        targetUid: toSafeDocId(report.targetUid),
        targetAlmUid: clampStr(report.targetAlmUid, 32),
        targetName: clampStr(report.targetName, 120),
        type: report.type,
        reason: clampStr(report.reason, 1000),
        evidenceUrl: safeHttpsOrShortUrl(report.evidenceUrl, 500),
        hoursDeducted: Math.max(0, Number(report.hoursDeducted)),
        status: 'open',
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        status: report.status,
        hoursDeducted: Math.max(0, Number(report.hoursDeducted)),
      });
    }
  } catch (err) {
    safeFire(err, OperationType.WRITE, `reports/${safeId}`);
  }
}

export async function persistExchangeOffer(
  offer: ExchangeOffer,
  opts: { actorUid: string; isAdmin: boolean }
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const safeId = toSafeDocId(offer.id);
  const ref = doc(db, 'exchange_offers', safeId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: safeId,
        sellerUid: toSafeDocId(offer.sellerUid),
        sellerAlmUid: clampStr(offer.sellerAlmUid, 32),
        sellerName: clampStr(offer.sellerName, 120),
        sellerAvatar: safeHttpsOrShortUrl(offer.sellerAvatar, 500),
        hoursAmount: Math.max(0.1, Number(offer.hoursAmount)),
        askingUsd: Math.max(0, Number(offer.askingUsd)),
        buyerUid: offer.buyerUid ? toSafeDocId(offer.buyerUid) : null,
        buyerAlmUid: offer.buyerAlmUid ? clampStr(offer.buyerAlmUid, 32) : null,
        buyerName: offer.buyerName ? clampStr(offer.buyerName, 120) : null,
        status: opts.isAdmin ? offer.status : 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (opts.isAdmin) {
      await updateDoc(ref, {
        buyerUid: offer.buyerUid ? toSafeDocId(offer.buyerUid) : null,
        buyerAlmUid: offer.buyerAlmUid ? clampStr(offer.buyerAlmUid, 32) : null,
        buyerName: offer.buyerName ? clampStr(offer.buyerName, 120) : null,
        status: offer.status,
        updatedAt: serverTimestamp(),
      });
    } else if (offer.status === 'buyer_committed' && offer.buyerUid === opts.actorUid) {
      await updateDoc(ref, {
        buyerUid: toSafeDocId(offer.buyerUid),
        buyerAlmUid: offer.buyerAlmUid ? clampStr(offer.buyerAlmUid, 32) : null,
        buyerName: offer.buyerName ? clampStr(offer.buyerName, 120) : null,
        status: 'buyer_committed',
        updatedAt: serverTimestamp(),
      });
    } else if (
      opts.actorUid === offer.sellerUid &&
      (offer.status === 'seller_confirmed' || offer.status === 'cancelled')
    ) {
      await updateDoc(ref, {
        status: offer.status,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    safeFire(err, OperationType.WRITE, `exchange_offers/${safeId}`);
  }
}

export async function persistAssociationTree(
  assoc: Association,
  actorUid: string
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const safeAssocId = toSafeDocId(assoc.id);
  const assocRef = doc(db, 'associations', safeAssocId);
  const leaderMember = assoc.members.find((m) => m.uid === assoc.leaderUid);

  try {
    const existing = await getDoc(assocRef);
    if (!existing.exists()) {
      await setDoc(assocRef, {
        id: safeAssocId,
        name: clampStr(assoc.name, 140),
        description: clampStr(assoc.description, 600),
        founderUid: toSafeDocId(actorUid || assoc.leaderUid),
        leaderUid: toSafeDocId(assoc.leaderUid),
        leaderAlmUid: clampStr(leaderMember?.almUid || 'ALM-1', 32),
        country: clampStr(assoc.country, 80),
        city: clampStr(assoc.city, 80),
        district: clampStr(assoc.district, 80),
        totalProfitHours: Math.max(0, Number(assoc.totalProfitHours)),
        linkedItemNumbers: assoc.linkedItemNumbers.slice(0, 50),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const prevData = existing.data();
      if (prevData.leaderUid === actorUid) {
        await updateDoc(assocRef, {
          name: clampStr(assoc.name, 140),
          description: clampStr(assoc.description, 600),
          leaderUid: toSafeDocId(assoc.leaderUid),
          leaderAlmUid: clampStr(leaderMember?.almUid || prevData.leaderAlmUid || 'ALM-1', 32),
          totalProfitHours: Math.max(0, Number(assoc.totalProfitHours)),
          linkedItemNumbers: assoc.linkedItemNumbers.slice(0, 50),
          updatedAt: serverTimestamp(),
        });
      } else if (prevData.leaderUid !== assoc.leaderUid) {
        await updateDoc(assocRef, {
          leaderUid: toSafeDocId(assoc.leaderUid),
          leaderAlmUid: clampStr(leaderMember?.almUid || prevData.leaderAlmUid || 'ALM-1', 32),
          updatedAt: serverTimestamp(),
        });
      }
    }

    const syncEntry = async (
      entryId: string,
      entryKind: 'member' | 'project' | 'guide' | 'message',
      payload: unknown,
      status?: string,
      authorUid?: string
    ) => {
      const safeEntryId = toSafeDocId(entryId);
      const entryRef = doc(db!, 'associations', safeAssocId, 'entries', safeEntryId);
      const snap = await getDoc(entryRef);
      if (!snap.exists()) {
        await setDoc(entryRef, {
          id: safeEntryId,
          entryKind,
          authorUid: toSafeDocId(authorUid || actorUid || assoc.leaderUid),
          payload,
          status: status ? clampStr(status, 40) : 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(entryRef, {
          payload,
          status: status ? clampStr(status, 40) : 'active',
          updatedAt: serverTimestamp(),
        });
      }
    };

    for (const m of assoc.members) {
      await syncEntry(`mem_${m.uid}`, 'member', m, m.status, m.uid);
    }
    for (const p of assoc.projects) {
      await syncEntry(`prj_${p.id}`, 'project', p, 'active', assoc.leaderUid);
    }
    for (const g of assoc.guides) {
      await syncEntry(`gd_${g.id}`, 'guide', g, g.status, actorUid);
    }
    for (const msg of assoc.messages.slice(-40)) {
      await syncEntry(`msg_${msg.id}`, 'message', msg, 'posted', msg.senderUid);
    }
  } catch (err) {
    safeFire(err, OperationType.WRITE, `associations/${safeAssocId}`);
  }
}

export async function persistLogisticsProvider(lp: LogisticsProvider): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const safeId = toSafeDocId(lp.id);
  try {
    await setDoc(doc(db, 'logistics_providers', safeId), {
      id: safeId,
      ownerUid: toSafeDocId(lp.ownerUid),
      ownerAlmUid: clampStr(lp.ownerAlmUid, 32),
      ownerName: clampStr(lp.ownerName, 120),
      name: clampStr(lp.name, 120),
      isAssociation: Boolean(lp.isAssociation),
      scope: lp.scope,
      country: clampStr(lp.country, 80),
      city: clampStr(lp.city, 80),
      district: clampStr(lp.district, 80),
      itemTypes: clampStr(lp.itemTypes, 200),
      priceHours: Math.max(0, Number(lp.priceHours)),
      isActive: Boolean(lp.isActive),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    safeFire(err, OperationType.CREATE, `logistics_providers/${safeId}`);
  }
}

export async function persistDirectMessage(
  msg: DirectMessage,
  senderProfile?: UserProfile
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const safeId = toSafeDocId(msg.id);
  try {
    await setDoc(doc(db, 'direct_messages', safeId), {
      id: safeId,
      senderUid: toSafeDocId(msg.senderUid),
      senderAlmUid: clampStr(msg.senderAlmUid, 32),
      senderName: clampStr(msg.senderName, 120),
      recipientUid: toSafeDocId(msg.recipientUid),
      recipientAlmUid: clampStr(msg.recipientAlmUid, 32),
      text: clampStr(msg.text, 1000),
      country: clampStr(senderProfile?.country || '', 80),
      city: clampStr(senderProfile?.city || '', 80),
      district: clampStr(senderProfile?.district || '', 80),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    safeFire(err, OperationType.CREATE, `direct_messages/${safeId}`);
  }
}

export async function persistBatchPreset(
  preset: BatchPaymentPreset,
  ownerUid: string
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const safeId = toSafeDocId(preset.id);
  try {
    await setDoc(doc(db, 'batch_presets', safeId), {
      id: safeId,
      ownerUid: toSafeDocId(ownerUid),
      name: clampStr(preset.name, 140),
      recipients: preset.recipients.slice(0, 100),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    safeFire(err, OperationType.CREATE, `batch_presets/${safeId}`);
  }
}

export async function persistPlatformConfig(
  cfg: PlatformConfig,
  adminUid: string,
  flags?: { seedInitialized?: boolean; seedCleared?: boolean }
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  try {
    const existing = await getDoc(doc(db, 'platform_config', 'global'));
    const prev = existing.exists() ? existing.data() : {};
    await setDoc(doc(db, 'platform_config', 'global'), {
      closedRateUsd: Math.max(0, Number(cfg.closedRateUsd)),
      easyRateUsd: Math.max(0, Number(cfg.easyRateUsd)),
      mediumRateUsd: Math.max(0, Number(cfg.mediumRateUsd)),
      hardRateUsd: Math.max(0, Number(cfg.hardRateUsd)),
      monthlyPlatformFeeHours: Math.max(0, Number(cfg.monthlyPlatformFeeHours)),
      adminSuccessorEmail: clampStr(cfg.adminSuccessorEmail, 200),
      adminSuccessorMonths: Math.min(24, Math.max(1, Number(cfg.adminSuccessorMonths))),
      adminAbsent: Boolean(cfg.adminAbsent),
      seedInitialized: flags?.seedInitialized ?? Boolean(prev.seedInitialized ?? false),
      seedCleared: flags?.seedCleared ?? Boolean(prev.seedCleared ?? false),
      updatedBy: toSafeDocId(adminUid),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    safeFire(err, OperationType.WRITE, 'platform_config/global');
  }
}

export async function persistDelegates(
  nextDelegates: AdminDelegate[],
  prevDelegates: AdminDelegate[]
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  try {
    const nextIds = new Set(nextDelegates.map((d) => toSafeDocId(d.uid)));
    for (const prev of prevDelegates) {
      const safePrevId = toSafeDocId(prev.uid);
      if (!nextIds.has(safePrevId)) {
        await deleteDoc(doc(db, 'admins', safePrevId));
      }
    }
    for (const d of nextDelegates) {
      const safeId = toSafeDocId(d.uid);
      const ref = doc(db, 'admins', safeId);
      const snap = await getDoc(ref);
      const payload = {
        userId: safeId,
        almUid: clampStr(d.almUid, 32),
        name: clampStr(d.name, 120),
        email: clampStr(d.email || `${safeId}@almodear.network`, 200),
        role: 'delegate' as const,
        permissions: d.permissions.slice(0, 20),
        votedCeoUid: d.votedCeoUid ? toSafeDocId(d.votedCeoUid) : null,
      };
      if (!snap.exists()) {
        await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
      } else {
        await updateDoc(ref, payload);
      }
    }
  } catch (err) {
    safeFire(err, OperationType.WRITE, 'admins');
  }
}

export async function persistApiLogToFirestore(
  actorUid: string,
  op: ApiOperationRecord
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const safeId = toSafeDocId(op.id);
  try {
    await setDoc(doc(db, 'api_logs', safeId), {
      id: safeId,
      actorUid: toSafeDocId(actorUid),
      actorAlmUid: clampStr(op.almUid, 32),
      actorName: clampStr(op.userName, 120),
      operation: clampStr(op.operation, 100),
      endpoint: clampStr(op.endpoint, 120),
      payloadSummary: clampStr(op.summary, 500),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Do not block API workflow if user is signed out or static
  }
}

export async function clearAllFirestoreMockData(
  adminProfile: UserProfile,
  cfg: PlatformConfig
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const firestoreDb = db;
  const adminSafeUid = toSafeDocId(adminProfile.uid);

  const deleteAllInCol = async (colName: string, skipDocId?: string) => {
    const snaps = await getDocs(query(collection(firestoreDb, colName), limit(100)));
    for (const s of snaps.docs) {
      if (skipDocId && s.id === skipDocId) continue;
      if (colName === 'associations') {
        const subSnaps = await getDocs(
          query(collection(firestoreDb, 'associations', s.id, 'entries'), limit(100))
        );
        for (const sub of subSnaps.docs) {
          await deleteDoc(sub.ref);
        }
      }
      if (colName === 'users_private') {
        const [ledgerSnaps, photoSnaps] = await Promise.all([
          getDocs(query(collection(firestoreDb, 'users_private', s.id, 'ledger'), limit(100))),
          getDocs(query(collection(firestoreDb, 'users_private', s.id, 'photo_logs'), limit(100))),
        ]);
        for (const l of ledgerSnaps.docs) await deleteDoc(l.ref);
        for (const p of photoSnaps.docs) await deleteDoc(p.ref);
      }
      await deleteDoc(s.ref);
    }
  };

  try {
    await Promise.all([
      deleteAllInCol('listings'),
      deleteAllInCol('orders'),
      deleteAllInCol('time_sessions'),
      deleteAllInCol('associations'),
      deleteAllInCol('exchange_offers'),
      deleteAllInCol('logistics_providers'),
      deleteAllInCol('direct_messages'),
      deleteAllInCol('reports'),
      deleteAllInCol('batch_presets'),
      deleteAllInCol('admins', adminSafeUid),
      deleteAllInCol('public_profiles', adminSafeUid),
      deleteAllInCol('users_private', adminSafeUid),
    ]);

    // Clean admin's own seeded subcollections
    const [admLedger, admPhotos] = await Promise.all([
      getDocs(query(collection(firestoreDb, 'users_private', adminSafeUid, 'ledger'), limit(100))),
      getDocs(query(collection(firestoreDb, 'users_private', adminSafeUid, 'photo_logs'), limit(100))),
    ]);
    for (const l of admLedger.docs) await deleteDoc(l.ref);
    for (const p of admPhotos.docs) await deleteDoc(p.ref);

    await persistUserProfile(adminProfile, { actorUid: adminSafeUid, isAdmin: true });
    await persistPlatformConfig(cfg, adminSafeUid, {
      seedInitialized: false,
      seedCleared: true,
    });
  } catch (err) {
    safeFire(err, OperationType.DELETE, 'admin_clear_mock_data');
  }
}

export async function seedFirestoreDataset(
  data: {
    users: UserProfile[];
    listings: MarketListing[];
    orders: OrderRecord[];
    sessions: TimeSessionLog[];
    reports: ReportRecord[];
    exchangeOffers: ExchangeOffer[];
    associations: Association[];
    logistics: LogisticsProvider[];
    messages: DirectMessage[];
    batchPresets: BatchPaymentPreset[];
    delegates: AdminDelegate[];
    config: PlatformConfig;
  },
  adminUid: string
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  try {
    for (const u of data.users) {
      await persistUserProfile(u, { actorUid: adminUid, isAdmin: true });
      for (const l of u.dailyLedger) {
        await persistLedgerEntry(u.uid, l, { actorUid: adminUid, isAdmin: true });
      }
    }
    for (const l of data.listings) await persistListing(l);
    for (const o of data.orders) await persistOrder(o, { actorUid: adminUid, isAdmin: true });
    for (const s of data.sessions) await persistTimeSession(s);
    for (const r of data.reports) await persistReport(r);
    for (const e of data.exchangeOffers) await persistExchangeOffer(e, { actorUid: adminUid, isAdmin: true });
    for (const a of data.associations) await persistAssociationTree(a, adminUid);
    for (const lp of data.logistics) await persistLogisticsProvider(lp);
    for (const m of data.messages) {
      const sender = data.users.find((u) => u.uid === m.senderUid);
      await persistDirectMessage(m, sender);
    }
    for (const bp of data.batchPresets) await persistBatchPreset(bp, adminUid);
    await persistDelegates(data.delegates, []);
    await persistPlatformConfig(data.config, adminUid, {
      seedInitialized: true,
      seedCleared: false,
    });
  } catch (err) {
    safeFire(err, OperationType.WRITE, 'admin_restore_mock_data');
  }
}
