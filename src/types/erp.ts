export type UserRole =
  | 'Applicant/Requestor'
  | 'REQ Approver'
  | 'PO Approver'
  | 'Warehouse Manager'
  | 'Purchaser'
  | 'Admin';

export interface UserGroup {
  id: string;
  code: string;
  name: string;
  description: string;
  allowedModules: ModuleKey[];
  permissions: {
    canCreate: boolean;
    canApprove: boolean;
    canReject: boolean;
    canManageStock: boolean;
    canExportReports: boolean;
  };
}

export interface UserAccount {
  id: string;
  username: string;
  /** Legacy plaintext; migrated to passwordHash on load. */
  password?: string;
  passwordHash?: string;
  fullName: string;
  role: UserRole;
  department: string;
  allowedModules?: ModuleKey[];
  groupId?: string;
  status?: 'Active' | 'Suspended';
  businessUnitAccess?: 'ALL' | 'PROJ-TWRB' | 'PROJ-CIVIL1';
  /** Sites / projects this user is grouped under. Empty or missing = all sites. */
  siteAccess?: string[];
  maxPendingRequests?: number;
}

export type ModuleKey =
  | 'dashboard'
  | 'boq'
  | 'pqto'
  | 'pr'
  | 'rfq'
  | 'po'
  | 'receiving'
  | 'invoices'
  | 'withdrawal'
  | 'transfers'
  | 'tracking'
  | 'logs'
  | 'users'
  | 'workflow'
  | 'items'
  | 'masterdata'
  | 'settings';

export interface ProcessRouteRule {
  id: string;
  name: string;
  isDefault: boolean;
  conditions: string;
  destination: string;
  ignoreManualRecipient: boolean;
  recipients: string[];
  defaultRecipient: string;
}

export interface ProcessPhaseConfig {
  id: string;
  processKey: 'BOQ' | 'PQTO' | 'PR' | 'PO' | 'RCV' | 'WD' | 'OTH';
  phaseName: string;
  stepsCount: number;
  actionLabel: string;
  gatewayTitle: string;
  routes: ProcessRouteRule[];
}

export interface FileAttachment {
  id: string;
  name: string;
  type: 'PDF' | 'JPG' | 'PNG' | 'XLSX' | 'OTHER';
  size: string;
  uploadedAt: string;
  dataUrl?: string;
}

export interface BoqItem {
  id: string;
  lineNo: number;
  itemCode: string;
  description: string;
  boqUom: string; // e.g., 'lot', 'm', 'PC/s'
  boqQty: number;
  pqtoUom: string; // e.g., 'PC/s'
  pqtoQty: number;
  assignedLocation: string;
  costCenter?: string;
  remarks?: string;
  isBlankRow?: boolean;
  isWorksRelated?: boolean; // No transaction throughout workflow
  isLegacyFittingsRow?: boolean; // "Fittings of the above"
  isItemizedFitting?: boolean;
  /** Section header row (e.g. "PLUMBING WORKS"). Display only — never posted to PQTO/PR. */
  isSectionHeader?: boolean;
}

export interface BoqDocument {
  id: string;
  boqNo: string;
  title: string;
  status: 'Draft' | 'Posted';
  createdAt: string;
  createdBy?: string;
  items: BoqItem[];
}

export interface PqtoRecord {
  id: string;
  pqtoNo: string;
  boqNo?: string;
  jobNo: string;
  projectTitle: string;
  status: 'Draft' | 'Posted' | 'Linked to PR';
  createdAt: string;
  createdBy?: string;
  items: {
    boqItemId: string;
    itemCode: string;
    description: string;
    boqUom: string;
    boqQty: number;
    pqtoUom: string;
    pqtoQty: number;
    prOrderedQty: number;
    assignedLocation: string;
    /** BOQ section the line belongs to (e.g. "PLUMBING WORKS"). */
    section?: string;
  }[];
}

