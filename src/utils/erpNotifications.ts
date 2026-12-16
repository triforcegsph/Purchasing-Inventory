import type {
  PoRecord,
  PrRecord,
  ReceivingRecord,
  RfqRecord,
  SmtpConfig,
  UserAccount,
  UserRole,
  VendorRecord,
  WarehouseStock,
  WithdrawalRecord,
} from '../types/erp';
import { sendSmtpEmail } from './smtpClient';

function isEmail(value?: string): value is string {
  return Boolean(value && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()));
}

function uniqueEmails(list: Array<string | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    if (!raw) continue;
    for (const part of raw.split(',')) {
      const cleaned = part.trim();
      if (!isEmail(cleaned)) continue;
      const lower = cleaned.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        out.push(cleaned);
      }
    }
  }
  return out;
}

export function resolveAccountEmail(
  accounts: UserAccount[],
  fullName?: string,
  fallback?: string
): string[] {
  const target = (fullName || '').trim().toLowerCase();
  const match = target
    ? accounts.find((a) => a.fullName.trim().toLowerCase() === target && isEmail(a.username))
    : undefined;
  return uniqueEmails([match?.username, fallback]);
}

export function resolveRoleEmails(
  accounts: UserAccount[],
  roles: UserRole[],
  fallback?: string
): string[] {
  const matches = accounts
    .filter((a) => roles.includes(a.role) && isEmail(a.username))
    .map((a) => a.username);
  return uniqueEmails([...matches, fallback]);
}

async function dispatchEmail(
  smtp: SmtpConfig,
  toList: Array<string | undefined>,
  subject: string,
  text: string
): Promise<{ ok: boolean; error?: string }> {
  const recipients = uniqueEmails(toList);
  if (recipients.length === 0) {
    return { ok: false, error: 'No valid recipient email address.' };
  }
  try {
    return await sendSmtpEmail(smtp, {
      to: recipients.join(', '),
      subject,
      text,
    });
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'SMTP dispatch failed.' };
  }
}

export function notifyPrSubmitted(
  smtp: SmtpConfig,
  accounts: UserAccount[],
  pr: PrRecord
): void {
  if (!smtp.notifyOnBoqToPr && !pr.requiresBoqApproval) return;
  const approvers = resolveRoleEmails(accounts, ['REQ Approver'], smtp.recipientBoqToPr);
  const outOfBoqTag = pr.requiresBoqApproval ? ' [OUT-OF-BOQ / BOQ APPROVAL REQUIRED]' : '';
  const itemLines = pr.items
    .map((i) => `- ${i.itemCode}: ${i.description} (${i.requestedQty} ${i.uom})${i.isNewItem ? ' [NEW/CUSTOM]' : ''}`)
    .join('\n');
  void dispatchEmail(
    smtp,
    approvers,
    `[ERP] PR Submitted for Approval: ${pr.prNo}${outOfBoqTag}`,
    `Purchase Requisition ${pr.prNo} has been submitted by ${pr.applicant} (PQTO: ${pr.pqtoNo}, Ref: ${pr.refDocNo}).\n` +
      (pr.requiresBoqApproval
        ? '\nWARNING: This PR contains unlisted / Item Master items not in the PQTO and requires BOQ Approval.\n'
        : '') +
      `\nLine Items (${pr.items.length}):\n${itemLines}`
  );
}

export function notifyPrDecision(
  smtp: SmtpConfig,
  accounts: UserAccount[],
  pr: PrRecord,
  decision: 'Approved' | 'Rejected',
  comments?: string
): void {
  const recipients = resolveAccountEmail(accounts, pr.applicant, smtp.recipientBoqToPr);
  const reason = comments ? `\nComments: ${comments}` : '';
  void dispatchEmail(
    smtp,
    recipients,
    `[ERP] PR ${decision}: ${pr.prNo}`,
    `Purchase Requisition ${pr.prNo} (PQTO: ${pr.pqtoNo}, Applicant: ${pr.applicant}) has been ${decision}.${reason}`
  );
}

