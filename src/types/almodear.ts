export type ScopeLevel = 'district' | 'city' | 'country' | 'global';
export type ListingKind = 'service' | 'product' | 'job';
export type ListingDirection = 'supply' | 'demand';
export type HourClass = 'Closed' | 'Easy' | 'Medium' | 'Hard';
export type MediaType = 'image' | 'video' | 'none';

export type AppSection =
  | 'map'
  | 'market'
  | 'supply_demand'
  | 'orders'
  | 'time_accountability'
  | 'exchange'
  | 'associations'
  | 'logistics'
  | 'messages'
  | 'profile'
  | 'api'
  | 'admin';

export interface PhotoLogEntry {
  id: string;
  dataUrl: string;
  capturedAt: string;
  note: string;
  source?: 'live_camera';
}

export interface DailyLedgerEntry {
  id: string;
  date: string;
  serviceTitle: string;
  hoursDelta: number;
  rateUsdAtTime: number;
  hourClassAtTime: HourClass;
  lockedUsdDelta: number;
  scope: ScopeLevel;
  counterpartyAlmUid?: string;
  kind: 'earned' | 'spent' | 'grant' | 'deduction';
  createdAt: string;
}

export interface WealthSuccessor {
  id: string;
  almUidOrEmail: string;
  name: string;
  sharePercent: number;
}

export interface UserProfile {
  uid: string;
  almUid: string;
  name: string;
  email: string;
  avatarUrl: string;
  nationality: string;
  country: string;
  city: string;
  district: string;
  lat: number;
  lng: number;
  isOnline: boolean;
  isVerified: boolean;
  isBlocked: boolean;
  frozenUntil: string | null;
  videoCallRequested: boolean;
  hidePhotoLogFromPublic: boolean;
  serviceSummary: string;
  publicContact: string;
  socialLinks: string;
  adTitle: string;
  adMediaUrl: string;
  adMediaType: MediaType;
  dailyWorkingHours: number;
  availableHours: number;
  hoursServed: number;
  hoursReceived: number;
  earnedUsdBalance: number;
  spentUsdBalance: number;
  dailyLedger: DailyLedgerEntry[];
  clientsServedCount: number;
  idleMinutesWithoutRequests: number;
  vacationCreditHours: number;
  grantBalanceHours: number;
  monthlyGrantHours: number;
  monthlyGrantUntil: string | null;
  monthlyFeePaidUntil: string;
  photoHistory: PhotoLogEntry[];
  wealthSuccessors: WealthSuccessor[];
  absentMonthsLimit: number;
  mutedUserUids: string[];
}

export interface MarketListing {
  id: string;
  itemNumber: string;
  ownerUid: string;
  ownerAlmUid: string;
  ownerName: string;
  ownerAvatar: string;
  direction: ListingDirection;
  kind: ListingKind;
  title: string;
  category: string;
  description: string;
  scope: ScopeLevel;
  country: string;
  city: string;
  district: string;
  lat: number;
  lng: number;
  mediaUrl: string;
  mediaType: MediaType;
  specs: string;
  inventory: number;
  salesCount: number;
  hoursCost: number;
  allowInstallments: boolean;
  maxInstallments: number;
  allowSubscription: boolean;
  subscriptionInterval: 'monthly' | 'yearly' | 'none';
  isAvailable: boolean;
  adMediaUrl: string;
  adMediaType: MediaType;
  associationId?: string;
}

export interface OrderRecord {
  id: string;
  buyerUid: string;
  buyerAlmUid: string;
  buyerName: string;
  sellerUid: string;
  sellerAlmUid: string;
  sellerName: string;
  listingId: string;
  itemNumber: string;
  itemTitle: string;
  quantity: number;
  totalHours: number;
  totalUsdValue: number;
  paymentMode: 'one_time' | 'installment' | 'subscription';
  installmentsTotal: number;
  installmentsPaid: number;
  subscriptionInterval: 'monthly' | 'yearly' | 'none';
  subscriptionActive: boolean;
  deliveryProviderId: string | null;
  deliveryProviderName: string | null;
  deliveryPriceHours: number;
  deliveryStatus: 'none' | 'requested' | 'in_transit' | 'delivered_confirmed';
  buyerConfirmed: boolean;
  status: 'pending' | 'delivered' | 'completed' | 'cancelled';
  scope: ScopeLevel;
  country: string;
  city: string;
  district: string;
  createdAt: string;
}

export interface TimeSessionLog {
  id: string;
  providerUid: string;
  providerAlmUid: string;
  providerName: string;
  clientUid: string;
  clientAlmUid: string;
  clientName: string;
  serviceTitle: string;
  durationHours: number;
  scope: ScopeLevel;
  hourClass: HourClass;
  usdEquivalent: number;
  status: 'completed' | 'disputed';
  createdAt: string;
}

