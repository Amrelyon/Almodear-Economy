import {
  AdminDelegate,
  Association,
  BatchPaymentPreset,
  DailyLedgerEntry,
  DirectMessage,
  ExchangeOffer,
  HourClass,
  ListingKind,
  LogisticsProvider,
  MarketListing,
  OrderRecord,
  PlatformConfig,
  ReportRecord,
  ScopeLevel,
  TimeSessionLog,
  UserProfile,
} from '../types/almodear';

export interface ScopeValueBreakdown {
  scope: ScopeLevel;
  label: string;
  demand: number;
  supply: number;
  valueUsd: number;
  serviceClass: HourClass;
  conditionLabel: string;
}

export interface AlmodearHourValueResult {
  global: ScopeValueBreakdown;
  country: ScopeValueBreakdown;
  city: ScopeValueBreakdown;
  district: ScopeValueBreakdown;
  finalHourValueUsd: number;
  serviceClass: HourClass;
}

export function evaluateScopeHourValue(
  demandCount: number,
  supplyCount: number,
  config: PlatformConfig
): { valueUsd: number; serviceClass: HourClass; conditionLabel: string } {
  if (demandCount <= 0) {
    return {
      valueUsd: config.closedRateUsd,
      serviceClass: 'Closed',
      conditionLabel: 'Demand = 0',
    };
  }
  if (demandCount > supplyCount) {
    return {
      valueUsd: config.hardRateUsd,
      serviceClass: 'Hard',
      conditionLabel: 'Demand > Supply',
    };
  }
  if (demandCount === supplyCount) {
    return {
      valueUsd: config.mediumRateUsd,
      serviceClass: 'Medium',
      conditionLabel: 'Demand = Supply',
    };
  }
  return {
    valueUsd: config.easyRateUsd,
    serviceClass: 'Easy',
    conditionLabel: 'Demand < Supply',
  };
}

export function calculateHourValue(
  requestsInScope: number,
  providersInScope: number,
  config: PlatformConfig
): { demandRatio: number; serviceClass: HourClass; hourEquivalentUsd: number; conditionLabel: string } {
  const { valueUsd, serviceClass, conditionLabel } = evaluateScopeHourValue(
    requestsInScope,
    providersInScope,
    config
  );
  const demandRatio =
    requestsInScope <= 0
      ? 0
      : providersInScope <= 0
      ? requestsInScope
      : requestsInScope / providersInScope;
  return {
    demandRatio,
    serviceClass,
    hourEquivalentUsd: valueUsd,
    conditionLabel,
  };
}

export function calculateAlmodearHourValue(
  listings: MarketListing[],
  config: PlatformConfig,
  options?: {
    country?: string;
    city?: string;
    district?: string;
    kind?: ListingKind;
  }
): AlmodearHourValueResult {
  const pool = options?.kind
    ? listings.filter((l) => l.kind === options.kind)
    : listings;

  const evalTier = (
    scope: ScopeLevel,
    label: string,
    matcher: (l: MarketListing) => boolean
  ): ScopeValueBreakdown => {
    const tierListings = pool.filter((l) => l.scope === scope && matcher(l));
    const demand = tierListings.filter((l) => l.direction === 'demand').length;
    const supply = tierListings.filter(
      (l) => l.direction === 'supply' && l.isAvailable
    ).length;
    const { valueUsd, serviceClass, conditionLabel } = evaluateScopeHourValue(
      demand,
      supply,
      config
    );
    return {
      scope,
      label,
      demand,
      supply,
      valueUsd,
      serviceClass,
      conditionLabel,
    };
  };

  const global = evalTier('global', 'Global Value', () => true);
  const country = evalTier('country', 'Country Value', (l) =>
    options?.country ? l.country === options.country : true
  );
  const city = evalTier('city', 'City Value', (l) =>
    options?.city ? l.city === options.city : true
  );
  const district = evalTier('district', 'District Value', (l) =>
    options?.district ? l.district === options.district : true
  );

  const finalHourValueUsd = Number(
    ((global.valueUsd + country.valueUsd + city.valueUsd + district.valueUsd) / 4).toFixed(2)
  );

  let serviceClass: HourClass = 'Closed';
  if (finalHourValueUsd > 0) {
    if (finalHourValueUsd >= config.hardRateUsd * 0.75) {
      serviceClass = 'Hard';
    } else if (finalHourValueUsd >= config.mediumRateUsd * 0.7) {
      serviceClass = 'Medium';
    } else {
      serviceClass = 'Easy';
    }
  }

  return {
    global,
    country,
    city,
    district,
    finalHourValueUsd,
    serviceClass,
  };
}

export function computeDailyObligationHours(orders: OrderRecord[], buyerUid: string): number {
  let dailyLoad = 0;
  for (const o of orders) {
    if (o.buyerUid !== buyerUid) continue;
    if (o.status === 'cancelled' || o.status === 'completed') continue;
    if (o.paymentMode === 'installment' && o.installmentsPaid < o.installmentsTotal) {
      const perInstallment = o.totalHours / Math.max(o.installmentsTotal, 1);
      dailyLoad += perInstallment / 30;
    } else if (o.paymentMode === 'subscription' && o.subscriptionActive) {
      const divisor = o.subscriptionInterval === 'yearly' ? 365 : 30;
      dailyLoad += o.totalHours / divisor;
    }
  }
  return Number(dailyLoad.toFixed(2));
}

