import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Edit3,
  FileText,
  History,
  Lock,
  MessageSquareShare,
  Package,
  Plus,
  Printer,
  Search,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  CatalogItem,
  DailyDistributionLedger,
  DistributionGroup,
  DistributionHistoryEntry,
  DistributionItem,
  DistributionStatus,
  Driver,
  DriverAuthorization,
  FleetClient,
  Language,
  SavedDriverLicense,
  Trip,
  Vehicle,
} from '../types/fleet';
import { getTranslation, TranslationKey } from '../i18n/translations';
import { normalizeArabicText } from '../lib/cargoClassification';
import {
  DISTRIBUTION_STATUSES,
  DistributionStatusGlyph,
  formatDateTimeShort,
  formatDurationCompact,
  formatTimeShort,
  getDistributionStatusMeta,
  UnloadingStatusIcon,
} from './DistributionStatusGlyph';

interface DailyDistributionViewProps {
  lang: Language;
  todayDate: string;
  isVisitorMode?: boolean;
  clients: FleetClient[];
  catalogItems?: CatalogItem[];
  vehicles: Vehicle[];
  drivers: Driver[];
  trips: Trip[];
  authorizations: DriverAuthorization[];
  savedLicenses: SavedDriverLicense[];
  driverSuggestions: string[];
  dailyLedgers: DailyDistributionLedger[];
  distributionGroups: DistributionGroup[];
  distributionItems: DistributionItem[];
  distributionHistory: DistributionHistoryEntry[];
  brandTitle: string;
  brandSubtitle?: string;
  managedByName: string;
  onOpenClients: () => void;
  onImportClients?: (names: string[]) => number;
  onEnsureDailyLedger: (date: string) => void;
  onUpdateLedgerNotes: (date: string, notes: string) => void;
  onCopyPreviousDay: (targetDate: string, sourceDate: string) => void;
  onAddDistributionGroup: (input: {
    date: string;
    clientId: string;
    clientName?: string;
    cargoType?: string;
    notes?: string;
  }) => boolean;
  onUpdateDistributionGroup: (
    groupId: string,
    patch: { cargoType?: string; notes?: string }
  ) => void;
  onDeleteDistributionGroup: (group: DistributionGroup) => void;
  onAddDistributionItem: (input: {
    date: string;
    groupId: string;
    driverId: string;
    driverName: string;
    vehicleId: string;
    notes?: string;
  }) => boolean;
  onUpdateDistributionItem: (
    itemId: string,
    patch: { notes?: string }
  ) => void;
  onMoveDistributionItem: (
    item: DistributionItem,
    targetGroupId: string
  ) => void;
  onReorderGroupItems: (
    groupId: string,
    orderedItemIds: string[]
  ) => void;
  onDeleteDistributionItem: (item: DistributionItem) => void;
  onChangeItemStatus: (
    item: DistributionItem,
    nextStatus: DistributionStatus
  ) => void;
  onNotify?: (type: 'success' | 'error' | 'info', message: string) => void;
}

interface DriverOption {
  driverId: string;
  name: string;
  defaultVehicleId: string;
}

