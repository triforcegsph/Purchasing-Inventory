import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Bell,
  Calculator,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Database,
  FilePlus2,
  FileSpreadsheet,
  GitFork,
  History,
  LayoutDashboard,
  Boxes,
  LogOut,
  Menu,
  PackageCheck,
  PackageMinus,
  Plus,
  RotateCcw,
  Route,
  Search,
  ShoppingCart,
  Star,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  BoqDocument,
  BoqItem,
  FuturePriceRule,
  InvoiceRecord,
  ItemMasterRecord,
  ModuleKey,
  NotificationItem,
  PoRecord,
  PqtoRecord,
  ProcessPhaseConfig,
  ProjectDefinition,
  PrRecord,
  ReceivingRecord,
  RequiredFieldConfig,
  RfqRecord,
  SmtpConfig,
  StockAdjustmentRecord,
  StockTransferRecord,
  TransactionLog,
  UomMasterRecord,
  UserAccount,
  UserGroup,
  UserRole,
  VendorRecord,
  WarehouseRecord,
  WarehouseStock,
  WithdrawalRecord,
} from './types/erp';
import {
  CIVIL_BOQ_ITEMS,
  CIVIL_PQTOS,
  INITIAL_ADJUSTMENTS,
  INITIAL_BOQ_ITEMS,
  INITIAL_FUTURE_PRICES,
  INITIAL_INVOICES,
  INITIAL_LOGS,
  INITIAL_NOTIFICATIONS,
  INITIAL_POS,
  INITIAL_PQTOS,
  INITIAL_PRS,
  INITIAL_RECEIVINGS,
  INITIAL_REQUIRED_CONFIG,
  INITIAL_RFQS,
  INITIAL_SMTP_CONFIG,
  INITIAL_STOCK,
  INITIAL_TRANSFERS,
  INITIAL_UOMS,
  INITIAL_VENDORS,
  INITIAL_WAREHOUSES,
  INITIAL_WITHDRAWALS,
} from './data/seedData';
import { BoqModule } from './components/BoqModule';
import { PqtoModule } from './components/PqtoModule';
import { PrModule } from './components/PrModule';
import { PoModule } from './components/PoModule';
import { ReceivingModule } from './components/ReceivingModule';
import { WithdrawalModule } from './components/WithdrawalModule';
import { TransfersAndSettingsModule } from './components/TransfersAndSettingsModule';
import { LogsModule } from './components/LogsModule';
import { NewRequestModal } from './components/NewRequestModal';
import { MyRequestsModal } from './components/MyRequestsModal';
import { LoginPage, SYSTEM_ACCOUNTS } from './components/LoginPage';
import { TrackingModule } from './components/TrackingModule';
import { fetchServerState, resetServerState, saveServerStateKey } from './utils/apiSync';
import { DEFAULT_USER_GROUPS, UserManagerModule } from './components/UserManagerModule';
import { DEFAULT_PROCESS_PHASES, ProcessDesignerModule } from './components/ProcessDesignerModule';
import { QuickTrackProvider } from './components/QuickTrackContext';
import { VendorsRfqModule } from './components/VendorsRfqModule';
import { InvoicesModule } from './components/InvoicesModule';
import { DashboardModule } from './components/DashboardModule';
import { CommandPalette } from './components/CommandPalette';
import { computeBoqSections, isTransactionalBoqItem } from './utils/boq';
import { ItemMasterModule } from './components/ItemMasterModule';
import { buildInitialItemMaster } from './utils/itemMaster';
import { canAccessSite, getUserSites } from './utils/sites';
import { MasterDataModule } from './components/MasterDataModule';
import { sendSmtpEmail } from './utils/smtpClient';
import {
  notifyLowStockItems,
  notifyPoCreated,
  notifyPoDecision,
  notifyPrDecision,
  notifyPrSubmitted,
  notifyReceivingPosted,
  notifyRfqToVendors,
  notifyWithdrawalEvent,
  sendManagementSummaryDigest,
} from './utils/erpNotifications';