export function computeProfitShares(assoc: Association): {
  almUid: string;
  name: string;
  role: string;
  weight: number;
  sharePercent: number;
  payoutHours: number;
}[] {
  const approved = assoc.members.filter((m) => m.status === 'approved');
  if (approved.length === 0) return [];
  const weights = approved.map((m) => ({
    member: m,
    weight: m.role === 'leader' || m.role === 'scope_leader' ? 2 : 1,
  }));
  const totalWeight = weights.reduce((acc, w) => acc + w.weight, 0);
  return weights.map((w) => {
    const sharePercent = (w.weight / totalWeight) * 100;
    const payoutHours = (assoc.totalProfitHours * w.weight) / totalWeight;
    return {
      almUid: w.member.almUid,
      name: w.member.name,
      role: w.member.role,
      weight: w.weight,
      sharePercent: Number(sharePercent.toFixed(1)),
      payoutHours: Number(payoutHours.toFixed(2)),
    };
  });
}

export function getUserSpendableUsd(user: UserProfile): number {
  return Math.max(0, Number((user.earnedUsdBalance - user.spentUsdBalance).toFixed(2)));
}

export function getUserNetHours(user: UserProfile): number {
  return Math.max(
    0,
    Number((user.hoursServed + user.grantBalanceHours - user.hoursReceived).toFixed(2))
  );
}

export function summarizeDailyLedger(ledger: DailyLedgerEntry[]): {
  date: string;
  entries: DailyLedgerEntry[];
  earnedHours: number;
  spentHours: number;
  earnedUsdLocked: number;
  spentUsdLocked: number;
  netUsdLocked: number;
}[] {
  const byDate: Record<string, DailyLedgerEntry[]> = {};
  for (const entry of ledger) {
    if (!byDate[entry.date]) byDate[entry.date] = [];
    byDate[entry.date].push(entry);
  }
  return Object.keys(byDate)
    .sort((a, b) => b.localeCompare(a))
    .map((date) => {
      const entries = byDate[date];
      let earnedHours = 0;
      let spentHours = 0;
      let earnedUsdLocked = 0;
      let spentUsdLocked = 0;
      for (const e of entries) {
        if (e.kind === 'earned' || e.kind === 'grant') {
          earnedHours += Math.abs(e.hoursDelta);
          earnedUsdLocked += Math.abs(e.lockedUsdDelta);
        } else {
          spentHours += Math.abs(e.hoursDelta);
          spentUsdLocked += Math.abs(e.lockedUsdDelta);
        }
      }
      return {
        date,
        entries,
        earnedHours: Number(earnedHours.toFixed(2)),
        spentHours: Number(spentHours.toFixed(2)),
        earnedUsdLocked: Number(earnedUsdLocked.toFixed(2)),
        spentUsdLocked: Number(spentUsdLocked.toFixed(2)),
        netUsdLocked: Number((earnedUsdLocked - spentUsdLocked).toFixed(2)),
      };
    });
}

export function appendLedgerToUser(
  user: UserProfile,
  entry: Omit<DailyLedgerEntry, 'id' | 'date' | 'createdAt'> & { date?: string; createdAt?: string }
): UserProfile {
  const nowIso = new Date().toISOString();
  const date = entry.date || nowIso.slice(0, 10);
  const createdAt = entry.createdAt || nowIso.slice(0, 16).replace('T', ' ');
  const fullEntry: DailyLedgerEntry = {
    ...entry,
    id: `LDG-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 90 + 10)}`,
    date,
    createdAt,
  };
  const isCredit = entry.kind === 'earned' || entry.kind === 'grant';
  const absUsd = Math.abs(entry.lockedUsdDelta);
  return {
    ...user,
    earnedUsdBalance: isCredit
      ? Number((user.earnedUsdBalance + absUsd).toFixed(2))
      : user.earnedUsdBalance,
    spentUsdBalance: !isCredit
      ? Number((user.spentUsdBalance + absUsd).toFixed(2))
      : user.spentUsdBalance,
    dailyLedger: [fullEntry, ...user.dailyLedger],
  };
}

export const SCOPE_LABELS: Record<ScopeLevel, string> = {
  district: 'District',
  city: 'City',
  country: 'Country',
  global: 'Global',
};

export const SERVICE_SUGGESTIONS = [
  'Solar Microgrid Diagnostics & Repair',
  'Full-Stack Web Engineering',
  'Pediatric & Family Telehealth Consult',
  'Arabic / English Legal Translation',
  'Home Electrical & Smart Meter Setup',
  'Precision Agriculture Irrigation Audit',
  'Architectural CAD Drafting',
];