export interface PrLineItem {
  id: string;
  itemCode: string;
  description: string;
  uom: string;
  pqtoQty: number;
  requestedQty: number;
  assignedLocation: string; // Different locations allowed in 1 PR
  estimatedUnitPrice?: number;
  isNewItem?: boolean;
  systemAssignedCode?: string;
}

export interface PrRecord {
  id: string;
  prNo: string;
  pqtoNo: string;
  boqNo?: string;
  refDocNo: string;
  jobNo: string;
  applicant: string;
  spName?: string;
  status: 'Draft' | 'Pending Approval' | 'Approved' | 'Rejected' | 'Converted to PO';
  createdAt: string;
  requiredDate?: string;
  purpose?: string;
  remarks?: string;
  attachments: FileAttachment[];
  items: PrLineItem[];
  requiresBoqApproval?: boolean;
}

export interface PoLineItem {
  id: string;
  itemCode: string;
  description: string;
  uom: string;
  prQty: number;
  poQty: number;
  receivedQty: number;
  unitPrice: number;
  assignedLocation: string;
}

export interface PoRecord {
  id: string;
  poNo: string;
  prNo: string;
  refDocNo: string;
  iaas2RefNo: string;
  vendor: string;
  applicant: string;
  approver: string;
  spName?: string;
  status:
    | 'Pending Approval'
    | 'Approved'
    | 'Returned to Applicant'
    | 'Partially Received'
    | 'Completed';
  rejectionComments?: string;
  createdAt: string;
  attachments: FileAttachment[];
  items: PoLineItem[];
  vatRate?: number; // e.g., 12 for 12% VAT
  paymentTerms?: string; // e.g., 'Net 30', 'COD'
}

export interface ReceivingLineItem {
  id: string;
  itemCode: string;
  description: string;
  uom: string;
  orderedQty: number;
  previouslyReceivedQty: number;
  toReceiveQty: number;
  actualReceivedQty: number;
}

export interface ReceivingRecord {
  id: string;
  grnNo: string;
  poNo: string;
  refDocNo: string;
  iaas2RefNo: string;
  drNo: string;
  drDate: string;
  performedAt: string; // Real-time timestamp
  spName?: string;
  status: 'Partially Received' | 'Completed';
  attachments: FileAttachment[];
  items: ReceivingLineItem[];
}

export interface WarehouseStock {
  id: string;
  itemCode: string;
  description: string;
  uom: string;
  systemTag: string;
  assignedLocation: string;
  availableStock: number;
  reservedStock: number;
  reorderPoint?: number;
}

export interface WithdrawalRecord {
  id: string;
  wdNo: string;
  systemTag: string;
  jobNo: string;
  requestedBy: string;
  spName?: string;
  performedAt: string;
  status: 'Pending Approval' | 'With Stock' | 'Without Stock' | 'Issued' | 'Rejected';
  attachments: FileAttachment[];
  items: {
    itemCode: string;
    description: string;
    uom: string;
    availableAtRequest: number;
    requestedQty: number;
    assignedLocation: string;
  }[];
}

export interface StockTransferRecord {
  id: string;
  transferNo: string;
  type: 'Stock Transfer' | 'Excess Return to Warehouse';
  fromLocation: string;
  toLocation: string;
  itemCode: string;
  description: string;
  qty: number;
  uom: string;
  reason: string;
  performedAt: string;
}

export interface TransactionLog {
  id: string;
  timestamp: string;
  adminOrUser: string;
  spName: string;
  module: string;
  docNo: string;
  action: string;
  comments: string;
}

export interface NotificationItem {
  id: string;
  recipientRole: 'Approver' | 'Applicant';
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
}

export interface RequiredFieldConfig {
  refDocNo: boolean;
  iaas2RefNo: boolean;
  attachments: boolean;
  drDate: boolean;
  spName: boolean;
  blockExceedPqto: boolean;
}