export const DailyDistributionView: React.FC<DailyDistributionViewProps> = ({
  lang,
  todayDate,
  isVisitorMode = false,
  clients,
  catalogItems = [],
  vehicles,
  drivers,
  trips,
  authorizations,
  savedLicenses,
  driverSuggestions,
  dailyLedgers,
  distributionGroups,
  distributionItems,
  distributionHistory,
  brandTitle,
  brandSubtitle,
  managedByName,
  onOpenClients,
  onImportClients,
  onEnsureDailyLedger,
  onUpdateLedgerNotes,
  onCopyPreviousDay,
  onAddDistributionGroup,
  onUpdateDistributionGroup,
  onDeleteDistributionGroup,
  onAddDistributionItem,
  onUpdateDistributionItem,
  onMoveDistributionItem,
  onReorderGroupItems,
  onDeleteDistributionItem,
  onChangeItemStatus,
  onNotify,
}) => {
  const t = (key: TranslationKey) => getTranslation(lang, key);

  const [selectedDate, setSelectedDate] = useState<string>(todayDate);
  const [archiveEditUnlocked, setArchiveEditUnlocked] = useState(false);
  const [viewMode, setViewMode] = useState<'manage' | 'statement'>('manage');
  const [statementShowCodes, setStatementShowCodes] = useState(true);
  const [statementShowUnassigned, setStatementShowUnassigned] = useState(true);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Live timer tick for elapsed stage & waiting duration
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  // Reset edit unlock whenever date changes
  useEffect(() => {
    setArchiveEditUnlocked(false);
  }, [selectedDate]);

  const isHistoricalDate = selectedDate < todayDate;
  const isReadOnly = isVisitorMode || (isHistoricalDate && !archiveEditUnlocked);

  // Selected ledger header
  const currentLedger = useMemo(
    () => dailyLedgers.find((l) => l.date === selectedDate) ?? null,
    [dailyLedgers, selectedDate]
  );

  const [ledgerNotesDraft, setLedgerNotesDraft] = useState('');
  useEffect(() => {
    setLedgerNotesDraft(currentLedger?.notes ?? '');
  }, [currentLedger?.date, currentLedger?.notes]);

  // Groups and items for selected date
  const groupsForDate = useMemo(
    () =>
      distributionGroups
        .filter((g) => g.date === selectedDate)
        .sort((a, b) => a.orderIndex - b.orderIndex),
    [distributionGroups, selectedDate]
  );

  const itemsForDate = useMemo(
    () => distributionItems.filter((item) => item.date === selectedDate),
    [distributionItems, selectedDate]
  );

  const itemsByGroupId = useMemo(() => {
    const map = new Map<string, DistributionItem[]>();
    for (const item of itemsForDate) {
      const list = map.get(item.groupId) ?? [];
      list.push(item);
      map.set(item.groupId, list);
    }
    for (const [gid, list] of map.entries()) {
      list.sort((a, b) => a.orderIndex - b.orderIndex);
      map.set(gid, list);
    }
    return map;
  }, [itemsForDate]);

  // Active vehicles on this date (vehicleId -> active item)
  const activeItemByVehicleId = useMemo(() => {
    const map = new Map<string, DistributionItem>();
    for (const item of itemsForDate) {
      if (!map.has(item.vehicleId)) {
        map.set(item.vehicleId, item);
      }
    }
    return map;
  }, [itemsForDate]);

  // Live Dashboard Stats (6 counters)
  const stats = useMemo(() => {
    let loading = 0;
    let enRoute = 0;
    let unloading = 0;
    let returning = 0;
    for (const item of itemsForDate) {
      if (item.status === 'loading_vessel') loading++;
      else if (item.status === 'en_route') enRoute++;
      else if (item.status === 'unloading') unloading++;
      else if (item.status === 'returning') returning++;
    }
    const activeClientsCount = new Set(groupsForDate.map((g) => g.clientId)).size;
    return {
      loading,
      enRoute,
      unloading,
      returning,
      totalTrucks: itemsForDate.length,
      activeClientsCount,
    };
  }, [itemsForDate, groupsForDate]);

  // Previous day source for copy button
  const previousCopySourceDate = useMemo(() => {
    const candidateDates = Array.from(
      new Set(
        distributionGroups
          .map((g) => g.date)
          .filter((d) => d && d < selectedDate)
      )
    ).sort((a, b) => b.localeCompare(a));
    return candidateDates[0] ?? null;
  }, [distributionGroups, selectedDate]);

  // Build registered Driver options + auto-resolve default vehicle from savedLicenses, authorizations, or recent trips
  const vehicleByCodeUpper = useMemo(() => {
    const map = new Map<string, Vehicle>();
    for (const v of vehicles) {
      map.set(v.code.trim().toUpperCase(), v);
    }
    return map;
  }, [vehicles]);

  const vehicleByPlateNorm = useMemo(() => {
    const map = new Map<string, Vehicle>();
    for (const v of vehicles) {
      const p = normalizeArabicText(v.plate);
      if (p) map.set(p, v);
    }
    return map;
  }, [vehicles]);

  const driverOptions = useMemo<DriverOption[]>(() => {
    const findVehicleForDriver = (
      driverId: string,
      driverName: string
    ): string => {
      const normName = normalizeArabicText(driverName);
      if (!normName) return '';

      for (const lic of savedLicenses) {
        if (normalizeArabicText(lic.driverName) === normName) {
          if (lic.truckCode) {
            const byCode = vehicleByCodeUpper.get(
              lic.truckCode.trim().toUpperCase()
            );
            if (byCode) return byCode.id;
          }
          if (lic.vehiclePlate) {
            const byPlate = vehicleByPlateNorm.get(
              normalizeArabicText(lic.vehiclePlate)
            );
            if (byPlate) return byPlate.id;
          }
        }
      }

      for (const auth of authorizations) {
        if (normalizeArabicText(auth.driverName) === normName) {
          if (auth.truckCode) {
            const byCode = vehicleByCodeUpper.get(
              auth.truckCode.trim().toUpperCase()
            );
            if (byCode) return byCode.id;
          }
          if (auth.vehiclePlate) {
            const byPlate = vehicleByPlateNorm.get(
              normalizeArabicText(auth.vehiclePlate)
            );
            if (byPlate) return byPlate.id;
          }
        }
      }

      for (let i = trips.length - 1; i >= 0; i--) {
        const tr = trips[i];
        if (
          (driverId && tr.driverId === driverId) ||
          normalizeArabicText(tr.driver) === normName
        ) {
          if (vehicles.some((v) => v.id === tr.truckId)) return tr.truckId;
          const byCode = vehicleByCodeUpper.get(tr.truck.trim().toUpperCase());
          if (byCode) return byCode.id;
        }
      }

      return '';
    };

    const byNorm = new Map<string, DriverOption>();
    for (const d of drivers) {
      const clean = d.name.trim();
      if (!clean) continue;
      const norm = normalizeArabicText(clean);
      if (!byNorm.has(norm)) {
        byNorm.set(norm, {
          driverId: d.id,
          name: clean,
          defaultVehicleId: findVehicleForDriver(d.id, clean),
        });
      }
    }
    for (const rawName of driverSuggestions) {
      const clean = rawName.trim();
      if (!clean) continue;
      const norm = normalizeArabicText(clean);
      if (!byNorm.has(norm)) {
        byNorm.set(norm, {
          driverId: '',
          name: clean,
          defaultVehicleId: findVehicleForDriver('', clean),
        });
      }
    }
    return Array.from(byNorm.values()).sort((a, b) =>
      a.name.localeCompare(b.name, 'ar')
    );
  }, [
    drivers,
    driverSuggestions,
    savedLicenses,
    authorizations,
    trips,
    vehicles,
    vehicleByCodeUpper,
    vehicleByPlateNorm,
  ]);

  // Cargo Type suggestions (from Directory items, historical distribution groups, and trips)
  const cargoTypeSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const pushVal = (raw?: string) => {
      const clean = (raw ?? '').trim();
      if (!clean) return;
      const norm = normalizeArabicText(clean);
      if (seen.has(norm)) return;
      seen.add(norm);
      list.push(clean);
    };
    for (const c of catalogItems) {
      if (c.category === 'item') pushVal(c.name);
    }
    for (const g of distributionGroups) {
      pushVal(g.cargoType);
    }
    for (const tr of trips) {
      pushVal(tr.item);
    }
    return list;
  }, [catalogItems, distributionGroups, trips]);

  // Client names available from "Add Trip" (Directory destinations + historical trips) not yet in registered clients
  const tripClientSuggestions = useMemo(() => {
    const existingNorms = new Set(
      clients.map((c) => normalizeArabicText(c.name))
    );
    const seen = new Set<string>();
    const list: string[] = [];
    const pushClient = (raw?: string) => {
      const clean = (raw ?? '').trim();
      const norm = normalizeArabicText(clean);
      if (!clean || !norm || existingNorms.has(norm) || seen.has(norm)) return;
      seen.add(norm);
      list.push(clean);
    };
    for (const c of catalogItems) {
      if (c.category === 'destination') pushClient(c.name);
    }
    for (const tr of trips) {
      pushClient(tr.destination);
    }
    return list.sort((a, b) => a.localeCompare(b, 'ar'));
  }, [clients, catalogItems, trips]);

  // Add Distribution Group state (with searchable client picker)
  const [newGroupClientId, setNewGroupClientId] = useState('');
  const [newGroupClientSearch, setNewGroupClientSearch] = useState('');
  const [clientDropdownOpen, setClientDropdownOpen] = useState(false);
  const clientPickerRef = useRef<HTMLDivElement | null>(null);
  const [newGroupCargoType, setNewGroupCargoType] = useState('');
  const [newGroupNotes, setNewGroupNotes] = useState('');

  useEffect(() => {
    if (!clientDropdownOpen) return;
    const handleOutside = (ev: MouseEvent) => {
      if (
        clientPickerRef.current &&
        !clientPickerRef.current.contains(ev.target as Node)
      ) {
        setClientDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [clientDropdownOpen]);

  const filteredRegisteredClients = useMemo(() => {
    const q = normalizeArabicText(newGroupClientSearch);
    if (!q) return clients;
    return clients.filter(
      (c) =>
        normalizeArabicText(c.name).includes(q) ||
        normalizeArabicText(c.notes ?? '').includes(q)
    );
  }, [clients, newGroupClientSearch]);

  const filteredTripClientSuggestions = useMemo(() => {
    const q = normalizeArabicText(newGroupClientSearch);
    if (!q) return tripClientSuggestions;
    return tripClientSuggestions.filter((name) =>
      normalizeArabicText(name).includes(q)
    );
  }, [tripClientSuggestions, newGroupClientSearch]);

  const hasExactClientMatch = useMemo(() => {
    const q = normalizeArabicText(newGroupClientSearch);
    if (!q) return false;
    return (
      clients.some((c) => normalizeArabicText(c.name) === q) ||
      tripClientSuggestions.some((name) => normalizeArabicText(name) === q)
    );
  }, [clients, tripClientSuggestions, newGroupClientSearch]);

  const handleSelectClientOption = (clientId: string, displayName: string) => {
    setNewGroupClientId(clientId);
    setNewGroupClientSearch(displayName);
    setClientDropdownOpen(false);
  };

  const handleClientSearchInputChange = (rawVal: string) => {
    setNewGroupClientSearch(rawVal);
    setClientDropdownOpen(true);
    const norm = normalizeArabicText(rawVal);
    if (!norm) {
      setNewGroupClientId('');
      return;
    }
    const exactClient = clients.find(
      (c) => normalizeArabicText(c.name) === norm
    );
    if (exactClient) {
      setNewGroupClientId(exactClient.id);
      return;
    }
    const exactTripClient = tripClientSuggestions.find(
      (name) => normalizeArabicText(name) === norm
    );
    if (exactTripClient) {
      setNewGroupClientId(`trip_client::${exactTripClient}`);
      return;
    }
    setNewGroupClientId('');
  };

  const handleCreateGroupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let targetClientId = newGroupClientId;
    if (!targetClientId && newGroupClientSearch.trim()) {
      const norm = normalizeArabicText(newGroupClientSearch);
      const exactClient = clients.find(
        (c) => normalizeArabicText(c.name) === norm
      );
      if (exactClient) {
        targetClientId = exactClient.id;
      } else {
        const exactTripClient = tripClientSuggestions.find(
          (name) => normalizeArabicText(name) === norm
        );
        if (exactTripClient) {
          targetClientId = `trip_client::${exactTripClient}`;
        }
      }
    }

    const isTripClient = targetClientId.startsWith('trip_client::');
    const ok = onAddDistributionGroup({
      date: selectedDate,
      clientId: targetClientId,
      ...(isTripClient
        ? { clientName: targetClientId.slice('trip_client::'.length) }
        : {}),
      cargoType: newGroupCargoType,
      notes: newGroupNotes,
    });
    if (ok) {
      setNewGroupClientId('');
      setNewGroupClientSearch('');
      setClientDropdownOpen(false);
      setNewGroupCargoType('');
      setNewGroupNotes('');
    }
  };

  // Per-group Add Row draft state
  const [rowDraftByGroup, setRowDraftByGroup] = useState<
    Record<
      string,
      {
        driverName: string;
        vehicleId: string;
        notes: string;
      }
    >
  >({});

  const getGroupDraft = (groupId: string) =>
    rowDraftByGroup[groupId] ?? { driverName: '', vehicleId: '', notes: '' };

  const updateGroupDraft = (
    groupId: string,
    patch: Partial<{ driverName: string; vehicleId: string; notes: string }>
  ) => {
    setRowDraftByGroup((prev) => ({
      ...prev,
      [groupId]: { ...getGroupDraft(groupId), ...patch },
    }));
  };

  const handleDriverChangeInGroup = (groupId: string, rawDriverName: string) => {
    const norm = normalizeArabicText(rawDriverName);
    const matched = driverOptions.find(
      (opt) => normalizeArabicText(opt.name) === norm
    );
    const current = getGroupDraft(groupId);
    updateGroupDraft(groupId, {
      driverName: rawDriverName,
      vehicleId: matched?.defaultVehicleId || current.vehicleId,
    });
  };

  const handleAddRowToGroup = (groupId: string, e: React.FormEvent) => {
    e.preventDefault();
    const draft = getGroupDraft(groupId);
    const norm = normalizeArabicText(draft.driverName);
    const matched = driverOptions.find(
      (opt) => normalizeArabicText(opt.name) === norm
    );
    const ok = onAddDistributionItem({
      date: selectedDate,
      groupId,
      driverId: matched?.driverId ?? '',
      driverName: draft.driverName.trim(),
      vehicleId: draft.vehicleId,
      notes: draft.notes,
    });
    if (ok) {
      setRowDraftByGroup((prev) => ({
        ...prev,
        [groupId]: { driverName: '', vehicleId: '', notes: '' },
      }));
    }
  };

  // Inline edits for group cargoType/notes & item notes
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingGroupCargoType, setEditingGroupCargoType] = useState('');
  const [editingGroupNotes, setEditingGroupNotes] = useState('');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingItemNotes, setEditingItemNotes] = useState('');

  // Status selector popover state
  const [openStatusItemId, setOpenStatusItemId] = useState<string | null>(null);
  const statusMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openStatusItemId) return;
    const handleOutside = (ev: MouseEvent) => {
      if (
        statusMenuRef.current &&
        !statusMenuRef.current.contains(ev.target as Node)
      ) {
        setOpenStatusItemId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [openStatusItemId]);

  // Archive Modal & History Modal state
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [archiveSearch, setArchiveSearch] = useState('');
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historyFilterItemId, setHistoryFilterItemId] = useState<string | null>(
    null
  );
  const [historySearch, setHistorySearch] = useState('');

  // Build Archive Summary list
  const archiveDays = useMemo(() => {
    const allDates = new Set<string>();
    for (const l of dailyLedgers) if (l.date) allDates.add(l.date);
    for (const g of distributionGroups) if (g.date) allDates.add(g.date);
    for (const i of distributionItems) if (i.date) allDates.add(i.date);

    const q = normalizeArabicText(archiveSearch);

    const summaries = Array.from(allDates)
      .sort((a, b) => b.localeCompare(a))
      .map((date) => {
        const ledger = dailyLedgers.find((l) => l.date === date);
        const dayGroups = distributionGroups.filter((g) => g.date === date);
        const dayItems = distributionItems.filter((i) => i.date === date);
        const clientNames = Array.from(
          new Set(dayGroups.map((g) => g.clientName))
        );
        return {
          date,
          ledger,
          groupsCount: dayGroups.length,
          itemsCount: dayItems.length,
          clientNames,
          dayItems,
          dayGroups,
        };
      })
      .filter((day) => {
        if (!q) return true;
        if (day.date.includes(q)) return true;
        if (
          day.clientNames.some((c) => normalizeArabicText(c).includes(q))
        ) {
          return true;
        }
        if (
          day.dayGroups.some(
            (g) =>
              normalizeArabicText(g.notes ?? '').includes(q) ||
              normalizeArabicText(g.cargoType ?? '').includes(q)
          )
        ) {
          return true;
        }
        return day.dayItems.some(
          (i) =>
            normalizeArabicText(i.driverName).includes(q) ||
            normalizeArabicText(i.vehicleCode).includes(q) ||
            normalizeArabicText(i.vehiclePlate).includes(q)
        );
      });

    return summaries;
  }, [dailyLedgers, distributionGroups, distributionItems, archiveSearch]);

  // History entries for selected date
  const historyForDate = useMemo(() => {
    const q = normalizeArabicText(historySearch);
    return distributionHistory.filter((entry) => {
      if (entry.date !== selectedDate) return false;
      if (historyFilterItemId && entry.itemId !== historyFilterItemId) {
        return false;
      }
      if (!q) return true;
      return (
        normalizeArabicText(entry.vehicleCode).includes(q) ||
        normalizeArabicText(entry.vehiclePlate).includes(q) ||
        normalizeArabicText(entry.driverName).includes(q) ||
        normalizeArabicText(entry.clientName).includes(q)
      );
    });
  }, [distributionHistory, selectedDate, historyFilterItemId, historySearch]);

  const formattedSelectedDate = useMemo(() => {
    if (!selectedDate) return '';
    return new Date(`${selectedDate}T12:00:00`).toLocaleDateString(
      lang === 'ar' ? 'ar-EG' : 'en-US',
      {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }
    );
  }, [selectedDate, lang]);

  const getUnloadingDurationMs = (item: DistributionItem): number => {
    const base = item.unloadingTotalMs || 0;
    if (item.status === 'unloading') {
      const start = item.unloadingStartedAtMs || item.statusStartedAtMs;
      return base + Math.max(0, nowMs - start);
    }
    return base;
  };

  // Balance distribution groups into 2 balanced notebook columns (Right & Left) for the Final Statement
  const balancedStatementColumns = useMemo(() => {
    const rightCol: Array<{
      group: DistributionGroup;
      items: DistributionItem[];
    }> = [];
    const leftCol: Array<{
      group: DistributionGroup;
      items: DistributionItem[];
    }> = [];
    let rightLines = 0;
    let leftLines = 0;

    for (const group of groupsForDate) {
      const items = itemsByGroupId.get(group.id) ?? [];
      const weight = Math.max(1, items.length);
      if (rightLines <= leftLines) {
        rightCol.push({ group, items });
        rightLines += weight;
      } else {
        leftCol.push({ group, items });
        leftLines += weight;
      }
    }

    return { rightCol, leftCol };
  }, [groupsForDate, itemsByGroupId]);

  // Remaining vehicles from the fleet not assigned on this date (Maintenance / Stopped / Available unassigned)
  const remainingFleetBreakdown = useMemo(() => {
    const assignedIds = new Set(itemsForDate.map((i) => i.vehicleId));
    const maintenanceOrStopped: Vehicle[] = [];
    const unassignedAvailable: Vehicle[] = [];
    for (const v of vehicles) {
      if (assignedIds.has(v.id)) continue;
      if (v.status === 'maintenance' || v.status === 'stopped') {
        maintenanceOrStopped.push(v);
      } else {
        unassignedAvailable.push(v);
      }
    }
    return { maintenanceOrStopped, unassignedAvailable };
  }, [vehicles, itemsForDate]);

  // Cargo type & fleet accounting summary for the Final Statement header (e.g. 18 Soy, 15 Wheat, 3 Maint)
  const cargoSummaryBreakdown = useMemo(() => {
    const byCargo = new Map<
      string,
      { label: string; truckCount: number; groupCount: number; unspecified: boolean }
    >();
    for (const group of groupsForDate) {
      const items = itemsByGroupId.get(group.id) ?? [];
      const rawCargo = (group.cargoType ?? '').trim();
      const norm = normalizeArabicText(rawCargo);
      const key = norm || '__unspecified__';
      const existing = byCargo.get(key);
      if (existing) {
        existing.truckCount += items.length;
        existing.groupCount += 1;
      } else {
        byCargo.set(key, {
          label: rawCargo || t('distFinalStatementUnspecifiedCargo'),
          truckCount: items.length,
          groupCount: 1,
          unspecified: !rawCargo,
        });
      }
    }
    return Array.from(byCargo.values()).sort((a, b) => {
      if (a.unspecified !== b.unspecified) return a.unspecified ? 1 : -1;
      if (b.truckCount !== a.truckCount) return b.truckCount - a.truckCount;
      return a.label.localeCompare(b.label, 'ar');
    });
  }, [groupsForDate, itemsByGroupId, lang]);

  const handleCopyFinalStatementWhatsApp = async () => {
    const lines: string[] = [];
    lines.push(`*${t('distPrintHeaderTitle')}* — ${selectedDate}`);
    lines.push(
      `△ ${stats.loading} | — ${stats.enRoute} | جاري التعتيق ${stats.unloading} | ↓ ${stats.returning} | الموزع: ${stats.totalTrucks}/${vehicles.length || stats.totalTrucks}`
    );
    const cargoLineParts = cargoSummaryBreakdown.map(
      (c) => `${c.truckCount} ${c.label}`
    );
    if (remainingFleetBreakdown.maintenanceOrStopped.length > 0) {
      cargoLineParts.push(
        `${remainingFleetBreakdown.maintenanceOrStopped.length} ${t(
          'distFinalStatementMaintenanceShort'
        )}`
      );
    }
    if (remainingFleetBreakdown.unassignedAvailable.length > 0) {
      cargoLineParts.push(
        `${remainingFleetBreakdown.unassignedAvailable.length} ${t(
          'distFinalStatementUnassignedSection'
        )}`
      );
    }
    if (cargoLineParts.length > 0) {
      lines.push(
        `📦 *${t('distFinalStatementCargoSummaryLabel')}:* ${cargoLineParts.join(
          ' · '
        )}`
      );
    }
    lines.push('');

    for (const group of groupsForDate) {
      const items = itemsByGroupId.get(group.id) ?? [];
      const headerLabel = [group.cargoType, group.clientName]
        .filter(Boolean)
        .join(' — ');
      const noteSuffix = group.notes ? ` (${group.notes})` : '';
      lines.push(`📌 *${headerLabel}*${noteSuffix} [${items.length}]`);
      if (items.length === 0) {
        lines.push('   • —');
      } else {
        for (const item of items) {
          const glyph =
            item.status === 'loading_vessel'
              ? '△'
              : item.status === 'en_route'
              ? '—'
              : item.status === 'unloading'
              ? '[جاري التعتيق]'
              : '↓';
          const codePart = statementShowCodes ? ` (${item.vehicleCode})` : '';
          const rowNote = item.notes ? ` — ${item.notes}` : '';
          lines.push(`   • ${item.driverName}${codePart} ${glyph}${rowNote}`);
        }
      }
      lines.push('');
    }

    if (
      statementShowUnassigned &&
      remainingFleetBreakdown.maintenanceOrStopped.length > 0
    ) {
      lines.push(`🔧 *${t('distFinalStatementMaintenanceSection')}*:`);
      lines.push(
        '   ' +
          remainingFleetBreakdown.maintenanceOrStopped
            .map(
              (v) =>
                `${v.code} (${
                  v.status === 'maintenance' ? t('maintenance') : t('stopped')
                })`
            )
            .join(' · ')
      );
      lines.push('');
    }

    if (currentLedger?.notes) {
      lines.push(`📝 ${currentLedger.notes}`);
    }

    try {
      await navigator.clipboard.writeText(lines.join('\n').trim());
      onNotify?.('success', t('distFinalStatementWhatsappCopied'));
    } catch {
      onNotify?.('error', t('errClipboardFailed'));
    }
  };

  const renderNotebookStatementBlock = (
    group: DistributionGroup,
    groupItems: DistributionItem[],
    isPrint = false
  ) => {
    const labelText = [group.cargoType, group.clientName]
      .filter(Boolean)
      .join(' — ');

    // Single-driver row matching handwritten: "نشأت ⇐ صويا صب — الجيت برايت △"
    if (groupItems.length <= 1) {
      const single = groupItems[0];
      return (
        <div
          key={group.id}
          className="distribution-print-client-block border-b border-slate-300/90 py-1.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[12px] leading-snug">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="font-extrabold text-slate-900">
                {single ? single.driverName : '—'}
              </span>
              {single && statementShowCodes && (
                <span className="font-mono text-[10px] font-bold text-slate-500">
                  ({single.vehicleCode})
                </span>
              )}
              <span className="font-bold text-slate-500">
                {lang === 'ar' ? '⇐' : '→'}
              </span>
              {group.cargoType && (
                <span className="font-extrabold text-blue-900">
                  {group.cargoType}
                </span>
              )}
              <span className="font-extrabold text-slate-900">
                {group.clientName}
              </span>
              {group.notes && (
                <span className="text-[11px] font-medium text-slate-600">
                  ({group.notes})
                </span>
              )}
              {single?.notes && (
                <span className="text-[11px] italic text-slate-600">
                  · {single.notes}
                </span>
              )}
            </div>

            {single && (
              <span
                className={`inline-flex shrink-0 items-center gap-1 font-extrabold ${
                  isPrint
                    ? 'text-slate-900'
                    : getDistributionStatusMeta(single.status).accentTextClasses
                }`}
              >
                <DistributionStatusGlyph
                  status={single.status}
                  className="text-sm"
                  iconClassName="h-4 w-4"
                  strokeWidth={2.5}
                />
              </span>
            )}
          </div>
        </div>
      );
    }

    // Multi-driver distribution block with RTL SVG curly brace connecting driver stack to [cargoType + clientName]
    return (
      <div
        key={group.id}
        className="distribution-print-client-block border-b border-slate-300/90 py-1.5"
      >
        <div className="flex items-stretch gap-1.5">
          {/* Drivers Column (Right in RTL) */}
          <div className="min-w-[130px] flex-1 divide-y divide-slate-200/80">
            {groupItems.map((item) => {
              const statusMeta = getDistributionStatusMeta(item.status);
              const waitMs =
                item.status === 'unloading' ? getUnloadingDurationMs(item) : 0;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 py-[3px] text-[12px] leading-[20px]"
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate font-bold text-slate-900">
                      {item.driverName}
                    </span>
                    {statementShowCodes && (
                      <span className="font-mono shrink-0 text-[10px] font-semibold text-slate-500">
                        {item.vehicleCode}
                      </span>
                    )}
                    {item.notes && (
                      <span className="truncate text-[10px] text-slate-500">
                        ({item.notes})
                      </span>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {waitMs > 0 && (
                      <span className="tabular-nums text-[9px] font-bold text-indigo-800">
                        {formatDurationCompact(waitMs, lang)}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center justify-center font-extrabold ${
                        isPrint ? 'text-slate-900' : statusMeta.accentTextClasses
                      }`}
                    >
                      <DistributionStatusGlyph
                        status={item.status}
                        className="text-sm"
                        iconClassName="h-3.5 w-3.5"
                        strokeWidth={2.5}
                      />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Dynamic SVG Curly Brace Connector */}
          <div className="flex w-4 shrink-0 items-stretch py-0.5" aria-hidden="true">
            <svg
              viewBox="0 0 20 100"
              preserveAspectRatio="none"
              className={`h-full w-4 text-slate-700 ${
                lang === 'ar' ? '' : 'scale-x-[-1]'
              }`}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              vectorEffect="non-scaling-stroke"
            >
              <path d="M 18 2 C 11 2, 10 6, 10 14 L 10 42 C 10 47, 6 50, 2 50 C 6 50, 10 53, 10 58 L 10 86 C 10 94, 11 98, 18 98" />
            </svg>
          </div>

          {/* Cargo Type + Client Name Label (Left in RTL, vertically centered) */}
          <div className="flex min-w-[115px] max-w-[44%] shrink-0 flex-col justify-center px-1 text-start">
            {group.cargoType && (
              <span className="text-[11px] font-extrabold leading-tight text-blue-900">
                {group.cargoType}
              </span>
            )}
            <span className="text-[12.5px] font-extrabold leading-tight text-slate-950">
              {group.clientName}
            </span>
            {(group.notes || labelText) && group.notes && (
              <span className="mt-0.5 text-[10px] font-medium leading-tight text-slate-600">
                {group.notes}
              </span>
            )}
            <span className="mt-0.5 tabular-nums text-[9.5px] font-bold text-slate-500">
              ({groupItems.length} {t('trucksUnit')})
            </span>
          </div>
        </div>
      </div>
    );
  };

  const renderNotebookFinalSheet = (isPrint = false) => (
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className={
        isPrint
          ? 'bg-white text-slate-950'
          : 'rounded-2xl border-2 border-slate-300 bg-[#fdfcf7] p-4 text-slate-950 shadow-sm sm:p-6'
      }
    >
      {/* Top Notebook Header matching handwritten Page / Date block */}
      <div className="mb-3 border-b-2 border-slate-900 pb-2.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-950 sm:text-lg">
              {t('distPrintHeaderTitle')}
            </h2>
            <p className="text-[11px] font-bold text-slate-700">
              {brandTitle}
              {brandSubtitle ? ` — ${brandSubtitle}` : ''}
            </p>
          </div>

          <div className="text-end text-xs">
            <div className="flex items-center justify-end gap-3 font-extrabold text-slate-900 tabular-nums">
              <span>Date: {selectedDate}</span>
              <span className="text-slate-400">|</span>
              <span>Page: 1</span>
            </div>
            <div className="text-[11px] font-semibold text-slate-700">
              {formattedSelectedDate}
            </div>
            <div className="mt-0.5 tabular-nums text-[11px] font-bold text-slate-800">
              {t('distFinalStatementFleetCoverage')}: {stats.totalTrucks} /{' '}
              {vehicles.length || stats.totalTrucks} ·{' '}
              {t('distStatsActiveClients')}: {stats.activeClientsCount}
            </div>
          </div>
        </div>

        {/* 4 Operational Symbols & Counts Legend */}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-300 pt-2 text-[11px] font-bold text-slate-900">
          <div className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-slate-500">
              <DistributionStatusGlyph status="loading_vessel" className="text-xs" />
            </span>
            <span>
              {t('distStatsLoading')}:{' '}
              <strong className="tabular-nums">{stats.loading}</strong>
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-slate-500">
              <DistributionStatusGlyph status="en_route" className="text-xs" />
            </span>
            <span>
              {t('distStatsEnRoute')}:{' '}
              <strong className="tabular-nums">{stats.enRoute}</strong>
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-slate-500 text-indigo-900">
              <UnloadingStatusIcon className="h-3.5 w-3.5" strokeWidth={2.5} />
            </span>
            <span>
              {t('distStatsUnloading')}:{' '}
              <strong className="tabular-nums">{stats.unloading}</strong>
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-slate-500">
              <DistributionStatusGlyph status="returning" className="text-xs" />
            </span>
            <span>
              {t('distStatsReturning')}:{' '}
              <strong className="tabular-nums">{stats.returning}</strong>
            </span>
          </div>
        </div>

        {/* Cargo & Fleet Breakdown Strip (e.g. 18 Soy · 15 Wheat · 3 Maintenance) */}
        {(cargoSummaryBreakdown.length > 0 ||
          remainingFleetBreakdown.maintenanceOrStopped.length > 0 ||
          remainingFleetBreakdown.unassignedAvailable.length > 0) && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-300/80 pt-2 text-[11px]">
            <span className="font-extrabold text-slate-900">
              {t('distFinalStatementCargoSummaryLabel')}:
            </span>
            {cargoSummaryBreakdown.map((entry) => (
              <span
                key={entry.label}
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-bold ${
                  entry.unspecified
                    ? 'border-slate-300 bg-slate-100 text-slate-700'
                    : 'border-blue-300 bg-blue-50/80 text-blue-950'
                }`}
              >
                <strong className="tabular-nums font-extrabold">
                  {entry.truckCount}
                </strong>
                <span>{entry.label}</span>
              </span>
            ))}
            {remainingFleetBreakdown.maintenanceOrStopped.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50/80 px-1.5 py-0.5 font-bold text-amber-950">
                <strong className="tabular-nums font-extrabold">
                  {remainingFleetBreakdown.maintenanceOrStopped.length}
                </strong>
                <span>{t('distFinalStatementMaintenanceShort')}</span>
              </span>
            )}
            {remainingFleetBreakdown.unassignedAvailable.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-bold text-slate-700">
                <strong className="tabular-nums font-extrabold">
                  {remainingFleetBreakdown.unassignedAvailable.length}
                </strong>
                <span>{t('distFinalStatementUnassignedSection')}</span>
              </span>
            )}
          </div>
        )}
      </div>

      {/* 2-Column Ruled Notebook Grid (Right Column & Left Column) */}
      {groupsForDate.length === 0 ? (
        <div className="py-10 text-center text-sm font-semibold text-slate-500">
          {t('distEmptyDayTitle')}
        </div>
      ) : (
        <div className="notebook-statement-grid grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="border-t border-slate-300 md:border-e md:pe-3">
            {balancedStatementColumns.rightCol.map(({ group, items }) =>
              renderNotebookStatementBlock(group, items, isPrint)
            )}
          </div>
          <div className="border-t border-slate-300 md:ps-1">
            {balancedStatementColumns.leftCol.map(({ group, items }) =>
              renderNotebookStatementBlock(group, items, isPrint)
            )}
          </div>
        </div>
      )}

      {/* Maintenance / Stopped / Unassigned Fleet Strip (completes full 46-truck accounting) */}
      {statementShowUnassigned &&
        (remainingFleetBreakdown.maintenanceOrStopped.length > 0 ||
          remainingFleetBreakdown.unassignedAvailable.length > 0) && (
          <div className="mt-3 border-t-2 border-slate-400 pt-2 text-[11px]">
            {remainingFleetBreakdown.maintenanceOrStopped.length > 0 && (
              <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-extrabold text-slate-900">
                  {t('distFinalStatementMaintenanceSection')} (
                  {remainingFleetBreakdown.maintenanceOrStopped.length}):
                </span>
                {remainingFleetBreakdown.maintenanceOrStopped.map((v) => (
                  <span key={v.id} className="font-semibold text-slate-800">
                    <span className="font-mono font-bold">{v.code}</span>{' '}
                    <span className="text-slate-600">
                      ⇐ {v.status === 'maintenance' ? t('maintenance') : t('stopped')}
                    </span>
                  </span>
                ))}
              </div>
            )}

            {remainingFleetBreakdown.unassignedAvailable.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-700">
                <span className="font-bold text-slate-900">
                  {t('distFinalStatementUnassignedSection')} (
                  {remainingFleetBreakdown.unassignedAvailable.length}):
                </span>
                <span className="font-mono text-[10.5px] font-semibold">
                  {remainingFleetBreakdown.unassignedAvailable
                    .map((v) => v.code)
                    .join(' · ')}
                </span>
              </div>
            )}
          </div>
        )}

      {/* Bottom Ledger Notes & Supervisor Signature */}
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3 border-t border-slate-400 pt-2 text-[11px] text-slate-800">
        <div className="min-w-0 flex-1">
          {currentLedger?.notes && (
            <p>
              <span className="font-extrabold">{t('distPrintNotesHeader')}: </span>
              {currentLedger.notes}
            </p>
          )}
        </div>
        <div className="text-end">
          <span className="font-extrabold">{t('distPrintSignatureLabel')}: </span>
          <span>{managedByName}</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Screen Header & Controls (hidden on print) */}
      <div className="no-print space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              {t('distTitle')}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {t('distSubtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Mode Switch: Manage Ledger vs Notebook Final Statement */}
            <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setViewMode('manage')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  viewMode === 'manage'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>{t('distManageLedgerTab')}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('statement')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  viewMode === 'statement'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>{t('distFinalStatementTab')}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenClients}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Building2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span>{t('distOpenClientsBtn')}</span>
            </button>

            <button
              type="button"
              onClick={() => setArchiveModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Archive className="h-4 w-4 text-slate-600 dark:text-slate-300" />
              <span>{t('distArchiveBtn')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setHistoryFilterItemId(null);
                setHistoryModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <span>{t('distHistoryBtn')}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
            >
              <Printer className="h-4 w-4" />
              <span>{t('distPrintBtn')}</span>
            </button>
          </div>
        </div>

        {/* Date Bar + Copy Previous Day + Create Today */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <Calendar className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span>{t('distLedgerDateLabel')}</span>
            </label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-semibold text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {formattedSelectedDate}
            </span>
            {currentLedger?.copiedFromDate && (
              <span className="text-xs font-medium text-sky-700 dark:text-sky-300">
                · {t('distCopiedFromBadge')} {currentLedger.copiedFromDate}
              </span>
            )}
          </div>

          {!isVisitorMode && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedDate(todayDate);
                  onEnsureDailyLedger(todayDate);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-800/70 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-950/70"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t('distCreateTodayBtn')}</span>
              </button>

              {!isReadOnly && (
                <button
                  type="button"
                  disabled={!previousCopySourceDate}
                  onClick={() => {
                    if (previousCopySourceDate) {
                      onCopyPreviousDay(selectedDate, previousCopySourceDate);
                    }
                  }}
                  title={
                    previousCopySourceDate
                      ? `${t('distCopyPrevBtn')} (${previousCopySourceDate})`
                      : t('errNoPrevDayToCopy')
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>
                    {t('distCopyPrevBtn')}
                    {previousCopySourceDate
                      ? ` (${previousCopySourceDate})`
                      : ''}
                  </span>
                </button>
              )}
            </div>
          )}
        </section>

        {/* Archive Inspection Mode Banner */}
        {isHistoricalDate && !isVisitorMode && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/80 bg-amber-50/80 px-4 py-3 text-xs text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/35 dark:text-amber-100">
            <div className="flex items-center gap-2 font-medium">
              {archiveEditUnlocked ? (
                <Unlock className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
              ) : (
                <Lock className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
              )}
              <span>{t('distReadOnlyArchiveNotice')}</span>
            </div>
            <button
              type="button"
              onClick={() => setArchiveEditUnlocked((v) => !v)}
              className="rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-amber-700"
            >
              {archiveEditUnlocked
                ? t('distLockArchiveEditBtn')
                : t('distEnableArchiveEditBtn')}
            </button>
          </div>
        )}

        {/* Live 6-Metric Statistics Dashboard */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t('distStatsLoading')}
              </span>
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-amber-300 bg-amber-50 text-sm font-extrabold text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-200">
                <DistributionStatusGlyph status="loading_vessel" />
              </span>
            </div>
            <p className="mt-2 tabular-nums text-2xl font-extrabold text-slate-900 dark:text-slate-100">
              {stats.loading}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t('distStatsEnRoute')}
              </span>
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-sky-300 bg-sky-50 text-sm font-extrabold text-sky-800 dark:border-sky-700/70 dark:bg-sky-950/50 dark:text-sky-200">
                <DistributionStatusGlyph status="en_route" />
              </span>
            </div>
            <p className="mt-2 tabular-nums text-2xl font-extrabold text-slate-900 dark:text-slate-100">
              {stats.enRoute}
            </p>
          </div>

          <div className="rounded-2xl border border-indigo-200/90 bg-white p-3.5 shadow-xs dark:border-indigo-800/70 dark:bg-[#111827]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                {t('distStatsUnloading')}
              </span>
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-700/70 dark:bg-indigo-950/50 dark:text-indigo-200">
                <UnloadingStatusIcon className="h-4 w-4" strokeWidth={2.45} />
              </span>
            </div>
            <p className="mt-2 tabular-nums text-2xl font-extrabold text-indigo-700 dark:text-indigo-300">
              {stats.unloading}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t('distStatsReturning')}
              </span>
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-300 bg-emerald-50 text-sm font-extrabold text-emerald-800 dark:border-emerald-700/70 dark:bg-emerald-950/50 dark:text-emerald-200">
                <DistributionStatusGlyph status="returning" />
              </span>
            </div>
            <p className="mt-2 tabular-nums text-2xl font-extrabold text-slate-900 dark:text-slate-100">
              {stats.returning}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t('distStatsTotalTrucks')}
            </span>
            <p className="mt-3 tabular-nums text-2xl font-extrabold text-slate-900 dark:text-slate-100">
              {stats.totalTrucks}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t('distStatsActiveClients')}
            </span>
            <p className="mt-3 tabular-nums text-2xl font-extrabold text-slate-900 dark:text-slate-100">
              {stats.activeClientsCount}
            </p>
          </div>
        </section>

        {/* Conditional Body: Notebook Final Statement View vs Management View */}
        {viewMode === 'statement' ? (
          <div className="space-y-4">
            {/* Final Statement Quick Options Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
              <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={statementShowCodes}
                    onChange={(e) => setStatementShowCodes(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  <span>{t('distFinalStatementShowCodes')}</span>
                </label>

                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={statementShowUnassigned}
                    onChange={(e) =>
                      setStatementShowUnassigned(e.target.checked)
                    }
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  <span>{t('distFinalStatementShowUnassigned')}</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void handleCopyFinalStatementWhatsApp();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                >
                  <MessageSquareShare className="h-4 w-4" />
                  <span>{t('distFinalStatementCopyWhatsapp')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
                >
                  <Printer className="h-4 w-4" />
                  <span>{t('distPrintBtn')}</span>
                </button>
              </div>
            </div>

            {renderNotebookFinalSheet(false)}
          </div>
        ) : (
          <>
            {/* Add Client Distribution Card (with Cargo Type) */}
            {!isReadOnly && (
              <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {t('distAddGroupTitle')}
                  </h3>
                  <div className="flex flex-wrap items-center gap-3">
                    {tripClientSuggestions.length > 0 && onImportClients && (
                      <button
                        type="button"
                        onClick={() => onImportClients(tripClientSuggestions)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-300"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>
                          {t('importAllTripClientsBtn')} (
                          {tripClientSuggestions.length})
                        </span>
                      </button>
                    )}
                    {clients.length === 0 && (
                      <button
                        type="button"
                        onClick={onOpenClients}
                        className="text-xs font-semibold text-blue-600 underline-offset-4 hover:underline dark:text-blue-400"
                      >
                        + {t('addClientTitle')}
                      </button>
                    )}
                  </div>
                </div>

                <form
                  onSubmit={handleCreateGroupSubmit}
                  className="grid grid-cols-1 gap-3 md:grid-cols-12"
                >
                  <div ref={clientPickerRef} className="relative md:col-span-3">
                    <div className="relative">
                      <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        role="combobox"
                        aria-expanded={clientDropdownOpen}
                        aria-autocomplete="list"
                        value={newGroupClientSearch}
                        onFocus={() => setClientDropdownOpen(true)}
                        onChange={(e) =>
                          handleClientSearchInputChange(e.target.value)
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            setClientDropdownOpen(false);
                          }
                        }}
                        placeholder={t('distSearchClientPlaceholder')}
                        className={`w-full rounded-xl border bg-slate-50 py-2.5 pe-14 ps-9 text-sm text-slate-900 outline-none transition-colors focus:border-blue-500 focus:bg-white dark:bg-slate-900 dark:text-slate-100 ${
                          newGroupClientId
                            ? 'border-blue-400 dark:border-blue-600'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      />
                      <div className="absolute end-2 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
                        {(newGroupClientSearch || newGroupClientId) && (
                          <button
                            type="button"
                            onClick={() => {
                              setNewGroupClientId('');
                              setNewGroupClientSearch('');
                              setClientDropdownOpen(true);
                            }}
                            aria-label={t('cancel')}
                            className="rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setClientDropdownOpen((prev) => !prev)
                          }
                          aria-label={t('distSelectClient')}
                          className="rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        >
                          <ChevronDown
                            className={`h-4 w-4 transition-transform ${
                              clientDropdownOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {clientDropdownOpen && (
                      <div className="absolute start-0 end-0 top-full z-30 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                        {filteredRegisteredClients.length > 0 && (
                          <div className="mb-1">
                            <div className="px-2.5 py-1 text-[11px] font-bold text-slate-400 dark:text-slate-500">
                              {t('distRegisteredClientsGroup')} (
                              {filteredRegisteredClients.length})
                            </div>
                            {filteredRegisteredClients.map((c) => {
                              const isSelected = newGroupClientId === c.id;
                              return (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() =>
                                    handleSelectClientOption(c.id, c.name)
                                  }
                                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-sm transition-colors ${
                                    isSelected
                                      ? 'bg-blue-50 font-bold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                                      : 'text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                                  }`}
                                >
                                  <span className="truncate">{c.name}</span>
                                  {isSelected && (
                                    <Check className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {filteredTripClientSuggestions.length > 0 && (
                          <div className="mb-1 border-t border-slate-100 pt-1 dark:border-slate-800">
                            <div className="px-2.5 py-1 text-[11px] font-bold text-blue-600 dark:text-blue-400">
                              {t('distTripClientsGroup')} (
                              {filteredTripClientSuggestions.length})
                            </div>
                            {filteredTripClientSuggestions.map((clientName) => {
                              const optionId = `trip_client::${clientName}`;
                              const isSelected = newGroupClientId === optionId;
                              return (
                                <button
                                  key={optionId}
                                  type="button"
                                  onClick={() =>
                                    handleSelectClientOption(
                                      optionId,
                                      clientName
                                    )
                                  }
                                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-sm transition-colors ${
                                    isSelected
                                      ? 'bg-blue-50 font-bold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                                      : 'text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                                  }`}
                                >
                                  <span className="truncate">{clientName}</span>
                                  {isSelected && (
                                    <Check className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {newGroupClientSearch.trim().length > 0 &&
                          !hasExactClientMatch && (
                            <button
                              type="button"
                              onClick={() => {
                                const clean = newGroupClientSearch.trim();
                                handleSelectClientOption(
                                  `trip_client::${clean}`,
                                  clean
                                );
                              }}
                              className="mt-1 flex w-full items-center gap-2 rounded-lg border border-dashed border-blue-300 bg-blue-50/70 px-2.5 py-2 text-start text-xs font-bold text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-700/70 dark:bg-blue-950/40 dark:text-blue-300"
                            >
                              <Plus className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">
                                {t('distQuickCreateClientOption')} &ldquo;
                                {newGroupClientSearch.trim()}&rdquo;
                              </span>
                            </button>
                          )}

                        {filteredRegisteredClients.length === 0 &&
                          filteredTripClientSuggestions.length === 0 &&
                          !newGroupClientSearch.trim() && (
                            <div className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                              {t('distNoClientSearchResults')}
                            </div>
                          )}
                      </div>
                    )}
                  </div>

                  <div className="relative md:col-span-3">
                    <Package className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      list="dist-cargo-types-list"
                      value={newGroupCargoType}
                      onChange={(e) => setNewGroupCargoType(e.target.value)}
                      placeholder={t('distCargoTypePlaceholder')}
                      maxLength={100}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pe-3.5 ps-9 text-sm text-slate-900 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <datalist id="dist-cargo-types-list">
                      {cargoTypeSuggestions.map((cargo) => (
                        <option key={cargo} value={cargo} />
                      ))}
                    </datalist>
                  </div>

                  <div className="md:col-span-4">
                    <input
                      type="text"
                      value={newGroupNotes}
                      onChange={(e) => setNewGroupNotes(e.target.value)}
                      placeholder={t('distGroupNotesPlaceholder')}
                      maxLength={240}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <button
                      type="submit"
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
                    >
                      <Plus className="h-4 w-4" />
                      <span>{t('distAddGroupBtn')}</span>
                    </button>
                  </div>
                </form>

                {cargoTypeSuggestions.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {t('distCargoTypeLabel')}:
                    </span>
                    {cargoTypeSuggestions.slice(0, 8).map((cargo) => (
                      <button
                        key={cargo}
                        type="button"
                        onClick={() => setNewGroupCargoType(cargo)}
                        className={`rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                          normalizeArabicText(newGroupCargoType) ===
                          normalizeArabicText(cargo)
                            ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        {cargo}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Daily Ledger General Notes */}
            {(currentLedger || groupsForDate.length > 0) && (
              <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={ledgerNotesDraft}
                    onChange={(e) => setLedgerNotesDraft(e.target.value)}
                    placeholder={t('distLedgerNotesPlaceholder')}
                    maxLength={300}
                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:bg-white disabled:opacity-75 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateLedgerNotes(selectedDate, ledgerNotesDraft)
                      }
                      className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      {t('distSaveLedgerNotes')}
                    </button>
                  )}
                </div>
              </section>
            )}

            {/* Distribution Cards List */}
            {groupsForDate.length === 0 ? (
              <section className="rounded-2xl border border-dashed border-slate-200 bg-white py-14 text-center dark:border-slate-800 dark:bg-[#111827]">
                <Building2 className="mx-auto mb-3 h-10 w-10 text-slate-300 dark:text-slate-600" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  {t('distEmptyDayTitle')}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {t('distEmptyDayHint')}
                </p>
              </section>
            ) : (
              <div className="space-y-5">
                {groupsForDate.map((group) => {
                  const groupItems = itemsByGroupId.get(group.id) ?? [];
                  const draft = getGroupDraft(group.id);
                  const duplicateVehicleConflict = draft.vehicleId
                    ? activeItemByVehicleId.get(draft.vehicleId)
                    : undefined;

                  const otherGroups = groupsForDate.filter(
                    (g) => g.id !== group.id
                  );

                  return (
                    <section
                      key={group.id}
                      className="rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-[#111827]"
                    >
                      {/* Group Header */}
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-3.5 rounded-t-2xl dark:border-slate-800 dark:bg-slate-900/50">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                              {group.clientName}
                            </h3>
                            {group.cargoType && (
                              <span className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-800 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-200">
                                <Package className="h-3 w-3" />
                                <span>{group.cargoType}</span>
                              </span>
                            )}
                            <span className="tabular-nums rounded-lg bg-slate-200/80 px-2 py-0.5 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              {groupItems.length}
                            </span>
                          </div>

                          {editingGroupId === group.id ? (
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                list="dist-cargo-types-list"
                                value={editingGroupCargoType}
                                onChange={(e) =>
                                  setEditingGroupCargoType(e.target.value)
                                }
                                placeholder={t('distCargoTypePlaceholder')}
                                maxLength={100}
                                className="w-full sm:w-56 rounded-xl border border-blue-400 bg-white px-3 py-1.5 text-xs text-slate-900 outline-none dark:border-blue-500 dark:bg-slate-900 dark:text-slate-100"
                              />
                              <input
                                type="text"
                                value={editingGroupNotes}
                                onChange={(e) =>
                                  setEditingGroupNotes(e.target.value)
                                }
                                placeholder={t('distGroupNotesPlaceholder')}
                                maxLength={240}
                                className="flex-1 rounded-xl border border-blue-400 bg-white px-3 py-1.5 text-xs text-slate-900 outline-none dark:border-blue-500 dark:bg-slate-900 dark:text-slate-100"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateDistributionGroup(group.id, {
                                    cargoType: editingGroupCargoType,
                                    notes: editingGroupNotes,
                                  });
                                  setEditingGroupId(null);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>{t('save')}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingGroupId(null)}
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                              >
                                {t('cancel')}
                              </button>
                            </div>
                          ) : (
                            group.notes && (
                              <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                                {group.notes}
                              </p>
                            )
                          )}
                        </div>

                        {!isReadOnly && editingGroupId !== group.id && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingGroupId(group.id);
                                setEditingGroupCargoType(group.cargoType ?? '');
                                setEditingGroupNotes(group.notes ?? '');
                              }}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              <span>{t('edit')}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteDistributionGroup(group)}
                              className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800/60 dark:bg-rose-950/30 dark:text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>{t('delete')}</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Driver Rows Inside Distribution */}
                      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {groupItems.map((item, idx) => {
                      const statusMeta = getDistributionStatusMeta(item.status);
                      const stageElapsedMs = Math.max(
                        0,
                        nowMs - (item.statusStartedAtMs || nowMs)
                      );
                      const unloadingWaitMs = getUnloadingDurationMs(item);
                      const isStatusMenuOpen = openStatusItemId === item.id;

                      const moveUp = () => {
                        if (idx === 0) return;
                        const nextOrder = groupItems.map((x) => x.id);
                        [nextOrder[idx - 1], nextOrder[idx]] = [
                          nextOrder[idx],
                          nextOrder[idx - 1],
                        ];
                        onReorderGroupItems(group.id, nextOrder);
                      };

                      const moveDown = () => {
                        if (idx >= groupItems.length - 1) return;
                        const nextOrder = groupItems.map((x) => x.id);
                        [nextOrder[idx], nextOrder[idx + 1]] = [
                          nextOrder[idx + 1],
                          nextOrder[idx],
                        ];
                        onReorderGroupItems(group.id, nextOrder);
                      };

                      return (
                        <div
                          key={item.id}
                          className="flex flex-col gap-3 px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between"
                        >
                          {/* Left: Order + Status Trigger + Driver & Vehicle */}
                          <div className="flex flex-wrap items-center gap-3 min-w-0 flex-1">
                            <div className="flex items-center gap-1">
                              <span className="tabular-nums inline-flex h-6 w-6 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {idx + 1}
                              </span>
                              {!isReadOnly && groupItems.length > 1 && (
                                <div className="flex flex-col">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={moveUp}
                                    title={t('distMoveUpTitle')}
                                    className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-25 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                  >
                                    <ArrowUp className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === groupItems.length - 1}
                                    onClick={moveDown}
                                    title={t('distMoveDownTitle')}
                                    className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-25 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                  >
                                    <ArrowDown className="h-3 w-3" />
                                  </button>
                                </div>
                              )}
                            </div>

                            {/* One-click Status Popover Trigger */}
                            <div
                              className="relative"
                              ref={isStatusMenuOpen ? statusMenuRef : undefined}
                            >
                              <button
                                type="button"
                                disabled={isReadOnly}
                                onClick={() =>
                                  setOpenStatusItemId((cur) =>
                                    cur === item.id ? null : item.id
                                  )
                                }
                                title={
                                  isReadOnly
                                    ? lang === 'ar'
                                      ? statusMeta.labelAr
                                      : statusMeta.labelEn
                                    : t('distChangeStatusHint')
                                }
                                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${statusMeta.pillClasses} ${
                                  isReadOnly
                                    ? 'cursor-default'
                                    : 'hover:ring-2 hover:ring-blue-400/40'
                                }`}
                              >
                                <DistributionStatusGlyph
                                  status={item.status}
                                  className="text-sm"
                                  iconClassName="h-4 w-4"
                                  strokeWidth={2.45}
                                />
                                <span>
                                  {lang === 'ar'
                                    ? statusMeta.shortAr
                                    : statusMeta.shortEn}
                                </span>
                              </button>

                              {isStatusMenuOpen && !isReadOnly && (
                                <div className="absolute start-0 top-full z-30 mt-1.5 w-64 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-[#0f172a]">
                                  {DISTRIBUTION_STATUSES.map((opt) => {
                                    const isCurrent = item.status === opt.id;
                                    return (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => {
                                          setOpenStatusItemId(null);
                                          if (!isCurrent) {
                                            onChangeItemStatus(item, opt.id);
                                          }
                                        }}
                                        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-start text-xs font-semibold transition-colors ${
                                          isCurrent
                                            ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200'
                                            : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/80'
                                        }`}
                                      >
                                        <span
                                          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${opt.pillClasses}`}
                                        >
                                          <DistributionStatusGlyph
                                            status={opt.id}
                                            className="text-sm"
                                            iconClassName="h-4 w-4"
                                            strokeWidth={2.45}
                                          />
                                        </span>
                                        <span className="flex-1 leading-snug">
                                          {lang === 'ar'
                                            ? opt.labelAr
                                            : opt.labelEn}
                                        </span>
                                        {isCurrent && (
                                          <Check className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>

                            {/* Driver & Vehicle Details */}
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                                  {item.driverName}
                                </span>
                                <span className="font-mono rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                                  {item.vehicleCode}
                                </span>
                                {item.vehiclePlate && (
                                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                                    {item.vehiclePlate}
                                    {item.trailerPlate
                                      ? ` / ${item.trailerPlate}`
                                      : ''}
                                  </span>
                                )}
                              </div>

                              {/* Timestamps & Waiting Duration */}
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                                <span className="inline-flex items-center gap-1 tabular-nums">
                                  <Clock className="h-3 w-3" />
                                  <span>
                                    {formatTimeShort(item.statusStartedAtMs, lang)}
                                  </span>
                                  <span>·</span>
                                  <span>
                                    {formatDurationCompact(stageElapsedMs, lang)}
                                  </span>
                                </span>

                                {item.status === 'unloading' && (
                                  <span className="inline-flex items-center gap-1 font-bold text-indigo-700 tabular-nums dark:text-indigo-300">
                                    <UnloadingStatusIcon
                                      className="h-3 w-3"
                                      strokeWidth={2.5}
                                    />
                                    <span>
                                      {t('distUnloadingWaitLabel')}:{' '}
                                      {formatDurationCompact(
                                        unloadingWaitMs,
                                        lang
                                      )}
                                    </span>
                                  </span>
                                )}

                                {item.status !== 'unloading' &&
                                  unloadingWaitMs > 0 && (
                                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 tabular-nums dark:text-emerald-300">
                                      <UnloadingStatusIcon
                                        className="h-3 w-3"
                                        strokeWidth={2.4}
                                      />
                                      <span>
                                        {t('distTotalUnloadingLabel')}:{' '}
                                        {formatDurationCompact(
                                          unloadingWaitMs,
                                          lang
                                        )}
                                      </span>
                                    </span>
                                  )}

                                {item.updatedByName && (
                                  <span>
                                    · {t('distUpdatedByLabel')}{' '}
                                    {item.updatedByName}
                                  </span>
                                )}
                              </div>

                              {/* Inline Notes Edit or Display */}
                              {editingItemId === item.id ? (
                                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                  <input
                                    type="text"
                                    value={editingItemNotes}
                                    onChange={(e) =>
                                      setEditingItemNotes(e.target.value)
                                    }
                                    placeholder={t('distRowNotesPlaceholder')}
                                    maxLength={240}
                                    className="flex-1 rounded-lg border border-blue-400 bg-white px-2.5 py-1 text-xs text-slate-900 outline-none dark:border-blue-500 dark:bg-slate-900 dark:text-slate-100"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onUpdateDistributionItem(item.id, {
                                        notes: editingItemNotes,
                                      });
                                      setEditingItemId(null);
                                    }}
                                    className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                                  >
                                    {t('save')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingItemId(null)}
                                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                                  >
                                    {t('cancel')}
                                  </button>
                                </div>
                              ) : (
                                item.notes && (
                                  <p className="text-xs text-slate-600 dark:text-slate-300">
                                    {item.notes}
                                  </p>
                                )
                              )}
                            </div>
                          </div>

                          {/* Right: Row Actions (History, Notes, Move Between Groups, Delete) */}
                          <div className="flex flex-wrap items-center gap-1.5 self-end lg:self-center">
                            <button
                              type="button"
                              onClick={() => {
                                setHistoryFilterItemId(item.id);
                                setHistoryModalOpen(true);
                              }}
                              title={t('distHistoryBtn')}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              <History className="h-3.5 w-3.5" />
                            </button>

                            {!isReadOnly && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingItemId(item.id);
                                    setEditingItemNotes(item.notes ?? '');
                                  }}
                                  title={t('edit')}
                                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>

                                {otherGroups.length > 0 && (
                                  <div className="relative inline-flex items-center">
                                    <ArrowLeftRight className="pointer-events-none absolute start-2 h-3 w-3 text-slate-400" />
                                    <select
                                      aria-label={t('distMoveToGroupLabel')}
                                      value=""
                                      onChange={(e) => {
                                        if (e.target.value) {
                                          onMoveDistributionItem(
                                            item,
                                            e.target.value
                                          );
                                        }
                                      }}
                                      className="rounded-xl border border-slate-200 bg-white py-1.5 pe-2.5 ps-6 text-xs font-semibold text-slate-700 outline-none hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                                    >
                                      <option value="">
                                        {t('distMoveToGroupLabel')}
                                      </option>
                                      {otherGroups.map((og) => (
                                        <option key={og.id} value={og.id}>
                                          {og.clientName}
                                          {og.notes ? ` (${og.notes})` : ''}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}

                                <button
                                  type="button"
                                  onClick={() => onDeleteDistributionItem(item)}
                                  title={t('delete')}
                                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800/60 dark:bg-rose-950/30 dark:text-rose-300"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Quick Add Driver + Vehicle Row Inside Group */}
                  {!isReadOnly && (
                    <div className="border-t border-slate-100 bg-slate-50/40 p-4 rounded-b-2xl dark:border-slate-800/80 dark:bg-slate-900/25">
                      {duplicateVehicleConflict && (
                        <div className="mb-3 flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 dark:border-rose-700/70 dark:bg-rose-950/50 dark:text-rose-200">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                          <span>
                            {t('distDuplicateTruckWarning')} (
                            {duplicateVehicleConflict.vehicleCode} —{' '}
                            {duplicateVehicleConflict.clientName} /{' '}
                            {duplicateVehicleConflict.driverName})
                          </span>
                        </div>
                      )}

                      <form
                        onSubmit={(e) => handleAddRowToGroup(group.id, e)}
                        className="grid grid-cols-1 gap-2.5 md:grid-cols-12"
                      >
                        <div className="md:col-span-4">
                          <input
                            type="text"
                            list={`dist-drivers-${group.id}`}
                            value={draft.driverName}
                            onChange={(e) =>
                              handleDriverChangeInGroup(group.id, e.target.value)
                            }
                            placeholder={t('distDriverPlaceholder')}
                            maxLength={80}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          />
                          <datalist id={`dist-drivers-${group.id}`}>
                            {driverOptions.map((opt) => (
                              <option key={opt.name} value={opt.name} />
                            ))}
                          </datalist>
                        </div>

                        <div className="md:col-span-4">
                          <select
                            value={draft.vehicleId}
                            onChange={(e) =>
                              updateGroupDraft(group.id, {
                                vehicleId: e.target.value,
                              })
                            }
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          >
                            <option value="">
                              {t('distVehiclePlaceholder')}
                            </option>
                            {vehicles.map((v) => {
                              const conflict = activeItemByVehicleId.get(v.id);
                              return (
                                <option key={v.id} value={v.id}>
                                  {v.code} — {v.plate}
                                  {conflict ? ` [${conflict.clientName}]` : ''}
                                </option>
                              );
                            })}
                          </select>
                        </div>

                        <div className="md:col-span-2">
                          <input
                            type="text"
                            value={draft.notes}
                            onChange={(e) =>
                              updateGroupDraft(group.id, {
                                notes: e.target.value,
                              })
                            }
                            placeholder={t('distRowNotesPlaceholder')}
                            maxLength={240}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <button
                            type="submit"
                            disabled={Boolean(duplicateVehicleConflict)}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-blue-600 dark:hover:bg-blue-700"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>{t('distAddRowBtn')}</span>
                          </button>
                        </div>
                      </form>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
          </>
        )}
      </div>

      {/* ============================================================
          A4 RTL PAPER-LEDGER PRINT LAYOUT (Matches Handwritten 2-Col Final Statement)
          ============================================================ */}
      <div className="distribution-print-sheet hidden print:block">
        {renderNotebookFinalSheet(true)}
      </div>

      {/* ============================================================
          ARCHIVE & SEARCH MODAL
          ============================================================ */}
      {archiveModalOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Archive className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {t('distArchiveModalTitle')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setArchiveModalOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="border-b border-slate-100 p-4 dark:border-slate-800">
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={archiveSearch}
                  onChange={(e) => setArchiveSearch(e.target.value)}
                  placeholder={t('distArchiveSearchPlaceholder')}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pe-3.5 ps-9 text-sm text-slate-900 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {archiveDays.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  {t('distArchiveEmpty')}
                </p>
              ) : (
                archiveDays.map((day) => (
                  <div
                    key={day.date}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-900/50"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-extrabold text-slate-900 dark:text-slate-100">
                          {day.date}
                        </span>
                        <span className="tabular-nums text-xs font-semibold text-slate-600 dark:text-slate-400">
                          · {day.groupsCount} {t('distStatsActiveClients')} ·{' '}
                          {day.itemsCount} {t('distStatsTotalTrucks')}
                        </span>
                      </div>
                      {day.clientNames.length > 0 && (
                        <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                          {day.clientNames.join(' · ')}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDate(day.date);
                        setArchiveModalOpen(false);
                      }}
                      className="rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                    >
                      {t('distArchiveInspectBtn')}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          MOVEMENT & TIME HISTORY MODAL
          ============================================================ */}
      {historyModalOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <History className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {t('distHistoryModalTitle')} ({selectedDate})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setHistoryModalOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="border-b border-slate-100 p-4 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder={t('distHistoryFilterPlaceholder')}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pe-3.5 ps-9 text-sm text-slate-900 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                {historyFilterItemId && (
                  <button
                    type="button"
                    onClick={() => setHistoryFilterItemId(null)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {t('allStatuses')}
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {historyForDate.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  {t('distHistoryEmpty')}
                </p>
              ) : (
                historyForDate.map((entry) => {
                  const toMeta = getDistributionStatusMeta(entry.toStatus);
                  const fromMeta = entry.fromStatus
                    ? getDistributionStatusMeta(entry.fromStatus)
                    : null;

                  return (
                    <div
                      key={entry.id}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono rounded-md bg-slate-200 px-2 py-0.5 text-xs font-bold text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                            {entry.vehicleCode}
                          </span>
                          <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {entry.driverName}
                          </span>
                          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            · {entry.clientName}
                          </span>
                        </div>
                        <span className="tabular-nums text-xs font-semibold text-slate-500 dark:text-slate-400">
                          {formatDateTimeShort(entry.changedAtMs, lang)}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                        {fromMeta && entry.fromStatus && (
                          <>
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 font-semibold ${fromMeta.pillClasses}`}
                            >
                              <DistributionStatusGlyph
                                status={entry.fromStatus}
                                iconClassName="h-3.5 w-3.5"
                                strokeWidth={2.4}
                              />
                              <span>
                                {lang === 'ar'
                                  ? fromMeta.shortAr
                                  : fromMeta.shortEn}
                              </span>
                            </span>
                            <span className="text-slate-400">→</span>
                          </>
                        )}

                        <span
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 font-bold ${toMeta.pillClasses}`}
                        >
                          <DistributionStatusGlyph
                            status={entry.toStatus}
                            iconClassName="h-3.5 w-3.5"
                            strokeWidth={2.4}
                          />
                          <span>
                            {lang === 'ar' ? toMeta.shortAr : toMeta.shortEn}
                          </span>
                        </span>

                        {entry.durationMs > 0 && (
                          <span className="tabular-nums text-slate-600 dark:text-slate-300">
                            · {t('distHistoryPrevStageDuration')}:{' '}
                            <strong
                              className={
                                entry.fromStatus === 'unloading'
                                  ? 'text-indigo-700 dark:text-indigo-300'
                                  : ''
                              }
                            >
                              {formatDurationCompact(entry.durationMs, lang)}
                            </strong>
                          </span>
                        )}

                        {entry.changedByName && (
                          <span className="text-slate-500 dark:text-slate-400">
                            · {entry.changedByName}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