export const PRODUCT_SUGGESTIONS = [
  'Cold-Pressed Olive Oil (5L Batch)',
  'Refurbished LiFePO4 Battery Pack 48V',
  'Handwoven Egyptian Cotton Textiles',
  'Modular Hydroponic Vertical Tower',
  'Artisan Sourdough & Grain Flour Pack',
];

export const JOB_SUGGESTIONS = [
  'Community Operations Coordinator',
  'Field Solar Technician',
  'Local Courier & Dispatch Lead',
  'Civil Structural Inspector',
  'Cooperative Bookkeeper',
];

export const INITIAL_CONFIG: PlatformConfig = {
  closedRateUsd: 0,
  easyRateUsd: 10,
  mediumRateUsd: 50,
  hardRateUsd: 100,
  monthlyPlatformFeeHours: 4,
  adminSuccessorEmail: 'successor@almodear.network',
  adminSuccessorMonths: 6,
  adminAbsent: false,
};

export const INITIAL_USERS: UserProfile[] = [
  {
    uid: 'u-alm-1',
    almUid: 'ALM-1',
    name: 'Amr El-Lyon',
    email: 'amrelyon@gmail.com',
    avatarUrl: '',
    nationality: 'Egyptian',
    country: 'Egypt',
    city: 'Cairo',
    district: 'Zamalek',
    lat: 30.0609,
    lng: 31.2197,
    isOnline: true,
    isVerified: true,
    isBlocked: false,
    frozenUntil: null,
    videoCallRequested: false,
    hidePhotoLogFromPublic: false,
    serviceSummary: 'Network Architect, Solar Microgrid Audits & Community Governance',
    publicContact: '+20 100 555 0101',
    socialLinks: 'https://almodear.network/alm-1',
    adTitle: 'Zamalek Clean-Energy & Systems Clinic',
    adMediaUrl: '',
    adMediaType: 'none',
    dailyWorkingHours: 8,
    availableHours: 140,
    hoursServed: 162,
    hoursReceived: 58,
    earnedUsdBalance: 6420,
    spentUsdBalance: 1480,
    dailyLedger: [
      {
        id: 'LDG-101',
        date: '2026-12-06',
        serviceTitle: 'Solar Microgrid Diagnostics (Morning Rate Locked)',
        hoursDelta: 3,
        rateUsdAtTime: 50,
        hourClassAtTime: 'Medium',
        lockedUsdDelta: 150,
        scope: 'district',
        counterpartyAlmUid: 'ALM-2',
        kind: 'earned',
        createdAt: '2026-12-06 10:15',
      },
      {
        id: 'LDG-102',
        date: '2026-12-06',
        serviceTitle: 'Emergency Grid Failover (Same-Day Demand Surge)',
        hoursDelta: 2,
        rateUsdAtTime: 100,
        hourClassAtTime: 'Hard',
        lockedUsdDelta: 200,
        scope: 'city',
        counterpartyAlmUid: 'ALM-3',
        kind: 'earned',
        createdAt: '2026-12-06 16:40',
      },
      {
        id: 'LDG-100',
        date: '2026-12-05',
        serviceTitle: 'Systems Advisory & Cooperative Audit',
        hoursDelta: 157,
        rateUsdAtTime: 38.66,
        hourClassAtTime: 'Medium',
        lockedUsdDelta: 6070,
        scope: 'city',
        kind: 'earned',
        createdAt: '2026-12-05 18:00',
      },
    ],
    clientsServedCount: 44,
    idleMinutesWithoutRequests: 12,
    vacationCreditHours: 24,
    grantBalanceHours: 0,
    monthlyGrantHours: 0,
    monthlyGrantUntil: null,
    monthlyFeePaidUntil: '2027-01-07',
    photoHistory: [
      { id: 'ph-1', dataUrl: '', capturedAt: '2026-11-15 09:20', note: 'Initial Live Camera Verification Snapshot', source: 'live_camera' },
    ],
    wealthSuccessors: [
      { id: 'ws-1', almUidOrEmail: 'ALM-2', name: 'Layla Mansour', sharePercent: 100 },
    ],
    absentMonthsLimit: 12,
    mutedUserUids: [],
  },
  {
    uid: 'u-alm-2',
    almUid: 'ALM-2',
    name: 'Layla Mansour',
    email: 'layla.mansour@almodear.network',
    avatarUrl: '',
    nationality: 'Egyptian',
    country: 'Egypt',
    city: 'Cairo',
    district: 'Maadi',
    lat: 29.9602,
    lng: 31.2569,
    isOnline: true,
    isVerified: true,
    isBlocked: false,
    frozenUntil: null,
    videoCallRequested: false,
    hidePhotoLogFromPublic: true,
    serviceSummary: 'Solar Microgrid Diagnostics & Organic Hydroponic Produce',
    publicContact: '+20 100 555 0202',
    socialLinks: 'https://almodear.network/alm-2',
    adTitle: 'Maadi Hydroponics & Solar Lab',
    adMediaUrl: '',
    adMediaType: 'none',
    dailyWorkingHours: 8,
    availableHours: 96,
    hoursServed: 118,
    hoursReceived: 42,
    earnedUsdBalance: 4950,
    spentUsdBalance: 1100,
    dailyLedger: [
      {
        id: 'LDG-201',
        date: '2026-12-05',
        serviceTitle: 'Hydroponic Nutrient Calibration',
        hoursDelta: 2.5,
        rateUsdAtTime: 100,
        hourClassAtTime: 'Hard',
        lockedUsdDelta: 250,
        scope: 'city',
        counterpartyAlmUid: 'ALM-3',
        kind: 'earned',
        createdAt: '2026-12-05 15:00',
      },
      {
        id: 'LDG-200',
        date: '2026-12-04',
        serviceTitle: 'Prior Verified Service Ledger',
        hoursDelta: 115.5,
        rateUsdAtTime: 40.69,
        hourClassAtTime: 'Medium',
        lockedUsdDelta: 4700,
        scope: 'city',
        kind: 'earned',
        createdAt: '2026-12-04 17:00',
      },
    ],
    clientsServedCount: 31,
    idleMinutesWithoutRequests: 8,
    vacationCreditHours: 22,
    grantBalanceHours: 4,
    monthlyGrantHours: 0,
    monthlyGrantUntil: null,
    monthlyFeePaidUntil: '2027-01-07',
    photoHistory: [
      { id: 'ph-2', dataUrl: '', capturedAt: '2026-11-20 14:10', note: 'Live Camera Identity Check', source: 'live_camera' },
    ],
    wealthSuccessors: [],
    absentMonthsLimit: 6,
    mutedUserUids: [],
  },
  {
    uid: 'u-alm-3',
    almUid: 'ALM-3',
    name: 'Omar Farooq',
    email: 'omar.farooq@almodear.network',
    avatarUrl: '',
    nationality: 'Jordanian',
    country: 'Jordan',
    city: 'Amman',
    district: 'Abdali',
    lat: 31.9632,
    lng: 35.9106,
    isOnline: true,
    isVerified: true,
    isBlocked: false,
    frozenUntil: null,
    videoCallRequested: false,
    hidePhotoLogFromPublic: false,
    serviceSummary: 'Structural Civil Inspection & Lithium Battery Refurbishment',
    publicContact: '+962 79 555 0303',
    socialLinks: 'https://almodear.network/alm-3',
    adTitle: 'Amman Energy Storage & Structural Lab',
    adMediaUrl: '',
    adMediaType: 'none',
    dailyWorkingHours: 7,
    availableHours: 74,
    hoursServed: 82,
    hoursReceived: 36,
    earnedUsdBalance: 3640,
    spentUsdBalance: 820,
    dailyLedger: [
      {
        id: 'LDG-301',
        date: '2026-12-04',
        serviceTitle: 'LiFePO4 Battery Cell Matching',
        hoursDelta: 82,
        rateUsdAtTime: 44.39,
        hourClassAtTime: 'Medium',
        lockedUsdDelta: 3640,
        scope: 'country',
        kind: 'earned',
        createdAt: '2026-12-04 16:00',
      },
    ],
    clientsServedCount: 19,
    idleMinutesWithoutRequests: 35,
    vacationCreditHours: 8,
    grantBalanceHours: 0,
    monthlyGrantHours: 0,
    monthlyGrantUntil: null,
    monthlyFeePaidUntil: '2027-01-07',
    photoHistory: [],
    wealthSuccessors: [],
    absentMonthsLimit: 12,
    mutedUserUids: [],
  },
  {
    uid: 'u-alm-4',
    almUid: 'ALM-4',
    name: 'Sofia Al-Rashid',
    email: 'sofia.rashid@almodear.network',
    avatarUrl: '',
    nationality: 'Emirati',
    country: 'UAE',
    city: 'Dubai',
    district: 'Al Quoz',
    lat: 25.1372,
    lng: 55.2286,
    isOnline: false,
    isVerified: false,
    isBlocked: false,
    frozenUntil: null,
    videoCallRequested: true,
    hidePhotoLogFromPublic: true,
    serviceSummary: 'Global Legal Translation & Cooperative Supply Chain Dispatch',
    publicContact: '+971 50 555 0404',
    socialLinks: 'https://almodear.network/alm-4',
    adTitle: 'Global Legal & Logistics Desk',
    adMediaUrl: '',
    adMediaType: 'none',
    dailyWorkingHours: 6,
    availableHours: 48,
    hoursServed: 45,
    hoursReceived: 30,
    earnedUsdBalance: 1950,
    spentUsdBalance: 450,
    dailyLedger: [
      {
        id: 'LDG-401',
        date: '2026-12-03',
        serviceTitle: 'Certified Legal Translation',
        hoursDelta: 45,
        rateUsdAtTime: 43.33,
        hourClassAtTime: 'Medium',
        lockedUsdDelta: 1950,
        scope: 'global',
        kind: 'earned',
        createdAt: '2026-12-03 14:30',
      },
    ],
    clientsServedCount: 14,
    idleMinutesWithoutRequests: 95,
    vacationCreditHours: 0,
    grantBalanceHours: 0,
    monthlyGrantHours: 0,
    monthlyGrantUntil: null,
    monthlyFeePaidUntil: '2027-01-07',
    photoHistory: [
      { id: 'ph-4', dataUrl: '', capturedAt: '2026-11-28 11:45', note: 'Live Camera Snapshot Pending Review', source: 'live_camera' },
    ],
    wealthSuccessors: [],
    absentMonthsLimit: 9,
    mutedUserUids: [],
  },
];

