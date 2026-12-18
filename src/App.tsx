import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getRedirectResult,
  inMemoryPersistence,
  isSignInWithEmailLink,
  onAuthStateChanged,
  sendSignInLinkToEmail,
  setPersistence,
  signInWithEmailLink,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User,
} from 'firebase/auth';
import {
  BarChart3,
  BookMarked,
  Building2,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Cloud,
  CloudOff,
  Eye,
  FileBadge2,
  FileCheck2,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  PlusCircle,
  Sun,
  Truck,
  Warehouse,
  Wrench,
  X,
} from 'lucide-react';
import {
  AuthorizationCompany,
  CatalogCategory,
  CatalogItem,
  ConfirmDialogState,
  DailyDistributionLedger,
  DistributionGroup,
  DistributionHistoryEntry,
  DistributionItem,
  DistributionStatus,
  Driver,
  DriverAuthorization,
  FleetClient,
  InternalStorageRecord,
  Language,
  normalizeTripPoints,
  PageId,
  SavedDriverLicense,
  ShiftType,
  ShiftVehicleState,
  ToastMessage,
  Trip,
  TripPoints,
  Vehicle,
  VehicleStatus,
  VehicleType,
  WeeklyTripRecord,
} from './types/fleet';
import { resolveVehicleCode } from './lib/vehicleLookup';
import {
  DEFAULT_CATALOG_SEEDS,
  DEFAULT_TRUCKS,
  generateId,
  getLocalDateString,
  loadInitialAuthorizations,
  loadInitialCatalogItems,
  loadInitialDrivers,
  loadInitialInternalStorage,
  loadInitialSavedLicenses,
  loadInitialTrips,
  loadInitialVehicles,
  loadInitialWeeklyTrips,
} from './data/defaultFleet';
import { getTranslation, TranslationKey } from './i18n/translations';
import {
  auth,
  googleProvider,
  testFirestoreConnection,
} from './lib/firebase';
import {
  BlockedUser,
  blockUserFromWorkspace,
  BrandingConfig,
  changeDistributionItemStatusBatch,
  clearTripsByIdsBatch,
  copyPreviousDayDistributionsBatch,
  createAuthorizationDoc,
  createCatalogItemDoc,
  createClientDoc,
  createDailyLedgerDoc,
  createDistributionGroupDoc,
  createDistributionItemWithHistoryBatch,
  createInternalStorageDoc,
  createJoinRequest,
  createSavedLicenseDoc,
  createTripDoc,
  createVehicleDoc,
  createVisitorPass,
  createWeeklyTripDoc,
  DEFAULT_BRANDING_CONFIG,
  deleteAuthorizationDoc,
  deleteCatalogItemDoc,
  deleteClientDoc,
  deleteDistributionGroupBundle,
  deleteDistributionItemDoc,
  deleteInternalStorageDoc,
  deleteJoinRequest,
  deleteSavedLicenseDoc,
  deleteTripDoc,
  deleteVehicleDoc,
  deleteVisitorPass,
  deleteWeeklyTripDoc,
  deleteWorkspaceMemberProfile,
  ensureUserWorkspace,
  importBackupBatch,
  importClientsBatch,
  JoinRequest,
  listUserWorkspaces,
  MaintenanceConfig,
  rejectJoinRequest,
  reorderDistributionItemsBatch,
  restoreCatalogItemsBatch,
  restoreVehiclesBatch,
  revokeVisitorPass,
  saveSiteBranding,
  setMaintenanceMode,
  setWorkspaceInvitesPaused,
  subscribeBlockedUsers,
  subscribeJoinRequests,
  subscribeMaintenanceMode,
  subscribeSiteBranding,
  subscribeVisitorPasses,
  subscribeWorkspaceData,
  subscribeWorkspaceMembers,
  syncDefault46FleetLicenses,
  syncDefaultCatalogItems,
  unblockUserFromWorkspace,
  unifyCatalogNameBatch,
  updateAuthorizationDoc,
  updateCatalogItemDoc,
  updateClientDoc,
  updateDailyLedgerDoc,
  updateDistributionGroupDoc,
  updateDistributionItemDoc,
  updateInternalStorageDoc,
  updateSavedLicenseDoc,
  updateTripDoc,
  updateVehicleDoc,
  updateWeeklyTripDoc,
  updateWorkspaceMembersBatch,
  updateWorkspaceName,
  upsertShiftVehicleStateDoc,
  upsertWorkspaceMemberProfile,
  verifyVisitorLogin,
  VisitorPassRecord,
  VisitorSessionData,
  WorkspaceInfo,
  WorkspaceMember,
} from './lib/fleetFirestore';
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import { db } from './lib/firebase';
import { isFleetOwner, OWNER_EMAIL } from './lib/owner';
import { normalizeArabicText } from './lib/cargoClassification';
import { DashboardView } from './components/DashboardView';
import { VehiclesView } from './components/VehiclesView';
import { LicensesView } from './components/LicensesView';
import { AuthorizationsView } from './components/AuthorizationsView';
import { AddTripView } from './components/AddTripView';
import { InternalStorageView } from './components/InternalStorageView';
import { DirectoryView } from './components/DirectoryView';
import { WeeklyReportView } from './components/WeeklyReportView';
import { ReportsView } from './components/ReportsView';
import { ConfirmModal } from './components/ConfirmModal';
import { EditTripModal } from './components/EditTripModal';
import { CloudSyncModal } from './components/CloudSyncModal';
import { AuthGateView } from './components/AuthGateView';
import { AboutDeveloperView } from './components/AboutDeveloperView';
import { MaintenanceView } from './components/MaintenanceView';
import { MaintenanceControlModal } from './components/MaintenanceControlModal';
import { BrandingModal } from './components/BrandingModal';
import { BrandLogo } from './components/BrandLogo';
import { ToastContainer } from './components/Toast';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  checkAndNotifyUrgentLicenses,
  DeviceNotificationState,
  getDeviceNotificationState,
  getVehicleLicenseAlerts,
  registerNotificationServiceWorker,
  requestDeviceNotificationPermission,
  sendDeviceNotification,
} from './lib/licenseAlerts';
import {
  buildWhatsAppDailySummary,
  copyTextToClipboard,
} from './lib/whatsappSummary';
import { onSecurityShieldBlocked } from './lib/securityShield';
import { SmartAlertsBell } from './components/SmartAlertsBell';
import { ClientsView } from './components/ClientsView';
import { DailyDistributionView } from './components/DailyDistributionView';
import {
  addOneMonthIso,
  buildSmartAlerts,
  checkAndNotifyUrgentAuthorizations,
  clearDismissedSmartAlerts,
  dismissSmartAlertForToday,
  hasCopiedWhatsAppForDate,
  markWhatsAppCopiedForDate,
  readDismissedSmartAlerts,
  readShiftDelayThresholdHours,
} from './lib/smartAlerts';
import { usePWAInstall } from './hooks/usePWAInstall';
import { parseJoinCodeOrLink } from './lib/inviteParser';
import {
  getVisitorDurationMs,
  isValidVisitorUsername,
  VisitorDurationPreset,
} from './lib/visitorAuth';

const KNOWN_OWNER_DEVICE_KEY = 'known_owner_device_v1';
const EMAIL_LINK_STORAGE_KEY = 'email_link_signin_v1';
const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000;

type AppRoutePath = '/' | '/login' | '/about-developer';

function normalizeAppPath(pathname: string): AppRoutePath {
  const cleaned = pathname.replace(/\/+$/, '') || '/';
  if (cleaned === '/login') return '/login';
  if (cleaned === '/about-developer' || cleaned === '/about') {
    return '/about-developer';
  }
  return '/';
}

function isPermissionDeniedError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    msg.includes('Missing or insufficient permissions') ||
    msg.includes('permission-denied')
  );
}

