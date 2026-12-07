import React, { useState } from 'react';
import { AlertCircle, BookOpen, Clock, FileCheck, ShieldAlert, ToggleLeft, ToggleRight, Users } from 'lucide-react';
import {
  calculateAlmodearHourValue,
  calculateHourValue,
  getUserSpendableUsd,
  SCOPE_LABELS,
  summarizeDailyLedger,
} from '../lib/almodearFormula';
import {
  MarketListing,
  PlatformConfig,
  ReportRecord,
  ScopeLevel,
  TimeSessionLog,
  UserProfile,
} from '../types/almodear';
import { UserBadge } from './UserBadge';

interface TimeAccountabilityViewProps {
  currentUser: UserProfile;
  users: UserProfile[];
  listings: MarketListing[];
  sessions: TimeSessionLog[];
  reports: ReportRecord[];
  config: PlatformConfig;
  isAuthenticated?: boolean;
  onRequireAuth?: (actionLabel?: string) => void;
  onUpdateUser: (user: UserProfile) => void;
  onLogSession: (session: TimeSessionLog) => void;
  onSubmitReport: (report: ReportRecord) => void;
  onSelectUser: (uid: string) => void;
}

export const TimeAccountabilityView: React.FC<TimeAccountabilityViewProps> = ({
  currentUser,
  users,
  listings,
  sessions,
  reports,
  config,
  isAuthenticated = false,
  onRequireAuth,
  onUpdateUser,
  onLogSession,
  onSubmitReport,
  onSelectUser,
}) => {
  const [scope, setScope] = useState<ScopeLevel>('district');
  const [clientUid, setClientUid] = useState(
    users.find((u) => u.uid !== currentUser.uid)?.uid || ''
  );
  const [serviceTitle, setServiceTitle] = useState('Solar Microgrid Diagnostics & Repair');
  const [durationHours, setDurationHours] = useState(2);
  const [sessionMsg, setSessionMsg] = useState('');

  const [reportType, setReportType] = useState<'misconduct' | 'excuse' | 'witness'>('misconduct');
  const [reportTargetUid, setReportTargetUid] = useState(
    users.find((u) => u.uid !== currentUser.uid)?.uid || currentUser.uid
  );
  const [reportReason, setReportReason] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');

  const [hvByUserLocation, setHvByUserLocation] = useState(false);

  const scopedRequests = listings.filter(
    (l) => l.scope === scope && l.direction === 'demand'
  ).length;
  const scopedProviders = listings.filter(
    (l) => l.scope === scope && l.direction === 'supply' && l.isAvailable
  ).length;

  const formula = calculateHourValue(scopedRequests, scopedProviders, config);
  const hv = calculateAlmodearHourValue(
    listings,
    config,
    hvByUserLocation
      ? {
          country: currentUser.country,
          city: currentUser.city,
          district: currentUser.district,
        }
      : undefined
  );
  const spendableUsd = getUserSpendableUsd(currentUser);
  const dailySummary = summarizeDailyLedger(currentUser.dailyLedger);

  const demandRankLabel =
    currentUser.idleMinutesWithoutRequests < 20
      ? 'High Demand · Vacation & Retirement Credit Active'
      : currentUser.idleMinutesWithoutRequests < 60
      ? 'Balanced Demand'
      : 'Low Demand · Equal-Time Mode (Consider high-demand skills)';

  const handleLogSession = (e: React.FormEvent) => {
    e.preventDefault();
    setSessionMsg('');
    if (!isAuthenticated) {
      onRequireAuth?.('log completed service time');
      return;
    }
    const client = users.find((u) => u.uid === clientUid);
    if (!client) return;
    if (client.uid === currentUser.uid || client.almUid === currentUser.almUid) {
      setSessionMsg(`Blocked: ${currentUser.almUid} cannot serve its own UID.`);
      return;
    }
    const hrs = Math.max(0.5, Number(durationHours));
    const usdEq = Number((hrs * hv.finalHourValueUsd).toFixed(2));
    const entry: TimeSessionLog = {
      id: `SES-${Date.now().toString().slice(-4)}`,
      providerUid: currentUser.uid,
      providerAlmUid: currentUser.almUid,
      providerName: currentUser.name,
      clientUid: client.uid,
      clientAlmUid: client.almUid,
      clientName: client.name,
      serviceTitle: serviceTitle.trim() || 'Community Service',
      durationHours: hrs,
      scope,
      hourClass: hv.serviceClass,
      usdEquivalent: usdEq,
      status: 'completed',
      createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };
    onLogSession(entry);
    setSessionMsg(
      `Logged ${hrs}h serving ${client.name} (${client.almUid}) · HV $${hv.finalHourValueUsd}/hr ($${usdEq} locked USD).`
    );
  };

  const handleReportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireAuth?.('submit an excuse or witness statement');
      return;
    }
    if (!reportReason.trim()) return;
    const target = users.find((u) => u.uid === reportTargetUid) || currentUser;
    const rep: ReportRecord = {
      id: `REP-${Date.now().toString().slice(-4)}`,
      reporterUid: currentUser.uid,
      reporterAlmUid: currentUser.almUid,
      reporterName: currentUser.name,
      targetUid: target.uid,
      targetAlmUid: target.almUid,
      targetName: target.name,
      type: reportType,
      reason: reportReason.trim(),
      evidenceUrl: evidenceUrl.trim(),
      hoursDeducted: 0,
      status: 'open',
      createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };
    onSubmitReport(rep);
    setReportReason('');
    setEvidenceUrl('');
  };

  const handlePayMonthlyPlatformFee = () => {
    if (!isAuthenticated) {
      onRequireAuth?.('pay the monthly platform fee');
      return;
    }
    const nextMonth = new Date();
    nextMonth.setMonth(nextMonth.getMonth() + 1);
    onUpdateUser({
      ...currentUser,
      hoursReceived: currentUser.hoursReceived + config.monthlyPlatformFeeHours,
      monthlyFeePaidUntil: nextMonth.toISOString().slice(0, 10),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#C5A45E]/30 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Time, Formula & Accountability</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            Track availability, client service duration, demand-based hour value, excuses, and witness statements.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!isAuthenticated) {
              onRequireAuth?.('update your online availability');
              return;
            }
            onUpdateUser({ ...currentUser, isOnline: !currentUser.isOnline });
          }}
          className="px-4 py-2 rounded-xl border border-[#C5A45E]/50 bg-[#FAF6EC] dark:bg-[#2A261E] text-xs font-semibold inline-flex items-center gap-2"
        >
          {!isAuthenticated ? (
            <>
              <ToggleLeft className="w-5 h-5" /> Sign in with Google to Go Online
            </>
          ) : currentUser.isOnline ? (
            <>
              <ToggleRight className="w-5 h-5 text-[#9E7B32]" /> Availability: Online (Go Offline)
            </>
          ) : (
            <>
              <ToggleLeft className="w-5 h-5" /> Availability: Offline (Go Online)
            </>
          )}
        </button>
      </div>

      {/* KPI Strip (visible when signed in) */}
      {isAuthenticated && (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-2xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] p-4 space-y-1">
          <div className="text-xs text-neutral-600 dark:text-neutral-300">Available / Served</div>
          <div className="text-2xl font-semibold tabular-nums">
            {currentUser.availableHours}h / {currentUser.hoursServed}h
          </div>
          <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
            Idle without request: {currentUser.idleMinutesWithoutRequests} min
          </div>
        </div>

        <div className="rounded-2xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] p-4 space-y-1">
          <div className="text-xs text-neutral-600 dark:text-neutral-300">Spendable Hours USD Value</div>
          <div className="text-2xl font-semibold tabular-nums text-[#8A6924] dark:text-[#E7C87E]">
            ${spendableUsd.toLocaleString()}
          </div>
          <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
            Earned ${currentUser.earnedUsdBalance.toLocaleString()} · Spent ${currentUser.spentUsdBalance.toLocaleString()}
          </div>
        </div>

        <div className="rounded-2xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] p-4 space-y-1">
          <div className="text-xs text-neutral-600 dark:text-neutral-300">Received vs Served Cap</div>
          <div className="text-2xl font-semibold tabular-nums">
            {currentUser.hoursReceived}h / {currentUser.hoursServed + currentUser.vacationCreditHours}h
          </div>
          <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
            Clients served: {currentUser.clientsServedCount}
          </div>
        </div>

        <div className="rounded-2xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] p-4 space-y-1">
          <div className="text-xs text-neutral-600 dark:text-neutral-300">Vacation &amp; Retirement Credit</div>
          <div className="text-2xl font-semibold tabular-nums">
            +{currentUser.vacationCreditHours}h
          </div>
          <div className="text-[11px] text-[#8A6924] dark:text-[#E7C87E]">{demandRankLabel}</div>
        </div>

        <div className="rounded-2xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] p-4 space-y-1.5">
          <div className="text-xs text-neutral-600 dark:text-neutral-300">
            Platform Fee ({config.monthlyPlatformFeeHours}h/mo)
          </div>
          <div className="text-sm font-semibold tabular-nums">
            Paid until {currentUser.monthlyFeePaidUntil}
          </div>
          <button
            type="button"
            onClick={handlePayMonthlyPlatformFee}
            className="px-3 py-1.5 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold hover:bg-[#846526]"
          >
            Pay {config.monthlyPlatformFeeHours}h Monthly Fee
          </button>
        </div>
      </div>
      )}

      {/* Live ALMODEAR HOUR VALUE (HV) Formula */}
      <div className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">ALMODEAR HOUR VALUE (HV)</h2>
            <p className="text-xs text-neutral-600 dark:text-neutral-300">
              Final Hour Value (HV) = (Global Value + Country Value + City Value + District Value) ÷ 4
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setHvByUserLocation(false)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                !hvByUserLocation
                  ? 'bg-[#9E7B32] text-white border-[#9E7B32]'
                  : 'bg-[#FAF6EC] dark:bg-[#2A261E] text-black dark:text-white border-[#C5A45E]/35'
              }`}
            >
              All Network Scopes
            </button>
            <button
              type="button"
              onClick={() => setHvByUserLocation(true)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                hvByUserLocation
                  ? 'bg-[#9E7B32] text-white border-[#9E7B32]'
                  : 'bg-[#FAF6EC] dark:bg-[#2A261E] text-black dark:text-white border-[#C5A45E]/35'
              }`}
            >
              My Location ({currentUser.city} / {currentUser.district})
            </button>
          </div>
        </div>

        {/* Rule Tiers Legend */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs tabular-nums">
          <div className="p-3 rounded-xl border border-[#C5A45E]/30 bg-[#FAF6EC] dark:bg-[#2A261E]">
            <div>Demand = 0</div>
            <strong className="text-base">${config.closedRateUsd} USD</strong>
          </div>
          <div className="p-3 rounded-xl border border-[#C5A45E]/30 bg-[#FAF6EC] dark:bg-[#2A261E]">
            <div>Demand &lt; Supply</div>
            <strong className="text-base">${config.easyRateUsd} USD</strong>
          </div>
          <div className="p-3 rounded-xl border border-[#C5A45E]/30 bg-[#FAF6EC] dark:bg-[#2A261E]">
            <div>Demand = Supply</div>
            <strong className="text-base">${config.mediumRateUsd} USD</strong>
          </div>
          <div className="p-3 rounded-xl border border-[#C5A45E]/30 bg-[#FAF6EC] dark:bg-[#2A261E]">
            <div>Demand &gt; Supply</div>
            <strong className="text-base">${config.hardRateUsd} USD</strong>
          </div>
        </div>

        {/* 4 Scope Values Breakdown */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs tabular-nums">
          {[hv.global, hv.country, hv.city, hv.district].map((tier) => (
            <div
              key={tier.scope}
              className="p-3.5 rounded-xl border border-[#C5A45E]/35 bg-[#FAF6EC]/70 dark:bg-[#1B1B1B] space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold">{tier.label}</span>
                <span className="font-mono-num font-bold text-[#8A6924] dark:text-[#E7C87E]">
                  ${tier.valueUsd} USD
                </span>
              </div>
              <div className="text-[11px] text-neutral-600 dark:text-neutral-300 font-mono-num">
                Demand: {tier.demand} · Supply: {tier.supply}
              </div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Rule: {tier.conditionLabel} ({tier.serviceClass})
              </div>
            </div>
          ))}
        </div>

        <div className="p-3.5 rounded-xl border border-[#C5A45E]/45 bg-[#FAF6EC] dark:bg-[#2A261E] text-xs font-mono-num flex flex-wrap items-center justify-between gap-3">
          <span>
            Final HV = (${hv.global.valueUsd} + ${hv.country.valueUsd} + ${hv.city.valueUsd} + ${hv.district.valueUsd}) ÷ 4
          </span>
          <span className="text-sm font-bold text-[#8A6924] dark:text-[#E7C87E]">
            Final Hour Value (HV): ${hv.finalHourValueUsd.toFixed(2)} USD / hr ({hv.serviceClass})
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-600 dark:text-neutral-300 pt-1">
          <div className="flex items-center gap-1.5">
            <span>Session Log Scope:</span>
            {(['district', 'city', 'country', 'global'] as ScopeLevel[]).map((sc) => (
              <button
                key={sc}
                type="button"
                onClick={() => setScope(sc)}
                className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${
                  scope === sc
                    ? 'bg-[#9E7B32] text-white border-[#9E7B32]'
                    : 'bg-white dark:bg-[#1B1B1B] border-[#C5A45E]/35'
                }`}
              >
                {SCOPE_LABELS[sc]}
              </button>
            ))}
          </div>
          <span className="font-mono-num">
            {SCOPE_LABELS[scope]} Spot Rate: ${formula.hourEquivalentUsd} USD ({formula.conditionLabel})
          </span>
        </div>
      </div>

      {/* Log Client Service Time + Submit Excuse/Report */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleLogSession}
          className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 space-y-4"
        >
          <h3 className="text-base font-semibold inline-flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#9E7B32]" /> Log Client Service Duration
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium">Client Served (UID)</label>
              <select
                value={clientUid}
                onChange={(e) => setClientUid(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs font-mono-num"
              >
                {users.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.almUid} · {u.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Duration (Hours)</label>
              <input
                type="number"
                min={0.5}
                max={24}
                step={0.5}
                value={durationHours}
                onChange={(e) => setDurationHours(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm font-mono-num"
              />
            </div>
          </div>
          <input
            type="text"
            value={serviceTitle}
            onChange={(e) => setServiceTitle(e.target.value)}
            placeholder="Service performed"
            className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
          />
          {sessionMsg && (
            <div className="p-2.5 rounded-lg bg-[#FAF6EC] dark:bg-[#2A261E] border border-[#C5A45E]/40 text-xs">
              {sessionMsg}
            </div>
          )}
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold hover:bg-[#846526]"
          >
            {isAuthenticated ? 'Record Client Service Time' : 'Sign in with Google to Record Time'}
          </button>
        </form>

        <form
          onSubmit={handleReportSubmit}
          className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 space-y-4"
        >
          <h3 className="text-base font-semibold inline-flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#9E7B32]" /> Excuses, Witness Statements & Reports
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={reportType}
              onChange={(e) =>
                setReportType(e.target.value as 'misconduct' | 'excuse' | 'witness')
              }
              className="h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
            >
              <option value="misconduct">Report Poor Service (Deduct Hours)</option>
              <option value="excuse">Submit Inability Excuse + Evidence</option>
              <option value="witness">Submit Witness Statement</option>
            </select>
            <select
              value={reportTargetUid}
              onChange={(e) => setReportTargetUid(e.target.value)}
              className="h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs font-mono-num"
            >
              {users.map((u) => (
                <option key={u.uid} value={u.uid}>
                  {u.almUid} · {u.name}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={2}
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            placeholder="Describe witness testimony, excuse reason, or unserved hours..."
            className="w-full p-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
          />
          <input
            type="url"
            value={evidenceUrl}
            onChange={(e) => setEvidenceUrl(e.target.value)}
            placeholder="Evidence document or media link (optional)"
            className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold hover:bg-[#846526]"
          >
            {isAuthenticated ? 'Submit Statement / Report' : 'Sign in with Google to Submit'}
          </button>
        </form>
      </div>

      {/* Recent Sessions & Reports */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 space-y-3">
          <h3 className="text-sm font-semibold inline-flex items-center gap-1.5">
            <Users className="w-4 h-4 text-[#9E7B32]" /> Service Time Logs ({sessions.length})
          </h3>
          <div className="space-y-2.5">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="p-3 rounded-xl border border-[#C5A45E]/25 bg-[#FAF6EC]/60 dark:bg-[#2A261E]/60 text-xs space-y-1.5"
              >
                <div className="flex justify-between font-mono-num">
                  <span className="font-semibold text-[#8A6924] dark:text-[#E7C87E]">
                    {s.id} · {s.durationHours}h · {s.hourClass} (${s.usdEquivalent})
                  </span>
                  <span>{s.createdAt}</span>
                </div>
                <div className="font-medium">{s.serviceTitle}</div>
                <div className="flex items-center gap-3">
                  <UserBadge
                    uid={s.providerUid}
                    almUid={s.providerAlmUid}
                    name={s.providerName}
                    onSelectUser={onSelectUser}
                    compact
                  />
                  <span>→</span>
                  <UserBadge
                    uid={s.clientUid}
                    almUid={s.clientAlmUid}
                    name={s.clientName}
                    onSelectUser={onSelectUser}
                    compact
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 space-y-3">
          <h3 className="text-sm font-semibold inline-flex items-center gap-1.5">
            <FileCheck className="w-4 h-4 text-[#9E7B32]" /> Active Excuses & Witness Statements ({reports.length})
          </h3>
          <div className="space-y-2.5">
            {reports.map((r) => (
              <div
                key={r.id}
                className="p-3 rounded-xl border border-[#C5A45E]/25 bg-[#FAF6EC]/60 dark:bg-[#2A261E]/60 text-xs space-y-1"
              >
                <div className="flex justify-between font-mono-num">
                  <span className="font-semibold uppercase text-[#8A6924] dark:text-[#E7C87E]">
                    {r.type} · {r.status}
                  </span>
                  <span>{r.createdAt}</span>
                </div>
                <p>{r.reason}</p>
                <div className="flex items-center justify-between text-[11px] text-neutral-600 dark:text-neutral-300">
                  <span>
                    By {r.reporterName} ({r.reporterAlmUid}) · About {r.targetName} ({r.targetAlmUid})
                  </span>
                  {r.hoursDeducted > 0 && (
                    <span className="text-red-600 dark:text-red-400 inline-flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" /> -{r.hoursDeducted}h
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Immutable Daily Hours & USD Ledger */}
      <div className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold inline-flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#9E7B32]" /> Immutable Daily Service Value Ledger ({currentUser.almUid})
            </h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-300">
              Previous service values stay locked in each day&apos;s ledger. When your service rate changes, newly recorded time adds on top at the current active rate.
            </p>
          </div>
          <div className="text-xs font-mono-num font-semibold text-[#8A6924] dark:text-[#E7C87E]">
            Spendable Balance: ${spendableUsd.toLocaleString()} USD
          </div>
        </div>

        {dailySummary.length === 0 ? (
          <div className="p-4 rounded-xl border border-dashed border-[#C5A45E]/40 text-xs text-neutral-500">
            No daily ledger entries recorded yet for {currentUser.almUid}.
          </div>
        ) : (
          <div className="space-y-3">
            {dailySummary.map((day) => (
              <div
                key={day.date}
                className="rounded-xl border border-[#C5A45E]/35 bg-[#FAF6EC]/65 dark:bg-[#2A261E]/65 p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C5A45E]/20 pb-2 text-xs font-mono-num">
                  <span className="font-semibold">{day.date}</span>
                  <div className="flex flex-wrap items-center gap-3 tabular-nums">
                    <span>Earned: +{day.earnedHours}h (+${day.earnedUsdLocked.toLocaleString()})</span>
                    {day.spentHours > 0 && (
                      <span>Spent: -{day.spentHours}h (-${day.spentUsdLocked.toLocaleString()})</span>
                    )}
                    <strong className="text-[#8A6924] dark:text-[#E7C87E]">
                      Day Net Locked: {day.netUsdLocked >= 0 ? '+' : ''}${day.netUsdLocked.toLocaleString()} USD
                    </strong>
                  </div>
                </div>
                <div className="space-y-1.5">
                  {day.entries.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-2 text-xs bg-white/80 dark:bg-[#1B1B1B]/80 px-3 py-2 rounded-lg border border-[#C5A45E]/20"
                    >
                      <div>
                        <span className="font-medium">{entry.serviceTitle}</span>
                        {entry.counterpartyAlmUid && (
                          <span className="text-[11px] font-mono-num text-neutral-500 ml-2">
                            ({entry.counterpartyAlmUid})
                          </span>
                        )}
                      </div>
                      <div className="font-mono-num tabular-nums">
                        {entry.kind === 'earned' || entry.kind === 'grant' ? '+' : '-'}
                        {Math.abs(entry.hoursDelta)}h @ ${entry.rateUsdAtTime}/hr ({entry.hourClassAtTime}) ={' '}
                        <strong
                          className={
                            entry.kind === 'earned' || entry.kind === 'grant'
                              ? 'text-[#8A6924] dark:text-[#E7C87E]'
                              : 'text-red-600 dark:text-red-400'
                          }
                        >
                          {entry.kind === 'earned' || entry.kind === 'grant' ? '+' : '-'}$
                          {Math.abs(entry.lockedUsdDelta).toLocaleString()}
                        </strong>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