export const INITIAL_LISTINGS: MarketListing[] = [
  {
    id: 'lst-1',
    itemNumber: 'ITM-1001',
    ownerUid: 'u-alm-1',
    ownerAlmUid: 'ALM-1',
    ownerName: 'Amr El-Lyon',
    ownerAvatar: '',
    direction: 'supply',
    kind: 'service',
    title: 'Solar Microgrid Diagnostics & Repair',
    category: 'Energy & Engineering',
    description: 'On-site inverter calibration, battery balancing, and roof wiring safety audit.',
    scope: 'district',
    country: 'Egypt',
    city: 'Cairo',
    district: 'Zamalek',
    lat: 30.0609,
    lng: 31.2197,
    mediaUrl: '',
    mediaType: 'none',
    specs: 'Includes thermal inspection, 2-hour load test, and written compliance report.',
    inventory: 12,
    salesCount: 18,
    hoursCost: 3,
    allowInstallments: true,
    maxInstallments: 3,
    allowSubscription: true,
    subscriptionInterval: 'monthly',
    isAvailable: true,
    adMediaUrl: '',
    adMediaType: 'none',
  },
  {
    id: 'lst-2',
    itemNumber: 'ITM-1002',
    ownerUid: 'u-alm-2',
    ownerAlmUid: 'ALM-2',
    ownerName: 'Layla Mansour',
    ownerAvatar: '',
    direction: 'supply',
    kind: 'product',
    title: 'Modular Hydroponic Vertical Tower',
    category: 'Agriculture & Food',
    description: 'Zero-soil 24-pod vertical growing tower built for balconies and rooftops.',
    scope: 'city',
    country: 'Egypt',
    city: 'Cairo',
    district: 'Maadi',
    lat: 29.9602,
    lng: 31.2569,
    mediaUrl: '',
    mediaType: 'none',
    specs: 'Food-grade PVC, 12V low-wattage pump, nutrient starter kit included.',
    inventory: 9,
    salesCount: 14,
    hoursCost: 6,
    allowInstallments: true,
    maxInstallments: 4,
    allowSubscription: false,
    subscriptionInterval: 'none',
    isAvailable: true,
    adMediaUrl: '',
    adMediaType: 'none',
    associationId: 'assoc-1',
  },
  {
    id: 'lst-3',
    itemNumber: 'ITM-1003',
    ownerUid: 'u-alm-3',
    ownerAlmUid: 'ALM-3',
    ownerName: 'Omar Farooq',
    ownerAvatar: '',
    direction: 'supply',
    kind: 'product',
    title: 'Refurbished LiFePO4 Battery Pack 48V',
    category: 'Energy & Engineering',
    description: 'Cell-matched 48V 100Ah lithium iron phosphate storage module with smart BMS.',
    scope: 'country',
    country: 'Jordan',
    city: 'Amman',
    district: 'Abdali',
    lat: 31.9632,
    lng: 35.9106,
    mediaUrl: '',
    mediaType: 'none',
    specs: '3000+ cycles tested, CAN/RS485 telemetry, 12-month guild warranty.',
    inventory: 5,
    salesCount: 7,
    hoursCost: 12,
    allowInstallments: true,
    maxInstallments: 6,
    allowSubscription: false,
    subscriptionInterval: 'none',
    isAvailable: true,
    adMediaUrl: '',
    adMediaType: 'none',
  },
  {
    id: 'lst-4',
    itemNumber: 'ITM-1004',
    ownerUid: 'u-alm-4',
    ownerAlmUid: 'ALM-4',
    ownerName: 'Sofia Al-Rashid',
    ownerAvatar: '',
    direction: 'supply',
    kind: 'service',
    title: 'Arabic / English Legal & Trade Translation',
    category: 'Legal & Advisory',
    description: 'Certified cooperative contracts, customs manifests, and cross-border agreements.',
    scope: 'global',
    country: 'UAE',
    city: 'Dubai',
    district: 'Al Quoz',
    lat: 25.1372,
    lng: 55.2286,
    mediaUrl: '',
    mediaType: 'none',
    specs: '24-hour turnaround up to 2,500 words with bilingual glossary.',
    inventory: 25,
    salesCount: 9,
    hoursCost: 2,
    allowInstallments: false,
    maxInstallments: 1,
    allowSubscription: true,
    subscriptionInterval: 'yearly',
    isAvailable: false,
    adMediaUrl: '',
    adMediaType: 'none',
  },
  {
    id: 'lst-5',
    itemNumber: 'ITM-1005',
    ownerUid: 'u-alm-2',
    ownerAlmUid: 'ALM-2',
    ownerName: 'Layla Mansour',
    ownerAvatar: '',
    direction: 'demand',
    kind: 'service',
    title: 'Solar Microgrid Diagnostics & Repair',
    category: 'Energy & Engineering',
    description: 'Need periodic calibration for Maadi rooftop greenhouse inverter array.',
    scope: 'district',
    country: 'Egypt',
    city: 'Cairo',
    district: 'Maadi',
    lat: 29.963,
    lng: 31.261,
    mediaUrl: '',
    mediaType: 'none',
    specs: 'Looking for 2-hour diagnostic visit.',
    inventory: 1,
    salesCount: 0,
    hoursCost: 2,
    allowInstallments: false,
    maxInstallments: 1,
    allowSubscription: false,
    subscriptionInterval: 'none',
    isAvailable: true,
    adMediaUrl: '',
    adMediaType: 'none',
  },
  {
    id: 'lst-6',
    itemNumber: 'ITM-1006',
    ownerUid: 'u-alm-3',
    ownerAlmUid: 'ALM-3',
    ownerName: 'Omar Farooq',
    ownerAvatar: '',
    direction: 'demand',
    kind: 'job',
    title: 'Field Solar Technician',
    category: 'Energy & Engineering',
    description: 'Seeking certified field technician for Amman commercial rooftop installations.',
    scope: 'city',
    country: 'Jordan',
    city: 'Amman',
    district: 'Abdali',
    lat: 31.968,
    lng: 35.915,
    mediaUrl: '',
    mediaType: 'none',
    specs: '20 hrs/week commitment, paid in verified Almodear hours.',
    inventory: 2,
    salesCount: 0,
    hoursCost: 20,
    allowInstallments: false,
    maxInstallments: 1,
    allowSubscription: true,
    subscriptionInterval: 'monthly',
    isAvailable: true,
    adMediaUrl: '',
    adMediaType: 'none',
  },
];

