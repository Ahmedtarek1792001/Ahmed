import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  Ban,
  Check,
  Cloud,
  Copy,
  Eye,
  KeyRound,
  Link2,
  Loader2,
  LogIn,
  LogOut,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  ShieldBan,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { Language } from '../types/fleet';
import { getTranslation } from '../i18n/translations';
import {
  BlockedUser,
  JoinRequest,
  VisitorPassRecord,
  WorkspaceInfo,
  WorkspaceMember,
} from '../lib/fleetFirestore';
import { isFleetOwner } from '../lib/owner';
import {
  generateVisitorPassword,
  generateVisitorUsername,
  VisitorDurationPreset,
} from '../lib/visitorAuth';
import { copyTextToClipboard } from '../lib/whatsappSummary';
import { getUserDisplayName, getUserEmail, getUserUid } from '../lib/userProfile';

interface CloudSyncModalProps {
  isOpen: boolean;
  lang: Language;
  user: User | null;
  authReady?: boolean;
  activeWorkspace: WorkspaceInfo | null;
  workspaces: WorkspaceInfo[];
  joinRequests: JoinRequest[];
  blockedUsers: BlockedUser[];
  workspaceMembers: WorkspaceMember[];
  isSyncing: boolean;
  onClose: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onSwitchWorkspace: (wsId: string) => void;
  onRenameWorkspace: (name: string) => void;
  onToggleInvitesPaused: (paused: boolean) => void;
  onAddTeamMemberUid: (memberUid: string) => void;
  onRemoveTeamMemberUid: (memberUid: string) => void;
  onApproveJoinRequest: (req: JoinRequest) => void;
  onRejectJoinRequest: (req: JoinRequest) => void;
  onUnblockUser: (blockedUid: string) => void;
  onJoinByCodeOrLink: (codeOrLink: string) => void;
  onCopyInviteLink: (url: string) => void;
  onCopyUid: (uid: string) => void;
  onPreviewLogin?: () => void;
  visitorPasses?: VisitorPassRecord[];
  onCreateVisitorPass?: (input: {
    username: string;
    password: string;
    label: string;
    durationPreset: VisitorDurationPreset;
  }) => Promise<VisitorPassRecord | null>;
  onRevokeVisitorPass?: (pass: VisitorPassRecord) => Promise<void>;
  onDeleteVisitorPass?: (pass: VisitorPassRecord) => Promise<void>;
  onCopyVisitorCredentials?: (text: string) => void;
}

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({
  isOpen,
  lang,
  user,
  authReady = true,
  activeWorkspace,
  workspaces,
  joinRequests,
  blockedUsers,
  workspaceMembers,
  isSyncing,
  onClose,
  onSignIn,
  onSignOut,
  onSwitchWorkspace,
  onRenameWorkspace,
  onToggleInvitesPaused,
  onAddTeamMemberUid,
  onRemoveTeamMemberUid,
  onApproveJoinRequest,
  onRejectJoinRequest,
  onUnblockUser,
  onJoinByCodeOrLink,
  onCopyInviteLink,
  onCopyUid,
  onPreviewLogin,
  visitorPasses = [],
  onCreateVisitorPass,
  onRevokeVisitorPass,
  onDeleteVisitorPass,
  onCopyVisitorCredentials,
}) => {
  const t = (k: Parameters<typeof getTranslation>[1]) => getTranslation(lang, k);
  const [newMemberUid, setNewMemberUid] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [wsNameDraft, setWsNameDraft] = useState('');
  const [editingName, setEditingName] = useState(false);

  const [visitorUsername, setVisitorUsername] = useState(() =>
    generateVisitorUsername()
  );
  const [visitorPassword, setVisitorPassword] = useState(() =>
    generateVisitorPassword()
  );
  const [visitorLabel, setVisitorLabel] = useState('');
  const [visitorDuration, setVisitorDuration] =
    useState<VisitorDurationPreset>('24h');
  const [isCreatingVisitor, setIsCreatingVisitor] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [issuedVisitorCreds, setIssuedVisitorCreds] = useState<{
    username: string;
    password: string;
    label: string;
    expiresAtMs: number;
  } | null>(null);

  const handleQuickCopy = async (key: string, value: string) => {
    const ok = await copyTextToClipboard(value);
    if (ok) {
      setCopiedField(key);
      window.setTimeout(() => {
        setCopiedField((curr) => (curr === key ? null : curr));
      }, 1800);
    }
  };

  if (!isOpen) return null;

  const isOwner = isFleetOwner(user, activeWorkspace);
  const currentUserDisplayName = getUserDisplayName(user, t('userFallbackName'));
  const currentUserEmail = getUserEmail(user);
  const currentUserUid = getUserUid(user);

  const publicSiteUrl = window.location.origin.includes('ais-dev-')
    ? window.location.origin.replace('ais-dev-', 'ais-pre-')
    : window.location.origin;

  const formatExpiry = (ms: number) =>
    new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', {
      timeZone: 'Africa/Cairo',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));

  const handleGenerateVisitorPass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateVisitorPass || isCreatingVisitor) return;
    setIsCreatingVisitor(true);
    try {
      const created = await onCreateVisitorPass({
        username: visitorUsername,
        password: visitorPassword,
        label: visitorLabel,
        durationPreset: visitorDuration,
      });
      if (created) {
        setIssuedVisitorCreds({
          username: created.username,
          password: visitorPassword.trim(),
          label: created.label,
          expiresAtMs: created.expiresAtMs,
        });
        setVisitorUsername(generateVisitorUsername());
        setVisitorPassword(generateVisitorPassword());
        setVisitorLabel('');
      }
    } finally {
      setIsCreatingVisitor(false);
    }
  };

  const buildVisitorShareText = (creds: {
    username: string;
    password: string;
    expiresAtMs: number;
  }) => {
    const exp = formatExpiry(creds.expiresAtMs);
    if (lang === 'ar') {
      return `دعوة زيارة لمشاهدة نظام إدارة الحركة والنقل:\nالرابط: ${publicSiteUrl}\nاسم المستخدم: ${creds.username}\nكلمة المرور: ${creds.password}\nصالح حتى: ${exp}`;
    }
    return `Visitor Tour Access — Fleet & Dispatch Ops:\nLink: ${publicSiteUrl}\nUsername: ${creds.username}\nPassword: ${creds.password}\nValid until: ${exp}`;
  };

  const buildInviteUrl = () => {
    if (!activeWorkspace) return '';
    const origin = window.location.origin.includes('ais-dev-')
      ? window.location.origin.replace('ais-dev-', 'ais-pre-')
      : window.location.origin;
    const params = new URLSearchParams({
      join: activeWorkspace.id,
      owner: activeWorkspace.ownerId,
    });
    return `${origin}/?${params.toString()}`;
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newMemberUid.trim();
    if (!cleaned) return;
    onAddTeamMemberUid(cleaned);
    setNewMemberUid('');
  };

  const inviteUrl = buildInviteUrl();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloud-sync-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-lg dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Cloud className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <h3
              id="cloud-sync-title"
              className="text-base font-bold text-slate-900 dark:text-slate-100"
            >
              {t('cloudSyncTitle')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label={t('cancel')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!authReady ? (
          <div className="mt-5 flex items-center justify-center gap-2.5 py-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <Loader2 className="h-4 w-4 animate-spin text-blue-600 dark:text-blue-400" />
            <span>{t('checkingAccess')}</span>
          </div>
        ) : !user ? (
          <div className="mt-5 space-y-4">
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {t('cloudSyncLoggedOutDesc')}
            </p>
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
            >
              <LogIn className="h-4 w-4" />
              <span>{t('signInGoogle')}</span>
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {/* Signed-in account summary */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/50">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                    {currentUserDisplayName}
                  </div>
                  {currentUserEmail && (
                    <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {currentUserEmail}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{t('signOut')}</span>
                </button>
              </div>

              {currentUserUid && (
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200/80 pt-3 dark:border-slate-700">
                  <div className="min-w-0 text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-semibold">{t('myUserId')}: </span>
                    <span className="font-mono text-slate-800 dark:text-slate-200">{currentUserUid}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCopyUid(currentUserUid)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <Copy className="h-3 w-3" />
                    <span>{t('copy')}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Active Workspace Selection & Rename */}
            {activeWorkspace && (
              <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t('activeWorkspace')}
                  </span>
                  {isSyncing && (
                    <span className="text-xs text-blue-600 dark:text-blue-400">
                      {t('syncingNow')}
                    </span>
                  )}
                </div>

                {workspaces.length > 1 && (
                  <select
                    value={activeWorkspace.id}
                    onChange={(e) => onSwitchWorkspace(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-100"
                  >
                    {workspaces.map((ws) => (
                      <option key={ws.id} value={ws.id}>
                        {ws.name} (
                        {ws.ownerId === currentUserUid ? t('ownerRole') : t('sharedRole')}
                        )
                      </option>
                    ))}
                  </select>
                )}

                {isOwner && (
                  <div>
                    {editingName ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={wsNameDraft}
                          onChange={(e) => setWsNameDraft(e.target.value)}
                          className="flex-1 rounded-lg border border-blue-400 bg-white px-3 py-1.5 text-sm dark:border-blue-500 dark:bg-slate-950 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (wsNameDraft.trim()) {
                              onRenameWorkspace(wsNameDraft.trim());
                            }
                            setEditingName(false);
                          }}
                          className="rounded-lg bg-blue-600 p-2 text-white hover:bg-blue-700"
                          aria-label={t('save')}
                        >
                          <Check className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {activeWorkspace.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setWsNameDraft(activeWorkspace.name);
                            setEditingName(true);
                          }}
                          className="text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                        >
                          {t('edit')}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Supervisor Invite Link */}
            {activeWorkspace && isOwner && (
              <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4 dark:border-blue-800/70 dark:bg-blue-950/30">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                  <Link2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <span>{t('inviteLinkTitle')}</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {t('inviteLinkHint')}
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={inviteUrl}
                    dir="ltr"
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-200"
                  />
                  <button
                    type="button"
                    onClick={() => onCopyInviteLink(inviteUrl)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{t('copyInviteLink')}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-blue-200/70 pt-2.5 text-xs dark:border-blue-800/60">
                  <div className="min-w-0 text-slate-600 dark:text-slate-300">
                    <span className="font-semibold">{t('workspaceCodeLabel')}: </span>
                    <span className="font-mono text-slate-900 dark:text-slate-100">
                      {activeWorkspace.id}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCopyInviteLink(activeWorkspace.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <Copy className="h-3 w-3" />
                    <span>{t('copy')}</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-blue-200/70 pt-2.5 text-xs dark:border-blue-800/60">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {t('invitesPauseToggleLabel')}:
                    </span>
                    <span
                      className={`font-semibold ${
                        activeWorkspace.invitesPaused
                          ? 'text-rose-700 dark:text-rose-300'
                          : 'text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {activeWorkspace.invitesPaused
                        ? t('invitesPausedBadge')
                        : t('invitesActiveBadge')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onToggleInvitesPaused(!activeWorkspace.invitesPaused)
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      activeWorkspace.invitesPaused
                        ? 'border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-50 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-slate-800'
                        : 'border-rose-300 bg-white text-rose-700 hover:bg-rose-50 dark:border-rose-700 dark:bg-slate-900 dark:text-rose-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {activeWorkspace.invitesPaused ? (
                      <PlayCircle className="h-3.5 w-3.5" />
                    ) : (
                      <PauseCircle className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {activeWorkspace.invitesPaused
                        ? t('resumeInvitesBtn')
                        : t('pauseInvitesBtn')}
                    </span>
                  </button>
                </div>

                {onPreviewLogin && (
                  <div className="border-t border-blue-200/70 pt-2.5 dark:border-blue-800/60">
                    <button
                      type="button"
                      onClick={onPreviewLogin}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-blue-200 bg-white px-3.5 py-2 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-50 dark:border-blue-800/70 dark:bg-slate-900 dark:text-blue-300 dark:hover:bg-slate-800"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>{t('previewLoginScreen')}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Join Fleet by Code or Link (only shown if no active workspace) */}
            {!activeWorkspace && (
              <div className="space-y-2.5 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {t('joinByCodeTitle')}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('joinByCodeHint')}</p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!joinCodeInput.trim()) return;
                    onJoinByCodeOrLink(joinCodeInput.trim());
                    setJoinCodeInput('');
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    dir="ltr"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value)}
                    placeholder={t('joinByCodePlaceholder')}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 whitespace-nowrap shrink-0"
                  >
                    {t('sendJoinRequest')}
                  </button>
                </form>
              </div>
            )}

            {/* Pending Join Requests */}
            {activeWorkspace && isOwner && joinRequests.length > 0 && (
              <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/50 p-4 dark:border-amber-800/70 dark:bg-amber-950/30">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
                  <UserCheck className="h-4 w-4 text-amber-700 dark:text-amber-400" />
                  <span>
                    {t('pendingJoinRequests')} ({joinRequests.length})
                  </span>
                </div>
                <div className="divide-y divide-amber-200/60 rounded-lg border border-amber-200 bg-white dark:divide-amber-900/50 dark:border-amber-800/60 dark:bg-slate-900">
                  {joinRequests.map((req) => (
                    <div
                      key={req.uid}
                      className="flex items-center justify-between gap-3 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                          {getUserDisplayName(req, req?.uid || t('userFallbackName'))}
                        </div>
                        {req?.email && (
                          <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {req.email}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onApproveJoinRequest(req)}
                          className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
                        >
                          {t('approve')}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRejectJoinRequest(req)}
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
                        >
                          {t('reject')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Team Multi-Account Sharing */}
            {activeWorkspace && isOwner && (
              <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <Users className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                  <span>{t('teamDispatchersTitle')}</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {t('teamDispatchersHint')}
                </p>

                <form onSubmit={handleAddMember} className="flex gap-2">
                  <input
                    type="text"
                    value={newMemberUid}
                    onChange={(e) => setNewMemberUid(e.target.value)}
                    placeholder={t('pasteDispatcherUid')}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t('addMember')}</span>
                  </button>
                </form>

                <div className="divide-y divide-slate-100 rounded-lg border border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                  {activeWorkspace.authorizedUids.map((uidItem) => {
                    const isMeOwner = uidItem === activeWorkspace.ownerId;
                    const memberProfile = workspaceMembers.find(
                      (m) => m.uid === uidItem
                    );
                    const isSelf = Boolean(currentUserUid && uidItem === currentUserUid);
                    const rawDisplayName =
                      memberProfile?.displayName?.trim() ||
                      (isSelf ? user?.displayName?.trim() || '' : '');
                    const email =
                      memberProfile?.email?.trim() ||
                      (isSelf ? currentUserEmail : '');
                    const hasProfile = Boolean(rawDisplayName || email || isSelf);
                    const displayName =
                      rawDisplayName ||
                      email ||
                      (isSelf ? t('userFallbackName') : '');

                    return (
                      <div
                        key={uidItem}
                        className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          {hasProfile ? (
                            <>
                              <div className="truncate font-bold text-slate-900 dark:text-slate-100">
                                {displayName}
                              </div>
                              {email && rawDisplayName && (
                                <div
                                  className="truncate text-slate-500 dark:text-slate-400"
                                  dir="ltr"
                                >
                                  {email}
                                </div>
                              )}
                            </>
                          ) : (
                            <>
                              <div className="truncate font-medium text-slate-600 dark:text-slate-300">
                                {t('memberProfilePending')}
                              </div>
                              <div
                                className="truncate font-mono text-[11px] text-slate-400 dark:text-slate-500"
                                dir="ltr"
                              >
                                {uidItem}
                              </div>
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                              isMeOwner
                                ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {isMeOwner ? t('ownerRole') : t('sharedRole')}
                          </span>
                          {!isMeOwner && (
                            <button
                              type="button"
                              onClick={() => onRemoveTeamMemberUid(uidItem)}
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                              title={t('removeMemberLabel')}
                              aria-label={t('removeMemberLabel')}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Blocked Join Request Accounts */}
            {activeWorkspace && isOwner && blockedUsers.length > 0 && (
              <div className="space-y-3 rounded-xl border border-rose-200 bg-rose-50/40 p-4 dark:border-rose-800/70 dark:bg-rose-950/25">
                <div className="flex items-center gap-2 text-xs font-bold text-rose-900 dark:text-rose-200">
                  <ShieldBan className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                  <span>
                    {t('blockedUsersTitle')} ({blockedUsers.length})
                  </span>
                </div>
                <div className="divide-y divide-rose-200/60 rounded-lg border border-rose-200 bg-white dark:divide-rose-900/50 dark:border-rose-800/60 dark:bg-slate-900">
                  {blockedUsers.map((blk) => (
                    <div
                      key={blk.uid}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-bold text-slate-900 dark:text-slate-100">
                          {getUserDisplayName(blk, blk?.uid || t('userFallbackName'))}
                        </div>
                        {blk?.email && (
                          <div className="truncate text-slate-500 dark:text-slate-400">
                            {blk.email}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onUnblockUser(blk.uid)}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                      >
                        {t('unblockBtn')}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Owner-Only Temporary Visitor Pass Generator */}
            {activeWorkspace && isOwner && onCreateVisitorPass && (
              <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                  <KeyRound className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <span>{t('visitorPassesTitle')}</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {t('visitorPassesHint')}
                </p>

                <form onSubmit={(e) => void handleGenerateVisitorPass(e)} className="space-y-2.5">
                  <input
                    type="text"
                    value={visitorLabel}
                    maxLength={60}
                    onChange={(e) => setVisitorLabel(e.target.value)}
                    placeholder={t('visitorLabelPlaceholder')}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-100"
                  />

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        {t('visitorUsernameLabel')}
                      </label>
                      <div className="flex gap-1">
                        <input
                          type="text"
                          dir="ltr"
                          value={visitorUsername}
                          maxLength={40}
                          onChange={(e) => setVisitorUsername(e.target.value)}
                          className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => setVisitorUsername(generateVisitorUsername())}
                          title={t('regenerateBtn')}
                          aria-label={t('regenerateBtn')}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 shrink-0"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        {t('visitorPasswordLabel')}
                      </label>
                      <div className="flex gap-1">
                        <input
                          type="text"
                          dir="ltr"
                          value={visitorPassword}
                          maxLength={40}
                          onChange={(e) => setVisitorPassword(e.target.value)}
                          className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => setVisitorPassword(generateVisitorPassword())}
                          title={t('regenerateBtn')}
                          aria-label={t('regenerateBtn')}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 shrink-0"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        {t('visitorDurationLabel')}:
                      </span>
                      <select
                        value={visitorDuration}
                        onChange={(e) =>
                          setVisitorDuration(e.target.value as VisitorDurationPreset)
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-100"
                      >
                        <option value="1h">{t('visitorDuration1h')}</option>
                        <option value="24h">{t('visitorDuration24h')}</option>
                        <option value="3d">{t('visitorDuration3d')}</option>
                        <option value="7d">{t('visitorDuration7d')}</option>
                      </select>
                    </div>

                    <button
                      type="submit"
                      disabled={isCreatingVisitor}
                      className="ms-auto inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
                    >
                      {isCreatingVisitor ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      <span>{t('generateVisitorBtn')}</span>
                    </button>
                  </div>
                </form>

                {issuedVisitorCreds && (
                  <div className="space-y-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs dark:border-emerald-800/70 dark:bg-emerald-950/35">
                    <div className="flex items-center justify-between gap-2 font-bold text-emerald-900 dark:text-emerald-200">
                      <span>{t('visitorIssuedSuccessTitle')}</span>
                      <button
                        type="button"
                        onClick={() => setIssuedVisitorCreds(null)}
                        className="rounded p-0.5 text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" dir="ltr">
                      <div className="flex items-center justify-between gap-1.5 rounded border border-emerald-200/80 bg-white px-2.5 py-1.5 dark:border-emerald-800/60 dark:bg-slate-900">
                        <span className="truncate font-mono text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                          {issuedVisitorCreds.username}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleQuickCopy(
                              'issued-user',
                              issuedVisitorCreds.username
                            )
                          }
                          title={t('copy')}
                          aria-label={t('copy')}
                          className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 shrink-0"
                        >
                          {copiedField === 'issued-user' ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-600" />
                              <span>{t('copiedShort')}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>{t('copy')}</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-1.5 rounded border border-emerald-200/80 bg-white px-2.5 py-1.5 dark:border-emerald-800/60 dark:bg-slate-900">
                        <span className="truncate font-mono text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                          {issuedVisitorCreds.password}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleQuickCopy(
                              'issued-pass',
                              issuedVisitorCreds.password
                            )
                          }
                          title={t('copy')}
                          aria-label={t('copy')}
                          className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 shrink-0"
                        >
                          {copiedField === 'issued-pass' ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-600" />
                              <span>{t('copiedShort')}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>{t('copy')}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() =>
                          onCopyVisitorCredentials?.(
                            buildVisitorShareText(issuedVisitorCreds)
                          )
                        }
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
                      >
                        <Copy className="h-3.5 w-3.5 shrink-0" />
                        <span>{t('visitorCopyCredentials')}</span>
                      </button>

                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(
                          buildVisitorShareText(issuedVisitorCreds)
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-600/30 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500/40 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-emerald-950/60 whitespace-nowrap"
                      >
                        <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                        <span>{t('sendViaWhatsApp')}</span>
                      </a>
                    </div>
                  </div>
                )}

                {visitorPasses.length > 0 && (
                  <div className="divide-y divide-slate-100 rounded-lg border border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                    {visitorPasses.map((pass) => {
                      const isExpired = pass.expiresAtMs <= Date.now();
                      const isActive = !pass.revoked && !isExpired;
                      return (
                        <div
                          key={pass.id}
                          className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-slate-900 dark:text-slate-100" dir="ltr">
                                {pass.username}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleQuickCopy(`list-${pass.id}`, pass.username)
                                }
                                title={t('copy')}
                                aria-label={t('copy')}
                                className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                              >
                                {copiedField === `list-${pass.id}` ? (
                                  <Check className="h-3 w-3 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                              <span
                                className={`text-[11px] font-semibold ${
                                  isActive
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : pass.revoked
                                      ? 'text-rose-700 dark:text-rose-400'
                                      : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {isActive
                                  ? t('visitorActiveStatus')
                                  : pass.revoked
                                    ? t('visitorRevokedStatus')
                                    : t('visitorExpiredStatus')}
                              </span>
                            </div>
                            <div className="truncate text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {pass.label ? `${pass.label} · ` : ''}
                              {t('visitorExpiresAt')} {formatExpiry(pass.expiresAtMs)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isActive && onRevokeVisitorPass && (
                              <button
                                type="button"
                                onClick={() => void onRevokeVisitorPass(pass)}
                                className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/70 whitespace-nowrap"
                              >
                                <Ban className="h-3 w-3" />
                                <span>{t('visitorRevokeBtn')}</span>
                              </button>
                            )}
                            {onDeleteVisitorPass && (
                              <button
                                type="button"
                                onClick={() => void onDeleteVisitorPass(pass)}
                                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                                title={t('visitorDeleteBtn')}
                                aria-label={t('visitorDeleteBtn')}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
