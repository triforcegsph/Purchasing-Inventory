import type {
  BoqItem,
  PoRecord,
  PqtoRecord,
  PrRecord,
  ReceivingRecord,
  StockAdjustmentRecord,
  StockTransferRecord,
  WarehouseStock,
  WithdrawalRecord,
} from '../types/erp';

export interface ItemReportSources {
  boqItems: BoqItem[];
  pqtos: PqtoRecord[];
  prs: PrRecord[];
  pos: PoRecord[];
  receivings: ReceivingRecord[];
  withdrawals: WithdrawalRecord[];
  transfers: StockTransferRecord[];
  adjustments: StockAdjustmentRecord[];
  stock: WarehouseStock[];
}

export interface ItemLedgerEntry {
  date: string;
  docType: 'BOQ' | 'PQTO' | 'PR' | 'PO' | 'RCV' | 'WD' | 'TRF' | 'ADJ';
  docNo: string;
  reference: string;
  location: string;
  qty: number;
  /** +1 adds to warehouse stock, -1 removes, 0 = planning / commitment only. */
  direction: 1 | -1 | 0;
  unitPrice?: number;
  status: string;
}

export interface ItemReportSummary {
  boqQty: number;
  pqtoQty: number;
  prRequestedQty: number;
  poOrderedQty: number;
  poValue: number;
  receivedQty: number;
  issuedQty: number;
  onHandQty: number;
  reservedQty: number;
  avgUnitPrice: number;
  openPoQty: number;
}

const same = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase();
const ISSUED_STATUSES: WithdrawalRecord['status'][] = ['With Stock', 'Issued'];

export function buildItemReport(itemCode: string, src: ItemReportSources) {
  const entries: ItemLedgerEntry[] = [];

  const boqLines = src.boqItems.filter((b) => !b.isSectionHeader && !b.isBlankRow && same(b.itemCode, itemCode));
  boqLines.forEach((b) =>
    entries.push({
      date: '',
      docType: 'BOQ',
      docNo: 'BOQ',
      reference: `Line ${b.lineNo}`,
      location: b.assignedLocation,
      qty: b.boqQty,
      direction: 0,
      status: b.isWorksRelated ? 'Non-transactional' : `${b.boqQty} ${b.boqUom}`,
    })
  );

  let pqtoQty = 0;
  src.pqtos.forEach((p) =>
    p.items
      .filter((i) => same(i.itemCode, itemCode))
      .forEach((i) => {
        pqtoQty += i.pqtoQty;
        entries.push({
          date: p.createdAt,
          docType: 'PQTO',
          docNo: p.pqtoNo,
          reference: p.jobNo,
          location: i.assignedLocation,
          qty: i.pqtoQty,
          direction: 0,
          status: p.status,
        });
      })
  );

  let prRequestedQty = 0;
  src.prs.forEach((pr) =>
    pr.items
      .filter((i) => same(i.itemCode, itemCode))
      .forEach((i) => {
        if (pr.status !== 'Rejected') prRequestedQty += i.requestedQty;
        entries.push({
          date: pr.createdAt,
          docType: 'PR',
          docNo: pr.prNo,
          reference: pr.refDocNo,
          location: i.assignedLocation,
          qty: i.requestedQty,
          direction: 0,
          status: pr.status,
        });
      })
  );

  let poOrderedQty = 0;
  let poValue = 0;
  let openPoQty = 0;
  src.pos.forEach((po) =>
    po.items
      .filter((i) => same(i.itemCode, itemCode))
      .forEach((i) => {
        if (po.status !== 'Returned to Applicant') {
          poOrderedQty += i.poQty;
          poValue += i.poQty * i.unitPrice;
          openPoQty += Math.max(0, i.poQty - i.receivedQty);
        }
        entries.push({
          date: po.createdAt,
          docType: 'PO',
          docNo: po.poNo,
          reference: `${po.prNo} • ${po.vendor}`,
          location: i.assignedLocation,
          qty: i.poQty,
          direction: 0,
          unitPrice: i.unitPrice,
          status: po.status,
        });
      })
  );

  let receivedQty = 0;
  src.receivings.forEach((r) =>
    r.items
      .filter((i) => same(i.itemCode, itemCode))
      .forEach((i) => {
        receivedQty += i.actualReceivedQty;
        entries.push({
          date: r.performedAt,
          docType: 'RCV',
          docNo: r.grnNo,
          reference: `${r.poNo} • DR ${r.drNo}`,
          location: 'Central Warehouse',
          qty: i.actualReceivedQty,
          direction: 1,
          status: r.status,
        });
      })
  );

  let issuedQty = 0;
  src.withdrawals.forEach((w) =>
    w.items
      .filter((i) => same(i.itemCode, itemCode))
      .forEach((i) => {
        const issued = ISSUED_STATUSES.includes(w.status);
        if (issued) issuedQty += i.requestedQty;
        entries.push({
          date: w.performedAt,
          docType: 'WD',
          docNo: w.wdNo,
          reference: `${w.jobNo} • ${w.requestedBy}`,
          location: i.assignedLocation,
          qty: i.requestedQty,
          direction: issued ? -1 : 0,
          status: w.status,
        });
      })
  );

  src.transfers
    .filter((t) => same(t.itemCode, itemCode))
    .forEach((t) =>
      entries.push({
        date: t.performedAt,
        docType: 'TRF',
        docNo: t.transferNo,
        reference: `${t.fromLocation} → ${t.toLocation}`,
        location: t.toLocation,
        qty: t.qty,
        direction: t.type === 'Excess Return to Warehouse' ? 1 : 0,
        status: t.type,
      })
    );

  src.adjustments
    .filter((a) => same(a.itemCode, itemCode))
    .forEach((a) =>
      entries.push({
        date: a.performedAt,
        docType: 'ADJ',
        docNo: a.adjNo,
        reference: a.reason,
        location: a.assignedLocation,
        qty: Math.abs(a.qtyDelta),
        direction: a.qtyDelta >= 0 ? 1 : -1,
        status: a.performedBy,
      })
    );

  const stockRows = src.stock.filter((s) => same(s.itemCode, itemCode));
  const summary: ItemReportSummary = {
    boqQty: boqLines.filter((b) => !b.isWorksRelated).reduce((s, b) => s + b.boqQty, 0),
    pqtoQty,
    prRequestedQty,
    poOrderedQty,
    poValue,
    receivedQty,
    issuedQty,
    onHandQty: stockRows.reduce((s, r) => s + r.availableStock, 0),
    reservedQty: stockRows.reduce((s, r) => s + r.reservedStock, 0),
    avgUnitPrice: poOrderedQty > 0 ? poValue / poOrderedQty : 0,
    openPoQty,
  };

  // BOQ first (undated), then chronological.
  entries.sort((a, b) => {
    if (!a.date && b.date) return -1;
    if (a.date && !b.date) return 1;
    return a.date.localeCompare(b.date);
  });

  return { entries, summary, stockRows };
}