export const INITIAL_ORDERS: OrderRecord[] = [
  {
    id: 'ORD-501',
    buyerUid: 'u-alm-3',
    buyerAlmUid: 'ALM-3',
    buyerName: 'Omar Farooq',
    sellerUid: 'u-alm-2',
    sellerAlmUid: 'ALM-2',
    sellerName: 'Layla Mansour',
    listingId: 'lst-2',
    itemNumber: 'ITM-1002',
    itemTitle: 'Modular Hydroponic Vertical Tower',
    quantity: 1,
    totalHours: 6,
    totalUsdValue: 300,
    paymentMode: 'installment',
    installmentsTotal: 3,
    installmentsPaid: 1,
    subscriptionInterval: 'none',
    subscriptionActive: false,
    deliveryProviderId: null,
    deliveryProviderName: null,
    deliveryPriceHours: 0,
    deliveryStatus: 'none',
    buyerConfirmed: false,
    status: 'pending',
    scope: 'city',
    country: 'Egypt',
    city: 'Cairo',
    district: 'Maadi',
    createdAt: '2026-12-05 11:30',
  },
  {
    id: 'ORD-502',
    buyerUid: 'u-alm-1',
    buyerAlmUid: 'ALM-1',
    buyerName: 'Amr El-Lyon',
    sellerUid: 'u-alm-4',
    sellerAlmUid: 'ALM-4',
    sellerName: 'Sofia Al-Rashid',
    listingId: 'lst-4',
    itemNumber: 'ITM-1004',
    itemTitle: 'Arabic / English Legal & Trade Translation',
    quantity: 1,
    totalHours: 2,
    totalUsdValue: 100,
    paymentMode: 'subscription',
    installmentsTotal: 1,
    installmentsPaid: 1,
    subscriptionInterval: 'monthly',
    subscriptionActive: true,
    deliveryProviderId: null,
    deliveryProviderName: null,
    deliveryPriceHours: 0,
    deliveryStatus: 'none',
    buyerConfirmed: true,
    status: 'completed',
    scope: 'global',
    country: 'UAE',
    city: 'Dubai',
    district: 'Al Quoz',
    createdAt: '2026-12-01 16:45',
  },
];