export default function App() {
  const [currentPath, setCurrentPath] = useState<AppRoutePath>(() => {
    try {
      return normalizeAppPath(window.location.pathname);
    } catch {
      return '/';
    }
  });

  const navigatePath = useCallback((nextPath: AppRoutePath, replace = false) => {
    setCurrentPath(nextPath);
    try {
      const currentNormalized = normalizeAppPath(window.location.pathname);
      if (currentNormalized !== nextPath) {
        if (replace) {
          window.history.replaceState({}, '', nextPath);
        } else {
          window.history.pushState({}, '', nextPath);
        }
      }
      if (!replace) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch {
      // ignore history errors
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(normalizeAppPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const [lang, setLang] = useState<Language>(() => {
    const saved = localStorage.getItem('language');
    return saved === 'en' ? 'en' : 'ar';
  });

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mada_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('mada_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [internalStorage, setInternalStorage] = useState<InternalStorageRecord[]>(
    []
  );
  const [weeklyTrips, setWeeklyTrips] = useState<WeeklyTripRecord[]>([]);
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([]);
  const [authorizations, setAuthorizations] = useState<DriverAuthorization[]>(
    []
  );
  const [savedLicenses, setSavedLicenses] = useState<SavedDriverLicense[]>([]);
  const [shiftStates, setShiftStates] = useState<ShiftVehicleState[]>([]);
  const [clients, setClients] = useState<FleetClient[]>([]);
  const [dailyLedgers, setDailyLedgers] = useState<DailyDistributionLedger[]>(
    []
  );
  const [distributionGroups, setDistributionGroups] = useState<
    DistributionGroup[]
  >([]);
  const [distributionItems, setDistributionItems] = useState<
    DistributionItem[]
  >([]);
  const [distributionHistory, setDistributionHistory] = useState<
    DistributionHistoryEntry[]
  >([]);
  const [shiftDelayThresholdHours] =
    useState<number>(() => readShiftDelayThresholdHours());

  const [todayDate, setTodayDate] = useState<string>(() =>
    getLocalDateString()
  );
  const [preselectedTruckId, setPreselectedTruckId] = useState('');
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null);
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isSendingEmailLink, setIsSendingEmailLink] = useState(false);
  const [sentMagicLinkEmail, setSentMagicLinkEmail] = useState<string | null>(
    null
  );
  const [emailLinkError, setEmailLinkError] = useState<string | null>(null);
  const [awaitingEmailLinkConfirm, setAwaitingEmailLinkConfirm] = useState(
    false
  );
  const [isCompletingEmailLink, setIsCompletingEmailLink] = useState(false);
  const [isRefreshingStatus, setIsRefreshingStatus] = useState(false);
  const pwa = usePWAInstall();
  const [workspaceCheckedUid, setWorkspaceCheckedUid] = useState<string | null>(
    null
  );
  const [cloudInitError, setCloudInitError] = useState(false);
  const [syncRetryNonce, setSyncRetryNonce] = useState(0);
  const [authGateLocked, setAuthGateLocked] = useState<boolean>(() => {
    try {
      return localStorage.getItem('require_auth_gate_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [rejectedNotice, setRejectedNotice] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('rejected_notice_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [inactivityLocked, setInactivityLocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('inactivity_lock_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [inviteBlockedNotice, setInviteBlockedNotice] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('invite_blocked_notice_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [previewLogin, setPreviewLogin] = useState<boolean>(() => {
    try {
      return new URLSearchParams(window.location.search).get('preview') === 'login';
    } catch {
      return false;
    }
  });
  const [notificationPermission, setNotificationPermission] =
    useState<DeviceNotificationState>(() => getDeviceNotificationState());
  const [dismissedSmartAlertIds, setDismissedSmartAlertIds] = useState<
    Set<string>
  >(() => readDismissedSmartAlerts(todayDate));
  const [whatsAppCopiedToday, setWhatsAppCopiedToday] = useState<boolean>(() =>
    hasCopiedWhatsAppForDate(todayDate)
  );

  // Pending supervisor invite link state (?join=wsId&owner=ownerUid)
  const [pendingInvite, setPendingInvite] = useState<{
    workspaceId: string;
    ownerId: string;
  } | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const join = params.get('join')?.trim();
    const owner = params.get('owner')?.trim();
    if (
      join &&
      owner &&
      /^[a-zA-Z0-9_-]{1,128}$/.test(join) &&
      /^[a-zA-Z0-9_-]{1,128}$/.test(owner)
    ) {
      const invite = { workspaceId: join, ownerId: owner };
      localStorage.setItem('pending_invite_v1', JSON.stringify(invite));
      return invite;
    }
    try {
      const saved = localStorage.getItem('pending_invite_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (
          parsed &&
          typeof parsed.workspaceId === 'string' &&
          typeof parsed.ownerId === 'string' &&
          /^[a-zA-Z0-9_-]{1,128}$/.test(parsed.workspaceId) &&
          /^[a-zA-Z0-9_-]{1,128}$/.test(parsed.ownerId)
        ) {
          return parsed;
        }
      }
    } catch {
      // ignore invalid storage
    }
    return null;
  });

  // Firebase Auth & Firestore Sync state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [workspaces, setWorkspaces] = useState<WorkspaceInfo[]>([]);
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceInfo | null>(
    null
  );
  const [cloudVehiclesLoadedWsId, setCloudVehiclesLoadedWsId] = useState<
    string | null
  >(null);
  const licenses46SyncInFlightRef = useRef<Set<string>>(new Set());
  const [cloudCatalogLoadedWsId, setCloudCatalogLoadedWsId] = useState<
    string | null
  >(null);
  const catalogSeededSyncInFlightRef = useRef<Set<string>>(new Set());
  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [workspaceMembers, setWorkspaceMembers] = useState<WorkspaceMember[]>([]);
  const [visitorPasses, setVisitorPasses] = useState<VisitorPassRecord[]>([]);
  const [visitorSession, setVisitorSession] =
    useState<VisitorSessionData | null>(null);
  const [isVisitorSigningIn, setIsVisitorSigningIn] = useState(false);
  const [visitorLoginError, setVisitorLoginError] = useState<string | null>(
    null
  );
  const [maintenanceConfig, setMaintenanceConfig] = useState<MaintenanceConfig>({
    enabled: false,
    message: '',
    updatedAtMs: 0,
  });
  const [maintenanceModalOpen, setMaintenanceModalOpen] = useState(false);
  const [isSavingMaintenance, setIsSavingMaintenance] = useState(false);
  const [previewMaintenance, setPreviewMaintenance] = useState(false);
  const [brandingConfig, setBrandingConfig] = useState<BrandingConfig>(
    DEFAULT_BRANDING_CONFIG
  );
  const [brandingModalOpen, setBrandingModalOpen] = useState(false);
  const [isSavingBranding, setIsSavingBranding] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const t = useCallback(
    (key: TranslationKey) => getTranslation(lang, key),
    [lang]
  );

  // Sync HTML lang, dir
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    localStorage.setItem('language', lang);
  }, [lang]);

  // Sync Dark Mode class on root <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('theme', theme);
  }, [theme]);

  // Keep todayDate fresh across midnight
  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = getLocalDateString();
      setTodayDate((prev) => (prev !== current ? current : prev));
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Real-time site-wide Maintenance Mode subscription
  useEffect(() => {
    return subscribeMaintenanceMode((cfg) => {
      setMaintenanceConfig(cfg);
    });
  }, []);

  // Real-time site-wide Company Branding subscription
  useEffect(() => {
    return subscribeSiteBranding((cfg) => {
      setBrandingConfig(cfg);
    });
  }, []);

  const resolvedBrandTitle =
    brandingConfig.companyName.trim() || t('brandTitle');
  const resolvedBrandSubtitle = brandingConfig.companySubtitle.trim();
  const resolvedManagedByName =
    brandingConfig.managedByName.trim() || t('managedByName');

  const isOwnerEmail = Boolean(
    user?.email &&
      user.emailVerified &&
      user.email.toLowerCase() === OWNER_EMAIL
  );
  const canUseLocalStorage = Boolean(user && isOwnerEmail);

  // Persist locally ONLY on the owner's device (Local Mode is disabled for non-owners)
  useEffect(() => {
    if (!canUseLocalStorage) return;
    localStorage.setItem('trucks', JSON.stringify(vehicles));
  }, [vehicles, canUseLocalStorage]);

  useEffect(() => {
    if (!canUseLocalStorage) return;
    localStorage.setItem('drivers', JSON.stringify(drivers));
  }, [drivers, canUseLocalStorage]);

  useEffect(() => {
    if (!canUseLocalStorage) return;
    localStorage.setItem('trips', JSON.stringify(trips));
  }, [trips, canUseLocalStorage]);

  useEffect(() => {
    if (!canUseLocalStorage) return;
    localStorage.setItem('internal_storage', JSON.stringify(internalStorage));
  }, [internalStorage, canUseLocalStorage]);

  useEffect(() => {
    if (!canUseLocalStorage) return;
    localStorage.setItem('weekly_trips', JSON.stringify(weeklyTrips));
  }, [weeklyTrips, canUseLocalStorage]);

  useEffect(() => {
    if (!canUseLocalStorage) return;
    localStorage.setItem('catalog_items', JSON.stringify(catalogItems));
  }, [catalogItems, canUseLocalStorage]);

  useEffect(() => {
    if (!canUseLocalStorage) return;
    localStorage.setItem(
      'driver_authorizations',
      JSON.stringify(authorizations)
    );
  }, [authorizations, canUseLocalStorage]);

  useEffect(() => {
    if (!canUseLocalStorage) return;
    localStorage.setItem(
      'saved_driver_licenses',
      JSON.stringify(savedLicenses)
    );
  }, [savedLicenses, canUseLocalStorage]);

  useEffect(() => {
    if (!canUseLocalStorage) return;
    localStorage.setItem('shift_states_v1', JSON.stringify(shiftStates));
  }, [shiftStates, canUseLocalStorage]);

  const showToast = useCallback(
    (type: ToastMessage['type'], message: string) => {
      const id = generateId();
      setToasts((prev) => [...prev, { id, type, message }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 3600);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const openConfirm = useCallback(
    (opts: Omit<ConfirmDialogState, 'isOpen'>) => {
      setConfirmDialog({ ...opts, isOpen: true });
    },
    []
  );

  const closeConfirm = useCallback(() => {
    setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const stripEmailLinkParams = useCallback(() => {
    try {
      const url = new URL(window.location.href);
      for (const param of ['mode', 'oobCode', 'apiKey', 'continueUrl', 'lang']) {
        url.searchParams.delete(param);
      }
      const nextSearch = url.searchParams.toString();
      window.history.replaceState(
        {},
        '',
        url.pathname + (nextSearch ? `?${nextSearch}` : '')
      );
    } catch {
      // ignore history errors
    }
  }, []);

  const applyAuthPersistence = useCallback(async (sharedDevice: boolean) => {
    try {
      await setPersistence(
        auth,
        sharedDevice ? browserSessionPersistence : browserLocalPersistence
      );
    } catch {
      try {
        await setPersistence(auth, browserSessionPersistence);
      } catch {
        await setPersistence(auth, inMemoryPersistence).catch(() => {});
      }
    }
  }, []);

  const completeEmailLinkSignIn = useCallback(
    async (rawEmail: string, linkUrl: string): Promise<boolean> => {
      const cleanEmail = rawEmail.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setEmailLinkError(t('errEmailLinkInvalid'));
        return false;
      }
      setIsCompletingEmailLink(true);
      setEmailLinkError(null);
      try {
        await applyAuthPersistence(false);
        const cred = await signInWithEmailLink(auth, cleanEmail, linkUrl);
        localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
        stripEmailLinkParams();
        setAwaitingEmailLinkConfirm(false);
        setSentMagicLinkEmail(null);
        setCloudModalOpen(false);
        if (cred?.user?.email?.toLowerCase() === OWNER_EMAIL) {
          showToast('success', t('msgSignedInSync'));
        } else {
          showToast('success', t('msgEmailLinkSignedIn'));
        }
        return true;
      } catch (err) {
        console.error('Email link sign-in failed:', err);
        setEmailLinkError(t('errEmailLinkFailed'));
        showToast('error', t('errEmailLinkFailed'));
        return false;
      } finally {
        setIsCompletingEmailLink(false);
      }
    },
    [applyAuthPersistence, showToast, stripEmailLinkParams, t]
  );

  // Show a throttled notice when inspect/DevTools shortcuts are blocked
  useEffect(() => {
    let lastNoticeAt = 0;
    return onSecurityShieldBlocked((reason) => {
      if (reason === 'contextmenu') return;
      const now = Date.now();
      if (now - lastNoticeAt < 4000) return;
      lastNoticeAt = now;
      showToast('info', t('msgInspectLocked'));
    });
  }, [showToast, t]);

  // Test Firestore connectivity, finalize OAuth redirect, and detect incoming passwordless email link
  useEffect(() => {
    void testFirestoreConnection();
    void getRedirectResult(auth)
      .then((res) => {
        if (res?.user && !res.user.emailVerified) {
          void signOut(auth).catch(() => {});
          showToast('error', t('errEmailNotVerified'));
        }
      })
      .catch((err) => {
        console.error('Redirect auth error:', err);
      });

    try {
      if (isSignInWithEmailLink(auth, window.location.href)) {
        const savedEmail = localStorage.getItem(EMAIL_LINK_STORAGE_KEY);
        if (savedEmail) {
          void completeEmailLinkSignIn(savedEmail, window.location.href);
        } else {
          setAwaitingEmailLinkConfirm(true);
        }
      }
    } catch (err) {
      console.error('Email link check error:', err);
    }
  }, [completeEmailLinkSignIn, showToast, t]);

  // Listen to Firebase Auth state (enforce verified Google emails)
  useEffect(() => {
    const unsub = onAuthStateChanged(
      auth,
      (firebaseUser) => {
        if (!firebaseUser) {
          setUser(null);
          setAuthReady(true);
          return;
        }
        if (!firebaseUser.emailVerified) {
          void signOut(auth).catch(() => {});
          setUser(null);
          setAuthReady(true);
          showToast('error', t('errEmailNotVerified'));
          return;
        }
        setUser(firebaseUser);
        setAuthReady(true);
      },
      (err) => {
        console.error('Auth state listener error:', err);
        setUser(null);
        setAuthReady(true);
      }
    );
    return () => unsub();
  }, [showToast, t]);

  // Initialize workspace when authenticated
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setWorkspaces([]);
      setActiveWorkspace(null);
      setWorkspaceCheckedUid(null);
      return;
    }

    let cancelled = false;
    const initWorkspace = async () => {
      setIsSyncing(true);
      setCloudInitError(false);
      try {
        const currentIsOwnerEmail = Boolean(
          user.emailVerified && user.email?.toLowerCase() === OWNER_EMAIL
        );

        if (currentIsOwnerEmail) {
          localStorage.removeItem(KNOWN_OWNER_DEVICE_KEY);
          if (pendingInvite) {
            localStorage.removeItem('pending_invite_v1');
            setPendingInvite(null);
            window.history.replaceState({}, '', window.location.pathname);
          }

          const preferredId = localStorage.getItem('active_workspace_id');
          const ws = await ensureUserWorkspace(
            user.uid,
            preferredId,
            loadInitialVehicles(),
            loadInitialDrivers(),
            loadInitialTrips(),
            lang === 'ar' ? 'الأسطول الرئيسي' : 'Main Fleet',
            loadInitialInternalStorage(),
            loadInitialWeeklyTrips(),
            loadInitialCatalogItems()
          );
          const allWs = await listUserWorkspaces(user.uid);
          if (!cancelled) {
            localStorage.removeItem('require_auth_gate_v1');
            setAuthGateLocked(false);
            setWorkspaces(allWs);
            setActiveWorkspace(ws);
            localStorage.setItem('active_workspace_id', ws.id);
          }
          return;
        }

        // Non-owner user: Local Mode is strictly disabled
        localStorage.removeItem(KNOWN_OWNER_DEVICE_KEY);

        if (pendingInvite && user.uid !== pendingInvite.ownerId) {
          const allWs = (await listUserWorkspaces(user.uid)).filter(
            (w) => w.ownerId !== user.uid
          );
          const approved = allWs.find(
            (w) => w.id === pendingInvite.workspaceId
          );
          if (!cancelled) {
            setWorkspaces(allWs);
            if (approved) {
              localStorage.setItem('active_workspace_id', approved.id);
              localStorage.removeItem('pending_invite_v1');
              localStorage.removeItem('require_auth_gate_v1');
              sessionStorage.removeItem('rejected_notice_v1');
              setRejectedNotice(false);
              setActiveWorkspace(approved);
              setPendingInvite(null);
              setAuthGateLocked(false);
              window.history.replaceState({}, '', window.location.pathname);
            } else {
              localStorage.setItem('fleet_seeded_v1', 'true');
              localStorage.setItem('fleet_catalog_seeded_v1', 'true');
              localStorage.removeItem('trucks');
              localStorage.removeItem('drivers');
              localStorage.removeItem('trips');
              localStorage.removeItem('internal_storage');
              localStorage.removeItem('weekly_trips');
              localStorage.removeItem('catalog_items');
              localStorage.removeItem('driver_authorizations');
              localStorage.removeItem('saved_driver_licenses');
              localStorage.removeItem('shift_states_v1');
              setVehicles([]);
              setDrivers([]);
              setTrips([]);
              setInternalStorage([]);
              setWeeklyTrips([]);
              setCatalogItems([]);
              setAuthorizations([]);
              setSavedLicenses([]);
              setShiftStates([]);
              setClients([]);
              setDailyLedgers([]);
              setDistributionGroups([]);
              setDistributionItems([]);
              setDistributionHistory([]);
              setActiveWorkspace(null);
            }
          }
          return;
        }

        const preferredId = localStorage.getItem('active_workspace_id');
        const allWs = (await listUserWorkspaces(user.uid)).filter(
          (w) => w.ownerId !== user.uid
        );

        if (
          preferredId &&
          preferredId.startsWith('ws-') &&
          preferredId !== `ws-${user.uid}` &&
          !allWs.some((w) => w.id === preferredId)
        ) {
          const invite = {
            workspaceId: preferredId,
            ownerId: preferredId.slice(3),
          };
          if (!cancelled) {
            localStorage.setItem('pending_invite_v1', JSON.stringify(invite));
            localStorage.setItem('require_auth_gate_v1', 'true');
            localStorage.setItem('fleet_seeded_v1', 'true');
            localStorage.setItem('fleet_catalog_seeded_v1', 'true');
            localStorage.removeItem('trucks');
            localStorage.removeItem('drivers');
            localStorage.removeItem('trips');
            localStorage.removeItem('internal_storage');
            localStorage.removeItem('weekly_trips');
            localStorage.removeItem('catalog_items');
            localStorage.removeItem('driver_authorizations');
            localStorage.removeItem('saved_driver_licenses');
            localStorage.removeItem('shift_states_v1');
            localStorage.removeItem('active_workspace_id');
            setVehicles([]);
            setDrivers([]);
            setTrips([]);
            setInternalStorage([]);
            setWeeklyTrips([]);
            setCatalogItems([]);
            setAuthorizations([]);
            setSavedLicenses([]);
            setShiftStates([]);
            setClients([]);
            setDailyLedgers([]);
            setDistributionGroups([]);
            setDistributionItems([]);
            setDistributionHistory([]);
            setWorkspaces(allWs);
            setActiveWorkspace(null);
            setPendingInvite(invite);
            setAuthGateLocked(true);
          }
          return;
        }

        if (allWs.length === 0) {
          // Non-owner has no authorized workspace yet: do NOT create a personal workspace or seed local defaults
          if (!cancelled) {
            localStorage.setItem('fleet_seeded_v1', 'true');
            localStorage.setItem('fleet_catalog_seeded_v1', 'true');
            localStorage.removeItem('trucks');
            localStorage.removeItem('drivers');
            localStorage.removeItem('trips');
            localStorage.removeItem('internal_storage');
            localStorage.removeItem('weekly_trips');
            localStorage.removeItem('catalog_items');
            localStorage.removeItem('driver_authorizations');
            localStorage.removeItem('saved_driver_licenses');
            localStorage.removeItem('shift_states_v1');
            localStorage.removeItem('active_workspace_id');
            setVehicles([]);
            setDrivers([]);
            setTrips([]);
            setInternalStorage([]);
            setWeeklyTrips([]);
            setCatalogItems([]);
            setAuthorizations([]);
            setSavedLicenses([]);
            setShiftStates([]);
            setClients([]);
            setDailyLedgers([]);
            setDistributionGroups([]);
            setDistributionItems([]);
            setDistributionHistory([]);
            setWorkspaces([]);
            setActiveWorkspace(null);
          }
          return;
        }

        const targetWs =
          (preferredId && allWs.find((w) => w.id === preferredId)) || allWs[0];

        if (!cancelled) {
          localStorage.removeItem('require_auth_gate_v1');
          setAuthGateLocked(false);
          setWorkspaces(allWs);
          setActiveWorkspace(targetWs);
          localStorage.setItem('active_workspace_id', targetWs.id);
        }
      } catch (err) {
        console.error('Workspace initialization failed:', err);
        if (!cancelled) {
          setCloudInitError(true);
          if (user.email?.toLowerCase() === OWNER_EMAIL) {
            setVehicles((prev) =>
              prev.length > 0 ? prev : loadInitialVehicles()
            );
            setDrivers((prev) =>
              prev.length > 0 ? prev : loadInitialDrivers()
            );
            setTrips((prev) => (prev.length > 0 ? prev : loadInitialTrips()));
            setInternalStorage((prev) =>
              prev.length > 0 ? prev : loadInitialInternalStorage()
            );
            setWeeklyTrips((prev) =>
              prev.length > 0 ? prev : loadInitialWeeklyTrips()
            );
            setCatalogItems((prev) =>
              prev.length > 0 ? prev : loadInitialCatalogItems()
            );
            setAuthorizations((prev) =>
              prev.length > 0 ? prev : loadInitialAuthorizations()
            );
            setSavedLicenses((prev) =>
              prev.length > 0 ? prev : loadInitialSavedLicenses()
            );
            setShiftStates((prev) => {
              if (prev.length > 0) return prev;
              try {
                const raw = localStorage.getItem('shift_states_v1');
                const parsed = raw ? JSON.parse(raw) : [];
                return Array.isArray(parsed)
                  ? (parsed as ShiftVehicleState[])
                  : [];
              } catch {
                return [];
              }
            });
          }
          showToast('error', t('errCloudConnection'));
        }
      } finally {
        if (!cancelled) {
          setIsSyncing(false);
          setWorkspaceCheckedUid(user.uid);
        }
      }
    };

    void initWorkspace();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, lang, pendingInvite, syncRetryNonce, showToast, t]);

  // Real-time Firestore listeners when authenticated & workspace ready
  useEffect(() => {
    if (!user || !activeWorkspace || visitorSession) return;
    const handleRevokedAccess = () => {
      if (user.email?.toLowerCase() === OWNER_EMAIL) return;
      const invite = {
        workspaceId: activeWorkspace.id,
        ownerId: activeWorkspace.ownerId,
      };
      localStorage.setItem('pending_invite_v1', JSON.stringify(invite));
      localStorage.setItem('require_auth_gate_v1', 'true');
      localStorage.setItem('fleet_seeded_v1', 'true');
      localStorage.setItem('fleet_catalog_seeded_v1', 'true');
      localStorage.removeItem('trucks');
      localStorage.removeItem('drivers');
      localStorage.removeItem('trips');
      localStorage.removeItem('internal_storage');
      localStorage.removeItem('weekly_trips');
      localStorage.removeItem('catalog_items');
      localStorage.removeItem('driver_authorizations');
      localStorage.removeItem('saved_driver_licenses');
      localStorage.removeItem('shift_states_v1');
      localStorage.removeItem('active_workspace_id');
      setVehicles([]);
      setDrivers([]);
      setTrips([]);
      setInternalStorage([]);
      setWeeklyTrips([]);
      setCatalogItems([]);
      setAuthorizations([]);
      setSavedLicenses([]);
      setShiftStates([]);
      setClients([]);
      setDailyLedgers([]);
      setDistributionGroups([]);
      setDistributionItems([]);
      setDistributionHistory([]);
      setWorkspaces([]);
      setActiveWorkspace(null);
      setPendingInvite(invite);
      setAuthGateLocked(true);
    };

    const wsIdForListener = activeWorkspace.id;
    const unsub = subscribeWorkspaceData(
      wsIdForListener,
      user.uid,
      (cloudVehicles) => {
        setVehicles(cloudVehicles);
        setCloudVehiclesLoadedWsId(wsIdForListener);
      },
      (cloudDrivers) => setDrivers(cloudDrivers),
      (cloudTrips) => setTrips(cloudTrips),
      (wsMeta) => {
        if (!wsMeta) return;
        if (!wsMeta.authorizedUids.includes(user.uid)) {
          handleRevokedAccess();
          return;
        }
        setActiveWorkspace(wsMeta);
      },
      handleRevokedAccess,
      (cloudInternalStorage) => setInternalStorage(cloudInternalStorage),
      (cloudWeeklyTrips) => setWeeklyTrips(cloudWeeklyTrips),
      (cloudCatalogItems) => {
        setCatalogItems(cloudCatalogItems);
        setCloudCatalogLoadedWsId(wsIdForListener);
      },
      (cloudAuthorizations) => setAuthorizations(cloudAuthorizations),
      (cloudSavedLicenses) => setSavedLicenses(cloudSavedLicenses),
      (cloudShiftStates) => setShiftStates(cloudShiftStates),
      (cloudClients) => setClients(cloudClients),
      (cloudLedgers) => setDailyLedgers(cloudLedgers),
      (cloudGroups) => setDistributionGroups(cloudGroups),
      (cloudItems) => setDistributionItems(cloudItems),
      (cloudHistory) => setDistributionHistory(cloudHistory)
    );
    return () => unsub();
  }, [user, activeWorkspace?.id, Boolean(visitorSession)]);

  // One-time sync of the 46 vehicles & license expiry dates into the owner's Firestore workspace
  useEffect(() => {
    if (!authReady || !user || !activeWorkspace || visitorSession) return;
    if (!isFleetOwner(user, activeWorkspace)) return;
    if (cloudVehiclesLoadedWsId !== activeWorkspace.id) return;

    const wsId = activeWorkspace.id;
    const syncStorageKey = `fleet_plates_letters_46_synced_v3_${wsId}`;
    try {
      if (localStorage.getItem(syncStorageKey) === 'true') return;
    } catch {
      // ignore storage read error
    }
    if (licenses46SyncInFlightRef.current.has(wsId)) return;
    licenses46SyncInFlightRef.current.add(wsId);

    void syncDefault46FleetLicenses(activeWorkspace, vehicles, DEFAULT_TRUCKS)
      .then((changedCount) => {
        try {
          localStorage.setItem(syncStorageKey, 'true');
        } catch {
          // ignore storage write error
        }
        if (changedCount > 0) {
          showToast('success', t('msgLicenses46Synced'));
        }
      })
      .catch((err) => {
        console.error('Failed to sync 46 vehicle licenses:', err);
        licenses46SyncInFlightRef.current.delete(wsId);
      });
  }, [
    authReady,
    user,
    activeWorkspace,
    visitorSession,
    cloudVehiclesLoadedWsId,
    vehicles,
    showToast,
    t,
  ]);

  // One-time starter seeding of Unified Directory items for the owner's Firestore workspace
  useEffect(() => {
    if (!authReady || !user || !activeWorkspace || visitorSession) return;
    if (!isFleetOwner(user, activeWorkspace)) return;
    if (cloudCatalogLoadedWsId !== activeWorkspace.id) return;

    const wsId = activeWorkspace.id;
    const syncStorageKey = `fleet_catalog_cloud_seeded_v1_${wsId}`;
    try {
      if (localStorage.getItem(syncStorageKey) === 'true') return;
    } catch {
      // ignore storage read error
    }
    if (catalogSeededSyncInFlightRef.current.has(wsId)) return;
    catalogSeededSyncInFlightRef.current.add(wsId);

    void syncDefaultCatalogItems(
      activeWorkspace,
      user.uid,
      catalogItems,
      DEFAULT_CATALOG_SEEDS
    )
      .then(() => {
        try {
          localStorage.setItem(syncStorageKey, 'true');
        } catch {
          // ignore storage write error
        }
      })
      .catch((err) => {
        console.error('Failed to seed catalog items:', err);
        catalogSeededSyncInFlightRef.current.delete(wsId);
      });
  }, [
    authReady,
    user,
    activeWorkspace,
    visitorSession,
    cloudCatalogLoadedWsId,
    catalogItems,
  ]);

  // Sync current authenticated user's displayName & email into workspace members directory
  useEffect(() => {
    if (!user?.uid || !activeWorkspace) return;
    if (!activeWorkspace.authorizedUids.includes(user.uid)) return;
    void upsertWorkspaceMemberProfile(
      activeWorkspace.id,
      activeWorkspace.ownerId,
      user.uid,
      user?.email ?? '',
      user?.displayName ?? ''
    ).catch(() => {});
  }, [user?.uid, user?.email, user?.displayName, activeWorkspace?.id, activeWorkspace?.ownerId]);

  // Listen for join requests, blocked accounts, team member profiles, and visitor passes if current user is workspace owner
  useEffect(() => {
    if (!user || !activeWorkspace || !isFleetOwner(user, activeWorkspace)) {
      setJoinRequests([]);
      setBlockedUsers([]);
      setWorkspaceMembers([]);
      setVisitorPasses([]);
      return;
    }
    const unsubReqs = subscribeJoinRequests(
      activeWorkspace.id,
      user.uid,
      (reqs) => setJoinRequests(reqs)
    );
    const unsubBlocked = subscribeBlockedUsers(
      activeWorkspace.id,
      user.uid,
      (users) => setBlockedUsers(users)
    );
    const unsubMembers = subscribeWorkspaceMembers(
      activeWorkspace.id,
      user.uid,
      (members) => setWorkspaceMembers(members)
    );
    const unsubVisitors = subscribeVisitorPasses(
      activeWorkspace.id,
      user.uid,
      (passes) => setVisitorPasses(passes)
    );
    return () => {
      unsubReqs();
      unsubBlocked();
      unsubMembers();
      unsubVisitors();
    };
  }, [user, activeWorkspace?.id, activeWorkspace?.ownerId]);

  // Handle invite link (?join=wsId&owner=ownerId) when signed in
  useEffect(() => {
    if (!user || !pendingInvite) return;
    const { workspaceId, ownerId } = pendingInvite;
    const currentIsOwner = Boolean(
      user.emailVerified && user.email?.toLowerCase() === OWNER_EMAIL
    );

    if (user.uid === ownerId || currentIsOwner) {
      localStorage.removeItem('pending_invite_v1');
      localStorage.removeItem('require_auth_gate_v1');
      window.history.replaceState({}, '', window.location.pathname);
      setPendingInvite(null);
      setAuthGateLocked(false);
      return;
    }

    let cancelled = false;
    let joinRequestSent = false;
    let handledRejection = false;

    const finalizeRejectedSignOut = async () => {
      if (handledRejection || cancelled) return;
      handledRejection = true;

      try {
        await deleteJoinRequest(workspaceId, user.uid);
      } catch {
        // Ignore cleanup failure
      }

      sessionStorage.setItem('rejected_notice_v1', 'true');
      setRejectedNotice(true);
      localStorage.removeItem(KNOWN_OWNER_DEVICE_KEY);
      localStorage.setItem('fleet_seeded_v1', 'true');
      localStorage.setItem('fleet_catalog_seeded_v1', 'true');
      localStorage.setItem('require_auth_gate_v1', 'true');
      localStorage.removeItem('pending_invite_v1');
      localStorage.removeItem('active_workspace_id');
      localStorage.removeItem('trucks');
      localStorage.removeItem('drivers');
      localStorage.removeItem('trips');
      localStorage.removeItem('internal_storage');
      localStorage.removeItem('weekly_trips');
      localStorage.removeItem('catalog_items');
      localStorage.removeItem('driver_authorizations');
      localStorage.removeItem('saved_driver_licenses');
      localStorage.removeItem('shift_states_v1');
      setVehicles([]);
      setDrivers([]);
      setTrips([]);
      setInternalStorage([]);
      setWeeklyTrips([]);
      setCatalogItems([]);
      setAuthorizations([]);
      setSavedLicenses([]);
      setShiftStates([]);
      setClients([]);
      setDailyLedgers([]);
      setDistributionGroups([]);
      setDistributionItems([]);
      setDistributionHistory([]);
      setWorkspaces([]);
      setActiveWorkspace(null);
      setPendingInvite(null);
      setWorkspaceCheckedUid(null);
      setActivePage('dashboard');
      setMobileMenuOpen(false);
      setCloudModalOpen(false);
      setAuthGateLocked(true);
      window.history.replaceState({}, '', window.location.pathname);

      await signOut(auth).catch(() => {});
      showToast('error', t('msgRequestRejectedByOwner'));
    };

    // Listen in real time for approval (when user.uid appears in workspaces authorizedUids)
    const unsubWs = onSnapshot(
      query(
        collection(db, 'workspaces'),
        where('authorizedUids', 'array-contains', user.uid)
      ),
      (snap) => {
        if (cancelled || handledRejection) return;
        const allWs: WorkspaceInfo[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              name: String(data.name ?? 'Main Fleet'),
              ownerId: String(data.ownerId ?? ''),
              authorizedUids: Array.isArray(data.authorizedUids)
                ? data.authorizedUids.map(String)
                : [user.uid],
            };
          })
          .filter((w) => w.ownerId !== user.uid);
        setWorkspaces(allWs);
        const approved = allWs.find((w) => w.id === workspaceId);
        if (approved) {
          localStorage.setItem('active_workspace_id', approved.id);
          localStorage.removeItem('pending_invite_v1');
          localStorage.removeItem('require_auth_gate_v1');
          sessionStorage.removeItem('rejected_notice_v1');
          setRejectedNotice(false);
          setActiveWorkspace(approved);
          setPendingInvite(null);
          setAuthGateLocked(false);
          window.history.replaceState({}, '', window.location.pathname);
          showToast('success', t('msgJoinedWorkspace'));
        } else if (!joinRequestSent) {
          joinRequestSent = true;
          void createJoinRequest(
            workspaceId,
            ownerId,
            user.uid,
            user?.email ?? '',
            user?.displayName ?? ''
          )
            .then((status) => {
              if (status === 'rejected') {
                void finalizeRejectedSignOut();
              }
            })
            .catch(async (err) => {
              if (cancelled || handledRejection) return;
              if (isPermissionDeniedError(err)) {
                handledRejection = true;
                sessionStorage.setItem('invite_blocked_notice_v1', 'true');
                setInviteBlockedNotice(true);
                localStorage.removeItem(KNOWN_OWNER_DEVICE_KEY);
                localStorage.setItem('fleet_seeded_v1', 'true');
                localStorage.setItem('fleet_catalog_seeded_v1', 'true');
                localStorage.setItem('require_auth_gate_v1', 'true');
                localStorage.removeItem('pending_invite_v1');
                localStorage.removeItem('active_workspace_id');
                localStorage.removeItem('trucks');
                localStorage.removeItem('drivers');
                localStorage.removeItem('trips');
                localStorage.removeItem('internal_storage');
                localStorage.removeItem('weekly_trips');
                localStorage.removeItem('catalog_items');
                localStorage.removeItem('driver_authorizations');
                localStorage.removeItem('saved_driver_licenses');
                localStorage.removeItem('shift_states_v1');
                setVehicles([]);
                setDrivers([]);
                setTrips([]);
                setInternalStorage([]);
                setWeeklyTrips([]);
                setCatalogItems([]);
                setAuthorizations([]);
                setSavedLicenses([]);
                setShiftStates([]);
                setWorkspaces([]);
                setActiveWorkspace(null);
                setPendingInvite(null);
                setWorkspaceCheckedUid(null);
                setAuthGateLocked(true);
                window.history.replaceState({}, '', window.location.pathname);
                await signOut(auth).catch(() => {});
                showToast('error', t('msgInviteBlockedOrPaused'));
              }
            });
        }
      },
      (err) => {
        console.error('Pending invite snapshot error:', err);
      }
    );

    // Listen in real time on requester's joinRequests document to detect owner rejection
    const unsubReq = onSnapshot(
      doc(db, 'workspaces', workspaceId, 'joinRequests', user.uid),
      (snap) => {
        if (cancelled || handledRejection || !snap.exists()) return;
        const data = snap.data();
        if (data?.status === 'rejected') {
          void finalizeRejectedSignOut();
        }
      },
      (err) => {
        console.error('Join request status listener error:', err);
      }
    );

    return () => {
      cancelled = true;
      unsubWs();
      unsubReq();
    };
  }, [user, pendingInvite, showToast, t]);

  // Auth handlers
  const handleSignIn = async (sharedDevice = false) => {
    if (isSigningIn) return;
    setIsSigningIn(true);
    try {
      sessionStorage.removeItem('rejected_notice_v1');
      sessionStorage.removeItem('inactivity_lock_v1');
      sessionStorage.removeItem('invite_blocked_notice_v1');
      setRejectedNotice(false);
      setInactivityLocked(false);
      setInviteBlockedNotice(false);

      await applyAuthPersistence(sharedDevice);

      const cred = await signInWithPopup(auth, googleProvider);
      if (!cred?.user) {
        showToast('error', t('errSignInFailed'));
        return;
      }
      if (!cred.user.emailVerified) {
        await signOut(auth).catch(() => {});
        showToast('error', t('errEmailNotVerified'));
        return;
      }
      if (cred.user.email?.toLowerCase() === OWNER_EMAIL) {
        showToast('success', t('msgSignedInSync'));
      }
      setCloudModalOpen(false);
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-blocked') {
        if (window.self === window.top) {
          try {
            await applyAuthPersistence(sharedDevice);
            await signInWithRedirect(auth, googleProvider);
            return;
          } catch {
            // fall through to toast
          }
        }
        showToast('error', t('errPopupBlocked'));
        return;
      }
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        showToast('info', t('errSignInCancelled'));
        return;
      }
      showToast('error', t('errSignInFailed'));
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSendEmailLink = async (rawEmail: string): Promise<boolean> => {
    const cleanEmail = rawEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setEmailLinkError(t('errEmailLinkInvalid'));
      return false;
    }
    if (isSendingEmailLink) return false;
    setIsSendingEmailLink(true);
    setEmailLinkError(null);
    try {
      sessionStorage.removeItem('rejected_notice_v1');
      sessionStorage.removeItem('inactivity_lock_v1');
      sessionStorage.removeItem('invite_blocked_notice_v1');
      setRejectedNotice(false);
      setInactivityLocked(false);
      setInviteBlockedNotice(false);

      await applyAuthPersistence(false);

      const continueUrl = new URL(window.location.origin + window.location.pathname);
      if (pendingInvite) {
        continueUrl.searchParams.set('join', pendingInvite.workspaceId);
        continueUrl.searchParams.set('owner', pendingInvite.ownerId);
      }

      await sendSignInLinkToEmail(auth, cleanEmail, {
        url: continueUrl.toString(),
        handleCodeInApp: true,
      });

      localStorage.setItem(EMAIL_LINK_STORAGE_KEY, cleanEmail);
      setSentMagicLinkEmail(cleanEmail);
      showToast('success', t('msgEmailLinkSent'));
      return true;
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (
        code === 'auth/operation-not-allowed' ||
        code === 'auth/admin-restricted-operation'
      ) {
        setEmailLinkError(t('errEmailLinkNotEnabled'));
        showToast('error', t('errEmailLinkNotEnabled'));
      } else if (code === 'auth/invalid-email') {
        setEmailLinkError(t('errEmailLinkInvalid'));
      } else {
        setEmailLinkError(t('errEmailLinkFailed'));
        showToast('error', t('errEmailLinkFailed'));
      }
      return false;
    } finally {
      setIsSendingEmailLink(false);
    }
  };

  const handleConfirmEmailLink = async (rawEmail: string): Promise<boolean> => {
    return completeEmailLinkSignIn(rawEmail, window.location.href);
  };

  const handleCancelEmailLinkConfirm = () => {
    localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
    stripEmailLinkParams();
    setAwaitingEmailLinkConfirm(false);
    setEmailLinkError(null);
  };

  const handleSignOut = async (reason: 'manual' | 'inactivity' = 'manual') => {
    const currentIsOwner =
      isFleetOwner(user, activeWorkspace) || isOwnerEmail;
    const savedInvite =
      activeWorkspace && user && activeWorkspace.ownerId !== user.uid
        ? { workspaceId: activeWorkspace.id, ownerId: activeWorkspace.ownerId }
        : pendingInvite;

    try {
      await signOut(auth);
    } catch (err) {
      console.error('Sign out error:', err);
    } finally {
      setUser(null);
      setAuthReady(true);
      localStorage.removeItem(KNOWN_OWNER_DEVICE_KEY);
      localStorage.setItem('fleet_seeded_v1', 'true');
      localStorage.setItem('fleet_catalog_seeded_v1', 'true');
      localStorage.setItem('require_auth_gate_v1', 'true');
      localStorage.removeItem('trucks');
      localStorage.removeItem('drivers');
      localStorage.removeItem('trips');
      localStorage.removeItem('internal_storage');
      localStorage.removeItem('weekly_trips');
      localStorage.removeItem('catalog_items');
      localStorage.removeItem('driver_authorizations');
      localStorage.removeItem('saved_driver_licenses');
      localStorage.removeItem('shift_states_v1');
      localStorage.removeItem('active_workspace_id');

      if (reason === 'inactivity') {
        sessionStorage.setItem('inactivity_lock_v1', 'true');
        setInactivityLocked(true);
      }

      if (!currentIsOwner && savedInvite) {
        localStorage.setItem('pending_invite_v1', JSON.stringify(savedInvite));
        setPendingInvite(savedInvite);
      }

      setActiveWorkspace(null);
      setWorkspaces([]);
      setWorkspaceMembers([]);
      setWorkspaceCheckedUid(null);
      setCloudModalOpen(false);
      setVehicles([]);
      setDrivers([]);
      setTrips([]);
      setInternalStorage([]);
      setWeeklyTrips([]);
      setCatalogItems([]);
      setAuthorizations([]);
      setSavedLicenses([]);
      setShiftStates([]);
      setClients([]);
      setDailyLedgers([]);
      setDistributionGroups([]);
      setDistributionItems([]);
      setDistributionHistory([]);
      setActivePage('dashboard');
      setMobileMenuOpen(false);
      setAuthGateLocked(true);
      navigatePath('/login', true);
      showToast(
        reason === 'inactivity' ? 'error' : 'info',
        reason === 'inactivity' ? t('msgInactivitySignedOut') : t('msgSignedOut')
      );
    }
  };

  const handleSwitchWorkspace = (wsId: string) => {
    const target = workspaces.find((w) => w.id === wsId);
    if (!target) return;
    localStorage.setItem('active_workspace_id', target.id);
    setActiveWorkspace(target);
  };

  const handleRenameWorkspace = async (name: string) => {
    if (!activeWorkspace) return;
    try {
      await updateWorkspaceName(activeWorkspace.id, name);
      setWorkspaces((prev) =>
        prev.map((w) => (w.id === activeWorkspace.id ? { ...w, name } : w))
      );
    } catch {
      notifySyncError();
    }
  };

  const handleAddTeamMemberUid = async (memberUid: string) => {
    if (!activeWorkspace || !user) return;
    if (!/^[a-zA-Z0-9_-]{4,128}$/.test(memberUid)) {
      showToast('error', t('errInvalidUid'));
      return;
    }
    if (activeWorkspace.authorizedUids.includes(memberUid)) return;
    if (activeWorkspace.authorizedUids.length >= 10) {
      showToast('error', t('errMaxMembers'));
      return;
    }
    setIsSyncing(true);
    try {
      const nextUids = [...activeWorkspace.authorizedUids, memberUid];
      await updateWorkspaceMembersBatch(
        activeWorkspace,
        nextUids,
        vehicles,
        drivers,
        trips,
        internalStorage,
        weeklyTrips,
        catalogItems,
        authorizations,
        savedLicenses,
        shiftStates,
        clients,
        dailyLedgers,
        distributionGroups,
        distributionItems,
        distributionHistory
      );
      showToast('success', t('msgTeamUpdated'));
    } catch {
      notifySyncError();
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRemoveTeamMemberUid = async (memberUid: string) => {
    if (!activeWorkspace || !user) return;
    if (memberUid === activeWorkspace.ownerId) return;
    setIsSyncing(true);
    try {
      const nextUids = activeWorkspace.authorizedUids.filter(
        (u) => u !== memberUid
      );
      await updateWorkspaceMembersBatch(
        activeWorkspace,
        nextUids,
        vehicles,
        drivers,
        trips,
        internalStorage,
        weeklyTrips,
        catalogItems,
        authorizations,
        savedLicenses,
        shiftStates,
        clients,
        dailyLedgers,
        distributionGroups,
        distributionItems,
        distributionHistory
      );
      await deleteWorkspaceMemberProfile(activeWorkspace.id, memberUid).catch(
        () => {}
      );
      showToast('info', t('msgTeamUpdated'));
    } catch {
      notifySyncError();
    } finally {
      setIsSyncing(false);
    }
  };

  const handleCopyUid = async (uid: string) => {
    try {
      await navigator.clipboard.writeText(uid);
      showToast('success', t('msgUidCopied'));
    } catch {
      showToast('info', uid);
    }
  };

  const handleCopyInviteLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      showToast('success', t('msgInviteLinkCopied'));
    } catch {
      showToast('info', url);
    }
  };

  const handleApproveJoinRequest = async (req: JoinRequest) => {
    if (!activeWorkspace || !user) return;
    if (activeWorkspace.authorizedUids.length >= 10) {
      showToast('error', t('errMaxMembers'));
      return;
    }
    setIsSyncing(true);
    try {
      if (!activeWorkspace.authorizedUids.includes(req.uid)) {
        const nextUids = [...activeWorkspace.authorizedUids, req.uid];
        await updateWorkspaceMembersBatch(
          activeWorkspace,
          nextUids,
          vehicles,
          drivers,
          trips,
          internalStorage,
          weeklyTrips,
          catalogItems,
          authorizations,
          savedLicenses,
          shiftStates,
          clients,
          dailyLedgers,
          distributionGroups,
          distributionItems,
          distributionHistory
        );
      }
      await upsertWorkspaceMemberProfile(
        activeWorkspace.id,
        activeWorkspace.ownerId,
        req.uid,
        req?.email ?? '',
        req?.displayName ?? ''
      ).catch(() => {});
      await deleteJoinRequest(activeWorkspace.id, req.uid);
      showToast('success', t('msgRequestApproved'));
    } catch {
      notifySyncError();
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRejectJoinRequest = async (req: JoinRequest) => {
    if (!activeWorkspace) return;
    try {
      await blockUserFromWorkspace(
        activeWorkspace.id,
        activeWorkspace.ownerId,
        req.uid,
        req?.email ?? '',
        req?.displayName ?? ''
      );
      await rejectJoinRequest(activeWorkspace.id, req.uid);
      showToast('info', t('msgRequestRejected'));
    } catch {
      notifySyncError();
    }
  };

  const handleToggleInvitesPaused = async (paused: boolean) => {
    if (!activeWorkspace) return;
    try {
      await setWorkspaceInvitesPaused(activeWorkspace.id, paused);
      setActiveWorkspace((prev) =>
        prev ? { ...prev, invitesPaused: paused } : prev
      );
      setWorkspaces((prev) =>
        prev.map((w) =>
          w.id === activeWorkspace.id ? { ...w, invitesPaused: paused } : w
        )
      );
      showToast(
        'info',
        paused ? t('msgInvitesPaused') : t('msgInvitesResumed')
      );
    } catch {
      notifySyncError();
    }
  };

  const handleUnblockUser = async (blockedUid: string) => {
    if (!activeWorkspace) return;
    try {
      await unblockUserFromWorkspace(activeWorkspace.id, blockedUid);
      showToast('success', t('msgUserUnblocked'));
    } catch {
      notifySyncError();
    }
  };

  const handleCancelPendingInvite = async () => {
    if (user && pendingInvite) {
      try {
        await deleteJoinRequest(pendingInvite.workspaceId, user.uid);
      } catch {
        // Ignore if already deleted or doesn't exist
      }
    }
    sessionStorage.removeItem('rejected_notice_v1');
    setRejectedNotice(false);
    localStorage.removeItem(KNOWN_OWNER_DEVICE_KEY);
    localStorage.setItem('fleet_seeded_v1', 'true');
    localStorage.setItem('require_auth_gate_v1', 'true');
    localStorage.removeItem('pending_invite_v1');
    localStorage.removeItem('active_workspace_id');
    localStorage.removeItem('trucks');
    localStorage.removeItem('drivers');
    localStorage.removeItem('trips');
    localStorage.removeItem('internal_storage');
    localStorage.removeItem('weekly_trips');
    localStorage.removeItem('catalog_items');
    localStorage.removeItem('driver_authorizations');
    localStorage.removeItem('saved_driver_licenses');
    localStorage.removeItem('shift_states_v1');
    setVehicles([]);
    setDrivers([]);
    setTrips([]);
    setInternalStorage([]);
    setWeeklyTrips([]);
    setCatalogItems([]);
    setAuthorizations([]);
    setSavedLicenses([]);
    setShiftStates([]);
    setClients([]);
    setDailyLedgers([]);
    setDistributionGroups([]);
    setDistributionItems([]);
    setDistributionHistory([]);
    setWorkspaces([]);
    setActiveWorkspace(null);
    setPendingInvite(null);
    setWorkspaceCheckedUid(null);
    setActivePage('dashboard');
    setMobileMenuOpen(false);
    setCloudModalOpen(false);
    setAuthGateLocked(true);
    window.history.replaceState({}, '', window.location.pathname);

    if (user) {
      await signOut(auth).catch(() => {});
    }
    showToast('info', t('msgJoinRequestCancelled'));
  };

  const handleApplyPreLoginInvite = (rawInput: string): boolean => {
    const parsed = parseJoinCodeOrLink(rawInput);
    if (!parsed) {
      showToast('error', t('errInvalidJoinCode'));
      return false;
    }
    localStorage.setItem('pending_invite_v1', JSON.stringify(parsed));
    setPendingInvite(parsed);
    showToast('success', t('inviteCodeReadyTitle'));
    return true;
  };

  const handleClearPreLoginInvite = () => {
    localStorage.removeItem('pending_invite_v1');
    setPendingInvite(null);
    window.history.replaceState({}, '', window.location.pathname);
  };

  const handleRefreshPendingStatus = async () => {
    if (!user || !pendingInvite || isRefreshingStatus) return;
    setIsRefreshingStatus(true);
    try {
      const allWs = (await listUserWorkspaces(user.uid)).filter(
        (w) => w.ownerId !== user.uid
      );
      const approved = allWs.find((w) => w.id === pendingInvite.workspaceId);
      if (approved) {
        setWorkspaces(allWs);
        localStorage.setItem('active_workspace_id', approved.id);
        localStorage.removeItem('pending_invite_v1');
        localStorage.removeItem('require_auth_gate_v1');
        sessionStorage.removeItem('rejected_notice_v1');
        setRejectedNotice(false);
        setActiveWorkspace(approved);
        setPendingInvite(null);
        setAuthGateLocked(false);
        window.history.replaceState({}, '', window.location.pathname);
        showToast('success', t('msgJoinedWorkspace'));
        return;
      }

      const reqSnap = await getDoc(
        doc(db, 'workspaces', pendingInvite.workspaceId, 'joinRequests', user.uid)
      );
      if (reqSnap.exists() && reqSnap.data()?.status === 'rejected') {
        try {
          await deleteJoinRequest(pendingInvite.workspaceId, user.uid);
        } catch {
          // ignore
        }
        sessionStorage.setItem('rejected_notice_v1', 'true');
        setRejectedNotice(true);
        localStorage.removeItem(KNOWN_OWNER_DEVICE_KEY);
        localStorage.setItem('fleet_seeded_v1', 'true');
        localStorage.setItem('require_auth_gate_v1', 'true');
        localStorage.removeItem('pending_invite_v1');
        localStorage.removeItem('active_workspace_id');
        setPendingInvite(null);
        setActiveWorkspace(null);
        setWorkspaces([]);
        setAuthGateLocked(true);
        window.history.replaceState({}, '', window.location.pathname);
        await signOut(auth).catch(() => {});
        showToast('error', t('msgRequestRejectedByOwner'));
        return;
      }

      showToast('info', t('msgStillPending'));
    } catch {
      showToast('error', t('errCloudConnection'));
    } finally {
      setIsRefreshingStatus(false);
    }
  };

  const handleCopyPageUrl = async () => {
    const ok = await copyTextToClipboard(window.location.href);
    if (ok) {
      showToast('success', t('msgPageLinkCopied'));
    } else {
      showToast('error', t('errClipboardFailed'));
    }
  };

  const handleJoinByCodeOrLink = async (rawInput: string) => {
    if (!user) return;
    const parsed = parseJoinCodeOrLink(rawInput);
    if (!parsed) {
      showToast('error', t('errInvalidJoinCode'));
      return;
    }

    const { workspaceId: wsId, ownerId } = parsed;
    setIsSyncing(true);
    try {
      const status = await createJoinRequest(
        wsId,
        ownerId,
        user.uid,
        user?.email ?? '',
        user?.displayName ?? ''
      );
      const invite = { workspaceId: wsId, ownerId };
      localStorage.setItem('pending_invite_v1', JSON.stringify(invite));
      setPendingInvite(invite);
      setActiveWorkspace(null);
      setCloudModalOpen(false);
      if (status === 'pending') {
        showToast('info', t('msgJoinRequestSent'));
      }
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        sessionStorage.setItem('invite_blocked_notice_v1', 'true');
        setInviteBlockedNotice(true);
        showToast('error', t('msgInviteBlockedOrPaused'));
      } else {
        showToast('error', t('errInvalidJoinCode'));
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const isVisitorMode = Boolean(visitorSession);
  const isCloudActive = Boolean(!isVisitorMode && user && activeWorkspace);
  const isOwner = !isVisitorMode && isFleetOwner(user, activeWorkspace);
  const notifySyncError = () => showToast('error', t('errCloudSyncWrite'));

  const handleVisitorSignIn = async (
    username: string,
    password: string
  ): Promise<boolean> => {
    if (isVisitorSigningIn) return false;
    setVisitorLoginError(null);
    setIsVisitorSigningIn(true);
    try {
      const session = await verifyVisitorLogin(username, password);
      if (!session) {
        const msg = t('errInvalidVisitorCredentials');
        setVisitorLoginError(msg);
        showToast('error', msg);
        return false;
      }
      setPreviewLogin(false);
      setVisitorSession(session);
      setVehicles(session.vehicles);
      setDrivers(session.drivers);
      setTrips(session.trips);
      setInternalStorage(session.internalStorage);
      setWeeklyTrips(session.weeklyTrips);
      setCatalogItems(session.catalogItems ?? []);
      setActivePage('dashboard');
      setMobileMenuOpen(false);
      setCloudModalOpen(false);
      return true;
    } catch {
      const msg = t('errInvalidVisitorCredentials');
      setVisitorLoginError(msg);
      showToast('error', msg);
      return false;
    } finally {
      setIsVisitorSigningIn(false);
    }
  };

  const handleExitVisitorMode = () => {
    setVisitorSession(null);
    setVisitorLoginError(null);
    setVehicles([]);
    setDrivers([]);
    setTrips([]);
    setInternalStorage([]);
    setWeeklyTrips([]);
    setCatalogItems([]);
    setAuthorizations([]);
    setSavedLicenses([]);
    setShiftStates([]);
    setClients([]);
    setDailyLedgers([]);
    setDistributionGroups([]);
    setDistributionItems([]);
    setDistributionHistory([]);
    setActivePage('dashboard');
    setMobileMenuOpen(false);
    setCloudModalOpen(false);
  };

  const handleSaveMaintenanceMode = async (enabled: boolean, message: string) => {
    if (!isOwner || isSavingMaintenance) return;
    setIsSavingMaintenance(true);
    try {
      await setMaintenanceMode(enabled, message);
      setMaintenanceModalOpen(false);
      showToast(
        'success',
        enabled ? t('msgMaintenanceEnabled') : t('msgMaintenanceDisabled')
      );
    } catch {
      notifySyncError();
    } finally {
      setIsSavingMaintenance(false);
    }
  };

  const handleSaveBranding = async (
    next: {
      companyName: string;
      companySubtitle: string;
      managedByName: string;
      logoDataUrl: string;
    },
    isReset = false
  ) => {
    if (!isOwner || isSavingBranding) return;
    setIsSavingBranding(true);
    try {
      await saveSiteBranding(next);
      if (!isReset) {
        setBrandingModalOpen(false);
      }
      showToast(
        'success',
        isReset ? t('msgBrandingReset') : t('msgBrandingSaved')
      );
    } catch {
      notifySyncError();
    } finally {
      setIsSavingBranding(false);
    }
  };

  const handleCreateVisitorPass = async (input: {
    username: string;
    password: string;
    label: string;
    durationPreset: VisitorDurationPreset;
  }): Promise<VisitorPassRecord | null> => {
    if (!activeWorkspace || !isOwner) return null;
    const cleanUser = input.username.trim();
    const cleanPass = input.password.trim();
    if (!isValidVisitorUsername(cleanUser)) {
      showToast('error', t('errVisitorUsernameInvalid'));
      return null;
    }
    if (cleanPass.length < 6) {
      showToast('error', t('errVisitorPasswordShort'));
      return null;
    }
    try {
      const pass = await createVisitorPass({
        ws: activeWorkspace,
        username: cleanUser,
        password: cleanPass,
        label: input.label,
        durationMs: getVisitorDurationMs(input.durationPreset),
        vehicles,
        drivers,
        trips,
        internalStorage,
        weeklyTrips,
        catalogItems,
      });
      showToast('success', t('visitorIssuedSuccessTitle'));
      return pass;
    } catch {
      notifySyncError();
      return null;
    }
  };

  const handleRevokeVisitorPass = async (pass: VisitorPassRecord) => {
    if (!activeWorkspace || !isOwner) return;
    try {
      await revokeVisitorPass(activeWorkspace.id, pass.id, pass.vaultToken);
      showToast('info', t('msgVisitorPassRevoked'));
    } catch {
      notifySyncError();
    }
  };

  const handleDeleteVisitorPass = async (pass: VisitorPassRecord) => {
    if (!activeWorkspace || !isOwner) return;
    try {
      await deleteVisitorPass(activeWorkspace.id, pass.id, pass.vaultToken);
      showToast('info', t('msgVisitorPassDeleted'));
    } catch {
      notifySyncError();
    }
  };

  const handleCopyVisitorCredentials = async (text: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      showToast('success', t('visitorCredentialsCopied'));
    } else {
      showToast('error', t('errClipboardFailed'));
    }
  };

  // Vehicle handlers
  const handleAddVehicle = (input: {
    code: string;
    plate: string;
    trailerPlate?: string;
    type: VehicleType | '';
    status: VehicleStatus;
    licenseExpiryDate?: string;
    trailerLicenseExpiryDate?: string;
  }): boolean => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return false;
    }
    const cleanCode = input.code.trim();
    if (!cleanCode) {
      showToast('error', t('errEnterTruckCode'));
      return false;
    }
    if (!input.type) {
      showToast('error', t('errSelectTruckType'));
      return false;
    }
    if (
      vehicles.some((v) => v.code.toLowerCase() === cleanCode.toLowerCase())
    ) {
      showToast('error', t('errDuplicateTruckCode'));
      return false;
    }

    const cleanTrailerPlate = input.trailerPlate?.trim();
    const cleanLicense = input.licenseExpiryDate?.trim();
    const cleanTrailerLicense = input.trailerLicenseExpiryDate?.trim();
    const newVehicle: Vehicle = {
      id: generateId(),
      code: cleanCode,
      plate: input.plate.trim(),
      ...(cleanTrailerPlate ? { trailerPlate: cleanTrailerPlate } : {}),
      type: input.type,
      status: input.status,
      ...(cleanLicense ? { licenseExpiryDate: cleanLicense } : {}),
      ...(cleanTrailerLicense
        ? { trailerLicenseExpiryDate: cleanTrailerLicense }
        : {}),
    };

    if (isCloudActive && activeWorkspace) {
      void createVehicleDoc(activeWorkspace, newVehicle).catch(notifySyncError);
    } else {
      setVehicles((prev) => [newVehicle, ...prev]);
    }
    showToast('success', t('msgTruckAdded'));
    return true;
  };

  const handleUpdateVehicle = (id: string, patch: Partial<Vehicle>): boolean => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return false;
    }
    if (patch.code) {
      const duplicate = vehicles.some(
        (v) =>
          v.id !== id && v.code.toLowerCase() === patch.code!.toLowerCase()
      );
      if (duplicate) {
        showToast('error', t('errDuplicateTruckCode'));
        return false;
      }
    }
    if (isCloudActive && activeWorkspace) {
      void updateVehicleDoc(activeWorkspace.id, id, patch).catch(notifySyncError);
    } else {
      setVehicles((prev) =>
        prev.map((v) => (v.id === id ? { ...v, ...patch } : v))
      );
    }
    showToast('success', t('msgTruckUpdated'));
    return true;
  };

  const handleDeleteVehicle = (vehicle: Vehicle) => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    openConfirm({
      title: t('confirmDeleteTruckTitle'),
      message: `${t('confirmDeleteTruckMsg')} (${vehicle.code})؟`,
      confirmLabel: t('delete'),
      variant: 'danger',
      onConfirm: () => {
        if (isCloudActive && activeWorkspace) {
          void deleteVehicleDoc(activeWorkspace.id, vehicle.id).catch(notifySyncError);
        } else {
          setVehicles((prev) => prev.filter((v) => v.id !== vehicle.id));
        }
        showToast('info', t('msgTruckDeleted'));
      },
    });
  };

  const handleRestoreDefaultFleet = () => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    openConfirm({
      title: t('confirmRestoreFleetTitle'),
      message: t('confirmRestoreFleetMsg'),
      confirmLabel: t('save'),
      variant: 'primary',
      onConfirm: () => {
        const existingCodes = new Set(
          vehicles.map((v) => v.code.toUpperCase())
        );
        const additions: Vehicle[] = [];
        for (const item of DEFAULT_TRUCKS) {
          if (!existingCodes.has(item.code.toUpperCase())) {
            additions.push({
              id: generateId(),
              code: item.code,
              plate: item.plate,
              ...(item.trailerPlate ? { trailerPlate: item.trailerPlate } : {}),
              type: item.type,
              status: 'available',
              ...(item.licenseExpiryDate
                ? { licenseExpiryDate: item.licenseExpiryDate }
                : {}),
              ...(item.trailerLicenseExpiryDate
                ? { trailerLicenseExpiryDate: item.trailerLicenseExpiryDate }
                : {}),
            });
          }
        }
        if (isCloudActive && activeWorkspace) {
          void restoreVehiclesBatch(activeWorkspace, additions).catch(notifySyncError);
        } else {
          setVehicles((prev) => [...prev, ...additions]);
        }
        showToast('success', t('msgFleetRestored'));
      },
    });
  };

  // Trip handlers
  const handleAddTrip = (input: {
    truckId: string;
    driverName: string;
    cargo: string;
    item: string;
    berth: string;
    destination: string;
    tons: number;
    shift: ShiftType;
    date: string;
    points?: TripPoints;
  }): boolean => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return false;
    }
    if (!input.truckId) {
      showToast('error', t('errSelectTruckAndDriver'));
      return false;
    }
    if (Number.isNaN(input.tons) || input.tons < 0) {
      showToast('error', t('errInvalidTons'));
      return false;
    }
    const vehicle = vehicles.find((v) => v.id === input.truckId);
    if (!vehicle) {
      showToast('error', t('errInvalidTruckOrDriver'));
      return false;
    }

    const cleanDriver = input.driverName.trim();
    const matchedDriver = cleanDriver
      ? drivers.find(
          (d) => d.name.trim().toLowerCase() === cleanDriver.toLowerCase()
        )
      : undefined;

    const timeStr = new Date().toLocaleTimeString(
      lang === 'ar' ? 'ar-EG' : 'en-US',
      { hour: '2-digit', minute: '2-digit' }
    );

    const newTrip: Trip = {
      id: generateId(),
      date: input.date || todayDate,
      time: timeStr,
      truckId: vehicle.id,
      truck: vehicle.code,
      driverId: matchedDriver?.id ?? '',
      driver: cleanDriver,
      cargo: input.cargo.trim(),
      item: input.item.trim(),
      berth: input.berth.trim(),
      destination: input.destination.trim(),
      tons: input.tons,
      shift: input.shift,
      points: normalizeTripPoints(input.points),
    };

    if (isCloudActive && activeWorkspace && user) {
      void createTripDoc(activeWorkspace, user.uid, newTrip).catch(notifySyncError);
    } else {
      setTrips((prev) => [...prev, newTrip]);
    }

    const existingShiftState = shiftStates.find(
      (s) => s.vehicleId === vehicle.id || s.id === vehicle.id
    );
    const resetShiftState: ShiftVehicleState = {
      id: vehicle.id,
      vehicleId: vehicle.id,
      stage: 'yard',
      driverName: cleanDriver || existingShiftState?.driverName || '',
      cargo: input.cargo.trim() || existingShiftState?.cargo || '',
      item: input.item.trim() || existingShiftState?.item || '',
      berth: input.berth.trim() || existingShiftState?.berth || '',
      destination:
        input.destination.trim() || existingShiftState?.destination || '',
      shift: input.shift,
      stageStartedAtMs: Date.now(),
      nextAssignment: existingShiftState?.nextAssignment ?? '',
      notes: existingShiftState?.notes ?? '',
      updatedByName: (user?.displayName || user?.email || '').trim().slice(0, 80),
    };
    if (isCloudActive && activeWorkspace && user) {
      void upsertShiftVehicleStateDoc(
        activeWorkspace,
        resetShiftState,
        Boolean(existingShiftState)
      ).catch(notifySyncError);
    } else {
      setShiftStates((prev) => {
        const filtered = prev.filter(
          (s) => s.vehicleId !== vehicle.id && s.id !== vehicle.id
        );
        return [resetShiftState, ...filtered];
      });
    }

    showToast('success', t('msgTripSaved'));
    return true;
  };

  const handleSaveEditedTrip = (
    tripId: string,
    patch: Partial<Trip>
  ): boolean => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return false;
    }
    if (
      patch.tons !== undefined &&
      (Number.isNaN(patch.tons) || patch.tons < 0)
    ) {
      showToast('error', t('errInvalidTons'));
      return false;
    }

    let finalPatch: Partial<Trip> = patch;
    if (patch.driver !== undefined) {
      const cleanDriver = patch.driver.trim();
      const matchedDriver = cleanDriver
        ? drivers.find(
            (d) => d.name.trim().toLowerCase() === cleanDriver.toLowerCase()
          )
        : undefined;
      finalPatch = {
        ...patch,
        driver: cleanDriver,
        driverId: matchedDriver?.id ?? '',
      };
    }

    if (isCloudActive && activeWorkspace) {
      void updateTripDoc(activeWorkspace.id, tripId, finalPatch).catch(
        notifySyncError
      );
    } else {
      setTrips((prev) =>
        prev.map((tr) => (tr.id === tripId ? { ...tr, ...finalPatch } : tr))
      );
    }
    showToast('success', t('msgTripUpdated'));
    return true;
  };

  const handleDeleteTrip = (trip: Trip) => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    openConfirm({
      title: t('confirmDeleteTripTitle'),
      message: `${t('confirmDeleteTripMsg')} (${trip.truck})`,
      confirmLabel: t('delete'),
      variant: 'danger',
      onConfirm: () => {
        if (isCloudActive && activeWorkspace) {
          void deleteTripDoc(activeWorkspace.id, trip.id).catch(notifySyncError);
        } else {
          setTrips((prev) => prev.filter((tr) => tr.id !== trip.id));
        }
        showToast('info', t('msgTripDeleted'));
      },
    });
  };

  const handleClearDateTrips = (date: string) => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    openConfirm({
      title: t('confirmDeleteDayTitle'),
      message: `${t('confirmDeleteDayMsg')} (${date})؟`,
      confirmLabel: t('delete'),
      variant: 'danger',
      onConfirm: () => {
        if (isCloudActive && activeWorkspace) {
          const ids = trips
            .filter((tr) => tr.date === date)
            .map((tr) => tr.id);
          void clearTripsByIdsBatch(activeWorkspace.id, ids).catch(notifySyncError);
        } else {
          setTrips((prev) => prev.filter((tr) => tr.date !== date));
        }
        showToast('info', t('msgDayTripsDeleted'));
      },
    });
  };

  const handleQuickAssignVehicle = (vehicleId: string) => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    setPreselectedTruckId(vehicleId);
    setActivePage('trips');
  };

  // Clients & Daily Fleet Distribution handlers
  const actorDisplayName = (
    user?.displayName ||
    user?.email ||
    'Supervisor'
  )
    .trim()
    .slice(0, 80);

  const handleAddClient = (input: { name: string; notes?: string }): boolean => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return false;
    }
    const cleanName = input.name.trim();
    if (!cleanName) {
      showToast('error', t('errEnterClientName'));
      return false;
    }
    const norm = normalizeArabicText(cleanName);
    if (clients.some((c) => normalizeArabicText(c.name) === norm)) {
      showToast('error', t('errDuplicateClientName'));
      return false;
    }
    const newClient: FleetClient = {
      id: generateId(),
      name: cleanName,
      notes: (input.notes ?? '').trim(),
      createdByName: actorDisplayName,
      updatedByName: actorDisplayName,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
    if (isCloudActive && activeWorkspace && user) {
      void createClientDoc(
        activeWorkspace,
        user.uid,
        actorDisplayName,
        newClient
      ).catch(notifySyncError);
    } else {
      setClients((prev) =>
        [...prev, newClient].sort((a, b) => a.name.localeCompare(b.name, 'ar'))
      );
    }
    showToast('success', t('msgClientAdded'));
    return true;
  };

  const handleImportTripClients = (rawNames: string[]): number => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return 0;
    }
    const existingNorms = new Set(
      clients.map((c) => normalizeArabicText(c.name))
    );
    const toCreate: FleetClient[] = [];
    const now = Date.now();
    for (const raw of rawNames) {
      const clean = raw.trim();
      const norm = normalizeArabicText(clean);
      if (!clean || !norm || existingNorms.has(norm)) continue;
      existingNorms.add(norm);
      toCreate.push({
        id: generateId(),
        name: clean,
        notes: '',
        createdByName: actorDisplayName,
        updatedByName: actorDisplayName,
        createdAtMs: now,
        updatedAtMs: now,
      });
    }
    if (toCreate.length === 0) {
      showToast('info', t('msgNoNewTripClients'));
      return 0;
    }
    if (isCloudActive && activeWorkspace && user) {
      void importClientsBatch(
        activeWorkspace,
        user.uid,
        actorDisplayName,
        toCreate
      ).catch(notifySyncError);
    } else {
      setClients((prev) =>
        [...prev, ...toCreate].sort((a, b) => a.name.localeCompare(b.name, 'ar'))
      );
    }
    showToast(
      'success',
      `${t('msgClientsImported')} (${toCreate.length})`
    );
    return toCreate.length;
  };

  const handleUpdateClient = (
    id: string,
    patch: { name: string; notes?: string }
  ): boolean => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return false;
    }
    const cleanName = patch.name.trim();
    if (!cleanName) {
      showToast('error', t('errEnterClientName'));
      return false;
    }
    const norm = normalizeArabicText(cleanName);
    if (
      clients.some((c) => c.id !== id && normalizeArabicText(c.name) === norm)
    ) {
      showToast('error', t('errDuplicateClientName'));
      return false;
    }
    const cleanNotes = (patch.notes ?? '').trim();
    if (isCloudActive && activeWorkspace) {
      void updateClientDoc(activeWorkspace.id, id, actorDisplayName, {
        name: cleanName,
        notes: cleanNotes,
      }).catch(notifySyncError);
    } else {
      setClients((prev) =>
        prev.map((c) =>
          c.id === id
            ? {
                ...c,
                name: cleanName,
                notes: cleanNotes,
                updatedByName: actorDisplayName,
              }
            : c
        )
      );
    }
    showToast('success', t('msgClientUpdated'));
    return true;
  };

  const handleDeleteClient = (client: FleetClient) => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    const hasLinked =
      distributionGroups.some((g) => g.clientId === client.id) ||
      distributionItems.some((i) => i.clientId === client.id);
    if (hasLinked) {
      showToast('error', t('errClientHasDistributions'));
      return;
    }
    openConfirm({
      title: t('confirmDeleteClientTitle'),
      message: `${t('confirmDeleteClientMsg')} "${client.name}"؟`,
      confirmLabel: t('delete'),
      variant: 'danger',
      onConfirm: () => {
        if (isCloudActive && activeWorkspace) {
          void deleteClientDoc(activeWorkspace.id, client.id).catch(
            notifySyncError
          );
        } else {
          setClients((prev) => prev.filter((c) => c.id !== client.id));
        }
        showToast('info', t('msgClientDeleted'));
      },
    });
  };

  const handleEnsureDailyLedger = (date: string) => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    if (dailyLedgers.some((l) => l.date === date)) {
      showToast('info', t('msgLedgerCreated'));
      return;
    }
    const newLedger: DailyDistributionLedger = {
      id: date,
      date,
      notes: '',
      copiedFromDate: '',
      createdByName: actorDisplayName,
      updatedByName: actorDisplayName,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
    if (isCloudActive && activeWorkspace && user) {
      void createDailyLedgerDoc(
        activeWorkspace,
        user.uid,
        actorDisplayName,
        newLedger
      ).catch(notifySyncError);
    } else {
      setDailyLedgers((prev) => [newLedger, ...prev]);
    }
    showToast('success', t('msgLedgerCreated'));
  };

  const handleUpdateLedgerNotes = (date: string, notes: string) => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    const exists = dailyLedgers.some((l) => l.date === date);
    if (!exists) {
      const created: DailyDistributionLedger = {
        id: date,
        date,
        notes: notes.trim(),
        copiedFromDate: '',
        createdByName: actorDisplayName,
        updatedByName: actorDisplayName,
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };
      if (isCloudActive && activeWorkspace && user) {
        void createDailyLedgerDoc(
          activeWorkspace,
          user.uid,
          actorDisplayName,
          created
        ).catch(notifySyncError);
      } else {
        setDailyLedgers((prev) => [created, ...prev]);
      }
    } else if (isCloudActive && activeWorkspace) {
      void updateDailyLedgerDoc(
        activeWorkspace.id,
        date,
        actorDisplayName,
        notes.trim()
      ).catch(notifySyncError);
    } else {
      setDailyLedgers((prev) =>
        prev.map((l) =>
          l.date === date
            ? { ...l, notes: notes.trim(), updatedByName: actorDisplayName }
            : l
        )
      );
    }
    showToast('success', t('msgRowUpdated'));
  };

  const handleAddDistributionGroup = (input: {
    date: string;
    clientId: string;
    clientName?: string;
    cargoType?: string;
    notes?: string;
  }): boolean => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return false;
    }
    if (!input.clientId) {
      showToast('error', t('errSelectClientFirst'));
      return false;
    }

    let resolvedClient: FleetClient | undefined;
    let newClientToCreate: FleetClient | undefined;

    if (input.clientId.startsWith('trip_client::')) {
      const extractedName = (
        input.clientName ?? input.clientId.slice('trip_client::'.length)
      ).trim();
      if (!extractedName) {
        showToast('error', t('errSelectClientFirst'));
        return false;
      }
      const norm = normalizeArabicText(extractedName);
      resolvedClient = clients.find(
        (c) => normalizeArabicText(c.name) === norm
      );
      if (!resolvedClient) {
        const createdClient: FleetClient = {
          id: generateId(),
          name: extractedName,
          notes: '',
          createdByName: actorDisplayName,
          updatedByName: actorDisplayName,
          createdAtMs: Date.now(),
          updatedAtMs: Date.now(),
        };
        resolvedClient = createdClient;
        newClientToCreate = createdClient;
      }
    } else {
      resolvedClient = clients.find((c) => c.id === input.clientId);
    }

    if (!resolvedClient) {
      showToast('error', t('errSelectClientFirst'));
      return false;
    }

    const dayGroups = distributionGroups.filter((g) => g.date === input.date);
    const maxOrder = dayGroups.reduce(
      (max, g) => Math.max(max, g.orderIndex),
      -1
    );
    const cleanCargoType = (input.cargoType ?? '').trim();
    const newGroup: DistributionGroup = {
      id: generateId(),
      date: input.date,
      clientId: resolvedClient.id,
      clientName: resolvedClient.name,
      ...(cleanCargoType ? { cargoType: cleanCargoType } : {}),
      orderIndex: maxOrder + 1,
      notes: (input.notes ?? '').trim(),
      createdByName: actorDisplayName,
      updatedByName: actorDisplayName,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
    const ledgerMissing = !dailyLedgers.some((l) => l.date === input.date);
    if (isCloudActive && activeWorkspace && user) {
      void createDistributionGroupDoc(
        activeWorkspace,
        user.uid,
        actorDisplayName,
        newGroup,
        ledgerMissing,
        newClientToCreate
      ).catch(notifySyncError);
    } else {
      if (newClientToCreate) {
        setClients((prev) =>
          [...prev, newClientToCreate].sort((a, b) =>
            a.name.localeCompare(b.name, 'ar')
          )
        );
      }
      if (ledgerMissing) {
        setDailyLedgers((prev) => [
          {
            id: input.date,
            date: input.date,
            notes: '',
            createdByName: actorDisplayName,
            updatedByName: actorDisplayName,
          },
          ...prev,
        ]);
      }
      setDistributionGroups((prev) => [...prev, newGroup]);
    }
    showToast('success', t('msgGroupAdded'));
    return true;
  };

  const handleUpdateDistributionGroup = (
    groupId: string,
    patch: { cargoType?: string; notes?: string }
  ) => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    const docPatch: Partial<DistributionGroup> = {};
    if (patch.cargoType !== undefined) {
      docPatch.cargoType = patch.cargoType.trim();
    }
    if (patch.notes !== undefined) {
      docPatch.notes = patch.notes.trim();
    }
    if (isCloudActive && activeWorkspace) {
      void updateDistributionGroupDoc(
        activeWorkspace.id,
        groupId,
        actorDisplayName,
        docPatch
      ).catch(notifySyncError);
    } else {
      setDistributionGroups((prev) =>
        prev.map((g) =>
          g.id === groupId
            ? {
                ...g,
                ...(docPatch.cargoType !== undefined
                  ? { cargoType: docPatch.cargoType }
                  : {}),
                ...(docPatch.notes !== undefined
                  ? { notes: docPatch.notes }
                  : {}),
                updatedByName: actorDisplayName,
              }
            : g
        )
      );
    }
    showToast('success', t('msgRowUpdated'));
  };

  const handleDeleteDistributionGroup = (group: DistributionGroup) => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    openConfirm({
      title: t('distConfirmDeleteGroupTitle'),
      message: `${t('distConfirmDeleteGroupMsg')} (${group.clientName})`,
      confirmLabel: t('delete'),
      variant: 'danger',
      onConfirm: () => {
        const itemIds = distributionItems
          .filter((i) => i.groupId === group.id)
          .map((i) => i.id);
        if (isCloudActive && activeWorkspace) {
          void deleteDistributionGroupBundle(
            activeWorkspace.id,
            group.id,
            itemIds
          ).catch(notifySyncError);
        } else {
          setDistributionItems((prev) =>
            prev.filter((i) => i.groupId !== group.id)
          );
          setDistributionGroups((prev) => prev.filter((g) => g.id !== group.id));
        }
        showToast('info', t('msgGroupDeleted'));
      },
    });
  };

  const handleAddDistributionItem = (input: {
    date: string;
    groupId: string;
    driverId: string;
    driverName: string;
    vehicleId: string;
    notes?: string;
  }): boolean => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return false;
    }
    const cleanDriver = input.driverName.trim();
    if (!cleanDriver || !input.vehicleId) {
      showToast('error', t('errSelectDriverAndVehicle'));
      return false;
    }
    const group = distributionGroups.find((g) => g.id === input.groupId);
    const vehicle = vehicles.find((v) => v.id === input.vehicleId);
    if (!group || !vehicle) {
      showToast('error', t('errSelectDriverAndVehicle'));
      return false;
    }
    const existingActive = distributionItems.find(
      (i) => i.date === input.date && i.vehicleId === vehicle.id
    );
    if (existingActive) {
      showToast(
        'error',
        `${t('errDuplicateActiveVehicle')} (${vehicle.code} — ${existingActive.clientName})`
      );
      return false;
    }
    const matchedDriver = drivers.find(
      (d) =>
        d.id === input.driverId ||
        normalizeArabicText(d.name) === normalizeArabicText(cleanDriver)
    );
    const groupItems = distributionItems.filter(
      (i) => i.groupId === group.id
    );
    const maxOrder = groupItems.reduce(
      (max, i) => Math.max(max, i.orderIndex),
      -1
    );
    const now = Date.now();
    const itemId = generateId();
    const newItem: DistributionItem = {
      id: itemId,
      date: input.date,
      groupId: group.id,
      clientId: group.clientId,
      clientName: group.clientName,
      driverId: matchedDriver?.id ?? '',
      driverName: cleanDriver,
      vehicleId: vehicle.id,
      vehicleCode: vehicle.code,
      vehiclePlate: vehicle.plate,
      ...(vehicle.trailerPlate ? { trailerPlate: vehicle.trailerPlate } : {}),
      status: 'loading_vessel',
      statusStartedAtMs: now,
      unloadingStartedAtMs: 0,
      unloadingTotalMs: 0,
      orderIndex: maxOrder + 1,
      notes: (input.notes ?? '').trim(),
      createdByName: actorDisplayName,
      updatedByName: actorDisplayName,
      createdAtMs: now,
      updatedAtMs: now,
    };
    const initialLog: DistributionHistoryEntry = {
      id: generateId(),
      date: input.date,
      itemId,
      groupId: group.id,
      clientId: group.clientId,
      clientName: group.clientName,
      vehicleId: vehicle.id,
      vehicleCode: vehicle.code,
      vehiclePlate: vehicle.plate,
      driverName: cleanDriver,
      fromStatus: '',
      toStatus: 'loading_vessel',
      durationMs: 0,
      changedAtMs: now,
      changedByName: actorDisplayName,
      changedByUid: user?.uid ?? 'local',
      notes: (input.notes ?? '').trim(),
    };
    if (isCloudActive && activeWorkspace && user) {
      void createDistributionItemWithHistoryBatch(
        activeWorkspace,
        user.uid,
        actorDisplayName,
        newItem,
        initialLog
      ).catch(notifySyncError);
    } else {
      setDistributionItems((prev) => [...prev, newItem]);
      setDistributionHistory((prev) => [initialLog, ...prev]);
    }
    showToast('success', t('msgRowAdded'));
    return true;
  };

  const handleUpdateDistributionItem = (
    itemId: string,
    patch: { notes?: string }
  ) => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    const cleanNotes = (patch.notes ?? '').trim();
    if (isCloudActive && activeWorkspace) {
      void updateDistributionItemDoc(
        activeWorkspace.id,
        itemId,
        actorDisplayName,
        { notes: cleanNotes }
      ).catch(notifySyncError);
    } else {
      setDistributionItems((prev) =>
        prev.map((i) =>
          i.id === itemId
            ? { ...i, notes: cleanNotes, updatedByName: actorDisplayName }
            : i
        )
      );
    }
    showToast('success', t('msgRowUpdated'));
  };

  const handleMoveDistributionItem = (
    item: DistributionItem,
    targetGroupId: string
  ) => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    const targetGroup = distributionGroups.find((g) => g.id === targetGroupId);
    if (!targetGroup || targetGroup.id === item.groupId) return;
    const targetItems = distributionItems.filter(
      (i) => i.groupId === targetGroup.id
    );
    const nextOrder =
      targetItems.reduce((max, i) => Math.max(max, i.orderIndex), -1) + 1;
    if (isCloudActive && activeWorkspace) {
      void updateDistributionItemDoc(
        activeWorkspace.id,
        item.id,
        actorDisplayName,
        {
          groupId: targetGroup.id,
          clientId: targetGroup.clientId,
          clientName: targetGroup.clientName,
          orderIndex: nextOrder,
        }
      ).catch(notifySyncError);
    } else {
      setDistributionItems((prev) =>
        prev.map((i) =>
          i.id === item.id
            ? {
                ...i,
                groupId: targetGroup.id,
                clientId: targetGroup.clientId,
                clientName: targetGroup.clientName,
                orderIndex: nextOrder,
                updatedByName: actorDisplayName,
              }
            : i
        )
      );
    }
    showToast('success', t('msgRowMoved'));
  };

  const handleReorderGroupItems = (
    groupId: string,
    orderedItemIds: string[]
  ) => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    const updates = orderedItemIds.map((id, idx) => ({ id, orderIndex: idx }));
    if (isCloudActive && activeWorkspace) {
      void reorderDistributionItemsBatch(
        activeWorkspace.id,
        actorDisplayName,
        updates
      ).catch(notifySyncError);
    } else {
      const orderMap = new Map<string, number>();
      updates.forEach((u) => orderMap.set(u.id, u.orderIndex));
      setDistributionItems((prev) =>
        prev.map((i) =>
          i.groupId === groupId && orderMap.has(i.id)
            ? { ...i, orderIndex: orderMap.get(i.id)! }
            : i
        )
      );
    }
  };

  const handleDeleteDistributionItem = (item: DistributionItem) => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    openConfirm({
      title: t('distConfirmDeleteRowTitle'),
      message: `${t('distConfirmDeleteRowMsg')} (${item.driverName} — ${item.vehicleCode})`,
      confirmLabel: t('delete'),
      variant: 'danger',
      onConfirm: () => {
        if (isCloudActive && activeWorkspace) {
          void deleteDistributionItemDoc(activeWorkspace.id, item.id).catch(
            notifySyncError
          );
        } else {
          setDistributionItems((prev) => prev.filter((i) => i.id !== item.id));
        }
        showToast('info', t('msgRowDeleted'));
      },
    });
  };

  const handleChangeDistributionItemStatus = (
    item: DistributionItem,
    nextStatus: DistributionStatus
  ) => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    if (item.status === nextStatus) return;

    const now = Date.now();
    const prevStageDuration = Math.max(
      0,
      now - (item.statusStartedAtMs || now)
    );

    let nextUnloadingTotalMs = item.unloadingTotalMs || 0;
    if (item.status === 'unloading') {
      const unloadStart = item.unloadingStartedAtMs || item.statusStartedAtMs;
      nextUnloadingTotalMs += Math.max(0, now - unloadStart);
    }
    const nextUnloadingStartedAtMs = nextStatus === 'unloading' ? now : 0;

    const logEntry: DistributionHistoryEntry = {
      id: generateId(),
      date: item.date,
      itemId: item.id,
      groupId: item.groupId,
      clientId: item.clientId,
      clientName: item.clientName,
      vehicleId: item.vehicleId,
      vehicleCode: item.vehicleCode,
      vehiclePlate: item.vehiclePlate,
      driverName: item.driverName,
      fromStatus: item.status,
      toStatus: nextStatus,
      durationMs: prevStageDuration,
      changedAtMs: now,
      changedByName: actorDisplayName,
      changedByUid: user?.uid ?? 'local',
    };

    if (isCloudActive && activeWorkspace && user) {
      void changeDistributionItemStatusBatch(
        activeWorkspace,
        user.uid,
        actorDisplayName,
        item,
        nextStatus,
        now,
        nextUnloadingStartedAtMs,
        nextUnloadingTotalMs,
        logEntry
      ).catch(notifySyncError);
    } else {
      setDistributionItems((prev) =>
        prev.map((i) =>
          i.id === item.id
            ? {
                ...i,
                status: nextStatus,
                statusStartedAtMs: now,
                unloadingStartedAtMs: nextUnloadingStartedAtMs,
                unloadingTotalMs: nextUnloadingTotalMs,
                updatedByName: actorDisplayName,
              }
            : i
        )
      );
      setDistributionHistory((prev) => [logEntry, ...prev]);
    }
    showToast('success', t('msgStatusUpdated'));
  };

  const handleCopyPreviousDay = (targetDate: string, sourceDate: string) => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    const sourceGroups = distributionGroups
      .filter((g) => g.date === sourceDate)
      .sort((a, b) => a.orderIndex - b.orderIndex);
    if (sourceGroups.length === 0) {
      showToast('error', t('errNoPrevDayToCopy'));
      return;
    }
    const existingTargetGroups = distributionGroups.filter(
      (g) => g.date === targetDate
    );
    const existingTargetVehicleIds = new Set(
      distributionItems
        .filter((i) => i.date === targetDate)
        .map((i) => i.vehicleId)
    );
    let nextGroupOrder =
      existingTargetGroups.reduce((max, g) => Math.max(max, g.orderIndex), -1) +
      1;
    const now = Date.now();
    const newGroups: DistributionGroup[] = [];
    const newItems: DistributionItem[] = [];
    const newLogs: DistributionHistoryEntry[] = [];

    for (const srcGroup of sourceGroups) {
      const newGroupId = generateId();
      newGroups.push({
        id: newGroupId,
        date: targetDate,
        clientId: srcGroup.clientId,
        clientName: srcGroup.clientName,
        ...(srcGroup.cargoType ? { cargoType: srcGroup.cargoType } : {}),
        orderIndex: nextGroupOrder++,
        notes: srcGroup.notes ?? '',
        createdByName: actorDisplayName,
        updatedByName: actorDisplayName,
        createdAtMs: now,
        updatedAtMs: now,
      });

      const srcItems = distributionItems
        .filter((i) => i.groupId === srcGroup.id)
        .sort((a, b) => a.orderIndex - b.orderIndex);
      let itemOrder = 0;
      for (const srcItem of srcItems) {
        if (existingTargetVehicleIds.has(srcItem.vehicleId)) continue;
        existingTargetVehicleIds.add(srcItem.vehicleId);
        const newItemId = generateId();
        newItems.push({
          id: newItemId,
          date: targetDate,
          groupId: newGroupId,
          clientId: srcGroup.clientId,
          clientName: srcGroup.clientName,
          driverId: srcItem.driverId,
          driverName: srcItem.driverName,
          vehicleId: srcItem.vehicleId,
          vehicleCode: srcItem.vehicleCode,
          vehiclePlate: srcItem.vehiclePlate,
          ...(srcItem.trailerPlate
            ? { trailerPlate: srcItem.trailerPlate }
            : {}),
          status: 'loading_vessel',
          statusStartedAtMs: now,
          unloadingStartedAtMs: 0,
          unloadingTotalMs: 0,
          orderIndex: itemOrder++,
          notes: srcItem.notes ?? '',
          createdByName: actorDisplayName,
          updatedByName: actorDisplayName,
          createdAtMs: now,
          updatedAtMs: now,
        });
        newLogs.push({
          id: generateId(),
          date: targetDate,
          itemId: newItemId,
          groupId: newGroupId,
          clientId: srcGroup.clientId,
          clientName: srcGroup.clientName,
          vehicleId: srcItem.vehicleId,
          vehicleCode: srcItem.vehicleCode,
          vehiclePlate: srcItem.vehiclePlate,
          driverName: srcItem.driverName,
          fromStatus: '',
          toStatus: 'loading_vessel',
          durationMs: 0,
          changedAtMs: now,
          changedByName: actorDisplayName,
          changedByUid: user?.uid ?? 'local',
          notes: srcItem.notes ?? '',
        });
      }
    }

    const targetLedgerExists = dailyLedgers.some((l) => l.date === targetDate);
    if (isCloudActive && activeWorkspace && user) {
      void copyPreviousDayDistributionsBatch(
        activeWorkspace,
        user.uid,
        actorDisplayName,
        targetDate,
        sourceDate,
        targetLedgerExists,
        newGroups,
        newItems,
        newLogs
      ).catch(notifySyncError);
    } else {
      if (!targetLedgerExists) {
        setDailyLedgers((prev) => [
          {
            id: targetDate,
            date: targetDate,
            notes: '',
            copiedFromDate: sourceDate,
            createdByName: actorDisplayName,
            updatedByName: actorDisplayName,
          },
          ...prev,
        ]);
      }
      setDistributionGroups((prev) => [...prev, ...newGroups]);
      setDistributionItems((prev) => [...prev, ...newItems]);
      setDistributionHistory((prev) => [...newLogs, ...prev]);
    }
    showToast('success', t('msgCopiedPrevDay'));
  };

  // Internal Storage handlers
  const handleAddInternalStorage = (input: {
    date: string;
    truckNumber: string;
    driverName: string;
    tripsCount: number;
    vesselName: string;
    cargoType: string;
  }): boolean => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return false;
    }
    const cleanTruck = input.truckNumber.trim();
    const cleanDriver = input.driverName.trim();
    if (!cleanTruck) {
      showToast('error', t('errEnterTruckNumber'));
      return false;
    }
    if (Number.isNaN(input.tripsCount) || input.tripsCount < 0) {
      showToast('error', t('errInvalidTripsCount'));
      return false;
    }

    const newRecord: InternalStorageRecord = {
      id: generateId(),
      date: input.date || todayDate,
      truckNumber: cleanTruck,
      driverName: cleanDriver,
      tripsCount: Math.round(input.tripsCount),
      vesselName: input.vesselName.trim(),
      cargoType: input.cargoType.trim(),
    };

    if (isCloudActive && activeWorkspace && user) {
      void createInternalStorageDoc(activeWorkspace, user.uid, newRecord).catch(
        notifySyncError
      );
    } else {
      setInternalStorage((prev) => [newRecord, ...prev]);
    }
    showToast('success', t('msgInternalStorageAdded'));
    return true;
  };

  const handleUpdateInternalStorage = (
    id: string,
    patch: Partial<InternalStorageRecord>
  ): boolean => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return false;
    }
    if (patch.truckNumber !== undefined && !patch.truckNumber.trim()) {
      showToast('error', t('errEnterTruckNumber'));
      return false;
    }
    if (
      patch.tripsCount !== undefined &&
      (Number.isNaN(patch.tripsCount) || patch.tripsCount < 0)
    ) {
      showToast('error', t('errInvalidTripsCount'));
      return false;
    }

    const normalizedPatch: Partial<InternalStorageRecord> = { ...patch };
    if (normalizedPatch.tripsCount !== undefined) {
      normalizedPatch.tripsCount = Math.round(normalizedPatch.tripsCount);
    }

    if (isCloudActive && activeWorkspace) {
      void updateInternalStorageDoc(
        activeWorkspace.id,
        id,
        normalizedPatch
      ).catch(notifySyncError);
    } else {
      setInternalStorage((prev) =>
        prev.map((r) => (r.id === id ? { ...r, ...normalizedPatch } : r))
      );
    }
    showToast('success', t('msgInternalStorageUpdated'));
    return true;
  };

  const handleDeleteInternalStorage = (record: InternalStorageRecord) => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    openConfirm({
      title: t('confirmDeleteInternalTitle'),
      message: `${t('confirmDeleteInternalMsg')} (${record.truckNumber})؟`,
      confirmLabel: t('delete'),
      variant: 'danger',
      onConfirm: () => {
        if (isCloudActive && activeWorkspace) {
          void deleteInternalStorageDoc(activeWorkspace.id, record.id).catch(
            notifySyncError
          );
        } else {
          setInternalStorage((prev) => prev.filter((r) => r.id !== record.id));
        }
        showToast('info', t('msgInternalStorageDeleted'));
      },
    });
  };

  // Weekly Vehicles Report handlers
  const handleAddWeeklyTrip = (input: {
    date: string;
    truckCode: string;
    driverName: string;
    distribution: string;
  }): boolean => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return false;
    }
    const cleanTruck = resolveVehicleCode(input.truckCode, vehicles);
    const cleanDriver = input.driverName.trim();
    const cleanDist = input.distribution.trim();
    if (!cleanTruck) {
      showToast('error', t('errWeeklyEnterTruck'));
      return false;
    }
    if (!cleanDriver) {
      showToast('error', t('errWeeklyEnterDriver'));
      return false;
    }
    if (!cleanDist) {
      showToast('error', t('errWeeklyEnterDistribution'));
      return false;
    }

    const newRecord: WeeklyTripRecord = {
      id: generateId(),
      date: input.date || todayDate,
      truckCode: cleanTruck,
      driverName: cleanDriver,
      distribution: cleanDist,
    };

    if (isCloudActive && activeWorkspace && user) {
      void createWeeklyTripDoc(activeWorkspace, user.uid, newRecord).catch(
        notifySyncError
      );
    } else {
      setWeeklyTrips((prev) => [newRecord, ...prev]);
    }
    showToast('success', t('msgWeeklyTripAdded'));
    return true;
  };

  const handleUpdateWeeklyTrip = (
    id: string,
    patch: Partial<WeeklyTripRecord>
  ): boolean => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return false;
    }
    if (patch.truckCode !== undefined && !patch.truckCode.trim()) {
      showToast('error', t('errWeeklyEnterTruck'));
      return false;
    }
    if (patch.driverName !== undefined && !patch.driverName.trim()) {
      showToast('error', t('errWeeklyEnterDriver'));
      return false;
    }
    if (patch.distribution !== undefined && !patch.distribution.trim()) {
      showToast('error', t('errWeeklyEnterDistribution'));
      return false;
    }

    const normalizedPatch: Partial<WeeklyTripRecord> = { ...patch };
    if (normalizedPatch.truckCode !== undefined) {
      normalizedPatch.truckCode = resolveVehicleCode(
        normalizedPatch.truckCode,
        vehicles
      );
    }

    if (isCloudActive && activeWorkspace) {
      void updateWeeklyTripDoc(activeWorkspace.id, id, normalizedPatch).catch(
        notifySyncError
      );
    } else {
      setWeeklyTrips((prev) =>
        prev.map((r) => (r.id === id ? { ...r, ...normalizedPatch } : r))
      );
    }
    showToast('success', t('msgWeeklyTripUpdated'));
    return true;
  };

  const handleDeleteWeeklyTrip = (record: WeeklyTripRecord) => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    openConfirm({
      title: t('confirmDeleteWeeklyTitle'),
      message: `${t('confirmDeleteWeeklyMsg')} (${record.truckCode} — ${record.driverName})`,
      confirmLabel: t('delete'),
      variant: 'danger',
      onConfirm: () => {
        if (isCloudActive && activeWorkspace) {
          void deleteWeeklyTripDoc(activeWorkspace.id, record.id).catch(
            notifySyncError
          );
        } else {
          setWeeklyTrips((prev) => prev.filter((r) => r.id !== record.id));
        }
        showToast('info', t('msgWeeklyTripDeleted'));
      },
    });
  };

  // Unified Directory handlers
  const handleAddCatalogItem = (input: {
    category: CatalogCategory;
    name: string;
    defaultPoints?: TripPoints;
    notes?: string;
  }): boolean => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return false;
    }
    const cleanName = input.name.trim();
    if (!cleanName) {
      showToast('error', t('errEnterCatalogName'));
      return false;
    }
    const normNew = normalizeArabicText(cleanName);
    const duplicate = catalogItems.some(
      (item) =>
        item.category === input.category &&
        normalizeArabicText(item.name) === normNew
    );
    if (duplicate) {
      showToast('error', t('errDuplicateCatalogItem'));
      return false;
    }

    const cleanNotes = input.notes?.trim();
    const newItem: CatalogItem = {
      id: generateId(),
      category: input.category,
      name: cleanName,
      ...(input.category === 'destination'
        ? { defaultPoints: normalizeTripPoints(input.defaultPoints) }
        : {}),
      ...(cleanNotes ? { notes: cleanNotes } : {}),
    };

    if (isCloudActive && activeWorkspace && user) {
      void createCatalogItemDoc(activeWorkspace, user.uid, newItem).catch(
        notifySyncError
      );
    } else {
      setCatalogItems((prev) => [...prev, newItem]);
    }
    showToast('success', t('msgCatalogAdded'));
    return true;
  };

  const handleUpdateCatalogItem = (
    id: string,
    patch: Partial<CatalogItem>
  ): boolean => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return false;
    }
    const existing = catalogItems.find((c) => c.id === id);
    if (!existing) return false;

    const nextCategory = patch.category ?? existing.category;
    const nextName =
      patch.name !== undefined ? patch.name.trim() : existing.name.trim();
    if (!nextName) {
      showToast('error', t('errEnterCatalogName'));
      return false;
    }
    const normNext = normalizeArabicText(nextName);
    const duplicate = catalogItems.some(
      (item) =>
        item.id !== id &&
        item.category === nextCategory &&
        normalizeArabicText(item.name) === normNext
    );
    if (duplicate) {
      showToast('error', t('errDuplicateCatalogItem'));
      return false;
    }

    const finalPatch: Partial<CatalogItem> = {
      ...patch,
      category: nextCategory,
      name: nextName,
      ...(patch.notes !== undefined ? { notes: patch.notes.trim() } : {}),
      ...(nextCategory === 'destination' && patch.defaultPoints !== undefined
        ? { defaultPoints: normalizeTripPoints(patch.defaultPoints) }
        : {}),
    };

    if (isCloudActive && activeWorkspace) {
      void updateCatalogItemDoc(activeWorkspace.id, id, finalPatch).catch(
        notifySyncError
      );
    } else {
      setCatalogItems((prev) =>
        prev.map((c) => (c.id === id ? { ...c, ...finalPatch } : c))
      );
    }
    showToast('success', t('msgCatalogUpdated'));
    return true;
  };

  const handleDeleteCatalogItem = (item: CatalogItem) => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    openConfirm({
      title: t('confirmDeleteCatalogTitle'),
      message: `${t('confirmDeleteCatalogMsg')} (${item.name})`,
      confirmLabel: t('delete'),
      variant: 'danger',
      onConfirm: () => {
        if (isCloudActive && activeWorkspace) {
          void deleteCatalogItemDoc(activeWorkspace.id, item.id).catch(
            notifySyncError
          );
        } else {
          setCatalogItems((prev) => prev.filter((c) => c.id !== item.id));
        }
        showToast('info', t('msgCatalogDeleted'));
      },
    });
  };

  const handleRestoreDefaultCatalog = () => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    const existingSet = new Set(
      catalogItems.map((c) => `${c.category}__${normalizeArabicText(c.name)}`)
    );
    const additions: CatalogItem[] = [];
    for (const seed of DEFAULT_CATALOG_SEEDS) {
      const key = `${seed.category}__${normalizeArabicText(seed.name)}`;
      if (!existingSet.has(key)) {
        existingSet.add(key);
        additions.push({
          id: generateId(),
          category: seed.category,
          name: seed.name,
          ...(seed.category === 'destination'
            ? { defaultPoints: normalizeTripPoints(seed.defaultPoints) }
            : {}),
          ...(seed.notes ? { notes: seed.notes } : {}),
        });
      }
    }
    if (additions.length === 0) {
      showToast('info', t('msgCatalogDefaultsRestored'));
      return;
    }
    if (isCloudActive && activeWorkspace && user) {
      void restoreCatalogItemsBatch(activeWorkspace, user.uid, additions).catch(
        notifySyncError
      );
    } else {
      setCatalogItems((prev) => [...prev, ...additions]);
    }
    showToast('success', t('msgCatalogDefaultsRestored'));
  };

  const handleUnifyCatalogName = (input: {
    category: CatalogCategory;
    sourceVariant: string;
    targetName: string;
  }) => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    const srcClean = input.sourceVariant.trim();
    const tgtClean = input.targetName.trim();
    if (!srcClean || !tgtClean || srcClean === tgtClean) return;

    const srcLower = srcClean.toLowerCase();
    const tripIds: string[] = [];
    const weeklyIds: string[] = [];
    const internalIds: string[] = [];

    for (const tr of trips) {
      const val =
        input.category === 'destination'
          ? tr.destination
          : input.category === 'vessel'
            ? tr.cargo
            : input.category === 'item'
              ? tr.item
              : tr.berth;
      if (val.trim().toLowerCase() === srcLower) {
        tripIds.push(tr.id);
      }
    }

    if (input.category === 'destination') {
      for (const wr of weeklyTrips) {
        if (wr.distribution.trim().toLowerCase() === srcLower) {
          weeklyIds.push(wr.id);
        }
      }
    }

    if (input.category === 'vessel' || input.category === 'item') {
      for (const ir of internalStorage) {
        const val =
          input.category === 'vessel' ? ir.vesselName : ir.cargoType;
        if (val.trim().toLowerCase() === srcLower) {
          internalIds.push(ir.id);
        }
      }
    }

    const totalMatched =
      tripIds.length + weeklyIds.length + internalIds.length;
    if (totalMatched === 0) {
      showToast('info', t('directoryUnifyNoMatches'));
      return;
    }

    if (isCloudActive && activeWorkspace) {
      void unifyCatalogNameBatch(
        activeWorkspace.id,
        input.category,
        tgtClean,
        tripIds,
        weeklyIds,
        internalIds
      ).catch(notifySyncError);
    } else {
      if (tripIds.length > 0) {
        const idSet = new Set(tripIds);
        setTrips((prev) =>
          prev.map((tr) => {
            if (!idSet.has(tr.id)) return tr;
            if (input.category === 'destination') {
              return { ...tr, destination: tgtClean };
            }
            if (input.category === 'vessel') return { ...tr, cargo: tgtClean };
            if (input.category === 'item') return { ...tr, item: tgtClean };
            return { ...tr, berth: tgtClean };
          })
        );
      }
      if (weeklyIds.length > 0) {
        const idSet = new Set(weeklyIds);
        setWeeklyTrips((prev) =>
          prev.map((wr) =>
            idSet.has(wr.id) ? { ...wr, distribution: tgtClean } : wr
          )
        );
      }
      if (internalIds.length > 0) {
        const idSet = new Set(internalIds);
        setInternalStorage((prev) =>
          prev.map((ir) => {
            if (!idSet.has(ir.id)) return ir;
            return input.category === 'vessel'
              ? { ...ir, vesselName: tgtClean }
              : { ...ir, cargoType: tgtClean };
          })
        );
      }
    }
    showToast('success', `${t('directoryUnifySuccess')} (${totalMatched})`);
  };

  // Driver Port Authorizations handlers
  const handleSaveAuthorization = (input: {
    id?: string;
    company: AuthorizationCompany;
    driverName: string;
    vehiclePlate: string;
    trailerPlate: string;
    startDate: string;
    endDate: string;
    nationalId?: string;
    truckCode?: string;
    showStamp: boolean;
  }): boolean => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return false;
    }
    const cleanDriver = input.driverName.trim();
    const cleanPlate = input.vehiclePlate.trim();
    if (!cleanDriver || !cleanPlate) {
      showToast('error', t('errAuthMissingFields'));
      return false;
    }
    const cleanTrailer = input.trailerPlate.trim();
    const cleanNationalId = input.nationalId?.trim() ?? '';
    const cleanTruckCode = input.truckCode?.trim() ?? '';
    const safeStart = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(input.startDate)
      ? input.startDate
      : todayDate;
    const safeEnd = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(input.endDate)
      ? input.endDate
      : safeStart;

    if (input.id) {
      const existing = authorizations.find((a) => a.id === input.id);
      if (existing) {
        const patch: Partial<DriverAuthorization> = {
          company: input.company,
          driverName: cleanDriver,
          vehiclePlate: cleanPlate,
          trailerPlate: cleanTrailer,
          startDate: safeStart,
          endDate: safeEnd,
          nationalId: cleanNationalId,
          truckCode: cleanTruckCode,
          showStamp: input.showStamp,
        };
        if (isCloudActive && activeWorkspace) {
          void updateAuthorizationDoc(
            activeWorkspace.id,
            existing.id,
            patch
          ).catch(notifySyncError);
        } else {
          setAuthorizations((prev) =>
            prev.map((a) => (a.id === existing.id ? { ...a, ...patch } : a))
          );
        }
        showToast('success', t('msgAuthUpdated'));
        return true;
      }
    }

    const newRecord: DriverAuthorization = {
      id: generateId(),
      company: input.company,
      driverName: cleanDriver,
      vehiclePlate: cleanPlate,
      trailerPlate: cleanTrailer,
      startDate: safeStart,
      endDate: safeEnd,
      ...(cleanNationalId ? { nationalId: cleanNationalId } : {}),
      ...(cleanTruckCode ? { truckCode: cleanTruckCode } : {}),
      showStamp: input.showStamp,
    };

    if (isCloudActive && activeWorkspace && user) {
      void createAuthorizationDoc(activeWorkspace, user.uid, newRecord).catch(
        notifySyncError
      );
    } else {
      setAuthorizations((prev) => [newRecord, ...prev]);
    }
    showToast('success', t('msgAuthSaved'));
    return true;
  };

  const handleDeleteAuthorization = (record: DriverAuthorization) => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    openConfirm({
      title: t('confirmDeleteAuthTitle'),
      message: `${t('confirmDeleteAuthMsg')} (${record.driverName} — ${record.vehiclePlate})`,
      confirmLabel: t('delete'),
      variant: 'danger',
      onConfirm: () => {
        if (isCloudActive && activeWorkspace) {
          void deleteAuthorizationDoc(activeWorkspace.id, record.id).catch(
            notifySyncError
          );
        } else {
          setAuthorizations((prev) => prev.filter((a) => a.id !== record.id));
        }
        showToast('info', t('msgAuthDeleted'));
      },
    });
  };

  const handleUpsertSavedLicense = (input: {
    id?: string;
    company: AuthorizationCompany;
    driverName: string;
    nationalId: string;
    vehiclePlate: string;
    trailerPlate: string;
    truckCode?: string;
    photoFingerprints: string[];
    notes?: string;
  }): string | null => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return null;
    }
    const cleanDriver = input.driverName.trim().slice(0, 100);
    const cleanPlate = input.vehiclePlate.trim().slice(0, 40);
    const cleanTrailer = input.trailerPlate.trim().slice(0, 40);
    const cleanId = input.nationalId.trim().slice(0, 25);
    const cleanCode = (input.truckCode || '').trim().slice(0, 30);
    const cleanNotes = (input.notes || '').trim().slice(0, 160);

    if (!cleanDriver) {
      showToast('error', t('errEnterDriverName'));
      return null;
    }

    const normName = normalizeArabicText(cleanDriver);
    const existing =
      (input.id ? savedLicenses.find((l) => l.id === input.id) : undefined) ||
      (cleanId.length >= 8
        ? savedLicenses.find((l) => l.nationalId === cleanId)
        : undefined) ||
      savedLicenses.find(
        (l) => normalizeArabicText(l.driverName) === normName
      );

    const mergeFingerprints = (a: string[], b: string[]): string[] => {
      const merged: string[] = [];
      const seen = new Set<string>();
      for (const item of [...b, ...a]) {
        const clean = item.trim().slice(0, 80);
        if (clean && !seen.has(clean)) {
          seen.add(clean);
          merged.push(clean);
          if (merged.length >= 8) break;
        }
      }
      return merged;
    };

    if (existing) {
      const nextFps = mergeFingerprints(
        existing.photoFingerprints || [],
        input.photoFingerprints || []
      );
      const patch: Partial<SavedDriverLicense> = {
        company: input.company,
        driverName: cleanDriver,
        nationalId: cleanId || existing.nationalId,
        vehiclePlate: cleanPlate || existing.vehiclePlate,
        trailerPlate: cleanTrailer || existing.trailerPlate,
        truckCode: cleanCode || existing.truckCode || '',
        photoFingerprints: nextFps,
        notes: cleanNotes || existing.notes || '',
      };

      const unchanged =
        existing.company === patch.company &&
        existing.driverName === patch.driverName &&
        existing.nationalId === patch.nationalId &&
        existing.vehiclePlate === patch.vehiclePlate &&
        existing.trailerPlate === patch.trailerPlate &&
        (existing.truckCode || '') === (patch.truckCode || '') &&
        (existing.notes || '') === (patch.notes || '') &&
        JSON.stringify(existing.photoFingerprints) ===
          JSON.stringify(patch.photoFingerprints);

      if (!unchanged) {
        if (isCloudActive && activeWorkspace) {
          void updateSavedLicenseDoc(
            activeWorkspace.id,
            existing.id,
            patch
          ).catch(notifySyncError);
        } else {
          setSavedLicenses((prev) =>
            prev.map((l) =>
              l.id === existing.id
                ? { ...l, ...patch, updatedAtMs: Date.now() }
                : l
            )
          );
        }
      }
      return existing.id;
    }

    const newRecord: SavedDriverLicense = {
      id: generateId(),
      company: input.company,
      driverName: cleanDriver,
      nationalId: cleanId,
      vehiclePlate: cleanPlate,
      trailerPlate: cleanTrailer,
      ...(cleanCode ? { truckCode: cleanCode } : {}),
      photoFingerprints: mergeFingerprints([], input.photoFingerprints || []),
      ...(cleanNotes ? { notes: cleanNotes } : {}),
      updatedAtMs: Date.now(),
    };

    if (isCloudActive && activeWorkspace && user) {
      void createSavedLicenseDoc(activeWorkspace, user.uid, newRecord).catch(
        notifySyncError
      );
    } else {
      setSavedLicenses((prev) => [newRecord, ...prev]);
    }
    return newRecord.id;
  };

  const handleDeleteSavedLicense = (
    record: SavedDriverLicense,
    onDeleted?: () => void
  ) => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    openConfirm({
      title: t('confirmDeleteSavedLicenseTitle'),
      message: `${t('confirmDeleteSavedLicenseMsg')} (${record.driverName})`,
      confirmLabel: t('delete'),
      variant: 'danger',
      onConfirm: () => {
        if (isCloudActive && activeWorkspace) {
          void deleteSavedLicenseDoc(activeWorkspace.id, record.id).catch(
            notifySyncError
          );
        } else {
          setSavedLicenses((prev) => prev.filter((l) => l.id !== record.id));
        }
        onDeleted?.();
        showToast('info', t('msgSavedLicenseDeleted'));
      },
    });
  };

  // Backup Export / Import (Owner Only)
  const handleExportBackup = () => {
    if (!isOwner) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      vehicles,
      drivers,
      trips,
      internalStorage,
      weeklyTrips,
      catalogItems,
      authorizations,
      savedLicenses,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fleet-backup-${todayDate}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('success', t('msgBackupExported'));
  };

  const handleImportBackup = (file: File) => {
    if (!isOwner) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (
          !parsed ||
          !Array.isArray(parsed.vehicles) ||
          !Array.isArray(parsed.drivers) ||
          !Array.isArray(parsed.trips)
        ) {
          showToast('error', t('errBackupInvalid'));
          return;
        }
        const importedInternal: InternalStorageRecord[] = Array.isArray(
          parsed.internalStorage
        )
          ? (parsed.internalStorage as InternalStorageRecord[])
          : [];
        const importedWeekly: WeeklyTripRecord[] = Array.isArray(
          parsed.weeklyTrips
        )
          ? (parsed.weeklyTrips as WeeklyTripRecord[])
          : [];
        const importedCatalog: CatalogItem[] = Array.isArray(
          parsed.catalogItems
        )
          ? (parsed.catalogItems as CatalogItem[])
          : [];
        const importedAuthorizations: DriverAuthorization[] = Array.isArray(
          parsed.authorizations
        )
          ? (parsed.authorizations as DriverAuthorization[])
          : [];
        const importedSavedLicenses: SavedDriverLicense[] = Array.isArray(
          parsed.savedLicenses
        )
          ? (parsed.savedLicenses as SavedDriverLicense[])
          : [];
        if (isCloudActive && activeWorkspace && user) {
          await importBackupBatch(
            activeWorkspace,
            user.uid,
            parsed.vehicles as Vehicle[],
            parsed.drivers as Driver[],
            parsed.trips as Trip[],
            importedInternal,
            importedWeekly,
            importedCatalog,
            importedAuthorizations,
            importedSavedLicenses
          );
        } else {
          setVehicles(parsed.vehicles);
          setDrivers(parsed.drivers);
          setTrips(parsed.trips);
          if (Array.isArray(parsed.internalStorage)) {
            setInternalStorage(importedInternal);
          }
          if (Array.isArray(parsed.weeklyTrips)) {
            setWeeklyTrips(importedWeekly);
          }
          if (Array.isArray(parsed.catalogItems)) {
            setCatalogItems(importedCatalog);
          }
          if (Array.isArray(parsed.authorizations)) {
            setAuthorizations(importedAuthorizations);
          }
          if (Array.isArray(parsed.savedLicenses)) {
            setSavedLicenses(importedSavedLicenses);
          }
        }
        showToast('success', t('msgBackupImported'));
      } catch {
        showToast('error', t('errBackupInvalid'));
      }
    };
    reader.readAsText(file);
  };

  const sidebarMetrics = useMemo(() => {
    const todayTripsCount = trips.filter((tr) => tr.date === todayDate).length;
    const todayInternalTripsCount = internalStorage
      .filter((r) => r.date === todayDate)
      .reduce((sum, r) => sum + (Number(r.tripsCount) || 0), 0);
    const urgentLicensesCount = getVehicleLicenseAlerts(
      vehicles,
      todayDate
    ).urgent.length;

    const todayMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(todayDate);
    let weekStartStr = todayDate;
    let weekEndStr = todayDate;
    if (todayMatch) {
      const base = new Date(
        Number(todayMatch[1]),
        Number(todayMatch[2]) - 1,
        Number(todayMatch[3]),
        12,
        0,
        0
      );
      const offsetFromFri = (base.getDay() - 5 + 7) % 7;
      const start = new Date(base);
      start.setDate(start.getDate() - offsetFromFri);
      const end = new Date(start);
      end.setDate(end.getDate() + 6);
      const fmt = (d: Date) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      weekStartStr = fmt(start);
      weekEndStr = fmt(end);
    }
    const thisWeekExternalCount = weeklyTrips.filter(
      (r) => r.date >= weekStartStr && r.date <= weekEndStr
    ).length;
    const thisWeekDailyTripsCount = trips.filter(
      (tr) => tr.date >= weekStartStr && tr.date <= weekEndStr
    ).length;
    const thisWeekInternalCount = internalStorage
      .filter(
        (r) =>
          r.date >= weekStartStr &&
          r.date <= weekEndStr &&
          (Number(r.tripsCount) || 0) > 0
      )
      .reduce((sum, r) => sum + (Number(r.tripsCount) || 0), 0);
    const thisWeekTripsCount =
      thisWeekExternalCount + thisWeekDailyTripsCount + thisWeekInternalCount;

    const todayDistributionTrucksCount = distributionItems.filter(
      (i) => i.date === todayDate
    ).length;

    return {
      todayTripsCount,
      todayInternalTripsCount,
      vehiclesCount: vehicles.length,
      urgentLicensesCount,
      thisWeekTripsCount,
      catalogCount: catalogItems.length,
      authorizationsCount: authorizations.length,
      todayDistributionTrucksCount,
      clientsCount: clients.length,
    };
  }, [
    trips,
    internalStorage,
    vehicles,
    weeklyTrips,
    catalogItems,
    authorizations,
    todayDate,
    distributionItems,
    clients,
  ]);

  const allDriverSuggestions = useMemo(() => {
    const seen = new Set<string>();
    for (const d of drivers) {
      if (d.name.trim()) seen.add(d.name.trim());
    }
    for (const lic of savedLicenses) {
      if ((lic.driverName ?? '').trim()) seen.add(lic.driverName.trim());
    }
    for (const tr of trips) {
      if ((tr.driver ?? '').trim()) seen.add(tr.driver.trim());
    }
    for (const r of weeklyTrips) {
      if (r.driverName.trim()) seen.add(r.driverName.trim());
    }
    for (const r of internalStorage) {
      if ((r.driverName ?? '').trim()) seen.add(r.driverName.trim());
    }
    for (const a of authorizations) {
      if ((a.driverName ?? '').trim()) seen.add(a.driverName.trim());
    }
    return Array.from(seen).sort((a, b) => a.localeCompare(b));
  }, [drivers, savedLicenses, trips, weeklyTrips, internalStorage, authorizations]);

  type NavItemDef = {
    id: PageId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
    alertCount?: number;
  };

  const navSections: {
    id: string;
    title: string;
    items: NavItemDef[];
  }[] = [
    {
      id: 'ops',
      title: t('navGroupOperations'),
      items: [
        { id: 'dashboard', label: t('home'), icon: LayoutDashboard },
        {
          id: 'dailyDistribution',
          label: t('dailyDistributionNav'),
          icon: ClipboardList,
          count: sidebarMetrics.todayDistributionTrucksCount,
        },
        {
          id: 'clients',
          label: t('clientsNav'),
          icon: Building2,
          count: sidebarMetrics.clientsCount,
        },
        {
          id: 'trips',
          label: t('trips'),
          icon: PlusCircle,
          count: sidebarMetrics.todayTripsCount,
        },
        {
          id: 'internalStorage',
          label: t('internalStorage'),
          icon: Warehouse,
          count: sidebarMetrics.todayInternalTripsCount,
        },
        {
          id: 'directory',
          label: t('directory'),
          icon: BookMarked,
          count: sidebarMetrics.catalogCount,
        },
      ],
    },
    {
      id: 'fleet',
      title: t('navGroupFleet'),
      items: [
        {
          id: 'trucks',
          label: t('trucks'),
          icon: Truck,
          count: sidebarMetrics.vehiclesCount,
        },
        {
          id: 'licenses',
          label: t('licenses'),
          icon: FileCheck2,
          alertCount: sidebarMetrics.urgentLicensesCount,
        },
        {
          id: 'authorizations',
          label: t('authorizations'),
          icon: FileBadge2,
          count: sidebarMetrics.authorizationsCount,
        },
      ],
    },
    {
      id: 'analytics',
      title: t('navGroupReports'),
      items: [
        {
          id: 'weeklyReport',
          label: t('weeklyReport'),
          icon: CalendarRange,
          count: sidebarMetrics.thisWeekTripsCount,
        },
        { id: 'reports', label: t('reports'), icon: BarChart3 },
      ],
    },
  ];

  const navItems: NavItemDef[] = navSections.flatMap((sec) => sec.items);

  const formattedDisplayDate = new Date(
    `${todayDate}T12:00:00`
  ).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const currentPageLabel =
    navItems.find((item) => item.id === activePage)?.label ?? t('home');

  const selectPage = (page: PageId) => {
    setActivePage(page);
    setMobileMenuOpen(false);
  };

  const isInviteLocked = Boolean(
    pendingInvite &&
      (!user || !activeWorkspace || activeWorkspace.id !== pendingInvite.workspaceId)
  );
  const isAuthGateVisible =
    previewLogin ||
    (!isVisitorMode &&
      (!user || isInviteLocked || Boolean(!isOwnerEmail && !activeWorkspace)));

  const isCheckingGateAccess =
    !previewLogin &&
    !isVisitorMode &&
    (!authReady ||
      isSyncing ||
      Boolean(user && workspaceCheckedUid !== user.uid));

  const isEmailLinkUrl = (() => {
    try {
      return isSignInWithEmailLink(auth, window.location.href);
    } catch {
      return false;
    }
  })();

  const hasPendingAuthCallback =
    previewLogin ||
    Boolean(pendingInvite) ||
    awaitingEmailLinkConfirm ||
    isCompletingEmailLink ||
    isEmailLinkUrl;

  const isAboutDeveloperVisible =
    currentPath === '/about-developer' && !hasPendingAuthCallback;

  // Normalize /login back to / once authenticated inside the workspace
  useEffect(() => {
    if (!isAuthGateVisible && (user || isVisitorMode) && currentPath === '/login') {
      navigatePath('/', true);
    }
  }, [isAuthGateVisible, user, isVisitorMode, currentPath, navigatePath]);

  // Automatically end visitor session when pass expiry time is reached
  useEffect(() => {
    if (!visitorSession) return;
    const remaining = visitorSession.expiresAtMs - Date.now();
    if (remaining <= 0) {
      handleExitVisitorMode();
      setVisitorLoginError(t('msgVisitorExpired'));
      showToast('error', t('msgVisitorExpired'));
      return;
    }
    const timer = window.setTimeout(() => {
      handleExitVisitorMode();
      setVisitorLoginError(t('msgVisitorExpired'));
      showToast('error', t('msgVisitorExpired'));
    }, Math.min(remaining, 2_147_483_647));
    return () => window.clearTimeout(timer);
  }, [visitorSession, showToast, t]);

  const lastActivityRef = useRef<number>(Date.now());
  const handleSignOutRef = useRef(handleSignOut);
  handleSignOutRef.current = handleSignOut;

  // Auto-lock and sign out after 30 minutes of inactivity when inside the authenticated workspace
  useEffect(() => {
    if (!authReady || !user || isAuthGateVisible || previewLogin || isVisitorMode) return;

    lastActivityRef.current = Date.now();
    let timerId: number | undefined;

    const triggerLock = () => {
      void handleSignOutRef.current('inactivity');
    };

    const resetTimer = () => {
      lastActivityRef.current = Date.now();
      if (timerId !== undefined) window.clearTimeout(timerId);
      timerId = window.setTimeout(triggerLock, INACTIVITY_TIMEOUT_MS);
    };

    let lastThrottle = 0;
    const onActivity = () => {
      const now = Date.now();
      if (now - lastThrottle < 15_000) return;
      lastThrottle = now;
      resetTimer();
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (Date.now() - lastActivityRef.current >= INACTIVITY_TIMEOUT_MS) {
          triggerLock();
        } else {
          resetTimer();
        }
      }
    };

    resetTimer();
    const events = [
      'pointerdown',
      'keydown',
      'mousemove',
      'touchstart',
      'scroll',
    ] as const;
    for (const ev of events) {
      window.addEventListener(ev, onActivity, { passive: true });
    }
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
      for (const ev of events) {
        window.removeEventListener(ev, onActivity);
      }
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [authReady, user, isAuthGateVisible, previewLogin]);

  // Register Service Worker & trigger device notifications for vehicle licenses <= 1 day remaining
  useEffect(() => {
    void registerNotificationServiceWorker();
  }, []);

  useEffect(() => {
    setDismissedSmartAlertIds(readDismissedSmartAlerts(todayDate));
    setWhatsAppCopiedToday(hasCopiedWhatsAppForDate(todayDate));
  }, [todayDate]);

  useEffect(() => {
    if (!authReady || isAuthGateVisible) return;
    if (notificationPermission !== 'granted') return;
    void checkAndNotifyUrgentLicenses(vehicles, todayDate, lang);
    void checkAndNotifyUrgentAuthorizations(authorizations, todayDate, lang);
  }, [
    authReady,
    isAuthGateVisible,
    notificationPermission,
    vehicles,
    authorizations,
    todayDate,
    lang,
  ]);

  const handleEnableNotifications = async () => {
    const perm = await requestDeviceNotificationPermission();
    setNotificationPermission(perm);
    if (perm === 'granted') {
      showToast('success', t('msgNotificationsEnabled'));
      const sentLicenses = await checkAndNotifyUrgentLicenses(
        vehicles,
        todayDate,
        lang,
        true
      );
      const sentAuths = await checkAndNotifyUrgentAuthorizations(
        authorizations,
        todayDate,
        lang,
        true
      );
      if (sentLicenses + sentAuths === 0) {
        await sendDeviceNotification(
          resolvedBrandTitle,
          t('msgNotificationsEnabled'),
          'license-enabled'
        );
      }
    } else if (perm === 'denied') {
      showToast('error', t('errNotificationsBlocked'));
    } else if (perm === 'unsupported') {
      showToast('error', t('notificationsUnsupported'));
    }
  };

  const handleTestNotification = async () => {
    if (notificationPermission !== 'granted') {
      await handleEnableNotifications();
      return;
    }
    const urgentLicenses = await checkAndNotifyUrgentLicenses(
      vehicles,
      todayDate,
      lang,
      true
    );
    const urgentAuths = await checkAndNotifyUrgentAuthorizations(
      authorizations,
      todayDate,
      lang,
      true
    );
    if (urgentLicenses + urgentAuths === 0) {
      await sendDeviceNotification(
        t('licenseAlertsTitle'),
        t('msgNotificationsEnabled'),
        'license-test'
      );
    }
    showToast('success', t('msgTestNotificationSent'));
  };

  const handleCopyWhatsAppSummary = async (summaryText: string) => {
    const ok = await copyTextToClipboard(summaryText);
    if (ok) {
      markWhatsAppCopiedForDate(todayDate);
      setWhatsAppCopiedToday(true);
      showToast('success', t('msgWhatsappCopied'));
    } else {
      showToast('error', t('errClipboardFailed'));
    }
  };

  const handleCopyWhatsAppToday = () => {
    const summaryText = buildWhatsAppDailySummary({
      lang,
      date: todayDate,
      trips,
      vehicles,
      internalStorage,
      brandTitle: resolvedBrandTitle,
      managedByName: resolvedManagedByName,
    });
    void handleCopyWhatsAppSummary(summaryText);
  };

  const handleRenewAuthorizationFromAlert = (authRec: DriverAuthorization) => {
    if (isVisitorMode) {
      showToast('info', t('msgVisitorReadOnly'));
      return;
    }
    const nextStart = todayDate;
    const nextEnd = addOneMonthIso(todayDate);
    if (isCloudActive && activeWorkspace) {
      void updateAuthorizationDoc(activeWorkspace.id, authRec.id, {
        startDate: nextStart,
        endDate: nextEnd,
        showStamp: authRec.showStamp ?? true,
      }).catch(notifySyncError);
    } else {
      setAuthorizations((prev) =>
        prev.map((a) =>
          a.id === authRec.id
            ? {
                ...a,
                startDate: nextStart,
                endDate: nextEnd,
                showStamp: a.showStamp ?? true,
              }
            : a
        )
      );
    }
    showToast('success', t('msgAuthRenewed'));
  };

  const allSmartAlerts = useMemo(
    () =>
      buildSmartAlerts({
        lang,
        todayDate,
        vehicles,
        drivers,
        trips,
        authorizations,
        whatsAppCopiedToday,
        shiftStates,
        shiftDelayThresholdHours,
      }),
    [
      lang,
      todayDate,
      vehicles,
      drivers,
      trips,
      authorizations,
      whatsAppCopiedToday,
      shiftStates,
      shiftDelayThresholdHours,
    ]
  );

  const visibleSmartAlerts = useMemo(
    () => allSmartAlerts.filter((a) => !dismissedSmartAlertIds.has(a.id)),
    [allSmartAlerts, dismissedSmartAlertIds]
  );

  const dismissedSmartAlertsCount =
    allSmartAlerts.length - visibleSmartAlerts.length;

  const handleDismissSmartAlert = (alertId: string) => {
    dismissSmartAlertForToday(alertId, todayDate);
    setDismissedSmartAlertIds((prev) => {
      const next = new Set(prev);
      next.add(alertId);
      return next;
    });
  };

  const handleRestoreSmartAlerts = () => {
    clearDismissedSmartAlerts();
    setDismissedSmartAlertIds(new Set());
  };

  const exitLoginPreview = () => {
    setPreviewLogin(false);
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('preview')) {
        url.searchParams.delete('preview');
        const nextUrl = `${url.pathname}${url.searchParams.toString() ? `?${url.searchParams.toString()}` : ''}`;
        window.history.replaceState({}, '', nextUrl);
      }
    } catch {
      // ignore history error
    }
  };

  const isMaintenanceBlocked =
    previewMaintenance || (authReady && maintenanceConfig.enabled && !isOwnerEmail);