export interface SmtpConfig {
  host: string;
  port: number;
  encryption: 'TLS' | 'SSL' | 'None';
  username: string;
  password?: string;
  fromEmail: string;
  fromName: string;
  recipientBoqToPr: string;
  notifyOnBoqToPr: boolean;
  notifyOnPoApproval: boolean;
  notifyOnLowStock: boolean;
  lastTestedAt?: string;
  status: 'Connected' | 'Not Configured' | 'Test Successful' | 'Failed';
}

export interface MaterialCostProjection {
  totalOrderQty: number;
  totalIssuedQty: number;
  totalOrderBudget: number;
  totalIssuedCost: number;
  completionPercentage: number;
  financialCompletionPercentage: number;
  projectedCostAtCompletion: number;
  variance: number;
}

export interface VendorRecord {
  id: string;
  vendorCode: string;
  name: string;
  tin: string;
  category: string;
  contactPerson: string;
  email: string;
  phone: string;
  paymentTerms: 'COD' | 'Net 15' | 'Net 30' | 'Net 45' | 'Net 60';
  status: 'Active' | 'On Hold' | 'Blacklisted';
}

export interface RfqQuote {
  id: string;
  vendorId: string;
  vendorName: string;
  unitPriceAvg: number;
  totalQuotedAmount: number;
  leadTimeDays: number;
  paymentTerms: string;
  notes?: string;
}

export interface RfqRecord {
  id: string;
  rfqNo: string;
  prNo: string;
  title: string;
  createdAt: string;
  dueDate: string;
  status: 'Open' | 'Quotes Received' | 'Awarded';
  awardedVendorId?: string;
  quotes: RfqQuote[];
}

export interface InvoiceRecord {
  id: string;
  invoiceNo: string;
  vendorInvoiceRef: string;
  poNo: string;
  grnNo?: string;
  vendorName: string;
  invoiceDate: string;
  dueDate: string;
  subtotal: number;
  vatRate: number;
  vatAmount: number;
  withholdingTax: number;
  totalPayable: number;
  invoicedQty: number;
  poQty: number;
  grnQty: number;
  matchStatus: '3-Way Matched' | 'Qty Variance' | 'Price Variance' | 'Pending GRN';
  paymentStatus: 'Unpaid' | 'Approved for Payment' | 'Paid';
  remarks?: string;
}

export interface StockAdjustmentRecord {
  id: string;
  adjNo: string;
  itemCode: string;
  description: string;
  assignedLocation: string;
  qtyDelta: number; // positive = gain, negative = loss/damage
  uom: string;
  reason: 'Physical Count' | 'Damaged' | 'Lost' | 'Expired' | 'Initial Balance';
  performedBy: string;
  performedAt: string;
}

export interface ItemMasterRecord {
  id: string;
  itemCode: string;
  description: string;
  uom: string;
  category: string;
  brand?: string;
  specification?: string;
  unitCost?: number;
  status: 'Active' | 'Inactive';
  updatedAt: string;
}

export interface ProjectDefinition {
  code: string;
  name: string;
  jobNo: string;
  costCenter?: string;
  manager?: string;
  status?: 'Active' | 'Completed' | 'On Hold';
}

export interface WarehouseRecord {
  id: string;
  code: string;
  name: string;
  type: 'Main Warehouse' | 'Site Laydown' | 'Project Sub-Store' | 'Staging Area';
  projectCode?: string;
  manager: string;
  capacityNote?: string;
  status: 'Active' | 'Inactive';
}

export interface UomMasterRecord {
  id: string;
  code: string;
  name: string;
  category: 'Count' | 'Length' | 'Weight' | 'Volume' | 'Package';
  status: 'Active' | 'Inactive';
}

export interface FuturePriceRule {
  id: string;
  itemCode: string;
  description: string;
  uom: string;
  vendorName?: string;
  unitPrice: number;
  currency: 'PHP' | 'USD';
  effectiveDate: string; // YYYY-MM-DD
  remarks?: string;
  createdBy: string;
  createdAt: string;
}
