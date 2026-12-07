import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  FileText,
  FolderPlus,
  Lock,
  LogIn,
  MessageSquare,
  Plus,
  ThumbsDown,
  ThumbsUp,
  UserCheck,
  UserMinus,
  Vote,
  XCircle,
} from 'lucide-react';
import { computeProfitShares, SCOPE_LABELS } from '../lib/almodearFormula';
import {
  Association,
  AssociationChatMessage,
  GuideStep,
  ProjectGuide,
  ScopeLevel,
  UserProfile,
} from '../types/almodear';
import { UserBadge } from './UserBadge';

interface AssociationsViewProps {
  associations: Association[];
  currentUser: UserProfile;
  users: UserProfile[];
  isAuthenticated?: boolean;
  onRequireAuth?: (actionLabel?: string) => void;
  onCreateAssociation: (assoc: Association) => void;
  onUpdateAssociation: (assoc: Association) => void;
  onSelectUser: (uid: string) => void;
  onOpenProfitBatchDialog: (
    assocName: string,
    recipients: { almUid: string; name: string; hours: number; roleNote: string }[]
  ) => void;
}

export const AssociationsView: React.FC<AssociationsViewProps> = ({
  associations,
  currentUser,
  users,
  isAuthenticated = false,
  onRequireAuth,
  onCreateAssociation,
  onUpdateAssociation,
  onSelectUser,
  onOpenProfitBatchDialog,
}) => {
  const [selectedId, setSelectedId] = useState(associations[0]?.id || '');
  const [tab, setTab] = useState<'overview' | 'projects' | 'scopes' | 'chat'>('overview');

  const [newAssocName, setNewAssocName] = useState('');
  const [newAssocDesc, setNewAssocDesc] = useState('');

  const [newProjectTitle, setNewProjectTitle] = useState('');
  const [newFunctionName, setNewFunctionName] = useState('');

  // New Guide builder
  const [guideProjectId, setGuideProjectId] = useState('');
  const [guideFunctionName, setGuideFunctionName] = useState('');
  const [guideTitle, setGuideTitle] = useState('');
  const [stepTitle, setStepTitle] = useState('');
  const [stepDesc, setStepDesc] = useState('');
  const [stepCostUsd, setStepCostUsd] = useState(50);
  const [stepMediaUrl, setStepMediaUrl] = useState('');
  const [stepMediaType, setStepMediaType] = useState<'none' | 'image' | 'video' | 'document' | 'link'>('none');
  const [stepShopLink, setStepShopLink] = useState('');
  const [draftSteps, setDraftSteps] = useState<GuideStep[]>([]);

  // Comment / Reply state
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [executionNotes, setExecutionNotes] = useState<Record<string, string>>({});

  // Scope Leader filtering
  const [scopeLevelPick, setScopeLevelPick] = useState<ScopeLevel>('district');
  const [scopeCountry, setScopeCountry] = useState(currentUser.country);
  const [scopeCity, setScopeCity] = useState(currentUser.city);
  const [scopeDistrict, setScopeDistrict] = useState(currentUser.district);

  // Scope Open Chat + Polls
  const [chatTargetScope, setChatTargetScope] = useState<'all' | ScopeLevel>('all');
  const [chatText, setChatText] = useState('');
  const [chatMediaUrl, setChatMediaUrl] = useState('');
  const [chatMediaType, setChatMediaType] = useState<'image' | 'video' | 'document' | 'link'>('link');
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionA, setPollOptionA] = useState('');
  const [pollOptionB, setPollOptionB] = useState('');

  const assoc = associations.find((a) => a.id === selectedId) || associations[0];

  const myMembership = assoc?.members.find((m) => m.uid === currentUser.uid);
  const isLeader = assoc?.leaderUid === currentUser.uid;
  const isScopeLeader = myMembership?.role === 'scope_leader';

  const profitShares = useMemo(() => (assoc ? computeProfitShares(assoc) : []), [assoc]);

  const handleCreateAssoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireAuth?.('create an association');
      return;
    }
    if (!newAssocName.trim()) return;
    const created: Association = {
      id: `assoc-${Date.now().toString().slice(-4)}`,
      name: newAssocName.trim(),
      description: newAssocDesc.trim() || 'Cooperative Almodear Association',
      country: currentUser.country,
      city: currentUser.city,
      district: currentUser.district,
      leaderUid: currentUser.uid,
      totalProfitHours: 0,
      linkedItemNumbers: [],
      members: [
        {
          uid: currentUser.uid,
          almUid: currentUser.almUid,
          name: currentUser.name,
          avatarUrl: currentUser.avatarUrl,
          country: currentUser.country,
          city: currentUser.city,
          district: currentUser.district,
          role: 'leader',
          scope: 'city',
          status: 'approved',
          votedLeaderUid: currentUser.uid,
        },
      ],
      projects: [],
      guides: [],
      messages: [],
    };
    onCreateAssociation(created);
    setSelectedId(created.id);
    setNewAssocName('');
    setNewAssocDesc('');
  };

  // Tally votes for leader election when an association is selected
  const voteCounts: Record<string, number> = {};
  if (assoc) {
    for (const m of assoc.members.filter((x) => x.status === 'approved')) {
      if (m.votedLeaderUid) {
        voteCounts[m.votedLeaderUid] = (voteCounts[m.votedLeaderUid] || 0) + 1;
      }
    }
  }

  const handleVoteLeader = (candidateUid: string) => {
    if (!isAuthenticated) {
      onRequireAuth?.('vote for association leadership');
      return;
    }
    const updatedMembers = assoc.members.map((m) =>
      m.uid === currentUser.uid ? { ...m, votedLeaderUid: candidateUid } : m
    );
    // Recompute leader based on plurality
    const tally: Record<string, number> = {};
    for (const m of updatedMembers.filter((x) => x.status === 'approved')) {
      if (m.votedLeaderUid) tally[m.votedLeaderUid] = (tally[m.votedLeaderUid] || 0) + 1;
    }
    let topUid = assoc.leaderUid;
    let topVotes = -1;
    for (const [uid, count] of Object.entries(tally)) {
      if (count > topVotes) {
        topVotes = count;
        topUid = uid;
      }
    }
    onUpdateAssociation({
      ...assoc,
      leaderUid: topUid,
      members: updatedMembers.map((m) => ({
        ...m,
        role: m.uid === topUid ? 'leader' : m.role === 'leader' ? 'associate' : m.role,
      })),
    });
  };

  const handleRequestJoin = () => {
    if (!isAuthenticated) {
      onRequireAuth?.('request to join an association');
      return;
    }
    if (myMembership) return;
    onUpdateAssociation({
      ...assoc,
      members: [
        ...assoc.members,
        {
          uid: currentUser.uid,
          almUid: currentUser.almUid,
          name: currentUser.name,
          avatarUrl: currentUser.avatarUrl,
          country: currentUser.country,
          city: currentUser.city,
          district: currentUser.district,
          role: 'associate',
          status: 'pending',
          votedLeaderUid: null,
        },
      ],
    });
  };

  const handleLeave = () => {
    if (!isAuthenticated) {
      onRequireAuth?.('leave an association');
      return;
    }
    onUpdateAssociation({
      ...assoc,
      members: assoc.members.filter((m) => m.uid !== currentUser.uid),
    });
  };

  const handleApproveMember = (uid: string) => {
    if (!isAuthenticated) {
      onRequireAuth?.('approve association members');
      return;
    }
    onUpdateAssociation({
      ...assoc,
      members: assoc.members.map((m) =>
        m.uid === uid ? { ...m, status: 'approved' } : m
      ),
    });
  };

  const handleAddProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireAuth?.('create association projects and functions');
      return;
    }
    if (!newProjectTitle.trim()) return;
    const prj = {
      id: `prj-${Date.now().toString().slice(-4)}`,
      title: newProjectTitle.trim(),
      description: 'Association execution project',
      functions: newFunctionName.trim() ? [newFunctionName.trim()] : ['Core Execution'],
    };
    onUpdateAssociation({ ...assoc, projects: [...assoc.projects, prj] });
    setGuideProjectId(prj.id);
    setGuideFunctionName(prj.functions[0]);
    setNewProjectTitle('');
    setNewFunctionName('');
  };

  const handleAddDraftStep = () => {
    if (!isAuthenticated) {
      onRequireAuth?.('add guide steps');
      return;
    }
    if (!stepTitle.trim()) return;
    setDraftSteps((prev) => [
      ...prev,
      {
        id: `st-${Date.now()}`,
        title: stepTitle.trim(),
        description: stepDesc.trim(),
        mediaUrl: stepMediaUrl.trim(),
        mediaType: stepMediaType,
        estimatedCostUsd: Number(stepCostUsd || 0),
        shoppingLinks: stepShopLink.trim() ? [stepShopLink.trim()] : [],
      },
    ]);
    setStepTitle('');
    setStepDesc('');
    setStepMediaUrl('');
    setStepShopLink('');
  };

  const handleCreateGuide = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireAuth?.('publish a project execution guide');
      return;
    }
    const prjId = guideProjectId || assoc.projects[0]?.id;
    if (!prjId || !guideTitle.trim() || draftSteps.length === 0) return;
    const newGuide: ProjectGuide = {
      id: `gd-${Date.now().toString().slice(-4)}`,
      projectId: prjId,
      functionName: guideFunctionName || assoc.projects[0]?.functions[0] || 'Core Execution',
      title: guideTitle.trim(),
      steps: draftSteps,
      likesUids: [],
      dislikesUids: [],
      comments: [],
      status: 'pending',
      assignedMemberUids: [],
      executionReport: '',
      memberMarkedComplete: false,
      leaderConfirmed: false,
      createdByAlmUid: currentUser.almUid,
    };
    onUpdateAssociation({ ...assoc, guides: [...assoc.guides, newGuide] });
    setGuideTitle('');
    setDraftSteps([]);
  };

  const updateGuide = (guideId: string, updater: (g: ProjectGuide) => ProjectGuide) => {
    if (!isAuthenticated) {
      onRequireAuth?.('interact with or update execution guides');
      return;
    }
    onUpdateAssociation({
      ...assoc,
      guides: assoc.guides.map((g) => (g.id === guideId ? updater(g) : g)),
    });
  };

  const scopeFilteredUsers = users.filter((u) => {
    if (scopeLevelPick === 'global') return true;
    if (scopeLevelPick === 'country') return u.country === scopeCountry;
    if (scopeLevelPick === 'city') return u.country === scopeCountry && u.city === scopeCity;
    return u.country === scopeCountry && u.city === scopeCity && u.district === scopeDistrict;
  });

  const handleAssignScopeLeader = (user: UserProfile) => {
    if (!isAuthenticated) {
      onRequireAuth?.('appoint area scope leaders');
      return;
    }
    const exists = assoc.members.some((m) => m.uid === user.uid);
    const updatedMembers = exists
      ? assoc.members.map((m) =>
          m.uid === user.uid
            ? { ...m, role: 'scope_leader' as const, scope: scopeLevelPick, status: 'approved' as const }
            : m
        )
      : [
          ...assoc.members,
          {
            uid: user.uid,
            almUid: user.almUid,
            name: user.name,
            avatarUrl: user.avatarUrl,
            country: user.country,
            city: user.city,
            district: user.district,
            role: 'scope_leader' as const,
            scope: scopeLevelPick,
            status: 'approved' as const,
            votedLeaderUid: assoc.leaderUid,
          },
        ];
    onUpdateAssociation({ ...assoc, members: updatedMembers });
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireAuth?.('post in association chat or create polls');
      return;
    }
    if (!chatText.trim() && !pollQuestion.trim()) return;
    const msg: AssociationChatMessage = {
      id: `amsg-${Date.now()}`,
      senderUid: currentUser.uid,
      senderAlmUid: currentUser.almUid,
      senderName: currentUser.name,
      targetScope: chatTargetScope,
      text: chatText.trim() || pollQuestion.trim(),
      mediaUrl: chatMediaUrl.trim() || undefined,
      mediaType: chatMediaUrl.trim() ? chatMediaType : undefined,
      pollQuestion: pollQuestion.trim() || undefined,
      pollOptions: pollQuestion.trim()
        ? [
            { id: 'opt-1', label: pollOptionA.trim() || 'Approve', votesUids: [] },
            { id: 'opt-2', label: pollOptionB.trim() || 'Revise', votesUids: [] },
          ]
        : undefined,
      createdAt: new Date().toISOString().slice(11, 16),
    };
    onUpdateAssociation({ ...assoc, messages: [...assoc.messages, msg] });
    setChatText('');
    setChatMediaUrl('');
    setPollQuestion('');
    setPollOptionA('');
    setPollOptionB('');
  };

  const handlePollVote = (msgId: string, optionId: string) => {
    if (!isAuthenticated) {
      onRequireAuth?.('vote in association polls');
      return;
    }
    onUpdateAssociation({
      ...assoc,
      messages: assoc.messages.map((m) => {
        if (m.id !== msgId || !m.pollOptions) return m;
        return {
          ...m,
          pollOptions: m.pollOptions.map((opt) => ({
            ...opt,
            votesUids:
              opt.id === optionId
                ? Array.from(new Set([...opt.votesUids, currentUser.uid]))
                : opt.votesUids.filter((u) => u !== currentUser.uid),
          })),
        };
      }),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#C5A45E]/30 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Associations & Project Management</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            Elect leaders by changeable vote, manage scoped teams, share 2x leader profits, and execute step-by-step guides.
          </p>
        </div>

        {associations.length > 0 && assoc && (
          <select
            value={assoc.id}
            onChange={(e) => setSelectedId(e.target.value)}
            className="h-10 px-3 rounded-lg border border-[#C5A45E]/50 bg-[#FAF6EC] dark:bg-[#2A261E] text-sm font-semibold"
          >
            {associations.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Create New Association or Guest Sign-In Gate */}
      {isAuthenticated ? (
        <form
          onSubmit={handleCreateAssoc}
          className="rounded-2xl border border-[#C5A45E]/35 bg-[#FAF6EC] dark:bg-[#2A261E] p-4 grid grid-cols-1 md:grid-cols-3 gap-3 items-center"
        >
          <input
            type="text"
            value={newAssocName}
            onChange={(e) => setNewAssocName(e.target.value)}
            placeholder="New Association Name"
            className="h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
          />
          <input
            type="text"
            value={newAssocDesc}
            onChange={(e) => setNewAssocDesc(e.target.value)}
            placeholder="Mission & area description"
            className="h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
          />
          <button
            type="submit"
            className="h-10 px-4 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#846526]"
          >
            <Plus className="w-4 h-4" /> Create Association
          </button>
        </form>
      ) : (
        <div className="rounded-2xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs">
            <Lock className="w-4 h-4 text-[#9E7B32] shrink-0" />
            <span>
              <strong>View-Only Guest Mode:</strong> Browse associations, profit breakdowns, guides, and scope chat. Sign in with Google to join, vote, create projects, or post.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onRequireAuth?.('participate in associations')}
            className="h-9 px-3.5 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#846526] shrink-0"
          >
            <LogIn className="w-3.5 h-3.5" /> Sign in with Google
          </button>
        </div>
      )}

      {!assoc ? (
        <div className="p-8 rounded-2xl border border-dashed border-[#C5A45E]/45 text-center text-sm text-neutral-500">
          No associations created yet. Create the first association above to manage members, votes, projects, and profit sharing.
        </div>
      ) : (
        <>

      {/* Association Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] gap-1">
          {(
            [
              { id: 'overview', label: 'Members, Vote & Profit Share' },
              { id: 'projects', label: 'Projects, Functions & Guides' },
              { id: 'scopes', label: 'Area Scope Leaders' },
              { id: 'chat', label: 'Scope Open Chat & Polls' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === t.id ? 'bg-[#9E7B32] text-white' : 'text-black dark:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {!myMembership ? (
            <button
              type="button"
              onClick={handleRequestJoin}
              className="px-4 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold"
            >
              Request to Join
            </button>
          ) : (
            <button
              type="button"
              onClick={handleLeave}
              className="px-3.5 py-2 rounded-lg border border-red-500/40 text-red-600 dark:text-red-400 text-xs font-semibold inline-flex items-center gap-1"
            >
              <UserMinus className="w-3.5 h-3.5" /> Leave Association
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: Overview, Voting & Profit Batch */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Members & Democratic Leader Vote</h3>
              <span className="text-xs text-neutral-600 dark:text-neutral-300">
                1 changeable vote per member
              </span>
            </div>
            <div className="space-y-2.5">
              {assoc.members.map((m) => (
                <div
                  key={m.uid}
                  className="p-3 rounded-xl border border-[#C5A45E]/30 bg-[#FAF6EC]/60 dark:bg-[#2A261E]/60 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <UserBadge
                      uid={m.uid}
                      almUid={m.almUid}
                      name={m.name}
                      avatarUrl={m.avatarUrl}
                      subtitle={`${m.role.replace('_', ' ')}${m.scope ? ` (${m.scope})` : ''} · ${m.status}`}
                      onSelectUser={onSelectUser}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono-num">Votes: {voteCounts[m.uid] || 0}</span>
                    {m.status === 'pending' && isLeader && (
                      <button
                        type="button"
                        onClick={() => handleApproveMember(m.uid)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <UserCheck className="w-3.5 h-3.5" /> Approve
                      </button>
                    )}
                    {m.status === 'approved' && myMembership?.status === 'approved' && (
                      <button
                        type="button"
                        onClick={() => handleVoteLeader(m.uid)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border ${
                          myMembership.votedLeaderUid === m.uid
                            ? 'bg-[#9E7B32] text-white border-[#9E7B32]'
                            : 'border-[#C5A45E]/45'
                        }`}
                      >
                        <Vote className="w-3.5 h-3.5" />{' '}
                        {myMembership.votedLeaderUid === m.uid ? 'Voted' : 'Vote Leader'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold inline-flex items-center gap-1.5">
                  <Coins className="w-4 h-4 text-[#9E7B32]" /> Profit Sharing (Leaders = 2x Share)
                </h3>
                <p className="text-xs text-neutral-600 dark:text-neutral-300">
                  Linked Items: {assoc.linkedItemNumbers.join(', ') || 'None'} · Total Pool:{' '}
                  <strong>{assoc.totalProfitHours} hrs</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onOpenProfitBatchDialog(
                    `${assoc.name} Profit Distribution`,
                    profitShares.map((s) => ({
                      almUid: s.almUid,
                      name: s.name,
                      hours: s.payoutHours,
                      roleNote: `${s.role} (${s.weight}x · ${s.sharePercent}%)`,
                    }))
                  )
                }
                className="px-3.5 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold hover:bg-[#846526]"
              >
                Open Saved Batch Dialog
              </button>
            </div>

            <div className="space-y-2">
              {profitShares.map((s) => (
                <div
                  key={s.almUid}
                  className="p-3 rounded-xl border border-[#C5A45E]/30 bg-[#FAF6EC]/60 dark:bg-[#2A261E]/60 flex items-center justify-between text-xs tabular-nums"
                >
                  <div>
                    <div className="font-semibold">
                      {s.name} ({s.almUid})
                    </div>
                    <div className="text-neutral-600 dark:text-neutral-300">
                      {s.role.replace('_', ' ')} · Weight {s.weight}x
                    </div>
                  </div>
                  <div className="text-right font-mono-num">
                    <div className="font-semibold">{s.payoutHours} hrs</div>
                    <div className="text-neutral-600 dark:text-neutral-300">{s.sharePercent}%</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Projects -> Functions -> Step-by-Step Guides */}
      {tab === 'projects' && (
        <div className="space-y-6">
          {isAuthenticated && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleAddProject}
              className="rounded-2xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] p-5 space-y-3"
            >
              <h3 className="text-sm font-semibold inline-flex items-center gap-1.5">
                <FolderPlus className="w-4 h-4 text-[#9E7B32]" /> Create Project & Function
              </h3>
              <input
                type="text"
                value={newProjectTitle}
                onChange={(e) => setNewProjectTitle(e.target.value)}
                placeholder="Project Title"
                className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
              />
              <input
                type="text"
                value={newFunctionName}
                onChange={(e) => setNewFunctionName(e.target.value)}
                placeholder="Function Name (e.g. Solar Array Sizing)"
                className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold"
              >
                Add Project & Function
              </button>
            </form>

            {/* Step-by-step Guide Builder */}
            <form
              onSubmit={handleCreateGuide}
              className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 space-y-3"
            >
              <h3 className="text-sm font-semibold inline-flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-[#9E7B32]" /> Build Step-by-Step Execution Guide
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={guideProjectId || assoc.projects[0]?.id || ''}
                  onChange={(e) => setGuideProjectId(e.target.value)}
                  className="h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
                >
                  {assoc.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={guideFunctionName}
                  onChange={(e) => setGuideFunctionName(e.target.value)}
                  placeholder="Function name"
                  className="h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
                />
              </div>
              <input
                type="text"
                value={guideTitle}
                onChange={(e) => setGuideTitle(e.target.value)}
                placeholder="Guide Title"
                className="w-full h-9 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
              />

              <div className="p-3 rounded-xl border border-[#C5A45E]/30 bg-[#FAF6EC]/60 dark:bg-[#2A261E]/60 space-y-2">
                <div className="text-xs font-semibold">Add Step ({draftSteps.length} added)</div>
                <input
                  type="text"
                  value={stepTitle}
                  onChange={(e) => setStepTitle(e.target.value)}
                  placeholder="Step title"
                  className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
                />
                <input
                  type="text"
                  value={stepDesc}
                  onChange={(e) => setStepDesc(e.target.value)}
                  placeholder="Step instructions"
                  className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={0}
                    value={stepCostUsd}
                    onChange={(e) => setStepCostUsd(Number(e.target.value))}
                    placeholder="Est USD"
                    className="h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs font-mono-num"
                  />
                  <select
                    value={stepMediaType}
                    onChange={(e) =>
                      setStepMediaType(
                        e.target.value as 'none' | 'image' | 'video' | 'document' | 'link'
                      )
                    }
                    className="h-9 px-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
                  >
                    <option value="none">No Media</option>
                    <option value="image">Image</option>
                    <option value="video">Video</option>
                    <option value="document">Document</option>
                    <option value="link">Link</option>
                  </select>
                  <input
                    type="url"
                    value={stepMediaUrl}
                    onChange={(e) => setStepMediaUrl(e.target.value)}
                    placeholder="Media / Doc URL"
                    className="h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={stepShopLink}
                    onChange={(e) => setStepShopLink(e.target.value)}
                    placeholder="Shopping link (optional)"
                    className="flex-1 h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddDraftStep}
                    className="px-3 h-9 rounded-lg border border-[#9E7B32] text-[#8A6924] dark:text-[#E7C87E] text-xs font-semibold"
                  >
                    + Step
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="w-full h-9 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold"
              >
                Publish Guide (Total Est: $
                {draftSteps.reduce((acc, s) => acc + s.estimatedCostUsd, 0)})
              </button>
            </form>
          </div>
          )}

          {/* Guides List */}
          <div className="space-y-4">
            {assoc.guides.map((guide) => {
              const totalCost = guide.steps.reduce((acc, s) => acc + s.estimatedCostUsd, 0);
              const isAssigned = guide.assignedMemberUids.includes(currentUser.uid);

              return (
                <div
                  key={guide.id}
                  className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-mono-num text-[#8A6924] dark:text-[#E7C87E] font-semibold">
                        Function: {guide.functionName} · Status: {guide.status} · Total Cost: $
                        {totalCost}
                      </div>
                      <h4 className="text-base font-semibold">{guide.title}</h4>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateGuide(guide.id, (g) => ({
                            ...g,
                            likesUids: Array.from(new Set([...g.likesUids, currentUser.uid])),
                            dislikesUids: g.dislikesUids.filter((u) => u !== currentUser.uid),
                          }))
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-[#C5A45E]/35 text-xs inline-flex items-center gap-1"
                      >
                        <ThumbsUp className="w-3.5 h-3.5" /> {guide.likesUids.length}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateGuide(guide.id, (g) => ({
                            ...g,
                            dislikesUids: Array.from(new Set([...g.dislikesUids, currentUser.uid])),
                            likesUids: g.likesUids.filter((u) => u !== currentUser.uid),
                          }))
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-[#C5A45E]/35 text-xs inline-flex items-center gap-1"
                      >
                        <ThumbsDown className="w-3.5 h-3.5" /> {guide.dislikesUids.length}
                      </button>
                    </div>
                  </div>

                  {/* Steps */}
                  <div className="space-y-2">
                    {guide.steps.map((st, idx) => (
                      <div
                        key={st.id}
                        className="p-3 rounded-xl border border-[#C5A45E]/25 bg-[#FAF6EC]/60 dark:bg-[#2A261E]/60 text-xs space-y-1"
                      >
                        <div className="flex justify-between font-semibold">
                          <span>
                            Step {idx + 1}: {st.title}
                          </span>
                          <span className="font-mono-num">${st.estimatedCostUsd}</span>
                        </div>
                        <p className="text-neutral-600 dark:text-neutral-300">{st.description}</p>
                        {st.shoppingLinks.length > 0 && (
                          <div className="text-[11px] text-[#8A6924] dark:text-[#E7C87E] truncate">
                            Shopping: {st.shoppingLinks.join(', ')}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Leader Controls & Execution */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {isLeader && guide.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            updateGuide(guide.id, (g) => ({ ...g, status: 'approved' }))
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Leader Approve
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateGuide(guide.id, (g) => ({ ...g, status: 'rejected' }))
                          }
                          className="px-3 py-1.5 rounded-lg border border-red-500/40 text-red-600 dark:text-red-400 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </>
                    )}

                    {isLeader && (
                      <select
                        value=""
                        onChange={(e) => {
                          if (!e.target.value) return;
                          const targetUid = e.target.value;
                          updateGuide(guide.id, (g) => ({
                            ...g,
                            assignedMemberUids: Array.from(
                              new Set([...g.assignedMemberUids, targetUid])
                            ),
                          }));
                        }}
                        className="h-8 px-2.5 rounded-lg border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] text-xs"
                      >
                        <option value="">Assign Associate / Scope Leader...</option>
                        {assoc.members
                          .filter((m) => m.status === 'approved')
                          .map((m) => (
                            <option key={m.uid} value={m.uid}>
                              {m.name} ({m.role})
                            </option>
                          ))}
                      </select>
                    )}

                    {(isAssigned || isScopeLeader) && !guide.memberMarkedComplete && (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={executionNotes[guide.id] || ''}
                          onChange={(e) =>
                            setExecutionNotes((p) => ({ ...p, [guide.id]: e.target.value }))
                          }
                          placeholder="Execution status report..."
                          className="h-8 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateGuide(guide.id, (g) => ({
                              ...g,
                              executionReport: executionNotes[guide.id] || 'Completed as specified',
                              memberMarkedComplete: true,
                            }))
                          }
                          className="px-3 h-8 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold"
                        >
                          Mark Complete
                        </button>
                      </div>
                    )}

                    {isLeader && guide.memberMarkedComplete && !guide.leaderConfirmed && (
                      <button
                        type="button"
                        onClick={() =>
                          updateGuide(guide.id, (g) => ({
                            ...g,
                            leaderConfirmed: true,
                            status: 'completed',
                          }))
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold"
                      >
                        Leader Confirm Completion
                      </button>
                    )}
                  </div>

                  {/* Comments */}
                  <div className="border-t border-[#C5A45E]/20 pt-3 space-y-2">
                    {guide.comments.map((cm) => (
                      <div key={cm.id} className="text-xs">
                        <strong>{cm.authorName}</strong> ({cm.authorAlmUid}): {cm.text}
                      </div>
                    ))}
                    {isAuthenticated ? (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={commentInputs[guide.id] || ''}
                        onChange={(e) =>
                          setCommentInputs((p) => ({ ...p, [guide.id]: e.target.value }))
                        }
                        placeholder="Comment or reply on guide..."
                        className="flex-1 h-8 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const txt = (commentInputs[guide.id] || '').trim();
                          if (!txt) return;
                          updateGuide(guide.id, (g) => ({
                            ...g,
                            comments: [
                              ...g.comments,
                              {
                                id: `cm-${Date.now()}`,
                                authorAlmUid: currentUser.almUid,
                                authorName: currentUser.name,
                                text: txt,
                                createdAt: new Date().toISOString().slice(11, 16),
                              },
                            ],
                          }));
                          setCommentInputs((p) => ({ ...p, [guide.id]: '' }));
                        }}
                        className="px-3 h-8 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold"
                      >
                        Reply
                      </button>
                    </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onRequireAuth?.('comment on association guides')}
                        className="text-[11px] font-semibold text-[#8A6924] dark:text-[#E7C87E] hover:underline inline-flex items-center gap-1"
                      >
                        <LogIn className="w-3 h-3" /> Sign in with Google to comment or vote on guides
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: Scope Leaders filtered by Country / City / District */}
      {tab === 'scopes' && (
        <div className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 space-y-4">
          <h3 className="text-base font-semibold">Appoint Area Scope Leaders</h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select
              value={scopeLevelPick}
              onChange={(e) => setScopeLevelPick(e.target.value as ScopeLevel)}
              className="h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
            >
              <option value="district">District Scope</option>
              <option value="city">City Scope</option>
              <option value="country">Country Scope</option>
              <option value="global">Global Scope</option>
            </select>
            <input
              type="text"
              value={scopeCountry}
              onChange={(e) => setScopeCountry(e.target.value)}
              placeholder="Country"
              className="h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
            />
            <input
              type="text"
              value={scopeCity}
              onChange={(e) => setScopeCity(e.target.value)}
              placeholder="City"
              className="h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
            />
            <input
              type="text"
              value={scopeDistrict}
              onChange={(e) => setScopeDistrict(e.target.value)}
              placeholder="District"
              className="h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {scopeFilteredUsers.map((u) => (
              <div
                key={u.uid}
                className="p-3 rounded-xl border border-[#C5A45E]/30 bg-[#FAF6EC]/60 dark:bg-[#2A261E]/60 flex items-center justify-between gap-2"
              >
                <UserBadge
                  uid={u.uid}
                  almUid={u.almUid}
                  name={u.name}
                  avatarUrl={u.avatarUrl}
                  subtitle={`${u.district}, ${u.city}, ${u.country}`}
                  onSelectUser={onSelectUser}
                />
                {isLeader && (
                  <button
                    type="button"
                    onClick={() => handleAssignScopeLeader(u)}
                    className="px-3 py-1.5 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold shrink-0"
                  >
                    Set {SCOPE_LABELS[scopeLevelPick]} Leader
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: Scope Open Chat & Polls */}
      {tab === 'chat' && (
        <div className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold inline-flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-[#9E7B32]" /> Scope Open Chat & Polls
            </h3>
            <select
              value={chatTargetScope}
              onChange={(e) => setChatTargetScope(e.target.value as 'all' | ScopeLevel)}
              className="h-9 px-3 rounded-lg border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] text-xs font-medium"
            >
              <option value="all">Audience: All Association Members</option>
              <option value="district">Scope: District Members</option>
              <option value="city">Scope: City Members</option>
              <option value="country">Scope: Country Members</option>
              <option value="global">Scope: Global Members</option>
            </select>
          </div>

          <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {assoc.messages.map((m) => (
              <div
                key={m.id}
                className="p-3.5 rounded-xl border border-[#C5A45E]/30 bg-[#FAF6EC]/60 dark:bg-[#2A261E]/60 space-y-2"
              >
                <div className="flex justify-between text-xs">
                  <span className="font-semibold">
                    {m.senderName} ({m.senderAlmUid}) · Target: {m.targetScope}
                  </span>
                  <span className="font-mono-num text-neutral-500">{m.createdAt}</span>
                </div>
                <p className="text-sm">{m.text}</p>
                {m.mediaUrl && (
                  <a
                    href={m.mediaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs underline text-[#8A6924] dark:text-[#E7C87E]"
                  >
                    Attachment ({m.mediaType}): {m.mediaUrl}
                  </a>
                )}
                {m.pollQuestion && m.pollOptions && (
                  <div className="p-3 rounded-lg border border-[#C5A45E]/35 bg-white dark:bg-[#1B1B1B] space-y-2">
                    <div className="text-xs font-semibold">Poll: {m.pollQuestion}</div>
                    <div className="flex flex-wrap gap-2">
                      {m.pollOptions.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handlePollVote(m.id, opt.id)}
                          className="px-3 py-1.5 rounded-lg border border-[#9E7B32]/50 text-xs font-medium hover:bg-[#9E7B32] hover:text-white transition-colors"
                        >
                          {opt.label} ({opt.votesUids.length})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {isAuthenticated ? (
          <form onSubmit={handleSendChat} className="space-y-2.5 pt-2 border-t border-[#C5A45E]/25">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Broadcast message to scope..."
                className="md:col-span-2 h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
              />
              <div className="flex gap-2">
                <select
                  value={chatMediaType}
                  onChange={(e) =>
                    setChatMediaType(e.target.value as 'image' | 'video' | 'document' | 'link')
                  }
                  className="h-10 px-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
                >
                  <option value="link">Link</option>
                  <option value="image">Image</option>
                  <option value="video">Video</option>
                  <option value="document">Document</option>
                </select>
                <input
                  type="url"
                  value={chatMediaUrl}
                  onChange={(e) => setChatMediaUrl(e.target.value)}
                  placeholder="Optional URL"
                  className="flex-1 h-10 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
              <input
                type="text"
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                placeholder="Optional Poll Question"
                className="md:col-span-2 h-9 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
              />
              <input
                type="text"
                value={pollOptionA}
                onChange={(e) => setPollOptionA(e.target.value)}
                placeholder="Option 1"
                className="h-9 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={pollOptionB}
                  onChange={(e) => setPollOptionB(e.target.value)}
                  placeholder="Option 2"
                  className="flex-1 h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
                />
                <button
                  type="submit"
                  className="px-4 h-9 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold shrink-0"
                >
                  Post
                </button>
              </div>
            </div>
          </form>
          ) : (
            <div className="pt-3 border-t border-[#C5A45E]/25 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-neutral-600 dark:text-neutral-300 inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#9E7B32]" />
                Sign in with Google to broadcast in scope chat, create polls, or cast votes.
              </span>
              <button
                type="button"
                onClick={() => onRequireAuth?.('participate in association chat and polls')}
                className="px-3.5 h-8 rounded-lg bg-[#9E7B32] text-white font-semibold inline-flex items-center gap-1.5"
              >
                <LogIn className="w-3.5 h-3.5" /> Sign in with Google
              </button>
            </div>
          )}
        </div>
      )}
        </>
      )}
    </div>
  );
};