export interface ReportRecord {
  id: string;
  reporterUid: string;
  reporterAlmUid: string;
  reporterName: string;
  targetUid: string;
  targetAlmUid: string;
  targetName: string;
  type: 'misconduct' | 'excuse' | 'witness';
  reason: string;
  evidenceUrl: string;
  hoursDeducted: number;
  status: 'open' | 'resolved';
  createdAt: string;
}

export interface ExchangeOffer {
  id: string;
  sellerUid: string;
  sellerAlmUid: string;
  sellerName: string;
  sellerAvatar: string;
  hoursAmount: number;
  askingUsd: number;
  buyerUid: string | null;
  buyerAlmUid: string | null;
  buyerName: string | null;
  status: 'open' | 'buyer_committed' | 'seller_confirmed' | 'cancelled';
  createdAt: string;
}

export interface GuideStep {
  id: string;
  title: string;
  description: string;
  mediaUrl: string;
  mediaType: 'image' | 'video' | 'document' | 'link' | 'none';
  estimatedCostUsd: number;
  shoppingLinks: string[];
}

export interface GuideComment {
  id: string;
  authorAlmUid: string;
  authorName: string;
  text: string;
  parentId?: string;
  createdAt: string;
}

export interface ProjectGuide {
  id: string;
  projectId: string;
  functionName: string;
  title: string;
  steps: GuideStep[];
  likesUids: string[];
  dislikesUids: string[];
  comments: GuideComment[];
  status: 'pending' | 'approved' | 'rejected' | 'completed';
  assignedMemberUids: string[];
  executionReport: string;
  memberMarkedComplete: boolean;
  leaderConfirmed: boolean;
  createdByAlmUid: string;
}

export interface AssociationProject {
  id: string;
  title: string;
  description: string;
  functions: string[];
}

export interface AssociationMember {
  uid: string;
  almUid: string;
  name: string;
  avatarUrl: string;
  country: string;
  city: string;
  district: string;
  role: 'leader' | 'scope_leader' | 'associate';
  scope?: ScopeLevel;
  status: 'pending' | 'approved';
  votedLeaderUid: string | null;
}

export interface AssociationChatMessage {
  id: string;
  senderUid: string;
  senderAlmUid: string;
  senderName: string;
  targetScope: 'all' | ScopeLevel;
  text: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'document' | 'link';
  pollQuestion?: string;
  pollOptions?: { id: string; label: string; votesUids: string[] }[];
  createdAt: string;
}

export interface Association {
  id: string;
  name: string;
  description: string;
  country: string;
  city: string;
  district: string;
  leaderUid: string;
  totalProfitHours: number;
  linkedItemNumbers: string[];
  members: AssociationMember[];
  projects: AssociationProject[];
  guides: ProjectGuide[];
  messages: AssociationChatMessage[];
}

export interface LogisticsProvider {
  id: string;
  ownerUid: string;
  ownerAlmUid: string;
  ownerName: string;
  name: string;
  isAssociation: boolean;
  scope: ScopeLevel;
  country: string;
  city: string;
  district: string;
  itemTypes: string;
  priceHours: number;
  isActive: boolean;
}

export interface DirectMessage {
  id: string;
  senderUid: string;
  senderAlmUid: string;
  senderName: string;
  recipientUid: string;
  recipientAlmUid: string;
  text: string;
  createdAt: string;
}

export interface BatchPaymentPreset {
  id: string;
  name: string;
  recipients: { almUid: string; name: string; hours: number; roleNote: string }[];
  createdAt: string;
}

export interface AdminDelegate {
  uid: string;
  almUid: string;
  name: string;
  email: string;
  permissions: ('verification' | 'fraud_freeze' | 'grants' | 'rates' | 'reports')[];
  votedCeoUid: string | null;
}

export interface PlatformConfig {
  closedRateUsd: number;
  easyRateUsd: number;
  mediumRateUsd: number;
  hardRateUsd: number;
  monthlyPlatformFeeHours: number;
  adminSuccessorEmail: string;
  adminSuccessorMonths: number;
  adminAbsent: boolean;
}

export interface ApiOperationRecord {
  id: string;
  almUid: string;
  userName: string;
  operation: string;
  endpoint: string;
  summary: string;
  itemNumbers?: string[];
  timestamp: string;
}

export interface ExternalListener {
  id: string;
  almUid: string;
  userName: string;
  platformName: string;
  webhookUrl: string;
  eventTypes: string[];
  active: boolean;
  createdAt: string;
}
