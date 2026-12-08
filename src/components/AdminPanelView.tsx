import React, { useEffect, useRef, useState } from 'react';
import {
  Ban,
  Camera,
  CheckCircle2,
  Database,
  Gift,
  Lock,
  PlusCircle,
  RotateCcw,
  ShieldCheck,
  Snowflake,
  Trash2,
  Unlock,
  UserCog,
  Video,
  Vote,
  X,
  XCircle,
} from 'lucide-react';
import {
  AdminDelegate,
  PlatformConfig,
  ReportRecord,
  UserProfile,
} from '../types/almodear';
import { UserBadge } from './UserBadge';

interface AdminPanelViewProps {
  users: UserProfile[];
  reports: ReportRecord[];
  config: PlatformConfig;
  delegates: AdminDelegate[];
  currentUser: UserProfile;
  initialInspectUserUid?: string | null;
  onClearInspectUser?: () => void;
  onUpdateUser: (user: UserProfile) => void;
  onUpdateConfig: (cfg: PlatformConfig) => void;
  onResolveReport: (reportId: string, deductHours: number) => void;
  onUpdateDelegates: (delegates: AdminDelegate[]) => void;
  onSelectUser: (uid: string) => void;
  onDeleteAllMockData: () => void;
  onRestoreMockData: () => void;
  onAddMockSampleBatch: () => void;
}

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({
  users,
  reports,
  config,
  delegates,
  currentUser,
  initialInspectUserUid,
  onClearInspectUser,
  onUpdateUser,
  onUpdateConfig,
  onResolveReport,
  onUpdateDelegates,
  onSelectUser,
  onDeleteAllMockData,
  onRestoreMockData,
  onAddMockSampleBatch,
}) => {
  const [freezeDays, setFreezeDays] = useState(7);
  const [grantUserUid, setGrantUserUid] = useState(users[1]?.uid || users[0]?.uid || '');
  const [grantType, setGrantType] = useState<'one_time' | 'monthly'>('one_time');
  const [grantHours, setGrantHours] = useState(10);
  const [grantUntil, setGrantUntil] = useState('2027-06-01');

  const [newDelegateUid, setNewDelegateUid] = useState(users[1]?.uid || users[0]?.uid || '');
  const [newDelegatePerms, setNewDelegatePerms] = useState<
    ('verification' | 'fraud_freeze' | 'grants' | 'rates' | 'reports')[]
  >(['verification', 'reports']);

  const [deductAmounts, setDeductAmounts] = useState<Record<string, number>>({});
  const [adminNotice, setAdminNotice] = useState('');
  const [confirmClearMock, setConfirmClearMock] = useState(false);

  // Admin Inspection & Video Verification Call State
  const [inspectUid, setInspectUid] = useState<string | null>(initialInspectUserUid || null);
  const [videoCallActive, setVideoCallActive] = useState(false);
  const [videoCallNote, setVideoCallNote] = useState('');
  const adminVideoRef = useRef<HTMLVideoElement | null>(null);
  const adminStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (initialInspectUserUid) {
      setInspectUid(initialInspectUserUid);
    }
  }, [initialInspectUserUid]);

  const inspectedUser = inspectUid ? users.find((u) => u.uid === inspectUid) || null : null;

  const stopVideoCall = () => {
    if (adminStreamRef.current) {
      adminStreamRef.current.getTracks().forEach((t) => t.stop());
      adminStreamRef.current = null;
    }
    setVideoCallActive(false);
  };

  const startVideoCall = async (target: UserProfile) => {
    setVideoCallNote('');
    onUpdateUser({ ...target, videoCallRequested: true });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      adminStreamRef.current = stream;
      setVideoCallActive(true);
      setTimeout(() => {
        if (adminVideoRef.current) adminVideoRef.current.srcObject = stream;
      }, 60);
      setVideoCallNote(`Live investigation video verification call active with ${target.name} (${target.almUid}).`);
    } catch {
      setVideoCallActive(true);
      setVideoCallNote(`Investigation video call invite sent to ${target.name} (${target.almUid}). Camera preview unavailable in browser frame.`);
    }
  };

  // Tally CEO votes among delegates
  const ceoVotes: Record<string, number> = {};
  for (const d of delegates) {
    if (d.votedCeoUid) ceoVotes[d.votedCeoUid] = (ceoVotes[d.votedCeoUid] || 0) + 1;
  }
  let electedCeo: AdminDelegate | undefined;
  let maxCeoVotes = 0;
  for (const d of delegates) {
    const c = ceoVotes[d.uid] || 0;
    if (c > maxCeoVotes) {
      maxCeoVotes = c;
      electedCeo = d;
    }
  }

  const handleToggleVerify = (u: UserProfile) => {
    onUpdateUser({ ...u, isVerified: !u.isVerified });
    setAdminNotice(`${u.name} (${u.almUid}) is now ${!u.isVerified ? 'Verified' : 'Unverified'}.`);
  };

  const handleToggleBlock = (u: UserProfile) => {
    onUpdateUser({ ...u, isBlocked: !u.isBlocked });
  };

  const handleFreezeToggle = (u: UserProfile) => {
    if (u.frozenUntil) {
      onUpdateUser({ ...u, frozenUntil: null });
    } else {
      const until = new Date();
      until.setDate(until.getDate() + Math.max(1, freezeDays));
      onUpdateUser({ ...u, frozenUntil: until.toISOString().slice(0, 10) });
    }
  };

  const handleIssueGrant = (e: React.FormEvent) => {
    e.preventDefault();
    const target = users.find((u) => u.uid === grantUserUid);
    if (!target) return;
    if (grantType === 'one_time') {
      onUpdateUser({
        ...target,
        grantBalanceHours: target.grantBalanceHours + Number(grantHours),
        availableHours: target.availableHours + Number(grantHours),
      });
      setAdminNotice(`Issued one-time grant of ${grantHours}h to ${target.name} (${target.almUid}).`);
    } else {
      onUpdateUser({
        ...target,
        monthlyGrantHours: Number(grantHours),
        monthlyGrantUntil: grantUntil,
      });
      setAdminNotice(
        `Assigned monthly grant of ${grantHours}h/mo to ${target.name} until ${grantUntil}.`
      );
    }
  };

  const handleAddDelegate = () => {
    const u = users.find((x) => x.uid === newDelegateUid);
    if (!u) return;
    const existing = delegates.find((d) => d.uid === u.uid);
    if (existing) {
      onUpdateDelegates(
        delegates.map((d) =>
          d.uid === u.uid ? { ...d, permissions: newDelegatePerms } : d
        )
      );
    } else {
      onUpdateDelegates([
        ...delegates,
        {
          uid: u.uid,
          almUid: u.almUid,
          name: u.name,
          email: u.email,
          permissions: newDelegatePerms,
          votedCeoUid: u.uid,
        },
      ]);
    }
    setAdminNotice(`Updated delegate permissions for ${u.name}.`);
  };

  const handleVoteCeo = (voterUid: string, candidateUid: string) => {
    onUpdateDelegates(
      delegates.map((d) =>
        d.uid === voterUid ? { ...d, votedCeoUid: candidateUid } : d
      )
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#C5A45E]/30 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Admin Governance & Control Panel</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            Verify/unverify members, detect fraud, freeze/block accounts, issue grants, tune hour rates, and manage delegates & successors.
          </p>
        </div>

        <label className="px-3.5 py-2 rounded-xl border border-[#C5A45E]/50 bg-[#FAF6EC] dark:bg-[#2A261E] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={config.adminAbsent}
            onChange={(e) => onUpdateConfig({ ...config, adminAbsent: e.target.checked })}
            className="accent-[#9E7B32]"
          />
          <span>
            Admin Governance Handover ({config.adminAbsent ? 'CEO / Successor Mode Active' : 'Root Admin Active'})
          </span>
        </label>
      </div>

      {adminNotice && (
        <div className="p-3 rounded-xl border border-[#C5A45E]/50 bg-[#FAF6EC] dark:bg-[#2A261E] text-xs font-medium">
          {adminNotice}
        </div>
      )}

      {/* User Verification (Verify / Unverify) & Fraud / Block / Freeze */}
      <div className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold inline-flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#9E7B32]" /> User Verification & Fraud Controls
          </h2>
          <div className="flex items-center gap-2 text-xs">
            <span>Freeze duration (days):</span>
            <input
              type="number"
              min={1}
              max={365}
              value={freezeDays}
              onChange={(e) => setFreezeDays(Number(e.target.value))}
              className="w-16 h-8 px-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] font-mono-num"
            />
          </div>
        </div>

        <div className="space-y-2.5">
          {users.map((u) => (
            <div
              key={u.uid}
              className="p-3.5 rounded-xl border border-[#C5A45E]/30 bg-[#FAF6EC]/60 dark:bg-[#2A261E]/60 flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <UserBadge
                  uid={u.uid}
                  almUid={u.almUid}
                  name={u.name}
                  avatarUrl={u.avatarUrl}
                  isVerified={u.isVerified}
                  isOnline={u.isOnline}
                  subtitle={`${u.nationality} · Photos: ${u.photoHistory.length}${
                    u.frozenUntil ? ` · Frozen until ${u.frozenUntil}` : ''
                  }${u.isBlocked ? ' · BLOCKED' : ''}`}
                  onSelectUser={onSelectUser}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    stopVideoCall();
                    setInspectUid(u.uid);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-[#9E7B32] text-[#8A6924] dark:text-[#E7C87E] bg-white dark:bg-[#1B1B1B] text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Camera className="w-3.5 h-3.5" /> Inspect Log / Video Call
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleVerify(u)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                    u.isVerified
                      ? 'border border-[#9E7B32] text-[#8A6924] dark:text-[#E7C87E] bg-white dark:bg-[#1B1B1B]'
                      : 'bg-[#9E7B32] text-white'
                  }`}
                >
                  {u.isVerified ? (
                    <>
                      <XCircle className="w-3.5 h-3.5" /> Unverify
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" /> Verify
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleFreezeToggle(u)}
                  className="px-3 py-1.5 rounded-lg border border-[#C5A45E]/50 bg-white dark:bg-[#1B1B1B] text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Snowflake className="w-3.5 h-3.5" />
                  {u.frozenUntil ? 'Unfreeze' : `Freeze ${freezeDays}d`}
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleBlock(u)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                    u.isBlocked
                      ? 'bg-emerald-700 text-white'
                      : 'border border-red-500/50 text-red-600 dark:text-red-400'
                  }`}
                >
                  {u.isBlocked ? (
                    <>
                      <Unlock className="w-3.5 h-3.5" /> Unblock
                    </>
                  ) : (
                    <>
                      <Ban className="w-3.5 h-3.5" /> Block
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Hour Rates & Platform Fee + Grants */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 space-y-4">
          <h2 className="text-base font-semibold">Adjustable Hour Equivalents & Platform Fee</h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium">Closed (USD)</label>
              <input
                type="number"
                value={config.closedRateUsd}
                onChange={(e) =>
                  onUpdateConfig({ ...config, closedRateUsd: Number(e.target.value) })
                }
                className="w-full h-9 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs font-mono-num"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Easy (USD)</label>
              <input
                type="number"
                value={config.easyRateUsd}
                onChange={(e) =>
                  onUpdateConfig({ ...config, easyRateUsd: Number(e.target.value) })
                }
                className="w-full h-9 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs font-mono-num"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Medium (USD)</label>
              <input
                type="number"
                value={config.mediumRateUsd}
                onChange={(e) =>
                  onUpdateConfig({ ...config, mediumRateUsd: Number(e.target.value) })
                }
                className="w-full h-9 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs font-mono-num"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Hard (USD)</label>
              <input
                type="number"
                value={config.hardRateUsd}
                onChange={(e) =>
                  onUpdateConfig({ ...config, hardRateUsd: Number(e.target.value) })
                }
                className="w-full h-9 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs font-mono-num"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium">Monthly Platform Subscription Fee (Hours)</label>
            <input
              type="number"
              min={0}
              step={0.5}
              value={config.monthlyPlatformFeeHours}
              onChange={(e) =>
                onUpdateConfig({ ...config, monthlyPlatformFeeHours: Number(e.target.value) })
              }
              className="w-full h-9 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs font-mono-num"
            />
          </div>
        </div>

        <form
          onSubmit={handleIssueGrant}
          className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 space-y-4"
        >
          <h2 className="text-base font-semibold inline-flex items-center gap-2">
            <Gift className="w-4 h-4 text-[#9E7B32]" /> Grant Management (One-Time & Monthly)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={grantUserUid}
              onChange={(e) => setGrantUserUid(e.target.value)}
              className="h-9 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs font-mono-num"
            >
              {users.map((u) => (
                <option key={u.uid} value={u.uid}>
                  {u.almUid} · {u.name}
                </option>
              ))}
            </select>
            <select
              value={grantType}
              onChange={(e) => setGrantType(e.target.value as 'one_time' | 'monthly')}
              className="h-9 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
            >
              <option value="one_time">One-Time Grant</option>
              <option value="monthly">Monthly Grant Until Date</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              min={1}
              value={grantHours}
              onChange={(e) => setGrantHours(Number(e.target.value))}
              placeholder="Grant Hours"
              className="h-9 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs font-mono-num"
            />
            {grantType === 'monthly' && (
              <input
                type="date"
                value={grantUntil}
                onChange={(e) => setGrantUntil(e.target.value)}
                className="h-9 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
              />
            )}
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold hover:bg-[#846526]"
          >
            Issue Grant
          </button>
        </form>
      </div>

      {/* Delegation, CEO Election & Successor by Email */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold inline-flex items-center gap-2">
              <UserCog className="w-4 h-4 text-[#9E7B32]" /> Task Delegation & Delegate CEO Election
            </h2>
            {electedCeo && (
              <span className="text-xs font-semibold text-[#8A6924] dark:text-[#E7C87E]">
                Elected CEO: {electedCeo.name} ({maxCeoVotes} votes)
              </span>
            )}
          </div>

          <div className="space-y-2 p-3 rounded-xl border border-[#C5A45E]/30 bg-[#FAF6EC]/60 dark:bg-[#2A261E]/60">
            <div className="flex flex-wrap gap-2 items-center">
              <select
                value={newDelegateUid}
                onChange={(e) => setNewDelegateUid(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs font-mono-num"
              >
                {users.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.almUid} · {u.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAddDelegate}
                className="px-3 h-9 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold"
              >
                Assign Delegate
              </button>
            </div>
            <div className="flex flex-wrap gap-3 text-xs pt-1">
              {(
                [
                  { id: 'verification', label: 'Verification' },
                  { id: 'fraud_freeze', label: 'Fraud & Freeze' },
                  { id: 'grants', label: 'Grants' },
                  { id: 'rates', label: 'Hour Rates' },
                  { id: 'reports', label: 'Reports' },
                ] as const
              ).map((perm) => (
                <label key={perm.id} className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newDelegatePerms.includes(perm.id)}
                    onChange={(e) =>
                      setNewDelegatePerms((prev) =>
                        e.target.checked
                          ? [...prev, perm.id]
                          : prev.filter((p) => p !== perm.id)
                      )
                    }
                    className="accent-[#9E7B32]"
                  />
                  <span>{perm.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {delegates.map((d) => (
              <div
                key={d.uid}
                className="p-3 rounded-xl border border-[#C5A45E]/30 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-semibold">
                    {d.name} ({d.almUid})
                  </div>
                  <div className="text-neutral-600 dark:text-neutral-300">
                    Controls: {d.permissions.join(', ')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleVoteCeo(currentUser.uid, d.uid)}
                  className="px-3 py-1.5 rounded-lg border border-[#9E7B32] text-[#8A6924] dark:text-[#E7C87E] font-semibold inline-flex items-center gap-1"
                >
                  <Vote className="w-3.5 h-3.5" /> Vote CEO ({ceoVotes[d.uid] || 0})
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Admin Successor & Reports Resolution */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 space-y-3">
            <h2 className="text-base font-semibold inline-flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#9E7B32]" /> Admin Full Successor by Email
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium">Successor Email</label>
                <input
                  type="email"
                  value={config.adminSuccessorEmail}
                  onChange={(e) =>
                    onUpdateConfig({ ...config, adminSuccessorEmail: e.target.value })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Absence Period (Months)</label>
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={config.adminSuccessorMonths}
                  onChange={(e) =>
                    onUpdateConfig({ ...config, adminSuccessorMonths: Number(e.target.value) })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs font-mono-num"
                />
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 space-y-3">
            <h2 className="text-base font-semibold">Resolve Reports &amp; Hour Deductions</h2>
            {reports.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-[#C5A45E]/35 text-xs text-neutral-500">
                No open or historical reports.
              </div>
            ) : (
              reports.map((r) => (
                <div
                  key={r.id}
                  className="p-3 rounded-xl border border-[#C5A45E]/30 bg-[#FAF6EC]/60 dark:bg-[#2A261E]/60 text-xs space-y-2"
                >
                  <div className="flex justify-between font-mono-num">
                    <span className="font-semibold uppercase">
                      {r.id} · {r.type} · {r.status}
                    </span>
                    <span>Target: {r.targetAlmUid}</span>
                  </div>
                  <p>{r.reason}</p>
                  {r.status === 'open' && (
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        value={deductAmounts[r.id] ?? (r.type === 'misconduct' ? 2 : 0)}
                        onChange={(e) =>
                          setDeductAmounts((p) => ({ ...p, [r.id]: Number(e.target.value) }))
                        }
                        className="w-20 h-8 px-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] font-mono-num"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onResolveReport(
                            r.id,
                            deductAmounts[r.id] ?? (r.type === 'misconduct' ? 2 : 0)
                          )
                        }
                        className="px-3 h-8 rounded-lg bg-[#9E7B32] text-white font-semibold"
                      >
                        Resolve &amp; Apply Deduction
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Network Sample Dataset Controls (Clear / Restore / Add Sample Batch) */}
      <div className="rounded-2xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold inline-flex items-center gap-2">
              <Database className="w-4 h-4 text-[#9E7B32]" /> Network Sample Dataset Controls
            </h2>
            <p className="text-xs text-neutral-600 dark:text-neutral-300">
              Clear all sample seed data permanently from Firebase for a clean live economy, restore reference data, or append new sample records.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onAddMockSampleBatch();
                setConfirmClearMock(false);
                setAdminNotice('Added new sample member, market supply/demand listings, and session log to Firebase.');
              }}
              className="px-3.5 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#846526]"
            >
              <PlusCircle className="w-3.5 h-3.5" /> Add Sample Batch
            </button>

            <button
              type="button"
              onClick={() => {
                onRestoreMockData();
                setConfirmClearMock(false);
                setAdminNotice('Restored default reference dataset to Firebase.');
              }}
              className="px-3.5 py-2 rounded-lg border border-[#9E7B32] text-[#8A6924] dark:text-[#E7C87E] bg-white dark:bg-[#1B1B1B] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Restore Default Dataset
            </button>

            {!confirmClearMock ? (
              <button
                type="button"
                onClick={() => setConfirmClearMock(true)}
                className="px-3.5 py-2 rounded-lg border border-red-500/50 text-red-600 dark:text-red-400 bg-white dark:bg-[#1B1B1B] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clear All Sample Data
              </button>
            ) : (
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onDeleteAllMockData();
                    setConfirmClearMock(false);
                    setAdminNotice('All sample data permanently cleared from Firebase. Only your active admin profile remains.');
                  }}
                  className="px-3.5 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold"
                >
                  Confirm Clear All
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearMock(false)}
                  className="px-3 py-2 rounded-lg border border-neutral-400 text-xs font-medium"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Admin Inspection Modal: Private Picture History Log & Live Investigation Video Call */}
      {inspectedUser && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-[#C5A45E]/50 bg-white dark:bg-[#232323] text-black dark:text-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-3.5 border-b border-[#C5A45E]/30 bg-[#FAF6EC] dark:bg-[#2A261E] flex items-center justify-between">
              <div>
                <div className="text-xs font-mono-num text-[#8A6924] dark:text-[#E7C87E] font-semibold">
                  ADMIN INVESTIGATION &amp; IDENTITY INSPECTION · {inspectedUser.almUid}
                </div>
                <h3 className="text-base font-semibold">
                  {inspectedUser.name} ({inspectedUser.hidePhotoLogFromPublic ? 'Photo Log Hidden from Public' : 'Public Log'})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopVideoCall();
                  setInspectUid(null);
                  onClearInspectUser?.();
                }}
                className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-neutral-600 dark:text-neutral-300">
                  Live Camera Picture History Log ({inspectedUser.photoHistory.length} records)
                </div>
                {!videoCallActive ? (
                  <button
                    type="button"
                    onClick={() => void startVideoCall(inspectedUser)}
                    className="px-4 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Video className="w-4 h-4" /> Start Video Verification Call
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopVideoCall}
                    className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Video className="w-4 h-4" /> End Investigation Call
                  </button>
                )}
              </div>

              {videoCallNote && (
                <div className="p-3 rounded-xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] text-xs font-medium">
                  {videoCallNote}
                </div>
              )}

              {videoCallActive && (
                <div className="rounded-xl overflow-hidden border border-[#C5A45E]/50 bg-black max-w-sm">
                  <video ref={adminVideoRef} autoPlay playsInline muted className="w-full h-48 object-cover" />
                </div>
              )}

              {inspectedUser.photoHistory.length === 0 ? (
                <div className="p-4 rounded-xl border border-dashed border-[#C5A45E]/40 text-xs text-neutral-500">
                  No live camera captures recorded for {inspectedUser.almUid} yet. Initiate a Video Verification Call above.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {inspectedUser.photoHistory.map((ph) => (
                    <div
                      key={ph.id}
                      className="rounded-xl border border-[#C5A45E]/35 bg-[#FAF6EC]/60 dark:bg-[#1B1B1B] p-2 space-y-1"
                    >
                      {ph.dataUrl ? (
                        <img src={ph.dataUrl} alt={ph.note} className="w-full h-24 object-cover rounded-lg" />
                      ) : (
                        <div className="w-full h-24 rounded-lg bg-[#EFE6CE] dark:bg-[#352F23] flex items-center justify-center text-xs font-medium">
                          Live Camera Snapshot
                        </div>
                      )}
                      <div className="text-[11px] font-medium truncate">{ph.note}</div>
                      <div className="text-[10px] font-mono-num text-neutral-500">{ph.capturedAt}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-[#C5A45E]/30 bg-[#FAF6EC] dark:bg-[#2A261E] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => handleToggleVerify(inspectedUser)}
                className="px-4 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold"
              >
                {inspectedUser.isVerified ? 'Revoke Verification' : 'Confirm & Verify Identity'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