export function notifyPoCreated(
  smtp: SmtpConfig,
  accounts: UserAccount[],
  po: PoRecord
): void {
  if (!smtp.notifyOnPoApproval) return;
  const recipients = resolveRoleEmails(accounts, ['PO Approver'], smtp.recipientBoqToPr);
  const total = po.items.reduce((sum, i) => sum + i.poQty * i.unitPrice, 0);
  void dispatchEmail(
    smtp,
    recipients,
    `[ERP] PO Pending Approval: ${po.poNo}`,
    `Purchase Order ${po.poNo} (PR: ${po.prNo}, Vendor: ${po.vendor}, Ref: ${po.refDocNo}) is pending your approval.\nEstimated Total: ${total.toLocaleString()}`
  );
}

export function notifyPoDecision(
  smtp: SmtpConfig,
  accounts: UserAccount[],
  vendors: VendorRecord[],
  po: PoRecord,
  decision: 'Approved' | 'Returned',
  comments?: string
): void {
  if (smtp.notifyOnPoApproval) {
    const internalRecipients = [
      ...resolveAccountEmail(accounts, po.applicant, smtp.recipientBoqToPr),
      ...resolveRoleEmails(accounts, ['Purchaser']),
    ];
    const reason = comments ? `\nComments: ${comments}` : '';
    void dispatchEmail(
      smtp,
      internalRecipients,
      `[ERP] Purchase Order ${decision}: ${po.poNo}`,
      `Purchase Order ${po.poNo} (PR: ${po.prNo}, Vendor: ${po.vendor}, IAAS2: ${po.iaas2RefNo}) was ${decision}.${reason}`
    );
  }

  // Vendor PO Dispatch upon Approval
  if (decision === 'Approved') {
    const vendor = vendors.find((v) => v.name.trim().toLowerCase() === po.vendor.trim().toLowerCase());
    if (vendor && isEmail(vendor.email)) {
      const lines = po.items
        .map((i) => `- ${i.itemCode}: ${i.description} | Qty: ${i.poQty} ${i.uom} @ ${i.unitPrice.toLocaleString()}`)
        .join('\n');
      void dispatchEmail(
        smtp,
        [vendor.email],
        `[Purchase Order] ${po.poNo} — ${smtp.fromName || 'Triforce Construction Procurement'}`,
        `Dear ${vendor.contactPerson || vendor.name},\n\nPlease find our approved Purchase Order ${po.poNo} (Ref: ${po.refDocNo}).\n\nItems:\n${lines}\n\nThank you.`
      );
    }
  }
}

export function notifyReceivingPosted(
  smtp: SmtpConfig,
  accounts: UserAccount[],
  rec: ReceivingRecord,
  po?: PoRecord
): void {
  const recipients = [
    ...resolveAccountEmail(accounts, po?.applicant, smtp.recipientBoqToPr),
    ...resolveRoleEmails(accounts, ['Purchaser']),
  ];
  const lines = rec.items
    .filter((i) => i.actualReceivedQty > 0)
    .map((i) => `- ${i.itemCode}: received ${i.actualReceivedQty} ${i.uom}`)
    .join('\n');
  void dispatchEmail(
    smtp,
    recipients,
    `[ERP] Goods Received (${rec.status}): ${rec.grnNo} (PO: ${rec.poNo})`,
    `GRN ${rec.grnNo} has been posted for PO ${rec.poNo} (DR: ${rec.drNo} dated ${rec.drDate}).\nStatus: ${rec.status}\n\nReceived Items:\n${lines}`
  );
}

export function notifyWithdrawalEvent(
  smtp: SmtpConfig,
  accounts: UserAccount[],
  wd: WithdrawalRecord,
  event: 'Submitted' | 'Approved' | 'Rejected'
): void {
  const recipients =
    event === 'Submitted'
      ? resolveRoleEmails(accounts, ['Warehouse Manager'], smtp.recipientBoqToPr)
      : resolveAccountEmail(accounts, wd.requestedBy, smtp.recipientBoqToPr);
  const item = wd.items[0];
  void dispatchEmail(
    smtp,
    recipients,
    `[ERP] Material Withdrawal ${event}: ${wd.wdNo}`,
    `Withdrawal ${wd.wdNo} (Requested by: ${wd.requestedBy}, System: ${wd.systemTag}, Job: ${wd.jobNo}) — ${event}.\n` +
      (item ? `Item: ${item.itemCode} — ${item.description} (${item.requestedQty} ${item.uom})` : '')
  );
}