interface NavGroup {
  group: string;
  items: {
    key: ModuleKey;
    code: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    group: 'Overview',
    items: [
      { key: 'dashboard', code: 'DASH', label: 'Dashboard', icon: LayoutDashboard },
    ],
  },
  {
    group: 'Project & Take-Off',
    items: [
      { key: 'boq', code: 'BOQ', label: 'Bill of Quantities', icon: FileSpreadsheet },
      { key: 'pqto', code: 'PQTO', label: 'Project Qty Take-Off', icon: Calculator },
    ],
  },
  {
    group: 'Purchasing Management',
    items: [
      { key: 'pr', code: 'PR', label: 'Purchase Requisition', icon: ClipboardList },
      // { key: 'rfq', code: 'RFQ', label: 'Vendors & RFQ', icon: Search },
      { key: 'po', code: 'PO', label: 'Purchase Order', icon: ShoppingCart },
      // { key: 'invoices', code: 'AP', label: 'AP Invoices (3-Way)', icon: FilePlus2 },
    ],
  },
  {
    group: 'Inventory & Warehouse',
    items: [
      { key: 'items', code: 'ITM', label: 'Item Master', icon: Boxes },
      { key: 'receiving', code: 'RCV', label: 'Receiving (DR)', icon: PackageCheck },
      { key: 'withdrawal', code: 'WD', label: 'Withdrawal', icon: PackageMinus },
      { key: 'transfers', code: 'OTH', label: 'Transfers & Rules', icon: ArrowLeftRight },
    ],
  },
  {
    group: 'Tracking & Audit',
    items: [
      { key: 'tracking', code: 'TRK', label: 'End-to-End Tracking', icon: Route },
      { key: 'masterdata', code: 'MDR', label: 'Master Data', icon: Database },
      { key: 'workflow', code: 'WFL', label: 'Process Designer', icon: GitFork },
      { key: 'logs', code: 'LOG', label: 'Transaction Logs', icon: History },
      { key: 'users', code: 'USR', label: 'User Manager', icon: Users },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

const ROLE_MODULES: Record<UserRole, ModuleKey[]> = {
  'Applicant/Requestor': ['dashboard', 'boq', 'pqto', 'pr', 'withdrawal', 'tracking'],
  'REQ Approver': ['dashboard', 'boq', 'pqto', 'pr', 'rfq', 'po', 'masterdata', 'tracking', 'logs'],
  'PO Approver': ['dashboard', 'boq', 'pqto', 'pr', 'rfq', 'po', 'invoices', 'masterdata', 'tracking', 'logs'],
  'Warehouse Manager': ['dashboard', 'boq', 'pqto', 'items', 'receiving', 'withdrawal', 'transfers', 'po', 'masterdata', 'tracking', 'logs'],
  'Purchaser': ['dashboard', 'boq', 'pqto', 'pr', 'rfq', 'po', 'items', 'invoices', 'transfers', 'masterdata', 'tracking', 'logs'],
  'Admin': ['dashboard', 'boq', 'pqto', 'pr', 'rfq', 'po', 'items', 'receiving', 'invoices', 'withdrawal', 'transfers', 'masterdata', 'tracking', 'logs', 'users'],
};

const ROLE_DEFAULT_MODULE: Record<UserRole, ModuleKey> = {
  'Applicant/Requestor': 'pr',
  'REQ Approver': 'pr',
  'PO Approver': 'po',
  'Warehouse Manager': 'receiving',
  'Purchaser': 'po',
  'Admin': 'transfers',
};

const DEFAULT_PROJECTS: ProjectDefinition[] = [
  { code: 'PROJ-TWRB', name: 'Tower B', jobNo: 'JOB-2026-884' },
  { code: 'PROJ-CIVIL1', name: 'Site Infra', jobNo: 'JOB-CIV-2026-01' },
];

function useCachedState<T>(key: string, defaultValue: T): [T, React.Dispatch<React.SetStateAction<T>>] {
  const storageKey = `erp_cache_${key}`;
  const [state, setState] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? (JSON.parse(saved) as T) : defaultValue;
    } catch {
      return defaultValue;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [storageKey, state]);

  return [state, setState];
}

const INITIAL_ITEM_MASTER = buildInitialItemMaster(INITIAL_STOCK, INITIAL_BOQ_ITEMS);

export function App() {
  const [rawAccounts, setAccounts] = useCachedState<UserAccount[]>('accounts', SYSTEM_ACCOUNTS);
  const admin2Preset = SYSTEM_ACCOUNTS.find((a) => a.id === 'usr-admin-2');
  const accounts = useMemo(
    () =>
      admin2Preset && !rawAccounts.some((a) => a.id === 'usr-admin-2')
        ? [...rawAccounts, admin2Preset]
        : rawAccounts,
    [rawAccounts, admin2Preset]
  );
  const [groups, setGroups] = useCachedState<UserGroup[]>('userGroups', DEFAULT_USER_GROUPS);
  const [processPhases, setProcessPhases] = useCachedState<ProcessPhaseConfig[]>('processPhases', DEFAULT_PROCESS_PHASES);
  const [currentUser, setCurrentUser] = useCachedState<UserAccount | null>('currentUser', null);
  const [activeModule, setActiveModule] = useCachedState<ModuleKey>('activeModule', 'boq');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [funcJump, setFuncJump] = useState('');
  const [businessUnit, setBusinessUnit] = useCachedState<string>('businessUnit', 'PROJ-TWRB');
  const [showNotifs, setShowNotifs] = useState(false);
  const [trackingQuery, setTrackingQuery] = useState('');
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [favoriteModules, setFavoriteModules] = useCachedState<ModuleKey[]>('favoriteModules', ['dashboard', 'pr', 'tracking']);
  const [recentDocs, setRecentDocs] = useCachedState<string[]>('recentDocs', []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette((v) => !v);
      } else if (e.key === 'Escape') {
        setShowCommandPalette(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleFavoriteModule = (mod: ModuleKey) => {
    setFavoriteModules((prev) =>
      prev.includes(mod) ? prev.filter((m) => m !== mod) : [...prev, mod]
    );
  };

  const recordRecentDoc = (docNo: string) => {
    if (!docNo) return;
    setRecentDocs((prev) => [docNo, ...prev.filter((d) => d !== docNo)].slice(0, 8));
  };

  const liveUser = currentUser ? accounts.find((a) => a.id === currentUser.id) || currentUser : null;
  const activeRole: UserRole = liveUser?.role || 'Applicant/Requestor';
  const currentFullName = liveUser?.fullName || 'Engr. John Doe';
  const isRequestor = activeRole === 'Applicant/Requestor';
  const MAX_PENDING_REQUESTS = liveUser?.maxPendingRequests ?? 3;

  // Core ERP State (Persisted to Browser Cache DB)
  const INITIAL_BOQ_DOC: BoqDocument = {
    id: 'boq-doc-1',
    boqNo: 'BOQ-2026-001',
    title: 'Master Project BOQ',
    status: 'Draft',
    createdAt: '2026-11-16 08:00',
    items: INITIAL_BOQ_ITEMS,
  };
  const [boqDocs, setBoqDocs] = useCachedState<BoqDocument[]>('boqDocs', [INITIAL_BOQ_DOC]);
  const [activeBoqId, setActiveBoqId] = useCachedState<string>('activeBoqId', 'boq-doc-1');
  const activeBoqDoc = boqDocs.find((d) => d.id === activeBoqId) || boqDocs[0] || INITIAL_BOQ_DOC;
  const boqItems = activeBoqDoc.items;
  const boqStatus = activeBoqDoc.status;
  const setBoqItems: React.Dispatch<React.SetStateAction<BoqItem[]>> = (updater) => {
    setBoqDocs((prev) =>
      prev.map((d) => {
        if (d.id !== activeBoqDoc.id) return d;
        const nextItems = typeof updater === 'function' ? updater(d.items) : updater;
        return { ...d, items: nextItems };
      })
    );
  };
  const setBoqStatus = (status: 'Draft' | 'Posted') => {
    setBoqDocs((prev) => prev.map((d) => (d.id === activeBoqDoc.id ? { ...d, status } : d)));
  };
  const [pqtos, setPqtos] = useCachedState<PqtoRecord[]>('pqtos', INITIAL_PQTOS);
  const [prs, setPrs] = useCachedState<PrRecord[]>('prs', INITIAL_PRS);
  const [pos, setPos] = useCachedState<PoRecord[]>('pos', INITIAL_POS);
  const [receivings, setReceivings] = useCachedState<ReceivingRecord[]>('receivings', INITIAL_RECEIVINGS);
  const [stock, setStock] = useCachedState<WarehouseStock[]>('stock', INITIAL_STOCK);
  const [withdrawals, setWithdrawals] = useCachedState<WithdrawalRecord[]>('withdrawals', INITIAL_WITHDRAWALS);
  const [transfers, setTransfers] = useCachedState<StockTransferRecord[]>('transfers', INITIAL_TRANSFERS);
  const [logs, setLogs] = useCachedState<TransactionLog[]>('logs', INITIAL_LOGS);
  const [notifications, setNotifications] = useCachedState<NotificationItem[]>('notifications', INITIAL_NOTIFICATIONS);
  const [config, setConfig] = useCachedState<RequiredFieldConfig>('config', INITIAL_REQUIRED_CONFIG);
  const [smtpConfig, setSmtpConfig] = useCachedState<SmtpConfig>('smtpConfig', INITIAL_SMTP_CONFIG);
  const [vendors, setVendors] = useCachedState<VendorRecord[]>('vendors', INITIAL_VENDORS);
  const [rfqs, setRfqs] = useCachedState<RfqRecord[]>('rfqs', INITIAL_RFQS);
  const [invoices, setInvoices] = useCachedState<InvoiceRecord[]>('invoices', INITIAL_INVOICES);
  const [adjustments, setAdjustments] = useCachedState<StockAdjustmentRecord[]>('adjustments', INITIAL_ADJUSTMENTS);
  const [itemMaster, setItemMaster] = useCachedState<ItemMasterRecord[]>(
    'itemMaster',
    INITIAL_ITEM_MASTER
  );
  const [projects, setProjects] = useCachedState<ProjectDefinition[]>('projects', DEFAULT_PROJECTS);
  const [warehouses, setWarehouses] = useCachedState<WarehouseRecord[]>('warehouses', INITIAL_WAREHOUSES);
  const [uoms, setUoms] = useCachedState<UomMasterRecord[]>('uoms', INITIAL_UOMS);
  const [futurePrices, setFuturePrices] = useCachedState<FuturePriceRule[]>(
    'futurePrices',
    INITIAL_FUTURE_PRICES
  );
  const [projectWorkspaces, setProjectWorkspaces] = useCachedState<
    Record<string, { boqItems: BoqItem[]; pqtos: PqtoRecord[]; boqStatus: 'Draft' | 'Posted' }>
  >('projectWorkspaces', {});

  const handleResetDemoDb = () => {
    try {
      Object.keys(localStorage).forEach((k) => {
        if (k.startsWith('erp_cache_')) localStorage.removeItem(k);
      });
    } catch {
      // ignore storage errors
    }
    setBusinessUnit('PROJ-TWRB');
    setAccounts(SYSTEM_ACCOUNTS);
    setGroups(DEFAULT_USER_GROUPS);
    setProcessPhases(DEFAULT_PROCESS_PHASES);
    setActiveModule(currentUser ? ROLE_DEFAULT_MODULE[currentUser.role] : 'boq');
    setBoqDocs([INITIAL_BOQ_DOC]);
    setActiveBoqId('boq-doc-1');
    setPqtos(INITIAL_PQTOS);
    setPrs(INITIAL_PRS);
    setPos(INITIAL_POS);
    setReceivings(INITIAL_RECEIVINGS);
    setStock(INITIAL_STOCK);
    setWithdrawals(INITIAL_WITHDRAWALS);
    setTransfers(INITIAL_TRANSFERS);
    setLogs(INITIAL_LOGS);
    setNotifications(INITIAL_NOTIFICATIONS);
    setConfig(INITIAL_REQUIRED_CONFIG);
    setSmtpConfig(INITIAL_SMTP_CONFIG);
    setVendors(INITIAL_VENDORS);
    setRfqs(INITIAL_RFQS);
    setInvoices(INITIAL_INVOICES);
    setAdjustments(INITIAL_ADJUSTMENTS);
    setItemMaster(INITIAL_ITEM_MASTER);
    setProjects(DEFAULT_PROJECTS);
    setWarehouses(INITIAL_WAREHOUSES);
    setUoms(INITIAL_UOMS);
    setFuturePrices(INITIAL_FUTURE_PRICES);
    setProjectWorkspaces({});
    void resetServerState();
  };

  // Sync core ERP state with Express /api/state (MSSQL + persistent fallback) while keeping localStorage cache
  const apiHydratedRef = useRef(false);
  const lastSyncedJsonRef = useRef<Record<string, string>>({});
  const lastLocalEditAtRef = useRef<number>(0);

  useEffect(() => {
    let cancelled = false;
    const applyRemoteState = (remote: Record<string, unknown>) => {
      const apply = <T,>(key: string, setter: React.Dispatch<React.SetStateAction<T>>) => {
        if (Object.prototype.hasOwnProperty.call(remote, key) && remote[key] !== undefined) {
          const val = remote[key] as T;
          const serialized = JSON.stringify(val);
          if (lastSyncedJsonRef.current[key] !== serialized) {
            lastSyncedJsonRef.current[key] = serialized;
            setter(val);
          }
        }
      };
      apply('boqDocs', setBoqDocs);
      apply('pqtos', setPqtos);
      apply('prs', setPrs);
      apply('pos', setPos);
      apply('receivings', setReceivings);
      apply('withdrawals', setWithdrawals);
      apply('stock', setStock);
      apply('transfers', setTransfers);
      apply('vendors', setVendors);
      apply('itemMaster', setItemMaster);
      apply('futurePrices', setFuturePrices);
      apply('warehouses', setWarehouses);
      apply('uoms', setUoms);
      apply('projects', setProjects);
      apply('accounts', setAccounts);
      apply('groups', setGroups);
      apply('config', setConfig);
      apply('smtpConfig', setSmtpConfig);
      apply('logs', setLogs);
    };

    (async () => {
      const remote = await fetchServerState();
      if (cancelled) return;
      if (remote) applyRemoteState(remote);
      apiHydratedRef.current = true;
    })();

    const pollTimer = window.setInterval(async () => {
      if (!apiHydratedRef.current) return;
      if (Date.now() - lastLocalEditAtRef.current < 2000) return;
      const remote = await fetchServerState();
      if (cancelled || !remote) return;
      if (Date.now() - lastLocalEditAtRef.current < 2000) return;
      applyRemoteState(remote);
    }, 10000);

    return () => {
      cancelled = true;
      window.clearInterval(pollTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!apiHydratedRef.current) return;
    lastLocalEditAtRef.current = Date.now();
    const entries: Array<[string, unknown]> = [
      ['boqDocs', boqDocs],
      ['pqtos', pqtos],
      ['prs', prs],
      ['pos', pos],
      ['receivings', receivings],
      ['withdrawals', withdrawals],
      ['stock', stock],
      ['transfers', transfers],
      ['vendors', vendors],
      ['itemMaster', itemMaster],
      ['futurePrices', futurePrices],
      ['warehouses', warehouses],
      ['uoms', uoms],
      ['projects', projects],
      ['accounts', accounts],
      ['groups', groups],
      ['config', config],
      ['smtpConfig', smtpConfig],
      ['logs', logs],
    ];
    const timer = window.setTimeout(() => {
      for (const [key, val] of entries) {
        try {
          const serialized = JSON.stringify(val);
          if (lastSyncedJsonRef.current[key] !== serialized) {
            lastSyncedJsonRef.current[key] = serialized;
            void saveServerStateKey(key, val);
          }
        } catch {
          // ignore serialization errors
        }
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [
    boqDocs,
    pqtos,
    prs,
    pos,
    receivings,
    withdrawals,
    stock,
    transfers,
    vendors,
    itemMaster,
    futurePrices,
    warehouses,
    uoms,
    projects,
    accounts,
    groups,
    config,
    smtpConfig,
    logs,
  ]);

  // Navigation context
  const [selectedPqtoForPr, setSelectedPqtoForPr] = useState<string | undefined>(undefined);
  const [selectedPrForPo, setSelectedPrForPo] = useState<string | undefined>(undefined);
  const [selectedPoForReceiving, setSelectedPoForReceiving] = useState<string | undefined>(undefined);
  const [showNewRequestModal, setShowNewRequestModal] = useState(false);
  const [showNewRequestChooser, setShowNewRequestChooser] = useState(false);
  const [boqRequestPrompt, setBoqRequestPrompt] = useState(false);
  const [showMyRequestsModal, setShowMyRequestsModal] = useState(false);
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [newProjCode, setNewProjCode] = useState('');
  const [newProjName, setNewProjName] = useState('');
  const [newProjJobNo, setNewProjJobNo] = useState('');
  const [newProjTemplate, setNewProjTemplate] = useState<'blank' | 'sample'>('blank');
  const [newProjError, setNewProjError] = useState<string | null>(null);

  const handleProjectChange = (newProj: string) => {
    setProjectWorkspaces((prev) => ({
      ...prev,
      [businessUnit]: { boqItems, pqtos, boqStatus },
    }));
    setBusinessUnit(newProj);
    const saved = projectWorkspaces[newProj];
    if (saved) {
      setBoqItems(saved.boqItems);
      setPqtos(saved.pqtos);
      setBoqStatus(saved.boqStatus);
    } else if (newProj === 'PROJ-CIVIL1') {
      setBoqItems(CIVIL_BOQ_ITEMS);
      setPqtos(CIVIL_PQTOS);
      setBoqStatus('Posted');
    } else if (newProj === 'PROJ-TWRB') {
      setBoqItems(INITIAL_BOQ_ITEMS);
      setPqtos(INITIAL_PQTOS);
      setBoqStatus('Draft');
    } else {
      setBoqItems([]);
      setPqtos([]);
      setBoqStatus('Draft');
    }
    addLog('System', newProj, 'Switched Project', `Active workspace switched to ${newProj}`);
  };

  const handleCreateProject = () => {
    setNewProjError(null);
    const code = newProjCode.trim().toUpperCase().replace(/\s+/g, '-');
    const name = newProjName.trim();
    const jobNo = newProjJobNo.trim().toUpperCase();
    if (!code || !name || !jobNo) {
      setNewProjError('Project Code, Project Name, and Job / Project No. are required.');
      return;
    }
    if (projects.some((p) => p.code.toUpperCase() === code)) {
      setNewProjError(`Project code "${code}" already exists.`);
      return;
    }

    const initialBoq: BoqItem[] =
      newProjTemplate === 'sample'
        ? INITIAL_BOQ_ITEMS.map((it, idx) => ({ ...it, id: `${code}-boq-${idx + 1}` }))
        : [];
    const initialPqto: PqtoRecord[] = [
      {
        id: `pqto-${Date.now()}`,
        pqtoNo: `PQTO-${code}-001`,
        projectTitle: name,
        jobNo,
        createdAt: new Date().toISOString().slice(0, 10),
        status: 'Draft',
        items: initialBoq
          .filter(isTransactionalBoqItem)
          .map((i) => ({
            boqItemId: i.id,
            itemCode: i.itemCode,
            description: i.description,
            boqUom: i.boqUom,
            boqQty: i.boqQty,
            pqtoUom: i.pqtoUom,
            pqtoQty: i.pqtoQty,
            prOrderedQty: 0,
            assignedLocation: i.assignedLocation || 'Site-Wide',
          })),
      },
    ];

    setProjectWorkspaces((prev) => ({
      ...prev,
      [businessUnit]: { boqItems, pqtos, boqStatus },
      [code]: { boqItems: initialBoq, pqtos: initialPqto, boqStatus: 'Draft' },
    }));
    setProjects((prev) => [...prev, { code, name, jobNo }]);
    setBusinessUnit(code);
    setBoqItems(initialBoq);
    setPqtos(initialPqto);
    setBoqStatus('Draft');
    addLog('System', code, 'Created Project', `Created project ${code} (${name}) — Job ${jobNo}`);
    setShowNewProjectModal(false);
    setNewProjCode('');
    setNewProjName('');
    setNewProjJobNo('');
    setNewProjTemplate('blank');
    if (allowedModules.includes('boq')) {
      setActiveModule('boq');
    }
  };

  const handleLogin = (account: UserAccount) => {
    setCurrentUser(account);
    const userSites = getUserSites(account);
    if (userSites && !userSites.includes(businessUnit) && userSites[0]) {
      setBusinessUnit(userSites[0]);
    }
    const defaultMod = ROLE_DEFAULT_MODULE[account.role];
    const grp = groups.find((g) => g.id === account.groupId);
    const mods = account.allowedModules?.length
      ? account.allowedModules
      : grp?.allowedModules?.length
        ? grp.allowedModules
        : ROLE_MODULES[account.role];
    setActiveModule(mods.includes(defaultMod) ? defaultMod : mods[0]);
    addLog('System', account.role, 'User Signed In', `${account.fullName} (${account.username}) logged in.`);
  };

  const handleLogout = () => {
    if (currentUser) {
      addLog('System', currentUser.role, 'User Signed Out', `${currentUser.fullName} signed out.`);
    }
    setCurrentUser(null);
  };

  const liveGroup = liveUser?.groupId ? groups.find((g) => g.id === liveUser.groupId) : undefined;
  const baseAllowedModules =
    liveUser?.allowedModules && liveUser.allowedModules.length > 0
      ? liveUser.allowedModules
      : liveGroup?.allowedModules?.length
        ? liveGroup.allowedModules
        : ROLE_MODULES[activeRole];
  // Admins always get the Item Master, even with access lists saved before it existed.
  const allowedModules: ModuleKey[] =
    activeRole === 'Admin' && !baseAllowedModules.includes('items')
      ? [...baseAllowedModules, 'items']
      : baseAllowedModules;
  const visibleNavGroups = NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items
      .filter((it) => allowedModules.includes(it.key))
      .map((it) => {
        if (activeRole === 'Purchaser' && it.key === 'transfers') {
          return { ...it, code: 'INV', label: 'Inventory & Cost' };
        }
        if (activeRole === 'Warehouse Manager' && it.key === 'transfers') {
          return { ...it, label: 'Inventory & Transfers' };
        }
        return it;
      }),
  })).filter((g) => g.items.length > 0);

  const visibleNavItems = visibleNavGroups.flatMap((g) => g.items);
  const activeNavItem = visibleNavItems.find((i) => i.key === activeModule) || ALL_NAV_ITEMS[0];

  const normalizedUser = currentFullName.trim().toLowerCase();
  const visiblePrs = isRequestor
    ? prs.filter((p) => p.applicant.trim().toLowerCase() === normalizedUser)
    : prs;
  const visiblePos = isRequestor
    ? pos.filter((p) => p.applicant.trim().toLowerCase() === normalizedUser)
    : pos;
  const visibleWithdrawals = isRequestor
    ? withdrawals.filter((w) => w.requestedBy.trim().toLowerCase() === normalizedUser)
    : withdrawals;
  const pendingPrCount = prs.filter(
    (p) => p.applicant.trim().toLowerCase() === normalizedUser && p.status === 'Pending Approval'
  ).length;

  const handleFunctionJump = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = funcJump.trim();
    const q = raw.toUpperCase();
    if (!q) return;
    const aliasMap: Record<string, ModuleKey> = {
      DASH: 'dashboard',
      PRQ: 'pr',
      POE: 'po',
      GRN: 'receiving',
      ISS: 'withdrawal',
      STR: 'transfers',
    };
    const match =
      ALL_NAV_ITEMS.find((i) => i.key === aliasMap[q]) ||
      ALL_NAV_ITEMS.find((i) => i.code === q || i.label.toUpperCase().includes(q));
    if (match && allowedModules.includes(match.key)) {
      setActiveModule(match.key);
      setFuncJump('');
      return;
    }
    if (allowedModules.includes('tracking')) {
      setTrackingQuery(raw);
      setActiveModule('tracking');
      setFuncJump('');
    }
  };

  const addLog = (module: string, docNo: string, action: string, comments: string, spName = 'SP-MECH-ALPHA') => {
    const entry: TransactionLog = {
      id: `log-${Date.now()}-${Math.random()}`,
      timestamp: new Date().toISOString().slice(0, 19).replace('T', ' '),
      adminOrUser: `${activeRole} (Admin)`,
      spName,
      module,
      docNo,
      action,
      comments,
    };
    setLogs((prev) => [entry, ...prev]);
  };

  const pushNotification = (recipientRole: 'Approver' | 'Applicant', title: string, message: string) => {
    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        recipientRole,
        title,
        message,
        timestamp: new Date().toLocaleTimeString(),
        read: false,
      },
      ...prev,
    ]);
  };

  const startNewRequestFromBoq = () => {
    if (activeBoqDoc.items.length > 0 || activeBoqDoc.status === 'Posted') {
      const nextNum = boqDocs.length + 1;
      const newDoc: BoqDocument = {
        id: `boq-doc-${Date.now()}`,
        boqNo: `BOQ-2026-${String(nextNum).padStart(3, '0')}`,
        title: `New Request (${currentFullName})`,
        status: 'Draft',
        createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
        items: [],
      };
      setBoqDocs((prev) => [newDoc, ...prev]);
      setActiveBoqId(newDoc.id);
    }
    setBoqRequestPrompt(true);
    setActiveModule('boq');
  };

  const handleSaveBoqDraft = () => {
    setBoqStatus('Draft');
    addLog('BOQ', 'BOQ-2026-001', 'Saved as Draft', `${boqItems.length} rows saved in BOQ draft.`);
  };

  const handlePostBoqToPqto = () => {
    setBoqStatus('Posted');
    const transactionalItems = boqItems.filter(isTransactionalBoqItem);
    const sectionOf = computeBoqSections(boqItems);
    const newPqtoNo = `PQTO-2026-00${pqtos.length + 1}`;
    const newPqto: PqtoRecord = {
      id: `pqto-${Date.now()}`,
      pqtoNo: newPqtoNo,
      boqNo: activeBoqDoc.boqNo,
      jobNo: 'JOB-2026-884',
      projectTitle: 'Posted from BOQ Workspace',
      status: 'Posted',
      createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      items: transactionalItems.map((it) => ({
        boqItemId: it.id,
        itemCode: it.itemCode,
        description: it.description,
        boqUom: it.boqUom || 'lot',
        boqQty: it.boqQty,
        pqtoUom: it.pqtoUom || 'PC/s',
        pqtoQty: it.pqtoQty || it.boqQty,
        prOrderedQty: 0,
        assignedLocation: it.assignedLocation || 'Site-Wide',
        ...(sectionOf[it.id] ? { section: sectionOf[it.id] } : {}),
      })),
    };
    setPqtos((prev) => [newPqto, ...prev]);
    addLog(
      'BOQ',
      'BOQ-2026-001',
      'Posted to PQTO',
      `Created ${newPqtoNo} with ${transactionalItems.length} transactional items (excluded blank & works-related rows).`
    );

    if (smtpConfig.notifyOnBoqToPr) {
      pushNotification(
        'Applicant',
        'SMTP Alert: BOQ Posted to PQTO/PR',
        `Notification queued via ${smtpConfig.host} to ${smtpConfig.recipientBoqToPr} for ${newPqtoNo}.`
      );
      sendSmtpEmail(smtpConfig, {
        to: smtpConfig.recipientBoqToPr,
        subject: `[ERP] BOQ Posted to ${newPqtoNo}`,
        text: `BOQ has been posted to ${newPqtoNo} (${transactionalItems.length} transactional items) by ${currentFullName}.`,
      })
        .then((res) => {
          addLog(
            'SMTP',
            newPqtoNo,
            res.ok ? 'Email Dispatched (Nodemailer)' : 'Email Dispatch Failed',
            res.ok
              ? `Sent to ${smtpConfig.recipientBoqToPr} via ${smtpConfig.host}:${smtpConfig.port} (ID: ${res.messageId || 'ok'}).`
              : `Failed sending to ${smtpConfig.recipientBoqToPr}: ${res.error || 'Unknown error'}`
          );
        })
        .catch(() => {
          addLog(
            'SMTP',
            newPqtoNo,
            'Email Queued (SMTP Unreachable)',
            `In-app alert recorded; SMTP endpoint unavailable for ${smtpConfig.recipientBoqToPr}.`
          );
        });
    }

    if (allowedModules.includes('pqto')) {
      setActiveModule('pqto');
    }
  };

  const handleApprovePr = (prId: string) => {
    setPrs((prev) =>
      prev.map((p) => (p.id === prId ? { ...p, status: 'Approved' } : p))
    );
    const pr = prs.find((p) => p.id === prId);
    if (pr) {
      addLog('PR', pr.prNo, 'Approved', 'PR approved for PO conversion.', pr.spName);
      pushNotification('Applicant', 'PR Approved', `${pr.prNo} has been approved and is ready for PO.`);
      notifyPrDecision(smtpConfig, accounts, pr, 'Approved');
    }
  };

  const handleRejectPr = (prId: string, comments: string) => {
    setPrs((prev) =>
      prev.map((p) => (p.id === prId ? { ...p, status: 'Rejected' } : p))
    );
    const pr = prs.find((p) => p.id === prId);
    if (pr) {
      addLog('PR', pr.prNo, 'REJECTED', comments, pr.spName);
      pushNotification('Applicant', `PR Rejected: ${pr.prNo}`, `Reason: ${comments}`);
      notifyPrDecision(smtpConfig, accounts, pr, 'Rejected', comments);
    }
  };

  const handleApprovePo = (poId: string) => {
    setPos((prev) =>
      prev.map((p) => (p.id === poId ? { ...p, status: 'Approved' } : p))
    );
    const po = pos.find((p) => p.id === poId);
    if (po) {
      addLog('PO', po.poNo, 'Approved', `IAAS2: ${po.iaas2RefNo} approved.`, po.spName);
      pushNotification('Applicant', 'PO Approved', `${po.poNo} (${po.iaas2RefNo}) is approved for Receiving.`);
      notifyPoDecision(smtpConfig, accounts, vendors, po, 'Approved');
    }
  };

  const handleRejectPo = (poId: string, comments: string) => {
    setPos((prev) =>
      prev.map((p) =>
        p.id === poId
          ? { ...p, status: 'Returned to Applicant', rejectionComments: comments }
          : p
      )
    );
    const po = pos.find((p) => p.id === poId);
    if (po) {
      addLog('PO', po.poNo, 'REJECTED → Returned to Applicant', comments, po.spName);
      pushNotification(
        'Applicant',
        `PO Rejected: ${po.poNo}`,
        `Returned to ${po.applicant}. Comment: "${comments}"`
      );
      notifyPoDecision(smtpConfig, accounts, vendors, po, 'Returned', comments);
    }
  };

  const handlePostReceiving = (rec: ReceivingRecord) => {
    setReceivings((prev) => [rec, ...prev]);

    setPos((prev) =>
      prev.map((po) => {
        if (po.poNo !== rec.poNo) return po;
        const updatedItems = po.items.map((poIt) => {
          const recIt = rec.items.find((r) => r.itemCode === poIt.itemCode);
          if (!recIt) return poIt;
          return { ...poIt, receivedQty: poIt.receivedQty + recIt.actualReceivedQty };
        });
        const allDone = updatedItems.every((i) => i.receivedQty >= i.poQty);
        return {
          ...po,
          items: updatedItems,
          status: allDone ? 'Completed' : 'Partially Received',
        };
      })
    );

    setStock((prev) => {
      const next = prev.map((s) => ({ ...s }));
      rec.items.forEach((recIt) => {
        if (recIt.actualReceivedQty <= 0) return;
        const idx = next.findIndex((s) => s.itemCode === recIt.itemCode);
        if (idx >= 0) {
          next[idx] = {
            ...next[idx],
            availableStock: next[idx].availableStock + recIt.actualReceivedQty,
          };
        } else {
          next.push({
            id: `stk-${Date.now()}-${recIt.itemCode}`,
            itemCode: recIt.itemCode,
            description: recIt.description,
            uom: recIt.uom,
            systemTag: 'MEPF - Chilled Water',
            assignedLocation: 'Central Warehouse',
            availableStock: recIt.actualReceivedQty,
            reservedStock: 0,
          });
        }
      });
      return next;
    });

    addLog(
      'Receiving',
      rec.grnNo,
      `Posted (${rec.status})`,
      `PO: ${rec.poNo} | DR: ${rec.drNo} (${rec.drDate})`,
      rec.spName
    );
    const linkedPo = pos.find((p) => p.poNo === rec.poNo);
    notifyReceivingPosted(smtpConfig, accounts, rec, linkedPo);
  };

  const handlePostWithdrawal = (wd: WithdrawalRecord) => {
    setWithdrawals((prev) => [wd, ...prev]);
    if (wd.status === 'With Stock') {
      const wdItem = wd.items[0];
      if (wdItem) {
        const updatedLow: WarehouseStock[] = [];
        setStock((prev) =>
          prev.map((s) => {
            if (s.itemCode !== wdItem.itemCode) return s;
            const nextAvail = Math.max(0, s.availableStock - wdItem.requestedQty);
            const updated = { ...s, availableStock: nextAvail };
            if (nextAvail < (s.reorderPoint ?? 10)) updatedLow.push(updated);
            return updated;
          })
        );
        if (updatedLow.length > 0) {
          notifyLowStockItems(smtpConfig, accounts, updatedLow);
        }
      }
    }
    if (wd.status === 'Pending Approval') {
      pushNotification(
        'Approver',
        'Withdrawal Pending Approval',
        `${wd.wdNo} from ${wd.requestedBy} requires Warehouse / Approver confirmation.`
      );
      notifyWithdrawalEvent(smtpConfig, accounts, wd, 'Submitted');
    } else if (wd.status === 'With Stock') {
      notifyWithdrawalEvent(smtpConfig, accounts, wd, 'Approved');
    }
    addLog(
      'Withdrawal',
      wd.wdNo,
      `Processed (${wd.status})`,
      `System: ${wd.systemTag} | Item: ${wd.items[0]?.itemCode}`,
      wd.spName
    );
  };

  const handleApproveWithdrawal = (wdId: string) => {
    const target = withdrawals.find((w) => w.id === wdId);
    if (!target) return;
    const item = target.items[0];
    const stockItem = item ? stock.find((s) => s.itemCode === item.itemCode) : undefined;
    const hasStock = stockItem ? stockItem.availableStock >= (item?.requestedQty ?? 0) : false;
    const nextStatus: WithdrawalRecord['status'] = hasStock ? 'With Stock' : 'Without Stock';

    setWithdrawals((prev) =>
      prev.map((w) => (w.id === wdId ? { ...w, status: nextStatus } : w))
    );
    if (hasStock && item) {
      const updatedLow: WarehouseStock[] = [];
      setStock((prev) =>
        prev.map((s) => {
          if (s.itemCode !== item.itemCode) return s;
          const nextAvail = Math.max(0, s.availableStock - item.requestedQty);
          const updated = { ...s, availableStock: nextAvail };
          if (nextAvail < (s.reorderPoint ?? 10)) updatedLow.push(updated);
          return updated;
        })
      );
      if (updatedLow.length > 0) {
        notifyLowStockItems(smtpConfig, accounts, updatedLow);
      }
    }
    addLog('Withdrawal', target.wdNo, `Approved & Issued (${nextStatus})`, `Item: ${item?.itemCode}`, target.spName);
    pushNotification('Applicant', 'Withdrawal Approved', `${target.wdNo} has been approved and issued.`);
    notifyWithdrawalEvent(smtpConfig, accounts, target, 'Approved');
  };

  const handleRejectWithdrawal = (wdId: string) => {
    const target = withdrawals.find((w) => w.id === wdId);
    if (!target) return;
    setWithdrawals((prev) =>
      prev.map((w) => (w.id === wdId ? { ...w, status: 'Rejected' } : w))
    );
    addLog('Withdrawal', target.wdNo, 'REJECTED', `Withdrawal request rejected by ${activeRole}`, target.spName);
    pushNotification('Applicant', 'Withdrawal Rejected', `${target.wdNo} was rejected.`);
    notifyWithdrawalEvent(smtpConfig, accounts, target, 'Rejected');
  };

  // Detect newly submitted PRs / POs to send submission & out-of-BOQ SMTP alerts
  const seenPrStatusRef = useRef<Record<string, string> | null>(null);
  const seenPoStatusRef = useRef<Record<string, string> | null>(null);

  useEffect(() => {
    if (!apiHydratedRef.current) return;
    if (!seenPrStatusRef.current) {
      seenPrStatusRef.current = Object.fromEntries(prs.map((p) => [p.id, p.status]));
      return;
    }
    for (const pr of prs) {
      const prevStatus = seenPrStatusRef.current[pr.id];
      if (pr.status === 'Pending Approval' && prevStatus !== 'Pending Approval') {
        notifyPrSubmitted(smtpConfig, accounts, pr);
      }
      seenPrStatusRef.current[pr.id] = pr.status;
    }
  }, [prs, smtpConfig, accounts]);

  useEffect(() => {
    if (!apiHydratedRef.current) return;
    if (!seenPoStatusRef.current) {
      seenPoStatusRef.current = Object.fromEntries(pos.map((p) => [p.id, p.status]));
      return;
    }
    for (const po of pos) {
      const prevStatus = seenPoStatusRef.current[po.id];
      if (po.status === 'Pending Approval' && prevStatus !== 'Pending Approval') {
        notifyPoCreated(smtpConfig, accounts, po);
      }
      seenPoStatusRef.current[po.id] = po.status;
    }
  }, [pos, smtpConfig, accounts]);

  const handlePostTransfer = (tr: StockTransferRecord) => {
    setTransfers((prev) => [tr, ...prev]);
    if (tr.type === 'Excess Return to Warehouse') {
      setStock((prev) =>
        prev.map((s) =>
          s.itemCode === tr.itemCode
            ? { ...s, availableStock: s.availableStock + tr.qty }
            : s
        )
      );
    }
    addLog('Transfers', tr.transferNo, tr.type, `${tr.qty} ${tr.uom} of ${tr.itemCode}: ${tr.reason}`);
  };

  const ownDocNos = new Set([
    ...visiblePrs.map((p) => p.prNo),
    ...visiblePos.map((p) => p.poNo),
    ...visibleWithdrawals.map((w) => w.wdNo),
  ]);
  const visibleNotifications = isRequestor
    ? notifications.filter(
      (n) =>
        n.recipientRole === 'Applicant' &&
        (n.message.toLowerCase().includes(normalizedUser) ||
          Array.from(ownDocNos).some((doc) => n.message.includes(doc)))
    )
    : notifications;
  const unreadCount = visibleNotifications.filter((n) => !n.read).length;

  if (!liveUser) {
    return <LoginPage accounts={accounts} onLogin={handleLogin} />;
  }

  return (
    <QuickTrackProvider
      boqItems={boqItems}
      pqtos={pqtos}
      prs={visiblePrs}
      pos={visiblePos}
      receivings={receivings}
      withdrawals={visibleWithdrawals}
      transfers={transfers}
      stock={stock}
      logs={logs}
      allowedModules={allowedModules}
      onNavigate={(mod, query) => {
        if (query !== undefined) {
          setTrackingQuery(query);
          recordRecentDoc(query);
        }
        if (allowedModules.includes(mod)) {
          setActiveModule(mod);
        }
      }}
    >
      <div className="min-h-screen flex flex-col bg-[#f5f7fb] text-[#1e293b]">
        {/* Clean Light Top Masthead */}
        <header className="bg-white text-[#1e293b] h-13 flex items-center justify-between px-4 border-b border-[#dce2ec] sticky top-0 z-40 shadow-xs">
          <div className="flex items-center gap-3">
            {/* Desktop sidebar toggle / Mobile drawer toggle */}
            <button
              onClick={() => setSidebarOpen((v) => !v)}
              className="hidden lg:flex p-1.5 rounded-md hover:bg-[#f1f5f9] text-[#475569] cursor-pointer"
              title="Toggle Navigation Panel"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-1.5 rounded-md hover:bg-[#f1f5f9] text-[#475569] cursor-pointer"
              title="Open Menu"
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Brand Title */}
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-[#2c3e96] shrink-0" />
              <span className="text-xs font-bold tracking-wide uppercase text-[#1e293b] truncate">
                <span className="sm:hidden">P&amp;I System</span>
                <span className="hidden sm:inline">Purchasing &amp; Inventory System</span>
              </span>
            </div>

            {/* Global Search + Command Palette Trigger */}
            <form onSubmit={handleFunctionJump} className="hidden md:flex items-center ml-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#64748b] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={funcJump}
                  onChange={(e) => setFuncJump(e.target.value)}
                  placeholder="Search module, PR, PO, item..."
                  className="w-64 pl-8 pr-12 py-1.5 text-xs bg-[#f8fafc] border border-[#cbd5e1] rounded-md text-[#1e293b] placeholder:text-[#94a3b8] focus:outline-none focus:border-[#1976d2]"
                />
                <button
                  type="button"
                  onClick={() => setShowCommandPalette(true)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono text-[#64748b] bg-white border border-[#cbd5e1] rounded hover:bg-[#f1f5f9] cursor-pointer"
                  title="Open Command Palette (Ctrl+K / Cmd+K)"
                >
                  ⌘K
                </button>
              </div>
            </form>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* View All My Requests Button (Desktop/Tablet; on Mobile it's in Bottom Bar & Drawer) */}
            <button
              type="button"
              onClick={() => setShowMyRequestsModal(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#f8fafc] hover:bg-[#eef2f6] text-[#1e293b] border border-[#cbd5e1] text-xs font-semibold rounded-md cursor-pointer"
              title="View all submitted requests (PR, WD, PO) in one place"
            >
              <ClipboardList className="w-3.5 h-3.5 text-[#1976d2]" />
              <span>My Requests ({visiblePrs.length + visibleWithdrawals.length + visiblePos.length})</span>
            </button>

            {/* Quick New Request Form Button (Desktop/Tablet; on Mobile it's the center Bottom Bar action) */}
            <button
              type="button"
              onClick={() => setShowNewRequestChooser(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1976d2] hover:bg-[#1565c0] text-white text-xs font-semibold rounded-md cursor-pointer shadow-xs"
              title="Start New Request from BOQ (create PR or add to existing PR)"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>New Request</span>
            </button>

            {/* Project / Business Unit Selector */}
            <div className="hidden sm:flex items-center gap-1.5 bg-[#f8fafc] px-2.5 py-1 border border-[#cbd5e1] rounded-md text-xs">
              <span className="text-[#64748b]">Project:</span>
              <select
                value={businessUnit}
                onChange={(e) => handleProjectChange(e.target.value)}
                className="bg-transparent text-[#1e293b] font-semibold focus:outline-none cursor-pointer"
              >
                {projects
                  .filter(
                    (p) => canAccessSite(liveUser, p.code))
                  .map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.code} ({p.name})
                    </option>
                  ))}
              </select>
              {activeRole === 'Admin' && (
                <button
                  type="button"
                  onClick={() => {
                    setNewProjError(null);
                    setShowNewProjectModal(true);
                  }}
                  title="Create a new project (Admin only)"
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-[#eff6ff] hover:bg-[#dbeafe] text-[#1976d2] border border-[#bfdbfe] rounded text-[11px] font-semibold cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> New
                </button>
              )}
            </div>

            {/* Logged-In User & Sign Out */}
            <div className="flex items-center gap-1.5 bg-[#eff6ff] px-2.5 py-1.5 border border-[#bfdbfe] rounded-md text-xs">
              <UserCheck className="w-3.5 h-3.5 text-[#1976d2]" />
              <span className="font-semibold text-[#1e3a8a] hidden md:inline">{liveUser.fullName}</span>
              <span className="text-[10px] font-semibold px-1.5 py-0.2 bg-white text-[#1d4ed8] border border-[#bfdbfe] rounded">
                {activeRole}
              </span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-[#f8fafc] text-[#475569] border border-[#cbd5e1] rounded-md text-xs font-medium cursor-pointer"
              title="Sign Out / Switch Account"
            >
              <LogOut className="w-3.5 h-3.5 text-[#64748b]" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                onClick={() => setShowNotifs((v) => !v)}
                className="relative p-1.5 rounded-md bg-[#f8fafc] hover:bg-[#eef2f6] border border-[#cbd5e1] cursor-pointer"
                title="Notifications"
              >
                <Bell className="w-4 h-4 text-[#475569]" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#d5002b] text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifs && (
                <div className="absolute right-0 mt-2 w-80 bg-white text-slate-900 rounded-lg shadow-xl border border-[#cfd5dc] z-50 overflow-hidden">
                  <div className="px-3.5 py-2 bg-[#f4f6f8] border-b border-[#cfd5dc] flex justify-between items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-700">
                      Notification Center
                    </span>
                    <div className="flex items-center gap-2">
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
                          }
                          className="text-[11px] font-semibold text-[#137333] hover:underline cursor-pointer"
                        >
                          Mark all read
                        </button>
                      )}
                      <button
                        onClick={() => setShowNotifs(false)}
                        className="text-xs text-[#0072ed] hover:underline cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                    {visibleNotifications.length === 0 ? (
                      <div className="p-4 text-xs text-center text-slate-500">
                        No notifications for your account.
                      </div>
                    ) : (
                      visibleNotifications.map((n) => (
                        <div key={n.id} className="p-3 text-xs hover:bg-slate-50">
                          <div className="flex justify-between items-center mb-0.5">
                            <span className="font-bold text-slate-800">{n.title}</span>
                            <span className="text-[10px] text-slate-400">{n.timestamp}</span>
                          </div>
                          <p className="text-slate-600">{n.message}</p>
                          <span className="inline-block mt-1 text-[10px] font-semibold px-1.5 py-0.5 bg-blue-50 text-[#0072ed] border border-blue-200">
                            To: {n.recipientRole}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Layout: Left SunSystems Sidebar + Content Workspace */}
        <div className="flex-1 flex relative">
          {/* Desktop Left Navigation Rail */}
          {sidebarOpen && (
            <aside className="hidden lg:flex flex-col w-60 bg-white text-[#334155] border-r border-[#dce2ec] shrink-0">
              <div className="px-3.5 py-2.5 border-b border-[#eef2f6] flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                  Navigation
                </span>
                <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 bg-[#eff6ff] text-[#1d4ed8] border border-[#bfdbfe] rounded">
                  {activeRole === 'Applicant/Requestor'
                    ? 'REQUESTOR'
                    : activeRole === 'REQ Approver'
                      ? 'REQ APPR'
                      : activeRole === 'PO Approver'
                        ? 'PO APPR'
                        : activeRole === 'Purchaser'
                          ? 'PURCHASER'
                          : activeRole === 'Admin'
                            ? 'ADMIN'
                            : 'WAREHOUSE'}
                </span>
              </div>
              <nav className="flex-1 overflow-y-auto py-2.5 px-2 space-y-2.5">
                {/* Pinned Favorites */}
                {visibleNavItems.some((it) => favoriteModules.includes(it.key)) && (
                  <div>
                    <div className="px-2 py-1 mb-0.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-600">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                      <span>Pinned</span>
                    </div>
                    <div className="space-y-0.5">
                      {visibleNavItems
                        .filter((it) => favoriteModules.includes(it.key))
                        .map((item) => {
                          const Icon = item.icon;
                          const isActive = activeModule === item.key;
                          return (
                            <button
                              key={`fav-${item.key}`}
                              onClick={() => setActiveModule(item.key)}
                              className={`w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-left rounded-md cursor-pointer ${isActive
                                ? 'bg-[#eff6ff] text-[#1e3a8a] font-semibold'
                                : 'text-[#475569] hover:bg-[#f8fafc]'
                                }`}
                            >
                              <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[#1976d2]' : 'text-[#64748b]'}`} />
                              <span className="truncate">{item.label}</span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}

                {visibleNavGroups.map((group) => {
                  const hasActive = group.items.some((i) => i.key === activeModule);
                  const isCollapsed = !hasActive && !!collapsedGroups[group.group];
                  return (
                    <div key={group.group}>
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedGroups((prev) => ({
                            ...prev,
                            [group.group]: !prev[group.group],
                          }))
                        }
                        className="w-full px-2 py-1 mb-0.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#94a3b8] hover:text-[#475569] cursor-pointer"
                      >
                        <span>{group.group}</span>
                        {isCollapsed ? (
                          <ChevronRight className="w-3 h-3" />
                        ) : (
                          <ChevronDown className="w-3 h-3" />
                        )}
                      </button>
                      {!isCollapsed && (
                        <div className="space-y-0.5">
                          {group.items.map((item) => {
                            const Icon = item.icon;
                            const isActive = activeModule === item.key;
                            return (
                              <div key={item.key} className="group flex items-center gap-0.5">
                                <button
                                  onClick={() => setActiveModule(item.key)}
                                  className={`flex-1 min-w-0 flex items-center gap-2 px-2.5 py-2 text-xs text-left transition-colors cursor-pointer rounded-md border-l-3 ${isActive
                                    ? 'bg-[#eff6ff] text-[#1e3a8a] border-[#1976d2] font-semibold'
                                    : 'text-[#475569] border-transparent hover:bg-[#f8fafc] hover:text-[#1e293b]'
                                    }`}
                                >
                                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#1976d2]' : 'text-[#64748b]'}`} />
                                  <span className={`font-mono text-[10.5px] px-1.5 py-0.5 rounded border ${isActive
                                    ? 'bg-white text-[#1976d2] border-[#bfdbfe]'
                                    : 'bg-[#f1f5f9] text-[#475569] border-[#e2e8f0]'
                                    }`}>
                                    {item.code}
                                  </span>
                                  <span className="truncate">{item.label}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleFavoriteModule(item.key)}
                                  title={favoriteModules.includes(item.key) ? 'Unpin module' : 'Pin module'}
                                  className={`p-1 rounded cursor-pointer ${favoriteModules.includes(item.key)
                                    ? 'text-amber-500 opacity-100'
                                    : 'text-[#94a3b8] opacity-0 group-hover:opacity-100 hover:text-amber-500'
                                    }`}
                                >
                                  <Star className={`w-3 h-3 ${favoriteModules.includes(item.key) ? 'fill-amber-400' : ''}`} />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </nav>
            </aside>
          )}

          {/* Mobile Navigation Drawer */}
          {mobileMenuOpen && (
            <div className="fixed inset-0 z-50 lg:hidden flex">
              <div className="w-72 max-w-[85vw] bg-white text-[#334155] h-full flex flex-col shadow-2xl border-r border-[#dce2ec]">
                <div className="px-4 py-3 bg-[#2c3e96] text-white flex items-center justify-between">
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{liveUser.fullName}</div>
                    <div className="text-[10px] text-blue-200">{activeRole} • {businessUnit}</div>
                  </div>
                  <button onClick={() => setMobileMenuOpen(false)} className="p-1 text-blue-100 hover:text-white cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Mobile Project Switcher */}
                <div className="px-3 py-2.5 bg-[#f8fafc] border-b border-[#e2e8f0] space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
                    Active Project
                  </div>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={businessUnit}
                      onChange={(e) => handleProjectChange(e.target.value)}
                      className="flex-1 h-8 px-2 text-xs font-semibold bg-white border border-[#cbd5e1] rounded-md text-[#1e293b]"
                    >
                      {projects
                        .filter((p) => canAccessSite(liveUser, p.code))
                        .map((p) => (
                          <option key={p.code} value={p.code}>
                            {p.code} ({p.name})
                          </option>
                        ))}
                    </select>
                    {activeRole === 'Admin' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          setNewProjError(null);
                          setShowNewProjectModal(true);
                        }}
                        className="h-8 px-2.5 bg-[#eff6ff] text-[#1976d2] border border-[#bfdbfe] rounded-md text-xs font-semibold cursor-pointer"
                      >
                        + New
                      </button>
                    )}
                  </div>
                </div>

                <nav className="flex-1 overflow-y-auto py-2.5 px-2.5 space-y-4">
                  {visibleNavGroups.map((group) => (
                    <div key={group.group}>
                      <div className="px-2 mb-1 text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
                        {group.group}
                      </div>
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const isActive = activeModule === item.key;
                        return (
                          <button
                            key={item.key}
                            onClick={() => {
                              setActiveModule(item.key);
                              setMobileMenuOpen(false);
                            }}
                            className={`w-full flex items-center gap-2.5 px-2.5 py-2.5 text-xs text-left rounded-md border-l-3 ${isActive
                              ? 'bg-[#eff6ff] text-[#1e3a8a] border-[#1976d2] font-semibold'
                              : 'text-[#475569] border-transparent hover:bg-[#f8fafc]'
                              }`}
                          >
                            <Icon className="w-4 h-4 shrink-0" />
                            <span className="font-mono text-[10.5px] px-1.5 py-0.5 bg-[#f1f5f9] rounded border border-[#e2e8f0]">
                              {item.code}
                            </span>
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </nav>

                <div className="p-3 border-t border-[#e2e8f0] bg-[#f8fafc] flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleResetDemoDb();
                    }}
                    className="flex-1 h-9 inline-flex items-center justify-center gap-1.5 bg-white border border-[#cbd5e1] rounded-md text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset Data
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleLogout();
                    }}
                    className="flex-1 h-9 inline-flex items-center justify-center gap-1.5 bg-[#fce8e6] border border-[#f5c2c0] rounded-md text-xs font-semibold text-[#c5221f] cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Sign Out
                  </button>
                </div>
              </div>
              <div className="flex-1 bg-black/45 backdrop-blur-[1px]" onClick={() => setMobileMenuOpen(false)} />
            </div>
          )}

          {/* Right Workspace Area */}
          <div className="flex-1 flex flex-col min-w-0">
            {/* Indigo Process Context Bar */}
            <div className="bg-[#2c3e96] text-white px-4 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs text-blue-100">
                <span className="font-semibold text-white">{businessUnit}</span>
                <ChevronRight className="w-3.5 h-3.5 text-blue-300" />
                <span className="font-mono font-bold text-white bg-[#3b4fa8] px-1.5 py-0.5 rounded">{activeNavItem.code}</span>
                <span className="font-semibold text-white">{activeNavItem.label}</span>
              </div>
              <div className="text-[11px] text-blue-100 font-mono">
                Period: 2026/011 • Role: {activeRole}
              </div>
            </div>

            {/* Plain-English Module Quick Guide */}
            <div className="bg-[#f7f9fc] border-b border-[#dfe4ea] px-4 py-1.5 text-[11px] text-[#495057]">
              {activeModule === 'dashboard' &&
                'Executive overview of pending approvals, low-stock alerts, committed PO spend, and recent transactions.'}
              {activeModule === 'boq' &&
                'Step 1: Upload a CSV or enter project items manually, then click "Post to PQTO" to lock quantities for purchasing.'}
              {activeModule === 'pqto' &&
                'Step 2: Review converted purchasing units and remaining project budget, then click "Create PR" to start a requisition.'}
              {activeModule === 'pr' &&
                'Step 3: Submit Purchase Requisitions (checked against PQTO balance). REQ Approver can Approve or Reject, then click "To PO".'}
              {activeModule === 'po' &&
                'Step 4: Generate Purchase Orders from approved PRs. PO Approver authorizes orders before they move to Receiving.'}
              {activeModule === 'receiving' &&
                'Step 5: Select an approved PO, enter the Delivery Receipt (DR) details and actual received quantities, then post to add stock.'}
              {activeModule === 'withdrawal' &&
                'Step 6: Search warehouse stock by system or item and process site material withdrawals (automatically checks available stock).'}
              {activeModule === 'transfers' &&
                (activeRole === 'Purchaser'
                  ? 'View live warehouse inventory stock, add new inventory items, and monitor PO vs. issuance cost.'
                  : 'Manage inventory stock, site-to-site transfers, excess returns to warehouse, cost completion, and system rules.')}
              {activeModule === 'tracking' &&
                'Track any order from start to finish (BOQ → PQTO → PR → PO → Receiving → Site Withdrawal) with live status steps.'}
              {activeModule === 'items' &&
                'Item Master catalogue: upload/update items from Excel and open a detail report per item (BOQ → PR → PO → Receiving → Withdrawal).'}
              {activeModule === 'logs' &&
                'Audit trail of all actions, approvals, rejections, stock updates, and notifications across modules.'}
              {activeModule === 'users' &&
                'Create user accounts, assign roles, and customize exactly which modules each user can access.'}
              {activeModule === 'workflow' &&
                'Visual phase-by-phase process designer: click any route or + to configure approval gateways, conditions, and recipients.'}
            </div>

            {/* Active Form Canvas */}
            <main className="flex-1 p-3 sm:p-4 pb-22 md:pb-4 overflow-x-hidden">
              {activeModule === 'dashboard' && (
                <DashboardModule
                  activeRole={activeRole}
                  businessUnit={businessUnit}
                  prs={visiblePrs}
                  pos={visiblePos}
                  stock={stock}
                  withdrawals={visibleWithdrawals}
                  adjustments={adjustments}
                  logs={logs}
                  recentDocs={recentDocs}
                  allowedModules={allowedModules}
                  onNavigate={(mod) => {
                    if (allowedModules.includes(mod)) setActiveModule(mod);
                  }}
                  onOpenNewRequest={() => setShowNewRequestChooser(true)}
                  onSendSummaryEmail={() =>
                    sendManagementSummaryDigest(smtpConfig, accounts, {
                      businessUnit,
                      prs: visiblePrs,
                      pos: visiblePos,
                      stock,
                    })
                  }
                  onBulkApprovePrs={(ids) => ids.forEach(handleApprovePr)}
                  onBulkApprovePos={(ids) => ids.forEach(handleApprovePo)}
                  onBulkApproveWds={(ids) => ids.forEach(handleApproveWithdrawal)}
                  onCreateDraftPrFromReorder={(stk, suggestedQty) => {
                    const maxNum = prs.reduce((max, p) => {
                      const m = /^REF-REQ-(\d+)$/i.exec(p.refDocNo.trim());
                      return m ? Math.max(max, Number(m[1])) : max;
                    }, 0);
                    const nextRef = `REF-REQ-${String(maxNum + 1).padStart(3, '0')}`;
                    const prNo = `PR-2026-${Math.floor(Math.random() * 800 + 200)}`;
                    const draftPr: PrRecord = {
                      id: `pr-reorder-${Date.now()}`,
                      prNo,
                      pqtoNo: pqtos[0]?.pqtoNo || 'PQTO-2026-001',
                      refDocNo: nextRef,
                      jobNo: pqtos[0]?.jobNo || 'JOB-2026-884',
                      applicant: currentFullName,
                      spName: 'SP-MECH-ALPHA',
                      status: 'Draft',
                      createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
                      attachments: [],
                      items: [
                        {
                          id: `prli-reord-${Date.now()}`,
                          itemCode: stk.itemCode,
                          description: stk.description,
                          uom: stk.uom,
                          pqtoQty: suggestedQty,
                          requestedQty: suggestedQty,
                          assignedLocation: stk.assignedLocation,
                        },
                      ],
                    };
                    setPrs((prev) => [draftPr, ...prev]);
                    addLog(
                      'PR',
                      prNo,
                      'Draft Created (Reorder Recommendation)',
                      `${stk.itemCode} x ${suggestedQty} ${stk.uom} (threshold-based)`
                    );
                    if (allowedModules.includes('pr')) {
                      setActiveModule('pr');
                    }
                  }}
                />
              )}

              {activeModule === 'boq' && (
                <BoqModule
                  items={boqItems}
                  setItems={setBoqItems}
                  boqStatus={boqStatus}
                  onSaveDraft={handleSaveBoqDraft}
                  onPostToPqto={handlePostBoqToPqto}
                  onAddLog={addLog}
                  activeRole={activeRole}
                  itemMaster={itemMaster}
                  pqtos={pqtos}
                  prs={visiblePrs}
                  boqDocs={boqDocs}
                  activeBoqId={activeBoqDoc.id}
                  activeBoqNo={activeBoqDoc.boqNo}
                  onSelectBoqDoc={setActiveBoqId}
                  startedFromNewRequest={boqRequestPrompt}
                  onDismissNewRequestPrompt={() => setBoqRequestPrompt(false)}
                />
              )}

              {activeModule === 'pqto' && (
                <PqtoModule
                  pqtos={pqtos}
                  setPqtos={setPqtos}
                  prs={visiblePrs}
                  setPrs={setPrs}
                  itemMaster={itemMaster}
                  blockExceedPqto={config.blockExceedPqto}
                  onAddLog={addLog}
                  onNavigateToPr={(pqtoNo) => {
                    if (!allowedModules.includes('pr')) return;
                    setSelectedPqtoForPr(pqtoNo);
                    setActiveModule('pr');
                  }}
                  onCreatePrFromPqto={(pqto, selectedItems) => {
                    const maxNum = prs.reduce((max, p) => {
                      const m = /^REF-REQ-(\d+)$/i.exec(p.refDocNo.trim());
                      return m ? Math.max(max, Number(m[1])) : max;
                    }, 0);
                    const refDocNo = `REF-REQ-${String(maxNum + 1).padStart(3, '0')}`;
                    const prNo = `PR-2026-${Math.floor(Math.random() * 400 + 700)}`;
                    const newPr: PrRecord = {
                      id: `pr-pqto-${Date.now()}`,
                      prNo,
                      pqtoNo: pqto.pqtoNo,
                      boqNo:
                        pqto.boqNo ||
                        boqDocs.find((b) =>
                          b.items.some((bi) => pqto.items.some((pi) => pi.boqItemId === bi.id))
                        )?.boqNo,
                      refDocNo,
                      jobNo: pqto.jobNo,
                      applicant: currentFullName,
                      spName: 'SP-MECH-ALPHA',
                      status: 'Draft',
                      createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
                      attachments: [],
                      items: selectedItems.map((it, idx) => {
                        const rem = Math.max(1, it.pqtoQty - it.prOrderedQty);
                        return {
                          id: `prli-pqto-${Date.now()}-${idx}`,
                          itemCode: it.itemCode,
                          description: it.description,
                          uom: it.pqtoUom,
                          pqtoQty: rem,
                          requestedQty: rem,
                          assignedLocation: it.assignedLocation,
                        };
                      }),
                    };
                    setPrs((prev) => [newPr, ...prev]);
                    addLog(
                      'PR',
                      prNo,
                      'Draft Created from PQTO',
                      `PQTO: ${pqto.pqtoNo} | Ref: ${refDocNo} | Items: ${newPr.items.length}`,
                      newPr.spName
                    );
                    if (allowedModules.includes('pr')) {
                      setSelectedPqtoForPr(pqto.pqtoNo);
                      setActiveModule('pr');
                    }
                  }}
                />
              )}

              {activeModule === 'pr' && (
                <PrModule
                  pqtos={pqtos}
                  prs={visiblePrs}
                  setPrs={setPrs}
                  itemMaster={itemMaster}
                  config={config}
                  activeRole={activeRole}
                  requesterName={currentFullName}
                  pendingRequestCount={pendingPrCount}
                  maxPendingRequests={MAX_PENDING_REQUESTS}
                  initialPqtoNo={selectedPqtoForPr}
                  allRefDocNos={prs.map((p) => p.refDocNo.trim().toLowerCase()).filter(Boolean)}
                  canNavigateToPo={allowedModules.includes('po')}
                  onApprovePr={handleApprovePr}
                  onRejectPr={handleRejectPr}
                  onNavigateToPo={(prNo) => {
                    if (!allowedModules.includes('po')) return;
                    setSelectedPrForPo(prNo);
                    setActiveModule('po');
                  }}
                  onAddLog={addLog}
                />
              )}

              {activeModule === 'rfq' && (
                <VendorsRfqModule
                  vendors={vendors}
                  setVendors={setVendors}
                  rfqs={rfqs}
                  setRfqs={setRfqs}
                  prs={visiblePrs}
                  onAwardToPo={(prNo) => {
                    if (!allowedModules.includes('po')) return;
                    setSelectedPrForPo(prNo);
                    setActiveModule('po');
                  }}
                  onSendRfqEmail={(rfq, selectedVendors) =>
                    notifyRfqToVendors(
                      smtpConfig,
                      rfq,
                      selectedVendors,
                      prs.find((p) => p.prNo === rfq.prNo)?.items
                    )
                  }
                  onAddLog={addLog}
                />
              )}

              {activeModule === 'po' && (
                <PoModule
                  prs={visiblePrs}
                  pos={visiblePos}
                  setPos={setPos}
                  itemMaster={itemMaster}
                  futurePrices={futurePrices}
                  vendors={vendors}
                  config={config}
                  activeRole={activeRole}
                  initialPrNo={selectedPrForPo}
                  canNavigateToReceiving={allowedModules.includes('receiving')}
                  onRejectPo={handleRejectPo}
                  onApprovePo={handleApprovePo}
                  onNavigateToReceiving={(poNo) => {
                    if (!allowedModules.includes('receiving')) return;
                    setSelectedPoForReceiving(poNo);
                    setActiveModule('receiving');
                  }}
                  onAddLog={addLog}
                />
              )}

              {activeModule === 'receiving' && (
                <ReceivingModule
                  pos={pos}
                  receivings={receivings}
                  stock={stock}
                  config={config}
                  initialPoNo={selectedPoForReceiving}
                  onPostReceiving={handlePostReceiving}
                />
              )}

              {activeModule === 'invoices' && (
                <InvoicesModule
                  invoices={invoices}
                  setInvoices={setInvoices}
                  pos={visiblePos}
                  receivings={receivings}
                  activeRole={activeRole}
                  onAddLog={addLog}
                />
              )}

              {activeModule === 'withdrawal' && (
                <WithdrawalModule
                  key={currentUser?.id || activeRole}
                  stock={stock}
                  withdrawals={visibleWithdrawals}
                  config={config}
                  activeRole={activeRole}
                  requesterName={currentFullName}
                  onPostWithdrawal={handlePostWithdrawal}
                  onApproveWithdrawal={handleApproveWithdrawal}
                  onRejectWithdrawal={handleRejectWithdrawal}
                />
              )}

              {activeModule === 'transfers' && (
                <TransfersAndSettingsModule
                  stock={stock}
                  setStock={setStock}
                  transfers={transfers}
                  config={config}
                  setConfig={setConfig}
                  onPostTransfer={handlePostTransfer}
                  pos={pos}
                  withdrawals={withdrawals}
                  receivings={receivings}
                  adjustments={adjustments}
                  onPostAdjustment={(adj) => setAdjustments((prev) => [adj, ...prev])}
                  smtpConfig={smtpConfig}
                  setSmtpConfig={setSmtpConfig}
                  onAddLog={addLog}
                  businessUnit={businessUnit}
                  activeRole={activeRole}
                />
              )}

              {activeModule === 'tracking' && (
                <TrackingModule
                  activeRole={activeRole}
                  pqtos={pqtos}
                  prs={visiblePrs}
                  pos={visiblePos}
                  receivings={receivings}
                  withdrawals={visibleWithdrawals}
                  logs={logs}
                  initialQuery={trackingQuery}
                  allowedModules={allowedModules}
                  onNavigate={(mod) => {
                    if (allowedModules.includes(mod)) {
                      setActiveModule(mod);
                    }
                  }}
                />
              )}

              {activeModule === 'masterdata' && (
                <MasterDataModule
                  stock={stock}
                  setStock={setStock}
                  vendors={vendors}
                  setVendors={setVendors}
                  warehouses={warehouses}
                  setWarehouses={setWarehouses}
                  projects={projects}
                  setProjects={setProjects}
                  uoms={uoms}
                  setUoms={setUoms}
                  itemMaster={itemMaster}
                  futurePrices={futurePrices}
                  setFuturePrices={setFuturePrices}
                  canEdit={
                    activeRole === 'Admin' ||
                    activeRole === 'Purchaser' ||
                    activeRole === 'Warehouse Manager'
                  }
                  onAddLog={addLog}
                />
              )}

              {activeModule === 'workflow' && (
                <ProcessDesignerModule
                  phases={processPhases}
                  setPhases={setProcessPhases}
                  accounts={accounts}
                  groups={groups}
                  boqItems={boqItems}
                  pqtos={pqtos}
                  prs={visiblePrs}
                  pos={visiblePos}
                  receivings={receivings}
                  withdrawals={visibleWithdrawals}
                  stock={stock}
                  transfers={transfers}
                  onOpenNewRequest={() => setShowNewRequestChooser(true)}
                  onNavigate={(mod) => {
                    if (allowedModules.includes(mod)) {
                      setActiveModule(mod);
                    }
                  }}
                  onAddLog={addLog}
                />
              )}

              {activeModule === 'items' && (
                <ItemMasterModule
                  items={itemMaster}
                  setItems={setItemMaster}
                  canEdit={activeRole === 'Admin' || activeRole === 'Purchaser' || activeRole === 'Warehouse Manager'}
                  businessUnit={businessUnit}
                  onAddLog={addLog}
                  sources={{
                    boqItems,
                    pqtos,
                    prs: visiblePrs,
                    pos: visiblePos,
                    receivings,
                    withdrawals: visibleWithdrawals,
                    transfers,
                    adjustments,
                    stock,
                  }}
                />
              )}

              {activeModule === 'logs' && <LogsModule logs={logs} activeRole={activeRole} />}

              {activeModule === 'users' && (
                <UserManagerModule
                  accounts={accounts}
                  setAccounts={setAccounts}
                  groups={groups}
                  setGroups={setGroups}
                  roleDefaults={ROLE_MODULES}
                  currentUserId={liveUser.id}
                  sites={projects}
                  onAddLog={addLog}
                />
              )}
            </main>

            {/* Footer Status Bar (Desktop/Tablet) */}
            <footer className="hidden md:flex bg-[#dfe3e8] border-t border-[#cfd5dc] px-4 py-1.5 text-[11px] text-slate-600 flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1 font-semibold text-slate-700">
                  <Database className="w-3 h-3 text-emerald-600" />
                  Session Storage Active (Auto-Saved)
                </span>
                <span className="hidden sm:inline">•</span>
                <span className="hidden sm:inline">Business Unit: {businessUnit}</span>
                <button
                  type="button"
                  onClick={handleResetDemoDb}
                  className="inline-flex items-center gap-1 px-2 py-0.5 bg-white hover:bg-[#f1f3f5] border border-[#b9c0c8] rounded-[2px] text-[10px] font-semibold text-slate-700 cursor-pointer"
                  title="Clear browser session storage and restore default test data"
                >
                  <RotateCcw className="w-2.5 h-2.5" /> Reset Test Data
                </button>
              </div>
              <div className="font-mono">
                1 License : 1 User • Mobile Ready
              </div>
            </footer>

            {/* Native Mobile Bottom Navigation Bar */}
            <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#dce2ec] shadow-[0_-4px_16px_rgba(15,23,42,0.08)] mobile-bottom-nav">
              <div className="grid grid-cols-5 items-center h-15 px-1">
                {visibleNavItems.slice(0, 2).map((item) => {
                  const Icon = item.icon;
                  const isActive = activeModule === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setActiveModule(item.key)}
                      className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-semibold cursor-pointer ${isActive ? 'text-[#1976d2]' : 'text-[#64748b]'
                        }`}
                    >
                      <Icon className="w-4.5 h-4.5" />
                      <span className="truncate max-w-[60px]">{item.code}</span>
                    </button>
                  );
                })}

                {/* Center Elevated New Request Action */}
                <div className="flex items-center justify-center">
                  <button
                    type="button"
                    onClick={() => setShowNewRequestChooser(true)}
                    className="flex flex-col items-center justify-center -mt-4 w-13 h-13 rounded-full bg-[#1976d2] hover:bg-[#1565c0] text-white shadow-lg border-4 border-[#f5f7fb] cursor-pointer"
                    title="New Request"
                  >
                    <Plus className="w-5 h-5" />
                    <span className="text-[9px] font-bold leading-none">NEW</span>
                  </button>
                </div>

                {/* My Requests Shortcut */}
                <button
                  type="button"
                  onClick={() => setShowMyRequestsModal(true)}
                  className="relative flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-semibold text-[#64748b] cursor-pointer"
                >
                  <ClipboardList className="w-4.5 h-4.5" />
                  <span>My Req</span>
                  <span className="absolute top-0.5 right-3 px-1 min-w-[16px] h-4 rounded-full bg-[#eff6ff] text-[#1976d2] border border-[#bfdbfe] text-[9px] font-bold flex items-center justify-center">
                    {visiblePrs.length + visibleWithdrawals.length + visiblePos.length}
                  </span>
                </button>

                {/* More / All Modules Drawer */}
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-semibold text-[#64748b] cursor-pointer"
                >
                  <Menu className="w-4.5 h-4.5" />
                  <span>Menu</span>
                </button>
              </div>
            </nav>
          </div>
        </div>
        {showNewRequestChooser && (
          <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
            <div className="bg-white border border-[#8d96a0] rounded-[2px] shadow-xl w-full max-w-md overflow-hidden">
              <div className="px-4 py-2.5 bg-[#23262b] text-white flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide">Start New Request</span>
                <button
                  type="button"
                  onClick={() => setShowNewRequestChooser(false)}
                  className="p-1 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowNewRequestChooser(false);
                    startNewRequestFromBoq();
                  }}
                  className="w-full text-left p-3 border border-[#90c2ff] bg-[#f4f8ff] hover:bg-[#e7f1ff] rounded-[2px] cursor-pointer transition-colors"
                >
                  <div className="text-xs font-bold text-[#004a99]">1. Purchase Request (BOQ → PQTO → PR)</div>
                  <div className="text-[11px] text-[#495057] mt-0.5">
                    Opens a fresh BOQ document (preserving old BOQs) to add items, post to PQTO, and create a PR.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowNewRequestChooser(false);
                    setShowNewRequestModal(true);
                  }}
                  className="w-full text-left p-3 border border-[#cfd5dc] bg-white hover:bg-[#f5f7f9] rounded-[2px] cursor-pointer transition-colors"
                >
                  <div className="text-xs font-bold text-[#1f2328]">2. Material Withdrawal Request</div>
                  <div className="text-[11px] text-[#5c646d] mt-0.5">
                    Request stock issuance / material withdrawal directly from warehouse inventory.
                  </div>
                </button>
              </div>
            </div>
          </div>
        )}

        {showNewRequestModal && (
          <NewRequestModal
            key={currentUser?.id || activeRole}
            activeRole={activeRole}
            initialType="ISS"
            requesterName={currentFullName}
            pendingRequestCount={pendingPrCount}
            maxPendingRequests={MAX_PENDING_REQUESTS}
            nextRefDocNo={(() => {
              const maxNum = prs.reduce((max, p) => {
                const m = /^REF-REQ-(\d+)$/i.exec(p.refDocNo.trim());
                return m ? Math.max(max, Number(m[1])) : max;
              }, 0);
              return `REF-REQ-${String(maxNum + 1).padStart(3, '0')}`;
            })()}
            existingRefDocNos={prs.map((p) => p.refDocNo.trim().toLowerCase()).filter(Boolean)}
            businessUnit={businessUnit}
            pqtos={pqtos}
            stock={stock}
            config={config}
            onSubmitPr={(newPr) => {
              setPrs((prev) => [newPr, ...prev]);
              addLog(
                'PR',
                newPr.prNo,
                newPr.status === 'Draft' ? 'Saved as Draft' : 'Submitted via New Request Form',
                `Ref: ${newPr.refDocNo} | Items: ${newPr.items.length}`,
                newPr.spName
              );
              if (newPr.status === 'Pending Approval') {
                pushNotification(
                  'Approver',
                  'New PR Submitted',
                  `${newPr.prNo} from ${newPr.applicant} requires your approval.`
                );
              }
              if (ROLE_MODULES[activeRole].includes('pr')) {
                setActiveModule('pr');
              }
            }}
            onSubmitWithdrawal={(newWd) => {
              handlePostWithdrawal(newWd);
              if (ROLE_MODULES[activeRole].includes('withdrawal')) {
                setActiveModule('withdrawal');
              }
            }}
            onSubmitTransfer={(newTr) => {
              handlePostTransfer(newTr);
              if (ROLE_MODULES[activeRole].includes('transfers')) {
                setActiveModule('transfers');
              }
            }}
            onClose={() => setShowNewRequestModal(false)}
          />
        )}

        {showMyRequestsModal && (
          <MyRequestsModal
            activeRole={activeRole}
            prs={visiblePrs}
            pos={visiblePos}
            withdrawals={visibleWithdrawals}
            onNavigate={(mod) => {
              if (allowedModules.includes(mod)) {
                setActiveModule(mod);
              }
            }}
            onOpenNewRequest={() => setShowNewRequestChooser(true)}
            onClose={() => setShowMyRequestsModal(false)}
          />
        )}

        {showNewProjectModal && (
          <div
            className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
            onClick={() => setShowNewProjectModal(false)}
          >
            <div
              className="bg-white border border-[#cfd5dc] rounded-[4px] shadow-xl w-full max-w-md overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-2.5 bg-[#f4f6f8] border-b border-[#cfd5dc] flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-[#1f2328]">
                  Create New Project (Admin)
                </span>
                <button
                  type="button"
                  onClick={() => setShowNewProjectModal(false)}
                  className="p-1 text-[#5c646d] hover:text-[#1f2328] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 space-y-3 text-xs">
                {newProjError && (
                  <div className="px-2.5 py-1.5 bg-[#fce8e6] border border-[#f5c2c0] text-[#c5221f] rounded-[2px] font-medium">
                    {newProjError}
                  </div>
                )}
                <div>
                  <label className="block text-[11px] font-semibold text-[#495057] mb-0.5">
                    Project Code <span className="text-[#d5002b]">*</span>
                  </label>
                  <input
                    value={newProjCode}
                    onChange={(e) => setNewProjCode(e.target.value)}
                    placeholder="e.g. PROJ-BLDG3"
                    className="w-full h-8 px-2.5 border border-[#b9c0c8] rounded-[2px] font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#495057] mb-0.5">
                    Project Name <span className="text-[#d5002b]">*</span>
                  </label>
                  <input
                    value={newProjName}
                    onChange={(e) => setNewProjName(e.target.value)}
                    placeholder="e.g. Tower C - MEPF"
                    className="w-full h-8 px-2.5 border border-[#b9c0c8] rounded-[2px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#495057] mb-0.5">
                    Default Job / Project No. <span className="text-[#d5002b]">*</span>
                  </label>
                  <input
                    value={newProjJobNo}
                    onChange={(e) => setNewProjJobNo(e.target.value)}
                    placeholder="e.g. JOB-2026-901"
                    className="w-full h-8 px-2.5 border border-[#b9c0c8] rounded-[2px] font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#495057] mb-0.5">
                    Initial BOQ Setup
                  </label>
                  <select
                    value={newProjTemplate}
                    onChange={(e) => setNewProjTemplate(e.target.value as 'blank' | 'sample')}
                    className="w-full h-8 px-2 border border-[#b9c0c8] rounded-[2px] bg-white"
                  >
                    <option value="blank">Blank BOQ (Start from Scratch / Upload Excel)</option>
                    <option value="sample">Copy Sample BOQ Items</option>
                  </select>
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-[#e5e8ec]">
                  <button
                    type="button"
                    onClick={() => setShowNewProjectModal(false)}
                    className="px-3 py-1.5 bg-white hover:bg-[#eef0f3] border border-[#b9c0c8] rounded-[2px] font-semibold text-[#1f2328] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateProject}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#0072ed] hover:bg-[#005ec4] text-white rounded-[2px] font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Create Project
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
        <CommandPalette
          isOpen={showCommandPalette}
          onClose={() => setShowCommandPalette(false)}
          navItems={visibleNavItems}
          favorites={favoriteModules}
          recentDocs={recentDocs}
          prs={visiblePrs}
          pos={visiblePos}
          receivings={receivings}
          withdrawals={visibleWithdrawals}
          stock={stock}
          onNavigate={(mod) => {
            if (allowedModules.includes(mod)) setActiveModule(mod);
          }}
          onOpenNewRequest={() => {
            setBoqRequestPrompt(true);
            setActiveModule('boq');
          }}
          onTrackDoc={(docNo) => {
            recordRecentDoc(docNo);
            if (allowedModules.includes('tracking')) {
              setTrackingQuery(docNo);
              setActiveModule('tracking');
            }
          }}
        />
      </div>
    </QuickTrackProvider>
  );
}

export default App;