const isPublicDeveloperActive = !isMaintenanceBlocked && isAboutDeveloperVisible;

const isIndexableRoute =
  !isMaintenanceBlocked &&
  (currentPath === '/' || isPublicDeveloperActive);
  
  // Dynamic SEO, OpenGraph, Twitter, and Schema.org JSON-LD metadata across all pages
  useEffect(() => {
    const origin = window.location.origin;
    const ogImageUrl = `${origin}/og-cover.jpg`;
    const developerUrl = 'https://byahmedtarek.online';

    const siteDescription =
      lang === 'ar'
        ? 'نظام إدارة الحركة والنقل المتكامل لمتابعة أسطول السيارات والشاحنات، إدارة وتفويض السائقين، تسجيل التوازيع والنقلات، والتقارير اليومية.'
        : 'Integrated fleet and transport operations system for managing trucks, drivers, authorizations, trip dispatch, and daily operational reports.';

    const devTitle =
      lang === 'ar'
        ? `About the Developer | أحمد طارق (Ahmed Tarek) — ${resolvedBrandTitle}`
        : `About the Developer | Ahmed Tarek — Software Designer & Developer`;
    const devDescription =
      lang === 'ar'
        ? 'أحمد طارق (Ahmed Tarek) — Software Designer & Developer، مصمم ومطور نظام إدارة الحركة والنقل. الموقع الرسمي: https://byahmedtarek.online'
        : 'Ahmed Tarek (أحمد طارق) — Software Designer & Developer, creator and developer of Fleet & Transport Operations System. Official site: https://byahmedtarek.online';

    const privateTitle = isAuthGateVisible
      ? `${lang === 'ar' ? 'تسجيل الدخول' : 'Sign In'} | ${resolvedBrandTitle}`
      : `${currentPageLabel} | ${resolvedBrandTitle}`;
    const privateDescription =
      lang === 'ar'
        ? 'مساحة التشغيل الداخلية لنظام إدارة الحركة والنقل — Designed & Developed by Ahmed Tarek.'
        : 'Internal workspace for Fleet & Transport Operations — Designed & Developed by Ahmed Tarek.';

    const pageTitle = isPublicDeveloperActive ? devTitle : privateTitle;
    const pageDescription = isPublicDeveloperActive
      ? devDescription
      : privateDescription;
    const ogType = isPublicDeveloperActive ? 'profile' : 'website';
    const pageUrl = isPublicDeveloperActive
      ? `${origin}/about-developer`
      : `${origin}${window.location.pathname}`;

    document.title = pageTitle;

    const upsertMeta = (
      attr: 'name' | 'property',
      key: string,
      content: string
    ) => {
      let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.content = content;
    };

    upsertMeta(
      'name',
      'robots',
      isIndexableRoute
        ? 'index, follow, max-image-preview:large, max-snippet:-1'
        : 'noindex, nofollow, noarchive'
    );
    upsertMeta('name', 'description', pageDescription);
    upsertMeta('name', 'author', 'Ahmed Tarek (أحمد طارق)');
    upsertMeta('name', 'creator', 'Ahmed Tarek');
    upsertMeta('name', 'publisher', 'Ahmed Tarek');

    upsertMeta('property', 'og:type', ogType);
    upsertMeta('property', 'og:locale', lang === 'ar' ? 'ar_EG' : 'en_US');
    upsertMeta('property', 'og:site_name', resolvedBrandTitle);
    upsertMeta('property', 'og:title', pageTitle);
    upsertMeta('property', 'og:description', pageDescription);
    upsertMeta('property', 'og:url', pageUrl);
    upsertMeta('property', 'og:image', ogImageUrl);
    upsertMeta(
      'property',
      'og:image:alt',
      lang === 'ar'
        ? 'نظام إدارة الحركة والنقل — إدارة الأسطول والشاحنات والسائقين'
        : 'Fleet & Transport Operations System'
    );

    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', pageTitle);
    upsertMeta('name', 'twitter:description', pageDescription);
    upsertMeta('name', 'twitter:image', ogImageUrl);

    let canonicalLink = document.querySelector<HTMLLinkElement>(
      'link[rel="canonical"]'
    );
    if (isIndexableRoute) {
      if (!canonicalLink) {
        canonicalLink = document.createElement('link');
        canonicalLink.rel = 'canonical';
        document.head.appendChild(canonicalLink);
      }
      canonicalLink.href = pageUrl;
    } else if (canonicalLink) {
      canonicalLink.remove();
    }

    // Keep Schema.org JSON-LD (@graph: Person, WebSite, SoftwareApplication) updated with live URLs
    const personNode = {
      '@type': 'Person',
      '@id': `${developerUrl}/#person`,
      name: 'Ahmed Tarek',
      alternateName: 'أحمد طارق',
      jobTitle: 'Software Designer & Developer',
      description: 'مصمم ومطور نظام إدارة الحركة والنقل.',
      url: developerUrl,
      sameAs: [developerUrl],
    };

    const websiteNode = {
      '@type': 'WebSite',
      '@id': `${origin}/#website`,
      url: `${origin}/`,
      name: resolvedBrandTitle,
      alternateName: 'Fleet & Dispatch Operations System',
      inLanguage: ['ar', 'en'],
      creator: { '@id': `${developerUrl}/#person` },
      publisher: { '@id': `${developerUrl}/#person` },
    };

    const softwareNode = {
      '@type': 'SoftwareApplication',
      '@id': `${origin}/#software`,
      url: `${origin}/`,
      name: resolvedBrandTitle,
      alternateName: 'Fleet & Dispatch Operations System',
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web, Android, iOS',
      inLanguage: 'ar',
      image: ogImageUrl,
      description: siteDescription,
      creator: { '@id': `${developerUrl}/#person` },
      author: { '@id': `${developerUrl}/#person` },
      publisher: { '@id': `${developerUrl}/#person` },
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'EGP',
      },
    };

    const graph: Record<string, unknown>[] = [personNode, websiteNode, softwareNode];
    if (isPublicDeveloperActive) {
      graph.push({
        '@type': 'ProfilePage',
        '@id': `${origin}/about-developer#profilepage`,
        url: `${origin}/about-developer`,
        name: 'About the Developer — Ahmed Tarek',
        inLanguage: ['ar', 'en'],
        isPartOf: { '@id': `${origin}/#website` },
        mainEntity: { '@id': `${developerUrl}/#person` },
      });
    }

    let ldScript = document.getElementById(
      'app-structured-data'
    ) as HTMLScriptElement | null;
    if (!ldScript) {
      ldScript = document.createElement('script');
      ldScript.id = 'app-structured-data';
      ldScript.type = 'application/ld+json';
      document.head.appendChild(ldScript);
    }
    ldScript.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': graph,
    });
  }, [
    isIndexableRoute,
    isPublicDeveloperActive,
    isAuthGateVisible,
    currentPageLabel,
    resolvedBrandTitle,
    lang,
  ]);

  if (isMaintenanceBlocked) {
    return (
      <>
        <MaintenanceView
          lang={lang}
          setLang={setLang}
          theme={theme}
          toggleTheme={toggleTheme}
          t={t}
          message={maintenanceConfig.message}
          user={user}
          isCheckingAuth={!authReady}
          previewMaintenance={previewMaintenance}
          isSigningIn={isSigningIn}
          onExitPreview={() => setPreviewMaintenance(false)}
          onAdminSignIn={() => void handleSignIn(false)}
          onSignOut={() => void handleSignOut('manual')}
          onRefreshCheck={() => setSyncRetryNonce((n) => n + 1)}
          brandTitle={resolvedBrandTitle}
          managedByName={resolvedManagedByName}
          logoDataUrl={brandingConfig.logoDataUrl}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (isAboutDeveloperVisible) {
    return (
      <>
        <AboutDeveloperView
          lang={lang}
          setLang={setLang}
          theme={theme}
          toggleTheme={toggleTheme}
          onBackHome={() => navigatePath('/')}
          onSignInClick={() => navigatePath('/login')}
          isAuthenticated={Boolean(user || isVisitorMode)}
          brandTitle={resolvedBrandTitle}
          logoDataUrl={brandingConfig.logoDataUrl}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (isAuthGateVisible) {
    return (
      <>
        <AuthGateView
          lang={lang}
          setLang={setLang}
          theme={theme}
          toggleTheme={toggleTheme}
          t={t}
          user={user}
          previewLogin={previewLogin}
          exitLoginPreview={exitLoginPreview}
          isCheckingGateAccess={isCheckingGateAccess}
          pendingInvite={pendingInvite}
          authGateLocked={authGateLocked}
          rejectedNotice={rejectedNotice}
          inactivityLocked={inactivityLocked}
          inviteBlockedNotice={inviteBlockedNotice}
          isSigningIn={isSigningIn}
          isRefreshingStatus={isRefreshingStatus}
          pwa={pwa}
          onSignIn={(sharedDevice) => void handleSignIn(sharedDevice)}
          onSignOut={() => void handleSignOut('manual')}
          onSendEmailLink={handleSendEmailLink}
          isSendingEmailLink={isSendingEmailLink}
          sentMagicLinkEmail={sentMagicLinkEmail}
          emailLinkError={emailLinkError}
          onResetEmailLink={() => {
            setSentMagicLinkEmail(null);
            setEmailLinkError(null);
          }}
          awaitingEmailLinkConfirm={awaitingEmailLinkConfirm}
          isCompletingEmailLink={isCompletingEmailLink}
          onConfirmEmailLink={handleConfirmEmailLink}
          onCancelEmailLinkConfirm={handleCancelEmailLinkConfirm}
          onCopyUid={handleCopyUid}
          onCopyPageUrl={() => void handleCopyPageUrl()}
          onApplyPreLoginInvite={handleApplyPreLoginInvite}
          onClearPreLoginInvite={handleClearPreLoginInvite}
          onJoinByCodeOrLink={handleJoinByCodeOrLink}
          onRefreshPendingStatus={handleRefreshPendingStatus}
          onCancelPendingInvite={handleCancelPendingInvite}
          onVisitorSignIn={handleVisitorSignIn}
          isVisitorSigningIn={isVisitorSigningIn}
          visitorError={visitorLoginError}
          brandTitle={resolvedBrandTitle}
          brandSubtitle={resolvedBrandSubtitle}
          managedByName={resolvedManagedByName}
          logoDataUrl={brandingConfig.logoDataUrl}
          onOpenDeveloperPage={() => navigatePath('/about-developer')}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F3F6FA] text-slate-900 dark:bg-[#060B16] dark:text-slate-100 lg:flex">
      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/60 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Executive Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 start-0 z-40 flex shrink-0 flex-col border-e border-slate-200/90 bg-white text-slate-800 transition-all duration-200 dark:border-slate-800/85 dark:bg-[#0B1220] dark:text-slate-100 lg:static lg:translate-x-0 ${
          sidebarCollapsed && !mobileMenuOpen ? 'w-[272px] lg:w-[74px]' : 'w-[272px] lg:w-[258px]'
        } ${
          mobileMenuOpen
            ? 'translate-x-0 shadow-2xl'
            : lang === 'ar'
              ? 'translate-x-full'
              : '-translate-x-full'
        }`}
      >
        {(() => {
          const isCompact = sidebarCollapsed && !mobileMenuOpen;
          const CollapseIcon =
            lang === 'ar'
              ? isCompact
                ? ChevronLeft
                : ChevronRight
              : isCompact
                ? ChevronRight
                : ChevronLeft;

          return (
            <>
              {/* Brand Header */}
              <div
                className={`flex h-16 shrink-0 items-center border-b border-slate-200/80 dark:border-white/[0.07] ${
                  isCompact ? 'justify-center px-2' : 'justify-between gap-2 px-4'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <BrandLogo
                    logoDataUrl={brandingConfig.logoDataUrl}
                    alt={resolvedBrandTitle}
                    className="h-9 w-9 shrink-0 ring-1 ring-slate-200/80 dark:ring-white/15"
                    roundedClassName="rounded-xl"
                  />
                  {!isCompact && (
                    <div className="min-w-0">
                      <div className="truncate text-sm font-extrabold tracking-tight text-slate-900 dark:text-white">
                        {resolvedBrandTitle}
                      </div>
                      {resolvedBrandSubtitle && (
                        <div className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {resolvedBrandSubtitle}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {!isCompact && (
                  <button
                    type="button"
                    onClick={toggleSidebarCollapsed}
                    className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/[0.06] dark:hover:text-slate-200 lg:inline-flex"
                    title={lang === 'ar' ? 'طي القائمة' : 'Collapse sidebar'}
                    aria-label={lang === 'ar' ? 'طي القائمة' : 'Collapse sidebar'}
                  >
                    <CollapseIcon className="h-4 w-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/[0.06] dark:hover:text-white lg:hidden shrink-0"
                  aria-label="Close navigation"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {isCompact && (
                <div className="hidden justify-center border-b border-slate-200/70 py-1.5 dark:border-white/[0.06] lg:flex">
                  <button
                    type="button"
                    onClick={toggleSidebarCollapsed}
                    className="inline-flex h-7 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/[0.06] dark:hover:text-slate-200"
                    title={lang === 'ar' ? 'توسيع القائمة' : 'Expand sidebar'}
                    aria-label={lang === 'ar' ? 'توسيع القائمة' : 'Expand sidebar'}
                  >
                    <CollapseIcon className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Primary Navigation */}
              <nav
                className={`flex-1 overflow-y-auto py-4 ${
                  isCompact ? 'space-y-3 px-2.5' : 'space-y-5 px-3'
                }`}
                aria-label="Primary Navigation"
              >
                {navSections.map((section, secIdx) => (
                  <div
                    key={section.id}
                    className={
                      isCompact && secIdx > 0
                        ? 'border-t border-slate-200/70 pt-3 dark:border-white/[0.06]'
                        : undefined
                    }
                  >
                    {!isCompact && (
                      <div className="px-2.5 pb-1.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                        {section.title}
                      </div>
                    )}
                    <div className="space-y-0.5">
                      {section.items.map((item) => {
                        const Icon = item.icon;
                        const isActive = activePage === item.id;
                        const hasAlert =
                          typeof item.alertCount === 'number' &&
                          item.alertCount > 0;
                        const hasCount =
                          typeof item.count === 'number' && item.count > 0;

                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => selectPage(item.id)}
                            title={isCompact ? item.label : undefined}
                            className={`group relative flex min-h-[42px] w-full items-center ${
                              isCompact
                                ? 'justify-center px-2'
                                : 'justify-between gap-2.5 px-2.5'
                            } rounded-xl py-2 text-[13px] transition-colors duration-150 whitespace-nowrap ${
                              isActive
                                ? 'bg-blue-50 font-bold text-blue-700 ring-1 ring-inset ring-blue-200/80 dark:bg-blue-500/12 dark:text-blue-300 dark:ring-blue-500/25'
                                : 'font-medium text-slate-600 hover:bg-slate-100/85 hover:text-slate-900 dark:text-slate-300/90 dark:hover:bg-white/[0.05] dark:hover:text-white'
                            }`}
                          >
                            <span
                              className={`flex min-w-0 items-center ${
                                isCompact ? 'justify-center' : 'gap-3'
                              }`}
                            >
                              <Icon
                                className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                                  isActive
                                    ? 'text-blue-600 dark:text-blue-400'
                                    : 'text-slate-400 group-hover:text-slate-700 dark:text-slate-500 dark:group-hover:text-slate-200'
                                }`}
                              />
                              {!isCompact && (
                                <span className="truncate">{item.label}</span>
                              )}
                            </span>

                            {!isCompact && (
                              <span className="flex shrink-0 items-center">
                                {hasAlert ? (
                                  <span className="rounded-md bg-amber-100/90 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                                    {item.alertCount}
                                  </span>
                                ) : hasCount ? (
                                  <span
                                    className={`font-mono text-[11.5px] font-semibold tabular-nums ${
                                      isActive
                                        ? 'text-blue-600/90 dark:text-blue-300'
                                        : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300'
                                    }`}
                                  >
                                    {item.count}
                                  </span>
                                ) : null}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </nav>

              {/* Streamlined Workspace Footer */}
              <div className="shrink-0 space-y-2 border-t border-slate-200/80 p-3 dark:border-white/[0.07]">
                {/* Quick System Controls */}
                <div className="space-y-0.5">
                  {!isVisitorMode && isOwner && (
                    <button
                      type="button"
                      onClick={() => setBrandingModalOpen(true)}
                      title={isCompact ? t('brandingMenuBtn') : undefined}
                      className={`flex w-full items-center ${
                        isCompact ? 'justify-center px-2' : 'gap-2.5 px-2.5'
                      } rounded-lg py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.05] dark:hover:text-white`}
                    >
                      <Building2 className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                      {!isCompact && (
                        <span className="truncate">{t('brandingMenuBtn')}</span>
                      )}
                    </button>
                  )}

                  {!isVisitorMode && isOwner && (
                    <button
                      type="button"
                      onClick={() => setMaintenanceModalOpen(true)}
                      title={
                        isCompact
                          ? maintenanceConfig.enabled
                            ? t('maintenanceBtnReopen')
                            : t('maintenanceBtnClose')
                          : undefined
                      }
                      className={`flex w-full items-center ${
                        isCompact
                          ? 'justify-center px-2'
                          : 'justify-between gap-2 px-2.5'
                      } rounded-lg py-2 text-xs font-medium transition-colors ${
                        maintenanceConfig.enabled
                          ? 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200 hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-200 dark:ring-amber-500/30 dark:hover:bg-amber-500/20'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.05] dark:hover:text-white'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5 truncate">
                        <Wrench
                          className={`h-4 w-4 shrink-0 ${
                            maintenanceConfig.enabled
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-400'
                          }`}
                        />
                        {!isCompact && (
                          <span className="truncate">
                            {maintenanceConfig.enabled
                              ? t('maintenanceBtnReopen')
                              : t('maintenanceBtnClose')}
                          </span>
                        )}
                      </span>
                    </button>
                  )}

                  {!isVisitorMode && (
                    <button
                      type="button"
                      onClick={() => setCloudModalOpen(true)}
                      title={
                        isCompact
                          ? isCloudActive
                            ? t('cloudSyncConnected')
                            : t('cloudSyncLocal')
                          : undefined
                      }
                      className={`flex w-full items-center ${
                        isCompact
                          ? 'justify-center px-2'
                          : 'justify-between gap-2 px-2.5'
                      } rounded-lg py-2 text-xs font-medium transition-colors ${
                        isCloudActive
                          ? 'text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-500/10'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.05] dark:hover:text-white'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5 truncate">
                        {isCloudActive ? (
                          <Cloud className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <CloudOff className="h-4 w-4 shrink-0 text-slate-400" />
                        )}
                        {!isCompact && (
                          <span className="truncate">
                            {isCloudActive
                              ? t('cloudSyncConnected')
                              : t('cloudSyncLocal')}
                          </span>
                        )}
                      </span>
                      {!isCompact && joinRequests.length > 0 && (
                        <span className="font-mono text-[11px] font-bold tabular-nums text-amber-600 dark:text-amber-300">
                          ({joinRequests.length})
                        </span>
                      )}
                    </button>
                  )}

                  <PWAInstallButton
                    lang={lang}
                    pwa={pwa}
                    variant="sidebar"
                    compact={isCompact}
                  />
                </div>

                {/* Operator Profile & Sign-Out Strip */}
                <div
                  className={`flex items-center border-t border-slate-200/70 pt-2.5 dark:border-white/[0.06] ${
                    isCompact ? 'justify-center' : 'justify-between gap-2 px-1'
                  }`}
                >
                  {!isCompact && (
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-extrabold text-slate-700 ring-1 ring-inset ring-slate-200/80 dark:bg-white/[0.07] dark:text-slate-100 dark:ring-white/10">
                        {resolvedManagedByName.trim().charAt(0).toUpperCase() || 'M'}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                          {resolvedManagedByName}
                        </div>
                        <div className="truncate text-[10.5px] font-medium text-slate-400 dark:text-slate-500">
                          {t('managedByLabel')}
                        </div>
                      </div>
                    </div>
                  )}

                  {isVisitorMode ? (
                    <button
                      type="button"
                      onClick={handleExitVisitorMode}
                      title={t('exitVisitorMode')}
                      aria-label={t('exitVisitorMode')}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-amber-600 transition-colors hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-500/15"
                    >
                      <LogOut className="h-4 w-4" />
                    </button>
                  ) : (
                    user && (
                      <button
                        type="button"
                        onClick={() => void handleSignOut('manual')}
                        title={t('signOut')}
                        aria-label={t('signOut')}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                      >
                        <LogOut className="h-4 w-4" />
                      </button>
                    )
                  )}
                </div>

                {/* Compact Segmented Theme & Language Controls */}
                <div
                  className={
                    isCompact
                      ? 'flex flex-col gap-1.5'
                      : 'grid grid-cols-2 gap-1.5'
                  }
                >
                  <button
                    type="button"
                    role="switch"
                    aria-checked={theme === 'dark'}
                    onClick={toggleTheme}
                    title={theme === 'dark' ? t('lightMode') : t('darkMode')}
                    className="flex h-8 items-center justify-center gap-1.5 rounded-lg border border-slate-200/80 bg-slate-50/70 px-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08] whitespace-nowrap"
                  >
                    {theme === 'dark' ? (
                      <Sun className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    ) : (
                      <Moon className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                    )}
                    {!isCompact && (
                      <span className="truncate">
                        {theme === 'dark' ? t('lightMode') : t('darkMode')}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))
                    }
                    title={lang === 'ar' ? 'English' : 'العربية'}
                    className="flex h-8 items-center justify-center gap-1.5 rounded-lg border border-slate-200/80 bg-slate-50/70 px-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08] whitespace-nowrap"
                  >
                    <Globe className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    {!isCompact && (
                      <span>{lang === 'ar' ? 'EN' : 'AR'}</span>
                    )}
                  </button>
                </div>
              </div>
            </>
          );
        })()}
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Glass Sticky Top Header Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-md sm:px-6 lg:px-8 dark:border-slate-800/80 dark:bg-[#0B1220]/85">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-xl p-2 text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-baseline gap-2.5 min-w-0">
              <h1 className="truncate text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
                {currentPageLabel}
              </h1>
              <span
                className="hidden sm:inline text-slate-300 dark:text-slate-700"
                aria-hidden="true"
              >
                ·
              </span>
              <span className="hidden sm:inline font-mono text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                {formattedDisplayDate}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton lang={lang} pwa={pwa} variant="header" />

            {!isVisitorMode && isOwner && maintenanceConfig.enabled && (
              <button
                type="button"
                onClick={() => setMaintenanceModalOpen(true)}
                title={t('maintenanceBtnReopen')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 dark:border-amber-700/80 dark:bg-amber-950/60 dark:text-amber-200 dark:hover:bg-amber-950 whitespace-nowrap shrink-0"
              >
                <Wrench className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                <span className="hidden sm:inline">{t('maintenanceBtnReopen')}</span>
              </button>
            )}

            {!isVisitorMode && (
              <button
                type="button"
                onClick={() => setCloudModalOpen(true)}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {isCloudActive ? (
                  <Cloud className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <CloudOff className="h-3.5 w-3.5 text-slate-400" />
                )}
                <span>
                  {isCloudActive ? t('cloudSyncConnected') : t('signInGoogle')}
                  {joinRequests.length > 0 ? ` (${joinRequests.length})` : ''}
                </span>
              </button>
            )}

            <SmartAlertsBell
              lang={lang}
              alerts={visibleSmartAlerts}
              dismissedCount={dismissedSmartAlertsCount}
              isVisitorMode={isVisitorMode}
              notificationPermission={notificationPermission}
              onEnableNotifications={() => void handleEnableNotifications()}
              onNavigate={selectPage}
              onRenewAuthorization={handleRenewAuthorizationFromAlert}
              onQuickAssignVehicle={handleQuickAssignVehicle}
              onCopyWhatsAppToday={handleCopyWhatsAppToday}
              onDismissAlert={handleDismissSmartAlert}
              onRestoreDismissed={handleRestoreSmartAlerts}
            />

            <button
              type="button"
              role="switch"
              aria-checked={theme === 'dark'}
              onClick={toggleTheme}
              title={theme === 'dark' ? t('lightMode') : t('darkMode')}
              aria-label={theme === 'dark' ? t('lightMode') : t('darkMode')}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/90 bg-white text-slate-600 shadow-2xs transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-slate-600" />
              )}
            </button>

            {isVisitorMode ? (
              <button
                type="button"
                onClick={handleExitVisitorMode}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-200 dark:hover:bg-amber-950 whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{t('exitVisitorMode')}</span>
              </button>
            ) : (
              activePage !== 'trips' && (
                <button
                  type="button"
                  onClick={() => selectPage('trips')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-xs shadow-blue-600/20 transition-all hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  <span>{t('quickTripCta')}</span>
                </button>
              )
            )}
          </div>
        </header>

        {/* Main Workspace */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8 space-y-6">

          {maintenanceConfig.enabled && isOwner && !isVisitorMode && (
            <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/80 bg-amber-50 px-4 py-3 text-xs text-amber-950 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-100">
              <div className="flex items-center gap-2.5 min-w-0 font-semibold">
                <Wrench className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
                <span>{t('maintenanceBannerText')}</span>
              </div>
              <button
                type="button"
                disabled={isSavingMaintenance}
                onClick={() =>
                  void handleSaveMaintenanceMode(false, maintenanceConfig.message)
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <span>{t('maintenanceReopenQuick')}</span>
              </button>
            </div>
          )}

          {isVisitorMode && visitorSession && (
            <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/80 bg-amber-50/80 px-4 py-3 text-xs text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-100">
              <div className="flex items-start gap-2.5 min-w-0">
                <Eye className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
                <div className="space-y-0.5">
                  <div className="font-bold">
                    {t('visitorModeBannerTitle')} ·{' '}
                    <span className="font-mono" dir="ltr">
                      {visitorSession.username}
                    </span>
                    {visitorSession.label ? ` (${visitorSession.label})` : ''}
                  </div>
                  <div className="text-amber-800 dark:text-amber-200/90">
                    {t('visitorModeBannerDesc')}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleExitVisitorMode}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-amber-700 whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{t('exitVisitorMode')}</span>
              </button>
            </div>
          )}

          {authReady && user && !isVisitorMode && !activeWorkspace && cloudInitError && !isSyncing && (
            <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/70 px-4 py-3 text-xs text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/35 dark:text-rose-200">
              <div className="flex items-center gap-2 font-medium">
                <CloudOff className="h-4 w-4 shrink-0 text-rose-700 dark:text-rose-400" />
                <span>{t('errCloudConnection')}</span>
              </div>
              <button
                type="button"
                onClick={() => setSyncRetryNonce((n) => n + 1)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-700 whitespace-nowrap shrink-0"
              >
                <span>{t('retrySync')}</span>
              </button>
            </div>
          )}

          {activePage === 'dashboard' && (
            <DashboardView
              lang={lang}
              todayDate={todayDate}
              vehicles={vehicles}
              trips={trips}
              internalStorage={internalStorage}
              smartAlerts={visibleSmartAlerts}
              isVisitorMode={isVisitorMode}
              notificationPermission={notificationPermission}
              onEnableNotifications={() => void handleEnableNotifications()}
              onCopyWhatsAppSummary={(txt) => void handleCopyWhatsAppSummary(txt)}
              onNavigate={selectPage}
              onQuickAssignVehicle={handleQuickAssignVehicle}
              onRenewAuthorization={handleRenewAuthorizationFromAlert}
              onEditTrip={(trip) => {
                if (isVisitorMode) {
                  showToast('info', t('msgVisitorReadOnly'));
                  return;
                }
                setEditingTrip(trip);
              }}
              onDeleteTrip={handleDeleteTrip}
              brandTitle={resolvedBrandTitle}
              managedByName={resolvedManagedByName}
            />
          )}

          {activePage === 'dailyDistribution' && (
            <DailyDistributionView
              lang={lang}
              todayDate={todayDate}
              isVisitorMode={isVisitorMode}
              clients={clients}
              catalogItems={catalogItems}
              vehicles={vehicles}
              drivers={drivers}
              trips={trips}
              authorizations={authorizations}
              savedLicenses={savedLicenses}
              driverSuggestions={allDriverSuggestions}
              dailyLedgers={dailyLedgers}
              distributionGroups={distributionGroups}
              distributionItems={distributionItems}
              distributionHistory={distributionHistory}
              brandTitle={resolvedBrandTitle}
              brandSubtitle={resolvedBrandSubtitle}
              managedByName={resolvedManagedByName}
              onOpenClients={() => selectPage('clients')}
              onImportClients={handleImportTripClients}
              onEnsureDailyLedger={handleEnsureDailyLedger}
              onUpdateLedgerNotes={handleUpdateLedgerNotes}
              onCopyPreviousDay={handleCopyPreviousDay}
              onAddDistributionGroup={handleAddDistributionGroup}
              onUpdateDistributionGroup={handleUpdateDistributionGroup}
              onDeleteDistributionGroup={handleDeleteDistributionGroup}
              onAddDistributionItem={handleAddDistributionItem}
              onUpdateDistributionItem={handleUpdateDistributionItem}
              onMoveDistributionItem={handleMoveDistributionItem}
              onReorderGroupItems={handleReorderGroupItems}
              onDeleteDistributionItem={handleDeleteDistributionItem}
              onChangeItemStatus={handleChangeDistributionItemStatus}
              onNotify={(type, message) => showToast(type, message)}
            />
          )}

          {activePage === 'clients' && (
            <ClientsView
              lang={lang}
              isVisitorMode={isVisitorMode}
              clients={clients}
              catalogItems={catalogItems}
              trips={trips}
              distributionGroups={distributionGroups}
              distributionItems={distributionItems}
              onAddClient={handleAddClient}
              onImportClients={handleImportTripClients}
              onUpdateClient={handleUpdateClient}
              onDeleteClient={handleDeleteClient}
              onOpenDailyDistribution={() => selectPage('dailyDistribution')}
            />
          )}

          {activePage === 'trips' && (
            <AddTripView
              lang={lang}
              todayDate={todayDate}
              vehicles={vehicles}
              drivers={drivers}
              trips={trips}
              authorizations={authorizations}
              driverSuggestions={allDriverSuggestions}
              catalogItems={catalogItems}
              preselectedTruckId={preselectedTruckId}
              onClearPreselectedTruck={() => setPreselectedTruckId('')}
              onAddTrip={handleAddTrip}
            />
          )}

          {activePage === 'internalStorage' && (
            <InternalStorageView
              lang={lang}
              todayDate={todayDate}
              vehicles={vehicles}
              drivers={drivers}
              trips={trips}
              records={internalStorage}
              catalogItems={catalogItems}
              onAddRecord={handleAddInternalStorage}
              onUpdateRecord={handleUpdateInternalStorage}
              onDeleteRecord={handleDeleteInternalStorage}
            />
          )}

          {activePage === 'directory' && (
            <DirectoryView
              lang={lang}
              isVisitorMode={isVisitorMode}
              catalogItems={catalogItems}
              trips={trips}
              weeklyTrips={weeklyTrips}
              internalStorage={internalStorage}
              onAddItem={handleAddCatalogItem}
              onUpdateItem={handleUpdateCatalogItem}
              onDeleteItem={handleDeleteCatalogItem}
              onRestoreDefaults={handleRestoreDefaultCatalog}
              onUnifyName={handleUnifyCatalogName}
            />
          )}

          {activePage === 'trucks' && (
            <VehiclesView
              lang={lang}
              todayDate={todayDate}
              vehicles={vehicles}
              trips={trips}
              onOpenLicenses={() => selectPage('licenses')}
              onAddVehicle={handleAddVehicle}
              onUpdateVehicle={handleUpdateVehicle}
              onDeleteVehicle={handleDeleteVehicle}
              onRestoreDefaultFleet={handleRestoreDefaultFleet}
            />
          )}

          {activePage === 'licenses' && (
            <LicensesView
              lang={lang}
              todayDate={todayDate}
              vehicles={vehicles}
              notificationPermission={notificationPermission}
              onEnableNotifications={() => void handleEnableNotifications()}
              onTestNotification={() => void handleTestNotification()}
              onUpdateVehicle={handleUpdateVehicle}
            />
          )}

          {activePage === 'authorizations' && (
            <AuthorizationsView
              lang={lang}
              todayDate={todayDate}
              isVisitorMode={isVisitorMode}
              vehicles={vehicles}
              driverSuggestions={allDriverSuggestions}
              authorizations={authorizations}
              savedLicenses={savedLicenses}
              onSaveAuthorization={handleSaveAuthorization}
              onDeleteAuthorization={handleDeleteAuthorization}
              onUpsertSavedLicense={handleUpsertSavedLicense}
              onDeleteSavedLicense={handleDeleteSavedLicense}
              onCopyText={(txt) => void handleCopyWhatsAppSummary(txt)}
              onNotify={showToast}
            />
          )}

          {activePage === 'weeklyReport' && (
            <WeeklyReportView
              lang={lang}
              todayDate={todayDate}
              vehicles={vehicles}
              drivers={drivers}
              trips={trips}
              internalStorage={internalStorage}
              records={weeklyTrips}
              catalogItems={catalogItems}
              onAddRecord={handleAddWeeklyTrip}
              onUpdateRecord={handleUpdateWeeklyTrip}
              onDeleteRecord={handleDeleteWeeklyTrip}
              onCopyWhatsAppSummary={(txt) => void handleCopyWhatsAppSummary(txt)}
              brandTitle={resolvedBrandTitle}
              brandSubtitle={resolvedBrandSubtitle}
              managedByName={resolvedManagedByName}
              logoDataUrl={brandingConfig.logoDataUrl}
            />
          )}

          {activePage === 'reports' && (
            <ReportsView
              lang={lang}
              theme={theme}
              isOwner={isOwner}
              workspaceId={activeWorkspace?.id}
              ownerId={activeWorkspace?.ownerId}
              todayDate={todayDate}
              vehicles={vehicles}
              drivers={drivers}
              trips={trips}
              internalStorage={internalStorage}
              onCopyWhatsAppSummary={(txt) => void handleCopyWhatsAppSummary(txt)}
              onEditTrip={(trip) => {
                if (isVisitorMode) {
                  showToast('info', t('msgVisitorReadOnly'));
                  return;
                }
                setEditingTrip(trip);
              }}
              onDeleteTrip={handleDeleteTrip}
              onClearDateTrips={handleClearDateTrips}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              brandTitle={resolvedBrandTitle}
              brandSubtitle={resolvedBrandSubtitle}
              managedByName={resolvedManagedByName}
              logoDataUrl={brandingConfig.logoDataUrl}
            />
          )}
        </main>

        <footer className="no-print border-t border-slate-200/70 bg-white/60 px-4 py-3 sm:px-6 lg:px-8 dark:border-slate-800/70 dark:bg-[#0B1220]/60">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span>
                {brandingConfig.companyName.trim()
                  ? resolvedBrandTitle
                  : t('footerCredit')}
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                ·
              </span>
              <span>
                Designed &amp; Developed by{' '}
                <a
                  href="https://byahmedtarek.online"
                  target="_blank"
                  rel="noopener noreferrer author"
                  className="font-semibold text-slate-700 underline-offset-4 hover:underline dark:text-slate-200"
                >
                  Ahmed Tarek
                </a>
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                ·
              </span>
              <button
                type="button"
                onClick={() => navigatePath('/about-developer')}
                className="font-semibold text-blue-700 underline-offset-4 hover:underline dark:text-blue-400"
              >
                About the Developer
              </button>
            </div>
            <span className="font-medium text-slate-600 dark:text-slate-300">
              {t('managedByLabel')}{' '}
              <span className="font-bold text-slate-900 dark:text-slate-100">
                {resolvedManagedByName}
              </span>
            </span>
          </div>
        </footer>
      </div>

      <EditTripModal
        trip={editingTrip}
        lang={lang}
        vehicles={vehicles}
        driverSuggestions={allDriverSuggestions}
        catalogItems={catalogItems}
        onClose={() => setEditingTrip(null)}
        onSave={handleSaveEditedTrip}
      />

      <CloudSyncModal
        isOpen={cloudModalOpen}
        lang={lang}
        user={user}
        authReady={authReady}
        activeWorkspace={activeWorkspace}
        workspaces={workspaces}
        joinRequests={joinRequests}
        blockedUsers={blockedUsers}
        workspaceMembers={workspaceMembers}
        isSyncing={isSyncing}
        onClose={() => setCloudModalOpen(false)}
        onSignIn={() => void handleSignIn(false)}
        onSignOut={() => void handleSignOut('manual')}
        onSwitchWorkspace={handleSwitchWorkspace}
        onRenameWorkspace={handleRenameWorkspace}
        onToggleInvitesPaused={handleToggleInvitesPaused}
        onAddTeamMemberUid={handleAddTeamMemberUid}
        onRemoveTeamMemberUid={handleRemoveTeamMemberUid}
        onApproveJoinRequest={handleApproveJoinRequest}
        onRejectJoinRequest={handleRejectJoinRequest}
        onUnblockUser={handleUnblockUser}
        onJoinByCodeOrLink={handleJoinByCodeOrLink}
        onCopyInviteLink={handleCopyInviteLink}
        onCopyUid={handleCopyUid}
        onPreviewLogin={
          isOwner
            ? () => {
                setCloudModalOpen(false);
                setPreviewLogin(true);
              }
            : undefined
        }
        visitorPasses={visitorPasses}
        onCreateVisitorPass={handleCreateVisitorPass}
        onRevokeVisitorPass={handleRevokeVisitorPass}
        onDeleteVisitorPass={handleDeleteVisitorPass}
        onCopyVisitorCredentials={(txt) => void handleCopyVisitorCredentials(txt)}
      />

      <MaintenanceControlModal
        isOpen={maintenanceModalOpen}
        lang={lang}
        t={t}
        config={maintenanceConfig}
        isSaving={isSavingMaintenance}
        onClose={() => setMaintenanceModalOpen(false)}
        onSaveToggle={handleSaveMaintenanceMode}
        onPreviewMaintenance={() => setPreviewMaintenance(true)}
      />

      <BrandingModal
        isOpen={brandingModalOpen}
        lang={lang}
        t={t}
        config={brandingConfig}
        isSaving={isSavingBranding}
        onClose={() => setBrandingModalOpen(false)}
        onSave={handleSaveBranding}
      />

      <ConfirmModal
        dialog={confirmDialog}
        lang={lang}
        onClose={closeConfirm}
      />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <OfflineIndicator lang={lang} />
    </div>
  );
}