export function notifyLowStockItems(
  smtp: SmtpConfig,
  accounts: UserAccount[],
  lowItems: WarehouseStock[]
): void {
  if (!smtp.notifyOnLowStock || lowItems.length === 0) return;
  const recipients = resolveRoleEmails(accounts, ['Warehouse Manager'], smtp.recipientBoqToPr);
  const lines = lowItems
    .map((s) => `- ${s.itemCode}: ${s.description} | Available: ${s.availableStock} ${s.uom} (Reorder: ${s.reorderPoint ?? 10})`)
    .join('\n');
  void dispatchEmail(
    smtp,
    recipients,
    `[ERP] Low Stock Alert (${lowItems.length} item${lowItems.length > 1 ? 's' : ''})`,
    `The following inventory items are at or below their reorder level:\n\n${lines}`
  );
}

export async function notifyRfqToVendors(
  smtp: SmtpConfig,
  rfq: RfqRecord,
  selectedVendors: VendorRecord[],
  prItems?: PrRecord['items']
): Promise<{ ok: boolean; sentCount: number; error?: string }> {
  const emails = uniqueEmails(selectedVendors.map((v) => v.email));
  if (emails.length === 0) {
    return { ok: false, sentCount: 0, error: 'No active vendors with valid email addresses found.' };
  }
  const itemsText =
    prItems && prItems.length > 0
      ? prItems
          .map((i) => `- ${i.itemCode}: ${i.description} — Qty: ${i.requestedQty} ${i.uom}`)
          .join('\n')
      : `See linked Purchase Requisition ${rfq.prNo}.`;
  const res = await dispatchEmail(
    smtp,
    emails,
    `[RFQ] ${rfq.rfqNo}: ${rfq.title} (Due: ${rfq.dueDate})`,
    `Dear Partner,\n\nPlease submit your quotation for ${rfq.rfqNo} (PR: ${rfq.prNo}) on or before ${rfq.dueDate}.\n\nRequested Items:\n${itemsText}\n\nThank you.`
  );
  return { ok: res.ok, sentCount: res.ok ? emails.length : 0, error: res.error };
}

export async function sendManagementSummaryDigest(
  smtp: SmtpConfig,
  accounts: UserAccount[],
  summary: {
    businessUnit: string;
    prs: PrRecord[];
    pos: PoRecord[];
    stock: WarehouseStock[];
  }
): Promise<{ ok: boolean; error?: string }> {
  const pendingPrs = summary.prs.filter((p) => p.status === 'Pending Approval');
  const openPos = summary.pos.filter((p) => p.status !== 'Completed');
  const lowStock = summary.stock.filter((s) => s.availableStock < (s.reorderPoint ?? 10));
  const recipients = resolveRoleEmails(accounts, ['Admin', 'PO Approver', 'REQ Approver'], smtp.recipientBoqToPr);

  const text =
    `Project Workspace: ${summary.businessUnit}\n` +
    `Generated: ${new Date().toISOString().slice(0, 16).replace('T', ' ')}\n\n` +
    `1. Pending PRs (${pendingPrs.length}):\n` +
    (pendingPrs.length ? pendingPrs.map((p) => `   - ${p.prNo} (${p.applicant})`).join('\n') : '   None') +
    `\n\n2. Open POs (${openPos.length}):\n` +
    (openPos.length ? openPos.map((p) => `   - ${p.poNo} (${p.vendor}) — ${p.status}`).join('\n') : '   None') +
    `\n\n3. Low / Out-of-Stock Items (${lowStock.length}):\n` +
    (lowStock.length ? lowStock.map((s) => `   - ${s.itemCode}: ${s.availableStock} ${s.uom}`).join('\n') : '   None');

  return dispatchEmail(
    smtp,
    recipients,
    `[ERP Summary Digest] ${summary.businessUnit} — ${pendingPrs.length} Pending PRs, ${openPos.length} Open POs, ${lowStock.length} Low Stock`,
    text
  );
}