export const INITIAL_SESSIONS: TimeSessionLog[] = [
  {
    id: 'SES-101',
    providerUid: 'u-alm-1',
    providerAlmUid: 'ALM-1',
    providerName: 'Amr El-Lyon',
    clientUid: 'u-alm-2',
    clientAlmUid: 'ALM-2',
    clientName: 'Layla Mansour',
    serviceTitle: 'Solar Microgrid Diagnostics & Repair',
    durationHours: 3,
    scope: 'district',
    hourClass: 'Medium',
    usdEquivalent: 150,
    status: 'completed',
    createdAt: '2026-12-06 10:15',
  },
  {
    id: 'SES-102',
    providerUid: 'u-alm-2',
    providerAlmUid: 'ALM-2',
    providerName: 'Layla Mansour',
    clientUid: 'u-alm-3',
    clientAlmUid: 'ALM-3',
    clientName: 'Omar Farooq',
    serviceTitle: 'Hydroponic Nutrient Calibration',
    durationHours: 2.5,
    scope: 'city',
    hourClass: 'Hard',
    usdEquivalent: 250,
    status: 'completed',
    createdAt: '2026-12-05 15:00',
  },
];

export const INITIAL_REPORTS: ReportRecord[] = [
  {
    id: 'REP-201',
    reporterUid: 'u-alm-3',
    reporterAlmUid: 'ALM-3',
    reporterName: 'Omar Farooq',
    targetUid: 'u-alm-4',
    targetAlmUid: 'ALM-4',
    targetName: 'Sofia Al-Rashid',
    type: 'excuse',
    reason: 'Medical leave — unable to serve live translation sessions for 48 hours; witness confirmation attached.',
    evidenceUrl: 'https://almodear.network/evidence/clinic-note-201',
    hoursDeducted: 0,
    status: 'open',
    createdAt: '2026-12-06 18:20',
  },
  {
    id: 'REP-202',
    reporterUid: 'u-alm-2',
    reporterAlmUid: 'ALM-2',
    reporterName: 'Layla Mansour',
    targetUid: 'u-alm-4',
    targetAlmUid: 'ALM-4',
    targetName: 'Sofia Al-Rashid',
    type: 'witness',
    reason: 'Witness statement confirming Sofia Al-Rashid submitted urgent hospital discharge documentation on time.',
    evidenceUrl: '',
    hoursDeducted: 0,
    status: 'open',
    createdAt: '2026-12-06 19:05',
  },
];

