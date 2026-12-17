import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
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
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RotateCcw,
  Route,
  Search,
  ShoppingCart,
  Star,
  UserCheck,
  Users,
  X,
  Settings,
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
const BoqModule = lazy(() => import('./components/BoqModule').then((m) => ({ default: m.BoqModule })));
const PqtoModule = lazy(() => import('./components/PqtoModule').then((m) => ({ default: m.PqtoModule })));
const PrModule = lazy(() => import('./components/PrModule').then((m) => ({ default: m.PrModule })));
const PoModule = lazy(() => import('./components/PoModule').then((m) => ({ default: m.PoModule })));
const ReceivingModule = lazy(() => import('./components/ReceivingModule').then((m) => ({ default: m.ReceivingModule })));
const WithdrawalModule = lazy(() => import('./components/WithdrawalModule').then((m) => ({ default: m.WithdrawalModule })));
const TransfersAndSettingsModule = lazy(() =>
  import('./components/TransfersAndSettingsModule').then((m) => ({ default: m.TransfersAndSettingsModule }))
);
const LogsModule = lazy(() => import('./components/LogsModule').then((m) => ({ default: m.LogsModule })));
const NewRequestModal = lazy(() => import('./components/NewRequestModal').then((m) => ({ default: m.NewRequestModal })));
const MyRequestsModal = lazy(() => import('./components/MyRequestsModal').then((m) => ({ default: m.MyRequestsModal })));
import { LoginPage, SYSTEM_ACCOUNTS } from './components/LoginPage';
const TrackingModule = lazy(() => import('./components/TrackingModule').then((m) => ({ default: m.TrackingModule })));
import { fetchServerState, resetServerState, saveServerStateKey } from './utils/apiSync';
import { DEFAULT_USER_GROUPS, UserManagerModule } from './components/UserManagerModule';
import { DEFAULT_PROCESS_PHASES, ProcessDesignerModule } from './components/ProcessDesignerModule';
import { QuickTrackProvider, useQuickTrack } from './components/QuickTrackContext';
const VendorsRfqModule = lazy(() => import('./components/VendorsRfqModule').then((m) => ({ default: m.VendorsRfqModule })));
const InvoicesModule = lazy(() => import('./components/InvoicesModule').then((m) => ({ default: m.InvoicesModule })));
const DashboardModule = lazy(() => import('./components/DashboardModule').then((m) => ({ default: m.DashboardModule })));
const CommandPalette = lazy(() => import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette })));
import { computeBoqSections, isTransactionalBoqItem } from './utils/boq';
const ItemMasterModule = lazy(() => import('./components/ItemMasterModule').then((m) => ({ default: m.ItemMasterModule })));
import { buildInitialItemMaster } from './utils/itemMaster';
import { canAccessSite, getUserSites } from './utils/sites';
const MasterDataModule = lazy(() => import('./components/MasterDataModule').then((m) => ({ default: m.MasterDataModule })));
import { sendSmtpEmail } from './utils/smtpClient';
import { nextDocNo } from './utils/docNumbers';
import { BrandLogo } from './components/SharedUI';
import { canResetData, formatLocalTimestamp, formatLogActor } from './utils/audit';
import { migrateAccountPasswords, withoutSecrets } from './utils/passwords';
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
    group: 'Workspace',
    items: [
      { key: 'dashboard', code: 'DASH', label: 'Dashboard', icon: LayoutDashboard },
    ],
  },
  {
    group: 'Project Management',
    items: [
      { key: 'boq', code: 'BOQ', label: 'Bill of Quantities (BOQ)', icon: FileSpreadsheet },
      { key: 'pqto', code: 'PQTO', label: 'Material Take-Off (PQTO)', icon: Calculator },
    ],
  },
  {
    group: 'Procurement',
    items: [
      { key: 'pr', code: 'PR', label: 'Purchase Requests', icon: ClipboardList },
      // { key: 'rfq', code: 'RFQ', label: 'Vendors & RFQ', icon: Search },
      { key: 'po', code: 'PO', label: 'Purchase Orders', icon: ShoppingCart },
      // { key: 'invoices', code: 'AP', label: 'AP Invoices (3-Way)', icon: FilePlus2 },
      { key: 'tracking', code: 'TRK', label: 'Order Tracking', icon: Route },
    ],
  },
  {
    group: 'Inventory & Warehouse',
    items: [
      { key: 'items', code: 'ITM', label: 'Item Master', icon: Boxes },
      { key: 'receiving', code: 'RCV', label: 'Delivery Receiving', icon: PackageCheck },
      { key: 'withdrawal', code: 'WD', label: 'Material Withdrawal', icon: PackageMinus },
      { key: 'transfers', code: 'OTH', label: 'Stock & Transfers', icon: ArrowLeftRight },
    ],
  },
  {
    group: 'Administration',
    items: [
      { key: 'masterdata', code: 'MDR', label: 'Master Data', icon: Database },
      { key: 'workflow', code: 'WFL', label: 'Process Designer', icon: GitFork },
      { key: 'logs', code: 'LOG', label: 'Activity History', icon: History },
      { key: 'users', code: 'USR', label: 'User Management', icon: Users },
      { key: 'settings', code: 'SET', label: 'System Settings', icon: Settings },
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
  'Admin': ['dashboard', 'boq', 'pqto', 'pr', 'rfq', 'po', 'items', 'receiving', 'invoices', 'withdrawal', 'transfers', 'masterdata', 'tracking', 'logs', 'users', 'settings'],
};

const ROLE_DEFAULT_MODULE: Record<UserRole, ModuleKey> = {
  'Applicant/Requestor': 'pr',
  'REQ Approver': 'pr',
  'PO Approver': 'po',
  'Warehouse Manager': 'receiving',
  'Purchaser': 'po',
  'Admin': 'dashboard',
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

  // Accounts cached before passwords were hashed: replace plaintext with hashes, and keep
  // password data out of the cached signed-in user.
  useEffect(() => {
    if (rawAccounts.some((a) => a.password !== undefined)) {
      migrateAccountPasswords(rawAccounts).then(setAccounts);
    }
  }, [rawAccounts, setAccounts]);
  useEffect(() => {
    if (currentUser && (currentUser.password !== undefined || currentUser.passwordHash !== undefined)) {
      setCurrentUser(withoutSecrets(currentUser));
    }
  }, [currentUser, setCurrentUser]);
  const [activeModule, setActiveModule] = useCachedState<ModuleKey>('activeModule', 'boq');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [navSearch, setNavSearch] = useState('');
  const [funcJump, setFuncJump] = useState('');
  const [businessUnit, setBusinessUnit] = useCachedState<string>('businessUnit', 'PROJ-TWRB');
  const [showNotifs, setShowNotifs] = useState(false);
  const [trackingQuery, setTrackingQuery] = useState('');
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [favoriteModules, setFavoriteModules] = useCachedState<ModuleKey[]>('favoriteModules', ['pr', 'tracking']);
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
    createdBy: 'Engr. John Doe',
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

  /** Admin-only, typed confirmation: wiping every record must never be a single accidental click. */
  const handleConfirmedReset = () => {
    if (!canResetData(activeRole)) return;
    const typed = window.prompt(
      'This permanently erases ALL data stored in this browser (BOQ, PQTO, PRs, POs, receiving, stock, logs, users) and restores the default test data.\n\nType RESET to continue.'
    );
    if (typed?.trim() !== 'RESET') return;
    handleResetDemoDb();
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
        createdBy: currentFullName,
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
    setCurrentUser(withoutSecrets(account));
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
    addLog('System', account.role, 'User Signed In', `${account.fullName} (${account.username}) logged in.`, '', account);
  };

  const handleLogout = () => {
    if (currentUser) {
      addLog('System', currentUser.role, 'User Signed Out', `${currentUser.fullName} signed out.`, '', liveUser ?? currentUser);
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
  // Admins always get Dashboard, Item Master and System Settings, even with access lists saved before they existed.
  const allowedModules: ModuleKey[] =
    activeRole === 'Admin'
      ? [...baseAllowedModules, ...(['dashboard', 'items', 'settings'] as ModuleKey[]).filter((m) => !baseAllowedModules.includes(m))]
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
  const currentPeriod = (() => {
    const now = new Date();
    return `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(3, '0')}`;
  })();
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
  const visiblePqtos = isRequestor
    ? pqtos.filter((pq) => {
        if (pq.createdBy) {
          return pq.createdBy.trim().toLowerCase() === normalizedUser;
        }
        return visiblePrs.some((pr) => pr.pqtoNo === pq.pqtoNo);
      })
    : pqtos;
  const visibleBoqDocs = isRequestor
    ? boqDocs.filter((d) =>
        d.createdBy ? d.createdBy.trim().toLowerCase() === normalizedUser : false
      )
    : boqDocs;
  const activeVisibleBoqDoc =
    visibleBoqDocs.find((d) => d.id === activeBoqId) || visibleBoqDocs[0] || null;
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

  const addLog = (
    module: string,
    docNo: string,
    action: string,
    comments: string,
    spName = '',
    actor?: { fullName: string; role: UserRole }
  ) => {
    const who = actor ?? liveUser;
    const entry: TransactionLog = {
      id: `log-${Date.now()}-${Math.random()}`,
      timestamp: formatLocalTimestamp(),
      adminOrUser: who ? formatLogActor(who) : 'System',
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
        timestamp: formatLocalTimestamp(),
        read: false,
      },
      ...prev,
    ]);
  };

  const startNewRequestFromBoq = () => {
    if (
      !activeVisibleBoqDoc ||
      activeVisibleBoqDoc.items.length > 0 ||
      activeVisibleBoqDoc.status === 'Posted'
    ) {
      const nextNum = boqDocs.length + 1;
      const newDoc: BoqDocument = {
        id: `boq-doc-${Date.now()}`,
        boqNo: `BOQ-2026-${String(nextNum).padStart(3, '0')}`,
        title: `New Request (${currentFullName})`,
        status: 'Draft',
        createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
        createdBy: currentFullName,
        items: [],
      };
      setBoqDocs((prev) => [newDoc, ...prev]);
      setActiveBoqId(newDoc.id);
    }
    setBoqRequestPrompt(true);
    setActiveModule('boq');
  };

  const handleSaveBoqDraft = () => {
    const target = activeVisibleBoqDoc || activeBoqDoc;
    setBoqDocs((prev) => prev.map((d) => (d.id === target.id ? { ...d, status: 'Draft' } : d)));
    addLog('BOQ', target.boqNo, 'Saved as Draft', `${target.items.length} rows saved in BOQ draft.`);
  };

  const handlePostBoqToPqto = () => {
    const target = activeVisibleBoqDoc || activeBoqDoc;
    setBoqDocs((prev) => prev.map((d) => (d.id === target.id ? { ...d, status: 'Posted' } : d)));
    const transactionalItems = target.items.filter(isTransactionalBoqItem);
    const sectionOf = computeBoqSections(target.items);
    const newPqtoNo = `PQTO-2026-00${pqtos.length + 1}`;
    const newPqto: PqtoRecord = {
      id: `pqto-${Date.now()}`,
      pqtoNo: newPqtoNo,
      boqNo: target.boqNo,
      jobNo: 'JOB-2026-884',
      projectTitle: 'Posted from BOQ Workspace',
      status: 'Posted',
      createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      createdBy: currentFullName,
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
      <div className="min-h-screen flex flex-col bg-surface-subtle text-ink">
        {/* Modern Enterprise Top Navigation */}
        <header className="bg-white/95 backdrop-blur-sm text-ink h-14 flex items-center justify-between px-4 border-b border-line sticky top-0 z-40">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {/* Desktop sidebar toggle / Mobile drawer toggle */}
            <button
              onClick={() => setSidebarOpen((v) => !v)}
              className="hidden lg:flex p-1.5 rounded-md hover:bg-surface-sunken text-ink-muted cursor-pointer"
              title="Toggle Navigation Panel"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-1.5 rounded-md hover:bg-surface-sunken text-ink-muted cursor-pointer"
              title="Open Menu"
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Brand Title */}
            <div className="flex items-center gap-2 min-w-0 shrink-0">
              <BrandLogo size={26} />
            </div>

            {/* Global Search + Command Palette Trigger */}
            <form onSubmit={handleFunctionJump} className="hidden md:flex items-center ml-2 min-w-0 flex-1 max-w-xs 2xl:max-w-sm">
              <div className="relative w-full">
                <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={funcJump}
                  onChange={(e) => setFuncJump(e.target.value)}
                  placeholder="Search module, PR, PO..."
                  className="w-full pl-8 pr-11 py-1.5 text-xs bg-surface-sunken border border-line rounded-md text-ink placeholder:text-ink-muted focus:outline-none focus:border-brand"
                />
                <button
                  type="button"
                  onClick={() => setShowCommandPalette(true)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-2xs font-mono text-ink-muted bg-white border border-line rounded hover:bg-surface-sunken cursor-pointer"
                  title="Open Command Palette (Ctrl+K / Cmd+K)"
                >
                  ⌘K
                </button>
              </div>
            </form>
          </div>

          <div className="flex items-center gap-1.5 lg:gap-2 shrink-0 ml-3">
            {/* Secondary action: My Requests */}
            <button
              type="button"
              onClick={() => setShowMyRequestsModal(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-ink-muted hover:text-ink hover:bg-surface-sunken text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0"
              title="View all submitted requests (PR, WD, PO) in one place"
            >
              <ClipboardList className="w-4 h-4 shrink-0" />
              <span className="hidden 2xl:inline">My Requests</span>
              <span className="tabular-nums">
                <span className="2xl:hidden sr-only">My Requests </span>
                ({visiblePrs.length + visibleWithdrawals.length + visiblePos.length})
              </span>
            </button>

            {/* Primary action: New Request */}
            <button
              type="button"
              onClick={() => setShowNewRequestChooser(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 bg-brand hover:bg-brand-strong text-white text-xs font-semibold rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0"
              title="Start New Request from BOQ (create PR or add to existing PR)"
            >
              <FilePlus2 className="w-4 h-4 shrink-0" />
              <span>New Request</span>
            </button>

            <div className="hidden md:block h-5 w-px bg-line shrink-0" />

            {/* Context: Project Selector */}
            <div className="hidden sm:flex items-center gap-1 text-xs whitespace-nowrap shrink-0">
              <span className="text-ink-muted hidden 2xl:inline">Project:</span>
              <select
                value={businessUnit}
                onChange={(e) => handleProjectChange(e.target.value)}
                className="bg-transparent text-ink font-semibold focus:outline-none cursor-pointer py-1 pr-1 max-w-[155px] xl:max-w-[210px] truncate"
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
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-brand hover:bg-brand-soft rounded text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" /> New
                </button>
              )}
            </div>

            <div className="hidden md:block h-5 w-px bg-line shrink-0" />

            {/* User Controls: Notifications + Profile + Sign Out */}
            <div className="relative">
              <button
                onClick={() => setShowNotifs((v) => !v)}
                className="relative p-1.5 rounded-md hover:bg-surface-sunken text-ink-muted hover:text-ink cursor-pointer transition-colors"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-danger text-white text-2xs font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifs && (
                <div className="absolute right-0 mt-2 w-80 bg-white text-ink rounded-lg shadow-lg border border-line z-50 overflow-hidden">
                  <div className="px-3.5 py-2.5 bg-surface-sunken border-b border-line flex justify-between items-center gap-2">
                    <span className="text-xs font-semibold text-ink">
                      Notifications
                    </span>
                    <div className="flex items-center gap-2">
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
                          }
                          className="text-xs font-medium text-success hover:underline cursor-pointer"
                        >
                          Mark all read
                        </button>
                      )}
                      <button
                        onClick={() => setShowNotifs(false)}
                        className="text-xs text-brand hover:underline cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                  <NotificationList
                    items={visibleNotifications}
                    allowedModules={allowedModules}
                    onSelect={(notifId, resolvedTarget) => {
                      setNotifications((prev) =>
                        prev.map((item) => (item.id === notifId ? { ...item, read: true } : item)),
                      );
                      setShowNotifs(false);
                      if (resolvedTarget) {
                        setActiveModule(resolvedTarget);
                      }
                    }}
                  />
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 px-1.5 py-1 text-xs whitespace-nowrap shrink-0">
              <UserCheck className="w-4 h-4 text-brand shrink-0" />
              <span className="font-medium text-ink hidden lg:inline max-w-[140px] truncate" title={`${liveUser.fullName} (${activeRole})`}>
                {liveUser.fullName}
              </span>
              <span className="text-xs text-ink-muted hidden 2xl:inline">({activeRole})</span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 px-2 py-1.5 text-ink-muted hover:text-danger hover:bg-danger-soft rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0"
              title="Sign Out / Switch Account"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </header>

        {/* Main Layout: Left SunSystems Sidebar + Content Workspace */}
        <div className="flex-1 flex relative">
          {/* Desktop Collapsible Left Navigation Rail — Architectural Navy */}
          <aside
            className={`hidden lg:flex lg:sticky lg:top-14 lg:h-[calc(100vh-3.5rem)] flex-col text-white border-r border-[#162a3d] shrink-0 transition-all duration-200 ${
              sidebarOpen ? 'w-64' : 'w-16'
            }`}
            style={{
              backgroundColor: '#1E354D',
              backgroundImage:
                'linear-gradient(to right, rgba(255, 255, 255, 0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(255, 255, 255, 0.04) 1px, transparent 1px), linear-gradient(175deg, #132638 0%, #1E354D 55%, #244A73 100%)',
              backgroundSize: '36px 36px, 36px 36px, 100% 100%',
            }}
          >
            <div className={`px-3 py-2.5 border-b border-white/10 flex items-center ${sidebarOpen ? 'justify-between' : 'justify-center'}`}>
              {sidebarOpen && (
                <span className="text-2xs font-medium text-slate-300/80 uppercase tracking-wider">
                  Menu
                </span>
              )}
              <span
                title={`Active Role: ${activeRole}`}
                className="text-2xs font-medium px-2 py-0.5 bg-white/15 text-white border border-white/20 rounded-full"
              >
                {sidebarOpen
                  ? activeRole === 'Applicant/Requestor'
                    ? 'REQUESTOR'
                    : activeRole === 'REQ Approver'
                      ? 'REQ APPR'
                      : activeRole === 'PO Approver'
                        ? 'PO APPR'
                        : activeRole === 'Purchaser'
                          ? 'PURCHASER'
                          : activeRole === 'Admin'
                            ? 'ADMIN'
                            : 'WAREHOUSE'
                  : activeRole.slice(0, 3).toUpperCase()}
              </span>
            </div>
            {sidebarOpen && (
              <div className="px-2.5 pt-2.5 pb-1">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-300/75 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={navSearch}
                    onChange={(e) => setNavSearch(e.target.value)}
                    placeholder="Search navigation..."
                    className="w-full h-8 pl-8 pr-2.5 text-xs bg-white/10 border border-white/15 rounded-md text-white placeholder:text-slate-300/70 focus:outline-none focus:border-white/40 focus:bg-white/15"
                  />
                </div>
              </div>
            )}
            {/* Always-visible Dashboard link above scrollable groups */}
            {allowedModules.includes('dashboard') &&
              (!navSearch.trim() || 'dashboard'.includes(navSearch.trim().toLowerCase())) && (
                <div className="px-2 pt-2 pb-1 border-b border-white/10">
                  <button
                    type="button"
                    onClick={() => setActiveModule('dashboard')}
                    title="Dashboard"
                    className={`w-full flex items-center ${sidebarOpen ? 'gap-2.5 px-2.5' : 'justify-center px-1.5'} py-2 text-sm text-left rounded-md cursor-pointer transition-colors ${
                      activeModule === 'dashboard'
                        ? 'bg-white/15 text-white font-semibold border-l-2 border-white'
                        : 'text-slate-200/90 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <LayoutDashboard className={`w-4 h-4 shrink-0 ${activeModule === 'dashboard' ? 'text-white' : 'text-slate-300/80'}`} />
                    {sidebarOpen && <span className="truncate">Dashboard</span>}
                  </button>
                </div>
              )}
            <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-3.5">
              {/* Pinned Favorites */}
              {!navSearch.trim() && visibleNavItems.some((it) => favoriteModules.includes(it.key)) && (
                <div className="pb-2 border-b border-white/10">
                  {sidebarOpen && (
                    <div className="px-2 py-1 mb-1 flex items-center gap-1.5 text-2xs font-semibold text-amber-300">
                      <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />
                      <span>Pinned</span>
                    </div>
                  )}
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
                            title={item.label}
                            className={`w-full flex items-center ${sidebarOpen ? 'gap-2.5 px-2.5' : 'justify-center px-1.5'} py-2 text-sm text-left rounded-md cursor-pointer transition-colors ${
                              isActive
                                ? 'bg-white/15 text-white font-semibold border-l-2 border-white'
                                : 'text-slate-200/85 hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-300/80'}`} />
                            {sidebarOpen && <span className="truncate">{item.label}</span>}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              {visibleNavGroups
                .filter((g) => g.group !== 'Workspace')
                .map((group) => {
                  const q = navSearch.trim().toLowerCase();
                  const filteredItems = q
                    ? group.items.filter(
                        (i) =>
                          i.label.toLowerCase().includes(q) ||
                          i.code.toLowerCase().includes(q)
                      )
                    : group.items;
                  if (filteredItems.length === 0) return null;
                  const hasActive = filteredItems.some((i) => i.key === activeModule);
                  const isCollapsed = !q && sidebarOpen && !hasActive && !!collapsedGroups[group.group];
                  return (
                    <div key={group.group}>
                      {sidebarOpen ? (
                        <button
                          type="button"
                          onClick={() =>
                            setCollapsedGroups((prev) => ({
                              ...prev,
                              [group.group]: !prev[group.group],
                            }))
                          }
                          className="w-full px-2.5 py-1 mb-1 flex items-center justify-between text-2xs font-semibold uppercase tracking-wider text-slate-300/70 hover:text-white cursor-pointer"
                        >
                          <span>{group.group}</span>
                          {isCollapsed ? (
                            <ChevronRight className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      ) : (
                        <div className="my-1.5 border-t border-white/10" />
                      )}
                      {!isCollapsed && (
                        <div className="space-y-0.5">
                          {filteredItems.map((item) => {
                            const Icon = item.icon;
                            const isActive = activeModule === item.key;
                            return (
                              <div key={item.key} className="group flex items-center gap-0.5">
                                <button
                                  onClick={() => setActiveModule(item.key)}
                                  title={item.label}
                                  className={`flex-1 min-w-0 flex items-center ${sidebarOpen ? 'gap-2.5 px-2.5' : 'justify-center px-1.5'} py-2 text-sm text-left transition-colors cursor-pointer rounded-md ${
                                    isActive
                                      ? 'bg-white/15 text-white font-semibold border-l-2 border-white'
                                      : 'text-slate-200/85 hover:bg-white/10 hover:text-white'
                                  }`}
                                >
                                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-300/80'}`} />
                                  {sidebarOpen && <span className="truncate">{item.label}</span>}
                                </button>
                                {sidebarOpen && (
                                  <button
                                    type="button"
                                    onClick={() => toggleFavoriteModule(item.key)}
                                    title={favoriteModules.includes(item.key) ? 'Unpin module' : 'Pin module'}
                                    className={`p-1 rounded cursor-pointer ${
                                      favoriteModules.includes(item.key)
                                        ? 'text-amber-300 opacity-100'
                                        : 'text-slate-300/70 opacity-0 group-hover:opacity-100 hover:text-amber-300'
                                    }`}
                                  >
                                    <Star className={`w-3.5 h-3.5 ${favoriteModules.includes(item.key) ? 'fill-amber-300' : ''}`} />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
            </nav>
            <div className="p-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setSidebarOpen((prev) => !prev)}
                title={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
                className={`w-full flex items-center ${sidebarOpen ? 'gap-2 px-2.5' : 'justify-center px-1.5'} py-1.5 rounded-md text-xs text-slate-300/85 hover:text-white hover:bg-white/10 transition-colors cursor-pointer`}
              >
                {sidebarOpen ? (
                  <>
                    <PanelLeftClose className="w-4 h-4 shrink-0" />
                    <span>Collapse Sidebar</span>
                  </>
                ) : (
                  <PanelLeftOpen className="w-4 h-4 shrink-0" />
                )}
              </button>
            </div>
          </aside>

          {/* Mobile Navigation Drawer */}
          {mobileMenuOpen && (
            <div className="fixed inset-0 z-50 lg:hidden flex">
              <div className="w-72 max-w-[85vw] bg-white text-ink h-full flex flex-col shadow-2xl border-r border-line">
                <div className="px-4 py-3.5 erp-arch-header flex items-center justify-between">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{liveUser.fullName}</div>
                    <div className="text-xs text-slate-200">{activeRole} • {businessUnit}</div>
                  </div>
                  <button onClick={() => setMobileMenuOpen(false)} className="p-1.5 text-slate-200 hover:text-white cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Mobile Project Switcher */}
                <div className="px-3.5 py-3 bg-surface-sunken border-b border-line space-y-2">
                  <div className="text-2xs font-semibold text-ink-muted">
                    Active Project
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={businessUnit}
                      onChange={(e) => handleProjectChange(e.target.value)}
                      className="flex-1 h-10 px-2.5 text-xs font-semibold bg-white border border-line rounded-lg text-ink"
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
                        className="h-10 px-3 bg-brand-soft text-brand border border-brand-line rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        + New
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      value={navSearch}
                      onChange={(e) => setNavSearch(e.target.value)}
                      placeholder="Search menu..."
                      className="w-full h-9 pl-8 pr-2.5 text-xs bg-white border border-line rounded-lg text-ink"
                    />
                  </div>
                </div>

                <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-4">
                  {visibleNavGroups.map((group) => {
                    const q = navSearch.trim().toLowerCase();
                    const items = q
                      ? group.items.filter((i) => i.label.toLowerCase().includes(q))
                      : group.items;
                    if (items.length === 0) return null;
                    return (
                      <div key={group.group}>
                        <div className="px-2.5 mb-1 text-2xs font-semibold text-ink-muted">
                          {group.group}
                        </div>
                        <div className="space-y-0.5">
                          {items.map((item) => {
                            const Icon = item.icon;
                            const isActive = activeModule === item.key;
                            return (
                              <button
                                key={item.key}
                                onClick={() => {
                                  setActiveModule(item.key);
                                  setMobileMenuOpen(false);
                                }}
                                className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs text-left rounded-lg transition-colors ${isActive
                                  ? 'bg-brand-soft text-brand font-semibold border-l-3 border-brand'
                                  : 'text-ink-muted hover:bg-surface-sunken hover:text-ink'
                                  }`}
                              >
                                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-brand' : 'text-ink-muted'}`} />
                                <span>{item.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </nav>

                <div className="p-3 border-t border-line bg-surface-subtle flex items-center gap-2">
                  {canResetData(activeRole) && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        handleConfirmedReset();
                      }}
                      className="flex-1 h-9 inline-flex items-center justify-center gap-1.5 bg-white border border-line rounded-lg text-xs font-semibold text-ink cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Reset Data
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleLogout();
                    }}
                    className="flex-1 h-9 inline-flex items-center justify-center gap-1.5 bg-danger-soft border border-danger-line rounded-md text-xs font-semibold text-danger cursor-pointer"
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
            {/* Page header: breadcrumb, title and description, the same on every module */}
            <div className="px-3 sm:px-6 lg:px-8 pt-5 sm:pt-7">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-subtle">
                <span>
                  {visibleNavGroups.find((g) => g.items.some((i) => i.key === activeModule))?.group || 'Workspace'}
                  <span className="mx-1.5 text-line">/</span>
                  <span className="text-ink-muted">{activeNavItem.label}</span>
                </span>
                <span className="text-2xs">
                  Period {currentPeriod}
                </span>
              </div>
              <h1 className="mt-1.5 text-[28px] leading-9 font-semibold tracking-tight text-ink">{activeNavItem.label}</h1>
              <p className="mt-1 text-sm text-ink-muted max-w-4xl">
              {activeModule === 'dashboard' &&
                'Overview of items waiting for approval, low-stock alerts, committed spending, and recent activity.'}
              {activeModule === 'boq' &&
                'Step 1: Enter or upload your project bill of quantities, then click "Post to Take-Off" to prepare items for purchasing.'}
              {activeModule === 'pqto' &&
                'Step 2: Check planned quantities and remaining project budget, then click "Create PR" to request materials.'}
              {activeModule === 'pr' &&
                'Step 3: Create and submit Purchase Requests. Approvers can review and approve them before creating a Purchase Order.'}
              {activeModule === 'po' &&
                'Step 4: Create Purchase Orders from approved requests and send them for approval before delivery.'}
              {activeModule === 'receiving' &&
                'Step 5: Select an approved Purchase Order, enter the delivery receipt details and received quantities, then post to add stock.'}
              {activeModule === 'withdrawal' &&
                'Step 6: Search warehouse stock and issue materials to your project site (automatically checks available stock).'}
              {activeModule === 'transfers' &&
                (activeRole === 'Purchaser'
                  ? 'View live warehouse inventory stock, add new inventory items, and monitor purchase vs. issuance cost.'
                  : 'Manage inventory stock, site-to-site transfers, and excess returns to warehouse.')}
              {activeModule === 'settings' &&
                'Configure required-field validation rules and email notifications.'}
              {activeModule === 'tracking' &&
                'Track any order from start to finish (Plan → Take-Off → Request → Order → Delivery → Site Issue) with live status.'}
              {activeModule === 'items' &&
                'Item catalogue: upload or update items from Excel and open a detail report for any item.'}
              {activeModule === 'masterdata' &&
                'Manage items per location, suppliers, warehouses, future pricing, projects, and units of measure.'}
              {activeModule === 'logs' &&
                'Activity history of all requests, approvals, rejections, stock updates, and notifications.'}
              {activeModule === 'users' &&
                'Create user accounts, assign roles, and choose which modules each user can access.'}
              {activeModule === 'workflow' &&
                'Visual workflow designer: click any route or + to configure approval steps and recipients.'}
              </p>
            </div>

            {/* Active Form Canvas */}
            <main className="flex-1 px-3 sm:px-6 lg:px-8 pt-5 sm:pt-6 pb-24 md:pb-8 overflow-x-hidden">
              <Suspense fallback={<div className="p-8 text-center text-xs text-ink-muted">Loading module...</div>}>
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
                    const prNo = nextDocNo('PR', prs.map((p) => p.prNo));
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
                  items={activeVisibleBoqDoc ? activeVisibleBoqDoc.items : []}
                  setItems={(updater) => {
                    if (!activeVisibleBoqDoc) {
                      const nextNum = boqDocs.length + 1;
                      const seedItems = typeof updater === 'function' ? updater([]) : updater;
                      const newDoc: BoqDocument = {
                        id: `boq-doc-${Date.now()}`,
                        boqNo: `BOQ-2026-${String(nextNum).padStart(3, '0')}`,
                        title: `New Request (${currentFullName})`,
                        status: 'Draft',
                        createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
                        createdBy: currentFullName,
                        items: seedItems,
                      };
                      setBoqDocs((prev) => [newDoc, ...prev]);
                      setActiveBoqId(newDoc.id);
                      return;
                    }
                    setBoqDocs((prev) =>
                      prev.map((d) => {
                        if (d.id !== activeVisibleBoqDoc.id) return d;
                        const nextItems = typeof updater === 'function' ? updater(d.items) : updater;
                        return { ...d, items: nextItems };
                      })
                    );
                  }}
                  boqStatus={activeVisibleBoqDoc ? activeVisibleBoqDoc.status : 'Draft'}
                  onSaveDraft={handleSaveBoqDraft}
                  onPostToPqto={handlePostBoqToPqto}
                  onAddLog={addLog}
                  activeRole={activeRole}
                  itemMaster={itemMaster}
                  pqtos={visiblePqtos}
                  prs={visiblePrs}
                  boqDocs={visibleBoqDocs}
                  activeBoqId={activeVisibleBoqDoc?.id || ''}
                  activeBoqNo={activeVisibleBoqDoc?.boqNo || 'No BOQ yet'}
                  onSelectBoqDoc={setActiveBoqId}
                  startedFromNewRequest={boqRequestPrompt}
                  onDismissNewRequestPrompt={() => setBoqRequestPrompt(false)}
                />
              )}

              {activeModule === 'pqto' && (
                <PqtoModule
                  pqtos={visiblePqtos}
                  setPqtos={setPqtos}
                  prs={visiblePrs}
                  setPrs={setPrs}
                  itemMaster={itemMaster}
                  blockExceedPqto={config.blockExceedPqto}
                  onAddLog={addLog}
                  onNavigateToBoq={allowedModules.includes('boq') ? () => setActiveModule('boq') : undefined}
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
                    const prNo = nextDocNo('PR', prs.map((p) => p.prNo));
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
                  pqtos={visiblePqtos}
                  prs={visiblePrs}
                  existingDocNos={prs.map((p) => p.prNo)}
                  setPrs={setPrs}
                  pos={pos}
                  logs={logs}
                  itemMaster={itemMaster}
                  businessUnit={businessUnit}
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
                  existingDocNos={pos.map((p) => p.poNo)}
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
                  onPrStatusChange={(prNo, status) =>
                    setPrs((prev) => prev.map((p) => (p.prNo === prNo ? { ...p, status } : p)))
                  }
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
                  existingDocNos={withdrawals.map((w) => w.wdNo)}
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
                  mode="inventory"
                />
              )}

              {activeModule === 'settings' && (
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
                  mode="settings"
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
                  pqtos={visiblePqtos}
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
              </Suspense>
            </main>

            {/* Footer Status Bar (Desktop/Tablet) */}
            <footer className="hidden md:flex bg-[#dfe3e8] border-t border-line px-4 py-1.5 text-2xs text-ink-muted flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1 font-semibold text-ink">
                  <Database className="w-3 h-3 text-success" />
                  Session Storage Active (Auto-Saved)
                </span>
                <span className="hidden sm:inline">•</span>
                <span className="hidden sm:inline">Business Unit: {businessUnit}</span>
                {canResetData(activeRole) && (
                  <button
                    type="button"
                    onClick={handleConfirmedReset}
                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-white hover:bg-surface-sunken border border-line rounded-md text-2xs font-semibold text-ink cursor-pointer"
                    title="Admin only: erase all data in this browser and restore default test data"
                  >
                    <RotateCcw className="w-2.5 h-2.5" /> Reset Test Data
                  </button>
                )}
              </div>
              <div className="font-mono">
                1 License : 1 User • Mobile Ready
              </div>
            </footer>

            {/* Native Mobile Bottom Navigation Bar */}
            <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-line shadow-[0_-4px_16px_rgba(32,43,56,0.08)] mobile-bottom-nav">
              <div className="grid grid-cols-5 items-center h-16 px-1">
                {visibleNavItems.slice(0, 2).map((item) => {
                  const Icon = item.icon;
                  const isActive = activeModule === item.key;
                  const shortLabel = item.key === 'dashboard' ? 'Home' : item.code;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setActiveModule(item.key)}
                      className={`flex flex-col items-center justify-center gap-1 py-1.5 text-2xs font-medium cursor-pointer ${isActive ? 'text-brand font-semibold' : 'text-ink-muted'
                        }`}
                    >
                      <Icon className="w-5 h-5" />
                      <span className="truncate max-w-[64px]">{shortLabel}</span>
                    </button>
                  );
                })}

                {/* Center Elevated New Request Action */}
                <div className="flex items-center justify-center">
                  <button
                    type="button"
                    onClick={() => setShowNewRequestChooser(true)}
                    className="flex flex-col items-center justify-center -mt-4 w-14 h-14 rounded-full bg-brand hover:bg-brand-strong text-white shadow-lg border-4 border-surface-sunken cursor-pointer"
                    title="New Request"
                  >
                    <Plus className="w-5 h-5" />
                    <span className="text-2xs font-bold leading-none">NEW</span>
                  </button>
                </div>

                {/* My Requests Shortcut */}
                <button
                  type="button"
                  onClick={() => setShowMyRequestsModal(true)}
                  className="relative flex flex-col items-center justify-center gap-1 py-1.5 text-2xs font-medium text-ink-muted cursor-pointer"
                >
                  <ClipboardList className="w-5 h-5" />
                  <span>Requests</span>
                  <span className="absolute top-1 right-3 px-1 min-w-[16px] h-4 rounded-full bg-brand-soft text-brand border border-brand-line text-2xs font-bold flex items-center justify-center">
                    {visiblePrs.length + visibleWithdrawals.length + visiblePos.length}
                  </span>
                </button>

                {/* More / All Modules Drawer */}
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="flex flex-col items-center justify-center gap-1 py-1.5 text-2xs font-medium text-ink-muted cursor-pointer"
                >
                  <Menu className="w-5 h-5" />
                  <span>Menu</span>
                </button>
              </div>
            </nav>
          </div>
        </div>
        {showNewRequestChooser && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
            <div className="bg-white border border-line rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
              <div className="px-4 py-3 erp-arch-header flex items-center justify-between">
                <span className="text-xs font-semibold tracking-wide">Start New Request</span>
                <button
                  type="button"
                  onClick={() => setShowNewRequestChooser(false)}
                  className="p-1 text-white/80 hover:text-white cursor-pointer"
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
                  className="w-full text-left p-3 border border-brand-line bg-brand-soft hover:bg-brand-soft rounded-md cursor-pointer transition-colors"
                >
                  <div className="text-xs font-bold text-brand-strong">1. Purchase Request (BOQ → PQTO → PR)</div>
                  <div className="text-2xs text-ink-muted mt-0.5">
                    Opens a fresh BOQ document (preserving old BOQs) to add items, post to PQTO, and create a PR.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowNewRequestChooser(false);
                    setShowNewRequestModal(true);
                  }}
                  className="w-full text-left p-3 border border-line bg-white hover:bg-surface-sunken rounded-md cursor-pointer transition-colors"
                >
                  <div className="text-xs font-bold text-ink">2. Material Withdrawal Request</div>
                  <div className="text-2xs text-ink-muted mt-0.5">
                    Request stock issuance / material withdrawal directly from warehouse inventory.
                  </div>
                </button>
              </div>
            </div>
          </div>
        )}

        {showNewRequestModal && (
          <Suspense fallback={null}>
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
            existingDocNos={[...prs.map((p) => p.prNo), ...withdrawals.map((w) => w.wdNo), ...transfers.map((t) => t.transferNo)]}
            businessUnit={businessUnit}
            pqtos={visiblePqtos}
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
          </Suspense>
        )}

        {showMyRequestsModal && (
          <Suspense fallback={null}>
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
          </Suspense>
        )}

        {showNewProjectModal && (
          <div
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={() => setShowNewProjectModal(false)}
          >
            <div
              className="bg-white border border-line rounded-xl shadow-2xl w-full max-w-md overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 erp-arch-header flex items-center justify-between">
                <span className="text-xs font-semibold tracking-wide">
                  Create New Project (Admin)
                </span>
                <button
                  type="button"
                  onClick={() => setShowNewProjectModal(false)}
                  className="p-1 text-white/80 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 space-y-3 text-xs">
                {newProjError && (
                  <div className="px-2.5 py-1.5 bg-danger-soft border border-danger-line text-danger rounded-md font-medium">
                    {newProjError}
                  </div>
                )}
                <div>
                  <label className="block text-2xs font-semibold text-ink-muted mb-0.5">
                    Project Code <span className="text-danger">*</span>
                  </label>
                  <input
                    value={newProjCode}
                    onChange={(e) => setNewProjCode(e.target.value)}
                    placeholder="e.g. PROJ-BLDG3"
                    className="w-full h-8 px-2.5 border border-line rounded-md font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-2xs font-semibold text-ink-muted mb-0.5">
                    Project Name <span className="text-danger">*</span>
                  </label>
                  <input
                    value={newProjName}
                    onChange={(e) => setNewProjName(e.target.value)}
                    placeholder="e.g. Tower C - MEPF"
                    className="w-full h-8 px-2.5 border border-line rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-2xs font-semibold text-ink-muted mb-0.5">
                    Default Job / Project No. <span className="text-danger">*</span>
                  </label>
                  <input
                    value={newProjJobNo}
                    onChange={(e) => setNewProjJobNo(e.target.value)}
                    placeholder="e.g. JOB-2026-901"
                    className="w-full h-8 px-2.5 border border-line rounded-md font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-2xs font-semibold text-ink-muted mb-0.5">
                    Initial BOQ Setup
                  </label>
                  <select
                    value={newProjTemplate}
                    onChange={(e) => setNewProjTemplate(e.target.value as 'blank' | 'sample')}
                    className="w-full h-8 px-2 border border-line rounded-md bg-white"
                  >
                    <option value="blank">Blank BOQ (Start from Scratch / Upload Excel)</option>
                    <option value="sample">Copy Sample BOQ Items</option>
                  </select>
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-line-soft">
                  <button
                    type="button"
                    onClick={() => setShowNewProjectModal(false)}
                    className="px-3 py-1.5 bg-white hover:bg-line-soft border border-line rounded-md font-semibold text-ink cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateProject}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-brand hover:bg-brand-strong text-white rounded-md font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Create Project
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
        <Suspense fallback={null}>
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
        </Suspense>
      </div>
    </QuickTrackProvider>
  );
}

function NotificationList({
  items,
  allowedModules,
  onSelect,
}: {
  items: NotificationItem[];
  allowedModules: ModuleKey[];
  onSelect: (id: string, target: ModuleKey | null) => void;
}) {
  const { openTxn } = useQuickTrack();
  return (
    <div className="max-h-64 overflow-y-auto divide-y divide-line/60">
      {items.length === 0 ? (
        <div className="p-4 text-xs text-center text-ink-muted">
          No notifications for your account.
        </div>
      ) : (
        items.map((n) => {
          const text = `${n.title} ${n.message}`;
          const docMatch = text.match(/\b((?:PR|PO|GRN|RCV|WD|PQTO|BOQ)-[A-Z0-9-]+)\b/i);
          let target: ModuleKey | null = null;
          if (/\bPR-[A-Z0-9-]+\b/i.test(text) || /requisition/i.test(text)) target = 'pr';
          else if (/\bPO-[A-Z0-9-]+\b/i.test(text) || /purchase order/i.test(text)) target = 'po';
          else if (/\b(?:GRN|RCV)-[A-Z0-9-]+\b/i.test(text) || /receiving|delivery/i.test(text)) target = 'receiving';
          else if (/\bWD-[A-Z0-9-]+\b/i.test(text) || /withdrawal/i.test(text)) target = 'withdrawal';
          else if (/\bPQTO-[A-Z0-9-]+\b/i.test(text)) target = 'pqto';
          else if (/\bBOQ-[A-Z0-9-]+\b/i.test(text)) target = 'boq';
          else if (/stock|inventory|reorder/i.test(text)) target = 'items';
          const resolvedTarget =
            target && allowedModules.includes(target)
              ? target
              : allowedModules.includes('tracking')
                ? 'tracking'
                : allowedModules.includes('dashboard')
                  ? 'dashboard'
                  : null;
          return (
            <button
              key={n.id}
              type="button"
              onClick={() => {
                onSelect(n.id, resolvedTarget);
                if (docMatch?.[1]) {
                  openTxn(docMatch[1].toUpperCase());
                }
              }}
              className={`w-full text-left p-3 text-xs hover:bg-surface-sunken transition-colors cursor-pointer ${
                !n.read ? 'bg-brand-soft/35' : ''
              }`}
            >
              <div className="flex justify-between items-center gap-2 mb-0.5">
                <span className="font-semibold text-ink inline-flex items-center gap-1.5">
                  {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-brand shrink-0" />}
                  {n.title}
                </span>
                <span className="text-2xs text-ink-muted shrink-0">{n.timestamp}</span>
              </div>
              <p className="text-ink-muted">{n.message}</p>
            </button>
          );
        })
      )}
    </div>
  );
}

export default App;