export const INITIAL_EXCHANGE_OFFERS: ExchangeOffer[] = [
  {
    id: 'EXC-301',
    sellerUid: 'u-alm-2',
    sellerAlmUid: 'ALM-2',
    sellerName: 'Layla Mansour',
    sellerAvatar: '',
    hoursAmount: 10,
    askingUsd: 450,
    buyerUid: null,
    buyerAlmUid: null,
    buyerName: null,
    status: 'open',
    createdAt: '2026-12-06 12:00',
  },
  {
    id: 'EXC-302',
    sellerUid: 'u-alm-3',
    sellerAlmUid: 'ALM-3',
    sellerName: 'Omar Farooq',
    sellerAvatar: '',
    hoursAmount: 5,
    askingUsd: 240,
    buyerUid: 'u-alm-1',
    buyerAlmUid: 'ALM-1',
    buyerName: 'Amr El-Lyon',
    status: 'buyer_committed',
    createdAt: '2026-12-05 17:30',
  },
];

export const INITIAL_ASSOCIATIONS: Association[] = [
  {
    id: 'assoc-1',
    name: 'Nile Clean-Tech & Urban Farming Guild',
    description: 'Cooperative engineering and urban food production network operating across Cairo districts and regional hubs.',
    country: 'Egypt',
    city: 'Cairo',
    district: 'Maadi',
    leaderUid: 'u-alm-1',
    totalProfitHours: 120,
    linkedItemNumbers: ['ITM-1001', 'ITM-1002'],
    members: [
      {
        uid: 'u-alm-1',
        almUid: 'ALM-1',
        name: 'Amr El-Lyon',
        avatarUrl: '',
        country: 'Egypt',
        city: 'Cairo',
        district: 'Zamalek',
        role: 'leader',
        scope: 'city',
        status: 'approved',
        votedLeaderUid: 'u-alm-1',
      },
      {
        uid: 'u-alm-2',
        almUid: 'ALM-2',
        name: 'Layla Mansour',
        avatarUrl: '',
        country: 'Egypt',
        city: 'Cairo',
        district: 'Maadi',
        role: 'scope_leader',
        scope: 'district',
        status: 'approved',
        votedLeaderUid: 'u-alm-1',
      },
      {
        uid: 'u-alm-3',
        almUid: 'ALM-3',
        name: 'Omar Farooq',
        avatarUrl: '',
        country: 'Jordan',
        city: 'Amman',
        district: 'Abdali',
        role: 'associate',
        scope: 'country',
        status: 'approved',
        votedLeaderUid: 'u-alm-1',
      },
    ],
    projects: [
      {
        id: 'prj-1',
        title: 'Rooftop Solar + Hydroponics Rollout',
        description: 'Deploy 20 self-powered rooftop towers across Cairo districts.',
        functions: ['Solar Array Sizing', 'Hydroponic Assembly & Plumbing'],
      },
    ],
    guides: [
      {
        id: 'gd-1',
        projectId: 'prj-1',
        functionName: 'Solar Array Sizing',
        title: '12V Off-Grid Pump & Panel Kit Assembly',
        steps: [
          {
            id: 'st-1',
            title: 'Mount 100W monocrystalline panel & charge controller',
            description: 'Angle panel 30° south and connect 10A MPPT controller before battery lead.',
            mediaUrl: 'https://almodear.network/docs/solar-mount-spec',
            mediaType: 'document',
            estimatedCostUsd: 115,
            shoppingLinks: ['https://example-supply.almodear/mppt-10a'],
          },
          {
            id: 'st-2',
            title: 'Connect 12V circulation pump with float shutoff',
            description: 'Test water pressure flow across 6 vertical tower levels for 15 minutes.',
            mediaUrl: '',
            mediaType: 'none',
            estimatedCostUsd: 45,
            shoppingLinks: ['https://example-supply.almodear/12v-pump'],
          },
        ],
        likesUids: ['u-alm-1', 'u-alm-2'],
        dislikesUids: [],
        comments: [
          {
            id: 'cm-1',
            authorAlmUid: 'ALM-2',
            authorName: 'Layla Mansour',
            text: 'Tested this MPPT wiring on Maadi Tower #4 — zero voltage drop over 72 hours.',
            createdAt: '2026-12-06 09:30',
          },
        ],
        status: 'approved',
        assignedMemberUids: ['u-alm-2'],
        executionReport: 'Assembly blueprint verified; 4 kits queued for Maadi rooftops.',
        memberMarkedComplete: false,
        leaderConfirmed: false,
        createdByAlmUid: 'ALM-2',
      },
    ],
    messages: [
      {
        id: 'amsg-1',
        senderUid: 'u-alm-1',
        senderAlmUid: 'ALM-1',
        senderName: 'Amr El-Lyon',
        targetScope: 'all',
        text: 'Welcome to the Q1 Solar-Hydroponic deployment channel. Vote on our next district priority below.',
        pollQuestion: 'Which Cairo district should receive the next 5 rooftop towers?',
        pollOptions: [
          { id: 'po-1', label: 'Maadi', votesUids: ['u-alm-2'] },
          { id: 'po-2', label: 'Zamalek', votesUids: ['u-alm-1'] },
          { id: 'po-3', label: 'Heliopolis', votesUids: [] },
        ],
        createdAt: '2026-12-06 08:00',
      },
    ],
  },
];

export const INITIAL_LOGISTICS: LogisticsProvider[] = [
  {
    id: 'log-1',
    ownerUid: 'u-alm-2',
    ownerAlmUid: 'ALM-2',
    ownerName: 'Layla Mansour',
    name: 'Maadi Electric Cargo Trike Courier',
    isAssociation: false,
    scope: 'district',
    country: 'Egypt',
    city: 'Cairo',
    district: 'Maadi',
    itemTypes: 'Hydroponic parts, Electronics, Groceries',
    priceHours: 0.5,
    isActive: true,
  },
  {
    id: 'log-2',
    ownerUid: 'u-alm-1',
    ownerAlmUid: 'ALM-1',
    ownerName: 'Amr El-Lyon',
    name: 'Cairo Cooperative Express Van',
    isAssociation: true,
    scope: 'city',
    country: 'Egypt',
    city: 'Cairo',
    district: 'Zamalek',
    itemTypes: 'Solar Panels, Fragile Hardware, Bulk Produce',
    priceHours: 1.5,
    isActive: true,
  },
  {
    id: 'log-3',
    ownerUid: 'u-alm-4',
    ownerAlmUid: 'ALM-4',
    ownerName: 'Sofia Al-Rashid',
    name: 'MENA Cross-Border Guild Freight',
    isAssociation: true,
    scope: 'global',
    country: 'UAE',
    city: 'Dubai',
    district: 'Al Quoz',
    itemTypes: 'Documents, Certified Equipment, Commercial Freight',
    priceHours: 4,
    isActive: true,
  },
];

export const INITIAL_MESSAGES: DirectMessage[] = [
  {
    id: 'dm-1',
    senderUid: 'u-alm-2',
    senderAlmUid: 'ALM-2',
    senderName: 'Layla Mansour',
    recipientUid: 'u-alm-1',
    recipientAlmUid: 'ALM-1',
    text: 'Salam Amr, the Maadi hydroponic inverter check is ready whenever you are online.',
    createdAt: '2026-12-06 14:15',
  },
];

export const INITIAL_BATCH_PRESETS: BatchPaymentPreset[] = [
  {
    id: 'bp-1',
    name: 'Nile Clean-Tech Q4 Investors & Associates',
    recipients: [
      { almUid: 'ALM-1', name: 'Amr El-Lyon', hours: 60, roleNote: 'Leader (2x share)' },
      { almUid: 'ALM-2', name: 'Layla Mansour', hours: 40, roleNote: 'Scope Leader (2x share)' },
      { almUid: 'ALM-3', name: 'Omar Farooq', hours: 20, roleNote: 'Associate (1x share)' },
    ],
    createdAt: '2026-12-01',
  },
];

export const INITIAL_DELEGATES: AdminDelegate[] = [
  {
    uid: 'u-alm-2',
    almUid: 'ALM-2',
    name: 'Layla Mansour',
    email: 'layla.mansour@almodear.network',
    permissions: ['verification', 'reports', 'grants'],
    votedCeoUid: 'u-alm-2',
  },
  {
    uid: 'u-alm-3',
    almUid: 'ALM-3',
    name: 'Omar Farooq',
    email: 'omar.farooq@almodear.network',
    permissions: ['fraud_freeze', 'rates'],
    votedCeoUid: 'u-alm-2',
  },
];
